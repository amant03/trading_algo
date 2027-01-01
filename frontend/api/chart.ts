// Top names by BSE/NSE market cap — used for the dashboard live tape.
export const LIVE_SYMBOLS: string[] = [
  "RELIANCE",
  "BHARTIARTL",
  "HDFCBANK",
  "ICICIBANK",
  "SBIN",
  "TCS",
  "BAJFINANCE",
  "LT",
  "LICI",
  "HINDUNILVR",
  "SUNPHARMA",
  "TITAN",
  "INFY",
  "KOTAKBANK",
  "ADANIPOWER",
  "ADANIENT",
  "MARUTI",
  "ADANIPORTS",
  "M&M",
  "AXISBANK",
  "HCLTECH",
  "HAL",
  "ITC",
  "BAJAJ-AUTO",
  "ULTRACEMCO",
  "NTPC",
  "JSWSTEEL",
  "BAJAJFINSV",
  "ETERNAL",
  "BEL",
  "ONGC",
  "NESTLEIND",
  "COALINDIA",
  "DIVISLAB",
  "HINDZINC",
  "POWERGRID",
  "SHRIRAMFIN",
  "DMART",
  "ASIANPAINT",
  "TATASTEEL",
  "HINDALCO",
  "GRASIM",
  "EICHERMOT",
  "ADANIGREEN",
  "SOLARINDS",
  "TVSMOTOR",
  "INDIGO",
  "IOC",
  "TORNTPHARM",
  "HYUNDAI",
  "MOTHERSON",
  "ADANIENSOL",
  "VAML",
  "SBILIFE",
  "WIPRO",
  "TMCV",
  "DLF",
  "IDEA",
  "PIDILITIND",
  "ABB",
  "TATACAP",
  "CHOLAFIN",
  "JIOFIN",
  "TECHM",
  "ICICIAMC",
  "TRENT",
  "BHEL",
  "BOSCHLTD",
  "CGPOWER",
  "SIEMENS",
  "CUMMINSIND",
  "UNIONBANK",
  "POWERINDIA",
  "VBL",
  "PNB",
  "BPCL",
  "LTM",
  "APOLLOHOSP",
  "POLYCAB",
  "BAJAJHLDNG",
  "GROWW",
  "BANKBARODA",
  "GVT&D",
  "BRITANNIA",
  "LENSKART",
  "LODHA",
  "PFC",
  "TATAPOWER",
  "MUTHOOTFIN",
  "JINDALSTEL",
  "HDFCLIFE",
  "INDIANB",
  "GAIL",
  "ZYDUSLIFE",
  "ENRIN",
  "LGEINDIA",
  "SBIFUNDS",
  "CANBK",
  "TMPV",
  "CIPLA",
  "ABCAPITAL",
  "IRFC",
  "PAYTM",
  "HEROMOTOCO",
  "MARICO",
  "VEDL",
  "HDFCAMC",
  "LAURUSLABS",
  "UNITDSPR",
  "OFSS",
  "INDHOTEL",
  "GMRAIRPORT",
  "LLOYDSME",
  "TATACONSUM",
  "ASHOKLEY",
  "AMBUJACEM",
  "MAZDOCK",
  "INDUSTOWER",
  "NYKAA",
  "MEESHO"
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

export const YAHOO_HOSTS = [
  'https://query1.finance.yahoo.com',
  'https://query2.finance.yahoo.com',
];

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
  '3y': { interval: '1d', label: '3Y' },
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
  const tickers = global
    ? [symbol]
    : indexTicker
      ? [indexTicker]
      : [yahooTicker(symbol), `${symbol}.BO`];
  let best: OHLCV[] | null = null;
  const nowSec = Math.floor(Date.now() / 1000);
  // Yahoo's named ranges have no 3y bucket; request the exact 3-year epoch
  // window so the 3Y tab carries daily bars rather than a truncated 5Y slice.
  const period = range === '3y' ? `&period1=${nowSec - 3 * 365 * 86400}&period2=${nowSec}` : `&range=${encodeURIComponent(range)}`;
  for (const ticker of tickers) {
    const qs =
      `/v8/finance/chart/${encodeURIComponent(ticker)}` +
      `?interval=${encodeURIComponent(interval)}${period}` +
      `&includePrePost=false&events=div%2Csplit&lang=en-IN&region=IN`;
    const body = await yahooJson<ChartBody>(qs);
    const parsed = rowsFromChart(body);
    if (!parsed) continue;
    const rows = global ? parsed.rows : filterIstSession(parsed.rows, range);
    if (!rows.length) continue;
    if (!best || rows.length > best.length) best = rows;
    // Yahoo can answer a daily/weekly range for a newly listed NSE symbol
    // with one synthesized "current day" row. Keep looking for the exchange
    // with the real series (usually BSE) instead of returning a one-bar chart.
    if (best.length > 1) return best;
  }
  return best;
}

