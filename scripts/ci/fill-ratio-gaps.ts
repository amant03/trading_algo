/**
 * Audit and fill missing sales/profit growth ratios across analysis.json.
 *
 * The Screener page can publish empty Compounded Sales/Profit Growth tables for
 * a few companies (GVT&D is one), leaving the ratio tiles blank even though
 * the company reports results. This script:
 *   1. scans every analysis entry for missing growth/return ratios,
 *   2. refreshes missing rows from Finology's consolidated (`?mode=C`) page,
 *   3. fills the gaps in analysis.json (ranges, derived fields, metrics and
 *      the stored Finology snapshot),
 *   4. writes reports/ratio-gaps.md + .json with what was fixed and what is
 *      still missing.
 *
 * Run: npx tsx scripts/ci/fill-ratio-gaps.ts
 */
import { execFile } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { parseFinologyRatios } from '../../frontend/api/macro.ts';
import { fetchScreenerFundamentals, sanitizeMetricsForPublish } from '../../frontend/src/lib/funda.ts';
import { healAnalysis } from './audit-basis.ts';

const execFileAsync = promisify(execFile);

const PUBLIC_DIR = process.env.RATIO_GAPS_DIR || join(process.cwd(), 'frontend', 'public');
const ANALYSIS_FILE = process.env.RATIO_GAPS_ANALYSIS || join(PUBLIC_DIR, 'analysis.json');
const RATIOS_FILE = process.env.RATIO_GAPS_RATIOS || join(PUBLIC_DIR, 'finology-ratios.json');
const REPORT_DIR = process.env.RATIO_GAPS_REPORT_DIR || join(process.cwd(), 'reports');

const UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36';
const ENTRY_VERSION = 3;
const FINOLOGY_SCRIP: Record<string, string> = {
  'ARE&M': 'SCRIP-100008',
  'GMRP&UI': 'SCRIP-305653',
  'GVT&D': 'SCRIP-122275',
  'IL&FSENGG': 'SCRIP-132907',
  'IL&FSTRANS': 'SCRIP-210277',
  'J&KBANK': 'SCRIP-132209',
  'M&M': 'SCRIP-100520',
  'M&MFIN': 'SCRIP-132720',
  'S&SPOWER': 'SCRIP-117273',
  'SURANAT&P': 'SCRIP-117530',
};
function finologySlug(symbol: string): string {
  const key = symbol.trim().toUpperCase();
  return FINOLOGY_SCRIP[key] ?? encodeURIComponent(key);
}
const MAX_LIVE_FETCH = Number(process.env.RATIO_GAP_MAX_FETCH ?? 160);
const FETCH_CONCURRENCY = Number(process.env.RATIO_GAP_CONCURRENCY ?? 2);

type Parsed = NonNullable<ReturnType<typeof parseFinologyRatios>>;
type ParsedCard = Parsed['cards'][number];
type ParsedEssential = Parsed['essentials'][number];

interface ArtifactEntry {
  symbol: string;
  asOf: string | null;
  fetchedAt: string;
  version?: number;
  view?: 'consolidated' | 'standalone';
  cards: ParsedCard[];
  essentials: ParsedEssential[];
}

interface RatiosArtifact {
  generatedAt: string;
  sources?: { ratios?: string };
  count?: number;
  data: Record<string, ArtifactEntry>;
}

interface RangeRow {
  label: string;
  y10?: number | null;
  y5?: number | null;
  y3?: number | null;
  y1?: number | null;
  ttm?: number | null;
}

interface ViewLike {
  ranges?: RangeRow[];
  derived?: Record<string, unknown> | null;
  snapshot?: Record<string, unknown> | null;
}

interface StockLike {
  symbol?: string;
  name?: string;
  metrics?: Record<string, number | null>;
  financials?: {
    symbol?: string;
    name?: string | null;
    defaultView?: string;
    views?: Record<string, ViewLike>;
    finology?: unknown;
    [key: string]: unknown;
  } | null;
  screener?: { asOf?: string; source?: string } | null;
  [key: string]: unknown;
}

interface AnalysisLike {
  generatedAt?: string;
  stocks?: Record<string, StockLike>;
  [key: string]: unknown;
}

