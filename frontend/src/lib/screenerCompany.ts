import type { CompanyProfile } from './companyProfile';
import type { PeerComparison } from './peerTable';

export interface ScreenerCompany extends PeerComparison {
  profile: CompanyProfile;
}

const TTL_MS = 30 * 60 * 1000;
const cache = new Map<string, { at: number; data: ScreenerCompany }>();
const inflight = new Map<string, Promise<ScreenerCompany | null>>();

/**
 * One Screener company payload for the About panel, the overview peer table
 * and the full comparison. The three components mount together, so an
 * in-flight promise stops them scraping the same page three times.
 */
export function fetchScreenerCompany(
  symbol: string,
  view?: 'consolidated' | 'standalone',
): Promise<ScreenerCompany | null> {
  const key = symbol.trim().toUpperCase();
  if (!key) return Promise.resolve(null);
  const cacheKey = view ? `${key}:${view}` : key;

  const hit = cache.get(cacheKey);
  if (hit && Date.now() - hit.at < TTL_MS) return Promise.resolve(hit.data);

  const pending = inflight.get(cacheKey);
  if (pending) return pending;

  const task = fetch(`/api/macro?peers=${encodeURIComponent(key)}${view ? `&view=${view}` : ''}`, {
    headers: { Accept: 'application/json' },
  })
    .then(async (res) => {
      if (!res.ok) return null;
      const data = (await res.json()) as ScreenerCompany;
      if (!data || (!data.profile && !data.columns?.length)) return null;
      cache.set(cacheKey, { at: Date.now(), data });
      return data;
    })
    .catch(() => null)
    .finally(() => {
      inflight.delete(cacheKey);
    });

  inflight.set(cacheKey, task);
  return task;
}
