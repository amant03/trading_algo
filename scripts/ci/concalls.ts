// Daily concall read.
//
// For each covered NSE symbol this pulls the company page on screener.in,
// downloads the latest transcript (and the previous one), the latest credit
// rating rationale, and the latest annual report when the file is small
// enough to read. Sentences are taken from those documents and grouped into
// what management says it will do, what it expects to endure, and the rest
// of a SWOT. Each filing is then matched to the stock's own news headlines
// and to the NSE price move versus Nifty over the next session and five
// sessions.
//
// The whole book is not re-read every night. A batch of never-read or stale
// names is read in full, and every transcript listed for that company is kept
// (a capped number of new PDFs per visit, the rest on the next pass). A watch
// batch only re-checks the page: a new transcript URL is read immediately,
// otherwise the stored read is kept and the price reaction is refreshed.
//
// Writes frontend/public/concalls.json and one small file per symbol at
// frontend/public/cc/{SYMBOL}.json — the stock page loads only its own file.
//
// Env:
//   CONCALL_PER_RUN     companies read this run (default 12)
//   CONCALL_CALLS       new transcripts to read per company (default 4)
//   CONCALL_TOP_N       keep the top N by market cap at MIN_CALLS quarters (default 500)
//   CONCALL_MIN_CALLS   read quarters every top-N name should carry (default 5)
//   CONCALL_WATCH       page re-checks of names already read (default 36)
//   CONCALL_STALE_DAYS  re-read a transcript after this many days (default 21)
//   CONCALL_POOL        companies read at the same time (default 3)
//   CONCALL_FAST        1 = skip annual-report and announcement PDFs
//   CONCALL_ONLY        comma-separated symbols (those are read in full)

import { mkdirSync, readFileSync, writeFileSync, existsSync } from 'fs';
import dns from 'dns';
import http from 'http';
import https from 'https';
import { join } from 'path';

// GitHub runners have IPv6. Screener's AAAA path fails immediately from
// those machines, so every company page came back empty. Force IPv4.
dns.setDefaultResultOrder('ipv4first');
import pdfParse from 'pdf-parse/lib/pdf-parse.js';
import { mergeConcallEntries, normalizeConcallEntry } from './concall-merge.ts';
import {
  isFilingError,
  loosenSlides,
  matchNews,
  mineProse,
  mineRating,
  parseAnnualLink,
  parseAnnouncements,
  quarterlyResultDoc,
  sectionsFromMined,
  selectConcallDocs,
  parseRatingLink,
  priceReaction,
  type MinedProse,
  type PriceMove,
  type PxBar,
  type Swot,
} from './concall-mine.ts';

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0 Safari/537.36';
const ENGINE = 10;
const PER_RUN = Math.max(0, Number(process.env.CONCALL_PER_RUN ?? 12));
const CALLS_PER = Math.max(1, Number(process.env.CONCALL_CALLS ?? 4));
// Coverage promise: every name inside the top TOP_N by market cap keeps at
// least MIN_CALLS read quarters on file. They are pulled forward in the queue
// until they do, instead of waiting on the 21-day staleness window.
const TOP_N = Math.max(0, Number(process.env.CONCALL_TOP_N ?? 500));
const MIN_CALLS = Math.max(1, Number(process.env.CONCALL_MIN_CALLS ?? 5));
const WATCH = Math.max(0, Number(process.env.CONCALL_WATCH ?? 36));
const STALE_DAYS = Math.max(1, Number(process.env.CONCALL_STALE_DAYS ?? 21));
const FAST = process.env.CONCALL_FAST === '1';
const POOL = Math.max(1, Math.min(6, Number(process.env.CONCALL_POOL ?? 3)));
const MAX_LISTED = 16;
const ONLY = (process.env.CONCALL_ONLY ?? '').split(',').map((s) => s.trim().toUpperCase()).filter(Boolean);
const PDF_MAX = 8 * 1024 * 1024;
const AR_MAX = 12 * 1024 * 1024;
const ANN_PDF_MAX = 1_200_000;
const READER = 'https://r.jina.ai/';
const READER_GAP = Math.max(0, Number(process.env.CONCALL_GAP_MS ?? 3200));

const PUBLIC = join(process.cwd(), 'frontend', 'public');
const OUT_FILE = join(PUBLIC, 'concalls.json');
const CC_DIR = join(PUBLIC, 'cc');
const ANALYSIS_FILE = join(PUBLIC, 'analysis.json');
const UNIVERSE_FILE = join(PUBLIC, 'universe.json');
const NEWS_FILE = join(PUBLIC, 'news.json');

interface CallBrief {
  period: string | null;
  url: string;
  eventDate: string | null;
  summary: string;
  highlights: string[];
  financials?: string[];
  outlook?: string[];
  risks?: string[];
  swot: Swot;
  tone: MinedProse['tone'];
  kind?: 'transcript' | 'presentation';
  /** companion links on the same Screener concall row (Documents tab) */
  pptUrl?: string | null;
  recUrl?: string | null;
  origin?: 'stockanalysis' | 'openrouter' | 'ai' | 'screener';
  source?: 'stockanalysis' | 'openrouter' | 'ai' | 'screener';
  sourceLabel?: string | null;
  sourceUrl?: string | null;
  quarter?: string | null;
  sections?: { heading: string; points: string[] }[];
  updatedAt?: string | null;
}

