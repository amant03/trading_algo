export interface Instrument {
  id: number;
  symbol: string;
  name: string;
  sector: string;
  isin: string;
  exchange: string;
  marketCap: number;
  basePrice: number;
}

export interface UniverseStock {
  symbol: string;
  name: string;
  exchange: 'NSE' | 'BSE';
  series: string;
  isin: string;
  cap: 'large' | 'mid' | 'small';
  mktCap: number | null;
  listedAt?: string | null;
}

export interface Snapshot {
  instrumentId: number;
  symbol: string;
  price: number;
  prevClose: number;
  change: number;
  changePct: number;
  dayOpen: number;
  dayHigh: number;
  dayLow: number;
  dayVolume: number;
  ts: number;
}

export interface MarketOverview {
  index: { symbol: string; price: number; changePct: number; timestamp: number };
  market: { advancers: number; decliners: number; unchanged: number; total: number };
  sectorPerformance: { sector: string; changePct: number; count: number }[];
  gainers: Snapshot[];
  losers: Snapshot[];
  topVolume: Snapshot[];
  updatedAt?: number;
}

export interface Candle {
  ts: number;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

export interface IndicatorSet {
  symbol: string;
  timeframe: string;
  ts: number[];
  close: number[];
  sma20: (number | null)[];
  sma50: (number | null)[];
  sma200: (number | null)[];
  ema12: (number | null)[];
  ema26: (number | null)[];
  rsi: (number | null)[];
  macd: (number | null)[];
  macdSignal: (number | null)[];
  macdHist: (number | null)[];
  bbUpper: (number | null)[];
  bbMiddle: (number | null)[];
  bbLower: (number | null)[];
  atr: (number | null)[];
  stochK: (number | null)[];
  stochD: (number | null)[];
  stLine: (number | null)[];
  stDir: (number | null)[];
}

export interface Fundamentals {
  instrument_id: number;
  sector: string | null;
  industry: string | null;
  description: string | null;
  market_cap: number;
  pe: number;
  pb: number;
  ps: number;
  peg: number;
  roe: number;
  roce: number;
  roa: number;
  debt_to_equity: number;
  current_ratio: number;
  quick_ratio: number;
  gross_margin: number;
  operating_margin: number;
  net_margin: number;
  revenue: number;
  revenue_growth: number;
  net_income: number;
  net_income_growth: number;
  employees: number;
  dividend_yield: number;
  eps: number;
  book_value: number;
  beta: number;
  fifty_two_week_high: number;
  fifty_two_week_low: number;
  avg_volume: number;
  promoter_holding: number;
  fii_holding: number;
  investability_score: number;
  investability_grade: string;
}

export interface Relation {
  id: number;
  instrumentId: number;
  relationType: string;
  entityName: string;
  entitySymbol: string | null;
  weight: number;
  note: string | null;
}

export interface Signal {
  id: number;
  instrumentId: number;
  symbol: string;
  strategy: string;
  direction: 'BUY' | 'SELL';
  strength: number;
  price: number;
  reason: string;
  indicatorSnapshot: Record<string, unknown> | null;
  ts: number;
}

export interface NewsItem {
  id: number;
  instrumentId: number | null;
  symbol?: string | null;
  headline: string;
  summary: string | null;
  source: string;
  category: string;
  sentiment: string;
  impact: string;
  tags: string[];
  publishedAt: number;
  url?: string | null;
  /** Set when the post was collected from X (scripts/ci/x-news.ts). */
  via?: 'x';
  handle?: string;
}

export interface AlgorithmConfig {
  strategy: string;
  enabled: boolean;
  params: Record<string, number>;
}

export interface Order {
  id: number;
  accountId: number;
  instrumentId: number;
  symbol: string;
  side: 'BUY' | 'SELL';
  orderType: 'MARKET' | 'LIMIT';
  quantity: number;
  limitPrice: number | null;
  status: string;
  filledQty: number;
  avgPrice: number | null;
  strategy: string | null;
  createdAt: number;
  updatedAt: number;
}

export interface Position {
  instrumentId: number;
  symbol: string;
  name: string | null;
  sector: string | null;
  quantity: number;
  avgPrice: number;
  lastPrice: number;
  marketValue: number;
  unrealizedPnl: number;
  unrealizedPnlPct: number;
  realizedPnl: number;
  dayPnl: number;
}

export interface Portfolio {
  account: { id: number; cash: number; initialCapital: number; equity: number };
  summary: {
    invested: number;
    unrealizedPnl: number;
    realizedPnl: number;
    dayPnl: number;
    totalPnl: number;
    totalPnlPct: number;
    availableCash: number;
  };
  positions: Position[];
  equityCurve: { ts: number; equity: number }[];
}

export interface Trade {
  id: number;
  orderId: number | null;
  instrumentId: number;
  symbol: string;
  side: string;
  quantity: number;
  price: number;
  realizedPnl: number | null;
  strategy: string | null;
  ts: number;
}

export interface AuthUser {
  id: number;
  email: string;
  displayName: string;
  authProvider: 'email' | 'google';
  hasOnboarded: boolean;
  createdAt: number;
  lastLoginAt: number | null;
}

export interface AuthResponse {
  token: string;
  user: AuthUser;
  accountId: number;
}

export interface WsMessage<T = unknown> {
  type: string;
  payload: T;
}

// ---- Analyst model (scripts/ci/fundamentals.ts -> analysis.json) ----

export interface ScreenResult {
  score: number;
  grade: string;
  thesis: string;
  flags: string[];
}

export interface StockAnalysisMetrics {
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
}

export interface StockOpinion {
  horizon: 'lt';
  stance: 'BUY' | 'HOLD' | 'SELL';
  conviction: number;
  thesis: string;
  risks: string[];
}

export interface PeerInfo {
  symbol: string;
  name: string | null;
  industry: string | null;
  sector: string | null;
}

export interface ReportLink {
  label: string;
  url: string;
  kind: 'financials' | 'search';
}

export interface ReportGroup {
  label: string;
  period: string | null;
  links: ReportLink[];
}

export interface StockReports {
  quarterly: ReportGroup;
  annual: ReportGroup;
}

// ---- Screener.in fundamentals (attached by the nightly batch + /api/funda) ----

export type ConsolidationView = 'consolidated' | 'standalone';
export type RatioUnit = 'pct' | 'days' | 'x' | 'cr' | 'rs' | 'number';
export type SectorKind = 'bank' | 'nbfc' | 'insurance' | 'realty' | 'amc' | 'generic';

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
  /** Statement view the Finology numbers came from. */
  view?: ConsolidationView;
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

export interface StockAnalysis {
  symbol: string;
  name: string | null;
  sector: string | null;
  industry: string | null;
  description: string | null;
  price: number;
  marketCap: number | null;
  metrics: StockAnalysisMetrics;
  /** Set when Screener.in top-strip ratios reconciled this entry. */
  screener?: { asOf: string; source: string };
  financials: ScreenerFundamentals | null;
  screens: { buffett: ScreenResult; lynch: ScreenResult; graham: ScreenResult };
  management: MgmtAnalysis | null;
  peers: PeerInfo[];
  reports: StockReports | null;
  opinion: StockOpinion | null;
  verdict: {
    score: number;
    grade: string;
    rating: 'Strong Buy' | 'Buy' | 'Hold' | 'Sell' | 'Strong Sell';
    fairValueMid: number | null;
    fairValueLow: number | null;
    fairValueHigh: number | null;
    marginOfSafety: number;
    targetMean: number | null;
    analysts: number | null;
    summary: string;
  };
}

export type SparklinePoint = [number, number]; // [ts, close]
export type Sparkline = SparklinePoint[];

// ---- Supply-chain dependencies (scripts/ci/dependencies.ts -> dependencies.json) ----

export type DepBasis = 'disclosed-report' | 'disclosed-rpt' | 'disclosed-fact' | 'inferred-reverse';

export type DepTxnSide = 'cost' | 'revenue' | 'financing' | 'other';

export interface DepTxn {
  kind: string;
  side: DepTxnSide;
  amount: number | null;
  priorAmount: number | null;
}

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
  /** Distinct filings that named this counterparty. */
  mentions?: number;
  firstSeenAt?: string | null;
  lastSeenAt?: string | null;
  /** RPT relationship label (Subsidiary, Associate, Joint venture, KMP, ...). */
  relation?: string | null;
  relationCategory?: string | null;
  role?: string | null;
  transactions?: DepTxn[] | null;
  unit?: string | null;
}

