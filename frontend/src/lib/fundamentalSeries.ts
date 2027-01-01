import type { HistoryRow, ScreenerTable, ScreenerView, StockAnalysis } from '../types';
import type { GlobalFinancials } from './globalAsset';

export type FundamentalRatioKey = 'pe' | 'pb' | 'ps' | 'evEbitda' | 'mcapSales';
export type RatioRange = '1y' | '5y' | '10y' | 'max';

export interface FundamentalYear {
  label: string;
  date: string;
  sales: number | null;
  operatingProfit: number | null;
  netProfit: number | null;
  eps: number | null;
  netWorth: number | null;
  debt: number | null;
  ebitda: number | null;
  shares: number | null;
  opm: number | null;
  npm: number | null;
}

export interface RatioPoint {
  t: number;
  v: number;
}

export interface RatioSeries {
  key: FundamentalRatioKey;
  label: string;
  points: RatioPoint[];
  current: number | null;
  avg5y: number | null;
  min: number | null;
  max: number | null;
}

export interface FundamentalSeries {
  years: FundamentalYear[];
  price: { t: number; c: number }[];
  ratios: Record<FundamentalRatioKey, RatioSeries>;
  /** Latest annual/TTM row used for the current valuation. */
  latest: FundamentalYear | null;
  /** ISO currency for the money axis and sales bars. */
  currency: 'INR' | 'USD' | string;
}

const RATIO_LABELS: Record<FundamentalRatioKey, string> = {
  pe: 'P/E',
  pb: 'P/B',
  ps: 'P/S',
  evEbitda: 'EV/EBITDA',
  mcapSales: 'Mkt Cap / Sales',
};

const num = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);

function rowValue(table: ScreenerTable | null | undefined, key: string, index: number): number | null {
  const row = table?.rows?.find((r) => r.key === key);
  return num(row?.values?.[index]);
}

/** Banks/NBFCs publish Revenue / Financing profit / Financing margin instead
 *  of Sales / Operating profit / OPM. Use the canonical row that exists so
 *  the same chart works across sectors. */
function rowValueAny(
  table: ScreenerTable | null | undefined,
  keys: string[],
  index: number,
): number | null {
  for (const key of keys) {
    const value = rowValue(table, key, index);
    if (value !== null) return value;
  }
  return null;
}

const SALES_KEYS = ['sales', 'revenue', 'income', 'gross premium', 'premium earned'];
const OPERATING_PROFIT_KEYS = ['operating profit', 'financing profit', 'operating income'];
const OPM_KEYS = ['opm', 'financing margin', 'operating margin'];
const BORROWING_KEYS = ['borrowings', 'borrowing'];

function yearLabel(date: string): string {
  if (date === 'TTM') return 'TTM';
  const year = Number(date.slice(0, 4));
  return Number.isFinite(year) ? `FY${String(year).slice(-2)}` : date;
}

function findYear(years: FundamentalYear[], date: string): FundamentalYear {
  // Use the latest annual report that was actually available on this date.
  // After the last annual report, use TTM so the current point reflects the
  // trailing twelve months rather than last year's numbers.
  const annualYears = years.filter((y) => y.date !== 'TTM');
  const lastAnnual = annualYears[annualYears.length - 1];
  if (lastAnnual && date >= lastAnnual.date) {
    return years.find((y) => y.date === 'TTM') ?? lastAnnual;
  }
  const annual = annualYears.filter((y) => y.date <= date);
  return annual.length ? annual[annual.length - 1] : annualYears[0] ?? years[0];
}

function series(
  key: FundamentalRatioKey,
  points: RatioPoint[],
  lastTs: number,
): RatioSeries {
  const clean = points.filter((p) => Number.isFinite(p.v) && p.v > 0 && p.v < 1000);
  const fiveYearsAgo = lastTs - 5 * 365 * 86_400_000;
  const recent = clean.filter((p) => p.t >= fiveYearsAgo);
  const avg5y = recent.length
    ? recent.reduce((a, p) => a + p.v, 0) / recent.length
    : null;
  return {
    key,
    label: RATIO_LABELS[key],
    points: clean,
    current: clean.length ? clean[clean.length - 1].v : null,
    avg5y,
    min: clean.length ? Math.min(...clean.map((p) => p.v)) : null,
    max: clean.length ? Math.max(...clean.map((p) => p.v)) : null,
  };
}

