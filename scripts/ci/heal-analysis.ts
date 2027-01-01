// Heal carried analysis entries: recompute ALL derived fields from stored metrics.
//
// Root cause of the great PEG-null mystery (231/370 stocks, e.g. SHRIRAMFIN
// showing peg=null despite pe=18.18 + growth=29.5): coverage-batch entries
// are written once and carried forward forever. The PEG fallbacks in
// buildEntry/applyScreener only run for freshly built entries, so old
// entries keep whatever they were born with — including nulls and stale
// screens/verdicts.
//
// This script re-runs every carried entry through metrics-rebuild +
// buildEntry with CURRENT code: identical inputs reproduce identical outputs,
// stale derived values (peg, growth, screens, verdict, opinion) heal.
// No DB, no network — pure recompute. Idempotent.
//
// Preserved: management (management.ts step), except its promoter check is
// re-synced to metrics.promoterHolding so it can never disagree with the
// shareholding pattern; peers, reports, financials, description, analyst
// targets, price, marketCap.
import { readFileSync, writeFileSync } from 'fs';
import { join } from 'path';
import { fileURLToPath } from 'url';
import {
  emptyMetrics,
  buildEntry,
  applyScreener,
  resolveBasisView,
  sectorBasisPolicy,
  type Metrics,
  type ConsolidationView,
} from '../../frontend/src/lib/funda.js';
import { decodeEntities } from '../../frontend/src/format.ts';
import { syncManagementPromoter } from './management.ts';

/** Scraper HTML entities (e.g. `&amp;`) carried into stored labels must not
 *  reach the UI. Decode every string in a carried entry during the heal pass. */
function cleanDeep<T>(value: T): T {
  if (typeof value === 'string') return decodeEntities(value) as T;
  if (Array.isArray(value)) return value.map((item) => cleanDeep(item)) as T;
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [key, item] of Object.entries(value as Record<string, unknown>)) out[key] = cleanDeep(item);
    return out as T;
  }
  return value;
}

const MARGIN_KEYS = ['netMargin', 'operatingMargin', 'grossMargin'] as const;
const GROWTH_KEYS = ['growth', 'earningsGrowth', 'revenueGrowth'] as const;
const MAX_ABS_GROWTH = 10_000;
const quarantine: string[] = [];
const growthQuarantine: string[] = [];

/** Null impossible margins instead of publishing them. A missing value is
 *  honest; a 2920% net margin is not. Returns the keys that were quarantined. */
export function sanitizeMargins(metrics: Record<string, unknown>): string[] {
  const removed: string[] = [];
  for (const key of MARGIN_KEYS) {
    const value = metrics[key];
    if (typeof value === 'number' && Number.isFinite(value) && (value < -100 || value > 100)) {
      metrics[key] = null;
      removed.push(`${key}=${value}`);
    }
  }
  return removed;
}

/** Null profit/sales growth artefacts above the validator's off-the-charts
 *  rail (e.g. a one-paisa base turning into +18,631%). Carried entries keep
 *  stale Finology spikes forever otherwise, and the nightly validator blocks
 *  the whole publish step over them. */
export function sanitizeGrowth(metrics: Record<string, unknown>): string[] {
  const removed: string[] = [];
  for (const key of GROWTH_KEYS) {
    const value = metrics[key];
    if (typeof value === 'number' && Number.isFinite(value) && Math.abs(value) > MAX_ABS_GROWTH) {
      metrics[key] = null;
      removed.push(`${key}=${value}`);
    }
  }
  return removed;
}

const ANALYSIS_FILE = join(process.cwd(), 'frontend', 'public', 'analysis.json');

function metricsFromStored(e: any): Metrics | null {
  if (!e?.symbol) return null;
  const m = emptyMetrics(e.symbol, {
    name: e.name ?? e.symbol,
    sector: e.sector ?? null,
    industry: e.industry ?? null,
  });
  m.price = Number(e.price ?? 0);
  if (!(m.price > 0)) return null;
  const met = e.metrics ?? {};
  for (const [k, v] of Object.entries(met)) {
    if (v != null && v !== '' && isFinite(Number(v))) {
      const n = Number(v);
      if ((MARGIN_KEYS as readonly string[]).includes(k) && (n < -100 || n > 100)) {
        quarantine.push(`${e.symbol}.${k}=${n}`);
        continue;
      }
      if ((GROWTH_KEYS as readonly string[]).includes(k) && Math.abs(n) > MAX_ABS_GROWTH) {
        growthQuarantine.push(`${e.symbol}.${k}=${n}`);
        continue;
      }
      (m as unknown as Record<string, unknown>)[k] = n;
    }
  }
  if (typeof e.description === 'string' && e.description) m.description = e.description;
  const verdict = e.verdict ?? {};
  for (const k of ['targetLow', 'targetMean', 'targetHigh', 'analysts'] as const) {
    const v = verdict[k];
    if (v != null && isFinite(Number(v))) (m as unknown as Record<string, unknown>)[k] = Number(v);
  }
  if (e.marketCap != null && isFinite(Number(e.marketCap))) m.marketCap = Number(e.marketCap);
  m.growth = m.earningsGrowth ?? m.revenueGrowth ?? m.growth;
  return m;
}

