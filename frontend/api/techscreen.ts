// NSE technical screen from the TradingView scanner (same source as
// in.tradingview.com). Daily ratings, top names by market cap or specific
// symbols for the stock-page / lens-modal lookup.
//
// NOTE: self-contained on purpose — Vercel compiles each api/*.ts as its own
// function, so relative imports from ../src break at runtime.
//
// GET /api/techscreen?limit=200
// GET /api/techscreen?symbols=SPARC,BAJAJ-AUTO  (max 50)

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

type PointSignal = 'Buy' | 'Neutral' | 'Sell';
type TvRating = 'Strong Buy' | 'Buy' | 'Neutral' | 'Sell' | 'Strong Sell';

interface TechPoint {
  group: 'oscillator' | 'ma';
  label: string;
  value: string;
  signal: PointSignal | null;
}

interface TechRow {
  symbol: string;
  tv: string;
  name: string;
  sector: string;
  exchange: string;
  price: number | null;
  changePct: number | null;
  marketCap: number | null;
  osc: number | null;
  ma: number | null;
  all: number | null;
  techScore: number | null;
  rating: TvRating | null;
  buy: number;
  neutral: number;
  sell: number;
  points: TechPoint[];
}

const TECH_COLUMNS = [
  'name',
  'description',
  'close',
  'change',
  'market_cap_basic',
  'sector',
  'exchange',
  'Recommend.Other',
  'Recommend.All',
  'Recommend.MA',
  'RSI',
  'RSI[1]',
  'Stoch.K',
  'Stoch.D',
  'Stoch.K[1]',
  'Stoch.D[1]',
  'CCI20',
  'CCI20[1]',
  'ADX',
  'ADX+DI',
  'ADX-DI',
  'ADX+DI[1]',
  'ADX-DI[1]',
  'AO',
  'AO[1]',
  'AO[2]',
  'Mom',
  'Mom[1]',
  'MACD.macd',
  'MACD.signal',
  'Rec.Stoch.RSI',
  'Stoch.RSI.K',
  'Rec.WR',
  'W.R',
  'Rec.BBPower',
  'BBPower',
  'Rec.UO',
  'UO',
  'EMA10',
  'SMA10',
  'EMA20',
  'SMA20',
  'EMA30',
  'SMA30',
  'EMA50',
  'SMA50',
  'EMA100',
  'SMA100',
  'EMA200',
  'SMA200',
  'Rec.Ichimoku',
  'Ichimoku.BLine',
  'Rec.VWMA',
  'VWMA',
  'Rec.HullMA9',
  'HullMA9',
] as const;

const num = (v: unknown): number | null => (typeof v === 'number' && isFinite(v) ? v : null);
const str = (v: unknown): string => (typeof v === 'string' ? v : '');

function nfmt(v: number | null, digits = 2): string {
  if (v == null || !isFinite(v)) return '—';
  return v.toLocaleString('en-IN', { minimumFractionDigits: digits, maximumFractionDigits: digits });
}

function tvRating(v: number | null): TvRating | null {
  if (v == null || !isFinite(v)) return null;
  if (v > 0.5) return 'Strong Buy';
  if (v > 0.1) return 'Buy';
  if (v >= -0.1) return 'Neutral';
  if (v >= -0.5) return 'Sell';
  return 'Strong Sell';
}

function techToScore(v: number | null): number | null {
  if (v == null || !isFinite(v)) return null;
  const c = Math.max(-1, Math.min(1, v));
  return Math.round(((c + 1) / 2) * 100);
}

function fromRec(v: number | null): PointSignal | null {
  if (v == null) return null;
  if (v >= 0.5) return 'Buy';
  if (v <= -0.5) return 'Sell';
  return 'Neutral';
}

function fromMa(ma: number | null, close: number | null): PointSignal | null {
  if (ma == null || close == null) return null;
  if (ma < close) return 'Buy';
  if (ma > close) return 'Sell';
  return 'Neutral';
}

function rsiSignal(rsi: number | null, prev: number | null): PointSignal | null {
  if (rsi == null || prev == null) return null;
  if (rsi < 30 && prev < rsi) return 'Buy';
  if (rsi > 70 && prev > rsi) return 'Sell';
  return 'Neutral';
}

function stochSignal(k: number | null, d: number | null, k1: number | null, d1: number | null): PointSignal | null {
  if (k == null || d == null || k1 == null || d1 == null) return null;
  if (k < 20 && d < 20 && k > d && k1 < d1) return 'Buy';
  if (k > 80 && d > 80 && k < d && k1 > d1) return 'Sell';
  return 'Neutral';
}