export type DepSignalKind = 'risk' | 'challenge' | 'opportunity' | 'mitigation';

export interface DepSignal {
  kind: DepSignalKind;
  theme: string;
  label: string;
  detail: string;
  evidence: string;
  source: string;
  docKind: 'annual-report' | 'quarterly' | 'rating';
  year?: number | null;
  period?: string | null;
  severity?: 'high' | 'medium' | 'low';
  mentions?: number;
  sources?: string[];
}

export type DepRelationCategory =
  | 'holding'
  | 'subsidiary'
  | 'fellow-subsidiary'
  | 'associate'
  | 'joint-venture'
  | 'promoter'
  | 'kmp'
  | 'director'
  | 'relative'
  | 'trust'
  | 'other';

export interface DepRelatedParty {
  name: string;
  symbol: string | null;
  relation: string;
  category: DepRelationCategory;
  transactions: DepTxn[];
  amount: number | null;
  priorAmount: number | null;
  unit?: string | null;
  source?: string | null;
}

export interface DepRelatedGroup {
  label: string;
  relation: string;
  transactions: DepTxn[];
  amount: number | null;
  priorAmount: number | null;
  source?: string | null;
}

export interface DepRelatedRosterGroup {
  category: DepRelationCategory;
  relation: string;
  count: number;
  names: string[];
}

