// Global commodity quotes for the dashboard (Yahoo chart meta).
// Brent/WTI, gold/silver, copper/aluminium, and USD/INR.
// India has no clean public tape for these in the NSE relay.

import { createRequire } from 'node:module';
import {
  isFilingError,
  loosenSlides,
  mineProse,
  parseAnnouncements,
  parseAnnualLink,
  parseRatingLink,
  selectConcallDocs,
  transcriptSlice,
} from '../src/lib/concallMine.ts';
import {
  COMPARE_SYSTEM,
  READ_SYSTEM,
  comparePrompt,
  parseAiBrief,
  parseAiCompare,
  type AiBrief,
  type CompareSide,
} from '../src/lib/concallAi.ts';

declare const __filename: string | undefined;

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

async function getMacro(request?: Request): Promise<Response> {
  // Dependency lookup shares this function. A separate /api/deps file is a 13th
  // serverless function, and the Hobby plan rejects the deployment at 12.
  // /api/macro with no query is still the commodity tape. /api/macro?deps=SYMBOL
  // and the /api/deps rewrite (which keeps ?symbol=) return one dependency map.
  if (request) {
    const q = new URL(request.url).searchParams;
    // Peer comparison shares this function too. /api/macro?peers=SYMBOL and
    // /api/macro?suggest= read the company page. A bare ?symbol= is still deps.
    if (q.has('concall')) return concallResponse(request);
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

export async function GET(request?: Request): Promise<Response> {
  try {
    return await getMacro(request);
  } catch (err) {
    const message = err instanceof Error ? `${err.name}: ${err.message}` : 'macro failed';
    return new Response(JSON.stringify({ error: message }), {
      status: 500,
      headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
    });
  }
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

// Inlined on purpose. Vercel does not ship relative imports with this function,
// and a separate api file would be a 13th serverless function.
// About and key points from a Screener.in company page. The public HTML is the
// source; tags are reduced to a small set before the overview renders them.

interface CompanyProfile {
  aboutHtml: string;
  pointsHtml: string;
}

const ALLOWED = new Set(['p', 'br', 'strong', 'b', 'em', 'i', 'sup', 'a', 'ul', 'li']);

function sanitizeBrief(html: string): string {
  let s = html
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/<style[\s\S]*?<\/style>/gi, '')
    .replace(/<!--[\s\S]*?-->/g, '');
  s = s.replace(/<a\b([^>]*)>/gi, (_full, attrs: string) => {
    const href = /href="([^"]+)"/i.exec(attrs)?.[1] ?? '';
    if (!/^https?:\/\//i.test(href)) return '<span>';
    return `<a href="${href.replace(/"/g, '')}" target="_blank" rel="noopener noreferrer">`;
  });
  s = s.replace(/<\/?([a-z0-9]+)(\s[^>]*)?>/gi, (full, tag: string) => {
    const t = tag.toLowerCase();
    if (t === 'span') return full.startsWith('</') ? '' : '';
    if (!ALLOWED.has(t)) return '';
    if (full.startsWith('</')) return `</${t}>`;
    if (t === 'a') return full;
    if (t === 'br') return '<br>';
    return `<${t}>`;
  });
  return s.replace(/<span>/g, '').replace(/\s+\n/g, '\n').trim();
}

function divInner(html: string, className: string): string | null {
  const re = new RegExp(`<div\\b[^>]*class="[^"]*\\b${className}\\b[^"]*"[^>]*>`, 'i');
  const m = re.exec(html);
  if (!m) return null;
  let depth = 1;
  const tagRe = /<\/?div\b[^>]*>/gi;
  tagRe.lastIndex = m.index + m[0].length;
  let tm: RegExpExecArray | null;
  while ((tm = tagRe.exec(html))) {
    if (tm[0].startsWith('</')) depth -= 1;
    else depth += 1;
    if (depth === 0) return html.slice(m.index + m[0].length, tm.index);
  }
  return null;
}

function parseCompanyProfile(html: string): CompanyProfile {
  const profileAt = html.indexOf('class="company-profile"');
  const slice = profileAt >= 0 ? html.slice(profileAt, profileAt + 120000) : html;
  const about = divInner(slice, 'about');
  const points = divInner(slice, 'commentary');
  return {
    aboutHtml: about ? sanitizeBrief(about) : '',
    pointsHtml: points ? sanitizeBrief(points) : '',
  };
}

// Screener.in peer-comparison table, parsed from the company page HTML.
// The peers widget is server-rendered inside #peers (key-insight columns and
// the standard ratio columns). Anonymous visitors cannot POST custom columns,
// so anything beyond this table is filled from our own fundamentals.

interface PeerCell {
  text: string;
  value: number | null;
}

interface PeerColumn {
  id: string;
  label: string;
  unit: string | null;
  hint: string | null;
  group: 'key-insights' | 'standard';
}

interface PeerRow {
  companyId: string;
  symbol: string | null;
  name: string;
  self: boolean;
  note: string | null;
  cells: PeerCell[];
}

interface PeerComparison {
  companyId: string | null;
  nameHeader: string;
  broad: string | null;
  industry: string | null;
  columns: PeerColumn[];
  rows: PeerRow[];
  medianLabel: string;
  median: PeerCell[];
}

function decode(s: string): string {
  return s
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&nbsp;/g, ' ');
}