function cciSignal(cci: number | null, prev: number | null): PointSignal | null {
  if (cci == null || prev == null) return null;
  if (cci < -100 && cci > prev) return 'Buy';
  if (cci > 100 && cci < prev) return 'Sell';
  return 'Neutral';
}

function adxSignal(
  adx: number | null,
  pdi: number | null,
  ndi: number | null,
  pdi1: number | null,
  ndi1: number | null,
): PointSignal | null {
  if (adx == null || pdi == null || ndi == null || pdi1 == null || ndi1 == null) return null;
  if (adx > 20 && pdi1 < ndi1 && pdi > ndi) return 'Buy';
  if (adx > 20 && pdi1 > ndi1 && pdi < ndi) return 'Sell';
  return 'Neutral';
}

function aoSignal(ao: number | null, ao1: number | null, ao2: number | null): PointSignal | null {
  if (ao == null || ao1 == null || ao2 == null) return null;
  if ((ao > 0 && ao1 < 0) || (ao > 0 && ao1 > 0 && ao > ao1 && ao2 > ao1)) return 'Buy';
  if ((ao < 0 && ao1 > 0) || (ao < 0 && ao1 < 0 && ao < ao1 && ao2 > ao1)) return 'Sell';
  return 'Neutral';
}

function momSignal(mom: number | null, prev: number | null): PointSignal | null {
  if (mom == null || prev == null) return null;
  if (mom > prev) return 'Buy';
  if (mom < prev) return 'Sell';
  return 'Neutral';
}

function macdSignal(macd: number | null, signal: number | null): PointSignal | null {
  if (macd == null || signal == null) return null;
  if (macd > signal) return 'Buy';
  if (macd < signal) return 'Sell';
  return 'Neutral';
}

function nseTickerMap(symbols: Iterable<string>): { tickers: string[]; byTicker: Map<string, string> } {
  const tickers: string[] = [];
  const byTicker = new Map<string, string>();
  for (const raw of symbols) {
    const sym = String(raw).trim().toUpperCase().replace(/^NSE:/, '');
    if (!SYMBOL_RE.test(sym)) continue;
    const candidates = [`NSE:${sym}`];
    if (sym.includes('-')) candidates.push(`NSE:${sym.replace(/-/g, '_')}`);
    for (const ticker of candidates) {
      if (byTicker.has(ticker)) continue;
      byTicker.set(ticker, sym);
      tickers.push(ticker);
    }
  }
  return { tickers, byTicker };
}

