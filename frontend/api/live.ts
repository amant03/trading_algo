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
  dayOpen: number;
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
};

const META_NUM = (meta: Record<string, unknown> | undefined, k: string): number | null => {
  const v = meta?.[k];
  return typeof v === 'number' && isFinite(v) ? v : null;
};

/** Friendly aliases for the major Indian indices on Yahoo Finance. */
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

const INDEX_NAMES: Record<string, string> = {
  NIFTY50: 'NIFTY 50',
  SENSEX: 'SENSEX',
  BANKNIFTY: 'BANK NIFTY',
  NIFTYIT: 'NIFTY IT',
  NIFTYMIDCAP: 'NIFTY MIDCAP 50',
  NIFTYAUTO: 'NIFTY AUTO',
  NIFTYPHARMA: 'NIFTY PHARMA',
  NIFTYFMCG: 'NIFTY FMCG',
  NIFTYMETAL: 'NIFTY METAL',
  NIFTYENERGY: 'NIFTY ENERGY',
  NIFTYFIN: 'NIFTY FIN SERVICES',
  INDIAVIX: 'INDIA VIX',
};

export function yahooTicker(symbol: string): string {
  const key = symbol.trim().toUpperCase();
  if (INDEX_TICKERS[key]) return INDEX_TICKERS[key];
  return `${symbol}.NS`;
}

export function stripYahooTicker(raw: string): string {
  const key = raw.trim().toUpperCase();
  if (INDEX_ALIASES[key]) return INDEX_ALIASES[key];
  return key.replace(/\.(NS|BO)$/i, '').toUpperCase();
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

export async function fetchChart(symbol: string, range: string, interval: string): Promise<OHLCV[] | null> {
  const tickers = symbol === '^NSEI' || symbol === 'NIFTY50' || symbol === 'NIFTY'
    ? ['^NSEI']
    : [yahooTicker(symbol), `${symbol}.BO`];
  for (const ticker of tickers) {
    const qs =
      `/v8/finance/chart/${encodeURIComponent(ticker)}` +
      `?range=${encodeURIComponent(range)}&interval=${encodeURIComponent(interval)}` +
      `&includePrePost=false&events=div%2Csplit&lang=en-IN&region=IN`;
    const body = await yahooJson<ChartBody>(qs);
    const parsed = rowsFromChart(body);
    if (parsed) return filterIstSession(parsed.rows, range);
  }
  return null;
}

function quoteFromMeta(
  symbol: string,
  meta: Record<string, unknown>,
  dayOpen?: number | null,
): LiveQuote | null {
  const price = META_NUM(meta, 'regularMarketPrice');
  const prevClose = META_NUM(meta, 'chartPreviousClose') ?? META_NUM(meta, 'previousClose') ?? META_NUM(meta, 'regularMarketPreviousClose');
  if (price == null || prevClose == null || prevClose <= 0) return null;
  const info = NSE_UNIVERSE.find((s) => s.symbol === symbol);
  const indexName = INDEX_NAMES[symbol];
  const change = price - prevClose;
  const ts = META_NUM(meta, 'regularMarketTime');
  const yahooName = typeof meta.shortName === 'string' ? meta.shortName : typeof meta.longName === 'string' ? meta.longName : '';
  return {
    symbol,
    name: indexName ?? info?.name ?? (yahooName || symbol),
    sector: indexName ? 'Index' : (info?.sector ?? ''),
    price,
    prevClose,
    changePct: (change / prevClose) * 100,
    change,
    dayOpen: META_NUM(meta, 'regularMarketOpen') ?? dayOpen ?? price,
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
      dayOpen: closes.length ? closes[0] : price,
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
        q = quoteFromMeta(symbol, parsed?.meta ?? {}, parsed?.rows[0]?.o ?? null);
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
  // The spark endpoint is fast but carries no volume. An explicit symbol
  // request (the stock page asks for one name) uses the chart endpoint so the
  // UI gets live price, day range AND traded volume.
  let quotes: LiveQuote[];
  if (extra.length) {
    quotes = await fetchQuotesChart(extra);
    const seen = new Set(quotes.map((q) => q.symbol));
    const missing = extra.filter((s) => !seen.has(s));
    if (missing.length) quotes = quotes.concat(await fetchQuotesFor(missing));
  } else {
    quotes = await fetchQuotesFor(LIVE_SYMBOLS);
  }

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

// Near-live NSE/BSE quotes. Default tape is the top ~120 names by market cap.
// Pass ?symbols=FOO,BAR to overlay any listed Indian stock on demand.

const TTL_MS = 12_000;

let cache: { at: number; quotes: LiveQuote[]; index: IndexQuote | null } | null = null;
let inflight: Promise<{ ts: number; quotes: LiveQuote[]; index: IndexQuote | null }> | null = null;

function parseSymbols(request?: Request): string[] {
  if (!request) return [];
  try {
    const url = new URL(request.url);
    return (url.searchParams.get('symbols') ?? '')
      .split(',')
      .map((s) => s.trim().toUpperCase())
      .filter((s) => /^[A-Z0-9][A-Z0-9&-]{0,19}$/.test(s))
      .slice(0, 24);
  } catch {
    return [];
  }
}

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: jsonHeaders() });
}

export async function GET(request?: Request): Promise<Response> {
  if (request) {
    try {
      const url = new URL(request.url);
      if (url.searchParams.get('paper') === 'today') return handlePaperLive();
    } catch {
      // malformed URL: fall through to the quote tape
    }
  }
  const extra = parseSymbols(request);
  const now = Date.now();

  if (extra.length) {
    try {
      const data = await fetchLiveBundle(extra);
      if (data.quotes.length && cache) {
        const by = new Map(cache.quotes.map((q) => [q.symbol, q]));
        for (const q of data.quotes) by.set(q.symbol, q);
        cache = { at: Date.now(), quotes: [...by.values()], index: data.index ?? cache.index };
      }
      return json({ ts: data.ts, source: 'yahoo', quotes: data.quotes, index: data.index ?? cache?.index ?? null });
    } catch (err) {
      const stale = extra
        .map((s) => cache?.quotes.find((q) => q.symbol === s))
        .filter((q): q is LiveQuote => Boolean(q));
      if (stale.length) return json({ ts: cache?.at ?? now, source: 'stale', quotes: stale, index: cache?.index ?? null });
      return json({ error: err instanceof Error ? err.message : 'live quotes unavailable', quotes: [], index: null }, 503);
    }
  }

  if (cache && now - cache.at < TTL_MS && cache.quotes.length) {
    return json({ ts: now, source: 'cache', quotes: cache.quotes, index: cache.index });
  }

  try {
    if (!inflight) {
      inflight = fetchLiveBundle([]).finally(() => {
        inflight = null;
      });
    }
    const data = await inflight;
    if (data.quotes.length) {
      cache = { at: Date.now(), quotes: data.quotes, index: data.index };
    }
    return json({ ts: data.ts, source: 'yahoo', quotes: data.quotes, index: data.index });
  } catch (err) {
    if (cache?.quotes.length) {
      return json({ ts: cache.at, source: 'stale', quotes: cache.quotes, index: cache.index });
    }
    return json({ error: err instanceof Error ? err.message : 'live quotes unavailable', quotes: [], index: null }, 503);
  }
}


// ---- Paper Trades live engine (shared with scripts/ci/paper-agents.ts) -------
// GET /api/live?paper=today replays today's agent-league session on demand so
// Today's trades does not wait on GitHub Actions cron, which is heavily delayed.
// ---- indicators (mirror of services/shared/src/indicators.ts) ---------------
export interface OHLC {
  high: number;
  low: number;
  close: number;
}

/** Simple moving average. Returns array aligned with input, NaN-padded at the front. */
export function sma(values: number[], period: number): number[] {
  const out = new Array<number>(values.length).fill(NaN);
  let sum = 0;
  for (let i = 0; i < values.length; i++) {
    sum += values[i];
    if (i >= period) sum -= values[i - period];
    if (i >= period - 1) out[i] = sum / period;
  }
  return out;
}

/** Exponential moving average (seeded with SMA). NaN inputs are skipped so a
 *  NaN-prefixed series (e.g. the MACD line before the slow EMA exists) still
 *  produces values once enough finite data is available, aligned to input. */
export function ema(values: number[], period: number): number[] {
  const out = new Array<number>(values.length).fill(NaN);
  const k = 2 / (period + 1);
  let seed = 0;
  let count = 0;
  let prev = NaN;
  for (let i = 0; i < values.length; i++) {
    const v = values[i];
    if (typeof v !== 'number' || Number.isNaN(v)) {
      out[i] = NaN;
      continue;
    }
    if (count < period) {
      seed += v;
      count += 1;
      if (count === period) {
        prev = seed / period;
        out[i] = prev;
      }
      continue;
    }
    prev = v * k + prev * (1 - k);
    out[i] = prev;
  }
  return out;
}

/** Relative Strength Index (Wilder smoothing). Flat series (no gains, no
 *  losses) reads 50, not 100. */
export function rsi(values: number[], period = 14): number[] {
  const out = new Array<number>(values.length).fill(NaN);
  if (values.length <= period) return out;
  let gain = 0;
  let loss = 0;
  for (let i = 1; i <= period; i++) {
    const ch = values[i] - values[i - 1];
    if (ch >= 0) gain += ch;
    else loss -= ch;
  }
  let avgGain = gain / period;
  let avgLoss = loss / period;
  out[period] = avgLoss === 0 ? (avgGain === 0 ? 50 : 100) : 100 - 100 / (1 + avgGain / avgLoss);
  for (let i = period + 1; i < values.length; i++) {
    const ch = values[i] - values[i - 1];
    avgGain = (avgGain * (period - 1) + Math.max(ch, 0)) / period;
    avgLoss = (avgLoss * (period - 1) + Math.max(-ch, 0)) / period;
    out[i] = avgLoss === 0 ? (avgGain === 0 ? 50 : 100) : 100 - 100 / (1 + avgGain / avgLoss);
  }
  return out;
}

export interface MacdPoint {
  macd: number;
  signal: number;
  histogram: number;
}

export function macd(values: number[], fast = 12, slow = 26, signalPeriod = 9): MacdPoint[] {
  const emaFast = ema(values, fast);
  const emaSlow = ema(values, slow);
  const line = values.map((_, i) => (Number.isNaN(emaFast[i]) || Number.isNaN(emaSlow[i]) ? NaN : emaFast[i] - emaSlow[i]));
  const signal = ema(line, signalPeriod);
  const out: MacdPoint[] = line.map((l, i) => {
    const s = signal[i];
    return { macd: l, signal: s, histogram: Number.isNaN(l) || Number.isNaN(s) ? NaN : l - s };
  });
  return out;
}

export interface BollingerBand {
  upper: number;
  middle: number;
  lower: number;
}

export function bollinger(values: number[], period = 20, mult = 2): BollingerBand[] {
  const middle = sma(values, period);
  const out: BollingerBand[] = new Array(values.length);
  for (let i = 0; i < values.length; i++) {
    if (Number.isNaN(middle[i])) {
      out[i] = { upper: NaN, middle: NaN, lower: NaN };
      continue;
    }
    let variance = 0;
    for (let j = i - period + 1; j <= i; j++) variance += (values[j] - middle[i]) ** 2;
    const sd = Math.sqrt(variance / period);
    out[i] = { upper: middle[i] + mult * sd, middle: middle[i], lower: middle[i] - mult * sd };
  }
  return out;
}

/** Average True Range (Wilder). */
export function atr(candles: OHLC[], period = 14): number[] {
  const out = new Array<number>(candles.length).fill(NaN);
  if (candles.length <= period) return out;
  const tr: number[] = new Array(candles.length);
  for (let i = 1; i < candles.length; i++) {
    const h = candles[i].high;
    const l = candles[i].low;
    const pc = candles[i - 1].close;
    tr[i] = Math.max(h - l, Math.abs(h - pc), Math.abs(l - pc));
  }
  tr[0] = candles[0].high - candles[0].low;
  let sum = 0;
  for (let i = 0; i < period; i++) sum += tr[i + 1] ?? tr[0];
  out[period] = sum / period;
  for (let i = period + 1; i < candles.length; i++) {
    out[i] = (out[i - 1] * (period - 1) + tr[i]) / period;
  }
  return out;
}

export interface StochPoint {
  k: number;
  d: number;
}

/** SMA that treats NaN as "not yet available": output stays NaN until the
 *  window holds `period` real values (no 0/50-fill). */
function smaSkipWarmup(src: number[], period: number): number[] {
  const out = new Array<number>(src.length).fill(NaN);
  let sum = 0;
  let blanks = 0;
  for (let i = 0; i < src.length; i++) {
    const v = src[i];
    if (Number.isNaN(v)) blanks += 1;
    else sum += v;
    if (i >= period) {
      const drop = src[i - period];
      if (Number.isNaN(drop)) blanks -= 1;
      else sum -= drop;
    }
    if (i >= period - 1 && blanks === 0) out[i] = sum / period;
  }
  return out;
}

/** Stochastic (14, 3, 3). %K/%D stay NaN through warm-up and each output is
 *  aligned to its own bar — no NaN→0 fill, no extra shift (C9). */
export function stochastic(
  candles: OHLC[],
  period = 14,
  smoothK = 3,
  smoothD = 3,
): StochPoint[] {
  const raw = new Array<number>(candles.length).fill(NaN);
  for (let i = period - 1; i < candles.length; i++) {
    let ll = Infinity;
    let hh = -Infinity;
    for (let j = i - period + 1; j <= i; j++) {
      ll = Math.min(ll, candles[j].low);
      hh = Math.max(hh, candles[j].high);
    }
    raw[i] = hh === ll ? 50 : ((candles[i].close - ll) / (hh - ll)) * 100;
  }
  const kSmooth = smaSkipWarmup(raw, smoothK);
  const dSmooth = smaSkipWarmup(kSmooth, smoothD);
  const out: StochPoint[] = candles.map((_, i) => ({ k: kSmooth[i], d: dSmooth[i] }));
  return out;
}

export interface SuperTrendPoint {
  line: number;
  direction: 'up' | 'down';
}

/** SuperTrend (ATR 14, factor 3 by default — same defaults as the frontend
 *  copy so UI and engine flip on the same bar; C9). */
export function supertrend(candles: OHLC[], period = 14, multiplier = 3): SuperTrendPoint[] {
  const out: SuperTrendPoint[] = new Array(candles.length);
  const atrs = atr(candles, period);
  let prevFinalUpper = NaN;
  let prevFinalLower = NaN;
  let prevDirection: 'up' | 'down' = 'up';
  let prevClose = NaN;

  for (let i = 0; i < candles.length; i++) {
    const close = candles[i].close;
    if (i < period || Number.isNaN(atrs[i])) {
      out[i] = { line: NaN, direction: 'up' };
      prevFinalUpper = NaN;
      prevFinalLower = NaN;
      prevDirection = 'up';
      prevClose = close;
      continue;
    }
    const hl2 = (candles[i].high + candles[i].low) / 2;
    let finalUpper = hl2 + multiplier * atrs[i];
    let finalLower = hl2 - multiplier * atrs[i];

    if (!Number.isNaN(prevFinalUpper)) {
      if (finalUpper < prevFinalUpper || prevClose > prevFinalUpper) finalUpper = prevFinalUpper;
      if (finalLower > prevFinalLower || prevClose < prevFinalLower) finalLower = prevFinalLower;
    }

    let direction: 'up' | 'down';
    let line: number;
    if (prevDirection === 'up') {
      direction = close < finalLower ? 'down' : 'up';
      line = direction === 'up' ? finalLower : finalUpper;
    } else {
      direction = close > finalUpper ? 'up' : 'down';
      line = direction === 'down' ? finalUpper : finalLower;
    }

    out[i] = { line, direction };
    prevFinalUpper = finalUpper;
    prevFinalLower = finalLower;
    prevDirection = direction;
    prevClose = close;
  }
  return out;
}

export function last<T>(arr: T[]): T | undefined {
  return arr[arr.length - 1];
}

export function finite<T>(v: T): v is T {
  return v !== null && v !== undefined && (typeof v !== 'number' || !Number.isNaN(v));
}


// ---- headline tone (mirror of frontend/src/lib/sentiment.ts) ----------------
// Deterministic headline tone (no LLM, no key): whole-word keyword scoring
// with basic negation. ONE shared implementation — used by the UI badges
// (NewsFeed, NewsSentimentSummary, Dashboard), the AI pattern scan (ai.ts),
// and the paper-daily news fuse, so a headline can never get opposite labels
// from two engines on the same page (issues.md H6/C13).
//
// Matching rules:
//  - leading word boundary: "wins" must not fire inside "twins", but plurals
//    and stems ("profits", "profitable") still count;
//  - negation flips: "profit warning" is bearish, "loss narrowed" is bullish;
//  - the fuse/badges use the NET score, the AI scan counts both sides.

export type SentLabel = 'bullish' | 'bearish' | 'neutral';

export const BULL_WORDS = [
  'surge', 'surged', 'surges', 'surging', 'rally', 'rallies', 'rallied', 'jump', 'jumps', 'jumped',
  'soar', 'soars', 'soared', 'record', 'profits', 'profit', 'beats', 'beat', 'upgrade', 'upgrades',
  'upgraded', 'outperform', 'buyback', 'dividend', 'bonus', 'split', 'approval', 'approves', 'approved',
  'wins', 'bags', 'breakout', 'growth', 'grows', 'doubles', 'triples', 'multibagger', 'hits high',
  'all-time high', '52-week high', 'order win', 'deal win', 'turnaround', 'bullish',
];

export const BEAR_WORDS = [
  'fall', 'falls', 'fell', 'falling', 'drop', 'drops', 'dropped', 'dropping', 'plunge', 'plunged',
  'crash', 'crashed', 'loss', 'losses', 'misses', 'missed', 'downgrade', 'downgraded', 'downgrades',
  'selloff', 'sell-off', 'fraud', 'scam', 'probe', 'raid', 'raided', 'default', 'bankrupt',
  'penalty', 'fined', 'fine', 'fire', 'strike', 'recall', 'weak', 'slump', 'slumps', 'slumped',
  'sinks', 'sink', 'tumble', 'tumbles', 'tumbled', 'concern', 'warning', 'warns', 'cuts', 'cut',
  'fires', 'layoff', 'layoffs', 'scam', 'bearish', 'all-time low', '52-week low', 'crisis',
];

/** A profit/earnings warning reads as the OPPOSITE of the word "profit". */
const NEGATED_BULL =
  /\b(?:profit|earnings|quarterly)\s+warn(?:s|ed|ing)?\b|\bwarn(?:s|ed|ing)?\s+of\s+(?:a\s+)?(?:profit|earnings)\b|\bgrowth\s+(?:slows?|slowing|drops?|falls?|cools?)\b/;

/** A narrowing loss is good news, not a loss negative. */
const NARROWING_LOSS =
  /\b(?:net\s+)?loss(?:es)?\s+(?:narrowed|narrowing|reduced|cut|shrank|fell|halved)\b|\bnarrow(?:ed|ing)\s+(?:the\s+)?(?:net\s+)?loss/;

/** Leading word boundary only — see matching rules above. */
function hits(titleLower: string, word: string): boolean {
  return new RegExp(`\\b${word}`).test(titleLower);
}

export interface HeadlineTone {
  bull: boolean;
  bear: boolean;
}

/** Both-sides view for counting flows (AI pattern scan). Negation flips first. */
export function headlineTone(title: string): HeadlineTone {
  const t = (title ?? '').toLowerCase();
  if (NEGATED_BULL.test(t)) return { bull: false, bear: true };
  if (NARROWING_LOSS.test(t)) return { bull: true, bear: false };
  return {
    bull: BULL_WORDS.some((w) => hits(t, w)),
    bear: BEAR_WORDS.some((w) => hits(t, w)),
  };
}

/** Net score (+bull −bear) for badges and the trading fuse. Negation forces ±1. */
export function headlineScore(title: string): number {
  const t = (title ?? '').toLowerCase();
  if (NEGATED_BULL.test(t)) return -1;
  if (NARROWING_LOSS.test(t)) return 1;
  let score = 0;
  for (const w of BULL_WORDS) if (hits(t, w)) score += 1;
  for (const w of BEAR_WORDS) if (hits(t, w)) score -= 1;
  return score;
}

export function classifySentiment(title: string): SentLabel {
  const score = headlineScore(title);
  if (score > 0) return 'bullish';
  if (score < 0) return 'bearish';
  return 'neutral';
}


