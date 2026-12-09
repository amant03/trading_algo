/**
 * Price-movement and key-issue helpers for the stock overview.
 *
 * The input is the same daily OHLCV the chart already loads, plus the nightly
 * analysis record, the BSE concall read and recent headlines. Everything is
 * derived locally — no third-party page scrape.
 */

import type { ConcallEntry, HistoryRow, NewsArticle, StockAnalysis } from '../types';
import { classifySentiment } from './sentiment';

export interface PriceMove {
  date: string;
  close: number;
  changePct: number;
  volumeRatio: number | null;
  tag: string;
}

export interface PriceStory {
  latestDate: string | null;
  latestClose: number | null;
  latestChangePct: number | null;
  weekPct: number | null;
  monthPct: number | null;
  high52: number | null;
  low52: number | null;
  fromHighPct: number | null;
  rangePct: number | null;
  moves: PriceMove[];
}

const round = (value: number, digits = 2): number => {
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
};

const pct = (from: number, to: number): number | null =>
  from > 0 && to > 0 ? round((to / from - 1) * 100, 2) : null;

function isoDate(t: number): string {
  return new Date(t * 1000).toISOString().slice(0, 10);
}

export function buildPriceStory(rows: HistoryRow[]): PriceStory {
  const clean = rows
    .filter((row) => row && Number.isFinite(row.t) && Number.isFinite(row.c) && row.c > 0)
    .sort((a, b) => a.t - b.t);
  if (clean.length < 2) {
    return {
      latestDate: clean.length ? isoDate(clean[clean.length - 1].t) : null,
      latestClose: clean.length ? clean[clean.length - 1].c : null,
      latestChangePct: null,
      weekPct: null,
      monthPct: null,
      high52: null,
      low52: null,
      fromHighPct: null,
      rangePct: null,
      moves: [],
    };
  }

  const last = clean[clean.length - 1];
  const lastIdx = clean.length - 1;
  const window52 = clean.slice(Math.max(0, clean.length - 252));
  const high52 = Math.max(...window52.map((row) => row.c));
  const low52 = Math.min(...window52.map((row) => row.c));
  const latestChange = lastIdx >= 1 ? pct(clean[lastIdx - 1].c, last.c) : null;

  const moves: PriceMove[] = [];
  const from = Math.max(1, clean.length - 30);
  for (let i = from; i <= lastIdx; i += 1) {
    const change = pct(clean[i - 1].c, clean[i].c);
    if (change === null) continue;
    const priorVolumes = clean.slice(Math.max(0, i - 20), i).map((row) => row.v).filter((v) => v > 0);
    const avgVolume = priorVolumes.length
      ? priorVolumes.reduce((sum, value) => sum + value, 0) / priorVolumes.length
      : 0;
    moves.push({
      date: isoDate(clean[i].t),
      close: round(clean[i].c, 2),
      changePct: change,
      volumeRatio: avgVolume > 0 && clean[i].v > 0 ? round(clean[i].v / avgVolume, 1) : null,
      tag: '',
    });
  }

  const ranked = [...moves].sort((a, b) => Math.abs(b.changePct) - Math.abs(a.changePct));
  const picked = ranked.filter((move) => Math.abs(move.changePct) >= 2.5).slice(0, 3);
  if (picked.length === 0 && ranked.length) picked.push(ranked[0]);
  const latestMove = moves[moves.length - 1];
  if (latestMove && !picked.some((move) => move.date === latestMove.date) && Math.abs(latestMove.changePct) >= 1) {
    picked.push(latestMove);
  }
  const chosen = picked.slice(0, 4);
  const largest = ranked[0]?.changePct ?? 0;
  for (const move of chosen) {
    if (Math.abs(move.changePct) === Math.abs(largest)) {
      move.tag = 'Largest move in 30 sessions';
    } else if (move.volumeRatio != null && move.volumeRatio >= 1.8) {
      move.tag = `${move.volumeRatio.toFixed(1)}× average volume`;
    } else {
      move.tag = move.changePct >= 0 ? 'Sharp up day' : 'Sharp down day';
    }
  }
  chosen.sort((a, b) => (a.date < b.date ? 1 : -1));

  return {
    latestDate: isoDate(last.t),
    latestClose: round(last.c, 2),
    latestChangePct: latestChange,
    weekPct: lastIdx >= 5 ? pct(clean[lastIdx - 5].c, last.c) : null,
    monthPct: lastIdx >= 21 ? pct(clean[lastIdx - 21].c, last.c) : null,
    high52: round(high52, 2),
    low52: round(low52, 2),
    fromHighPct: pct(high52, last.c),
    rangePct: high52 > low52 ? round(((last.c - low52) / (high52 - low52)) * 100, 0) : null,
    moves: chosen,
  };
}

export type IssueSeverity = 'high' | 'medium' | 'low';

export interface StoryIssue {
  text: string;
  source: string;
  severity: IssueSeverity;
}

function clampText(text: string, limit = 190): string {
  const clean = text.replace(/\s+/g, ' ').trim();
  return clean.length > limit ? `${clean.slice(0, limit - 1).trimEnd()}…` : clean;
}

function addIssue(list: StoryIssue[], issue: StoryIssue): void {
  const key = issue.text.toLowerCase().replace(/[^a-z0-9]+/g, ' ').slice(0, 60);
  if (!key) return;
  if (list.some((item) => item.text.toLowerCase().replace(/[^a-z0-9]+/g, ' ').slice(0, 60) === key)) return;
  list.push(issue);
}

