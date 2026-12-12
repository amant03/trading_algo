// Top names by BSE/NSE market cap — used for the dashboard live tape.
export const LIVE_SYMBOLS: string[] = [
  'RELIANCE',
  'BHARTIARTL',
  'HDFCBANK',
  'ICICIBANK',
  'SBIN',
  'TCS',
  'BAJFINANCE',
  'LT',
  'LICI',
  'HINDUNILVR',
  'SUNPHARMA',
  'TITAN',
  'INFY',
  'KOTAKBANK',
  'ADANIPOWER',
  'ADANIENT',
  'MARUTI',
  'ADANIPORTS',
  'M&M',
  'AXISBANK',
  'HCLTECH',
  'HAL',
  'ITC',
  'BAJAJ-AUTO',
  'ULTRACEMCO',
  'NTPC',
  'JSWSTEEL',
  'BAJAJFINSV',
  'ETERNAL',
  'BEL',
  'ONGC',
  'NESTLEIND',
  'COALINDIA',
  'DIVISLAB',
  'HINDZINC',
  'POWERGRID',
  'SHRIRAMFIN',
  'DMART',
  'ASIANPAINT',
  'TATASTEEL',
  'HINDALCO',
  'GRASIM',
  'EICHERMOT',
  'ADANIGREEN',
  'SOLARINDS',
  'TVSMOTOR',
  'INDIGO',
  'IOC',
  'TORNTPHARM',
  'HYUNDAI',
  'MOTHERSON',
  'ADANIENSOL',
  'VAML',
  'SBILIFE',
  'WIPRO',
  'TMCV',
  'DLF',
  'IDEA',
  'PIDILITIND',
  'ABB',
  'TATACAP',
  'CHOLAFIN',
  'JIOFIN',
  'TECHM',
  'ICICIAMC',
  'TRENT',
  'BHEL',
  'BOSCHLTD',
  'CGPOWER',
  'SIEMENS',
  'CUMMINSIND',
  'UNIONBANK',
  'POWERINDIA',
  'VBL',
  'PNB',
  'BPCL',
  'LTM',
  'APOLLOHOSP',
  'POLYCAB',
  'BAJAJHLDNG',
  'GROWW',
  'BANKBARODA',
  'GVT&D',
  'BRITANNIA',
  'LENSKART',
  'LODHA',
  'PFC',
  'TATAPOWER',
  'MUTHOOTFIN',
  'JINDALSTEL',
  'HDFCLIFE',
  'INDIANB',
  'GAIL',
  'ZYDUSLIFE',
  'ENRIN',
  'LGEINDIA',
  'SBIFUNDS',
  'CANBK',
  'TMPV',
  'CIPLA',
  'ABCAPITAL',
  'IRFC',
  'PAYTM',
  'HEROMOTOCO',
  'MARICO',
  'VEDL',
  'HDFCAMC',
  'LAURUSLABS',
  'UNITDSPR',
  'OFSS',
  'INDHOTEL',
  'GMRAIRPORT',
  'LLOYDSME',
  'TATACONSUM',
  'ASHOKLEY',
  'AMBUJACEM',
  'MAZDOCK',
  'INDUSTOWER',
  'NYKAA',
  'MEESHO',
];

// Shared NSE quote/chart helpers used by Vercel serverless functions
// (`frontend/api/*.ts`) and the Vite dev middleware. No React imports.

