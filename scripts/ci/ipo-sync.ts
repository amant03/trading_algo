// Daily IPO sync: refresh the official NSE/BSE listing universe, then bring
// newly listed IPOs straight into analyst coverage instead of leaving them
// stranded at the back of the 40/night market-cap batch.
//
// Runs before the deep nightly automation (see .github/workflows/ipo-sync.yml)
// so the refreshed universe.json and analysis.json are picked up by the
// fundamentals, sectors, news and signals steps. The website reads both files
// from automation-data, so new listings show up without a redeploy.
//
// Env knobs:
//   IPO_RECENT_DAYS  listing-date window treated as a new IPO (default 180)
//   IPO_SYNC_MAX     max symbols imported in one run (default 120)
//   IPO_SYNC_GAP_MS  pause between symbols (default 150)
//
// Writes:
//   frontend/public/universe.json  (fresh NSE+BSE listing book)
//   frontend/public/analysis.json  (new IPO entries merged into carried file)

import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  buildUniverse,
  type Stock,
  type Universe,
} from './universe.ts';
import {
  emptyMetrics,
  applyYahoo,
  applyScreener,
  fetchRealFundamentals,
  makeYahoo,
  buildEntry,
  extractCompanion,
  type AnalysisEntry,
  type ScreenerFundamentals,
} from '../../frontend/src/lib/funda.js';

const PUB = join(process.cwd(), 'frontend', 'public');
const UNIVERSE_FILE = join(PUB, 'universe.json');
const ANALYSIS_FILE = join(PUB, 'analysis.json');
const RECENT_DAYS = Number(process.env.IPO_RECENT_DAYS ?? '180');
const MAX = Number(process.env.IPO_SYNC_MAX ?? '120');
const GAP_MS = Number(process.env.IPO_SYNC_GAP_MS ?? '150');
const DAY_MS = 86_400_000;

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export interface IpoCandidate {
  symbol: string;
  name: string;
  exchange: 'NSE' | 'BSE';
  listedAt?: string | null;
  mktCap?: number | null;
  /** most recent listing date in ms (0 when the source gave none) */
  recentAt: number;
  reason: 'recent' | 'new-nse';
}

/**
 * Pick uncovered symbols that are either recently listed (by official NSE
 * listing date) or newly appeared in the NSE book since the previous universe.
 * BSE-only additions without a listing date are left to the nightly coverage
 * batch so BSE mutual-fund schemes are not pulled into stock coverage.
 */
export function selectIpoCandidates(
  stocks: Stock[],
  covered: Set<string>,
  opts: { now: number; recentDays: number; previousSymbols: Set<string> },
): IpoCandidate[] {
  const cutoff = opts.now - opts.recentDays * DAY_MS;
  const out: IpoCandidate[] = [];
  for (const s of stocks) {
    if (!s?.symbol) continue;
    const symbol = s.symbol.toUpperCase();
    if (covered.has(symbol)) continue;
    const recentAt = s.listedAt ? Date.parse(s.listedAt) : NaN;
    const validDate = Number.isFinite(recentAt);
    const recent = validDate && recentAt >= cutoff;
    const newlyAppearedNse =
      opts.previousSymbols.size > 0 &&
      s.exchange === 'NSE' &&
      !opts.previousSymbols.has(symbol);
    if (!recent && !newlyAppearedNse) continue;
    out.push({
      symbol,
      name: s.name,
      exchange: s.exchange,
      listedAt: s.listedAt ?? null,
      mktCap: s.mktCap ?? null,
      recentAt: validDate ? recentAt : 0,
      reason: recent ? 'recent' : 'new-nse',
    });
  }
  return out.sort(
    (a, b) =>
      b.recentAt - a.recentAt ||
      (b.mktCap ?? 0) - (a.mktCap ?? 0) ||
      a.symbol.localeCompare(b.symbol),
  );
}

function readJson<T>(path: string): T | null {
  if (!existsSync(path)) return null;
  try {
    return JSON.parse(readFileSync(path, 'utf8')) as T;
  } catch {
    return null;
  }
}

