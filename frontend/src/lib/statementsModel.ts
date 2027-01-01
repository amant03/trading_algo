import type { ConsolidationView, ScreenerTable, StockAnalysis } from '../types';

/** One statement view (consolidated or standalone) for a symbol. */
export interface StatementsView {
  pl: ScreenerTable | null;
  cf: ScreenerTable | null;
  quarters: ScreenerTable | null;
  annualSource?: string | null;
  quarterlySource?: string | null;
}

/** Per-symbol statements book entry (served as /statements/<SYMBOL>.json). */
export interface StatementsEntry {
  symbol: string;
  name?: string | null;
  defaultView: ConsolidationView;
  views: Partial<Record<ConsolidationView, StatementsView>>;
  fetchedAt: string;
  source: string;
  asOf?: string | null;
  quartersAsOf?: string | null;
}

export type StatementsFile = StatementsEntry & { generatedAt?: string };

export function statementsFromAnalysis(analysis: StockAnalysis | null | undefined): StatementsEntry | null {
  const fundamentals = analysis?.financials;
  if (!fundamentals?.views) return null;
  const views: Partial<Record<ConsolidationView, StatementsView>> = {};
  for (const key of ['consolidated', 'standalone'] as ConsolidationView[]) {
    const view = fundamentals.views[key];
    if (!view) continue;
    views[key] = {
      pl: view.pl ?? null,
      cf: view.cf ?? null,
      quarters: view.quarters ?? null,
      annualSource: view.pl || view.cf ? 'Screener.in reported financials' : null,
      quarterlySource: view.quarters ? 'Screener.in reported financials' : null,
    };
  }
  if (!Object.keys(views).length) return null;
  return {
    symbol: analysis?.symbol ?? fundamentals.symbol,
    name: fundamentals.name ?? analysis?.name ?? null,
    defaultView: fundamentals.defaultView ?? 'consolidated',
    views,
    fetchedAt: new Date().toISOString(),
    source: 'analysis.json',
  };
}

/** Pick the view the UI should open: artifact's default or the requested one. */
export function statementsViewFor(
  entry: StatementsEntry | null,
  viewKey: ConsolidationView,
): StatementsView | null {
  if (!entry) return null;
  const direct = entry.views[viewKey];
  if (direct) return direct;
  const fallback = entry.views[entry.defaultView] ?? Object.values(entry.views)[0];
  return fallback ?? null;
}

export function statementsViews(entry: StatementsEntry | null): ConsolidationView[] {
  if (!entry) return [];
  return (['consolidated', 'standalone'] as ConsolidationView[]).filter((key) => Boolean(entry.views[key]));
}

/** Latest populated period across a statement table. */
export function latestPeriod(table: ScreenerTable | null | undefined): string | null {
  if (!table?.years?.length) return null;
  for (let i = table.years.length - 1; i >= 0; i -= 1) {
    if (table.rows?.some((row) => row.values[i] != null)) return table.years[i];
  }
  return table.years[table.years.length - 1] ?? null;
}

/** Latest reported number for one row key (or alias list). */
export function latestValue(table: ScreenerTable | null | undefined, keys: string[]): number | null {
  if (!table) return null;
  for (const key of keys) {
    const row = table.rows.find((r) => r.key === key);
    if (!row) continue;
    for (let i = row.values.length - 1; i >= 0; i -= 1) {
      const value = row.values[i];
      if (value != null && Number.isFinite(value)) return value;
    }
  }
  return null;
}