async function main(): Promise<void> {
  const raw = JSON.parse(readFileSync(ANALYSIS_FILE, 'utf8')) as {
    generatedAt?: string;
    stocks?: Record<string, any>;
    [k: string]: unknown;
  };
  const stocks = raw.stocks ?? {};
  const syms = Object.keys(stocks);
  let healed = 0;
  let pegFixed = 0;
  let screensChanged = 0;
  let mgmtSynced = 0;
  for (const sym of syms) {
    const e = stocks[sym];
    if (!e || typeof e !== 'object') continue;
    const beforePeg = e.metrics?.peg ?? null;
    const beforeLynch = e.screens?.lynch?.thesis ?? null;
    const m = metricsFromStored(e);
    if (!m) continue;
    // Sector policy decides the default statement basis; recompute every
    // displayed metric from THAT view (TTM growth, P/E, ROE, D/E ...) so the
    // screen scores can never disagree with the ratios shown on the page.
    const fin = e.financials;
    if (fin?.views && Object.keys(fin.views).length) {
      const policy = sectorBasisPolicy(
        fin.broadSector ?? fin.sector ?? e.sector ?? null,
        fin.industry ?? e.industry ?? null,
        fin.sectorKind ?? null,
      );
      const available = (['consolidated', 'standalone'] as ConsolidationView[]).filter((view) => fin.views[view]);
      const resolved = resolveBasisView(available, policy);
      fin.defaultView = resolved.selected;
      applyScreener(m, fin);
    }
    const rebuilt = buildEntry({
      symbol: sym,
      name: e.name ?? sym,
      m,
      price: m.price,
      peers: e.peers ?? [],
      reports: e.reports ?? null,
      financials: e.financials ?? null,
    });
    // buildEntry can reintroduce a bad margin from financials. Quarantine it
    // after the rebuild as well, so the validator never sees an impossible value.
    for (const removed of sanitizeMargins(rebuilt.metrics as unknown as Record<string, unknown>)) {
      quarantine.push(`${sym}.${removed}`);
    }
    for (const removed of sanitizeGrowth(rebuilt.metrics as unknown as Record<string, unknown>)) {
      growthQuarantine.push(`${sym}.${removed}`);
    }
    // buildEntry nulls management — restore the management.ts product, then
    // align its promoter check with the authoritative metrics figure.
    (rebuilt as any).management = e.management ?? null;
    if (syncManagementPromoter((rebuilt as any).management, rebuilt.metrics.promoterHolding ?? null)) {
      mgmtSynced += 1;
    }
    if ((rebuilt.metrics.peg ?? null) !== (beforePeg ?? null)) {
      pegFixed += 1;
      if (beforePeg == null) healed += 1;
    }
    if ((rebuilt.screens?.lynch?.thesis ?? null) !== beforeLynch) screensChanged += 1;
    stocks[sym] = cleanDeep(rebuilt);
  }
  raw.stocks = stocks;
  raw.generatedAt = new Date().toISOString();
  writeFileSync(ANALYSIS_FILE, JSON.stringify(raw));
  console.log(
    `heal-analysis: ${syms.length} entries recomputed · peg nulls healed ${healed} · peg values changed ${pegFixed} · lynch theses changed ${screensChanged} · management promoter checks synced ${mgmtSynced} · margins quarantined ${quarantine.length} · growth quarantined ${growthQuarantine.length}`,
  );
  if (quarantine.length) console.log(`  quarantined margins: ${quarantine.slice(0, 20).join(', ')}`);
  if (growthQuarantine.length) console.log(`  quarantined growth: ${growthQuarantine.slice(0, 20).join(', ')}`);
}

const isMain = process.argv[1] !== undefined && fileURLToPath(import.meta.url) === process.argv[1];
if (isMain) {
  main().catch((e) => {
    console.error('heal-analysis failed:', e instanceof Error ? e.message : e);
    process.exitCode = 1;
  });
}
