import type { Institution, MoveSide } from './institutionalActivity';
import type { NamedDeal, NamedDealsArtifact } from './namedDeals';

export interface DealWindow {
  dates: string[];
  from: string | null;
  to: string | null;
}

export interface DealSelection {
  window: DealWindow;
  deals: NamedDeal[];
  totalCount: number;
  totalValueCr: number;
}

/** The most recent distinct NSE deal sessions present in the artifact. */
export function recentDealWindow(
  artifact: NamedDealsArtifact | null | undefined,
  sessions = 5,
): DealWindow {
  if (!artifact?.deals) return { dates: [], from: null, to: null };
  const unique = new Set<string>();
  for (const list of Object.values(artifact.deals)) {
    for (const deal of list) {
      if (deal?.date) unique.add(deal.date);
    }
  }
  const dates = [...unique].sort().slice(-Math.max(1, sessions));
  return { dates, from: dates[0] ?? null, to: dates[dates.length - 1] ?? null };
}

function round(value: number, digits = 2): number {
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
}

/**
 * All named deals for one institution and side inside the recent NSE
 * bulk/block deal window. The exchange only names counterparties for large
 * deals, so this is a daily large-deal view — not a full stock-level holding
 * change (which is only disclosed in quarterly filings). Callers paginate the
 * sorted list.
 */
export function selectNamedDeals(
  artifact: NamedDealsArtifact | null | undefined,
  kind: Institution,
  side: MoveSide,
  sessions = 5,
): DealSelection {
  const window = recentDealWindow(artifact, sessions);
  if (!artifact || !window.dates.length) {
    return { window, deals: [], totalCount: 0, totalValueCr: 0 };
  }
  const inWindow = new Set(window.dates);
  const category = kind === 'fii' ? 'FII' : 'DII';
  const wantedSide = side === 'buy' ? 'BUY' : 'SELL';
  const rows: NamedDeal[] = [];
  for (const list of Object.values(artifact.deals)) {
    for (const deal of list) {
      if (!deal || !inWindow.has(deal.date)) continue;
      if (deal.category !== category || deal.side !== wantedSide) continue;
      rows.push(deal);
    }
  }
  rows.sort(
    (a, b) =>
      b.date.localeCompare(a.date) ||
      b.valueCr - a.valueCr ||
      b.qty - a.qty ||
      a.symbol.localeCompare(b.symbol),
  );
  const totalValueCr = round(rows.reduce((sum, deal) => sum + (Number.isFinite(deal.valueCr) ? deal.valueCr : 0), 0));
  return {
    window,
    deals: rows,
    totalCount: rows.length,
    totalValueCr,
  };
}

export interface DealPage<T> {
  rows: T[];
  page: number;
  pageCount: number;
  from: number;
  to: number;
}

/** Slice a sorted deal list into one page and clamp the requested page. */
export function pageDeals<T>(rows: readonly T[], page: number, pageSize: number): DealPage<T> {
  const size = Math.max(1, Math.floor(pageSize));
  const pageCount = Math.max(1, Math.ceil(rows.length / size));
  const current = Math.min(Math.max(1, Math.floor(page) || 1), pageCount);
  const start = (current - 1) * size;
  return {
    rows: rows.slice(start, start + size),
    page: current,
    pageCount,
    from: rows.length ? start + 1 : 0,
    to: Math.min(rows.length, start + size),
  };
}
