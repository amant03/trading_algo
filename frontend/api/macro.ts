import { peersResponse } from '../src/lib/peersRoute';

// Global commodity quotes for the dashboard (Yahoo chart meta).
// Brent/WTI, gold/silver, copper/aluminium, and USD/INR.
// India has no clean public tape for these in the NSE relay.

export interface MacroQuote {
  id: string;
  name: string;
  group: 'Crude oil' | 'Bullion' | 'Metals' | 'Currency';
  ticker: string;
  unit: string;
  price: number;
  changePct: number;
}

const YAHOO_HOSTS = [
  'https://query1.finance.yahoo.com',
  'https://query2.finance.yahoo.com',
];

const YAHOO_HEADERS: Record<string, string> = {
  'User-Agent':
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36',
  Accept: 'application/json,text/plain,*/*',
  'Accept-Language': 'en-IN,en;q=0.9',
  Referer: 'https://finance.yahoo.com/',
  Origin: 'https://finance.yahoo.com',
};

const SPECS: { id: string; name: string; group: MacroQuote['group']; ticker: string; unit: string }[] = [
  { id: 'brent', name: 'Brent crude', group: 'Crude oil', ticker: 'BZ=F', unit: 'USD/bbl' },
  { id: 'wti', name: 'WTI crude', group: 'Crude oil', ticker: 'CL=F', unit: 'USD/bbl' },
  { id: 'gold', name: 'Gold', group: 'Bullion', ticker: 'GC=F', unit: 'USD/oz' },
  { id: 'silver', name: 'Silver', group: 'Bullion', ticker: 'SI=F', unit: 'USD/oz' },
  { id: 'copper', name: 'Copper', group: 'Metals', ticker: 'HG=F', unit: 'USD/lb' },
  { id: 'aluminium', name: 'Aluminium', group: 'Metals', ticker: 'ALI=F', unit: 'USD/t' },
  { id: 'usdinr', name: 'USD / INR', group: 'Currency', ticker: 'INR=X', unit: '₹ per $' },
];

type ChartBody = {
  chart?: {
    result?: Array<{ meta?: Record<string, unknown> }>;
  };
};

const num = (meta: Record<string, unknown> | undefined, key: string): number | null => {
  const v = meta?.[key];
  return typeof v === 'number' && isFinite(v) ? v : null;
};

async function yahooChart(ticker: string): Promise<ChartBody | null> {
  const path =
    `/v8/finance/chart/${encodeURIComponent(ticker)}` +
    '?range=5d&interval=1d&includePrePost=false';
  for (const host of YAHOO_HOSTS) {
    try {
      const res = await fetch(`${host}${path}`, {
        headers: YAHOO_HEADERS,
        signal: AbortSignal.timeout(8000),
      });
      if (!res.ok) continue;
      return (await res.json()) as ChartBody;
    } catch {
      continue;
    }
  }
  return null;
}

async function one(spec: (typeof SPECS)[number]): Promise<MacroQuote | null> {
  const body = await yahooChart(spec.ticker);
  const meta = body?.chart?.result?.[0]?.meta;
  const price = num(meta, 'regularMarketPrice');
  const prev =
    num(meta, 'chartPreviousClose') ??
    num(meta, 'previousClose') ??
    num(meta, 'regularMarketPreviousClose');
  if (price == null || prev == null || prev <= 0) return null;
  return {
    id: spec.id,
    name: spec.name,
    group: spec.group,
    ticker: spec.ticker,
    unit: spec.unit,
    price,
    changePct: ((price - prev) / prev) * 100,
  };
}

let cache: { at: number; quotes: MacroQuote[] } | null = null;
const TTL_MS = 60_000;

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json',
      'Cache-Control': 'public, max-age=60',
    },
  });
}

export async function GET(request?: Request): Promise<Response> {
  // Dependency lookup shares this function. A separate /api/deps file is a 13th
  // serverless function, and the Hobby plan rejects the deployment at 12.
  // /api/macro with no query is still the commodity tape. /api/macro?deps=SYMBOL
  // and the /api/deps rewrite (which keeps ?symbol=) return one dependency map.
  if (request) {
    const q = new URL(request.url).searchParams;
    // Peer comparison shares this function too. /api/macro?peers=SYMBOL and
    // /api/macro?suggest= read the company page. A bare ?symbol= is still deps.
    if (q.has('peers') || q.has('suggest')) return peersResponse(request);
    const raw = (q.get('deps') ?? q.get('symbol') ?? '').trim().toUpperCase();
    if (raw) return depsResponse(request, raw);
  }
  const now = Date.now();
  if (cache && now - cache.at < TTL_MS) {
    return json({ quotes: cache.quotes, source: 'cache', asOf: cache.at });
  }
  const quotes = (await Promise.all(SPECS.map(one))).filter((q): q is MacroQuote => q != null);
  if (!quotes.length) return json({ error: 'commodity quotes unavailable', quotes: [] }, 502);
  cache = { at: now, quotes };
  return json({ quotes, source: 'yahoo', asOf: now });
}

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0 Safari/537.36';
const SYM_RE = /^[A-Z][A-Z0-9&-]{0,19}$/;

