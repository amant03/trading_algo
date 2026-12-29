// StockAnalysis.com earnings-call summary ingestion.
//
// For every NSE company in our universe that StockAnalysis.com lists
// transcripts for (their public transcripts sitemap gives the full index)
// this reads the "Full Summary" view of each earnings call:
//
//   https://stockanalysis.com/quote/nse/RELIANCE/transcripts/707594-q2-26-27/?type=summary
//
// and parses the structured Quartr summary (Executive summary, Financial
// highlights, Outlook and guidance, Segment performance, Key financial ratios
// and metrics, Risk factors and uncertainties, Significant events and
// developments, Capital allocation and financing, Notes to the financial
// statements, Market and industry conditions) into our concall store format.
//
// Writes:
//   frontend/public/concalls.json       (merged entries — source "stockanalysis")
//   frontend/public/cc/{SYMBOL}.json    (per-symbol file the stock page loads)
//
// Incremental: transcript ids already stored for a symbol are skipped; a
// symbol whose stored list is current and checked within SA_STALE_DAYS is not
// re-fetched. Always merges into existing entries so Screener metadata
// (annual report, rating, announcements) is preserved.
//
// Env:
//   SA_ONLY            comma-separated symbols (targeted runs, bypass stale check)
//   SA_PER_RUN         max symbols processed this run (default 0 = all needing work)
//   SA_STALE_DAYS      re-check a symbol's transcript list after this many days (default 7)
//   SA_CONCURRENCY     parallel symbols in flight (default 3)
//   SA_DELAY_MS        delay between HTTP requests per worker (default 200)
//   SA_SITEMAP_FILE    optional local JSON array of sitemap <loc> urls (cache)
//   SA_MAX_PER_SYMBOL  cap transcripts fetched per symbol (default 0 = all; newest first)

import { mkdirSync, readFileSync, writeFileSync, existsSync } from 'fs';
import { join } from 'path';
import {
  blankEntry,
  mergeConcallEntries,
  mergeCalls,
  type ConcallBriefLike,
  type ConcallEntryLike,
  type ConcallSectionLike,
} from './concall-merge.ts';

const UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0 Safari/537.36';
const ENGINE_VERSION = 10;
const PUBLIC = join(process.cwd(), 'frontend', 'public');
const OUT_FILE = join(PUBLIC, 'concalls.json');
const CC_DIR = join(PUBLIC, 'cc');
const UNIVERSE_FILE = join(PUBLIC, 'universe.json');
const ANALYSIS_FILE = join(PUBLIC, 'analysis.json');
const SITEMAP_BASE = 'https://stockanalysis.com/sitemaps/transcripts/transcripts';
const SITEMAP_PARTS = 5;

function envNum(name: string, fallback: number): number {
  const raw = (process.env[name] ?? '').trim();
  if (!raw) return fallback;
  const n = Number(raw);
  return Number.isFinite(n) ? n : fallback;
}
const ONLY = (process.env.SA_ONLY ?? '').split(',').map((s) => s.trim().toUpperCase()).filter(Boolean);
const PER_RUN = Math.max(0, Math.floor(envNum('SA_PER_RUN', 0)));
const STALE_DAYS = Math.max(1, envNum('SA_STALE_DAYS', 7));
const FAILED_RETRY_DAYS = Math.max(1, envNum('SA_FAILED_RETRY_DAYS', 14));
const CONCURRENCY = Math.max(1, Math.min(8, Math.floor(envNum('SA_CONCURRENCY', 1))));
const DELAY_MS = Math.max(0, envNum('SA_DELAY_MS', 1800));
const MAX_PER_SYMBOL = Math.max(0, Math.floor(envNum('SA_MAX_PER_SYMBOL', 0)));
const COOLDOWN_MS = Math.max(1000, envNum('SA_COOLDOWN_MS', 45000));
const SITEMAP_FILE = (process.env.SA_SITEMAP_FILE ?? '').trim();

interface Store {
  generatedAt: string;
  engineVersion: number;
  universe: number;
  coverage: number;
  data: Record<string, ConcallEntryLike>;
  /** Per-symbol transcript ids that failed (404/no summary) — last attempt ISO time. */
  saFailed?: Record<string, Record<string, string>>;
  [key: string]: unknown;
}