export const NSE_UNIVERSE: { symbol: string; name: string; sector: string }[] = [
  { symbol: 'RELIANCE', name: 'Reliance Industries Ltd', sector: 'Energy' },
  { symbol: 'TCS', name: 'Tata Consultancy Services Ltd', sector: 'IT' },
  { symbol: 'HDFCBANK', name: 'HDFC Bank Ltd', sector: 'Banking' },
  { symbol: 'ICICIBANK', name: 'ICICI Bank Ltd', sector: 'Banking' },
  { symbol: 'INFY', name: 'Infosys Ltd', sector: 'IT' },
  { symbol: 'ITC', name: 'ITC Ltd', sector: 'FMCG' },
  { symbol: 'BHARTIARTL', name: 'Bharti Airtel Ltd', sector: 'Telecom' },
  { symbol: 'SBIN', name: 'State Bank of India', sector: 'Banking' },
  { symbol: 'KOTAKBANK', name: 'Kotak Mahindra Bank Ltd', sector: 'Banking' },
  { symbol: 'AXISBANK', name: 'Axis Bank Ltd', sector: 'Banking' },
  { symbol: 'LT', name: 'Larsen & Toubro Ltd', sector: 'Capital Goods' },
  { symbol: 'HINDUNILVR', name: 'Hindustan Unilever Ltd', sector: 'FMCG' },
  { symbol: 'SUNPHARMA', name: 'Sun Pharmaceutical Industries', sector: 'Pharma' },
  { symbol: 'BAJFINANCE', name: 'Bajaj Finance Ltd', sector: 'Financials' },
  { symbol: 'MARUTI', name: 'Maruti Suzuki India Ltd', sector: 'Auto' },
  { symbol: 'TITAN', name: 'Titan Company Ltd', sector: 'Consumer' },
  { symbol: 'ASIANPAINT', name: 'Asian Paints Ltd', sector: 'Consumer' },
  { symbol: 'ULTRACEMCO', name: 'UltraTech Cement Ltd', sector: 'Cement' },
  { symbol: 'NTPC', name: 'NTPC Ltd', sector: 'Power' },
  { symbol: 'ADANIENT', name: 'Adani Enterprises Ltd', sector: 'Conglomerate' },
  { symbol: 'ADANIPORTS', name: 'Adani Ports & SEZ Ltd', sector: 'Infrastructure' },
  { symbol: 'POWERGRID', name: 'Power Grid Corp of India', sector: 'Power' },
  { symbol: 'ONGC', name: 'Oil & Natural Gas Corp Ltd', sector: 'Energy' },
  { symbol: 'TATAMOTORS', name: 'Tata Motors Ltd', sector: 'Auto' },
  { symbol: 'TATASTEEL', name: 'Tata Steel Ltd', sector: 'Metals' },
  { symbol: 'JSWSTEEL', name: 'JSW Steel Ltd', sector: 'Metals' },
  { symbol: 'WIPRO', name: 'Wipro Ltd', sector: 'IT' },
  { symbol: 'TECHM', name: 'Tech Mahindra Ltd', sector: 'IT' },
  { symbol: 'HCLTECH', name: 'HCL Technologies Ltd', sector: 'IT' },
  { symbol: 'NESTLEIND', name: 'Nestle India Ltd', sector: 'FMCG' },
  { symbol: 'M&M', name: 'Mahindra & Mahindra Ltd', sector: 'Auto' },
  { symbol: 'TATACONSUM', name: 'Tata Consumer Products Ltd', sector: 'FMCG' },
  { symbol: 'BAJAJFINSV', name: 'Bajaj Finserv Ltd', sector: 'Financials' },
  { symbol: 'HDFCLIFE', name: 'HDFC Life Insurance Co', sector: 'Insurance' },
  { symbol: 'SBILIFE', name: 'SBI Life Insurance Co', sector: 'Insurance' },
  { symbol: 'DRREDDY', name: "Dr. Reddy's Laboratories Ltd", sector: 'Pharma' },
  { symbol: 'CIPLA', name: 'Cipla Ltd', sector: 'Pharma' },
  { symbol: 'APOLLOHOSP', name: 'Apollo Hospitals Enterprise', sector: 'Healthcare' },
  { symbol: 'GRASIM', name: 'Grasim Industries Ltd', sector: 'Cement' },
  { symbol: 'HINDALCO', name: 'Hindalco Industries Ltd', sector: 'Metals' },
  { symbol: 'BPCL', name: 'Bharat Petroleum Corp Ltd', sector: 'Energy' },
  { symbol: 'COALINDIA', name: 'Coal India Ltd', sector: 'Energy' },
  { symbol: 'EICHERMOT', name: 'Eicher Motors Ltd', sector: 'Auto' },
  { symbol: 'HEROMOTOCO', name: 'Hero MotoCorp Ltd', sector: 'Auto' },
  { symbol: 'INDUSINDBK', name: 'IndusInd Bank Ltd', sector: 'Banking' },
  { symbol: 'BRITANNIA', name: 'Britannia Industries Ltd', sector: 'FMCG' },
  { symbol: 'DIVISLAB', name: "Divi's Laboratories Ltd", sector: 'Pharma' },
  { symbol: 'BAJAJ-AUTO', name: 'Bajaj Auto Ltd', sector: 'Auto' },
  { symbol: 'TATAPOWER', name: 'Tata Power Co Ltd', sector: 'Power' },
  { symbol: 'IRCTC', name: 'Indian Railway Catering & Tourism Corp', sector: 'Travel' },
  { symbol: 'IDEA', name: 'Vodafone Idea Ltd', sector: 'Telecom' },
  { symbol: 'HAL', name: 'Hindustan Aeronautics Ltd', sector: 'Defence' },
];

export const NSE_SYMBOLS = LIVE_SYMBOLS;

export const YAHOO_HOSTS = ['https://query1.finance.yahoo.com', 'https://query2.finance.yahoo.com'];

export const YAHOO_HEADERS: Record<string, string> = {
  'User-Agent':
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36',
  Accept: 'application/json,text/plain,*/*',
  'Accept-Language': 'en-IN,en;q=0.9',
  Referer: 'https://finance.yahoo.com/',
  Origin: 'https://finance.yahoo.com',
};

export interface OHLCV {
  t: number;
  o: number;
  h: number;
  l: number;
  c: number;
  v: number;
}

export interface LiveQuote {
  symbol: string;
  name: string;
  sector: string;
  price: number;
  prevClose: number;
  changePct: number;
  change: number;
  dayHigh: number;
  dayLow: number;
  volume: number;
  ts: number;
}

