export interface GlobalAssetQuote {
  price: number | null;
  change: number | null;
  changePct: number | null;
  previousClose: number | null;
  open: number | null;
  dayHigh: number | null;
  dayLow: number | null;
  volume: number | null;
  marketCap: number | null;
  fiftyTwoWeekLow: number | null;
  fiftyTwoWeekHigh: number | null;
  currency: string | null;
}

export interface GlobalAssetProfile {
  sector: string | null;
  industry: string | null;
  description: string | null;
  website: string | null;
  country: string | null;
  employees: number | null;
}

export interface GlobalAssetNews {
  title: string;
  url: string;
  source: string;
  publishedAt: string;
}

export interface GlobalFinancialYear {
  label: string;
  date: string;
  revenue: number | null;
  operatingIncome: number | null;
  netIncome: number | null;
  eps: number | null;
  shares: number | null;
}

export interface GlobalFinancials {
  years: GlobalFinancialYear[];
  shares: number | null;
  marketCap: number | null;
  price: number | null;
  debt: number | null;
  cash: number | null;
  source: 'yahoo';
}

export interface GlobalAssetSnapshot {
  symbol: string;
  name: string;
  className: string;
  quoteType: string | null;
  exchange: string | null;
  currency: string | null;
  quote: GlobalAssetQuote;
  profile: GlobalAssetProfile;
  stats: { label: string; value: string }[];
  news: GlobalAssetNews[];
  /** Present for US stocks/ETFs where Yahoo publishes annual statements. */
  financials?: GlobalFinancials | null;
  fetchedAt: string;
}

const TTL_MS = 2 * 60 * 1000;
const cache = new Map<string, { at: number; data: GlobalAssetSnapshot }>();
const inflight = new Map<string, Promise<GlobalAssetSnapshot | null>>();

export function loadGlobalAsset(symbol: string): Promise<GlobalAssetSnapshot | null> {
  const key = symbol.trim();
  if (!key) return Promise.resolve(null);

  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < TTL_MS) return Promise.resolve(hit.data);

  const pending = inflight.get(key);
  if (pending) return pending;

  const task = fetch(`/api/macro?global=${encodeURIComponent(key)}`, {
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

function isSnapshot(data: unknown): data is GlobalAssetSnapshot {
  if (!data || typeof data !== 'object') return false;
  const body = data as Partial<GlobalAssetSnapshot>;
  return typeof body.symbol === 'string' && Boolean(body.quote) && Array.isArray(body.stats);
}
