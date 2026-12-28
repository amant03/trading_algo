// Shared concall merge helpers.
//
// Three producers write concall reads into frontend/public/concalls.json and
// the per-symbol frontend/public/cc/{SYMBOL}.json files:
//   * concalls.ts              — Screener transcripts / presentations (origin "screener")
//   * concalls-stockanalysis.ts — StockAnalysis.com Quartr AI summaries (origin "stockanalysis")
//   * concalls-ai.ts           — OpenRouter summaries of Screener transcripts (origin "openrouter")
//
// Entries from the richer stockanalysis/openrouter source must survive later
// Screener passes and the nightly automation's artifact union. This module is
// the single merge rule used by the TypeScript producers; persist-artifacts.mjs
// carries the same rule in plain JS for the nightly pipeline.

import { createHash } from 'crypto';

export type Origin = 'stockanalysis' | 'openrouter' | 'ai' | 'screener';

export interface ConcallSectionLike {
  heading: string;
  points: string[];
}

export interface ConcallBriefLike {
  period?: string | null;
  url: string;
  /** Official exchange/company transcript URL (kept when a summary feed wins). */
  officialUrl?: string | null;
  eventDate?: string | null;
  summary?: string;
  highlights?: string[];
  financials?: string[];
  outlook?: string[];
  risks?: string[];
  swot?: unknown;
  tone?: string;
  kind?: string;
  pptUrl?: string | null;
  recUrl?: string | null;
  /** Provenance of this read. Missing on legacy Screener entries. */
  origin?: Origin;
  source?: string;
  sourceLabel?: string | null;
  sourceUrl?: string | null;
  quarter?: string | null;
  sections?: ConcallSectionLike[];
  slidesUrl?: string | null;
  reportUrl?: string | null;
  updatedAt?: string | null;
  saId?: string | null;
}

export interface ConcallEntryLike {
  symbol: string;
  name?: string;
  checkedAt?: string;
  readAt?: string | null;
  engineVersion?: number;
  latest?: ConcallBriefLike | null;
  prior?: ConcallBriefLike | null;
  calls?: ConcallBriefLike[];
  attempts?: Record<string, number>;
  pageSeen?: boolean;
  annual?: unknown;
  rating?: unknown;
  announcements?: unknown[];
  impacts?: unknown[];
  newsMatches?: unknown[];
  transcriptUrl?: string | null;
  quarterly?: unknown;
  origin?: Origin;
  saCheckedAt?: string | null;
  aiCheckedAt?: string | null;
}

export function sha16(text: string): string {
  return createHash('sha256').update(text).digest('hex').slice(0, 16);
}

function parsePeriodTime(period: string | null | undefined): number {
  if (!period) return 0;
  const m = period.match(/([A-Za-z]{3})[a-z]*\s+(\d{4})/);
  if (!m) return 0;
  const months = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
  const month = months.indexOf(m[1].toLowerCase());
  if (month < 0) return 0;
  return Date.UTC(Number(m[2]), month, 15);
}

export function callTime(call: ConcallBriefLike): number {
  const event = call.eventDate ? Date.parse(call.eventDate) : NaN;
  if (Number.isFinite(event)) return event;
  return parsePeriodTime(call.period);
}

function originRank(origin: unknown): number {
  if (origin === 'stockanalysis') return 3;
  if (origin === 'openrouter' || origin === 'ai') return 2;
  if (origin === 'screener') return 1;
  // Legacy Screener entries without an origin field are Screener reads.
  return 1;
}

/** How rich a call read is; higher wins when two sources cover the same quarter. */
export function callRank(call: ConcallBriefLike): number {
  let score = originRank(call.origin ?? call.source) * 1000;
  if (call.sections?.length) score += 300 + call.sections.reduce((n, s) => n + (s.points?.length ?? 0), 0) * 2;
  if (Array.isArray(call.highlights)) score += call.highlights.length * 5;
  if (call.summary) score += Math.min(120, Math.floor(call.summary.length / 20));
  if (Array.isArray(call.financials)) score += call.financials.length * 3;
  if (Array.isArray(call.outlook)) score += call.outlook.length * 3;
  if (Array.isArray(call.risks)) score += call.risks.length * 3;
  return score;
}