async function importCandidate(
  yahoo: Awaited<ReturnType<typeof makeYahoo>>,
  candidate: IpoCandidate,
): Promise<{ ok: true; entry: AnalysisEntry } | { ok: false; reason: string }> {
  const m = emptyMetrics(candidate.symbol, { name: candidate.name });
  let yahooData: Record<string, any> | null = null;
  if (yahoo.ok) {
    try {
      yahooData = await yahoo.quoteSummary(`${candidate.symbol}.NS`);
      applyYahoo(m, yahooData);
    } catch {
      yahooData = null;
    }
  }
  if (!(m.price > 0)) return { ok: false, reason: 'no-price' };

  let sf: ScreenerFundamentals | null = null;
  try {
    sf = await fetchRealFundamentals(candidate.symbol);
  } catch {
    sf = null;
  }
  if (sf) applyScreener(m, sf);

  // Fresh listings often have no book value yet (Yahoo returns pb=0) or wild
  // first-quarter ratios. Quarantine impossible values before buildEntry so
  // the same validate-fundamentals gate that runs nightly accepts the entry.
  // Test the rounded values because that is what the stored artifact carries.
  const r2 = (v: number) => Math.round(v * 100) / 100;
  const r1 = (v: number) => Math.round(v * 10) / 10;
  if (m.pe != null && (!Number.isFinite(m.pe) || r2(m.pe) === 0 || r2(m.pe) > 10000)) m.pe = null;
  if (m.pb != null && (!Number.isFinite(m.pb) || r2(m.pb) <= 0 || r2(m.pb) > 200)) m.pb = null;
  for (const k of ['netMargin', 'operatingMargin', 'grossMargin'] as const) {
    const v = m[k];
    if (v != null && (!Number.isFinite(v) || r1(v) < -100 || r1(v) > 100)) m[k] = null;
  }
  for (const k of ['growth', 'earningsGrowth', 'revenueGrowth'] as const) {
    const v = m[k];
    if (v != null && (!Number.isFinite(v) || Math.abs(r1(v)) > 10000)) m[k] = null;
  }

  const companion = extractCompanion(yahooData);
  const entry = buildEntry({
    symbol: candidate.symbol,
    name: m.name || candidate.name,
    m,
    price: m.price,
    financials: sf,
    quarterEnd: companion.quarterEnd,
  });
  return { ok: true, entry };
}

async function main(): Promise<void> {
  const previous = readJson<Universe>(UNIVERSE_FILE);
  const { universe, newSymbols, bseSource } = await buildUniverse(previous);

  mkdirSync(PUB, { recursive: true });
  const universeTmp = `${UNIVERSE_FILE}.tmp`;
  writeFileSync(universeTmp, JSON.stringify(universe));
  renameSync(universeTmp, UNIVERSE_FILE);

  const analysis = readJson<{ generatedAt?: string; stocks?: Record<string, any>; [k: string]: unknown }>(ANALYSIS_FILE);
  if (!analysis) throw new Error('analysis.json not found - pre-stage the previous analyst model before ipo-sync');
  const stocks = analysis.stocks ?? {};
  const covered = new Set(Object.keys(stocks).map((s) => s.toUpperCase()));
  const previousSymbols = new Set(
    (previous?.stocks ?? []).map((s) => String(s.symbol ?? '').toUpperCase()),
  );
  const candidates = selectIpoCandidates(universe.stocks, covered, {
    now: Date.now(),
    recentDays: Number.isFinite(RECENT_DAYS) ? RECENT_DAYS : 180,
    previousSymbols,
  });
  const batch = candidates.slice(0, Math.max(0, Number.isFinite(MAX) ? MAX : 120));

  console.log(
    `ipo-sync: universe ${universe.count} (NSE ${universe.counts.nse} / BSE ${universe.counts.bse}, bse=${bseSource}) · new=${newSymbols.length} · candidates=${candidates.length} · importing=${batch.length}`,
  );

  const yahoo = await makeYahoo();
  const added: string[] = [];
  const skipped: string[] = [];
  for (const candidate of batch) {
    try {
      const result = await importCandidate(yahoo, candidate);
      if (result.ok) {
        stocks[candidate.symbol] = result.entry;
        added.push(candidate.symbol);
        console.log(
          `  + ${candidate.symbol} (${candidate.exchange}, listed ${candidate.listedAt ?? 'n/a'}) ${candidate.name}`,
        );
      } else {
        skipped.push(`${candidate.symbol}:${result.reason}`);
      }
    } catch (err) {
      skipped.push(`${candidate.symbol}:${err instanceof Error ? err.message : String(err)}`);
    }
    if (GAP_MS > 0) await sleep(GAP_MS);
  }

  analysis.stocks = stocks;
  if (added.length > 0) {
    analysis.generatedAt = new Date().toISOString();
    analysis.universe = Object.keys(stocks).length;
    const analysisTmp = `${ANALYSIS_FILE}.tmp`;
    writeFileSync(analysisTmp, JSON.stringify(analysis));
    renameSync(analysisTmp, ANALYSIS_FILE);
  }

  console.log(
    `ipo-sync: added=${added.length}${added.length ? ` (${added.join(', ')})` : ''} · skipped=${skipped.length}` +
      (skipped.length ? ` (${skipped.slice(0, 12).join(', ')})` : ''),
  );
}

const isMain = process.argv[1] !== undefined && fileURLToPath(import.meta.url) === process.argv[1];
if (isMain) {
  main().catch((e) => {
    console.error('ipo-sync failed:', e instanceof Error ? e.message : e);
    process.exit(1);
  });
}
