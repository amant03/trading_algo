import type { OwnershipInvestor, OwnershipSnapshot } from './shareholding';

const TIGZIG_BASE = 'https://api.tigzig.com/mf/v1';
const HOLDINGS_URLS = [
  '/mutual-funds-holdings.json',
  'https://cdn.jsdelivr.net/gh/amant03/trading_algo@automation-data/frontend/public/mutual-funds-holdings.json',
  'https://raw.githubusercontent.com/amant03/trading_algo/automation-data/frontend/public/mutual-funds-holdings.json',
];

const FUND_PATTERN =
  /\b(mutual fund|trustee|etf|exchange traded|index fund|flexi ?cap|large cap|mid ?-?cap|small cap|multi ?cap|elss|tax saver|balanced advantage|arbitrage|focused|value fund|contra|opportunities|growth fund|equity fund|hybrid|sectoral|thematic|liquid fund|overnight fund|gilt fund|banking & psu|psu fund)\b/i;
const NON_FUND_PATTERN =
  /\b(insurance|nps|pension|provident|gratuity|aif|alternative investment|sovereign|portfolio management|pms)\b/i;

/** True for mutual-fund schemes, ETFs and their trustee entities (not insurers/NPS/AIFs). */
export function isMutualFundName(name: string | null | undefined): boolean {
  const text = (name ?? '').trim();
  if (!text || NON_FUND_PATTERN.test(text)) return false;
  return FUND_PATTERN.test(text) || /\bmutual fund\b|\btrustee\b/i.test(text);
}

const AMC_STOP = new Set([
  'mutual',
  'fund',
  'funds',
  'trustee',
  'company',
  'limited',
  'ltd',
  'private',
  'pvt',
  'india',
  'indian',
  'of',
  'and',
  'the',
  'amc',
  'asset',
  'management',
]);

/** Match a scheme/company row to a fund-house name such as "SBI MUTUAL FUND". */
export function matchesAmc(name: string, amc: string | null | undefined): boolean {
  const house = (amc ?? '').trim();
  if (!house) return true;
  const tokens = house
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .split(/\s+/)
    .filter((token) => token.length > 1 && !AMC_STOP.has(token));
  if (!tokens.length) return true;
  const haystack = name.toLowerCase();
  return tokens.every((token) => haystack.includes(token));
}

/** Current mutual-fund schemes disclosed as DII holders of the company. */
export function mutualFundHolders(snapshot: OwnershipSnapshot | null | undefined): OwnershipInvestor[] {
  return sortFundHolders(
    (snapshot?.investors ?? []).filter(
      (investor) =>
        investor.kind === 'dii' &&
        isMutualFundName(investor.name) &&
        (investor.latest !== null || investor.previous !== null),
    ),
    'latest',
    'desc',
  );
}

export type FundSortKey = 'name' | 'latest' | 'previous' | 'delta';
export type SortDirection = 'asc' | 'desc';

function sortableFundValue(holder: OwnershipInvestor, key: FundSortKey): number {
  if (key === 'latest') return holder.latest ?? -Infinity;
  if (key === 'previous') return holder.previous ?? -Infinity;
  if (key === 'delta') return holder.deltaPp ?? -Infinity;
  return 0;
}

/** Stable table sort for mutual-fund holders. Missing numbers sink to the bottom. */
export function sortFundHolders(
  holders: OwnershipInvestor[],
  key: FundSortKey,
  direction: SortDirection,
): OwnershipInvestor[] {
  const dir = direction === 'asc' ? 1 : -1;
  return [...holders].sort((a, b) => {
    if (key === 'name') {
      return dir * a.name.localeCompare(b.name) || (b.latest ?? -Infinity) - (a.latest ?? -Infinity);
    }
    const av = sortableFundValue(a, key);
    const bv = sortableFundValue(b, key);
    if (av === bv) return a.name.localeCompare(b.name);
    if (!Number.isFinite(av)) return 1;
    if (!Number.isFinite(bv)) return -1;
    return dir * (av - bv);
  });
}

/** Convert Screener's "Hdfc Trustee Company Limited-Hdfc Flexi Cap Fund" into a search name. */
export function cleanSchemeQuery(name: string): string {
  let text = name.replace(/\s+/g, ' ').trim();
  let lastAc = -1;
  const ac = /\ba\/c\b/gi;
  let match: RegExpExecArray | null;
  while ((match = ac.exec(text))) lastAc = match.index + match[0].length;
  if (lastAc >= 0) {
    text = text.slice(lastAc);
  } else if (text.includes(' - ')) {
    text = text.slice(text.lastIndexOf(' - ') + 3);
  } else {
    const hyphen = text.lastIndexOf('-');
    if (hyphen > 0 && /trustee|company|ltd|limited|mutual fund/i.test(text.slice(0, hyphen))) {
      text = text.slice(hyphen + 1);
    }
  }
  return text.replace(/^[\s\-–]+/, '').replace(/\s+/g, ' ').trim();
}