// ---- constants + replay helpers ---------------------------------------------
export const CAPITAL_PER_AGENT = Number(process.env.PAPER_AGENT_CAPITAL ?? 10_000);
export const SLIPPAGE = 0.0005;
export const SL_PCT = Number(process.env.PAPER_AGENT_SL_PCT ?? 0.02); // 2% hard stop — the owner's line
export const TP_PCT = Number(process.env.PAPER_AGENT_TP_PCT ?? 0.025); // bank +2.5%
export const TRAIL_ARM_PCT = 0.015; // arm the ratchet at +1.5%
export const TRAIL_GIVEBACK_PCT = 0.0075; // then give back at most 0.75% from the high
export const ENTRY_CUTOFF_MIN = 14 * 60 + 15; // no new longs after 14:15
export const SESSION_END_MIN = 15 * 60 + 15; // flat by 15:15
export const DAILY_STOP_PCT = 0.02; // once -2% realised, the agent stands down for the day
export const DRIFT_FLOOR_PCT = -0.5; // no falling knives: the name cannot be down badly
export const MAX_LEAGUE_NAMESAKE = 1; // one agent per symbol per day — duplicate exposure was the repeat mistake
export const SYMBOL_LOSS_LIMIT = 1; // one losing exit on a name bans it for the rest of that day
export const LOSS_COOLDOWN_MIN = 30; // no re-entry for 30 minutes after any realised loss
export const RSI_CHASE_CEIL = 70; // never chase a crowded move
export const ENTRY_BUDGET = 0.98; // leave a little cash for slippage
/** Per-bot capital split across horizon books (fractions of CAPITAL_PER_AGENT). */
export const ALLOC_INTRADAY = 0.5;
export const ALLOC_SWING = 0.3;
export const ALLOC_TREND = 0.2;
export type Horizon = 'intraday' | 'swing' | 'trend';
export const NEWS_FRESH_MS = 18 * 60 * 60_000;
export const SESSIONS = Number(process.env.PAPER_AGENT_SESSIONS ?? 5);
/** Leaderboard/brain always score the last SCORE_WINDOW sessions, even when the nightly replay/archive window (SESSIONS) is wider. */
export const SCORE_WINDOW = 6;
/** Published history kept after each run. The replay window stays SESSIONS; older days are not thrown away. */
export const HISTORY_KEEP = Number(process.env.PAPER_AGENT_HISTORY ?? 120);

/**
 * A published closed session is frozen forever. Replaying it later used to
 * rewrite its marked-to-market swing/trend P&L every night as the replay window
 * slid, so the same date showed a different number after a few days.
 */
export function isFrozenPublishedDay(
  previous: { status: string } | undefined,
  date: string,
  calendarToday: string,
): boolean {
  return Boolean(previous && previous.status === 'closed' && date !== calendarToday);
}

/** Newest first. A fresh replay replaces the same date; older published days stay, capped at `keep`. */
export function retainHistory<T extends { date: string }>(previous: T[] | undefined, fresh: T[], keep: number): T[] {
  const byDate = new Map<string, T>();
  for (const day of previous ?? []) byDate.set(day.date, day);
  for (const day of fresh) byDate.set(day.date, day);
  return [...byDate.values()].sort((a, b) => (a.date < b.date ? 1 : -1)).slice(0, Math.max(0, keep));
}

/**
 * Pattern agents only trade in live runs (they read that morning's feed).
 * A later full replay flats them by design — without this carry-forward that
 * replay would erase live-produced pattern trades from the same date.
 * Keep the previously published pattern entry when it actually traded.
 */
export function carryPatternLiveResults(fresh: DayFile[], previous: DayFile[] | undefined): void {
  if (!previous?.length) return;
  const prevByDate = new Map(previous.map((d) => [d.date, d]));
  for (const day of fresh) {
    const prev = prevByDate.get(day.date);
    if (!prev) continue;
    day.agents = day.agents.map((a) => {
      if (a.family !== 'pattern') return a;
      const p = prev.agents.find((x) => x.id === a.id);
      return p && (p.roundTrips > 0 || p.patternStats) ? p : a;
    });
  }
}
export const POOL_SIZE = 8;
export const UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0 Safari/537.36';



export type Family = 'trend' | 'reversal' | 'breakout' | 'sector' | 'news' | 'ensemble' | 'pattern';
export type Dir = 'BUY' | 'SELL';

export interface AgentCfg {
  num: number;
  id: string;
  name: string;
  strategy: string;
  family: Family;
  tagline: string;
  logic: string;
  rules: string[];
  /** Tunable parameters. The nightly sweep may promote a better set. */
  params?: Record<string, number>;
  /** Learned no-entry cutoff (minutes since midnight IST). */
  entryCutoffMin?: number;
  /** Chart-pattern family this agent follows. */
  patternGroup?: 'continuation' | 'reversal' | 'any';
}

export const AGENTS: AgentCfg[] = [
  {
    num: 1,
    id: 'agent-01',
    name: 'Trend Rider',
    strategy: 'ma_cross',
    family: 'trend',
    tagline: 'Rides a fresh moving-average cross in the trend direction.',
    logic: 'Buys when SMA7 crosses above SMA18 with at least 0.08% separation and price above SMA20. Follows the trend, never picks a bottom.',
    rules: ['SMA7 × SMA18 golden cross', 'Price above SMA20', 'No falling knife (day move ≥ 0%)', '2% hard stop'],
    params: { fast: 7, slow: 18 },
  },
  {
    num: 2,
    id: 'agent-02',
    name: 'Dip Buyer',
    strategy: 'rsi_reversal',
    family: 'reversal',
    tagline: 'Buys an oversold bounce, not a falling knife.',
    logic: 'Waits for RSI(14) to climb back out of oversold (<30) while still below 45, then buys the first sign of a turn.',
    rules: ['RSI leaves oversold', 'RSI still ≤ 45 (not a chase)', 'Day move ≥ −1%', '2% hard stop'],
    params: { period: 14, oversold: 30, buyMax: 45 },
  },
  {
    num: 3,
    id: 'agent-03',
    name: 'Momentum Surfer',
    strategy: 'macd_cross',
    family: 'trend',
    tagline: 'Buys when MACD momentum flips positive.',
    logic: 'Buys the bar the MACD histogram crosses above zero and the name is above its session open. Exits on momentum failure.',
    rules: ['MACD histogram crosses 0', 'Price above SMA20', 'No thin-volume poke', '2% hard stop'],
    params: { fast: 12, slow: 26, signal: 9 },
  },
  {
    num: 4,
    id: 'agent-04',
    name: 'Volatility Breakout',
    strategy: 'bb_breakout',
    family: 'breakout',
    tagline: 'Buys a close above the upper Bollinger band.',
    logic: 'A 2σ close above the 20-period Bollinger band is a volatility expansion. The agent buys strength and refuses a band poke.',
    rules: ['Close clears upper band by 0.05%', 'Price above SMA20', 'Day move ≥ 0%', '2% hard stop'],
    params: { period: 20, mult: 2 },
  },
  {
    num: 5,
    id: 'agent-05',
    name: 'VWAP Reclaimer',
    strategy: 'vwap_reclaim',
    family: 'trend',
    tagline: 'Buys when price reclaims the session VWAP.',
    logic: 'VWAP is the average price paid by the whole session. A close back above VWAP after trading below it is the classic intraday long confirmation.',
    rules: ['Price crosses back above session VWAP', 'Green on the day', 'Volume ≥ 60% of 10-bar average', '2% hard stop'],
  },
  {
    num: 6,
    id: 'agent-06',
    name: 'Channel Hunter',
    strategy: 'donchian_breakout',
    family: 'breakout',
    tagline: 'Buys a 20-bar high with a real buffer.',
    logic: 'A close 0.15% above the 20-bar Donchian high is new strength, not a one-tick poke. The agent buys the breakout.',
    rules: ['Close > 20-bar high + 0.15%', 'Price above SMA20', 'Volume ≥ 10-bar average', '2% hard stop'],
    params: { period: 20 },
  },
  {
    num: 7,
    id: 'agent-07',
    name: 'Stochastic Sniper',
    strategy: 'stoch_cross',
    family: 'reversal',
    tagline: 'Buys a %K/%D cross near oversold.',
    logic: 'Stochastic %K crossing above %D below 35 is an early reversal cue. The agent takes the turn and cuts it fast.',
    rules: ['%K crosses above %D', '%K < 35 (oversold zone)', 'Day move ≥ −1%', '2% hard stop'],
    params: { kPeriod: 14, dPeriod: 3, oversoldMax: 35 },
  },
  {
    num: 8,
    id: 'agent-08',
    name: 'Sector Rotator',
    strategy: 'sector_rotation',
    family: 'sector',
    tagline: 'Only buys leaders of leading sectors.',
    logic: 'Uses the sector-rotation regime: baskets must be leading, or improving with a positive rotation score. Then it buys a 20-bar breakout in that basket.',
    rules: ['Sector leading / improving', '20-bar breakout', 'Relative strength positive', '2% hard stop'],
  },
  {
    num: 9,
    id: 'agent-09',
    name: 'News Fusion',
    strategy: 'news_fusion',
    family: 'news',
    tagline: 'Technicals plus fresh headlines.',
    logic: 'A bullish technical signal is only taken when there is no fresh bearish headline. Fresh bullish news raises the ranking of the candidate.',
    rules: ['MA or MACD bullish signal', 'No bearish headline (18h fuse)', 'Bullish news adds priority', '2% hard stop'],
  },
  {
    num: 10,
    id: 'agent-10',
    name: 'Bot Brain Ensemble',
    strategy: 'ensemble',
    family: 'ensemble',
    tagline: 'Two independent signals, weighted by the brain.',
    logic: 'Counts bullish signals from all seven methods. Needs at least two, weights each by the Bot Brain’s recent expectancy, and picks the strongest candidate.',
    rules: ['≥ 2 bullish methods agree', 'Brain weight > 0', 'No chase above RSI 70', '2% hard stop'],
  },
  {
    num: 11,
    id: 'agent-11',
    name: 'Pattern Breakout',
    strategy: 'pattern_breakout',
    family: 'pattern',
    patternGroup: 'continuation',
    tagline: 'Buys a confirmed continuation pattern at its trigger.',
    logic: 'Scans the 30-pattern Technical Charts feed. Buys a bullish triangle, flag, pennant, cup-and-handle or channel only when price clears the pattern trigger in the morning.',
    rules: ['Continuation pattern ≥ 60% confidence', 'Price clears trigger (≤6% above, or the crossing bar)', 'Green on the day, RSI < 70', '2% hard stop'],
  },
  {
    num: 12,
    id: 'agent-12',
    name: 'Pattern Reversal',
    strategy: 'pattern_reversal',
    family: 'pattern',
    patternGroup: 'reversal',
    tagline: 'Buys a completed bullish reversal at the neckline.',
    logic: 'Trades inverse head-and-shoulders, double/triple bottoms, falling wedges, V bottoms and bullish candlestick reversals from the Technical Charts feed.',
    rules: ['Bullish reversal pattern ≥ 60% confidence', 'Neckline reclaimed', 'Green on the day', '2% hard stop'],
  },
  {
    num: 13,
    id: 'agent-13',
    name: 'Pattern Confluence',
    strategy: 'pattern_confluence',
    family: 'pattern',
    patternGroup: 'any',
    tagline: 'Two independent chart patterns, or one very strong match.',
    logic: 'Needs either two bullish chart patterns on the same stock or one match at 75%+ confidence. The most selective of the three pattern agents.',
    rules: ['2 bullish patterns OR one ≥ 75%', 'Trigger cleared', 'Morning entry only', '2% hard stop'],
  },
  {
    num: 14,
    id: 'agent-14',
    name: 'Kite CLI',
    strategy: 'kite_cli',
    family: 'trend',
    tagline: 'Runs the terminal checklist before every entry.',
    logic: 'The Kite CLI bot checks trend, momentum, RSI and VWAP together: SMA7 above SMA21, MACD histogram positive and rising, RSI(14) between 45 and 68, and a green close above the rolling VWAP on real volume. Mirrors the checklist for shorts.',
    rules: ['SMA7 > SMA21 and price above both', 'MACD histogram positive and rising', 'RSI(14) between 45 and 68', 'Close above VWAP on volume', '2% hard stop'],
    params: { vwapWindow: 30, volWindow: 10, rsiLow: 45, rsiHigh: 68 },
  },
];

// ---- types ------------------------------------------------------------------

export interface Bar {
  ts: number;
  o: number;
  h: number;
  l: number;
  c: number;
  v: number;
}

export interface Pos {
  symbol: string;
  qty: number;
  entryPrice: number;
  entryTime: string;
  entryReason: string;
  /** Best favorable extreme since entry: highest high (long) / lowest low (short). */
  extreme: number;
  trailing: boolean;
  stopPrice: number;
  targetPrice: number;
  dir: 1 | -1;
  horizon: Horizon;
  setup?: SetupFeatures;
}

export type ExitClass = 'entry' | 'eod' | 'stop-loss' | 'take-profit' | 'trail-stop' | 'signal-exit' | 'news-exit';

export interface Trade {
  time: string;
  agent: string;
  agentNum: number;
  strategy: string;
  symbol: string;
  side: 'BUY' | 'SELL';
  qty: number;
  price: number;
  pnl: number;
  retPct: number | null;
  exitClass: ExitClass;
  reason: string;
  tech: string;
  stopPrice: number | null;
  targetPrice: number | null;
  newsDriven?: boolean;
  /** What the market looked like on entry — the same object rides on the exit. */
  setup?: SetupFeatures;
  /** +1 long (buy first), −1 short (sell first). */
  dir: 1 | -1;
  horizon: Horizon;
}

export interface OpenPosition {
  symbol: string;
  qty: number;
  entryPrice: number;
  lastPrice: number;
  unrealized: number;
  entryTime: string;
  entryReason: string;
  lastTs: number | null;
  dayChange: number;
  dayChangePct: number;
  dayVolume: number;
  dir: 1 | -1;
  horizon: Horizon;
}

export interface BookSnapshot {
  horizon: Horizon;
  allocated: number;
  cash: number;
  equity: number;
  realizedPnl: number;
  dayPnl: number;
  wins: number;
  losses: number;
  roundTrips: number;
}

/** Long-term (swing + trend) books, kept separate from the Paper Trades intraday P&L. */
export interface LongTermDay {
  dayPnl: number;
  dayPnlPct: number;
  cash: number;
  equity: number;
  allocated: number;
  realizedPnl: number;
  wins: number;
  losses: number;
  roundTrips: number;
  winRate: number | null;
  biggestWin: number;
  biggestLoss: number;
  trades: Trade[];
  open: OpenPosition[];
}

export interface AgentDay {
  id: string;
  num: number;
  name: string;
  strategy: string;
  family: Family;
  tagline: string;
  logic: string;
  rules: string[];
  params?: Record<string, number>;
  /**
   * Top-level P&L and trade fields are the **intraday book only**. Swing and
   * trend books live under `longTerm` and `books` so the Paper Trades P&L is
   * never polluted by positions carried across sessions.
   */
  startCapital: number;
  cash: number;
  equity: number;
  realizedPnl: number;
  dayPnl: number;
  dayPnlPct: number;
  wins: number;
  losses: number;
  roundTrips: number;
  winRate: number | null;
  biggestWin: number;
  biggestLoss: number;
  stopLossPct: number;
  maxLossCap: number;
  trades: Trade[];
  riskNote?: string;
  /** Per-horizon sub-books inside this bot (intraday / swing / trend). */
  books?: BookSnapshot[];
  /** Swing/trend aggregate for the Long term tab. */
  longTerm?: LongTermDay;
  /** Pattern agents only: why entries did/did not fire (gate funnel counts). */
  patternStats?: { feedSymbols: number; bandSymbols: number; signals: number };
  /** Intraday open positions only (live session). */
  open: OpenPosition[];
}

export interface DayFile {
  date: string;
  weekday: string;
  status: 'open' | 'closed' | 'holiday';
  bars: number;
  /** Intraday P&L only. */
  totalPnl: number;
  /** Swing + trend mark-to-market for the session (separate from totalPnl). */
  longTermPnl?: number;
  riskMode?: 'normal' | 'defensive' | 'cooloff';
  agents: AgentDay[];
  repeats?: { date: string; agentId: string; symbol: string; kind: 'same-agent' | 'duplicate-symbol' | 'late-eod' }[];
}

export interface AgentBrain {
  weight: number;
  status: 'active' | 'benched';
  confidence: number;
  reason: string;
  n: number;
  winRate: number | null;
  expectancy: number;
}

export interface BrainLogAgent {
  strikes: number;
  losingRuns: number;
  winningRuns: number;
  lastPnl: number;
  lastWinRate: number | null;
  lastSeen: string;
  state: 'active' | 'watch' | 'cut';
}

export interface Champion {
  params: Record<string, number>;
  since: string;
  pnl: number;
  trades: number;
  note: string;
}

export interface Challenger {
  date: string;
  agentId: string;
  agentNum: number;
  variant: Record<string, number>;
  pnl: number;
  trades: number;
  winRate: number | null;
  promoted: boolean;
}

export interface Mistake {
  date: string;
  agentId: string;
  agentNum: number;
  symbol: string;
  exitClass: string;
  pnl: number;
  time: string;
  note: string;
  setup?: SetupFeatures;
}

/**
 * A compact snapshot of the tape at the moment of entry. These are the
 * dimensions the brain can actually compare across winning and losing trades.
 */
export interface SetupFeatures {
  rsi: string;
  trend: string;
  macd: string;
  vwap: string;
  volume: string;
  time: string;
  regime: string;
  news: string;
  strength: string;
  side: string;
  horizon: string;
}

/** Raw tape values at one bar; cached once, then labelled per candidate. */
export interface SetupBase {
  rsi: number;
  macdHist: number;
  aboveSma: boolean;
  vwap: number;
  close: number;
  volRatio: number;
  regime: number | null;
  minutes: number;
}

export const FEATURE_LABEL: Record<keyof SetupFeatures, string> = {
  rsi: 'RSI band',
  trend: 'Trend',
  macd: 'MACD',
  vwap: 'VWAP',
  volume: 'Volume',
  time: 'Entry time',
  regime: 'NIFTY regime',
  news: 'News',
  strength: 'Signal strength',
  side: 'Direction',
  horizon: 'Horizon',
};

/** One feature value, with its live record. */
export interface FeatureStat {
  feature: string;
  value: string;
  n: number;
  wins: number;
  losses: number;
  winRate: number | null;
  totalPnl: number;
  avgPnl: number;
  lastDate: string;
}

/** A closed pair: what the tape looked like, and what it paid. */
export interface LessonTrip {
  date: string;
  agentId: string;
  agentNum: number;
  name: string;
  strategy: string;
  symbol: string;
  entryTime: string;
  exitTime: string;
  exitClass: string;
  pnl: number;
  retPct: number;
  heldMin: number | null;
  setup: SetupFeatures;
  dir?: 1 | -1;
  horizon?: Horizon;
}

export interface BrainMetric {
  date: string;
  pnl: number;
  trades: number;
  wins: number;
  losses: number;
  winRate: number | null;
  profitFactor: number | null;
  repeatSame: number;
  repeatDuplicate: number;
  lateEod: number;
  riskMode?: 'normal' | 'defensive' | 'cooloff';
}

export interface ResearchRule {
  topic: string;
  source: string;
  url: string;
  lesson: string;
  appliedRule: string;
}

export interface BrainLog {
  version: number;
  updatedAt: string;
  runs: number;
  lessons: { date: string; text: string; kind: 'bench' | 'promote' | 'stop' | 'note' }[];
  agents: Record<string, BrainLogAgent>;
  champions: Record<string, Champion>;
  challengers: Challenger[];
  /** Losing round trips, kept so the brain can spot repeats. */
  mistakes: Mistake[];
  /** Every remembered round trip with its entry tape — winners and losers. */
  trips: LessonTrip[];
  /** The feature leaderboard derived from `trips`. */
  featureEdges: FeatureStat[];
  /** The same leaderboard, split per agent, so one bot's mistake stays its own. */
  agentEdges: Record<string, FeatureStat[]>;
  /** Learned per-agent no-entry time and symbol blocks for the next session. */
  entryCutoff: Record<string, number>;
  symbolAvoid: Record<string, string[]>;
  /** Session-level health, so "is it improving?" is answerable. */
  metrics: BrainMetric[];
  /** Research-backed rules and where they came from. */
  research: ResearchRule[];
  /** Repeat counts from the run before the new bans, so the UI can compare. */
  repeatBaseline: { date: string; repeatSame: number; repeatDuplicate: number; lateEod: number } | null;
}