/** What the engine actually read for this name: available vs read docs. */
export interface DepCoverage {
  pageFound: boolean;
  annualReportsRead: number;
  annualReportsAvailable: number;
  annualYears: number[];
  quartersRead: number;
  quartersAvailable: number;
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
  checkedAt: string;
  note?: string | null;
  engineVersion?: number;
  about?: { text: string; highlights: string[] } | null;
  costSplit?: { label: string; pct: number }[] | null;
  revenueGeo?: { label: string; pct: number }[] | null;
  factors?: { label: string; evidence: string; source: string }[] | null;
  signals?: DepSignal[] | null;
  relatedParties?: DepRelatedParty[] | null;
  relatedGroups?: DepRelatedGroup[] | null;
  relatedPartyGroups?: DepRelatedRosterGroup[] | null;
  coverage?: DepCoverage | null;
  watchCheckedAt?: string | null;
  /** Engine doc-URL hashes already mined (seeds the on-demand deep read). */
  readDocHashes?: string[];
}

export interface DepFile {
  generatedAt: string;
  thresholdCr: number;
  universe: number;
  coverage: number;
  /** Names whose full target doc set (quarters + annual reports) was read. */
  deepCoverage?: number;
  engineVersion?: number;
  /** How many names, largest market cap first, the batch tries to cover. */
  topN?: number;
  data: Record<string, DepEntry>;
}

// ---- Google-News-driven per-stock news (scripts/ci/news.ts -> news.json) ----
// Items collected from X carry `via: 'x'` (scripts/ci/x-news.ts); the same
// posts also appear standalone in x-news.json (see XNewsFile below).

export interface NewsArticle {
  title: string;
  source: string;
  sourceUrl?: string;
  url: string;
  publishedAt: string;
  symbol: string;
  via?: 'x';
  handle?: string;
}