export interface IndexQuote {
  symbol: string;
  price: number;
  changePct: number;
  timestamp: number;
}

export const RANGES: Record<string, { interval: string; label: string }> = {
  '1d': { interval: '1m', label: '1D' },
  '5d': { interval: '15m', label: '5D' },
  '1mo': { interval: '60m', label: '1M' },
  '6mo': { interval: '1d', label: '6M' },
  '1y': { interval: '1d', label: '1Y' },
  '5y': { interval: '1wk', label: '5Y' },
  '10y': { interval: '1mo', label: '10Y' },
  max: { interval: '1mo', label: 'MAX' },
};

const META_NUM = (meta: Record<string, unknown> | undefined, k: string): number | null => {
  const v = meta?.[k];
  return typeof v === 'number' && isFinite(v) ? v : null;
};

/** Same Yahoo aliases the live quote route uses. Chart history has to resolve
 *  them too, or Sensex and the sector indices come back as missing candles. */
const INDEX_TICKERS: Record<string, string> = {
  NIFTY50: '^NSEI',
  NIFTY: '^NSEI',
  '^NSEI': '^NSEI',
  SENSEX: '^BSESN',
  '^BSESN': '^BSESN',
  BANKNIFTY: '^NSEBANK',
  '^NSEBANK': '^NSEBANK',
  NIFTYIT: '^CNXIT',
  '^CNXIT': '^CNXIT',
  NIFTYMIDCAP: '^NSEMDCP50',
  '^NSEMDCP50': '^NSEMDCP50',
  NIFTYAUTO: '^CNXAUTO',
  '^CNXAUTO': '^CNXAUTO',
  NIFTYPHARMA: '^CNXPHARMA',
  '^CNXPHARMA': '^CNXPHARMA',
  NIFTYFMCG: '^CNXFMCG',
  '^CNXFMCG': '^CNXFMCG',
  NIFTYMETAL: '^CNXMETAL',
  '^CNXMETAL': '^CNXMETAL',
  NIFTYENERGY: '^CNXENERGY',
  '^CNXENERGY': '^CNXENERGY',
  NIFTYFIN: '^CNXFIN',
  '^CNXFIN': '^CNXFIN',
  INDIAVIX: '^INDIAVIX',
  '^INDIAVIX': '^INDIAVIX',
};

const INDEX_ALIASES: Record<string, string> = {
  '^NSEI': 'NIFTY50',
  '^BSESN': 'SENSEX',
  '^NSEBANK': 'BANKNIFTY',
  '^CNXIT': 'NIFTYIT',
  '^NSEMDCP50': 'NIFTYMIDCAP',
  '^CNXAUTO': 'NIFTYAUTO',
  '^CNXPHARMA': 'NIFTYPHARMA',
  '^CNXFMCG': 'NIFTYFMCG',
  '^CNXMETAL': 'NIFTYMETAL',
  '^CNXENERGY': 'NIFTYENERGY',
  '^CNXFIN': 'NIFTYFIN',
  '^INDIAVIX': 'INDIAVIX',
};

export function yahooTicker(symbol: string): string {
  const key = symbol.trim().toUpperCase();
  if (INDEX_TICKERS[key]) return INDEX_TICKERS[key];
  return `${symbol}.NS`;
}

export function stripYahooTicker(raw: string): string {
  const key = raw.trim().toUpperCase();
  if (INDEX_ALIASES[key]) return INDEX_ALIASES[key];
  return key.replace(/\.(NS|BO)$/, '');
}

/** NSE cash session 09:15–15:30 IST, Mon–Fri. */
export function isIstMarketHours(now = Date.now()): boolean {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Kolkata',
    weekday: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(new Date(now));
  const wd = parts.find((p) => p.type === 'weekday')?.value ?? '';
  if (wd === 'Sat' || wd === 'Sun') return false;
  const hour = Number(parts.find((p) => p.type === 'hour')?.value ?? 0);
  const minute = Number(parts.find((p) => p.type === 'minute')?.value ?? 0);
  const hm = hour * 60 + minute;
  return hm >= 9 * 60 && hm <= 15 * 60 + 40;
}

function istMinutes(epochSec: number): number {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Kolkata',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(new Date(epochSec * 1000));
  const hour = Number(parts.find((p) => p.type === 'hour')?.value ?? 0);
  const minute = Number(parts.find((p) => p.type === 'minute')?.value ?? 0);
  return hour * 60 + minute;
}

export function filterIstSession(rows: OHLCV[], range: string): OHLCV[] {
  if (range !== '1d' && range !== '5d') return rows;
  const lo = 9 * 60 + 15;
  const hi = 15 * 60 + 30;
  const kept = rows.filter((r) => {
    const m = istMinutes(r.t);
    return m >= lo && m <= hi;
  });
  return kept.length > 8 ? kept : rows;
}

