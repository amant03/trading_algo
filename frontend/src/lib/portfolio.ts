// Personal portfolio holdings, valuation and the portfolio-level model check.
//
// Holdings are device-local and keyed per profile, mirroring the watchlist.
// Scores reuse buildOverallBreakdown so a stock carries the same six inputs and
// weights here as it does on Stock Insights and the Screener. The portfolio
// score is the current-value-weighted mean of the holdings that have a score.

import { decodeEntities } from '../format';
import type { Instrument, NewsArticle, Snapshot, StockAnalysis } from '../types';
import type { TechRow } from './lenses';
import type { SectorAnalysis } from './sectorAnalysis';
import type { CreditRatingRecord } from './creditRatings';
import { buildOverallBreakdown, type OverallBreakdown } from './overallRanking';
import { OVERALL_WEIGHTS, overallScoreLabel, scoreReadout } from './insightScore';

export const PORTFOLIO_KEY_PREFIX = 'tradealgo.portfolio.v1';
export const PORTFOLIO_VERSION = 1;
export const MAX_PORTFOLIO_HOLDINGS = 100;
export const MAX_PORTFOLIO_NOTES = 240;

const PORTFOLIO_SYMBOL_RE = /^[A-Z0-9][A-Z0-9&-]{0,19}$/;

export interface PortfolioStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export interface PortfolioHolding {
  symbol: string;
  quantity: number;
  avgBuyPrice: number;
  buyDate?: string;
  notes?: string;
  /** Optional display fallbacks used by built-in sample portfolios. */
  name?: string;
  sector?: string;
  addedAt: number;
  updatedAt: number;
}

export interface PortfolioHoldingInput {
  symbol: string;
  quantity: number | string;
  avgBuyPrice: number | string;
  buyDate?: string | null;
  notes?: string | null;
}

export type PortfolioField = 'symbol' | 'quantity' | 'avgBuyPrice' | 'buyDate' | 'notes';

export interface HoldingValidation {
  ok: boolean;
  holding?: PortfolioHolding;
  errors: Partial<Record<PortfolioField, string>>;
}

export type PortfolioAction = 'Buy' | 'Hold' | 'Sell';

export type PortfolioComponentKey =
  | 'technical'
  | 'fundamental'
  | 'credit'
  | 'news'
  | 'guidance'
  | 'sector';

export const PORTFOLIO_COMPONENTS: {
  key: PortfolioComponentKey;
  label: string;
  weight: number;
}[] = [
  { key: 'technical', label: 'Technical', weight: OVERALL_WEIGHTS.technical },
  { key: 'fundamental', label: 'Fundamental', weight: OVERALL_WEIGHTS.fundamental },
  { key: 'credit', label: 'Credit ratings', weight: OVERALL_WEIGHTS.credit },
  { key: 'news', label: 'News tone', weight: OVERALL_WEIGHTS.news },
  { key: 'guidance', label: 'Management guidance', weight: OVERALL_WEIGHTS.guidance },
  { key: 'sector', label: 'Sector trend', weight: OVERALL_WEIGHTS.sector },
];

export interface PortfolioDataContext {
  fundamentals: Record<string, StockAnalysis>;
  techRows: readonly TechRow[];
  sectorAnalysis: SectorAnalysis | null;
  newsBySymbol: Record<string, NewsArticle[]>;
  creditRatings?: Record<string, CreditRatingRecord> | null;
  snapshots?: Record<string, Snapshot>;
  instruments?: readonly Instrument[];
}

export interface PortfolioHoldingView {
  holding: PortfolioHolding;
  symbol: string;
  name: string;
  sector: string;
  /** Market price when available; null means the row is valued at cost. */
  price: number | null;
  priceIsLive: boolean;
  pricedAtCost: boolean;
  changePct: number | null;
  invested: number;
  currentValue: number;
  pnl: number;
  pnlPct: number;
  dayChange: number | null;
  weightPct: number;
  breakdown: OverallBreakdown;
  overall: number | null;
  overallLabel: string;
  shortTerm: number | null;
  shortTermLabel: string;
  longTerm: number | null;
  longTermLabel: string;
  action: PortfolioAction;
  actionReason: string;
  hasModelScore: boolean;
}

export interface PortfolioSectorWeight {
  sector: string;
  value: number;
  weightPct: number;
}

