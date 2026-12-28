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

export interface MultiComparePoint {
  t: number;
  date: string;
  /** Raw closing values in subject order. */
  raw: number[];
  /** Values rebased to 100 at the first shared observation, in subject order. */
  values: number[];
}

export interface MultiComparedSeries {
  points: MultiComparePoint[];
  /** Same-date return correlation of each subject against the first. */
  correlations: (number | null)[];
  /** Total move over the matched window, in subject order. */
  returnPct: (number | null)[];
  startDate: string | null;
  endDate: string | null;
}

/**
 * Align three or more price histories on the first subject's calendar,
 * rebase every series to 100 at the first shared observation and measure
 * each subject's return correlation against the first (the stock).
 */
export function compareManySeries(rowsList: HistoryRow[][]): MultiComparedSeries | null {
  if (rowsList.length < 2) return null;
  const cleaned = rowsList.map(cleanRows);
  if (cleaned.some((rows) => rows.length < 2)) return null;
  const primary = cleaned[0];

  type Row = { t: number; c: number; date: string };
  const align = (rows: Row[], exactOnly: boolean): Row[] | null => {
    const byDate = new Map(rows.map((row) => [row.date, row]));
    const out: Row[] = [];
    for (const row of primary) {
      const exact = byDate.get(row.date);
      if (exact) {
        out.push(exact);
        continue;
      }
      if (exactOnly) return null;
      const near = nearestMatch(row, rows, 4 * DAY_MS);
      if (!near) return null;
      out.push(near);
    }
    return out;
  };

  let matched: { primary: Row; others: Row[] }[] | null = null;
  const exact = cleaned.slice(1).map((rows) => align(rows, true));
  if (exact.every((rows) => rows && rows.length === primary.length)) {
    matched = primary.map((p, i) => ({ primary: p, others: exact.map((rows) => rows![i]) }));
  } else {
    const near = cleaned.slice(1).map((rows) => align(rows, false));
    if (near.every((rows) => rows && rows.length === primary.length)) {
      matched = primary.map((p, i) => ({ primary: p, others: near.map((rows) => rows![i]) }));
    }
  }
  if (!matched || matched.length < 3) return null;

  const bases = matched[0].others.map((row) => row.c);
  const basePrimary = matched[0].primary.c;
  if (!(basePrimary > 0) || bases.some((base) => !(base > 0))) return null;

  const points: MultiComparePoint[] = matched.map(({ primary: p, others }) => ({
    t: p.t,
    date: p.date,
    raw: [p.c, ...others.map((row) => row.c)],
    values: [
      (p.c / basePrimary) * 100,
      ...others.map((row, i) => (row.c / bases[i]) * 100),
    ],
  }));

  const returnsAt = (index: number): number[] => {
    const out: number[] = [];
    for (let i = 1; i < points.length; i += 1) {
      const prev = points[i - 1].raw[index];
      const cur = points[i].raw[index];
      if (prev > 0 && cur > 0) out.push(cur / prev - 1);
    }
    return out;
  };
  const returnPct = points[0].raw.map((base, i) => (points[points.length - 1].raw[i] / base - 1) * 100);
  const primaryReturns = returnsAt(0);
  const correlations = points[0].raw.map((_, i) => (i === 0 ? null : pearson(primaryReturns, returnsAt(i))));

  return {
    points,
    correlations,
    returnPct,
    startDate: points[0].date,
    endDate: points[points.length - 1].date,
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
