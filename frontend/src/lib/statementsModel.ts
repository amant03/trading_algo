import type { ConsolidationView, ScreenerRow, ScreenerTable, StockAnalysis } from '../types';

/** One statement view (consolidated or standalone) for a symbol. */
export interface StatementsView {
  pl: ScreenerTable | null;
  cf: ScreenerTable | null;
  quarters: ScreenerTable | null;
  annualSource?: string | null;
  quarterlySource?: string | null;
  /** When Screener's "+" schedules were last attached to this view. */
  schedulesFetchedAt?: string | null;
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

function growthPct(current: number | null | undefined, prior: number | null | undefined): number | null {
  if (current == null || prior == null || !Number.isFinite(current) || !Number.isFinite(prior)) return null;
  // Growth off a zero or negative base is not a meaningful rate.
  if (prior <= 0) return null;
  return Math.round(((current - prior) / prior) * 10000) / 100;
}

function growthValues(values: (number | null)[], lag: number, years: string[]): (number | null)[] {
  return values.map((current, i) => {
    if (i < lag || /^ttm$/i.test(years[i] ?? '')) return null;
    return growthPct(current, values[i - lag]);
  });
}

const SALES_KEYS = new Set(['sales', 'revenue', 'total revenue', 'total income']);
const PROFIT_KEYS = new Set(['net profit', 'net income', 'profit after tax', 'pat']);

function isSalesRow(row: ScreenerRow): boolean {
  if (row.unit === 'pct' || row.key.includes('growth')) return false;
  return SALES_KEYS.has(row.key) || /^(sales|revenue)\b/.test(row.key);
}

function isProfitRow(row: ScreenerRow): boolean {
  if (row.unit === 'pct' || row.key.includes('growth')) return false;
  return PROFIT_KEYS.has(row.key) || /^net profit\b/.test(row.key);
}

/**
 * Make sure Sales growth and Net profit growth rows are visible for every
 * company, including artifacts stored before Screener's "+" growth rows were
 * parsed. Existing published values win; blanks are derived from the statement.
 */
export function withDerivedGrowth(
  table: ScreenerTable | null | undefined,
  lag: 1 | 4,
): ScreenerTable | null {
  if (!table?.years?.length || !table.rows?.length) return table ?? null;
  const rows = table.rows.map((row) => ({ ...row, values: [...row.values] }));
  const salesRow = rows.find(isSalesRow);
  const profitRow = rows.find(isProfitRow);
  const salesGrowth = salesRow ? growthValues(salesRow.values, lag, table.years) : [];
  const profitGrowth = profitRow ? growthValues(profitRow.values, lag, table.years) : [];

  const fill = (pattern: RegExp, derived: (number | null)[]) => {
    let found = false;
    for (const row of rows) {
      if (!pattern.test(row.key)) continue;
      found = true;
      row.values = row.values.map((value, i) => value ?? derived[i] ?? null);
    }
    return found;
  };

  const hasSalesGrowth = fill(/sales growth|revenue growth/, salesGrowth);
  const hasProfitGrowth = fill(/net profit growth|profit growth/, profitGrowth);

  const insertAfter = (predicate: (row: ScreenerRow, index: number) => boolean, additions: ScreenerRow[]) => {
    if (!additions.length) return;
    const index = rows.findIndex(predicate);
    if (index < 0) return;
    rows.splice(index + 1, 0, ...additions);
  };

  if (salesRow && !hasSalesGrowth && salesGrowth.some((v) => v != null)) {
    insertAfter(
      (row) => row === salesRow,
      [
        {
          label: lag === 4 ? 'YoY Sales growth' : 'Sales growth',
          key: lag === 4 ? 'yoy sales growth' : 'sales growth',
          unit: 'pct',
          values: salesGrowth,
        },
      ],
    );
  }
  if (profitRow && !hasProfitGrowth && profitGrowth.some((v) => v != null)) {
    insertAfter(
      (row) => row === profitRow,
      [
        {
          label: lag === 4 ? 'YoY Profit growth' : 'Profit growth',
          key: lag === 4 ? 'yoy profit growth' : 'profit growth',
          unit: 'pct',
          values: profitGrowth,
        },
      ],
    );
  }
  return { ...table, rows };
}