/** Standalone X post feed (scripts/ci/x-news.ts -> x-news.json). */
export interface XNewsItem {
  id: string;
  title: string;
  source: string;
  sourceUrl?: string;
  expandedUrl?: string;
  url: string;
  publishedAt: string;
  via?: 'x';
  handle?: string;
  symbols: string[];
}

export interface XNewsFile {
  generatedAt?: string;
  source?: string;
  handles?: { handle: string; name: string }[];
  items?: XNewsItem[];
}

// ---- Concall read (scripts/ci/concalls.ts -> cc/{SYMBOL}.json) ----

export interface ConcallSwot {
  willDo: string[];
  willEndure: string[];
  strengths: string[];
  weaknesses: string[];
  opportunities: string[];
  threats: string[];
}

/** One structured block of an AI/Quartr earnings-call summary. */
export interface ConcallSection {
  heading: string;
  points: string[];
}

export interface ConcallBrief {
  period: string | null;
  url: string;
  /** Official transcript / filing URL preserved when a richer third-party summary wins the merge. */
  officialUrl?: string | null;
  eventDate: string | null;
  summary: string;
  highlights: string[];
  /** Number-bearing results lines mined from the call (revenue, PAT, margins…). */
  financials?: string[];
  /** Guidance, capex and commissioning-target lines from the call. */
  outlook?: string[];
  /** Delay, clearance, provision and other risk lines from the call. */
  risks?: string[];
  swot: ConcallSwot;
  tone: 'confident' | 'cautious' | 'mixed';
  /** presentation = the transcript file is not published; the read is the investor PPT */
  kind?: 'transcript' | 'presentation';
  /** companion links on the same Screener concall row (Documents tab) */
  pptUrl?: string | null;
  recUrl?: string | null;
  /** Where this read came from: StockAnalysis (Quartr), OpenRouter/free AI, or a Screener extract. */
  origin?: 'stockanalysis' | 'openrouter' | 'ai' | 'screener' | string;
  source?: string;
  sourceLabel?: string | null;
  /** StockAnalysis summary page URL (when the read came from there). */
  sourceUrl?: string | null;
  /** "Q2 FY27" when known (StockAnalysis heading / derived from call date). */
  quarter?: string | null;
  /** Structured summary blocks (StockAnalysis / AI fallback). */
  sections?: ConcallSection[];
  slidesUrl?: string | null;
  reportUrl?: string | null;
  updatedAt?: string | null;
}

export interface ConcallImpact {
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

export interface ConcallEntry {
  generatedAt?: string;
  symbol: string;
  name: string;
  checkedAt: string;
  readAt: string | null;
  latest: ConcallBrief | null;
  prior: ConcallBrief | null;
  calls?: ConcallBrief[];
  /** Quarterly investor presentation for the latest call (the deck behind "Read quarterly report"). */
  quarterly?: { label: string; url: string; period: string | null } | null;
  annual: { label: string; url: string; year: string | null; summary: string; highlights: string[] } | null;
  rating: { label: string; url: string; date: string | null; action: string; summary: string } | null;
  announcements: { title: string; url: string; date: string | null; summary: string }[];
  impacts: ConcallImpact[];
  newsMatches: { title: string; source: string; url: string; publishedAt: string; overlap: string; aroundFiling: boolean }[];
  transcriptUrl: string | null;
}

export interface HistoryRow {
  t: number;
  o: number;
  h: number;
  l: number;
  c: number;
  v: number;
}

// ---- Management analysis (scripts/ci/management.ts -> analysis.json) ----

export interface ManagementFlag {
  key: string;
  label: string;
  severity: 'good' | 'warn' | 'bad';
}

export interface LegalCase {
  kind: 'criminal' | 'civil' | 'regulatory' | 'other';
  title: string;
  source: string;
  url: string;
  date: string | null;
}

export interface MgmtAnalysis {
  score: number;
  grade: string;
  thesis: string;
  founders: { name: string; role: string }[];
  checks: ManagementFlag[];
  cases: LegalCase[];
  updatedAt: string;
}