/** True when the same earnings call is represented by two call objects. */
function sameQuarter(a: ConcallBriefLike, b: ConcallBriefLike): boolean {
  if (a.saId && b.saId && a.saId === b.saId) return true;
  if (a.url && b.url && a.url === b.url) return true;
  const ta = callTime(a);
  const tb = callTime(b);
  if (ta > 0 && tb > 0 && Math.abs(ta - tb) <= 40 * 86_400_000) {
    // Only treat as duplicate if at least one side has a real date (eventDate)
    // — two bare period labels a month apart are usually separate quarters
    // around result season only when dates exist.
    if (a.eventDate || b.eventDate) return true;
  }
  const pa = (a.period ?? '').trim().toLowerCase();
  const pb = (b.period ?? '').trim().toLowerCase();
  return Boolean(pa && pa === pb);
}

/** Merge call lists from different producers, preferring the richer read. */
export function mergeCalls(...lists: (ConcallBriefLike[] | null | undefined)[]): ConcallBriefLike[] {
  const out: ConcallBriefLike[] = [];
  for (const list of lists) {
    for (const call of list ?? []) {
      if (!call || typeof call !== 'object' || !call.url) continue;
      const idx = out.findIndex((existing) => sameQuarter(existing, call));
      if (idx < 0) {
        out.push({ ...call });
        continue;
      }
      const existing = out[idx];
      const winner = callRank(call) > callRank(existing) ? call : existing;
      const loser = winner === call ? existing : call;
      const merged: ConcallBriefLike = { ...loser, ...winner };
      // Keep companion links / screener metadata that the winner may lack.
      if (!merged.pptUrl && (existing.pptUrl || call.pptUrl)) merged.pptUrl = existing.pptUrl ?? call.pptUrl ?? null;
      if (!merged.recUrl && (existing.recUrl || call.recUrl)) merged.recUrl = existing.recUrl ?? call.recUrl ?? null;
      if (!merged.eventDate && (existing.eventDate || call.eventDate)) merged.eventDate = existing.eventDate ?? call.eventDate ?? null;
      if (!merged.period && (existing.period || call.period)) merged.period = existing.period ?? call.period ?? null;
      if (!merged.slidesUrl && (existing.slidesUrl || call.slidesUrl)) merged.slidesUrl = existing.slidesUrl ?? call.slidesUrl ?? null;
      if (!merged.reportUrl && (existing.reportUrl || call.reportUrl)) merged.reportUrl = existing.reportUrl ?? call.reportUrl ?? null;
      // A summary feed (StockAnalysis) wins on richer text but must not replace
      // the official exchange/company transcript link with its own reader URL.
      const official = (u: string | null | undefined): string | null => {
        if (!u) return null;
        return /(^|\/\/)(?:www\.)?stockanalysis\.com(?:\/|$)/i.test(u) ? null : u;
      };
      const officialWinnerUrl = official(winner.url);
      const officialLoserUrl = official(loser.url);
      const officialUrl = official(winner.officialUrl) ?? officialLoserUrl ?? official(loser.officialUrl) ?? officialWinnerUrl;
      if (officialUrl) merged.officialUrl = officialUrl;
      // Never keep third-party filing links in slides/report/transcript slots.
      if (!official(merged.slidesUrl)) {
        merged.slidesUrl = official(existing.slidesUrl) ?? official(call.slidesUrl);
      }
      if (!official(merged.reportUrl)) {
        merged.reportUrl = official(existing.reportUrl) ?? official(call.reportUrl);
      }
      if (!official(merged.pptUrl)) {
        merged.pptUrl = official(existing.pptUrl) ?? official(call.pptUrl);
      }
      if (!official(merged.recUrl)) {
        merged.recUrl = official(existing.recUrl) ?? official(call.recUrl);
      }
      // Prefer the stockanalysis / openrouter origin label when it won.
      const winnerOrigin = winner.origin ?? winner.source;
      if (winnerOrigin === 'stockanalysis' || winnerOrigin === 'openrouter' || winnerOrigin === 'ai') {
        merged.origin = winnerOrigin;
      }
      out[idx] = merged;
    }
  }
  out.sort((a, b) => callTime(b) - callTime(a));
  const seen = new Set<string>();
  return out.filter((call) => {
    const key = call.saId ? `id:${call.saId}` : `${call.period ?? ''}|${call.url}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function usableSummary(call: ConcallBriefLike | null | undefined): boolean {
  return Boolean(call?.summary && call.summary.trim().length >= 40);
}

/**
 * Keep `latest`/`prior` aligned with `calls`: only a call with a real summary
 * can be the lead brief (validate-artifacts requires latest.summary). Empty
 * placeholder calls stay in `calls` for document links, never as latest.
 */
export function normalizeConcallEntry<T extends ConcallEntryLike>(entry: T): T {
  const calls = entry.calls?.length
    ? entry.calls
    : [entry.latest, entry.prior].filter((c): c is ConcallBriefLike => Boolean(c?.url));
  const latest = calls.find((c) => usableSummary(c)) ?? null;
  const prior = latest
    ? calls.find((c) => c !== latest && usableSummary(c)) ?? calls.find((c) => c !== latest) ?? null
    : null;
  const normalized = { ...entry, calls, latest, prior };
  if (latest && !usableSummary(entry.latest)) {
    normalized.readAt = entry.readAt ?? new Date().toISOString();
  }
  return normalized;
}

/**
 * Merge a previous entry and a fresh read into one ConcallEntry.
 * Calls are unioned by quarter with the richer source winning; metadata
 * (annual report, rating, announcements, quarterly deck) prefers whichever
 * side has it. New origin/check timestamps are preserved.
 */
export function mergeConcallEntries(
  prev: ConcallEntryLike | null | undefined,
  next: ConcallEntryLike | null | undefined,
): ConcallEntryLike {
  const a = prev ?? ({ symbol: next?.symbol ?? '' } as ConcallEntryLike);
  const b = next ?? ({ symbol: a.symbol } as ConcallEntryLike);
  const prevCalls = a.calls?.length ? a.calls : [a.latest, a.prior].filter((c): c is ConcallBriefLike => Boolean(c?.url));
  const nextCalls = b.calls?.length ? b.calls : [b.latest, b.prior].filter((c): c is ConcallBriefLike => Boolean(c?.url));
  const calls = mergeCalls(prevCalls, nextCalls);
  const latest = calls.find((c) => usableSummary(c)) ?? null;
  const prior = latest ? calls.find((c) => c !== latest && usableSummary(c)) ?? calls.find((c) => c !== latest) ?? null : null;
  const pick = <T,>(x: T | null | undefined, y: T | null | undefined): T | null => {
    if (x != null && !(Array.isArray(x) && x.length === 0)) return x as T;
    return (y ?? null) as T | null;
  };
  const origins = [a.origin, b.origin, ...calls.map((c) => c.origin ?? c.source)];
  const origin =
    origins.includes('stockanalysis') ? 'stockanalysis'
      : origins.includes('openrouter') ? 'openrouter'
        : origins.includes('ai') ? 'ai'
          : 'screener';
  const maxEngine = Math.max(Number(a.engineVersion ?? 0), Number(b.engineVersion ?? 0));
  const announcements = Array.isArray(b.announcements) && b.announcements.length ? b.announcements : a.announcements ?? [];
  const impacts = Array.isArray(b.impacts) && b.impacts.length ? b.impacts : a.impacts ?? [];
  const newsMatches = Array.isArray(b.newsMatches) && b.newsMatches.length ? b.newsMatches : a.newsMatches ?? [];
  return {
    ...a,
    ...b,
    symbol: b.symbol || a.symbol,
    name: b.name || a.name || b.symbol || a.symbol,
    checkedAt: b.checkedAt || a.checkedAt || new Date().toISOString(),
    readAt: latest && usableSummary(latest) ? (b.readAt || a.readAt || new Date().toISOString()) : (a.readAt ?? b.readAt ?? null),
    engineVersion: maxEngine || b.engineVersion,
    latest,
    prior,
    calls,
    annual: pick(b.annual, a.annual) as ConcallEntryLike['annual'],
    rating: pick(b.rating, a.rating) as ConcallEntryLike['rating'],
    announcements,
    impacts,
    newsMatches,
    quarterly: pick(b.quarterly, a.quarterly) as ConcallEntryLike['quarterly'],
    transcriptUrl: b.transcriptUrl ?? a.transcriptUrl ?? null,
    origin,
    saCheckedAt: b.saCheckedAt ?? a.saCheckedAt ?? null,
    aiCheckedAt: b.aiCheckedAt ?? a.aiCheckedAt ?? null,
  };
}

/** Build a minimal entry for a symbol with no previous concall record. */
export function blankEntry(symbol: string, name: string, engineVersion: number, now = new Date().toISOString()): ConcallEntryLike {
  return {
    symbol,
    name,
    checkedAt: now,
    readAt: null,
    engineVersion,
    latest: null,
    prior: null,
    calls: [],
    attempts: {},
    pageSeen: false,
    annual: null,
    rating: null,
    announcements: [],
    impacts: [],
    newsMatches: [],
    transcriptUrl: null,
  };
}