export interface Store {
  ts: string;
  config: {
    capitalPerAgent: number;
    totalCapital: number;
    /** Capital across every bot's intraday book alone. */
    intradayCapital: number;
    /** Capital across every bot's swing + trend books. */
    longTermCapital: number;
    stopLossPct: number;
    takeProfitPct: number;
    trailArmPct: number;
    trailGivebackPct: number;
    sessions: number;
    patternFeedGeneratedAt: string | null;
    agents: AgentCfg[];
    note: string;
    costNote: string;
  };
  today: DayFile | null;
  days: DayFile[];
  leaderboard: {
    id: string;
    num: number;
    name: string;
    strategy: string;
    family: Family;
    totalPnl: number;
    totalRetPct: number;
    dayWins: number;
    dayLosses: number;
    trades: number;
    wins: number;
    losses: number;
    winRate: number | null;
    bestDay: number;
    worstDay: number;
    stoppedOut: number;
    avgPnl: number;
    spark: number[];
  }[];
  brain: {
    updatedAt: string;
    windowDays: number;
    agents: Record<string, AgentBrain>;
    lessons: string[];
    totals: { pnl: number; trades: number; wins: number; losses: number; winRate: number | null };
  };
  evolution: {
    runs: number;
    lessons: BrainLog['lessons'];
    agents: BrainLog['agents'];
    champions: BrainLog['champions'];
    challengers: BrainLog['challengers'];
    mistakes: BrainLog['mistakes'];
    trips: BrainLog['trips'];
    featureEdges: BrainLog['featureEdges'];
    agentEdges: BrainLog['agentEdges'];
    entryCutoff: BrainLog['entryCutoff'];
    symbolAvoid: BrainLog['symbolAvoid'];
    metrics: BrainLog['metrics'];
    research: BrainLog['research'];
    repeatBaseline: BrainLog['repeatBaseline'];
  };
}


// ---- time helpers -----------------------------------------------------------
export const dayOf = (ts: number): string =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit' })
    .format(new Date(ts))
    .replace(/\//g, '-');

export const timeOf = (ts: number): string =>
  new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Kolkata', hour: '2-digit', minute: '2-digit', hour12: false }).format(
    new Date(ts),
  );

export const weekdayOf = (ts: number): string =>
  new Intl.DateTimeFormat('en-IN', { timeZone: 'Asia/Kolkata', weekday: 'short' }).format(new Date(ts));

export const minutesOf = (ts: number): number => {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Kolkata',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(new Date(ts));
  const h = Number(parts.find((p) => p.type === 'hour')?.value ?? 0);
  const m = Number(parts.find((p) => p.type === 'minute')?.value ?? 0);
  return h * 60 + m;
};

export const inr = (n: number): string => `${n < 0 ? '-' : ''}₹${Math.abs(Math.round(n)).toLocaleString('en-IN')}`;
export const r2 = (n: number): number => Math.round(n * 100) / 100;

// ---- data fetch -------------------------------------------------------------



// ---- news -------------------------------------------------------------------
export interface NewsItem {
  symbol: string;
  title: string;
  ts: number;
  sentiment: 'bullish' | 'bearish' | 'neutral';
}


export function freshNews(all: NewsItem[] | undefined, barTs: number): { bullish: NewsItem[]; bearish: NewsItem[] } {
  const bullish: NewsItem[] = [];
  const bearish: NewsItem[] = [];
  if (!all) return { bullish, bearish };
  for (const n of all) {
    const age = barTs - n.ts;
    if (age < 0 || age > NEWS_FRESH_MS) continue;
    if (n.sentiment === 'bullish') bullish.push(n);
    else if (n.sentiment === 'bearish') bearish.push(n);
  }
  return { bullish, bearish };
}


// ---- indicators + signals ---------------------------------------------------
export function techSnapshot(bars: Bar[]): string {
  if (bars.length < 30) return 'warm-up — not enough bars';
  const c = bars.map((b) => b.c);
  const last = c[c.length - 1];
  const r = rsi(c, 14);
  const f9 = sma(c, 9);
  const s21 = sma(c, 21);
  const h = macd(c, 12, 26, 9).map((m) => m.histogram);
  const bb = bollinger(c, 20, 2);
  const st = supertrend(bars.map((b) => ({ high: b.h, low: b.l, close: b.c })), 10, 3);
  const f = (v: number, d = 2): string => (Number.isNaN(v) ? 'n/a' : v.toFixed(d));
  const b = bb[bb.length - 1];
  const s = st[st.length - 1];
  return (
    `px ${f(last)} · RSI14 ${f(r[r.length - 1], 1)} · SMA9 ${f(f9[f9.length - 1])} / SMA21 ${f(s21[s21.length - 1])} · ` +
    `MACD ${f(h[h.length - 1], 3)} · BB ${f(b.lower)}/${f(b.upper)} · ST ${s.direction.toUpperCase()}`
  );
}

/** Average volume of the bars just before the signal bar. */
export function kiteAverageVolume(bars: Bar[], window: number): number {
  const slice = bars.slice(-Math.max(2, window) - 1, -1);
  if (!slice.length) return 0;
  return slice.reduce((sum, bar) => sum + bar.v, 0) / slice.length;
}

/** Bullish signal for one method, with the actual numbers in the reason. */
export function signalFor(
  strategy: string,
  bars: Bar[],
  p: Record<string, number> = {},
): { dir: Dir; why: string; strength: number } | null {
  if (bars.length < 30) return null;
  const c = bars.map((b) => b.c);
  const last = c[c.length - 1];
  const prev = c[c.length - 2];

  switch (strategy) {
    case 'ma_cross': {
      const fast = p.fast ?? 7;
      const slow = p.slow ?? 18;
      const f = sma(c, fast);
      const s = sma(c, slow);
      const pF = f[f.length - 2];
      const pS = s[s.length - 2];
      const cF = f[f.length - 1];
      const cS = s[s.length - 1];
      if ([pF, pS, cF, cS].some((v) => Number.isNaN(v))) return null;
      if (pF <= pS && cF > cS && last > 0 && (cF - cS) / last >= 0.0008) {
        return { dir: 'BUY', why: `Golden cross: SMA${fast} ${cF.toFixed(2)} crossed above SMA${slow} ${cS.toFixed(2)} (separation ${(((cF - cS) / last) * 100).toFixed(2)}%)`, strength: Math.min(1, (cF - cS) / last / 0.01) };
      }
      return null;
    }
    case 'rsi_reversal': {
      const period = p.period ?? 14;
      const oversold = p.oversold ?? 30;
      const buyMax = p.buyMax ?? 45;
      const r = rsi(c, period);
      const pv = r[r.length - 2];
      const x = r[r.length - 1];
      if (Number.isNaN(pv) || Number.isNaN(x)) return null;
      if (pv <= oversold && x > oversold && x <= buyMax) {
        return { dir: 'BUY', why: `RSI(${period}) rebounded from ${pv.toFixed(1)} to ${x.toFixed(1)} — out of oversold, not yet a chase`, strength: (buyMax - x) / Math.max(1, buyMax) };
      }
      return null;
    }
    case 'macd_cross': {
      const fast = p.fast ?? 12;
      const slow = p.slow ?? 26;
      const sig = p.signal ?? 9;
      const line = macd(c, fast, slow, sig).map((m) => m.histogram);
      const pv = line[line.length - 2];
      const x = line[line.length - 1];
      if (Number.isNaN(pv) || Number.isNaN(x)) return null;
      if (pv <= 0 && x > 0) return { dir: 'BUY', why: `MACD(${fast},${slow},${sig}) histogram crossed above zero (${pv.toFixed(3)} → ${x.toFixed(3)}) — momentum turning up`, strength: Math.min(1, Math.abs(x) / 5) };
      return null;
    }
    case 'bb_breakout': {
      const period = p.period ?? 20;
      const mult = p.mult ?? 2;
      const bb = bollinger(c, period, mult);
      const pB = bb[bb.length - 2];
      const cB = bb[bb.length - 1];
      if (Number.isNaN(pB.upper) || Number.isNaN(cB.upper)) return null;
      if (prev <= pB.upper && last > cB.upper * 1.0005) {
        return { dir: 'BUY', why: `Close ${last.toFixed(2)} broke above the upper Bollinger band ${cB.upper.toFixed(2)} (${mult}σ, basis ${cB.middle.toFixed(2)})`, strength: Math.min(1, (last / cB.upper - 1) / 0.01) };
      }
      return null;
    }
    case 'supertrend': {
      const period = p.period ?? 7;
      const mult = p.mult ?? 2;
      const st = supertrend(bars.map((b) => ({ high: b.h, low: b.l, close: b.c })), period, mult);
      const pv = st[st.length - 2];
      const x = st[st.length - 1];
      if (Number.isNaN(pv.line) || Number.isNaN(x.line)) return null;
      if (pv.direction === 'down' && x.direction === 'up') {
        return { dir: 'BUY', why: `SuperTrend(${period},${mult}) flipped UP — line ${x.line.toFixed(2)} now below price ${last.toFixed(2)}`, strength: 0.7 };
      }
      return null;
    }
    case 'donchian_breakout': {
      const period = p.period ?? 20;
      if (bars.length < period + 2) return null;
      const window = bars.slice(-period - 1, -1);
      const hi = Math.max(...window.map((b) => b.h));
      if (last > hi * 1.0015) {
        return { dir: 'BUY', why: `Donchian breakout: close ${last.toFixed(2)} cleared the ${period}-bar high ${hi.toFixed(2)} by ${(((last / hi) - 1) * 100).toFixed(2)}%`, strength: Math.min(1, (last / hi - 1) / 0.01) };
      }
      return null;
    }
    case 'stoch_cross': {
      const kPeriod = p.kPeriod ?? 14;
      const dPeriod = p.dPeriod ?? 3;
      const oversoldMax = p.oversoldMax ?? 35;
      const st = stochastic(bars.map((b) => ({ high: b.h, low: b.l, close: b.c })), kPeriod, 3, dPeriod);
      const pv = st[st.length - 2];
      const x = st[st.length - 1];
      if (!pv || !x || [pv.k, pv.d, x.k, x.d].some((v) => Number.isNaN(v))) return null;
      if (pv.k <= pv.d && x.k > x.d && x.k < oversoldMax) {
        return { dir: 'BUY', why: `Stochastic %K ${x.k.toFixed(1)} crossed above %D ${x.d.toFixed(1)} in the oversold zone (<${oversoldMax})`, strength: (oversoldMax - x.k) / Math.max(1, oversoldMax) };
      }
      return null;
    }
    case 'kite_cli': {
      const fast = sma(c, 7);
      const slow = sma(c, 21);
      const sF = fast[fast.length - 1];
      const sS = slow[slow.length - 1];
      if (!Number.isFinite(sF) || !Number.isFinite(sS)) return null;
      if (!(sF > sS && last > sF && last > sS)) return null;
      const hist = macd(c, 12, 26, 9).map((m) => m.histogram);
      const hNow = hist[hist.length - 1];
      const hPrev = hist[hist.length - 2];
      if (!Number.isFinite(hNow) || !Number.isFinite(hPrev) || hNow <= 0 || hNow < hPrev) return null;
      const r = rsi(c, 14);
      const rNow = r[r.length - 1];
      const rsiLow = p.rsiLow ?? 45;
      const rsiHigh = p.rsiHigh ?? 68;
      if (!Number.isFinite(rNow) || rNow < rsiLow || rNow > rsiHigh) return null;
      const vwapWindow = Math.max(10, Math.min(bars.length, p.vwapWindow ?? 30));
      const window = bars.slice(-vwapWindow);
      const vw = vwapAt(window, window.length - 1);
      if (!(vw > 0) || last <= vw) return null;
      const avgVol = kiteAverageVolume(bars, p.volWindow ?? 10);
      const bar = bars[bars.length - 1];
      if (avgVol > 0 && bar.v < avgVol * 0.9) return null;
      if (bar.o != null && last <= bar.o) return null;
      const strength = Math.min(
        1,
        0.4 +
          Math.max(0, hNow - hPrev) / 4 +
          (rNow >= 50 && rNow <= 62 ? 0.15 : 0) +
          Math.max(0, last / vw - 1) * 8,
      );
      return {
        dir: 'BUY',
        why: `Kite CLI checklist: SMA7 ${sF.toFixed(2)} > SMA21 ${sS.toFixed(2)}, MACD hist ${hNow.toFixed(3)} rising, RSI ${rNow.toFixed(1)} in range, close above VWAP ${vw.toFixed(2)} on volume`,
        strength,
      };
    }
    default:
      return null;
  }
}

/**
 * Bearish mirrors of signalFor: the same methods, opposite direction.
 * Short entries are first-class setups with the same confirmation discipline
 * (separation, band clearance, volume) as their long twins.
 */
export function signalForShort(
  strategy: string,
  bars: Bar[],
  p: Record<string, number> = {},
): { dir: Dir; why: string; strength: number } | null {
  if (bars.length < 30) return null;
  const c = bars.map((b) => b.c);
  const last = c[c.length - 1];
  const prev = c[c.length - 2];

  switch (strategy) {
    case 'ma_cross': {
      const fast = p.fast ?? 7;
      const slow = p.slow ?? 18;
      const f = sma(c, fast);
      const s = sma(c, slow);
      const pF = f[f.length - 2];
      const pS = s[s.length - 2];
      const cF = f[f.length - 1];
      const cS = s[s.length - 1];
      if ([pF, pS, cF, cS].some((v) => Number.isNaN(v))) return null;
      if (pF >= pS && cF < cS && last > 0 && (cS - cF) / last >= 0.0008) {
        return { dir: 'SELL', why: `Death cross: SMA${fast} ${cF.toFixed(2)} crossed below SMA${slow} ${cS.toFixed(2)} (separation ${(((cS - cF) / last) * 100).toFixed(2)}%)`, strength: Math.min(1, (cS - cF) / last / 0.01) };
      }
      return null;
    }
    case 'rsi_reversal': {
      const period = p.period ?? 14;
      const overbought = 70;
      const sellMin = 55;
      const r = rsi(c, period);
      const pv = r[r.length - 2];
      const x = r[r.length - 1];
      if (Number.isNaN(pv) || Number.isNaN(x)) return null;
      if (pv >= overbought && x < overbought && x >= sellMin) {
        return { dir: 'SELL', why: `RSI(${period}) rolled over from ${pv.toFixed(1)} to ${x.toFixed(1)} — out of overbought, momentum turning down`, strength: (x - sellMin) / Math.max(1, overbought - sellMin) };
      }
      return null;
    }
    case 'macd_cross': {
      const fast = p.fast ?? 12;
      const slow = p.slow ?? 26;
      const sig = p.signal ?? 9;
      const line = macd(c, fast, slow, sig).map((m) => m.histogram);
      const pv = line[line.length - 2];
      const x = line[line.length - 1];
      if (Number.isNaN(pv) || Number.isNaN(x)) return null;
      if (pv >= 0 && x < 0) return { dir: 'SELL', why: `MACD(${fast},${slow},${sig}) histogram crossed below zero (${pv.toFixed(3)} → ${x.toFixed(3)}) — momentum turning down`, strength: Math.min(1, Math.abs(x) / 5) };
      return null;
    }
    case 'bb_breakout': {
      const period = p.period ?? 20;
      const mult = p.mult ?? 2;
      const bb = bollinger(c, period, mult);
      const pB = bb[bb.length - 2];
      const cB = bb[bb.length - 1];
      if (Number.isNaN(pB.lower) || Number.isNaN(cB.lower)) return null;
      if (prev >= pB.lower && last < cB.lower * 0.9995) {
        return { dir: 'SELL', why: `Close ${last.toFixed(2)} broke below the lower Bollinger band ${cB.lower.toFixed(2)} (${mult}σ, basis ${cB.middle.toFixed(2)})`, strength: Math.min(1, (1 - last / cB.lower) / 0.01) };
      }
      return null;
    }
    case 'supertrend': {
      const period = p.period ?? 7;
      const mult = p.mult ?? 2;
      const st = supertrend(bars.map((b) => ({ high: b.h, low: b.l, close: b.c })), period, mult);
      const pv = st[st.length - 2];
      const x = st[st.length - 1];
      if (Number.isNaN(pv.line) || Number.isNaN(x.line)) return null;
      if (pv.direction === 'up' && x.direction === 'down') {
        return { dir: 'SELL', why: `SuperTrend(${period},${mult}) flipped DOWN — line ${x.line.toFixed(2)} now above price ${last.toFixed(2)}`, strength: 0.7 };
      }
      return null;
    }
    case 'donchian_breakout': {
      const period = p.period ?? 20;
      if (bars.length < period + 2) return null;
      const window = bars.slice(-period - 1, -1);
      const lo = Math.min(...window.map((b) => b.l));
      if (last < lo * 0.9985) {
        return { dir: 'SELL', why: `Donchian breakdown: close ${last.toFixed(2)} cleared the ${period}-bar low ${lo.toFixed(2)} by ${(((lo / last) - 1) * 100).toFixed(2)}%`, strength: Math.min(1, (lo / last - 1) / 0.01) };
      }
      return null;
    }
    case 'stoch_cross': {
      const kPeriod = p.kPeriod ?? 14;
      const dPeriod = p.dPeriod ?? 3;
      const st = stochastic(bars.map((b) => ({ high: b.h, low: b.l, close: b.c })), kPeriod, 3, dPeriod);
      const pv = st[st.length - 2];
      const x = st[st.length - 1];
      if (!pv || !x || [pv.k, pv.d, x.k, x.d].some((v) => Number.isNaN(v))) return null;
      if (pv.k >= pv.d && x.k < x.d && x.k > 65) {
        return { dir: 'SELL', why: `Stochastic %K ${x.k.toFixed(1)} crossed below %D ${x.d.toFixed(1)} in the overbought zone (>65)`, strength: (x.k - 65) / 35 };
      }
      return null;
    }
    case 'kite_cli': {
      const fast = sma(c, 7);
      const slow = sma(c, 21);
      const sF = fast[fast.length - 1];
      const sS = slow[slow.length - 1];
      if (!Number.isFinite(sF) || !Number.isFinite(sS)) return null;
      if (!(sF < sS && last < sF && last < sS)) return null;
      const hist = macd(c, 12, 26, 9).map((m) => m.histogram);
      const hNow = hist[hist.length - 1];
      const hPrev = hist[hist.length - 2];
      if (!Number.isFinite(hNow) || !Number.isFinite(hPrev) || hNow >= 0 || hNow > hPrev) return null;
      const r = rsi(c, 14);
      const rNow = r[r.length - 1];
      const rsiLow = 100 - (p.rsiHigh ?? 68);
      const rsiHigh = 100 - (p.rsiLow ?? 45);
      if (!Number.isFinite(rNow) || rNow < rsiLow || rNow > rsiHigh) return null;
      const vwapWindow = Math.max(10, Math.min(bars.length, p.vwapWindow ?? 30));
      const window = bars.slice(-vwapWindow);
      const vw = vwapAt(window, window.length - 1);
      if (!(vw > 0) || last >= vw) return null;
      const avgVol = kiteAverageVolume(bars, p.volWindow ?? 10);
      const bar = bars[bars.length - 1];
      if (avgVol > 0 && bar.v < avgVol * 0.9) return null;
      if (bar.o != null && last >= bar.o) return null;
      const strength = Math.min(
        1,
        0.4 +
          Math.max(0, hPrev - hNow) / 4 +
          (rNow >= 38 && rNow <= 50 ? 0.15 : 0) +
          Math.max(0, vw / last - 1) * 8,
      );
      return {
        dir: 'SELL',
        why: `Kite CLI short checklist: SMA7 ${sF.toFixed(2)} < SMA21 ${sS.toFixed(2)}, MACD hist ${hNow.toFixed(3)} falling, RSI ${rNow.toFixed(1)} in range, close below VWAP ${vw.toFixed(2)} on volume`,
        strength,
      };
    }
    default:
      return null;
  }
}

export function signalForDir(
  strategy: string,
  bars: Bar[],
  p: Record<string, number> = {},
  dirSign: 1 | -1,
): { dir: Dir; why: string; strength: number } | null {
  return dirSign > 0 ? signalFor(strategy, bars, p) : signalForShort(strategy, bars, p);
}

/** Session VWAP up to bar `i` — typical price weighted by volume. */
export function vwapAt(bars: Bar[], i: number): number {
  let pv = 0;
  let vol = 0;
  for (let j = 0; j <= i; j++) {
    const b = bars[j];
    pv += ((b.h + b.l + b.c) / 3) * b.v;
    vol += b.v;
  }
  return vol > 0 ? pv / vol : bars[i]?.c ?? 0;
}

/**
 * VWAP reclaim: the close was at/below the session VWAP on the previous bar
 * and is now above it. That is the intraday "buyers have taken control" cue.
 */
