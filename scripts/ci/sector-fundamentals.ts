/**
 * Sector fundamentals + combined sector pulse.
 *
 * Deterministic roll-up of already-published artifacts:
 *   analysis.json          per-stock fundamentals (Screener/Yahoo metrics, verdicts, management)
 *   sector-analysis.json   baskets, symbol → sector map, technical rotation
 *   sector-flows.json      1D/1W/1M FII/DII money flow per sector
 *   long-term-shifts.json  earnings potential, news impact and demand themes per sector
 *
 * Produces one compact file for the Sectors page:
 *   frontend/public/sector-fundamentals.json
 *
 * Score definitions are absolute and reproducible:
 *   quality        ROE and net margin (median across mapped constituents)
 *   growth         revenue + earnings growth (weighted 40/60)
 *   valuation      P/E, P/B and PEG
 *   balance sheet  debt-to-equity (neutral 55 when not reported)
 *   management     management scan score (neutral 55 when not scanned)
 *   fundamental    0.30 quality + 0.30 growth + 0.22 valuation + 0.10 balance sheet + 0.08 management
 *   technical      50 + rotationScore / 2
 *   money flow     percentile rank of 1M and 1W net FII+DII flow across sectors (70/30)
 *   demand         0.65 earnings potential + 0.35 news impact (long-term shifts)
 *   combined       0.34 technical + 0.28 fundamental + 0.20 money flow + 0.18 demand
 *
 * Writes: frontend/public/sector-fundamentals.json
 * Run: npx tsx scripts/ci/sector-fundamentals.ts
 */

import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const PUB = process.env.SECTOR_FUND_IN_DIR || join(process.cwd(), 'frontend', 'public');
const OUT = process.env.SECTOR_FUND_OUT || join(PUB, 'sector-fundamentals.json');

export type QuadrantId = 'leading' | 'improving' | 'weakening' | 'lagging';

interface AnalysisStock {
  symbol?: string;
  name?: string;
  sector?: string;
  industry?: string;
  price?: number | null;
  marketCap?: number | null;
  metrics?: Record<string, number | null | undefined>;
  screens?: {
    buffett?: { score?: number; grade?: string; thesis?: string } | null;
    lynch?: { score?: number; grade?: string; thesis?: string } | null;
    graham?: { score?: number; grade?: string; thesis?: string } | null;
  } | null;
  verdict?: { score?: number; grade?: string; rating?: string; summary?: string } | null;
  management?: { score?: number | null; grade?: string | null; thesis?: string | null } | null;
}

interface AnalysisFile {
  generatedAt?: string;
  stocks?: Record<string, AnalysisStock>;
}

interface SectorAnalysisFile {
  generatedAt?: string;
  asOf?: string;
  header?: {
    quadrants?: Record<QuadrantId, number>;
    marketBreadth?: number;
  };
  sectors?: {
    slug?: string;
    name?: string;
    rsScore?: number | null;
    momentumScore?: number | null;
    rotationScore?: number | null;
    quadrant?: QuadrantId | null;
    weeklyReturn?: number | null;
    monthlyReturn?: number | null;
    threeMonthReturn?: number | null;
    yearReturn?: number | null;
    rsi?: number | null;
    breadth?: number | null;
    members?: number | null;
  }[];
  symbolSectors?: Record<string, string>;
}

interface SectorFlowsFile {
  generatedAt?: string;
  asOf?: string;
  windows?: {
    id?: string;
    from?: string;
    to?: string;
    sessions?: number;
    fiiTotalCr?: number;
    diiTotalCr?: number;
    sectors?: {
      slug?: string;
      name?: string;
      marketCapCr?: number;
      fiiCr?: number;
      diiCr?: number;
      changePct?: number | null;
    }[];
  }[];
  reported?: { asOf?: string } | null;
}

interface LongTermShiftsFile {
  generatedAt?: string;
  sectors?: {
    slug?: string;
    earningsPotential?: number;
    newsImpactScore?: number;
    cycleScore?: number;
    themes?: { id?: string; name?: string; impact?: string; score?: number; reason?: string }[];
  }[];
}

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

