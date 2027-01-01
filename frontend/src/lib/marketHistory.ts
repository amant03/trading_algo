import { fetchWithTimeout } from '../api';
import type { HistoryRow } from '../types';

export type MarketHistoryRange = '6mo' | '1y' | '3y' | '5y' | '10y' | 'max';

const cache = new Map<string, Promise<HistoryRow[]>>();

/** Cached close series for the stock/commodity charts. */
export function loadMarketHistory(
  symbol: string,
  range: MarketHistoryRange,
  global = false,
): Promise<HistoryRow[]> {
  const key = `${symbol.trim().toUpperCase()}:${range}:${global ? 'g' : 'i'}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const task = fetchWithTimeout(
    `/api/chart?symbol=${encodeURIComponent(symbol)}&range=${range}${global ? '&global=1' : ''}`,
    { cache: 'no-store' },
    20_000,
  )
    .then(async (res) => {
      if (!res.ok) throw new Error(String(res.status));
      const body = (await res.json()) as { rows?: HistoryRow[] };
      return (body.rows ?? []).filter((row) => Number.isFinite(row?.t) && Number.isFinite(row?.c) && row.c > 0);
    })
    .catch((error) => {
      cache.delete(key);
      throw error;
    });
  cache.set(key, task);
  return task;
}
