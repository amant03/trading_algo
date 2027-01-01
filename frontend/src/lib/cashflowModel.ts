import type { StockAnalysis } from '../types';

export interface CashflowRow {
  label: string;
  key: string;
  unit?: string;
  values: (number | null)[];
}

export interface CashflowStatement {
  symbol: string;
  asOf: string | null;
  fetchedAt: string;
  source: string;
  view: string;
  years: string[];
  rows: CashflowRow[];
}

export interface CashflowArtifact {
  generatedAt: string;
  source: string;
  refreshDays?: number;
  count?: number;
  data: Record<string, CashflowStatement>;
}

export function statementFromTable(
  symbol: string,
  view: string,
  years: string[],
  rows: CashflowRow[],
  meta: { fetchedAt: string; source: string },
): CashflowStatement | null {
  const cleanYears = years.map((year) => year.trim()).filter(Boolean);
  const cleanRows = rows
    .filter((row) => row && typeof row.label === 'string' && Array.isArray(row.values))
    .map((row) => ({
      ...row,
      values: cleanYears.map((_, index) => {
        const value = row.values[index];
        return typeof value === 'number' && Number.isFinite(value) ? value : null;
      }),
    }));
  if (!cleanYears.length || !cleanRows.length) return null;
  let asOf: string | null = null;
  for (let i = cleanYears.length - 1; i >= 0; i -= 1) {
    if (cleanRows.some((row) => row.values[i] != null)) {
      asOf = cleanYears[i];
      break;
    }
  }
  return {
    symbol: symbol.trim().toUpperCase(),
    asOf,
    fetchedAt: meta.fetchedAt,
    source: meta.source,
    view,
    years: cleanYears,
    rows: cleanRows,
  };
}

/** Fallback: the Screener cash-flow table already stored on analysis.financials. */
export function cashflowFromAnalysis(
  analysis: StockAnalysis | null | undefined,
  basisView?: 'consolidated' | 'standalone',
): CashflowStatement | null {
  const financials = analysis?.financials;
  if (!financials) return null;
  const views = financials.views ?? {};
  const order = [basisView ?? financials.defaultView, ...Object.keys(views)];
  for (const key of order) {
    const view = views[key as keyof typeof views];
    const cf = view?.cf;
    if (!cf || !cf.years?.length || !cf.rows?.length) continue;
    return statementFromTable(
      analysis.symbol ?? '',
      String(key),
      cf.years,
      cf.rows.map((row) => ({ label: row.label, key: row.key, unit: row.unit, values: row.values })),
      { fetchedAt: '', source: 'Screener.in · reported financials' },
    );
  }
  return null;
}

export function cashflowForSymbol(
  artifact: CashflowArtifact | null,
  analysis: StockAnalysis | null | undefined,
  symbol: string,
  basisView?: 'consolidated' | 'standalone',
): CashflowStatement | null {
  const key = symbol.trim().toUpperCase();
  const fromArtifact = artifact?.data?.[key] ?? artifact?.data?.[symbol] ?? null;
  const artifactMatches = !basisView || fromArtifact?.view === basisView;
  if (artifactMatches && fromArtifact && fromArtifact.rows?.length && fromArtifact.years?.length) return fromArtifact;
  return cashflowFromAnalysis(analysis, basisView);
}

/** Row lookup by Screener key, falling back to label keywords. */
export function findCashflowRow(statement: CashflowStatement, patterns: RegExp[]): CashflowRow | null {
  for (const re of patterns) {
    const hit = statement.rows.find((row) => re.test(row.label) || re.test(row.key));
    if (hit) return hit;
  }
  return null;
}

export function yearLabel(value: string): string {
  const m = /(\d{4})/.exec(value);
  return m ? `FY${m[1].slice(2)}` : value;
}