export async function yahooJson<T>(pathAndQuery: string, timeoutMs = 7_000): Promise<T | null> {
  for (const host of YAHOO_HOSTS) {
    try {
      const res = await fetch(`${host}${pathAndQuery}`, {
        headers: YAHOO_HEADERS,
        signal: AbortSignal.timeout(timeoutMs),
      });
      if (!res.ok) continue;
      return (await res.json()) as T;
    } catch {
      continue;
    }
  }
  return null;
}

type ChartBody = {
  chart?: {
    result?: Array<{
      meta?: Record<string, unknown>;
      timestamp?: number[];
      indicators?: {
        quote?: Array<{
          open?: (number | null)[];
          high?: (number | null)[];
          low?: (number | null)[];
          close?: (number | null)[];
          volume?: (number | null)[];
        }>;
      };
    }>;
  };
};

function rowsFromChart(body: ChartBody | null): { rows: OHLCV[]; meta: Record<string, unknown> } | null {
  const r = body?.chart?.result?.[0];
  const ts = r?.timestamp;
  const q = r?.indicators?.quote?.[0];
  const meta = (r?.meta ?? {}) as Record<string, unknown>;
  if (!ts?.length || !q?.close) return null;
  const rows: OHLCV[] = [];
  for (let i = 0; i < ts.length; i++) {
    const o = q.open?.[i];
    const h = q.high?.[i];
    const l = q.low?.[i];
    const c = q.close?.[i];
    if (o == null || h == null || l == null || c == null) continue;
    if (!(o > 0) || !(c > 0)) continue;
    rows.push({
      t: Math.floor(ts[i]),
      o,
      h,
      l,
      c,
      v: Math.round(q.volume?.[i] ?? 0),
    });
  }
  if (!rows.length) return null;
  return { rows, meta };
}

export async function fetchChart(
  symbol: string,
  range: string,
  interval: string,
  global = false,
): Promise<OHLCV[] | null> {
  const indexTicker = INDEX_TICKERS[symbol.trim().toUpperCase()];
  const tickers = global ? [symbol] : indexTicker ? [indexTicker] : [yahooTicker(symbol), `${symbol}.BO`];
  for (const ticker of tickers) {
    const qs =
      `/v8/finance/chart/${encodeURIComponent(ticker)}` +
      `?range=${encodeURIComponent(range)}&interval=${encodeURIComponent(interval)}` +
      `&includePrePost=false&events=div%2Csplit&lang=en-IN&region=IN`;
    const body = await yahooJson<ChartBody>(qs);
    const parsed = rowsFromChart(body);
    if (parsed) return global ? parsed.rows : filterIstSession(parsed.rows, range);
  }
  return null;
}

function quoteFromMeta(symbol: string, meta: Record<string, unknown>): LiveQuote | null {
  const price = META_NUM(meta, 'regularMarketPrice');
  const prevClose =
    META_NUM(meta, 'chartPreviousClose') ??
    META_NUM(meta, 'previousClose') ??
    META_NUM(meta, 'regularMarketPreviousClose');
  if (price == null || prevClose == null || prevClose <= 0) return null;
  const info = NSE_UNIVERSE.find((s) => s.symbol === symbol);
  const change = price - prevClose;
  const ts = META_NUM(meta, 'regularMarketTime');
  const yahooName =
    typeof meta.shortName === 'string' ? meta.shortName : typeof meta.longName === 'string' ? meta.longName : '';
  return {
    symbol,
    name: info?.name ?? (yahooName || symbol),
    sector: info?.sector ?? '',
    price,
    prevClose,
    changePct: (change / prevClose) * 100,
    change,
    dayHigh: META_NUM(meta, 'regularMarketDayHigh') ?? price,
    dayLow: META_NUM(meta, 'regularMarketDayLow') ?? price,
    volume: Math.round(META_NUM(meta, 'regularMarketVolume') ?? 0),
    ts: ts != null && ts < 1e12 ? ts * 1000 : (ts ?? Date.now()),
  };
}

type SparkPoint = {
  symbol?: string;
  fulldayPrice?: number;
  fulldayChange?: number;
  fulldayChangePercent?: number;
  close?: (number | null)[];
  timestamp?: number[];
  meta?: Record<string, unknown>;
};

