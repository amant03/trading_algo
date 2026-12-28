// Dependencies engine — disclosed + reverse-graph supplier/customer map.
//
// For every listed company (largest market cap first; DEPS_TOP_N caps it)
// this reads what the company ITSELF disclosed across MULTIPLE filings and
// extracts the counterparties it depends on:
//   * cost side  (suppliers) — who it buys inputs from
//   * revenue side (customers) — who buys its output
//
// Deep read per symbol (the "complete" promise, per-symbol honest):
//   * up to DEPS_Q_READ quarterly results docs (default 8): the earnings-call
//     transcript for each of the last 8 concall rows on Screener, plus the
//     investor-presentation companion for the most recent rows
//   * up to DEPS_AR_READ annual reports (default 4): Related Party notes
//     (Ind AS 24) + MD&A + revenue disaggregation
//   * up to 2 credit-rating rationales (CRISIL/ICRA/CARE/India Ratings)
// A name whose Screener page lists fewer docs is "complete" at fewer —
// coverage counts state available vs read, never a blanket 8/3 claim.
//
// Ranking is by disclosed economics, then by repetition across filings:
//   1. % of revenue / purchases when the filing states it
//   2. related-party purchase / sale amounts in the annual report
//   3. listed counterparties over unnamed private entities
//   4. mentions — the same counterparty named in several quarters/ARs
//
// After per-symbol extraction, a reverse-graph pass fills the other side:
// if ONGC discloses IOC as a customer, IOC's cost side gains ONGC. That is
// how the long tail (and names that never name counterparties) get coverage
// without inventing relationships.
//
// Automation (see .github/workflows/dependencies.yml):
//   * WATCH pass — cheap Screener page re-checks (no PDF downloads). The
//     discovered doc URLs are hashed and diffed against the stored hashes;
//     a NEW quarterly result or a NEW annual report is read the same run
//     (bounded by DEPS_WATCH_MAX_UPGRADES), everything else is untouched.
//   * DEEP pass — symbols that are unread, shallow (< available docs read),
//     engine-old or stale get the full multi-doc read, largest first.
// Incremental deep reads fetch only docs whose hash is not yet stored and
// merge rows into the previous entry (mentions/first/last-seen preserved).
//
// Anti-hallucination:
//   * a listed link is emitted only when a company name / standard abbreviation
//     sits in a relational sentence (customers include, supplies to, sourced
//     from, …) or on an RPT purchase/sale row with a rupee amount
//   * intra-group unlisted SPVs (Adani Transmission Step-Two, JSW … Port, …)
//     and assurance/audit counterparties are dropped
//   * JV / "was formed" boilerplate is dropped; glued digit-soup amounts
//     (PDF table exhaust) are rejected, never ranked on
//   * every row carries verbatim evidence + source
//
// Writes: frontend/public/dependencies.json
//
// Env:
//   DEPS_PER_RUN            max deep-read symbols this run (default 60; 0 = sanitize/watch only)
//   DEPS_ONLY               comma-separated symbols (targeted runs, always deep)
//   DEPS_STALE_DAYS         deep re-read after this many days (default 7)
//   DEPS_TOP_N              cap the ranked universe (default 0 = all merged names)
//   DEPS_Q_READ             quarterly docs per symbol (default 8)
//   DEPS_AR_READ            annual reports per symbol (default 3)
//   DEPS_PPT_COMPANIONS     presentation companions read for newest quarters (default 2)
//   DEPS_WATCH_PER_RUN      page-only re-checks this run (default 0 = off)
//   DEPS_WATCH_MAX_UPGRADES new-doc reads allowed during watch (default 20)
//   DEPS_FULL               1 = rebuild target docs from scratch for due symbols
//   DEPS_SHARD_INDEX/TOTAL  CI matrix slice (0-based index of total shards)
//   DEPS_IN_FILE/OUT_FILE   store paths (shards read base, write shard file)

import { readFileSync, writeFileSync, mkdirSync, existsSync, statSync, rmSync } from 'fs';
import { createHash } from 'crypto';
import { join, isAbsolute } from 'path';
import { fileURLToPath } from 'url';
import pdfParse from 'pdf-parse/lib/pdf-parse.js';
import { parseConcallDocs, type ConcallDoc } from './concall-mine.ts';
import {
  extractRpt,
  extractSupplySignals,
  mergeSupplySignals,
  type RptExtraction,
  type RptRelationCategory,
  type RptTxn,
  type SupplySignal,
} from './supply-chain.ts';

const UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0 Safari/537.36';
const POOL_SIZE = 6;
const PDF_MAX_BYTES = 60 * 1024 * 1024;
/** Env number with empty-string tolerance (workflows pass '' for "default"). */
function envNum(name: string, fallback: number): number {
  const raw = (process.env[name] ?? '').trim();
  if (!raw) return fallback;
  const n = Number(raw);
  return Number.isFinite(n) ? n : fallback;
}
const PER_RUN = Math.max(0, envNum('DEPS_PER_RUN', 60));
const STALE_DAYS = Math.max(1, envNum('DEPS_STALE_DAYS', 7));
const ONLY = (process.env.DEPS_ONLY ?? '').split(',').map((s) => s.trim().toUpperCase()).filter(Boolean);
/** 0 = every merged universe name (largest first). Set to cap the ranked set. */
const TOP_N_LIMIT = Math.max(0, envNum('DEPS_TOP_N', 0));
const Q_READ = Math.max(0, envNum('DEPS_Q_READ', 8));
const AR_READ = Math.max(0, envNum('DEPS_AR_READ', 4));
const PPT_COMPANIONS = Math.max(0, envNum('DEPS_PPT_COMPANIONS', 2));
const WATCH_PER_RUN = Math.max(0, envNum('DEPS_WATCH_PER_RUN', 0));
const WATCH_MAX_UPGRADES = Math.max(0, envNum('DEPS_WATCH_MAX_UPGRADES', 20));
const FORCE_FULL = process.env.DEPS_FULL === '1';
/** Screener page-missing names are retried on this long fuse, not monthly. */
const NOPAGE_STALE_DAYS = 30;
const DEFAULT_OUT_FILE = join(process.cwd(), 'frontend', 'public', 'dependencies.json');
function resolveStorePath(envVal: string | undefined): string {
  const v = (envVal ?? '').trim();
  if (!v) return DEFAULT_OUT_FILE;
  return isAbsolute(v) ? v : join(process.cwd(), v);
}
/** Output may be redirected (CI shards write shard files, merged later). */
const OUT_FILE = resolveStorePath(process.env.DEPS_OUT_FILE);
/** Input store may differ from output (shards read the shared base). */
const IN_FILE = resolveStorePath(process.env.DEPS_IN_FILE);
/** CI matrix sharding: DEPS_SHARD_INDEX of DEPS_SHARD_TOTAL (0-based). */
const SHARD_TOTAL = Math.max(1, Math.floor(envNum('DEPS_SHARD_TOTAL', 1)));
const SHARD_INDEX = Math.min(SHARD_TOTAL - 1, Math.max(0, Math.floor(envNum('DEPS_SHARD_INDEX', 0))));
const ANALYSIS_FILE = join(process.cwd(), 'frontend', 'public', 'analysis.json');
const UNIVERSE_FILE = join(process.cwd(), 'frontend', 'public', 'universe.json');
const ENGINE_VERSION = 12;

/** Rank position that gets the frequent watch slots (result-season names). */
const WATCH_TOP_TIER = 500;

export type DepBasis = 'disclosed-report' | 'disclosed-rpt' | 'disclosed-fact' | 'inferred-reverse';

export interface DepRow {
  name: string;
  symbol: string | null;
  side: 'supplier' | 'customer';
  evidence: string;
  source: string;
  basis: DepBasis;
  amount?: number | null;
  share?: number | null;
  via?: { symbol: string; name: string } | null;
  /** Distinct filings that named this counterparty (repetition = real bond). */
  mentions?: number;
  firstSeenAt?: string | null;
  lastSeenAt?: string | null;
  /** RPT relationship label (Subsidiary, Associate, Joint venture, KMP, ...). */
  relation?: string | null;
  relationCategory?: string | null;
  role?: string | null;
  transactions?: RptTxn[] | null;
  unit?: string | null;
}

export interface DepRelatedParty {
  name: string;
  symbol: string | null;
  relation: string;
  category: RptRelationCategory;
  transactions: RptTxn[];
  amount: number | null;
  priorAmount: number | null;
  unit?: string | null;
  source?: string | null;
}

export interface DepRelatedGroup {
  label: string;
  relation: string;
  transactions: RptTxn[];
  amount: number | null;
  priorAmount: number | null;
  source?: string | null;
}

export interface DepRelatedRosterGroup {
  category: RptRelationCategory;
  relation: string;
  count: number;
  names: string[];
}

/**
 * Honest per-symbol reading state. `available` is what Screener currently
 * lists; `read` is what this engine has actually mined. `complete` means
 * every target doc (last Q_READ quarters, last AR_READ annual reports,
 * ratings) has been read at least once — a small cap with 3 quarters of
 * history is complete at 3, and the panel says so.
 */
export interface DepCoverage {
  pageFound: boolean;
  annualReportsRead: number;
  annualReportsAvailable: number;
  annualYears: number[];
  quartersRead: number;
  quartersAvailable: number;
  /** e.g. "Nov 2026" (newest) … "Jan 2025" (oldest read), for display. */
  quartersFrom: string | null;
  quartersTo: string | null;
  ratingsRead: number;
  docsRead: number;
  docsFailed: number;
  complete: boolean;
  readAt: string | null;
}

export interface DepEntry {
  suppliers: DepRow[];
  customers: DepRow[];
  sources: { label: string; url: string }[];
  /** Resolved Screener company page (numeric URL for BSE-only names). */
  pageUrl?: string | null;
  checkedAt: string;
  note?: string | null;
  engineVersion?: number;
  about?: { text: string; highlights: string[] } | null;
  costSplit?: { label: string; pct: number }[] | null;
  revenueGeo?: { label: string; pct: number }[] | null;
  factors?: { label: string; evidence: string; source: string }[] | null;
  /** Supply-chain risks, challenges, opportunities and management actions. */
  signals?: SupplySignal[] | null;
  /** Named related parties with transaction-level amounts (₹ crore). */
  relatedParties?: DepRelatedParty[] | null;
  /** Aggregate related-party rows (Others / Subsidiaries / Associates ...). */
  relatedGroups?: DepRelatedGroup[] | null;
  /** Every name in the Ind AS 24 related-party roster, grouped by relationship. */
  relatedPartyGroups?: DepRelatedRosterGroup[] | null;
  coverage?: DepCoverage | null;
  /** Short hashes of every doc URL already mined — the watch diff key. */
  readDocHashes?: string[];
  /** Last page-only watch check (separate from a full read's checkedAt). */
  watchCheckedAt?: string | null;
}

export interface TargetDoc {
  kind: 'annual-report' | 'quarter-transcript' | 'quarter-ppt' | 'rating';
  label: string;
  url: string;
  /** Same-quarter companion (BSE presentation) tried when the primary fails. */
  fallbackUrl?: string | null;
  period?: string | null;
  year?: number | null;
}

interface LiteCo {
  symbol: string;
  name: string;
  core: string[];
  norm: string;
  inAnalysis: boolean;
}

export interface StoreFile {
  generatedAt: string;
  thresholdCr: number;
  universe: number;
  coverage: number;
  /** Entries whose stored coverage says every target doc was read. */
  deepCoverage?: number;
  /** Entries with a Screener page found at last check. */
  pageFound?: number;
  engineVersion: number;
  topN?: number;
  data: Record<string, DepEntry>;
}

/** Stable short key for a doc URL — stored instead of the URL itself. */
export function docHash(url: string): string {
  return createHash('sha256').update(url).digest('hex').slice(0, 16);
}

// ---- text helpers ------------------------------------------------------------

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

