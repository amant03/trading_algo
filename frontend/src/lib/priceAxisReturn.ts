// Absolute return (%) of buying at `buyPrice` and holding to `currentPrice`.
// Null when either price is missing or non-positive, so axis labels can hide it.
export function returnFromPrice(buyPrice: number | null | undefined, currentPrice: number | null | undefined): number | null {
  if (buyPrice == null || currentPrice == null) return null;
  if (!Number.isFinite(buyPrice) || !Number.isFinite(currentPrice)) return null;
  if (buyPrice <= 0 || currentPrice <= 0) return null;
  return ((currentPrice - buyPrice) / buyPrice) * 100;
}

/** Signed axis label: two decimals under 100%, one under 1,000%, none above. */
export function formatAxisReturn(pct: number | null | undefined): string | null {
  if (pct == null || !Number.isFinite(pct)) return null;
  const abs = Math.abs(pct);
  const digits = abs < 100 ? 2 : abs < 1000 ? 1 : 0;
  return `${pct >= 0 ? '+' : '−'}${abs.toFixed(digits)}%`;
}