export function fundPageHref(params: {
  symbol?: string | null;
  fund?: string | null;
  amc?: string | null;
}): string {
  const search = new URLSearchParams();
  if (params.symbol) search.set('symbol', params.symbol.trim().toUpperCase());
  if (params.fund) search.set('fund', params.fund.trim());
  if (params.amc) search.set('amc', params.amc.trim());
  const query = search.toString();
  return `/funds${query ? `?${query}` : ''}`;
}

export interface MutualFundTrackerRow {
  name: string;
  fundHouse: string | null;
  manager: string | null;
  aumCr: number | null;
  pctOfAum: number | null;
  shares: number | null;
  previousShares: number | null;
  changeShares: number | null;
  monthlyShares: { label: string; shares: number | null }[];
}

export interface MutualFundTracker {
  symbol: string;
  asOf: string | null;
  months: string[];
  fundCount: number;
  totalFunds: number;
  totalShares: number | null;
  previousTotalShares: number | null;
  changeShares: number | null;
  funds: MutualFundTrackerRow[];
  fetchedAt: string;
  source: string;
}

const trackerCache = new Map<string, Promise<MutualFundTracker | null>>();

/** Monthly all-fund holdings for one stock, proxied through our serverless API. */
export function loadMutualFundTracker(symbol: string): Promise<MutualFundTracker | null> {
  const key = symbol.trim().toUpperCase();
  if (!key) return Promise.resolve(null);
  const hit = trackerCache.get(key);
  if (hit) return hit;
  const task = fetch(`/api/macro?mf=${encodeURIComponent(key)}`, {
    headers: { Accept: 'application/json' },
  })
    .then(async (res) => {
      if (!res.ok) return null;
      const body = (await res.json()) as { tracker?: MutualFundTracker | null };
      return body.tracker ?? null;
    })
    .catch(() => {
      trackerCache.delete(key);
      return null;
    });
  trackerCache.set(key, task);
  return task;
}

export interface FundPortfolioHolding {
  symbol: string | null;
  name: string;
  pct: number;
  valueCr: number | null;
}

export interface FundHoldingsEntry {
  fundCode: string;
  category: string | null;
  monthEnd: string;
  holdings: FundPortfolioHolding[];
}

export interface MutualFundHoldingsArtifact {
  generatedAt: string;
  source: string;
  monthEnd: string | null;
  funds: Record<string, FundHoldingsEntry>;
}

export interface FundManager {
  name: string;
  role: string | null;
  since: string | null;
}

export interface FundSchemeDetails {
  schemeCode: number;
  schemeName: string;
  fundName: string;
  amc: string | null;
  categoryGroup: string | null;
  category: string | null;
  plan: string | null;
  aumCr: number | null;
  aumDate: string | null;
  riskometer: string | null;
  benchmark: string | null;
  expenseRegular: number | null;
  expenseDirect: number | null;
  terDate: string | null;
  managers: FundManager[];
  allotmentDate: string | null;
  source: string;
  fetchedAt: string;
  holdings: FundPortfolioHolding[];
  holdingsMonth: string | null;
}

export interface FundNavPoint {
  date: string;
  nav: number;
}

export interface FundNavHistory {
  schemeCode: number;
  schemeName: string | null;
  fundHouse: string | null;
  schemeCategory: string | null;
  points: FundNavPoint[];
  asOf: string | null;
  fetchedAt: string;
  source: string;
}

export interface FundPerformance {
  oneYearPct: number | null;
  threeYearPct: number | null;
  fiveYearPct: number | null;
  threeYearCagr: number | null;
  fiveYearCagr: number | null;
}

const navHistoryCache = new Map<number, Promise<FundNavHistory | null>>();

/** Five-year NAV history for a scheme (AMFI mirror, proxied via /api/macro). */
export function loadFundNav(schemeCode: number): Promise<FundNavHistory | null> {
  if (!Number.isFinite(schemeCode) || schemeCode <= 0) return Promise.resolve(null);
  const hit = navHistoryCache.get(schemeCode);
  if (hit) return hit;
  const task = fetch(`/api/macro?nav=${schemeCode}`, {
    headers: { Accept: 'application/json' },
    signal: AbortSignal.timeout(20_000),
  })
    .then(async (res) => {
      if (!res.ok) return null;
      const data = (await res.json()) as Partial<FundNavHistory>;
      if (!Array.isArray(data.points) || data.points.length < 2) return null;
      return data as FundNavHistory;
    })
    .catch(() => {
      navHistoryCache.delete(schemeCode);
      return null;
    });
  navHistoryCache.set(schemeCode, task);
  return task;
}