function innerText(html: string): string {
  return decode(html.replace(/<br\s*\/?>/gi, ' ').replace(/<[^>]+>/g, ' '))
    .replace(/\s+/g, ' ')
    .trim();
}

/** A class token, so `tooltip` does not also match `has-tooltip`. */
function openTagRe(tag: string, className: string): RegExp {
  return new RegExp(`<${tag}\\b[^>]*class="(?:[^"]*\\s)?${className}(?:\\s[^"]*)?"[^>]*>`, 'i');
}

/** Drop every element whose class list contains `className`, including nested tags of the same name. */
function removeClassBlocks(html: string, className: string, tag = 'span'): string {
  const openRe = openTagRe(tag, className);
  let out = html;
  for (let guard = 0; guard < 40; guard += 1) {
    const m = openRe.exec(out);
    if (!m) break;
    const start = m.index;
    let depth = 1;
    const tagRe = new RegExp(`</?${tag}\\b[^>]*>`, 'gi');
    tagRe.lastIndex = start + m[0].length;
    let closeEnd = -1;
    let tm: RegExpExecArray | null;
    while ((tm = tagRe.exec(out))) {
      if (tm[0].startsWith('</')) depth -= 1;
      else depth += 1;
      if (depth === 0) {
        closeEnd = tm.index + tm[0].length;
        break;
      }
    }
    if (closeEnd < 0) break;
    out = out.slice(0, start) + out.slice(closeEnd);
  }
  return out;
}

function firstBlockInner(html: string, className: string, tag = 'span'): string | null {
  const openRe = openTagRe(tag, className);
  const m = openRe.exec(html);
  if (!m) return null;
  let depth = 1;
  const tagRe = new RegExp(`</?${tag}\\b[^>]*>`, 'gi');
  tagRe.lastIndex = m.index + m[0].length;
  let tm: RegExpExecArray | null;
  while ((tm = tagRe.exec(html))) {
    if (tm[0].startsWith('</')) depth -= 1;
    else depth += 1;
    if (depth === 0) return html.slice(m.index + m[0].length, tm.index);
  }
  return null;
}

function peersSection(html: string): string | null {
  const marker = html.indexOf('id="peers"');
  if (marker < 0) return null;
  const from = html.lastIndexOf('<section', marker);
  const next = html.indexOf('<section', marker + 1);
  return html.slice(from < 0 ? marker : from, next < 0 ? undefined : next);
}

function slug(label: string): string {
  return label
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '') || 'col';
}

function parseCell(raw: string): PeerCell {
  const text = raw.replace(/\s+/g, ' ').trim();
  if (!text || text === '—' || text === '-' || text === '–' || /^n\/?a$/i.test(text)) {
    return { text: '—', value: null };
  }
  const cleaned = text.replace(/₹/g, '').replace(/,/g, '').replace(/%$/, '').trim();
  const n = Number(cleaned);
  return { text, value: Number.isFinite(n) ? n : null };
}