interface Impact {
  kind: 'concall' | 'annual-report' | 'credit-rating' | 'announcement';
  label: string;
  date: string | null;
  url: string;
  return1d: number | null;
  return5d: number | null;
  excess1d: number | null;
  excess5d: number | null;
  sessions: number;
  priceBefore: number | null;
  priceAfter: number | null;
}

interface Announcement {
  title: string;
  url: string;
  date: string | null;
  summary: string;
}

export interface ConcallEntry {
  symbol: string;
  name: string;
  checkedAt: string;
  readAt: string | null;
  engineVersion: number;
  origin?: 'stockanalysis' | 'openrouter' | 'ai' | 'screener';
  saCheckedAt?: string | null;
  aiCheckedAt?: string | null;
  latest: CallBrief | null;
  prior: CallBrief | null;
  calls: CallBrief[];
  quarterly?: { label: string; url: string; period: string | null } | null;
  attempts: Record<string, number>;
  pageSeen?: boolean;
  annual: { label: string; url: string; year: string | null; summary: string; highlights: string[] } | null;
  rating: { label: string; url: string; date: string | null; action: string; summary: string } | null;
  announcements: Announcement[];
  impacts: Impact[];
  newsMatches: { title: string; source: string; url: string; publishedAt: string; overlap: string; aroundFiling: boolean }[];
  transcriptUrl: string | null;
}

interface Store {
  generatedAt: string;
  engineVersion: number;
  universe: number;
  coverage: number;
  data: Record<string, ConcallEntry>;
}

interface StockRef {
  symbol: string;
  name: string;
  marketCap: number;
}

function httpGet(url: string, headers: Record<string, string>, timeoutMs: number, maxBytes: number, redirects = 0): Promise<{ status: number; body: Buffer } | null> {
  return new Promise((resolve) => {
    let settled = false;
    const finish = (v: { status: number; body: Buffer } | null) => {
      if (settled) return;
      settled = true;
      resolve(v);
    };
    const lib = url.startsWith('http:') ? http : https;
    const req = lib.get(url, { headers, timeout: timeoutMs, family: 4 }, (res) => {
      const status = res.statusCode ?? 0;
      const loc = res.headers.location;
      if (status >= 300 && status < 400 && loc && redirects < 4) {
        res.resume();
        const next = new URL(loc, url).toString();
        httpGet(next, headers, timeoutMs, maxBytes, redirects + 1).then(finish);
        return;
      }
      const chunks: Buffer[] = [];
      let size = 0;
      let tooBig = false;
      res.on('data', (c: Buffer) => {
        size += c.length;
        if (size > maxBytes) {
          tooBig = true;
          req.destroy();
          return;
        }
        chunks.push(c);
      });
      res.on('end', () => finish(tooBig ? null : { status, body: Buffer.concat(chunks) }));
      res.on('error', () => finish(null));
    });
    req.on('error', (err: Error) => {
      console.log(`concalls: net ${err.message} ${url.slice(0, 90)}`);
      finish(null);
    });
    req.on('timeout', () => {
      req.destroy();
      finish(null);
    });
  });
}

