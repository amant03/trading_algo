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