function quoteFromMeta(symbol: string, meta: Record<string, unknown>): LiveQuote | null {
  const price = META_NUM(meta, 'regularMarketPrice');
  const prevClose = META_NUM(meta, 'chartPreviousClose') ?? META_NUM(meta, 'previousClose') ?? META_NUM(meta, 'regularMarketPreviousClose');
  if (price == null || prevClose == null || prevClose <= 0) return null;
  const info = NSE_UNIVERSE.find((s) => s.symbol === symbol);
  const change = price - prevClose;
  const ts = META_NUM(meta, 'regularMarketTime');
  const yahooName = typeof meta.shortName === 'string' ? meta.shortName : typeof meta.longName === 'string' ? meta.longName : '';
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
    ts: ts != null && ts < 1e12 ? ts * 1000 : ts ?? Date.now(),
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

  const legacy = (body as { spark?: { result?: Array<{ symbol?: string; response?: Array<{ meta?: Record<string, unknown> }> }> } }).spark?.result;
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
  const unique = [...new Set(symbols.map((s) => s.trim().toUpperCase()).filter((s) => s && s !== 'NIFTY50' && s !== '^NSEI'))];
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
  type Got = { rows: OHLCV[]; interval: string; range: string };
  let best: Got | null = null;
  const consider = (rows: OHLCV[] | null, interval: string, range: string): boolean => {
    if (!rows?.length) return false;
    if (!best || rows.length > best.rows.length) best = { rows, interval, range };
    return rows.length > 1;
  };
  if (consider(await fetchChart(symbol, range, interval, global), interval, range)) return best;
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
    '3y': [{ range: '3y', interval: '1wk' }, { range: '5y', interval: '1wk' }],
    '5y': [{ range: '5y', interval: '1mo' }],
    '10y': [{ range: '10y', interval: '1mo' }],
    max: [{ range: 'max', interval: '1mo' }],
  };
  for (const fb of FALLBACKS[range] ?? []) {
    if (consider(await fetchChart(symbol, fb.range, fb.interval, global), fb.interval, fb.range)) return best;
  }
  return best;
}

// Kept inside this function file on purpose. Importing frontend/src from a
// Vercel serverless file fails at invocation, which takes the price charts down too.
const SCREENER_CHARTS = {
  pe: { query: 'Price to Earning-Median PE-EPS' },
  pb: { query: 'Price to book value-Median PBV-Book value' },
  salesMargin: { query: 'GPM-OPM-NPM-Quarter Sales' },
  evEbitda: { query: 'EV Multiple-Median EV Multiple-EBITDA' },
  mcapSales: { query: 'Market Cap to Sales-Median Market Cap to Sales-Sales' },
} as const;
const SCREENER_DAYS = new Set([30, 180, 365, 1095, 1825, 3652, 10000]);
const BAR_METRICS = new Set(['EPS', 'Quarter Sales', 'Sales', 'Book value', 'EBITDA', 'Quarter EBITDA']);

type ScreenerChartId = keyof typeof SCREENER_CHARTS;
interface ScreenerSearchHit {
  id: number;
  url: string;
}
interface ScreenerDataset {
  metric?: string;
  label?: string;
  values?: unknown;
}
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
}

