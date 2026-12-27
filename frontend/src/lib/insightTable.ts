import type { OverallRankRow } from './overallRanking';

export type ScoreField = 'overall' | 'fundamental' | 'technical';
export type InsightSortKey =
  | 'symbol'
  | 'name'
  | 'sector'
  | 'marketCap'
  | 'price'
  | 'changePct'
  | ScoreField
  | 'rating';
export type SortDir = 'asc' | 'desc';

export function scoreOf(row: OverallRankRow, field: ScoreField): number | null {
  if (field === 'overall') return row.overall;
  if (field === 'fundamental') return row.fundamental;
  return row.technical;
}

/** Text columns read A→Z first; numeric and score columns read high→low first. */
export function defaultSortDir(key: InsightSortKey): SortDir {
  return key === 'symbol' || key === 'name' || key === 'sector' ? 'asc' : 'desc';
}

function metricOf(row: OverallRankRow, key: InsightSortKey, activeField: ScoreField): number | null {
  if (key === 'rating') return scoreOf(row, activeField);
  if (key === 'price') return row.price;
  if (key === 'changePct') return row.changePct;
  if (key === 'marketCap') return row.marketCap;
  return scoreOf(row, key as ScoreField);
}

/**
 * Sort the Insights table by any visible column. Missing values always stay at
 * the bottom, whichever way the column is sorted, and ties fall back to the
 * overall score so rows never jump randomly.
 */
export function sortInsightRows(
  rows: readonly OverallRankRow[],
  key: InsightSortKey,
  dir: SortDir,
  activeField: ScoreField,
): OverallRankRow[] {
  const sign = dir === 'asc' ? 1 : -1;
  return [...rows].sort((a, b) => {
    let cmp = 0;
    if (key === 'symbol' || key === 'name' || key === 'sector') {
      cmp = a[key].localeCompare(b[key], undefined, { sensitivity: 'base' });
    } else {
      const av = metricOf(a, key, activeField);
      const bv = metricOf(b, key, activeField);
      if (av == null && bv == null) cmp = 0;
      else if (av == null) return 1;
      else if (bv == null) return -1;
      else cmp = av - bv;
    }
    if (cmp !== 0) return cmp * sign;
    return b.overall - a.overall || a.symbol.localeCompare(b.symbol);
  });
}