export interface PortfolioView {
  holdings: PortfolioHoldingView[];
  invested: number;
  currentValue: number;
  pnl: number;
  pnlPct: number;
  dayChange: number | null;
  dayChangePct: number | null;
  overall: number | null;
  overallLabel: string;
  shortTerm: number | null;
  shortTermLabel: string;
  longTerm: number | null;
  longTermLabel: string;
  components: Record<PortfolioComponentKey, number | null>;
  componentCoverage: Record<PortfolioComponentKey, number>;
  scoredHoldings: number;
  actionCounts: { buy: number; hold: number; sell: number };
  sectors: PortfolioSectorWeight[];
}

function browserPortfolioStorage(): PortfolioStorage | null {
  try {
    if (typeof localStorage === 'undefined') return null;
    return localStorage;
  } catch {
    return null;
  }
}

export function portfolioStorageKey(userId: number | null): string {
  return `${PORTFOLIO_KEY_PREFIX}.${userId == null ? 'guest' : `u${userId}`}`;
}

export function normalizePortfolioSymbol(value: unknown): string {
  return String(value ?? '')
    .trim()
    .toUpperCase()
    .replace(/^(NSE|BSE):/, '');
}

function parseNumericInput(value: unknown): number | null {
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  if (typeof value !== 'string') return null;
  const text = value.trim().replace(/,/g, '');
  if (!text) return null;
  const n = Number(text);
  return Number.isFinite(n) ? n : null;
}

export function isValidIsoDate(value: string): boolean {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (year < 1900 || month < 1 || month > 12 || day < 1 || day > 31) return false;
  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  );
}

export function validateHoldingInput(
  input: PortfolioHoldingInput,
  options: { now?: number; previous?: PortfolioHolding } = {},
): HoldingValidation {
  const errors: Partial<Record<PortfolioField, string>> = {};

  const symbol = normalizePortfolioSymbol(input.symbol);
  if (!symbol) {
    errors.symbol = 'Enter a stock symbol.';
  } else if (!PORTFOLIO_SYMBOL_RE.test(symbol)) {
    errors.symbol = 'Enter a valid NSE or BSE symbol, such as RELIANCE or M&M.';
  }

  const quantity = parseNumericInput(input.quantity);
  if (quantity == null) {
    errors.quantity = 'Enter the number of shares you own.';
  } else if (!Number.isInteger(quantity) || quantity <= 0) {
    errors.quantity = 'Quantity must be a whole number greater than 0.';
  } else if (quantity > 1_000_000_000) {
    errors.quantity = 'Quantity is too large.';
  }

  const avgBuyPrice = parseNumericInput(input.avgBuyPrice);
  if (avgBuyPrice == null) {
    errors.avgBuyPrice = 'Enter your average buy price.';
  } else if (avgBuyPrice <= 0) {
    errors.avgBuyPrice = 'Average buy price must be greater than 0.';
  } else if (avgBuyPrice > 1_000_000_000) {
    errors.avgBuyPrice = 'Average buy price is too large.';
  }

  let buyDate: string | undefined;
  if (input.buyDate != null) {
    const raw = String(input.buyDate).trim();
    if (raw) {
      if (!isValidIsoDate(raw)) errors.buyDate = 'Use a valid date.';
      else buyDate = raw;
    }
  }

  let notes: string | undefined;
  if (input.notes != null) {
    const raw = String(input.notes).trim();
    if (raw.length > MAX_PORTFOLIO_NOTES) {
      errors.notes = `Keep notes to ${MAX_PORTFOLIO_NOTES} characters or fewer.`;
    } else if (raw) {
      notes = raw;
    }
  }

  if (Object.keys(errors).length) return { ok: false, errors };

  const now = typeof options.now === 'number' && Number.isFinite(options.now) ? options.now : Date.now();
  const holding: PortfolioHolding = {
    symbol,
    quantity: quantity as number,
    avgBuyPrice: avgBuyPrice as number,
    ...(buyDate ? { buyDate } : {}),
    ...(notes ? { notes } : {}),
    addedAt: options.previous?.addedAt ?? now,
    updatedAt: now,
  };
  return { ok: true, holding, errors };
}