function isScreenerChartId(value: string): value is ScreenerChartId {
  return Object.prototype.hasOwnProperty.call(SCREENER_CHARTS, value);
}

function matchScreenerCompany(
  symbol: string,
  hits: ScreenerSearchHit[],
): { id: number; consolidated: boolean } | null {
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

function collapseClosePoints(points: ChartPoint[], gapMs: number): ChartPoint[] {
  const out: ChartPoint[] = [];
  for (const point of points) {
    const prev = out[out.length - 1];
    if (prev && point.t - prev.t < gapMs) out[out.length - 1] = point;
    else out.push(point);
  }
  return out;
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
      const rawTime = pair[0];
      const t =
        typeof rawTime === 'string' && /^\d{4}-\d{2}-\d{2}/.test(rawTime)
          ? Date.parse(`${rawTime.slice(0, 10)}T00:00:00Z`)
          : NaN;
      const rawValue = pair[1];
      const v = typeof rawValue === 'number' ? rawValue : typeof rawValue === 'string' ? Number(rawValue) : NaN;
      if (!Number.isFinite(t) || !Number.isFinite(v)) continue;
      points.push({ t, v });
    }
    points.sort((a, b) => a.t - b.t);
    if (!points.length) continue;
    const kind = metric.startsWith('Median') ? 'median' : BAR_METRICS.has(metric) ? 'bar' : 'line';
    const axis = kind === 'bar' ? 'left' : 'right';
    const color = metric.startsWith('Median')
      ? '#78808c'
      : metric === 'OPM'
        ? '#b45309'
        : metric === 'NPM'
          ? '#0d7568'
          : kind === 'bar'
            ? 'rgba(31, 78, 216, 0.16)'
            : '#1f4ed8';
    // A restatement can land weeks after the quarter; keep one bar per quarter.
    const plotted = kind === 'bar' ? collapseClosePoints(points, 45 * 86_400_000) : points;
    out.push({ metric, label, points: plotted, axis, kind, color });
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
  const rawView = (url.searchParams.get('view') ?? '').trim().toLowerCase();
  const requestedView = rawView === 'standalone' ? 'standalone' : rawView === 'consolidated' ? 'consolidated' : null;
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
  if (!SCREENER_DAYS.has(days)) {
    return new Response(JSON.stringify({ error: 'unsupported range', ranges: [...SCREENER_DAYS] }), {
      status: 400,
      headers: jsonHeaders(),
    });
  }

  const cacheKey = `${symbol}:${chart}:${days}:${requestedView ?? 'default'}`;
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
  const useConsolidated = requestedView ? requestedView === 'consolidated' : company.consolidated;
  if (useConsolidated) params.set('consolidated', 'true');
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
    consolidated: useConsolidated,
    view: useConsolidated ? 'consolidated' : 'standalone',
    series: orderSeries(parseScreenerDatasets(datasets), SCREENER_CHARTS[chart as ScreenerChartId].query),
  });
  fundamentalCache.set(cacheKey, { at: Date.now(), body });
  return new Response(body, { status: 200, headers: jsonHeaders() });
}

// ---------------------------------------------------------------------------
// Kite CLI relays: option chain, bids/corporate actions and mutual funds.
// They live in this existing function so the deployment stays on the Hobby
// plan's 12-serverless-function limit.
// ---------------------------------------------------------------------------

const KITE_NSE_BASE = 'https://www.nseindia.in';
const KITE_NSE_HEADERS: Record<string, string> = {
  'User-Agent':
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
  Accept: 'application/json, text/plain, */*',
  'Accept-Language': 'en-US,en;q=0.9',
  Referer: `${KITE_NSE_BASE}/option-chain`,
};
const KITE_OPTION_INDEXES = new Set(['NIFTY', 'BANKNIFTY', 'FINNIFTY', 'MIDCPNIFTY', 'NIFTYNXT50']);
const KITE_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const KITE_SYMBOL_RE = /^[A-Z0-9][A-Z0-9&-]{0,24}$/;
const kiteOptionCache = new Map<string, { at: number; body: string }>();
let kiteBidsCacheAt = 0;
let kiteBidsCacheBody = '';
const kiteMfSearchCache = new Map<string, { at: number; body: string }>();
const kiteMfNavCache = new Map<string, { at: number; body: string }>();