export interface SectorFlowWindowValue {
  fiiCr: number;
  diiCr: number;
  netCr: number;
  changePct: number | null;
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
    moneyIn: { slug: string; name: string; net1mCr: number; fii1mCr: number; dii1mCr: number }[];
    moneyOut: { slug: string; name: string; net1mCr: number; fii1mCr: number; dii1mCr: number }[];
    moneyOutLabel: string;
    demandLeaders: { slug: string; name: string; demandScore: number; earningsPotential: number | null; newsImpactScore: number | null; topTheme: string | null }[];
    fundamentalLeaders: { slug: string; name: string; fundamentalScore: number; quality: number; growth: number; valuation: number; roe: number | null; pe: number | null }[];
    technicalLeaders: { slug: string; name: string; technicalScore: number; quadrant: QuadrantId; rotationScore: number; monthlyReturn: number | null }[];
    combinedLeaders: { slug: string; name: string; combinedScore: number; combinedLabel: string }[];
  };
  sectors: SectorPulse[];
}

const round = (n: number, d = 1): number => Math.round(n * 10 ** d) / 10 ** d;
const clamp = (n: number, lo = 0, hi = 100): number => Math.max(lo, Math.min(hi, n));
const num = (v: unknown): number | null =>
  typeof v === 'number' && Number.isFinite(v) ? v : null;

function median(values: Array<number | null | undefined>): number | null {
  const clean = values.filter((v): v is number => typeof v === 'number' && Number.isFinite(v)).sort((a, b) => a - b);
  if (!clean.length) return null;
  const mid = Math.floor(clean.length / 2);
  return clean.length % 2 ? clean[mid] : (clean[mid - 1] + clean[mid]) / 2;
}

function percentileRanks(values: Array<number | null>): Array<number | null> {
  const indexed = values
    .map((v, i) => ({ v, i }))
    .filter((row): row is { v: number; i: number } => row.v != null)
    .sort((a, b) => a.v - b.v);
  const out: Array<number | null> = values.map(() => null);
  const n = indexed.length;
  for (let rank = 0; rank < n; rank++) {
    out[indexed[rank].i] = n === 1 ? 50 : round((rank / (n - 1)) * 100, 1);
  }
  return out;
}

function qualityScore(roe: number | null, netMargin: number | null): number {
  const roePart = roe == null ? 50 : clamp((roe / 25) * 100);
  const marginPart = netMargin == null ? 50 : clamp((netMargin / 20) * 100);
  return clamp(0.6 * roePart + 0.4 * marginPart);
}

function growthScore(revenueGrowth: number | null, earningsGrowth: number | null): number {
  const rev = revenueGrowth == null ? null : clamp(50 + revenueGrowth * 1.6);
  const earn = earningsGrowth == null ? null : clamp(50 + earningsGrowth * 1.6);
  if (rev != null && earn != null) return clamp(0.4 * rev + 0.6 * earn);
  return clamp(rev ?? earn ?? 50);
}

function valuationScore(pe: number | null, pb: number | null, peg: number | null): number {
  const pePart = pe == null || pe <= 0 ? null : clamp(100 - (pe - 8) * 1.8);
  const pbPart = pb == null || pb <= 0 ? null : clamp(100 - (pb - 1) * 11);
  const pegPart = peg == null || peg <= 0 ? null : clamp(100 - (peg - 0.5) * 35);
  const parts: Array<{ value: number; weight: number }> = [];
  if (pePart != null) parts.push({ value: pePart, weight: 0.5 });
  if (pbPart != null) parts.push({ value: pbPart, weight: 0.25 });
  if (pegPart != null) parts.push({ value: pegPart, weight: 0.25 });
  if (!parts.length) return 50;
  const totalWeight = parts.reduce((sum, part) => sum + part.weight, 0);
  return clamp(parts.reduce((sum, part) => sum + part.value * part.weight, 0) / totalWeight);
}

function balanceScore(debtToEquity: number | null): number {
  if (debtToEquity == null) return 55;
  return clamp(100 - Math.max(0, debtToEquity) * 45);
}

function valuationLabel(pe: number | null, growth: number): string {
  if (pe == null) return 'No P/E';
  if (pe <= 15) return 'Cheap';
  if (pe <= 25) return growth >= 65 ? 'Reasonable' : 'Fair';
  if (pe <= 40) return 'Expensive';
  return 'Rich';
}

