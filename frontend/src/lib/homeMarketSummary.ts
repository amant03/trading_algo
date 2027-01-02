import { fmt, fmtPct } from '../format';

/** Minimal quote shape shared by live snapshots and overview mover rows. */
export interface QuoteLike {
  symbol: string;
  price: number;
  changePct: number;
}

export interface BreadthCounts {
  advancing: number;
  declining: number;
  unchanged: number;
  total: number;
}

export interface MoverSelection<T extends QuoteLike> {
  gainers: T[];
  losers: T[];
  breadth: BreadthCounts;
}

export interface OverviewMarketLike {
  advancers?: number;
  decliners?: number;
  unchanged?: number;
  total?: number;
}

export interface HomeOverviewLike<T extends QuoteLike> {
  gainers?: T[] | null;
  losers?: T[] | null;
  market?: OverviewMarketLike | null;
}

function safeCount(value: number | null | undefined): number {
  return typeof value === 'number' && Number.isFinite(value) && value > 0 ? Math.round(value) : 0;
}

/** Keep usable, positively priced quotes once per symbol, preserving input order. */
export function cleanQuotes<T extends QuoteLike>(rows: readonly (T | null | undefined)[]): T[] {
  const seen = new Set<string>();
  const out: T[] = [];
  for (const row of rows) {
    if (!row) continue;
    const symbol = typeof row.symbol === 'string' ? row.symbol.trim() : '';
    if (!symbol || seen.has(symbol)) continue;
    if (typeof row.price !== 'number' || !Number.isFinite(row.price) || row.price <= 0) continue;
    if (typeof row.changePct !== 'number' || !Number.isFinite(row.changePct)) continue;
    seen.add(symbol);
    out.push(row);
  }
  return out;
}

function breadthFromClean(clean: readonly QuoteLike[]): BreadthCounts {
  let advancing = 0;
  let declining = 0;
  let unchanged = 0;
  for (const row of clean) {
    if (row.changePct > 0) advancing += 1;
    else if (row.changePct < 0) declining += 1;
    else unchanged += 1;
  }
  return { advancing, declining, unchanged, total: clean.length };
}

/** Breadth of a tracked quote sample. Counts always sum to `total`. */
export function summarizeBreadth(rows: readonly (QuoteLike | null | undefined)[]): BreadthCounts {
  return breadthFromClean(cleanQuotes(rows));
}

function breadthFromOverview(market?: OverviewMarketLike | null): BreadthCounts {
  const advancing = safeCount(market?.advancers);
  const declining = safeCount(market?.decliners);
  const unchanged = safeCount(market?.unchanged);
  return { advancing, declining, unchanged, total: advancing + declining + unchanged };
}

/**
 * Breadth for Home / Market insights: computed from the same tracked snapshot
 * list that feeds the movers tables, falling back to `overview.market` only
 * before snapshots arrive (or when a static overview artifact is the source).
 * Callers must label these counts as tracked stocks, never whole-NSE breadth.
 */
export function resolveBreadth(
  snapshots: Record<string, QuoteLike | null | undefined>,
  overviewMarket?: OverviewMarketLike | null,
): BreadthCounts {
  const clean = cleanQuotes(Object.values(snapshots ?? {}));
  if (clean.length) return breadthFromClean(clean);
  return breadthFromOverview(overviewMarket);
}

/** Largest gainers (changePct > 0) and losers (changePct < 0), deterministically sorted. */
export function selectMovers<T extends QuoteLike>(
  rows: readonly (T | null | undefined)[],
  limit = 5,
): MoverSelection<T> {
  const clean = cleanQuotes(rows);
  const n = Number.isFinite(limit) ? Math.max(0, Math.floor(limit)) : 5;
  const gainers = clean
    .filter((r) => r.changePct > 0)
    .sort((a, b) => b.changePct - a.changePct || a.symbol.localeCompare(b.symbol))
    .slice(0, n);
  const losers = clean
    .filter((r) => r.changePct < 0)
    .sort((a, b) => a.changePct - b.changePct || a.symbol.localeCompare(b.symbol))
    .slice(0, n);
  return { gainers, losers, breadth: breadthFromClean(clean) };
}

/** Home movers from snapshots, with overview mover lists as a pre-hydration fallback. */
export function selectHomeMovers<T extends QuoteLike>(
  snapshots: Record<string, T | null | undefined>,
  overview?: HomeOverviewLike<T> | null,
  limit = 5,
): MoverSelection<T> {
  const clean = cleanQuotes(Object.values(snapshots ?? {}));
  if (clean.length) return selectMovers(clean, limit);
  const fallback = selectMovers(
    [...(overview?.gainers ?? []), ...(overview?.losers ?? [])],
    limit,
  );
  return {
    gainers: fallback.gainers,
    losers: fallback.losers,
    breadth: breadthFromOverview(overview?.market),
  };
}

/** One factual sentence for the Market insights header. No mood adjectives or advice. */
export function formatMarketInsightsSummary(input: {
  niftyPrice: number | null | undefined;
  niftyChangePct: number | null | undefined;
  breadth: BreadthCounts;
}): string {
  const hasNifty =
    input.niftyPrice != null &&
    Number.isFinite(input.niftyPrice) &&
    input.niftyPrice > 0 &&
    input.niftyChangePct != null &&
    Number.isFinite(input.niftyChangePct);
  const adv = safeCount(input.breadth?.advancing);
  const dec = safeCount(input.breadth?.declining);
  const flat = safeCount(input.breadth?.unchanged);
  const total = adv + dec + flat;
  const hasBreadth = total > 0;

  if (hasNifty && hasBreadth) {
    return `Nifty 50 is at ${fmt(input.niftyPrice)} (${fmtPct(input.niftyChangePct)}), with ${adv} of ${total} tracked stocks advancing, ${dec} declining and ${flat} unchanged.`;
  }
  if (hasNifty) {
    return `Nifty 50 is at ${fmt(input.niftyPrice)} (${fmtPct(input.niftyChangePct)}), while breadth among tracked stocks is not available yet.`;
  }
  if (hasBreadth) {
    return `Of ${total} tracked stocks, ${adv} are advancing, ${dec} declining and ${flat} unchanged.`;
  }
  return 'Waiting for index and breadth quotes.';
}

/** "31 Dec 2026, 15:30" in market time (IST), from the quote timestamp rather than browser clock. */
export function formatQuoteSessionStamp(
  ts: number | null | undefined,
  timeZone = 'Asia/Kolkata',
): string | null {
  if (ts == null || !Number.isFinite(ts) || ts <= 0) return null;
  const date = new Date(ts);
  if (Number.isNaN(date.getTime())) return null;
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone,
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(date);
  const value = (type: string) => parts.find((p) => p.type === type)?.value ?? '';
  const day = value('day');
  const month = value('month');
  const year = value('year');
  const hour = value('hour');
  const minute = value('minute');
  if (!day || !month || !year || !hour || !minute) return null;
  return `${day} ${month} ${year}, ${hour}:${minute}`;
}