function kiteJsonError(message: string, status: number): Response {
  return new Response(JSON.stringify({ error: message }), {
    status,
    headers: jsonHeaders(),
  });
}

function kiteOptionNum(value: unknown): number | null {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string' && value.trim() !== '') {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
}

async function kiteNseJson<T>(url: string, timeoutMs = 12_000): Promise<T> {
  const res = await fetch(url, { headers: KITE_NSE_HEADERS, signal: AbortSignal.timeout(timeoutMs) });
  if (!res.ok) throw new Error(`NSE returned ${res.status}`);
  const text = await res.text();
  if (!text.trim().startsWith('{') && !text.trim().startsWith('[')) {
    throw new Error('NSE returned a non-JSON response');
  }
  return JSON.parse(text) as T;
}

interface KiteNseLeg {
  lastPrice?: number;
  change?: number;
  pChange?: number;
  openInterest?: number;
  changeinOpenInterest?: number;
  pchangeinOpenInterest?: number;
  totalTradedVolume?: number;
  impliedVolatility?: number;
  buyPrice1?: number;
  sellPrice1?: number;
  buyQuantity1?: number;
  sellQuantity1?: number;
  totalBuyQuantity?: number;
  totalSellQuantity?: number;
  identifier?: string | null;
}

interface KiteNseChainRow {
  strikePrice?: number;
  CE?: KiteNseLeg | null;
  PE?: KiteNseLeg | null;
}

function kiteNormalizeLeg(leg: KiteNseLeg | null | undefined) {
  if (!leg) return null;
  return {
    identifier: typeof leg.identifier === 'string' && leg.identifier ? leg.identifier : null,
    ltp: kiteOptionNum(leg.lastPrice),
    change: kiteOptionNum(leg.change),
    changePct: kiteOptionNum(leg.pChange),
    oi: kiteOptionNum(leg.openInterest),
    oiChange: kiteOptionNum(leg.changeinOpenInterest),
    oiChangePct: kiteOptionNum(leg.pchangeinOpenInterest),
    volume: kiteOptionNum(leg.totalTradedVolume),
    iv: kiteOptionNum(leg.impliedVolatility),
    bid: kiteOptionNum(leg.buyPrice1),
    ask: kiteOptionNum(leg.sellPrice1),
    bidQty: kiteOptionNum(leg.buyQuantity1),
    askQty: kiteOptionNum(leg.sellQuantity1),
    totalBuyQty: kiteOptionNum(leg.totalBuyQuantity),
    totalSellQty: kiteOptionNum(leg.totalSellQuantity),
  };
}