export function filterByRange<T extends { t: number }>(points: T[], range: RatioRange, lastTs: number): T[] {
  if (range === 'max') return points;
  const days = range === '1y' ? 365 : range === '5y' ? 5 * 365 : 10 * 365;
  const cutoff = lastTs - days * 86_400_000;
  return points.filter((p) => p.t >= cutoff);
}

/**
 * Build valuation history from the reported annual statements + monthly price
 * closes. Per-share ratios use shares implied by equity capital / face value,
 * so buybacks and issuance move the denominator the same way the filing does.
 *
 * EV is market cap + borrowings. The Screener balance-sheet table does not
 * publish a clean cash line, so cash is not subtracted — the chart is labelled
 * accordingly rather than pretending to be a precise EV.
 */
export function buildFundamentalSeries(
  analysis: StockAnalysis | null | undefined,
  priceRows: HistoryRow[],
  basisView?: 'consolidated' | 'standalone',
): FundamentalSeries | null {
  const financials = analysis?.financials;
  if (!analysis || !financials) return null;
  const view: ScreenerView | undefined =
    (basisView ? financials.views[basisView] : undefined) ??
    financials.views[financials.defaultView] ??
    Object.values(financials.views).find((v) => v?.exists);
  if (!view?.pl?.years?.length) return null;

  const pl = view.pl;
  const bs = view.bs;
  const yearsRaw = pl.years;
  const snapshot = view.snapshot;
  const price = num(analysis.price) ?? num(snapshot?.price) ?? 0;
  const currentShares =
    price > 0 && num(analysis.marketCap) != null ? (num(analysis.marketCap) as number) / price : null;
  const faceValue = num(snapshot?.faceValue);
  // Banks/NBFCs show Revenue - Interest - Expenses as "Financing profit",
  // which is usually negative; other income is the operating offset. EBITDA
  // for a lender is financing profit + other income.
  const lender = (pl.rows ?? []).some((row) => row.key === 'financing profit');

  const years: FundamentalYear[] = yearsRaw.map((date, i) => {
    const equityCapital = rowValue(bs, 'equity capital', i);
    const reserves = rowValue(bs, 'reserves', i);
    const netWorth =
      equityCapital != null || reserves != null ? (equityCapital ?? 0) + (reserves ?? 0) : null;
    const shares =
      equityCapital != null && faceValue != null && faceValue > 0
        ? (equityCapital * 1e7) / faceValue
        : currentShares;
    const sales = rowValueAny(pl, SALES_KEYS, i);
    const rawOperating = rowValueAny(pl, OPERATING_PROFIT_KEYS, i);
    const otherIncome = rowValue(pl, 'other income', i);
    const operatingProfit =
      lender && (rawOperating != null || otherIncome != null)
        ? (rawOperating ?? 0) + (otherIncome ?? 0)
        : rawOperating;
    const netProfit = rowValue(pl, 'net profit', i);
    const epsRow = rowValue(pl, 'eps', i);
    const eps = epsRow != null && epsRow > 0 ? epsRow : netProfit != null && shares ? (netProfit * 1e7) / shares : null;
    const debt = rowValueAny(bs, BORROWING_KEYS, i);
    const opmRow = rowValueAny(pl, OPM_KEYS, i);
    const opm = lender
      ? (sales && operatingProfit != null ? (operatingProfit / sales) * 100 : null)
      : (opmRow ?? (sales && operatingProfit != null ? (operatingProfit / sales) * 100 : null));
    const npm = sales && netProfit != null ? (netProfit / sales) * 100 : null;
    return {
      label: yearLabel(date),
      date,
      sales,
      operatingProfit,
      netProfit,
      eps,
      netWorth,
      debt,
      ebitda: operatingProfit,
      shares,
      opm,
      npm,
    };
  });

  return buildFromYears(years, priceRows, 'INR', currentShares);
}