interface Row {
  name: string;
  symbol: string | null;
  side: 'supplier' | 'customer';
  evidence: string;
  source: string;
  basis: 'disclosed-report';
  amount: null;
  share: number | null;
}

interface Entry {
  suppliers: Row[];
  customers: Row[];
  sources: { label: string; url: string }[];
  checkedAt: string;
  note: string | null;
  engineVersion: number;
  about: { text: string; highlights: string[] } | null;
  costSplit: { label: string; pct: number }[] | null;
  revenueGeo: null;
  factors: { label: string; evidence: string; source: string }[];
}

interface Co {
  symbol: string;
  name: string;
  phrase: string;
}

function jsonHeaders(): Record<string, string> {
  return {
    'Content-Type': 'application/json',
    'Cache-Control': 'no-store, max-age=0',
    'Access-Control-Allow-Origin': '*',
  };
}

function requestText(url: string, timeoutMs: number, headers: Record<string, string>): Promise<{ ok: boolean; status: number; text: string }> {
  return fetch(url, { headers, signal: AbortSignal.timeout(timeoutMs) }).then(async (res) => ({
    ok: res.ok,
    status: res.status,
    text: await res.text(),
  }));
}

const HTML_HEADERS = { 'User-Agent': UA, Accept: 'text/html,application/xhtml+xml' };

function cleanHtml(t: string): string {
  return t
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;|&#160;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/\s+/g, ' ')
    .trim();
}

function titleCase(s: string): string {
  return s.replace(/[A-Za-z][A-Za-z]*/g, (w, offset: number) => {
    if (offset > 0 && /^(and|or|of|the|its|in)$/i.test(w)) return w.toLowerCase();
    return w.charAt(0).toUpperCase() + w.slice(1).toLowerCase();
  });
}

