/** Path to a stock page. Symbols may contain '&' (e.g. M&M), so encode them. */
export function stockPath(symbol: string, query = ''): string {
  const path = `/stock/${encodeURIComponent(symbol)}`;
  return query ? `${path}?${query}` : path;
}

export function isStockPath(path: string | undefined): boolean {
  return !!path && (path === '/stock' || path.startsWith('/stock/') || path.startsWith('/stock?'));
}

/** Open a stock page in a new browser tab, leaving the current page untouched. */
export function openStock(symbol: string, query = ''): void {
  window.open(stockPath(symbol, query), '_blank', 'noopener,noreferrer');
}