function shiftYears(isoDate: string, years: number): string {
  const date = new Date(`${isoDate}T00:00:00Z`);
  date.setUTCFullYear(date.getUTCFullYear() - years);
  return date.toISOString().slice(0, 10);
}

function navNear(points: FundNavPoint[], targetIso: string): FundNavPoint | null {
  const target = Date.parse(`${targetIso}T00:00:00Z`);
  let best: FundNavPoint | null = null;
  let bestGap = Number.POSITIVE_INFINITY;
  for (const point of points) {
    const gap = Math.abs(Date.parse(`${point.date}T00:00:00Z`) - target);
    if (gap < bestGap) {
      best = point;
      bestGap = gap;
    }
  }
  // A shorter history must not masquerade as a full 1/3/5-year return.
  if (!best || bestGap > 45 * 86_400_000) return null;
  return best;
}

/** Absolute return over `years` and annualised CAGR from the NAV series. */
export function fundPerformance(points: FundNavPoint[]): FundPerformance {
  const clean = points
    .filter((point) => Number.isFinite(point.nav) && point.nav > 0 && /^\d{4}-\d{2}-\d{2}$/.test(point.date))
    .slice()
    .sort((a, b) => a.date.localeCompare(b.date));
  const empty: FundPerformance = {
    oneYearPct: null,
    threeYearPct: null,
    fiveYearPct: null,
    threeYearCagr: null,
    fiveYearCagr: null,
  };
  if (clean.length < 2) return empty;
  const end = clean[clean.length - 1];
  const period = (years: number): { pct: number | null; cagr: number | null } => {
    const start = navNear(clean, shiftYears(end.date, years));
    if (!start || !(start.nav > 0)) return { pct: null, cagr: null };
    const pct = (end.nav / start.nav - 1) * 100;
    const days = (Date.parse(end.date) - Date.parse(start.date)) / 86_400_000;
    const yearsActual = days / 365.25;
    const cagr = yearsActual >= 0.5 ? (Math.pow(end.nav / start.nav, 1 / yearsActual) - 1) * 100 : null;
    return { pct, cagr };
  };
  const one = period(1);
  const three = period(3);
  const five = period(5);
  return {
    oneYearPct: one.pct,
    threeYearPct: three.pct,
    fiveYearPct: five.pct,
    threeYearCagr: three.cagr,
    fiveYearCagr: five.cagr,
  };
}