export function vwapSignal(bars: Bar[], i: number, dirSign: 1 | -1 = 1): { dir: Dir; why: string; strength: number } | null {
  if (i < 10) return null;
  const v = vwapAt(bars, i);
  const pv = vwapAt(bars, i - 1);
  const c = bars[i].c;
  const pc = bars[i - 1].c;
  if (v <= 0 || pv <= 0) return null;
  if (dirSign > 0) {
    if (pc <= pv && c > v * 1.0003) {
      return {
        dir: 'BUY',
        why: `VWAP reclaim: close ${c.toFixed(2)} crossed back above session VWAP ${v.toFixed(2)} (previous ${pc.toFixed(2)} was below ${pv.toFixed(2)})`,
        strength: Math.min(1, (c / v - 1) / 0.01),
      };
    }
    return null;
  }
  if (pc >= pv && c < v * 0.9997) {
    return {
      dir: 'SELL',
      why: `VWAP loss: close ${c.toFixed(2)} crossed back below session VWAP ${v.toFixed(2)} (previous ${pc.toFixed(2)} was above ${pv.toFixed(2)})`,
      strength: Math.min(1, (1 - c / v) / 0.01),
    };
  }
  return null;
}

/** Distance of a price from its session open, in percent. */
export function dayDrift(bars: Bar[], price: number): number {
  const open = bars[0]?.o ?? 0;
  return open > 0 ? ((price / open) - 1) * 100 : 0;
}

export function aboveSma20(bars: Bar[]): boolean {
  if (bars.length < 20) return true;
  const s = sma(bars.map((b) => b.c), 20);
  const ref = s[s.length - 1];
  return Number.isNaN(ref) ? true : bars[bars.length - 1].c > ref;
}

export function volumeOkay(bars: Bar[]): boolean {
  const vols = bars.slice(-10).map((b) => b.v);
  const avg = vols.reduce((a, v) => a + v, 0) / Math.max(1, vols.length);
  // 60% of the 10-bar average is enough participation; demanding a full
  // average at the exact signal bar benched otherwise-valid setups.
  return !(avg > 0 && bars[bars.length - 1].v < avg * 0.6);
}

export function rsiNow(bars: Bar[]): number {
  const r = rsi(bars.map((b) => b.c), 14);
  return r[r.length - 1];
}

// ---- learning ---------------------------------------------------------------

export interface LearnState {
  strategies?: Record<string, { weight?: number; status?: string; reason?: string }>;
}

export interface BrainRuntime {
  weights: Record<string, number>;
  paused: Set<string>;
  news: Map<string, NewsItem[]>;
  sector: SectorRegime;
  nifty: Map<number, number>;
  niftyOpenByDay: Map<string, number>;
  /** Learned feature edges from previous runs: feature|value -> record. */
  edges: Map<string, FeatureStat>;
  /** Per-agent version of `edges`, used before the league-wide record. */
  agentEdges: Map<string, Map<string, FeatureStat>>;
}

/** Research that maps to the mistakes this ledger actually records. */
export const RESEARCH_RULES: ResearchRule[] = [
  {
    topic: 'Re-entry after a loss',
    source: 'Velotrade — Revenge Trading: Why It Happens, How to Stop',
    url: 'https://velotrade.com/blog/revenge-trading',
    lesson: 'Trades placed shortly after a loss are usually faster, larger and weaker than the plan. A session loss limit and a pause break the loop.',
    appliedRule: '30-minute cooldown after any realised loss; the same agent cannot re-enter the same symbol that day.',
  },
  {
    topic: 'Concentration / duplicate exposure',
    source: 'FINRA — Concentrate on Concentration Risk',
    url: 'https://www.finra.org/investors/insights/concentration-risk',
    lesson: 'Several positions in the same name or the same driver create one concentrated bet, not diversification.',
    appliedRule: 'One league agent per symbol per day; after one losing exit the symbol is banned for the rest of the day.',
  },
  {
    topic: 'Late entries',
    source: 'Charles Schwab — Trading Near the Bells',
    url: 'https://www.schwab.com/learn/story/trading-near-bells',
    lesson: 'The last hour is dominated by institutional flow; a late entry has little time to reach target and often exits at the close.',
    appliedRule: 'Repeated 15:15 square-off losses move that agent’s entry cutoff to 13:00 or 13:30.',
  },
  {
    topic: 'Process vs outcome',
    source: 'Hoc-Trade — What 500,000 Accounts Reveal About Trading After a Loss',
    url: 'https://hoc-trade.com/blogs/behavioral-risks/revenge-trading-emotional-recovery',
    lesson: 'A loss on a valid setup is a cost of trading; a trade that cannot be explained is a mistake even if it wins.',
    appliedRule: 'Every losing exit is stored with agent, symbol, exit class and time, and repeats are counted before the next session.',
  },
];

/** Known parameter variants the nightly sweep is allowed to try. */
export const SWEEP_VARIANTS: Record<string, Record<string, number>[]> = {
  'agent-01': [
    { fast: 5, slow: 13 },
    { fast: 9, slow: 21 },
    { fast: 12, slow: 26 },
  ],
  'agent-02': [
    { period: 7, oversold: 25, buyMax: 40 },
    { period: 14, oversold: 30, buyMax: 50 },
  ],
  'agent-03': [
    { fast: 8, slow: 21, signal: 5 },
    { fast: 5, slow: 13, signal: 4 },
  ],
  'agent-04': [
    { period: 14, mult: 2 },
    { period: 20, mult: 2.5 },
  ],
  'agent-06': [{ period: 10 }, { period: 30 }],
  'agent-07': [
    { kPeriod: 9, dPeriod: 3, oversoldMax: 30 },
    { kPeriod: 14, dPeriod: 5, oversoldMax: 40 },
  ],
  'agent-14': [{ vwapWindow: 20 }, { vwapWindow: 40 }],
};

/** Which method each agent's account represents, for the walk-forward vote. */
export const AGENT_METHOD: Record<string, string> = {
  'agent-01': 'ma_cross',
  'agent-02': 'rsi_reversal',
  'agent-03': 'macd_cross',
  'agent-04': 'bb_breakout',
  'agent-05': 'vwap_reclaim',
  'agent-06': 'donchian_breakout',
  'agent-07': 'stoch_cross',
};


export function niftyDriftAt(rt: BrainRuntime, barTs: number): number | null {
  const open = rt.niftyOpenByDay.get(dayOf(barTs)) ?? 0;
  if (open <= 0 || rt.nifty.size === 0) return null;
  let px: number | undefined;
  for (let t = barTs; t >= barTs - 20 * 60_000; t -= 60_000) {
    px = rt.nifty.get(t);
    if (px != null) break;
  }
  return px == null ? null : ((px / open) - 1) * 100;
}



// ---- single agent, single day ----------------------------------------------

/**
 * Per-day memo. Ten agents look at the same bars, so every indicator and every
 * method signal is computed once per symbol/bar and shared. Without this the
 * league re-computed the same RSI/SMA/MACD ten times and a five-session run
 * took longer than the CI slot.
 */
export interface DayCtx {
  date: string;
  today: Map<string, Bar[]>;
  series: Map<string, Bar[]>;
  startIdx: Map<string, number>;
  warmCache: Map<string, Bar[]>;
  signalCache: Map<string, { dir: Dir; why: string; strength: number } | null>;
  techCache: Map<string, string>;
  rsiCache: Map<string, number>;
  smaCache: Map<string, boolean>;
  volCache: Map<string, boolean>;
  driftCache: Map<string, number>;
  setupCache: Map<string, SetupBase>;
}

export function makeDayCtx(date: string, series: Map<string, Bar[]>, today: Map<string, Bar[]>): DayCtx {
  const startIdx = new Map<string, number>();
  for (const [sym, all] of series) {
    startIdx.set(sym, all.findIndex((b) => dayOf(b.ts) === date));
  }
  return {
    date,
    today,
    series,
    startIdx,
    warmCache: new Map(),
    signalCache: new Map(),
    techCache: new Map(),
    rsiCache: new Map(),
    smaCache: new Map(),
    volCache: new Map(),
    driftCache: new Map(),
    setupCache: new Map(),
  };
}

export function warmFor(ctx: DayCtx, sym: string, i: number): Bar[] {
  const key = `${sym}|${i}`;
  const hit = ctx.warmCache.get(key);
  if (hit) return hit;
  const all = ctx.series.get(sym) ?? [];
  const start = ctx.startIdx.get(sym) ?? -1;
  const before = start > 0 ? all.slice(Math.max(0, start - 120), start) : [];
  const bars = [...before, ...(ctx.today.get(sym) ?? []).slice(0, i + 1)];
  ctx.warmCache.set(key, bars);
  return bars;
}

export function signalAt(ctx: DayCtx, method: string, sym: string, i: number, params?: Record<string, number>, dirSign: 1 | -1 = 1) {
  const key = `${method}|${dirSign}|${sym}|${i}|${params ? JSON.stringify(params) : ''}`;
  if (ctx.signalCache.has(key)) return ctx.signalCache.get(key) ?? null;
  const sig = signalForDir(method, warmFor(ctx, sym, i), params, dirSign);
  ctx.signalCache.set(key, sig);
  return sig;
}

export function techAt(ctx: DayCtx, sym: string, i: number): string {
  const key = `${sym}|${i}`;
  const hit = ctx.techCache.get(key);
  if (hit) return hit;
  const tech = techSnapshot(warmFor(ctx, sym, i));
  ctx.techCache.set(key, tech);
  return tech;
}

export function rsiAt(ctx: DayCtx, sym: string, i: number): number {
  const key = `${sym}|${i}`;
  const hit = ctx.rsiCache.get(key);
  if (hit != null) return hit;
  const v = rsiNow(warmFor(ctx, sym, i));
  ctx.rsiCache.set(key, v);
  return v;
}

export function smaAt(ctx: DayCtx, sym: string, i: number): boolean {
  const key = `${sym}|${i}`;
  const hit = ctx.smaCache.get(key);
  if (hit != null) return hit;
  const v = aboveSma20(warmFor(ctx, sym, i));
  ctx.smaCache.set(key, v);
  return v;
}

export function volAt(ctx: DayCtx, sym: string, i: number): boolean {
  const key = `${sym}|${i}`;
  const hit = ctx.volCache.get(key);
  if (hit != null) return hit;
  const v = volumeOkay(warmFor(ctx, sym, i));
  ctx.volCache.set(key, v);
  return v;
}

export function driftAt(ctx: DayCtx, sym: string, i: number): number {
  const key = `${sym}|${i}`;
  const hit = ctx.driftCache.get(key);
  if (hit != null) return hit;
  const bars = ctx.today.get(sym) ?? [];
  const v = dayDrift(bars, bars[i]?.c ?? 0);
  ctx.driftCache.set(key, v);
  return v;
}

// ---- setup fingerprint -------------------------------------------------------
// Every entry gets a small fingerprint of the tape: RSI zone, trend, MACD,
// VWAP, volume, time of day, index regime, news and signal strength. The brain
// compares these across winners and losers instead of only remembering "lost".

export function setupBaseAt(ctx: DayCtx, rt: BrainRuntime, sym: string, i: number): SetupBase {
  const key = `${sym}|${i}`;
  const hit = ctx.setupCache.get(key);
  if (hit) return hit;
  const today = ctx.today.get(sym) ?? [];
  const bars = warmFor(ctx, sym, i);
  const bar = today[i];
  const c = bars.map((b) => b.c);
  const rsiSeries = rsi(c, 14);
  const hist = macd(c, 12, 26, 9).map((m) => m.histogram);
  const vols = bars.slice(-11, -1).map((b) => b.v);
  const avgVol = vols.length ? vols.reduce((a, v) => a + v, 0) / vols.length : 0;
  const base: SetupBase = {
    rsi: rsiSeries[rsiSeries.length - 1],
    macdHist: hist[hist.length - 1],
    aboveSma: aboveSma20(bars),
    vwap: vwapAt(today, i),
    close: bar?.c ?? 0,
    volRatio: avgVol > 0 && bar ? bar.v / avgVol : 1,
    regime: bar ? niftyDriftAt(rt, bar.ts) : null,
    minutes: bar ? minutesOf(bar.ts) : 0,
  };
  ctx.setupCache.set(key, base);
  return base;
}

export function rsiBand(v: number): string {
  if (!isFinite(v)) return 'RSI n/a';
  if (v <= 30) return 'RSI ≤ 30 (oversold)';
  if (v <= 45) return 'RSI 30–45';
  if (v <= 55) return 'RSI 45–55';
  return 'RSI 55–70';
}

export function timeBand(minutes: number): string {
  if (minutes < 10 * 60) return 'opening drive 9:15–10:00';
  if (minutes < 11 * 60 + 30) return 'morning 10:00–11:30';
  if (minutes < 13 * 60 + 30) return 'midday 11:30–13:30';
  return 'afternoon 13:30–14:15';
}

export function regimeBand(v: number | null): string {
  if (v == null) return 'NIFTY n/a';
  if (v > 0.15) return 'NIFTY up';
  if (v < -0.15) return 'NIFTY down';
  return 'NIFTY flat';
}

export function volumeBand(ratio: number): string {
  if (ratio >= 1.5) return 'volume ≥ 1.5× average';
  if (ratio >= 0.9) return 'volume 0.9–1.5× average';
  return 'thin volume < 0.9×';
}

export function strengthBand(score: number): string {
  if (score >= 0.6) return 'strong signal';
  if (score >= 0.35) return 'medium signal';
  return 'weak signal';
}

export function setupFeatures(
  base: SetupBase,
  score: number,
  newsDriven: boolean,
  dirSign: 1 | -1 = 1,
  horizon: Horizon = 'intraday',
): SetupFeatures {
  return {
    rsi: rsiBand(base.rsi),
    trend: base.aboveSma ? 'above SMA20' : 'below SMA20',
    macd: base.macdHist > 0 ? 'MACD positive' : 'MACD negative',
    vwap: base.close > base.vwap * 1.0003 ? 'above VWAP' : 'below VWAP',
    volume: volumeBand(base.volRatio),
    time: timeBand(base.minutes),
    regime: regimeBand(base.regime),
    news: newsDriven ? 'fresh bullish news' : 'no fresh news',
    strength: strengthBand(score),
    side: dirSign > 0 ? 'long' : 'short',
    horizon,
  };
}

/**
 * How much should a live feature edge move a candidate's score? Small on
 * purpose: the record is a tie-breaker, not a replacement for the setup. Only a
 * candidate that matches two well-sampled losing buckets and no winning bucket
 * is skipped outright.
 */
export function learnedEdge(
  rt: BrainRuntime,
  feats: SetupFeatures,
  agentId?: string,
): { multiplier: number; skip: boolean } {
  let sum = 0;
  let weight = 0;
  let bad = 0;
  let good = 0;
  const mine = agentId ? rt.agentEdges.get(agentId) : undefined;
  for (const [feature, value] of Object.entries(feats)) {
    const label = FEATURE_LABEL[feature as keyof SetupFeatures];
    const key = `${label}|${value}`;
    const own = mine?.get(key);
    const s = own && own.n >= 5 ? own : rt.edges.get(key);
    if (!s || s.n < 6) continue;
    const wr = s.winRate ?? 50;
    const w = Math.min(1, s.n / 12);
    const wrEdge = (wr - 50) / 50;
    const pnlEdge = Math.max(-1, Math.min(1, s.avgPnl / 60));
    sum += (wrEdge * 0.6 + pnlEdge * 0.4) * w;
    weight += w;
    if (s.n >= 10 && wr <= 30 && s.avgPnl < 0) bad += 1;
    if (s.n >= 10 && wr >= 60 && s.avgPnl > 0) good += 1;
  }
  const avg = weight > 0 ? sum / weight : 0;
  return {
    multiplier: Math.max(0.88, Math.min(1.12, 1 + avg * 0.1)),
    skip: bad >= 2 && good === 0,
  };
}

export function applyLearnedEdges(rt: BrainRuntime, log: BrainLog): void {
  for (const s of log.featureEdges ?? []) {
    if (!s?.feature || !s.value) continue;
    rt.edges.set(`${s.feature}|${s.value}`, s);
  }
  for (const [agentId, rows] of Object.entries(log.agentEdges ?? {})) {
    const map = new Map<string, FeatureStat>();
    for (const s of rows ?? []) {
      if (!s?.feature || !s.value) continue;
      map.set(`${s.feature}|${s.value}`, s);
    }
    rt.agentEdges.set(agentId, map);
  }
}

export interface LeagueRuntime {
  symbolLosses: Map<string, number>;
  agentSymbolLoss: Set<string>;
  cooldownUntil: Map<string, number>;
  repeats: { date: string; agentId: string; symbol: string; kind: 'same-agent' | 'duplicate-symbol' | 'late-eod' }[];
}

export function makeLeagueRuntime(): LeagueRuntime {
  return {
    symbolLosses: new Map(),
    agentSymbolLoss: new Set(),
    cooldownUntil: new Map(),
    repeats: [],
  };
}

// ---- horizon books ----------------------------------------------------------
// Every bot runs up to three sub-books inside its own account: intraday
// (5-minute bars, flat by 15:15), swing (daily signals, held across days) and
// trend (slow daily signals, held across weeks). Books are continuous across
// the replay window: swing/trend positions carry overnight, cash compounds
// within the window, and each day's snapshot reports the change in equity.
// Longs and shorts both trade, under the same 2% hard stop either way.

export interface BookState {
  horizon: Horizon;
  allocated: number;
  cash: number;
  realized: number;
  position: Pos | null;
  /** Equity at the previous close — the anchor for this book's day P&L. */
  prevEquity: number;
}

export interface DayStats {
  realized: number;
  wins: number;
  losses: number;
  biggestWin: number;
  biggestLoss: number;
}

export function newDayStats(): DayStats {
  return { realized: 0, wins: 0, losses: 0, biggestWin: 0, biggestLoss: 0 };
}

export function allocFor(agent: { family: Family }, horizon: Horizon): number {
  const frac =
    horizon === 'intraday'
      ? ALLOC_INTRADAY
      : horizon === 'swing'
        ? agent.family === 'pattern'
          ? 1 - ALLOC_INTRADAY
          : ALLOC_SWING
        : agent.family === 'pattern'
          ? 0
          : ALLOC_TREND;
  return r2(CAPITAL_PER_AGENT * frac);
}

export function freshBook(agent: AgentCfg, horizon: Horizon): BookState {
  const allocated = allocFor(agent, horizon);
  return { horizon, allocated, cash: allocated, realized: 0, position: null, prevEquity: allocated };
}

export type AgentBooks = Record<Horizon, BookState>;

export function freshBooks(agent: AgentCfg): AgentBooks {
  return { intraday: freshBook(agent, 'intraday'), swing: freshBook(agent, 'swing'), trend: freshBook(agent, 'trend') };
}

export function bookEquity(book: BookState, lastOf: (sym: string) => number | undefined): number {
  const pos = book.position;
  if (!pos) return book.cash;
  const last = lastOf(pos.symbol) ?? pos.entryPrice;
  return pos.dir > 0
    ? book.cash + pos.qty * last * (1 - SLIPPAGE)
    : book.cash - pos.qty * last * (1 + SLIPPAGE);
}

export interface ReplayShared {
  rt: BrainRuntime;
  dailySeries: Map<string, Bar[]>;
  dailyCache: Map<string, Bar[]>;
  patterns?: Map<string, PatternMatch[]>;
}

export interface StepOpts {
  allowEntries: boolean;
  /** Intraday book only: keep today's position open, marked to the latest bar. */
  keepOpen: boolean;
  avoidSymbols?: Set<string>;
  leagueUses?: Map<string, number>;
  league?: LeagueRuntime;
  patternStats?: { feed: Set<string>; band: Set<string>; signals: number };
}

export type TradeLog = Omit<Trade, 'agent' | 'agentNum' | 'strategy' | 'price' | 'pnl' | 'retPct' | 'stopPrice' | 'targetPrice'> & {
  price: number;
  pnl: number;
  retPct: number | null;
  stopPrice: number | null;
  targetPrice: number | null;
};

export function pushTrade(agent: AgentCfg, dayTrades: Trade[], t: TradeLog): void {
  dayTrades.push({
    ...t,
    agent: agent.id,
    agentNum: agent.num,
    strategy: agent.strategy,
    price: r2(t.price),
    pnl: r2(t.pnl),
    retPct: t.retPct != null ? r2(t.retPct) : null,
  });
}

