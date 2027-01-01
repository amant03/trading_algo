export type RatioUnit = 'pct' | 'x' | 'days' | 'rs' | 'cr' | 'number';

export interface RatioPoint {
  label: string;
  value: number;
}

export interface RatioCard {
  key: string;
  label: string;
  unit: RatioUnit;
  chartUnit: RatioUnit;
  value: number | null;
  y1: number | null;
  y3: number | null;
  y5: number | null;
  /** Screener TTM figure for this ratio (growth cards and top-strip ratios). */
  ttm?: number | null;
  series: RatioPoint[];
  info: string | null;
  /** Finology publishes "NA" for ratios with no meaningful value. */
  na?: boolean;
  /** Chart came from Finology's other view; suppress mixed TTM overlays. */
  noTtm?: boolean;
}

export interface RatioEssential {
  key: string;
  label: string;
  value: string;
}

export interface RatiosSnapshot {
  symbol: string;
  asOf: string | null;
  cards: RatioCard[];
  essentials: RatioEssential[];
  fetchedAt: string;
  source: 'live' | 'artifact';
  /** Statement view these Finology cards came from. */
  view?: 'consolidated' | 'standalone';
}

const TTL_MS = 30 * 60 * 1000;
const cache = new Map<string, { at: number; data: RatiosSnapshot }>();
const inflight = new Map<string, Promise<RatiosSnapshot | null>>();

/** One live ratio payload per symbol. The server caches the scrape for six
 *  hours and falls back to the nightly artifact, so this stays cheap. */
export function loadRatios(
  symbol: string,
  view: 'consolidated' | 'standalone' = 'consolidated',
): Promise<RatiosSnapshot | null> {
  const key = `${symbol.trim().toUpperCase()}:${view}`;
  if (!symbol.trim()) return Promise.resolve(null);

  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < TTL_MS) return Promise.resolve(hit.data);

  const pending = inflight.get(key);
  if (pending) return pending;

  const task = fetch(`/api/macro?ratios=${encodeURIComponent(symbol.trim().toUpperCase())}&view=${view}`, {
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

function isSnapshot(data: unknown): data is RatiosSnapshot {
  if (!data || typeof data !== 'object') return false;
  const body = data as Partial<RatiosSnapshot>;
  return (
    Array.isArray(body.cards) &&
    body.cards.length > 0 &&
    body.cards.every(
      (card) =>
        card &&
        typeof card === 'object' &&
        typeof (card as RatioCard).label === 'string' &&
        Array.isArray((card as RatioCard).series),
    )
  );
}

export function formatRatio(value: number | null, unit: RatioUnit): string {
  if (value == null || !Number.isFinite(value)) return '—';
  if (unit === 'cr') return `${Math.round(value).toLocaleString('en-IN')} Cr`;
  if (unit === 'rs') return `₹${value.toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
  if (unit === 'days') return `${value.toLocaleString('en-IN', { maximumFractionDigits: 0 })} d`;
  const text = value.toLocaleString('en-IN', { maximumFractionDigits: 2 });
  return unit === 'pct' ? `${text}%` : text;
}

export function ratioUnitLabel(unit: RatioUnit): string {
  if (unit === 'cr') return '₹ crore';
  if (unit === 'rs') return '₹';
  if (unit === 'pct') return '%';
  if (unit === 'days') return 'days';
  return '';
}
