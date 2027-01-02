// Shared fundamentals + analyst model engine.
//
// Pure, dependency-free TS used by THREE runtimes:
//   - scripts/ci/fundamentals.ts  (nightly batch, DB-rich)
//   - frontend/api/funda.ts       (on-demand relay, any symbol)
//   - (built into the static bundle nowhere — this file has no DOM/Vite deps)
//
// It captures the exact Yahoo quoteSummary -> metric -> screen -> verdict ->
// opinion pipeline and writes/returns the same shape that `analysis.json`
// exposes to the UI, so on-demand entries are drop-in compatible with the
// nightly batch entries.

import { decodeEntities } from '../format';

export interface Metrics {
  symbol: string;
  name: string | null;
  sector: string | null;
  industry: string | null;
  price: number;
  marketCap: number | null;
  pe: number | null;
  pb: number | null;
  ps: number | null;
  peg: number | null;
  roe: number | null;
  roce: number | null;
  roa: number | null;
  netMargin: number | null;
  operatingMargin: number | null;
  grossMargin: number | null;
  revenueGrowth: number | null;
  earningsGrowth: number | null;
  growth: number | null;
  debtToEquity: number | null;
  currentRatio: number | null;
  quickRatio: number | null;
  dividendYield: number | null;
  eps: number | null;
  bookValue: number | null;
  beta: number | null;
  fiftyTwoWeekHigh: number | null;
  fiftyTwoWeekLow: number | null;
  avgVolume: number | null;
  promoterHolding: number | null;
  fiiHolding: number | null;
  targetLow: number | null;
  targetMean: number | null;
  targetHigh: number | null;
  analysts: number | null;
  description: string | null;
}

export interface Screen {
  score: number;
  grade: string;
  thesis: string;
  flags: string[];
}

export interface Opinion {
  horizon: 'lt';
  stance: 'BUY' | 'HOLD' | 'SELL';
  conviction: number;
  thesis: string;
  risks: string[];
}

export interface Verdict {
  score: number;
  grade: string;
  rating: 'Strong Buy' | 'Buy' | 'Hold' | 'Sell' | 'Strong Sell';
  /** null = no usable estimator (or the band failed the sanity rail) — the UI
   *  must render "insufficient data"; never fabricated from the price (C5). */
  fairValueMid: number | null;
  fairValueLow: number | null;
  fairValueHigh: number | null;
  /** True margin of safety: (V − P) / V (C4). 0 when suppressed/absent. */
  marginOfSafety: number;
  targetMean: number | null;
  analysts: number | null;
  summary: string;
  /** Sanity rails failed (negative net worth, absurd margin, |MoS| > 100%,
   *  or no estimator). Stance is suppressed to HOLD and conviction is capped —
   *  the "+2972% MoS / BUY / 95% conviction" bundle can never ship (C1). */
  modelUnreliable?: boolean;
}

export interface EntryPeer {
  symbol: string;
  name: string | null;
  industry: string | null;
  sector: string | null;
}

export interface EntryReportLink {
  label: string;
  url: string;
  kind: 'financials' | 'search';
}

export interface EntryReportGroup {
  label: string;
  period: string | null;
  links: EntryReportLink[];
}

export interface EntryReports {
  quarterly: EntryReportGroup;
  annual: EntryReportGroup;
}

export interface AnalysisEntry {
  symbol: string;
  name: string | null;
  sector: string | null;
  industry: string | null;
  description: string | null;
  price: number;
  marketCap: number | null;
  metrics: Record<string, number | null>;
  financials?: ScreenerFundamentals | null;
  screens: { buffett: Screen; lynch: Screen; graham: Screen };
  management: null;
  peers: EntryPeer[];
  reports: EntryReports | null;
  opinion: Opinion;
  verdict: Verdict;
}

// ---- shared helpers ------------------------------------------------------

const num = (v: unknown): number | null => {
  if (typeof v === 'number' && isFinite(v)) return v;
  if (typeof v === 'string' && v.trim() !== '' && isFinite(Number(v))) return Number(v);
  return null;
};

export function gradeFor(score: number): string {
  if (score >= 80) return 'A+';
  if (score >= 72) return 'A';
  if (score >= 64) return 'A-';
  if (score >= 56) return 'B+';
  if (score >= 48) return 'B';
  if (score >= 40) return 'B-';
  if (score >= 32) return 'C+';
  return 'C';
}