function columnFromHeader(thHtml: string, attrs: string, used: Set<string>): PeerColumn | null {
  const hintRaw = firstBlockInner(thHtml, 'tooltip');
  const hint = hintRaw ? innerText(hintRaw) : null;
  const unitRaw = firstBlockInner(thHtml, 'font-size-12');
  const unit = unitRaw ? innerText(unitRaw) : null;
  let body = removeClassBlocks(thHtml, 'tooltip');
  body = removeClassBlocks(body, 'font-size-12');
  const label = innerText(body);
  if (!label) return null;
  let id = `s:${slug(label)}`;
  let n = 2;
  while (used.has(id)) {
    id = `s:${slug(label)}-${n}`;
    n += 1;
  }
  used.add(id);
  const group: PeerColumn['group'] = /data-column-group="key-insights"/.test(attrs) ? 'key-insights' : 'standard';
  return { id, label, unit: unit || null, hint, group };
}

function symbolFrom(html: string): string | null {
  const m = html.match(/\/company\/([A-Za-z0-9][A-Za-z0-9&_.%-]{0,30})(?:\/|"|\?|#)/);
  if (!m) return null;
  try {
    const sym = decodeURIComponent(m[1]).replace(/\.NS$/i, '').toUpperCase();
    return /^[A-Z0-9&-]{1,20}$/.test(sym) ? sym : null;
  } catch {
    return null;
  }
}

function valueTds(rowHtml: string): RegExpExecArray[] {
  const tds = [...rowHtml.matchAll(/<td\b([^>]*)>([\s\S]*?)<\/td>/gi)];
  // Column 0 is the checkbox, column 1 is the company name. Ratio cells follow.
  return tds.slice(2);
}

function cellsFromRow(rowHtml: string, count: number): PeerCell[] {
  const valueTdsOnly = valueTds(rowHtml);
  const cells: PeerCell[] = [];
  for (let i = 0; i < count; i += 1) {
    const td = valueTdsOnly[i];
    if (!td) {
      cells.push({ text: '—', value: null });
      continue;
    }
    cells.push(parseCell(innerText(removeClassBlocks(td[2], 'tooltip'))));
  }
  return cells;
}

function rowFrom(rowHtml: string, attrs: string, companyId: string | null, count: number): PeerRow | null {
  const idm = attrs.match(/data-row-company-id="(\d+)"/);
  if (!idm) return null;
  const tds = [...rowHtml.matchAll(/<td\b([^>]*)>([\s\S]*?)<\/td>/gi)];
  const nameHtml = tds[1]?.[2] ?? '';
  const noteRaw = firstBlockInner(nameHtml, 'tooltip');
  const name = innerText(removeClassBlocks(nameHtml, 'tooltip'));
  if (!name) return null;
  const self = companyId != null && idm[1] === companyId;
  return {
    companyId: idm[1],
    symbol: self ? null : symbolFrom(nameHtml),
    name,
    self,
    note: noteRaw ? innerText(noteRaw) : null,
    cells: cellsFromRow(rowHtml, count),
  };
}

function parsePeerComparison(html: string): PeerComparison | null {
  const section = peersSection(html);
  if (!section) return null;
  const infoAt = html.indexOf('id="company-info"');
  const infoWin = infoAt >= 0 ? html.slice(Math.max(0, infoAt - 500), infoAt + 20) : '';
  const companyId = infoWin.match(/data-company-id="(\d+)"/)?.[1] ?? null;

  const header = section.match(/<tr\b[^>]*>([\s\S]*?)<\/tr>/i);
  if (!header) return null;
  const ths = [...header[1].matchAll(/<th\b([^>]*)>([\s\S]*?)<\/th>/gi)];
  const nameTh = ths.find((th) => /\bclass="[^"]*\btext\b/.test(th[1]) && /wrap-to-column|company/i.test(th[2]));
  const nameHeader = nameTh ? innerText(nameTh[2]) : 'Company';
  const used = new Set<string>();
  const columns: PeerColumn[] = [];
  for (const th of ths) {
    if (/\bclass="[^"]*\btext\b/.test(th[1])) continue;
    const col = columnFromHeader(th[2], th[1], used);
    if (col) columns.push(col);
  }
  if (!columns.length) return null;

  const broad = section.match(/title="Broad Industry"[^>]*>([\s\S]*?)<\/a>/i);
  const industry = section.match(/title="Industry"[^>]*>([\s\S]*?)<\/a>/i);

  const rows: PeerRow[] = [];
  for (const tr of section.matchAll(/<tr\b([^>]*)>([\s\S]*?)<\/tr>/gi)) {
    if (!/data-row-company-id=/.test(tr[1])) continue;
    const row = rowFrom(tr[2], tr[1], companyId, columns.length);
    if (row) rows.push(row);
  }
  if (!rows.length) return null;

  const foot = section.match(/<tfoot\b[^>]*>([\s\S]*?)<\/tfoot>/i);
  let medianLabel = 'Median';
  let median: PeerCell[] = columns.map(() => ({ text: '—', value: null }));
  if (foot) {
    const ftr = foot[1].match(/<tr\b[^>]*>([\s\S]*?)<\/tr>/i);
    if (ftr) {
      const tds = [...ftr[1].matchAll(/<td\b([^>]*)>([\s\S]*?)<\/td>/gi)];
      const labelTd = tds[1];
      if (labelTd) medianLabel = innerText(labelTd[2].split(/<div\b/i)[0]) || medianLabel;
      const medianValues = tds.slice(2);
      median = columns.map((_, i) => {
        const td = medianValues[i];
        return td ? parseCell(innerText(removeClassBlocks(td[2], 'tooltip'))) : { text: '—', value: null };
      });
    }
  }

  return {
    companyId,
    nameHeader: nameHeader || 'Company',
    broad: broad ? innerText(broad[1]) : null,
    industry: industry ? innerText(industry[1]) : null,
    columns,
    rows,
    medianLabel,
    median,
  };
}

