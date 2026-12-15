export type DealCategory = 'FII' | 'DII' | 'Other';
export type DealSide = 'BUY' | 'SELL';
export type DealType = 'bulk' | 'block';

export interface NamedDeal {
  symbol: string;
  date: string;
  client: string;
  side: DealSide;
  qty: number;
  price: number;
  valueCr: number;
  type: DealType;
  category: DealCategory;
}

export interface NamedDealsArtifact {
  generatedAt: string;
  source: string;
  sourceUrl: string;
  window: { from: string; to: string; days: number };
  stats: { deals: number; symbols: number; fii: number; dii: number; other: number };
  note: string;
  deals: Record<string, NamedDeal[]>;
}

/** What the sector drill-down popup was opened for. */
export interface SectorDealTarget {
  sectorSlug: string;
  kind: 'fii' | 'dii';
  side: 'buy' | 'sell';
  context: string;
}

const URLS = [
  '/named-deals.json',
  'https://cdn.jsdelivr.net/gh/amant03/trading_algo@automation-data/frontend/public/named-deals.json',
  'https://raw.githubusercontent.com/amant03/trading_algo/automation-data/frontend/public/named-deals.json',
];

export function pickNamedDeals(
  files: Array<NamedDealsArtifact | null | undefined>,
): NamedDealsArtifact | null {
  let best: NamedDealsArtifact | null = null;
  let bestAt = '';
  for (const file of files) {
    if (!file || !file.deals || typeof file.deals !== 'object') continue;
    if (!Object.keys(file.deals).length) continue;
    const at = file.generatedAt ?? '';
    if (!best || at > bestAt) {
      best = file;
      bestAt = at;
    }
  }
  return best;
}

async function readDeals(url: string): Promise<NamedDealsArtifact | null> {
  try {
    const res = await fetch(url, { cache: 'no-store', signal: AbortSignal.timeout(10_000) });
    if (!res.ok) return null;
    const type = res.headers.get('content-type') ?? '';
    if (type.includes('text/html')) return null;
    return (await res.json()) as NamedDealsArtifact;
  } catch {
    return null;
  }
}

let cached: Promise<NamedDealsArtifact | null> | null = null;

export function loadNamedDeals(): Promise<NamedDealsArtifact | null> {
  if (!cached) {
    cached = Promise.all(URLS.map((url) => readDeals(url))).then((files) => pickNamedDeals(files));
  }
  return cached;
}

/** Deals for one symbol or a set of symbols, newest first. */
export function dealsFor(
  artifact: NamedDealsArtifact | null,
  symbols: string[],
  limit = 12,
): NamedDeal[] {
  if (!artifact) return [];
  const rows: NamedDeal[] = [];
  for (const symbol of symbols) {
    const key = symbol.trim().toUpperCase();
    for (const deal of artifact.deals[key] ?? []) rows.push(deal);
  }
  rows.sort((a, b) => (a.date === b.date ? b.valueCr - a.valueCr : a.date < b.date ? 1 : -1));
  return rows.slice(0, limit);
}

export interface SharedPriceGroup {
  symbol: string;
  date: string;
  price: number;
  count: number;
  buys: number;
  sells: number;
  qty: number;
  types: DealType[];
}

export function priceGroupKey(symbol: string, date: string): string {
  return `${symbol}|${date}`;
}

/**
 * NSE reports one price per client row: the weighted-average price for a
 * bulk deal, the executed trade price for a block deal. When three or more
 * disclosed rows for the same stock and date all carry the identical price,
 * that is one negotiated price applied across every client — e.g. a block
 * transfer split between many buyers — not each client separately trading
 * at that price through the session. Detect those groups so the UI can
 * say so instead of implying many independent trades at one price.
 */
export function sharedPriceGroups(deals: NamedDeal[], minCount = 3): SharedPriceGroup[] {
  const byKey = new Map<string, NamedDeal[]>();
  for (const deal of deals) {
    const key = priceGroupKey(deal.symbol, deal.date);
    const rows = byKey.get(key) ?? [];
    rows.push(deal);
    byKey.set(key, rows);
  }
  const groups: SharedPriceGroup[] = [];
  for (const rows of byKey.values()) {
    if (rows.length < minCount) continue;
    const prices = new Set(rows.map((deal) => Math.round(deal.price * 100) / 100));
    if (prices.size !== 1) continue;
    groups.push({
      symbol: rows[0].symbol,
      date: rows[0].date,
      price: [...prices][0],
      count: rows.length,
      buys: rows.filter((deal) => deal.side === 'BUY').length,
      sells: rows.filter((deal) => deal.side === 'SELL').length,
      qty: rows.reduce((sum, deal) => sum + deal.qty, 0),
      types: [...new Set(rows.map((deal) => deal.type))],
    });
  }
  groups.sort((a, b) => (a.date === b.date ? b.count - a.count : a.date < b.date ? 1 : -1));
  return groups;
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export function dealDate(iso: string): string {
  const match = iso.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return iso;
  return `${match[3]} ${MONTHS[Number(match[2]) - 1]} ${match[1]}`;
}

export function fmtQty(value: number): string {
  const abs = Math.abs(value);
  if (abs >= 1e7) return `${(abs / 1e7).toFixed(2)} Cr`;
  if (abs >= 1e5) return `${(abs / 1e5).toFixed(2)} L`;
  return abs.toLocaleString('en-IN');
}

export function fmtValue(valueCr: number): string {
  if (!Number.isFinite(valueCr)) return '—';
  return `₹${valueCr.toLocaleString('en-IN', { maximumFractionDigits: 1 })} cr`;
}
