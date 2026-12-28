/**
 * CI-safe shareholding + pledge collector (official NSE/BSE first).
 *
 * Why this exists
 * ---------------
 * `scripts/ci/shareholding.ts` reads Screener.in, which returns 403 to GitHub
 * Actions datacenter IPs. Screener remains the cross-check (and the source of
 * top-strip ratios), but the primary values here come from the exchanges:
 *
 *   1. NSE master list  -> latest filing row + XBRL URL (no cookies needed).
 *   2. NSE/BSE XBRL     -> promoter / FII / DII / government / public /
 *                          shareholder count, machine-readable.
 *   3. BSE fallback     -> SHPQNewFormat index (fresh anonymous cookie jar,
 *                          minted per run from bseindia.com) + XBRL attachment.
 *   4. Screener.in      -> cross-check / fallback; when a datacenter IP gets a
 *                          403, the same public page is read through the
 *                          r.jina.ai HTML reader (no cookies/session).
 *
 * BSE and NSE publish the SAME `in-bse-shp` XBRL taxonomy, so one parser
 * handles both. Values are fractions of the total (0.7177 = 71.77%).
 * A requested batch where every symbol fails now exits 1 instead of silently
 * leaving a frozen artifact.
 *
 * Cross-check policy
 * ------------------
 * When Screener is reachable it is parsed with the existing
 * `parseScreenerShareholding` helper and compared field by field. Holdings
 * differing by more than `SHAREHOLDING_CONFLICT_TOLERANCE_PP` (default 0.1
 * percentage points) are recorded in `conflicts[]`, the row is flagged
 * `conflict: true`, and the OFFICIAL value wins. Both sides are stored under
 * `official` and `screener`.
 *
 * Pledge
 * ------
 * Promoter pledge comes ONLY from ticker.finology.in. Node's TLS fingerprint
 * is challenged by Cloudflare on that host, so the collector prefers `curl`
 * (still anonymous, no profile, no user cookies).
 *
 * Politeness
 * ----------
 * - Incremental: refreshes the oldest/missing entries first, keeps prior good
 *   data when a source fails, and skips re-downloading XBRL for a quarter it
 *   already has.
 * - Bounded: concurrency cap, per-request timeouts, retries with backoff, a
 *   per-run delay, and Screener disabled for the rest of the run after three
 *   consecutive blocks (so CI does not hammer a host that refuses it).
 * - No browser profile, no user cookies, no logged-in session. The BSE cookie
 *   jar is created fresh in memory per process and never persisted.
 */
import { execFile } from 'node:child_process';
import { existsSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import {
  parseFinologyPledge,
  parseScreenerRatios,
  parseScreenerShareholding,
  type HoldingPoint,
  type ScreenerRatios,
} from './shareholding.ts';

const execFileAsync = promisify(execFile);

const UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
const ACCEPT_HTML = 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8';
const ACCEPT_JSON = 'application/json, text/plain, */*';
const ACCEPT_XML = 'application/xml,text/xml,*/*';

const NSE_BASE = 'https://www.nseindia.com';
const NSE_SHAREHOLDING_PAGE = `${NSE_BASE}/companies-listing/corporate-filings-shareholding-pattern`;
const NSE_MASTER = `${NSE_BASE}/api/corporate-share-holdings-master`;
const BSE_WEB = 'https://www.bseindia.com';
const BSE_API = 'https://api.bseindia.com/BseIndiaAPI/api';
const BSE_SHP_XBRL_DIR = '/XBRLFILES/SHPXBRLDataXML/';
const SCREENER = 'https://www.screener.in';
const FINOLOGY = 'https://ticker.finology.in';
/** Public text/HTML reader used only when Screener blocks datacenter IPs. */
const READER = 'https://r.jina.ai/';

/** Wrap a URL for the reader proxy; exported for tests. */
export function readerProxyUrl(url: string): string {
  return url.startsWith(READER) ? url : `${READER}${url}`;
}

/** Fields compared between official and Screener values. */
export const HOLDING_FIELDS = ['promoter', 'fii', 'dii', 'government', 'public'] as const;
export type HoldingField = (typeof HOLDING_FIELDS)[number];

export type Confidence = 'high' | 'medium' | 'low';

export interface HoldingValues {
  promoter: number | null;
  fii: number | null;
  dii: number | null;
  government: number | null;
  public: number | null;
  shareholders: number | null;
}

export interface OfficialShareholding extends HoldingValues {
  source: 'NSE' | 'BSE';
  /** Human-facing page/API URL for this filing. */
  url: string;
  xbrlUrl: string | null;
  asOf: string;
  asOfDate: string | null;
  /** Public shareholding TOTAL (includes FII/DII/government). */
  publicTotal: number | null;
  bseScripCode: string | null;
  /** All six values were present/derived from the XBRL. */
  complete: boolean;
  /** Promoter + public total reconciles to 100 within tolerance. */
  grossOk: boolean;
  /** Fields inferred when a zero-valued XBRL fact was omitted. */
  derived: HoldingField[];
  notes: string[];
}

export interface ScreenerShareholding extends HoldingValues {
  source: 'Screener.in';
  url: string;
  asOf: string;
  asOfDate: string | null;
  fiiSeries?: HoldingPoint[];
  diiSeries?: HoldingPoint[];
}

export interface ConflictDetail {
  field: HoldingField;
  official: number;
  screener: number;
  deltaPp: number;
}

export interface ShareholdingSources {
  shareholding: string;
  pledge: string;
  nse?: string;
  bse?: string;
  xbrl?: string;
  screener?: string;
  finology?: string;
}

export interface ShareholdingRow extends HoldingValues {
  symbol: string;
  asOf: string;
  asOfDate: string | null;
  pledge: number | null;
  pledgeAsOf: string | null;
  fiiSeries?: HoldingPoint[];
  diiSeries?: HoldingPoint[];
  ratios: ScreenerRatios | null;
  official?: OfficialShareholding | null;
  screener?: ScreenerShareholding | null;
  conflict?: boolean;
  conflicts?: ConflictDetail[];
  periodMismatch?: boolean;
  filledFromScreener?: HoldingField[];
  confidence?: Confidence;
  bseScripCode?: string | null;
  fetchedAt: string;
  sources: ShareholdingSources;
}

export interface ShareholdingArtifact {
  generatedAt: string;
  sources: { shareholding: string; pledge: string };
  count: number;
  data: Record<string, ShareholdingRow>;
}

export interface XbrlShareholding {
  asOf: string;
  asOfDate: string | null;
  promoter: number | null;
  fii: number | null;
  dii: number | null;
  government: number | null;
  public: number | null;
  publicTotal: number | null;
  shareholders: number | null;
  bseScripCode: string | null;
  complete: boolean;
  grossOk: boolean;
  derived: HoldingField[];
}

export interface NseMasterRow {
  date?: string | null;
  xbrl?: string | null;
  pr_and_prgrp?: string | null;
  public_val?: string | null;
  symbol?: string | null;
  isin?: string | null;
  name?: string | null;
  revisedData?: string | null;
  broadcastDate?: string | null;
  recordId?: string | number | null;
}

export interface NseMasterSummary {
  rows: NseMasterRow[];
  latest: NseMasterRow;
  asOfDate: string;
}

export interface BseShpIndexRow {
  quarter: string | null;
  asOfDate: string | null;
  qtrid: number | null;
  xbrlFile: string | null;
  xbrlUrl: string | null;
  filingDate: string | null;
  revised: boolean;
}

export interface BseShpIndex {
  rows: BseShpIndexRow[];
  latest: BseShpIndexRow;
  asOf: string;
  asOfDate: string | null;
}

export interface BseScrip {
  scripCode: string;
  symbol: string;
  isin: string | null;
  name: string | null;
}

export interface HttpResult {
  status: number;
  text: string;
  contentType: string;
  finalUrl: string;
  error?: string;
}

// ---------------------------------------------------------------------------
// small helpers
// ---------------------------------------------------------------------------

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

function clampPct(value: number | null): number | null {
  if (value === null || !Number.isFinite(value)) return null;
  return round2(Math.max(0, Math.min(100, value)));
}

/** Indian-formatted numbers, percentages, blanks, '-', NA. */
export function toNumber(value: unknown): number | null {
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  if (typeof value !== 'string') return null;
  const cleaned = value.replace(/%/g, '').replace(/,/g, '').replace(/\s/g, '').trim();
  if (!cleaned || cleaned === '-' || cleaned === '—' || /^n\/?a$/i.test(cleaned)) return null;
  const parsed = Number(cleaned);
  return Number.isFinite(parsed) ? parsed : null;
}

const MONTHS: Record<string, number> = {
  jan: 1,
  january: 1,
  feb: 2,
  february: 2,
  mar: 3,
  march: 3,
  apr: 4,
  april: 4,
  may: 5,
  jun: 6,
  june: 6,
  jul: 7,
  july: 7,
  aug: 8,
  august: 8,
  sep: 9,
  sept: 9,
  september: 9,
  oct: 10,
  october: 10,
  nov: 11,
  november: 11,
  dec: 12,
  december: 12,
};

const MONTH_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function pad2(value: number): string {
  return String(value).padStart(2, '0');
}

function lastDayOfMonth(year: number, month: number): string {
  const date = new Date(Date.UTC(year, month, 0));
  return `${date.getUTCFullYear()}-${pad2(date.getUTCMonth() + 1)}-${pad2(date.getUTCDate())}`;
}

/** `30-SEP-2026` -> `2026-09-30`. */
export function parseNseDate(value: string | null | undefined): string | null {
  if (!value) return null;
  const match = /^(\d{1,2})-([A-Za-z]{3})-(\d{4})$/.exec(value.trim());
  if (!match) return null;
  const month = MONTHS[match[2].toLowerCase()];
  if (!month) return null;
  return `${match[3]}-${pad2(month)}-${pad2(Number(match[1]))}`;
}

/** `September 2026` / `Sep-2026` -> `2026-09-30` (quarter-end). */
export function parseBseQuarter(value: string | null | undefined): string | null {
  if (!value) return null;
  const match = /^([A-Za-z]+)[\s-]+(\d{4})$/.exec(value.trim());
  if (!match) return null;
  const month = MONTHS[match[1].toLowerCase()];
  if (!month) return null;
  return lastDayOfMonth(Number(match[2]), month);
}

/** `2026-09-30` -> `Sep 2026`. */
export function quarterLabel(date: string | null | undefined): string {
  if (!date) return '';
  const match = /^(\d{4})-(\d{2})/.exec(date);
  if (!match) return '';
  const month = Number(match[2]);
  if (month < 1 || month > 12) return '';
  return `${MONTH_SHORT[month - 1]} ${match[1]}`;
}

function normaliseDate(value: string | null | undefined): string | null {
  if (!value) return null;
  const match = /^(\d{4}-\d{2}-\d{2})/.exec(value.trim());
  return match ? match[1] : null;
}

function localName(name: string): string {
  return name.trim().split(':').pop()?.replace(/\s+/g, '') ?? '';
}

function unique<T>(values: T[]): T[] {
  return [...new Set(values)];
}

// ---------------------------------------------------------------------------
// XBRL parser (NSE and BSE share the in-bse-shp taxonomy)
// ---------------------------------------------------------------------------

interface XbrlContext {
  instant: string | null;
  category: string | null;
  hasTypedMember: boolean;
}

function parseXbrlContexts(xml: string): Map<string, XbrlContext> {
  const contexts = new Map<string, XbrlContext>();
  const contextRe = /<(?:[\w.-]+:)?context\b[^>]*\bid="([^"]+)"[^>]*>([\s\S]*?)<\/(?:[\w.-]+:)?context>/g;
  for (const match of xml.matchAll(contextRe)) {
    const body = match[2];
    const instant = normaliseDate(body.match(/<(?:[\w.-]+:)?instant>([^<]+)<\/(?:[\w.-]+:)?instant>/)?.[1]);
    const explicit = [
      ...body.matchAll(
        /<(?:[\w.-]+:)?explicitMember\b[^>]*\bdimension="([^"]+)"[^>]*>([\s\S]*?)<\/(?:[\w.-]+:)?explicitMember>/g,
      ),
    ].map((dim) => ({ dimension: localName(dim[1]), member: localName(dim[2]) }));
    const typed = /<(?:[\w.-]+:)?typedMember\b/.test(body);
    // Only the plain category rows describe totals. Detail rows carry an extra
    // typed/explicit dimension and would double-count if included.
    const category =
      explicit.length === 1 && !typed && explicit[0].dimension === 'CategoryOfShareholdersAxis'
        ? explicit[0].member
        : null;
    contexts.set(match[1], { instant, category, hasTypedMember: typed });
  }
  return contexts;
}

