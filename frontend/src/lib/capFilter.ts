export type CapBucket = 'mega' | 'large' | 'mid' | 'small';
export type CapFilterMode = 'include' | 'exclude';

export interface CapFilterState {
  mode: CapFilterMode;
  /** Empty means no cap restriction. */
  buckets: CapBucket[];
}

export const ALL_CAP_BUCKETS: CapBucket[] = ['mega', 'large', 'mid', 'small'];
export const INDIA_CAP_BUCKETS: CapBucket[] = ['large', 'mid', 'small'];
export const US_CAP_BUCKETS: CapBucket[] = ['mega', 'large', 'mid', 'small'];

export const CAP_BUCKET_LABEL: Record<CapBucket, string> = {
  mega: 'Mega',
  large: 'Large',
  mid: 'Mid',
  small: 'Small',
};

export const DEFAULT_CAP_FILTER: CapFilterState = { mode: 'include', buckets: [] };

function isCapBucket(value: unknown): value is CapBucket {
  return value === 'mega' || value === 'large' || value === 'mid' || value === 'small';
}

export function emptyCapFilter(mode: CapFilterMode = 'include'): CapFilterState {
  return { mode, buckets: [] };
}

export function toggleCapBucket(state: CapFilterState, bucket: CapBucket): CapFilterState {
  const has = state.buckets.includes(bucket);
  const selected = has
    ? state.buckets.filter((item) => item !== bucket)
    : [...state.buckets, bucket];
  return {
    mode: state.mode,
    buckets: ALL_CAP_BUCKETS.filter((item) => selected.includes(item)),
  };
}

export function describeCapFilter(state: CapFilterState): string {
  if (!state.buckets.length) return 'All market caps';
  const labels = state.buckets.map((bucket) => CAP_BUCKET_LABEL[bucket]).join(', ');
  return state.mode === 'include' ? `Only ${labels} cap` : `Excluding ${labels} cap`;
}

/**
 * Build symbol -> SEBI cap band map from universe.json. Unknown symbols fall
 * back to small, matching the universe feed's own "unranked stays small" rule.
 */
export function buildCapMap(universe: readonly { symbol: string; cap: string }[]): Map<string, CapBucket> {
  const map = new Map<string, CapBucket>();
  for (const stock of universe) {
    const symbol = String(stock?.symbol ?? '').trim().toUpperCase();
    if (symbol && isCapBucket(stock.cap)) map.set(symbol, stock.cap);
  }
  return map;
}

export function capBucketOfSymbol(
  symbol: string,
  capMap: Map<string, CapBucket> | Record<string, CapBucket>,
): CapBucket {
  const key = String(symbol ?? '').trim().toUpperCase();
  const value = capMap instanceof Map ? capMap.get(key) : capMap[key];
  return isCapBucket(value) ? value : 'small';
}

/** True when a row's cap bucket survives the current include/exclude filter. */
export function matchesCapFilter(
  bucket: CapBucket | null | undefined,
  state: CapFilterState,
): boolean {
  if (!state.buckets.length) return true;
  const actual: CapBucket = isCapBucket(bucket) ? bucket : 'small';
  const hit = state.buckets.includes(actual);
  return state.mode === 'include' ? hit : !hit;
}

export function filterByCap<T>(
  rows: T[],
  bucketOf: (row: T) => CapBucket | null | undefined,
  state: CapFilterState,
): T[] {
  if (!state.buckets.length) return rows;
  return rows.filter((row) => matchesCapFilter(bucketOf(row), state));
}