// A concall for one symbol, from the same function so the deploy stays at 12.
// The stored cc/*.json file only covers part of the book. This reads the
// company page and the latest transcript (or the presentation, when that is
// all that is published) when the stock page has nothing usable on file.
//
// GET /api/macro?concall=TRENT

const CONCALL_TTL = 6 * 3600 * 1000;
const concallCache = new Map<string, { at: number; body: unknown }>();

function concallJson(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json',
      'Cache-Control': 'public, max-age=3600',
      'Access-Control-Allow-Origin': '*',
    },
  });
}

async function screenerHtml(symbol: string): Promise<string | null> {
  const encoded = encodeURIComponent(symbol);
  for (const url of [
    `https://www.screener.in/company/${encoded}/consolidated/`,
    `https://www.screener.in/company/${encoded}/`,
  ]) {
    try {
      const res = await fetch(url, {
        headers: { 'User-Agent': PEERS_UA, Accept: 'text/html' },
        signal: AbortSignal.timeout(12_000),
      });
      if (!res.ok) continue;
      const html = await res.text();
      if (html.includes('documents concalls') || html.includes('>Announcements<') || html.includes('Annual Report')) return html;
    } catch {
      // try the standalone page
    }
  }
  return null;
}

async function filingText(url: string): Promise<string | null> {
  try {
    const res = await fetch(url, {
      headers: { 'User-Agent': PEERS_UA, Accept: '*/*', Referer: 'https://www.screener.in/' },
      signal: AbortSignal.timeout(12_000),
    });
    if (!res.ok) return null;
    const buf = Buffer.from(await res.arrayBuffer());
    if (buf.length < 5 || buf.subarray(0, 4).toString() !== '%PDF' || buf.length > 8_000_000) return null;
    // Resolved here, not at import time. A bad base used to throw while the
    // module loaded and take down every route on this function.
    const base = typeof __filename === 'string' && __filename
      ? __filename
      : (typeof import.meta.url === 'string' && import.meta.url.startsWith('file:')
        ? import.meta.url
        : `${process.cwd()}/package.json`);
    const pdfParse = createRequire(base)('pdf-parse/lib/pdf-parse.js') as (b: Buffer) => Promise<{ text?: string }>;
    const parsed = await pdfParse(buf);
    const text = String(parsed.text ?? '')
      .replace(/ﬁ/g, 'fi')
      .replace(/ﬂ/g, 'fl')
      .replace(/[ \t]+/g, ' ')
      .trim();
    if (text.length < 200 || isFilingError(text)) return null;
    return text;
  } catch {
    return null;
  }
}

