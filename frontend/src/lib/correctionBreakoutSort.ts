import type { CorrectionRow } from './correctionBreakout';

export type CorrectionSortKey =
  | 'symbol'
  | 'confidence'
  | 'stage'
  | 'price'
  | 'marketCap'
  | 'timeCorrection'
  | 'priceCorrection'
  | 'baseRange'
  | 'toBreakout'
  | 'volumeRatio'
  | 'rsi'
  | 'overall'
  | 'shortTerm'
  | 'longTerm'
  | 'technical'
  | 'analyst'
  | 'risks';

export type SortDir = 'asc' | 'desc';

const STAGE_RANK: Record<string, number> = {
  breakout: 3,
  near_breakout: 2,
  basing: 1,
};

/** Best-first default when a column is chosen: closest to breakout and
 *  tightest base ascending, breakout stage / scores / price descending. */
export function correctionDefaultDir(key: CorrectionSortKey): SortDir {
  if (key === 'symbol' || key === 'baseRange' || key === 'toBreakout') return 'asc';
  return 'desc';
}

function metric(row: CorrectionRow, key: CorrectionSortKey): number | string | null {
  switch (key) {
    case 'symbol':
      return row.symbol.toUpperCase();
    case 'confidence':
      return row.confidence;
    case 'stage':
      return STAGE_RANK[row.stage] ?? 0;
    case 'price':
      return row.price;
    case 'marketCap':
      return row.marketCap;
    case 'timeCorrection':
      return row.correctionWeeks;
    case 'priceCorrection':
      return row.drawdownPct;
    case 'baseRange':
      return row.baseRangePct;
    case 'toBreakout':
      return row.breakoutDistancePct;
    case 'volumeRatio':
      return row.volumeRatio;
    case 'rsi':
      return row.rsi14;
    case 'overall':
      return row.overallScore;
    case 'shortTerm':
      return row.shortTermScore;
    case 'longTerm':
      return row.longTermScore;
    case 'technical':
      return row.technicalScore;
    case 'analyst':
      return row.analystScore;
    case 'risks':
      return row.risks.length;
    default:
      return null;
  }
}

function isMissing(value: number | string | null): boolean {
  return value == null || (typeof value === 'number' && !Number.isFinite(value));
}

export function sortCorrectionRows(
  rows: readonly CorrectionRow[],
  key: CorrectionSortKey,
  dir: SortDir,
): CorrectionRow[] {
  const sign = dir === 'asc' ? 1 : -1;
  return [...rows].sort((a, b) => {
    const av = metric(a, key);
    const bv = metric(b, key);
    if (isMissing(av) && isMissing(bv)) {
      // fall through to tie-breakers
    } else if (isMissing(av)) {
      return 1;
    } else if (isMissing(bv)) {
      return -1;
    } else if (typeof av === 'string' && typeof bv === 'string') {
      const cmp = av.localeCompare(bv, undefined, { sensitivity: 'base' });
      if (cmp !== 0) return cmp * sign;
    } else {
      const cmp = Number(av) - Number(bv);
      if (cmp !== 0) return cmp * sign;
    }
    // Deterministic tie-break: higher confidence first, then symbol.
    return (b.confidence ?? 0) - (a.confidence ?? 0) || a.symbol.localeCompare(b.symbol);
  });
}