async function fetchBuf(url: string, timeoutMs: number, maxBytes: number): Promise<Buffer | null> {
  const res = await httpGet(url, { 'User-Agent': UA, Accept: '*/*', Referer: 'https://www.screener.in/' }, timeoutMs, maxBytes);
  if (!res || res.status < 200 || res.status >= 300) return null;
  return res.body;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

let readerChain: Promise<void> = Promise.resolve();
let lastWasLimit = false;

function paceReader(): Promise<void> {
  const run = readerChain.then(() => sleep(READER_GAP));
  readerChain = run.then(() => undefined, () => undefined);
  return run;
}

async function fetchText(url: string, timeoutMs = 25000, attempt = 0): Promise<string | null> {
  const viaReader = url.startsWith(READER);
  try {
    if (viaReader) await paceReader();
    const res = await httpGet(url, { 'User-Agent': UA, Accept: 'text/html' }, timeoutMs, 3_000_000);
    if (res?.status === 429 && viaReader && attempt < 4) {
      const backoff = 12000 * (attempt + 1);
      lastWasLimit = true;
      console.log(`concalls: reader busy, waiting ${Math.round(backoff / 1000)}s`);
      await sleep(backoff);
      return fetchText(url, timeoutMs, attempt + 1);
    }
    if (!res || res.status < 200 || res.status >= 300) {
      lastWasLimit = res?.status === 429;
      console.log(`concalls: HTTP ${res?.status ?? 'none'} ${url.slice(0, 90)}`);
      return null;
    }
    lastWasLimit = false;
    return res.body.toString('utf8');
  } catch {
    lastWasLimit = false;
    return null;
  }
}

let filingHostDown = process.env.CONCALL_READER === '1';

async function fetchAny(url: string, timeoutMs = 20000): Promise<string | null> {
  if (!filingHostDown && !url.startsWith(READER)) {
    const direct = await fetchText(url, Math.min(timeoutMs, 10000));
    if (direct && direct.length > 200) return direct;
    filingHostDown = true;
    console.log('concalls: filing host did not answer, reading documents through the text proxy');
  }
  const via = url.startsWith(READER) ? await fetchText(url, timeoutMs) : await fetchText(`${READER}${url}`, timeoutMs);
  return via ? readerText(via) : null;
}

function readerText(raw: string): string {
  const cut = raw.indexOf('Markdown Content:');
  return (cut >= 0 ? raw.slice(cut + 'Markdown Content:'.length) : raw).trim();
}

async function fetchPdfText(url: string, maxBytes: number): Promise<string | null> {
  if (!filingHostDown) {
    try {
      const buf = await fetchBuf(url, 15000, maxBytes);
      if (buf && buf.length >= 5 && buf.subarray(0, 4).toString() === '%PDF') {
        const parsed = await pdfParse(buf);
        const text = String(parsed.text ?? '')
          .replace(/ﬁ/g, 'fi')
          .replace(/ﬂ/g, 'fl')
          .replace(/[ \t]+/g, ' ')
          .trim();
        if (text.length > 200) return text;
      }
    } catch { /* fall through */ }
    filingHostDown = true;
    console.log('concalls: filing host did not answer, reading documents through the text proxy');
  }
  try {
    const via = await fetchText(`${READER}${url}`, 50000);
    if (!via) return null;
    const text = readerText(via);
    return text.length > 200 ? text : null;
  } catch {
    return null;
  }
}

function annualSlice(text: string): string {
  const idx = text.search(/management discussion|dear shareholder|chairman's letter|chairperson's letter/i);
  if (idx >= 0) return text.slice(idx, idx + 18000);
  return text.slice(0, 14000);
}

function emptySwot(): Swot {
  return { willDo: [], willEndure: [], strengths: [], weaknesses: [], opportunities: [], threats: [] };
}

function callKind(kind: 'transcript' | 'ppt'): CallBrief['kind'] {
  return kind === 'ppt' ? 'presentation' : 'transcript';
}

function blankCall(period: string | null, url: string, kind: CallBrief['kind'] = 'transcript', files?: Pick<CallBrief, 'pptUrl' | 'recUrl'>): CallBrief {
  return { period, url, eventDate: null, summary: '', highlights: [], swot: emptySwot(), tone: 'mixed', kind, ...files };
}

function quarterFromCallDate(iso: string | null, period: string | null): string | null {
  let year = 0;
  let month = 0;
  if (iso && /^\d{4}-\d{2}/.test(iso)) {
    year = Number(iso.slice(0, 4));
    month = Number(iso.slice(5, 7));
  } else if (period) {
    const m = period.match(/([A-Za-z]{3})[a-z]*\s+(\d{4})/);
    if (m) {
      const months = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
      month = months.indexOf(m[1].toLowerCase()) + 1;
      year = Number(m[2]);
    }
  }
  if (!year || !month) return null;
  // Indian result calendar: Jul-Aug calls report the Jun quarter (Q1),
  // Oct-Nov report Sep (Q2), Jan-Feb report Dec (Q3), Apr-May report Mar (Q4).
  let q: number;
  let fyFull: number;
  if (month >= 4 && month <= 5) { q = 4; fyFull = year; }
  else if (month >= 6 && month <= 8) { q = 1; fyFull = year + 1; }
  else if (month >= 9 && month <= 11) { q = 2; fyFull = year + 1; }
  else if (month === 12) { q = 3; fyFull = year + 1; }
  else if (month <= 2) { q = 3; fyFull = year; }
  else { q = 4; fyFull = year - 1; }
  return `Q${q} FY${String(fyFull % 100).padStart(2, '0')}`;
}

function toBrief(period: string | null, url: string, mined: MinedProse, kind: CallBrief['kind'], files?: Pick<CallBrief, 'pptUrl' | 'recUrl'>): CallBrief {
  const sections = sectionsFromMined(mined);
  return {
    period,
    url,
    eventDate: mined.eventDate,
    summary: mined.summary,
    highlights: mined.highlights,
    ...(mined.financials?.length ? { financials: mined.financials } : {}),
    ...(mined.outlook?.length ? { outlook: mined.outlook } : {}),
    ...(mined.risks?.length ? { risks: mined.risks } : {}),
    ...(sections.length ? { sections } : {}),
    origin: 'screener',
    source: 'screener',
    sourceLabel: 'Transcript extract',
    quarter: quarterFromCallDate(mined.eventDate, period),
    updatedAt: new Date().toISOString(),
    swot: mined.swot,
    tone: mined.tone,
    kind,
    ...files,
  };
}

function impactOf(kind: Impact['kind'], label: string, url: string, date: string | null, stock: PxBar[], market: PxBar[]): Impact {
  const px: PriceMove = priceReaction(stock, market, date);
  return {
    kind, label, date, url,
    return1d: px.return1d,
    return5d: px.return5d,
    excess1d: px.excess1d,
    excess5d: px.excess5d,
    sessions: px.sessions,
    priceBefore: px.priceBefore,
    priceAfter: px.priceAfter,
  };
}

async function loadBars(ticker: string): Promise<PxBar[]> {
  try {
    const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(ticker)}?interval=1d&range=1y`;
    const res = await httpGet(url, { 'User-Agent': UA, Accept: 'application/json' }, 15000, 4_000_000);
    if (!res || res.status < 200 || res.status >= 300) return [];
    const json = JSON.parse(res.body.toString('utf8')) as {
      chart?: { result?: { timestamp?: number[]; indicators?: { quote?: { close?: (number | null)[] }[] } }[] };
    };
    const result = json.chart?.result?.[0];
    const ts = result?.timestamp ?? [];
    const closes = result?.indicators?.quote?.[0]?.close ?? [];
    const out: PxBar[] = [];
    for (let i = 0; i < ts.length; i++) {
      const c = closes[i];
      if (c == null || !Number.isFinite(c)) continue;
      const day = new Intl.DateTimeFormat('en-CA', {
        timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit',
      }).format(new Date(ts[i] * 1000));
      out.push({ day, c });
    }
    return out;
  } catch {
    return [];
  }
}

function loadStore(): Store | null {
  if (!existsSync(OUT_FILE)) return null;
  try {
    const raw = JSON.parse(readFileSync(OUT_FILE, 'utf8')) as Store;
    if (!raw?.data) return null;
    // Heal legacy/bad entries: a placeholder call with an empty summary must
    // never stay as `latest` (validate-artifacts rejects it and blocks every
    // publish until the symbol happens to be re-read).
    for (const [sym, entry] of Object.entries(raw.data)) {
      raw.data[sym] = normalizeConcallEntry(entry) as ConcallEntry;
    }
    return raw;
  } catch {
    return null;
  }
}

function loadStocks(): StockRef[] {
  const out = new Map<string, StockRef>();
  if (existsSync(ANALYSIS_FILE)) {
    try {
      const raw = JSON.parse(readFileSync(ANALYSIS_FILE, 'utf8')) as {
        stocks?: Record<string, { name?: string; marketCap?: number }>;
      };
      for (const [sym, e] of Object.entries(raw.stocks ?? {})) {
        if (!sym) continue;
        // analysis.json stores rupees, universe.json stores crores. Ranking a
        // mixed list floated every analysis name above every universe name
        // regardless of actual size.
        const rupees = Number(e?.marketCap) || 0;
        out.set(sym, { symbol: sym, name: e?.name || sym, marketCap: rupees / 1e7 });
      }
    } catch { /* ignore */ }
  }
  if (existsSync(UNIVERSE_FILE)) {
    try {
      const raw = JSON.parse(readFileSync(UNIVERSE_FILE, 'utf8')) as {
        stocks?: { symbol?: string; name?: string; mktCap?: number; marketCap?: number }[];
      };
      for (const s of raw.stocks ?? []) {
        if (!s.symbol || out.has(s.symbol)) continue;
        out.set(s.symbol, { symbol: s.symbol, name: s.name || s.symbol, marketCap: Number(s.mktCap ?? s.marketCap) || 0 });
      }
    } catch { /* ignore */ }
  }
  return [...out.values()];
}

function loadNews(): Record<string, { title: string; source: string; url: string; publishedAt: string }[]> {
  if (!existsSync(NEWS_FILE)) return {};
  try {
    const raw = JSON.parse(readFileSync(NEWS_FILE, 'utf8')) as {
      items?: Record<string, { title: string; source: string; url: string; publishedAt: string }[]>;
    };
    return raw.items ?? {};
  } catch {
    return {};
  }
}

function ignoreTokens(name: string, symbol: string): string[] {
  return name
    .split(/[\s.]+/)
    .map((t) => t.toLowerCase())
    .filter((t) => t.length > 2 && !/^(ltd|limited|the|and|company)$/.test(t))
    .concat(symbol.toLowerCase());
}

function cleanEntities(text: string): string {
  return text
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&nbsp;/g, ' ')
    .replace(/&#x([0-9a-f]+);/gi, (_, hex: string) => String.fromCodePoint(Number.parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, dec: string) => String.fromCodePoint(Number(dec)));
}

function cleanDeep(value: unknown): unknown {
  if (typeof value === 'string') return cleanEntities(value);
  if (Array.isArray(value)) return value.map(cleanDeep);
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [key, item] of Object.entries(value as Record<string, unknown>)) out[key] = cleanDeep(item);
    return out;
  }
  return value;
}

function writeOutputs(store: Store): void {
  mkdirSync(CC_DIR, { recursive: true });
  for (const [sym, entry] of Object.entries(store.data)) {
    store.data[sym] = cleanDeep(normalizeConcallEntry(entry)) as ConcallEntry;
  }
  writeFileSync(OUT_FILE, JSON.stringify(store));
  for (const [sym, entry] of Object.entries(store.data)) {
    const body = JSON.stringify({ generatedAt: store.generatedAt, ...entry });
    writeFileSync(join(CC_DIR, `${encodeURIComponent(sym)}.json`), body);
  }
}

function buildImpacts(entry: Pick<ConcallEntry, 'latest' | 'prior' | 'calls' | 'annual' | 'rating' | 'announcements'>, stock: PxBar[], market: PxBar[]): Impact[] {
  const impacts: Impact[] = [];
  const calls = entry.calls?.length
    ? entry.calls
    : [entry.latest, entry.prior].filter((c): c is CallBrief => Boolean(c));
  for (const call of calls) {
    if (!call.eventDate && !call.summary) continue;
    const label = call.period ? `Concall ${call.period}` : 'Concall';
    impacts.push(impactOf('concall', label, call.url, call.eventDate, stock, market));
    if (impacts.length >= 8) return impacts;
  }
  if (entry.rating?.date) impacts.push(impactOf('credit-rating', entry.rating.label, entry.rating.url, entry.rating.date, stock, market));
  for (const a of entry.announcements) {
    if (!a.date) continue;
    impacts.push(impactOf('announcement', a.title, a.url, a.date, stock, market));
    if (impacts.length >= 8) break;
  }
  return impacts.slice(0, 8);
}

let screenerDown = false;

async function companyPage(symbol: string): Promise<string | null> {
  const symbolPath = encodeURIComponent(symbol);
  // The text proxy truncates the company page before the concall list, so a
  // direct read is the one that actually contains the documents. The proxy is
  // only the fallback when Screener itself does not answer.
  if (!screenerDown) {
    for (const url of [
      `https://www.screener.in/company/${symbolPath}/consolidated/`,
      `https://www.screener.in/company/${symbolPath}/`,
    ]) {
      const html = await fetchText(url, 15000);
      if (html && (html.includes('documents concalls') || html.includes('Annual Report') || html.includes('>Announcements<'))) return html;
    }
    screenerDown = true;
    console.log('concalls: screener did not answer, reading pages through the text proxy');
  }
  const via = await fetchText(`${READER}https://www.screener.in/company/${symbolPath}/`, 45000);
  if (via && /documents concalls|\[Transcript\]|\[PPT\]|Earnings Call Transcript|Annual Report/i.test(via)) return via;
  return null;
}