function sanitizeStoredHolding(raw: unknown, now: number): PortfolioHolding | null {
  if (!raw || typeof raw !== 'object') return null;
  const rec = raw as Record<string, unknown>;
  const result = validateHoldingInput(
    {
      symbol: typeof rec.symbol === 'string' ? rec.symbol : '',
      quantity:
        typeof rec.quantity === 'number' || typeof rec.quantity === 'string' ? rec.quantity : '',
      avgBuyPrice:
        typeof rec.avgBuyPrice === 'number' || typeof rec.avgBuyPrice === 'string'
          ? rec.avgBuyPrice
          : '',
      buyDate: typeof rec.buyDate === 'string' ? rec.buyDate : undefined,
      notes: typeof rec.notes === 'string' ? rec.notes : undefined,
    },
    { now },
  );
  if (!result.ok || !result.holding) return null;
  const holding = result.holding;
  if (typeof rec.addedAt === 'number' && Number.isFinite(rec.addedAt) && rec.addedAt > 0) {
    holding.addedAt = rec.addedAt;
  }
  if (typeof rec.updatedAt === 'number' && Number.isFinite(rec.updatedAt) && rec.updatedAt > 0) {
    holding.updatedAt = rec.updatedAt;
  }
  return holding;
}

function sanitizeHoldings(list: readonly unknown[], now: number): PortfolioHolding[] {
  const bySymbol = new Map<string, PortfolioHolding>();
  for (const raw of list.slice(0, MAX_PORTFOLIO_HOLDINGS * 4)) {
    const holding = sanitizeStoredHolding(raw, now);
    if (holding) bySymbol.set(holding.symbol, holding);
  }
  return [...bySymbol.values()].slice(0, MAX_PORTFOLIO_HOLDINGS);
}

export function loadPortfolio(
  userId: number | null,
  storage: PortfolioStorage | null = browserPortfolioStorage(),
  now = Date.now(),
): PortfolioHolding[] {
  if (!storage) return [];
  let raw: string | null = null;
  try {
    raw = storage.getItem(portfolioStorageKey(userId));
  } catch {
    return [];
  }
  if (!raw) return [];
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return [];
  }
  const list = Array.isArray(parsed)
    ? parsed
    : parsed && typeof parsed === 'object' && Array.isArray((parsed as { holdings?: unknown }).holdings)
      ? (parsed as { holdings: unknown[] }).holdings
      : [];
  return sanitizeHoldings(list, now);
}

export function savePortfolio(
  userId: number | null,
  holdings: readonly PortfolioHolding[],
  storage: PortfolioStorage | null = browserPortfolioStorage(),
  now = Date.now(),
): boolean {
  if (!storage) return false;
  try {
    const clean = sanitizeHoldings(holdings, now);
    storage.setItem(
      portfolioStorageKey(userId),
      JSON.stringify({ version: PORTFOLIO_VERSION, updatedAt: now, holdings: clean }),
    );
    return true;
  } catch {
    return false;
  }
}

export function upsertHolding(
  holdings: readonly PortfolioHolding[],
  holding: PortfolioHolding,
): PortfolioHolding[] {
  const symbol = normalizePortfolioSymbol(holding.symbol);
  const next = holdings.filter((item) => item.symbol !== symbol);
  next.push({ ...holding, symbol });
  return next;
}

export function removeHolding(
  holdings: readonly PortfolioHolding[],
  symbol: string,
): PortfolioHolding[] {
  const key = normalizePortfolioSymbol(symbol);
  return holdings.filter((item) => item.symbol !== key);
}

/** Merge guest holdings into a profile without overwriting entries the profile already has. */
export function mergePortfolioHoldings(
  existing: readonly PortfolioHolding[],
  incoming: readonly PortfolioHolding[],
): PortfolioHolding[] {
  const seen = new Set(existing.map((item) => item.symbol));
  const out = [...existing];
  for (const item of incoming) {
    if (seen.has(item.symbol)) continue;
    seen.add(item.symbol);
    out.push(item);
  }
  return out.slice(0, MAX_PORTFOLIO_HOLDINGS);
}

export function modelActionForScore(overall: number | null): PortfolioAction {
  if (overall == null) return 'Hold';
  if (overall >= 58) return 'Buy';
  if (overall >= 45) return 'Hold';
  return 'Sell';
}

