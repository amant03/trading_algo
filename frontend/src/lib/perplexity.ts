export interface PerplexitySource {
  title: string;
  url: string;
  date?: string | null;
}

export interface KeyIssue {
  issue: string;
  positive: string;
  negative: string;
  sources: PerplexitySource[];
}

export interface PriceMovement {
  date: string | null;
  description: string;
  price: number | null;
  changePct: number | null;
  afterHoursChangePct: number | null;
  sources: PerplexitySource[];
}

export interface PerplexitySnapshot {
  symbol: string;
  ticker: string;
  fetchedAt: string;
  keyIssues: KeyIssue[];
  movements: PriceMovement[];
  source: string;
}

const TTL_MS = 30 * 60 * 1000;
const cache = new Map<string, { at: number; data: PerplexitySnapshot }>();
const inflight = new Map<string, Promise<PerplexitySnapshot | null>>();

export function loadPerplexity(symbol: string): Promise<PerplexitySnapshot | null> {
  const key = symbol.trim().toUpperCase();
  if (!key) return Promise.resolve(null);

  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < TTL_MS) return Promise.resolve(hit.data);

  const pending = inflight.get(key);
  if (pending) return pending;

  const task = fetch(`/api/macro?perplexity=${encodeURIComponent(key)}`, {
    headers: { Accept: 'application/json' },
  })
    .then(async (res) => (res.ok ? ((await res.json()) as unknown) : null))
    .then((data) => {
      if (!isSnapshot(data)) return null;
      cache.set(key, { at: Date.now(), data });
      return data;
    })
    .catch(() => null)
    .finally(() => {
      inflight.delete(key);
    });

  inflight.set(key, task);
  return task;
}

function isSnapshot(data: unknown): data is PerplexitySnapshot {
  if (!data || typeof data !== 'object') return false;
  const body = data as Partial<PerplexitySnapshot>;
  return Array.isArray(body.keyIssues) && Array.isArray(body.movements);
}

export function sourceHost(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return 'source';
  }
}