function growthLabel(rev: number | null, earn: number | null): string {
  const values = [rev, earn].filter((v): v is number => v != null);
  if (!values.length) return 'No data';
  const avg = values.reduce((a, b) => a + b, 0) / values.length;
  if (avg >= 20) return 'Fast';
  if (avg >= 10) return 'Steady';
  if (avg >= 0) return 'Slow';
  return 'Shrinking';
}

function qualityLabel(score: number): string {
  if (score >= 75) return 'High';
  if (score >= 60) return 'Good';
  if (score >= 40) return 'Modest';
  return 'Weak';
}

function demandLabel(score: number): string {
  if (score >= 70) return 'Strong demand';
  if (score >= 55) return 'Improving demand';
  if (score >= 40) return 'Mixed demand';
  return 'Weak demand';
}

function combinedLabel(score: number): string {
  if (score >= 68) return 'Cycle leader';
  if (score >= 58) return 'Strong setup';
  if (score >= 48) return 'Balanced';
  if (score >= 38) return 'Mixed';
  return 'Laggard';
}

function cr(value: number | null): string {
  if (value == null) return '—';
  const sign = value >= 0 ? '+' : '−';
  return `${sign}₹${Math.abs(Math.round(value)).toLocaleString('en-IN')} cr`;
}

function stockScore(stock: AnalysisStock): {
  quality: number | null;
  growth: number | null;
  valuation: number | null;
  fundamental: number;
} {
  const m = stock.metrics ?? {};
  const quality = num(stock.screens?.buffett?.score) ?? round(qualityScore(num(m.roe), num(m.netMargin)));
  const growth = num(stock.screens?.lynch?.score) ?? round(growthScore(num(m.revenueGrowth), num(m.earningsGrowth)));
  const valuation = num(stock.screens?.graham?.score) ?? round(valuationScore(num(m.pe), num(m.pb), num(m.peg)));
  const verdict = num(stock.verdict?.score) ?? 50;
  const management = num(stock.management?.score) ?? 55;
  const fundamental = clamp(round(0.3 * quality + 0.3 * growth + 0.22 * valuation + 0.1 * management + 0.08 * verdict));
  return {
    quality: num(stock.screens?.buffett?.score),
    growth: num(stock.screens?.lynch?.score),
    valuation: num(stock.screens?.graham?.score),
    fundamental,
  };
}