async function fetchQuotesSpark(symbols: string[]): Promise<LiveQuote[]> {
  const tickers = symbols.map(yahooTicker).join(',');
  const qs = `/v8/finance/spark?symbols=${encodeURIComponent(tickers)}&range=1d&interval=5m&includePrePost=false`;
  const body = await yahooJson<Record<string, unknown>>(qs, 9_000);
  if (!body) return [];
  const out: LiveQuote[] = [];

  const legacy = (
    body as { spark?: { result?: Array<{ symbol?: string; response?: Array<{ meta?: Record<string, unknown> }> }> } }
  ).spark?.result;
  if (Array.isArray(legacy)) {
    for (const item of legacy) {
      const raw = item.symbol ?? '';
      const sym = stripYahooTicker(raw);
      const resp = Array.isArray(item.response) ? item.response[0] : undefined;
      const q = quoteFromMeta(sym === 'NIFTY50' ? 'NIFTY50' : sym, resp?.meta ?? {});
      if (q) out.push(q);
    }
    if (out.length) return out;
  }

  for (const [key, val] of Object.entries(body)) {
    if (key === 'spark' || !val || typeof val !== 'object') continue;
    const v = val as SparkPoint;
    const raw = v.symbol ?? key;
    const sym = stripYahooTicker(raw);
    const closes = (v.close ?? []).filter((n): n is number => typeof n === 'number' && n > 0);
    const price = typeof v.fulldayPrice === 'number' ? v.fulldayPrice : closes[closes.length - 1];
    if (price == null || !(price > 0)) continue;
    const changePct = typeof v.fulldayChangePercent === 'number' ? v.fulldayChangePercent : 0;
    const prevClose = price / (1 + changePct / 100);
    const info = NSE_UNIVERSE.find((s) => s.symbol === sym);
    const ts = v.timestamp?.[v.timestamp.length - 1];
    out.push({
      symbol: sym === 'NIFTY50' ? 'NIFTY50' : sym,
      name: info?.name ?? sym,
      sector: info?.sector ?? '',
      price,
      prevClose,
      changePct,
      change: typeof v.fulldayChange === 'number' ? v.fulldayChange : price - prevClose,
      dayHigh: closes.length ? Math.max(...closes) : price,
      dayLow: closes.length ? Math.min(...closes) : price,
      volume: 0,
      ts: ts != null ? (ts < 1e12 ? ts * 1000 : ts) : Date.now(),
    });
  }
  return out;
}

async function fetchQuotesChart(symbols: string[]): Promise<LiveQuote[]> {
  const out: LiveQuote[] = [];
  const pool = 6;
  let cursor = 0;
  const workers = Array.from({ length: Math.min(pool, symbols.length) }, async () => {
    while (true) {
      const idx = cursor;
      cursor += 1;
      if (idx >= symbols.length) return;
      const symbol = symbols[idx];
      let q: LiveQuote | null = null;
      for (const ticker of [yahooTicker(symbol), `${symbol}.BO`]) {
        const qs = `/v8/finance/chart/${encodeURIComponent(ticker)}?range=1d&interval=5m&includePrePost=false`;
        const body = await yahooJson<ChartBody>(qs, 5_000);
        const parsed = rowsFromChart(body);
        q = quoteFromMeta(symbol, parsed?.meta ?? {});
        if (q) break;
      }
      if (q) out.push(q);
    }
  });
  await Promise.all(workers);
  return out;
}

export async function fetchQuotesFor(symbols: string[]): Promise<LiveQuote[]> {
  const unique = [
    ...new Set(symbols.map((s) => s.trim().toUpperCase()).filter((s) => s && s !== 'NIFTY50' && s !== '^NSEI')),
  ];
  const quotes: LiveQuote[] = [];
  const seen = new Set<string>();
  for (let i = 0; i < unique.length; i += 20) {
    const got = await fetchQuotesSpark(unique.slice(i, i + 20));
    for (const q of got) {
      if (seen.has(q.symbol)) continue;
      seen.add(q.symbol);
      quotes.push(q);
    }
  }
  const missing = unique.filter((s) => !seen.has(s));
  if (missing.length) {
    const extra = await fetchQuotesChart(missing.slice(0, 12));
    for (const q of extra) {
      if (seen.has(q.symbol)) continue;
      seen.add(q.symbol);
      quotes.push(q);
    }
  }
  return quotes;
}

export async function fetchLiveBundle(extra: string[] = []): Promise<{
  ts: number;
  quotes: LiveQuote[];
  index: IndexQuote | null;
}> {
  const quotes = await fetchQuotesFor(extra.length ? extra : LIVE_SYMBOLS);

  let index: IndexQuote | null = null;
  const niftySpark = await fetchQuotesSpark(['^NSEI']);
  const nifty = niftySpark[0] ?? (await fetchQuotesChart(['^NSEI']))[0];
  if (nifty) {
    index = { symbol: 'NIFTY 50', price: nifty.price, changePct: nifty.changePct, timestamp: nifty.ts };
  }

  return { ts: Date.now(), quotes, index };
}

export function jsonHeaders(): Record<string, string> {
  return {
    'Content-Type': 'application/json',
    'Cache-Control': 'no-store, max-age=0',
    'Access-Control-Allow-Origin': '*',
  };
}

// OHLCV chart relay for the static deploy. Mirrors Google Finance ranges
// (1D defaults to 1-minute bars during the NSE cash session).

const TTL_MS = 20_000;
const cache: Record<string, { at: number; rows: OHLCV[]; interval: string; range: string }> = {};