function mineAbout(html: string): { text: string; highlights: string[] } | null {
  const ci = html.indexOf('company-profile');
  if (ci < 0) return null;
  const sec = html.slice(ci, ci + 9000);
  const end = sec.search(/Read More/i);
  const scope = end > 0 ? sec.slice(0, end) : sec;
  const paras: string[] = [];
  for (const m of scope.matchAll(/<p[^>]*>([\s\S]{20,1500}?)<\/p>/gi)) {
    const t = m[1].replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();
    if (t.length >= 60) paras.push(t);
    if (paras.length >= 2) break;
  }
  if (!paras.length || paras[0].length < 80) return null;
  const highlights = paras.length > 1
    ? paras[1].split(/(?<=[.!?])\s+(?=[A-Z0-9("])/g).map((s) => s.trim()).filter((s) => s.length > 30 && s.length <= 200).slice(0, 4)
    : [];
  return { text: paras[0].slice(0, 600), highlights };
}

const SCHED_LABELS: [RegExp, string][] = [
  [/material cost/i, 'Raw materials'],
  [/manufacturing cost/i, 'Manufacturing'],
  [/employee cost/i, 'Employee costs'],
  [/other cost/i, 'Other costs'],
];

async function fetchCostSchedule(companyId: string): Promise<{ label: string; pct: number }[] | null> {
  for (const scope of ['&consolidated=', '']) {
    try {
      const res = await requestText(
        `https://www.screener.in/api/company/${companyId}/schedules/?parent=Expenses&section=profit-loss${scope}`,
        8000,
        { 'User-Agent': UA, Accept: '*/*', 'X-Requested-With': 'XMLHttpRequest' },
      );
      if (!res.ok) continue;
      const j = JSON.parse(res.text) as Record<string, Record<string, string>>;
      const years = Object.values(j).flatMap((v) => Object.keys(v ?? {})).filter((k) => /^Mar (19|20)\d\d$/.test(k)).sort();
      if (!years.length) continue;
      const latest = years[years.length - 1];
      const out: { label: string; pct: number }[] = [];
      for (const [rawLabel, vals] of Object.entries(j)) {
        const v = Number(String(vals?.[latest] ?? '').replace(/%/g, '').trim());
        if (!isFinite(v) || v < 0.5 || v > 100) continue;
        const mapped = SCHED_LABELS.find(([re]) => re.test(rawLabel));
        out.push({ label: mapped ? mapped[1] : rawLabel.replace(/\s*%\s*$/, '').trim().slice(0, 40), pct: Math.round(v * 10) / 10 });
        if (out.length >= 8) break;
      }
      if (out.length >= 2) return out;
    } catch { /* next scope */ }
  }
  return null;
}

function mineInputs(text: string, source: string): Row[] {
  const rows: Row[] = [];
  const seen = new Set<string>();
  const re = /raw materials?\s+(?:such as|like|including)\s+([^.]{5,240})/gi;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text)) && rows.length < 20) {
    const evidence = m[0].slice(0, 240);
    for (const raw of m[1].split(/\s*,\s*/)) {
      let p = raw.replace(/\b(?:amongst|among)\s+others\b/gi, '').replace(/[.;]+$/g, '').trim();
      p = p.split(/\b(?:which|that)\b/i)[0].replace(/^(?:and|or)\s+/i, '').trim();
      if (p.length < 3 || p.length > 48) continue;
      if (/^(others|etc|other|including)$/i.test(p)) continue;
      if (!/[a-z]/i.test(p)) continue;
      const name = titleCase(p);
      const k = name.toLowerCase();
      if (seen.has(k)) continue;
      seen.add(k);
      rows.push({
        name, symbol: null, side: 'supplier', evidence, source,
        basis: 'disclosed-report', amount: null, share: null,
      });
    }
  }
  return rows;
}

const DROP = new Set('limited ltd private pvt company co the and of india indian group'.split(' '));

function phraseOf(name: string): string {
  return name.toLowerCase().replace(/&/g, ' and ').replace(/[^a-z0-9 ]/g, ' ').split(/\s+/).filter((w) => w && !DROP.has(w)).join(' ');
}

let companies: Co[] | null = null;

async function loadCompanies(origin: string): Promise<Co[]> {
  if (companies) return companies;
  try {
    const res = await fetch(new URL('/universe.json', origin).href, { signal: AbortSignal.timeout(8000) });
    if (!res.ok) {
      companies = [];
      return companies;
    }
    const raw = await res.json() as { stocks?: { symbol: string; name: string; mktCap?: number | null }[] };
    const ranked = (raw.stocks ?? [])
      .filter((s) => s.symbol && s.name && (s.mktCap ?? 0) > 0)
      .sort((a, b) => (b.mktCap ?? 0) - (a.mktCap ?? 0))
      .slice(0, 800);
    companies = ranked
      .map((s) => ({ symbol: s.symbol, name: s.name, phrase: phraseOf(s.name) }))
      .filter((s) => s.phrase.length >= 8 && s.phrase.includes(' '));
    return companies;
  } catch {
    companies = [];
    return companies;
  }
}

function pushRow(rows: Row[], seen: Set<string>, row: Row): void {
  const k = `${row.side}|${(row.symbol ?? row.name).toLowerCase()}`;
  if (seen.has(k)) return;
  seen.add(k);
  rows.push(row);
}

function mineCounterparties(text: string, source: string, selfSym: string, selfPhrase: string, listed: Co[]): Row[] {
  const rows: Row[] = [];
  const seen = new Set<string>();
  const cos = listed.filter((c) => c.symbol !== selfSym && c.phrase !== selfPhrase);
  const flat = text.replace(/\s+/g, ' ');
  const listRe = /(?:major\s+)?(?:customers?|clients?|buyers?|offtakers?|suppliers?|vendors?)\s+(?:include|includes|are|comprise|such as|:)\s+(.{8,240}?)(?:\.|$)/gi;
  let m: RegExpExecArray | null;
  while ((m = listRe.exec(flat))) {
    const side: 'supplier' | 'customer' = /supplier|vendor/.test(m[0].toLowerCase()) ? 'supplier' : 'customer';
    const chunk = m[1];
    const evidence = m[0].slice(0, 240);
    for (const co of cos) {
      const re = new RegExp(`\\b${co.phrase.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i');
      if (!re.test(chunk)) continue;
      pushRow(rows, seen, {
        name: co.name, symbol: co.symbol, side, evidence, source,
        basis: 'disclosed-report', amount: null, share: null,
      });
    }
    for (const em of chunk.matchAll(/([A-Z][A-Za-z0-9&.'\- ]{2,50}?(?:Ltd|Limited|Private))/g)) {
      const name = em[1].replace(/\s+/g, ' ').trim();
      if (selfPhrase && phraseOf(name) === selfPhrase) continue;
      pushRow(rows, seen, {
        name, symbol: null, side, evidence, source,
        basis: 'disclosed-report', amount: null, share: null,
      });
    }
  }
  return rows;
}

const FACTOR_MAP: [RegExp, string][] = [
  [/crude|petroleum product|palm oil/i, 'Crude & edible-oil prices'],
  [/steel|iron ore|metal prices|aluminium|aluminum/i, 'Steel & metal prices'],
  [/forex|\bdollar\b|currency|exchange rate|\brupee\b/i, 'USD-INR / forex'],
  [/interest rate|borrowing cost|\brepo\b/i, 'Interest rates'],
  [/monsoon|rainfall/i, 'Monsoon'],
  [/tariff|customs duty|anti-dumping/i, 'Trade tariffs'],
  [/regulat|subsidy|government policy/i, 'Regulation & policy'],
  [/competit|market share|pricing pressure/i, 'Competition'],
  [/\bdemand\b|cyclical|slowdown|downturn/i, 'Demand cyclicality'],
  [/raw material|input cost|commodity/i, 'Input costs'],
];
const RISK = /offset by|constrained by|exposed to|exposure to|sensitive to|susceptible|volatile|volatility|headwind|cyclical|slowdown|adverse|pressure|uncertain/i;

function mineFactors(text: string, source: string): { label: string; evidence: string; source: string }[] {
  const out: { label: string; evidence: string; source: string }[] = [];
  const seen = new Set<string>();
  const parts = text.split(/(?<=[.!?;])\s+(?=[A-Z0-9("])/g);
  for (const sent of parts) {
    if (sent.length < 40 || sent.length > 500) continue;
    const mk = RISK.exec(sent);
    if (!mk || mk.index == null) continue;
    for (const [re, label] of FACTOR_MAP) {
      const fm = re.exec(sent);
      if (!fm || fm.index == null || Math.abs(fm.index - mk.index) > 200) continue;
      if (seen.has(label)) break;
      seen.add(label);
      const at = Math.max(0, Math.min(fm.index, mk.index) - 40);
      out.push({ label, evidence: sent.slice(at, at + 220).trim(), source });
      break;
    }
    if (out.length >= 6) break;
  }
  return out;
}

async function buildEntry(symbol: string, origin: string): Promise<Entry> {
  const page = await requestText(`https://www.screener.in/company/${encodeURIComponent(symbol)}/`, 12000, HTML_HEADERS);
  if (!page.ok) throw new Error(`Screener returned ${page.status}`);
  const html = page.text;
  const about = mineAbout(html);
  const selfName = (html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i) ?? [])[1]?.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim() ?? symbol;
  const selfPhrase = phraseOf(selfName);
  const companyId = (html.match(/data-company-id="(\d+)"/) ?? [])[1] ?? null;
  const sources: { label: string; url: string }[] = [
    { label: 'Screener company page', url: `https://www.screener.in/company/${symbol}/` },
  ];
  const ratingUrl = [...html.matchAll(/href="(https:\/\/(?:www\.crisil\.com|www\.icra\.in|www\.careratings\.com|www\.indiaratings\.co\.in)[^"]+)"/g)]
    .map((m) => m[1].replace(/ /g, '%20'))
    .filter((url) => /\.(pdf|html)/i.test(url) || /RatingDocs/i.test(url))[0] ?? null;

  const [costSplit, rating] = await Promise.all([
    companyId ? fetchCostSchedule(companyId) : Promise.resolve(null),
    ratingUrl
      ? requestText(ratingUrl, 8000, HTML_HEADERS).catch(() => null)
      : Promise.resolve(null),
  ]);

  let text = '';
  let ratingLabel = 'Rating rationale';
  if (rating && rating.ok && ratingUrl) {
    text = cleanHtml(rating.text);
    const agency = ratingUrl.includes('crisil') ? 'CRISIL' : ratingUrl.includes('icra') ? 'ICRA' : ratingUrl.includes('careratings') ? 'CARE' : 'India Ratings';
    ratingLabel = `${agency} rationale`;
    sources.push({ label: ratingLabel, url: ratingUrl });
  }

  const listed = await loadCompanies(origin);
  const suppliers = [...mineInputs(text, ratingLabel)];
  const customers: Row[] = [];
  const named = mineCounterparties(text, ratingLabel, symbol, selfPhrase, listed);
  for (const row of named) (row.side === 'supplier' ? suppliers : customers).push(row);

  const note = customers.length === 0 && /no single customer|diversified customer base/i.test(text)
    ? 'No single customer contributes a material share of revenue — the book is diversified.'
    : null;

  return {
    suppliers,
    customers,
    sources,
    checkedAt: new Date().toISOString(),
    note,
    engineVersion: 6,
    about,
    costSplit,
    revenueGeo: null,
    factors: mineFactors(text, ratingLabel),
  };
}

async function depsResponse(request: Request, symbol: string): Promise<Response> {
  if (!SYM_RE.test(symbol)) {
    return new Response(JSON.stringify({ error: 'missing or invalid symbol' }), { status: 400, headers: jsonHeaders() });
  }
  try {
    const entry = await buildEntry(symbol, request.url);
    return new Response(JSON.stringify({ symbol, entry }), { status: 200, headers: jsonHeaders() });
  } catch (e) {
    return new Response(
      JSON.stringify({ error: e instanceof Error ? e.message : 'lookup failed' }),
      { status: 502, headers: jsonHeaders() },
    );
  }
}
