// NSE technical screen from the TradingView scanner (same source as
// in.tradingview.com). Daily ratings, top names by market cap or specific
// symbols for the stock-page / lens-modal lookup.
//
// GET /api/techscreen?limit=200
// GET /api/techscreen?symbols=SPARC,BAJAJ-AUTO  (max 50)

import { TECH_COLUMNS, nseTickerMap, parseScanRows, type TechRow } from '../src/lib/lenses';

const SCAN_URL = 'https://scanner.tradingview.com/india/scan';
const TV_HEADERS: Record<string, string> = {
  'Content-Type': 'application/json',
  'User-Agent':
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
  Origin: 'https://in.tradingview.com',
  Referer: 'https://in.tradingview.com/',
};
const SYMBOL_RE = /^[A-Z0-9&_.-]{1,30}$/;
const MAX_SYMBOLS = 50;

function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json',
      'Cache-Control': status === 200 ? 'public, max-age=45' : 'no-store, max-age=0',
      'Access-Control-Allow-Origin': '*',
    },
  });
}

const TTL_MS = 60_000;
interface CacheVal { at: number; key: string; rows: TechRow[] }
const cache = new Map<string, CacheVal>();

function readCache(key: string, now: number): CacheVal | null {
  const hit = cache.get(key);
  if (!hit) return null;
  if (now - hit.at >= TTL_MS) {
    cache.delete(key);
    return null;
  }
  return hit;
}

function writeCache(key: string, now: number, rows: TechRow[]): void {
  cache.set(key, { at: now, key, rows });
  if (cache.size > 20) {
    const oldest = [...cache.entries()].sort((a, b) => a[1].at - b[1].at)[0];
    if (oldest) cache.delete(oldest[0]);
  }
}

async function scan(body: unknown): Promise<TechRow[] | null> {
  const res = await fetch(SCAN_URL, {
    method: 'POST',
    headers: TV_HEADERS,
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(15_000),
  });
  if (!res.ok) return null;
  const parsed = (await res.json()) as { data?: { s: string; d: unknown[] }[] };
  return parseScanRows(parsed.data ?? []);
}

export async function GET(request: Request): Promise<Response> {
  try {
    const url = new URL(request.url);
    const rawSymbols = (url.searchParams.get('symbols') ?? url.searchParams.get('symbol') ?? '').trim();
    const now = Date.now();

    if (rawSymbols) {
      const symbols = [...new Set(
        rawSymbols.toUpperCase().split(',').map((s) => s.trim().replace(/^NSE:/, '')).filter(Boolean),
      )].slice(0, MAX_SYMBOLS);
      if (!symbols.length) return json({ error: 'symbols required, e.g. ?symbols=SPARC' }, 400);
      const bad = symbols.find((s) => !SYMBOL_RE.test(s));
      if (bad) return json({ error: `bad symbol "${bad}" — use NSE symbols like SPARC` }, 400);

      const key = `symbols:${symbols.slice().sort().join(',')}`;
      const hit = readCache(key, now);
      if (hit) {
        return json({ asOf: new Date(hit.at).toISOString(), source: 'cache', market: 'india', count: hit.rows.length, rows: hit.rows });
      }

      const { tickers, byTicker } = nseTickerMap(symbols);
      const rows = await scan({ symbols: { tickers }, options: { lang: 'en' }, columns: [...TECH_COLUMNS] });
      if (!rows) return json({ error: 'tradingview scanner unavailable — try again shortly' }, 502);
      const canonical = rows
        .map((row) => ({ ...row, symbol: byTicker.get(row.tv) ?? row.symbol }))
        .filter((row, i, arr) => arr.findIndex((r) => r.symbol === row.symbol) === i);
      writeCache(key, now, canonical);
      return json({
        asOf: new Date(now).toISOString(),
        source: 'tradingview',
        market: 'india',
        count: canonical.length,
        requested: symbols,
        rows: canonical,
      });
    }

    const limit = Math.min(250, Math.max(20, Math.round(Number(url.searchParams.get('limit') ?? 200)) || 200));
    const key = `limit:${limit}`;
    const hit = readCache(key, now);
    if (hit) {
      return json({ asOf: new Date(hit.at).toISOString(), source: 'cache', market: 'india', count: hit.rows.length, rows: hit.rows });
    }

    const rows = await scan({
      filter: [{ left: 'exchange', operation: 'equal', right: 'NSE' }],
      options: { lang: 'en' },
      symbols: { query: { types: [] }, tickers: [] },
      sort: { sortBy: 'market_cap_basic', sortOrder: 'desc' },
      range: [0, limit],
      columns: [...TECH_COLUMNS],
      markets: ['india'],
    });
    if (!rows) return json({ error: 'tradingview scanner unavailable — try again shortly' }, 502);
    writeCache(key, now, rows);
    return json({ asOf: new Date(now).toISOString(), source: 'tradingview', market: 'india', count: rows.length, rows });
  } catch {
    return json({ error: 'tradingview scanner unreachable — try again shortly' }, 502);
  }
}