async function fetchChartWithFallback(
  symbol: string,
  range: string,
  interval: string,
  global = false,
): Promise<{ rows: OHLCV[]; interval: string; range: string } | null> {
  const rows = await fetchChart(symbol, range, interval, global);
  if (rows?.length) return { rows, interval, range };
  // When Yahoo has no bars at the preferred granularity (illiquid names,
  // weekends, holidays), step down to coarser intervals, then widen the
  // range so the Stock page shows the last session instead of "No candles".
  const FALLBACKS: Record<string, { range: string; interval: string }[]> = {
    '1d': [
      { range: '1d', interval: '5m' },
      { range: '1d', interval: '15m' },
      { range: '1d', interval: '30m' },
      { range: '5d', interval: '1m' },
      { range: '5d', interval: '15m' },
    ],
    '5d': [
      { range: '5d', interval: '60m' },
      { range: '5d', interval: '1d' },
      { range: '1mo', interval: '1d' },
    ],
    '1mo': [
      { range: '1mo', interval: '1d' },
      { range: '1mo', interval: '1wk' },
    ],
    '6mo': [{ range: '6mo', interval: '1wk' }],
    '1y': [{ range: '1y', interval: '1wk' }],
    '5y': [{ range: '5y', interval: '1mo' }],
    '10y': [{ range: '10y', interval: '1mo' }],
    max: [{ range: 'max', interval: '1mo' }],
  };
  for (const fb of FALLBACKS[range] ?? []) {
    const r = await fetchChart(symbol, fb.range, fb.interval, global);
    if (r?.length) return { rows: r, interval: fb.interval, range: fb.range };
  }
  return null;
}

// Vercel compiles each api/*.ts as its own function and does not bundle
// relative imports, so pulling in src/lib/screenerChart.ts crashed every
// /api/chart call (FUNCTION_INVOCATION_FAILED). These helpers are copied
// from that module. Keep the query strings and the series parser in sync.
type ScreenerChartId = 'pe' | 'pb' | 'salesMargin' | 'evEbitda' | 'mcapSales';

const SCREENER_CHARTS: Record<ScreenerChartId, { label: string; query: string }> = {
  pe: { label: 'P/E', query: 'Price to Earning-Median PE-EPS' },
  pb: { label: 'P/B', query: 'Price to book value-Median PBV-Book value' },
  salesMargin: { label: 'Sales & Margin', query: 'GPM-OPM-NPM-Quarter Sales' },
  evEbitda: { label: 'EV/EBITDA', query: 'EV Multiple-Median EV Multiple-EBITDA' },
  mcapSales: { label: 'Mkt Cap / Sales', query: 'Market Cap to Sales-Median Market Cap to Sales-Sales' },
};

const SCREENER_RANGES = [
  { id: '1m', label: '1M', days: 30 },
  { id: '6m', label: '6M', days: 180 },
  { id: '1y', label: '1Yr', days: 365 },
  { id: '3y', label: '3Yr', days: 1095 },
  { id: '5y', label: '5Yr', days: 1825 },
  { id: '10y', label: '10Yr', days: 3652 },
  { id: 'max', label: 'Max', days: 10000 },
] as const;

const SCREENER_DAY_SET = new Set<number>(SCREENER_RANGES.map((range) => range.days));

function isScreenerChartId(value: string): value is ScreenerChartId {
  return Object.prototype.hasOwnProperty.call(SCREENER_CHARTS, value);
}

function isScreenerDays(value: number): boolean {
  return SCREENER_DAY_SET.has(value);
}

const CHART_LINE = 'hsl(243, 93%, 67%)';
const CHART_BAR = 'hsl(225, 90%, 88%)';
const CHART_OPM = '#f08c00';
const CHART_NPM = '#0ea5a0';
const CHART_MEDIAN = 'hsl(0, 0%, 70%)';
const BAR_METRICS = new Set(['EPS', 'Quarter Sales', 'Sales', 'Book value', 'EBITDA', 'Quarter EBITDA']);

interface ChartPoint {
  t: number;
  v: number;
}

interface ChartSeries {
  metric: string;
  label: string;
  points: ChartPoint[];
  axis: 'left' | 'right';
  kind: 'bar' | 'line' | 'median';
  color: string;
}

interface ScreenerSearchHit {
  id: number;
  url: string;
}

interface ScreenerDataset {
  metric?: string;
  label?: string;
  values?: unknown;
}

function matchScreenerCompany(symbol: string, hits: ScreenerSearchHit[]): { id: number; consolidated: boolean } | null {
  const sym = symbol.trim().toLowerCase();
  if (!sym) return null;
  const standalone = `/company/${sym}/`;
  const consolidated = `/company/${sym}/consolidated/`;
  const hit = hits.find((row) => {
    const url = row.url.trim().toLowerCase();
    return url === standalone || url === consolidated;
  });
  if (!hit || !Number.isFinite(hit.id)) return null;
  return { id: hit.id, consolidated: hit.url.trim().toLowerCase() === consolidated };
}

