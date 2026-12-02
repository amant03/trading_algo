// Peer comparison for one NSE symbol, served from the macro function so the
// deployment stays inside the 12-function cap.
//
// GET /api/macro?peers=BOSCHLTD
// GET /api/macro?suggest=return%20on%20equity

import { parseCompanyProfile, type CompanyProfile } from './companyProfile';
import { parsePeerComparison, type PeerComparison } from './peerTable';

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0 Safari/537.36';
const SYM_RE = /^[A-Z0-9&-]{1,20}$/;
const TTL_MS = 6 * 3600 * 1000;

type PeersBody = PeerComparison & { profile: CompanyProfile };

const pageCache = new Map<string, { at: number; body: PeersBody }>();

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json',
      'Cache-Control': 'no-store, max-age=0',
      'Access-Control-Allow-Origin': '*',
    },
  });
}

async function companyHtml(symbol: string): Promise<string | null> {
  const encoded = encodeURIComponent(symbol);
  for (const url of [
    `https://www.screener.in/company/${encoded}/consolidated/`,
    `https://www.screener.in/company/${encoded}/`,
  ]) {
    try {
      const res = await fetch(url, {
        headers: { 'User-Agent': UA, Accept: 'text/html' },
        signal: AbortSignal.timeout(20_000),
      });
      if (!res.ok) continue;
      const html = await res.text();
      if (html.includes('id="peers"')) return html;
    } catch {
      // try the other consolidation view
    }
  }
  return null;
}

async function suggest(q: string): Promise<Response> {
  const term = q.replace(/[^\w\s./%+-]/g, ' ').trim().slice(0, 60);
  if (term.length < 2) return json([]);
  try {
    const res = await fetch(`https://www.screener.in/api/ratio/search/?q=${encodeURIComponent(term)}`, {
      headers: { 'User-Agent': UA, Accept: 'application/json' },
      signal: AbortSignal.timeout(8_000),
    });
    if (!res.ok) return json([]);
    const data = (await res.json()) as { name?: string; description?: string; unit?: string }[];
    const out = (Array.isArray(data) ? data : [])
      .filter((r) => typeof r?.name === 'string')
      .slice(0, 8)
      .map((r) => ({ name: r.name as string, description: r.description ?? '', unit: r.unit ?? '' }));
    return json(out);
  } catch {
    return json([]);
  }
}

export async function peersResponse(request: Request): Promise<Response> {
  const url = new URL(request.url);
  const q = url.searchParams.get('suggest');
  if (q != null) return suggest(q);

  const symbol = (url.searchParams.get('peers') ?? '').trim().toUpperCase();
  if (!SYM_RE.test(symbol)) {
    return json({ error: 'missing or invalid symbol' }, 400);
  }

  const hit = pageCache.get(symbol);
  if (hit && Date.now() - hit.at < TTL_MS) return json(hit.body);

  const html = await companyHtml(symbol);
  const parsed = html ? parsePeerComparison(html) : null;
  if (!parsed) return json({ error: 'peer comparison unavailable' }, 404);

  for (const row of parsed.rows) {
    if (row.self) row.symbol = symbol;
  }
  const body: PeersBody = { ...parsed, profile: parseCompanyProfile(html ?? '') };
  pageCache.set(symbol, { at: Date.now(), body });
  return json(body);
}