function sentences(t: string): string[] {
  return t
    .split(/(?<=[.!?;])\s+(?=[A-Z0-9("])/g)
    .map((s) => s.trim())
    .filter((s) => s.length > 40 && s.length < 1200);
}

async function fetchText(url: string, timeoutMs = 25000): Promise<string> {
  const res = await fetch(url, {
    headers: { 'User-Agent': UA, Accept: 'text/html,application/xhtml+xml' },
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return await res.text();
}

interface FetchPageResult {
  ok: boolean;
  status: number;
  html: string;
  pageUrl: string;
}

/** Fetch a Screener company page, preserving HTTP status so callers can
 *  distinguish a real 404 from a rate-limit / network failure. */
async function fetchCompanyPageDirect(url: string, timeoutMs = 25000): Promise<FetchPageResult> {
  try {
    const res = await fetch(url, {
      headers: { 'User-Agent': UA, Accept: 'text/html,application/xhtml+xml' },
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!res.ok) return { ok: false, status: res.status, html: '', pageUrl: url };
    return { ok: true, status: res.status, html: await res.text(), pageUrl: url };
  } catch {
    return { ok: false, status: 0, html: '', pageUrl: url };
  }
}

/** Screener's own search endpoint resolves BSE tickers / renamed symbols to
 *  their canonical company URL (/company/501430/consolidated/). */
async function searchScreenerPage(query: string): Promise<{ url: string; name: string } | null> {
  const q = query.trim();
  if (!q) return null;
  try {
    const res = await fetch(`https://www.screener.in/api/company/search/?q=${encodeURIComponent(q)}`, {
      headers: { 'User-Agent': UA, Accept: 'application/json' },
      signal: AbortSignal.timeout(20000),
    });
    if (!res.ok) return null;
    const raw = (await res.json()) as unknown;
    if (!Array.isArray(raw) || !raw.length) return null;
    const hits = raw
      .filter((x): x is { name?: string; url?: string } => Boolean(x && typeof x === 'object'))
      .map((x) => ({ name: String(x.name ?? ''), url: String(x.url ?? '') }))
      .filter((x) => x.url.startsWith('/company/'));
    if (!hits.length) return null;
    return { url: `https://www.screener.in${hits[0].url}`, name: hits[0].name };
  } catch {
    return null;
  }
}

function overlapTokens(a: string, b: string): number {
  const stop = new Set(['ltd', 'limited', 'private', 'pvt', 'the', 'and', 'of', 'co', 'company', 'corporation', 'india', 'indian']);
  const left = new Set(coreTokens(a).filter((t) => !stop.has(t)));
  const right = new Set(coreTokens(b).filter((t) => !stop.has(t)));
  let n = 0;
  for (const t of left) if (right.has(t)) n += 1;
  return n;
}

/**
 * Resolve a listed company to a Screener page. NSE symbols work directly.
 * BSE-only equities live under numeric slugs, so a 404 falls back to the
 * public Screener search API (by ticker, then by company name). Renamed
 * tickers (TATAMOTORS -> TMCV) resolve by name when the ticker search is empty.
 * Only a definitive 404/410 becomes `pageFound: false`; transient failures
 * return `transient: true` so a stock is retried instead of parked for 30 days.
 */
async function fetchCompanyPage(
  symbol: string,
  selfName: string,
  knownUrl?: string | null,
): Promise<{ ok: true; html: string; pageUrl: string } | { ok: false; pageFound: boolean }> {
  const directUrls = [
    knownUrl,
    `https://www.screener.in/company/${encodeURIComponent(symbol)}/`,
  ].filter((u): u is string => Boolean(u));
  const seen = new Set<string>();
  let transient = false;
  for (const url of directUrls) {
    if (seen.has(url)) continue;
    seen.add(url);
    for (let attempt = 0; attempt < 3; attempt++) {
      if (attempt) await new Promise((r) => setTimeout(r, 1200 * attempt));
      const res = await fetchCompanyPageDirect(url);
      if (res.ok) return { ok: true, html: res.html, pageUrl: res.pageUrl };
      if (res.status !== 404 && res.status !== 410) {
        transient = true;
        continue;
      }
      break;
    }
  }
  const queries = [symbol, selfName.replace(/\b(?:limited|ltd\.?)\b/gi, '').trim()].filter(Boolean);
  for (const q of queries) {
    const hit = await searchScreenerPage(q);
    if (!hit) continue;
    // Guard against resolving a search miss to an unrelated company.
    if (selfName && selfName.trim() && hit.name && overlapTokens(selfName, hit.name) === 0) {
      // Still accept when the ticker itself matched and has no better token
      // overlap only for very short brand names; otherwise skip.
      if (!new RegExp(`\\b${symbol.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i').test(hit.name)) continue;
    }
    if (seen.has(hit.url)) continue;
    seen.add(hit.url);
    const res = await fetchCompanyPageDirect(hit.url);
    if (res.ok) return { ok: true, html: res.html, pageUrl: res.pageUrl };
    if (res.status !== 404 && res.status !== 410) transient = true;
  }
  return { ok: false, pageFound: !transient };
}

function normalizePdfArtifacts(text: string): string {
  return text
    .replace(/ﬁ/g, 'fi')
    .replace(/ﬂ/g, 'fl')
    .replace(/ﬀ/g, 'ff')
    .replace(/¤/g, 'fi')
    .replace(/[̀-ͯ]/g, '')
    .replace(/ +/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

/**
 * One PDF pass yields BOTH views we need:
 *   * `text` — pdf.js content-stream order (good for prose sentences), and
 *   * `layoutText` — coordinate-grouped rows with ` | ` column separators
 *     (good for Ind AS 24 related-party tables whose numbers otherwise glue
 *     together: "11,22710,868").
 */
async function fetchPdfText(url: string): Promise<{ text: string; layoutText: string; pages: number }> {
  const res = await fetch(url, { headers: { 'User-Agent': UA, Accept: '*/*' }, signal: AbortSignal.timeout(60000) });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const buf = Buffer.from(await res.arrayBuffer());
  if (buf.length > PDF_MAX_BYTES) throw new Error('PDF too large');
  if (buf.length < 10 || buf.subarray(0, 4).toString() !== '%PDF') throw new Error('not a PDF');
  const plainPages: string[] = [];
  const layoutPager = async (pageData: {
    view?: number[];
    pageInfo?: { view?: number[] };
    getTextContent: (opts: { normalizeWhitespace: boolean; disableCombineTextItems: boolean }) => Promise<{ items: { str?: string; transform?: number[]; width?: number }[] }>;
  }): Promise<string> => {
    const tc = await pageData.getTextContent({ normalizeWhitespace: false, disableCombineTextItems: false });
    // Plain content-stream order for prose signal mining.
    let plain = '';
    let lastY: number | null = null;
    for (const it of tc.items) {
      if (!it.str) continue;
      const y = it.transform?.[5] ?? 0;
      if (lastY == null || lastY === y) plain += it.str;
      else plain += `\n${it.str}`;
      lastY = y;
    }
    plainPages.push(plain);

    const rawItems = tc.items.filter((it) => it.str && it.str.trim());
    if (!rawItems.length) return '';
    const items = rawItems.map((it) => ({
      x: Number(it.transform?.[4]) || 0,
      y: Number(it.transform?.[5]) || 0,
      w: Number(it.width) || Math.max(1, String(it.str).length * 4),
      str: String(it.str),
    }));
    const view = pageData.view ?? pageData.pageInfo?.view;
    const vx0 = Array.isArray(view) ? Number(view[0]) : 0;
    const vx1 = Array.isArray(view) ? Number(view[2]) : Math.max(...items.map((it) => it.x + it.w));
    const minX = Array.isArray(view) ? vx0 : Math.min(...items.map((it) => it.x));
    const maxX = Array.isArray(view) ? vx1 : Math.max(...items.map((it) => it.x + it.w));
    const width = Math.max(1, maxX - minX);
    const mid = minX + width / 2;
    const center = items.filter((it) => it.x + it.w * 0.5 > mid - width * 0.035 && it.x + it.w * 0.5 < mid + width * 0.035).length;
    const leftItems = items.filter((it) => it.x + it.w < mid - width * 0.02);
    const rightItems = items.filter((it) => it.x > mid + width * 0.02);
    const alphaCount = (arr: typeof items) => arr.filter((it) => /[A-Za-z]{3,}/.test(it.str)).length;
    const totalAlpha = alphaCount(items);
    const twoCol = center <= Math.max(2, items.length * 0.025)
      && leftItems.length > items.length * 0.12 && rightItems.length > items.length * 0.12
      && alphaCount(leftItems) >= 12 && alphaCount(rightItems) >= 12
      && alphaCount(rightItems) >= totalAlpha * 0.25;
    const groups = twoCol ? [leftItems, rightItems] : [items];
    const out: string[] = [];
    for (const group of groups) {
      const rows: typeof items[] = [];
      const sorted = [...group].sort((a, b) => b.y - a.y || a.x - b.x);
      for (const it of sorted) {
        let row = rows.find((r) => Math.abs(r[0].y - it.y) <= 2.2);
        if (!row) { row = []; rows.push(row); }
        row.push(it);
      }
      for (const row of rows) {
        row.sort((a, b) => a.x - b.x);
        let line = '';
        let prevEnd: number | null = null;
        for (const it of row) {
          if (prevEnd != null) {
            const gap = it.x - prevEnd;
            if (gap > 6) line += ' | ';
            else if (gap > 1.2) line += ' ';
          }
          line += it.str;
          prevEnd = it.x + it.w;
        }
        const clean = line.replace(/\s+/g, ' ').replace(/\s+\|\s+/g, ' | ').trim();
        if (clean) out.push(clean);
      }
    }
    return out.join('\n');
  };
  const d = await pdfParse(buf, { pagerender: layoutPager } as never);
  const plainRaw = plainPages.join('\n\n');
  return {
    text: normalizePdfArtifacts(plainRaw),
    layoutText: normalizePdfArtifacts(d.text),
    pages: d.numpages,
  };
}

async function tryOnce<T>(fn: () => Promise<T>): Promise<T | null> {
  const delays = [0, 2000, 5000];
  for (const d of delays) {
    if (d) await new Promise((r) => setTimeout(r, d));
    try {
      return await fn();
    } catch {
      /* retry */
    }
  }
  return null;
}

function parseShare(text: string): number | null {
  const m = text.match(/(\d{1,2}(?:\.\d+)?)\s*%/);
  if (!m) return null;
  const n = Number(m[1]);
  return n > 0 && n <= 100 ? n : null;
}

/**
 * One standalone amount token, or null. PDF table exhaust glues adjacent
 * columns into digit runs ("1926165519261655"); such runs have no valid
 * Indian/international grouping and are rejected outright — ranking on
 * them put junk counterparties at the top of the panel.
 */
export function cleanAmountToken(tok: string): number | null {
  const t = tok.replace(/[()]/g, '').trim();
  if (!t || !/^\d/.test(t)) return null;
  const digitsOnly = t.replace(/,/g, '');
  // Ungrouped runs longer than 11 digits are glued columns, not amounts.
  if (!t.includes(',') && /^\d+$/.test(t) && t.length > 11) return null;
  if (digitsOnly.replace(/\D/g, '').length > 13) return null;
  if (/^\d{1,3}(,\d{3})*(\.\d+)?$/.test(t)) return Number(digitsOnly);
  if (/^\d{1,2}(,\d{2})*(,\d{3})(\.\d+)?$/.test(t)) return Number(digitsOnly);
  if (/^\d+(\.\d+)?$/.test(t) && digitsOnly.length <= 11) return Number(digitsOnly);
  return null;
}

const AMOUNT_CAP = 5_000_000; // ₹50 lakh crore — above any real single RPT line

function amountTokens(text: string): number[] {
  const raw = text
    .replace(/(?:[UL]\d{5}[A-Z]{2}\d{4}[A-Z]{3}\d{6})/g, ' ')
    .match(/\d[\d,]*(?:\.\d+)?/g) ?? [];
  const out: number[] = [];
  for (const tok of raw) {
    const v = cleanAmountToken(tok);
    if (v == null || !Number.isFinite(v) || v < 1 || v > AMOUNT_CAP) continue;
    if (v >= 1900 && v <= 2100 && Number.isInteger(v)) continue; // a year, not money
    out.push(v);
  }
  return out;
}

export function parseAmount(text: string): number | null {
  const all = amountTokens(text);
  return all.length ? Math.max(...all) : null;
}

// ---- universe name index ------------------------------------------------------

const STOP = new Set(
  'ltd limited pvt private the and of co company corp corporation group holdings enterprises industry international global services service systems technologies technology solutions products'.split(' '),
);
const GENERIC = new Set(
  'passenger vehicles vehicle power energy oil gas steel bank banking insurance pharma pharmaceuticals cement telecom foods food consumer retail software consulting chemicals chemical metals mining paper textiles hotels airlines logistics ports housing realty auto motors electric electrical electronics engineering digital industrial commercial overseas offshore life health care rural urban aluminium aluminum copper zinc lead nickel rubber plastic glass sugar cotton crude green investment investments petroleum assurance communications consumer container dynamics consultancy properties persistent breweries granules financial capital portfolio milestone enterprise international global infrastructure governance education holdings holding ventures india indian supply chain'.split(' '),
);

const ALIAS: Record<string, string> = {
  IOC: 'IOC', IOCL: 'IOC', HPCL: 'HINDPETRO', BPCL: 'BPCL', GAIL: 'GAIL', SAIL: 'SAIL',
  NTPC: 'NTPC', BHEL: 'BHEL', HAL: 'HAL', BEL: 'BEL', SBIN: 'SBIN', SBI: 'SBIN',
  ONGC: 'ONGC', NHPC: 'NHPC', PFC: 'PFC', REC: 'RECLTD', IRFC: 'IRFC', LIC: 'LICI',
  CIL: 'COALINDIA', OIL: 'OIL', MRPL: 'MRPL', CPCL: 'CHENNPETRO',
  HUL: 'HINDUNILVR', ICICI: 'ICICIBANK', HDFC: 'HDFCBANK', AXIS: 'AXISBANK',
  ITC: 'ITC', BOB: 'BANKBARODA', PNB: 'PNB', 'M&M': 'M&M', 'BAJAJ AUTO': 'BAJAJ-AUTO',
  JSPL: 'JINDALSTEL', JSP: 'JINDALSTEL', HMCL: 'HEROMOTOCO', PLL: 'PETRONET',
  MINDA: 'UNOMINDA', 'UNO MINDA': 'UNOMINDA', BOSCH: 'BOSCHLTD',
  MARUTI: 'MARUTI', MSIL: 'MARUTI',
  'TATA MOTORS': 'TMCV', TATAMOTORS: 'TMCV', TMCV: 'TMCV', TMPV: 'TMPV',
  NMDC: 'NMDC', VEDANTA: 'VEDL', HZL: 'HINDZINC',
};

/** Aliases that are also ordinary English words need their full phrase. */
const ALIAS_PHRASE: Record<string, string> = { AXIS: 'axis bank' };

function coreTokens(name: string): string[] {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9 &]/g, ' ')
    .split(/[\s&]+/)
    .filter((w) => w.length >= 3 && !STOP.has(w));
}

function normName(s: string): string {
  return s
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9]+/g, ' ')
    .replace(/\b(ltd|limited|pvt|private|plc|inc|llc|the|co|corp|corporation)\b/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

// ---- quality filters ------------------------------------------------------------
// A supply-chain dependency must be a real counterparty, not a sentence
// fragment ("Clients are prioritizing…"), a governance policy ("Supplier Code
// of Conduct"), or a sub-tiny related-party row with no amount. These filters
// run both at extraction time and in the sanitiser, so legacy rows stored by
// older engines are cleaned without waiting for a re-read.

const PROSE_WORD_RE = /\b(?:initiatives?|efficiency|productivity|prioritiz\w*|prioritising|modernization|modernisation|rationalization|rationalisation|transformation|requirements?|contractors?|benefits?|stewardship|environmental?|environmentally?|environment|stakeholders?|compliance|governance|sustainability|operations?|operational|augmented|focused|focusing|deliver(?:ing|ed)?|providing|supported|supporting|expected|abide|cost-effective|grievances?|post-resolution|resolutions?|surveys?|feedback|spending|takeouts?|rationalizations?|consolidation|discipline|declarations?|aspects?|manual|protection|appealing|conscious|buyers?|innovation|expansion|ensuring|contributing|reducing|improving|driving|enhancing|lowering)\b/i;
const INPUT_NAME_JUNK_RE = /\b(?:to|at|the|for|with|from|by|of|is|are|was|were|be|has|have|had|will|would|can|could|should|may|might|which|that|this|these|those)\b/i;
const GOV_SENTENCE_RE = /\b(?:directorship|committee membership|chairmanship|board of directors|audit committee|nomination and remuneration|remuneration committee|ministry of|government of|representatives? from|corporate social responsibility|\bcsr\b|secretarial standards?|code of conduct|supplier code|human rights|esg standards?|environmental product declaration|\besic\b|provident fund|employee state insurance|gratuity|statutory dues)\b/i;
const PROSE_PART_RE = /\b(?:clients?|customers?|suppliers?|vendors?|buyers?|offtakers?)\s+(?:include|includes|are|is|comprise|prioritiz\w*|expected|to abide|shall|must)\b/i;
const NAME_BLOCKLIST_RE = /^(?:public sector undertakings?|central government(?: departments?)?|state governments?|original equipment manufacturers?(?:\s*\(oems?\))?|supplier code of conduct|nil(?:\s+c\.?\s*impact)?|i would say|india private|environment(?:al)?.*|employees? state insurance.*|gst|gstin|pan|tan|cin)$/i;

const ABSTRACT_BRAND_RE = /\b(?:services?|products?|solutions?|platforms?|capabilities|digital|transformation|technologies|systems?|processes|practices?|standards?|policies|programs?|strategies?|strategy|outcomes?|sectors?|markets?|regions?|countries|economy|industry|business|growth|costs?|prices?|margins?)\b/i;
const LEGAL_SUFFIX_RE = /\b(?:limited|ltd|pvt|private|plc|inc|corp|corporation|llc|llp|gmbh|pte|b\.v\.|s\.a\.s\.|sdn|bhd|pty|spa)\b\.?/i;
const CONNECTOR_WORD = /^(?:and|of|the|for|in|on|&|\(|\)|-|\+|\/)$/i;

/** True when a name is a plausible counterparty (company or brand), not prose. */
export function isPlausibleCounterpartyName(raw: string, commodity = false): boolean {
  const name = raw.replace(/\s+/g, ' ').trim();
  if (name.length < 3 || name.length > 90) return false;
  if (PROSE_WORD_RE.test(name)) return false;
  if (PROSE_PART_RE.test(name)) return false;
  if (GOV_SENTENCE_RE.test(name)) return false;
  if (NAME_BLOCKLIST_RE.test(name)) return false;
  if (/^\d/.test(name)) return false;
  if (/[?!:;]/.test(name)) return false;
  if (/\d/.test(name) && !/\b(3m|63)\b/i.test(name)) return false;
  const words = name.split(/\s+/).filter(Boolean);
  if (words.length > 8) return false;
  const hasSuffix = LEGAL_SUFFIX_RE.test(name);
  if (commodity) {
    if (words.length > 4) return false;
    if (INPUT_NAME_JUNK_RE.test(name)) return false;
    if (ABSTRACT_BRAND_RE.test(name)) return false;
    return true;
  }
  if (!hasSuffix) {
    if (ABSTRACT_BRAND_RE.test(name)) return false;
    if (words.length > 5) return false;
    // Brand / proper-noun lists: each token must start uppercase (or be an
    // acronym / connector). This alone rejects "AI initiatives focused on…"
    // and "VU Clients include Samsung".
    for (const w of words) {
      if (CONNECTOR_WORD.test(w)) continue;
      if (!/^[A-Z0-9]/.test(w)) return false;
    }
    // A lone generic word is not enough.
    if (words.length === 1 && /^(?:supplier|customer|client|vendor|other|others|etc|including)$/i.test(words[0])) return false;
  } else {
    if (!/^[A-Z]/.test(name)) return false;
    if (words.length < 2) return false;
  }
  return true;
}

/** Equity securities only — mutual-fund units, ETFs, bonds and NCDs are not
 *  operating companies with supply chains and have no Screener company page. */
export function isEquitySecurity(name: string, symbol: string): boolean {
  const n = (name ?? '').trim();
  const s = (symbol ?? '').trim();
  if (!n || !s) return false;
  if (/mutual fund|exchange traded|\betf\b|index fund|gold fund|silver fund|liquid fund|overnight fund|gilt fund|money market|treasury|government of india|sovereign gold|\bsgb\b|non-convertible|debenture|\bncd\b|commercial paper|corporate bond|bond series|partly paid|warrants?|rights entitlement|securit|\bscheme\b|\bunits?\b|\breit\b|\binvit\b/i.test(n)) return false;
  if (/^[\d.,% ]+$/.test(n) || /^[\d.]+\s*%/.test(n)) return false;
  if (/^(?:ncd|bond|debenture|sgb|etf|mf)\b/i.test(s)) return false;
  return true;
}

let UNIVERSE: LiteCo[] = [];
const BY_SYM = new Map<string, LiteCo>();
const EXACT = new Map<string, LiteCo>();
const PHRASE_INDEX = new Map<string, LiteCo>();

function prefer(a: LiteCo, b: LiteCo): LiteCo {
  if (a.inAnalysis !== b.inAnalysis) return a.inAnalysis ? a : b;
  return a;
}

function buildIndexes(entries: { symbol: string; name: string }[], analysisSyms: Set<string>): void {
  UNIVERSE = entries.map((e) => ({
    symbol: e.symbol,
    name: e.name,
    core: coreTokens(e.name),
    norm: normName(e.name),
    inAnalysis: analysisSyms.has(e.symbol),
  }));
  BY_SYM.clear();
  EXACT.clear();
  PHRASE_INDEX.clear();
  const owners = new Map<string, Set<string>>();
  const phraseMap = new Map<string, LiteCo>();
  for (const u of UNIVERSE) {
    const prev = BY_SYM.get(u.symbol);
    BY_SYM.set(u.symbol, prev ? prefer(prev, u) : u);
    if (u.norm.length >= 6) {
      const ex = EXACT.get(u.norm);
      EXACT.set(u.norm, ex ? prefer(ex, u) : u);
    }
    // Sentence phrases are built only from the analysed / large-cap set.
    // Indexing all 5,000+ names matches "financial" / "infrastructure" to
    // tiny BSE listings. RPT rows still resolve via EXACT against the full list.
    if (!u.inAnalysis) continue;
    const distinctive = u.core.filter((t) => t.length >= 4 && !GENERIC.has(t));
    if (distinctive.length >= 2) {
      const phrase = distinctive.join(' ');
      const set = owners.get(phrase) ?? new Set();
      set.add(u.symbol);
      owners.set(phrase, set);
      const cur = phraseMap.get(phrase);
      phraseMap.set(phrase, cur ? prefer(cur, u) : u);
    }
  }
  for (const [phrase, set] of owners) {
    if (set.size === 1) {
      const co = phraseMap.get(phrase);
      if (co) PHRASE_INDEX.set(phrase, co);
    }
  }
}

function findListedInText(sent: string, selfSym: string): LiteCo[] {
  const hits: LiteCo[] = [];
  const seen = new Set<string>();
  const push = (co: LiteCo | undefined) => {
    if (!co || co.symbol === selfSym || seen.has(co.symbol)) return;
    seen.add(co.symbol);
    hits.push(co);
  };
  for (const [ab, sym] of Object.entries(ALIAS)) {
    if (sym === selfSym) continue;
    if (ab.length <= 3 && !new RegExp(`\\b${ab}\\b`).test(sent)) continue;
    if (ALIAS_PHRASE[ab] && !new RegExp(ALIAS_PHRASE[ab], 'i').test(sent)) continue;
    if (new RegExp(`\\b${ab.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i').test(sent)) {
      push(BY_SYM.get(sym));
    }
  }
  const words = sent.toLowerCase().replace(/[^a-z0-9 ]/g, ' ').trim().split(/\s+/).filter(Boolean);
  for (const n of [3, 2, 1]) {
    for (let i = 0; i <= words.length - n; i++) {
      const phrase = words.slice(i, i + n).join(' ');
      push(PHRASE_INDEX.get(phrase));
    }
  }
  return hits;
}

function evidenceSupports(listed: LiteCo, evidence: string): boolean {
  const ev = ` ${evidence.toLowerCase().replace(/[^a-z0-9 ]/g, ' ')} `;
  if (listed.norm.length >= 8 && ev.includes(` ${listed.norm} `)) return true;
  const distinctive = listed.core.filter((t) => t.length >= 4 && !GENERIC.has(t));
  if (distinctive.length >= 2 && distinctive.every((t) => ev.includes(` ${t} `))) return true;
  if (ev.includes(` ${listed.symbol.toLowerCase()} `)) return true;
  for (const [ab, sym] of Object.entries(ALIAS)) {
    if (ab.length < 3) continue;
    if (sym !== listed.symbol) continue;
    if (ALIAS_PHRASE[ab] && !new RegExp(ALIAS_PHRASE[ab], 'i').test(evidence)) continue;
    if (new RegExp(`\\b${ab.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i').test(evidence)) return true;
  }
  return false;
}

function resolveByName(name: string, selfSym: string, exactOnly = false): LiteCo | null {
  const n = normName(name);
  if (n.length >= 6) {
    const exact = EXACT.get(n);
    if (exact && exact.symbol !== selfSym) return exact;
  }
  if (exactOnly) return null;
  const hits = findListedInText(name, selfSym);
  return hits[0] ?? null;
}

// ---- display-name cleaning -------------------------------------------------------

const TXN_PREFIX =
  /^(?:purchase of goods?|sale of goods?|purchase of|sale of|sales to|includes sales to|rendering of services?-?|rendering of|storage income|commission income|other income[-a-z ]*|rental income|premium income|reimbursement of [a-z]+|rent income|other expenses[-a-z]*|expenses(?: reimbursed)?|services\/assets|assets|hiring of|service charges(?: paid)?|royalty received|vendor)\s*/i;

const GARBAGE_NAME =
  /^(?:limited|private|pte|proprietary|partner|four|services|plant|hospitals|lanka|fuels pvt|singapore)\)?/i;

function cleanDisplayName(raw: string): string | null {
  let n = raw.replace(/\s+/g, ' ').trim();
  n = n.replace(/^(?:includes sales to|includes)\s+/i, '');
  n = n.replace(TXN_PREFIX, '').trim();
  n = n.replace(/^(?:purchase of goods?|sale of goods?)\s*/i, '').trim();
  n = n.replace(/^Board is not applicable\.?\s*/i, '').trim();
  n = n.replace(/^(?:\d+\.\s*-?\s*)+/, '').trim();
  n = n.replace(/^(?:vendor|m\/s|ms\.?|shri|smt\.?)\s+/i, '').trim();
  n = n.replace(/\s+-\s+/g, '-');
  n = n.replace(/^[^A-Za-z]+/, '').trim();
  if (n.length < 8 || n.length > 90) return null;
  if (GARBAGE_NAME.test(n)) return null;
  if (/^[a-z]/.test(n)) return null;
  if (/\)\s*(?:pte|ltd|limited)\b/i.test(n) && n.includes(')')) return null;
  if (/^(?:operation|formerly|details|detail|statement|total|balance|amount|nature|particulars|name of)\b/i.test(n)) return null;
  if (/\b(dividend|interest|remuneration)\b/i.test(n) && !/limited|ltd|private/i.test(n)) return null;
  return n;
}

/**
 * True when an unlisted name is really the company's own group (JSW
 * Jaigarh Port for JSW Steel, L&T Realty for Larsen & Toubro, Tata Sons
 * for a Tata company). Brand must survive short forms: JSW is 3 letters,
 * L&T collapses to initials — both were leaking through a >=4 rule.
 */
export function isIntraGroupUnlisted(name: string, selfName: string, listed: LiteCo | null, selfSym?: string): boolean {
  if (listed) return false;
  if (selfSym && selfSym.length >= 3 && new RegExp(`\\b${selfSym.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i').test(name)) return true;
  const brands = coreTokens(selfName).filter((t) => !GENERIC.has(t) && t.length >= 3);
  const nameTokens = coreTokens(name);
  if (brands.some((b) => nameTokens.includes(b))) return true;
  // Leading brand segment as written: "L&T", "JSW", "HDFC", "Tata" …
  const lead = selfName.trim().match(/^([A-Za-z][A-Za-z&]{1,9})/)?.[1]?.replace(/&/g, '');
  const flatName = name.replace(/[^A-Za-z0-9]/g, '').toLowerCase();
  if (lead && lead.length >= 2) {
    const leadFlat = lead.toLowerCase();
    const firstWord = name.trim().split(/[\s&]+/).filter(Boolean)[0]?.replace(/[^A-Za-z0-9]/g, '').toLowerCase() ?? '';
    if (firstWord === leadFlat) return true;
    // Initials form: Larsen & Toubro -> "LT" matches L&T Realty.
    if (flatName.startsWith(leadFlat) && leadFlat.length >= 2 && /^[A-Z&]+$/.test(selfName.trim().split(' ')[0] ?? '')) return true;
  }
  // Initials form only for initials-style self names ("Larsen & Toubro",
  // "JSW …"): a plain two-word name must not acronym-match strangers.
  const initialsStyle = selfName.includes('&') || /^[A-Z][A-Z&]{1,4}\b/.test(selfName.trim());
  if (initialsStyle) {
    const acronym = coreTokens(selfName)
      .filter((t) => !STOP.has(t))
      .map((t) => t[0])
      .join('')
      .toLowerCase();
    if (acronym.length >= 2 && acronym.length <= 4 && flatName.startsWith(acronym)) return true;
  }
  return false;
}

function isGarbageName(name: string): boolean {
  const words = name.split(/\s+/);
  if (words.length < 2) return true;
  if (/^\d/.test(name)) return true;
  if (/\d/.test(name) && !/\b(3m|63)\b/i.test(name)) return true;
  if (words.length > 8) return true;
  return false;
}

// ---- sentence miner -----------------------------------------------------------

const CUST_WORDS = ['customer', 'client', 'offtake', 'order book', 'orderbook', 'buyer', 'offtaker'];
const SUP_WORDS = ['supplier', 'vendor', 'raw material', 'procurement', 'sourcing', 'sourced', 'procured'];
const REL_VERBS = [
  'customers include', 'clients include', 'customer includes', 'client includes',
  'supplies to', 'supply to', 'supplied to', 'supplying to',
  'order from', 'orders from', 'sourced from', 'procures from', 'procured from',
  'depends on', 'dependence on', 'dependent on', 'caters to', 'cater to',
  'sold to', 'sells to', 'purchased from', 'purchases from', 'buy from', 'buying from', 'sourcing from',
];
const REL_FRAMES = [
  /suppl\w*\s[^.?!]{0,50}\bto\b/i, /order\w*\s[^.?!]{0,50}\bfrom\b/i,
  /sourc\w*\s[^.?!]{0,50}\bfrom\b/i, /procur\w*\s[^.?!]{0,50}\bfrom\b/i,
  /depend\w*\s[^.?!]{0,50}\bon\b/i, /cater\w*\s[^.?!]{0,50}\bto\b/i,
  /sell\w*\s[^.?!]{0,50}\bto\b/i, /\bsold\b\s[^.?!]{0,50}\bto\b/i,
  /purchas\w*\s[^.?!]{0,50}\bfrom\b/i, /buy\w*\s[^.?!]{0,50}\bfrom\b/i,
];
const BOILER = [
  'does not create a client relationship', 'rating committee', 'analytical approach',
  'rating criteria', 'methodology', 'criteria/', 'analyst', 'disclaimer', 'register',
  'plausible', 'conference call', 'good morning', 'good afternoon', 'thank you',
  'page ', 'question-and-answer', 'ladies and gentlemen',
  'offer to sell', 'offer to purchase', 'not an offer', 'subscribe',
  'warranty', 'warranties', 'assurance-type', 'supply chain risk',
  'audit para', 'cag', 'comptroller',
];
const JV_BOILER = /\b(joint venture|jv with|was formed|set up in|subsidiary of|associate of|equity interest)\b/i;

function sideFromSentence(l: string, selfSym?: string): 'supplier' | 'customer' | null {
  if (/\b(supplier|vendor)s?\s+(to|for)\b/.test(l)) return 'customer';
  if (/\bmsil supplier\b|\boem supplier\b|\b\w+ supplier to\b/.test(l)) return 'customer';
  if (/suppl\w+.{0,60}\bto\b/.test(l) && !/(sourced from|procured from|purchased from)/.test(l)) return 'customer';
  const fromSup = /(sourced from|procured from|purchased from|purchases from|buy from|buying from|imported from|hiring of)/.test(l);
  const toCust = /(customers include|clients include|supplies to|supplied to|supplying to|sold to|sells to|caters to|offtake|major customers|supply to)\b/.test(l);
  if (fromSup && !toCust) return 'supplier';
  if (toCust && !fromSup) return 'customer';
  if (selfSym && new RegExp(`\\bto\\b.{0,40}\\b${selfSym.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i').test(l)) return 'supplier';
  if (/\bto\b.{0,50}(the company|the group|our refiner|our plant|the corporation)/i.test(l)) return 'supplier';
  const hasCust = CUST_WORDS.some((w) => l.includes(w));
  const hasSup = SUP_WORDS.some((w) => l.includes(w));
  if (hasCust && !hasSup) return 'customer';
  if (hasSup && !hasCust) return 'supplier';
  if (l.includes('suppl') && (!l.includes('custom') || l.indexOf('suppl') < l.indexOf('custom'))) return 'supplier';
  if (hasCust || hasSup) return hasCust ? 'customer' : 'supplier';
  return null;
}

function mineIncludeLists(text: string, source: string, selfSym: string): DepRow[] {
  const rows: DepRow[] = [];
  // "Customers include X, Y" is a list; "Customers are prioritizing X" is
  // prose. Never trigger on "are/is" and require proper-noun shaped parts.
  const re =
    /(?:major\s+)?(?:customers?|clients?|buyers?|offtakers?|suppliers?|vendors?)\s+(?:include|includes|comprise|comprises|such as|:)\s+(.{8,220}?)(?:\.|$)/gi;
  let m: RegExpExecArray | null;
  const flat = text.replace(/\s+/g, ' ');
  while ((m = re.exec(flat))) {
    const chunk = m[1];
    const l = (m[0] + ' ' + chunk).toLowerCase();
    // Prose sentences that merely start with a heading-like phrase.
    if (/external document|©|prioritiz|focused|focusing|expected to|abide by|comply with|governed by|aligned with|based in|located in|headquartered|incorporated in|listed on|engaged in|spread across|statutory dues|not applicable|family run/i.test(chunk)) continue;
    if (PROSE_WORD_RE.test(chunk) || GOV_SENTENCE_RE.test(chunk)) continue;
    if (/^[^.?!]{0,80}\b(?:are|is|will|would|can|could|should|may|might|must|have|has|had|deliver|delivering|provide|providing|support|supporting|enable|maintain|achieve|expand|launch|offer|reduce|increase|improve|manage|monitor|leverage|focus)\b/i.test(chunk)) continue;
    const beforeCtx = flat.slice(Math.max(0, m.index - 90), m.index);
    if (/related part|subsidiar|associate compan|joint venture|group entit|directorship/i.test(`${beforeCtx} ${m[0].slice(0, 40)}`)) continue;
    const side: 'supplier' | 'customer' = /supplier|vendor/.test(l) ? 'supplier' : 'customer';
    const parts = chunk.split(/\s*(?:,|;|&|\band\b)\s*/).map((p) => p.trim()).filter((p) => p.length >= 3);
    if (parts.length > 20) continue;
    const share = parseShare(m[0]);
    for (const part of parts) {
      const cleanedPart = part
        .replace(/^(?:including|includes|and|or)\s+/i, '')
        .replace(/\s+(?:etc\.?|and others|among others)\.?$/i, '')
        .trim();
      // Table fragments ("Tejas Networks Limited 1 -") carry column numbers
      // inside the would-be name; real company names almost never do.
      if (/\d/.test(cleanedPart) && !/\b(3m|63)\b/i.test(cleanedPart)) continue;
      if (/\(esg\)/i.test(cleanedPart)) continue;
      if (PROSE_PART_RE.test(cleanedPart)) continue;
      const resolved = resolveByName(cleanedPart, selfSym) ?? findListedInText(cleanedPart, selfSym)[0];
      const co = resolved && evidenceSupports(resolved, `${m[0]} ${cleanedPart}`) ? resolved : null;
      const fallback = co ? null : cleanDisplayName(cleanedPart);
      if (!co) {
        if (!fallback || isGarbageName(fallback) || !isPlausibleCounterpartyName(fallback)) continue;
      }
      rows.push({
        name: co ? co.name : fallback!,
        symbol: co ? co.symbol : null,
        side,
        evidence: m[0].slice(0, 240),
        source,
        basis: 'disclosed-report',
        share,
        amount: null,
      });
    }
  }
  return rows;
}

function mineSentences(text: string, source: string, selfSym: string): DepRow[] {
  const rows: DepRow[] = [...mineIncludeLists(text, source, selfSym)];
  const flat = text.replace(/\s+/g, ' ');
  for (const sent of sentences(flat)) {
    const l = sent.toLowerCase();
    if (BOILER.some((b) => l.includes(b))) continue;
    if (JV_BOILER.test(l) && !/(sale of|purchase of|customers include|sourced from|supplies to)/.test(l)) continue;
    if (/no (single|customer).{0,80}more than \d+%|top \d+ customers? (account|contribute)|diversified customer|no single customer contributing/i.test(sent)) {
      rows.push({
        name: 'Diversified customer base (no single large customer)',
        symbol: null,
        side: 'customer',
        evidence: sent.slice(0, 220),
        source,
        basis: 'disclosed-fact',
      });
      continue;
    }
    // Governance / committee / board sentences name directors, not
    // suppliers or customers. Drop them before any relation match.
    if (GOV_SENTENCE_RE.test(sent)) continue;
    const relPositions: number[] = [];
    for (const v of REL_VERBS) {
      const at = l.indexOf(v);
      if (at >= 0) relPositions.push(at);
    }
    for (const re of REL_FRAMES) {
      const m = re.exec(sent);
      if (m && m.index != null) relPositions.push(m.index);
    }
    if (!relPositions.length) continue;
    const side = sideFromSentence(l, selfSym);
    if (!side) continue;
    const cos = findListedInText(sent, selfSym).filter((co) => evidenceSupports(co, sent));
    if (!cos.length) continue;
    const share = parseShare(sent);
    for (const co of cos) {
      const probe = co.core.find((t) => t.length >= 4 && l.includes(t)) ?? co.core[0] ?? '';
      const idx = l.indexOf(probe);
      if (idx < 0) continue;
      // The relationship phrase must sit near this counterparty — a name
      // merely appearing elsewhere in a long sentence is not a dependency.
      const nearest = Math.min(...relPositions.map((p) => Math.abs(p - idx)));
      if (nearest > 150) continue;
      // Table fragments ("…Limited 1 7 Titan Company Limited 1 - …") are
      // entity lists from governance/RPT tables, not relational sentences:
      // require a relationship verb actually near this name.
      const near = l.slice(Math.max(0, idx - 70), idx + 80);
      if ((/\blimited\s+\d+\s+\d+\b/.test(near) || /-{3,}/.test(near)) && !REL_VERBS.some((v) => near.includes(v))) continue;
      const ev = sent.slice(Math.max(0, idx - 100), idx + 140).trim();
      rows.push({
        name: co.name,
        symbol: co.symbol,
        side,
        evidence: ev || sent.slice(0, 220),
        source,
        basis: 'disclosed-report',
        share,
        amount: null,
      });
    }
  }
  return rows;
}

function titleCase(s: string): string {
  return s.replace(/[A-Za-z][A-Za-z]*/g, (w, offset: number) => {
    if (offset > 0 && /^(and|or|of|the|its|in)$/i.test(w)) return w.toLowerCase();
    return w.charAt(0).toUpperCase() + w.slice(1).toLowerCase();
  });
}

/** Commodity inputs named in "raw materials such as …" disclosures.
 *  These are real dependencies even when no listed vendor is named. */
function mineInputs(text: string, source: string): DepRow[] {
  const rows: DepRow[] = [];
  const seen = new Set<string>();
  const flat = text.replace(/\s+/g, ' ');
  const re = /raw materials?\s+(?:such as|like|including)\s+([^.]{5,240})/gi;
  let m: RegExpExecArray | null;
  const RISK_LIST = /\b(?:risk|uncertain|adverse|may (?:affect|impact)|could (?:affect|impact)|laws?|regulations?|acts of|terrorism|pandemics?|tax and accounting|pricing environment|rates or prices|foreign laws|foreign exchange|currency|exchange rate|interest rates?|geopolitical|supply chain disruptions?|changes in)\b/i;
  while ((m = re.exec(flat)) && rows.length < 20) {
    // Risk-factor lists ("changes in raw material prices, acts of god, tax
    // and accounting regulations…") split into fake inputs — skip matches
    // introduced from a risk/uncertainty context, or where the captured list
    // itself is a boilerplate risk list.
    const before = flat.slice(Math.max(0, m.index - 140), m.index);
    if (RISK_LIST.test(before)) continue;
    if (RISK_LIST.test(m[1])) continue;
    const evidence = m[0].slice(0, 240);
    for (const raw of m[1].split(/\s*,\s*|\s+and\s+/)) {
      let p = raw.replace(/\b(?:amongst|among)\s+others\b/gi, '').replace(/[.;]+$/g, '').replace(/\s+etc\.?$/i, '').trim();
      p = p.split(/\b(?:which|that)\b/i)[0].replace(/^(?:and|or)\s+/i, '').trim();
      if (p.length < 3 || p.length > 40) continue;
      if (/^(others|etc|other|including)$/i.test(p)) continue;
      if (p.split(/\s+/).length > 4) continue;
      // Price-move sentences ("the iron ore prices declined by 4") are not inputs.
      if (/\b(declined|increased|decreased|dropped|surges?|prices? (?:of|declined|increased|rose|fell))\b/i.test(p)) continue;
      if (/\b(acts of|terrorism|pandemics?|tax and accounting|pricing environment|rates or prices|foreign laws|changes in|laws?|regulations?|foreign exchange|currency|interest rates?|geopolitical)\b/i.test(p)) continue;
      if (PROSE_WORD_RE.test(p)) continue;
      if (/\b(?:cost|labour|labor|efficient|efficiency|operations?|benefits?|customers?|suppliers?|vendors?|products?|services?|standards?|policies|conditions?|demand|supply|markets?)\b/i.test(p)) continue;
      if (!/[a-z]/i.test(p)) continue;
      const name = titleCase(p);
      const k = name.toLowerCase();
      if (seen.has(k)) continue;
      seen.add(k);
      rows.push({
        name,
        symbol: null,
        side: 'supplier',
        evidence,
        source,
        basis: 'disclosed-report',
        amount: null,
        share: null,
      });
      if (rows.length >= 20) break;
    }
  }
  return rows;
}

// ---- RPT note miner (annual report) -----------------------------------------------

const TOC_DENY = /overview|contents|performance|approach|value creation|report|annexure|notice|directors report|management discussion|corporate governance|business responsibility|joint ventures|subsidiaries|associates|key management|board of directors|related parties|amount paid|advances/i;
const ENTITY_RE = /([A-Z][A-Za-z0-9&.,'()\- ]{2,60}?(?:Private Limited|Pvt\.? Limited|Pvt\.? Ltd\.?|Public Limited|Limited|Ltd\.?|GmbH|LLC|Pte\.?|B\.V\.|S\.A\.S\.|Sdn|Bhd|Pty|K\.K\.|SpA|Corp|Holdings|Ventures))\b/g;
const LEAD_STRIP = /^(?:vendor|m\/s|ms\.?|shri|smt\.?)\s+/i;

const EXACT_DENY = new Set([
  'joint ventures', 'joint venture', 'subsidiaries', 'subsidiary', 'associates', 'associate',
  'key management personnel', 'board of directors', 'related parties', 'related party',
]);

function cleanRPTName(raw: string): string | null {
  let n = raw.replace(/\s+/g, ' ').trim();
  n = n.split(/(?:^|\s)(?:[UL]\d{5}[A-Z]{2}\d{4}[A-Z]{3}\d{6})\s*\d*\.?\s*/).pop()!.trim();
  n = n.replace(/^(?:\d+\.\s*-?\s*)+/, '').trim();
  n = n.replace(/^Board is not applicable\.?\s*/i, '').trim();
  n = n.replace(LEAD_STRIP, '').trim();
  for (let k = 0; k < 3; k++) {
    const m = n.match(/^(\$|₹|€|£)\s*[\d,.]+\s*(Mn|Bn|crore|lakh|million|billion)?\.?\s*|^[\d,.]+\s*(Mn|Bn|crore|lakh|million|billion)\.?\s*/i);
    if (!m || !m[0].trim()) break;
    n = n.slice(m[0].length).trim();
  }
  n = n.replace(/^(Mn|Bn)\.\s*/i, '').trim();
  n = n.replace(/\s+-\s+/g, '-');
  n = cleanDisplayName(n) ?? n;
  if (n.length < 8 || n.length > 90) return null;
  if (/\d/.test(n) && !/\b(3m|63)\b/i.test(n)) return null;
  if (n.split(/\s+/).length > 6) return null;
  const first = n.split(/\s+/)[0].toLowerCase();
  if (['limited', 'ltd', 'private', 'pvt', 'corporation', 'company', 'enterprises'].includes(first)) return null;
  if (/ltd|limited|private|^pvt/i.test(first)) return null;
  if (/dividend|interest|remuneration/i.test(n)) return null;
  if (/^(operation|formerly|details|detail|statement|total|balance|amount|nature|particulars|name of|sr\.?|s\.?\s?no|customer|vendor|supplier|nil)\b/i.test(n)) return null;
  if (/-JV\b|\bJV of\b/i.test(n)) return null;
  if (TOC_DENY.test(n)) return null;
  if (EXACT_DENY.has(n.toLowerCase())) return null;
  if (!isPlausibleCounterpartyName(n)) return null;
  return n;
}

/**
 * First real rupee amount after a counterparty name on a related-party row.
 * Row serial numbers ("188 Siddhikrupa…") and the "… Nil Customer 188 …"
 * column sequence are not amounts; treating them as money made no-transaction
 * rows look material.
 */
export function parseRptAmountAfterName(afterName: string): number | null {
  const after = afterName.replace(/^[\s.:)\-–—*]+/, '');
  for (const tok of after.matchAll(/\d[\d,]*(?:\.\d+)?/g)) {
    const at = tok.index ?? 0;
    if (at > 150) break;
    const before = after.slice(Math.max(0, at - 26), at);
    const afterTok = after.slice(at + tok[0].length, at + tok[0].length + 36);
    if (/\bNil\b/i.test(before)) continue;
    const v = cleanAmountToken(tok[0]);
    if (v == null || v <= 0 || v > AMOUNT_CAP) continue;
    if (Number.isInteger(v) && v >= 1900 && v <= 2100) continue;
    const bareSmall = !/[.,]/.test(tok[0]) && v < 1000;
    if (bareSmall) {
      // Next row's serial number or a table column label, not rupees.
      if (/^\s*[A-Z][A-Za-z0-9&.'-]*(?:\s+[A-Z][A-Za-z0-9&.'-]*){0,4}\s+(?:Limited|Ltd\.?|Private|Pvt\.?)\b/.test(afterTok)) continue;
      if (/^\s*(?:Customer|Vendor|Supplier|Sale of|Purchase of)\b/i.test(afterTok)) continue;
      if (/\b(?:Customer|Vendor|Supplier|Nil|Sr\.?|S\.?\s?No)\b/i.test(before)) continue;
    }
    return v;
  }
  return null;
}

const SECTION_HEAD = /^\s*(?:[A-Z]\.|\(?[a-z]\)|\(?[ivx]+\)|\d{1,2}\.)?\s*(purchase of|sale of|sales|services received|services rendered|rendering of services|purchase|sale)\b/i;
const FIN_SECTION = /interest|dividend|rent|royalty|remuneration|\bloans?\b|advances?|guarantees?|investments?|deposits?|reimbursement|contribution|donation|borrowings?|payables?|receivables?|balances?|outstanding/i;
const MNA_SKIP = /shar(e|es|holding)|stake|equity|acquisition|merger|amalgamation|invest(ment|ed)?\b|consideration|goodwill|joint venture|engaged in the business|principal activit|carrying (on|out) the business|\bloan\b|repayable|guarantee|security|charge on|pari passu|hypothecat|mortgage|\blien\b|pledge|disposal|divest|non-current|subsidiari[sz]ation/i;
const SAME_LINE_CUST = /sale of|sales|rendering of services|service income|supplied to|supplies to|supply to/;
const SAME_LINE_SUP = /purchase|hiring of|service charges paid/;

function headerSide(line: string | undefined): 'supplier' | 'customer' | 'veto' | null {
  if (!line || line.length > 150) return null;
  if (/subsidiar|joint venture|associate compan|related part/i.test(line)) return 'veto';
  if (FIN_SECTION.test(line)) return 'veto';
  const l = line.toLowerCase();
  if (SECTION_HEAD.test(line)) {
    if (/purchase|services received/.test(l)) return 'supplier';
    if (/sale|rendering/.test(l)) return 'customer';
  }
  return null;
}

/** Digit-dense table exhaust rather than a readable sentence. */
function isSoupEvidence(ev: string): boolean {
  const t = ev.trim();
  if (t.length < 40) return true;
  const digits = (t.match(/[\d().,%]/g) ?? []).length;
  if (digits / Math.max(1, t.length) > 0.45) return true;
  if (/\S{40,}/.test(t)) return true;
  const words = t.split(/\s+/).filter((w) => /[a-zA-Z]{3,}/.test(w));
  if (words.length < 4) return true;
  return false;
}

/** Nearest sentence-sized line mentioning the name plus a relationship verb. */
function nearbySentence(lines: string[], i: number, name: string): string | null {
  const first = name.split(/\s+/)[0].toLowerCase();
  if (first.length < 3) return null;
  for (let d = 0; d <= 3; d++) {
    for (const j of [i - d, i + d]) {
      const line = lines[j];
      if (!line || line.length > 400 || line.length < 40) continue;
      if (!line.toLowerCase().includes(first)) continue;
      if (!/sale|purchase|service|income|deposit|dividend|rent|royalt|commission|contract|supply|suppliem|provided/i.test(line)) continue;
      if (isSoupEvidence(line)) continue;
      return line.slice(0, 240);
    }
  }
  return null;
}

const RPT_TOP_HEAD = /related party (?:transactions|disclosures)/i;
const GROUP_CONTEXT_HEAD = /(?:transactions?\s+with\s+)?(?:subsidiar(?:y|ies)|associate(?:s| companies)?|joint ventures?|key managerial personnel|promoters?|enterprises? owned|group entities|holding company|fellow subsidiar)/i;
const GROUP_ROW_LABEL = /\b(?:subsidiary|associate|joint venture|fellow subsidiary|promoter|group entity|holding company|kmp|key managerial)\b/i;

function mineRPT(text: string, source: string, selfSym: string, selfName: string): DepRow[] {
  const rows: DepRow[] = [];
  const selfN = selfName.toLowerCase().replace(/[^a-z]/g, '').replace(/(ltd|limited|private|pvt)$/, '');
  const lines = text.split(/\n+/).map((l) => l.replace(/\s+/g, ' ').trim()).filter((l) => l.length > 0);
  const seen = new Set<string>();
  // Track the annual-report section we are in: group / subsidiary tables
  // (AOC-1, "transactions with subsidiaries", promoter rows) are related-party
  // disclosures, not market supply-chain counterparties. Listed group names
  // still survive as real listed links.
  let groupVeto = false;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (line.length <= 320) {
      if (RPT_TOP_HEAD.test(line) && !GROUP_CONTEXT_HEAD.test(line)) groupVeto = false;
      else if (GROUP_CONTEXT_HEAD.test(line) && !/(?:sale of|purchase of|rendering of)/i.test(line)) groupVeto = true;
      if (/^(?:annexure|notes?\s+to|standalone|consolidated)\b/i.test(line)) {
        // A new annexure/statement starts fresh; AOC-1 itself re-arms the veto.
        if (!GROUP_CONTEXT_HEAD.test(line)) groupVeto = false;
      }
    }
    if (line.length > 600) continue;
    const short = line.length < 60;
    const window = short
      ? [line, lines[i + 1], lines[i + 2], lines[i + 3], lines[i + 4]].filter(Boolean).join(' ')
      : line;
    ENTITY_RE.lastIndex = 0;
    let em: RegExpExecArray | null;
    while ((em = ENTITY_RE.exec(window)) && rows.length < 80) {
      const name = cleanRPTName(em[1]);
      if (!name) continue;
      const own = name.toLowerCase().replace(/[^a-z]/g, '').replace(/(ltd|limited|private|pvt)$/, '');
      if (own.includes(selfN) || selfN.includes(own)) continue;
      const listed = resolveByName(name, selfSym, true);
      if (isIntraGroupUnlisted(name, selfName, listed, selfSym)) continue;
      const wide = `${lines[i - 2] ?? ''} ${lines[i - 1] ?? ''} ${line} ${lines[i + 1] ?? ''}`;
      if (MNA_SKIP.test(wide)) continue;
      const above = headerSide(lines[i - 1]);
      const above2 = headerSide(lines[i - 2]);
      if (above === 'veto' || above2 === 'veto') continue;
      if (!listed && groupVeto) continue;
      let side: 'supplier' | 'customer' | null = null;
      if (above === 'supplier' || above === 'customer') side = above;
      else if (above2 === 'supplier' || above2 === 'customer') side = above2;
      else if (SAME_LINE_SUP.test(line)) side = 'supplier';
      else if (SAME_LINE_CUST.test(line)) side = 'customer';
      if (!side) continue;
      if (/dividend|interest|remuneration|\bguarantee\b/i.test(window)
        && !/purchase of|sale of|sales|rendering of services|service income|service charges|hiring of/i.test(window)) continue;
      // The counterparty's own amount sits right after its name on the row.
      // Searching the whole window borrows the NEXT entity's amount in dense
      // RPT tables (JSW Cement credited with Jindal Saw's figure, etc.).
      const afterRaw = window.slice(em.index + em[0].length, em.index + em[0].length + 180);
      // "… Sale of electricity Nil * Customer…" is a Nil transaction row;
      // never let the next row's serial number become its amount.
      const nilRow = /Nil\b/.test(afterRaw.slice(0, 120));
      const amount = nilRow ? null : parseRptAmountAfterName(afterRaw);
      if (amount == null) {
        const before = window.slice(0, Math.max(0, em.index)).slice(-80);
        if (!/(sale of|sales to|supplied to|supplies to|purchase of|purchases from)[^.]{0,60}$/i.test(before)) continue;
      }
      // Dense mega-lines (whole RPT table on one pdf-parse line) attribute
      // amounts and sides to the wrong entity. Only a relational phrase
      // immediately before the name earns a row there; short-line tables
      // keep the header-side logic below.
      if (line.length > 250 || /-{4,}/.test(window)) {
        const before = window.slice(0, em.index).slice(-90);
        if (!/(purchases? from|bought from|sales? to|sold to|supplies to|supplied to|supply to)[^.]{0,50}$/i.test(before)) continue;
        if (amount == null) continue;
      }
      // Assurance / governance counterparties (SGS India assurance, auditors,
      // secretarial agencies) are not suppliers/customers, however RPT-adjacent
      // the PDF layout makes them look.
      if (/independent reasonable assurance|statutory audit|auditor'?s report|secretarial audit|assurance provider|BRSR/i.test(window)
        && !/purchase of|sale of|sales to|supplied to|purchases from/i.test(window)) continue;
      if (/(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]* \d{1,2},? \d{4}|\b\d{1,2}-\d{1,2}-\d{2,4}|\b\d{1,2}\/\d{1,2}\/\d{2,4}/.test(window)
        && !SAME_LINE_SUP.test(window) && !SAME_LINE_CUST.test(window)) continue;
      if (amount === 0) continue;
      // Unlisted group entities tagged in the RPT table itself ("…Limited
      // Associate 4.33", "…Subsidiary", promoter/group-entity rows) are the
      // company's own group, not market counterparties. Listed names stay.
      if (!listed) {
        const afterName = window.slice(em.index + em[0].length, em.index + em[0].length + 90);
        const beforeName = window.slice(Math.max(0, em.index - 80), em.index);
        if (GROUP_ROW_LABEL.test(afterName) || GROUP_ROW_LABEL.test(beforeName)) continue;
        if (/\b(?:subsidiar|associate compan|joint venture|aoc\s*-?\s*1|salient features of the financial statements of subsid)/i.test(wide)) continue;
        // A "Nil" row has no transaction amount — not a supply dependency.
        if (nilRow) continue;
        // Digit-soup evidence with no readable amount phrase: table exhaust.
        if (amount == null && isSoupEvidence(window)) continue;
      }
      if (!listed && isGarbageName(name)) continue;
      const display = listed ? listed.name : name;
      const k = `${side}|${(listed?.symbol ?? display).toLowerCase()}`;
      if (seen.has(k)) continue;
      seen.add(k);
      let evidence = window
        .replace(/(?:[UL]\d{5}[A-Z]{2}\d{4}[A-Z]{3}\d{6})/g, '')
        .replace(/\s+/g, ' ').trim()
        .slice(Math.max(0, em.index - 100), em.index + 140);
      // Table exhaust ("49.66(1.76)285.00(285.00)…") is not a quote: prefer
      // a nearby real sentence naming the counterparty, else cite plainly.
      if (isSoupEvidence(evidence)) {
        const sent = nearbySentence(lines, i, name) ?? nearbySentence(lines, i, display);
        evidence = sent ?? `“${display}” named in ${source} related-party transactions.`;
      }
      rows.push({
        name: display,
        symbol: listed ? listed.symbol : null,
        side,
        evidence,
        source,
        basis: 'disclosed-rpt',
        amount,
        share: parseShare(window),
      });
    }
  }
  return rows;
}

// Legacy table miner retained for backwards-compatible exports/tests; v12
// uses the layout-aware extractRpt path in supply-chain.ts.
void mineRPT;

// ---- v2 miners: about, cost split, revenue geo split, price factors -------
// All disclosed-only: every emitted item carries verbatim evidence or comes
// from a self-validating table (parts sum to a stated total). Anything that
// fails validation is dropped, never estimated.

function deEnt(s: string): string {
  return s.replace(/&amp;/g, '&').replace(/&nbsp;|&#160;/g, ' ').replace(/&[a-z]+;/g, ' ');
}

/** Screener company-profile: about paragraph + key-point highlights. */
function mineAbout(html: string): { text: string; highlights: string[] } | null {
  const ci = html.indexOf('company-profile');
  if (ci < 0) return null;
  const sec = html.slice(ci, ci + 9000);
  const end = sec.search(/Read More/i);
  const scope = end > 0 ? sec.slice(0, end) : sec;
  const paras: string[] = [];
  for (const m of scope.matchAll(/<p[^>]*>([\s\S]{20,1500}?)<\/p>/gi)) {
    const t = deEnt(m[1].replace(/<[^>]+>/g, ' ')).replace(/\[\d+\]/g, '').replace(/\s+/g, ' ').trim();
    if (t.length >= 60) paras.push(t);
    if (paras.length >= 2) break;
  }
  if (!paras.length || paras[0].length < 80) return null;
  const highlights = paras.length > 1
    ? paras[1].split(/(?<=[.!?])\s+(?=[A-Z0-9("])/g).map((s) => s.trim()).filter((s) => s.length > 30 && s.length <= 200).slice(0, 4)
    : [];
  return { text: paras[0].slice(0, 600), highlights };
}

/** Clean standalone number token (international or Indian grouping). Null otherwise. */
function cleanNum(tok: string): number | null {
  const t = tok.replace(/[()]/g, '');
  if (/^\d{1,3}(,\d{3})*(\.\d+)?$/.test(t)) return Number(t.replace(/,/g, ''));
  if (/^\d{1,2}(,\d{2})*(,\d{3})(\.\d+)?$/.test(t)) return Number(t.replace(/,/g, ''));
  return null;
}

function signedNum(tok: string): number | null {
  const neg = /^\(.*\)$/.test(tok.trim());
  const v = cleanNum(tok);
  return v == null ? null : neg ? -v : v;
}

/**
 * Which number column is the current year? Notes tables print
 * "March 31, 2026 March 31, 2025" (current first); division tables print
 * "FY25 FY26" (current second). Detect from year headers ≤8 lines above.
 * Returns 0 (current = nums[0]) or 1 (current = nums[1]).
 */
function colOrder(lines: string[], blockStart: number): 0 | 1 {
  for (let i = Math.max(0, blockStart - 8); i < blockStart; i++) {
    const yrs: number[] = [];
    for (const m of lines[i].matchAll(/(?:FY\s?)?((?:19|20)\d{2})/gi)) {
      let y = Number(m[1]);
      if (m[0].toUpperCase().startsWith('FY') && y < 100) y += 2000;
      if (m[0].toUpperCase().startsWith('FY') && y < 2000) y += 2000;
      yrs.push(y);
    }
    // FY25 style (2-digit)
    for (const m of lines[i].matchAll(/FY\s?(\d{2})\b/gi)) yrs.push(2000 + Number(m[1]));
    if (yrs.length >= 2) return yrs[0] > yrs[1] ? 0 : 1;
    if (yrs.length === 1) return 0;
  }
  return 0;
}

/**
 * Revenue geography split from the Ind AS 108 disaggregation note
 * ("Within India X / Outside India Y" + Total). Picks the pairing whose
 * parts sum exactly to a stated total (largest total wins = consolidated).
 */
function mineRevenueGeo(text: string): { label: string; pct: number }[] | null {
  const lines = text.split(/\n+/).map((l) => l.replace(/\s+/g, ' ').trim()).filter((l) => l.length > 0);
  // Split a glued digit run ("89,98570,898") into current/previous-year pair
  // by trying every split where both sides are clean standalone numbers.
  const splitPair = (run: string): [number, number][] => {
    const out: [number, number][] = [];
    const s = run.replace(/\s+/g, '');
    for (let k = 1; k < s.length; k++) {
      const a = signedNum(s.slice(0, k));
      const b = signedNum(s.slice(k));
      if (a != null && b != null) out.push([a, b]);
    }
    return out;
  };
  const numRun = (line: string, label: RegExp): [number, number][] => {
    const m = line.match(label);
    if (!m) return [];
    const run = line.slice(m[0].length).match(/^[(),\d.\s]+/);
    if (!run) return [];
    return splitPair(run[0]);
  };
  // A total line is either labeled ("Total ...") or a bare number pair
  // ("121,00598,503") — disaggregated-revenue blocks often print the total
  // as bare numbers. Bare lines must yield exactly one valid pair.
  const totalPairs = (line: string): [number, number][] => {
    const labeled = numRun(line, /^Total\s*/i);
    if (labeled.length) return labeled;
    if (/[a-zA-Z]/.test(line)) return [];
    const run = line.match(/^[(),\d.\s]+/);
    if (!run) return [];
    const s = run[0].replace(/\s+/g, '');
    const out: [number, number][] = [];
    for (let k = 1; k < s.length; k++) {
      const a = signedNum(s.slice(0, k));
      const b = signedNum(s.slice(k));
      if (a != null && b != null) out.push([a, b]);
    }
    return out.length === 1 ? out : [];
  };
  interface Geo { a: number; b: number; total: number; la: string; lb: string }
  const cands: Geo[] = [];
  const DBG = process.env.DEPS_DEBUG_GEO === '1';
  // complementary geo label pairs (different companies word it differently)
  const PAIRS: { a: RegExp; b: RegExp; la: string; lb: string }[] = [
    { a: /^Within India\s*/i, b: /^Outside India\s*/i, la: 'Within India', lb: 'Outside India' },
    { a: /^Exports?\s*/i, b: /^Other than exports\s*/i, la: 'Exports', lb: 'Domestic (other than exports)' },
    { a: /^Domestic\s*/i, b: /^Exports?\s*/i, la: 'Domestic', lb: 'Exports' },
    { a: /^India\s*/i, b: /^Outside India\s*/i, la: 'India', lb: 'Outside India' },
  ];
  for (let i = 0; i < lines.length; i++) {
    if (!/disaggregation/i.test(lines[i])) continue;
    if (DBG) console.log(`GEO header L${i}: ${lines[i].slice(0, 80)}`);
    const c = colOrder(lines, i);
    if (DBG) console.log(`GEO colOrder=${c}`);
    for (const P of PAIRS) {
      for (let j = i + 1; j < Math.min(i + 25, lines.length); j++) {
        const wp = numRun(lines[j], P.a);
        if (!wp.length) continue;
        const op = j + 1 < lines.length ? numRun(lines[j + 1], P.b) : [];
        if (!op.length) continue;
        for (let k = j + 2; k < Math.min(j + 7, lines.length); k++) {
          const tp = totalPairs(lines[k]);
          if (!tp.length) continue;
          // anchor: find the (a, b, t) triple whose parts sum to the total
          let bestErr = Infinity;
          let best: Geo | null = null;
          for (const [wa, wb] of wp) {
            for (const [oa, ob] of op) {
              for (const [ta, tb] of tp) {
                const wv = c === 0 ? wa : wb;
                const ov = c === 0 ? oa : ob;
                const tv = c === 0 ? ta : tb;
                if (!(wv > 0) || !(ov >= 0) || !(tv > 0)) continue;
                const err = Math.abs(wv + ov - tv);
                if (err < bestErr) { bestErr = err; best = { a: wv, b: ov, total: tv, la: P.la, lb: P.lb }; }
              }
            }
          }
          if (best && bestErr <= Math.max(2, best.total * 0.005)) cands.push(best);
          break;
        }
      }
    }
  }
  if (!cands.length) return null;
  cands.sort((a, b) => b.total - a.total);
  const g = cands[0];
  return [
    { label: g.la, pct: Math.round((g.a / g.total) * 1000) / 10 },
    { label: g.lb, pct: Math.round((g.b / g.total) * 1000) / 10 },
  ];
}

const FACTOR_MAP: [RegExp, string][] = [
  [/crude|petroleum product|atf\b/i, 'Crude oil prices'],
  [/steel|iron ore|metal prices|aluminium|aluminum/i, 'Steel & metal prices'],
  [/forex|\bdollar\b|USD\b|\bINR\b|currency|exchange rate|\brupee\b/i, 'USD-INR / forex'],
  [/interest rate|borrowing cost|\brepo\b|rate hike|rate cut/i, 'Interest rates'],
  [/monsoon|rainfall/i, 'Monsoon'],
  [/tariff|customs duty|anti-dumping/i, 'Trade tariffs'],
  [/regulat|subsidy|government policy/i, 'Regulation & policy'],
  [/competit|market share|pricing pressure/i, 'Competition'],
  [/\bdemand\b|cyclical|slowdown|downturn/i, 'Demand cyclicality'],
  [/commodity|raw material|input cost/i, 'Input costs'],
  [/inflation|cost inflation|margin pressure/i, 'Cost inflation'],
  [/npa|default|delinquen|credit cost|provisioning/i, 'Asset quality'],
  [/claims? experience|underwriting|combined ratio/i, 'Claims experience'],
  [/freight|logistic|shipping/i, 'Freight & logistics'],
];
const RISK_MARKERS = /offset by|constrained by|exposed to|exposure to|sensitive to|sensitivity|volatile|volatility|vulnerable|susceptible|threat|at risk|headwind|monitorable|cyclical|downturn|slowdown|adverse|pressure|uncertain|depends on|dependence on/i;
const FACTOR_BOILER = /does not create|rating committee|analytical approach|methodology|criteria|chartered accountant|auditor|thank you|good morning|register|login|page \d+ of/i;

/**
 * Price factors: what can move the stock, stated in rating-rationale
 * offset clauses and AR risk narratives. Sentence must carry BOTH a risk
 * marker and a factor noun; every factor ships its verbatim evidence.
 */
function mineFactors(text: string, source: string): { label: string; evidence: string; source: string }[] {
  const out: { label: string; evidence: string; source: string }[] = [];
  const seen = new Set<string>();
  for (const sent of sentences(text.replace(/\s+/g, ' '))) {
    if (sent.length > 600 || FACTOR_BOILER.test(sent)) continue;
    const mk = RISK_MARKERS.exec(sent);
    if (!mk || mk.index == null) continue;
    for (const [re, label] of FACTOR_MAP) {
      const fm = re.exec(sent);
      // factor noun must sit near the risk marker — distant co-occurrence
      // in long sentences is how the false positives happened
      if (!fm || fm.index == null || Math.abs(fm.index - mk.index) > 200) continue;
      if (seen.has(label)) break;
      seen.add(label);
      const at = Math.max(0, Math.min(fm.index, mk.index) - 60);
      out.push({ label, evidence: sent.slice(at, at + 220).trim(), source });
      break;
    }
    if (out.length >= 6) break;
  }
  return out;
}

const SCHED_LABELS: [RegExp, string][] = [
  [/material cost/i, 'Raw materials'],
  [/manufacturing cost/i, 'Manufacturing'],
  [/employee cost/i, 'Employee costs'],
  [/other cost/i, 'Other costs'],
];

/**
 * Cost split from Screener's P&L expense schedules
 * (/api/company/{id}/schedules/?parent=Expenses&section=profit-loss):
 * clean "% of sales" buckets, consolidated preferred, standalone fallback.
 * One cheap JSON fetch — no PDF parsing, no glued-number hazards.
 */
async function fetchCostSchedule(companyId: string): Promise<{ label: string; pct: number }[] | null> {
  for (const scope of ['&consolidated=', '']) {
    try {
      const res = await fetch(
        `https://www.screener.in/api/company/${companyId}/schedules/?parent=Expenses&section=profit-loss${scope}`,
        {
          headers: { 'User-Agent': UA, Accept: '*/*', 'X-Requested-With': 'XMLHttpRequest' },
          signal: AbortSignal.timeout(20000),
        },
      );
      if (!res.ok) continue;
      const j = (await res.json()) as Record<string, Record<string, string>>;
      const years = Object.values(j)
        .flatMap((v) => Object.keys(v ?? {}))
        .filter((k) => /^Mar (19|20)\d\d$/.test(k))
        .sort();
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
    } catch { /* try next scope */ }
  }
  return null;
}

/**
 * Schedules endpoint with patient retries: it runs amid a burst of PDF
 * downloads per symbol, so transient rate-limits are retried with backoff
 * instead of silently dropping the cost split.
 */
async function fetchCostScheduleRetry(companyId: string, symbol: string): Promise<{ label: string; pct: number }[] | null> {
  for (let attempt = 0; attempt < 4; attempt++) {
    if (attempt > 0) await new Promise((r) => setTimeout(r, 2000 * attempt));
    try {
      const out = await fetchCostSchedule(companyId);
      if (out) return out;
    } catch { /* retry */ }
  }
  console.log(`deps: ${symbol} cost-schedule unavailable after retries`);
  return null;
}

// ---- screener document discovery -----------------------------------------------------

interface Docs {
  /** Every annual report the page lists, newest first. */
  annualReports: { url: string; label: string; year: number }[];
  rationale: { url: string; label: string }[];
  /** Every concall row the page lists (transcript primaries + ppt companions). */
  concallRows: ConcallDoc[];
  about: { text: string; highlights: string[] } | null;
  companyId: string | null;
}

/** All annual-report links in the documents section, newest first. */
export function parseAnnualReports(html: string): { url: string; label: string; year: number }[] {
  const idx = html.indexOf('documents annual-reports');
  const sec = idx >= 0 ? html.slice(idx, idx + 14000) : html.slice(0, 4000);
  const byYear = new Map<number, { url: string; label: string; year: number }>();
  for (const m of sec.matchAll(/href="([^"]+\.pdf[^"]*)"[^>]*>\s*Annual Report\s+(\d{4})/gi)) {
    const year = Number(m[2]);
    if (!byYear.has(year)) byYear.set(year, { url: m[1].replace(/&amp;/g, '&'), label: `Annual Report ${year}`, year });
  }
  return [...byYear.values()].sort((a, b) => b.year - a.year);
}

/**
 * Quarterly target docs from the concall rows: the first `qRead` rows
 * (newest first as listed), transcript preferred per row, presentation
 * companion kept for the newest `pptCompanions` rows. Pure — unit tested.
 */
export function planQuarterDocs(rows: ConcallDoc[], qRead = Q_READ, pptCompanions = PPT_COMPANIONS): TargetDoc[] {
  const out: TargetDoc[] = [];
  const seenUrl = new Set<string>();
  const push = (d: TargetDoc) => {
    if (seenUrl.has(d.url)) return;
    seenUrl.add(d.url);
    out.push(d);
  };
  rows.slice(0, Math.max(0, qRead)).forEach((row, i) => {
    const period = row.period ?? undefined;
    if (row.kind === 'transcript') {
      const hasCompanionTarget = i < pptCompanions && Boolean(row.pptUrl);
      push({
        kind: 'quarter-transcript',
        label: period ? `Concall transcript ${period}` : 'Concall transcript',
        url: row.url,
        fallbackUrl: !hasCompanionTarget && row.pptUrl ? row.pptUrl : null,
        period: row.period,
      });
      if (hasCompanionTarget && row.pptUrl) {
        push({ kind: 'quarter-ppt', label: period ? `Investor presentation ${period}` : 'Investor presentation', url: row.pptUrl, period: row.period });
      }
    } else {
      push({ kind: 'quarter-ppt', label: period ? `Investor presentation ${period}` : 'Investor presentation', url: row.url, period: row.period });
    }
  });
  return out;
}

/** The full target doc set for the deep read: ARs + quarters + ratings. */
/** Concrete URLs to try for one target: primary, unwrapped PDF-viewer link,
 *  then the same-quarter presentation companion (also unwrapped). */
function docCandidates(doc: TargetDoc): { url: string; label: string }[] {
  const out: { url: string; label: string }[] = [];
  const seen = new Set<string>();
  const push = (url: string | null | undefined, label: string) => {
    if (!url || seen.has(url)) return;
    seen.add(url);
    out.push({ url, label });
  };
  const pushWithViewer = (url: string | null | undefined, label: string) => {
    if (!url) return;
    try {
      const parsed = new URL(url);
      const inner = parsed.searchParams.get('pdf');
      if (inner) {
        const abs = /^https?:\/\//i.test(inner) ? inner : new URL(inner, parsed.origin).href;
        // Prefer the real PDF over the HTML viewer.
        push(abs, label);
        push(url, label);
        return;
      }
    } catch { /* keep raw url */ }
    push(url, label);
  };
  const fallbackLabel = doc.label.includes('presentation')
    ? doc.label
    : `${doc.label} (presentation)`;
  pushWithViewer(doc.url, doc.label);
  if (doc.fallbackUrl && doc.fallbackUrl !== doc.url) pushWithViewer(doc.fallbackUrl, fallbackLabel);
  return out;
}

export function planTargetDocs(docs: Docs, arRead = AR_READ, qRead = Q_READ): TargetDoc[] {
  const ars: TargetDoc[] = docs.annualReports.slice(0, Math.max(0, arRead)).map((a) => ({
    kind: 'annual-report' as const, label: a.label, url: a.url, year: a.year,
  }));
  const quarters = planQuarterDocs(docs.concallRows, qRead);
  const ratings: TargetDoc[] = docs.rationale.map((r) => ({ kind: 'rating' as const, label: r.label, url: r.url }));
  const seen = new Set<string>();
  return [...ars, ...quarters, ...ratings].filter((d) => {
    if (seen.has(d.url)) return false;
    seen.add(d.url);
    return true;
  });
}

function discoverDocsFromHtml(html: string): Docs {
  const rationale: Docs['rationale'] = [];
  for (const mm of html.matchAll(/href="(https:\/\/(?:www\.crisil\.com|www\.icra\.in|www\.careratings\.com|www\.indiaratings\.co\.in)[^"]+?)(?:"|>)/g)) {
    const url = mm[1].replace(/&amp;/g, '&');
    if (/\.(pdf|html)/i.test(url) || /RatingDocs/i.test(url)) {
      if (rationale.some((r) => r.url === url)) continue;
      const mon = (url.match(/(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*/i) ?? [])[1] ?? null;
      const yr = (url.match(/((?:19|20)\d{2})/) ?? [])[1] ?? null;
      const agency = url.includes('crisil') ? 'CRISIL' : url.includes('icra') ? 'ICRA' : url.includes('careratings') ? 'CARE' : 'India Ratings';
      const label = `${agency} rationale${mon ? ` ${mon.slice(0, 3)}-${yr ? yr.slice(-2) : ''}`.replace(/-$/, '') : ''}`;
      // The same rationale is often linked twice (html + pdf) — keep one.
      if (rationale.some((r) => r.label === label)) continue;
      rationale.push({ url, label });
      if (rationale.length >= 2) break;
    }
  }
  return {
    annualReports: parseAnnualReports(html),
    rationale,
    concallRows: parseConcallDocs(html),
    about: mineAbout(html),
    companyId: (html.match(/data-company-id="(\d+)"/) ?? [])[1] ?? null,
  };
}

// ---- rank / sanitize / reverse graph -----------------------------------------

function rowScore(r: DepRow): number {
  let s = 0;
  if (r.share) s += 1000 + r.share;
  if (r.amount && r.amount > 0) s += Math.min(200, Math.log10(r.amount + 1) * 20);
  if (r.symbol) s += 80;
  if (r.basis === 'disclosed-report') s += 40;
  if (r.basis === 'disclosed-rpt') s += 25;
  if (r.basis === 'inferred-reverse') s += 20;
  return s;
}

export function rankDedupe(rows: DepRow[], note: string | null): { suppliers: DepRow[]; customers: DepRow[]; note: string | null } {
  const facts = rows.filter((r) => r.basis === 'disclosed-fact');
  const pickedNote = note
    ?? (facts[0] ? 'No single customer contributes a material share of revenue — the book is diversified.' : null);
  const pick = (side: 'supplier' | 'customer'): DepRow[] => {
    const named = rows.filter((r) => r.side === side && r.basis !== 'disclosed-fact');
    named.sort((a, b) => rowScore(b) - rowScore(a));
    // Merge duplicate sightings of the same counterparty (now across up to
    // 8 quarters + 4 annual reports): keep the strongest evidence, count
    // distinct filings as `mentions`, preserve the seen-window.
    const groups = new Map<string, DepRow[]>();
    for (const r of named) {
      const k = `${r.symbol ?? ''}|${normName(r.name)}`;
      const g = groups.get(k) ?? [];
      g.push(r);
      groups.set(k, g);
    }
    const out: DepRow[] = [];
    for (const g of groups.values()) {
      const best = g[0];
      const sources = new Set(g.map((r) => r.source));
      const seenAts = g.map((r) => r.firstSeenAt).filter((x): x is string => Boolean(x)).sort();
      const seenLast = g.map((r) => r.lastSeenAt).filter((x): x is string => Boolean(x)).sort();
      const rpt = g.find((r) => r.relation || r.relationCategory || (r.transactions && r.transactions.length));
      const txns: RptTxn[] = [];
      for (const r of g) {
        for (const t of r.transactions ?? []) {
          if (!txns.some((x) => x.kind === t.kind && x.side === t.side && x.amount === t.amount && x.priorAmount === t.priorAmount)) txns.push(t);
        }
      }
      out.push({
        ...best,
        relation: rpt?.relation ?? best.relation ?? null,
        relationCategory: rpt?.relationCategory ?? best.relationCategory ?? null,
        role: rpt?.role ?? best.role ?? null,
        transactions: txns.length ? txns.slice(0, 24) : (best.transactions ?? null),
        unit: rpt?.unit ?? best.unit ?? null,
        mentions: Math.max(best.mentions ?? 0, sources.size),
        firstSeenAt: seenAts[0] ?? best.firstSeenAt ?? null,
        lastSeenAt: seenLast[seenLast.length - 1] ?? best.lastSeenAt ?? null,
      });
    }
    out.sort((a, b) => (rowScore(b) + (b.mentions ?? 0) * 15) - (rowScore(a) + (a.mentions ?? 0) * 15));
    return out;
  };
  return { suppliers: pick('supplier'), customers: pick('customer'), note: pickedNote };
}

/** Only a stated concentration ("12% of revenue", "accounts for 15% of
 *  purchases") is a share. A stray percentage elsewhere in a sentence
 *  ("40% of wheat sourced", a shareholding %) is NOT a dependency weight. */
export function explicitShare(evidence: string): number | null {
  const ev = (evidence ?? '').replace(/\s+/g, ' ');
  const m = ev.match(
    /(\d{1,2}(?:\.\d+)?)\s*%\s+of\s+(?:the\s+)?(?:group'?s?\s+)?(?:consolidated\s+|standalone\s+)?(?:total\s+)?(?:revenue|sales|turnover|income|purchases|procurement|cost|raw materials?|material cost)/i,
  );
  if (m) {
    const n = Number(m[1]);
    if (n > 0 && n <= 100) return n;
  }
  const m2 = ev.match(
    /(?:accounts?\s+for|contributes?|constitutes?|comprises?)\s+(?:about\s+|around\s+|nearly\s+)?(\d{1,2}(?:\.\d+)?)\s*%\s+of\s+(?:its\s+|the\s+)?(?:total\s+)?(?:revenue|sales|turnover|income|purchases|procurement|cost|raw materials?)/i,
  );
  if (m2) {
    const n = Number(m2[1]);
    if (n > 0 && n <= 100) return n;
  }
  return null;
}

function sanitizeRow(r: DepRow, selfSym: string, selfName: string): DepRow | null {
  if (r.basis === 'disclosed-fact' || /diversified customer/i.test(r.name)) {
    return {
      ...r,
      name: 'Diversified customer base (no single large customer)',
      symbol: null,
      side: 'customer',
      basis: 'disclosed-fact',
      via: null,
    };
  }
  if (r.basis === 'inferred-reverse') {
    if (!r.symbol || r.symbol === selfSym) return null;
    const co = BY_SYM.get(r.symbol);
    const share = explicitShare(r.evidence ?? '');
    return {
      ...r,
      name: co?.name ?? r.name,
      symbol: r.symbol,
      amount: r.amount ?? null,
      share,
    };
  }
  const rptDirect = r.basis === 'disclosed-rpt'
    && Boolean(r.relation || r.relationCategory || (r.transactions && r.transactions.length));
  if (!rptDirect && r.basis === 'disclosed-report' && r.evidence) {
    const inferred = sideFromSentence(r.evidence.toLowerCase(), selfSym);
    if (inferred) r = { ...r, side: inferred };
  }
  const evidence = r.evidence ?? '';
  const commodity = !rptDirect && r.side === 'supplier' && /raw material/i.test(evidence);
  const rawDisplay = r.name.replace(/\s+/g, ' ').trim();
  const name = rptDirect
    ? (rawDisplay.length >= 2 && rawDisplay.length <= 120 ? rawDisplay : null)
    : cleanDisplayName(r.name) ?? (commodity ? titleCase(r.name.replace(/\s+/g, ' ').trim()) : null);
  if (!name || name.length < 3 || name.length > 120) return null;
  let listed = commodity
    ? null
    : (r.basis === 'disclosed-rpt' ? resolveByName(name, selfSym, true) : resolveByName(name, selfSym))
    ?? (r.symbol && r.basis !== 'disclosed-report' ? BY_SYM.get(r.symbol) ?? null : null);
  if (listed && listed.symbol === selfSym) return null;
  if (listed && !rptDirect && !evidenceSupports(listed, evidence)) {
    if (r.basis === 'disclosed-report') return null;
    listed = null;
  }
  if (!rptDirect && isIntraGroupUnlisted(name, selfName, listed, selfSym)) return null;
  if (!rptDirect && !listed && !commodity && isGarbageName(name)) return null;
  // Real counterparties only: prose fragments and governance/policy phrases
  // ("Supplier Code of Conduct", "Environment (HSE) requirements") are not
  // companies. RPT rows are kept even for group companies / trusts because the
  // related-party map is deliberately meant to include them.
  if (!rptDirect && !listed && !commodity) {
    if (r.basis === 'disclosed-report' && GOV_SENTENCE_RE.test(evidence)) return null;
    if (r.basis === 'disclosed-rpt' && GROUP_ROW_LABEL.test(evidence)) return null;
    if (r.basis === 'disclosed-rpt' && /Nil\b\s*\*?\s*(?:Customer|Vendor|Supplier)\b/i.test(evidence)) return null;
    // Legacy bug: the next row's serial was stored as this row's amount
    // ("… Nil * Customer 188 Siddhi…"). Such rows are table exhaust.
    if (r.basis === 'disclosed-rpt' && /\b(?:Customer|Vendor|Supplier)\s+\d{1,4}\s*[A-Z][a-z]/.test(evidence)) return null;
    if (!isPlausibleCounterpartyName(name, false)) return null;
    if (r.basis === 'disclosed-rpt' && /\bNil\b/.test(evidence) && !r.amount) return null;
  }
  if (commodity) {
    if (!isPlausibleCounterpartyName(name, true)) return null;
    if (/\b(?:rates? or prices|laws? and regulations|acts of god|terrorism|pandemics?|pricing environment|changes in)\b/i.test(evidence)) return null;
  }
  if (!rptDirect && !commodity && r.basis === 'disclosed-report' && GOV_SENTENCE_RE.test(evidence)) return null;
  if (!rptDirect && /independent reasonable assurance|statutory audit|assurance provider/i.test(evidence)) return null;
  // Only related-party rows carry a rupee amount. Sentence rows otherwise
  // picked up contract years / shareholding % as if they were money.
  const rawAmount = rptDirect
    ? r.amount ?? null
    : commodity ? null
      : r.basis === 'disclosed-rpt'
        ? (r.amount ?? parseAmount(evidence))
        : null;
  // Stored rows from older engines can carry glued digit-run amounts
  // (1.9e15) — outside the plausible cap they count as no amount at all.
  const amount = rawAmount != null && rawAmount > 0 && rawAmount <= AMOUNT_CAP ? rawAmount : null;
  // Unlisted RPT row whose only evidence is digit soup is table exhaust.
  if (!rptDirect && !listed && !commodity && r.basis === 'disclosed-rpt' && amount == null && isSoupEvidence(evidence)) return null;
  const share = rptDirect || commodity ? null : explicitShare(evidence);
  return {
    ...r,
    name: listed ? listed.name : name,
    symbol: listed ? listed.symbol : null,
    amount,
    share,
    via: r.via ?? null,
  };
}

function sanitizeEntry(entry: DepEntry, selfSym: string, selfName: string): DepEntry {
  const cleaned = [...entry.suppliers, ...entry.customers]
    .map((r) => sanitizeRow(r, selfSym, selfName))
    .filter((r): r is DepRow => r != null);
  const ranked = rankDedupe(cleaned, entry.note ?? null);
  return {
    ...entry,
    suppliers: ranked.suppliers,
    customers: ranked.customers,
    note: ranked.note,
    engineVersion: entry.engineVersion,
  };
}

function applyReverseGraph(data: Record<string, DepEntry>, names: Map<string, string>): void {
  const additions: { sym: string; row: DepRow }[] = [];
  for (const [sym, entry] of Object.entries(data)) {
    const selfName = names.get(sym)
      ?? (entry as DepEntry & { name?: string }).name
      ?? entry.suppliers[0]?.via?.name
      ?? sym;
    for (const r of [...entry.suppliers, ...entry.customers]) {
      if (!r.symbol || r.symbol === sym) continue;
      if (r.basis === 'disclosed-fact' || r.basis === 'inferred-reverse') continue;
      const opposite: 'supplier' | 'customer' = r.side === 'customer' ? 'supplier' : 'customer';
      const quote = (r.evidence ?? '').replace(/\s+/g, ' ').trim().slice(0, 160);
      additions.push({
        sym: r.symbol,
        row: {
          name: selfName,
          symbol: sym,
          side: opposite,
          evidence: quote
            ? `Named as ${r.side} in ${sym}'s ${r.source} — “${quote}”`
            : `Named as ${r.side} in ${sym}'s ${r.source}`,
          source: `${sym} · ${r.source}`,
          basis: 'inferred-reverse',
          amount: r.basis === 'disclosed-rpt' ? (r.amount ?? null) : null,
          share: explicitShare(r.evidence ?? ''),
          via: { symbol: sym, name: selfName },
        },
      });
    }
  }
  for (const { sym, row } of additions) {
    const cur = data[sym] ?? {
      suppliers: [],
      customers: [],
      sources: [],
      checkedAt: '',
      note: null,
      engineVersion: ENGINE_VERSION,
      about: null,
      costSplit: null,
      revenueGeo: null,
      factors: [],
    };
    const bucket = row.side === 'supplier' ? cur.suppliers : cur.customers;
    const key = `${row.symbol}|${row.side}`;
    if (bucket.some((x) => x.symbol === row.symbol && x.side === row.side)) continue;
    if (bucket.some((x) => `${x.symbol}|${x.side}` === key)) continue;
    bucket.push(row);
    data[sym] = cur;
  }
  for (const [sym, entry] of Object.entries(data)) {
    const name = names.get(sym) ?? sym;
    data[sym] = sanitizeEntry(entry, sym, name);
  }
}

// ---- RPT intelligence assembly ---------------------------------------------------------

interface RptSourceExtraction {
  rpt: RptExtraction;
  source: string;
}

interface RptIntelligence {
  rows: DepRow[];
  relatedParties: DepRelatedParty[];
  relatedGroups: DepRelatedGroup[];
  relatedPartyGroups: DepRelatedRosterGroup[];
}

function txnSummary(txns: RptTxn[], max = 3): string {
  return txns
    .slice()
    .sort((a, b) => Math.abs(b.amount ?? 0) - Math.abs(a.amount ?? 0))
    .slice(0, max)
    .map((t) => {
      const amt = t.amount != null ? `₹${t.amount.toLocaleString('en-IN', { maximumFractionDigits: 2 })} cr` : 'amount n/d';
      return `${t.kind} (${amt})`;
    })
    .join('; ');
}

function mergeTxnLists(a: RptTxn[] | null | undefined, b: RptTxn[] | null | undefined): RptTxn[] {
  const out: RptTxn[] = [];
  for (const t of [...(a ?? []), ...(b ?? [])]) {
    if (!out.some((x) => x.kind === t.kind && x.side === t.side && x.amount === t.amount && x.priorAmount === t.priorAmount)) out.push(t);
  }
  return out.sort((x, y) => Math.abs(y.amount ?? 0) - Math.abs(x.amount ?? 0)).slice(0, 24);
}

function buildRptIntelligence(symbol: string, selfName: string, extractions: RptSourceExtraction[]): RptIntelligence {
  const selfKey = normName(selfName);
  const parties = new Map<string, DepRelatedParty>();
  const groups = new Map<string, DepRelatedGroup>();
  const roster = new Map<string, { category: RptRelationCategory; relation: string; names: Set<string> }>();

  for (const { rpt, source } of extractions) {
    for (const r of rpt.roster) {
      if (normName(r.name) === selfKey) continue;
      const key = `${r.category}|${r.relation}`;
      const g = roster.get(key) ?? { category: r.category, relation: r.relation, names: new Set<string>() };
      if (g.names.size < 300) g.names.add(r.name);
      roster.set(key, g);
    }
    for (const p of rpt.parties) {
      if (!p.name || normName(p.name) === selfKey) continue;
      if (!p.transactions.length) continue;
      const listed = resolveByName(p.name, symbol, true);
      if (listed && listed.symbol === symbol) continue;
      const name = listed?.name ?? p.name;
      const key = normName(name);
      if (!key) continue;
      const txns = mergeTxnLists(p.transactions, null).slice(0, 16);
      const amount = p.amount ?? (txns.reduce((m, t) => Math.max(m, Math.abs(t.amount ?? 0)), 0) || null);
      const cur = parties.get(key);
      if (!cur) {
        parties.set(key, {
          name,
          symbol: listed?.symbol ?? null,
          relation: p.relation || 'Related party',
          category: p.category,
          transactions: txns,
          amount,
          priorAmount: p.priorAmount,
          unit: rpt.unit,
          source,
        });
      } else {
        cur.transactions = mergeTxnLists(cur.transactions, p.transactions);
        cur.amount = Math.max(cur.amount ?? 0, amount ?? 0) || null;
        cur.priorAmount = Math.max(cur.priorAmount ?? 0, p.priorAmount ?? 0) || null;
        cur.unit = cur.unit ?? rpt.unit;
        if ((!cur.source || cur.source < source)) cur.source = source;
      }
    }
    for (const g of rpt.groups) {
      const key = `${g.label}|${g.relation}`;
      const cur = groups.get(key);
      if (!cur) {
        groups.set(key, { label: g.label, relation: g.relation, transactions: mergeTxnLists(g.transactions, null).slice(0, 16), amount: g.amount, priorAmount: g.priorAmount, source });
      } else {
        cur.transactions = mergeTxnLists(cur.transactions, g.transactions);
        cur.amount = Math.max(cur.amount ?? 0, g.amount ?? 0) || null;
        cur.priorAmount = Math.max(cur.priorAmount ?? 0, g.priorAmount ?? 0) || null;
        if (!cur.source || cur.source < source) cur.source = source;
      }
    }
  }

  const relatedParties = [...parties.values()]
    .map((p) => ({ ...p, transactions: p.transactions.filter((t) => t.amount != null || t.priorAmount != null).slice(0, 16) }))
    .filter((p) => p.transactions.length > 0)
    .sort((a, b) => (b.amount ?? 0) - (a.amount ?? 0))
    .slice(0, 160);

  const rows: DepRow[] = [];
  for (const p of relatedParties) {
    const rev = p.transactions.filter((t) => t.side === 'revenue');
    const cost = p.transactions.filter((t) => t.side === 'cost');
    if (!rev.length && !cost.length) continue;
    const revSum = rev.reduce((s, t) => s + Math.abs(t.amount ?? 0), 0);
    const costSum = cost.reduce((s, t) => s + Math.abs(t.amount ?? 0), 0);
    const side: 'supplier' | 'customer' = rev.length && cost.length
      ? (revSum >= costSum ? 'customer' : 'supplier')
      : rev.length ? 'customer' : 'supplier';
    const roles: string[] = [];
    if (rev.length) roles.push('Customer');
    if (cost.length) roles.push('Supplier');
    if (p.category && p.category !== 'other') roles.push(p.relation);
    else if (p.relation) roles.push(p.relation);
    rows.push({
      name: p.name,
      symbol: p.symbol,
      side,
      evidence: `${p.name} (${p.relation}) — ${txnSummary(p.transactions, 3)}.`,
      source: p.source ?? 'Annual Report',
      basis: 'disclosed-rpt',
      amount: p.amount,
      share: null,
      relation: p.relation,
      relationCategory: p.category,
      role: roles.join(' · '),
      unit: p.unit ?? '₹ crore',
    });
  }

  const relatedGroups = [...groups.values()]
    .map((g) => ({ ...g, transactions: g.transactions.filter((t) => t.amount != null || t.priorAmount != null) }))
    .filter((g) => g.transactions.length > 0)
    .sort((a, b) => (b.amount ?? 0) - (a.amount ?? 0))
    .slice(0, 40);

  const relatedPartyGroups: DepRelatedRosterGroup[] = [...roster.values()]
    .map((g) => ({ category: g.category, relation: g.relation, count: g.names.size, names: [...g.names].sort((a, b) => a.localeCompare(b)) }))
    .filter((g) => g.names.length > 0)
    .sort((a, b) => b.count - a.count);

  return { rows, relatedParties, relatedGroups, relatedPartyGroups };
}

function mergeRelatedPartyLists(prev: DepRelatedParty[] | null | undefined, next: DepRelatedParty[]): DepRelatedParty[] {
  const map = new Map<string, DepRelatedParty>();
  for (const p of [...(prev ?? []), ...next]) {
    const key = p.symbol ? `sym:${p.symbol}` : normName(p.name);
    if (!key) continue;
    const cur = map.get(key);
    if (!cur) { map.set(key, { ...p, transactions: [...p.transactions] }); continue; }
    cur.transactions = mergeTxnLists(cur.transactions, p.transactions).slice(0, 16);
    cur.amount = Math.max(cur.amount ?? 0, p.amount ?? 0) || null;
    cur.priorAmount = Math.max(cur.priorAmount ?? 0, p.priorAmount ?? 0) || null;
    if (!cur.relation || cur.relation === 'Related party') cur.relation = p.relation;
    if (!cur.source || (p.source && p.source > cur.source)) cur.source = p.source;
  }
  return [...map.values()].sort((a, b) => (b.amount ?? 0) - (a.amount ?? 0)).slice(0, 160);
}

function mergeRelatedGroups(prev: DepRelatedGroup[] | null | undefined, next: DepRelatedGroup[]): DepRelatedGroup[] {
  const map = new Map<string, DepRelatedGroup>();
  for (const g of [...(prev ?? []), ...next]) {
    const key = `${g.label}|${g.relation}`;
    const cur = map.get(key);
    if (!cur) { map.set(key, { ...g, transactions: [...g.transactions] }); continue; }
    cur.transactions = mergeTxnLists(cur.transactions, g.transactions).slice(0, 16);
    cur.amount = Math.max(cur.amount ?? 0, g.amount ?? 0) || null;
    cur.priorAmount = Math.max(cur.priorAmount ?? 0, g.priorAmount ?? 0) || null;
  }
  return [...map.values()].filter((g) => g.transactions.length > 0).sort((a, b) => (b.amount ?? 0) - (a.amount ?? 0)).slice(0, 40);
}

function mergeRosterGroups(prev: DepRelatedRosterGroup[] | null | undefined, next: DepRelatedRosterGroup[]): DepRelatedRosterGroup[] {
  const map = new Map<string, { category: RptRelationCategory; relation: string; names: Set<string> }>();
  for (const g of [...(prev ?? []), ...next]) {
    const key = `${g.category}|${g.relation}`;
    const cur = map.get(key) ?? { category: g.category, relation: g.relation, names: new Set<string>() };
    for (const n of g.names) if (cur.names.size < 300) cur.names.add(n);
    map.set(key, cur);
  }
  return [...map.values()]
    .map((g) => ({ category: g.category, relation: g.relation, count: g.names.size, names: [...g.names].sort((a, b) => a.localeCompare(b)) }))
    .sort((a, b) => b.count - a.count);
}

// ---- per-symbol pipeline ---------------------------------------------------------------

function slimNoPageEntry(now: string): DepEntry {
  return {
    suppliers: [], customers: [], sources: [], checkedAt: now, note: null,
    engineVersion: ENGINE_VERSION, about: null, costSplit: null, revenueGeo: null, factors: [],
    coverage: {
      pageFound: false, annualReportsRead: 0, annualReportsAvailable: 0, annualYears: [],
      quartersRead: 0, quartersAvailable: 0, quartersFrom: null, quartersTo: null,
      ratingsRead: 0, docsRead: 0, docsFailed: 0, complete: false, readAt: null,
    },
    readDocHashes: [], watchCheckedAt: now,
  };
}

function rowKey(r: DepRow): string {
  return `${r.side}|${r.symbol ?? ''}|${normName(r.name)}`;
}

/**
 * Deep-read one symbol across its target docs (8 quarters + 4 annual
 * reports + ratings by default). With a previous entry and no engine bump
 * this is INCREMENTAL: only docs whose URL hash is not yet stored are
 * fetched, and their rows merge into the previous entry. `html` lets the
 * watch pass hand over the page it already downloaded.
 */
async function processSymbol(symbol: string, selfName: string, prev: DepEntry | null, html?: string, pageUrlHint?: string | null): Promise<DepEntry | null> {
  const now = new Date().toISOString();
  let docs: Docs;
  let resolvedUrl: string | null = pageUrlHint ?? prev?.pageUrl ?? null;
  if (html) {
    docs = discoverDocsFromHtml(html);
  } else {
    const page = await fetchCompanyPage(symbol, selfName, prev?.pageUrl ?? null);
    if (!page.ok) {
      if (!page.pageFound) return prev ? { ...prev, watchCheckedAt: now } : slimNoPageEntry(now);
      // Transient failure (timeout/5xx/rate limit): never park the stock on
      // the no-page fuse; keep the previous entry and retry next run.
      return prev ? { ...prev, watchCheckedAt: now } : null;
    }
    resolvedUrl = page.pageUrl;
    docs = discoverDocsFromHtml(page.html);
  }

  const targets = planTargetDocs(docs);
  const rebuild = FORCE_FULL || !prev || (prev.engineVersion ?? 0) < ENGINE_VERSION || !prev.coverage;
  const prevHashes = new Set(rebuild ? [] : (prev?.readDocHashes ?? []));
  const docsToRead = rebuild ? targets : targets.filter((t) => !prevHashes.has(docHash(t.url)));

  const incoming: DepRow[] = [];
  const push = (rows: DepRow[]) => {
    for (const r of rows) incoming.push({ ...r, firstSeenAt: r.firstSeenAt ?? now, lastSeenAt: now });
  };
  const factors: { label: string; evidence: string; source: string }[] = [];
  const newSources: { label: string; url: string }[] = [];
  const readHashes = new Set(prevHashes);
  let docsFailed = rebuild ? 0 : (prev?.coverage?.docsFailed ?? 0);
  let geoCandidate: { label: string; pct: number }[] | null = null;
  const signalLists: SupplySignal[][] = [];
  const rptExtractions: RptSourceExtraction[] = [];

  for (const doc of docsToRead) {
    try {
      if (doc.kind === 'rating') {
        const ratingHtml = await tryOnce(() => fetchText(doc.url));
        if (!ratingHtml) { docsFailed += 1; continue; }
        const clean = cleanHtml(ratingHtml);
        push(mineSentences(clean, doc.label, symbol));
        push(mineInputs(clean, doc.label));
        factors.push(...mineFactors(clean, doc.label));
        signalLists.push(extractSupplySignals(clean, doc.label, { docKind: 'rating' }));
        readHashes.add(docHash(doc.url));
        newSources.push({ label: doc.label, url: doc.url });
      } else {
        let usedUrl = doc.url;
        let label = doc.label;
        let pdf: { text: string; layoutText: string; pages: number } | null = null;
        // Many companies host transcripts behind a site PDF viewer
        // (?pdf=/path/file.pdf) or a flaky CDN, while BSE lists the same
        // quarter's presentation as a clean PDF. Try the unwrapped PDF link
        // first, then the companion instead of losing the quarter.
        for (const cand of docCandidates(doc)) {
          pdf = await tryOnce(() => fetchPdfText(cand.url));
          if (pdf) {
            usedUrl = cand.url;
            label = cand.label;
            break;
          }
        }
        if (!pdf) { docsFailed += 1; continue; }
        if (doc.kind === 'annual-report') {
          // Layout-preserving text is required for RPT tables; plain text is
          // used for prose signals and narrative mining.
          const rpt = extractRpt(pdf.layoutText, label);
          if (rpt.found) rptExtractions.push({ rpt, source: label });
          if (!geoCandidate) geoCandidate = mineRevenueGeo(pdf.text);
        }
        push(mineSentences(pdf.text, label, symbol));
        push(mineInputs(pdf.text, label));
        factors.push(...mineFactors(pdf.text, label));
        signalLists.push(extractSupplySignals(pdf.text, label, {
          docKind: doc.kind === 'annual-report' ? 'annual-report' : 'quarterly',
          year: doc.year ?? null,
          period: doc.period ?? null,
        }));
        readHashes.add(docHash(doc.url));
        if (usedUrl !== doc.url) readHashes.add(docHash(usedUrl));
        newSources.push({ label, url: usedUrl });
      }
    } catch {
      docsFailed += 1;
    }
  }

  const freshRpt = buildRptIntelligence(symbol, selfName, rptExtractions);
  for (const r of freshRpt.rows) push([r]);
  const relatedParties = !rebuild && prev ? mergeRelatedPartyLists(prev.relatedParties, freshRpt.relatedParties) : freshRpt.relatedParties;
  const relatedGroups = !rebuild && prev ? mergeRelatedGroups(prev.relatedGroups, freshRpt.relatedGroups) : freshRpt.relatedGroups;
  const relatedPartyGroups = !rebuild && prev ? mergeRosterGroups(prev.relatedPartyGroups, freshRpt.relatedPartyGroups) : freshRpt.relatedPartyGroups;
  const priorSignals: SupplySignal[] = !rebuild && prev ? (prev.signals ?? []) : [];
  const signals = mergeSupplySignals([priorSignals, ...signalLists], 12);

  // Merge with the previous entry (incremental), or preserve first-seen
  // sightings across a rebuild so tenure survives engine bumps.
  let combined = incoming;
  if (!rebuild && prev) {
    combined = [...prev.suppliers, ...prev.customers, ...incoming];
  } else if (rebuild && prev) {
    const firstSeen = new Map<string, string>();
    for (const r of [...prev.suppliers, ...prev.customers]) {
      if (r.firstSeenAt) firstSeen.set(rowKey(r), r.firstSeenAt);
    }
    combined = incoming.map((r) => {
      const f = firstSeen.get(rowKey(r));
      return f && f < (r.firstSeenAt ?? f) ? { ...r, firstSeenAt: f } : r;
    });
  }

  const ranked = rankDedupe(combined, null);

  // Coverage state: available = today's target set; read = targets whose
  // hash is stored. Complete only when every current target was mined.
  const hashedTargets = targets.filter((t) => readHashes.has(docHash(t.url)));
  const countKind = (kind: TargetDoc['kind']) => hashedTargets.filter((t) => t.kind === kind).length;
  const quarterTargets = hashedTargets.filter((t) => t.kind === 'quarter-transcript' || t.kind === 'quarter-ppt');
  const quarterPeriods = [...new Set(quarterTargets.map((t) => t.period).filter((p): p is string => Boolean(p)))];
  const coverage: DepCoverage = {
    pageFound: true,
    annualReportsRead: countKind('annual-report'),
    annualReportsAvailable: Math.min(docs.annualReports.length, AR_READ),
    annualYears: hashedTargets.filter((t) => t.kind === 'annual-report').map((t) => t.year ?? 0).filter(Boolean).sort((a, b) => b - a),
    quartersRead: new Set(quarterTargets.map((t) => t.period ?? t.url)).size,
    quartersAvailable: Math.min(docs.concallRows.length, Q_READ),
    quartersFrom: quarterPeriods[0] ?? null,
    quartersTo: quarterPeriods[quarterPeriods.length - 1] ?? null,
    ratingsRead: countKind('rating'),
    docsRead: readHashes.size,
    docsFailed,
    // Zero target docs on a found page = nothing exists to read = complete.
    complete: hashedTargets.length === targets.length,
    readAt: docsToRead.length ? now : (prev?.coverage?.readAt ?? null),
  };

  const sourceSeen = new Set<string>();
  const sources = [...newSources, ...(rebuild ? [] : (prev?.sources ?? []))].filter((s) => {
    if (sourceSeen.has(s.url)) return false;
    sourceSeen.add(s.url);
    return true;
  }).slice(0, 24);

  const seenFactors = new Set<string>();
  const uniqFactors = [...factors, ...(rebuild ? [] : (prev?.factors ?? []))].filter((f) => {
    if (seenFactors.has(f.label)) return false;
    seenFactors.add(f.label);
    return true;
  }).slice(0, 6);

  let costSplit = rebuild ? null : (prev?.costSplit ?? null);
  if (docs.companyId && (docsToRead.length > 0 || !costSplit)) {
    costSplit = (await fetchCostScheduleRetry(docs.companyId, symbol)) ?? costSplit;
  }

  return {
    suppliers: ranked.suppliers,
    customers: ranked.customers,
    sources,
    pageUrl: resolvedUrl,
    checkedAt: now,
    note: ranked.note,
    engineVersion: ENGINE_VERSION,
    about: docs.about ?? (rebuild ? null : (prev?.about ?? null)),
    costSplit,
    revenueGeo: geoCandidate ?? (rebuild ? null : (prev?.revenueGeo ?? null)),
    factors: uniqFactors,
    signals,
    relatedParties,
    relatedGroups,
    relatedPartyGroups,
    coverage,
    readDocHashes: [...readHashes].slice(-80),
    watchCheckedAt: now,
  };
}

// ---- main ----------------------------------------------------------------------------------

function loadStore(): StoreFile | null {
  if (!existsSync(IN_FILE)) return null;
  try {
    const raw = JSON.parse(readFileSync(IN_FILE, 'utf8')) as StoreFile;
    if (!raw || typeof raw !== 'object' || !raw.data) return null;
    return raw;
  } catch {
    return null;
  }
}

function loadUniverseFile(): { symbol: string; name: string; marketCap: number }[] {
  if (!existsSync(UNIVERSE_FILE)) return [];
  try {
    const raw = JSON.parse(readFileSync(UNIVERSE_FILE, 'utf8')) as {
      stocks?: { symbol: string; name: string; mktCap?: number | null }[];
    };
    return (raw.stocks ?? [])
      .filter((s) => s.symbol && s.name)
      .map((s) => ({
        symbol: s.symbol,
        name: s.name,
        // universe.json stores market cap in crore; the rest of this file uses rupees
        marketCap: s.mktCap && s.mktCap > 0 ? s.mktCap * 1e7 : 0,
      }));
  } catch {
    return [];
  }
}

async function fillMissingMcaps(entries: { symbol: string; marketCap: number }[]): Promise<void> {
  const missing = entries.filter((e) => !(e.marketCap > 0));
  if (!missing.length) return;
  let cursor = 0;
  const worker = async () => {
    while (true) {
      const idx = cursor;
      cursor += 1;
      if (idx >= missing.length) return;
      const e = missing[idx];
      try {
        const html = await fetchText(`https://www.screener.in/company/${encodeURIComponent(e.symbol)}/`);
        const m = html.match(/Market Cap\s*<\/span>\s*<span[^>]*>\s*₹\s*<span class="number">([\d,]+)<\/span>\s*Cr/i);
        if (m) {
          const cr = Number(m[1].replace(/,/g, ''));
          if (cr > 0) {
            e.marketCap = cr * 1e7;
            console.log(`deps: mcap fill ${e.symbol} = ${cr.toLocaleString('en-IN')} cr`);
          }
        }
      } catch { /* stays 0 */ }
    }
  };
  await Promise.all(Array.from({ length: Math.min(4, missing.length) }, worker));
}

function listedCount(e: DepEntry): number {
  return [...e.suppliers, ...e.customers].filter((r) => r.symbol && r.basis !== 'disclosed-fact').length;
}

function saveStore(data: Record<string, DepEntry>, coveredLen: number, floorCr: number): void {
  const entries = Object.values(data);
  const coverage = entries.filter((d) => d.suppliers.length + d.customers.length > 0).length;
  const deepCoverage = entries.filter((d) => d.coverage?.complete).length;
  const pageFound = entries.filter((d) => d.coverage?.pageFound).length;
  mkdirSync(join(process.cwd(), 'frontend', 'public'), { recursive: true });
  const out: StoreFile = {
    generatedAt: new Date().toISOString(),
    thresholdCr: floorCr,
    topN: TOP_N_LIMIT > 0 ? TOP_N_LIMIT : coveredLen,
    universe: coveredLen,
    coverage,
    deepCoverage,
    pageFound,
    engineVersion: ENGINE_VERSION,
    data,
  };
  writeFileSync(OUT_FILE, JSON.stringify(out));
  // The UI only needs one symbol. Alongside the monolithic store, publish
  // per-symbol files so the supply-chain page does not download ~50 MB just
  // to show one stock. Files live on automation-data and are served through
  // the existing /data/* rewrite as /data/sc/{SYMBOL}.json.
  if (OUT_FILE === DEFAULT_OUT_FILE) {
    const dir = join(process.cwd(), 'frontend', 'public', 'sc');
    mkdirSync(dir, { recursive: true });
    for (const [sym, entry] of Object.entries(data)) {
      const key = sym.replace(/[^A-Za-z0-9]/g, '_');
      writeFileSync(
        join(dir, `${key}.json`),
        JSON.stringify({ ...out, data: { [sym]: entry } }),
      );
    }
  }
}

async function main(): Promise<void> {
  const LOCK_FILE = `${OUT_FILE}.lock`;
  try {
    if (existsSync(LOCK_FILE)) {
      const age = Date.now() - statSync(LOCK_FILE).mtimeMs;
      if (age < 30 * 60_000) {
        console.log('deps: another run holds the lock — skipping');
        return;
      }
    }
    writeFileSync(LOCK_FILE, String(process.pid));
  } catch { /* disable lock if fs unavailable */ }

  const analysis = JSON.parse(readFileSync(ANALYSIS_FILE, 'utf8')) as {
    stocks: Record<string, { symbol: string; name: string | null; marketCap: number | null }>;
  };
  const analysisEntries = Object.values(analysis.stocks).map((s) => ({
    symbol: s.symbol, name: s.name ?? s.symbol, marketCap: s.marketCap ?? 0,
  }));

  const analysisSyms = new Set(analysisEntries.map((e) => e.symbol));
  const uni = loadUniverseFile().filter((u) => isEquitySecurity(u.name, u.symbol));
  const merged = new Map<string, { symbol: string; name: string }>();
  for (const u of uni) merged.set(u.symbol, { symbol: u.symbol, name: u.name });
  for (const e of analysisEntries) merged.set(e.symbol, { symbol: e.symbol, name: e.name });
  buildIndexes([...merged.values()], analysisSyms);

  const names = new Map<string, string>();
  for (const e of merged.values()) names.set(e.symbol, e.name);

  const capBySym = new Map<string, { symbol: string; name: string; marketCap: number }>();
  for (const u of uni) {
    if (u.marketCap > 0) capBySym.set(u.symbol, { symbol: u.symbol, name: u.name, marketCap: u.marketCap });
  }
  for (const e of analysisEntries) {
    const cur = capBySym.get(e.symbol);
    if (!cur) capBySym.set(e.symbol, { symbol: e.symbol, name: e.name, marketCap: e.marketCap });
    else if (e.marketCap > cur.marketCap) cur.marketCap = e.marketCap;
  }
  let ranked = [...capBySym.values()].filter((e) => e.marketCap > 0).sort((a, b) => b.marketCap - a.marketCap);
  if (TOP_N_LIMIT > 0 && ranked.length < TOP_N_LIMIT && (PER_RUN > 0 || ONLY.length)) {
    await fillMissingMcaps(analysisEntries.filter((e) => !(capBySym.get(e.symbol)?.marketCap)));
    for (const e of analysisEntries) {
      if (!(e.marketCap > 0)) continue;
      const cur = capBySym.get(e.symbol);
      if (!cur) capBySym.set(e.symbol, { symbol: e.symbol, name: e.name, marketCap: e.marketCap });
      else if (e.marketCap > cur.marketCap) cur.marketCap = e.marketCap;
    }
    ranked = [...capBySym.values()].filter((e) => e.marketCap > 0).sort((a, b) => b.marketCap - a.marketCap);
  }
  // All merged names are in scope by default: ranked by market cap, then
  // no-market-cap names (alpha) — the long tail is deep-read in rotation
  // behind the large caps, never silently dropped.
  const rankedSyms = new Set(ranked.map((e) => e.symbol));
  const rankedAll = [
    ...ranked,
    ...[...merged.values()]
      .filter((e) => !rankedSyms.has(e.symbol))
      .map((e) => ({ symbol: e.symbol, name: e.name, marketCap: capBySym.get(e.symbol)?.marketCap ?? 0 }))
      .sort((a, b) => a.symbol.localeCompare(b.symbol)),
  ];
  const covered = TOP_N_LIMIT > 0 ? rankedAll.slice(0, TOP_N_LIMIT) : rankedAll;
  const lastSized = [...covered].reverse().find((e) => e.marketCap > 0);
  const floorCr = lastSized ? Math.round(lastSized.marketCap / 1e7) : 0;
  console.log(`deps: ranked ${ranked.length} sized + ${rankedAll.length - ranked.length} unsized · covering ${covered.length} names · floor ₹${floorCr.toLocaleString('en-IN')} cr · largest ${covered[0]?.symbol ?? '—'}`);

  const prev = loadStore();
  const data: Record<string, DepEntry> = { ...(prev?.data ?? {}) };
  // Keep only operating equities in scope (drop legacy mutual-fund units /
  // bonds that had no company page and inflated the coverage denominator).
  const allowed = new Set(covered.map((e) => e.symbol));
  for (const sym of Object.keys(data)) {
    if (!allowed.has(sym)) delete data[sym];
  }

  // Drop previous reverse edges and rebuild from cleaned disclosed rows so
  // a side-correction never compounds an inverted link.
  for (const entry of Object.values(data)) {
    entry.suppliers = entry.suppliers.filter((r) => r.basis !== 'inferred-reverse');
    entry.customers = entry.customers.filter((r) => r.basis !== 'inferred-reverse');
  }
  for (const [sym, entry] of Object.entries(data)) {
    data[sym] = sanitizeEntry(entry, sym, names.get(sym) ?? sym);
  }

  const staleCutoff = Date.now() - STALE_DAYS * 86_400_000;

  /** Deep-read eligibility: unread, shallow, engine-old, no-page-expired or stale. */
  const needsDeep = (c: { symbol: string }): boolean => {
    const old = data[c.symbol];
    if (!old || !old.checkedAt) return true;
    if ((old.engineVersion ?? 0) < ENGINE_VERSION) return true;
    if (!old.coverage) return true;
    if (!old.coverage.pageFound) {
      const t = Date.parse(old.checkedAt);
      return !Number.isFinite(t) || Date.now() - t > NOPAGE_STALE_DAYS * 86_400_000;
    }
    if (!old.coverage.complete) return true;
    if (new Date(old.checkedAt).getTime() < staleCutoff) return true;
    return false;
  };

  // Deep tiers: never-read OR engine-old entries first (largest market cap
  // first, so quality upgrades land on the names people actually open),
  // then shallow (target docs unread), then complete-but-stale oldest-first.
  const deepTier = (sym: string): number => {
    const e = data[sym];
    if (!e) return 0;
    if ((e.engineVersion ?? 0) < ENGINE_VERSION) return 0;
    if (e.coverage?.pageFound && !e.coverage.complete) return 1;
    if (e.coverage?.pageFound === false) return 3;
    return 2;
  };
  let todo = covered.filter(needsDeep);
  todo.sort((a, b) => {
    const ta = deepTier(a.symbol);
    const tb = deepTier(b.symbol);
    if (ta !== tb) return ta - tb;
    if (ta === 2) {
      const da = Date.parse(data[a.symbol]?.checkedAt ?? '') || 0;
      const db = Date.parse(data[b.symbol]?.checkedAt ?? '') || 0;
      if (da !== db) return da - db;
    }
    const ma = a.marketCap || capBySym.get(a.symbol)?.marketCap || 0;
    const mb = b.marketCap || capBySym.get(b.symbol)?.marketCap || 0;
    if (ma !== mb) return mb - ma;
    return a.symbol.localeCompare(b.symbol);
  });
  if (ONLY.length) {
    todo = ONLY.map((sym) => capBySym.get(sym) ?? {
      symbol: sym,
      name: names.get(sym) ?? sym,
      marketCap: 0,
    });
  } else if (SHARD_TOTAL > 1) {
    // Matrix sharding: every runner sees the same sorted queue and takes
    // its deterministic slice FIRST, then its per-shard cap — slicing the
    // cap before sharding would starve every shard to PER_RUN/TOTAL work.
    todo = todo.filter((_, i) => i % SHARD_TOTAL === SHARD_INDEX).slice(0, PER_RUN);
  } else {
    todo = todo.slice(0, PER_RUN);
  }
  // Targeted (ONLY) runs belong to shard 0 alone.
  if (SHARD_TOTAL > 1 && ONLY.length && SHARD_INDEX > 0) todo = [];
  console.log(`deps: deep-reading ${todo.length} symbols (${ONLY.length ? 'targeted' : `unread/shallow first, then stale, cap ${PER_RUN}`}${SHARD_TOTAL > 1 ? ` · shard ${SHARD_INDEX + 1}/${SHARD_TOTAL}` : ''})`);

  // Watch queue: page-only re-checks for names NOT deep-read this run.
  // ~60% of slots go to the top tier (result-season responsiveness), the
  // rest rotate the tail oldest-watch-first so nothing starves.
  const deepSet = new Set(todo.map((c) => c.symbol));
  const coveredIdx = new Map(covered.map((c, i) => [c.symbol, i] as const));
  const watchPool = covered.filter((c) => !deepSet.has(c.symbol) && data[c.symbol]?.coverage?.pageFound);
  const byWatchAge = (a: { symbol: string }, b: { symbol: string }) =>
    String(data[a.symbol]?.watchCheckedAt ?? '').localeCompare(String(data[b.symbol]?.watchCheckedAt ?? ''));
  const topWatch = watchPool.filter((c) => (coveredIdx.get(c.symbol) ?? 0) < WATCH_TOP_TIER).sort(byWatchAge);
  const tailWatch = watchPool.filter((c) => (coveredIdx.get(c.symbol) ?? 0) >= WATCH_TOP_TIER).sort(byWatchAge);
  const topSlots = Math.min(topWatch.length, Math.max(0, Math.ceil(WATCH_PER_RUN * 0.6)));
  const tailSlots = Math.min(tailWatch.length, Math.max(0, WATCH_PER_RUN - topSlots));
  const watchListAll = [...topWatch.slice(0, topSlots), ...tailWatch.slice(0, tailSlots)];
  const watchList = SHARD_TOTAL > 1
    ? watchListAll.filter((_, i) => i % SHARD_TOTAL === SHARD_INDEX)
    : watchListAll;
  console.log(`deps: watch-checking ${watchList.length} symbols (cap ${WATCH_PER_RUN}, upgrades ≤ ${WATCH_MAX_UPGRADES})`);

  let cursor = 0;
  let withRows = 0;
  let savedAt = 0;
  const worker = async () => {
    while (true) {
      const idx = cursor;
      cursor += 1;
      if (idx >= todo.length) return;
      const c = todo[idx];
      try {
        const prevEntry = data[c.symbol] ?? null;
        const entry = await processSymbol(c.symbol, c.name, prevEntry);
        if (!entry) {
          console.log(`deps: ${c.symbol} transient fetch failure — will retry`);
          continue;
        }
        const n = entry.suppliers.length + entry.customers.length;
        // A no-page slim entry is stored deliberately: it parks the symbol
        // on the 30-day retry fuse instead of re-burning a slot every run.
        // A transient failure over a real previous entry keeps that entry
        // (processSymbol returns it with only watchCheckedAt bumped).
        data[c.symbol] = sanitizeEntry(entry, c.symbol, c.name);
        if (n > 0) withRows += 1;
        const cov = entry.coverage;
        console.log(`deps: ${c.symbol} ${entry.suppliers.length}S/${entry.customers.length}C Q${cov?.quartersRead ?? '?'}/${cov?.quartersAvailable ?? '?'} AR${cov?.annualReportsRead ?? '?'}/${cov?.annualReportsAvailable ?? '?'}${cov?.pageFound === false ? ' NO-PAGE' : ''} src=[${entry.sources.slice(0, 4).map((s) => s.label).join(', ')}]`);
        if (cursor - savedAt >= 25) {
          savedAt = cursor;
          saveStore(data, covered.length, floorCr);
          console.log(`deps: checkpoint saved (${cursor}/${todo.length})`);
        }
      } catch (e) {
        console.log(`deps: ${c.symbol} FAILED ${e instanceof Error ? e.message.slice(0, 80) : e}`);
      }
    }
  };
  if (todo.length) {
    await Promise.all(Array.from({ length: Math.min(POOL_SIZE, Math.max(todo.length, 1)) }, worker));
  }

  // ---- watch pass: detect NEW quarterly results / annual reports ----
  // Page-only checks (parallel, no PDFs); a changed doc set (new hash on a
  // newly listed quarterly result / annual report) is read immediately while
  // upgrade budget remains, otherwise the symbol keeps its old
  // watchCheckedAt and stays at the front of the next watch queue.
  interface WatchCheck {
    c: { symbol: string; name: string };
    html: string;
    pageUrl: string;
    docs: Docs;
    targets: TargetDoc[];
    fresh: TargetDoc[];
  }
  const checks: (WatchCheck | null)[] = new Array(watchList.length).fill(null);
  let watchCursor = 0;
  const watchWorker = async () => {
    while (true) {
      const idx = watchCursor;
      watchCursor += 1;
      if (idx >= watchList.length) return;
      const c = watchList[idx];
      const prevEntry = data[c.symbol];
      if (!prevEntry) continue;
      try {
        const page = await fetchCompanyPage(c.symbol, c.name, prevEntry.pageUrl ?? null);
        if (!page.ok) continue;
        const docs = discoverDocsFromHtml(page.html);
        const targets = planTargetDocs(docs);
        const stored = new Set(prevEntry.readDocHashes ?? []);
        const fresh = targets.filter((t) => !stored.has(docHash(t.url)));
        checks[idx] = { c, html: page.html, pageUrl: page.pageUrl, docs, targets, fresh };
      } catch { /* retried next run */ }
    }
  };
  if (watchList.length) {
    await Promise.all(Array.from({ length: Math.min(6, watchList.length) }, watchWorker));
  }
  let watchUpgrades = 0;
  let watchDeferred = 0;
  for (const chk of checks) {
    if (!chk) continue;
    const { c, html, pageUrl, docs, targets, fresh } = chk;
    const prevEntry = data[c.symbol];
    if (!prevEntry) continue;
    try {
      if (pageUrl && prevEntry.pageUrl !== pageUrl) prevEntry.pageUrl = pageUrl;
      if (!fresh.length) {
        prevEntry.watchCheckedAt = new Date().toISOString();
        if (prevEntry.coverage) {
          const stored = new Set(prevEntry.readDocHashes ?? []);
          prevEntry.coverage = {
            ...prevEntry.coverage,
            quartersAvailable: Math.min(docs.concallRows.length, Q_READ),
            annualReportsAvailable: Math.min(docs.annualReports.length, AR_READ),
            complete: targets.every((t) => stored.has(docHash(t.url))),
          };
        }
        continue;
      }
      if (watchUpgrades >= WATCH_MAX_UPGRADES) {
        watchDeferred += 1;
        continue;
      }
      watchUpgrades += 1;
      const entry = await processSymbol(c.symbol, c.name, prevEntry, html, pageUrl);
      if (!entry) continue;
      data[c.symbol] = sanitizeEntry(entry, c.symbol, c.name);
      console.log(`deps: watch ${c.symbol} NEW ${fresh.map((f) => f.label).join(', ')} → read (${data[c.symbol].suppliers.length}S/${data[c.symbol].customers.length}C)`);
    } catch (e) {
      console.log(`deps: watch ${c.symbol} FAILED ${e instanceof Error ? e.message.slice(0, 80) : e}`);
    }
  }
  if (watchList.length) console.log(`deps: watch done · ${watchUpgrades} upgraded · ${watchDeferred} deferred to next run`);

  applyReverseGraph(data, names);
  for (const [sym, entry] of Object.entries(data)) {
    if (!entry.checkedAt && entry.suppliers.length + entry.customers.length === 0) delete data[sym];
  }
  saveStore(data, covered.length, floorCr);
  const coverage = Object.values(data).filter((d) => d.suppliers.length + d.customers.length > 0).length;
  const deepCoverage = Object.values(data).filter((d) => d.coverage?.complete).length;
  const listed = Object.values(data).filter((d) => listedCount(d) > 0).length;
  console.log(`deps: done · ${todo.length} deep · ${withRows} with rows this run · watch ${watchUpgrades}↑/${watchDeferred} deferred · coverage ${coverage}/${covered.length} · deep-complete ${deepCoverage} · listed-links ${listed}`);
  try { rmSync(LOCK_FILE, { force: true }); } catch { /* ignore */ }
}

// Run only when invoked as the entry script (directly or via the tsx CLI
// wrapper used by CI), never when a test imports the pure helpers.
const isMain =
  (process.argv[1] !== undefined && fileURLToPath(import.meta.url) === process.argv[1])
  || process.argv.slice(1).some((a) => /(?:^|[/\\])dependencies\.ts$/.test(a));
if (isMain) {
  main().catch((e) => {
    console.error('deps failed:', e instanceof Error ? e.message : e);
    process.exitCode = 1;
  });
}