function readXbrlFacts(
  xml: string,
  tag: string,
  contexts: Map<string, XbrlContext>,
  instant: string | null,
): Map<string, number> {
  const values = new Map<string, number>();
  const re = new RegExp(`<(?:[\\w.-]+:)?${tag}\\b([^>]*)>([\\s\\S]*?)</(?:[\\w.-]+:)?${tag}>`, 'g');
  for (const match of xml.matchAll(re)) {
    const attrs = match[1];
    if (/\bxsi:nil\s*=\s*["']true["']/i.test(attrs)) continue;
    const contextRef = attrs.match(/\bcontextRef\s*=\s*"([^"]+)"/i)?.[1];
    if (!contextRef) continue;
    const context = contexts.get(contextRef);
    if (!context?.category) continue;
    // Comparative filings can carry several periods. Only the newest instant
    // describes "latest quarter"; older facts must not win by file order.
    if (instant && context.instant && context.instant !== instant) continue;
    const value = toNumber(match[2].replace(/<[^>]+>/g, ''));
    if (value === null) continue;
    if (!values.has(context.category)) values.set(context.category, value);
  }
  return values;
}

/**
 * Parse an NSE/BSE shareholding XBRL filing.
 *
 * Category map (SEBI/BSE taxonomy):
 *   promoter      ShareholdingOfPromoterAndPromoterGroupMember
 *   public total  PublicShareholdingMember
 *   FII           InstitutionsForeignMember (FPI Cat I + II total)
 *   DII           InstitutionsDomesticMember
 *   government    GovernmentsMember
 *   public        NonInstitutionsMember  (Screener's "Public" row)
 */
export function parseShareholdingXbrl(xml: string): XbrlShareholding | null {
  if (!xml || !xml.includes('ShareholdingAsAPercentageOfTotalNumberOfShares')) {
    // Older/DVR filings may only expose voting-rights percentages.
    if (!xml || !xml.includes('PercentageOfTotalVotingRights')) return null;
  }

  const contexts = parseXbrlContexts(xml);
  const latestInstant =
    [...contexts.values()]
      .filter((context) => context.category !== null && context.instant)
      .map((context) => context.instant as string)
      .sort()
      .pop() ?? null;
  let percentages = readXbrlFacts(xml, 'ShareholdingAsAPercentageOfTotalNumberOfShares', contexts, latestInstant);
  if (!percentages.size) {
    percentages = readXbrlFacts(xml, 'PercentageOfTotalVotingRights', contexts, latestInstant);
  }
  if (!percentages.size) return null;

  const counts = readXbrlFacts(xml, 'NumberOfShareholders', contexts, latestInstant);

  const rawTotal = percentages.get('ShareholdingPatternMember');
  const maxAbs = Math.max(0, ...[...percentages.values()].map((value) => Math.abs(value)));
  // Filings express percentages as fractions (0.7177). Be defensive: if the
  // total is already ~100 the file used percentage points instead.
  const factor = rawTotal != null ? (Math.abs(rawTotal) <= 1.5 ? 100 : 1) : maxAbs <= 1.5 ? 100 : 1;
  const pct = (category: string): number | null => {
    const value = percentages.get(category);
    return value === null || value === undefined ? null : clampPct(value * factor);
  };
  const count = (category: string): number | null => {
    const value = counts.get(category);
    return value === null || value === undefined ? null : Math.max(0, Math.round(value));
  };

  const derived: HoldingField[] = [];
  let promoter = pct('ShareholdingOfPromoterAndPromoterGroupMember');
  const publicTotal = pct('PublicShareholdingMember');
  const overseasDepositories = pct('OverseasDepositoriesMember') ?? 0;
  const foreignTotal = pct('InstitutionsForeignMember');
  let fii = foreignTotal;
  let dii = pct('InstitutionsDomesticMember');
  let government = pct('GovernmentsMember');
  let nonInstitutions = pct('NonInstitutionsMember');

  // ADR/GDR holders sit inside the exchange's "foreign institutions" total,
  // but Screener reports them under Public (ICICI Bank is the classic case).
  // Reclassify them so the cross-check compares like with like.
  if (fii !== null && overseasDepositories > 0) {
    fii = clampPct(fii - overseasDepositories);
  }
  if (nonInstitutions !== null && overseasDepositories > 0 && foreignTotal !== null) {
    nonInstitutions = clampPct(nonInstitutions + overseasDepositories);
  }

  // Some filings omit a zero-valued fact entirely. Reconstruct only when the
  // number is implied by the totals, and mark it as derived.
  if (fii === null) {
    const cat1 = pct('InstitutionsForeignPortfolioInvestorCategoryOneMember');
    const cat2 = pct('InstitutionsForeignPortfolioInvestorCategoryTwoMember');
    if (cat1 !== null || cat2 !== null) {
      const other = pct('OtherInstitutionsForeignMember') ?? 0;
      const foreignDirect = pct('ForeignDirectInvestmentMember') ?? 0;
      fii = round2((cat1 ?? 0) + (cat2 ?? 0) + other + foreignDirect);
      derived.push('fii');
    }
  }
  // Overseas depositories are not part of the reconstructed FII subtotal, so
  // add them to public only when the FII total was absent.
  if (foreignTotal === null && overseasDepositories > 0 && nonInstitutions !== null) {
    nonInstitutions = clampPct(nonInstitutions + overseasDepositories);
  }
  if (dii === null) {
    const domesticParts = [
      'MutualFundsOrUTIMember',
      'InsuranceCompaniesMember',
      'BanksMember',
      'AlternativeInvestmentFundsMember',
      'ProvidentFundsOrPensionFundsMember',
      'SovereignWealthFundsDomesticMember',
      'NBFCsRegisteredWithRBIMember',
      'OtherFinancialInstitutionsMember',
      'OtherInstitutionsDomesticMember',
    ].map(pct);
    if (domesticParts.some((value) => value !== null)) {
      dii = round2(domesticParts.reduce<number>((sum, value) => sum + (value ?? 0), 0));
      derived.push('dii');
    }
  }

  const derive = (missing: HoldingField, value: number | null, inputs: (number | null)[]): number | null => {
    if (value !== null) return value;
    if (publicTotal === null || inputs.some((input) => input === null)) return null;
    const remainder = round2(publicTotal - inputs.reduce<number>((sum, input) => sum + (input ?? 0), 0));
    // A small negative is rounding noise; anything materially negative means
    // the filing is inconsistent and must not be silently clamped.
    if (remainder < -0.1) return null;
    derived.push(missing);
    return clampPct(remainder);
  };
  fii = derive('fii', fii, [dii, government, nonInstitutions]);
  dii = derive('dii', dii, [fii, government, nonInstitutions]);
  government = derive('government', government, [fii, dii, nonInstitutions]);
  nonInstitutions = derive('public', nonInstitutions, [fii, dii, government]);

  // Many filings omit BOTH zero rows (no FPI and no government holding). If
  // the residual is zero, both are provably nil and cannot hide a split.
  if (fii === null && government === null && publicTotal !== null && dii !== null && nonInstitutions !== null) {
    const residual = round2(publicTotal - dii - nonInstitutions);
    if (residual >= -0.1 && residual <= 0.1) {
      fii = 0;
      government = 0;
      derived.push('fii', 'government');
    }
  }

  // HDFC Bank and other professionally-run companies omit the promoter row
  // because the value is zero. Public total ~100 proves promoter is nil.
  if (promoter === null && publicTotal !== null && Math.abs(publicTotal - 100) <= 0.2) {
    promoter = 0;
    derived.push('promoter');
  }

  // Fall back to public total when the non-institution row is absent and the
  // split is elsewhere incomplete (keeps a usable "public" number).
  if (nonInstitutions === null && publicTotal !== null) {
    const residual = [fii, dii, government].filter((value) => value !== null) as number[];
    if (residual.length === 3) {
      const value = round2(publicTotal - residual.reduce((sum, part) => sum + part, 0));
      if (value >= -0.1) {
        nonInstitutions = clampPct(value);
        derived.push('public');
      }
    }
  }

  const complete = promoter !== null && fii !== null && dii !== null && government !== null && nonInstitutions !== null;
  const totalOk = promoter !== null && publicTotal !== null && Math.abs(promoter + publicTotal - 100) <= 0.3;
  const partsOk =
    complete &&
    Math.abs((promoter ?? 0) + (fii ?? 0) + (dii ?? 0) + (government ?? 0) + (nonInstitutions ?? 0) - 100) <= 0.3;

  const asOfDate = latestInstant;

  const promoterCount = count('ShareholdingOfPromoterAndPromoterGroupMember');
  const publicCount = count('PublicShareholdingMember');
  const totalCount = count('ShareholdingPatternMember');
  const shareholders =
    totalCount ?? (promoterCount !== null || publicCount !== null ? (promoterCount ?? 0) + (publicCount ?? 0) : null);

  const bseScripCode = xml.match(/<(?:[\w.-]+:)?identifier\b[^>]*\bscheme="[^"]*ScripCode[^"]*"[^>]*>([^<]+)</)?.[1];
  const normalisedScrip = bseScripCode && /^\d{4,6}$/.test(bseScripCode.trim()) ? bseScripCode.trim() : null;

  if (promoter === null && publicTotal === null) return null;

  return {
    asOf: quarterLabel(asOfDate),
    asOfDate,
    promoter,
    fii,
    dii,
    government,
    public: nonInstitutions,
    publicTotal,
    shareholders,
    bseScripCode: normalisedScrip,
    complete,
    grossOk: totalOk && partsOk,
    derived: unique(derived),
  };
}

// ---------------------------------------------------------------------------
// NSE master list
// ---------------------------------------------------------------------------

function compareNseRows(a: NseMasterRow, b: NseMasterRow): number {
  const ad = parseNseDate(a.date) ?? '0000-00-00';
  const bd = parseNseDate(b.date) ?? '0000-00-00';
  if (ad !== bd) return bd.localeCompare(ad);
  const ar = a.revisedData?.toUpperCase() === 'Y' ? 1 : 0;
  const br = b.revisedData?.toUpperCase() === 'Y' ? 1 : 0;
  if (ar !== br) return br - ar;
  return (Date.parse(b.broadcastDate ?? '') || 0) - (Date.parse(a.broadcastDate ?? '') || 0);
}

/** Pick the newest filing row; revisions win ties on the same quarter. */
export function parseNseMaster(input: string | unknown): NseMasterSummary | null {
  let parsed: unknown = input;
  if (typeof input === 'string') {
    try {
      parsed = JSON.parse(input);
    } catch {
      return null;
    }
  }
  if (!Array.isArray(parsed)) return null;
  const rows = parsed.filter(
    (row): row is NseMasterRow =>
      Boolean(row) && typeof row === 'object' && Boolean(parseNseDate((row as NseMasterRow).date)),
  );
  if (!rows.length) return null;
  const sorted = [...rows].sort(compareNseRows);
  const latest = sorted[0];
  const asOfDate = parseNseDate(latest.date);
  if (!asOfDate) return null;
  return { rows: sorted, latest, asOfDate };
}

// ---------------------------------------------------------------------------
// BSE index / scrip mapping
// ---------------------------------------------------------------------------

export function bseXbrlUrl(row: Pick<BseShpIndexRow, 'xbrlFile' | 'xbrlUrl'>): string | null {
  const viewer = (row.xbrlUrl ?? '').trim();
  // Older rows point straight at /XBRL1/...xml; newer rows expose an HTML
  // viewer under /XBRLFILES/SHPXBRLDataXML/ plus the raw XbrlFile name.
  if (/\.xml$/i.test(viewer)) {
    if (/^https?:\/\//i.test(viewer)) return viewer;
    return `${BSE_WEB}${viewer.startsWith('/') ? '' : '/'}${viewer}`;
  }
  const file = (row.xbrlFile ?? '').trim();
  if (file) {
    if (/^https?:\/\//i.test(file)) return file;
    if (file.startsWith('/')) return `${BSE_WEB}${file}`;
    return `${BSE_WEB}${BSE_SHP_XBRL_DIR}${file}`;
  }
  if (!viewer) return null;
  const xmlPath = viewer.replace(/\.html?$/i, '.xml');
  if (/^https?:\/\//i.test(xmlPath)) return xmlPath;
  return `${BSE_WEB}${xmlPath.startsWith('/') ? '' : '/'}${xmlPath}`;
}

/** Parse `SHPQNewFormat` -> `{ Table: [...] }` (BSE's usual envelope). */
export function parseBseShpIndex(input: string | unknown): BseShpIndex | null {
  let parsed: unknown = input;
  if (typeof input === 'string') {
    try {
      parsed = JSON.parse(input);
    } catch {
      return null;
    }
  }
  const table =
    parsed && typeof parsed === 'object' && Array.isArray((parsed as { Table?: unknown }).Table)
      ? ((parsed as { Table: unknown[] }).Table as Record<string, unknown>[])
      : Array.isArray(parsed)
        ? (parsed as Record<string, unknown>[])
        : [];
  const rows: BseShpIndexRow[] = [];
  for (const raw of table) {
    if (!raw || typeof raw !== 'object') continue;
    const quarter = typeof raw.qtr === 'string' ? raw.qtr.trim() : null;
    const xbrlFile = typeof raw.XbrlFile === 'string' ? raw.XbrlFile.trim() : null;
    const xbrlUrl = typeof raw.xbrlurl === 'string' ? raw.xbrlurl.trim() : null;
    if (!xbrlFile && !xbrlUrl) continue;
    const filingDate = typeof raw.filing_date_time === 'string' ? raw.filing_date_time : null;
    const revisedDate = typeof raw.revised_date_time === 'string' ? raw.revised_date_time : null;
    const status = typeof raw.status === 'string' ? raw.status : '';
    const qtrid = toNumber(raw.qtrid);
    rows.push({
      quarter,
      asOfDate: parseBseQuarter(quarter) ?? normaliseDate(filingDate),
      qtrid,
      xbrlFile,
      xbrlUrl,
      filingDate,
      revised: Boolean(revisedDate) || /revised/i.test(status),
    });
  }
  if (!rows.length) return null;
  const sorted = [...rows].sort((a, b) => {
    if (a.qtrid !== null && b.qtrid !== null && a.qtrid !== b.qtrid) return b.qtrid - a.qtrid;
    const ad = a.asOfDate ?? '';
    const bd = b.asOfDate ?? '';
    if (ad !== bd) return bd.localeCompare(ad);
    if (a.revised !== b.revised) return a.revised ? -1 : 1;
    return (b.filingDate ?? '').localeCompare(a.filingDate ?? '');
  });
  const latest = sorted[0];
  return {
    rows: sorted,
    latest,
    asOf: quarterLabel(latest.asOfDate) || latest.quarter || '',
    asOfDate: latest.asOfDate,
  };
}

export function parseBseScripList(input: string | unknown): BseScrip[] {
  let parsed: unknown = input;
  if (typeof input === 'string') {
    try {
      parsed = JSON.parse(input);
    } catch {
      return [];
    }
  }
  if (!Array.isArray(parsed)) return [];
  const rows: BseScrip[] = [];
  for (const raw of parsed) {
    if (!raw || typeof raw !== 'object') continue;
    const record = raw as Record<string, unknown>;
    const scripCode = String(record.SCRIP_CD ?? '').trim();
    const symbol = String(record.scrip_id ?? '').trim();
    if (!/^\d{4,6}$/.test(scripCode) || !symbol) continue;
    rows.push({
      scripCode,
      symbol,
      isin: typeof record.ISIN_NUMBER === 'string' ? record.ISIN_NUMBER.trim() || null : null,
      name: typeof record.Scrip_Name === 'string' ? record.Scrip_Name.trim() : null,
    });
  }
  return rows;
}

export function buildBseScripIndex(rows: BseScrip[]): {
  bySymbol: Map<string, BseScrip>;
  byIsin: Map<string, BseScrip>;
} {
  const bySymbol = new Map<string, BseScrip>();
  const byIsin = new Map<string, BseScrip>();
  for (const row of rows) {
    const key = row.symbol.toUpperCase();
    if (!bySymbol.has(key)) bySymbol.set(key, row);
    if (row.isin && !byIsin.has(row.isin)) byIsin.set(row.isin, row);
  }
  return { bySymbol, byIsin };
}

// ---------------------------------------------------------------------------
// cross-check + row assembly (pure)
// ---------------------------------------------------------------------------

export function compareShareholding(
  official: HoldingValues | null | undefined,
  screener: HoldingValues | null | undefined,
  tolerancePp = 0.1,
  officialDate?: string | null,
  screenerDate?: string | null,
): { conflict: boolean; conflicts: ConflictDetail[]; periodMismatch: boolean } {
  if (!official || !screener) return { conflict: false, conflicts: [], periodMismatch: false };
  const periodMismatch = Boolean(officialDate && screenerDate && officialDate !== screenerDate);
  if (periodMismatch) return { conflict: false, conflicts: [], periodMismatch: true };
  const conflicts: ConflictDetail[] = [];
  for (const field of HOLDING_FIELDS) {
    const a = official[field];
    const b = screener[field];
    if (a === null || b === null) continue;
    const delta = Math.abs(round2(a - b));
    if (delta > tolerancePp + 1e-9) {
      conflicts.push({ field, official: a, screener: b, deltaPp: round2(delta) });
    }
  }
  return { conflict: conflicts.length > 0, conflicts, periodMismatch };
}

/** Add/replace one quarter, keep the last eight points, oldest -> newest. */
export function mergeHoldingSeries(
  base: HoldingPoint[] | null | undefined,
  asOfDate: string | null,
  label: string,
  value: number | null,
): HoldingPoint[] {
  const points = new Map<string, HoldingPoint>();
  for (const point of base ?? []) {
    if (point?.date && point.value !== null) points.set(point.date, point);
  }
  if (asOfDate && value !== null) {
    points.set(asOfDate, { date: asOfDate, label: label || quarterLabel(asOfDate), value: round2(value) });
  }
  return [...points.values()].sort((a, b) => a.date.localeCompare(b.date)).slice(-8);
}

export interface BuildRowInput {
  symbol: string;
  now: string;
  prev?: ShareholdingRow | null;
  official?: OfficialShareholding | null;
  screener?: ScreenerShareholding | null;
  ratios?: ScreenerRatios | null;
  pledge?: { pledge: number | null; asOf: string | null; url: string } | null;
  screenerUrl?: string | null;
  finologyUrl?: string | null;
  tolerancePp?: number;
}

function sameQuarter(a: string | null | undefined, b: string | null | undefined): boolean {
  return Boolean(a && b && a === b);
}

/**
 * Combine official + Screener + pledge into one artifact row.
 * Official values win; Screener fills only missing fields from the SAME
 * quarter and the fill is recorded in `filledFromScreener`.
 */
export function buildShareholdingRow(input: BuildRowInput): ShareholdingRow | null {
  const { symbol, now, prev, official, screener } = input;
  const chosen = official ?? screener;
  if (!chosen) return null;
  const tolerancePp = input.tolerancePp ?? 0.1;
  const asOfDate = chosen.asOfDate ?? prev?.asOfDate ?? null;
  const asOf = chosen.asOf || quarterLabel(asOfDate) || prev?.asOf || 'Latest';

  const filledFromScreener: HoldingField[] = [];
  const pick = (field: HoldingField): number | null => {
    if (official && official[field] !== null) return official[field];
    if (screener && screener[field] !== null && (!official || sameQuarter(official.asOfDate, screener.asOfDate))) {
      if (official) filledFromScreener.push(field);
      return screener[field];
    }
    // Keep a same-quarter value from the previous run when the new filing is
    // master-only (XBRL unavailable).
    if (prev && sameQuarter(asOfDate, prev.asOfDate) && prev[field] !== null) return prev[field];
    return null;
  };
  const pickCount = (): number | null => {
    if (official && official.shareholders !== null) return official.shareholders;
    if (
      screener &&
      screener.shareholders !== null &&
      (!official || sameQuarter(official.asOfDate, screener.asOfDate))
    ) {
      return screener.shareholders;
    }
    if (prev && sameQuarter(asOfDate, prev.asOfDate) && prev.shareholders !== null) return prev.shareholders;
    return null;
  };

  const comparison = compareShareholding(official, screener, tolerancePp, official?.asOfDate, screener?.asOfDate);

  const mergedFiiSeries = mergeHoldingSeries(
    screener?.fiiSeries?.length ? screener.fiiSeries : prev?.fiiSeries,
    asOfDate,
    asOf,
    pick('fii'),
  );
  const mergedDiiSeries = mergeHoldingSeries(
    screener?.diiSeries?.length ? screener.diiSeries : prev?.diiSeries,
    asOfDate,
    asOf,
    pick('dii'),
  );

  const hasDataConcern = official?.notes.some((note) => /unavailable|mismatch|retained|filled/i.test(note)) ?? false;
  let confidence: Confidence = official
    ? official.complete && official.grossOk && !hasDataConcern
      ? 'high'
      : 'medium'
    : 'low';
  if (official && filledFromScreener.length) confidence = 'medium';

  const pledge = input.pledge?.pledge ?? prev?.pledge ?? null;
  const pledgeAsOf =
    input.pledge?.pledge !== null && input.pledge?.pledge !== undefined
      ? (input.pledge.asOf ?? quarterLabel(asOfDate))
      : (prev?.pledgeAsOf ?? input.pledge?.asOf ?? null);

  const nseUrl = official?.source === 'NSE' ? official.url : undefined;
  const bseUrl = official?.source === 'BSE' ? official.url : undefined;
  const screenerUrl = screener?.url ?? input.screenerUrl ?? undefined;
  const finologyUrl = input.finologyUrl ?? undefined;

  return {
    symbol,
    asOf,
    asOfDate,
    promoter: pick('promoter'),
    fii: pick('fii'),
    dii: pick('dii'),
    government: pick('government'),
    public: pick('public'),
    shareholders: pickCount(),
    pledge,
    pledgeAsOf,
    fiiSeries: mergedFiiSeries.length ? mergedFiiSeries : undefined,
    diiSeries: mergedDiiSeries.length ? mergedDiiSeries : undefined,
    ratios: input.ratios ?? prev?.ratios ?? null,
    official: official ?? null,
    screener: screener ?? null,
    conflict: comparison.conflict,
    conflicts: comparison.conflicts,
    periodMismatch: comparison.periodMismatch,
    filledFromScreener: filledFromScreener.length ? unique(filledFromScreener) : undefined,
    confidence,
    bseScripCode: official?.bseScripCode ?? prev?.bseScripCode ?? null,
    fetchedAt: now,
    sources: {
      shareholding: official?.url ?? screener?.url ?? prev?.sources.shareholding ?? NSE_SHAREHOLDING_PAGE,
      pledge: finologyUrl ?? prev?.sources.pledge ?? `${FINOLOGY}/company/${encodeURIComponent(symbol)}`,
      ...(nseUrl ? { nse: nseUrl } : {}),
      ...(bseUrl ? { bse: bseUrl } : {}),
      ...(official?.xbrlUrl ? { xbrl: official.xbrlUrl } : {}),
      ...(screenerUrl ? { screener: screenerUrl } : {}),
      ...(finologyUrl ? { finology: finologyUrl } : {}),
    },
  };
}

// ---------------------------------------------------------------------------
// HTTP (Node fetch first, anonymous curl fallback)
// ---------------------------------------------------------------------------

function readSetCookies(headers: Headers): string[] {
  const maybe = headers as unknown as { getSetCookie?: () => string[] };
  if (typeof maybe.getSetCookie === 'function') return maybe.getSetCookie();
  const single = headers.get('set-cookie');
  if (!single) return [];
  return single.split(/,(?=\s*\w+=)/);
}

async function curlGet(url: string, headers: Record<string, string>, timeoutMs: number): Promise<HttpResult> {
  const marker = '\n__SHAREHOLDING_HTTP__';
  const args = [
    '-sS',
    '-L',
    '--compressed',
    '--connect-timeout',
    String(Math.max(5, Math.ceil(timeoutMs / 1000))),
    '--max-time',
    String(Math.max(10, Math.ceil(timeoutMs / 1000))),
  ];
  for (const [key, value] of Object.entries(headers)) {
    if (value) args.push('-H', `${key}: ${value}`);
  }
  args.push('-w', `${marker}%{http_code}`, url);
  try {
    const { stdout } = await execFileAsync('curl', args, {
      maxBuffer: 32 * 1024 * 1024,
      timeout: timeoutMs + 10_000,
    });
    const text = String(stdout);
    const index = text.lastIndexOf(marker);
    if (index < 0) return { status: 0, text: '', contentType: '', finalUrl: url, error: 'curl: no status' };
    const status = Number(text.slice(index + marker.length).trim());
    const body = text.slice(0, index);
    return {
      status: Number.isFinite(status) ? status : 0,
      text: body,
      contentType: '',
      finalUrl: url,
      ...(status >= 200 && status < 400 ? {} : { error: `curl HTTP ${status}` }),
    };
  } catch (error) {
    return {
      status: 0,
      text: '',
      contentType: '',
      finalUrl: url,
      error: (error as Error)?.message ?? 'curl failed',
    };
  }
}

export interface HttpOptions {
  headers?: Record<string, string>;
  timeoutMs?: number;
  retries?: number;
  allowCurl?: boolean;
  preferCurl?: boolean;
  accept?: string;
}

export async function httpGet(url: string, options: HttpOptions = {}): Promise<HttpResult> {
  const timeoutMs = options.timeoutMs ?? 15_000;
  const retries = Math.max(0, options.retries ?? 1);
  const headers: Record<string, string> = {
    'User-Agent': UA,
    Accept: options.accept ?? ACCEPT_JSON,
    'Accept-Language': 'en-US,en;q=0.9',
    ...(options.headers ?? {}),
  };

  const attemptNode = async (): Promise<HttpResult> => {
    let last: HttpResult = { status: 0, text: '', contentType: '', finalUrl: url };
    for (let attempt = 0; attempt <= retries; attempt += 1) {
      try {
        const res = await fetch(url, {
          headers,
          redirect: 'follow',
          signal: AbortSignal.timeout(timeoutMs),
        });
        const text = await res.text();
        last = {
          status: res.status,
          text,
          contentType: res.headers.get('content-type') ?? '',
          finalUrl: res.url || url,
        };
        if (res.status === 0 || res.status >= 500) {
          if (attempt < retries) {
            await sleep(400 * (attempt + 1));
            continue;
          }
        }
        return last;
      } catch (error) {
        last = {
          status: 0,
          text: '',
          contentType: '',
          finalUrl: url,
          error: (error as Error)?.message ?? 'fetch failed',
        };
        if (attempt < retries) await sleep(400 * (attempt + 1));
      }
    }
    return last;
  };

  const attemptCurl = async (): Promise<HttpResult> => curlGet(url, headers, timeoutMs);

  if (options.preferCurl && options.allowCurl !== false) {
    const viaCurl = await attemptCurl();
    if (viaCurl.status > 0 && viaCurl.text) return viaCurl;
    return attemptNode();
  }

  const viaNode = await attemptNode();
  if (viaNode.status > 0 && viaNode.text && viaNode.status < 400) return viaNode;
  if (options.allowCurl) {
    const viaCurl = await attemptCurl();
    if (viaCurl.status > 0 && viaCurl.text) return viaCurl;
  }
  return viaNode;
}

// ---------------------------------------------------------------------------
// NSE client
// ---------------------------------------------------------------------------

class NseClient {
  private consecutiveFailures = 0;
  private skipped = false;

  constructor(
    private readonly timeoutMs: number,
    private readonly xbrlTimeoutMs: number,
    private readonly force: boolean,
  ) {}

  async fetchOfficial(symbol: string, prev?: ShareholdingRow | null): Promise<OfficialShareholding> {
    // GitHub Actions runners: after a few consecutive NSE failures stop paying
    // the timeout for every remaining symbol; Screener-via-reader still covers
    // the whole batch in the same run.
    if (this.skipped) throw new Error('NSE skipped after repeated network failures');
    try {
      const result = await this.fetchOfficialInner(symbol, prev);
      this.consecutiveFailures = 0;
      return result;
    } catch (error) {
      this.consecutiveFailures += 1;
      if (this.consecutiveFailures >= 3) {
        this.skipped = true;
        console.log('shareholding: NSE unreachable from this network; skipping NSE for remaining symbols');
      }
      throw error;
    }
  }

  private async fetchOfficialInner(symbol: string, prev?: ShareholdingRow | null): Promise<OfficialShareholding> {
    const url = `${NSE_MASTER}?index=equities&symbol=${encodeURIComponent(symbol)}`;
    const res = await httpGet(url, {
      headers: { Referer: NSE_SHAREHOLDING_PAGE },
      timeoutMs: this.timeoutMs,
      retries: 2,
      allowCurl: true,
    });
    if (res.status !== 200) throw new Error(`NSE master HTTP ${res.status}${res.error ? ` (${res.error})` : ''}`);
    const master = parseNseMaster(res.text);
    if (!master) throw new Error('NSE: no shareholding filing for symbol');
    const latest = master.latest;
    const asOfDate = master.asOfDate;

    // Already have this (or a newer) quarter with detail: don't re-download a
    // multi-hundred-KB XBRL file every night.
    const previous = prev?.official;
    if (
      !this.force &&
      previous?.source === 'NSE' &&
      previous.asOfDate &&
      previous.asOfDate >= asOfDate &&
      previous.complete
    ) {
      return {
        ...previous,
        url,
        notes: unique([
          ...previous.notes,
          previous.asOfDate > asOfDate ? 'nse-master-behind-previous' : 'quarter-cached',
        ]),
      };
    }

    const xbrlUrl = typeof latest.xbrl === 'string' && /^https?:\/\//i.test(latest.xbrl) ? latest.xbrl : null;
    let parsedXbrl: XbrlShareholding | null = null;
    let xbrlError: string | null = null;
    if (xbrlUrl) {
      const xbrlRes = await httpGet(xbrlUrl, {
        headers: { Referer: NSE_SHAREHOLDING_PAGE },
        accept: ACCEPT_XML,
        timeoutMs: this.xbrlTimeoutMs,
        retries: 2,
        // The archive host can be very slow over curl; Node retries are
        // cheaper and have succeeded reliably in testing.
        allowCurl: false,
      });
      if (xbrlRes.status === 200 && xbrlRes.text) {
        parsedXbrl = parseShareholdingXbrl(xbrlRes.text);
        if (!parsedXbrl) xbrlError = 'XBRL parsed but no category rows';
      } else {
        xbrlError = `XBRL HTTP ${xbrlRes.status}${xbrlRes.error ? ` (${xbrlRes.error})` : ''}`;
      }
    } else {
      xbrlError = 'filing has no XBRL attachment';
    }

    const masterPromoter = toNumber(latest.pr_and_prgrp);
    const masterPublicTotal = toNumber(latest.public_val);
    const notes: string[] = [];
    let promoter = parsedXbrl?.promoter ?? null;
    let fii = parsedXbrl?.fii ?? null;
    let dii = parsedXbrl?.dii ?? null;
    let government = parsedXbrl?.government ?? null;
    let publicHolding = parsedXbrl?.public ?? null;
    let publicTotal = parsedXbrl?.publicTotal ?? masterPublicTotal;
    let shareholders = parsedXbrl?.shareholders ?? null;
    let complete = parsedXbrl?.complete ?? false;
    let grossOk = parsedXbrl?.grossOk ?? false;
    let derived = parsedXbrl?.derived ?? [];

    if (parsedXbrl) {
      if (promoter === null && masterPromoter !== null) {
        promoter = masterPromoter;
        notes.push('master-filled-promoter');
      }
      if (
        masterPromoter !== null &&
        parsedXbrl.promoter !== null &&
        Math.abs(masterPromoter - parsedXbrl.promoter) > 0.2
      ) {
        notes.push('master-xbrl-promoter-mismatch');
      }
      if (
        masterPublicTotal !== null &&
        parsedXbrl.publicTotal !== null &&
        Math.abs(masterPublicTotal - parsedXbrl.publicTotal) > 0.2
      ) {
        notes.push('master-xbrl-public-mismatch');
      }
    } else {
      notes.push('xbrl-unavailable');
      if (xbrlError) notes.push(xbrlError);
      promoter = masterPromoter;
      if (sameQuarter(previous?.asOfDate, asOfDate) && previous) {
        // Keep the detailed split for the same quarter rather than regressing
        // the dashboard to promoter/public only.
        fii = previous.fii;
        dii = previous.dii;
        government = previous.government;
        publicHolding = previous.public;
        shareholders = previous.shareholders;
        publicTotal = previous.publicTotal ?? masterPublicTotal;
        complete = previous.complete;
        grossOk = previous.grossOk;
        derived = previous.derived;
        notes.push('previous-quarter-retained');
      }
      grossOk = promoter !== null && publicTotal !== null && Math.abs(promoter + publicTotal - 100) <= 0.3;
    }

    return {
      source: 'NSE',
      url,
      xbrlUrl,
      asOf: parsedXbrl?.asOf || quarterLabel(asOfDate),
      asOfDate,
      promoter,
      fii,
      dii,
      government,
      public: publicHolding,
      publicTotal,
      shareholders,
      bseScripCode: parsedXbrl?.bseScripCode ?? previous?.bseScripCode ?? null,
      complete,
      grossOk,
      derived,
      notes: unique(notes),
    };
  }
}

// ---------------------------------------------------------------------------
// BSE client (fresh anonymous session cookie per process)
// ---------------------------------------------------------------------------

class BseSession {
  private cookies = '';
  private mintedAt = 0;
  private blockedUntil = 0;
  private emptyStreak = 0;

  constructor(private readonly timeoutMs: number) {}

  private async mint(force = false): Promise<void> {
    if (!force && this.cookies && Date.now() - this.mintedAt < 10 * 60_000) return;
    try {
      const res = await fetch(`${BSE_WEB}/`, {
        headers: { 'User-Agent': UA, Accept: ACCEPT_HTML },
        signal: AbortSignal.timeout(Math.max(10_000, this.timeoutMs)),
      });
      const cookies = readSetCookies(res.headers)
        .map((line) => line.split(';')[0].trim())
        .filter(Boolean);
      this.cookies = cookies.join('; ');
      this.mintedAt = Date.now();
    } catch {
      // The API may still work without a cookie (the scrip list does). Try.
    }
  }

  async get(url: string): Promise<HttpResult> {
    if (Date.now() < this.blockedUntil) {
      return { status: 0, text: '', contentType: '', finalUrl: url, error: 'BSE blocked earlier in this run' };
    }
    let sawEmpty = false;
    for (let attempt = 0; attempt < 2; attempt += 1) {
      if (attempt > 0) await sleep(500 * attempt);
      await this.mint(attempt > 0);
      const headers: Record<string, string> = {
        Accept: ACCEPT_JSON,
        Origin: BSE_WEB,
        Referer: `${BSE_WEB}/`,
        ...(this.cookies ? { Cookie: this.cookies } : {}),
      };
      const res = await httpGet(url, {
        headers,
        timeoutMs: this.timeoutMs,
        retries: 1,
        allowCurl: false,
      });
      const emptyJson = res.status === 200 && /^\s*\{?\s*\}?\s*$/.test(res.text);
      const looksBlocked = res.status === 403 || (res.status === 200 && /^\s*</.test(res.text));
      if (!looksBlocked && !emptyJson && res.status === 200 && res.text) {
        this.emptyStreak = 0;
        return res;
      }
      if (emptyJson) {
        // BSE returns `{}` (HTTP 200) when the session is not fully warmed or
        // when the scrip genuinely has no XBRL rows. Try once more with a
        // fresh cookie jar; a run of empties means the datacenter IP is being
        // throttled — stop paying the retry cost for every remaining symbol.
        sawEmpty = true;
        this.emptyStreak += 1;
        if (this.emptyStreak >= 5) {
          this.blockedUntil = Date.now() + 60 * 60_000;
          console.log('shareholding: BSE returning empty rows repeatedly; skipping BSE for the rest of this run');
          break;
        }
        continue;
      }
      if (!looksBlocked) return res;
    }
    if (sawEmpty) {
      return {
        status: 200,
        text: '{}',
        contentType: 'application/json',
        finalUrl: url,
        error: 'BSE: empty shareholding index response',
      };
    }
    // Three freshly-minted sessions were refused. Treat the endpoint as blocked
    // for the rest of the run so BSE-only symbols do not retry needlessly.
    this.blockedUntil = Date.now() + 6 * 60 * 60_000;
    return {
      status: 0,
      text: '',
      contentType: '',
      finalUrl: url,
      error: 'BSE index endpoint blocked (HTTP 403/HTML)',
    };
  }
}

class BseClient {
  private session: BseSession;
  private listPromise: Promise<BseScrip[]> | null = null;
  private scripIndex: { bySymbol: Map<string, BseScrip>; byIsin: Map<string, BseScrip> } | null = null;
  private universePromise: Promise<Map<string, string>> | null = null;

  constructor(
    private readonly timeoutMs: number,
    private readonly xbrlTimeoutMs: number,
  ) {
    this.session = new BseSession(timeoutMs);
  }

  private async loadUniverse(): Promise<Map<string, string>> {
    if (!this.universePromise) {
      this.universePromise = (async () => {
        const map = new Map<string, string>();
        try {
          const path = join(process.cwd(), 'frontend', 'public', 'universe.json');
          if (!existsSync(path)) return map;
          const parsed = JSON.parse(readFileSync(path, 'utf8')) as {
            stocks?: Array<{ symbol?: string; isin?: string | null }>;
          };
          for (const stock of parsed.stocks ?? []) {
            if (stock.symbol && stock.isin) map.set(stock.symbol.toUpperCase(), stock.isin);
          }
        } catch {
          // Ignore: symbol matching still works without ISIN.
        }
        return map;
      })();
    }
    return this.universePromise;
  }

  private async loadList(): Promise<BseScrip[]> {
    if (!this.listPromise) {
      this.listPromise = (async () => {
        const url = `${BSE_API}/ListofScripData/w?Group=&Scripcode=&industry=&segment=Equity&status=Active`;
        const res = await this.session.get(url);
        if (res.status !== 200 || !res.text) throw new Error(`BSE scrip list HTTP ${res.status}`);
        const rows = parseBseScripList(res.text);
        if (!rows.length) throw new Error('BSE scrip list empty');
        this.scripIndex = buildBseScripIndex(rows);
        return rows;
      })();
    }
    return this.listPromise;
  }

  private async resolveScrip(symbol: string, previousCode?: string | null): Promise<string | null> {
    if (previousCode && /^\d{4,6}$/.test(previousCode)) return previousCode;
    try {
      await this.loadList();
    } catch {
      return null;
    }
    if (!this.scripIndex) return null;
    const bySymbol = this.scripIndex.bySymbol.get(symbol.toUpperCase());
    if (bySymbol) return bySymbol.scripCode;
    const universe = await this.loadUniverse();
    const isin = universe.get(symbol.toUpperCase());
    if (isin) return this.scripIndex.byIsin.get(isin)?.scripCode ?? null;
    return null;
  }

  async fetchOfficial(symbol: string, prev?: ShareholdingRow | null): Promise<OfficialShareholding> {
    const code = await this.resolveScrip(symbol, prev?.bseScripCode ?? prev?.official?.bseScripCode ?? null);
    if (!code) throw new Error('BSE: no scrip code for symbol');
    const indexUrl = `${BSE_API}/SHPQNewFormat/w?scripcode=${code}`;
    const res = await this.session.get(indexUrl);
    if (res.status !== 200 || !res.text) {
      throw new Error(res.error ?? `BSE shareholding index HTTP ${res.status}`);
    }
    const index = parseBseShpIndex(res.text);
    if (!index) throw new Error('BSE: no shareholding rows');
    const xbrlUrl = bseXbrlUrl(index.latest);
    if (!xbrlUrl) throw new Error('BSE: filing has no XBRL attachment');
    const xbrlRes = await httpGet(xbrlUrl, {
      headers: { Referer: `${BSE_WEB}/` },
      accept: ACCEPT_XML,
      timeoutMs: this.xbrlTimeoutMs,
      retries: 2,
      allowCurl: false,
    });
    if (xbrlRes.status !== 200 || !xbrlRes.text) {
      throw new Error(`BSE XBRL HTTP ${xbrlRes.status}`);
    }
    const parsed = parseShareholdingXbrl(xbrlRes.text);
    if (!parsed) throw new Error('BSE XBRL parsed but no category rows');
    return {
      source: 'BSE',
      url: indexUrl,
      xbrlUrl,
      asOf: parsed.asOf || index.asOf,
      asOfDate: parsed.asOfDate ?? index.asOfDate,
      promoter: parsed.promoter,
      fii: parsed.fii,
      dii: parsed.dii,
      government: parsed.government,
      public: parsed.public,
      publicTotal: parsed.publicTotal,
      shareholders: parsed.shareholders,
      bseScripCode: parsed.bseScripCode ?? code,
      complete: parsed.complete,
      grossOk: parsed.grossOk,
      derived: parsed.derived,
      notes: [],
    };
  }
}

// ---------------------------------------------------------------------------
// Screener / Finology clients
// ---------------------------------------------------------------------------

export interface ScreenerPage {
  shareholding: ScreenerShareholding;
  ratios: ScreenerRatios | null;
}

let readerChain: Promise<void> = Promise.resolve();

/** Serialise reader-proxy requests so concurrency never triggers 429s. */
function paceReader(gapMs: number): Promise<void> {
  const run = readerChain.then(() => sleep(gapMs));
  readerChain = run.then(() => undefined, () => undefined);
  return run;
}

/** Parse a Screener company page already fetched (direct or via reader). */
export function parseScreenerPage(url: string, html: string): ScreenerPage | null {
  const parsed = parseScreenerShareholding(html);
  if (!parsed) return null;
  return {
    shareholding: {
      source: 'Screener.in',
      url,
      asOf: parsed.asOf,
      asOfDate: parsed.asOfDate,
      promoter: parsed.promoter,
      fii: parsed.fii,
      dii: parsed.dii,
      government: parsed.government,
      public: parsed.public,
      shareholders: parsed.shareholders,
      fiiSeries: parsed.fiiSeries,
      diiSeries: parsed.diiSeries,
    },
    ratios: parseScreenerRatios(html),
  };
}

class ScreenerClient {
  private consecutiveBlocks = 0;
  private disabled = false;
  private readerMode = false;

  constructor(
    private readonly timeoutMs: number,
    private readonly enabled: boolean,
    private readonly readerEnabled = true,
    private readonly readerGapMs = 3500,
  ) {}

  get isDisabled(): boolean {
    return this.disabled;
  }

  get usesReader(): boolean {
    return this.readerMode;
  }

  private async fetchViaReader(url: string): Promise<string | null> {
    for (let attempt = 0; attempt < 3; attempt += 1) {
      if (attempt > 0) await sleep(Math.min(20_000, 5_000 * attempt));
      await paceReader(this.readerGapMs);
      const res = await httpGet(readerProxyUrl(url), {
        headers: { 'X-Return-Format': 'html', Referer: `${SCREENER}/` },
        accept: ACCEPT_HTML,
        timeoutMs: Math.max(this.timeoutMs, 30_000),
        retries: 0,
        allowCurl: false,
      });
      if (res.status === 200 && res.text && /quarterly-shp|data-table/i.test(res.text)) return res.text;
      if (res.status !== 0 && res.status !== 429 && res.status < 500) break;
    }
    return null;
  }

  async fetch(symbol: string): Promise<ScreenerPage | null> {
    if (!this.enabled || this.disabled) return null;
    const url = `${SCREENER}/company/${encodeURIComponent(symbol)}/consolidated/`;
    let html: string | null = null;

    if (!this.readerMode) {
      const res = await httpGet(url, {
        headers: { Referer: `${SCREENER}/` },
        accept: ACCEPT_HTML,
        timeoutMs: this.timeoutMs,
        retries: 0,
        allowCurl: true,
      });
      if (res.status === 200 && res.text) {
        this.consecutiveBlocks = 0;
        html = res.text;
      } else if (res.status === 403 || res.status === 429 || res.status === 503) {
        this.consecutiveBlocks += 1;
        if (this.readerEnabled) {
          this.readerMode = true;
          console.log('shareholding: Screener blocked from this network; switching to HTML reader proxy');
        } else if (this.consecutiveBlocks >= 3) {
          this.disabled = true;
          console.log('shareholding: Screener blocked from this network; disabling cross-check for this run');
        }
      } else if (res.status >= 400 && res.status < 500) {
        // 404 etc. — no row for this symbol; do not spend a reader call.
        return null;
      }
    }

    if (!html && this.readerEnabled) html = await this.fetchViaReader(url);
    if (!html) return null;
    return parseScreenerPage(url, html);
  }
}

class FinologyClient {
  private consecutiveFailures = 0;
  private skipped = false;

  constructor(
    private readonly timeoutMs: number,
    private readonly enabled: boolean,
  ) {}

  async fetch(symbol: string): Promise<{ pledge: number | null; asOf: string | null; url: string } | null> {
    if (!this.enabled || this.skipped) return null;
    const url = `${FINOLOGY}/company/${encodeURIComponent(symbol)}`;
    const res = await httpGet(url, {
      headers: { Referer: `${FINOLOGY}/` },
      accept: ACCEPT_HTML,
      // Cloudflare can hang datacenter IPs for the full timeout. Keep this
      // side-channel short and stop trying after a few consecutive failures:
      // pledge is optional and must never slow the ownership batch to hours.
      timeoutMs: Math.min(this.timeoutMs, 8_000),
      retries: 0,
      allowCurl: true,
      preferCurl: true,
    });
    if (res.status !== 200 || !res.text) {
      this.consecutiveFailures += 1;
      if (this.consecutiveFailures >= 3) {
        this.skipped = true;
        console.log('shareholding: Finology pledge unreachable from this network; skipping pledge for remaining symbols');
      }
      return null;
    }
    this.consecutiveFailures = 0;
    const parsed = parseFinologyPledge(res.text);
    return { pledge: parsed.pledge, asOf: parsed.asOf, url };
  }
}

// ---------------------------------------------------------------------------
// artifact IO + symbol selection
// ---------------------------------------------------------------------------

function emptyArtifact(): ShareholdingArtifact {
  return {
    generatedAt: new Date(0).toISOString(),
    sources: { shareholding: NSE_SHAREHOLDING_PAGE, pledge: `${FINOLOGY}/` },
    count: 0,
    data: {},
  };
}

function readArtifact(path: string): ShareholdingArtifact {
  if (!existsSync(path)) return emptyArtifact();
  try {
    const parsed = JSON.parse(readFileSync(path, 'utf8')) as ShareholdingArtifact;
    if (parsed?.data && typeof parsed.data === 'object') {
      return {
        ...emptyArtifact(),
        ...parsed,
        data: parsed.data,
      };
    }
  } catch {
    // fall through
  }
  return emptyArtifact();
}

function numberEnv(name: string, fallback: number): number {
  const value = Number(process.env[name]);
  return Number.isFinite(value) ? value : fallback;
}

interface AnalysisStock {
  symbol: string;
  marketCap?: number | null;
}

function selectSymbols(artifact: ShareholdingArtifact): string[] {
  const explicit = process.env.SHAREHOLDING_SYMBOLS?.split(',')
    .map((s) => s.trim().toUpperCase())
    .filter(Boolean);
  if (explicit && explicit.length) return explicit;

  const batch = numberEnv('SHAREHOLDING_BATCH', 80);
  const staleDays = numberEnv('SHAREHOLDING_STALE_DAYS', 14);
  const force = process.env.SHAREHOLDING_FORCE === '1';
  const cutoff = Date.now() - staleDays * 86_400_000;
  const analysisPath = join(process.cwd(), 'frontend', 'public', 'analysis.json');
  if (!existsSync(analysisPath)) return [];

  let analysis: { stocks?: Record<string, AnalysisStock> };
  try {
    analysis = JSON.parse(readFileSync(analysisPath, 'utf8')) as { stocks?: Record<string, AnalysisStock> };
  } catch {
    return [];
  }
  const stocks = Object.values(analysis.stocks ?? {});
  return stocks
    .map((stock) => stock.symbol)
    .filter((symbol) => {
      const existing = artifact.data[symbol];
      // Migrate entries written by the old Screener-only collector, then fall
      // back to the normal staleness clock.
      if (force || !existing || !existing.official) return true;
      const fetched = Date.parse(existing.fetchedAt);
      return !Number.isFinite(fetched) || fetched < cutoff;
    })
    .sort((a, b) => {
      // Oldest reported quarter first, then by market cap. This catches a new
      // filing quickly without re-fetching the same quarter everywhere.
      const dateA = artifact.data[a]?.official?.asOfDate ?? '';
      const dateB = artifact.data[b]?.official?.asOfDate ?? '';
      if (dateA !== dateB) return dateA.localeCompare(dateB);
      const capA = analysis.stocks?.[a]?.marketCap ?? 0;
      const capB = analysis.stocks?.[b]?.marketCap ?? 0;
      return capB - capA;
    })
    .slice(0, Number.isFinite(batch) && batch > 0 ? batch : 80);
}

async function mapWithConcurrency<T>(items: T[], limit: number, worker: (item: T) => Promise<void>): Promise<void> {
  const queue = [...items];
  const runners = Array.from({ length: Math.max(1, Math.min(limit, queue.length)) }, async () => {
    while (queue.length) {
      const item = queue.shift();
      if (item !== undefined) await worker(item);
    }
  });
  await Promise.all(runners);
}

// ---------------------------------------------------------------------------
// per-symbol collection
// ---------------------------------------------------------------------------

interface CollectContext {
  nse: NseClient;
  bse: BseClient | null;
  screener: ScreenerClient;
  finology: FinologyClient;
  tolerancePp: number;
}

function reasonOf<T>(result: PromiseSettledResult<T>): string {
  if (result.status === 'fulfilled') return result.value == null ? 'unavailable' : 'ok';
  return result.reason instanceof Error ? result.reason.message : String(result.reason);
}

async function collectSymbol(
  symbol: string,
  prev: ShareholdingRow | undefined,
  ctx: CollectContext,
): Promise<ShareholdingRow> {
  const screenerUrl = `${SCREENER}/company/${encodeURIComponent(symbol)}/consolidated/`;
  const finologyUrl = `${FINOLOGY}/company/${encodeURIComponent(symbol)}`;

  const [nseResult, screenerResult, pledgeResult] = await Promise.allSettled([
    ctx.nse.fetchOfficial(symbol, prev),
    ctx.screener.fetch(symbol),
    ctx.finology.fetch(symbol),
  ] as const);

  let official: OfficialShareholding | null = nseResult.status === 'fulfilled' ? nseResult.value : null;
  let bseError: string | null = null;
  if (!official && ctx.bse) {
    try {
      official = await ctx.bse.fetchOfficial(symbol, prev);
    } catch (error) {
      bseError = (error as Error)?.message ?? String(error);
    }
  }

  const screenerPage = screenerResult.status === 'fulfilled' ? screenerResult.value : null;
  const screener = screenerPage?.shareholding ?? null;
  const pledge = pledgeResult.status === 'fulfilled' ? pledgeResult.value : null;

  if (!official && !screener) {
    const nseError = reasonOf(nseResult);
    const screenerError = reasonOf(screenerResult);
    throw new Error(
      `no official or Screener data (NSE: ${nseError}; BSE: ${bseError ?? 'disabled'}; Screener: ${screenerError})`,
    );
  }

  // A new-quarter filing whose XBRL failed (and no Screener fallback) would
  // blank the FII/DII split. Keep the previous good entry and retry next run.
  if (
    official &&
    !official.complete &&
    !screener &&
    prev &&
    prev.asOfDate &&
    official.asOfDate &&
    !sameQuarter(prev.asOfDate, official.asOfDate)
  ) {
    throw new Error(
      `official ${official.source} filing for ${official.asOfDate} is incomplete and no cross-check is available; keeping previous ${prev.asOfDate}`,
    );
  }

  const row = buildShareholdingRow({
    symbol,
    now: new Date().toISOString(),
    prev,
    official,
    screener,
    ratios: screenerPage?.ratios ?? null,
    pledge,
    screenerUrl,
    finologyUrl,
    tolerancePp: ctx.tolerancePp,
  });
  if (!row) throw new Error('could not build shareholding row');
  return row;
}

// ---------------------------------------------------------------------------
// main
// ---------------------------------------------------------------------------

const fmt = (value: number | null | undefined): string => (value === null || value === undefined ? '?' : String(value));

async function main(): Promise<void> {
  const outPath = join(process.cwd(), 'frontend', 'public', 'shareholding.json');
  const artifact = readArtifact(outPath);
  const symbols = selectSymbols(artifact);
  if (!symbols.length) {
    console.log('shareholding-nse: nothing to refresh');
    return;
  }

  const concurrency = Math.max(1, Math.min(4, numberEnv('SHAREHOLDING_CONCURRENCY', 2)));
  const gapMs = Math.max(0, numberEnv('SHAREHOLDING_GAP_MS', 300));
  const timeoutMs = Math.max(5_000, numberEnv('SHAREHOLDING_TIMEOUT_MS', 15_000));
  const xbrlTimeoutMs = Math.max(10_000, numberEnv('SHAREHOLDING_XBRL_TIMEOUT_MS', 45_000));
  const force = process.env.SHAREHOLDING_FORCE === '1';
  const readerEnabled = process.env.SHAREHOLDING_READER !== '0';
  // r.jina.ai's unauthenticated reader allows ~20 requests/min; 3.5s spacing
  // stays under the limit instead of provoking 429 retries per symbol.
  const readerGapMs = Math.max(0, numberEnv('SHAREHOLDING_READER_GAP_MS', 3500));
  const screener = new ScreenerClient(timeoutMs, process.env.SHAREHOLDING_SCREENER !== '0', readerEnabled, readerGapMs);
  const finology = new FinologyClient(timeoutMs, process.env.SHAREHOLDING_PLEDGE !== '0');
  const bse = process.env.SHAREHOLDING_BSE === '0' ? null : new BseClient(timeoutMs, xbrlTimeoutMs);
  const ctx: CollectContext = {
    nse: new NseClient(timeoutMs, xbrlTimeoutMs, force),
    bse,
    screener,
    finology,
    tolerancePp: Math.max(0, numberEnv('SHAREHOLDING_CONFLICT_TOLERANCE_PP', 0.1)),
  };

  console.log(
    `shareholding-nse: refreshing ${symbols.length} symbols (concurrency ${concurrency}, batch ${numberEnv('SHAREHOLDING_BATCH', 80)})`,
  );
  let updated = 0;
  let failed = 0;

  await mapWithConcurrency(symbols, concurrency, async (symbol) => {
    const prev = artifact.data[symbol];
    try {
      const row = await collectSymbol(symbol, prev, ctx);
      artifact.data[symbol] = row;
      updated += 1;
      const source = row.official?.source ?? 'Screener';
      const conflict = row.conflict
        ? `conflict:${(row.conflicts ?? []).map((entry) => entry.field).join('/')}`
        : 'conflict:no';
      console.log(
        `shareholding: ${symbol} ${source} promoter=${fmt(row.promoter)} fii=${fmt(row.fii)} dii=${fmt(row.dii)} public=${fmt(row.public)} pledge=${fmt(row.pledge)} ${conflict} (${row.asOf})`,
      );
    } catch (error) {
      failed += 1;
      console.warn(`shareholding: ${symbol} failed (${(error as Error)?.message ?? error})`);
    }
    if (gapMs) await sleep(gapMs);
  });

  if (updated > 0) {
    artifact.generatedAt = new Date().toISOString();
    artifact.count = Object.keys(artifact.data).length;
    const tmp = `${outPath}.tmp`;
    writeFileSync(tmp, `${JSON.stringify(artifact)}\n`);
    renameSync(tmp, outPath);
  }
  console.log(
    `shareholding-nse: updated=${updated} failed=${failed} total=${Object.keys(artifact.data).length}${screener.isDisabled ? ' screener=blocked' : ''}${screener.usesReader ? ' screener=reader' : ''}`,
  );
  // A requested batch that updated nothing is a silent outage (this is how the
  // artifact stayed frozen at 2026-12-06 while the workflow showed green).
  // Fail loudly so the release gate / monitor alert fires instead.
  if (updated === 0 && symbols.length > 0) {
    console.error(`shareholding-nse: FAILED — all ${symbols.length} requested symbols failed; artifact left unchanged`);
    process.exitCode = 1;
  }
}

const isMain = process.argv[1] !== undefined && fileURLToPath(import.meta.url) === process.argv[1];
if (isMain) {
  main().catch((error) => {
    console.error(error instanceof Error ? error.message : error);
    process.exit(1);
  });
}
