export interface ScreenerQuote {
  price: number | null;
  changePct: number | null;
  source: 'snapshot' | 'cached';
}

function finiteOrNull(value: number | null | undefined): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

/**
 * Pair Last price and day-change percentage from one quote source so a cached
 * fundamentals price is never shown next to a live percentage move (or vice
 * versa). The live snapshot pair is used only when it carries a positive finite
 * price AND a finite percentage change (0% is a real flat session). Otherwise
 * both fields come from the cached pair.
 */
export function screenerQuoteFor(
  rowPrice: number | null | undefined,
  rowChangePct: number | null | undefined,
  snapshotPrice?: number | null,
  snapshotChangePct?: number | null,
): ScreenerQuote {
  const snapPrice = finiteOrNull(snapshotPrice);
  const snapChange = finiteOrNull(snapshotChangePct);
  if (snapPrice != null && snapPrice > 0 && snapChange != null) {
    return { price: snapPrice, changePct: snapChange, source: 'snapshot' };
  }
  const cachedPrice = finiteOrNull(rowPrice);
  return {
    price: cachedPrice != null && cachedPrice > 0 ? cachedPrice : null,
    changePct: finiteOrNull(rowChangePct),
    source: 'cached',
  };
}
