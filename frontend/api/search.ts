// Yahoo-backed instrument search: Indian equities plus global crypto, FX,
// futures, indices, ETFs and international stocks. The client decides whether
// a hit opens the Indian stock page or the global asset page.

interface Hit {
  symbol: string;
  name: string;
  exchange: string;
  type: string;
  market: 'IN' | 'GLOBAL';
}

const GLOBAL_TYPES = new Set(['CRYPTOCURRENCY', 'CURRENCY', 'FUTURE', 'INDEX', 'ETF', 'EQUITY', 'MUTUALFUND']);

function jsonHeaders(): Record<string, string> {
  return {
    'Content-Type': 'application/json',
    'Cache-Control': 'no-store, max-age=0',
    'Access-Control-Allow-Origin': '*',
  };
}

export function stripYahooTicker(raw: string): string {
  if (raw === '^NSEI') return 'NIFTY50';
  return raw.replace(/\.(NS|BO)$/i, '').toUpperCase();
}

export function mapQuote(row: {
  symbol?: string;
  shortname?: string;
  longname?: string;
  quoteType?: string;
  exchange?: string;
}): Hit | null {
  const raw = String(row.symbol ?? '').trim();
  if (!raw) return null;
  const type = String(row.quoteType ?? '').toUpperCase();
  const name = String(row.longname || row.shortname || raw);
  if (/\.(NS|BO)$/i.test(raw)) {
    if (type !== 'EQUITY') return null;
    return {
      symbol: stripYahooTicker(raw),
      name,
      exchange: /\.BO$/i.test(raw) ? 'BSE' : 'NSE',
      type: 'EQUITY',
      market: 'IN',
    };
  }
  if (!GLOBAL_TYPES.has(type)) return null;
  // Options, warrants and other derivatives are not useful in this product.
  if (type === 'FUTURE' && !/=[A-Z]$/.test(raw)) return null;
  if (/\d{6}[CP]\d+/.test(raw)) return null;
  return {
    symbol: raw.toUpperCase(),
    name,
    exchange: String(row.exchange ?? ''),
    type,
    market: 'GLOBAL',
  };
}

export async function GET(request: Request): Promise<Response> {
  const url = new URL(request.url);
  const q = (url.searchParams.get('q') ?? '').trim();
  if (q.length < 1 || q.length > 40) {
    return new Response(JSON.stringify({ q, hits: [] }), { status: 200, headers: jsonHeaders() });
  }
  try {
    const res = await fetch(
      `https://query1.finance.yahoo.com/v1/finance/search?q=${encodeURIComponent(q)}` +
        `&quotesCount=25&newsCount=0&listsCount=0&region=US&lang=en-US`,
      {
        headers: {
          'User-Agent': 'Mozilla/5.0',
          Accept: 'application/json',
        },
        signal: AbortSignal.timeout(6_000),
      },
    );
    if (!res.ok) throw new Error(`yahoo ${res.status}`);
    const body = (await res.json()) as {
      quotes?: Array<{
        symbol?: string;
        shortname?: string;
        longname?: string;
        quoteType?: string;
        exchange?: string;
      }>;
    };
    const hits: Hit[] = [];
    const seen = new Set<string>();
    for (const row of body.quotes ?? []) {
      const hit = mapQuote(row);
      if (!hit) continue;
      const key = `${hit.market}:${hit.symbol}`;
      if (seen.has(key)) continue;
      seen.add(key);
      hits.push(hit);
      if (hits.length >= 20) break;
    }
    return new Response(JSON.stringify({ q, hits }), { status: 200, headers: jsonHeaders() });
  } catch {
    return new Response(JSON.stringify({ q, hits: [] }), { status: 200, headers: jsonHeaders() });
  }
}
