// Annual series for the stock overview, taken from the Screener statements
// already stored on the analysis. No estimated figures are invented.

import type { ScreenerTable, StockAnalysis } from '../types';

export interface YearBar {
  label: string;
  sales: number | null;
  profit: number | null;
  margin: number | null;
  opm: number | null;
  roe: number | null;
  eps: number | null;
  dps: number | null;
  payout: number | null;
  debt: number | null;
  fcf: number | null;
  assets: number | null;
  equity: number | null;
}

export interface FlowStep {
  label: string;
  value: number;
  kind: 'total' | 'up' | 'down';
}

export interface OverviewModel {
  marketCapCr: number | null;
  pe: number | null;
  ps: number | null;
  yieldPct: number | null;
  years: YearBar[];
  flow: FlowStep[];
}

function num(v: number | null | undefined): number | null {
  return v != null && Number.isFinite(v) ? v : null;
}

function yearKey(label: string): string | null {
  if (/ttm/i.test(label)) return null;
  const m = label.match(/(19|20)\d{2}/);
  return m ? m[0] : null;
}

function row(table: ScreenerTable | null | undefined, re: RegExp): { years: string[]; values: (number | null)[] } | null {
  if (!table) return null;
  const hit = table.rows.find((r) => re.test(r.label.replace(/\s+/g, ' ')));
  if (!hit) return null;
  return { years: table.years, values: hit.values };
}

function at(series: { years: string[]; values: (number | null)[] } | null, key: string): number | null {
  if (!series) return null;
  const i = series.years.findIndex((y) => yearKey(y) === key);
  return i >= 0 ? num(series.values[i]) : null;
}

export function overviewModel(
  analysis: StockAnalysis | null | undefined,
  basisView?: 'consolidated' | 'standalone',
): OverviewModel | null {
  if (!analysis) return null;
  const f = analysis.financials;
  const view = f ? (f.views[basisView ?? f.defaultView] ?? f.views[f.defaultView]) : undefined;
  const byYear = (view?.derived?.byYear ?? []).filter((y) => yearKey(y.year));
  const recent = byYear.slice(-5);
  if (!recent.length && analysis.metrics.pe == null && analysis.marketCap == null) return null;

  const pl = view?.pl;
  const cf = view?.cf;
  const payout = row(pl, /^dividend payout/i);
  const fcf = row(cf, /^free cash flow$/i);
  const sales = row(pl, /^sales(?:\s*\+)?$/i);
  const expenses = row(pl, /^expenses(?:\s*\+)?$/i);
  const other = row(pl, /^other income$/i);
  const interest = row(pl, /^interest$/i);
  const dep = row(pl, /^depreciation$/i);
  const op = row(pl, /^operating profit$/i);
  const np = row(pl, /^net profit(?:\s*\+)?$/i);

  const years: YearBar[] = recent.map((y) => {
    const key = yearKey(y.year) ?? y.year;
    const eps = num(y.eps);
    const pay = at(payout, key);
    const dps = eps != null && pay != null ? (eps * pay) / 100 : null;
    return {
      label: key,
      sales: num(y.sales) ?? at(sales, key),
      profit: num(y.netProfit) ?? at(np, key),
      margin: num(y.netMargin),
      opm: num(y.operatingMargin),
      roe: num(y.roe),
      eps,
      dps,
      payout: pay,
      debt: num(y.totalDebt),
      fcf: at(fcf, key),
      assets: num(y.totalAssets),
      equity: num(y.netWorth),
    };
  });

  const latestKey = years.length ? years[years.length - 1].label : null;
  const flow: FlowStep[] = [];
  if (latestKey) {
    const salesV = at(sales, latestKey);
    const expV = at(expenses, latestKey);
    const opV = at(op, latestKey);
    const othV = at(other, latestKey);
    const intV = at(interest, latestKey);
    const depV = at(dep, latestKey);
    const npV = at(np, latestKey) ?? years[years.length - 1].profit;
    if (salesV != null) flow.push({ label: 'Revenue', value: salesV, kind: 'total' });
    if (expV != null) flow.push({ label: 'Expenses', value: -Math.abs(expV), kind: 'down' });
    if (opV != null) flow.push({ label: 'Op. profit', value: opV, kind: 'total' });
    if (othV != null && othV !== 0) flow.push({ label: 'Other inc.', value: othV, kind: othV >= 0 ? 'up' : 'down' });
    if (intV != null && intV !== 0) flow.push({ label: 'Interest', value: -Math.abs(intV), kind: 'down' });
    if (depV != null && depV !== 0) flow.push({ label: 'Deprec.', value: -Math.abs(depV), kind: 'down' });
    if (npV != null) flow.push({ label: 'Net income', value: npV, kind: 'total' });
  }

  const mcap = num(analysis.marketCap);
  const marketCapCr = mcap == null ? null : mcap / 1e7;
  const ttmYear = (view?.derived?.byYear ?? []).find((y) => /ttm/i.test(y.year));
  const ttmSales = num(ttmYear?.sales) ?? num(view?.derived?.sales) ?? (years.length ? years[years.length - 1].sales : null);
  const pe = num(view?.snapshot.pe) ?? num(analysis.metrics.pe);
  const ps = marketCapCr != null && ttmSales != null && ttmSales > 0 ? marketCapCr / ttmSales : num(analysis.metrics.ps);
  const yieldPct = num(view?.snapshot.dividendYield) ?? num(analysis.metrics.dividendYield);

  return { marketCapCr, pe, ps, yieldPct, years, flow };
}