function pageName(html: string, symbol: string): string {
  const h1 = html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i);
  const text = h1 ? h1[1].replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim() : '';
  return text || symbol;
}

async function concallResponse(request: Request): Promise<Response> {
  const symbol = (new URL(request.url).searchParams.get('concall') ?? '').trim().toUpperCase();
  if (!PEERS_SYM.test(symbol)) return concallJson({ error: 'missing or invalid symbol' }, 400);
  const hit = concallCache.get(symbol);
  if (hit && Date.now() - hit.at < CONCALL_TTL) return concallJson(hit.body);

  const html = await screenerHtml(symbol);
  if (!html) return concallJson({ error: 'company page unavailable' }, 404);
  const docs = selectConcallDocs(html);
  const calls = [];
  let fetched = 0;
  for (const doc of docs) {
    if (calls.length >= 2 || fetched >= 3) break;
    fetched += 1;
    const kind = doc.kind === 'ppt' ? 'presentation' as const : 'transcript' as const;
    const text = await filingText(doc.url);
    const mined = text ? mineProse(doc.kind === 'ppt' ? loosenSlides(text) : text) : null;
    const summary = mined?.summary && !isFilingError(mined.summary) ? mined.summary : '';
    if (!summary) continue;
    calls.push({
      period: doc.period,
      url: doc.url,
      eventDate: mined?.eventDate ?? null,
      summary,
      highlights: mined?.highlights ?? [],
      swot: mined?.swot ?? { willDo: [], willEndure: [], strengths: [], weaknesses: [], opportunities: [], threats: [] },
      tone: mined?.tone ?? 'mixed',
      kind,
    });
  }
  if (!calls.length && docs[0]) {
    const doc = docs[0];
    calls.push({
      period: doc.period,
      url: doc.url,
      eventDate: null,
      summary: '',
      highlights: [],
      swot: { willDo: [], willEndure: [], strengths: [], weaknesses: [], opportunities: [], threats: [] },
      tone: 'mixed' as const,
      kind: doc.kind === 'ppt' ? 'presentation' as const : 'transcript' as const,
    });
  }
  const withText = calls.filter((c) => c.summary);
  const annualLink = parseAnnualLink(html);
  const ratingLink = parseRatingLink(html);
  const body = {
    symbol,
    name: pageName(html, symbol),
    checkedAt: new Date().toISOString(),
    readAt: withText.length ? new Date().toISOString() : null,
    latest: withText[0] ?? null,
    prior: withText[1] ?? null,
    calls,
    annual: annualLink ? { label: annualLink.label, url: annualLink.url, year: annualLink.year, summary: '', highlights: [] } : null,
    rating: ratingLink ? { label: ratingLink.label, url: ratingLink.url, date: ratingLink.date, action: 'update', summary: '' } : null,
    announcements: parseAnnouncements(html).map((a) => ({ ...a, summary: a.title })),
    impacts: [],
    newsMatches: [],
    transcriptUrl: docs.find((d) => d.kind === 'transcript')?.url ?? docs[0]?.url ?? null,
  };
  if (!calls.length && !body.announcements.length && !body.annual) {
    return concallJson({ error: 'no concall on file' }, 404);
  }
  concallCache.set(symbol, { at: Date.now(), body });
  return concallJson(body);
}

// Peer comparison for one NSE symbol, served from the macro function so the
// deployment stays inside the 12-function cap.
//
// GET /api/macro?peers=BOSCHLTD
// GET /api/macro?suggest=return%20on%20equity




const PEERS_UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0 Safari/537.36';
const PEERS_SYM = /^[A-Z0-9&-]{1,20}$/;
const PEERS_TTL = 6 * 3600 * 1000;

type PeersBody = PeerComparison & { profile: CompanyProfile };

const pageCache = new Map<string, { at: number; body: PeersBody }>();