async function kiteOptionsRelay(url: URL): Promise<Response> {
  const symbol = (url.searchParams.get('symbol') ?? '').trim().toUpperCase();
  if (!KITE_SYMBOL_RE.test(symbol)) return kiteJsonError('missing or invalid symbol', 400);
  const requestedExpiry = (url.searchParams.get('expiry') ?? '').trim();
  const key = `${symbol}:${requestedExpiry}`;
  const hit = kiteOptionCache.get(key);
  if (hit && Date.now() - hit.at < 30_000) {
    return new Response(hit.body, { status: 200, headers: jsonHeaders() });
  }
  const type = KITE_OPTION_INDEXES.has(symbol) ? 'Indices' : 'Equity';
  try {
    const info = await kiteNseJson<{ expiryDates?: string[] }>(
      `${KITE_NSE_BASE}/api/option-chain-contract-info?symbol=${encodeURIComponent(symbol)}`,
    );
    const expiries = (info.expiryDates ?? []).map((e) => String(e));
    if (!expiries.length) return kiteJsonError(`No listed option expiries found for ${symbol}`, 404);
    let normalizedRequested = '';
    const iso = /^(\d{4})-(\d{2})-(\d{2})$/.exec(requestedExpiry);
    if (iso) {
      const month = KITE_MONTHS[Number(iso[2]) - 1];
      if (month) normalizedRequested = `${iso[3]}-${month}-${iso[1]}`;
    } else {
      normalizedRequested = requestedExpiry;
    }
    const expiry =
      (normalizedRequested &&
        expiries.find((e) => e.toLowerCase() === normalizedRequested.toLowerCase())) ||
      expiries[0];
    const chainUrl =
      `${KITE_NSE_BASE}/api/option-chain-v3?type=${type}&symbol=${encodeURIComponent(symbol)}` +
      `&expiry=${encodeURIComponent(expiry)}`;
    const body = await kiteNseJson<{
      records?: { data?: KiteNseChainRow[]; underlyingValue?: number; expiryDates?: string[] };
    }>(chainUrl);
    const records = body.records ?? {};
    const rawRows = Array.isArray(records.data) ? records.data : [];
    const rows = rawRows
      .filter((row) => kiteOptionNum(row.strikePrice) != null)
      .map((row) => ({
        strike: Number(row.strikePrice),
        ce: kiteNormalizeLeg(row.CE),
        pe: kiteNormalizeLeg(row.PE),
      }))
      .sort((a, b) => a.strike - b.strike);
    let ceOi = 0;
    let peOi = 0;
    for (const r of rows) {
      if (r.ce?.oi) ceOi += r.ce.oi;
      if (r.pe?.oi) peOi += r.pe.oi;
    }
    const payload = {
      symbol,
      type,
      expiry,
      expiries,
      underlyingValue: kiteOptionNum(records.underlyingValue),
      pcr: ceOi > 0 ? peOi / ceOi : null,
      totalCeOi: ceOi,
      totalPeOi: peOi,
      fetchedAt: new Date().toISOString(),
      source: 'NSE option chain',
      rows,
    };
    const bodyText = JSON.stringify(payload);
    kiteOptionCache.set(key, { at: Date.now(), body: bodyText });
    if (kiteOptionCache.size > 40) {
      const oldest = [...kiteOptionCache.entries()].sort((a, b) => a[1].at - b[1].at)[0];
      if (oldest) kiteOptionCache.delete(oldest[0]);
    }
    return new Response(bodyText, { status: 200, headers: jsonHeaders() });
  } catch (error) {
    return kiteJsonError(
      `NSE option chain unavailable: ${error instanceof Error ? error.message : 'request failed'}`,
      502,
    );
  }
}