export function closeBookPosition(o: {
  agent: AgentCfg;
  ctx: DayCtx;
  book: BookState;
  stats: DayStats;
  dayTrades: Trade[];
  exitPrice: number;
  exitClass: ExitClass;
  reason: string;
  time: string;
  tech: string;
  newsDriven?: boolean;
  barTs?: number;
  league?: LeagueRuntime;
}): void {
  const pos = o.book.position;
  if (!pos) return;
  const pnl =
    pos.dir > 0
      ? pos.qty * o.exitPrice * (1 - SLIPPAGE) - pos.qty * pos.entryPrice
      : pos.qty * pos.entryPrice - pos.qty * o.exitPrice * (1 + SLIPPAGE);
  if (pos.dir > 0) o.book.cash += pos.qty * o.exitPrice * (1 - SLIPPAGE);
  else o.book.cash -= pos.qty * o.exitPrice * (1 + SLIPPAGE);
  o.book.realized += pnl;
  o.stats.realized += pnl;
  if (pnl >= 0) {
    o.stats.wins += 1;
    o.stats.biggestWin = Math.max(o.stats.biggestWin, pnl);
  } else {
    o.stats.losses += 1;
    o.stats.biggestLoss = Math.min(o.stats.biggestLoss, pnl);
    if (o.league) {
      const key = `${o.agent.id}|${pos.symbol}`;
      if (o.league.agentSymbolLoss.has(key)) {
        o.league.repeats.push({ date: o.ctx.date, agentId: o.agent.id, symbol: pos.symbol, kind: 'same-agent' });
      }
      if ((o.league.symbolLosses.get(pos.symbol) ?? 0) > 0) {
        o.league.repeats.push({ date: o.ctx.date, agentId: o.agent.id, symbol: pos.symbol, kind: 'duplicate-symbol' });
      }
      if (o.exitClass === 'eod' && o.barTs != null && minutesOf(o.barTs) >= 14 * 60) {
        o.league.repeats.push({ date: o.ctx.date, agentId: o.agent.id, symbol: pos.symbol, kind: 'late-eod' });
      }
      o.league.agentSymbolLoss.add(key);
      o.league.symbolLosses.set(pos.symbol, (o.league.symbolLosses.get(pos.symbol) ?? 0) + 1);
      o.league.cooldownUntil.set(o.agent.id, (o.barTs ?? Date.now()) + LOSS_COOLDOWN_MIN * 60_000);
    }
  }
  pushTrade(o.agent, o.dayTrades, {
    time: o.time,
    symbol: pos.symbol,
    side: pos.dir > 0 ? 'SELL' : 'BUY',
    dir: pos.dir,
    horizon: pos.horizon,
    qty: pos.qty,
    price: o.exitPrice,
    pnl,
    retPct: pos.dir > 0 ? (o.exitPrice / pos.entryPrice - 1) * 100 : (1 - o.exitPrice / pos.entryPrice) * 100,
    exitClass: o.exitClass,
    reason: o.reason,
    tech: o.tech,
    stopPrice: pos.stopPrice,
    targetPrice: pos.targetPrice,
    ...(pos.setup ? { setup: pos.setup } : {}),
    ...(o.newsDriven ? { newsDriven: true as const } : {}),
  });
  o.book.position = null;
}

export function openBookPosition(o: {
  agent: AgentCfg;
  book: BookState;
  dayTrades: Trade[];
  symbol: string;
  dirSign: 1 | -1;
  priceRef: number;
  why: string;
  tech: string;
  time: string;
  setup?: SetupFeatures;
  newsDriven?: boolean;
  leagueUses?: Map<string, number>;
}): boolean {
  const price = o.priceRef * (1 + o.dirSign * SLIPPAGE);
  if (!(price > 0)) return false;
  // One-share minimum: a small book may go modestly negative (margin within
  // the bot's total capital) so a ₹3,000 swing book can still trade a ₹4,800
  // share. The 2% stop caps that share's risk at ~₹96 either way.
  let qty = Math.floor((o.book.cash * ENTRY_BUDGET) / price);
  if (qty < 1) {
    if (price > CAPITAL_PER_AGENT * ENTRY_BUDGET || o.book.cash <= -CAPITAL_PER_AGENT * 0.5) return false;
    qty = 1;
  }
  o.book.cash += o.dirSign > 0 ? -qty * price : qty * price;
  const stopPrice = o.dirSign > 0 ? price * (1 - SL_PCT) : price * (1 + SL_PCT);
  const targetPrice = o.dirSign > 0 ? price * (1 + TP_PCT) : price * (1 - TP_PCT);
  o.leagueUses?.set(o.symbol, (o.leagueUses.get(o.symbol) ?? 0) + 1);
  o.book.position = {
    symbol: o.symbol,
    qty,
    entryPrice: price,
    entryTime: o.time,
    entryReason: o.why,
    extreme: price,
    trailing: false,
    stopPrice,
    targetPrice,
    dir: o.dirSign,
    horizon: o.book.horizon,
    ...(o.setup ? { setup: o.setup } : {}),
  };
  pushTrade(o.agent, o.dayTrades, {
    time: o.time,
    symbol: o.symbol,
    side: o.dirSign > 0 ? 'BUY' : 'SELL',
    dir: o.dirSign,
    horizon: o.book.horizon,
    qty,
    price,
    pnl: 0,
    retPct: null,
    exitClass: 'entry',
    reason: `Entry: ${o.why}`,
    tech: o.tech,
    stopPrice,
    targetPrice,
    ...(o.setup ? { setup: o.setup } : {}),
    ...(o.newsDriven ? { newsDriven: true as const } : {}),
  });
  return true;
}

/**
 * One bar of position management (stop / target / trail / news exit), shared
 * by the intraday and daily books. Returns true when the position closed.
 * `squareOffEod` is intraday-only: flat by 15:15.
 */
export function checkPositionExits(o: {
  agent: AgentCfg;
  ctx: DayCtx;
  rt: BrainRuntime;
  book: BookState;
  stats: DayStats;
  dayTrades: Trade[];
  league?: LeagueRuntime;
  bar: Bar;
  idx: number;
  squareOffEod: boolean;
}): boolean {
  const pos = o.book.position;
  if (!pos) return false;
  const { bar } = o;
  const tech = techAt(o.ctx, pos.symbol, o.idx);
  const closeArgs = {
    agent: o.agent,
    ctx: o.ctx,
    book: o.book,
    stats: o.stats,
    dayTrades: o.dayTrades,
    league: o.league,
    tech,
    barTs: bar.ts,
  };

  if (o.squareOffEod && minutesOf(bar.ts) >= SESSION_END_MIN) {
    closeBookPosition({ ...closeArgs, exitPrice: bar.o > 0 ? bar.o : bar.c, exitClass: 'eod', reason: '15:15 square-off - intraday only, book flat', time: timeOf(bar.ts) });
    return true;
  }

  if (pos.dir > 0) {
    pos.extreme = Math.max(pos.extreme, bar.h);
    if (!pos.trailing && bar.h >= pos.entryPrice * (1 + TRAIL_ARM_PCT)) pos.trailing = true;
    const trailStop = pos.trailing ? pos.extreme * (1 - TRAIL_GIVEBACK_PCT) : -Infinity;
    if (bar.l <= pos.stopPrice) {
      const exitPrice = bar.o < pos.stopPrice ? bar.o : pos.stopPrice;
      const gap = bar.o < pos.stopPrice ? 'gapped through the stop — filled at the open' : 'bar low pierced the stop';
      closeBookPosition({
        ...closeArgs, exitPrice, exitClass: 'stop-loss',
        reason: `2% hard stop: ${gap} (entry ${inr(pos.entryPrice)}, stop ${inr(pos.stopPrice)}) — loss capped by design`,
        time: timeOf(bar.ts),
      });
      return true;
    }
    if (bar.h >= pos.targetPrice) {
      const exitPrice = bar.o > pos.targetPrice ? bar.o : pos.targetPrice;
      closeBookPosition({
        ...closeArgs, exitPrice, exitClass: 'take-profit',
        reason: `+${(TP_PCT * 100).toFixed(1)}% take-profit at ${inr(pos.targetPrice)} - banking the gain`,
        time: timeOf(bar.ts),
      });
      return true;
    }
    if (pos.trailing && bar.l <= trailStop) {
      const exitPrice = bar.o < trailStop ? bar.o : Math.max(pos.stopPrice, trailStop);
      closeBookPosition({
        ...closeArgs, exitPrice, exitClass: 'trail-stop',
        reason: `Profit ratchet: gave back ${(TRAIL_GIVEBACK_PCT * 100).toFixed(2)}% from the high ${inr(pos.extreme)} - keeping the rest`,
        time: timeOf(bar.ts),
      });
      return true;
    }
  } else {
    pos.extreme = Math.min(pos.extreme, bar.l);
    if (!pos.trailing && bar.l <= pos.entryPrice * (1 - TRAIL_ARM_PCT)) pos.trailing = true;
    const trailStop = pos.trailing ? pos.extreme * (1 + TRAIL_GIVEBACK_PCT) : Infinity;
    if (bar.h >= pos.stopPrice) {
      const exitPrice = bar.o > pos.stopPrice ? bar.o : pos.stopPrice;
      const gap = bar.o > pos.stopPrice ? 'gapped through the stop — filled at the open' : 'bar high pierced the stop';
      closeBookPosition({
        ...closeArgs, exitPrice, exitClass: 'stop-loss',
        reason: `2% hard stop (short): ${gap} (entry ${inr(pos.entryPrice)}, stop ${inr(pos.stopPrice)}) — loss capped by design`,
        time: timeOf(bar.ts),
      });
      return true;
    }
    if (bar.l <= pos.targetPrice) {
      const exitPrice = bar.o < pos.targetPrice ? bar.o : pos.targetPrice;
      closeBookPosition({
        ...closeArgs, exitPrice, exitClass: 'take-profit',
        reason: `-${(TP_PCT * 100).toFixed(1)}% take-profit (short) at ${inr(pos.targetPrice)} - banking the gain`,
        time: timeOf(bar.ts),
      });
      return true;
    }
    if (pos.trailing && bar.h >= trailStop) {
      const exitPrice = bar.o > trailStop ? bar.o : Math.min(pos.stopPrice, trailStop);
      closeBookPosition({
        ...closeArgs, exitPrice, exitClass: 'trail-stop',
        reason: `Profit ratchet (short): gave back ${(TRAIL_GIVEBACK_PCT * 100).toFixed(2)}% from the low ${inr(pos.extreme)} - keeping the rest`,
        time: timeOf(bar.ts),
      });
      return true;
    }
  }

  if (o.agent.family === 'news') {
    const newsNow = freshNews(o.rt.news.get(pos.symbol), bar.ts);
    if (pos.dir > 0 && newsNow.bearish.length > 0) {
      closeBookPosition({
        ...closeArgs, exitPrice: bar.c, exitClass: 'news-exit', newsDriven: true,
        reason: `Bearish headline forced the exit - "${newsNow.bearish[0].title.slice(0, 90)}"`,
        time: timeOf(bar.ts),
      });
      return true;
    }
    if (pos.dir < 0 && newsNow.bullish.length > 0) {
      closeBookPosition({
        ...closeArgs, exitPrice: bar.c, exitClass: 'news-exit', newsDriven: true,
        reason: `Bullish headline forced the cover - "${newsNow.bullish[0].title.slice(0, 90)}"`,
        time: timeOf(bar.ts),
      });
      return true;
    }
  }
  return false;
}

/** Intraday signal for one symbol/dir. Mirrors the long logic for shorts. */
export function evalIntradaySignal(o: {
  agent: AgentCfg;
  ctx: DayCtx;
  rt: BrainRuntime;
  shared: ReplayShared;
  sym: string;
  bars: Bar[];
  i: number;
  dirSign: 1 | -1;
}): { why: string; strength: number; newsDriven: boolean } | null {
  const { agent, ctx, rt, sym, bars, i, dirSign } = o;
  const want: Dir = dirSign > 0 ? 'BUY' : 'SELL';

  if (agent.family === 'ensemble') {
    const methods = ['ma_cross', 'rsi_reversal', 'macd_cross', 'bb_breakout', 'supertrend', 'donchian_breakout', 'stoch_cross'];
    const votes: { id: string; why: string; strength: number; weight: number }[] = [];
    for (const m of methods) {
      if (rt.paused.has(m)) continue;
      const w = rt.weights[m] ?? 1;
      if (w <= 0) continue;
      const s = signalAt(ctx, m, sym, i, undefined, dirSign);
      if (s?.dir === want) votes.push({ id: m, why: s.why, strength: s.strength, weight: w });
    }
    if (!rt.paused.has('vwap_reclaim')) {
      const vw = vwapSignal(bars, i, dirSign);
      const w = rt.weights['vwap_reclaim'] ?? 1;
      if (vw && w > 0) votes.push({ id: 'vwap_reclaim', why: vw.why, strength: vw.strength, weight: w });
    }
    if (votes.length >= 2) {
      const totalW = votes.reduce((a, v) => a + v.weight, 0);
      const totalS = votes.reduce((a, v) => a + v.strength * v.weight, 0);
      const score = totalW > 0 ? totalS / totalW + votes.length * 0.15 : 0;
      return {
        why: `${votes.length} methods agree (${votes.map((v) => `${v.id.replace('_', ' ')} ${v.weight.toFixed(2)}×`).join(', ')}) — ${votes[0].why}`,
        strength: score,
        newsDriven: false,
      };
    }
    return null;
  }

  if (agent.family === 'sector') {
    const verdict = rt.sector.judge(sym, ctx.date);
    if (dirSign > 0) {
      if (!verdict.allowed) return null;
      const s = signalAt(ctx, 'donchian_breakout', sym, i, undefined, 1);
      if (s?.dir !== 'BUY') return null;
      if (!smaAt(ctx, sym, i)) return null;
      return { why: s.why, strength: s.strength + (verdict.quadrant === 'leading' ? 0.6 : 0.3), newsDriven: false };
    }
    if (verdict.quadrant !== 'lagging' && verdict.quadrant !== 'weakening') return null;
    const s = signalAt(ctx, 'donchian_breakout', sym, i, undefined, -1);
    if (s?.dir !== 'SELL') return null;
    if (smaAt(ctx, sym, i)) return null;
    return { why: s.why, strength: s.strength + 0.3, newsDriven: false };
  }

  if (agent.family === 'news') {
    const s =
      signalAt(ctx, 'ma_cross', sym, i, undefined, dirSign) ??
      signalAt(ctx, 'macd_cross', sym, i, undefined, dirSign);
    if (!s || s.dir !== want) return null;
    const newsNow = freshNews(rt.news.get(sym), bars[i].ts);
    if (dirSign > 0) {
      if (newsNow.bearish.length > 0) return null;
      if (!smaAt(ctx, sym, i)) return null;
      return { why: s.why, strength: s.strength + (newsNow.bullish.length > 0 ? 0.5 : 0), newsDriven: newsNow.bullish.length > 0 };
    }
    if (newsNow.bullish.length > 0) return null;
    if (smaAt(ctx, sym, i)) return null;
    return { why: s.why, strength: s.strength + (newsNow.bearish.length > 0 ? 0.5 : 0), newsDriven: newsNow.bearish.length > 0 };
  }

  if (agent.family === 'pattern') {
    return null; // handled by the pattern branch in stepIntraday (needs funnel stats)
  }

  if (agent.strategy === 'vwap_reclaim') {
    const s = vwapSignal(bars, i, dirSign);
    if (!s || s.dir !== want) return null;
    if (!volAt(ctx, sym, i)) return null;
    return { why: s.why, strength: s.strength, newsDriven: false };
  }

  const s = signalAt(ctx, agent.strategy, sym, i, agent.params, dirSign);
  if (!s || s.dir !== want) return null;
  if (agent.family === 'trend' || agent.family === 'breakout') {
    const above = smaAt(ctx, sym, i);
    if (dirSign > 0 ? !above : above) return null;
    if (!volAt(ctx, sym, i)) return null;
  }
  return { why: s.why, strength: s.strength, newsDriven: false };
}

export function stepIntraday(
  agent: AgentCfg,
  ctx: DayCtx,
  shared: ReplayShared,
  book: BookState,
  opts: StepOpts,
  dayTrades: Trade[],
): DayStats {
  const stats = newDayStats();
  const { rt } = shared;
  const maxBars = Math.max(...[...ctx.today.values()].map((b) => b.length), 0);
  const entryCutoff = agent.entryCutoffMin ?? ENTRY_CUTOFF_MIN;
  const sessionLive = opts.keepOpen && ctx.date === dayOf(Date.now()) && minutesOf(Date.now()) < SESSION_END_MIN;

  for (let i = 0; i < maxBars; i++) {
    if (book.position) {
      const symBars = ctx.today.get(book.position.symbol);
      const bar = symBars?.[i];
      if (!bar) continue;
      checkPositionExits({
        agent, ctx, rt, book, stats, dayTrades, league: opts.league, bar, idx: i, squareOffEod: true,
      });
      continue;
    }

    if (!opts.allowEntries) continue;
    if (stats.realized <= -CAPITAL_PER_AGENT * DAILY_STOP_PCT) continue;

    let best: {
      symbol: string; bar: Bar; dirSign: 1 | -1; why: string; tech: string; score: number; newsDriven: boolean; setup: SetupFeatures;
    } | null = null;

    for (const [sym, bars] of ctx.today) {
      if (i >= bars.length || i === bars.length - 1) continue;
      const bar = bars[i];
      if (minutesOf(bar.ts) >= entryCutoff) continue;
      if (opts.avoidSymbols?.has(sym)) continue;
      if ((opts.leagueUses?.get(sym) ?? 0) >= MAX_LEAGUE_NAMESAKE) continue;
      if ((opts.league?.symbolLosses.get(sym) ?? 0) >= SYMBOL_LOSS_LIMIT) continue;
      if (opts.league?.agentSymbolLoss.has(`${agent.id}|${sym}`)) continue;
      if (bar.ts < (opts.league?.cooldownUntil.get(agent.id) ?? 0)) continue;
      if ((ctx.series.get(sym)?.length ?? 0) + i + 1 < 30) continue;

      const drift = driftAt(ctx, sym, i);
      const r = rsiAt(ctx, sym, i);
      const regime = niftyDriftAt(rt, bar.ts);
      const longGateOk =
        drift >= (agent.family === 'reversal' ? -1 : DRIFT_FLOOR_PCT) &&
        (Number.isNaN(r) || r <= RSI_CHASE_CEIL) &&
        !(regime != null && regime < -0.3);
      const shortGateOk =
        drift <= (agent.family === 'reversal' ? 1 : 0.5) &&
        (Number.isNaN(r) || r >= 30) &&
        !(regime != null && regime > 0.3);
      if (!longGateOk && !shortGateOk) continue;

      for (const dirSign of [1, -1] as const) {
        if (dirSign > 0 ? !longGateOk : !shortGateOk) continue;

        let cand: { why: string; strength: number; newsDriven: boolean } | null = null;
        if (agent.family === 'pattern') {
          const rowsAll = patternMatchesFor(shared.patterns ?? new Map(), sym, agent.patternGroup);
          const rows = rowsAll.filter((m) => (dirSign > 0 ? m.direction === 'bullish' : m.direction === 'bearish'));
          if (!rows.length) continue;
          opts.patternStats?.feed.add(sym);
          const row = rows[0];
          if (agent.patternGroup === 'any' && rows.length < 2 && row.confidence < 75) continue;
          if (minutesOf(bar.ts) >= 13 * 60) continue;
          const prevClose = i > 0 ? bars[i - 1].c : null;
          const bandOk = dirSign > 0 ? patternBandOk(prevClose, bar.c, row.trigger) : patternBandOkShort(prevClose, bar.c, row.trigger);
          if (!bandOk) continue;
          opts.patternStats?.band.add(sym);
          if (agent.patternGroup !== 'reversal') {
            const above = smaAt(ctx, sym, i);
            if (dirSign > 0 ? !above : above) continue;
          }
          cand = {
            why: `${row.pattern} ${row.confidence}% — ${row.note} · trigger ${inr(row.trigger)}`,
            strength: row.confidence / 100 + (agent.patternGroup === 'any' ? 0.2 : 0),
            newsDriven: false,
          };
          if (opts.patternStats) opts.patternStats.signals += 1;
        } else {
          cand = evalIntradaySignal({ agent, ctx, rt, shared, sym, bars, i, dirSign });
        }
        if (!cand) continue;

        const estPrice = bar.c * (1 + dirSign * SLIPPAGE);
        if (estPrice > CAPITAL_PER_AGENT * ENTRY_BUDGET) continue;
        const base = setupBaseAt(ctx, rt, sym, i);
        const feats = setupFeatures(base, cand.strength, cand.newsDriven, dirSign, 'intraday');
        const edge = learnedEdge(rt, feats, agent.id);
        if (edge.skip) continue;
        const score = cand.strength * edge.multiplier;
        if (!best || score > best.score) {
          best = { symbol: sym, bar, dirSign, why: cand.why, tech: techAt(ctx, sym, i), score, newsDriven: cand.newsDriven, setup: feats };
        }
      }
    }

    if (best) {
      openBookPosition({
        agent, book, dayTrades,
        symbol: best.symbol, dirSign: best.dirSign, priceRef: best.bar.c,
        why: best.why, tech: best.tech, time: timeOf(best.bar.ts),
        setup: best.setup, newsDriven: best.newsDriven, leagueUses: opts.leagueUses,
      });
    }
  }

  if (book.position && !sessionLive) {
    const pos = book.position;
    const bars = (ctx.today.get(pos.symbol) ?? []).filter((b) => minutesOf(b.ts) < SESSION_END_MIN);
    const last = bars[bars.length - 1];
    const exitPrice = last ? last.c : pos.entryPrice;
    const lastIdx = Math.max(0, (ctx.today.get(pos.symbol)?.length ?? 1) - 1);
    closeBookPosition({
      agent, ctx, book, stats, dayTrades, league: opts.league,
      exitPrice, exitClass: 'eod',
      reason: '15:15 square-off (finalise) - no overnight risk',
      time: last ? timeOf(last.ts) : '15:15', tech: techAt(ctx, pos.symbol, lastIdx), barTs: last?.ts,
    });
  }
  return stats;
}