function peersJson(body: unknown, status = 200): Response {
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
        headers: { 'User-Agent': PEERS_UA, Accept: 'text/html' },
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
  if (term.length < 2) return peersJson([]);
  try {
    const res = await fetch(`https://www.screener.in/api/ratio/search/?q=${encodeURIComponent(term)}`, {
      headers: { 'User-Agent': PEERS_UA, Accept: 'application/json' },
      signal: AbortSignal.timeout(8_000),
    });
    if (!res.ok) return peersJson([]);
    const data = (await res.json()) as { name?: string; description?: string; unit?: string }[];
    const out = (Array.isArray(data) ? data : [])
      .filter((r) => typeof r?.name === 'string')
      .slice(0, 8)
      .map((r) => ({ name: r.name as string, description: r.description ?? '', unit: r.unit ?? '' }));
    return peersJson(out);
  } catch {
    return peersJson([]);
  }
}

async function peersResponse(request: Request): Promise<Response> {
  const url = new URL(request.url);
  const q = url.searchParams.get('suggest');
  if (q != null) return suggest(q);

  const symbol = (url.searchParams.get('peers') ?? '').trim().toUpperCase();
  if (!PEERS_SYM.test(symbol)) {
    return peersJson({ error: 'missing or invalid symbol' }, 400);
  }

  const hit = pageCache.get(symbol);
  if (hit && Date.now() - hit.at < PEERS_TTL) return peersJson(hit.body);

  const html = await companyHtml(symbol);
  const parsed = html ? parsePeerComparison(html) : null;
  if (!parsed) return peersJson({ error: 'peer comparison unavailable' }, 404);

  for (const row of parsed.rows) {
    if (row.self) row.symbol = symbol;
  }
  const body: PeersBody = { ...parsed, profile: parseCompanyProfile(html ?? '') };
  pageCache.set(symbol, { at: Date.now(), body });
  return peersJson(body);
}

// Free reader for one concall, and for a four-call industry comparison.
// The browser cannot call the reader itself: a POST that carries an Origin
// is challenged. This function calls it with no Origin header.
//
// POST /api/macro?concallAi=read     { url, excerpt? }
// POST /api/macro?concallAi=compare  { symbol, company: [2], competitors: [2] }

const AI_URL = 'https://text.pollinations.ai/openai';
const readCache = new Map<string, { at: number; brief: AiBrief }>();
const READ_TTL = 24 * 3600 * 1000;

function aiJson(body: unknown, status = 200, cache = false): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json',
      'Cache-Control': cache ? 'public, max-age=86400' : 'no-store',
      'Access-Control-Allow-Origin': '*',
    },
  });
}

function allowedFilingUrl(raw: string): boolean {
  try {
    const u = new URL(raw);
    if (u.protocol !== 'https:') return false;
    const host = u.hostname.toLowerCase();
    return host === 'bseindia.com'
      || host.endsWith('.bseindia.com')
      || host === 'nseindia.com'
      || host.endsWith('.nseindia.com')
      || host === 'screener.in'
      || host.endsWith('.screener.in');
  } catch {
    return false;
  }
}

function retrySeconds(res: Response): number {
  const n = Number(res.headers.get('retry-after'));
  if (Number.isFinite(n) && n > 0) return Math.min(90, Math.ceil(n));
  return 45;
}

async function freeAi(system: string, user: string): Promise<{ text: string } | { retrySec: number } | null> {
  try {
    const res = await fetch(AI_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({
        model: 'openai-fast',
        messages: [
          { role: 'system', content: system },
          { role: 'user', content: user.slice(0, 14000) },
        ],
        stream: false,
      }),
      signal: AbortSignal.timeout(18_000),
    });
    if (res.status === 402 || res.status === 429) return { retrySec: retrySeconds(res) };
    if (!res.ok) return null;
    const json = await res.json() as { choices?: { message?: { content?: unknown } }[] };
    const content = json.choices?.[0]?.message?.content;
    return typeof content === 'string' && content.trim() ? { text: content } : null;
  } catch {
    return null;
  }
}

