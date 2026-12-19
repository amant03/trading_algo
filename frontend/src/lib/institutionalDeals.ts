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
 * Largest named deals for one institution and side inside the recent NSE
 * bulk/block deal window. The exchange only names counterparties for large
 * deals, so this is a daily large-deal view — not a full stock-level holding
 * change (which is only disclosed in quarterly filings).
 */
export function selectNamedDeals(
  artifact: NamedDealsArtifact | null | undefined,
  kind: Institution,
  side: MoveSide,
  sessions = 5,
  limit = 8,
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
    deals: rows.slice(0, Math.max(0, limit)),
    totalCount: rows.length,
    totalValueCr,
  };
}
