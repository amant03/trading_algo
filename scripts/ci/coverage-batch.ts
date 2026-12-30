// Candidate ordering for the nightly fundamentals coverage batch.

export interface CoverageRow {
  symbol: string;
  name?: string | null;
  mktCap: number | null;
  exchange?: string | null;
  series?: string | null;
}

/** Pick the next nightly coverage batch.
 *
 *  The BSE listing feed omits a handful of NSE main-board names (BSE, CDSL),
 *  leaving them with `mktCap: null`. Sorting purely by market cap pushed those
 *  rows to the very end of the 0-cap tail behind hundreds of BSE-only shells,
 *  so the fundamentals/management scan never reached them. Cover those
 *  NSE main-board metadata gaps first, then rank the rest by market cap. */
export function selectCoverageCandidates(
  universe: CoverageRow[],
  covered: Set<string>,
  dbRows: Set<string>,
  limit: number,
): CoverageRow[] {
  const priority = (u: CoverageRow): number => {
    if (u.exchange === 'NSE' && u.series === 'EQ' && u.mktCap == null) return 0;
    if (u.mktCap != null) return 1;
    return 2;
  };
  return universe
    .filter((u) => u.symbol && !covered.has(u.symbol) && !dbRows.has(u.symbol))
    .sort((a, b) => {
      const pa = priority(a);
      const pb = priority(b);
      if (pa !== pb) return pa - pb;
      if (pa === 1) return (b.mktCap ?? 0) - (a.mktCap ?? 0);
      return a.symbol.localeCompare(b.symbol);
    })
    .slice(0, limit);
}