async function readSymbol(
  ref: StockRef,
  market: PxBar[],
  news: { title: string; source: string; url: string; publishedAt: string }[],
  previous: ConcallEntry | null,
  full: boolean,
): Promise<ConcallEntry | null> {
  const html = await companyPage(ref.symbol);
  if (!html || html.length < 2000) return null;

  let links = selectConcallDocs(html).slice(0, MAX_LISTED);
  const anns = parseAnnouncements(html);
  // No Screener concall row at all (holding companies and similar): fall back
  // to the quarterly financial-results filing so the tab still has a read.
  if (!links.length) {
    const fallback = quarterlyResultDoc(anns);
    if (fallback) links = [fallback];
  }
  const annual = parseAnnualLink(html);
  const ratingLink = parseRatingLink(html);
  const transcriptUrl = links[0]?.url ?? null;

  const previousCalls = previous?.calls?.length
    ? previous.calls
    : [previous?.latest, previous?.prior].filter((c): c is CallBrief => Boolean(c?.url));
  const byUrl = new Map(previousCalls.map((c) => [c.url, c]));
  const attempts: Record<string, number> = { ...(previous?.attempts ?? {}) };

  let annualOut = previous?.annual ?? null;
  let ratingOut = previous?.rating ?? null;
  const announcements: Announcement[] = anns.map((a) => {
    const old = previous?.announcements.find((p) => p.url === a.url);
    // Screener's own one-line note is the summary when it has one; the mined
    // PDF line is only a fallback (it is often the letterhead address).
    return { ...a, summary: a.summary || (old?.summary && old.summary !== a.title ? old.summary : a.title) };
  });

  const shouldRead = full || transcriptUrl !== (previous?.transcriptUrl ?? null) || !previous?.latest || (previous?.engineVersion ?? 0) < ENGINE;
  let minedNow = 0;
  const calls: CallBrief[] = [];
  const engineStale = (previous?.engineVersion ?? 0) < ENGINE;
  if (shouldRead) {
    for (const link of links) {
      // An engine bump (or a legacy extract without section cards) re-mines
      // calls that lack structured sections. Calls past the per-run cap keep
      // whatever readable data they already had instead of being blanked, and
      // unfinished-call / missing-section checks pull them forward next run.
      const cached = byUrl.get(link.url);
      const cachedUsable = Boolean(cached?.summary && !isFilingError(cached.summary));
      const needsUpgrade =
        engineStale ||
        (cachedUsable
          && !(cached!.sections?.length)
          && cached!.origin !== 'stockanalysis'
          && cached!.source !== 'stockanalysis');
      const kind = callKind(link.kind);
      // Companion links ride on the row so the Documents tab can show
      // Transcript / PPT / REC like Screener does.
      const files = { pptUrl: link.pptUrl ?? null, recUrl: link.recUrl ?? null };
      if (cachedUsable && !needsUpgrade) {
        calls.push({ ...cached!, period: link.period ?? cached!.period, kind, ...files });
        continue;
      }
      if ((needsUpgrade ? 0 : (attempts[link.url] ?? 0)) >= 2 || minedNow >= CALLS_PER) {
        calls.push(cachedUsable
          ? { ...cached!, period: link.period ?? cached!.period, kind, ...files }
          : cached
            ? { ...cached, period: link.period ?? cached.period, kind, ...files }
            : blankCall(link.period, link.url, kind, files));
        continue;
      }
      minedNow += 1;
      const text = await fetchPdfText(link.url, PDF_MAX);
      if (!text || isFilingError(text)) {
        if (!lastWasLimit) attempts[link.url] = (attempts[link.url] ?? 0) + 1;
        calls.push(cachedUsable
          ? { ...cached!, period: link.period ?? cached!.period, kind, ...files }
          : blankCall(link.period, link.url, kind, files));
        if (lastWasLimit) {
          for (const rest of links.slice(links.indexOf(link) + 1)) {
            const kept = byUrl.get(rest.url);
            const restFiles = { pptUrl: rest.pptUrl ?? null, recUrl: rest.recUrl ?? null };
            calls.push(kept?.summary && !isFilingError(kept.summary)
              ? { ...kept, period: rest.period ?? kept.period, kind: callKind(rest.kind), ...restFiles }
              : blankCall(rest.period, rest.url, callKind(rest.kind), restFiles));
          }
          break;
        }
        continue;
      }
      const mined = mineProse(link.kind === 'ppt' ? loosenSlides(text) : text);
      calls.push(mined.summary && !isFilingError(mined.summary)
        ? toBrief(link.period, link.url, mined, kind, files)
        : (cachedUsable
            ? { ...cached!, period: link.period ?? cached!.period, kind, ...files }
            : blankCall(link.period, link.url, kind, files)));
    }
    if (ratingLink) {
      const page = await fetchAny(ratingLink.url);
      const mined = page ? mineRating(page) : { action: 'update', summary: '' };
      ratingOut = {
        label: ratingLink.label,
        url: ratingLink.url,
        date: ratingLink.date,
        action: mined.summary ? mined.action : (previous?.rating?.action ?? mined.action),
        // Do not resurrect a stored summary that is really page navigation.
        summary: mined.summary
          || (previous?.rating?.summary && !/skip to main content|leadership icra|the icra group|careers life|know more|helpdesk/i.test(previous.rating.summary)
            ? previous.rating.summary
            : ''),
      };
    } else {
      // No Screener credit-ratings section: a Reg-30 credit-rating
      // announcement is the next best source for the same slot.
      const ratingAnn = announcements.find((a) => /credit rating/i.test(a.title));
      if (ratingAnn) {
        const page = await fetchAny(ratingAnn.url);
        const mined = page ? mineRating(page) : { action: 'update', summary: '' };
        if (mined.summary) {
          ratingOut = {
            label: 'Credit rating',
            url: ratingAnn.url,
            date: ratingAnn.date,
            action: mined.action,
            summary: mined.summary,
          };
        }
      }
    }
    if (annual) {
      const same = previous?.annual?.url === annual.url ? previous.annual : null;
      if (FAST) {
        annualOut = same ?? {
          label: annual.label,
          url: annual.url,
          year: annual.year,
          summary: '',
          highlights: [],
        };
      } else if (!same) {
        const arText = await fetchPdfText(annual.url, AR_MAX);
        const mined = arText ? mineProse(annualSlice(arText)) : null;
        annualOut = {
          label: annual.label,
          url: annual.url,
          year: annual.year,
          summary: mined?.summary ?? '',
          highlights: mined?.highlights.slice(0, 4) ?? [],
        };
      }
    }
    if (!FAST) {
      const freshAnn = announcements.filter((a) => a.summary === a.title && a.url !== transcriptUrl).slice(0, 2);
      for (const a of freshAnn) {
        const blob = await fetchPdfText(a.url, ANN_PDF_MAX);
        if (!blob) continue;
        const line = mineProse(blob.slice(0, 8000)).highlights[0];
        // Letterhead lines (addresses, phone numbers) are not summaries.
        if (line && !/highway|registered office|regd\.?\s+office|tel\.?:|fax|e-?mail|pin code|\d{6}\b.*(?:india|mumbai|delhi)/i.test(line)) a.summary = line;
      }
    }
  } else {
    // Not re-reading the PDFs this pass, but the companion files on each
    // Screener row (quarterly deck, recording) are cheap to refresh by URL.
    const linkByUrl = new Map(links.map((l) => [l.url, l]));
    calls.push(...previousCalls.map((c) => {
      const link = linkByUrl.get(c.url);
      if (!link) return c;
      return {
        ...c,
        period: link.period ?? c.period,
        kind: callKind(link.kind),
        pptUrl: link.pptUrl ?? null,
        recUrl: link.recUrl ?? null,
      };
    }));
  }

  const quarterlyCall = calls.find((c) => c.pptUrl) ?? calls.find((c) => c.kind === 'presentation');
  const quarterly = quarterlyCall
    ? {
        label: `Quarterly report${quarterlyCall.period ? ` ${quarterlyCall.period}` : ''}`,
        url: quarterlyCall.pptUrl ?? quarterlyCall.url,
        period: quarterlyCall.period,
      }
    : (previous?.quarterly ?? null);

  const withText = calls.filter((c) => c.summary);
  const latest = withText[0] ?? null;
  const prior = withText[1] ?? null;
  const readAt = withText.length
    ? (minedNow > 0 ? new Date().toISOString() : (previous?.readAt ?? new Date().toISOString()))
    : (previous?.readAt ?? null);

  const stock = await loadBars(`${ref.symbol}.NS`);
  const impacts = buildImpacts({ latest, prior, calls, annual: annualOut, rating: ratingOut, announcements }, stock, market);
  const prose = [latest?.summary, ...(latest?.highlights ?? [])].filter(Boolean).join(' ');
  const newsMatches = matchNews(prose, news, latest?.eventDate ?? null, ignoreTokens(ref.name, ref.symbol));

  return {
    symbol: ref.symbol,
    name: ref.name,
    checkedAt: new Date().toISOString(),
    readAt,
    engineVersion: shouldRead ? ENGINE : (previous?.engineVersion ?? ENGINE),
    latest,
    prior,
    calls,
    quarterly,
    attempts,
    pageSeen: true,
    annual: annualOut,
    rating: ratingOut,
    announcements,
    impacts,
    newsMatches,
    transcriptUrl,
  };
}