function kiteDdMmYyyy(date: Date): string {
  return new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Kolkata',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  })
    .format(date)
    .replace(/\//g, '-');
}

interface KiteRawIpo {
  symbol?: string;
  companyName?: string;
  issueStartDate?: string;
  issueEndDate?: string;
  issuePrice?: string;
  issueSize?: string;
  issueType?: string;
  segment?: string;
  series?: string;
  status?: string;
  category?: string;
}

interface KiteRawAction {
  symbol?: string;
  comp?: string;
  series?: string;
  faceVal?: string;
  subject?: string;
  exDate?: string;
  recDate?: string;
}

async function kiteBidsRelay(): Promise<Response> {
  if (kiteBidsCacheAt && Date.now() - kiteBidsCacheAt < 60_000) {
    return new Response(kiteBidsCacheBody, { status: 200, headers: jsonHeaders() });
  }
  const from = kiteDdMmYyyy(new Date(Date.now()));
  const to = kiteDdMmYyyy(new Date(Date.now() + 45 * 86_400_000));
  const actionsUrl =
    `${KITE_NSE_BASE}/api/corporates-corporateActions?index=equities` +
    `&from_date=${encodeURIComponent(from)}&to_date=${encodeURIComponent(to)}`;
  const errors: string[] = [];
  let rawIpos: KiteRawIpo[] = [];
  let rawActions: KiteRawAction[] = [];
  const settled = await Promise.allSettled([
    kiteNseJson<KiteRawIpo[]>(`${KITE_NSE_BASE}/api/ipo-current-issue`),
    kiteNseJson<KiteRawAction[]>(actionsUrl),
  ]);
  if (settled[0].status === 'fulfilled' && Array.isArray(settled[0].value)) {
    rawIpos = settled[0].value;
  } else if (settled[0].status === 'rejected') {
    errors.push(`IPOs: ${settled[0].reason instanceof Error ? settled[0].reason.message : 'request failed'}`);
  }
  if (settled[1].status === 'fulfilled' && Array.isArray(settled[1].value)) {
    rawActions = settled[1].value;
  } else if (settled[1].status === 'rejected') {
    errors.push(
      `Corporate actions: ${settled[1].reason instanceof Error ? settled[1].reason.message : 'request failed'}`,
    );
  }
  if (!rawIpos.length && !rawActions.length && errors.length) {
    return new Response(JSON.stringify({ error: errors.join('; ') }), {
      status: 502,
      headers: jsonHeaders(),
    });
  }
  const seenIpo = new Set<string>();
  const ipos: Array<{
    symbol: string;
    name: string;
    startDate: string;
    endDate: string;
    price: string;
    issueSize: string | null;
    issueType: string;
    segment: string;
    series: string;
    status: string;
  }> = [];
  for (const row of rawIpos) {
    const symbol = String(row.symbol ?? '').trim().toUpperCase();
    if (!symbol || seenIpo.has(symbol)) continue;
    seenIpo.add(symbol);
    ipos.push({
      symbol,
      name: String(row.companyName ?? symbol),
      startDate: String(row.issueStartDate ?? '-'),
      endDate: String(row.issueEndDate ?? '-'),
      price: String(row.issuePrice ?? '-'),
      issueSize: row.issueSize ? String(row.issueSize) : null,
      issueType: String(row.issueType ?? ''),
      segment: String(row.segment ?? ''),
      series: String(row.series ?? ''),
      status: String(row.status ?? ''),
    });
  }
  const actions = rawActions
    .filter((row) => row && (row.symbol || row.comp))
    .map((row) => ({
      symbol: String(row.symbol ?? '').trim().toUpperCase(),
      company: String(row.comp ?? ''),
      series: String(row.series ?? '').trim().toUpperCase(),
      purpose: String(row.subject ?? ''),
      faceValue: row.faceVal && row.faceVal !== '-' ? String(row.faceVal) : null,
      exDate: String(row.exDate ?? '-'),
      recordDate: String(row.recDate ?? '-'),
    }))
    .sort((a, b) => (Date.parse(a.exDate) || 0) - (Date.parse(b.exDate) || 0) || a.symbol.localeCompare(b.symbol));
  const gsec = actions.filter(
    (row) =>
      row.series === 'GS' ||
      /GOVERNMENT OF INDIA/i.test(row.company) ||
      /^\d{2}[A-Z]{2}\d+/.test(row.symbol),
  );
  const gsecSet = new Set(gsec);
  const corporateActions = actions.filter((row) => !gsecSet.has(row));
  kiteBidsCacheBody = JSON.stringify({
    fetchedAt: new Date().toISOString(),
    source: 'NSE public pages',
    ipos,
    corporateActions,
    gsec,
    auctions: [],
    errors,
    links: [
      { label: 'NSE current IPOs', url: 'https://www.nseindia.in/ipo/current-issues' },
      { label: 'NSE corporate actions', url: 'https://www.nseindia.in/companies-listing/corporate-filings-actions' },
      { label: 'NSE G-Sec & auctions', url: 'https://www.nseindia.in/market-data/debt-market' },
    ],
  });
  kiteBidsCacheAt = Date.now();
  return new Response(kiteBidsCacheBody, { status: 200, headers: jsonHeaders() });
}

async function kiteMfRelay(url: URL): Promise<Response> {
  const search = (url.searchParams.get('search') ?? url.searchParams.get('q') ?? '').trim();
  const code = (url.searchParams.get('code') ?? url.searchParams.get('scheme') ?? '').trim();
  const mfHeaders = {
    'User-Agent':
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36',
    Accept: 'application/json',
  };
  const mfJson = async <T,>(target: string): Promise<T> => {
    const res = await fetch(target, { headers: mfHeaders, signal: AbortSignal.timeout(10_000) });
    if (!res.ok) throw new Error(`mfapi returned ${res.status}`);
    return (await res.json()) as T;
  };
  if (search) {
    if (search.length < 2 || search.length > 60) return kiteJsonError('search needs 2 to 60 characters', 400);
    const key = search.toLowerCase();
    const hit = kiteMfSearchCache.get(key);
    if (hit && Date.now() - hit.at < 10 * 60_000) {
      return new Response(hit.body, { status: 200, headers: jsonHeaders() });
    }
    try {
      const raw = await mfJson<Array<{ schemeCode?: number; schemeName?: string }>>(
        `https://api.mfapi.in/mf/search?q=${encodeURIComponent(search)}`,
      );
      const hits = (Array.isArray(raw) ? raw : [])
        .filter((row) => typeof row.schemeCode === 'number' && typeof row.schemeName === 'string')
        .slice(0, 20)
        .map((row) => ({ schemeCode: row.schemeCode, schemeName: row.schemeName }));
      const body = JSON.stringify({ query: search, hits, source: 'AMFI / mfapi.in' });
      kiteMfSearchCache.set(key, { at: Date.now(), body });
      return new Response(body, { status: 200, headers: jsonHeaders() });
    } catch (error) {
      return kiteJsonError(`Fund search unavailable: ${error instanceof Error ? error.message : 'request failed'}`, 502);
    }
  }
  if (code) {
    if (!/^\d{3,8}$/.test(code)) return kiteJsonError('invalid scheme code', 400);
    const hit = kiteMfNavCache.get(code);
    if (hit && Date.now() - hit.at < 60 * 60_000) {
      return new Response(hit.body, { status: 200, headers: jsonHeaders() });
    }
    try {
      const raw = await mfJson<{
        meta?: { fund_house?: string; scheme_type?: string; scheme_category?: string; scheme_code?: number; scheme_name?: string };
        data?: Array<{ date?: string; nav?: string }>;
      }>(`https://api.mfapi.in/mf/${code}`);
      const meta = raw.meta ?? {};
      const series = Array.isArray(raw.data) ? raw.data : [];
      const latest = series[0];
      const previous = series[1];
      const nav = latest?.nav ? Number(latest.nav) : null;
      const prevNav = previous?.nav ? Number(previous.nav) : null;
      const body = JSON.stringify({
        schemeCode: Number(meta.scheme_code ?? code),
        schemeName: String(meta.scheme_name ?? `Scheme ${code}`),
        fundHouse: String(meta.fund_house ?? ''),
        category: String(meta.scheme_category ?? ''),
        type: String(meta.scheme_type ?? ''),
        nav: nav != null && Number.isFinite(nav) ? nav : null,
        navDate: String(latest?.date ?? ''),
        changePct: nav != null && prevNav != null && prevNav > 0 ? ((nav - prevNav) / prevNav) * 100 : null,
        source: 'AMFI via mfapi.in',
      });
      kiteMfNavCache.set(code, { at: Date.now(), body });
      return new Response(body, { status: 200, headers: jsonHeaders() });
    } catch (error) {
      return kiteJsonError(`Fund NAV unavailable: ${error instanceof Error ? error.message : 'request failed'}`, 502);
    }
  }
  return kiteJsonError('pass ?search=query or ?code=schemeCode', 400);
}

export async function GET(request: Request): Promise<Response> {
  const url = new URL(request.url);
  const resource = url.searchParams.get('resource');
  if (resource === 'options') return kiteOptionsRelay(url);
  if (resource === 'bids') return kiteBidsRelay();
  if (resource === 'mf') return kiteMfRelay(url);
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