function parseScanRows(hits: { s: string; d: unknown[] }[]): TechRow[] {
  const at = (d: unknown[], name: (typeof TECH_COLUMNS)[number]): unknown => d[TECH_COLUMNS.indexOf(name)];
  const out: TechRow[] = [];
  const seen = new Set<string>();

  for (const hit of hits) {
    const d = hit.d ?? [];
    const symbol = (str(hit.s).split(':').pop() ?? '').toUpperCase();
    if (!symbol || seen.has(symbol)) continue;
    const price = num(at(d, 'close'));
    const all = num(at(d, 'Recommend.All'));
    if (price == null || all == null) continue;
    seen.add(symbol);

    const rsi = num(at(d, 'RSI'));
    const stochK = num(at(d, 'Stoch.K'));
    const stochD = num(at(d, 'Stoch.D'));
    const cci = num(at(d, 'CCI20'));
    const adx = num(at(d, 'ADX'));
    const pdi = num(at(d, 'ADX+DI'));
    const ndi = num(at(d, 'ADX-DI'));
    const ao = num(at(d, 'AO'));
    const mom = num(at(d, 'Mom'));
    const macd = num(at(d, 'MACD.macd'));
    const macdSig = num(at(d, 'MACD.signal'));

    const points: TechPoint[] = [
      { group: 'oscillator', label: 'RSI (14)', value: rsi == null ? '—' : nfmt(rsi, 1), signal: rsiSignal(rsi, num(at(d, 'RSI[1]'))) },
      { group: 'oscillator', label: 'Stochastic (14, 3, 3)', value: stochK == null ? '—' : `%K ${nfmt(stochK, 1)} · %D ${nfmt(stochD, 1)}`, signal: stochSignal(stochK, stochD, num(at(d, 'Stoch.K[1]')), num(at(d, 'Stoch.D[1]'))) },
      { group: 'oscillator', label: 'CCI (20)', value: cci == null ? '—' : nfmt(cci, 1), signal: cciSignal(cci, num(at(d, 'CCI20[1]'))) },
      { group: 'oscillator', label: 'ADX (14)', value: adx == null ? '—' : `${nfmt(adx, 1)} · +DI ${nfmt(pdi, 1)} · −DI ${nfmt(ndi, 1)}`, signal: adxSignal(adx, pdi, ndi, num(at(d, 'ADX+DI[1]')), num(at(d, 'ADX-DI[1]'))) },
      { group: 'oscillator', label: 'Awesome Oscillator', value: ao == null ? '—' : nfmt(ao, 2), signal: aoSignal(ao, num(at(d, 'AO[1]')), num(at(d, 'AO[2]'))) },
      { group: 'oscillator', label: 'Momentum (10)', value: mom == null ? '—' : nfmt(mom, 2), signal: momSignal(mom, num(at(d, 'Mom[1]'))) },
      { group: 'oscillator', label: 'MACD (12, 26, 9)', value: macd == null ? '—' : `${nfmt(macd, 2)} vs signal ${nfmt(macdSig, 2)}`, signal: macdSignal(macd, macdSig) },
      { group: 'oscillator', label: 'Stochastic RSI (3, 3, 14, 14)', value: nfmt(num(at(d, 'Stoch.RSI.K')), 1), signal: fromRec(num(at(d, 'Rec.Stoch.RSI'))) },
      { group: 'oscillator', label: 'Williams %R (14)', value: nfmt(num(at(d, 'W.R')), 1), signal: fromRec(num(at(d, 'Rec.WR'))) },
      { group: 'oscillator', label: 'Bull Bear Power', value: nfmt(num(at(d, 'BBPower')), 2), signal: fromRec(num(at(d, 'Rec.BBPower'))) },
      { group: 'oscillator', label: 'Ultimate Oscillator (7, 14, 28)', value: nfmt(num(at(d, 'UO')), 1), signal: fromRec(num(at(d, 'Rec.UO'))) },
    ];

    const mas: [string, (typeof TECH_COLUMNS)[number]][] = [
      ['EMA (10)', 'EMA10'],
      ['SMA (10)', 'SMA10'],
      ['EMA (20)', 'EMA20'],
      ['SMA (20)', 'SMA20'],
      ['EMA (30)', 'EMA30'],
      ['SMA (30)', 'SMA30'],
      ['EMA (50)', 'EMA50'],
      ['SMA (50)', 'SMA50'],
      ['EMA (100)', 'EMA100'],
      ['SMA (100)', 'SMA100'],
      ['EMA (200)', 'EMA200'],
      ['SMA (200)', 'SMA200'],
    ];
    for (const [label, key] of mas) {
      const level = num(at(d, key));
      points.push({
        group: 'ma',
        label,
        value: level == null ? '—' : nfmt(level, 2),
        signal: fromMa(level, price),
      });
    }
    points.push(
      { group: 'ma', label: 'Ichimoku (9, 26, 52)', value: nfmt(num(at(d, 'Ichimoku.BLine')), 2), signal: fromRec(num(at(d, 'Rec.Ichimoku'))) },
      { group: 'ma', label: 'VWMA (20)', value: nfmt(num(at(d, 'VWMA')), 2), signal: fromRec(num(at(d, 'Rec.VWMA'))) },
      { group: 'ma', label: 'Hull MA (9)', value: nfmt(num(at(d, 'HullMA9')), 2), signal: fromRec(num(at(d, 'Rec.HullMA9'))) },
    );

    let buy = 0;
    let neutral = 0;
    let sell = 0;
    for (const p of points) {
      if (p.signal === 'Buy') buy += 1;
      else if (p.signal === 'Sell') sell += 1;
      else if (p.signal === 'Neutral') neutral += 1;
    }

    out.push({
      symbol,
      tv: str(hit.s).toUpperCase(),
      name: str(at(d, 'description')) || str(at(d, 'name')) || symbol,
      sector: str(at(d, 'sector')),
      exchange: str(at(d, 'exchange')) || 'NSE',
      price,
      changePct: num(at(d, 'change')),
      marketCap: num(at(d, 'market_cap_basic')),
      osc: num(at(d, 'Recommend.Other')),
      ma: num(at(d, 'Recommend.MA')),
      all,
      techScore: techToScore(all),
      rating: tvRating(all),
      buy,
      neutral,
      sell,
      points,
    });
  }
  out.sort((a, b) => (b.techScore ?? -1) - (a.techScore ?? -1));
  return out;
}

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
