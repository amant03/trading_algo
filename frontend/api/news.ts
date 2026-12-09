// Google News RSS for the dashboard and per-stock News tab.
// Self-contained so Vercel Node functions do not import other TS modules.

function jsonHeaders(): Record<string, string> {
  return {
    'Content-Type': 'application/json',
    'Cache-Control': 'no-store, max-age=0',
    'Access-Control-Allow-Origin': '*',
  };
}

function decode(s: string): string {
  return s
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&nbsp;/g, ' ');
}

export interface NewsHit {
  title: string;
  source: string;
  sourceUrl?: string;
  url: string;
  publishedAt: string;
  symbol: string | null;
}

function parseRss(xml: string, symbol: string | null): NewsHit[] {
  const items = xml.match(/<item>[\s\S]*?<\/item>/g) ?? [];
  const out: NewsHit[] = [];
  const seen = new Set<string>();
  for (const it of items) {
    const titleM = it.match(/<title>([\s\S]*?)<\/title>/);
    const linkM = it.match(/<link>([\s\S]*?)<\/link>/);
    const dateM = it.match(/<pubDate>([^<]*?)<\/pubDate>/);
    const srcM = it.match(/<source([^>]*)>([\s\S]*?)<\/source>/);
    if (!titleM || !linkM) continue;
    const title = decode(titleM[1].trim()).replace(/^Top Stories\s*/, '');
    const url = decode(linkM[1].trim());
    if (!title || seen.has(title)) continue;
    seen.add(title);
    const sourceUrl = srcM?.[1] ? decode(srcM[1].match(/\burl="([^"]+)"/)?.[1] ?? '') : '';
    out.push({
      title,
      source: srcM ? decode(srcM[2].trim()) : 'Google News',
      sourceUrl: sourceUrl || undefined,
      url,
      publishedAt: dateM ? new Date(dateM[1]).toISOString() : new Date().toISOString(),
      symbol,
    });
  }
  return out;
}

async function fetchRss(query: string, symbol: string | null): Promise<NewsHit[]> {
  const url =
    'https://news.google.com/rss/search?q=' +
    encodeURIComponent(query) +
    '&hl=en-IN&gl=IN&ceid=IN:en';
  const res = await fetch(url, {
    headers: {
      'User-Agent':
        'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0 Safari/537.36',
      Accept: 'application/rss+xml,application/xml,text/xml,*/*',
    },
    signal: AbortSignal.timeout(8_000),
  });
  if (!res.ok) return [];
  return parseRss(await res.text(), symbol);
}

export async function GET(request: Request): Promise<Response> {
  const url = new URL(request.url);
  const symbol = (url.searchParams.get('symbol') ?? '').trim().toUpperCase();
  const qParam = (url.searchParams.get('q') ?? '').trim();
  const limitParam = Number(url.searchParams.get('limit') ?? 100);
  const limit = Number.isFinite(limitParam) ? Math.min(100, Math.max(1, Math.floor(limitParam))) : 100;
  try {
    let hits: NewsHit[] = [];
    if (symbol && /^[A-Z0-9][A-Z0-9&-]{0,19}$/.test(symbol)) {
      // Ask for the last month, then merge several query phrasings. The RSS
      // feed often returns 50-100 items per query; returning only the first 20
      // hid most of the company's coverage.
      const queries = [
        `"${symbol}" NSE when:30d`,
        `${symbol} share price India when:30d`,
        `${symbol} news when:30d`,
      ];
      const seen = new Set<string>();
      const merged: NewsHit[] = [];
      const batches = await Promise.all(queries.map((q) => fetchRss(q, symbol)));
      for (const rows of batches) {
        for (const row of rows) {
          const key = row.title.toLowerCase();
          if (seen.has(key)) continue;
          seen.add(key);
          merged.push(row);
        }
      }
      merged.sort((a, b) => (a.publishedAt < b.publishedAt ? 1 : -1));
      hits = merged;
    } else {
      const q = qParam || 'NSE OR "Nifty 50" OR "BSE Sensex" OR "Indian stock market"';
      hits = await fetchRss(q, null);
    }
    return new Response(JSON.stringify({ symbol: symbol || null, source: 'google-news', hits: hits.slice(0, limit) }), {
      status: 200,
      headers: jsonHeaders(),
    });
  } catch (err) {
    return new Response(
      JSON.stringify({ symbol: symbol || null, hits: [], error: err instanceof Error ? err.message : 'news unavailable' }),
      { status: 200, headers: jsonHeaders() },
    );
  }
}
