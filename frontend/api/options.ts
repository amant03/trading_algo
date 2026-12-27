// NSE option chain relay (public NSE website JSON, no login).
//
// GET /api/options?symbol=INFY
// GET /api/options?symbol=NIFTY&expiry=2026-12-29
//
// Self-contained on purpose: Vercel compiles each api/*.ts as its own
// function, so relative imports from ../src break at runtime.

const NSE_BASE = 'https://www.nseindia.in';
const NSE_HEADERS: Record<string, string> = {
  'User-Agent':
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
  Accept: 'application/json, text/plain, */*',
  'Accept-Language': 'en-US,en;q=0.9',
  Referer: `${NSE_BASE}/option-chain`,
};

const INDEX_SYMBOLS = new Set(['NIFTY', 'BANKNIFTY', 'FINNIFTY', 'MIDCPNIFTY', 'NIFTYNXT50']);
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const SYMBOL_RE = /^[A-Z0-9][A-Z0-9&-]{0,24}$/;

function jsonHeaders(): Record<string, string> {
  return {
    'Content-Type': 'application/json',
    'Cache-Control': 'no-store, max-age=0',
    'Access-Control-Allow-Origin': '*',
  };
}

function jsonError(message: string, status: number): Response {
  return new Response(JSON.stringify({ error: message }), { status, headers: jsonHeaders() });
}

interface NseLeg {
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

interface NseChainRow {
  strikePrice?: number;
  CE?: NseLeg | null;
  PE?: NseLeg | null;
}

interface NseChainBody {
  records?: {
    data?: NseChainRow[];
    underlyingValue?: number;
    expiryDates?: string[];
  };
}

interface NormalizedLeg {
  identifier: string | null;
  ltp: number | null;
  change: number | null;
  changePct: number | null;
  oi: number | null;
  oiChange: number | null;
  oiChangePct: number | null;
  volume: number | null;
  iv: number | null;
  bid: number | null;
  ask: number | null;
  bidQty: number | null;
  askQty: number | null;
  totalBuyQty: number | null;
  totalSellQty: number | null;
}

function num(value: unknown): number | null {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string' && value.trim() !== '') {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
}

function normalizeLeg(leg: NseLeg | null | undefined): NormalizedLeg | null {
  if (!leg) return null;
  return {
    identifier: typeof leg.identifier === 'string' && leg.identifier ? leg.identifier : null,
    ltp: num(leg.lastPrice),
    change: num(leg.change),
    changePct: num(leg.pChange),
    oi: num(leg.openInterest),
    oiChange: num(leg.changeinOpenInterest),
    oiChangePct: num(leg.pchangeinOpenInterest),
    volume: num(leg.totalTradedVolume),
    iv: num(leg.impliedVolatility),
    bid: num(leg.buyPrice1),
    ask: num(leg.sellPrice1),
    bidQty: num(leg.buyQuantity1),
    askQty: num(leg.sellQuantity1),
    totalBuyQty: num(leg.totalBuyQuantity),
    totalSellQty: num(leg.totalSellQuantity),
  };
}

function inputExpiryToNse(raw: string): string {
  const trimmed = raw.trim();
  const iso = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmed);
  if (iso) {
    const month = MONTHS[Number(iso[2]) - 1];
    if (month) return `${iso[3]}-${month}-${iso[1]}`;
  }
  return trimmed;
}

async function nseJson<T>(url: string, timeoutMs = 12_000): Promise<T> {
  const res = await fetch(url, { headers: NSE_HEADERS, signal: AbortSignal.timeout(timeoutMs) });
  if (!res.ok) throw new Error(`NSE returned ${res.status}`);
  const text = await res.text();
  if (!text.trim().startsWith('{') && !text.trim().startsWith('[')) {
    throw new Error('NSE returned a non-JSON response');
  }
  return JSON.parse(text) as T;
}

const cache = new Map<string, { at: number; body: string }>();
const TTL_MS = 30_000;

export async function GET(request: Request): Promise<Response> {
  const url = new URL(request.url);
  const symbol = (url.searchParams.get('symbol') ?? '').trim().toUpperCase();
  if (!SYMBOL_RE.test(symbol)) return jsonError('missing or invalid symbol', 400);
  const requestedExpiry = (url.searchParams.get('expiry') ?? '').trim();

  const key = `${symbol}:${requestedExpiry}`;
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < TTL_MS) {
    return new Response(hit.body, { status: 200, headers: jsonHeaders() });
  }

  const type = INDEX_SYMBOLS.has(symbol) ? 'Indices' : 'Equity';
  try {
    const info = await nseJson<{ expiryDates?: string[]; strikePrice?: string[] }>(
      `${NSE_BASE}/api/option-chain-contract-info?symbol=${encodeURIComponent(symbol)}`,
    );
    const expiries = (info.expiryDates ?? []).map((e) => String(e));
    if (!expiries.length) return jsonError(`No listed option expiries found for ${symbol}`, 404);

    const normalizedRequested = requestedExpiry ? inputExpiryToNse(requestedExpiry) : '';
    const expiry =
      (normalizedRequested &&
        expiries.find((e) => e.toLowerCase() === normalizedRequested.toLowerCase())) ||
      expiries[0];

    const chainUrl =
      `${NSE_BASE}/api/option-chain-v3?type=${type}&symbol=${encodeURIComponent(symbol)}` +
      `&expiry=${encodeURIComponent(expiry)}`;
    const body = await nseJson<NseChainBody>(chainUrl);
    const records = body.records ?? {};
    const rawRows = Array.isArray(records.data) ? records.data : [];
    const rows = rawRows
      .filter((row) => num(row.strikePrice) != null)
      .map((row) => ({
        strike: Number(row.strikePrice),
        ce: normalizeLeg(row.CE),
        pe: normalizeLeg(row.PE),
      }))
      .sort((a, b) => a.strike - b.strike);

    let ceOi = 0;
    let peOi = 0;
    for (const row of rows) {
      if (row.ce?.oi) ceOi += row.ce.oi;
      if (row.pe?.oi) peOi += row.pe.oi;
    }

    const payload = {
      symbol,
      type,
      expiry,
      expiries,
      underlyingValue: num(records.underlyingValue),
      pcr: ceOi > 0 ? peOi / ceOi : null,
      totalCeOi: ceOi,
      totalPeOi: peOi,
      fetchedAt: new Date().toISOString(),
      source: 'NSE option chain',
      rows,
    };
    const bodyText = JSON.stringify(payload);
    cache.set(key, { at: Date.now(), body: bodyText });
    if (cache.size > 40) {
      const oldest = [...cache.entries()].sort((a, b) => a[1].at - b[1].at)[0];
      if (oldest) cache.delete(oldest[0]);
    }
    return new Response(bodyText, { status: 200, headers: jsonHeaders() });
  } catch (error) {
    return jsonError(
      `NSE option chain unavailable: ${error instanceof Error ? error.message : 'request failed'}`,
      502,
    );
  }
}