function styleFor(metric: string): Pick<ChartSeries, 'axis' | 'kind' | 'color'> {
  if (metric.startsWith('Median')) return { axis: 'right', kind: 'median', color: CHART_MEDIAN };
  if (metric === 'OPM') return { axis: 'right', kind: 'line', color: CHART_OPM };
  if (metric === 'NPM') return { axis: 'right', kind: 'line', color: CHART_NPM };
  if (BAR_METRICS.has(metric)) return { axis: 'left', kind: 'bar', color: CHART_BAR };
  return { axis: 'right', kind: 'line', color: CHART_LINE };
}

function collapseClosePoints(points: ChartPoint[], gapMs: number): ChartPoint[] {
  const out: ChartPoint[] = [];
  for (const point of points) {
    const prev = out[out.length - 1];
    if (prev && point.t - prev.t < gapMs) out[out.length - 1] = point;
    else out.push(point);
  }
  return out;
}

function parseTime(value: unknown): number | null {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}/.test(value)) return null;
  const t = Date.parse(`${value.slice(0, 10)}T00:00:00Z`);
  return Number.isFinite(t) ? t : null;
}

function parseValue(value: unknown): number | null {
  const n = typeof value === 'number' ? value : typeof value === 'string' ? Number(value) : NaN;
  return Number.isFinite(n) ? n : null;
}

function orderSeries(series: ChartSeries[], query: string): ChartSeries[] {
  const order = query.split('-');
  return [...series].sort((a, b) => {
    const ai = order.indexOf(a.metric);
    const bi = order.indexOf(b.metric);
    return (ai < 0 ? order.length : ai) - (bi < 0 ? order.length : bi);
  });
}

function parseScreenerDatasets(raw: ScreenerDataset[]): ChartSeries[] {
  const out: ChartSeries[] = [];
  for (const row of raw) {
    const metric = typeof row.metric === 'string' ? row.metric : '';
    const label = typeof row.label === 'string' && row.label ? row.label : metric;
    if (!metric || !Array.isArray(row.values)) continue;
    const points: ChartPoint[] = [];
    for (const pair of row.values) {
      if (!Array.isArray(pair)) continue;
      const t = parseTime(pair[0]);
      const v = parseValue(pair[1]);
      if (t == null || v == null) continue;
      points.push({ t, v });
    }
    points.sort((a, b) => a.t - b.t);
    if (!points.length) continue;
    const style = styleFor(metric);
    const plotted = style.kind === 'bar' ? collapseClosePoints(points, 14 * 86_400_000) : points;
    out.push({ metric, label, points: plotted, ...style });
  }
  return out;
}

const SCREENER_UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0 Safari/537.36';
const FUNDAMENTAL_TTL_MS = 30 * 60 * 1000;
const COMPANY_TTL_MS = 6 * 60 * 60 * 1000;
const COMPANY_MISS_TTL_MS = 5 * 60 * 1000;

const companyCache = new Map<string, { at: number; company: { id: number; consolidated: boolean } | null }>();
const fundamentalCache = new Map<string, { at: number; body: string }>();

async function screenerText(url: string): Promise<string | null> {
  try {
    const res = await fetch(url, {
      headers: { 'User-Agent': SCREENER_UA, Accept: 'application/json, text/html;q=0.9' },
      signal: AbortSignal.timeout(12_000),
    });
    if (!res.ok) return null;
    return await res.text();
  } catch {
    return null;
  }
}

async function resolveScreenerCompany(symbol: string): Promise<{ id: number; consolidated: boolean } | null> {
  const cached = companyCache.get(symbol);
  if (cached && Date.now() - cached.at < (cached.company ? COMPANY_TTL_MS : COMPANY_MISS_TTL_MS)) return cached.company;

  let company: { id: number; consolidated: boolean } | null = null;
  const search = await screenerText(`https://www.screener.in/api/company/search/?q=${encodeURIComponent(symbol)}&v=5`);
  if (search) {
    try {
      const hits = JSON.parse(search) as ScreenerSearchHit[];
      if (Array.isArray(hits)) company = matchScreenerCompany(symbol, hits);
    } catch {
      company = null;
    }
  }
  if (!company) {
    for (const consolidated of [true, false]) {
      const path = consolidated
        ? `https://www.screener.in/company/${encodeURIComponent(symbol)}/consolidated/`
        : `https://www.screener.in/company/${encodeURIComponent(symbol)}/`;
      const html = await screenerText(path);
      const id = html?.match(/data-company-id="(\d+)"/);
      if (!html || !id) continue;
      if (!html.toLowerCase().includes(`/company/${symbol.toLowerCase()}/`)) continue;
      company = { id: Number(id[1]), consolidated: html.includes('data-consolidated="true"') };
      break;
    }
  }
  companyCache.set(symbol, { at: Date.now(), company });
  return company;
}

/**
 * Screener's own chart feed (the same one the company page plots). Lives on
 * /api/chart so it does not add another serverless function.
 * GET /api/chart?symbol=TCS&fundamental=pe&days=1825
 */