// ---- daily (swing / trend) books ----------------------------------------------

export type DailySpec =
  | { kind: 'single'; method: string; params?: Record<string, number> }
  | { kind: 'ensemble' }
  | { kind: 'sector'; method: string; params?: Record<string, number> }
  | { kind: 'news'; params?: Record<string, number> }
  | { kind: 'pattern' };

export function dailySpec(agent: AgentCfg, horizon: Horizon): DailySpec | null {
  if (agent.family === 'pattern') return horizon === 'swing' ? { kind: 'pattern' } : null;
  if (agent.family === 'ensemble') return { kind: 'ensemble' };
  if (agent.family === 'sector') {
    return { kind: 'sector', method: 'donchian_breakout', params: { period: horizon === 'swing' ? 20 : 55 } };
  }
  if (agent.family === 'news') {
    return { kind: 'news', params: horizon === 'swing' ? { fast: 7, slow: 18 } : { fast: 50, slow: 200 } };
  }
  const swing: Record<string, { method: string; params?: Record<string, number> }> = {
    'agent-01': { method: 'ma_cross', params: { fast: 7, slow: 18 } },
    'agent-02': { method: 'rsi_reversal', params: { period: 14, oversold: 30, buyMax: 45 } },
    'agent-03': { method: 'macd_cross', params: { fast: 5, slow: 13, signal: 4 } },
    'agent-04': { method: 'bb_breakout', params: { period: 14, mult: 2 } },
    'agent-05': { method: 'ma_cross', params: { fast: 7, slow: 18 } },
    'agent-06': { method: 'donchian_breakout', params: { period: 20 } },
    'agent-07': { method: 'stoch_cross', params: { kPeriod: 14, dPeriod: 3, oversoldMax: 35 } },
  };
  const trend: Record<string, { method: string; params?: Record<string, number> }> = {
    'agent-01': { method: 'ma_cross', params: { fast: 50, slow: 200 } },
    'agent-02': { method: 'rsi_reversal', params: { period: 14, oversold: 30, buyMax: 45 } },
    'agent-03': { method: 'macd_cross', params: { fast: 12, slow: 26, signal: 9 } },
    'agent-04': { method: 'bb_breakout', params: { period: 20, mult: 2 } },
    'agent-05': { method: 'ma_cross', params: { fast: 50, slow: 200 } },
    'agent-06': { method: 'donchian_breakout', params: { period: 55 } },
    'agent-07': { method: 'supertrend', params: { period: 10, mult: 3 } },
  };
  const table = horizon === 'swing' ? swing : trend;
  const hit = table[agent.id] ?? { method: agent.strategy, params: agent.params };
  return { kind: 'single', method: hit.method, params: hit.params };
}

export function dailyUpTo(shared: ReplayShared, sym: string, date: string): Bar[] {
  const key = `${sym}|${date}`;
  const hit = shared.dailyCache.get(key);
  if (hit) return hit;
  const slice = (shared.dailySeries.get(sym) ?? []).filter((b) => dayOf(b.ts) <= date);
  shared.dailyCache.set(key, slice);
  return slice;
}

export function evalDailySignal(o: {
  agent: AgentCfg;
  horizon: Horizon;
  dirSign: 1 | -1;
  sym: string;
  slice: Bar[];
  ctx: DayCtx;
  rt: BrainRuntime;
  shared: ReplayShared;
  lastTs: number;
}): { why: string; strength: number; newsDriven: boolean } | null {
  const { agent, horizon, dirSign, sym, slice, ctx, rt, shared } = o;
  const spec = dailySpec(agent, horizon);
  if (!spec || slice.length < 30) return null;
  const want: Dir = dirSign > 0 ? 'BUY' : 'SELL';
  const above = aboveSma20(slice);

  if (spec.kind === 'single') {
    const s = signalForDir(spec.method, slice, spec.params, dirSign);
    if (!s || s.dir !== want) return null;
    if (dirSign > 0 ? !above : above) return null;
    return { why: s.why, strength: s.strength, newsDriven: false };
  }

  if (spec.kind === 'ensemble') {
    const votesDef: [string, Record<string, number>][] =
      horizon === 'swing'
        ? [
            ['ma_cross', { fast: 7, slow: 18 }],
            ['rsi_reversal', {}],
            ['macd_cross', { fast: 5, slow: 13, signal: 4 }],
            ['bb_breakout', { period: 14, mult: 2 }],
            ['supertrend', { period: 7, mult: 2 }],
            ['donchian_breakout', { period: 20 }],
            ['stoch_cross', {}],
          ]
        : [
            ['ma_cross', { fast: 50, slow: 200 }],
            ['macd_cross', { fast: 12, slow: 26, signal: 9 }],
            ['donchian_breakout', { period: 55 }],
            ['supertrend', { period: 10, mult: 3 }],
            ['bb_breakout', { period: 20, mult: 2 }],
            ['rsi_reversal', {}],
          ];
    const votes: { id: string; why: string; strength: number; weight: number }[] = [];
    for (const [m, p] of votesDef) {
      if (rt.paused.has(m)) continue;
      const w = rt.weights[m] ?? 1;
      if (w <= 0) continue;
      const s = signalForDir(m, slice, p, dirSign);
      if (s?.dir === want) votes.push({ id: m, why: s.why, strength: s.strength, weight: w });
    }
    if (votes.length < 2) return null;
    const totalW = votes.reduce((a, v) => a + v.weight, 0);
    const totalS = votes.reduce((a, v) => a + v.strength * v.weight, 0);
    const score = totalW > 0 ? totalS / totalW + votes.length * 0.15 : 0;
    return {
      why: `${votes.length} daily methods agree (${votes.map((v) => `${v.id.replace('_', ' ')} ${v.weight.toFixed(2)}×`).join(', ')}) — ${votes[0].why}`,
      strength: score,
      newsDriven: false,
    };
  }

  if (spec.kind === 'sector') {
    const verdict = rt.sector.judge(sym, ctx.date);
    if (dirSign > 0) {
      if (!verdict.allowed || !above) return null;
    } else {
      if (verdict.quadrant !== 'lagging' && verdict.quadrant !== 'weakening') return null;
      if (above) return null;
    }
    const s = signalForDir(spec.method, slice, spec.params, dirSign);
    if (!s || s.dir !== want) return null;
    return { why: s.why, strength: s.strength + 0.3, newsDriven: false };
  }

  if (spec.kind === 'news') {
    const s =
      signalForDir('ma_cross', slice, spec.params, dirSign) ??
      signalForDir('macd_cross', slice, {}, dirSign);
    if (!s || s.dir !== want) return null;
    if (dirSign > 0 ? !above : above) return null;
    const newsNow = freshNews(rt.news.get(sym), o.lastTs);
    if (dirSign > 0) {
      if (newsNow.bearish.length > 0) return null;
      return { why: s.why, strength: s.strength + (newsNow.bullish.length > 0 ? 0.5 : 0), newsDriven: newsNow.bullish.length > 0 };
    }
    if (newsNow.bullish.length > 0) return null;
    return { why: s.why, strength: s.strength + (newsNow.bearish.length > 0 ? 0.5 : 0), newsDriven: newsNow.bearish.length > 0 };
  }

  // pattern book: the daily feed match itself is the signal
  const rowsAll = patternMatchesFor(shared.patterns ?? new Map(), sym, agent.patternGroup);
  const rows = rowsAll.filter((m) => (dirSign > 0 ? m.direction === 'bullish' : m.direction === 'bearish'));
  if (!rows.length) return null;
  const row = rows[0];
  if (agent.patternGroup === 'any' && rows.length < 2 && row.confidence < 75) return null;
  const prevClose = slice.length > 1 ? slice[slice.length - 2].c : null;
  const close = slice[slice.length - 1].c;
  const bandOk = dirSign > 0 ? patternBandOk(prevClose, close, row.trigger) : patternBandOkShort(prevClose, close, row.trigger);
  if (!bandOk) return null;
  if (agent.patternGroup !== 'reversal' && (dirSign > 0 ? !above : above)) return null;
  return {
    why: `${row.pattern} ${row.confidence}% — ${row.note} · trigger ${inr(row.trigger)}`,
    strength: row.confidence / 100 + (agent.patternGroup === 'any' ? 0.2 : 0),
    newsDriven: false,
  };
}

export function dailySetupBase(slice: Bar[], rt: BrainRuntime, lastTs: number): SetupBase {
  const closes = slice.map((b) => b.c);
  const hist = macd(closes, 12, 26, 9).map((m) => m.histogram);
  const vols = slice.slice(-11, -1).map((b) => b.v);
  const avgVol = vols.length ? vols.reduce((a, v) => a + v, 0) / vols.length : 0;
  const last = slice[slice.length - 1];
  return {
    rsi: rsiNow(slice),
    macdHist: hist[hist.length - 1] ?? 0,
    aboveSma: aboveSma20(slice),
    vwap: vwapAt(slice, slice.length - 1),
    close: last?.c ?? 0,
    volRatio: avgVol > 0 && last ? last.v / avgVol : 1,
    regime: niftyDriftAt(rt, lastTs),
    minutes: minutesOf(lastTs),
  };
}

export function stepDailyBook(
  agent: AgentCfg,
  horizon: Horizon,
  ctx: DayCtx,
  shared: ReplayShared,
  book: BookState,
  opts: StepOpts,
  dayTrades: Trade[],
): DayStats {
  const stats = newDayStats();
  const { rt } = shared;

  // Manage a carried position over today's bars (no 15:15 square-off).
  if (book.position) {
    const symBars = ctx.today.get(book.position.symbol) ?? [];
    for (let idx = 0; idx < symBars.length; idx++) {
      if (!book.position) break;
      checkPositionExits({
        agent, ctx, rt, book, stats, dayTrades, league: opts.league,
        bar: symBars[idx], idx, squareOffEod: false,
      });
    }
  }

  if (!opts.allowEntries || book.position) return stats;
  if (stats.realized <= -CAPITAL_PER_AGENT * DAILY_STOP_PCT) return stats;
  const spec = dailySpec(agent, horizon);
  if (!spec) return stats;

  let best: {
    symbol: string; bar: Bar; dirSign: 1 | -1; why: string; tech: string; score: number; newsDriven: boolean; setup: SetupFeatures;
  } | null = null;

  for (const [sym, bars5m] of ctx.today) {
    if (!bars5m.length) continue;
    if (opts.avoidSymbols?.has(sym)) continue;
    if ((opts.leagueUses?.get(sym) ?? 0) >= MAX_LEAGUE_NAMESAKE) continue;
    if ((opts.league?.symbolLosses.get(sym) ?? 0) >= SYMBOL_LOSS_LIMIT) continue;
    if (opts.league?.agentSymbolLoss.has(`${agent.id}|${sym}`)) continue;
    const lastBar = bars5m[bars5m.length - 1];
    if (lastBar.ts < (opts.league?.cooldownUntil.get(agent.id) ?? 0)) continue;

    const slice = dailyUpTo(shared, sym, ctx.date);
    if (slice.length < 30) continue;
    const lastDaily = slice[slice.length - 1];
    const driftD = lastDaily.o > 0 ? ((lastDaily.c / lastDaily.o) - 1) * 100 : 0;
    const rsiD = rsiNow(slice);
    const regime = niftyDriftAt(rt, lastBar.ts);
    const longGateOk =
      driftD >= (agent.family === 'reversal' ? -1 : DRIFT_FLOOR_PCT) &&
      (Number.isNaN(rsiD) || rsiD <= RSI_CHASE_CEIL) &&
      !(regime != null && regime < -0.3);
    const shortGateOk =
      driftD <= (agent.family === 'reversal' ? 1 : 0.5) &&
      (Number.isNaN(rsiD) || rsiD >= 30) &&
      !(regime != null && regime > 0.3);
    if (!longGateOk && !shortGateOk) continue;

    for (const dirSign of [1, -1] as const) {
      if (dirSign > 0 ? !longGateOk : !shortGateOk) continue;
      const cand = evalDailySignal({ agent, horizon, dirSign, sym, slice, ctx, rt, shared, lastTs: lastBar.ts });
      if (process.env.PAPER_DEBUG_BOOKS === '1') {
        console.log(`  [dbg] ${agent.id} ${horizon} ${sym} dir=${dirSign} slice=${slice.length} drift=${driftD.toFixed(2)} rsi=${rsiD.toFixed(1)} regime=${regime} cand=${cand ? 'Y' : 'N'}`);
      }
      if (!cand) continue;
      const estPrice = lastBar.c * (1 + dirSign * SLIPPAGE);
      if (estPrice > CAPITAL_PER_AGENT * ENTRY_BUDGET) continue;
      const feats = setupFeatures(dailySetupBase(slice, rt, lastBar.ts), cand.strength, cand.newsDriven, dirSign, horizon);
      const edge = learnedEdge(rt, feats, agent.id);
      if (process.env.PAPER_DEBUG_BOOKS === '1') {
        console.log(`  [dbg] ${agent.id} ${horizon} ${sym} dir=${dirSign} edgeSkip=${edge.skip} mult=${edge.multiplier.toFixed(2)} cash=${book.cash.toFixed(0)} est=${estPrice.toFixed(0)}`);
      }
      if (edge.skip) continue;
      const score = cand.strength * edge.multiplier;
      if (!best || score > best.score) {
        best = {
          symbol: sym, bar: lastBar, dirSign, why: cand.why,
          tech: techAt(ctx, sym, bars5m.length - 1), score, newsDriven: cand.newsDriven, setup: feats,
        };
      }
    }
  }

  if (best) {
    openBookPosition({
      agent, book, dayTrades,
      symbol: best.symbol, dirSign: best.dirSign, priceRef: best.bar.c,
      why: best.why, tech: best.tech, time: timeOf(best.bar.ts),
      setup: best.setup, newsDriven: best.newsDriven, leagueUses: opts.leagueUses,
    });
  }
  return stats;
}

// ---- day snapshot ---------------------------------------------------------------

export function stepAgentDay(
  agent: AgentCfg,
  books: AgentBooks,
  ctx: DayCtx,
  shared: ReplayShared,
  opts: StepOpts & { note?: string; patternStats?: StepOpts['patternStats'] },
): AgentDay {
  const dayTrades: Trade[] = [];
  const statsByBook: Record<Horizon, DayStats> = {
    intraday: newDayStats(),
    swing: newDayStats(),
    trend: newDayStats(),
  };

  statsByBook.intraday = stepIntraday(agent, ctx, shared, books.intraday, opts, dayTrades);
  statsByBook.swing = stepDailyBook(agent, 'swing', ctx, shared, books.swing, opts, dayTrades);
  statsByBook.trend = stepDailyBook(agent, 'trend', ctx, shared, books.trend, opts, dayTrades);

  const lastOf = (sym: string): number | undefined => {
    const bars = ctx.today.get(sym);
    return bars?.length ? bars[bars.length - 1].c : undefined;
  };

  const bookSnaps: BookSnapshot[] = [];
  const openByHorizon: Record<Horizon, OpenPosition[]> = { intraday: [], swing: [], trend: [] };

  const buildOpen = (horizon: Horizon, book: BookState, ctx: DayCtx): OpenPosition | null => {
    const pos = book.position;
    if (!pos) return null;
    const bars = ctx.today.get(pos.symbol) ?? [];
    const last = bars[bars.length - 1];
    const lastPrice = last?.c ?? pos.entryPrice;
    const firstOpen = bars[0]?.o ?? pos.entryPrice;
    const unrealized =
      pos.dir > 0
        ? pos.qty * lastPrice * (1 - SLIPPAGE) - pos.qty * pos.entryPrice
        : pos.qty * pos.entryPrice - pos.qty * lastPrice * (1 + SLIPPAGE);
    return {
      symbol: pos.symbol,
      qty: pos.qty,
      entryPrice: r2(pos.entryPrice),
      lastPrice: r2(lastPrice),
      unrealized: r2(unrealized),
      entryTime: pos.entryTime,
      entryReason: pos.entryReason,
      lastTs: last?.ts ?? null,
      dayChange: r2(lastPrice - firstOpen),
      dayChangePct: r2(firstOpen > 0 ? ((lastPrice / firstOpen) - 1) * 100 : 0),
      dayVolume: bars.reduce((s, b) => s + b.v, 0),
      dir: pos.dir,
      horizon,
    };
  };

  type Bucket = {
    equity: number;
    cash: number;
    allocated: number;
    realized: number;
    dayPnl: number;
    wins: number;
    losses: number;
    biggestWin: number;
    biggestLoss: number;
  };
  const emptyBucket = (): Bucket => ({
    equity: 0,
    cash: 0,
    allocated: 0,
    realized: 0,
    dayPnl: 0,
    wins: 0,
    losses: 0,
    biggestWin: 0,
    biggestLoss: 0,
  });
  const intraday = emptyBucket();
  const longTerm = emptyBucket();

  for (const horizon of ['intraday', 'swing', 'trend'] as Horizon[]) {
    const book = books[horizon];
    const eq = bookEquity(book, lastOf);
    const bookDayPnl = eq - book.prevEquity;
    book.prevEquity = eq;
    const st = statsByBook[horizon];
    const bucket = horizon === 'intraday' ? intraday : longTerm;
    bucket.equity += eq;
    bucket.cash += book.cash;
    bucket.allocated += book.allocated;
    bucket.realized += book.realized;
    bucket.dayPnl += bookDayPnl;
    bucket.wins += st.wins;
    bucket.losses += st.losses;
    bucket.biggestWin = Math.max(bucket.biggestWin, st.biggestWin);
    bucket.biggestLoss = Math.min(bucket.biggestLoss, st.biggestLoss);
    if (book.allocated > 0) {
      bookSnaps.push({
        horizon,
        allocated: r2(book.allocated),
        cash: r2(book.cash),
        equity: r2(eq),
        realizedPnl: r2(book.realized),
        dayPnl: r2(bookDayPnl),
        wins: st.wins,
        losses: st.losses,
        roundTrips: st.wins + st.losses,
      });
    }
    const opened = buildOpen(horizon, book, ctx);
    if (opened) openByHorizon[horizon].push(opened);
  }

  const sortTrades = (rows: Trade[]): Trade[] =>
    rows.sort((a, b) => (b.time < a.time ? -1 : b.time > a.time ? 1 : a.side === b.side ? 0 : a.side === 'SELL' ? -1 : 1));
  const intradayTrades = sortTrades(dayTrades.filter((t) => t.horizon === 'intraday'));
  const longTermTrades = sortTrades(dayTrades.filter((t) => t.horizon !== 'intraday'));
  const intradayOpen = openByHorizon.intraday;
  const longTermOpen = [...openByHorizon.swing, ...openByHorizon.trend];

  const intradayRoundTrips = intraday.wins + intraday.losses;
  const longTermRoundTrips = longTerm.wins + longTerm.losses;
  return {
    id: agent.id,
    num: agent.num,
    name: agent.name,
    strategy: agent.strategy,
    family: agent.family,
    tagline: agent.tagline,
    logic: agent.logic,
    rules: agent.rules,
    ...(agent.params ? { params: agent.params } : {}),
    startCapital: CAPITAL_PER_AGENT,
    cash: r2(intraday.cash),
    equity: r2(intraday.equity),
    realizedPnl: r2(intraday.realized),
    dayPnl: r2(intraday.dayPnl),
    dayPnlPct: r2((intraday.dayPnl / Math.max(intraday.allocated, 1)) * 100),
    wins: intraday.wins,
    losses: intraday.losses,
    roundTrips: intradayRoundTrips,
    winRate: intradayRoundTrips > 0 ? Math.round((intraday.wins / intradayRoundTrips) * 100) : null,
    biggestWin: r2(intraday.biggestWin),
    biggestLoss: r2(intraday.biggestLoss),
    stopLossPct: SL_PCT,
    maxLossCap: r2(CAPITAL_PER_AGENT * SL_PCT),
    trades: intradayTrades,
    ...(opts.note ? { riskNote: opts.note } : {}),
    books: bookSnaps,
    longTerm: {
      dayPnl: r2(longTerm.dayPnl),
      dayPnlPct: r2((longTerm.dayPnl / Math.max(longTerm.allocated, 1)) * 100),
      cash: r2(longTerm.cash),
      equity: r2(longTerm.equity),
      allocated: r2(longTerm.allocated),
      realizedPnl: r2(longTerm.realized),
      wins: longTerm.wins,
      losses: longTerm.losses,
      roundTrips: longTermRoundTrips,
      winRate: longTermRoundTrips > 0 ? Math.round((longTerm.wins / longTermRoundTrips) * 100) : null,
      biggestWin: r2(longTerm.biggestWin),
      biggestLoss: r2(longTerm.biggestLoss),
      trades: longTermTrades,
      open: longTermOpen,
    },
    ...(agent.family === 'pattern' && opts.patternStats
      ? { patternStats: { feedSymbols: opts.patternStats.feed.size, bandSymbols: opts.patternStats.band.size, signals: opts.patternStats.signals } }
      : {}),
    open: intradayOpen,
  };
}