interface UniverseStock {
  symbol: string;
  name: string;
  exchange?: string;
  mktCap?: number | null;
}

interface TranscriptRef {
  saId: string;
  slug: string;
  saSym: string;
  path: string;
}

interface SymPlan {
  symbol: string;
  name: string;
  marketCap: number;
  saSym: string;
  transcripts: TranscriptRef[];
}

// ---- HTML helpers -----------------------------------------------------------

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function decodeEntities(s: string): string {
  return s
    .replace(/<[^>]+>/g, ' ')
    .replace(/&#x([0-9a-f]+);/gi, (_m, h: string) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_m, d: string) => String.fromCodePoint(Number(d)))
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/\s+/g, ' ')
    .trim();
}

let cooldownUntil = 0;
let cooldownLevel = 0;

async function paceGate(): Promise<void> {
  while (Date.now() < cooldownUntil) {
    const wait = Math.min(cooldownUntil - Date.now(), 10_000);
    await sleep(wait);
  }
}

function noteChallenge(): void {
  cooldownLevel = Math.min(5, cooldownLevel + 1);
  const wait = Math.min(15 * 60_000, COOLDOWN_MS * Math.pow(2, cooldownLevel - 1));
  cooldownUntil = Math.max(cooldownUntil, Date.now() + wait);
  console.log(`concalls-sa: StockAnalysis rate-limited (challenge) — cooling down ${Math.round(wait / 1000)}s (level ${cooldownLevel})`);
}

async function fetchHtml(url: string, attempts = 5): Promise<string | null> {
  for (let attempt = 0; attempt < attempts; attempt++) {
    await paceGate();
    try {
      const res = await fetch(url, {
        headers: { 'User-Agent': UA, Accept: 'text/html,application/xhtml+xml' },
        signal: AbortSignal.timeout(25000),
      });
      if (res.status === 429 || res.status >= 500) {
        const retryAfter = Number(res.headers.get('retry-after'));
        const wait = Number.isFinite(retryAfter) && retryAfter > 0 ? retryAfter * 1000 : 5000 * (attempt + 1);
        await sleep(wait);
        continue;
      }
      if (res.status === 404) return null;
      if (res.status === 403 || res.status === 503) {
        // We do not bypass anti-bot controls — back off and retry later.
        noteChallenge();
        continue;
      }
      if (!res.ok) return null;
      const text = await res.text();
      if (/just a moment|challenge-platform|cf-browser-verification/i.test(text.slice(0, 2000))) {
        noteChallenge();
        continue;
      }
      cooldownLevel = Math.max(0, cooldownLevel - 1);
      return text;
    } catch {
      await sleep(3000 * (attempt + 1));
    }
  }
  return null;
}

// ---- sitemap index ----------------------------------------------------------

async function loadSitemapLocs(): Promise<string[]> {
  if (SITEMAP_FILE && existsSync(SITEMAP_FILE)) {
    try {
      const cached = JSON.parse(readFileSync(SITEMAP_FILE, 'utf8')) as unknown;
      if (Array.isArray(cached) && cached.every((x) => typeof x === 'string')) return cached as string[];
    } catch { /* fall through to live fetch */ }
  }
  const locs: string[] = [];
  for (let i = 1; i <= SITEMAP_PARTS; i++) {
    const xml = await fetchHtml(`${SITEMAP_BASE}${i}.xml`);
    if (!xml) {
      console.log(`concalls-sa: sitemap ${i} unavailable — skipping`);
      continue;
    }
    for (const m of xml.matchAll(/<loc>([^<]+)<\/loc>/g)) locs.push(decodeEntities(m[1]));
  }
  return locs;
}