function finite(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

/** Keep PEG in step with the displayed P/E and growth so the nightly
 *  validate-fundamentals gate never sees a stale multiple. */
function syncPeg(stock: StockLike): void {
  const m = stock.metrics;
  if (!m) return;
  const pe = finite(m.pe);
  const growth = finite(m.earningsGrowth ?? m.growth ?? m.revenueGrowth);
  if (pe != null && pe > 0 && growth != null && growth > 0) {
    m.peg = Math.round((pe / growth) * 100) / 100;
  }
}

function parseNumber(value: unknown): number | null {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value !== 'string') return null;
  const cleaned = value.replace(/,/g, '').replace(/[₹\s]/g, '');
  const match = cleaned.match(/-?\d+(?:\.\d+)?/);
  if (!match) return null;
  const n = Number(match[0]);
  return Number.isFinite(n) ? n : null;
}

function normKey(label: string): string {
  return label
    .toLowerCase()
    .replace(/%/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function hasValue(row: RangeRow | undefined): boolean {
  if (!row) return false;
  return [row.y1, row.y3, row.y5, row.y10, row.ttm].some((v) => finite(v) != null);
}

function findRange(ranges: RangeRow[] | undefined, pattern: RegExp): RangeRow | undefined {
  return (ranges ?? []).find((row) => pattern.test(row.label));
}

export function isMissingGrowth(stock: StockLike): boolean {
  const fin = stock.financials;
  const views = fin?.views ?? {};
  const view = views[fin?.defaultView ?? ''] ?? views.consolidated ?? views.standalone;
  if (!view) return true;
  const sales = findRange(view.ranges, /sales growth/i);
  const profit = findRange(view.ranges, /profit growth/i);
  return !hasValue(sales) || !hasValue(profit);
}

/** Symbols in analysis.json still missing sales/profit growth data. */
export function auditRatioGaps(analysis: AnalysisLike): string[] {
  return Object.entries(analysis.stocks ?? {})
    .filter(([, stock]) => stock && typeof stock === 'object' && isMissingGrowth(stock))
    .map(([symbol]) => symbol)
    .sort();
}

function buildFinoSnapshot(entry: ArtifactEntry): Record<string, unknown> {
  const toCard = (card: ParsedCard) => ({
    key: card.key,
    label: card.label,
    value: card.value,
    unit: card.unit,
    y1: card.y1,
    y3: card.y3,
    y5: card.y5,
  });
  const essentials = entry.essentials.map((row) => {
    const value = parseNumber(row.value);
    const lower = row.label.toLowerCase();
    const unit = /%/.test(row.value) || /(yield|growth|roe|roce|roa|margin)/.test(lower)
      ? 'pct'
      : /(eps|book value|face value)/.test(lower)
        ? 'rs'
        : 'number';
    return {
      key: normKey(row.label),
      label: row.label,
      value,
      unit,
      y1: null,
      y3: null,
      y5: null,
    };
  });
  return {
    peg: entry.cards.find((card) => card.key === 'peg' || card.key === 'peg ratio')?.value ?? null,
    essentials,
    ratios: entry.cards.map(toCard),
    bank: null,
    view: entry.view ?? 'consolidated',
  };
}

function fillRange(
  view: ViewLike,
  label: RegExp,
  newLabel: string,
  card: ParsedCard | undefined,
  markTtm = false,
): boolean {
  if (!card) return false;
  const ranges = (view.ranges ??= []);
  let row = findRange(ranges, label);
  const y1 = finite(card.y1) ?? finite(card.value);
  const y3 = finite(card.y3);
  const y5 = finite(card.y5);
  if (!hasValue(row) && y1 == null && y3 == null && y5 == null) return false;
  if (!row) {
    row = { label: newLabel, y10: null, y5, y3, y1, ttm: markTtm ? y1 : null };
    ranges.push(row);
    return true;
  }
  let touched = false;
  if (finite(row.y1) == null && y1 != null) {
    row.y1 = y1;
    touched = true;
  }
  if (finite(row.y3) == null && y3 != null) {
    row.y3 = y3;
    touched = true;
  }
  if (finite(row.y5) == null && y5 != null) {
    row.y5 = y5;
    touched = true;
  }
  if (markTtm && finite(row.ttm) == null && (y1 ?? y3 ?? y5) != null) {
    row.ttm = y1 ?? y3 ?? y5;
    touched = true;
  }
  return touched;
}

/** Fill a single stock from a consolidated Finology artifact entry. */
export function applyEntryToStock(stock: StockLike, entry: ArtifactEntry | undefined): boolean {
  if (!entry) return false;
  // Legacy artifact rows (v2, no view flag) were Finology's standalone page;
  // only consolidated rows (or an explicitly labelled standalone-only company)
  // may feed the ratio tiles.
  if (entry.view !== 'consolidated' && entry.view !== 'standalone') return false;
  if (!stock.financials || !stock.financials.views || !Object.keys(stock.financials.views).length) {
    const defaultView = entry.view === 'standalone' ? 'standalone' : 'consolidated';
    stock.financials = {
      symbol: stock.symbol ?? entry.symbol,
      name: stock.name ?? null,
      broadSector: null,
      sector: stock.sector ?? null,
      industry: stock.industry ?? null,
      sectorKind: 'generic',
      defaultView,
      views: {
        [defaultView]: {
          kind: defaultView,
          exists: true,
          snapshot: {
            price: null,
            marketCap: null,
            pe: null,
            pb: null,
            bookValue: null,
            dividendYield: null,
            roce: null,
            roe: null,
            faceValue: null,
            high: null,
            low: null,
            peg: null,
          },
          pl: null,
          bs: null,
          cf: null,
          ratios: null,
          ranges: [],
          derived: {},
        },
      },
      bank: null,
      finology: null,
    } as unknown as StockLike['financials'];
  }
  const fin = stock.financials!;
  const views = (fin.views ??= {});
  // Apply a Finology entry only to its own statement view. Never write a
  // consolidated Finology row into a standalone view (or vice versa).
  const entryView = entry.view === 'standalone' ? 'standalone' : 'consolidated';
  const viewKey = entryView;
  if (!views[viewKey]) views[viewKey] = { ranges: [], derived: {}, snapshot: {} };
  const view = views[viewKey]!;
  const isDefaultView = !fin.defaultView || fin.defaultView === viewKey;
  if (!fin.defaultView || !views[fin.defaultView]) fin.defaultView = viewKey;
  let touched = false;

  const salesCard = entry.cards.find((c) => c.key === 'sales growth');
  const profitCard = entry.cards.find((c) => c.key === 'profit growth');
  const roeCard = entry.cards.find((c) => c.key === 'roe');
  const roceCard = entry.cards.find((c) => c.key === 'roce');

  const hadMissingGrowth = isMissingGrowth(stock);
  touched = fillRange(view, /sales growth/i, 'Compounded Sales Growth', salesCard) || touched;
  touched = fillRange(view, /profit growth/i, 'Compounded Profit Growth', profitCard) || touched;
  touched = fillRange(view, /return on equity/i, 'Return on Equity', roeCard) || touched;

  const metrics = (stock.metrics ??= {});
  const salesValue = finite(salesCard?.y1) ?? finite(salesCard?.value);
  const profitValue = finite(profitCard?.y1) ?? finite(profitCard?.value);
  const roeValue = finite(roeCard?.y1) ?? finite(roeCard?.value);
  const roceValue = finite(roceCard?.y1) ?? finite(roceCard?.value);

  // Top-level metrics belong to the default view only. Filling a secondary
  // view's ranges must not move the published model or score.
  if (isDefaultView) {
    if (salesValue != null && (hadMissingGrowth || metrics.revenueGrowth == null)) {
      metrics.revenueGrowth = Math.round(salesValue * 10) / 10;
      touched = true;
    }
    if (profitValue != null && (hadMissingGrowth || metrics.earningsGrowth == null)) {
      metrics.earningsGrowth = Math.round(profitValue * 10) / 10;
      touched = true;
    }
    if (roeValue != null && metrics.roe == null) {
      metrics.roe = Math.round(roeValue * 10) / 10;
      touched = true;
    }
    if (roceValue != null && metrics.roce == null) {
      metrics.roce = Math.round(roceValue * 10) / 10;
      touched = true;
    }
    if (metrics.earningsGrowth != null) metrics.growth = metrics.earningsGrowth;
    syncPeg(stock);
  }

  const derived = (view.derived ??= {}) as Record<string, unknown>;
  if (derived.revenueGrowth == null && salesValue != null) {
    derived.revenueGrowth = Math.round(salesValue * 10) / 10;
    touched = true;
  }
  if (derived.earningsGrowth == null && profitValue != null) {
    derived.earningsGrowth = Math.round(profitValue * 10) / 10;
    touched = true;
  }
  if (derived.roe == null && roeValue != null) {
    derived.roe = Math.round(roeValue * 10) / 10;
    touched = true;
  }
  if (derived.roce == null && roceValue != null) {
    derived.roce = Math.round(roceValue * 10) / 10;
    touched = true;
  }

  // Store the consolidated Finology snapshot alongside the statements so
  // Key ratios / Reported fundamentals can show it without another fetch.
  const finology = buildFinoSnapshot(entry);
  const prevFino = fin.finology as { view?: string } | null | undefined;
  if (isDefaultView && (!prevFino || prevFino.view !== entryView)) {
    fin.finology = finology;
    touched = true;
  }
  syncPeg(stock);
  return touched;
}

/** Fill growth ranges from a Screener fundamentals parse (consolidated
 *  quarterly TTM fallback when the annual growth table is blank). */
export function applyScreenerFallback(stock: StockLike, sf: Awaited<ReturnType<typeof fetchScreenerFundamentals>>): boolean {
  if (!sf) return false;
  // Carried entries without statement views get the full Screener parse so
  // fundamentals tables and ratio tiles fill in too, not just growth.
  if (!stock.financials || !stock.financials.views || !Object.keys(stock.financials.views).length) {
    stock.financials = sf as unknown as StockLike['financials'];
  }
  const fin = (stock.financials ??= { symbol: stock.symbol, views: {}, defaultView: sf.defaultView });
  const views = (fin.views ??= {}) as Record<string, ViewLike>;
  const targetKey =
    fin.defaultView && views[fin.defaultView]
      ? fin.defaultView
      : sf.views[sf.defaultView]
        ? sf.defaultView
        : sf.defaultView;
  const sfViews = sf.views as Partial<Record<string, ViewLike>>;
  const srcView = sfViews[targetKey] ?? sfViews[sf.defaultView] ?? sfViews.consolidated ?? sfViews.standalone;
  if (!srcView) return false;
  if (!views[targetKey]) views[targetKey] = srcView as unknown as ViewLike;
  const target = views[targetKey] ?? { ranges: [], derived: {}, snapshot: {} };
  const metrics = (stock.metrics ??= {});
  const derived = (target.derived ??= {}) as Record<string, unknown>;
  let touched = false;
  // Backfill core ratios on the metrics blob when they were absent.
  const dSrc = srcView.derived;
  if (dSrc) {
    for (const [metricKey, derivedKey] of [
      ['roe', 'roe'],
      ['roce', 'roce'],
      ['roa', 'roa'],
      ['netMargin', 'netMargin'],
      ['operatingMargin', 'operatingMargin'],
      ['debtToEquity', 'debtToEquity'],
      ['eps', 'eps'],
    ] as const) {
      if (metrics[metricKey] == null && typeof dSrc[derivedKey] === 'number' && Number.isFinite(dSrc[derivedKey])) {
        metrics[metricKey] = Math.round((dSrc[derivedKey] as number) * 100) / 100;
        touched = true;
      }
    }
  }
  const merge = (pattern: RegExp, label: string, field: 'revenueGrowth' | 'earningsGrowth') => {
    const src = srcView.ranges?.find((r: RangeRow) => pattern.test(r.label));
    if (!src) return;
    const ranges = (target.ranges ??= []);
    let row = findRange(ranges, pattern);
    if (!row) {
      row = { label, y10: null, y5: null, y3: null, y1: null, ttm: null };
      ranges.push(row);
    }
    for (const key of ['y5', 'y3', 'y1', 'ttm'] as const) {
      if (finite(row[key]) == null && finite(src[key]) != null) {
        row[key] = src[key];
        touched = true;
      }
    }
    const value = finite(src.ttm) ?? finite(src.y1) ?? finite(row.ttm) ?? finite(row.y1);
    if (value != null) {
      const rounded = Math.round(value * 10) / 10;
      if (metrics[field] !== rounded) {
        metrics[field] = rounded;
        touched = true;
      }
      if (derived[field] !== rounded) {
        derived[field] = rounded;
        touched = true;
      }
    }
  };
  merge(/sales growth/i, 'Compounded Sales Growth', 'revenueGrowth');
  merge(/profit growth/i, 'Compounded Profit Growth', 'earningsGrowth');
  if (metrics.earningsGrowth != null) metrics.growth = metrics.earningsGrowth;
  syncPeg(stock);
  return touched;
}

/** Re-apply the publish rails after live Finology/Screener fills. A tiny-base
 *  profit growth of 18,631% or an operating margin of -4,000% fetched here
 *  would otherwise reach validate-fundamentals after heal-analysis already
 *  ran earlier in the nightly job. */
export function sanitizeAnalysisMetrics(analysis: AnalysisLike): number {
  let changed = 0;
  for (const stock of Object.values(analysis.stocks ?? {})) {
    if (!stock || typeof stock !== 'object' || !stock.metrics) continue;
    const before = JSON.stringify(stock.metrics);
    sanitizeMetricsForPublish(stock.metrics as Record<string, unknown>);
    if (JSON.stringify(stock.metrics) !== before) changed += 1;
  }
  return changed;
}

/** Apply all available consolidated entries; returns updated symbols. */
export function fillRatioGaps(
  analysis: AnalysisLike,
  artifact: RatiosArtifact,
): { updated: string[]; stillMissing: string[] } {
  const updated: string[] = [];
  for (const [symbol, stock] of Object.entries(analysis.stocks ?? {})) {
    if (!stock || typeof stock !== 'object' || !isMissingGrowth(stock)) continue;
    const entry = artifact.data?.[symbol];
    if (!entry?.cards?.length) continue;
    if (applyEntryToStock(stock, entry)) updated.push(symbol);
  }
  return { updated, stillMissing: auditRatioGaps(analysis) };
}

// ---- live Finology fetch (used only for gap symbols without a v3 artifact) ---

async function directFetch(url: string): Promise<string | null> {
  try {
    const res = await fetch(url, {
      headers: {
        'User-Agent': UA,
        Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
      },
      signal: AbortSignal.timeout(20_000),
    });
    if (!res.ok) return null;
    return await res.text();
  } catch {
    return null;
  }
}

async function curlFetch(url: string): Promise<string | null> {
  try {
    const { stdout } = await execFileAsync(
      'curl',
      ['-sS', '-L', '--max-time', '25', '-A', UA, '-H', 'Accept: text/html', url],
      { maxBuffer: 12 * 1024 * 1024 },
    );
    return stdout || null;
  } catch {
    return null;
  }
}

async function readerFetch(url: string): Promise<string | null> {
  try {
    const res = await fetch(`https://r.jina.ai/${url}`, {
      headers: {
        'User-Agent': UA,
        Accept: 'text/html',
        'X-Return-Format': 'html',
        'X-Target-Selector': '#mainContent_updAddRatios, #ratios',
      },
      signal: AbortSignal.timeout(25_000),
    });
    if (!res.ok) return null;
    const html = await res.text();
    return html.includes('id="ratios"') ? html : null;
  } catch {
    return null;
  }
}

async function fetchPage(symbol: string, consolidated: boolean): Promise<string | null> {
  const url = `https://ticker.finology.in/company/${finologySlug(symbol)}${consolidated ? '?mode=C' : ''}`;
  for (const loader of [directFetch, curlFetch, readerFetch]) {
    const html = await loader(url);
    if (html && html.includes('id="ratios"')) return html;
  }
  return null;
}

export async function fetchConsolidatedEntry(symbol: string): Promise<ArtifactEntry | null> {
  const parsedPage = async (consolidated: boolean): Promise<{ parsed: Parsed; view: 'consolidated' | 'standalone' } | null> => {
    const html = await fetchPage(symbol, consolidated);
    const parsed = html ? parseFinologyRatios(html) : null;
    return parsed ? { parsed, view: consolidated ? 'consolidated' : 'standalone' } : null;
  };
  const usable = (parsed: Parsed): boolean => {
    const marketCap = parsed.essentials.find((e) => /market cap/.test(e.key));
    if (!marketCap || (parseNumber(marketCap.value) ?? 0) <= 0) return false;
    const core = ['sales growth', 'profit growth', 'roe', 'roce']
      .map((key) => parsed.cards.find((c) => c.key === key)?.value)
      .filter((v): v is number => v != null && Number.isFinite(v));
    if (core.length >= 2 && new Set(core.map((v) => v.toFixed(2))).size === 1 && core.every((v) => v > 0)) {
      return false;
    }
    return (
      parsed.cards.some((c) => (c.value != null && c.value !== 0) || c.series.some((p) => p.value !== 0)) ||
      parsed.essentials.some((e) => parseNumber(e.value) != null && parseNumber(e.value)! > 0)
    );
  };
  let hit = await parsedPage(true);
  if (!hit || !usable(hit.parsed)) {
    const bare = await parsedPage(false);
    if (bare && (!hit || usable(bare.parsed))) hit = bare;
  }
  if (!hit) return null;
  return {
    symbol,
    asOf: hit.parsed.asOf,
    fetchedAt: new Date().toISOString(),
    version: ENTRY_VERSION,
    view: hit.view,
    cards: hit.parsed.cards,
    essentials: hit.parsed.essentials,
  };
}

async function mapLimit<T>(items: T[], limit: number, fn: (item: T) => Promise<void>): Promise<void> {
  let next = 0;
  const workers = Array.from({ length: Math.max(1, Math.min(limit, items.length)) }, async () => {
    for (;;) {
      const index = next;
      next += 1;
      if (index >= items.length) return;
      await fn(items[index]);
    }
  });
  await Promise.all(workers);
}

function writeReport(before: string[], updated: string[], after: string[], fetched: string[], failed: string[]): void {
  mkdirSync(REPORT_DIR, { recursive: true });
  const body = {
    generatedAt: new Date().toISOString(),
    missingBefore: before.length,
    updated: updated.length,
    fetched: fetched.length,
    failed: failed.length,
    stillMissing: after.length,
    symbols: { before, updated, fetched, failed, stillMissing: after },
  };
  writeFileSync(join(REPORT_DIR, 'ratio-gaps.json'), `${JSON.stringify(body, null, 2)}\n`);
  const lines = [
    '# Ratio gap audit',
    '',
    `Generated: ${body.generatedAt}`,
    '',
    `- Missing sales/profit growth before: **${before.length}**`,
    `- Fixed from consolidated Finology: **${updated.length}**`,
    `- Live fetches attempted: **${fetched.length}** (failed ${failed.length})`,
    `- Still missing: **${after.length}**`,
    '',
    '## Still missing',
    after.length ? after.map((s) => `- ${s}`).join('\n') : 'None.',
    '',
  ];
  writeFileSync(join(REPORT_DIR, 'ratio-gaps.md'), lines.join('\n'));
}

async function main(): Promise<void> {
  const analysis = JSON.parse(readFileSync(ANALYSIS_FILE, 'utf8').replace(/^\uFEFF/, '')) as AnalysisLike;
  const artifact = existsSync(RATIOS_FILE)
    ? (JSON.parse(readFileSync(RATIOS_FILE, 'utf8').replace(/^\uFEFF/, '')) as RatiosArtifact)
    : { generatedAt: new Date(0).toISOString(), data: {} };
  artifact.data ??= {};

  const before = auditRatioGaps(analysis);
  console.log(`ratio-gaps: ${analysis.stocks ? Object.keys(analysis.stocks).length : 0} stocks, ${before.length} missing sales/profit growth`);

  const needFetch = before.filter((symbol) => {
    const entry = artifact.data[symbol];
    return !entry || entry.version !== ENTRY_VERSION || !entry.view || !entry.cards?.length;
  });
  const toFetch = needFetch.slice(0, Number.isFinite(MAX_LIVE_FETCH) ? MAX_LIVE_FETCH : 160);
  const fetched: string[] = [];
  const failed: string[] = [];
  if (toFetch.length) {
    console.log(`ratio-gaps: refreshing ${toFetch.length} symbols from consolidated Finology`);
    await mapLimit(toFetch, FETCH_CONCURRENCY, async (symbol) => {
      const entry = await fetchConsolidatedEntry(symbol);
      if (entry?.cards.length) {
        artifact.data[symbol] = entry;
        artifact.generatedAt = new Date().toISOString();
        artifact.count = Object.keys(artifact.data).length;
        fetched.push(symbol);
        console.log(`ratio-gaps: ${symbol} view=${entry.view} cards=${entry.cards.length}`);
      } else {
        failed.push(symbol);
      }
      await new Promise((resolve) => setTimeout(resolve, 250));
    });
  }

  const { updated, stillMissing: afterFinology } = fillRatioGaps(analysis, artifact);
  const updatedSet = new Set(updated);
  // Companies like GVT&D have blank Finology/Screener annual growth tables
  // but populated consolidated quarterly results; derive TTM growth from those.
  const screenerCap = Number(process.env.RATIO_GAP_SCREENER_FETCH ?? 1000);
  // Fix the biggest names first so a partial run still improves the screen.
  const orderedMissing = [...afterFinology].sort(
    (a, b) => (finite(analysis.stocks?.[b]?.marketCap) ?? 0) - (finite(analysis.stocks?.[a]?.marketCap) ?? 0),
  );
  const wantScreenerFallback = orderedMissing.slice(0, Number.isFinite(screenerCap) ? screenerCap : 1000);
  const fallbackConcurrency = Number(process.env.RATIO_GAP_SCREENER_CONCURRENCY ?? 2);
  if (wantScreenerFallback.length) {
    console.log(`ratio-gaps: trying Screener consolidated fallback for ${wantScreenerFallback.length} symbols`);
    let next = 0;
    let processed = 0;
    let filled = 0;
    let consecutiveFailures = 0;
    const workers = Array.from(
      { length: Math.max(1, Math.min(Number.isFinite(fallbackConcurrency) ? fallbackConcurrency : 2, wantScreenerFallback.length)) },
      async () => {
        for (;;) {
          if (consecutiveFailures >= 40) return; // Screener blocking us: stop and retry next run
          const index = next;
          next += 1;
          if (index >= wantScreenerFallback.length) return;
          const symbol = wantScreenerFallback[index];
          const stock = analysis.stocks?.[symbol];
          if (!stock) continue;
          try {
            const sf = await fetchScreenerFundamentals(symbol, 12000, true);
            if (sf && applyScreenerFallback(stock, sf)) {
              updatedSet.add(symbol);
              filled += 1;
              consecutiveFailures = 0;
              console.log(`ratio-gaps: ${symbol} growth filled from Screener consolidated quarterly`);
            } else {
              consecutiveFailures += 1;
            }
          } catch {
            consecutiveFailures += 1;
          }
          processed += 1;
          if (processed % 25 === 0) {
            console.log(`ratio-gaps: Screener fallback ${processed}/${wantScreenerFallback.length} (${filled} filled)`);
          }
          await new Promise((resolve) => setTimeout(resolve, 180));
        }
      },
    );
    await Promise.all(workers);
  }
  const stillMissing = auditRatioGaps(analysis);
  const allUpdated = [...updatedSet];
  const sanitized = sanitizeAnalysisMetrics(analysis);
  // A live fill can add a new statement view (or change its derived ratios),
  // so rebuild the model from the selected view just like audit-basis does;
  // otherwise the page ratios and model score disagree and the post-fill
  // basis audit blocks the nightly publish.
  const healed = healAnalysis(
    analysis as unknown as Parameters<typeof healAnalysis>[0],
    artifact as unknown as Parameters<typeof healAnalysis>[1],
  );
  if (allUpdated.length || sanitized || healed.changed.length) {
    if (allUpdated.length) analysis.ratioGapsFilledAt = new Date().toISOString();
    const tmp = `${ANALYSIS_FILE}.tmp`;
    writeFileSync(tmp, `${JSON.stringify(analysis)}\n`);
    renameSync(tmp, ANALYSIS_FILE);
  }
  if (sanitized) console.log(`ratio-gaps: quarantined outliers on ${sanitized} symbols`);
  if (healed.changed.length) console.log(`ratio-gaps: rebuilt model from statements on ${healed.changed.length} symbols`);
  if (fetched.length || existsSync(RATIOS_FILE)) {
    const tmp = `${RATIOS_FILE}.tmp`;
    writeFileSync(tmp, `${JSON.stringify(artifact)}\n`);
    renameSync(tmp, RATIOS_FILE);
  }
  writeReport(before, allUpdated, stillMissing, fetched, failed);
  console.log(
    `ratio-gaps: fixed ${allUpdated.length}, refreshed ${fetched.length} (failed ${failed.length}), still missing ${stillMissing.length}`,
  );
}

const isMain = process.argv[1] !== undefined && fileURLToPath(import.meta.url) === process.argv[1];
if (isMain) {
  main().catch((error) => {
    console.error('ratio-gaps failed:', error instanceof Error ? error.message : error);
    process.exit(1);
  });
}
