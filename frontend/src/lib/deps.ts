import { fetchWithTimeout } from '../api';
import type { DepEntry } from '../types';

const cache = new Map<string, Promise<DepEntry | null>>();

/** Small, cached dependency lookup used by cost-breakup cards. */
export function loadDepLookup(symbol: string): Promise<DepEntry | null> {
  const key = symbol.trim().toUpperCase();
  if (!key) return Promise.resolve(null);
  const hit = cache.get(key);
  if (hit) return hit;
  const task = fetchWithTimeout(`/api/macro?deps=${encodeURIComponent(key)}`, { cache: 'no-store' }, 20_000)
    .then(async (res) => {
      if (!res.ok) return null;
      const body = (await res.json()) as { entry?: DepEntry | null };
      return body.entry ?? null;
    })
    .catch(() => {
      cache.delete(key);
      return null;
    });
  cache.set(key, task);
  return task;
}