export function buildSectorFundamentals(input: {
  analysis: AnalysisFile | null;
  sectorAnalysis: SectorAnalysisFile;
  sectorFlows: SectorFlowsFile | null;
  longTermShifts: LongTermShiftsFile | null;
  generatedAt?: string;
}): SectorFundamentalsArtifact {
  const { analysis, sectorAnalysis, sectorFlows, longTermShifts } = input;
  const generatedAt = input.generatedAt ?? new Date().toISOString();
  const stocks = analysis?.stocks ?? {};
  const sectorRows = Array.isArray(sectorAnalysis.sectors) ? sectorAnalysis.sectors : [];
  const symbolSectors = sectorAnalysis.symbolSectors ?? {};
  if (!sectorRows.length) throw new Error('sector-analysis.json has no sectors');

  const symbolsBySlug = new Map<string, string[]>();
  for (const [symbol, slug] of Object.entries(symbolSectors)) {
    if (!slug) continue;
    const list = symbolsBySlug.get(slug) ?? [];
    list.push(symbol.toUpperCase());
    symbolsBySlug.set(slug, list);
  }

  const ltsBySlug = new Map<string, NonNullable<LongTermShiftsFile['sectors']>[number]>();
  for (const row of longTermShifts?.sectors ?? []) {
    if (row?.slug) ltsBySlug.set(row.slug, row);
  }

  const flowWindows = new Map<string, NonNullable<SectorFlowsFile['windows']>[number]>();
  for (const window of sectorFlows?.windows ?? []) {
    if (window?.id) flowWindows.set(window.id, window);
  }
  const flowsAsOf = sectorFlows?.asOf ?? null;

  type Draft = Omit<SectorPulse, 'rank' | 'combinedScore' | 'combinedLabel' | 'flowScore' | 'demandScore' | 'read' | 'divergence'> & {
    flowWindowValues: Record<'1d' | '1w' | '1m', SectorFlowWindowValue | null>;
    rawDemand: { score: number; source: 'long-term-shifts' | 'fundamentals'; earningsPotential: number | null; newsImpactScore: number | null; cycleScore: number | null; themes: SectorPulse['demand']['themes'] };
  };

  const drafts: Draft[] = sectorRows.map((row) => {
    const slug = String(row.slug ?? '');
    const name = String(row.name ?? slug);
    const symbols = symbolsBySlug.get(slug) ?? [];
    const covered = symbols
      .map((symbol) => ({ symbol, stock: stocks[symbol] }))
      .filter((item): item is { symbol: string; stock: AnalysisStock } => !!item.stock);

    const metric = (key: string): number | null => median(covered.map((item) => num(item.stock.metrics?.[key])));
    const pe = metric('pe');
    const pb = metric('pb');
    const peg = metric('peg');
    const roe = metric('roe');
    const roce = metric('roce');
    const netMargin = metric('netMargin');
    const operatingMargin = metric('operatingMargin');
    const revenueGrowth = metric('revenueGrowth');
    const earningsGrowth = metric('earningsGrowth');
    const debtToEquity = metric('debtToEquity');
    const dividendYield = metric('dividendYield');
    const marketCapCr =
      median(covered.map((item) => (num(item.stock.marketCap) == null ? null : num(item.stock.marketCap)! / 1e7))) ?? null;

    const quality = clamp(round(qualityScore(roe, netMargin)));
    const growth = clamp(round(growthScore(revenueGrowth, earningsGrowth)));
    const valuation = clamp(round(valuationScore(pe, pb, peg)));
    const balanceSheet = clamp(round(balanceScore(debtToEquity)));
    const management = clamp(
      round(median(covered.map((item) => num(item.stock.management?.score))) ?? 55),
    );
    const fundamental = clamp(
      round(0.3 * quality + 0.3 * growth + 0.22 * valuation + 0.1 * balanceSheet + 0.08 * management),
    );

    const topStocks: SectorFundamentalStock[] = covered
      .map(({ symbol, stock }) => {
        const m = stock.metrics ?? {};
        const scored = stockScore(stock);
        return {
          symbol,
          name: String(stock.name ?? symbol),
          price: num(stock.price),
          marketCapCr: num(stock.marketCap) == null ? null : round(num(stock.marketCap)! / 1e7, 0),
          pe: num(m.pe),
          pb: num(m.pb),
          roe: num(m.roe),
          roce: num(m.roce),
          revenueGrowth: num(m.revenueGrowth),
          earningsGrowth: num(m.earningsGrowth),
          netMargin: num(m.netMargin),
          debtToEquity: num(m.debtToEquity),
          dividendYield: num(m.dividendYield),
          fundamentalScore: scored.fundamental,
          quality: scored.quality,
          growth: scored.growth,
          valuation: scored.valuation,
          verdictScore: num(stock.verdict?.score),
          verdictRating: typeof stock.verdict?.rating === 'string' ? stock.verdict.rating : null,
          managementScore: num(stock.management?.score),
          managementGrade: typeof stock.management?.grade === 'string' ? stock.management.grade : null,
        };
      })
      .sort((a, b) => b.fundamentalScore - a.fundamentalScore || (b.marketCapCr ?? 0) - (a.marketCapCr ?? 0))
      .slice(0, 6);

    const flowByWindow = (id: '1d' | '1w' | '1m'): SectorFlowWindowValue | null => {
      const window = flowWindows.get(id);
      const rowFlow = window?.sectors?.find((sector) => sector.slug === slug);
      if (!rowFlow) return null;
      const fiiCr = num(rowFlow.fiiCr) ?? 0;
      const diiCr = num(rowFlow.diiCr) ?? 0;
      return { fiiCr: round(fiiCr, 2), diiCr: round(diiCr, 2), netCr: round(fiiCr + diiCr, 2), changePct: num(rowFlow.changePct) };
    };
    const oneDay = flowByWindow('1d');
    const oneWeek = flowByWindow('1w');
    const oneMonth = flowByWindow('1m');

    const lts = ltsBySlug.get(slug);
    const earningsPotential = lts ? round(num(lts.earningsPotential) ?? 50) : null;
    const newsImpactScore = lts ? round(num(lts.newsImpactScore) ?? 50) : null;
    const themes = (lts?.themes ?? []).map((theme) => ({
      id: String(theme.id ?? ''),
      name: String(theme.name ?? 'Theme'),
      impact: String(theme.impact ?? 'neutral'),
      score: round(num(theme.score) ?? 0, 2),
      reason: String(theme.reason ?? ''),
    }));
    const rawDemand = lts
      ? {
          score: clamp(round(0.65 * (earningsPotential ?? 50) + 0.35 * (newsImpactScore ?? 50))),
          source: 'long-term-shifts' as const,
          earningsPotential,
          newsImpactScore,
          cycleScore: round(num(lts.cycleScore) ?? 50),
          themes,
        }
      : {
          score: clamp(round(0.6 * growth + 0.4 * quality)),
          source: 'fundamentals' as const,
          earningsPotential: null,
          newsImpactScore: null,
          cycleScore: null,
          themes: [],
        };

    const technicalScore = clamp(round(50 + (num(row.rotationScore) ?? 0) / 2));
    const quadrant: QuadrantId =
      row.quadrant === 'leading' || row.quadrant === 'improving' || row.quadrant === 'weakening' || row.quadrant === 'lagging'
        ? row.quadrant
        : (num(row.rotationScore) ?? 0) >= 0
          ? 'leading'
          : 'lagging';

    return {
      slug,
      name,
      technicalScore,
      fundamentalScore: fundamental,
      technical: {
        quadrant,
        rsScore: round(num(row.rsScore) ?? 0),
        momentumScore: round(num(row.momentumScore) ?? 0),
        rotationScore: round(num(row.rotationScore) ?? 0),
        weeklyReturn: num(row.weeklyReturn),
        monthlyReturn: num(row.monthlyReturn),
        threeMonthReturn: num(row.threeMonthReturn),
        yearReturn: num(row.yearReturn),
        rsi: num(row.rsi),
        breadth: num(row.breadth),
        basketMembers: num(row.members) ?? 0,
      },
      fundamental: {
        stocksCovered: covered.length,
        metrics: {
          pe: pe == null ? null : round(pe),
          pb: pb == null ? null : round(pb, 2),
          peg: peg == null ? null : round(peg, 2),
          roe: roe == null ? null : round(roe),
          roce: roce == null ? null : round(roce),
          netMargin: netMargin == null ? null : round(netMargin),
          operatingMargin: operatingMargin == null ? null : round(operatingMargin),
          revenueGrowth: revenueGrowth == null ? null : round(revenueGrowth),
          earningsGrowth: earningsGrowth == null ? null : round(earningsGrowth),
          debtToEquity: debtToEquity == null ? null : round(debtToEquity, 2),
          dividendYield: dividendYield == null ? null : round(dividendYield, 2),
          marketCapCr: marketCapCr == null ? null : round(marketCapCr, 0),
        },
        scores: { quality, growth, valuation, balanceSheet, management, fundamental },
        labels: {
          valuation: valuationLabel(pe, growth),
          growth: growthLabel(revenueGrowth, earningsGrowth),
          quality: qualityLabel(quality),
        },
        coverage: {
          pe: covered.length ? Math.round((covered.filter((item) => num(item.stock.metrics?.pe) != null).length / covered.length) * 100) : 0,
          roe: covered.length ? Math.round((covered.filter((item) => num(item.stock.metrics?.roe) != null).length / covered.length) * 100) : 0,
          growth: covered.length
            ? Math.round(
                (covered.filter(
                  (item) =>
                    num(item.stock.metrics?.revenueGrowth) != null || num(item.stock.metrics?.earningsGrowth) != null,
                ).length /
                  covered.length) *
                  100,
              )
            : 0,
        },
        topStocks,
      },
      flows: {
        fii1dCr: oneDay?.fiiCr ?? null,
        dii1dCr: oneDay?.diiCr ?? null,
        net1dCr: oneDay?.netCr ?? null,
        fii1wCr: oneWeek?.fiiCr ?? null,
        dii1wCr: oneWeek?.diiCr ?? null,
        net1wCr: oneWeek?.netCr ?? null,
        fii1mCr: oneMonth?.fiiCr ?? null,
        dii1mCr: oneMonth?.diiCr ?? null,
        net1mCr: oneMonth?.netCr ?? null,
        changePct: oneDay?.changePct ?? null,
        asOf: flowsAsOf,
      },
      demand: {
        demandScore: rawDemand.score,
        demandLabel: demandLabel(rawDemand.score),
        earningsPotential: rawDemand.earningsPotential,
        newsImpactScore: rawDemand.newsImpactScore,
        cycleScore: rawDemand.cycleScore,
        themes: rawDemand.themes,
        source: rawDemand.source,
      },
      flowWindowValues: { '1d': oneDay, '1w': oneWeek, '1m': oneMonth },
      rawDemand,
    };
  });

  const flow1mRanks = percentileRanks(drafts.map((row) => row.flowWindowValues['1m']?.netCr ?? null));
  const flow1wRanks = percentileRanks(drafts.map((row) => row.flowWindowValues['1w']?.netCr ?? null));

  const scored: SectorPulse[] = drafts.map((draft, index) => {
    const { flowWindowValues: _flowWindowValues, rawDemand: _rawDemand, ...rest } = draft;
    const flowScore = clamp(round(0.7 * (flow1mRanks[index] ?? 50) + 0.3 * (flow1wRanks[index] ?? 50)));
    const combinedScore = clamp(
      round(
        0.34 * draft.technicalScore +
          0.28 * draft.fundamentalScore +
          0.2 * flowScore +
          0.18 * draft.demand.demandScore,
      ),
    );
    const techFundGap = draft.technicalScore - draft.fundamentalScore;
    const divergence =
      techFundGap >= 18
        ? 'Price strength is ahead of fundamentals'
        : techFundGap <= -18
          ? 'Fundamentals are ahead of price'
          : flowScore >= 60 && draft.technicalScore >= 60
            ? 'Money flow and trend are aligned'
            : flowScore < 40 && draft.technicalScore >= 60
              ? 'Price is strong but money flow is leaving'
              : flowScore >= 60 && draft.technicalScore < 45
                ? 'Early accumulation before the trend turns'
                : 'Balanced across trend, money and fundamentals';

    const flowRead =
      draft.flows.net1mCr == null
        ? 'no sector flow print on file'
        : `${cr(draft.flows.net1mCr)} net FII+DII flow over 1M`;
    const demandReason = draft.demand.themes.find((theme) => theme.impact === 'positive')?.reason;
    const read =
      `${draft.name} is ${draft.technical.quadrant} on the price cycle (${draft.technicalScore}/100), ` +
      `${flowRead}, ${draft.demand.demandLabel.toLowerCase()} (${draft.demand.demandScore}/100), and ` +
      `${draft.fundamental.labels.quality.toLowerCase()} quality with ${draft.fundamental.labels.growth.toLowerCase()} growth ` +
      `(fundamentals ${draft.fundamentalScore}/100). ${divergence}.` +
      (demandReason ? ` Demand driver: ${demandReason}` : '');

    return {
      ...rest,
      rank: 0,
      combinedScore,
      combinedLabel: combinedLabel(combinedScore),
      flowScore,
      demandScore: draft.demand.demandScore,
      divergence,
      read,
    };
  });

  scored.sort((a, b) => b.combinedScore - a.combinedScore || b.fundamentalScore - a.fundamentalScore);
  scored.forEach((row, index) => {
    row.rank = index + 1;
  });

  const quadrantCounts: Record<QuadrantId, number> = {
    leading: 0,
    improving: 0,
    weakening: 0,
    lagging: 0,
  };
  for (const row of scored) quadrantCounts[row.technical.quadrant] += 1;
  const dominant = (Object.entries(quadrantCounts) as Array<[QuadrantId, number]>).sort((a, b) => b[1] - a[1])[0]?.[0] ?? 'lagging';
  const stage: SectorFundamentalsArtifact['market']['stage'] =
    dominant === 'leading'
      ? 'Expansion'
      : dominant === 'improving'
        ? 'Recovery'
        : dominant === 'weakening'
          ? 'Slowdown'
          : 'Contraction';

  const byFlow = [...scored]
    .filter((row) => row.flows.net1mCr != null)
    .sort((a, b) => (b.flows.net1mCr ?? 0) - (a.flows.net1mCr ?? 0));
  const moneyIn = byFlow.slice(0, 5).map((row) => ({
    slug: row.slug,
    name: row.name,
    net1mCr: row.flows.net1mCr ?? 0,
    fii1mCr: row.flows.fii1mCr ?? 0,
    dii1mCr: row.flows.dii1mCr ?? 0,
  }));
  const negativeFlows = byFlow.filter((row) => (row.flows.net1mCr ?? 0) < 0);
  const moneyOutRows =
    negativeFlows.length > 0
      ? [...negativeFlows].sort((a, b) => (a.flows.net1mCr ?? 0) - (b.flows.net1mCr ?? 0)).slice(0, 5)
      : [...byFlow].reverse().slice(0, 5);
  const moneyOutLabel = negativeFlows.length > 0 ? 'Largest outflows' : 'Smallest inflows';
  const moneyOut = moneyOutRows.map((row) => ({
    slug: row.slug,
    name: row.name,
    net1mCr: row.flows.net1mCr ?? 0,
    fii1mCr: row.flows.fii1mCr ?? 0,
    dii1mCr: row.flows.dii1mCr ?? 0,
  }));

  const demandLeaders = [...scored]
    .sort((a, b) => b.demandScore - a.demandScore)
    .slice(0, 5)
    .map((row) => ({
      slug: row.slug,
      name: row.name,
      demandScore: row.demandScore,
      earningsPotential: row.demand.earningsPotential,
      newsImpactScore: row.demand.newsImpactScore,
      topTheme:
        row.demand.themes.find((theme) => theme.impact === 'positive')?.name ??
        row.demand.themes[0]?.name ??
        null,
    }));

  const fundamentalLeaders = [...scored]
    .sort((a, b) => b.fundamentalScore - a.fundamentalScore)
    .slice(0, 5)
    .map((row) => ({
      slug: row.slug,
      name: row.name,
      fundamentalScore: row.fundamentalScore,
      quality: row.fundamental.scores.quality,
      growth: row.fundamental.scores.growth,
      valuation: row.fundamental.scores.valuation,
      roe: row.fundamental.metrics.roe,
      pe: row.fundamental.metrics.pe,
    }));

  const technicalLeaders = [...scored]
    .filter((row) => row.technical.quadrant === 'leading' || row.technical.quadrant === 'improving')
    .sort((a, b) => b.technicalScore - a.technicalScore)
    .slice(0, 5)
    .map((row) => ({
      slug: row.slug,
      name: row.name,
      technicalScore: row.technicalScore,
      quadrant: row.technical.quadrant,
      rotationScore: row.technical.rotationScore,
      monthlyReturn: row.technical.monthlyReturn,
    }));

  const combinedLeaders = scored.slice(0, 5).map((row) => ({
    slug: row.slug,
    name: row.name,
    combinedScore: row.combinedScore,
    combinedLabel: row.combinedLabel,
  }));

  const oneMonthWindow = flowWindows.get('1m');
  const fii1mCr = num(oneMonthWindow?.fiiTotalCr);
  const dii1mCr = num(oneMonthWindow?.diiTotalCr);
  const total1mCr = fii1mCr == null && dii1mCr == null ? null : (fii1mCr ?? 0) + (dii1mCr ?? 0);

  const topInflow = moneyIn[0];
  const topOutflow = moneyOut[0];
  const topDemand = demandLeaders[0];
  const topFund = fundamentalLeaders[0];
  const stageRead =
    `${stage}: ${quadrantCounts.leading} sectors are leading, ${quadrantCounts.improving} improving, ` +
    `${quadrantCounts.weakening} weakening and ${quadrantCounts.lagging} lagging on the price cycle. ` +
    (topInflow
      ? `The largest 1M money inflow is ${topInflow.name} (${cr(topInflow.net1mCr)}). `
      : '') +
    (topDemand ? `Future-demand scores favour ${topDemand.name} (${topDemand.demandScore}/100).` : '');
  const cycleRead =
    (oneMonthWindow
      ? `Over ${oneMonthWindow.from ?? '—'} to ${oneMonthWindow.to ?? '—'} (${oneMonthWindow.sessions ?? '—'} sessions), ` +
        `FII net flow was ${cr(fii1mCr)} and DII net flow was ${cr(dii1mCr)}. `
      : 'Sector flow windows are not on file. ') +
    (topInflow && topOutflow
      ? `Money moved most into ${moneyIn.map((row) => row.name).slice(0, 3).join(', ')}; ` +
        (negativeFlows.length > 0
          ? `largest outflows were ${moneyOut.map((row) => row.name).slice(0, 3).join(', ')}. `
          : `the smallest inflows were ${moneyOut.map((row) => row.name).slice(0, 3).join(', ')}. `)
      : '') +
    (topDemand && topFund
      ? `Demand themes lead ${demandLeaders.map((row) => row.name).slice(0, 3).join(', ')}; ` +
        `fundamentals lead ${fundamentalLeaders.map((row) => row.name).slice(0, 3).join(', ')}.`
      : '');

  return {
    generatedAt,
    asOf: sectorAnalysis.asOf ?? null,
    schemaVersion: 1,
    method:
      'Deterministic roll-up of published sector technicals, Screener fundamentals, 1D/1W/1M FII/DII sector flows and long-term demand themes. Combined score = 0.34 technical + 0.28 fundamental + 0.20 money flow + 0.18 demand. Descriptive research, not investment advice.',
    inputs: {
      analysisGeneratedAt: analysis?.generatedAt ?? null,
      sectorAnalysisGeneratedAt: sectorAnalysis.generatedAt ?? null,
      sectorAnalysisAsOf: sectorAnalysis.asOf ?? null,
      sectorFlowsGeneratedAt: sectorFlows?.generatedAt ?? null,
      sectorFlowsAsOf: flowsAsOf,
      longTermShiftsGeneratedAt: longTermShifts?.generatedAt ?? null,
    },
    market: {
      stage,
      stageRead,
      cycleRead,
      quadrantCounts,
      flowsWindow: {
        from: oneMonthWindow?.from ?? null,
        to: oneMonthWindow?.to ?? null,
        sessions: num(oneMonthWindow?.sessions),
      },
      fii1mCr: fii1mCr == null ? null : round(fii1mCr, 2),
      dii1mCr: dii1mCr == null ? null : round(dii1mCr, 2),
      total1mCr: total1mCr == null ? null : round(total1mCr, 2),
      moneyIn,
      moneyOut,
      moneyOutLabel,
      demandLeaders,
      fundamentalLeaders,
      technicalLeaders,
      combinedLeaders,
    },
    sectors: scored,
  };
}