/** Seed books for a live run from the previous published day, if it has them. */
export function seedBooks(agent: AgentCfg, prevDayAgent: AgentDay | undefined): AgentBooks {
  const books = freshBooks(agent);
  if (!prevDayAgent) return books;
  for (const horizon of ['intraday', 'swing', 'trend'] as Horizon[]) {
    const prevBook = prevDayAgent.books?.find((b) => b.horizon === horizon);
    const book = books[horizon];
    if (prevBook) {
      book.cash = prevBook.cash;
      book.realized = prevBook.realizedPnl;
      // The intraday book was marked live yesterday but squares off nightly;
      // anchor its equity to cash so today's delta stays clean.
      book.prevEquity = horizon === 'intraday' ? prevBook.cash : prevBook.equity;
    }
    if (horizon === 'intraday') continue;
    const storedOpen = prevDayAgent.longTerm?.open ?? prevDayAgent.open;
    const prevOpen = storedOpen.find((o) => o.horizon === horizon);
    if (prevOpen) {
      const dirSign = prevOpen.dir ?? 1;
      book.position = {
        symbol: prevOpen.symbol,
        qty: prevOpen.qty,
        entryPrice: prevOpen.entryPrice,
        entryTime: prevOpen.entryTime,
        entryReason: prevOpen.entryReason,
        extreme: prevOpen.entryPrice,
        trailing: false,
        stopPrice: dirSign > 0 ? prevOpen.entryPrice * (1 - SL_PCT) : prevOpen.entryPrice * (1 + SL_PCT),
        targetPrice: dirSign > 0 ? prevOpen.entryPrice * (1 + TP_PCT) : prevOpen.entryPrice * (1 - TP_PCT),
        dir: dirSign,
        horizon,
      };
    }
  }
  return books;
}

/** Intraday-only day P&L for an archived agent (handles pre-split sessions). */
export function intradayAgentPnl(agent: Pick<AgentDay, 'dayPnl' | 'longTerm' | 'books'>): number {
  if (agent.longTerm) return agent.dayPnl;
  const book = agent.books?.find((b) => b.horizon === 'intraday');
  return book ? book.dayPnl : agent.dayPnl;
}

export function intradayAgentRecord(
  agent: Pick<AgentDay, 'wins' | 'losses' | 'roundTrips' | 'longTerm' | 'books'>,
): { wins: number; losses: number; roundTrips: number } {
  if (agent.longTerm) return { wins: agent.wins, losses: agent.losses, roundTrips: agent.roundTrips };
  const book = agent.books?.find((b) => b.horizon === 'intraday');
  if (!book) return { wins: agent.wins, losses: agent.losses, roundTrips: agent.roundTrips };
  return {
    wins: book.wins,
    losses: book.losses,
    roundTrips: book.roundTrips ?? book.wins + book.losses,
  };
}

export function dayIntradayTotal(day: Pick<DayFile, 'agents' | 'totalPnl'>): number {
  const split = day.agents.some((a) => Boolean(a.longTerm) || Boolean(a.books?.length));
  return split ? r2(day.agents.reduce((s, a) => s + intradayAgentPnl(a), 0)) : day.totalPnl;
}

// ---- aggregate + brain ------------------------------------------------------

export function leaderboard(days: DayFile[]): Store['leaderboard'] {
  const byAgent = new Map<string, Store['leaderboard'][number]>();
  const chrono = [...days].sort((a, b) => (a.date < b.date ? -1 : 1));
  for (const day of chrono) {
    for (const a of day.agents) {
      const cur = byAgent.get(a.id) ?? {
        id: a.id,
        num: a.num,
        name: a.name,
        strategy: a.strategy,
        family: a.family,
        totalPnl: 0,
        totalRetPct: 0,
        dayWins: 0,
        dayLosses: 0,
        trades: 0,
        wins: 0,
        losses: 0,
        winRate: null,
        bestDay: 0,
        worstDay: 0,
        stoppedOut: 0,
        avgPnl: 0,
        spark: [],
      };
      const pnl = intradayAgentPnl(a);
      const rec = intradayAgentRecord(a);
      cur.totalPnl = r2(cur.totalPnl + pnl);
      const capitalBase = chrono.length * allocFor(a, 'intraday');
      cur.totalRetPct = r2((cur.totalPnl / Math.max(capitalBase, 1)) * 100);
      if (pnl > 0) cur.dayWins += 1;
      else if (pnl < 0) cur.dayLosses += 1;
      cur.trades += rec.roundTrips;
      cur.wins += rec.wins;
      cur.losses += rec.losses;
      cur.stoppedOut += a.trades.filter(
        (t) => (t.horizon ?? 'intraday') === 'intraday' && t.exitClass === 'stop-loss',
      ).length;
      cur.bestDay = Math.max(cur.bestDay, pnl);
      cur.worstDay = Math.min(cur.worstDay, pnl);
      cur.spark.push(pnl);
      cur.winRate = cur.trades > 0 ? Math.round((cur.wins / cur.trades) * 100) : null;
      cur.avgPnl = cur.trades > 0 ? r2(cur.totalPnl / cur.trades) : 0;
      byAgent.set(a.id, cur);
    }
  }
  return [...byAgent.values()].sort((a, b) => b.totalPnl - a.totalPnl);
}

export function buildBrain(days: DayFile[], board: Store['leaderboard']): Store['brain'] {
  const window = days.slice(0, 10);
  const agents: Record<string, AgentBrain> = {};
  const lessons: string[] = [];

  // Loss-averse scoring, same spirit as the single-book brain: positive
  // expectancy earns trust, sustained bleeding is starved.
  for (const row of board) {
    const n = row.trades;
    const expectancy = n > 0 ? row.totalPnl / n : 0;
    const winRate = row.winRate;
    let weight = 1;
    let status: 'active' | 'benched' = 'active';
    let reason = 'no round trips yet — neutral weight';
    if (n >= 3) {
      if (expectancy < -20) {
        weight = 0;
        status = 'benched';
        reason = `benched: ${inr(expectancy)} per round trip over ${n} trips — refusing repeat losses`;
      } else {
        weight = Math.max(0.2, Math.min(2, 1 + expectancy / 120));
        reason = `${row.wins}W/${row.losses}L (${winRate ?? 0}% win, ${expectancy >= 0 ? '+' : ''}${inr(expectancy)}/trade) — ${expectancy > 20 ? 'earning a bigger bucket' : expectancy >= 0 ? 'holding its bucket' : 'on thin ice'}`;
      }
    }
    const confidence = Math.max(0, Math.min(100, Math.round((weight / 2) * 100)));
    agents[row.id] = { weight: r2(weight), status, confidence, reason, n, winRate, expectancy: r2(expectancy) };
  }

  const best = board[0];
  const worst = [...board].sort((a, b) => a.totalPnl - b.totalPnl)[0];
  if (best) lessons.push(`Top agent over ${window.length} sessions: ${best.name} (Agent ${best.num}) at ${inr(best.totalPnl)} (${best.totalRetPct >= 0 ? '+' : ''}${best.totalRetPct.toFixed(2)}%).`);
  if (worst && worst.id !== best?.id) lessons.push(`Weakest agent: ${worst.name} (Agent ${worst.num}) at ${inr(worst.totalPnl)}. The brain cuts its trust weight, not its stop.`);
  const stops = board.reduce((a, b) => a + b.stoppedOut, 0);
  if (stops > 0) lessons.push(`${stops} stop-loss exits across the league — every one was capped at 2% of that agent's ₹${CAPITAL_PER_AGENT.toLocaleString('en-IN')} (₹${Math.round(CAPITAL_PER_AGENT * SL_PCT)}).`);
  const ensemble = agents['agent-10'];
  if (ensemble && ensemble.n > 0) lessons.push(`Bot Brain Ensemble: ${ensemble.n} round trips, ${ensemble.winRate ?? 0}% accuracy, ${inr(ensemble.expectancy)} expectancy per trade. Its votes use the same weights as the single-book brain.`);
  const consistent = board.filter((b) => b.dayWins > b.dayLosses && b.trades >= 3).map((b) => b.name);
  if (consistent.length) lessons.push(`Consistent across sessions: ${consistent.join(', ')}. These are the agents to keep in the league.`);
  if (!lessons.length) lessons.push('The league is warming up — lessons appear after the first round trips.');

  const totals = board.reduce(
    (a, b) => ({ pnl: r2(a.pnl + b.totalPnl), trades: a.trades + b.trades, wins: a.wins + b.wins, losses: a.losses + b.losses }),
    { pnl: 0, trades: 0, wins: 0, losses: 0 },
  );
  return {
    updatedAt: new Date().toISOString(),
    windowDays: window.length,
    agents,
    lessons,
    totals: { ...totals, winRate: totals.trades > 0 ? Math.round((totals.wins / totals.trades) * 100) : null },
  };
}


// ---- persistent learning log ------------------------------------------------
export function freshBrainLog(): BrainLog {
  return {
    version: 1,
    updatedAt: new Date().toISOString(),
    runs: 0,
    lessons: [],
    agents: {},
    champions: {},
    challengers: [],
    mistakes: [],
    trips: [],
    featureEdges: [],
    agentEdges: {},
    entryCutoff: {},
    symbolAvoid: {},
    metrics: [],
    research: [],
    repeatBaseline: null,
  };
}


export function parseBrainLog(rawInput: unknown): BrainLog {
  const fresh = freshBrainLog();
  try {
    const raw = rawInput as Partial<BrainLog> | null;
    if (!raw || typeof raw !== 'object') return fresh;
    return {
      ...fresh,
      ...raw,
      lessons: Array.isArray(raw.lessons)
        ? raw.lessons
            .filter((l) => !l.text.includes('positive run (₹0)'))
            .map((l) => ({ ...l, text: l.text.replace('cut from the ensemble vote', 'cut to a quarter vote') }))
        : [],
      agents: raw.agents ?? {},
      champions: raw.champions ?? {},
      challengers: Array.isArray(raw.challengers) ? raw.challengers : [],
      mistakes: Array.isArray(raw.mistakes) ? raw.mistakes : [],
      trips: Array.isArray(raw.trips) ? raw.trips : [],
      featureEdges: Array.isArray(raw.featureEdges) ? raw.featureEdges : [],
      agentEdges: raw.agentEdges && typeof raw.agentEdges === 'object' ? raw.agentEdges : {},
      entryCutoff: raw.entryCutoff ?? {},
      symbolAvoid: raw.symbolAvoid ?? {},
      metrics: Array.isArray(raw.metrics) ? raw.metrics : [],
      research: Array.isArray(raw.research) ? raw.research : [],
      repeatBaseline: raw.repeatBaseline ?? null,
    };
  } catch {
    return fresh;
  }
}


export function pushLesson(log: BrainLog, date: string, kind: BrainLog['lessons'][number]['kind'], text: string): void {
  if (log.lessons.some((l) => l.text === text)) return;
  log.lessons.push({ date, text, kind });
  log.lessons = log.lessons.slice(-160);
}

/** Promoted parameters from a previous sweep become today's strategy. */
export function applyChampions(log: BrainLog): void {
  for (const agent of AGENTS) {
    const champ = log.champions[agent.id];
    if (champ?.params && Object.keys(champ.params).length) {
      agent.params = { ...agent.params, ...champ.params };
    }
  }
}

/** Learned no-entry cutoffs from repeated late EOD losses. */
export function applyBrainRules(log: BrainLog): void {
  for (const agent of AGENTS) {
    const cutoff = log.entryCutoff[agent.id];
    if (cutoff && cutoff > 0) agent.entryCutoffMin = cutoff;
  }
}

/**
 * Persistent strikes change today's ensemble vote. A cut agent is removed from
 * the vote; a watched agent keeps a half vote. This is the difference between
 * "the brain noticed" and "the brain stopped doing it".
 */
export function applyPersistentBrain(rt: BrainRuntime, log: BrainLog): void {
  for (const [agentId, state] of Object.entries(log.agents)) {
    const method = AGENT_METHOD[agentId];
    if (!method) continue;
    if (state.state === 'cut') {
      // Not a full ban: a quarter vote can still join a strong confluence,
      // but it cannot drag the ensemble into a repeat loss by itself.
      rt.weights[method] = 0.25;
    } else if (state.state === 'watch') {
      rt.weights[method] = Math.max(0.25, (rt.weights[method] ?? 1) * 0.5);
    }
  }
}


export interface PatternMatch {
  symbol: string;
  patternId: string;
  pattern: string;
  family: string;
  direction: string;
  confidence: number;
  asOf: string;
  price: number;
  trigger: number;
  stop: number;
  target: number;
  note: string;
}


export function patternMatchesFor(
  all: Map<string, PatternMatch[]>,
  symbol: string,
  group: 'continuation' | 'reversal' | 'any' | undefined,
): PatternMatch[] {
  const rows = all.get(symbol) ?? [];
  if (group === 'continuation') return rows.filter((m) => m.family === 'continuation');
  if (group === 'reversal') return rows.filter((m) => m.family === 'reversal' || m.family === 'candlestick');
  return rows;
}

/**
 * Pattern entry band. The nightly feed usually detects a pattern before it
 * clears (all 17 continuation + most reversal Dec-10 matches were still below
 * trigger at detection), so entry is the intraday move INTO the trigger zone:
 * a close at/above trigger up to +6%, or the crossing bar itself (prev close
 * below trigger) up to +10% so an opening gap through the level still counts.
 */
export function patternBandOk(prevClose: number | null, close: number, trigger: number): boolean {
  if (!isFinite(close) || !isFinite(trigger) || trigger <= 0) return false;
  if (close >= trigger && close <= trigger * 1.06) return true;
  return prevClose != null && isFinite(prevClose) && prevClose < trigger && close >= trigger && close <= trigger * 1.1;
}

/** Mirror of patternBandOk for bearish patterns: break DOWN through the trigger. */
export function patternBandOkShort(prevClose: number | null, close: number, trigger: number): boolean {
  if (!isFinite(close) || !isFinite(trigger) || trigger <= 0) return false;
  if (close <= trigger && close >= trigger * 0.94) return true;
  return prevClose != null && isFinite(prevClose) && prevClose > trigger && close <= trigger && close >= trigger * 0.9;
}



// ---- sector-regime types (same shape as scripts/ci/sector-regime.ts) --------
export type SectorQuadrant = 'leading' | 'improving' | 'weakening' | 'lagging';
export interface SectorSnapshot { rs: number; mom: number; rot: number; q: SectorQuadrant }
export interface SectorVerdict { allowed: boolean; quadrant: SectorQuadrant | null; rotation: number | null; slug: string | null; reason: string }
export interface SectorRegime {
  asOf: string | null;
  slugFor: (symbol: string) => string | null;
  at: (date: string, slug: string) => SectorSnapshot | null;
  judge: (symbol: string, date: string) => SectorVerdict;
  size: { symbols: number; dates: number; baskets: number };
}

// ---- data parsers shared with the Node script / live endpoint ---------------
export const PAPER_UNIVERSE: string[] = ["RELIANCE","TCS","HDFCBANK","ICICIBANK","INFY","ITC","BHARTIARTL","SBIN","KOTAKBANK","AXISBANK","LT","HINDUNILVR","SUNPHARMA","BAJFINANCE","MARUTI","TITAN","ASIANPAINT","ULTRACEMCO","NTPC","ADANIENT","ADANIPORTS","POWERGRID","ONGC","TATAMOTORS","TATASTEEL","JSWSTEEL","WIPRO","TECHM","HCLTECH","NESTLEIND","M&M","TATACONSUM","BAJAJFINSV","HDFCLIFE","SBILIFE","DRREDDY","CIPLA","APOLLOHOSP","GRASIM","HINDALCO","BPCL","COALINDIA","EICHERMOT","HEROMOTOCO","INDUSINDBK","BRITANNIA","DIVISLAB","BAJAJ-AUTO","TATAPOWER","IRCTC","IDEA","HAL"];

export function parseSectorRegime(raw: unknown): SectorRegime {
  try {
    const art = raw as {
      asOf?: string;
      symbolSectors?: Record<string, string>;
      history?: { dates?: string[]; snapshots?: Record<string, Record<string, { rs: number; mom: number; rot: number; q: string }>> };
    } | null;
    if (!art || typeof art !== 'object') return emptySectorRegime();
    const map = art.symbolSectors ?? {};
    const dates = art.history?.dates ?? [];
    const snapshots = art.history?.snapshots ?? {};
    const basketCount = new Set(Object.values(map)).size;
    const lastSnapshotDate = (date: string): string | null => {
      for (let i = dates.length - 1; i >= 0; i--) if (dates[i] <= date) return dates[i];
      return null;
    };
    const regime: SectorRegime = {
      asOf: art.asOf ?? null,
      slugFor: (symbol: string) => map[symbol.toUpperCase()] ?? null,
      at: (date: string, slug: string) => {
        const d = lastSnapshotDate(date);
        const s = d ? snapshots[d]?.[slug] : undefined;
        return s ? { rs: s.rs, mom: s.mom, rot: s.rot, q: s.q as SectorQuadrant } : null;
      },
      judge: (symbol: string, date: string) => {
        const slug = map[symbol.toUpperCase()];
        if (!slug) return { allowed: true, quadrant: null, rotation: null, slug: null, reason: 'sector unknown - allowed' };
        const s = regime.at(date, slug);
        if (!s) return { allowed: true, quadrant: null, rotation: null, slug, reason: 'no sector history - allowed' };
        const allowed = s.q === 'leading' || (s.q === 'improving' && s.rot > 0);
        return {
          allowed,
          quadrant: s.q,
          rotation: s.rot,
          slug,
          reason: allowed ? `${slug} is ${s.q} (score ${s.rot})` : `${slug} is ${s.q} (score ${s.rot}) - no fresh long`,
        };
      },
      size: { symbols: Object.keys(map).length, dates: dates.length, baskets: basketCount },
    };
    return regime;
  } catch {
    return emptySectorRegime();
  }
}

export function parseLearning(raw: unknown): { weights: Record<string, number>; paused: Set<string> } | null {
  if (!raw || typeof raw !== 'object') return null;
  const state = raw as { strategies?: Record<string, { weight?: number; status?: string }> };
  const weights: Record<string, number> = {
    ma_cross: 1,
    rsi_reversal: 1,
    macd_cross: 1,
    bb_breakout: 1,
    supertrend: 1,
    vwap_reclaim: 1,
    donchian_breakout: 1,
    stoch_cross: 1,
  };
  const paused = new Set<string>();
  for (const [id, s] of Object.entries(state.strategies ?? {})) {
    if (typeof s?.weight === 'number') weights[id] = s.weight;
    if (s?.status === 'paused' || s?.weight === 0) paused.add(id);
  }
  return { weights, paused };
}

export function makeBrainRuntime(input: {
  learning?: unknown | null;
  sector: SectorRegime;
  news?: Map<string, NewsItem[]>;
  nifty?: Map<number, number>;
  niftyOpenByDay?: Map<string, number>;
}): BrainRuntime {
  const parsed = parseLearning(input.learning);
  const weights: Record<string, number> = parsed?.weights ?? {
    ma_cross: 1,
    rsi_reversal: 1,
    macd_cross: 1,
    bb_breakout: 1,
    supertrend: 1,
    vwap_reclaim: 1,
    donchian_breakout: 1,
    stoch_cross: 1,
  };
  return {
    weights,
    paused: parsed?.paused ?? new Set<string>(),
    news: input.news ?? new Map(),
    sector: input.sector,
    nifty: input.nifty ?? new Map(),
    niftyOpenByDay: input.niftyOpenByDay ?? new Map(),
    edges: new Map(),
    agentEdges: new Map(),
  };
}

