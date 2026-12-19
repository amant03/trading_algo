export interface InstitutionalStock {
  symbol: string;
  name: string;
  sector: string | null;
  sectorName: string | null;
  marketCapCr: number | null;
  price: number | null;
  fiiPct: number | null;
  diiPct: number | null;
  fiiDeltaPp: number | null;
  diiDeltaPp: number | null;
  fiiValueCr: number | null;
  diiValueCr: number | null;
  fiiQty: number | null;
  diiQty: number | null;
  from: string | null;
  to: string | null;
}

export interface InstitutionalSector {
  slug: string;
  name: string;
  stocks: number;
  fiiDeltaPp: number | null;
  diiDeltaPp: number | null;
  fiiValueCr: number;
  diiValueCr: number;
  marketCapCr: number;
}

export interface InstitutionalActivity {
  generatedAt: string;
  asOf: string | null;
  from: string | null;
  basis: string;
  coverage: number;
  stocks: InstitutionalStock[];
  sectors: InstitutionalSector[];
}

const URLS = [
  '/institutional-activity.json',
  'https://cdn.jsdelivr.net/gh/amant03/trading_algo@automation-data/frontend/public/institutional-activity.json',
  'https://raw.githubusercontent.com/amant03/trading_algo/automation-data/frontend/public/institutional-activity.json',
];

let artifact: Promise<InstitutionalActivity | null> | null = null;

/** Prefer the copy compiled most recently. */
export function pickInstitutionalActivity(
  files: Array<InstitutionalActivity | null | undefined>,
): InstitutionalActivity | null {
  let best: InstitutionalActivity | null = null;
  let bestAt = '';
  for (const file of files) {
    if (!file || !Array.isArray(file.stocks) || file.stocks.length === 0) continue;
    const at = file.generatedAt ?? '';
    if (!best || at > bestAt) {
      best = file;
      bestAt = at;
    }
  }
  return best;
}

async function readActivity(url: string): Promise<InstitutionalActivity | null> {
  try {
    const res = await fetch(url, { cache: 'no-store', signal: AbortSignal.timeout(10_000) });
    if (!res.ok) return null;
    const type = res.headers.get('content-type') ?? '';
    if (type.includes('text/html')) return null;
    const data = (await res.json()) as InstitutionalActivity;
    return data && Array.isArray(data.stocks) && data.stocks.length ? data : null;
  } catch {
    return null;
  }
}

export function loadInstitutionalActivity(): Promise<InstitutionalActivity | null> {
  if (!artifact) {
    artifact = Promise.all(URLS.map((url) => readActivity(url))).then((files) => pickInstitutionalActivity(files));
  }
  return artifact;
}

export type Institution = 'fii' | 'dii';
export type MoveSide = 'buy' | 'sell';

function deltaKey(kind: Institution): 'fiiDeltaPp' | 'diiDeltaPp' {
  return kind === 'fii' ? 'fiiDeltaPp' : 'diiDeltaPp';
}

function valueKey(kind: Institution): 'fiiValueCr' | 'diiValueCr' {
  return kind === 'fii' ? 'fiiValueCr' : 'diiValueCr';
}

function magnitude(valueCr: number | null, deltaPp: number | null): number {
  if (valueCr !== null) return Math.abs(valueCr);
  // Fall back to stake points when market cap is missing.
  return Math.abs(deltaPp ?? 0) * 100;
}

/** One stock's latest quarterly ownership estimate, if covered. */
export function stockActivity(
  activity: InstitutionalActivity | null | undefined,
  symbol: string,
): InstitutionalStock | null {
  const key = symbol.trim().toUpperCase();
  if (!activity || !key) return null;
  return activity.stocks.find((stock) => stock.symbol.toUpperCase() === key) ?? null;
}

/** Stocks with the largest estimated rupee addition/reduction for one side. */
export function topStocks(
  activity: InstitutionalActivity,
  kind: Institution,
  side: MoveSide,
  limit = 5,
): InstitutionalStock[] {
  const dk = deltaKey(kind);
  const vk = valueKey(kind);
  return activity.stocks
    .filter((stock) => {
      const delta = stock[dk];
      const value = stock[vk];
      if (delta === null || delta === 0 || value === null) return false;
      return side === 'buy' ? delta > 0 : delta < 0;
    })
    .sort((a, b) => magnitude(b[vk], b[dk]) - magnitude(a[vk], a[dk]))
    .slice(0, limit);
}

export function topSectors(
  activity: InstitutionalActivity,
  kind: Institution,
  side: MoveSide,
  limit = 5,
): InstitutionalSector[] {
  const vk = valueKey(kind);
  const dk = deltaKey(kind);
  return activity.sectors
    .filter((sector) => {
      const value = sector[vk];
      const delta = sector[dk];
      if (value === 0 && (delta === null || delta === 0)) return false;
      return side === 'buy'
        ? value > 0 || (value === 0 && (delta ?? 0) > 0)
        : value < 0 || (value === 0 && (delta ?? 0) < 0);
    })
    .sort((a, b) => magnitude(b[vk], b[dk]) - magnitude(a[vk], a[dk]))
    .slice(0, limit);
}

/** Largest stock moves inside one sector, for the sector leaderboard. */
export function topSectorStocks(
  activity: InstitutionalActivity,
  sectorSlug: string,
  kind: Institution,
  side: MoveSide,
  limit = 5,
): InstitutionalStock[] {
  const dk = deltaKey(kind);
  const vk = valueKey(kind);
  return activity.stocks
    .filter((stock) => {
      if (stock.sector !== sectorSlug) return false;
      const delta = stock[dk];
      const value = stock[vk];
      if (delta === null || delta === 0 || value === null) return false;
      return side === 'buy' ? delta > 0 : delta < 0;
    })
    .sort((a, b) => magnitude(b[vk], b[dk]) - magnitude(a[vk], a[dk]))
    .slice(0, limit);
}

/** Format an estimated ₹ crore amount, keeping the sign explicit. */
export function fmtCr(value: number | null | undefined, digits = 0): string {
  if (value == null || !Number.isFinite(value)) return '—';
  const abs = Math.abs(value);
  const body = abs.toLocaleString('en-IN', { maximumFractionDigits: digits });
  return `${value < 0 ? '−' : '+'}₹${body} cr`;
}

/** Estimated share count, Indian compact units. */
export function fmtQty(value: number | null | undefined): string {
  if (value == null || !Number.isFinite(value)) return '— sh';
  const abs = Math.abs(value);
  const sign = value < 0 ? '−' : '+';
  if (abs >= 1e7) return `${sign}${(abs / 1e7).toFixed(2)} Cr sh`;
  if (abs >= 1e5) return `${sign}${(abs / 1e5).toFixed(2)} L sh`;
  return `${sign}${Math.round(abs).toLocaleString('en-IN')} sh`;
}

export function fmtPp(value: number | null | undefined): string {
  if (value == null || !Number.isFinite(value)) return '—';
  return `${value > 0 ? '+' : value < 0 ? '−' : ''}${Math.abs(value).toFixed(2)} pp`;
}