function readJson<T>(file: string): T | null {
  const path = join(PUB, file);
  if (!existsSync(path)) return null;
  try {
    return JSON.parse(readFileSync(path, 'utf8')) as T;
  } catch {
    return null;
  }
}

function main(): void {
  const sectorAnalysis = readJson<SectorAnalysisFile>('sector-analysis.json');
  if (!sectorAnalysis || !Array.isArray(sectorAnalysis.sectors) || !sectorAnalysis.sectors.length) {
    throw new Error('sector-analysis.json not found — run scripts/ci/sector-analysis.ts first');
  }
  const analysis = readJson<AnalysisFile>('analysis.json');
  const sectorFlows = readJson<SectorFlowsFile>('sector-flows.json');
  const longTermShifts = readJson<LongTermShiftsFile>('long-term-shifts.json');
  const artifact = buildSectorFundamentals({
    analysis,
    sectorAnalysis,
    sectorFlows,
    longTermShifts,
  });
  mkdirSync(dirname(OUT), { recursive: true });
  const tmp = `${OUT}.tmp`;
  writeFileSync(tmp, `${JSON.stringify(artifact)}\n`);
  renameSync(tmp, OUT);
  console.log(
    `sector-fundamentals: ${artifact.sectors.length} sectors · stage ${artifact.market.stage} · ` +
      `${artifact.market.combinedLeaders[0]?.name ?? '—'} leads combined · -> ${OUT}`,
  );
}

const isMain = process.argv[1] !== undefined && fileURLToPath(import.meta.url) === process.argv[1];
if (isMain) {
  try {
    main();
  } catch (error) {
    console.error('sector-fundamentals failed:', error instanceof Error ? error.message : error);
    process.exitCode = 1;
  }
}