function finite(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

function text(value: unknown): string | null {
  return typeof value === 'string' && value.trim() ? value.trim() : null;
}

let holdingsPromise: Promise<MutualFundHoldingsArtifact | null> | null = null;

async function readHoldings(url: string): Promise<MutualFundHoldingsArtifact | null> {
  try {
    const res = await fetch(url, { cache: 'no-store', signal: AbortSignal.timeout(10_000) });
    if (!res.ok) return null;
    const type = res.headers.get('content-type') ?? '';
    if (type.includes('text/html')) return null;
    const data = (await res.json()) as MutualFundHoldingsArtifact;
    return data?.funds && Object.keys(data.funds).length ? data : null;
  } catch {
    return null;
  }
}

export function loadFundHoldings(): Promise<MutualFundHoldingsArtifact | null> {
  if (!holdingsPromise) {
    holdingsPromise = Promise.all(HOLDINGS_URLS.map((url) => readHoldings(url))).then((files) => {
      let best: MutualFundHoldingsArtifact | null = null;
      for (const file of files) {
        if (!file) continue;
        if (!best || (file.generatedAt ?? '') > (best.generatedAt ?? '')) best = file;
      }
      return best;
    });
  }
  return holdingsPromise;
}

function normalizeLabel(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
}

function schemeTokens(value: string): string[] {
  return value
    .toLowerCase()
    .replace(/flexicap/g, 'flexi cap')
    .replace(/midcap/g, 'mid cap')
    .replace(/smallcap/g, 'small cap')
    .replace(/largecap/g, 'large cap')
    .replace(/multicap/g, 'multi cap')
    .replace(/[^a-z0-9]+/g, ' ')
    .split(/\s+/)
    .filter(Boolean);
}

function schemeMatchScore(query: string, candidate: string): number {
  const wanted = schemeTokens(query);
  const have = schemeTokens(candidate);
  if (!wanted.length || !have.length) return 0;
  const overlap = wanted.filter((token) => have.includes(token)).length;
  const precision = overlap / have.length;
  const recall = overlap / wanted.length;
  return precision + recall > 0 ? (2 * precision * recall) / (precision + recall) : 0;
}

export function lookupHoldings(
  artifact: MutualFundHoldingsArtifact | null,
  fundName: string,
): FundHoldingsEntry | null {
  if (!artifact) return null;
  const exact = artifact.funds[fundName];
  if (exact) return exact;
  const wanted = normalizeLabel(fundName);
  for (const [name, entry] of Object.entries(artifact.funds)) {
    if (normalizeLabel(name) === wanted) return entry;
  }
  return null;
}

interface TigzigSearchRow {
  scheme_code?: number;
  scheme_name?: string;
  is_active?: boolean;
}

interface TigzigDetailsResponse {
  data?: {
    scheme_code?: number;
    scheme_name?: string;
    fund_name_latest?: string;
    amc?: string;
    category_group_clean?: string;
    category_sub?: string;
    scheme_plan?: string;
    amfi_daily?: {
      fund_aum_cr_all_plans?: number;
      aum_date?: string;
      riskometer?: string;
      benchmark?: string;
    } | null;
    ssd?: {
      fund_managers?: { name?: string; role?: string; since?: string }[];
      allotment_date?: string;
    } | null;
    ter?: { date?: string; regular?: number; direct?: number } | null;
  };
  data_source?: string;
}

const detailsCache = new Map<string, Promise<FundSchemeDetails | null>>();

async function fetchJson<T>(url: string): Promise<T | null> {
  try {
    const res = await fetch(url, {
      headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(15_000),
    });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  }
}

/**
 * Look up a Screener scheme name in the free AMFI mirror (Tigzig), then load
 * fund-level AUM, expense ratio, managers and portfolio holdings.
 */
export function loadFundDetails(holderName: string): Promise<FundSchemeDetails | null> {
  const key = normalizeLabel(cleanSchemeQuery(holderName));
  if (!key) return Promise.resolve(null);
  const hit = detailsCache.get(key);
  if (hit) return hit;

  const task = (async (): Promise<FundSchemeDetails | null> => {
    const query = cleanSchemeQuery(holderName);
    const searchQuery = schemeTokens(query).join(' ') || query;
    const search = await fetchJson<{ results?: TigzigSearchRow[] }>(
      `${TIGZIG_BASE}/search?q=${encodeURIComponent(searchQuery)}&active=true`,
    );
    const results = (search?.results ?? []).filter(
      (row): row is TigzigSearchRow & { scheme_code: number; scheme_name: string } =>
        typeof row.scheme_code === 'number' && typeof row.scheme_name === 'string',
    );
    if (!results.length) return null;
    const ranked = results
      .map((row) => ({
        row,
        score: schemeMatchScore(query, row.scheme_name),
        growth: /growth/i.test(row.scheme_name),
      }))
      .filter((entry) => entry.score >= 0.5)
      .sort((a, b) => b.score - a.score || Number(b.growth) - Number(a.growth));
    if (!ranked.length) return null;
    const chosen = ranked[0].row;
    const [detail, holdingsArtifact] = await Promise.all([
      fetchJson<TigzigDetailsResponse>(`${TIGZIG_BASE}/schemes/${chosen.scheme_code}/details?view=compact`),
      loadFundHoldings(),
    ]);
    const data = detail?.data;
    if (!data) return null;
    const fundName = text(data.fund_name_latest) ?? chosen.scheme_name;
    const holdings = lookupHoldings(holdingsArtifact, fundName);
    const managers = (data.ssd?.fund_managers ?? [])
      .filter((manager) => typeof manager?.name === 'string' && manager.name.trim())
      .map((manager) => ({
        name: manager.name as string,
        role: text(manager.role),
        since: text(manager.since),
      }));
    return {
      schemeCode: finite(data.scheme_code) ?? chosen.scheme_code,
      schemeName: text(data.scheme_name) ?? chosen.scheme_name,
      fundName,
      amc: text(data.amc),
      categoryGroup: text(data.category_group_clean),
      category: text(data.category_sub),
      plan: text(data.scheme_plan),
      aumCr: finite(data.amfi_daily?.fund_aum_cr_all_plans),
      aumDate: text(data.amfi_daily?.aum_date),
      riskometer: text(data.amfi_daily?.riskometer),
      benchmark: text(data.amfi_daily?.benchmark),
      expenseRegular: finite(data.ter?.regular),
      expenseDirect: finite(data.ter?.direct),
      terDate: text(data.ter?.date),
      managers,
      allotmentDate: text(data.ssd?.allotment_date),
      source: text(detail?.data_source) ?? 'AMFI disclosures',
      fetchedAt: new Date().toISOString(),
      holdings: holdings?.holdings ?? [],
      holdingsMonth: holdings?.monthEnd ?? null,
    };
  })();

  detailsCache.set(key, task);
  return task;
}
