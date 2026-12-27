/**
 * Sector-level FII/DII flows.
 *
 * `sector-flows.json` carries two layers:
 *   - `windows`: daily model splits for 1D / 1W / 1M, with exact session dates
 *   - `reported`: the actual NSDL fortnightly FPI sector print
 *
 * The loader prefers the freshest copy, so the daily automation branch can
 * update the panel without a redeploy.
 */

export type FlowWindowId = '1d' | '1w' | '1m';

export interface SectorFlow {
  slug: string;
  name: string;
  marketCapCr: number;
  fiiCr: number;
  diiCr: number;
  changePct: number | null;
}

export interface FlowWindow {
  id: FlowWindowId;
  label: string;
  from: string;
  to: string;
  sessions: number;
  fiiTotalCr: number;
  diiTotalCr: number;
  sectors: SectorFlow[];
}

export interface ReportedSector {
  name: string;
  netCr: number;
  aucCr: number | null;
}

export interface ReportedPeriod {
  from: string;
  to: string;
  label: string;
  totalCr: number;
  sectors: ReportedSector[];
}

export interface ReportedFpi {
  source: string;
  url: string;
  asOf: string;
  period: ReportedPeriod;
  month: ReportedPeriod;
}

export interface SectorFlowsArtifact {
  generatedAt: string;
  asOf: string;
  source: {
    totals: string;
    sectors: string;
    reported: string | null;
  };
  method: string;
  note: string;
  windows: FlowWindow[];
  reported: ReportedFpi | null;
}

const URLS = [
  '/sector-flows.json',
  '/data/sector-flows.json',
  '/data/sector-flows.json',
];

export function pickSectorFlows(
  files: Array<SectorFlowsArtifact | null | undefined>,
): SectorFlowsArtifact | null {
  let best: SectorFlowsArtifact | null = null;
  let bestAt = '';
  for (const file of files) {
    if (!file || !Array.isArray(file.windows) || file.windows.length === 0) continue;
    if (!file.windows.some((window) => Array.isArray(window.sectors) && window.sectors.length > 0)) continue;
    const at = file.generatedAt ?? '';
    if (!best || at > bestAt) {
      best = file;
      bestAt = at;
    }
  }
  return best;
}

async function readFlows(url: string): Promise<SectorFlowsArtifact | null> {
  try {
    const res = await fetch(url, { cache: 'no-store', signal: AbortSignal.timeout(10_000) });
    if (!res.ok) return null;
    const type = res.headers.get('content-type') ?? '';
    if (type.includes('text/html')) return null;
    return (await res.json()) as SectorFlowsArtifact;
  } catch {
    return null;
  }
}

let artifact: Promise<SectorFlowsArtifact | null> | null = null;

export function loadSectorFlows(): Promise<SectorFlowsArtifact | null> {
  if (!artifact) {
    artifact = Promise.all(URLS.map((url) => readFlows(url))).then((files) => pickSectorFlows(files));
  }
  return artifact;
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

/** "2026-12-08" -> "Tue 08 Dec, 2026" (calendar date, no clock). */
export function flowDate(iso: string): string {
  const match = iso.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return iso;
  const date = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])));
  return `${WEEKDAYS[date.getUTCDay()]} ${match[3]} ${MONTHS[Number(match[2]) - 1]}, ${match[1]}`;
}

/** "2026-11-06" -> "06 Nov 2026". */
export function shortDate(iso: string): string {
  const match = iso.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return iso;
  return `${match[3]} ${MONTHS[Number(match[2]) - 1]} ${match[1]}`;
}

export function windowRange(window: FlowWindow): string {
  if (window.id === '1d' || window.from === window.to) return flowDate(window.to);
  return `${shortDate(window.from)} → ${flowDate(window.to)}`;
}

export type SectorSide = 'buy' | 'sell';

export function sectorValue(sector: SectorFlow, kind: 'fii' | 'dii'): number {
  return kind === 'fii' ? sector.fiiCr : sector.diiCr;
}

/**
 * Ranked sectors for one side. "buy" is the largest net inflow, "sell" the
 * largest net outflow. When every sector is on the same side we return the
 * opposite tail instead, so the panel can say "smallest inflows" rather than
 * pretend they were sells.
 */
export function rankSectors(
  window: FlowWindow,
  kind: 'fii' | 'dii',
  side: SectorSide,
  limit = 4,
): { rows: SectorFlow[]; label: string; side: SectorSide } {
  const sorted = [...window.sectors].sort((a, b) => sectorValue(b, kind) - sectorValue(a, kind));
  if (!sorted.length) return { rows: [], label: side === 'buy' ? 'Bought' : 'Sold', side };
  if (side === 'buy') {
    const positives = sorted.filter((sector) => sectorValue(sector, kind) > 0);
    return positives.length
      ? { rows: positives.slice(0, limit), label: 'Bought', side: 'buy' }
      : { rows: sorted.slice(0, limit), label: 'Smallest outflows', side: 'sell' };
  }
  const negatives = sorted.filter((sector) => sectorValue(sector, kind) < 0).reverse();
  return negatives.length
    ? { rows: negatives.slice(0, limit), label: 'Sold', side: 'sell' }
    : { rows: sorted.slice(-limit).reverse(), label: 'Smallest inflows', side: 'buy' };
}

export function topReported(
  period: ReportedPeriod,
  side: SectorSide,
  limit = 4,
): { rows: ReportedSector[]; label: string; side: SectorSide } {
  const sorted = [...period.sectors].sort((a, b) => b.netCr - a.netCr);
  if (!sorted.length) return { rows: [], label: side === 'buy' ? 'Bought' : 'Sold', side };
  if (side === 'buy') {
    const positives = sorted.filter((sector) => sector.netCr > 0);
    return positives.length
      ? { rows: positives.slice(0, limit), label: 'Bought', side: 'buy' }
      : { rows: sorted.slice(0, limit), label: 'Smallest outflows', side: 'sell' };
  }
  const negatives = sorted.filter((sector) => sector.netCr < 0).reverse();
  return negatives.length
    ? { rows: negatives.slice(0, limit), label: 'Sold', side: 'sell' }
    : { rows: sorted.slice(-limit).reverse(), label: 'Smallest inflows', side: 'buy' };
}