function sideOf(value: unknown): CompareSide | null {
  if (!value || typeof value !== 'object') return null;
  const row = value as Record<string, unknown>;
  const symbol = typeof row.symbol === 'string' ? row.symbol.trim().toUpperCase() : '';
  if (!PEERS_SYM.test(symbol)) return null;
  const summary = typeof row.summary === 'string' ? row.summary.replace(/\s+/g, ' ').trim().slice(0, 500) : '';
  if (summary.length < 20) return null;
  const period = typeof row.period === 'string' ? row.period.slice(0, 24) : null;
  const points = Array.isArray(row.points)
    ? row.points.filter((p): p is string => typeof p === 'string').map((p) => p.replace(/\s+/g, ' ').trim().slice(0, 180)).filter((p) => p.length > 8).slice(0, 4)
    : [];
  return { symbol, period, summary, points };
}

function sides(value: unknown, n: number): CompareSide[] | null {
  if (!Array.isArray(value) || value.length !== n) return null;
  const out: CompareSide[] = [];
  for (const item of value) {
    const side = sideOf(item);
    if (!side) return null;
    out.push(side);
  }
  return out;
}

async function readAi(request: Request): Promise<Response> {
  let body: { url?: unknown; excerpt?: unknown };
  try {
    body = await request.json() as { url?: unknown; excerpt?: unknown };
  } catch {
    return aiJson({ error: 'invalid body' }, 400);
  }
  const url = typeof body.url === 'string' ? body.url.trim() : '';
  if (!allowedFilingUrl(url)) return aiJson({ error: 'unsupported filing' }, 400);
  const hit = readCache.get(url);
  if (hit && Date.now() - hit.at < READ_TTL) return aiJson(hit.brief, 200, true);

  const pdf = await filingText(url);
  const transcript = pdf ? transcriptSlice(pdf) : '';
  const excerpt = typeof body.excerpt === 'string' ? body.excerpt.replace(/\s+/g, ' ').trim().slice(0, 8000) : '';
  const source = transcript.length >= 200 ? transcript : excerpt;
  const from: AiBrief['from'] = transcript.length >= 200 ? 'transcript' : 'extract';
  if (source.length < 80) return aiJson({ error: 'transcript unreadable' }, 404);

  const reply = await freeAi(READ_SYSTEM, `Source:\n${source}`);
  if (!reply) return aiJson({ error: 'reader unavailable' }, 502);
  if ('retrySec' in reply) return aiJson({ error: 'cooling', retrySec: reply.retrySec }, 429);
  const brief = parseAiBrief(reply.text, from);
  if (!brief) return aiJson({ error: 'reader returned an unusable brief' }, 502);
  readCache.set(url, { at: Date.now(), brief });
  return aiJson(brief, 200, true);
}

async function compareAi(request: Request): Promise<Response> {
  let body: { company?: unknown; competitors?: unknown };
  try {
    body = await request.json() as { company?: unknown; competitors?: unknown };
  } catch {
    return aiJson({ error: 'invalid body' }, 400);
  }
  const company = sides(body.company, 2);
  const competitors = sides(body.competitors, 2);
  if (!company || !competitors) return aiJson({ error: 'need two company calls and two competitor calls' }, 400);
  if (company[0].symbol !== company[1].symbol) return aiJson({ error: 'the two company calls must be the same symbol' }, 400);
  if (competitors[0].symbol === competitors[1].symbol || competitors.some((c) => c.symbol === company[0].symbol)) {
    return aiJson({ error: 'pick two other companies' }, 400);
  }
  const reply = await freeAi(COMPARE_SYSTEM, comparePrompt(company, competitors));
  if (!reply) return aiJson({ error: 'reader unavailable' }, 502);
  if ('retrySec' in reply) return aiJson({ error: 'cooling', retrySec: reply.retrySec }, 429);
  const compared = parseAiCompare(reply.text);
  if (!compared) return aiJson({ error: 'reader returned an unusable comparison' }, 502);
  return aiJson(compared);
}

export async function POST(request: Request): Promise<Response> {
  const mode = new URL(request.url).searchParams.get('concallAi');
  if (mode === 'read') return readAi(request);
  if (mode === 'compare') return compareAi(request);
  return aiJson({ error: 'unsupported' }, 404);
}