async function fundamentalChart(url: URL): Promise<Response> {
  const symbol = (url.searchParams.get('symbol') ?? '').trim().toUpperCase();
  const chart = (url.searchParams.get('fundamental') ?? '').trim();
  const days = Number(url.searchParams.get('days') ?? 1825);
  if (!/^[A-Z0-9][A-Z0-9&-]{0,19}$/.test(symbol)) {
    return new Response(JSON.stringify({ error: 'missing or invalid symbol' }), {
      status: 400,
      headers: jsonHeaders(),
    });
  }
  if (!isScreenerChartId(chart)) {
    return new Response(JSON.stringify({ error: 'unsupported chart', charts: Object.keys(SCREENER_CHARTS) }), {
      status: 400,
      headers: jsonHeaders(),
    });
  }
  if (!isScreenerDays(days)) {
    return new Response(
      JSON.stringify({ error: 'unsupported range', ranges: SCREENER_RANGES.map((range) => range.days) }),
      { status: 400, headers: jsonHeaders() },
    );
  }

  const cacheKey = `${symbol}:${chart}:${days}`;
  const hit = fundamentalCache.get(cacheKey);
  if (hit && Date.now() - hit.at < FUNDAMENTAL_TTL_MS) {
    return new Response(hit.body, { status: 200, headers: jsonHeaders() });
  }

  const company = await resolveScreenerCompany(symbol);
  if (!company) {
    return new Response(JSON.stringify({ error: 'company not on screener', symbol }), {
      status: 404,
      headers: jsonHeaders(),
    });
  }

  const params = new URLSearchParams({ q: SCREENER_CHARTS[chart as ScreenerChartId].query, days: String(days) });
  if (company.consolidated) params.set('consolidated', 'true');
  const raw = await screenerText(`https://www.screener.in/api/company/${company.id}/chart/?${params.toString()}`);
  if (!raw) {
    return new Response(JSON.stringify({ error: 'screener chart unavailable', symbol }), {
      status: 502,
      headers: jsonHeaders(),
    });
  }
  let datasets: ScreenerDataset[] = [];
  try {
    const parsed = JSON.parse(raw) as { datasets?: ScreenerDataset[] };
    datasets = Array.isArray(parsed.datasets) ? parsed.datasets : [];
  } catch {
    return new Response(JSON.stringify({ error: 'screener chart unavailable', symbol }), {
      status: 502,
      headers: jsonHeaders(),
    });
  }

  const body = JSON.stringify({
    symbol,
    chart,
    days,
    source: 'screener.in',
    fetchedAt: new Date().toISOString(),
    confidence: 'high',
    companyId: company.id,
    consolidated: company.consolidated,
    series: orderSeries(parseScreenerDatasets(datasets), SCREENER_CHARTS[chart as ScreenerChartId].query),
  });
  fundamentalCache.set(cacheKey, { at: Date.now(), body });
  return new Response(body, { status: 200, headers: jsonHeaders() });
}

export async function GET(request: Request): Promise<Response> {
  const url = new URL(request.url);
  if (url.searchParams.has('fundamental')) return fundamentalChart(url);
  const global = url.searchParams.get('global') === '1';
  const rawSymbol = (url.searchParams.get('symbol') ?? url.searchParams.get('Symbol') ?? '').trim();
  const symbol = global ? rawSymbol : rawSymbol.toUpperCase();
  const range = (url.searchParams.get('range') ?? '1d').toLowerCase();

  const valid = global
    ? /^[A-Za-z0-9^.=_/-]{1,24}$/.test(symbol)
    : /^[A-Z0-9][A-Z0-9&-]{0,19}$/.test(symbol) || Boolean(INDEX_TICKERS[symbol]);
  if (!valid) {
    return new Response(JSON.stringify({ error: 'missing or invalid symbol' }), {
      status: 400,
      headers: jsonHeaders(),
    });
  }
  const spec = RANGES[range];
  if (!spec) {
    return new Response(JSON.stringify({ error: 'unsupported range', ranges: Object.keys(RANGES), default: '1d' }), {
      status: 400,
      headers: jsonHeaders(),
    });
  }

  const now = Date.now();
  const key = `${global ? 'G' : 'IN'}:${symbol}:${range}`;
  const hit = cache[key];
  if (hit && now - hit.at < TTL_MS) {
    return new Response(
      JSON.stringify({
        symbol,
        range,
        interval: hit.interval,
        actualRange: hit.range,
        currency: global ? null : 'INR',
        source: 'cache',
        rows: hit.rows,
      }),
      { status: 200, headers: jsonHeaders() },
    );
  }

  const got = await fetchChartWithFallback(symbol, range, spec.interval, global);
  if (!got) {
    return new Response(JSON.stringify({ error: 'chart unavailable for symbol' }), {
      status: 404,
      headers: jsonHeaders(),
    });
  }

  cache[key] = { at: now, rows: got.rows, interval: got.interval, range: got.range };
  return new Response(
    JSON.stringify({
      symbol,
      range,
      interval: got.interval,
      actualRange: got.range,
      currency: global ? null : 'INR',
      source: 'yahoo',
      rows: got.rows,
    }),
    { status: 200, headers: jsonHeaders() },
  );
}