/**
 * Shared monthly ratio engine. `years` are in crore-equivalent units (1e7 of
 * the local currency), which keeps the Indian Screener tables and Yahoo's
 * dollar statements on the same formula.
 */
function buildFromYears(
  years: FundamentalYear[],
  priceRows: HistoryRow[],
  currency: string,
  fallbackShares: number | null,
): FundamentalSeries | null {
  const pricePoints = priceRows
    .filter((r) => Number.isFinite(r.c) && r.c > 0)
    .map((r) => ({ t: r.t * 1000, c: r.c }));
  if (!pricePoints.length) return null;
  const latestPriceTs = pricePoints[pricePoints.length - 1].t;

  const points: Record<FundamentalRatioKey, RatioPoint[]> = {
    pe: [],
    pb: [],
    ps: [],
    evEbitda: [],
    mcapSales: [],
  };
  // Do not back-fill FY15 fundamentals into 2002 prices. Ratio history starts
  // with the first reported year we actually have.
  const firstAnnualDate = years.find((y) => y.date !== 'TTM')?.date ?? '';

  for (const p of pricePoints) {
    const date = new Date(p.t).toISOString().slice(0, 10);
    if (firstAnnualDate && date < firstAnnualDate) continue;
    const y = findYear(years, date);
    const shares = y.shares ?? fallbackShares;
    if (!shares || shares <= 0) continue;
    const bvps = y.netWorth != null ? (y.netWorth * 1e7) / shares : null;
    const pe = y.eps != null && y.eps > 0 ? p.c / y.eps : null;
    const pb = bvps != null && bvps > 0 ? p.c / bvps : null;
    const ps = y.sales != null && y.sales > 0 ? (p.c * shares) / (y.sales * 1e7) : null;
    const evEbitda =
      y.ebitda != null && y.ebitda > 0
        ? (p.c * shares + (y.debt ?? 0) * 1e7) / (y.ebitda * 1e7)
        : null;
    if (pe != null) points.pe.push({ t: p.t, v: pe });
    if (pb != null) points.pb.push({ t: p.t, v: pb });
    if (ps != null) points.ps.push({ t: p.t, v: ps });
    if (evEbitda != null) points.evEbitda.push({ t: p.t, v: evEbitda });
    if (ps != null) points.mcapSales.push({ t: p.t, v: ps });
  }

  const latest = years[years.length - 1] ?? null;
  return {
    years,
    price: pricePoints,
    latest,
    currency,
    ratios: {
      pe: series('pe', points.pe, latestPriceTs),
      pb: series('pb', points.pb, latestPriceTs),
      ps: series('ps', points.ps, latestPriceTs),
      evEbitda: series('evEbitda', points.evEbitda, latestPriceTs),
      mcapSales: series('mcapSales', points.mcapSales, latestPriceTs),
    },
  };
}

/** Yahoo annual income statements for US stocks/ETFs. Yahoo publishes about
 *  four years; the page labels that honestly instead of claiming 10Y. */
export function buildYahooFundamentalSeries(
  financials: GlobalFinancials | null | undefined,
  priceRows: HistoryRow[],
): FundamentalSeries | null {
  if (!financials?.years?.length) return null;
  const years: FundamentalYear[] = financials.years.map((y) => {
    const sales = y.revenue != null ? y.revenue / 1e7 : null;
    const operatingProfit = y.operatingIncome != null ? y.operatingIncome / 1e7 : null;
    const netProfit = y.netIncome != null ? y.netIncome / 1e7 : null;
    return {
      label: y.label,
      date: y.date,
      sales,
      operatingProfit,
      netProfit,
      eps: y.eps,
      netWorth: null,
      debt: financials.debt != null ? financials.debt / 1e7 : null,
      ebitda: operatingProfit,
      shares: y.shares ?? financials.shares,
      opm: sales && operatingProfit != null ? (operatingProfit / sales) * 100 : null,
      npm: sales && netProfit != null ? (netProfit / sales) * 100 : null,
    };
  });
  return buildFromYears(years, priceRows, 'USD', financials.shares);
}