export function modelCheckFromBreakdown(breakdown: OverallBreakdown): {
  action: PortfolioAction;
  reason: string;
  hasModelScore: boolean;
} {
  if (breakdown.overall == null) {
    return {
      action: 'Hold',
      reason: 'No model score yet · inputs unavailable',
      hasModelScore: false,
    };
  }
  const overall = Math.round(breakdown.overall);
  const label = breakdown.label ?? overallScoreLabel(overall);
  const horizons: string[] = [];
  if (breakdown.technical != null) horizons.push(`short ${Math.round(breakdown.technical)}`);
  if (breakdown.fundamental != null) horizons.push(`long ${Math.round(breakdown.fundamental)}`);
  return {
    action: modelActionForScore(overall),
    reason: `${label} · ${overall}/100${horizons.length ? ` · ${horizons.join(' · ')}` : ''}`,
    hasModelScore: true,
  };
}

function finite(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

function finitePositive(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : null;
}

function cleanText(value: unknown): string {
  if (typeof value !== 'string') return '';
  return decodeEntities(value).replace(/\s+/g, ' ').trim();
}

function componentScore(breakdown: OverallBreakdown, key: PortfolioComponentKey): number | null {
  return key === 'sector' ? breakdown.sectorScore : breakdown[key];
}

function valueWeightedMean(
  items: { weight: number; value: number | null }[],
): { score: number | null; count: number } {
  let weight = 0;
  let sum = 0;
  let count = 0;
  for (const item of items) {
    if (item.weight <= 0 || item.value == null || !Number.isFinite(item.value)) continue;
    weight += item.weight;
    sum += item.value * item.weight;
    count += 1;
  }
  return { score: weight > 0 ? Math.round(sum / weight) : null, count };
}

function emptyComponents(): Record<PortfolioComponentKey, number | null> {
  return {
    technical: null,
    fundamental: null,
    credit: null,
    news: null,
    guidance: null,
    sector: null,
  };
}

function emptyCoverage(): Record<PortfolioComponentKey, number> {
  return {
    technical: 0,
    fundamental: 0,
    credit: 0,
    news: 0,
    guidance: 0,
    sector: 0,
  };
}

export function buildPortfolioView(
  holdings: readonly PortfolioHolding[],
  context: PortfolioDataContext,
): PortfolioView {
  const techBySymbol = new Map<string, TechRow>();
  for (const row of context.techRows ?? []) {
    const sym = normalizePortfolioSymbol(row.symbol);
    if (sym) techBySymbol.set(sym, row);
  }
  const instrumentBySymbol = new Map<string, Instrument>();
  for (const item of context.instruments ?? []) {
    const sym = normalizePortfolioSymbol(item.symbol);
    if (sym) instrumentBySymbol.set(sym, item);
  }
  const sectorRows = context.sectorAnalysis?.sectors ?? [];
  const sectorNames = new Map<string, string>();
  for (const row of sectorRows) sectorNames.set(row.slug, row.name);

  const baseRows = holdings.map((holding) => {
    const symbol = normalizePortfolioSymbol(holding.symbol);
    const snapshot = context.snapshots?.[symbol];
    const analysis = context.fundamentals?.[symbol];
    const tech = techBySymbol.get(symbol);
    const instrument = instrumentBySymbol.get(symbol);
    const slug = context.sectorAnalysis?.symbolSectors?.[symbol];
    const sectorName = slug ? sectorNames.get(slug) ?? '' : '';
    const sector =
      cleanText(sectorName) ||
      cleanText(analysis?.sector) ||
      cleanText(tech?.sector) ||
      cleanText(instrument?.sector) ||
      cleanText(holding.sector) ||
      'Other';
    const name =
      cleanText(analysis?.name) ||
      cleanText(tech?.name) ||
      cleanText(instrument?.name) ||
      cleanText(holding.name) ||
      symbol;

    const livePrice = finitePositive(snapshot?.price);
    const referencePrice =
      finitePositive(analysis?.price) ??
      finitePositive(tech?.price) ??
      finitePositive(instrument?.basePrice);
    const price = livePrice ?? referencePrice;
    const pricedAtCost = price == null;
    const valuationPrice = price ?? holding.avgBuyPrice;
    const changePct = finite(snapshot?.changePct) ?? finite(tech?.changePct);
    const breakdown = buildOverallBreakdown({
      symbol,
      analysis,
      techRow: tech,
      sectorAnalysis: context.sectorAnalysis,
      newsArticles: context.newsBySymbol?.[symbol] ?? [],
      creditRating: context.creditRatings?.[symbol] ?? null,
    });
    const check = modelCheckFromBreakdown(breakdown);
    const invested = holding.quantity * holding.avgBuyPrice;
    const currentValue = holding.quantity * valuationPrice;
    const pnl = currentValue - invested;
    const dayChange =
      price != null && changePct != null && changePct > -100
        ? currentValue - currentValue / (1 + changePct / 100)
        : null;
    const overallRead = scoreReadout(breakdown.overall);
    const shortRead = scoreReadout(breakdown.technical);
    const longRead = scoreReadout(breakdown.fundamental);

    return {
      holding,
      symbol,
      name,
      sector,
      price,
      priceIsLive: livePrice != null,
      pricedAtCost,
      changePct,
      invested,
      currentValue,
      pnl,
      pnlPct: invested > 0 ? (pnl / invested) * 100 : 0,
      dayChange,
      weightPct: 0,
      breakdown,
      overall: breakdown.overall,
      overallLabel: overallRead.label,
      shortTerm: breakdown.technical,
      shortTermLabel: shortRead.label,
      longTerm: breakdown.fundamental,
      longTermLabel: longRead.label,
      action: check.action,
      actionReason: check.reason,
      hasModelScore: check.hasModelScore,
    } satisfies PortfolioHoldingView;
  });

  const totalValue = baseRows.reduce((sum, item) => sum + item.currentValue, 0);
  const totalInvested = baseRows.reduce((sum, item) => sum + item.invested, 0);
  const totalPnl = totalValue - totalInvested;
  const rows: PortfolioHoldingView[] = baseRows.map((item) => ({
    ...item,
    weightPct: totalValue > 0 ? (item.currentValue / totalValue) * 100 : 0,
  }));

  const weighted = (pick: (row: PortfolioHoldingView) => number | null) =>
    valueWeightedMean(rows.map((row) => ({ weight: row.currentValue, value: pick(row) })));

  const overall = weighted((row) => row.overall);
  const shortTerm = weighted((row) => row.shortTerm);
  const longTerm = weighted((row) => row.longTerm);
  const components = emptyComponents();
  const componentCoverage = emptyCoverage();
  for (const component of PORTFOLIO_COMPONENTS) {
    const result = weighted((row) => componentScore(row.breakdown, component.key));
    components[component.key] = result.score;
    componentCoverage[component.key] = result.count;
  }

  const dayValues = rows
    .map((row) => row.dayChange)
    .filter((value): value is number => value != null && Number.isFinite(value));
  const dayChange = dayValues.length ? dayValues.reduce((sum, value) => sum + value, 0) : null;
  const previousValue = dayChange != null ? totalValue - dayChange : null;
  const dayChangePct =
    dayChange != null && previousValue != null && previousValue > 0
      ? (dayChange / previousValue) * 100
      : null;

  const sectorMap = new Map<string, number>();
  for (const row of rows) {
    sectorMap.set(row.sector, (sectorMap.get(row.sector) ?? 0) + row.currentValue);
  }
  const sectors: PortfolioSectorWeight[] = [...sectorMap.entries()]
    .map(([sector, value]) => ({
      sector,
      value,
      weightPct: totalValue > 0 ? (value / totalValue) * 100 : 0,
    }))
    .sort((a, b) => b.value - a.value || a.sector.localeCompare(b.sector));

  const actionCounts = { buy: 0, hold: 0, sell: 0 };
  for (const row of rows) {
    if (row.action === 'Buy') actionCounts.buy += 1;
    else if (row.action === 'Sell') actionCounts.sell += 1;
    else actionCounts.hold += 1;
  }

  const overallRead = scoreReadout(overall.score);
  const shortRead = scoreReadout(shortTerm.score);
  const longRead = scoreReadout(longTerm.score);

  return {
    holdings: rows,
    invested: totalInvested,
    currentValue: totalValue,
    pnl: totalPnl,
    pnlPct: totalInvested > 0 ? (totalPnl / totalInvested) * 100 : 0,
    dayChange,
    dayChangePct,
    overall: overall.score,
    overallLabel: overallRead.label,
    shortTerm: shortTerm.score,
    shortTermLabel: shortRead.label,
    longTerm: longTerm.score,
    longTermLabel: longRead.label,
    components,
    componentCoverage,
    scoredHoldings: overall.count,
    actionCounts,
    sectors,
  };
}