function buildTranscriptIndex(locs: string[]): Map<string, TranscriptRef[]> {
  const bySymbol = new Map<string, TranscriptRef[]>();
  for (const loc of locs) {
    let path = loc;
    try {
      const u = new URL(loc);
      if (!/\/quote\/nse\//.test(u.pathname)) continue;
      path = decodeEntities(decodeURIComponent(u.pathname));
    } catch {
      continue;
    }
    const m = path.match(/^\/quote\/nse\/([^/]+)\/transcripts\/([^/]+)\/?$/);
    if (!m) continue;
    const saSym = m[1];
    const slug = m[2];
    const saId = (slug.match(/^(\d+)/) ?? [])[1] ?? slug;
    const list = bySymbol.get(saSym.toUpperCase()) ?? [];
    list.push({ saId, slug, saSym, path: `/quote/nse/${encodeURIComponent(saSym)}/transcripts/${encodeURIComponent(slug)}/` });
    bySymbol.set(saSym.toUpperCase(), list);
  }
  return bySymbol;
}

// ---- summary page parser ----------------------------------------------------

interface ParsedSummary {
  call: ConcallBriefLike;
}

function parseDateLoose(raw: string): string | null {
  const t = raw.replace(/\s+/g, ' ').trim();
  const m = t.match(/\b([A-Z][a-z]{2,8})\s+(\d{1,2}),\s+(\d{4})\b/) ?? t.match(/\b(\d{1,2})\s+([A-Z][a-z]{2,8})\s+(\d{4})\b/);
  if (!m) return null;
  const months = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
  let monthName: string;
  let day: string;
  let year: string;
  if (/^\d/.test(m[1])) {
    day = m[1];
    monthName = m[2];
    year = m[3];
  } else {
    monthName = m[1];
    day = m[2];
    year = m[3];
  }
  const mo = months.indexOf(monthName.slice(0, 3).toLowerCase());
  if (mo < 0) return null;
  return `${year}-${String(mo + 1).padStart(2, '0')}-${String(Number(day)).padStart(2, '0')}`;
}

function monthYearOf(iso: string | null): string | null {
  if (!iso) return null;
  const m = iso.match(/^(\d{4})-(\d{2})/);
  if (!m) return null;
  const names = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  return `${names[Number(m[2]) - 1]} ${m[1]}`;
}

function quarterLabel(rawHeading: string): string | null {
  const h = rawHeading.replace(/\s+/g, ' ').trim();
  const m = h.match(/^Q([1-4])\s+(\d{2})\s*\/\s*(\d{2})$/i);
  if (m) return `Q${m[1]} FY${m[3]}`;
  if (/^Q[1-4]\s+(?:FY)?\d{2,4}/i.test(h)) return h;
  return null;
}

function toneOf(points: string[]): 'confident' | 'cautious' | 'mixed' {
  const blob = points.join(' ').toLowerCase();
  const cautious = (blob.match(/\b(declin\w*|fell|fall\w*|drop\w*|weak\w*|pressure\w*|risk\w*|uncertain\w*|headwind\w*|slow\w*|delay\w*|shortage\w*|down\s+\d+%|lower)\b/g) ?? []).length;
  const confident = (blob.match(/\b(record\w*|growth|grew|grow\w*|strong\w*|improv\w*|expand\w*|highest|robust|rise|rose|up\s+\d+%|double\w*|margin expansion)\b/g) ?? []).length;
  if (cautious >= 2 && confident >= 2) return 'mixed';
  if (cautious > confident) return 'cautious';
  if (confident > cautious) return 'confident';
  return 'mixed';
}

function parseTranscriptPage(html: string, ref: TranscriptRef): ParsedSummary | null {
  const proseIdx = html.indexOf('class="prose-summary"');
  if (proseIdx < 0) return null;
  const start = html.indexOf('>', proseIdx);
  if (start < 0) return null;
  const end = html.indexOf('</div>', start);
  if (end < 0) return null;
  const chunk = html.slice(start + 1, end);

  const sections: ConcallSectionLike[] = [];
  let cur: ConcallSectionLike | null = null;
  const tokenRe = /<h3[^>]*>([\s\S]*?)<\/h3>|<ul[^>]*>([\s\S]*?)<\/ul>|<p[^>]*>([\s\S]*?)<\/p>/gi;
  let m: RegExpExecArray | null;
  while ((m = tokenRe.exec(chunk))) {
    if (m[1] != null) {
      const heading = decodeEntities(m[1]);
      if (!heading) continue;
      cur = { heading, points: [] };
      sections.push(cur);
    } else if (m[2] != null) {
      if (!cur) { cur = { heading: 'Summary', points: [] }; sections.push(cur); }
      for (const li of m[2].matchAll(/<li[^>]*>([\s\S]*?)<\/li>/gi)) {
        const point = decodeEntities(li[1]);
        if (point.length >= 8) cur.points.push(point);
      }
    } else if (m[3] != null) {
      const point = decodeEntities(m[3]);
      if (point.length < 8) continue;
      if (!cur) { cur = { heading: 'Summary', points: [] }; sections.push(cur); }
      cur.points.push(point);
    }
  }
  const nonEmpty = sections.filter((s) => s.points.length > 0);
  if (!nonEmpty.length) return null;

  const findSection = (re: RegExp) => nonEmpty.find((s) => re.test(s.heading));
  const exec = findSection(/executive\s+summary/i) ?? nonEmpty[0];
  const fin = findSection(/financial\s+highlights/i);
  const outlookSec = findSection(/outlook|guidance/i);
  const risksSec = findSection(/risk|uncertaint/i);

  // Heading / date from the page hero
  const h1Match = html.match(/<h1[^>]*>([\s\S]*?)<\/h1>\s*<p[^>]*>([\s\S]*?)<\/p>/i);
  const rawHeading = decodeEntities(h1Match?.[1] ?? '');
  const dateRaw = decodeEntities(h1Match?.[2] ?? '');
  const eventDate = parseDateLoose(dateRaw) ?? parseDateLoose(html.slice(proseIdx - 6000, proseIdx));
  const period = monthYearOf(eventDate) ?? rawHeading ?? null;
  const quarter = quarterLabel(rawHeading);

  const updatedMatch = html.match(/Last updated:[\s\S]{0,80}?([A-Z][a-z]{2,8}\s+\d{1,2},\s+\d{4})/i);
  const updatedAt = updatedMatch ? parseDateLoose(updatedMatch[1]) : eventDate;

  const allPoints = nonEmpty.flatMap((s) => s.points);
  const execPoints = exec.points;
  const summary = execPoints.join(' ').slice(0, 1200);
  const highlights = (fin?.points ?? execPoints).slice(0, 10);
  const financials = fin?.points ?? [];
  const outlook = outlookSec?.points ?? [];
  const risks = risksSec?.points ?? [];
  const canonicalUrl = `https://stockanalysis.com${ref.path}`;
  const call: ConcallBriefLike = {
    period,
    url: canonicalUrl,
    sourceUrl: `${canonicalUrl}?type=summary`,
    source: 'stockanalysis',
    origin: 'stockanalysis',
    sourceLabel: 'StockAnalysis · Quartr',
    saId: ref.saId,
    quarter,
    eventDate,
    summary,
    highlights,
    ...(financials.length ? { financials } : {}),
    ...(outlook.length ? { outlook } : {}),
    ...(risks.length ? { risks } : {}),
    sections: nonEmpty.map((s) => ({ heading: s.heading, points: s.points })),
    swot: {
      willDo: outlook.slice(0, 6),
      willEndure: [],
      strengths: [],
      weaknesses: [],
      opportunities: [],
      threats: risks.slice(0, 6),
    },
    tone: toneOf(allPoints),
    kind: 'transcript',
    updatedAt: updatedAt ? `${updatedAt}T00:00:00.000Z` : null,
  };
  return { call };
}

// ---- store ------------------------------------------------------------------

function loadStore(): Store {
  if (!existsSync(OUT_FILE)) {
    return { generatedAt: new Date().toISOString(), engineVersion: ENGINE_VERSION, universe: 0, coverage: 0, data: {}, saFailed: {} };
  }
  try {
    const raw = JSON.parse(readFileSync(OUT_FILE, 'utf8')) as Store;
    if (!raw?.data) throw new Error('missing data');
    if (!raw.saFailed) raw.saFailed = {};
    return raw;
  } catch {
    return { generatedAt: new Date().toISOString(), engineVersion: ENGINE_VERSION, universe: 0, coverage: 0, data: {}, saFailed: {} };
  }
}

function cleanStoreEntities(value: unknown): unknown {
  if (typeof value === 'string') {
    return value
      .replace(/&amp;/g, '&')
      .replace(/&quot;/g, '"')
      .replace(/&#39;|&apos;/g, "'")
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/&nbsp;/g, ' ')
      .replace(/&#x([0-9a-f]+);/gi, (_, hex: string) => String.fromCodePoint(Number.parseInt(hex, 16)))
      .replace(/&#(\d+);/g, (_, dec: string) => String.fromCodePoint(Number(dec)));
  }
  if (Array.isArray(value)) return value.map(cleanStoreEntities);
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [key, item] of Object.entries(value as Record<string, unknown>)) out[key] = cleanStoreEntities(item);
    return out;
  }
  return value;
}

function saveStore(store: Store): void {
  store.generatedAt = new Date().toISOString();
  store.engineVersion = ENGINE_VERSION;
  store.coverage = Object.values(store.data).filter((d) => Boolean(d?.latest)).length;
  store.data = cleanStoreEntities(store.data) as Store['data'];
  mkdirSync(PUBLIC, { recursive: true });
  writeFileSync(OUT_FILE, JSON.stringify(store));
}

function writeCc(store: Store, symbol: string): void {
  const entry = store.data[symbol];
  if (!entry) return;
  mkdirSync(CC_DIR, { recursive: true });
  writeFileSync(join(CC_DIR, `${encodeURIComponent(symbol)}.json`), JSON.stringify({ generatedAt: store.generatedAt, ...entry }));
}

// ---- main -------------------------------------------------------------------

function loadUniverse(): { stocks: UniverseStock[]; meta: Map<string, { name: string; marketCap: number }> } {
  const stocks: UniverseStock[] = existsSync(UNIVERSE_FILE)
    ? ((JSON.parse(readFileSync(UNIVERSE_FILE, 'utf8')) as { stocks?: UniverseStock[] }).stocks ?? [])
    : [];
  const meta = new Map<string, { name: string; marketCap: number }>();
  for (const s of stocks) {
    if (!s.symbol) continue;
    meta.set(s.symbol.toUpperCase(), { name: s.name ?? s.symbol, marketCap: (Number(s.mktCap) || 0) * 1e7 });
  }
  if (existsSync(ANALYSIS_FILE)) {
    try {
      const analysis = JSON.parse(readFileSync(ANALYSIS_FILE, 'utf8')) as {
        stocks?: Record<string, { symbol?: string; name?: string | null; marketCap?: number | null }>;
      };
      for (const [sym, row] of Object.entries(analysis.stocks ?? {})) {
        const key = (row.symbol ?? sym).toUpperCase();
        const cur = meta.get(key) ?? { name: row.name ?? key, marketCap: 0 };
        if (row.name) cur.name = row.name;
        if (row.marketCap && row.marketCap > cur.marketCap) cur.marketCap = row.marketCap;
        meta.set(key, cur);
      }
    } catch { /* keep universe metadata */ }
  }
  return { stocks, meta };
}

function normSym(s: string): string {
  return s.toUpperCase().replace(/[^A-Z0-9]/g, '');
}

async function main(): Promise<void> {
  const store = loadStore();
  const { stocks, meta } = loadUniverse();
  const nseSymbols = stocks.filter((s) => (s.exchange ?? '').toUpperCase() === 'NSE').map((s) => s.symbol.toUpperCase());

  console.log('concalls-sa: loading stockanalysis transcript sitemap…');
  const locs = await loadSitemapLocs();
  const index = buildTranscriptIndex(locs);
  console.log(`concalls-sa: sitemap ${locs.length} urls · ${index.size} NSE symbols with transcripts`);

  // Map sitemap symbols to our universe symbols (exact first, then normalized).
  const exact = new Map<string, string>();
  const normalized = new Map<string, string>();
  for (const sym of nseSymbols) {
    exact.set(sym, sym);
    const n = normSym(sym);
    if (n && !normalized.has(n)) normalized.set(n, sym);
  }
  const plans = new Map<string, SymPlan>();
  for (const [saKey, refs] of index) {
    const target = exact.get(saKey) ?? normalized.get(normSym(saKey)) ?? null;
    if (!target) continue;
    if (ONLY.length && !ONLY.includes(target)) continue;
    const refsSorted = [...refs].sort((a, b) => {
      const na = Number(a.saId);
      const nb = Number(b.saId);
      if (Number.isFinite(na) && Number.isFinite(nb) && na !== nb) return nb - na;
      return b.saId.localeCompare(a.saId);
    });
    const info = meta.get(target) ?? { name: target, marketCap: 0 };
    plans.set(target, { symbol: target, name: info.name, marketCap: info.marketCap, saSym: refsSorted[0]?.saSym ?? saKey, transcripts: refsSorted });
  }
  // Targeted symbols without a SA transcript index still get an honest empty check.
  for (const sym of ONLY) {
    if (plans.has(sym)) continue;
    const info = meta.get(sym) ?? { name: sym, marketCap: 0 };
    plans.set(sym, { symbol: sym, name: info.name, marketCap: info.marketCap, saSym: sym, transcripts: [] });
  }

  const staleBefore = Date.now() - STALE_DAYS * 86_400_000;
  const existingSlugs = (sym: string): Set<string> => {
    const entry = store.data[sym];
    const ids = new Set<string>();
    for (const c of entry?.calls ?? []) {
      if (c.saId) ids.add(String(c.saId));
    }
    return ids;
  };
  const failedRetryBefore = Date.now() - FAILED_RETRY_DAYS * 86_400_000;
  const needsWork = (plan: SymPlan, targeted: boolean): { missing: TranscriptRef[]; stale: boolean } => {
    const have = existingSlugs(plan.symbol);
    const failed = store.saFailed?.[plan.symbol] ?? {};
    const missing = plan.transcripts.filter((t) => {
      if (have.has(t.saId)) return false;
      if (targeted) return true;
      const failedAt = Date.parse(failed[t.saId] ?? '');
      // A page that 404s or has no summary is retried after FAILED_RETRY_DAYS,
      // never every run — otherwise high-mcap symbols with old dead pages
      // would starve the rest of the queue.
      return !Number.isFinite(failedAt) || failedAt < failedRetryBefore;
    });
    const entry = store.data[plan.symbol];
    const checkedAt = Date.parse(entry?.saCheckedAt ?? entry?.checkedAt ?? '');
    const stale = !Number.isFinite(checkedAt) || checkedAt < staleBefore;
    return { missing, stale };
  };

  // Queue: missing transcripts first (largest mcap first), then stale list checks.
  const queue: { plan: SymPlan; missing: TranscriptRef[]; stale: boolean; targeted: boolean }[] = [];
  const freshSkips: SymPlan[] = [];
  for (const plan of plans.values()) {
    const targeted = ONLY.includes(plan.symbol);
    const { missing, stale } = needsWork(plan, targeted);
    if (missing.length || stale || targeted) queue.push({ plan, missing, stale, targeted });
    else freshSkips.push(plan);
  }
  // Targeted only: force full transcript re-read if asked? Targeted re-checks missing + list.
  queue.sort((a, b) => {
    const aWork = a.missing.length ? 1 : 0;
    const bWork = b.missing.length ? 1 : 0;
    if (aWork !== bWork) return bWork - aWork;
    if (a.targeted !== b.targeted) return a.targeted ? -1 : 1;
    if (a.plan.marketCap !== b.plan.marketCap) return b.plan.marketCap - a.plan.marketCap;
    return a.plan.symbol.localeCompare(b.plan.symbol);
  });
  const selected = ONLY.length ? queue : queue.slice(0, PER_RUN > 0 ? PER_RUN : queue.length);
  console.log(
    `concalls-sa: ${plans.size} matched symbols · queue ${queue.length} · fresh ${freshSkips.length} · processing ${selected.length}` +
    ` (missing-first, concurrency ${CONCURRENCY}, delay ${DELAY_MS}ms)`,
  );

  let fetched = 0;
  let saved = 0;
  let failed = 0;
  let done = 0;
  let lastSave = Date.now();
  let cursor = 0;
  let dirty = false;
  // Fresh symbols already have every sitemap transcript stored — no write,
  // no timestamp churn; they become eligible again only after SA_STALE_DAYS.

  async function worker(): Promise<void> {
    while (true) {
      const idx = cursor;
      cursor += 1;
      if (idx >= selected.length) return;
      const item = selected[idx];
      const { plan } = item;
      const prev = store.data[plan.symbol] ?? null;
      const entry: ConcallEntryLike = mergeConcallEntries(prev, blankEntry(plan.symbol, plan.name, ENGINE_VERSION));
      // Merge in previously stored SA calls (mergeConcallEntries already did),
      // then fetch only transcripts we don't have.
      const refs = MAX_PER_SYMBOL > 0 ? plan.transcripts.slice(0, MAX_PER_SYMBOL) : plan.transcripts;
      const have = existingSlugs(plan.symbol);
      const newCalls: ConcallBriefLike[] = [];
      for (const ref of refs) {
        if (have.has(ref.saId)) continue;
        const url = `https://stockanalysis.com${ref.path}?type=summary`;
        const html = await fetchHtml(url);
        const parsed = html ? parseTranscriptPage(html, ref) : null;
        if (!parsed) {
          failed += 1;
          store.saFailed = store.saFailed ?? {};
          store.saFailed[plan.symbol] = { ...(store.saFailed[plan.symbol] ?? {}), [ref.saId]: new Date().toISOString() };
          dirty = true;
          if (DELAY_MS) await sleep(DELAY_MS);
          continue;
        }
        newCalls.push(parsed.call);
        fetched += 1;
        if (store.saFailed?.[plan.symbol]?.[ref.saId]) {
          delete store.saFailed[plan.symbol][ref.saId];
          dirty = true;
        }
        if (DELAY_MS) await sleep(DELAY_MS);
      }
      const now = new Date().toISOString();
      if (newCalls.length) {
        const mergedCalls = mergeCalls(entry.calls, newCalls);
        const nextEntry = mergeConcallEntries(prev, {
          symbol: plan.symbol,
          name: prev?.name || plan.name,
          checkedAt: now,
          readAt: now,
          engineVersion: ENGINE_VERSION,
          calls: mergedCalls,
          origin: 'stockanalysis',
          saCheckedAt: now,
        });
        withCounts(nextEntry);
        store.data[plan.symbol] = nextEntry;
        store.generatedAt = now;
        writeCc(store, plan.symbol);
        saved += 1;
        dirty = true;
      } else {
        // No new transcripts fetched this run: mark the list check in the
        // store only (no cc rewrite, which would churn every file).
        let touched: ConcallEntryLike;
        if (prev) {
          prev.saCheckedAt = now;
          withCounts(prev);
          touched = prev;
        } else {
          // No StockAnalysis summary could be read for this symbol: keep it
          // unowned so the OpenRouter/free fallback can still cover it.
          touched = mergeConcallEntries(blankEntry(plan.symbol, plan.name, ENGINE_VERSION, now), {
            symbol: plan.symbol,
            name: plan.name,
            checkedAt: now,
            engineVersion: ENGINE_VERSION,
            saCheckedAt: now,
          });
          withCounts(touched);
        }
        store.data[plan.symbol] = touched;
        dirty = true;
      }
      done += 1;
      if (dirty && (done % 5 === 0 || Date.now() - lastSave > 30_000)) {
        saveStore(store);
        lastSave = Date.now();
        dirty = false;
        console.log(`concalls-sa: ${done}/${selected.length} symbols · ${fetched} transcripts fetched · ${failed} failed · store coverage ${store.coverage}`);
      }
    }
  }

  await Promise.all(Array.from({ length: Math.min(CONCURRENCY, Math.max(selected.length, 1)) }, () => worker()));
  store.universe = Math.max(store.universe || 0, stocks.length || Object.keys(store.data).length);
  store.coverage = Object.values(store.data).filter((d) => Boolean(d?.latest)).length;
  if (dirty) saveStore(store);
  console.log(`concalls-sa: done · ${done} symbols · ${fetched} new transcripts · ${failed} failed · ${saved} updated · coverage ${store.coverage}/${store.universe}`);
}

function withCounts(entry: ConcallEntryLike): void {
  const calls = entry.calls ?? [];
  const latest =
    calls.find((c) => Boolean(c.summary && c.summary.trim().length >= 40)) ??
    calls.find((c) => Boolean(c.summary && c.summary.trim())) ??
    null;
  const prior = latest ? calls.find((c) => c !== latest) ?? null : null;
  entry.calls = calls;
  entry.latest = latest;
  entry.prior = prior;
  if (latest?.summary) entry.readAt = entry.readAt ?? new Date().toISOString();
}

main().catch((err) => {
  console.error('concalls-stockanalysis failed:', err instanceof Error ? err.message : err);
  process.exitCode = 1;
});
