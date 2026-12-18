export type Quadrant = 'leading' | 'improving' | 'weakening' | 'lagging';

export interface MemberDetail {
  symbol: string;
  name: string;
  price: number;
  marketCap: number;
  weightPct: number;
  dayReturn: number | null;
  weeklyReturn: number | null;
  monthlyReturn: number | null;
  threeMonthReturn: number | null;
  yearReturn: number | null;
  rsi: number | null;
  adx: number | null;
  techScore: number;
  rating: string | null;
  score: number;
  rsScore: number;
  momentumPct: number | null;
  high52: number | null;
  fromHigh: number | null;
  ema20: boolean;
  ema50: boolean;
  ema200: boolean;
  trend: 'Strong uptrend' | 'Uptrend' | 'Sideways' | 'Downtrend';
  spark: number[];
  scoreSource: 'tradingview' | 'model';
  rel?: number | null;
}

export interface SectorRow {
  slug: string;
  name: string;
  rsScore: number;
  momentumScore: number;
  rotationScore: number;
  quadrant: Quadrant;
  weeklyReturn: number | null;
  monthlyReturn: number | null;
  threeMonthReturn: number | null;
  yearReturn: number | null;
  rsi: number | null;
  avgRsi: number | null;
  avgAdx: number | null;
  breadth: number;
  breadth200: number;
  positive1M: number;
  median1M: number | null;
  members: number;
  topStock: { symbol: string; name: string; return: number | null } | null;
  bestStock: { symbol: string; name: string; return: number | null } | null;
  worstStock: { symbol: string; name: string; return: number | null } | null;
  largest: { symbol: string; name: string; marketCap: number }[];
  spark: number[];
}

export interface SectorSnapshot {
  rs: number;
  mom: number;
  rot: number;
  q: Quadrant;
}

export interface EdgeRow {
  quadrant: Quadrant;
  samples: number;
  avgForwardReturn: number;
  hitRate: number;
  avgExcess: number;
}

export interface SectorAnalysis {
  asOf: string;
  generatedAt: string;
  source: string;
  method: { rs: string; momentum: string; rotation: string; horizon: string };
  benchmark: {
    symbol: string;
    name: string;
    price: number;
    changePct: number;
    dates: string[];
    close: number[];
  };
  header: {
    marketBreadth: number;
    sectors: number;
    quadrants: Record<Quadrant, number>;
    averageMomentum: number;
    averageRotation: number;
    strongestSector: string | null;
    weakestSector: string | null;
    lastUpdated: string;
  };
  sectors: SectorRow[];
  members: Record<string, { symbol: string; name: string }[]>;
  memberDetails: Record<string, MemberDetail[]>;
  history: { dates: string[]; snapshots: Record<string, Record<string, SectorSnapshot>> };
  series: { dates: string[]; benchmark: number[]; sectors: Record<string, number[]> };
  symbolSectors: Record<string, string>;
  edge: {
    horizon: number;
    byQuadrant: EdgeRow[];
    transitions: { quadrant: Quadrant; samples: number; becameLeading: number; positiveForward: number }[];
    overlay: {
      days: number;
      rebalance: string;
      blocks: number;
      avgSectorsHeld: number;
      totalReturn: number;
      benchmarkReturn: number;
      excess: number;
      winRate: number;
      maxDrawdown: number;
      benchmarkMaxDrawdown: number;
    };
    brain: {
      trades: number;
      byQuadrant: { quadrant: Quadrant; trades: number; wins: number; winRate: number; avgRet: number; net: number }[];
      before: { trades: number; wins: number; winRate: number; net: number };
      after: { trades: number; wins: number; winRate: number; net: number };
      uplift: { net: number; winRatePts: number; losingTradesRemoved: number };
      verdict: string;
    };
  };
}

const URLS = [
  'https://cdn.jsdelivr.net/gh/amant03/trading_algo@automation-data/frontend/public/sector-analysis.json',
  'https://raw.githubusercontent.com/amant03/trading_algo/automation-data/frontend/public/sector-analysis.json',
  '/sector-analysis.json',
];

/**
 * Freshest copy wins, regardless of source order. The bundle's same-origin
 * copy only changes on deploy, while automation-data refreshes daily — a
 * first-success loader pinned the Sectors pages to the stale bundle copy
 * (asOf stuck at the deploy date) even though the CDN copy was current.
 */
export function pickSectorAnalysis(
  files: Array<SectorAnalysis | null | undefined>,
): SectorAnalysis | null {
  let best: SectorAnalysis | null = null;
  let bestAt = '';
  for (const file of files) {
    if (!file || !Array.isArray(file.sectors) || !file.sectors.length) continue;
    const at = file.generatedAt ?? file.asOf ?? '';
    if (!best || at > bestAt) {
      best = file;
      bestAt = at;
    }
  }
  return best;
}

async function readSectorAnalysis(url: string): Promise<SectorAnalysis | null> {
  try {
    const res = await fetch(url, { cache: 'no-store', signal: AbortSignal.timeout(12_000) });
    if (!res.ok) return null;
    const ct = res.headers.get('content-type') ?? '';
    if (ct.includes('text/html')) return null;
    return (await res.json()) as SectorAnalysis;
  } catch {
    return null;
  }
}

let cached: Promise<SectorAnalysis | null> | null = null;
let cachedValue: SectorAnalysis | null = null;

/** Already-loaded sector analysis, for synchronous first paint on the stock
 *  Insights page when the user arrives from the Screener. */
export function peekSectorAnalysis(): SectorAnalysis | null {
  return cachedValue;
}

export function loadSectorAnalysis(): Promise<SectorAnalysis | null> {
  if (!cached) {
    cached = Promise.all(URLS.map(readSectorAnalysis)).then((files) => {
      const best = pickSectorAnalysis(files);
      if (!best) cached = null; // let a later mount retry instead of caching a miss
      else cachedValue = best;
      return best;
    });
  }
  return cached;
}

export const QUADRANTS: {
  id: Quadrant;
  label: string;
  short: string;
  note: string;
  tone: string;
}[] = [
  { id: 'leading', label: 'Money flowing in', short: 'Leading', note: 'Strong and still rising', tone: 'up' },
  { id: 'improving', label: 'Building strength', short: 'Improving', note: 'Weak but gaining momentum', tone: 'info' },
  { id: 'weakening', label: 'Losing momentum', short: 'Weakening', note: 'Strong but rolling over', tone: 'warn' },
  { id: 'lagging', label: 'Underperforming', short: 'Lagging', note: 'Weak and falling further', tone: 'down' },
];

export function arrowFor(q: Quadrant, momentum: number): string {
  if (q === 'leading') return '↑';
  if (q === 'improving') return momentum > 0 ? '↗' : '→';
  if (q === 'weakening') return '↓';
  return momentum < -20 ? '↓' : '↘';
}

export function scoreTone(n: number): string {
  return n >= 0 ? 'up' : 'down';
}
