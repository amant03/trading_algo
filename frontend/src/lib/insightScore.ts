// Stable inputs for the insights overall score.
//
// The gauge used to move by a point on every reload: live headlines came back
// in a different set, a credit scrape failed on one lambda and succeeded on
// the next (so that 10% weight appeared and disappeared), and the on-demand
// fundamentals rebuild replaced the published verdict and wiped management.
// These helpers freeze the flaky inputs and fill a missing management or
// credit slot from numbers already on the stock, without inventing an agency
// outlook.

import type { StockAnalysis } from '../types';
import { classifySentiment } from './sentiment';

const DAY = 12 * 60 * 60 * 1000;

export interface KeyValueStore {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

function browserStore(): KeyValueStore | null {
  try {
    if (typeof localStorage === 'undefined') return null;
    return localStorage;
  } catch {
    return null;
  }
}

export function newsTonePercent(articles: { title: string }[]): number | null {
  const seen = new Set<string>();
  let positive = 0;
  let total = 0;
  for (const article of articles) {
    const key = article.title.trim().toLowerCase();
    if (!key || seen.has(key)) continue;
    seen.add(key);
    total += 1;
    if (classifySentiment(article.title) === 'bullish') positive += 1;
  }
  if (!total) return null;
  return Math.round((positive / total) * 100);
}

/** Same tone for every reload until the 12h window ends. Order of headlines
 *  does not matter, and a later fetch cannot replace the number mid-session. */
export function stableNewsTone(
  symbol: string,
  articles: { title: string }[],
  store: KeyValueStore | null = browserStore(),
  now = Date.now(),
): number | null {
  const key = `ka-news-tone:${symbol}`;
  if (store) {
    try {
      const raw = store.getItem(key);
      if (raw) {
        const parsed = JSON.parse(raw) as { at?: number; tone?: number };
        if (typeof parsed.tone === 'number' && typeof parsed.at === 'number' && now - parsed.at < DAY) {
          return parsed.tone;
        }
      }
    } catch {
      // corrupt cache — recompute below
    }
  }
  const tone = newsTonePercent(articles);
  if (tone == null || !store) return tone;
  try {
    store.setItem(key, JSON.stringify({ at: now, tone }));
  } catch {
    // private mode / quota
  }
  return tone;
}

export interface AgencyCreditItem {
  agency: string;
  rating: string | null;
  outlook: string | null;
}

export function agencyCreditScore(sentiment: number): number {
  return Math.round(50 + sentiment * 50);
}

export function agencyCreditNote(items: AgencyCreditItem[]): string {
  return items
    .map((item) => {
      const head = [item.agency, item.rating].filter(Boolean).join(' ');
      return item.outlook ? `${head} · ${item.outlook}` : `${head} · outlook not in the filing`;
    })
    .join(', ');
}

/** Balance-sheet credit proxy used by the composite on both the ranking and
 *  the stock Insights page, so credit cannot shift when a row is opened.
 *  Not an agency outlook; the published rationales are shown separately. */
export function balanceSheetCredit(
  debtToEquity: number | null | undefined,
  currentRatio: number | null | undefined,
): { score: number; note: string } | null {
  if (typeof debtToEquity === 'number' && Number.isFinite(debtToEquity)) {
    const score = debtToEquity <= 0.3 ? 70 : debtToEquity <= 1 ? 55 : 35;
    const band = debtToEquity <= 0.3 ? 'low debt' : debtToEquity <= 1 ? 'moderate debt' : 'high debt';
    return { score, note: `Balance-sheet credit proxy · ${band} (D/E ${debtToEquity})` };
  }
  if (typeof currentRatio === 'number' && Number.isFinite(currentRatio)) {
    const score = currentRatio >= 1.5 ? 65 : currentRatio >= 1 ? 50 : 35;
    return { score, note: `Balance-sheet credit proxy · current ratio ${currentRatio}` };
  }
  return null;
}

export interface CachedRatingItem extends AgencyCreditItem {
  action?: string | null;
  sentiment?: 'positive' | 'neutral' | 'negative';
  date?: string | null;
  url?: string;
  note?: string;
}

export interface CachedRatings {
  at: number;
  score: number;
  items: CachedRatingItem[];
}

export function readRatingsCache(
  symbol: string,
  store: KeyValueStore | null = browserStore(),
  now = Date.now(),
): CachedRatings | null {
  if (!store) return null;
  try {
    const raw = store.getItem(`ka-ratings:${symbol}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as CachedRatings;
    if (!parsed?.items?.length || typeof parsed.at !== 'number' || now - parsed.at >= DAY) return null;
    if (typeof parsed.score !== 'number') return null;
    return parsed;
  } catch {
    return null;
  }
}

export function writeRatingsCache(
  symbol: string,
  body: CachedRatings,
  store: KeyValueStore | null = browserStore(),
): void {
  if (!store || !body.items.length) return;
  try {
    store.setItem(`ka-ratings:${symbol}`, JSON.stringify(body));
  } catch {
    // private mode / quota
  }
}

/** Same bands as the insights gauge: 37 is Sell, 58 is Buy. */
export function overallScoreLabel(score: number): string {
  if (score >= 70) return 'Strong Buy';
  if (score >= 58) return 'Buy';
  if (score >= 45) return 'Hold';
  if (score >= 32) return 'Sell';
  return 'Strong Sell';
}

export function scoreReadout(score: number | null): { value: string; label: string } {
  if (score == null || !Number.isFinite(score)) return { value: '—', label: 'No read' };
  const rounded = Math.round(score);
  return { value: String(rounded), label: overallScoreLabel(rounded) };
}

/** Graham's defensive value: sqrt(22.5 × EPS × book value per share). */
export function grahamNumberFrom(
  metrics: { eps?: number | null; bookValue?: number | null } | null | undefined,
): number | null {
  const eps = metrics?.eps;
  const bookValue = metrics?.bookValue;
  if (typeof eps !== 'number' || !Number.isFinite(eps) || eps <= 0) return null;
  if (typeof bookValue !== 'number' || !Number.isFinite(bookValue) || bookValue <= 0) return null;
  return Math.sqrt(22.5 * eps * bookValue);
}

/** Screener Insights view, opened on the matching comparison horizon. */
export function insightComparisonUrl(horizon: 'overall' | 'short' | 'long'): string {
  const base = '/screener?view=insights';
  return horizon === 'overall' ? base : `${base}&horizon=${horizon}`;
}

/** The six inputs behind the Insights overall score and their fixed weights. */
export const OVERALL_WEIGHTS = {
  technical: 20,
  fundamental: 25,
  credit: 10,
  news: 15,
  guidance: 10,
  sector: 20,
} as const;

/** Weighted mean over the inputs that exist; missing inputs are reweighted. */
export function weightedOverallScore(
  parts: { score: number | null | undefined; weight: number }[],
): { score: number | null; weight: number } {
  let weight = 0;
  let sum = 0;
  for (const part of parts) {
    if (part.weight <= 0 || typeof part.score !== 'number' || !Number.isFinite(part.score)) continue;
    weight += part.weight;
    sum += part.score * part.weight;
  }
  return { score: weight ? Math.round(sum / weight) : null, weight };
}

/** Published management scan when we have one. Otherwise promoter alignment
 *  only — never a fabricated "no litigation" verdict. */
export function guidanceFromAnalysis(
  analysis: Pick<StockAnalysis, 'management' | 'metrics'> | null | undefined,
): { score: number | null; note: string } {
  if (analysis?.management && typeof analysis.management.score === 'number') {
    return { score: analysis.management.score, note: `Management scan ${analysis.management.grade}` };
  }
  const ph = analysis?.metrics?.promoterHolding;
  if (ph == null || ph <= 0) return { score: null, note: 'No management scan' };
  const score = ph >= 50 ? 62 : ph < 25 ? 38 : 50;
  return { score, note: `Promoter holding ${Math.round(ph)}% · litigation scan not on file` };
}

export interface MergeAnalysisOptions {
  /** Keep the published model fields when an on-demand live relay only fills
   *  missing statements/ratios. Prevents a stock click from changing its score. */
  preserveVerdict?: boolean;
}

function screensReportMissingData(screens: unknown): boolean {
  if (!screens || typeof screens !== 'object') return false;
  return Object.values(screens as Record<string, { flags?: unknown } | undefined>).some(
    (screen) => Array.isArray(screen?.flags) && screen.flags.some((flag) => /data missing/i.test(String(flag))),
  );
}

/** True when an entry is missing the financial inputs its screens were built on. */
function lacksCoreFundamentals(entry: unknown): boolean {
  if (!entry || typeof entry !== 'object') return false;
  const record = entry as { financials?: unknown; metrics?: Record<string, unknown> };
  if ('financials' in record && !record.financials) return true;
  if (record.metrics && typeof record.metrics === 'object') {
    const roe = record.metrics.roe;
    const debt = record.metrics.debtToEquity;
    if ((roe == null || debt == null) && ('roe' in record.metrics || 'debtToEquity' in record.metrics)) return true;
  }
  return false;
}

function finiteNum(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

/** Keep the published non-zero ratio; a missing/zero value from the Yahoo
 *  relay is a "no data" sentinel and must never erase a real published
 *  figure. Genuine missing published values are filled from the relay. */
export function mergeMetrics(
  prev: Record<string, number | null> | undefined,
  incoming: Record<string, number | null> | undefined,
): Record<string, number | null> | undefined {
  if (!prev && !incoming) return prev ?? incoming;
  const out: Record<string, number | null> = { ...(incoming ?? {}) };
  for (const [key, prevRaw] of Object.entries(prev ?? {})) {
    const prevVal = finiteNum(prevRaw);
    const inVal = finiteNum(incoming?.[key]);
    if (prevVal != null && prevVal !== 0) {
      out[key] = prevVal;
    } else if (inVal != null && inVal !== 0) {
      out[key] = inVal;
    } else if (prevVal != null) {
      out[key] = prevVal;
    } else if (inVal != null) {
      out[key] = inVal;
    } else {
      out[key] = null;
    }
  }
  return out;
}

function hasStatements(entry: unknown): boolean {
  if (!entry || typeof entry !== 'object') return false;
  const fin = (entry as { financials?: { defaultView?: string; views?: Record<string, { pl?: { years?: unknown[] } }> } }).financials;
  const view = fin?.views?.[fin.defaultView ?? ''];
  return Boolean(view?.pl?.years?.length);
}

/** A live fundamentals rebuild must not blank management or nudge the
 *  published model score by a point. Larger moves (a real rerate) still apply
 *  unless the caller marks the fetch as a background fill. */
export function mergeAnalysisEntry<
  T extends Pick<StockAnalysis, 'management' | 'verdict' | 'peers'>
    & Partial<Pick<StockAnalysis, 'screens' | 'opinion'>>,
>(
  prev: T | undefined,
  incoming: T,
  options: MergeAnalysisOptions = {},
): T {
  if (!prev) return incoming;
  if (options.preserveVerdict) {
    let next = incoming;
    if (prev.management) next = { ...next, management: prev.management };
    if (prev.peers?.length) next = { ...next, peers: prev.peers };
    // Background fills are for gaps only. A relay row built from Yahoo often
    // has null/zero P/E, ROE, ROCE, book value and standalone/partial
    // statements; letting it replace the published analysis made stock pages
    // flicker from real consolidated figures to zeros.
    const prevRecord = prev as unknown as Record<string, unknown>;
    const incomingRecord = incoming as unknown as Record<string, unknown>;
    for (const key of ['name', 'sector', 'industry', 'description', 'symbol'] as const) {
      const held = prevRecord[key];
      if (typeof held === 'string' && held.trim()) {
        (next as Record<string, unknown>)[key] = held;
      }
    }
    const prevMetrics = (prev as { metrics?: Record<string, number | null> }).metrics;
    const incomingMetrics = (incoming as { metrics?: Record<string, number | null> }).metrics;
    if (prevMetrics || incomingMetrics) {
      (next as { metrics?: Record<string, number | null> }).metrics = mergeMetrics(prevMetrics, incomingMetrics);
    }
    if (typeof (prev as { price?: number }).price === 'number' && (prev as { price?: number }).price! > 0) {
      (next as { price?: number }).price = (prev as { price?: number }).price;
    }
    if (typeof (prev as { marketCap?: number | null }).marketCap === 'number' && (prev as { marketCap?: number | null }).marketCap! > 0) {
      (next as { marketCap?: number | null }).marketCap = (prev as { marketCap?: number | null }).marketCap;
    }
    const prevFin = (prev as { financials?: StockAnalysis['financials'] | null }).financials;
    const incomingFin = (incoming as { financials?: StockAnalysis['financials'] | null }).financials;
    if (prevFin && (hasStatements(prev) || !hasStatements(incoming))) {
      (next as { financials?: StockAnalysis['financials'] | null }).financials = {
        ...prevFin,
        finology: prevFin.finology ?? incomingFin?.finology ?? null,
      };
    } else if (incomingFin) {
      (next as { financials?: StockAnalysis['financials'] | null }).financials = incomingFin;
    }
    const prevReports = (prev as { reports?: unknown }).reports;
    if (prevReports && !incomingRecord.reports) {
      (next as Record<string, unknown>).reports = prevReports;
    }
    // If the published entry was built without ROE/debt (or its screens flag
    // them as missing) and the live relay now has the real data, the stale
    // screens/verdict/opinion must not be preserved — otherwise the stock
    // keeps showing "ROE data missing / debt data missing" forever.
    const missingBefore = screensReportMissingData(prev.screens);
    const missingAfter = screensReportMissingData(incoming.screens);
    const resolved =
      (missingBefore && !missingAfter) || (lacksCoreFundamentals(prev) && !lacksCoreFundamentals(incoming));
    if (prev.verdict && incoming.verdict && !resolved) next = { ...next, verdict: prev.verdict };
    if (prev.screens && !resolved) next = { ...next, screens: prev.screens };
    if (prev.opinion && !resolved) next = { ...next, opinion: prev.opinion };
    return next;
  }
  let next = incoming;
  if (prev.management && !incoming.management) {
    next = { ...next, management: prev.management };
  }
  if (prev.peers?.length && !incoming.peers?.length) {
    next = { ...next, peers: prev.peers };
  } else if (
    prev.peers?.length
    && incoming.peers?.length
    && incoming.peers.every((p) => !p.industry)
    && prev.peers.some((p) => p.industry)
  ) {
    // The live relay's peers carry no industry (its fallback rows even put
    // the market-cap bucket in `sector`); the published list is richer.
    next = { ...next, peers: prev.peers };
  }
  const prevScore = prev.verdict?.score;
  const nextScore = incoming.verdict?.score;
  if (
    typeof prevScore === 'number' &&
    typeof nextScore === 'number' &&
    Math.abs(prevScore - nextScore) <= 4 &&
    prev.verdict &&
    incoming.verdict
  ) {
    next = {
      ...next,
      verdict: {
        ...incoming.verdict,
        score: prevScore,
        grade: prev.verdict.grade,
        rating: prev.verdict.rating,
      },
    };
  }
  return next;
}
