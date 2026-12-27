// Pure helpers shared by the per-stock news generator + tests.

/** Normalized headline key used to dedupe the same story across runs/queries. */
export function normalizeNewsTitle(title: string): string {
  return title.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 80);
}

/**
 * Round-robin batch over the symbol universe. The caller persists `nextCursor`
 * in news.json so every run walks a different slice of the coverage list
 * instead of re-fetching the same top-N symbols forever.
 */
export function rotateSymbols<T>(
  all: T[],
  cursor: number,
  max: number,
): { batch: T[]; start: number; nextCursor: number } {
  const size = all.length;
  if (!size) return { batch: [], start: 0, nextCursor: 0 };
  const requested = Number.isFinite(max) ? Math.floor(max) : size;
  const cap = Math.max(1, Math.min(requested, size));
  const raw = Number.isFinite(cursor) ? Math.trunc(cursor) : 0;
  const start = ((raw % size) + size) % size;
  const batch: T[] = [];
  for (let i = 0; i < cap; i += 1) batch.push(all[(start + i) % size]);
  const nextCursor = cap >= size ? 0 : (start + cap) % size;
  return { batch, start, nextCursor };
}

/** True only for a valid timestamp on/after the keep-window cutoff. */
export function isFreshNews(publishedAt: string, cutoff: number): boolean {
  const ts = Date.parse(publishedAt);
  return Number.isFinite(ts) && ts >= cutoff;
}

export interface NewsUniverseSources {
  seed: Array<{ symbol?: string; name?: string }>;
  analysis?: Record<string, { name?: string }> | null;
  universe?:
    | { stocks?: Array<{ symbol?: string; name?: string; series?: string }> }
    | Array<{ symbol?: string; name?: string; series?: string }>
    | null;
  sectors?: { sectors?: Record<string, unknown> } | null;
}

const EQUITY_SERIES = new Set(['EQ', 'BE', 'BZ']);

/** NSE/BSE symbols are uppercase and short; reject bonds/MFs with odd codes. */
export function isValidNewsSymbol(symbol: string): boolean {
  return /^[A-Z0-9][A-Z0-9&-]{0,19}$/.test(symbol);
}

/**
 * Full equity universe for the per-stock news scraper, not just the analyst
 * coverage slice. `sectors.json` is the TradingView NSE+BSE equity map;
 * `universe.json` contributes freshly listed EQ/BE/BZ scrips that have not
 * reached the sector map yet. BSE debt/MF series (X, M, XT, ...) are excluded
 * unless the sector map explicitly lists them as equities.
 * Output is sorted so the persisted round-robin cursor is deterministic.
 */
export function buildNewsUniverse(sources: NewsUniverseSources): Map<string, string> {
  const picked = new Map<string, string>();
  const add = (rawSymbol: unknown, rawName?: unknown): void => {
    const symbol = String(rawSymbol ?? '').trim().toUpperCase();
    if (!isValidNewsSymbol(symbol)) return;
    const name = typeof rawName === 'string' ? rawName.trim() : '';
    const existing = picked.get(symbol);
    // Prefer a real company name over the symbol fallback.
    if (!existing || (existing === symbol && name && name.toUpperCase() !== symbol)) {
      picked.set(symbol, name || existing || symbol);
    }
  };

  const sectorMap = sources.sectors?.sectors ?? {};
  const sectorSymbols = new Set(
    Object.keys(sectorMap).map((s) => s.trim().toUpperCase()).filter(isValidNewsSymbol),
  );
  const universeRows = Array.isArray(sources.universe)
    ? sources.universe
    : sources.universe?.stocks ?? [];

  for (const row of sources.seed) add(row.symbol, row.name);
  for (const [symbol, entry] of Object.entries(sources.analysis ?? {})) add(symbol, entry?.name);
  for (const row of universeRows) {
    const symbol = String(row?.symbol ?? '').trim().toUpperCase();
    if (!isValidNewsSymbol(symbol)) continue;
    const series = String(row?.series ?? '').trim().toUpperCase();
    if (!sectorSymbols.has(symbol) && series && !EQUITY_SERIES.has(series)) continue;
    add(symbol, row?.name);
  }
  for (const symbol of sectorSymbols) add(symbol);

  return new Map([...picked.entries()].sort((a, b) => a[0].localeCompare(b[0])));
}
