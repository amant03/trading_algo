// Mutual fund search and latest NAV relay (mfapi.in, public AMFI NAV data).
//
// GET /api/mf?search=navi
// GET /api/mf?code=118989
//
// Self-contained: Vercel compiles each api/*.ts as its own function.

const MF_BASE = 'https://api.mfapi.in/mf';
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36';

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

async function mfJson<T>(url: string): Promise<T> {
  const res = await fetch(url, {
    headers: { 'User-Agent': UA, Accept: 'application/json' },
    signal: AbortSignal.timeout(10_000),
  });
  if (!res.ok) throw new Error(`mfapi returned ${res.status}`);
  return (await res.json()) as T;
}

interface MfSearchHit {
  schemeCode?: number;
  schemeName?: string;
}

interface MfDetail {
  meta?: {
    fund_house?: string;
    scheme_type?: string;
    scheme_category?: string;
    scheme_code?: number;
    scheme_name?: string;
  };
  data?: { date?: string; nav?: string }[];
}

const searchCache = new Map<string, { at: number; body: string }>();
const navCache = new Map<string, { at: number; body: string }>();

export async function GET(request: Request): Promise<Response> {
  const url = new URL(request.url);
  const search = (url.searchParams.get('search') ?? url.searchParams.get('q') ?? '').trim();
  const code = (url.searchParams.get('code') ?? url.searchParams.get('scheme') ?? '').trim();

  if (search) {
    if (search.length < 2 || search.length > 60) return jsonError('search needs 2 to 60 characters', 400);
    const key = search.toLowerCase();
    const hit = searchCache.get(key);
    if (hit && Date.now() - hit.at < 10 * 60_000) {
      return new Response(hit.body, { status: 200, headers: jsonHeaders() });
    }
    try {
      const raw = await mfJson<MfSearchHit[]>(`${MF_BASE}/search?q=${encodeURIComponent(search)}`);
      const hits = (Array.isArray(raw) ? raw : [])
        .filter((row) => typeof row.schemeCode === 'number' && typeof row.schemeName === 'string')
        .slice(0, 20)
        .map((row) => ({ schemeCode: row.schemeCode, schemeName: row.schemeName }));
      const body = JSON.stringify({ query: search, hits, source: 'AMFI / mfapi.in' });
      searchCache.set(key, { at: Date.now(), body });
      return new Response(body, { status: 200, headers: jsonHeaders() });
    } catch (error) {
      return jsonError(`Fund search unavailable: ${error instanceof Error ? error.message : 'request failed'}`, 502);
    }
  }

  if (code) {
    if (!/^\d{3,8}$/.test(code)) return jsonError('invalid scheme code', 400);
    const hit = navCache.get(code);
    if (hit && Date.now() - hit.at < 60 * 60_000) {
      return new Response(hit.body, { status: 200, headers: jsonHeaders() });
    }
    try {
      const raw = await mfJson<MfDetail>(`${MF_BASE}/${code}`);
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
        changePct:
          nav != null && prevNav != null && prevNav > 0 ? ((nav - prevNav) / prevNav) * 100 : null,
        source: 'AMFI via mfapi.in',
      });
      navCache.set(code, { at: Date.now(), body });
      return new Response(body, { status: 200, headers: jsonHeaders() });
    } catch (error) {
      return jsonError(`Fund NAV unavailable: ${error instanceof Error ? error.message : 'request failed'}`, 502);
    }
  }

  return jsonError('pass ?search=query or ?code=schemeCode', 400);
}
