import type { HistoryRow } from '../types';

export interface ComparePoint {
  t: number;
  date: string;
  primaryRaw: number;
  secondaryRaw: number;
  primary: number;
  secondary: number;
}

export interface ComparedSeries {
  points: ComparePoint[];
  correlation: number | null;
  primaryReturnPct: number | null;
  secondaryReturnPct: number | null;
  startDate: string | null;
  endDate: string | null;
}

const DAY_MS = 86_400_000;

function dateKey(t: number): string {
  return new Date(t * 1000).toISOString().slice(0, 10);
}

function cleanRows(rows: HistoryRow[]): { t: number; c: number; date: string }[] {
  const byDate = new Map<string, { t: number; c: number; date: string }>();
  for (const row of rows) {
    if (!row || !Number.isFinite(row.t) || !Number.isFinite(row.c) || row.c <= 0) continue;
    const date = dateKey(row.t);
    byDate.set(date, { t: row.t, c: row.c, date });
  }
  return [...byDate.values()].sort((a, b) => a.t - b.t);
}

function nearestMatch(
  target: { t: number; c: number; date: string },
  candidates: { t: number; c: number; date: string }[],
  toleranceMs: number,
): { t: number; c: number; date: string } | null {
  let lo = 0;
  let hi = candidates.length - 1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    const value = candidates[mid].t;
    if (value === target.t) return candidates[mid];
    if (value < target.t) lo = mid + 1;
    else hi = mid - 1;
  }
  const left = candidates[Math.max(0, hi)];
  const right = candidates[Math.min(candidates.length - 1, lo)];
  const best =
    left && right
      ? Math.abs(left.t - target.t) <= Math.abs(right.t - target.t)
        ? left
        : right
      : left ?? right;
  if (!best || Math.abs(best.t - target.t) > toleranceMs) return null;
  return best;
}

function pearson(a: number[], b: number[]): number | null {
  if (a.length !== b.length || a.length < 3) return null;
  const n = a.length;
  const meanA = a.reduce((sum, value) => sum + value, 0) / n;
  const meanB = b.reduce((sum, value) => sum + value, 0) / n;
  let cov = 0;
  let varA = 0;
  let varB = 0;
  for (let i = 0; i < n; i += 1) {
    const da = a[i] - meanA;
    const db = b[i] - meanB;
    cov += da * db;
    varA += da * da;
    varB += db * db;
  }
  if (varA <= 0 || varB <= 0) return null;
  return cov / Math.sqrt(varA * varB);
}

function pctReturns(points: ComparePoint[], key: 'primaryRaw' | 'secondaryRaw'): number[] {
  const out: number[] = [];
  for (let i = 1; i < points.length; i += 1) {
    const prev = points[i - 1][key];
    const cur = points[i][key];
    if (prev > 0 && cur > 0) out.push(cur / prev - 1);
  }
  return out;
}

/**
 * Align two price histories by date, rebase both to 100 at the first shared
 * observation and measure same-date return correlation.
 */
export function compareSeries(primaryRows: HistoryRow[], secondaryRows: HistoryRow[]): ComparedSeries | null {
  const primary = cleanRows(primaryRows);
  const secondary = cleanRows(secondaryRows);
  if (primary.length < 2 || secondary.length < 2) return null;

  const secondaryByDate = new Map(secondary.map((row) => [row.date, row]));
  let matched: { p: { t: number; c: number; date: string }; s: { t: number; c: number; date: string } }[] = [];
  for (const row of primary) {
    const exact = secondaryByDate.get(row.date);
    if (exact) matched.push({ p: row, s: exact });
  }
  // Weekly bars from different markets can sit a day or two apart; fall back
  // to the nearest observation in the same week when exact dates barely overlap.
  if (matched.length < 20) {
    matched = [];
    const seen = new Set<string>();
    for (const row of primary) {
      const near = nearestMatch(row, secondary, 4 * DAY_MS);
      if (!near) continue;
      const key = `${row.date}|${near.date}`;
      if (seen.has(key)) continue;
      seen.add(key);
      matched.push({ p: row, s: near });
    }
  }
  if (matched.length < 3) return null;
  matched.sort((a, b) => a.p.t - b.p.t);

  const baseP = matched[0].p.c;
  const baseS = matched[0].s.c;
  if (!(baseP > 0) || !(baseS > 0)) return null;
  const points: ComparePoint[] = matched.map(({ p, s }) => ({
    t: p.t,
    date: p.date,
    primaryRaw: p.c,
    secondaryRaw: s.c,
    primary: (p.c / baseP) * 100,
    secondary: (s.c / baseS) * 100,
  }));

  const last = points[points.length - 1];
  const correlation = pearson(pctReturns(points, 'primaryRaw'), pctReturns(points, 'secondaryRaw'));
  return {
    points,
    correlation,
    primaryReturnPct: (last.primaryRaw / baseP - 1) * 100,
    secondaryReturnPct: (last.secondaryRaw / baseS - 1) * 100,
    startDate: points[0].date,
    endDate: last.date,
  };
}

export function correlationLabel(value: number | null): string {
  if (value === null || !Number.isFinite(value)) return 'No correlation yet';
  const abs = Math.abs(value);
  if (abs < 0.15) return 'little correlation';
  const strength = abs >= 0.6 ? 'strong' : abs >= 0.3 ? 'moderate' : 'mild';
  const direction = value > 0 ? 'positive' : 'negative';
  return `${strength} ${direction} correlation`;
}