export function capitalize(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

export const UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0 Safari/537.36';

// ---- Yahoo quoteSummary (crumb cookie dance) -----------------------------

export interface YahooClient {
  quoteSummary: (symbol: string) => Promise<Record<string, any> | null>;
  ok: boolean;
}

export async function makeYahoo(): Promise<YahooClient> {
  try {
    const cookieRes = await fetch('https://fc.yahoo.com', {
      headers: { 'User-Agent': UA },
      signal: AbortSignal.timeout(12_000),
    });
    const cookies = (cookieRes.headers.get('set-cookie') ?? '')
      .split(/,(?=\s*\w+=\w)/)
      .map((c) => c.split(';')[0].trim())
      .filter(Boolean);
    const jar = cookies.join('; ');
    const crumbRes = await fetch('https://query1.finance.yahoo.com/v1/test/getcrumb', {
      headers: { 'User-Agent': UA, Cookie: jar },
      signal: AbortSignal.timeout(12_000),
    });
    if (!crumbRes.ok) return { quoteSummary: async () => null, ok: false };
    const crumb = (await crumbRes.text()).trim();
    if (!crumb || crumb.length > 64) return { quoteSummary: async () => null, ok: false };
    const quoteSummary = async (symbol: string): Promise<Record<string, any> | null> => {
      try {
        const url =
          `https://query1.finance.yahoo.com/v10/finance/quoteSummary/${encodeURIComponent(symbol)}` +
          `?modules=price,summaryDetail,defaultKeyStatistics,financialData,summaryProfile,earnings,esgScores&crumb=${encodeURIComponent(crumb)}&formatted=false`;
        const res = await fetch(url, {
          headers: { 'User-Agent': UA, Cookie: jar },
          signal: AbortSignal.timeout(12_000),
        });
        if (!res.ok) return null;
        return (await res.json()) as Record<string, any>;
      } catch {
        return null;
      }
    };
    return { quoteSummary, ok: true };
  } catch {
    return { quoteSummary: async () => null, ok: false };
  }
}

export function emptyMetrics(symbol: string, meta?: Partial<Pick<Metrics, 'name' | 'sector' | 'industry' | 'price'>>): Metrics {
  const price = Number(meta?.price ?? 0);
  return {
    symbol,
    name: meta?.name ?? null,
    sector: meta?.sector ?? null,
    industry: meta?.industry ?? null,
    price,
    marketCap: null,
    pe: null,
    pb: null,
    ps: null,
    peg: null,
    roe: null,
    roce: null,
    roa: null,
    netMargin: null,
    operatingMargin: null,
    grossMargin: null,
    revenueGrowth: null,
    earningsGrowth: null,
    growth: null,
    debtToEquity: null,
    currentRatio: null,
    quickRatio: null,
    dividendYield: null,
    eps: null,
    bookValue: null,
    beta: null,
    fiftyTwoWeekHigh: null,
    fiftyTwoWeekLow: null,
    avgVolume: null,
    promoterHolding: null,
    fiiHolding: null,
    targetLow: null,
    targetMean: null,
    targetHigh: null,
    analysts: null,
    description: null,
  };
}

/** Apply Yahoo quoteSummary fields onto a Metrics object (in place). */
export function applyYahoo(m: Metrics, y: Record<string, any> | null): { updated: string[] } {
  const touched: string[] = [];
  if (!y?.quoteSummary?.result?.[0]) return { updated: touched };
  const r = y.quoteSummary.result[0];
  const sd = r.summaryDetail ?? {};
  const ks = r.defaultKeyStatistics ?? {};
  const fd = r.financialData ?? {};
  const sp = r.summaryProfile ?? {};
  const price = r.price ?? {};
  const pct = (v: unknown) => (num(v) == null ? null : num(v)! * 100);
  const set = (k: keyof Metrics, v: number | string | null) => {
    if (v != null && v !== '') {
      (m[k] as number | string | null) = v;
      touched.push(k);
    }
  };

  const livePrice = num(price.regularMarketPrice);
  if (livePrice != null && livePrice > 0) {
    m.price = livePrice;
    touched.push('price');
  }
  set('marketCap', num(price.marketCap ?? sd.marketCap));
  set('pe', sd.trailingPE != null ? num(sd.trailingPE) : null);
  set('ps', num(sd.priceToSalesTrailing12Months));
  const pb = num(sd.priceToBook);
  set('pb', pb);
  set('beta', num(sd.beta));
  set('fiftyTwoWeekHigh', num(sd.fiftyTwoWeekHigh));
  set('fiftyTwoWeekLow', num(sd.fiftyTwoWeekLow));
  if (num(sd.averageVolume) != null) set('avgVolume', num(sd.averageVolume)!);
  set('dividendYield', pct(sd.dividendYield));
  set('roe', pct(ks.returnOnEquity ?? fd.returnOnEquity));
  set('roa', pct(ks.returnOnAssets ?? fd.returnOnAssets));
  set('netMargin', pct(ks.profitMargins));
  set('eps', num(ks.trailingEps));
  set('bookValue', num(ks.bookValue));
  // Yahoo's defaultKeyStatistics.debtToEquity is a PERCENT (45.2 = 0.45×);
  // normalize to the ratio every screen/flag expects. The Screener path later
  // overwrites this with a true ratio (applyScreener). |D/E| > 50 is junk.
  const deYahoo = num(ks.debtToEquity) == null ? null : num(ks.debtToEquity)! / 100;
  set('debtToEquity', deYahoo != null && Math.abs(deYahoo) <= 50 ? deYahoo : null);
  set('currentRatio', num(ks.currentRatio));
  set('quickRatio', num(ks.quickRatio));
  // NOTE: fd.revenueGrowth / fd.earningsGrowth from Yahoo are QUARTERLY YoY,
  // while the Screener-derived values that overwrite them in applyScreener are
  // annual. When only the Yahoo path exists, growth should be read as "latest
  // quarter YoY" (labeling is display-side).
  set('revenueGrowth', pct(fd.revenueGrowth ?? ks.revenueGrowth));
  set('earningsGrowth', pct(fd.earningsGrowth ?? ks.earningsGrowth));
  set('grossMargin', pct(fd.grossMargins));
  set('operatingMargin', pct(fd.operatingMargins));
  set('peg', num(fd.pegRatio ?? ks.trailingPegRatio));
  set('targetLow', num(fd.targetLowPrice));
  set('targetMean', num(fd.targetMeanPrice));
  set('targetHigh', num(fd.targetHighPrice));
  set('analysts', num(fd.numberOfAnalystOpinions));
  set('description', sp.longBusinessSummary ?? null);
  if (typeof sp.sector === 'string') set('sector', sp.sector);
  if (typeof sp.industry === 'string') set('industry', sp.industry);
  // Do NOT map Yahoo heldPercentInsiders / heldPercentInstitutions onto
  // promoterHolding / fiiHolding. Yahoo's "insiders" is not the Indian
  // promoter group (it reports ~1% for most listed companies, e.g. 1% for
  // HINDCOPPER where the NSE filing says 60.14%) and "institutions" lumps
  // FII + DII together. Authoritative ownership comes only from the
  // official NSE/BSE shareholding pattern (shareholding.json, reconciled by
  // scripts/ci/screener-reconcile.ts); when no filing row exists the fields
  // stay null so the UI shows "—" instead of a fabricated 1%.

  // fill gaps with derived values
  if (m.bookValue != null && m.bookValue > 0 && m.price > 0 && m.pb == null) {
    set('pb', m.price / m.bookValue);
    touched.push('pb(derived)');
  }
  if (m.growth == null) m.growth = m.revenueGrowth;
  return { updated: touched };
}

/** Quarter-end of the latest reported quarter + Yahoo ESG peers, if present. */
export function extractCompanion(
  yahooData: Record<string, any> | null,
): { peers: string[]; quarterEnd: string | null } {
  const peers: string[] = [];
  let quarterEnd: string | null = null;
  if (!yahooData?.quoteSummary?.result?.[0]) return { peers, quarterEnd };
  const res = yahooData.quoteSummary.result[0] as Record<string, any>;
  const list = res.esgScores?.peers;
  if (Array.isArray(list)) {
    for (const p of list) if (typeof p === 'string') peers.push(p);
  }
  const quarterly = res.earnings?.earningsChart?.quarterly;
  if (Array.isArray(quarterly) && quarterly.length) {
    const d = quarterly[quarterly.length - 1]?.date;
    if (typeof d === 'string') quarterEnd = d;
  }
  return { peers, quarterEnd };
}

// ---- Screener.in real competitor listings -----------------------------------
//
// Yahoo's `esgScores.peers` is unreliable, so the REAL peers come from
// Screener.in. Its company page (static HTML) carries a `warehouse-id`, and the
// peer-comparison table is served from /api/company/{warehouseId}/peers/ — the
// rows list the genuine comparable listed companies (TCS, HCLTECH, WIPRO, ...).
// Used by the nightly batch AND the on-demand relay; falls back to industry /
// sector peers when Screener is unreachable.

const SCREENER_UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0 Safari/537.36';

async function screenerGet(url: string): Promise<string | null> {
  try {
    const res = await fetch(url, {
      headers: { 'User-Agent': SCREENER_UA, Accept: 'text/html,application/xhtml+xml' },
      signal: AbortSignal.timeout(15_000),
    });
    if (!res.ok) return null;
    return await res.text();
  } catch {
    return null;
  }
}

export async function screenerWarehouseId(symbol: string): Promise<string | null> {
  const html = await screenerGet(`https://www.screener.in/company/${encodeURIComponent(symbol)}/`);
  if (!html) return null;
  const m = html.match(/warehouse-id="(\d+)"/);
  return m ? m[1] : null;
}

/** Real competitor symbols for a company, from Screener.in's peer table. */
export async function screenerPeers(symbol: string): Promise<string[]> {
  const warehouseId = await screenerWarehouseId(symbol);
  if (!warehouseId) return [];
  const html = await screenerGet(`https://www.screener.in/api/company/${warehouseId}/peers/`);
  if (!html) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const m of html.matchAll(/\/company\/([A-Z][A-Z0-9_\-]{0,19})\//g)) {
    const p = m[1].toUpperCase();
    if (p === symbol || seen.has(p)) continue;
    seen.add(p);
    out.push(p);
  }
  return out;
}

// ---- Screener.in real ratio & financials engine ----------------------------
//
// Screener is the authoritative public source for Indian fundamentals.
// URLs: consolidated = /company/SYM/consolidated/ ; standalone = /company/SYM/
// (the /standalone/ path 404s). Row labels are taken from Company.showSchedule
// anchors when present, else button/td text. Units (% / days / x) are parsed
// from the cell and the label. Sparse ratio tables (Lodha publishes Debtor
// Days + ROCE %, not ROE) are filled from the same page's P&L + Balance Sheet.

export type ConsolidationView = 'consolidated' | 'standalone';
export type RatioUnit = 'pct' | 'days' | 'x' | 'cr' | 'rs' | 'number';
export type SectorKind = 'bank' | 'nbfc' | 'insurance' | 'realty' | 'amc' | 'generic';

/** Screener renamed a few NSE tickers. Keep old NSE symbols working by also
 *  trying the new Screener slug when fetching company pages. Keep in sync
 *  with frontend/api/macro.ts and scripts/ci/score-inputs.ts. */
export const SCREENER_SYMBOL_ALIASES: Record<string, string> = {
  ICICIPRULI: 'ICICILIFE',
  MAHSCOOTER: 'BAJAJNIV',
  HEG: 'HEGRAPHITE',
  TATAMOTORS: 'TMCV',
  NOVARTIND: 'EVONILE',
  SHUKRAPHAR: 'SHUKRAMED',
};

export function screenerSymbolCandidates(symbol: string): string[] {
  const key = symbol.trim().toUpperCase();
  const alias = SCREENER_SYMBOL_ALIASES[key];
  return alias ? [key, alias] : [key];
}

export interface SectorBasisPolicy {
  /** Preferred statement basis for this sector when both views are published. */
  view: ConsolidationView;
  /** Short sector group name for the UI notice. */
  group: string;
  /** Plain-English reason shown next to the toggle. */
  reason: string;
}

/**
 * Sector default for reading accounts. Consolidated is the default for groups
 * with subsidiaries (IT, pharma, FMCG, auto, cement, metals, telecom, realty,
 * utilities, capital goods) because valuation multiples (P/E, P/B, EV/EBITDA)
 * only describe the economic group on consolidated accounts. Lenders and asset
 * managers are the exceptions: bank/NBFC analysts value the regulated lending
 * entity on standalone accounts (RBI ratios, standalone book value) and add
 * subsidiaries separately, and AMC economics sit in the management company.
 */
export function sectorBasisPolicy(
  sector: string | null | undefined,
  industry: string | null | undefined,
  sectorKind?: SectorKind | null,
): SectorBasisPolicy {
  const text = `${sector ?? ''} ${industry ?? ''}`.toLowerCase();
  const kind = sectorKind ?? sectorKindOf(sector ?? null, industry ?? null);
  if (kind === 'bank' || /\bbanks?\b|banking/.test(text)) {
    return {
      view: 'standalone',
      group: 'bank stocks',
      reason:
        'Bank analysts value the regulated lending entity on standalone accounts (RBI capital, NPA and book-value ratios), then add subsidiaries separately. Consolidated accounts mix insurance and AMC arms into the bank multiples.',
    };
  }
  if (kind === 'nbfc' || /\bnbfc\b|housing finance|non.?banking/.test(text)) {
    return {
      view: 'standalone',
      group: 'NBFC and housing-finance stocks',
      reason:
        'NBFC analysts value the regulated lending entity on standalone accounts (RBI capital and asset-quality ratios), then add subsidiaries and joint ventures separately. Consolidated accounts blend other group businesses into the lender.',
    };
  }
  if (kind === 'amc' || /asset management|mutual fund|\bamc\b/.test(text)) {
    return {
      view: 'standalone',
      group: 'asset-management stocks',
      reason:
        'Asset-management economics (fees and AUM) sit in the management company; consolidated accounts add minor subsidiaries that can distort the core fee margin.',
    };
  }
  if (kind === 'insurance' || /\binsurance\b/.test(text)) {
    return {
      view: 'consolidated',
      group: 'insurance stocks',
      reason:
        'Insurance groups report subsidiaries and other group entities alongside the insurer; consolidated accounts show the group position, while standalone shows the regulated insurer alone.',
    };
  }
  if (kind === 'realty' || /real estate|realty|construction|developer/.test(text)) {
    return {
      view: 'consolidated',
      group: 'real-estate and construction stocks',
      reason:
        'Real-estate and construction groups hold projects and debt in subsidiaries, SPVs and joint ventures. Consolidated accounts capture the group leverage and project pipeline that standalone accounts hide.',
    };
  }
  return {
    view: 'consolidated',
    group: sector?.trim() ? `${sector.trim()} stocks` : 'stocks in this sector',
    reason:
      'Consolidated accounts are the standard for valuing a listed group: they include subsidiaries, remove inter-company transactions and show the earnings and debt that the market price actually owns.',
  };
}

/** Choose the sector-preferred view, falling back to the only view available. */
export function resolveBasisView(
  available: ConsolidationView[],
  policy: SectorBasisPolicy,
): { preferred: ConsolidationView; selected: ConsolidationView; fallbackUsed: boolean } {
  const has = (view: ConsolidationView) => available.includes(view);
  const preferred = policy.view;
  const selected = has(preferred) ? preferred : has('consolidated') ? 'consolidated' : 'standalone';
  return { preferred, selected, fallbackUsed: selected !== preferred };
}

const MARGIN_KEYS = ['netMargin', 'operatingMargin', 'grossMargin'] as const;
const GROWTH_KEYS = ['growth', 'earningsGrowth', 'revenueGrowth'] as const;
const MAX_ABS_GROWTH = 10_000;
const MAX_PE = 10_000;
const MAX_PB = 200;

function finiteNumber(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

/** Null impossible margins instead of publishing them. A missing value is
 *  honest; a 2920% net margin is not. Returns the keys that were quarantined. */
export function sanitizeMargins(metrics: Record<string, unknown>): string[] {
  const removed: string[] = [];
  for (const key of MARGIN_KEYS) {
    const value = metrics[key];
    if (typeof value === 'number' && Number.isFinite(value) && (value < -100 || value > 100)) {
      metrics[key] = null;
      removed.push(`${key}=${value}`);
    }
  }
  return removed;
}

/** Null profit/sales growth artefacts above the validator's off-the-charts
 *  rail (e.g. a one-paisa base turning into +18,631%). Carried entries keep
 *  stale Finology spikes forever otherwise, and the nightly validator blocks
 *  the whole publish step over them. */
export function sanitizeGrowth(metrics: Record<string, unknown>): string[] {
  const removed: string[] = [];
  for (const key of GROWTH_KEYS) {
    const value = metrics[key];
    if (typeof value === 'number' && Number.isFinite(value) && Math.abs(value) > MAX_ABS_GROWTH) {
      metrics[key] = null;
      removed.push(`${key}=${value}`);
    }
  }
  return removed;
}

/** Null impossible valuation multiples: a negative P/B means negative net
 *  worth, and a P/E above 10,000 is a rounding artefact rather than a signal. */
export function sanitizeValuation(metrics: Record<string, unknown>): string[] {
  const removed: string[] = [];
  const pe = metrics.pe;
  if (typeof pe === 'number' && Number.isFinite(pe) && (pe === 0 || pe > MAX_PE)) {
    metrics.pe = null;
    metrics.peg = null;
    removed.push(`pe=${pe}`);
  }
  const pb = metrics.pb;
  if (typeof pb === 'number' && Number.isFinite(pb) && (pb <= 0 || pb > MAX_PB)) {
    metrics.pb = null;
    removed.push(`pb=${pb}`);
  }
  return removed;
}

/** Apply every publish rail from validate-fundamentals and re-derive growth /
 *  PEG exactly as buildEntry does, so screens, verdict, audit-basis and the
 *  nightly validator all agree on the same numbers. */
export function sanitizeMetricsForPublish(metrics: Record<string, unknown>): string[] {
  const removed = [
    ...sanitizeMargins(metrics),
    ...sanitizeGrowth(metrics),
    ...sanitizeValuation(metrics),
  ];
  const m = metrics as Partial<Metrics>;
  const growth = finiteNumber(m.earningsGrowth) ?? finiteNumber(m.revenueGrowth) ?? finiteNumber(m.growth);
  m.growth = growth;
  const pe = finiteNumber(m.pe);
  if (pe != null && pe > 0 && growth != null && growth > 0) {
    m.peg = Math.round((pe / growth) * 100) / 100;
  }
  return removed;
}

/** PEG = P/E ÷ earnings-growth %. Screener does not publish a PEG field — we derive it from their PE + profit growth. */
export function pegFromPeAndGrowth(pe: number | null | undefined, growthPct: number | null | undefined): number | null {
  if (pe == null || !Number.isFinite(pe) || pe <= 0) return null;
  if (growthPct == null || !Number.isFinite(growthPct) || growthPct <= 0) return null;
  return Math.round((pe / growthPct) * 100) / 100;
}

export interface ScreenerRange {
  label: string;
  y10: number | null;
  y5: number | null;
  y3: number | null;
  y1: number | null;
  /** Screener's trailing-twelve-month row (Compounded Sales/Profit Growth). */
  ttm: number | null;
}

export interface ScreenerRow {
  label: string;
  key: string;
  unit: RatioUnit;
  values: (number | null)[];
  /** Screener "+" drill-down rows (expense split, cash-flow build-up). */
  children?: ScreenerRow[];
  /** Exact Screener schedule key when this row opens further detail. */
  detailKey?: string;
  /** Subtotal row in Screener's schedule response. */
  emphasis?: boolean;
}

export interface ScreenerTable {
  years: string[];
  rows: ScreenerRow[];
}

export interface ScreenerYearMetrics {
  year: string;
  sales: number | null;
  netProfit: number | null;
  netWorth: number | null;
  totalDebt: number | null;
  totalAssets: number | null;
  roe: number | null;
  roce: number | null;
  roa: number | null;
  netMargin: number | null;
  operatingMargin: number | null;
  eps: number | null;
}

export interface ScreenerDerived {
  latestYear: string | null;
  roe: number | null;
  roce: number | null;
  roa: number | null;
  netMargin: number | null;
  operatingMargin: number | null;
  revenueGrowth: number | null;
  earningsGrowth: number | null;
  debtToEquity: number | null;
  currentRatio: number | null;
  quickRatio: number | null;
  interestCoverage: number | null;
  eps: number | null;
  sales: number | null;
  netProfit: number | null;
  netWorth: number | null;
  totalDebt: number | null;
  debtorDays: number | null;
  inventoryDays: number | null;
  workingCapitalDays: number | null;
  peg: number | null;
  byYear: ScreenerYearMetrics[];
}

export interface ScreenerSnapshot {
  price: number | null;
  marketCap: number | null;
  pe: number | null;
  pb: number | null;
  bookValue: number | null;
  dividendYield: number | null;
  roce: number | null;
  roe: number | null;
  faceValue: number | null;
  high: number | null;
  low: number | null;
  peg?: number | null;
}

export interface ScreenerView {
  kind: ConsolidationView;
  exists: boolean;
  snapshot: ScreenerSnapshot;
  pl: ScreenerTable | null;
  bs: ScreenerTable | null;
  cf: ScreenerTable | null;
  quarters: ScreenerTable | null;
  ratios: ScreenerTable | null;
  ranges: ScreenerRange[];
  derived: ScreenerDerived | null;
}

export interface ScreenerBankRatios {
  grossNpa: number | null;
  netNpa: number | null;
  roa: number | null;
  npm: number | null;
  source: string;
}

/** One Finology ticker.finology.in ratio tile (Company Essentials or the Ratios section). */
export interface SectorRatioCard {
  key: string;
  label: string;
  value: number | null;
  unit: RatioUnit;
  y1: number | null;
  y3: number | null;
  y5: number | null;
}

export interface FinologySnapshot {
  peg: number | null;
  essentials: SectorRatioCard[];
  ratios: SectorRatioCard[];
  bank: ScreenerBankRatios | null;
  /** Statement view the numbers came from (consolidated unless only standalone exists). */
  view?: 'consolidated' | 'standalone';
}

export interface ScreenerFundamentals {
  symbol: string;
  name: string | null;
  broadSector: string | null;
  sector: string | null;
  industry: string | null;
  sectorKind?: SectorKind;
  defaultView: ConsolidationView;
  views: Partial<Record<ConsolidationView, ScreenerView>>;
  bank: ScreenerBankRatios | null;
  finology?: FinologySnapshot | null;
}

const deEnt = (s: string): string => decodeEntities(s);

const LABEL_ENTITIES: Record<string, string> = {
  amp: '&',
  quot: '"',
  apos: "'",
  nbsp: ' ',
  rsquo: "'",
  lsquo: "'",
  ndash: '-',
  mdash: '-',
};

/** Decode display labels without ever producing raw HTML delimiters. */
function decodeLabel(s: string): string {
  return s
    .replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (match, code: string) => {
      const key = code.toLowerCase();
      if (key in LABEL_ENTITIES) return LABEL_ENTITIES[key];
      if (!key.startsWith('#')) return match;
      const point = key.startsWith('#x') ? Number.parseInt(key.slice(2), 16) : Number.parseInt(key.slice(1), 10);
      return Number.isFinite(point) && point !== 60 && point !== 62 ? String.fromCodePoint(point) : ' ';
    })
    .replace(/<[^>]*>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Pull the number out of a Screener or Finology cell (Indian commas, %, ₹, blanks, NA). */
function scrNum(text: string): number | null {
  const span = text.match(/<span class=["']number["']>([^<]*)<\/span>/i);
  let raw = deEnt(span ? span[1] : text.replace(/<[^>]+>/g, ''));
  raw = raw.replace(/[₹]/g, '').replace(/%/g, '').replace(/[,\s\u00a0]/g, '').trim();
  if (!raw || raw === '-' || raw === '—' || /^n\/?a$/i.test(raw)) return null;
  const m = raw.match(/^[+-]?\d+(\.\d+)?/);
  if (!m) return null;
  const n = Number(m[0]);
  return Number.isFinite(n) ? n : null;
}

export function normRatioKey(label: string): string {
  return label
    .toLowerCase()
    .replace(/\+$/g, '')
    .replace(/%/g, '')
    .replace(/in rs\.?/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

export function unitFromLabel(label: string): RatioUnit {
  const k = label.toLowerCase();
  // "Profit before tax" is an absolute rupee figure; only the tax-rate row is %.
  if (/profit before tax|\bpbt\b/.test(k)) return 'number';
  if (/%/.test(k) || /\b(roce|roe|roa|opm|npm|margin|yield|growth|npa|casa|tax|payout|nim|car)\b/.test(k)) return 'pct';
  if (/\bdays\b/.test(k) || /conversion cycle/.test(k)) return 'days';
  if (/coverage|current ratio|quick ratio|debt to equity|peg|debt\/equity/.test(k)) return 'x';
  if (/\beps\b/.test(k) || /book value|face value|current price/.test(k)) return 'rs';
  // Absolute-money rows Screener prints in ₹ crore (cash-flow statement).
  // Carrying the unit here lets consumers convert without magnitude guessing.
  if (/free cash flow/.test(k)) return 'cr';
  return 'number';
}

function tableCells(rowHtml: string): { tag: string; attrs: string; content: string }[] {
  const out: { tag: string; attrs: string; content: string }[] = [];
  const re = /<(td|th)\b([^>]*)>([\s\S]*?)<\/\1>/gi;
  let m: RegExpExecArray | null;
  while ((m = re.exec(rowHtml))) {
    out.push({ tag: m[1].toLowerCase(), attrs: m[2], content: m[3] });
  }
  return out;
}

function labelFromCell(content: string): string {
  const sched = content.match(/showSchedule\(\s*'([^']+)'/);
  if (sched) return deEnt(sched[1]).replace(/\+$/, '').replace(/\s+/g, ' ').trim();
  const btn = content.match(/<button[^>]*>([\s\S]*?)<\/button>/i);
  const raw = btn ? btn[1] : content;
  return deEnt(raw.replace(/<[^>]+>/g, ''))
    .replace(/\+$/, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function sliceSection(html: string, sectionId: string): string | null {
  const needle = `id="${sectionId}"`;
  const start = html.indexOf(needle);
  if (start < 0) return null;
  const tableStart = html.indexOf('<table', start);
  if (tableStart < 0) return null;
  const tableEnd = html.indexOf('</table>', tableStart);
  if (tableEnd < 0) return null;
  return html.slice(tableStart, tableEnd + 8);
}

function parseScreenerTable(html: string, sectionId: string): ScreenerTable | null {
  const seg = sliceSection(html, sectionId);
  if (!seg) return null;

  const theadM = seg.match(/<thead>([\s\S]*?)<\/thead>/i);
  const years: string[] = [];
  if (theadM) {
    const headerCells = tableCells(theadM[1]);
    for (let i = 1; i < headerCells.length; i += 1) {
      const dk = headerCells[i].attrs.match(/data-date-key="([^"]+)"/);
      const txt = deEnt(headerCells[i].content.replace(/<[^>]+>/g, '')).replace(/\s+/g, ' ').trim();
      years.push(dk ? dk[1] : txt);
    }
  }

  const bodyM = seg.match(/<tbody>([\s\S]*?)<\/tbody>/i);
  if (!bodyM) return null;
  const rows: ScreenerRow[] = [];
  const seen = new Set<string>();
  for (const rm of bodyM[1].matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/gi)) {
    const cells = tableCells(rm[1]);
    if (!cells.length) continue;
    const label = labelFromCell(cells[0].content);
    if (!label) continue;
    const key = normRatioKey(label);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    const values: (number | null)[] = [];
    for (let i = 1; i < cells.length; i += 1) values.push(scrNum(cells[i].content));
    while (values.length < years.length) values.push(null);
    if (values.length > years.length) values.length = years.length;
    rows.push({ label, key, unit: unitFromLabel(label), values });
  }
  return { years, rows };
}

const SCHEDULE_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export type ScreenerStatementSection = 'quarters' | 'profit-loss' | 'cash-flow';

export interface ScreenerScheduleTarget {
  section: ScreenerStatementSection;
  parent: string;
}

/** Screener prints schedule columns as "Sep 2026" / "Mar 2026" / "TTM". */
export function schedulePeriodLabel(period: string): string {
  if (/^ttm$/i.test(period)) return 'TTM';
  const m = period.match(/^(\d{4})-(\d{2})-\d{2}$/);
  if (m) return `${SCHEDULE_MONTHS[Number(m[2]) - 1] ?? m[2]} ${m[1]}`;
  return period;
}

/** Which "+" rows the company page offers for the three statement tables. */
export function parseScreenerScheduleTargets(html: string): {
  companyId: string | null;
  consolidated: boolean;
  targets: ScreenerScheduleTarget[];
} {
  const companyId = html.match(/data-company-id="(\d+)"/)?.[1] ?? null;
  const consolidated = /data-consolidated="true"/.test(html) || /Consolidated Figures/i.test(html);
  const targets: ScreenerScheduleTarget[] = [];
  const seen = new Set<string>();
  for (const match of html.matchAll(/Company\.showSchedule\(\s*['"]([^'"]+)['"]\s*,\s*['"]([^'"]+)['"]/g)) {
    const parent = deEnt(match[1]).replace(/\s+/g, ' ').trim();
    const section = match[2] as ScreenerStatementSection;
    if (!parent || !['quarters', 'profit-loss', 'cash-flow'].includes(section)) continue;
    const key = `${section}:${parent}`.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    targets.push({ section, parent });
  }
  return { companyId, consolidated, targets };
}

/**
 * Turn one Screener schedule response (fetching `/schedules/?parent=...`)
 * into child rows aligned with the table years. Expense schedules publish a
 * percent and the rupee amount in `tooltips`; the rupee split is what we keep.
 */
export function parseScreenerSchedule(jsonText: string, years: string[]): ScreenerRow[] {
  let raw: unknown;
  try {
    raw = JSON.parse(jsonText);
  } catch {
    return [];
  }
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return [];
  const wanted = years.map(schedulePeriodLabel);
  const rows: ScreenerRow[] = [];
  const seen = new Set<string>();
  for (const [rawKey, rawValue] of Object.entries(raw as Record<string, unknown>)) {
    if (rawKey === 'tooltips' || rawKey === 'isExpandable' || rawKey === 'setAttributes') continue;
    if (!rawValue || typeof rawValue !== 'object' || Array.isArray(rawValue)) continue;
    const entry = rawValue as Record<string, unknown>;
    const tips =
      entry.tooltips && typeof entry.tooltips === 'object' && !Array.isArray(entry.tooltips)
        ? (entry.tooltips as Record<string, unknown>)
        : null;
    const tipValues = wanted.map((label) => (tips ? scrNum(String(tips[label] ?? '')) : null));
    const useTips = tipValues.some((value) => value != null);
    const values = useTips
      ? tipValues
      : wanted.map((label) => {
          const value = entry[label];
          if (typeof value === 'number') return Number.isFinite(value) ? value : null;
          if (typeof value === 'string') return scrNum(value);
          return null;
        });
    if (!values.some((value) => value != null)) continue;
    const rawLabel = deEnt(rawKey).replace(/\s+/g, ' ').trim();
    // A rupee split does not need Screener's "%" suffix in its label.
    const label = useTips ? rawLabel.replace(/\s*%\s*$/, '').trim() : rawLabel;
    const key = normRatioKey(label);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    const expandMatch =
      typeof entry.isExpandable === 'string'
        ? entry.isExpandable.match(/showSchedule\(\s*['"]([^'"]+)['"]/)
        : null;
    const detailKey = expandMatch ? deEnt(expandMatch[1]).replace(/\s+/g, ' ').trim() : undefined;
    const attrs =
      entry.setAttributes && typeof entry.setAttributes === 'object' && !Array.isArray(entry.setAttributes)
        ? (entry.setAttributes as Record<string, unknown>)
        : null;
    const emphasis = typeof attrs?.class === 'string' && /\bstrong\b/.test(attrs.class);
    rows.push({
      label,
      key,
      unit: useTips ? 'number' : unitFromLabel(label),
      values,
      ...(detailKey ? { detailKey } : {}),
      ...(emphasis ? { emphasis: true } : {}),
    });
  }
  return rows;
}

function mergeChildRows(existing: ScreenerRow[] | undefined, incoming: ScreenerRow[]): ScreenerRow[] {
  if (!existing?.length) return incoming;
  const merged = [...existing];
  const index = new Map(merged.map((row, i) => [row.key, i]));
  for (const row of incoming) {
    const at = index.get(row.key);
    if (at == null) {
      index.set(row.key, merged.length);
      merged.push(row);
    } else {
      const existing = merged[at];
      merged[at] = { ...existing, ...row, children: row.children ?? existing.children };
    }
  }
  return merged;
}

/** Attach one schedule response as `children` on the matching row (recursively). */
export function attachScreenerSchedule(
  table: ScreenerTable | null,
  parent: string,
  jsonText: string,
): ScreenerTable | null {
  if (!table) return table;
  const children = parseScreenerSchedule(jsonText, table.years);
  if (!children.length) return table;
  const wanted = normRatioKey(parent);
  let attached = false;
  const visit = (rows: ScreenerRow[]): ScreenerRow[] =>
    rows.map((row) => {
      if (!attached && (row.key === wanted || normRatioKey(row.label) === wanted || (row.detailKey && normRatioKey(row.detailKey) === wanted))) {
        attached = true;
        return { ...row, children: mergeChildRows(row.children, children) };
      }
      if (row.children?.length) {
        const next = visit(row.children);
        if (next !== row.children) return { ...row, children: next };
      }
      return row;
    });
  const rows = visit(table.rows);
  return attached ? { ...table, rows } : table;
}

/** Expandable children (that open a further schedule) inside a table. */
export function screenerDetailTargets(table: ScreenerTable | null): string[] {
  if (!table) return [];
  const out: string[] = [];
  const seen = new Set<string>();
  const visit = (rows: ScreenerRow[]) => {
    for (const row of rows) {
      const key = row.detailKey;
      if (key) {
        const normalized = normRatioKey(key);
        if (!seen.has(normalized)) {
          seen.add(normalized);
          out.push(key);
        }
      }
      if (row.children?.length) visit(row.children);
    }
  };
  visit(table.rows);
  return out;
}

function parseScreenerStrip(html: string): ScreenerSnapshot {
  const out: ScreenerSnapshot = {
    price: null, marketCap: null, pe: null, pb: null, bookValue: null,
    dividendYield: null, roce: null, roe: null, faceValue: null, high: null, low: null, peg: null,
  };
  const start = html.indexOf('<ul id="top-ratios">');
  if (start < 0) return out;
  const end = html.indexOf('</ul>', start);
  if (end < 0) return out;
  const seg = html.slice(start, end);
  for (const li of seg.matchAll(/<li[^>]*>([\s\S]*?)<\/li>/g)) {
    const block = li[1];
    const nameM = block.match(/<span class="name">([\s\S]*?)<\/span>/);
    if (!nameM) continue;
    const nameTxt = deEnt(nameM[1]).replace(/\s+/g, ' ').trim();
    const nums = [...block.matchAll(/<span class="number">([^<]*)<\/span>/g)]
      .map((m) => Number(String(m[1]).replace(/[,\s]/g, '')))
      .filter((n) => Number.isFinite(n));
    const key = nameTxt.toLowerCase();
    const nn = (i: number) => (nums.length > i ? nums[i] : null);
    if (key.includes('market cap')) out.marketCap = nn(0);
    else if (key.includes('current price')) out.price = nn(0);
    else if (key.includes('high / low') || key.includes('high/low')) {
      out.high = nn(0);
      out.low = nn(1);
    } else if (key.includes('stock p/e') || key === 'p/e') out.pe = nn(0);
    else if (key.includes('stock p/b') || key.includes('p/b')) out.pb = nn(0);
    else if (key.includes('book value')) out.bookValue = nn(0);
    else if (key.includes('dividend yield')) out.dividendYield = nn(0);
    else if (key.trim() === 'roce') out.roce = nn(0);
    else if (key.trim() === 'roe') out.roe = nn(0);
    else if (key.includes('peg')) out.peg = nn(0);
    else if (key.includes('face value')) out.faceValue = nn(0);
  }
  if (out.pb == null && out.bookValue != null && out.bookValue > 0 && out.price != null && out.price > 0) {
    out.pb = Math.round((out.price / out.bookValue) * 100) / 100;
  }
  return out;
}

function rangeHasValue(row: ScreenerRange | undefined): boolean {
  if (!row) return false;
  return [row.y10, row.y5, row.y3, row.y1, row.ttm].some((v) => v != null && Number.isFinite(v));
}

/** Some companies publish empty compounded-growth tables even though their
 *  quarterly consolidated results are populated (GVT&D). Fall back to the TTM
 *  growth from the last four quarters versus the prior four quarters. */
function quarterlyTtmGrowth(html: string): { sales: number | null; profit: number | null } {
  const q = parseScreenerTable(html, 'quarters');
  if (!q || q.years.length < 8) return { sales: null, profit: null };
  const n = q.years.length;
  const sum = (row: ScreenerRow | undefined, from: number, to: number): number | null => {
    const values = row?.values.slice(from, to) ?? [];
    if (values.length < 4 || values.some((v) => v == null || !Number.isFinite(v))) return null;
    return values.reduce<number>((a, b) => a + (b as number), 0);
  };
  const yoy = (row: ScreenerRow | undefined): number | null => {
    const recent = sum(row, n - 4, n);
    const prior = sum(row, n - 8, n - 4);
    if (recent == null || prior == null || prior <= 0) return null;
    return Math.round(((recent - prior) / prior) * 1000) / 10;
  };
  const salesRow = q.rows.find((r) => r.key === 'sales' || r.key === 'revenue');
  const profitRow = q.rows.find((r) => r.key === 'net profit');
  return { sales: yoy(salesRow), profit: yoy(profitRow) };
}

function parseRanges(html: string): ScreenerRange[] {
  const out: ScreenerRange[] = [];
  for (const m of html.matchAll(/<table class="ranges-table">([\s\S]*?)<\/table>/g)) {
    const b = m[1];
    const th = b.match(/<th[^>]*>([\s\S]*?)<\/th>/);
    const label = th ? deEnt(th[1].replace(/<[^>]+>/g, '')).replace(/\s+/g, ' ').trim() : '';
    if (!label || label.toLowerCase().includes('price cagr')) continue;
    const val = (key: string): number | null => {
      const rm = b.match(new RegExp(`<td>\\s*${key}\\s*</td>\\s*<td[^>]*>([\\s\\S]*?)<\\/td>`));
      return rm ? scrNum(rm[1]) : null;
    };
    out.push({
      label,
      y10: val('10 Years:'),
      y5: val('5 Years:'),
      y3: val('3 Years:'),
      y1: val('Last Year:') ?? val('1 Year:'),
      ttm: val('TTM:'),
    });
  }
  const quarterly = quarterlyTtmGrowth(html);
  if (quarterly.sales != null || quarterly.profit != null) {
    const fill = (pattern: RegExp, fallbackLabel: string, value: number | null) => {
      if (value == null) return;
      let row = out.find((r) => pattern.test(r.label));
      if (!row) {
        row = { label: fallbackLabel, y10: null, y5: null, y3: null, y1: null, ttm: null };
        out.push(row);
      }
      if (!rangeHasValue(row)) row.ttm = value;
    };
    fill(/sales growth/i, 'Compounded Sales Growth', quarterly.sales);
    fill(/profit growth/i, 'Compounded Profit Growth', quarterly.profit);
  }
  return out;
}

function rigFromTable(t: ScreenerTable | null): Map<string, ScreenerRow> {
  const map = new Map<string, ScreenerRow>();
  if (!t) return map;
  for (const r of t.rows) map.set(r.key, r);
  return map;
}

const SALES_KEYS = ['sales', 'revenue', 'net sales', 'interest earned'];
const OP_KEYS = ['operating profit'];
const OPM_KEYS = ['opm'];
const NP_KEYS = ['net profit'];
const NPM_KEYS = ['npm'];
const EPS_KEYS = ['eps'];
const EQ_KEYS = ['equity capital'];
const RES_KEYS = ['reserves'];
const BOR_KEYS = ['borrowings', 'borrowing', 'total debt'];
const NW_KEYS = ['net worth'];
const TA_KEYS = ['total assets'];
const CA_KEYS = ['current assets'];
const CL_KEYS = ['current liabilities'];
const INT_KEYS = ['interest'];
const ROE_KEYS = ['roe'];
const ROCE_KEYS = ['roce'];
const ROA_KEYS = ['roa'];
const DE_KEYS = ['debt to equity'];
const CR_KEYS = ['current ratio'];
const QR_KEYS = ['quick ratio'];
const IC_KEYS = ['interest coverage'];
const DD_KEYS = ['debtor days'];
const ID_KEYS = ['inventory days'];
const WC_KEYS = ['working capital days'];
const PEG_KEYS = ['peg', 'peg ratio'];

function atRow(map: Map<string, ScreenerRow>, aliases: string[], i: number): number | null {
  for (const a of aliases) {
    const row = map.get(normRatioKey(a));
    if (!row) continue;
    if (i >= 0 && i < row.values.length && row.values[i] != null) return row.values[i];
  }
  return null;
}

function latestRow(map: Map<string, ScreenerRow>, aliases: string[], preferIdx?: number): number | null {
  if (preferIdx != null && preferIdx >= 0) {
    const v = atRow(map, aliases, preferIdx);
    if (v != null) return v;
  }
  for (const a of aliases) {
    const row = map.get(normRatioKey(a));
    if (!row) continue;
    for (let i = row.values.length - 1; i >= 0; i -= 1) if (row.values[i] != null) return row.values[i];
  }
  return null;
}

function lastPopulatedIndex(years: string[], maps: Map<string, ScreenerRow>[]): number {
  const n = years.length;
  if (!n) return -1;
  const fiscal = years
    .map((y, i) => ({ y, i }))
    .filter(({ y }) => /^\d{4}-\d{2}-\d{2}$/.test(y));
  const order = fiscal.length ? fiscal : years.map((y, i) => ({ y, i }));
  for (let k = order.length - 1; k >= 0; k -= 1) {
    const i = order[k].i;
    const has = maps.some((m) => {
      for (const r of m.values()) if (r.values[i] != null) return true;
      return false;
    });
    if (has) return i;
  }
  return order[order.length - 1]?.i ?? n - 1;
}

function deriveScreener(
  pl: ScreenerTable | null,
  bs: ScreenerTable | null,
  ratios: ScreenerTable | null,
  strip: ScreenerSnapshot,
): ScreenerDerived | null {
  const plMap = rigFromTable(pl);
  const bsMap = rigFromTable(bs);
  const rtMap = rigFromTable(ratios);
  const years = pl?.years ?? bs?.years ?? ratios?.years ?? [];
  const n = years.length;
  if (!n) return null;

  const byYear: ScreenerYearMetrics[] = [];
  for (let i = 0; i < n; i += 1) {
    const sales = atRow(plMap, SALES_KEYS, i);
    const opProfit = atRow(plMap, OP_KEYS, i);
    const opmRow = atRow(plMap, OPM_KEYS, i);
    const netProfit = atRow(plMap, NP_KEYS, i);
    const npmRow = atRow(plMap, NPM_KEYS, i);
    const eps = atRow(plMap, EPS_KEYS, i);
    const eqCap = atRow(bsMap, EQ_KEYS, i);
    const reserves = atRow(bsMap, RES_KEYS, i);
    const borrowings = atRow(bsMap, BOR_KEYS, i);
    const totalAssets = atRow(bsMap, TA_KEYS, i);
    const netWorth =
      eqCap != null && reserves != null ? eqCap + reserves : atRow(bsMap, NW_KEYS, i);
    const totalDebt = borrowings;
    const tableRoe = atRow(rtMap, ROE_KEYS, i);
    const tableRoce = atRow(rtMap, ROCE_KEYS, i);
    const tableRoa = atRow(rtMap, ROA_KEYS, i);
    const roe =
      tableRoe ??
      (netProfit != null && netWorth != null && netWorth !== 0 ? (netProfit / netWorth) * 100 : null);
    const roce =
      tableRoce ??
      (opProfit != null && netWorth != null && totalDebt != null && netWorth + totalDebt !== 0
        ? (opProfit / (netWorth + totalDebt)) * 100
        : null);
    const roa =
      tableRoa ??
      (netProfit != null && totalAssets != null && totalAssets !== 0 ? (netProfit / totalAssets) * 100 : null);
    const netMargin =
      npmRow ?? (netProfit != null && sales != null && sales !== 0 ? (netProfit / sales) * 100 : null);
    const operatingMargin =
      opmRow ?? (opProfit != null && sales != null && sales !== 0 ? (opProfit / sales) * 100 : null);
    byYear.push({
      year: years[i],
      sales,
      netProfit,
      netWorth,
      totalDebt,
      totalAssets,
      roe,
      roce,
      roa,
      netMargin,
      operatingMargin,
      eps,
    });
  }

  const li = lastPopulatedIndex(years, [plMap, bsMap, rtMap]);
  const l = li >= 0 ? byYear[li] : byYear[byYear.length - 1];
  const prevFiscal = (() => {
    if (li <= 0) return undefined;
    const y = years[li];
    if (!/^\d{4}-\d{2}-\d{2}$/.test(y)) return byYear[li - 1];
    const prevKey = `${Number(y.slice(0, 4)) - 1}${y.slice(4)}`;
    const pi = years.indexOf(prevKey);
    return pi >= 0 ? byYear[pi] : byYear[li - 1];
  })();
  const g = (cur: number | null, prv: number | null): number | null => {
    if (cur == null || prv == null || prv === 0) return null;
    // Growth off a negative base (loss-narrowing / turnaround swings) is a
    // one-off, not a sustainable rate — return null so PEG / fair value can
    // never run on it (C1). prv > 0 here, so no abs() needed.
    if (prv < 0) return null;
    const growth = ((cur - prv) / prv) * 100;
    return Number.isFinite(growth) ? growth : null;
  };

  const rnd = (v: number | null, d = 1): number | null =>
    v == null || !Number.isFinite(v) ? null : Math.round(v * 10 ** d) / 10 ** d;

  const tableRoe = latestRow(rtMap, ROE_KEYS, li);
  const tableRoce = latestRow(rtMap, ROCE_KEYS, li);
  const tableRoa = latestRow(rtMap, ROA_KEYS, li);

  const ca = atRow(bsMap, CA_KEYS, li);
  const cl = atRow(bsMap, CL_KEYS, li);
  const op = atRow(plMap, OP_KEYS, li);
  const intr = atRow(plMap, INT_KEYS, li);

  return {
    latestYear: l?.year ?? years[li] ?? null,
    // Prefer Screener's published ratio / top-strip (TTM) over a reconstructed formula.
    roe: rnd(tableRoe ?? strip.roe ?? l?.roe ?? null),
    roce: rnd(tableRoce ?? strip.roce ?? l?.roce ?? null),
    roa: rnd(tableRoa ?? l?.roa ?? null),
    netMargin: rnd(l?.netMargin ?? null),
    operatingMargin: rnd(l?.operatingMargin ?? null),
    revenueGrowth: rnd(g(l?.sales ?? null, prevFiscal?.sales ?? null)),
    earningsGrowth: rnd(g(l?.netProfit ?? null, prevFiscal?.netProfit ?? null)),
    debtToEquity: rnd(
      latestRow(rtMap, DE_KEYS, li) ??
        (l?.netWorth != null && l.netWorth !== 0 && l.totalDebt != null ? l.totalDebt / l.netWorth : null),
      2,
    ),
    currentRatio: rnd(
      latestRow(rtMap, CR_KEYS, li) ?? (ca != null && cl != null && cl !== 0 ? ca / cl : null),
      2,
    ),
    quickRatio: rnd(latestRow(rtMap, QR_KEYS, li), 2),
    interestCoverage: rnd(
      latestRow(rtMap, IC_KEYS, li) ?? (op != null && intr != null && intr !== 0 ? op / intr : null),
      2,
    ),
    eps: rnd(atRow(plMap, EPS_KEYS, li), 2),
    sales: l?.sales ?? null,
    netProfit: l?.netProfit ?? null,
    netWorth: l?.netWorth ?? null,
    totalDebt: l?.totalDebt ?? null,
    debtorDays: rnd(latestRow(rtMap, DD_KEYS, li), 0),
    inventoryDays: rnd(latestRow(rtMap, ID_KEYS, li), 0),
    workingCapitalDays: rnd(latestRow(rtMap, WC_KEYS, li), 0),
    peg: rnd(
      latestRow(rtMap, PEG_KEYS, li) ??
        strip.peg ??
        pegFromPeAndGrowth(strip.pe, g(l?.netProfit ?? null, prevFiscal?.netProfit ?? null)),
      2,
    ),
    byYear,
  };
}

export function classifyScreenerPage(html: string): ConsolidationView | null {
  if (/data-consolidated="true"/.test(html) || /Consolidated Figures/i.test(html)) return 'consolidated';
  if (/data-consolidated="false"/.test(html) || /Standalone Figures/i.test(html)) return 'standalone';
  return null;
}

export function parseScreenerViewFromHtml(html: string, kind: ConsolidationView): ScreenerView {
  const snapshot = parseScreenerStrip(html);
  const ratios = parseScreenerTable(html, 'ratios');
  const pl = parseScreenerTable(html, 'profit-loss');
  const bs = parseScreenerTable(html, 'balance-sheet');
  const cf = parseScreenerTable(html, 'cash-flow');
  const quarters = parseScreenerTable(html, 'quarters');
  const ranges = parseRanges(html);
  const derived = deriveScreener(pl, bs, ratios, snapshot);
  if (derived) {
    const salesTtm = ranges.find((r) => /sales growth/i.test(r.label))?.ttm ?? null;
    const profitTtm = ranges.find((r) => /profit growth/i.test(r.label))?.ttm ?? null;
    if (derived.revenueGrowth == null && salesTtm != null) derived.revenueGrowth = salesTtm;
    if (derived.earningsGrowth == null && profitTtm != null) derived.earningsGrowth = profitTtm;
  }
  return { kind, exists: true, snapshot, pl, bs, cf, quarters, ratios, ranges, derived };
}

function parseScreenerView(html: string, kind: ConsolidationView): ScreenerView {
  return parseScreenerViewFromHtml(html, kind);
}

async function screenerViewFetch(url: string, timeoutMs = 15_000): Promise<string | null> {
  try {
    const res = await fetch(url, {
      headers: { 'User-Agent': SCREENER_UA, Accept: 'text/html,application/xhtml+xml' },
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!res.ok) return null;
    return await res.text();
  } catch {
    return null;
  }
}

export function sectorKindOf(sector: string | null, industry: string | null): SectorKind {
  const s = `${sector ?? ''} ${industry ?? ''}`.toLowerCase();
  if (/\binsurance\b/.test(s)) return 'insurance';
  if (/\bbank(?:s|ing)?\b/.test(s)) return 'bank';
  if (/\bnbfc(?:s)?\b/.test(s) || /housing finance/.test(s) || /non.?banking/.test(s)) return 'nbfc';
  if (/asset management|mutual fund|\bamc\b/.test(s)) return 'amc';
  if (/real estate|realty|construction|developer/.test(s)) return 'realty';
  return 'generic';
}

/** Sector kind for a Metrics object — industry AND company name feed the same
 *  classifier the Screener ingest uses (brand names like "HDFC Bank" count). */
export function metricsSectorKind(m: Pick<Metrics, 'sector' | 'industry' | 'name'>): SectorKind {
  return sectorKindOf(m.sector, `${m.industry ?? ''} ${m.name ?? ''}`);
}

function bankFromScreenerRows(view: ScreenerView | undefined): ScreenerBankRatios | null {
  if (!view?.ratios) return null;
  const map = rigFromTable(view.ratios);
  const pick = (keys: string[]) => latestRow(map, keys);
  const grossNpa = pick(['gross npa', 'gross npa percent']);
  const netNpa = pick(['net npa', 'net npa percent']);
  if (grossNpa == null && netNpa == null) return null;
  return {
    grossNpa,
    netNpa,
    roa: pick(['roa']),
    npm: pick(['npm']),
    source: 'screener',
  };
}

/** Full Screener fundamentals - consolidated (`/consolidated/`) + standalone (bare `/company/SYM/`).
 *  Fetches sequentially and retries once; also tries Screener's renamed-ticker
 *  alias so renamed NSE symbols (TATAMOTORS, HEG, ...) still get both views. */
export async function fetchScreenerFundamentals(
  symbol: string,
  timeoutMs = 15_000,
  consolidatedOnly = false,
): Promise<ScreenerFundamentals | null> {
  const views: Partial<Record<ConsolidationView, ScreenerView>> = {};
  const ingest = (html: string | null, hint: ConsolidationView) => {
    if (!html) return;
    const kind = classifyScreenerPage(html) ?? hint;
    if (views[kind]) return;
    views[kind] = parseScreenerView(html, kind);
  };
  let sourceHtml = '';

  for (const candidate of screenerSymbolCandidates(symbol)) {
    const page = `https://www.screener.in/company/${encodeURIComponent(candidate)}/`;
    let consH: string | null = null;
    let bareH: string | null = null;
    if (consolidatedOnly) {
      // Gap-fill runs touch hundreds of names; one request per symbol keeps
      // Screener's rate limit happy. Fall back to the bare page unless the
      // consolidated response has a statement section.
      consH = await screenerViewFetch(`${page}consolidated/`, timeoutMs);
      bareH = consH && /id="profit-loss"/i.test(consH) ? null : await screenerViewFetch(page, timeoutMs);
    } else {
      // Sequential + short pause + one retry: parallel requests often hit
      // Screener's rate limit, leaving standalone null and publishing a
      // consolidated-only stock.
      if (!views.consolidated) consH = await screenerViewFetch(`${page}consolidated/`, timeoutMs);
      if (!consH && !views.consolidated) {
        await new Promise((resolve) => setTimeout(resolve, 450));
        consH = await screenerViewFetch(`${page}consolidated/`, timeoutMs);
      }
      if (consH) await new Promise((resolve) => setTimeout(resolve, 120));
      if (!views.standalone) bareH = await screenerViewFetch(page, timeoutMs);
      if (!bareH && !views.standalone) {
        await new Promise((resolve) => setTimeout(resolve, 450));
        bareH = await screenerViewFetch(page, timeoutMs);
      }
    }
    ingest(consH, 'consolidated');
    ingest(bareH, 'standalone');
    sourceHtml = sourceHtml || consH || bareH || '';
    if (views.consolidated && views.standalone) break;
  }
  if (!views.consolidated && !views.standalone) return null;

  const src = sourceHtml;
  const sector = decodeLabel(src.match(/title="Sector">([^<]+)<\/a>/)?.[1]?.trim() ?? '') || null;
  const industry = decodeLabel(src.match(/title="Industry">([^<]+)<\/a>/)?.[1]?.trim() ?? '') || null;
  const broad =
    decodeLabel(
      src.match(/title="Broad Sector">([^<]+)<\/a>/)?.[1]?.trim() ??
        src.match(/title="Broad Industry">([^<]+)<\/a>/)?.[1]?.trim() ??
        '',
    ) || null;
  const brand =
    decodeLabel(
      src.match(/<span class="min-width-0 overflow-wrap-anywhere">([\s\S]*?)<\/span>/)?.[1] ?? '',
    ) || null;
  const kind = sectorKindOf([broad, sector, industry, brand].filter(Boolean).join(' '), null);
  const policy = sectorBasisPolicy(broad ?? sector, industry, kind);
  const available = (['consolidated', 'standalone'] as ConsolidationView[]).filter((view) => views[view]);
  const defaultView: ConsolidationView = resolveBasisView(available, policy).selected;

  return {
    symbol,
    name: brand ?? null,
    broadSector: broad,
    sector,
    industry,
    sectorKind: kind,
    defaultView,
    views,
    bank: kind === 'bank' || kind === 'nbfc' ? bankFromScreenerRows(views[defaultView]) : null,
    finology: null,
  };
}

const FINOLOGY_UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36';

function finoStripLabel(html: string): string {
  return deEnt(
    html
      .replace(/<span class=['"]infolink[\s\S]*?<\/span>/gi, '')
      .replace(/<small>[\s\S]*?<\/small>/gi, ' ')
      .replace(/<[^>]+>/g, ' '),
  )
    .replace(/\s+/g, ' ')
    .trim();
}

function finoCard(label: string, value: number | null, y1: number | null = null, y3: number | null = null, y5: number | null = null): SectorRatioCard {
  return { key: normRatioKey(label), label, value, unit: unitFromLabel(label), y1, y3, y5 };
}

function parseFinologyEssentials(html: string): SectorRatioCard[] {
  const start = html.indexOf('id="mainContent_updAddRatios"');
  if (start < 0) return [];
  const end = html.indexOf('class="noteremarks"', start);
  const seg = html.slice(start, end > 0 ? end : start + 25000);
  const out: SectorRatioCard[] = [];
  for (const m of seg.matchAll(/<div class="col-6 col-md-4 compess">([\s\S]*?)<\/div>/g)) {
    const block = m[1];
    const small = block.match(/<small>([\s\S]*?)<\/small>/);
    if (!small) continue;
    const label = finoStripLabel(small[1]);
    if (!label || /add your ratio/i.test(label)) continue;
    const p = block.match(/<p>([\s\S]*?)<\/p>/);
    out.push(finoCard(label, p ? scrNum(p[1]) : null));
  }
  return out;
}

function parseFinologyRatioCards(html: string): SectorRatioCard[] {
  const start = html.indexOf('id="ratios"');
  if (start < 0) return [];
  const ends = ['id="mainContent_ShareHolding"', 'id="mainContent_ProsAndCons"']
    .map((n) => html.indexOf(n, start))
    .filter((i) => i > start);
  const seg = html.slice(start, ends.length ? Math.min(...ends) : start + 80000);
  const out: SectorRatioCard[] = [];
  for (const m of seg.matchAll(/<h4[^>]*>([\s\S]*?)<\/h4>/g)) {
    const label = finoStripLabel(m[1]);
    if (!label || label.length > 80) continue;
    const after = m.index + m[0].length;
    const nextH4 = seg.indexOf('<h4', after);
    const body = seg.slice(after, nextH4 > after ? nextH4 : after + 1800);
    const periods: { y1: number | null; y3: number | null; y5: number | null } = { y1: null, y3: null, y5: null };
    for (const p of body.matchAll(/<span class="duration">([^<]+)<\/span>\s*<span class="durationvalue">([^<]+)<\/span>/g)) {
      const dur = p[1].trim().toLowerCase();
      const val = scrNum(p[2]);
      if (dur.startsWith('1')) periods.y1 = val;
      else if (dur.startsWith('3')) periods.y3 = val;
      else if (dur.startsWith('5')) periods.y5 = val;
    }
    let value: number | null = periods.y1;
    if (value == null) {
      const h2 = body.match(/<(?:span class="h2"|h2)[^>]*>([\s\S]*?)<\/(?:span|h2)>/i);
      if (h2 && !/\bNA\b/i.test(finoStripLabel(h2[1]))) value = scrNum(h2[1]);
    }
    out.push(finoCard(label, value, periods.y1, periods.y3, periods.y5));
  }
  return out;
}

function parseFinologyBankTable(html: string): ScreenerBankRatios | null {
  const anchor = html.indexOf('Gross NPA');
  if (anchor < 0) return null;
  const tableStart = html.lastIndexOf('<table', anchor);
  const tableEnd = html.indexOf('</table>', anchor);
  if (tableStart < 0 || tableEnd < 0) return null;
  const seg = html.slice(tableStart, tableEnd);
  const out: ScreenerBankRatios = { grossNpa: null, netNpa: null, roa: null, npm: null, source: 'finology' };
  for (const rm of seg.matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/g)) {
    const row = rm[1];
    const th = row.match(/<th scope="row">([\s\S]*?)<\/th>/);
    if (!th) continue;
    const label = deEnt(th[1].replace(/<[^>]+>/g, '')).replace(/\s+/g, ' ').trim().toLowerCase();
    const cells = [...row.matchAll(/<td[^>]*>([\s\S]*?)<\/td>/g)].map((c) => c[1]);
    let value: number | null = null;
    for (let i = cells.length - 1; i >= 0; i -= 1) {
      const v = scrNum(cells[i]);
      if (v != null) {
        value = v;
        break;
      }
    }
    if (label === 'gross npa %' || label === 'gross npa') out.grossNpa = value;
    else if (label === 'net npa %' || label === 'net npa') out.netNpa = value;
    else if (label === 'return on assets %' || label === 'roa %') out.roa = value;
    else if (label === 'npm %' || label === 'npm') out.npm = value;
  }
  return out.grossNpa == null && out.netNpa == null ? null : out;
}

function finoFind(cards: SectorRatioCard[], aliases: string[]): number | null {
  const keys = aliases.map(normRatioKey);
  for (const c of cards) {
    if (c.value == null) continue;
    if (keys.includes(c.key)) return c.value;
  }
  for (const k of keys) {
    const hit = cards.find(
      (c) => c.value != null && (c.key.startsWith(`${k} `) || c.key.endsWith(` ${k}`)),
    );
    if (hit) return hit.value;
  }
  return null;
}

function fillRatioGapsFromEssentials(ratios: SectorRatioCard[], essentials: SectorRatioCard[]): void {
  for (const r of ratios) {
    if (r.value != null) continue;
    const hit = finoFind(essentials, [r.label, r.key, r.label.replace(/%/g, '')]);
    if (hit != null) r.value = hit;
  }
}

/** Parse ticker.finology.in company HTML — essentials + sector ratio cards + bank NPA table. */
export function parseFinologyHtml(html: string): FinologySnapshot {
  const essentials = parseFinologyEssentials(html);
  const ratios = parseFinologyRatioCards(html);
  fillRatioGapsFromEssentials(ratios, essentials);
  const bank = parseFinologyBankTable(html);
  const peg = finoFind(ratios, ['peg', 'peg ratio']) ?? finoFind(essentials, ['peg', 'peg ratio']);
  return { peg, essentials, ratios, bank };
}

const FINOLOGY_SCRIP: Record<string, string> = {
  'ARE&M': 'SCRIP-100008',
  'GMRP&UI': 'SCRIP-305653',
  'GVT&D': 'SCRIP-122275',
  'IL&FSENGG': 'SCRIP-132907',
  'IL&FSTRANS': 'SCRIP-210277',
  'J&KBANK': 'SCRIP-132209',
  'M&M': 'SCRIP-100520',
  'M&MFIN': 'SCRIP-132720',
  'S&SPOWER': 'SCRIP-117273',
  'SURANAT&P': 'SCRIP-117530',
};
function finologySlug(symbol: string): string {
  const key = symbol.trim().toUpperCase();
  return FINOLOGY_SCRIP[key] ?? encodeURIComponent(key);
}

function finologyUsable(snap: FinologySnapshot | null): boolean {
  if (!snap) return false;
  const usableCard = (card: SectorRatioCard): boolean =>
    (card.value != null && card.value !== 0) || [card.y1, card.y3, card.y5].some((v) => v != null && v !== 0);
  const marketCap = snap.essentials.find((c) => c.key === 'market cap')?.value;
  if (marketCap == null || marketCap <= 0) return false;
  const core = ['sales growth', 'profit growth', 'roe', 'roce']
    .map((key) => snap.ratios.find((c) => c.key === key)?.value ?? snap.essentials.find((c) => c.key === key)?.value)
    .filter((v): v is number => v != null && Number.isFinite(v));
  if (core.length >= 2 && new Set(core.map((v) => v.toFixed(2))).size === 1 && core.every((v) => v > 0)) {
    return false;
  }
  return snap.ratios.some(usableCard) || snap.essentials.some(usableCard);
}

async function fetchFinologyHtml(symbol: string, consolidated: boolean): Promise<string | null> {
  try {
    const page = `https://ticker.finology.in/company/${finologySlug(symbol)}${consolidated ? '?mode=C' : ''}`;
    const res = await fetch(page, {
      headers: { 'User-Agent': FINOLOGY_UA, Accept: 'text/html,application/xhtml+xml' },
      signal: AbortSignal.timeout(15_000),
    });
    if (!res.ok) return null;
    return await res.text();
  } catch {
    return null;
  }
}

/** Finology numbers follow the requested statement view first. A missing /
 *  empty page falls back to the other view, but the returned snapshot is
 *  always labelled with the view it actually came from so callers can refuse
 *  to mix a consolidated Finology card into a standalone model. */
export async function fetchFinologySnapshot(
  symbol: string,
  preferredView: ConsolidationView = 'consolidated',
): Promise<FinologySnapshot | null> {
  const order: ConsolidationView[] =
    preferredView === 'standalone' ? ['standalone', 'consolidated'] : ['consolidated', 'standalone'];
  for (const view of order) {
    const html = await fetchFinologyHtml(symbol, view === 'consolidated');
    const parsed = html ? { ...parseFinologyHtml(html), view } : null;
    if (finologyUsable(parsed)) return parsed;
    if (view === order[order.length - 1]) return parsed ?? null;
  }
  return null;
}

/** Pull quarterly Gross NPA / Net NPA / ROA / NPM for a bank from Finology. */
export async function fetchFinologyBankRatios(
  symbol: string,
  preferredView: ConsolidationView = 'standalone',
): Promise<ScreenerBankRatios | null> {
  const snap = await fetchFinologySnapshot(symbol, preferredView);
  return snap?.bank ?? null;
}

/** Best-effort full fundamentals (Screener + Finology sector ratios). */
export async function fetchRealFundamentals(symbol: string): Promise<ScreenerFundamentals | null> {
  const sf = await fetchScreenerFundamentals(symbol);
  if (!sf) return null;
  const fino = await fetchFinologySnapshot(symbol, sf.defaultView);
  if (fino && fino.view === sf.defaultView) {
    sf.finology = fino;
    if (fino.bank && (sf.sectorKind === 'bank' || sf.sectorKind === 'nbfc')) {
      sf.bank = fino.bank;
    }
  }
  return sf;
}

/** Canonical trailing growth from Screener's ranges table. The UI labels this
 *  row "TTM", so the model must use the same number; the annual derived YoY is
 *  only a fallback when Screener does not publish a TTM row. */
export function viewGrowth(view: ScreenerView | null | undefined): {
  revenueGrowth: number | null;
  earningsGrowth: number | null;
} {
  if (!view) return { revenueGrowth: null, earningsGrowth: null };
  const ttm = (pattern: RegExp): number | null => {
    const hit = (view.ranges ?? []).find((range) => pattern.test(range.label));
    const value = hit?.ttm;
    return typeof value === 'number' && Number.isFinite(value) ? value : null;
  };
  return {
    revenueGrowth: ttm(/sales growth/i) ?? view.derived?.revenueGrowth ?? null,
    earningsGrowth: ttm(/profit growth/i) ?? view.derived?.earningsGrowth ?? null,
  };
}

/** Build the Metrics blob for ONE statement view. Basis-independent market
 *  fields (price, beta, 52-week range, holdings, targets) come from the base
 *  metrics; every company fundamental is replaced by the selected view so a
 *  standalone model can never borrow a consolidated ratio (or vice versa). */
export function metricsFromScreenerView(base: Metrics, view: ScreenerView | null | undefined): Metrics {
  if (!view) return { ...base };
  const s = view.snapshot;
  const d = view.derived;
  const price = base.price > 0 ? base.price : (s.price ?? 0);
  const growth = viewGrowth(view);
  const eps = d?.eps ?? null;
  const bookValue = s.bookValue ?? null;
  const pe = s.pe ?? (price > 0 && eps != null && eps > 0 ? Math.round((price / eps) * 100) / 100 : null);
  const pb =
    s.pb ??
    (price > 0 && bookValue != null && bookValue > 0
      ? Math.round((price / bookValue) * 100) / 100
      : null);
  const ttmRow = d?.byYear?.find((row) => row.year === 'TTM');
  const ttmSales = ttmRow?.sales ?? d?.sales ?? null;
  const marketCapCr = base.marketCap != null ? base.marketCap / 1e7 : null;
  const ps =
    marketCapCr != null && ttmSales != null && ttmSales > 0
      ? Math.round((marketCapCr / ttmSales) * 100) / 100
      : null;
  const growthRate = growth.earningsGrowth ?? growth.revenueGrowth ?? null;
  return {
    ...base,
    price,
    pe,
    pb,
    ps,
    peg: pegFromPeAndGrowth(pe, growthRate) ?? d?.peg ?? s.peg ?? null,
    roe: s.roe ?? d?.roe ?? null,
    roce: s.roce ?? d?.roce ?? null,
    roa: d?.roa ?? null,
    netMargin: d?.netMargin ?? null,
    operatingMargin: d?.operatingMargin ?? null,
    revenueGrowth: growth.revenueGrowth,
    earningsGrowth: growth.earningsGrowth,
    growth: growthRate,
    debtToEquity: d?.debtToEquity ?? null,
    currentRatio: d?.currentRatio ?? null,
    quickRatio: d?.quickRatio ?? null,
    dividendYield: s.dividendYield ?? null,
    eps,
    bookValue,
    fiftyTwoWeekHigh: s.high ?? base.fiftyTwoWeekHigh,
    fiftyTwoWeekLow: s.low ?? base.fiftyTwoWeekLow,
    marketCap: base.marketCap ?? (s.marketCap != null ? s.marketCap * 1e7 : null),
  };
}

/** Fill legacy Metrics with Screener values for the default view. */
export function applyScreener(m: Metrics, sf: ScreenerFundamentals | null): void {
  if (!sf) return;
  const v = sf.views[sf.defaultView];
  if (!v) return;
  const s = v.snapshot;
  if (sf.name && (!m.name || m.name === m.symbol)) m.name = sf.name;
  if (sf.broadSector) m.sector = sf.broadSector;
  if (sf.sector) m.industry = sf.industry ?? sf.sector;
  if (m.price == null || m.price <= 0) m.price = s.price ?? m.price;
  if ((m.marketCap == null || m.marketCap <= 0) && s.marketCap != null) m.marketCap = s.marketCap * 1e7;
  Object.assign(m, metricsFromScreenerView(m, v));

  const fino = sf.finology;
  // Finology is a gap filler only, and only when its statement view matches
  // the selected view. A consolidated Finology card must never fill a
  // standalone model (banks/NBFCs/AMCs) or vice versa.
  if (fino && fino.view === sf.defaultView) {
    const pool = [...fino.essentials, ...fino.ratios];
    const preferFino = (current: number | null, next: number | null): number | null =>
      current != null && current !== 0 ? current : next != null && next !== 0 ? next : current;
    const pick = (aliases: string[]): number | null => finoFind(pool, aliases);
    m.roe = preferFino(m.roe, pick(['roe', 'roe%']));
    m.roce = preferFino(m.roce, pick(['roce', 'roce%']));
    m.roa = preferFino(m.roa, pick(['roa', 'roa%']));
    const fBv = pick(['book value ttm', 'book value']);
    const fPb = pick(['p b']);
    const fPe = pick(['p e', 'p/e', 'pe', 'stock p e']);
    const fDiv = pick(['div yield', 'dividend yield']);
    const fEps = pick(['eps ttm', 'eps']);
    const fSalesGrowth = pick(['sales growth', 'revenue growth']);
    const fProfitGrowth = pick(['profit growth', 'earnings growth']);
    if (fBv != null && fBv !== 0) {
      m.bookValue = preferFino(m.bookValue, fBv);
      if (m.pb == null || m.pb === 0) {
        if (fPb != null && fPb > 0) m.pb = fPb;
        else if ((m.price ?? 0) > 0) m.pb = Math.round((m.price / fBv) * 100) / 100;
      }
    }
    if (fPe != null && fPe !== 0) m.pe = preferFino(m.pe, fPe);
    if (fPb != null && fPb > 0) m.pb = preferFino(m.pb, fPb);
    if (fDiv != null) m.dividendYield = preferFino(m.dividendYield, fDiv);
    if (fEps != null) m.eps = preferFino(m.eps, fEps);
    if (fSalesGrowth != null) m.revenueGrowth = preferFino(m.revenueGrowth, fSalesGrowth);
    if (fProfitGrowth != null) m.earningsGrowth = preferFino(m.earningsGrowth, fProfitGrowth);
    m.debtToEquity = preferFino(m.debtToEquity, pick(['debt equity', 'debt to equity']));
    m.netMargin = preferFino(m.netMargin, pick(['pat margin', 'npm', 'net margin']));
  }

  m.growth = m.earningsGrowth ?? m.revenueGrowth ?? m.growth;
  // PEG must agree with the DISPLAYED pe and growth: recompute whenever both
  // are positive (overrides stale/Screener pegs that used other inputs).
  // When growth is missing, a Screener/Finology peg is better than nothing.
  const strict = pegFromPeAndGrowth(m.pe, m.growth);
  m.peg = strict ?? m.peg ?? (fino?.view === sf.defaultView ? fino.peg : null) ?? null;
  // Bank P&L has no meaningful operating/gross margin (interest is both raw
  // material and product) - Yahoo's versions are artifacts like -887%.
  if (sf.sectorKind === 'bank') {
    m.operatingMargin = null;
    m.grossMargin = null;
  }
}

// ---- Screens -------------------------------------------------------------

export function buffettScreen(m: Metrics): Screen {
  const flags: string[] = [];
  let score = 40;
  const roe = m.roe;
  if (roe == null) flags.push('ROE data missing');
  else if (roe >= 20) { score += 20; flags.push(`ROE ${roe.toFixed(1)}% — exceptional`) }
  else if (roe >= 15) { score += 15; flags.push(`ROE ${roe.toFixed(1)}% — strong`) }
  else if (roe >= 10) { score += 8; flags.push(`ROE ${roe.toFixed(1)}% — adequate`) }
  else if (roe < 10) { score -= 12; flags.push(`ROE ${roe.toFixed(1)}% — weak`) }

  const margin = m.netMargin;
  if (margin == null) flags.push('margin data missing');
  else {
    if (margin >= 15) { score += 15; flags.push(`Net margin ${margin.toFixed(1)}% — pricing power / moat`) }
    else if (margin >= 10) { score += 10 }
    else if (margin >= 5) { score += 5 }
    else { score -= 8; flags.push(`Net margin ${margin.toFixed(1)}% — thin`) }
  }

  // Lenders (banks/NBFCs): deposits and wholesale borrowings ARE their raw
  // material, so D/E bands are meaningless (HDFCBANK at D/E 7.5 is normal) —
  // score asset returns (ROA) instead; NPA quality lives in ScreenerBankRatios.
  const isLender = ['bank', 'nbfc'].includes(metricsSectorKind(m));
  const de = m.debtToEquity;
  if (isLender) {
    const roa = m.roa;
    if (roa == null) flags.push('Leverage band skipped for lenders — ROA data missing');
    else if (roa >= 1.2) { score += 15; flags.push(`ROA ${roa.toFixed(1)}% — strong asset returns for a lender`) }
    else if (roa >= 0.8) { score += 10; flags.push(`ROA ${roa.toFixed(1)}% — adequate for a lender`) }
    else if (roa >= 0.5) { score += 4; flags.push(`ROA ${roa.toFixed(1)}% — thin for a lender`) }
    else { score -= 8; flags.push(`ROA ${roa.toFixed(1)}% — weak asset returns`) }
  } else if (de == null) flags.push('debt data missing');
  else {
    if (de <= 0.5) { score += 15; flags.push(`D/E ${de.toFixed(2)} — low leverage`) }
    else if (de <= 1) { score += 10 }
    else if (de <= 2) { score += 4 }
    else { score -= 8; flags.push(`D/E ${de.toFixed(2)} — high leverage`) }
  }

  if ((m.revenueGrowth ?? 0) > 0) score += 5;
  if ((m.earningsGrowth ?? 0) > 0) score += 5;
  if ((m.dividendYield ?? 0) > 0) flags.push(`Pays dividend (${m.dividendYield!.toFixed(2)}%)`);

  score = Math.max(0, Math.min(100, Math.round(score)));
  const thesis =
    score >= 72
      ? 'Classic Buffett compounder: high returns on equity, fat margins, low debt.'
      : score >= 48
        ? 'Decent quality — capable of compounding, but not the full Buffett checklist.'
        : 'Fails Buffett quality tests: weak returns, thin margins, or heavy leverage.';
  return { score, grade: gradeFor(score), thesis, flags };
}

export function lynchScreen(m: Metrics): Screen {
  const flags: string[] = [];
  const pe = m.pe;
  const growth = m.growth ?? 0;
  if (pe == null || pe <= 0) {
    return {
      score: 30,
      grade: 'C+',
      thesis: 'Not classifiable — loss-making or no earnings, a turnaround/asset play risk.',
      flags: ['Negative or no earnings'],
    };
  }
  const cls = (g: number): string => {
    if (m.netMargin != null && m.netMargin < 6 && ['Metals', 'Energy', 'Cement', 'Auto'].includes(m.sector ?? '')) return 'Cyclical';
    if (g < 5) return 'Slow grower';
    if (g < 12) return 'Stalwart';
    if (g < 20) return 'Fast grower';
    return 'Super-fast grower';
  };
  const classification = cls(growth);
  flags.push(`${classification}, growth ≈ ${growth.toFixed(1)}%`);
  const safeG = Math.max(growth, 1);
  const peg = pe / safeG;
  flags.push(peg <= 1 ? `PEG ${peg.toFixed(2)} — cheapest vs growth` : peg <= 2 ? `PEG ${peg.toFixed(2)} — fairly priced` : `PEG ${peg.toFixed(2)} — pricey vs growth`);

  let score = 90;
  if (peg <= 0.5) score = 92;
  else if (peg <= 1) score = 80;
  else if (peg <= 1.5) score = 64;
  else if (peg <= 2) score = 48;
  else score = 30;
  if (classification === 'Slow grower') score -= 6;
  score = Math.max(0, Math.min(100, Math.round(score)));

  const thesis =
    score >= 72
      ? `Lynch would like this: a ${classification.toLowerCase()} trading at PEG ${peg.toFixed(2)}.`
      : score >= 48
        ? `Fairly valued ${classification.toLowerCase()} — adequate but no bargain.`
        : `${capitalize(classification)} priced beyond its growth. Lynch waits for a better entry.`;
  return { score, grade: gradeFor(score), thesis, flags };
}

export function grahamScreen(m: Metrics, price: number): Screen {
  const flags: string[] = [];
  let score = 30;
  const eps = m.eps;
  const bv = m.bookValue;
  let grahamValue: number | null = null;
  if (eps != null && bv != null && eps > 0 && bv > 0) grahamValue = Math.sqrt(22.5 * eps * bv);

  if (m.pe != null && m.pe <= 15 && m.pe > 0) { score += 14; flags.push('P/E ≤ 15 (defensive)') }
  else if (m.pe != null && m.pe > 0) flags.push(`P/E ${m.pe.toFixed(1)} — above defensive ceiling`);
  if (m.pb != null && m.pb <= 1.5) { score += 14; flags.push('P/B ≤ 1.5 (defensive)') }
  else if (m.pb != null) flags.push(`P/B ${m.pb.toFixed(1)} — not bargain territory`);
  // Lenders (banks/NBFCs): current-ratio ≥ 2 and D/E ≤ 1 are structurally
  // impossible/meaningless tests — substitute an asset-quality proxy (ROA)
  // instead of silently failing them (C8).
  const isLender = ['bank', 'nbfc'].includes(metricsSectorKind(m));
  if (!isLender) {
    if (m.currentRatio != null && m.currentRatio >= 2) { score += 14; flags.push('Current ratio ≥ 2') }
    if (m.debtToEquity != null && m.debtToEquity <= 1) { score += 14; flags.push('Leverage within Graham limits') }
  } else if (m.roa != null && m.roa >= 1) {
    score += 14;
    flags.push('ROA ≥ 1% — asset-quality test standing in for leverage/current ratio');
  } else if (m.roa != null) {
    flags.push(`ROA ${m.roa.toFixed(1)}% — below the 1% asset-return bar for lenders`);
  } else {
    flags.push('Leverage / current-ratio tests skipped for lenders — ROA data missing');
  }
  if (grahamValue != null && price > 0) {
    // True margin of safety: (V − P) / V, not upside over price (C4).
    const mos = (grahamValue - price) / grahamValue;
    if (mos >= 0.15) { score += 14; flags.push(`~${Math.round(mos * 100)}% margin of safety vs Graham number`) }
    else if (mos >= 0) { score += 6; flags.push(`Near Graham value (₹${grahamValue.toFixed(0)})`) }
    else flags.push(`Above Graham number ₹${grahamValue.toFixed(0)}`);
  }

  score = Math.max(0, Math.min(100, Math.round(score)));
  const thesis =
    grahamValue != null
      ? score >= 72
        ? 'Graham defensive buy — cheap on earnings and assets with a margin of safety.'
        : score >= 48
          ? 'Approximately fairly valued on Graham metrics.'
          : 'Too expensive on Graham numbers; wait for a wider margin of safety.'
      : 'Insufficient book/EPS data to compute the Graham number.';
  return { score, grade: gradeFor(score), thesis, flags };
}

// ---- Verdict + opinion ---------------------------------------------------

export function computeVerdict(
  m: Metrics,
  price: number,
  symbol: string,
  name?: string | null,
): Verdict {
  const buffett = buffettScreen(m);
  const lynch = lynchScreen(m);
  const graham = grahamScreen(m, price);

  const parts: { s: number; w: number }[] = [
    { s: buffett.score, w: 0.45 },
    { s: lynch.score, w: 0.35 },
    { s: graham.score, w: 0.2 },
  ];
  const wsum = parts.reduce((a, p) => a + p.s * p.w, 0);
  const score = Math.round(wsum);
  const grade = gradeFor(score);
  const rating = score >= 72 ? 'Strong Buy' : score >= 58 ? 'Buy' : score >= 44 ? 'Hold' : score >= 32 ? 'Sell' : 'Strong Sell';

  // ---- Fair value ----------------------------------------------------------
  // Three independent estimators: [1] Street consensus target, [2] earnings
  // power with a PEG=1-style growth multiplier — growth FLOORED at 5% and CAPPED
  // at 25% so a one-off swing (loss-narrowing, cyclical spike) can never dominate
  // the band (C1), [3] Graham's defensive number. A single estimator is allowed
  // but the band is explicitly marked single-estimate (never silently averaged).
  const growthForValuation =
    m.growth != null && Number.isFinite(m.growth) ? Math.min(Math.max(m.growth, 5), 25) : null;
  const estimates = [
    m.targetMean != null && m.targetMean > 0 ? m.targetMean : null,
    m.eps != null && m.eps > 0 && growthForValuation != null ? m.eps * growthForValuation : null,
    m.eps != null && m.bookValue != null && m.eps > 0 && m.bookValue > 0 ? Math.sqrt(22.5 * m.eps * m.bookValue) : null,
  ].filter((v): v is number => v != null && Number.isFinite(v) && v > 0);

  const insufficient = estimates.length === 0;
  const singleEstimate = estimates.length === 1;
  const fairMidFull = insufficient ? null : estimates.reduce((a, b) => a + b, 0) / estimates.length;
  const fairLowFull = insufficient ? null : Math.min(...estimates);
  const fairHighFull = insufficient ? null : Math.max(...estimates);

  // True margin of safety: (V − P) / V (C4). Bounds: ≤ 100% always, unbounded
  // below when fair value collapses toward zero.
  const mosFull = fairMidFull != null && price > 0 ? (fairMidFull - price) / fairMidFull : 0;

  // ---- Sanity rails (C1) ---------------------------------------------------
  const negativeEquity = m.debtToEquity != null && m.debtToEquity < 0; // negative net worth
  const absurdMargin =
    (m.netMargin != null && Math.abs(m.netMargin) > 100) ||
    (m.operatingMargin != null && Math.abs(m.operatingMargin) > 100);
  const outOfBand = fairMidFull != null && Math.abs(mosFull) > 1; // |MoS| > 100%
  const suppress = insufficient || outOfBand;
  const railsFailed = negativeEquity || absurdMargin || outOfBand;
  const modelUnreliable = railsFailed || insufficient;

  // Reported values: no fabrication — fair value goes null when there is no
  // usable estimator or the band failed the rail (C5); a suppressed/absent MoS
  // reports 0 with modelUnreliable set, never an extreme number.
  const fairMid = suppress ? null : Math.round(fairMidFull! * 100) / 100;
  const fairLow = suppress ? null : Math.round(fairLowFull! * 100) / 100;
  const fairHigh = suppress ? null : Math.round(fairHighFull! * 100) / 100;
  const moS = suppress ? 0 : Math.round(mosFull * 100);

  const fairTxt =
    fairMid != null
      ? `Fair value ₹${Math.round(fairMid).toLocaleString('en-IN')} vs ₹${Math.round(price).toLocaleString('en-IN')} ` +
        `(${moS >= 0 ? '+' : ''}${moS}% margin of safety)${singleEstimate ? ' — single-estimate band, not a model range' : ''}.`
      : insufficient
        ? 'Fair value: insufficient data (no usable estimator — not estimated from price).'
        : 'Fair value: suppressed (margin of safety outside the ±100% sanity rail).';
  let summary =
    `${symbol}: ${rating.toLowerCase()} (${score}/100, ${grade}). ` +
    `${fairTxt} ` +
    `Buffett ${buffett.grade} · Lynch ${lynch.grade} · Graham ${graham.grade}.`;
  if (insufficient) summary += ' No usable estimator — stance withheld (insufficient data).';
  if (railsFailed) {
    summary += ' Model inputs failed sanity rails (negative net worth / absurd margin / out-of-range fair value) — valuation verdict suppressed.';
  }

  return {
    score,
    grade,
    rating,
    fairValueMid: fairMid,
    fairValueLow: fairLow,
    fairValueHigh: fairHigh,
    marginOfSafety: moS,
    targetMean: m.targetMean,
    analysts: m.analysts,
    summary: name ? `${name} — ${summary}` : summary,
    modelUnreliable,
  };
}

export function buildOpinion(
  m: Metrics,
  verdict: Verdict,
  screens: { buffett: Screen; lynch: Screen; graham: Screen },
  price: number,
): Opinion {
  const { score, marginOfSafety: mos, fairValueMid, rating } = verdict;
  const unreliable = verdict.modelUnreliable === true;
  const strong = score >= 72;
  const good = score >= 56;
  const bad = score < 44;
  // BUY needs BOTH value and quality: minimum score 50 and never on a
  // Sell/Strong-Sell rating (C6), never on unreliable inputs (C1).
  const buyQuality = score >= 50 && rating !== 'Sell' && rating !== 'Strong Sell';

  let stance: Opinion['stance'] = 'HOLD';
  if (buyQuality && !unreliable) {
    if (strong && mos >= -5) stance = 'BUY';
    else if (good && mos >= 8) stance = 'BUY';
    else if (mos >= 20) stance = 'BUY';
  }
  if (stance === 'HOLD') {
    // SELL must agree with quality too: a Buy/Strong-Buy rating on a rich
    // multiple is a HOLD, never a contradictory SELL headline (C6).
    if (bad && mos <= -8) stance = 'SELL';
    else if (mos <= -25 && score < 58) stance = 'SELL';
  }

  // Uncalibrated heuristic — a linear score blend presented as "% conviction",
  // NOT a probability (C15). Capped to neutral when inputs failed sanity rails.
  const rawConviction = Math.round(Math.max(5, Math.min(95, score * 0.6 + ((mos + 30) / 60) * 40)));
  const conviction = unreliable ? Math.min(rawConviction, 50) : rawConviction;

  const bits: string[] = [];
  bits.push(`Long-term stance: ${stance} (${conviction}% conviction, horizon 3-5 yrs).`);
  if (fairValueMid != null) {
    bits.push(`Blended valuation score ${score}/100 ("${rating}") with fair value ≈ ₹${Math.round(fairValueMid).toLocaleString('en-IN')} vs price ₹${Math.round(price).toLocaleString('en-IN')} — ${mos >= 0 ? '+' : ''}${mos}% margin of safety.`);
  } else {
    bits.push(`Blended valuation score ${score}/100 ("${rating}") — fair value unavailable (insufficient estimator data) vs price ₹${Math.round(price).toLocaleString('en-IN')}.`);
  }
  if (verdict.modelUnreliable) {
    bits.push('Model inputs failed sanity checks or lack a usable fair-value estimator — treat fair value / margin of safety as unavailable; stance withheld.');
  }
  const drv: string[] = [];
  if (m.roe != null) drv.push(`ROE ${m.roe.toFixed(1)}%`);
  if (m.netMargin != null) drv.push(`net margin ${m.netMargin.toFixed(1)}%`);
  if (m.debtToEquity != null) drv.push(`D/E ${m.debtToEquity.toFixed(2)}`);
  if (m.earningsGrowth != null) drv.push(`earnings growth ${m.earningsGrowth.toFixed(1)}%`);
  if (m.revenueGrowth != null) drv.push(`revenue growth ${m.revenueGrowth.toFixed(1)}%`);
  if (m.dividendYield != null) drv.push(`yield ${m.dividendYield.toFixed(2)}%`);
  if (drv.length) bits.push(`Key inputs: ${drv.join(', ')}.`);
  bits.push(`Screens — Buffett ${screens.buffett.grade} · Lynch ${screens.lynch.grade} · Graham ${screens.graham.grade}.`);

  const risks: string[] = [];
  const isLender = ['bank', 'nbfc'].includes(metricsSectorKind(m));
  if (m.debtToEquity != null && m.debtToEquity < 0) risks.push(`Negative net worth (D/E ${m.debtToEquity.toFixed(2)})`);
  else if (!isLender && m.debtToEquity != null && m.debtToEquity > 1.5) risks.push(`Elevated leverage (D/E ${m.debtToEquity.toFixed(2)})`);
  if (isLender && m.roa != null && m.roa < 0.5) risks.push(`Weak asset returns for a lender (ROA ${m.roa.toFixed(2)}%)`);
  if (m.netMargin != null && m.netMargin < 5) risks.push(`Thin net margin (${m.netMargin.toFixed(1)}%)`);
  if (m.roe != null && m.roe < 10) risks.push(`Low return on equity (${m.roe.toFixed(1)}%)`);
  if ((m.revenueGrowth ?? 0) < 0) risks.push('Revenue contracting');
  if ((m.earningsGrowth ?? 0) < 0) risks.push('Earnings declining');
  // A 0 here is a missing-feed sentinel, not a real zero holding — never flag it.
  if (m.promoterHolding != null && m.promoterHolding > 0 && m.promoterHolding < 40) risks.push(`Promoter holding only ${m.promoterHolding.toFixed(0)}%`);
  if (m.beta != null && m.beta > 1.5) risks.push(`High beta ${m.beta.toFixed(2)}`);
  if (m.peg != null && m.peg > 2.5) risks.push(`Expensive growth (PEG ${m.peg.toFixed(2)})`);
  if (!risks.length) risks.push('No material red flags in the current fundamentals.');

  return { horizon: 'lt', stance, conviction, thesis: bits.join(' '), risks };
}

export function reportLinks(symbol: string, name: string, quarterEnd: string | null): EntryReports {
  const qSearch = `https://www.google.com/search?q=${encodeURIComponent(`${name} quarterly results`)}`;
  const aSearch = `https://www.google.com/search?q=${encodeURIComponent(`${name} annual report pdf`)}`;
  return {
    quarterly: {
      label: 'Latest quarterly',
      period: quarterEnd
        ? new Date(`${quarterEnd}-01T00:00:00Z`).toLocaleDateString('en-IN', { month: 'short', year: 'numeric' })
        : null,
      links: [
        { label: 'Quarterly financials', url: `https://www.screener.in/company/${symbol}/#quarters`, kind: 'financials' },
        { label: 'Search latest quarter results', url: qSearch, kind: 'search' },
      ],
    },
    annual: {
      label: 'Latest annual',
      period: null,
      links: [
        { label: 'Annual financials', url: `https://www.screener.in/company/${symbol}/`, kind: 'financials' },
        { label: 'Search annual report PDF', url: aSearch, kind: 'search' },
      ],
    },
  };
}

// ---- Entry assembly ------------------------------------------------------

export function buildEntry(opts: {
  symbol: string;
  name?: string | null;
  m: Metrics;
  price: number;
  peers?: EntryPeer[];
  reports?: EntryReports | null;
  quarterEnd?: string | null;
  financials?: ScreenerFundamentals | null;
}): AnalysisEntry {
  const { symbol, name, m, price } = opts;
  // Keep every computed entry inside the publish rails before scores/opinion
  // are derived, so a carried extreme value cannot make the model disagree
  // with the ratios shown on the page.
  sanitizeMetricsForPublish(m as unknown as Record<string, unknown>);
  // Yahoo uses exactly 0 as a "P/E unavailable" sentinel (e.g. IDEA) — a
  // P/E of zero is never meaningful, so normalize it to null. Genuine
  // negative P/Es (loss-makers) are kept.
  if (m.pe === 0) m.pe = null;
  m.growth = m.earningsGrowth ?? m.revenueGrowth ?? m.growth;
  // Final funnel: displayed peg must equal displayed pe/growth whenever both
  // are positive (heals stale pegs carried from older runs). Otherwise keep
  // any Screener-sourced peg.
  const strict = pegFromPeAndGrowth(m.pe, m.growth);
  m.peg = strict ?? m.peg ?? null;
  const verdict = computeVerdict(m, price, symbol, name);
  const screens = {
    buffett: buffettScreen(m),
    lynch: lynchScreen(m),
    graham: grahamScreen(m, price),
  };
  return {
    symbol,
    name: name ?? m.name ?? symbol,
    sector: m.sector,
    industry: m.industry,
    description: m.description,
    price: Math.round(price * 100) / 100,
    marketCap: m.marketCap,
    metrics: {
      pe: m.pe == null ? null : Math.round(m.pe * 100) / 100,
      pb: m.pb == null ? null : Math.round(m.pb * 100) / 100,
      ps: m.ps == null ? null : Math.round(m.ps * 100) / 100,
      peg: m.peg == null ? null : Math.round(m.peg * 100) / 100,
      roe: m.roe == null ? null : Math.round(m.roe * 10) / 10,
      roce: m.roce == null ? null : Math.round(m.roce * 10) / 10,
      roa: m.roa == null ? null : Math.round(m.roa * 10) / 10,
      netMargin: m.netMargin == null ? null : Math.round(m.netMargin * 10) / 10,
      operatingMargin: m.operatingMargin == null ? null : Math.round(m.operatingMargin * 10) / 10,
      grossMargin: m.grossMargin == null ? null : Math.round(m.grossMargin * 10) / 10,
      revenueGrowth: m.revenueGrowth == null ? null : Math.round(m.revenueGrowth * 10) / 10,
      earningsGrowth: m.earningsGrowth == null ? null : Math.round(m.earningsGrowth * 10) / 10,
      growth: m.growth == null ? null : Math.round(m.growth * 10) / 10,
      debtToEquity: m.debtToEquity == null ? null : Math.round(m.debtToEquity * 100) / 100,
      currentRatio: m.currentRatio == null ? null : Math.round(m.currentRatio * 100) / 100,
      quickRatio: m.quickRatio == null ? null : Math.round(m.quickRatio * 100) / 100,
      dividendYield: m.dividendYield == null ? null : Math.round(m.dividendYield * 100) / 100,
      eps: m.eps == null ? null : Math.round(m.eps * 100) / 100,
      bookValue: m.bookValue == null ? null : Math.round(m.bookValue * 100) / 100,
      beta: m.beta == null ? null : Math.round(m.beta * 100) / 100,
      fiftyTwoWeekHigh: m.fiftyTwoWeekHigh == null ? null : Math.round(m.fiftyTwoWeekHigh * 100) / 100,
      fiftyTwoWeekLow: m.fiftyTwoWeekLow == null ? null : Math.round(m.fiftyTwoWeekLow * 100) / 100,
      avgVolume: m.avgVolume,
      // Yahoo's 0 = "missing", never a real zero holding — render as null so
      // the UI shows "—" instead of a fabricated 0% (C2).
      promoterHolding: m.promoterHolding == null || m.promoterHolding <= 0 ? null : Math.round(m.promoterHolding),
      fiiHolding: m.fiiHolding == null || m.fiiHolding <= 0 ? null : Math.round(m.fiiHolding),
    },
    screens,
    financials: opts.financials ?? null,
    management: null,
    peers: opts.peers ?? [],
    reports: opts.reports ?? (opts.quarterEnd == null ? null : reportLinks(symbol, name ?? symbol, opts.quarterEnd)),
    opinion: buildOpinion(m, verdict, screens, price),
    verdict,
  };
}