export function parseNewsArtifact(raw: unknown): Map<string, NewsItem[]> {
  const out = new Map<string, NewsItem[]>();
  const items = (raw as { items?: Record<string, Array<{ title?: string; publishedAt?: string }>> } | null)?.items ?? {};
  for (const [sym, list] of Object.entries(items)) {
    for (const a of list ?? []) {
      if (!a?.title) continue;
      const ts = Date.parse(a.publishedAt ?? '');
      if (!isFinite(ts)) continue;
      const key = sym.toUpperCase();
      const arr = out.get(key) ?? [];
      arr.push({ symbol: key, title: a.title, ts, sentiment: classifySentiment(a.title) });
      out.set(key, arr);
    }
  }
  return out;
}

export function parsePatternArtifact(raw: unknown): { matches: Map<string, PatternMatch[]>; generatedAt: string | null } {
  const out = new Map<string, PatternMatch[]>();
  const art = raw as { matches?: PatternMatch[]; generatedAt?: string } | null;
  const generatedAt = typeof art?.generatedAt === 'string' ? art.generatedAt : null;
  try {
    for (const m of art?.matches ?? []) {
      if (!m?.symbol || (m.direction !== 'bullish' && m.direction !== 'bearish') || !(m.confidence >= 60)) continue;
      const arr = out.get(m.symbol) ?? [];
      arr.push(m);
      out.set(m.symbol, arr);
    }
    for (const arr of out.values()) arr.sort((a, b) => b.confidence - a.confidence);
  } catch {
    // no pattern feed = pattern agents sit out
  }
  return { matches: out, generatedAt };
}

const AGENTS_DEFAULT: AgentCfg[] = JSON.parse(JSON.stringify(AGENTS)) as AgentCfg[];
/** Undo champion/cutoff mutation between requests on a warm serverless instance. */
export function resetAgents(): void {
  for (let i = 0; i < AGENTS.length; i += 1) {
    const base = AGENTS_DEFAULT[i];
    AGENTS[i].params = base.params ? { ...base.params } : undefined;
    delete AGENTS[i].entryCutoffMin;
  }
}

// ---- Yahoo data fetch (both hosts, tiny timeout for serverless) -------------
async function yahooChartJson(pathAndQuery: string, timeoutMs = 9_000): Promise<unknown | null> {
  for (const host of ['https://query1.finance.yahoo.com', 'https://query2.finance.yahoo.com']) {
    try {
      const res = await fetch(`${host}${pathAndQuery}`, {
        headers: { 'User-Agent': UA },
        signal: AbortSignal.timeout(timeoutMs),
      });
      if (!res.ok) continue;
      return await res.json();
    } catch {
      continue;
    }
  }
  return null;
}

export async function intradayBars(symbol: string, range = '5d'): Promise<Bar[]> {
  const j = (await yahooChartJson(
    `/v8/finance/chart/${encodeURIComponent(symbol)}.NS?interval=5m&range=${range}`,
  )) as {
    chart?: {
      result?: Array<{
        timestamp?: number[];
        indicators?: { quote?: Array<{ open?: (number | null)[]; high?: (number | null)[]; low?: (number | null)[]; close?: (number | null)[]; volume?: (number | null)[] }> };
      }>;
    };
  } | null;
  const r = j?.chart?.result?.[0];
  const ts = r?.timestamp ?? [];
  const q = r?.indicators?.quote?.[0];
  const bars: Bar[] = [];
  for (let i = 0; i < ts.length; i += 1) {
    const o = q?.open?.[i];
    const h = q?.high?.[i];
    const l = q?.low?.[i];
    const c = q?.close?.[i];
    const v = q?.volume?.[i];
    if (typeof o !== 'number' || typeof h !== 'number' || typeof l !== 'number' || typeof c !== 'number') continue;
    if (!isFinite(o) || !isFinite(h) || !isFinite(l) || !isFinite(c)) continue;
    if (o <= 0 || h <= 0 || l <= 0 || c <= 0) continue;
    const hm = minutesOf(ts[i] * 1000);
    if (hm < 9 * 60 + 15 || hm > 15 * 60 + 30) continue;
    bars.push({ ts: ts[i] * 1000, o, h, l, c, v: typeof v === 'number' ? v : 0 });
  }
  return bars;
}

export async function dailyBars(symbol: string): Promise<Bar[]> {
  const j = (await yahooChartJson(`/v8/finance/chart/${encodeURIComponent(symbol)}.NS?interval=1d&range=2y`)) as {
    chart?: {
      result?: Array<{
        timestamp?: number[];
        indicators?: { quote?: Array<{ open?: (number | null)[]; high?: (number | null)[]; low?: (number | null)[]; close?: (number | null)[]; volume?: (number | null)[] }> };
      }>;
    };
  } | null;
  const r = j?.chart?.result?.[0];
  const ts = r?.timestamp ?? [];
  const q = r?.indicators?.quote?.[0];
  const bars: Bar[] = [];
  for (let i = 0; i < ts.length; i += 1) {
    const o = q?.open?.[i];
    const h = q?.high?.[i];
    const l = q?.low?.[i];
    const c = q?.close?.[i];
    const v = q?.volume?.[i];
    if (typeof o !== 'number' || typeof h !== 'number' || typeof l !== 'number' || typeof c !== 'number') continue;
    if (!isFinite(o) || !isFinite(h) || !isFinite(l) || !isFinite(c)) continue;
    if (o <= 0 || h <= 0 || l <= 0 || c <= 0) continue;
    bars.push({ ts: ts[i] * 1000, o, h, l, c, v: typeof v === 'number' ? v : 0 });
  }
  return bars;
}

interface NiftyFetch {
  bars: Map<number, number>;
  openByDay: Map<string, number>;
  ok: boolean;
}

export async function fetchNifty(): Promise<NiftyFetch> {
  const out: NiftyFetch = { bars: new Map(), openByDay: new Map(), ok: false };
  const j = (await yahooChartJson(`/v8/finance/chart/%5ENSEI?interval=5m&range=${SESSIONS + 2}d`)) as {
    chart?: { result?: Array<{ timestamp?: number[]; indicators?: { quote?: Array<{ close?: (number | null)[] }> } }> };
  } | null;
  if (!j) return out;
  out.ok = true;
  const r = j.chart?.result?.[0];
  const ts = r?.timestamp ?? [];
  const cl = r?.indicators?.quote?.[0]?.close ?? [];
  for (let i = 0; i < ts.length; i++) {
    const c = cl[i];
    if (typeof c !== 'number' || !isFinite(c) || c <= 0) continue;
    const hm = minutesOf(ts[i] * 1000);
    if (hm < 9 * 60 + 15 || hm > 15 * 60 + 30) continue;
    const ms = ts[i] * 1000;
    out.bars.set(ms, c);
    const d = dayOf(ms);
    if (!out.openByDay.has(d)) out.openByDay.set(d, c);
  }
  return out;
}

// ---- shared league replay ---------------------------------------------------
export interface LeagueReplayArgs {
  dates: string[];
  series: Map<string, Bar[]>;
  dailySeries: Map<string, Bar[]>;
  brainLog: BrainLog;
  rt: BrainRuntime;
  patterns: Map<string, PatternMatch[]>;
  previousStore: Store | null;
  liveOnly: boolean;
  now: number;
}

export interface LeagueReplayResult {
  days: DayFile[];
  contexts: DayCtx[];
}

export function runLeagueReplay(args: LeagueReplayArgs): LeagueReplayResult {
  const { dates, series, dailySeries, brainLog, rt, liveOnly, now } = args;
  const days: DayFile[] = [];
  const contexts: DayCtx[] = [];
  const avoidByAgent = new Map<string, Set<string>>();
  for (const [id, syms] of Object.entries(brainLog.symbolAvoid)) {
    if (syms.length) avoidByAgent.set(id, new Set(syms.map((s) => s.toUpperCase())));
  }
  const agentRank = (id: string): number => {
    if (id === 'agent-11' || id === 'agent-12' || id === 'agent-13') return 4;
    const state = brainLog.agents[id]?.state;
    return state === 'active' ? 3 : state === 'watch' ? 2 : state === 'cut' ? 1 : 2;
  };
  const replayOrder = [...AGENTS].sort(
    (a, b) =>
      agentRank(b.id) - agentRank(a.id) ||
      (brainLog.agents[b.id]?.lastPnl ?? 0) - (brainLog.agents[a.id]?.lastPnl ?? 0),
  );
  const shared: ReplayShared = { rt, dailySeries, dailyCache: new Map(), patterns: args.patterns };
  // Both live and full runs seed from the previously published day so carried
  // swing/trend positions and the intraday cash balance stay continuous.
  const previous = args.previousStore;
  const previousByDate = new Map((previous?.days ?? []).map((d) => [d.date, d]));
  const seedPrevDay = previous
    ? [...previous.days].filter((d) => d.date < dates[0]).sort((a, b) => (a.date < b.date ? 1 : -1))[0]
    : undefined;
  const bookStates = new Map<string, AgentBooks>(
    AGENTS.map((a) => {
      const prevAgent = seedPrevDay?.agents.find((x) => x.id === a.id);
      return [a.id, seedBooks(a, prevAgent)];
    }),
  );

  const bumpBrainWeights = (agents: AgentDay[]): void => {
    for (const [agentId, method] of Object.entries(AGENT_METHOD)) {
      const a = agents.find((x) => x.id === agentId);
      if (!a) continue;
      const exits = a.trades.filter((t) => (t.horizon ?? 'intraday') === 'intraday' && t.exitClass !== 'entry');
      if (!exits.length) continue;
      const realizedToday = exits.reduce((s, t) => s + t.pnl, 0);
      const expectancy = realizedToday / exits.length;
      const factor = Math.max(0.6, Math.min(1.2, 0.8 + expectancy / 250));
      const prev = rt.weights[method] ?? 1;
      rt.weights[method] = Math.max(0.25, Math.min(2, prev * factor));
    }
  };

  const calendarNow = dayOf(now);
  for (const date of dates) {
    const today = new Map<string, Bar[]>();
    for (const [sym, bars] of series) {
      const todays = bars.filter((b) => dayOf(b.ts) === date && minutesOf(b.ts) < SESSION_END_MIN);
      if (todays.length) today.set(sym, todays);
    }
    if (!today.size) continue;
    const ctx = makeDayCtx(date, series, today);
    contexts.push(ctx);

    // Published closed sessions are frozen. A full replay used to rebuild the
    // last 15 sessions from fresh books, so an old day's marked-to-market
    // swing/trend P&L changed every night. Keep the existing closed day and
    // only seed the next session from its book state.
    const prevDay = previousByDate.get(date);
    if (prevDay && isFrozenPublishedDay(prevDay, date, calendarNow)) {
      for (const a of AGENTS) {
        const prevAgent = prevDay.agents.find((x) => x.id === a.id);
        bookStates.set(a.id, seedBooks(a, prevAgent));
      }
      bumpBrainWeights(prevDay.agents);
      continue;
    }

    const dayComplete =
      date !== calendarNow ||
      now >= Date.UTC(Number(date.slice(0, 4)), Number(date.slice(5, 7)) - 1, Number(date.slice(8, 10))) + (9 * 60 + 45) * 60_000 ||
      minutesOf(now) >= SESSION_END_MIN;
    const leagueUses = new Map<string, number>();
    const league = makeLeagueRuntime();
    const useAvoid = liveOnly || date === dates[dates.length - 1];

    const history = brainLog.metrics.filter((m) => m.date < date).sort((a, b) => (a.date < b.date ? -1 : 1));
    const archivedBefore = [...(previous?.days ?? [])]
      .filter((d) => d.date < date)
      .sort((a, b) => (a.date < b.date ? -1 : 1));
    const priorPnl = days.length
      ? days[days.length - 1].totalPnl
      : archivedBefore.at(-1)
        ? dayIntradayTotal(archivedBefore.at(-1)!)
        : history.at(-1)?.pnl ?? 0;
    const prior2Pnl = days.length > 1
      ? days[days.length - 2].totalPnl
      : archivedBefore.at(-2)
        ? dayIntradayTotal(archivedBefore.at(-2)!)
        : history.at(-2)?.pnl ?? 0;
    const consecutive = priorPnl < 0 && prior2Pnl < 0;
    const riskMode: 'normal' | 'defensive' | 'cooloff' =
      consecutive ? 'cooloff' : priorPnl < 0 ? 'defensive' : 'normal';
    const allowedCount = riskMode === 'cooloff' ? 2 : riskMode === 'defensive' ? 3 : AGENTS.length;
    const regularAgents = replayOrder.filter((a) => a.family !== 'pattern');
    const patternAgents = replayOrder.filter((a) => a.family === 'pattern');
    const allowed = new Set([
      ...regularAgents.slice(0, allowedCount).map((a) => a.id),
      ...(liveOnly ? patternAgents.map((a) => a.id) : []),
    ]);
    const riskNote =
      riskMode === 'normal'
        ? ''
        : `Benched by ${riskMode} risk mode — prior session ${inr(priorPnl)}${consecutive ? ` and ${inr(prior2Pnl)}` : ''}.`;
    const patternLive = liveOnly && date === calendarNow;
    const agents = replayOrder.map((a) => {
      const isPattern = a.family === 'pattern';
      const allowEntries = allowed.has(a.id) && (!isPattern || patternLive);
      const note = !allowed.has(a.id)
        ? riskNote
        : isPattern && !patternLive
          ? 'Pattern agent — trades only the live Technical Charts feed.'
          : undefined;
      return stepAgentDay(a, bookStates.get(a.id)!, ctx, shared, {
        allowEntries,
        keepOpen: patternLive,
        avoidSymbols: useAvoid ? avoidByAgent.get(a.id) : undefined,
        leagueUses,
        league,
        patternStats: isPattern ? { feed: new Set<string>(), band: new Set<string>(), signals: 0 } : undefined,
        note,
      });
    });
    agents.sort((a, b) => a.num - b.num);
    bumpBrainWeights(agents);

    const totalPnl = r2(agents.reduce((s, a) => s + a.dayPnl, 0));
    const longTermPnl = r2(agents.reduce((s, a) => s + (a.longTerm?.dayPnl ?? 0), 0));
    const first = [...today.values()].find((b) => b.length)![0];
    days.push({
      date,
      weekday: first ? weekdayOf(first.ts) : '',
      status: date === calendarNow && !dayComplete ? 'open' : 'closed',
      bars: [...today.values()].reduce((s, b) => s + b.length, 0),
      totalPnl,
      longTermPnl,
      riskMode,
      agents,
      repeats: league.repeats,
    });
  }
  return { days, contexts };
}

// ---- on-demand live endpoint ------------------------------------------------
const RAW_PAPER_BASE =
  'https://raw.githubusercontent.com/amant03/trading_algo/automation-data/frontend/public';

interface RemoteMemo {
  at: number;
  value: unknown;
}

const remoteMemo = new Map<string, RemoteMemo>();

async function remoteJson<T>(path: string, ttlMs: number): Promise<T | null> {
  const now = Date.now();
  const hit = remoteMemo.get(path);
  if (hit && now - hit.at < ttlMs) return hit.value as T | null;
  try {
    const res = await fetch(`${RAW_PAPER_BASE}/${path}`, {
      headers: { 'User-Agent': UA },
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok) return hit ? (hit.value as T | null) : null;
    const value = (await res.json()) as T;
    remoteMemo.set(path, { at: now, value });
    return value;
  } catch {
    return hit ? (hit.value as T | null) : null;
  }
}

export interface LiveTodayResult {
  ts: string;
  today: DayFile | null;
  source?: 'live';
}

export async function computeLiveToday(now: number): Promise<LiveTodayResult> {
  const today = dayOf(now);
  const nifty = await fetchNifty();
  if (nifty.ok && nifty.bars.size > 0) {
    const niftyDates = new Set([...nifty.bars.keys()].map((ts) => dayOf(ts)));
    if (!niftyDates.has(today)) return { ts: new Date(now).toISOString(), today: null, source: 'live' };
  }

  const [agentsRaw, brainRaw, learningRaw, patternsRaw, sectorRaw, newsRaw] = await Promise.all([
    remoteJson<Store>('paper/agents.json', 120_000),
    remoteJson<unknown>('paper/agent-brain.json', 300_000),
    remoteJson<unknown>('paper/learning.json', 300_000),
    remoteJson<unknown>('chart-patterns.json', 300_000),
    remoteJson<unknown>('sector-analysis.json', 300_000),
    remoteJson<unknown>('news.json', 600_000),
  ]);

  const brainLog = parseBrainLog(brainRaw);
  resetAgents();
  applyChampions(brainLog);
  applyBrainRules(brainLog);
  const patternFeed = parsePatternArtifact(patternsRaw);

  let cursor = 0;
  const fetched: { symbol: string; bars: Bar[] }[] = [];
  const fetchedDaily: { symbol: string; bars: Bar[] }[] = [];
  const symbols = PAPER_UNIVERSE;
  const worker = async () => {
    while (true) {
      const idx = cursor;
      cursor += 1;
      if (idx >= symbols.length) return;
      const symbol = symbols[idx];
      const [bars, dailies] = await Promise.all([intradayBars(symbol, '2d'), dailyBars(symbol)]);
      if (bars.length) fetched.push({ symbol, bars });
      if (dailies.length) fetchedDaily.push({ symbol, bars: dailies });
    }
  };
  await Promise.all(Array.from({ length: Math.min(POOL_SIZE, symbols.length) }, worker));

  const series = new Map(fetched.map((f) => [f.symbol, f.bars]));
  const dates = [...new Set([...series.values()].flatMap((b) => b.map((x) => dayOf(x.ts))))]
    .sort()
    .filter((d) => {
      let n = 0;
      for (const bars of series.values()) n += bars.filter((b) => dayOf(b.ts) === d).length;
      return n >= 20;
    })
    .slice(-1);

  if (!dates.length || dates[dates.length - 1] !== today) {
    return { ts: new Date(now).toISOString(), today: null, source: 'live' };
  }

  const rt = makeBrainRuntime({
    learning: learningRaw,
    sector: parseSectorRegime(sectorRaw),
    news: parseNewsArtifact(newsRaw),
    nifty: nifty.bars,
    niftyOpenByDay: nifty.openByDay,
  });
  applyPersistentBrain(rt, brainLog);
  applyLearnedEdges(rt, brainLog);

  const dailySeries = new Map(fetchedDaily.map((f) => [f.symbol, f.bars]));
  const previousStore = agentsRaw && Array.isArray(agentsRaw.days) ? agentsRaw : null;
  const replay = runLeagueReplay({
    dates,
    series,
    dailySeries,
    brainLog,
    rt,
    patterns: patternFeed.matches,
    previousStore,
    liveOnly: true,
    now,
  });
  const day = replay.days.find((d) => d.date === today) ?? null;
  return { ts: new Date(now).toISOString(), today: day, source: 'live' };
}

let liveInflight: { key: string; at: number; promise: Promise<LiveTodayResult> } | null = null;

function liveJson(body: LiveTodayResult | { ts: string; today: null; error?: string }, sMaxAge: number): Response {
  return new Response(JSON.stringify(body), {
    status: 200,
    headers: {
      'Content-Type': 'application/json',
      'Cache-Control': `public, s-maxage=${sMaxAge}, stale-while-revalidate=${sMaxAge}`,
      'CDN-Cache-Control': `public, s-maxage=${sMaxAge}`,
    },
  });
}

/** Today's agent-league session replayed from live bars (GET /api/live?paper=today). */
async function handlePaperLive(): Promise<Response> {
  const now = Date.now();
  const today = dayOf(now);
  const weekday = weekdayOf(now);
  if (weekday === 'Sat' || weekday === 'Sun' || minutesOf(now) < 9 * 60 + 15) {
    return liveJson({ ts: new Date(now).toISOString(), today: null }, 20);
  }
  try {
    if (!liveInflight || liveInflight.key !== today || now - liveInflight.at > 20_000) {
      const promise = computeLiveToday(now).catch((err) => {
        console.error('paper-live:', err instanceof Error ? err.message : err);
        return { ts: new Date().toISOString(), today: null, source: 'live' as const };
      });
      liveInflight = { key: today, at: now, promise };
    }
    const result = await liveInflight.promise;
    return liveJson(result, result.today ? 30 : 15);
  } catch (err) {
    return liveJson(
      { ts: new Date().toISOString(), today: null, error: err instanceof Error ? err.message : 'paper-live failed' },
      10,
    );
  }
}

function emptySectorRegime(): SectorRegime {
  return {
    asOf: null,
    slugFor: () => null,
    at: () => null,
    judge: () => ({ allowed: true, quadrant: null, rotation: null, slug: null, reason: 'no sector map' }),
    size: { symbols: 0, dates: 0, baskets: 0 },
  };
}