const RISK_WORDS =
  /\b(weak|weakness|decline|declined|declining|risk|risks|pressure|pressured|headwind|headwinds|delay|delayed|lower|fall|fell|soft|softer|uncertain|uncertainty|constraint|litigation|leverage|debt|competition|regulat|slow|slower|challenge|challenging|impair|loss|losses|cost|costs|capex|margin|margins|dependen|concentrat|volatil|shortfall|miss|missed|below|pricey|expensive|overvalued|stretched|premium|above|high|elevated)\b/i;
const CLEAR_POSITIVE =
  /\b(resilience|resilient|record|strong|strength|improved|improving|growth|grew|increase|increased|up by|beat|beats|outperform|expansion|opportunit)\b/i;
const HARD_RISK =
  /\b(weak|decline|risk|pressure|delay|litigation|loss|impair|shortfall|miss|below|uncertain|headwind|pricey|expensive|overvalued|stretched|premium|above|elevated)\b/i;

/** Concall SWOT is AI-mined; only show lines that read like a caution. */
function looksLikeIssue(line: string): boolean {
  return RISK_WORDS.test(line) && !(CLEAR_POSITIVE.test(line) && !HARD_RISK.test(line));
}

/** Risks from the model, management scan, concall, screens and news — deduped. */
export function buildKeyIssues(
  analysis: StockAnalysis | undefined,
  concall: ConcallEntry | null,
  headlines: NewsArticle[],
  limit = 6,
): StoryIssue[] {
  const issues: StoryIssue[] = [];

  for (const risk of analysis?.opinion?.risks ?? []) {
    if (issues.filter((issue) => issue.source === 'Model risk screen').length >= 2) break;
    if (risk?.trim()) addIssue(issues, { text: clampText(risk), source: 'Model risk screen', severity: 'medium' });
  }

  for (const check of analysis?.management?.checks ?? []) {
    if (check.severity !== 'warn' && check.severity !== 'bad') continue;
    if (issues.some((issue) => issue.source === 'Management & filing scan')) break;
    addIssue(issues, {
      text: clampText(check.label),
      source: 'Management & filing scan',
      severity: check.severity === 'bad' ? 'high' : 'medium',
    });
  }

  const latest = concall?.latest;
  if (latest?.swot) {
    const period = latest.period ? `Concall ${latest.period}` : 'Latest concall';
    const lines = [...(latest.swot.weaknesses ?? []), ...(latest.swot.threats ?? [])]
      .filter((line) => line && line.trim().length > 20 && looksLikeIssue(line))
      .slice(0, 2);
    for (const line of lines) {
      addIssue(issues, { text: clampText(line), source: period, severity: 'medium' });
    }
  }

  const bearish = headlines.find((article) => classifySentiment(article.title) === 'bearish');
  if (bearish) {
    addIssue(issues, {
      text: clampText(bearish.title),
      source: `Recent headline · ${bearish.source}`,
      severity: 'low',
    });
  }

  if (analysis?.screens) {
    const screens = [
      { title: 'Quality screen', result: analysis.screens.buffett },
      { title: 'Growth screen', result: analysis.screens.lynch },
      { title: 'Valuation screen', result: analysis.screens.graham },
    ];
    for (const screen of screens) {
      if (!screen.result || screen.result.score >= 50) continue;
      const flag = screen.result.flags?.find((item) => looksLikeIssue(item));
      if (flag) addIssue(issues, { text: clampText(flag), source: `${screen.title} · ${screen.result.grade}`, severity: 'low' });
    }
  }

  return issues.slice(0, limit);
}

const CONCALL_URLS = (symbol: string): string[] => {
  const file = `${encodeURIComponent(symbol)}.json`;
  return [
    `https://raw.githubusercontent.com/amant03/trading_algo/automation-data/frontend/public/cc/${file}`,
    `https://raw.githubusercontent.com/amant03/trading_algo/main/frontend/public/cc/${file}`,
    `/cc/${file}`,
  ];
};

const concallCache = new Map<string, Promise<ConcallEntry | null>>();

/** Stored BSE concall read, if this symbol has one. */
export function loadConcallStory(symbol: string): Promise<ConcallEntry | null> {
  const key = symbol.trim().toUpperCase();
  if (!key) return Promise.resolve(null);
  const cached = concallCache.get(key);
  if (cached) return cached;
  const task = (async () => {
    for (const url of CONCALL_URLS(key)) {
      try {
        const res = await fetch(url, { cache: 'no-store', signal: AbortSignal.timeout(9_000) });
        if (!res.ok) continue;
        const type = res.headers.get('content-type') ?? '';
        if (type.includes('text/html')) continue;
        const json = (await res.json()) as ConcallEntry;
        if (json?.symbol === key) return json;
      } catch {
        // try the next mirror
      }
    }
    return null;
  })();
  concallCache.set(key, task);
  return task;
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

/** "2026-12-08" -> "08 Dec 2026". */
export function storyDate(iso: string | null): string {
  if (!iso) return '—';
  const match = iso.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return iso;
  return `${match[3]} ${MONTHS[Number(match[2]) - 1]} ${match[1]}`;
}

/** "2026-12-08" -> "Tue 08 Dec 2026". */
export function storySession(iso: string | null): string {
  if (!iso) return '—';
  const match = iso.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return iso;
  const date = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])));
  return `${WEEKDAYS[date.getUTCDay()]} ${match[3]} ${MONTHS[Number(match[2]) - 1]} ${match[1]}`;
}

export function fmtStoryPct(value: number | null): string {
  if (value == null || !Number.isFinite(value)) return '—';
  return `${value > 0 ? '+' : ''}${value.toFixed(1)}%`;
}