async function main(): Promise<void> {
  if (process.argv.includes('--split-only')) {
    const store = loadStore();
    if (!store) {
      console.log('concalls: no store to split');
      return;
    }
    store.generatedAt = store.generatedAt || new Date().toISOString();
    writeOutputs(store);
    console.log(`concalls: split ${Object.keys(store.data).length} symbols`);
    return;
  }

  const stocks = loadStocks();
  const bySym = new Map(stocks.map((s) => [s.symbol, s]));
  for (const sym of ONLY) {
    if (!bySym.has(sym)) bySym.set(sym, { symbol: sym, name: sym, marketCap: 0 });
  }
  const universe = [...bySym.values()];
  const prev = loadStore();
  const data: Record<string, ConcallEntry> = { ...(prev?.data ?? {}) };
  const news = loadNews();
  const staleBefore = Date.now() - STALE_DAYS * 86_400_000;

  // The top TOP_N names by market cap, biggest first. These carry the
  // coverage promise: each keeps MIN_CALLS read quarters on file.
  const topTier = new Set(
    [...universe]
      .sort((a, b) => b.marketCap - a.marketCap)
      .slice(0, TOP_N)
      .map((s) => s.symbol),
  );
  const readQuarters = (e?: ConcallEntry): number =>
    (e?.calls ?? []).filter((c) => c.summary && !isFilingError(c.summary)).length;
  const shortOfCoverage = (e?: ConcallEntry): boolean => readQuarters(e) < MIN_CALLS;

  const isStockAnalysisOwned = (entry?: ConcallEntry): boolean => {
    if (!entry) return false;
    const meta = entry as ConcallEntry & { origin?: string };
    if (meta.origin === 'stockanalysis') return true;
    return (entry.calls ?? []).some((c) => {
      const m = c as unknown as { source?: string; origin?: string };
      return m.source === 'stockanalysis' || m.origin === 'stockanalysis';
    });
  };

  const needsFull = (s: StockRef): boolean => {
    const old = data[s.symbol];
    if (!old) return true;
    // StockAnalysis-backed entries are owned by concalls-stockanalysis.ts;
    // a Screener pass would only overwrite their richer Quartr summaries.
    if (!ONLY.length && isStockAnalysisOwned(old)) return false;
    if ((old.engineVersion ?? 0) < ENGINE) return true;
    // Legacy extract rows that predate structured section cards are upgraded
    // even after the entry-level engine version has moved on.
    const needsSections = (old.calls ?? []).some((c) => {
      const meta = c as unknown as { origin?: string; source?: string; sections?: unknown[] };
      return Boolean(c.summary && !isFilingError(c.summary))
        && !(meta.sections?.length)
        && meta.origin !== 'stockanalysis'
        && meta.source !== 'stockanalysis';
    });
    if (needsSections) return true;
    // A top-N name below its quarterly coverage is due now, whatever the
    // staleness window says — otherwise it sits at whatever the first pass
    // happened to read.
    if (topTier.has(s.symbol) && shortOfCoverage(old)) return true;
    const unfinished = (old.calls ?? []).some((c) => c.url && !c.summary && (old.attempts?.[c.url] ?? 0) < 2);
    if (unfinished) return true;
    // A name with no transcript is retried after two days, not every night.
    if (old.latest?.summary && isFilingError(old.latest.summary)) return true;
    if ((old.calls ?? []).some((c) => c.summary && isFilingError(c.summary))) return true;
    if (!old.latest) {
      const sawPage = Boolean(
        old.pageSeen
        || (old.announcements?.length ?? 0) > 0
        || old.annual
        || old.rating
        || (old.calls?.length ?? 0) > 0,
      );
      // A rate-limit miss stores nothing. Those names are tried again next run.
      if (!sawPage) return true;
      const age = Date.now() - new Date(old.checkedAt).getTime();
      return !(age >= 0) || age > 2 * 86_400_000;
    }
    if (!old.readAt) return true;
    return new Date(old.readAt).getTime() < staleBefore;
  };

  let fullList: StockRef[];
  let watchList: StockRef[];
  if (ONLY.length) {
    fullList = ONLY.map((sym) => bySym.get(sym)!);
    watchList = [];
  } else {
    const ranked = [...universe].sort((a, b) => {
      const ea = data[a.symbol];
      const eb = data[b.symbol];
      // Top-N names short of their coverage jump the queue, then the rest
      // follow: nothing on file, oldest re-read, biggest first.
      const pa = topTier.has(a.symbol) && shortOfCoverage(ea) ? 0 : 1;
      const pb = topTier.has(b.symbol) && shortOfCoverage(eb) ? 0 : 1;
      if (pa !== pb) return pa - pb;
      const emptyA = ea?.latest ? 1 : 0;
      const emptyB = eb?.latest ? 1 : 0;
      if (emptyA !== emptyB) return emptyA - emptyB;
      const ta = ea?.readAt ? new Date(ea.readAt).getTime() : 0;
      const tb = eb?.readAt ? new Date(eb.readAt).getTime() : 0;
      if (ta !== tb) return ta - tb;
      return b.marketCap - a.marketCap;
    });
    const due = ranked.filter(needsFull);
    const expand = due.filter((s) => data[s.symbol]?.latest);
    const fresh = due.filter((s) => !data[s.symbol]?.latest);
    // Coverage work is not maintenance: a top-N name still short of MIN_CALLS
    // quarters is exempt from the expand cap, so deepening the top of the book
    // cannot be starved by the breadth pass.
    const mustExpand = expand.filter((s) => topTier.has(s.symbol) && shortOfCoverage(data[s.symbol]));
    const mustSet = new Set(mustExpand.map((s) => s.symbol));
    const otherExpand = expand.filter((s) => !mustSet.has(s.symbol));
    const expandSlots = Math.min(otherExpand.length, Math.max(4, Math.floor(PER_RUN / 6)));
    fullList = [...mustExpand, ...otherExpand.slice(0, expandSlots), ...fresh].slice(0, PER_RUN);
    const fullSet = new Set(fullList.map((s) => s.symbol));
    watchList = ranked
      .filter((s) => !fullSet.has(s.symbol) && data[s.symbol]?.latest && !isStockAnalysisOwned(data[s.symbol]))
      .sort((a, b) => (data[a.symbol]?.checkedAt ?? '').localeCompare(data[b.symbol]?.checkedAt ?? ''))
      .slice(0, WATCH);
  }

  console.log(`concalls: universe ${universe.length} · full ${fullList.length} · watch ${watchList.length}`);
  const market = await loadBars('^NSEI');
  console.log(`concalls: nifty bars ${market.length}`);

  const save = () => {
    const coverage = Object.values(data).filter((d) => d.latest).length;
    writeOutputs({
      generatedAt: new Date().toISOString(),
      engineVersion: ENGINE,
      universe: universe.length,
      coverage,
      data,
    });
  };

  let done = 0;
  let saving: Promise<void> = Promise.resolve();
  const saveSoon = () => {
    saving = saving.then(() => save()).catch((err) => {
      console.log(`concalls: save FAILED ${err instanceof Error ? err.message.slice(0, 80) : err}`);
    });
  };
  let cursor = 0;
  async function worker(): Promise<void> {
    while (cursor < fullList.length) {
      const ref = fullList[cursor];
      cursor += 1;
      try {
        const entry = await readSymbol(ref, market, news[ref.symbol] ?? [], data[ref.symbol] ?? null, true);
        if (!entry) {
          console.log(`concalls: ${ref.symbol} page unavailable — keeping previous`);
        } else {
          data[ref.symbol] = mergeConcallEntries(data[ref.symbol], entry) as unknown as ConcallEntry;
          const ready = entry.calls.filter((c) => c.summary).length;
          const tone = entry.latest?.tone ?? 'no transcript';
          console.log(`concalls: ${ref.symbol} ${entry.latest?.period ?? 'no call'} ${tone} calls ${ready}/${entry.calls.length} impacts ${entry.impacts.length} news ${entry.newsMatches.length}`);
        }
      } catch (err) {
        console.log(`concalls: ${ref.symbol} FAILED ${err instanceof Error ? err.message.slice(0, 100) : err}`);
      }
      done += 1;
      if (done % 4 === 0) saveSoon();
    }
  }
  await Promise.all(Array.from({ length: Math.min(POOL, Math.max(fullList.length, 1)) }, () => worker()));
  await saving;

  let upgrades = 0;
  for (const ref of watchList) {
    try {
      const old = data[ref.symbol];
      const html = await companyPage(ref.symbol);
      const latestUrl = html ? selectConcallDocs(html)[0]?.url ?? null : null;
      const changed = Boolean(latestUrl && latestUrl !== old?.transcriptUrl);
      if (changed && upgrades < 6) {
        upgrades += 1;
        const entry = await readSymbol(ref, market, news[ref.symbol] ?? [], old ?? null, true);
        if (entry) {
          data[ref.symbol] = mergeConcallEntries(old, entry) as unknown as ConcallEntry;
          console.log(`concalls: ${ref.symbol} new transcript ${entry.latest?.period ?? ''}`);
        }
      } else if (old && html) {
        const anns = parseAnnouncements(html).map((a) => {
          const kept = old.announcements.find((p) => p.url === a.url);
          return { ...a, summary: kept?.summary || a.title };
        });
        const stock = await loadBars(`${ref.symbol}.NS`);
        data[ref.symbol] = {
          ...old,
          announcements: anns.length ? anns : old.announcements,
          impacts: buildImpacts({ ...old, announcements: anns.length ? anns : old.announcements }, stock, market),
          newsMatches: matchNews(
            [old.latest?.summary, ...(old.latest?.highlights ?? [])].join(' '),
            news[ref.symbol] ?? [],
            old.latest?.eventDate ?? null,
            ignoreTokens(ref.name, ref.symbol),
          ),
          checkedAt: new Date().toISOString(),
        };
        console.log(`concalls: ${ref.symbol} watch prices refreshed`);
      }
    } catch (err) {
      console.log(`concalls: ${ref.symbol} watch FAILED ${err instanceof Error ? err.message.slice(0, 80) : err}`);
    }
  }

  save();
  const coverage = Object.values(data).filter((d) => d.latest).length;
  console.log(`concalls: done · coverage ${coverage}/${universe.length}`);
}

main().catch((err) => {
  console.error('concalls failed:', err instanceof Error ? err.message : err);
  process.exitCode = 1;
});
