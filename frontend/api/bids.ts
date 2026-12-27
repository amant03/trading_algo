// Public NSE IPO and corporate-action relay for the Kite CLI Bids workspace.
//
// GET /api/bids
//
// Self-contained: Vercel compiles each api/*.ts as its own function.

const NSE_BASE = 'https://www.nseindia.in';
const NSE_HEADERS: Record<string, string> = {
  'User-Agent':
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
  Accept: 'application/json, text/plain, */*',
  'Accept-Language': 'en-US,en;q=0.9',
  Referer: `${NSE_BASE}/companies-listing/corporate-filings-actions`,
};

function jsonHeaders(): Record<string, string> {
  return {
    'Content-Type': 'application/json',
    'Cache-Control': 'no-store, max-age=0',
    'Access-Control-Allow-Origin': '*',
  };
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

function ddmmyyyy(date: Date): string {
  return new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Kolkata',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  })
    .format(date)
    .replace(/\//g, '-');
}

function istDate(daysAhead: number): Date {
  return new Date(Date.now() + daysAhead * 86_400_000);
}

interface RawIpo {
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
  noOfSharesOffered?: string;
  noOfsharesBid?: string;
  noOfTime?: string;
  orderStartDate?: string;
  orderEndDate?: string;
}

interface RawAction {
  symbol?: string;
  comp?: string;
  isin?: string;
  series?: string;
  faceVal?: string;
  subject?: string;
  exDate?: string;
  recDate?: string;
  bcStartDate?: string;
  bcEndDate?: string;
}

interface NormalizedIpo {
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
}

interface NormalizedAction {
  symbol: string;
  company: string;
  series: string;
  purpose: string;
  faceValue: string | null;
  exDate: string;
  recordDate: string;
}

let cacheAt = 0;
let cacheBody = '';
const TTL_MS = 60_000;

export async function GET(): Promise<Response> {
  if (cacheAt && Date.now() - cacheAt < TTL_MS) {
    return new Response(cacheBody, { status: 200, headers: jsonHeaders() });
  }
  const from = ddmmyyyy(istDate(0));
  const to = ddmmyyyy(istDate(45));
  const actionsUrl =
    `${NSE_BASE}/api/corporates-corporateActions?index=equities` +
    `&from_date=${encodeURIComponent(from)}&to_date=${encodeURIComponent(to)}`;

  let rawIpos: RawIpo[] = [];
  let rawActions: RawAction[] = [];
  const errors: string[] = [];
  const settled = await Promise.allSettled([
    nseJson<RawIpo[]>(`${NSE_BASE}/api/ipo-current-issue`),
    nseJson<RawAction[]>(actionsUrl),
  ]);
  if (settled[0].status === 'fulfilled' && Array.isArray(settled[0].value)) {
    rawIpos = settled[0].value;
  } else if (settled[0].status === 'rejected') {
    errors.push(`IPOs: ${settled[0].reason instanceof Error ? settled[0].reason.message : 'request failed'}`);
  }
  if (settled[1].status === 'fulfilled' && Array.isArray(settled[1].value)) {
    rawActions = settled[1].value;
  } else if (settled[1].status === 'rejected') {
    errors.push(`Corporate actions: ${settled[1].reason instanceof Error ? settled[1].reason.message : 'request failed'}`);
  }
  if (!rawIpos.length && !rawActions.length && errors.length) {
    return new Response(JSON.stringify({ error: errors.join('; ') }), {
      status: 502,
      headers: jsonHeaders(),
    });
  }

  const seenIpo = new Set<string>();
  const ipos: NormalizedIpo[] = [];
  for (const row of rawIpos) {
    const symbol = String(row.symbol ?? '').trim().toUpperCase();
    if (!symbol) continue;
    const category = String(row.category ?? '').toLowerCase();
    // NSE returns subscription categories beside the total; keep one summary row.
    if (category && category !== 'total' && seenIpo.has(symbol)) continue;
    if (seenIpo.has(symbol)) continue;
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

  const actions: NormalizedAction[] = rawActions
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
    .sort((a, b) => {
      const ta = Date.parse(a.exDate) || 0;
      const tb = Date.parse(b.exDate) || 0;
      return ta - tb || a.symbol.localeCompare(b.symbol);
    });

  const gsec = actions.filter(
    (row) =>
      row.series === 'GS' ||
      /GOVERNMENT OF INDIA/i.test(row.company) ||
      /^\d{2}[A-Z]{2}\d+/.test(row.symbol),
  );
  const corporateActions = actions.filter((row) => !gsec.includes(row));

  const payload = {
    fetchedAt: new Date().toISOString(),
    source: 'NSE public pages',
    ipos,
    corporateActions,
    gsec,
    auctions: [] as unknown[],
    errors,
    links: [
      { label: 'NSE current IPOs', url: 'https://www.nseindia.in/ipo/current-issues' },
      { label: 'NSE corporate actions', url: 'https://www.nseindia.in/companies-listing/corporate-filings-actions' },
      { label: 'NSE G-Sec & auctions', url: 'https://www.nseindia.in/market-data/debt-market' },
    ],
  };
  cacheBody = JSON.stringify(payload);
  cacheAt = Date.now();
  return new Response(cacheBody, { status: 200, headers: jsonHeaders() });
}
