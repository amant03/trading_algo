/**
 * Overall-score input audit + gap fill.
 *
 * The stock page's overall score blends technical, fundamental, agency credit
 * rating, news tone, management guidance and sector trend. Two inputs often
 * went missing for smaller/covered names:
 *   1. Sector trend: the sector-analysis artifact only mapped the top 8
 *      constituents per basket, so every other stock showed "No data".
 *   2. Credit ratings: the score only used a balance-sheet proxy (D/E /
 *      current ratio), which is null for banks, NBFCs and names without
 *      those ratios even when CRISIL/ICRA/CARE rate them.
 *
 * This script audits every analysis.json stock for missing score inputs,
 * maps the full covered universe into the sector baskets, and fills the
 * agency credit-rating artifact from the public, unauthenticated ratings
 * endpoint (Screener.in company page + agency rationale PDFs, cached there
 * for 12 hours). Batched and resumable: existing entries are reused until
 * CREDIT_RATINGS_TTL_DAYS old, and CREDIT_RATINGS_MAX caps network work per
 * run for the nightly workflow.
 *
 * Writes:
 *   frontend/public/credit-ratings.json  (new artifact consumed by the UI)
 *   frontend/public/sector-analysis.json (symbolSectors gap fill only)
 *
 * Run:  npx tsx scripts/ci/score-inputs.ts            # audit only
 *       npx tsx scripts/ci/score-inputs.ts --fill     # audit + populate
 */

import { existsSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { fetchScreenerFundamentals } from '../../frontend/src/lib/funda.ts';
import { buildBaskets } from './sector-baskets.ts';
import {
  agencyOf,
  aggregateSentiment,
  parseRatingDocument,
  sentimentOf,
  type AgencyRating,
  type RatingSentiment,
} from './credit-ratings.ts';

const PUB = join(process.cwd(), 'frontend', 'public');
const CREDIT_FILE = join(PUB, 'credit-ratings.json');
const SECTOR_FILE = join(PUB, 'sector-analysis.json');
const ANALYSIS_FILE = join(PUB, 'analysis.json');
const UNIVERSE_FILE = join(PUB, 'universe.json');
const TECH_FILE = join(PUB, 'tech-screen.json');
const CONCALLS_FILE = join(PUB, 'concalls.json');

const DEFAULT_API = 'https://frontend-amantiwari201608gmailcoms-projects.vercel.app';
const USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0 Safari/537.36';
// Screener renamed a few NSE tickers; keep in sync with frontend/api/macro.ts.
const SCREENER_SYMBOL_ALIASES: Record<string, string> = {
  ICICIPRULI: 'ICICILIFE',
  MAHSCOOTER: 'BAJAJNIV',
  HEG: 'HEGRAPHITE',
  TATAMOTORS: 'TMCV',
  NOVARTIND: 'EVONILE',
  SHUKRAPHAR: 'SHUKRAMED',
};

export interface CreditItem {
  agency: string;
  rating: string | null;
  outlook: string | null;
  action: string | null;
  sentiment: RatingSentiment;
  date: string | null;
  url: string;
  note: string;
}

export type CreditConfidence = 'high' | 'medium' | 'low' | 'none';

export interface CreditRecord {
  checkedAt: string;
  source: string;
  confidence: CreditConfidence;
  score: number;
  items: CreditItem[];
}

export interface CreditRatingsFile {
  generatedAt: string;
  source: string;
  method: string;
  ratings: Record<string, CreditRecord>;
}

interface AnalysisStockLite {
  symbol?: string;
  metrics?: { debtToEquity?: number | null; currentRatio?: number | null; promoterHolding?: number | null };
  verdict?: { score?: number | null } | null;
  management?: { score?: number | null } | null;
}

interface SectorAnalysisLite {
  generatedAt?: string;
  symbolSectors?: Record<string, string>;
  sectors?: { slug: string; rotationScore?: number | null }[];
}

interface TechFileLite {
  rows?: { symbol?: string; techScore?: number | null }[];
}

export interface ScoreInputAudit {
  total: number;
  technical: { covered: number; missing: number };
  fundamental: { covered: number; missing: number };
  credit: {
    covered: number;
    missing: number;
    agency: number;
    balanceSheet: number;
    missingSymbols: string[];
  };
  guidance: { covered: number; missing: number };
  sector: { covered: number; missing: number; missingSymbols: string[] };
  missingBoth: string[];
}

function finite(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

function readJson<T>(path: string): T | null {
  if (!existsSync(path)) return null;
  try {
    return JSON.parse(readFileSync(path, 'utf8')) as T;
  } catch {
    return null;
  }
}

export function confidenceOf(items: CreditItem[]): CreditConfidence {
  if (items.some((item) => item.rating && item.outlook)) return 'high';
  if (items.some((item) => item.rating || item.outlook)) return 'medium';
  if (items.some((item) => item.action)) return 'low';
  return 'none';
}

/** A record the UI can show as the credit-rating score input. */
export function hasUsableCreditRating(record: CreditRecord | null | undefined): boolean {
  if (!record || !Array.isArray(record.items)) return false;
  return record.confidence !== 'none' && record.items.some((item) => item.rating || item.outlook || item.action);
}

function hasBalanceSheetCredit(stock: AnalysisStockLite | undefined): boolean {
  const metrics = stock?.metrics ?? {};
  return finite(metrics.debtToEquity) !== null || finite(metrics.currentRatio) !== null;
}

export function auditScoreInputs(input: {
  analysis: { stocks?: Record<string, AnalysisStockLite> } | null;
  tech: TechFileLite | null;
  sectorAnalysis: SectorAnalysisLite | null;
  creditRatings: CreditRatingsFile | null;
}): ScoreInputAudit {
  const stocks = input.analysis?.stocks ?? {};
  const symbols = Object.keys(stocks);
  const techBySymbol = new Map<string, number | null>();
  for (const row of input.tech?.rows ?? []) {
    if (row?.symbol) techBySymbol.set(String(row.symbol).trim().toUpperCase(), finite(row.techScore));
  }
  const sectorScoreBySlug = new Map<string, number>();
  for (const row of input.sectorAnalysis?.sectors ?? []) {
    const score = finite(row.rotationScore);
    if (row?.slug && score !== null) sectorScoreBySlug.set(row.slug, score);
  }
  const symbolSectors = input.sectorAnalysis?.symbolSectors ?? {};
  const ratings = input.creditRatings?.ratings ?? {};

  const audit: ScoreInputAudit = {
    total: symbols.length,
    technical: { covered: 0, missing: 0 },
    fundamental: { covered: 0, missing: 0 },
    credit: { covered: 0, missing: 0, agency: 0, balanceSheet: 0, missingSymbols: [] },
    guidance: { covered: 0, missing: 0 },
    sector: { covered: 0, missing: 0, missingSymbols: [] },
    missingBoth: [],
  };
  const missingCredit = new Set<string>();
  const missingSector = new Set<string>();

  for (const key of symbols) {
    const sym = key.trim().toUpperCase();
    const stock = stocks[key];
    const techRow = techBySymbol.get(sym);
    if (techRow != null) audit.technical.covered += 1;
    else audit.technical.missing += 1;

    if (finite(stock?.verdict?.score) !== null) audit.fundamental.covered += 1;
    else audit.fundamental.missing += 1;

    const agency = hasUsableCreditRating(ratings[sym]);
    if (agency) {
      audit.credit.covered += 1;
      audit.credit.agency += 1;
    } else if (hasBalanceSheetCredit(stock)) {
      audit.credit.covered += 1;
      audit.credit.balanceSheet += 1;
    } else {
      audit.credit.missing += 1;
      audit.credit.missingSymbols.push(sym);
      missingCredit.add(sym);
    }

    const guidanceCovered =
      finite(stock?.management?.score) !== null ||
      (finite(stock?.metrics?.promoterHolding) ?? 0) > 0;
    if (guidanceCovered) audit.guidance.covered += 1;
    else audit.guidance.missing += 1;

    const slug = symbolSectors[sym];
    if (slug && sectorScoreBySlug.has(slug)) audit.sector.covered += 1;
    else {
      audit.sector.missing += 1;
      audit.sector.missingSymbols.push(sym);
      missingSector.add(sym);
    }
  }

  for (const sym of missingCredit) {
    if (missingSector.has(sym)) audit.missingBoth.push(sym);
  }
  return audit;
}

export function normalizeRatingItems(raw: unknown): CreditItem[] {
  if (!Array.isArray(raw)) return [];
  const out: CreditItem[] = [];
  for (const entry of raw) {
    if (!entry || typeof entry !== 'object') continue;
    const row = entry as Record<string, unknown>;
    const agency = typeof row.agency === 'string' && row.agency.trim() ? row.agency.trim() : '';
    if (!agency) continue;
    const rating = typeof row.rating === 'string' && row.rating.trim() ? row.rating.trim() : null;
    const outlook = typeof row.outlook === 'string' && row.outlook.trim() ? row.outlook.trim() : null;
    const action = typeof row.action === 'string' && row.action.trim() ? row.action.trim() : null;
    if (!rating && !outlook && !action) continue;
    const sentimentRaw = row.sentiment;
    const sentiment: RatingSentiment =
      sentimentRaw === 'positive' || sentimentRaw === 'neutral' || sentimentRaw === 'negative'
        ? sentimentRaw
        : sentimentOf(action, outlook);
    const url = typeof row.url === 'string' ? row.url : '';
    const date = typeof row.date === 'string' ? row.date : null;
    const note = typeof row.note === 'string' ? row.note : '';
    out.push({ agency, rating, outlook, action, sentiment, date, url, note });
  }
  return out;
}

/** Convert one `/api/macro?ratings=SYMBOL` response into a stored record. */
export function ratingRecordFromApi(body: unknown, checkedAt = new Date().toISOString()): CreditRecord {
  if (!body || typeof body !== 'object') throw new Error('ratings response is not an object');
  const record = body as Record<string, unknown>;
  if (typeof record.error === 'string' && record.error.trim()) {
    throw new Error(`ratings endpoint error: ${record.error}`);
  }
  const items = normalizeRatingItems(record.items);
  const score =
    typeof record.score === 'number' && Number.isFinite(record.score)
      ? Math.max(-1, Math.min(1, record.score))
      : aggregateSentiment(items as unknown as AgencyRating[]);
  return {
    checkedAt,
    source: 'Screener.in company documents + agency rationale PDFs (via public /api/macro?ratings=)',
    confidence: confidenceOf(items),
    score,
    items,
  };
}

function mapConcallAction(action: string | null | undefined): string | null {
  const text = String(action ?? '').trim().toLowerCase();
  if (!text) return null;
  if (/downgrad/.test(text)) return 'Downgraded';
  if (/upgrad/.test(text)) return 'Upgraded';
  if (/affirm|reaffirm|re-affirm/.test(text)) return 'Reaffirmed';
  if (/assign/.test(text)) return 'Assigned';
  if (/withdraw/.test(text)) return 'Withdrawn';
  if (/revis/.test(text)) return 'Revised';
  if (/watch/.test(text)) return 'On watch';
  return action ? action.charAt(0).toUpperCase() + action.slice(1) : null;
}

/** Fallback from concalls.json's Screener credit-rating section. */
export function concallRatingRecord(entry: unknown, symbol: string, checkedAt: string): CreditRecord | null {
  if (!entry || typeof entry !== 'object') return null;
  const rating = (entry as { rating?: Record<string, unknown> | null }).rating;
  if (!rating || typeof rating !== 'object' || typeof rating.url !== 'string' || !rating.url) return null;
  const label = typeof rating.label === 'string' ? rating.label : '';
  const agency =
    /crisil/i.test(label)
      ? 'CRISIL'
      : /icra/i.test(label)
        ? 'ICRA'
        : /care/i.test(label)
          ? 'CARE'
          : /india ratings/i.test(label)
            ? 'India Ratings'
            : agencyOf(rating.url);
  const summary = typeof rating.summary === 'string' ? rating.summary : '';
  const parsed = parseRatingDocument(agency, summary, label || `${agency} rating`, rating.url, typeof rating.date === 'string' ? rating.date : null);
  const action = parsed.action ?? mapConcallAction(typeof rating.action === 'string' ? rating.action : null);
  const outlook = parsed.outlook;
  const item: CreditItem = {
    agency,
    rating: parsed.rating,
    outlook,
    action,
    sentiment: sentimentOf(action, outlook),
    date: typeof rating.date === 'string' ? rating.date : null,
    url: rating.url,
    note: label || `Credit rating for ${symbol}`,
  };
  if (!item.rating && !item.outlook && !item.action) return null;
  return {
    checkedAt,
    source: 'Screener.in credit-ratings section (concalls.json)',
    confidence: confidenceOf([item]),
    score: aggregateSentiment([item]),
    items: [item],
  };
}

export function mergeCreditRatings(
  existing: CreditRatingsFile | null,
  updates: Record<string, CreditRecord>,
  now = new Date().toISOString(),
): CreditRatingsFile {
  const ratings: Record<string, CreditRecord> = { ...(existing?.ratings ?? {}) };
  for (const [symbol, record] of Object.entries(updates)) {
    const key = symbol.trim().toUpperCase();
    if (key) ratings[key] = record;
  }
  return {
    generatedAt: now,
    source:
      'Screener.in credit-rating documents + CRISIL/ICRA/CARE/India Ratings rationale pages (unauthenticated, parsed from agency text)',
    method:
      'Per-agency latest rating/outlook/action; sentiment aggregate -1..1 (downgrade/negative = -1, upgrade/positive = +1, stable/reaffirmed = 0); confidence reflects whether grade and outlook were both parsed.',
    ratings,
  };
}

function applySectorMapping(now = new Date().toISOString()): { mapped: number; added: number; updated: boolean } {
  const analysis = readJson<{ stocks?: Record<string, AnalysisStockLite & { name?: string; sector?: string; industry?: string; marketCap?: number | null }> }>(ANALYSIS_FILE);
  const sectorAnalysis = readJson<SectorAnalysisLite & Record<string, unknown>>(SECTOR_FILE);
  const universe = readJson<{ stocks?: { symbol?: string; exchange?: string | null }[] }>(UNIVERSE_FILE);
  if (!analysis?.stocks || !sectorAnalysis) return { mapped: 0, added: 0, updated: false };
  const nse = new Set(
    (universe?.stocks ?? [])
      .filter((s) => s.exchange === 'NSE' || s.exchange == null)
      .map((s) => String(s.symbol ?? '').trim().toUpperCase())
      .filter(Boolean),
  );
  const rows = Object.entries(analysis.stocks).map(([key, stock]) => ({
    ...stock,
    symbol: String(stock?.symbol ?? key).trim().toUpperCase(),
  }));
  const { symbolSectors } = buildBaskets(rows, nse);
  const previous = sectorAnalysis.symbolSectors ?? {};
  const merged: Record<string, string> = { ...previous, ...symbolSectors };
  const before = Object.keys(previous).length;
  const after = Object.keys(merged).length;
  const changed = JSON.stringify(merged) !== JSON.stringify(previous);
  if (changed) {
    sectorAnalysis.symbolSectors = merged;
    sectorAnalysis.symbolSectorsUpdatedAt = now;
    writeFileSync(SECTOR_FILE, JSON.stringify(sectorAnalysis));
  }
  return { mapped: Object.keys(symbolSectors).length, added: Math.max(0, after - before), updated: changed };
}

const sleep = (ms: number) => new Promise((resolvePromise) => setTimeout(resolvePromise, ms));

async function fetchRatingRecord(
  symbol: string,
  apiBase: string,
  timeoutMs: number,
  attempts = 2,
): Promise<CreditRecord> {
  const url = `${apiBase.replace(/\/$/, '')}/api/macro?ratings=${encodeURIComponent(symbol)}`;
  let lastError: unknown = null;
  for (let attempt = 1; attempt <= attempts; attempt += 1) {
    try {
      const res = await fetch(url, {
        headers: { 'User-Agent': USER_AGENT, Accept: 'application/json' },
        signal: AbortSignal.timeout(timeoutMs),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const body = (await res.json()) as unknown;
      return ratingRecordFromApi(body);
    } catch (error) {
      lastError = error;
      if (attempt < attempts) await sleep(1500 * attempt);
    }
  }
  throw lastError instanceof Error ? lastError : new Error('ratings fetch failed');
}

function isFresh(
  record: CreditRecord | undefined,
  nowMs: number,
  ttlMs: number,
  emptyTtlMs: number,
): boolean {
  if (!record?.checkedAt) return false;
  const at = Date.parse(record.checkedAt);
  if (!Number.isFinite(at)) return false;
  // An empty lookup is not as settled as a parsed rating: retry it on the
  // short TTL so a transient timeout / JS-only agency page heals next run.
  const age = nowMs - at;
  return hasUsableCreditRating(record) ? age < ttlMs : age < emptyTtlMs;
}

async function fillCreditRatings(): Promise<void> {
  const analysis = readJson<{ stocks?: Record<string, AnalysisStockLite> }>(ANALYSIS_FILE);
  if (!analysis?.stocks) throw new Error(`${ANALYSIS_FILE} is missing — cannot audit/fill credit ratings`);
  const concalls = readJson<{ data?: Record<string, unknown> }>(CONCALLS_FILE);
  const existing = readJson<CreditRatingsFile>(CREDIT_FILE);
  const symbols = Object.keys(analysis.stocks).map((key) => key.trim().toUpperCase()).filter(Boolean);
  const nowMs = Date.now();
  const ttlMs = Math.max(1, Number(process.env.CREDIT_RATINGS_TTL_DAYS ?? 7)) * 86_400_000;
  const emptyTtlMs = Math.max(0.25, Number(process.env.CREDIT_RATINGS_EMPTY_TTL_DAYS ?? 2)) * 86_400_000;
  const max = Number(process.env.CREDIT_RATINGS_MAX ?? 150);
  const concurrency = Math.max(1, Math.min(8, Number(process.env.CREDIT_RATINGS_CONCURRENCY ?? 3)));
  const gapMs = Math.max(0, Number(process.env.CREDIT_RATINGS_GAP_MS ?? 300));
  const timeoutMs = Math.max(5_000, Number(process.env.CREDIT_RATINGS_TIMEOUT_MS ?? 30_000));
  const apiBase = process.env.CREDIT_RATINGS_API || DEFAULT_API;

  const updates: Record<string, CreditRecord> = {};
  const priority: { symbol: string; rank: number; checkedAt: string }[] = [];
  let skippedFresh = 0;
  for (const symbol of symbols) {
    const record = existing?.ratings?.[symbol];
    if (isFresh(record, nowMs, ttlMs, emptyTtlMs)) {
      skippedFresh += 1;
      continue;
    }
    const usable = hasUsableCreditRating(record);
    // Highest priority: no usable agency rating and no balance-sheet proxy
    // (the visible "No data" cases). Then never-fetched names, then empty
    // lookups due for retry, then stale parsed ratings.
    const rank = !usable && !hasBalanceSheetCredit(analysis.stocks[symbol]) ? 0 : !record ? 1 : !usable ? 2 : 3;
    priority.push({ symbol, rank, checkedAt: record?.checkedAt ?? '' });
  }
  priority.sort((a, b) => a.rank - b.rank || a.checkedAt.localeCompare(b.checkedAt));
  const queue = (max > 0 ? priority.slice(0, max) : priority).map((row) => row.symbol);
  console.log(
    `score-inputs: credit ratings ${symbols.length} symbols · fresh=${skippedFresh} · queued=${queue.length} · concurrency=${concurrency}`,
  );

  let fetched = 0;
  let empty = 0;
  let failed = 0;
  let fromConcall = 0;
  let cursor = 0;

  const persist = () => {
    const merged = mergeCreditRatings(existing, updates);
    const tmp = `${CREDIT_FILE}.tmp`;
    writeFileSync(tmp, JSON.stringify(merged));
    renameSync(tmp, CREDIT_FILE);
  };

  const worker = async () => {
    while (cursor < queue.length) {
      const symbol = queue[cursor];
      cursor += 1;
      try {
        let record = await fetchRatingRecord(symbol, apiBase, timeoutMs);
        if (record.confidence === 'none') {
          const fallback = concallRatingRecord(concalls?.data?.[symbol], symbol, new Date().toISOString());
          if (fallback) {
            record = fallback;
            fromConcall += 1;
          }
        }
        updates[symbol] = record;
        if (record.confidence === 'none') empty += 1;
        else fetched += 1;
      } catch (error) {
        failed += 1;
        const fallback = concallRatingRecord(concalls?.data?.[symbol], symbol, new Date().toISOString());
        if (fallback) {
          updates[symbol] = fallback;
          fromConcall += 1;
        } else if (failed <= 5) {
          console.warn(`score-inputs: ${symbol} failed — ${error instanceof Error ? error.message : String(error)}`);
        }
      }
      const done = fetched + empty + failed;
      if (done % 25 === 0) {
        persist();
        console.log(`score-inputs: ${done}/${queue.length} fetched=${fetched} empty=${empty} failed=${failed}`);
      }
      if (gapMs) await sleep(gapMs);
    }
  };

  if (queue.length) {
    await Promise.all(Array.from({ length: Math.min(concurrency, queue.length) }, () => worker()));
  }
  persist();
  console.log(
    `score-inputs: credit fill done — rated=${fetched} empty=${empty} failed=${failed} concallFallback=${fromConcall} stored=${Object.keys(updates).length}`,
  );
}

function sourceMetric(value: unknown): number | null {
  const n = finite(value);
  return n == null ? null : Math.round(n * 100) / 100;
}

type ScreenerParsed = NonNullable<Awaited<ReturnType<typeof fetchScreenerFundamentals>>>;

function proxyFromScreener(sf: ScreenerParsed): { de: number | null; cr: number | null } {
  let de: number | null = null;
  let cr: number | null = null;
  const views = sf.views as Record<
    string,
    {
      derived?: Record<string, unknown>;
      bs?: { rows?: { key?: string }[] };
    } | undefined
  >;
  for (const view of Object.values(views)) {
    const derived = view?.derived;
    de ??= sourceMetric(derived?.debtToEquity);
    cr ??= sourceMetric(derived?.currentRatio);
    if (de == null) {
      const byYear = Array.isArray(derived?.byYear)
        ? (derived?.byYear as { netWorth?: unknown; totalDebt?: unknown }[])
        : [];
      for (let i = byYear.length - 1; i >= 0; i -= 1) {
        const netWorth = finite(byYear[i]?.netWorth);
        const totalDebt = finite(byYear[i]?.totalDebt);
        if (netWorth != null && netWorth !== 0 && totalDebt != null) {
          de = sourceMetric(totalDebt / netWorth);
          break;
        }
      }
    }
    if (de == null) {
      // Some debt-free companies omit the Borrowings row from their balance
      // sheet. With net worth present and no debt line anywhere, debt is zero.
      const rows = view?.bs?.rows ?? [];
      const hasDebtRow = rows.some((row) => /^(borrowings?|total debt)$/.test(String(row?.key ?? '')));
      const netWorth = finite(derived?.netWorth);
      if (!hasDebtRow && rows.length > 0 && netWorth != null && netWorth > 0) de = 0;
    }
  }
  return { de, cr };
}

/**
 * Last mile for the credit input: when neither an agency rating nor a
 * balance-sheet proxy exists, read the Screener consolidated statement and
 * store its D/E (or current ratio) on the analysis entry. Unrated, debt-free
 * names (COLPAL, IEX, ...) then get the honest low-debt proxy instead of
 * showing "No data — weight redistributed" in the overall score.
 */
async function fillBalanceSheetCreditInputs(): Promise<void> {
  const analysis = readJson<{ stocks?: Record<string, AnalysisStockLite> }>(ANALYSIS_FILE);
  if (!analysis?.stocks) return;
  const stocks = analysis.stocks;
  const credit = readJson<CreditRatingsFile>(CREDIT_FILE);
  const keyBySymbol = new Map<string, string>();
  for (const key of Object.keys(stocks)) keyBySymbol.set(key.trim().toUpperCase(), key);
  const targets: string[] = [];
  for (const [sym, key] of keyBySymbol) {
    const stock = stocks[key];
    if (!hasUsableCreditRating(credit?.ratings?.[sym]) && !hasBalanceSheetCredit(stock)) targets.push(sym);
  }
  if (!targets.length) {
    console.log('score-inputs: balance-sheet credit inputs already covered');
    return;
  }
  const concurrency = Math.max(1, Math.min(6, Number(process.env.CREDIT_PROXY_CONCURRENCY ?? 2)));
  const gapMs = Math.max(0, Number(process.env.CREDIT_PROXY_GAP_MS ?? 300));
  const changed: string[] = [];
  let failed = 0;
  let cursor = 0;
  console.log(
    `score-inputs: reading Screener statements for ${targets.length} stocks without agency rating or balance-sheet proxy`,
  );
  const worker = async () => {
    while (cursor < targets.length) {
      const sym = targets[cursor];
      cursor += 1;
      const stock = stocks[keyBySymbol.get(sym)!];
      const lookup = SCREENER_SYMBOL_ALIASES[sym] ?? sym;
      let de: number | null = null;
      let cr: number | null = null;
      for (let attempt = 1; attempt <= 2 && de == null && cr == null; attempt += 1) {
        try {
          const sf = await fetchScreenerFundamentals(lookup, 20_000, true);
          if (sf) {
            const proxy = proxyFromScreener(sf);
            de ??= proxy.de;
            cr ??= proxy.cr;
          }
        } catch {
          // retry below
        }
        if (de == null && cr == null && attempt < 2) await sleep(1200);
      }
      if (de != null || cr != null) {
        const metrics = (stock.metrics ??= {});
        if (de != null) metrics.debtToEquity = de;
        if (cr != null && finite(metrics.currentRatio) == null) metrics.currentRatio = cr;
        changed.push(sym);
      } else {
        failed += 1;
      }
      if (gapMs) await sleep(gapMs);
      if ((changed.length + failed) % 25 === 0) {
        console.log(`score-inputs: balance-sheet proxy ${changed.length + failed}/${targets.length} filled=${changed.length}`);
      }
    }
  };
  await Promise.all(Array.from({ length: Math.min(concurrency, targets.length) }, () => worker()));
  if (changed.length) {
    const tmp = `${ANALYSIS_FILE}.tmp`;
    writeFileSync(tmp, `${JSON.stringify(analysis)}\n`);
    renameSync(tmp, ANALYSIS_FILE);
  }
  console.log(
    `score-inputs: balance-sheet proxy done — filled=${changed.length} failed=${failed}${failed ? ` [${targets.filter((s) => !changed.includes(s)).slice(0, 12).join(', ')}${failed > 12 ? ', …' : ''}]` : ''}`,
  );
}

function printAudit(label: string, audit: ScoreInputAudit): void {
  console.log(
    `score-inputs: ${label} — stocks=${audit.total} · technical=${audit.technical.covered}/${audit.total} · fundamental=${audit.fundamental.covered}/${audit.total} · credit=${audit.credit.covered}/${audit.total} (agency=${audit.credit.agency}, balanceSheet=${audit.credit.balanceSheet}) · guidance=${audit.guidance.covered}/${audit.total} · sector=${audit.sector.covered}/${audit.total}`,
  );
  if (audit.credit.missing || audit.sector.missing) {
    console.log(
      `score-inputs: ${label} missing — credit=${audit.credit.missing} [${audit.credit.missingSymbols.slice(0, 12).join(', ')}${audit.credit.missing > 12 ? ', …' : ''}] · sector=${audit.sector.missing} [${audit.sector.missingSymbols.slice(0, 12).join(', ')}${audit.sector.missing > 12 ? ', …' : ''}] · both=${audit.missingBoth.length}`,
    );
  }
}

function runAudit(): ScoreInputAudit {
  return auditScoreInputs({
    analysis: readJson(ANALYSIS_FILE),
    tech: readJson(TECH_FILE),
    sectorAnalysis: readJson(SECTOR_FILE),
    creditRatings: readJson(CREDIT_FILE),
  });
}

async function main(): Promise<void> {
  const fill = process.argv.includes('--fill');
  if (!fill) {
    const audit = runAudit();
    printAudit('audit', audit);
    return;
  }
  printAudit('before', runAudit());
  const sector = applySectorMapping();
  if (sector.mapped) {
    console.log(
      `score-inputs: sector mapping — mapped=${sector.mapped} added=${sector.added} updated=${sector.updated}`,
    );
  }
  await fillCreditRatings();
  await fillBalanceSheetCreditInputs();
  printAudit('after', runAudit());
}

const invokedDirectly =
  process.argv[1] != null && resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (invokedDirectly) {
  main().catch((error) => {
    console.error('score-inputs failed:', error instanceof Error ? error.message : error);
    process.exitCode = 1;
  });
}
