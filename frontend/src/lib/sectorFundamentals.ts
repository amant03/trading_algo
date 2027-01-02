/**
 * Sector fundamentals + combined sector pulse artifact.
 *
 * Produced by `scripts/ci/sector-fundamentals.ts` from analysis.json,
 * sector-analysis.json, sector-flows.json and long-term-shifts.json.
 * The freshest copy wins, matching the sector-analysis loader.
 */

export type QuadrantId = 'leading' | 'improving' | 'weakening' | 'lagging';

export interface SectorFundamentalMetrics {
  pe: number | null;
  pb: number | null;
  peg: number | null;
  roe: number | null;
  roce: number | null;
  netMargin: number | null;
  operatingMargin: number | null;
  revenueGrowth: number | null;
  earningsGrowth: number | null;
  debtToEquity: number | null;
  dividendYield: number | null;
  marketCapCr: number | null;
}

export interface SectorFundamentalScores {
  quality: number;
  growth: number;
  valuation: number;
  balanceSheet: number;
  management: number;
  fundamental: number;
}

export interface SectorFundamentalStock {
  symbol: string;
  name: string;
  price: number | null;
  marketCapCr: number | null;
  pe: number | null;
  pb: number | null;
  roe: number | null;
  roce: number | null;
  revenueGrowth: number | null;
  earningsGrowth: number | null;
  netMargin: number | null;
  debtToEquity: number | null;
  dividendYield: number | null;
  fundamentalScore: number;
  quality: number | null;
  growth: number | null;
  valuation: number | null;
  verdictScore: number | null;
  verdictRating: string | null;
  managementScore: number | null;
  managementGrade: string | null;
}

export interface SectorPulse {
  slug: string;
  name: string;
  rank: number;
  combinedScore: number;
  combinedLabel: string;
  technicalScore: number;
  fundamentalScore: number;
  flowScore: number;
  demandScore: number;
  divergence: string;
  read: string;
  technical: {
    quadrant: QuadrantId;
    rsScore: number;
    momentumScore: number;
    rotationScore: number;
    weeklyReturn: number | null;
    monthlyReturn: number | null;
    threeMonthReturn: number | null;
    yearReturn: number | null;
    rsi: number | null;
    breadth: number | null;
    basketMembers: number;
  };
  fundamental: {
    stocksCovered: number;
    metrics: SectorFundamentalMetrics;
    scores: SectorFundamentalScores;
    labels: { valuation: string; growth: string; quality: string };
    coverage: { pe: number; roe: number; growth: number };
    topStocks: SectorFundamentalStock[];
  };
  flows: {
    fii1dCr: number | null;
    dii1dCr: number | null;
    net1dCr: number | null;
    fii1wCr: number | null;
    dii1wCr: number | null;
    net1wCr: number | null;
    fii1mCr: number | null;
    dii1mCr: number | null;
    net1mCr: number | null;
    changePct: number | null;
    asOf: string | null;
  };
  demand: {
    demandScore: number;
    demandLabel: string;
    earningsPotential: number | null;
    newsImpactScore: number | null;
    cycleScore: number | null;
    themes: { id: string; name: string; impact: string; score: number; reason: string }[];
    source: 'long-term-shifts' | 'fundamentals';
  };
}

export interface SectorFlowLeader {
  slug: string;
  name: string;
  net1mCr: number;
  fii1mCr: number;
  dii1mCr: number;
}

export interface SectorDemandLeader {
  slug: string;
  name: string;
  demandScore: number;
  earningsPotential: number | null;
  newsImpactScore: number | null;
  topTheme: string | null;
}

export interface SectorFundamentalLeader {
  slug: string;
  name: string;
  fundamentalScore: number;
  quality: number;
  growth: number;
  valuation: number;
  roe: number | null;
  pe: number | null;
}

export interface SectorTechnicalLeader {
  slug: string;
  name: string;
  technicalScore: number;
  quadrant: QuadrantId;
  rotationScore: number;
  monthlyReturn: number | null;
}

export interface SectorFundamentalsArtifact {
  generatedAt: string;
  asOf: string | null;
  schemaVersion: number;
  method: string;
  inputs: {
    analysisGeneratedAt: string | null;
    sectorAnalysisGeneratedAt: string | null;
    sectorAnalysisAsOf: string | null;
    sectorFlowsGeneratedAt: string | null;
    sectorFlowsAsOf: string | null;
    longTermShiftsGeneratedAt: string | null;
  };
  market: {
    stage: 'Expansion' | 'Recovery' | 'Slowdown' | 'Contraction';
    stageRead: string;
    cycleRead: string;
    quadrantCounts: Record<QuadrantId, number>;
    flowsWindow: { from: string | null; to: string | null; sessions: number | null };
    fii1mCr: number | null;
    dii1mCr: number | null;
    total1mCr: number | null;
    moneyIn: SectorFlowLeader[];
    moneyOut: SectorFlowLeader[];
    moneyOutLabel: string;
    demandLeaders: SectorDemandLeader[];
    fundamentalLeaders: SectorFundamentalLeader[];
    technicalLeaders: SectorTechnicalLeader[];
    combinedLeaders: { slug: string; name: string; combinedScore: number; combinedLabel: string }[];
  };
  sectors: SectorPulse[];
}

const URLS = [
  '/data/sector-fundamentals.json',
  '/sector-fundamentals.json',
  'https://raw.githubusercontent.com/amant03/trading_algo/automation-data/frontend/public/sector-fundamentals.json',
];

export function pickSectorFundamentals(
  files: Array<SectorFundamentalsArtifact | null | undefined>,
): SectorFundamentalsArtifact | null {
  let best: SectorFundamentalsArtifact | null = null;
  let bestAt = '';
  for (const file of files) {
    if (!file || !Array.isArray(file.sectors) || !file.sectors.length) continue;
    if (!file.market || typeof file.market !== 'object') continue;
    const at = file.generatedAt ?? file.asOf ?? '';
    if (!best || at > bestAt) {
      best = file;
      bestAt = at;
    }
  }
  return best;
}

async function readSectorFundamentals(url: string): Promise<SectorFundamentalsArtifact | null> {
  try {
    const res = await fetch(url, { cache: 'no-store', signal: AbortSignal.timeout(12_000) });
    if (!res.ok) return null;
    const ct = res.headers.get('content-type') ?? '';
    if (ct.includes('text/html')) return null;
    return (await res.json()) as SectorFundamentalsArtifact;
  } catch {
    return null;
  }
}

let cached: Promise<SectorFundamentalsArtifact | null> | null = null;
let cachedValue: SectorFundamentalsArtifact | null = null;

export function peekSectorFundamentals(): SectorFundamentalsArtifact | null {
  return cachedValue;
}

export function loadSectorFundamentals(): Promise<SectorFundamentalsArtifact | null> {
  if (!cached) {
    cached = Promise.all(URLS.map(readSectorFundamentals)).then((files) => {
      const best = pickSectorFundamentals(files);
      if (!best) cached = null;
      else cachedValue = best;
      return best;
    });
  }
  return cached;
}
