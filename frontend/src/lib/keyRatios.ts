import type { ScreenerView, StockAnalysis } from '../types';

export interface RsiSource {
  r14: number | null;
}

export interface KeyRatioContext {
  latestFy: string | null;
  hasAnnualStatements: boolean;
  growthBasis: string;
  statementBasis: string;
  returnBasis: string;
  epsBasis: string;
  bookValueBasis: string;
  debtToEquityBasis: string;
  epsGrowth: number | null;
  epsGrowthBasis: string;
  epsGrowth1y: number | null;
  epsGrowth3y: number | null;
  epsGrowth5y: number | null;
  grahamNumber: number | null;
  grahamBasis: string;
  debtToEquity: number | null;
  rsi14: number | null;
  rsiBasis: string;
}

function finite(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

/** Turn a fiscal year-end date (2026-03-31) into the Indian FY label (FY26). */
export function fiscalYearLabel(year: string | null | undefined): string | null {
  if (!year) return null;
  const match = /^(\d{4})-(\d{2})-\d{2}$/.exec(year);
  if (!match) return year === 'TTM' ? 'TTM' : null;
  const calendarYear = Number(match[1]);
  const month = Number(match[2]);
  const fyYear = month >= 4 ? calendarYear + 1 : calendarYear;
  return `FY${String(fyYear).slice(-2)}`;
}

function annualEpsSeries(view: ScreenerView | null): { year: string; eps: number }[] {
  if (!view) return [];
  const pl = view.pl;
  const out: { year: string; eps: number }[] = [];
  if (pl) {
    const row =
      pl.rows.find((item) => item.key === 'eps' || /^eps\b/i.test(item.label)) ??
      pl.rows.find((item) => /\beps\b/i.test(item.label));
    if (row) {
      pl.years.forEach((year, index) => {
        if (!/^\d{4}-\d{2}-\d{2}$/.test(year)) return;
        const value = finite(row.values[index]);
        if (value !== null) out.push({ year, eps: value });
      });
    }
  }
  if (!out.length && view.derived?.byYear?.length) {
    for (const entry of view.derived.byYear) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(entry.year)) continue;
      const value = finite(entry.eps);
      if (value !== null) out.push({ year: entry.year, eps: value });
    }
  }
  return out.sort((a, b) => a.year.localeCompare(b.year));
}

function annualEpsGrowth(view: ScreenerView | null): number | null {
  const series = annualEpsSeries(view);
  if (series.length < 2) return null;
  const latest = series[series.length - 1];
  const previous = series[series.length - 2];
  if (previous.eps <= 0) return null;
  const growth = ((latest.eps - previous.eps) / previous.eps) * 100;
  return Number.isFinite(growth) ? growth : null;
}

/** Compounded annual EPS growth over N years, anchored on the latest filing
 *  and the filing exactly N fiscal years earlier. 1Y is the plain YoY change;
 *  3Y/5Y are CAGRs. Non-positive bases or negative endpoints have no
 *  meaningful compounded growth, so leave them blank. */
function annualEpsGrowthOverYears(
  series: { year: string; eps: number }[],
  years: number,
): number | null {
  if (series.length < 2) return null;
  const latest = series[series.length - 1];
  const latestYear = Number(latest.year.slice(0, 4));
  const base = series.find((entry) => Number(entry.year.slice(0, 4)) === latestYear - years);
  if (!base || !(base.eps > 0)) return null;
  if (years === 1) {
    const growth = ((latest.eps - base.eps) / base.eps) * 100;
    return Number.isFinite(growth) ? growth : null;
  }
  if (!(latest.eps > 0)) return null;
  const cagr = (Math.pow(latest.eps / base.eps, 1 / years) - 1) * 100;
  return Number.isFinite(cagr) ? cagr : null;
}

/**
 * Key ratios shown on the Overview and Fundamentals tabs use different source
 * bases: Screener annual statements, Screener's TTM strip, Yahoo trailing /
 * quarterly YoY data, and the daily RSI series. Label each derived value with
 * the period it actually uses so the UI never presents them as interchangeable.
 */
export function deriveKeyRatios(
  analysis: StockAnalysis,
  tech?: RsiSource | null,
  basisView?: 'consolidated' | 'standalone',
): KeyRatioContext {
  const viewKey = basisView ?? analysis.financials?.defaultView;
  const view = analysis.financials?.views[viewKey ?? 'consolidated'] ?? null;
  const derived = view?.derived ?? null;
  const m = analysis.metrics;
  const hasAnnualStatements = Boolean(derived);
  const latestFy = fiscalYearLabel(derived?.latestYear);
  const annualBasis = latestFy ? `${latestFy} YoY` : 'Annual YoY';
  const growthBasis = hasAnnualStatements ? annualBasis : 'Quarterly YoY';
  const statementBasis = hasAnnualStatements ? latestFy ?? 'Latest FY' : 'TTM';
  const returnBasis = 'TTM';
  const epsBasis = hasAnnualStatements ? latestFy ?? 'Latest FY' : 'TTM';
  const bookValueBasis = analysis.financials ? latestFy ?? 'Latest FY' : 'Latest quarter';

  const epsSeries = annualEpsSeries(view);
  const epsGrowthFromStatements = annualEpsGrowth(view);
  const epsGrowth = epsGrowthFromStatements ?? finite(m.earningsGrowth);
  const epsGrowthBasis = growthBasis;
  const epsGrowth1y = annualEpsGrowthOverYears(epsSeries, 1) ?? epsGrowth;
  const epsGrowth3y = annualEpsGrowthOverYears(epsSeries, 3);
  const epsGrowth5y = annualEpsGrowthOverYears(epsSeries, 5);

  const eps = finite(m.eps) ?? finite(derived?.eps);
  const bookValue = finite(m.bookValue) ?? finite(view?.snapshot.bookValue);
  const grahamNumber =
    eps !== null && bookValue !== null && eps > 0 && bookValue > 0
      ? Math.sqrt(22.5 * eps * bookValue)
      : null;
  const grahamBasis = `${epsBasis} EPS × BV`;

  const derivedDebt = finite(derived?.debtToEquity);
  const metricDebt = finite(m.debtToEquity);
  const debtToEquity = derivedDebt ?? metricDebt;
  const debtToEquityBasis =
    derivedDebt !== null ? latestFy ?? 'Latest FY' : metricDebt !== null ? 'Latest quarter' : bookValueBasis;

  const rsi14 = finite(tech?.r14);

  return {
    latestFy,
    hasAnnualStatements,
    growthBasis,
    statementBasis,
    returnBasis,
    epsBasis,
    bookValueBasis,
    debtToEquityBasis,
    epsGrowth,
    epsGrowthBasis,
    epsGrowth1y,
    epsGrowth3y,
    epsGrowth5y,
    grahamNumber,
    grahamBasis,
    debtToEquity,
    rsi14,
    rsiBasis: '14D daily',
  };
}
