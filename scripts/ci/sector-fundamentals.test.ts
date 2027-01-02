import assert from 'node:assert/strict';
import { buildSectorFundamentals } from './sector-fundamentals.ts';

function stock(symbol: string, opts: { pe: number; roe: number; rev: number; earn: number; score: number; capex?: number }) {
  return {
    symbol,
    name: `${symbol} Ltd`,
    price: 100,
    marketCap: 10_000_000_000,
    metrics: {
      pe: opts.pe,
      pb: 2,
      peg: 1,
      roe: opts.roe,
      netMargin: 12,
      revenueGrowth: opts.rev,
      earningsGrowth: opts.earn,
      debtToEquity: 0.4,
      dividendYield: 1,
    },
    screens: {
      buffett: { score: opts.score },
      lynch: { score: opts.score },
      graham: { score: opts.score },
    },
    verdict: { score: opts.score, rating: opts.score >= 70 ? 'Buy' : 'Hold' },
    management: { score: 70, grade: 'A' },
  };
}

const analysis = {
  generatedAt: '2026-12-24T00:00:00.000Z',
  stocks: {
    AAA: stock('AAA', { pe: 12, roe: 22, rev: 18, earn: 20, score: 75 }),
    BBB: stock('BBB', { pe: 24, roe: 14, rev: 10, earn: 12, score: 55 }),
    CCC: stock('CCC', { pe: 40, roe: 8, rev: 4, earn: 2, score: 40 }),
    DDD: stock('DDD', { pe: 18, roe: 16, rev: 14, earn: 16, score: 65 }),
    EEE: stock('EEE', { pe: 20, roe: 15, rev: 12, earn: 14, score: 60 }),
  },
};

const sectorAnalysis = {
  generatedAt: '2026-12-24T01:00:00.000Z',
  asOf: '2026-12-24',
  sectors: [
    { slug: 'alpha', name: 'Alpha', rsScore: 80, momentumScore: 60, rotationScore: 72, quadrant: 'leading' as const, monthlyReturn: 5, members: 2 },
    { slug: 'beta', name: 'Beta', rsScore: -60, momentumScore: -50, rotationScore: -56, quadrant: 'lagging' as const, monthlyReturn: -4, members: 3 },
  ],
  symbolSectors: { AAA: 'alpha', BBB: 'alpha', CCC: 'beta', DDD: 'beta', EEE: 'beta' },
};

const sectorFlows = {
  generatedAt: '2026-12-08T00:00:00.000Z',
  asOf: '2026-12-08',
  windows: [
    {
      id: '1w',
      from: '2026-12-02',
      to: '2026-12-08',
      sessions: 5,
      fiiTotalCr: 100,
      diiTotalCr: 100,
      sectors: [
        { slug: 'alpha', name: 'Alpha', fiiCr: 60, diiCr: 40, changePct: 1 },
        { slug: 'beta', name: 'Beta', fiiCr: 10, diiCr: 5, changePct: 0.2 },
      ],
    },
    {
      id: '1m',
      from: '2026-11-06',
      to: '2026-12-08',
      sessions: 21,
      fiiTotalCr: 500,
      diiTotalCr: -100,
      sectors: [
        { slug: 'alpha', name: 'Alpha', fiiCr: 400, diiCr: 50, changePct: 2 },
        { slug: 'beta', name: 'Beta', fiiCr: -50, diiCr: -20, changePct: -1 },
      ],
    },
  ],
};

const longTermShifts = {
  generatedAt: '2026-12-24T02:00:00.000Z',
  sectors: [
    {
      slug: 'alpha',
      earningsPotential: 80,
      newsImpactScore: 60,
      cycleScore: 85,
      themes: [{ id: 'ai', name: 'AI demand', impact: 'positive', score: 0.8, reason: 'Order wins support growth.' }],
    },
    {
      slug: 'beta',
      earningsPotential: 40,
      newsImpactScore: 30,
      cycleScore: 20,
      themes: [],
    },
  ],
};

const artifact = buildSectorFundamentals({
  analysis,
  sectorAnalysis,
  sectorFlows,
  longTermShifts,
  generatedAt: '2026-12-24T03:00:00.000Z',
});

assert.equal(artifact.sectors.length, 2, 'one row per technical sector');
const alpha = artifact.sectors[0];
const beta = artifact.sectors[1];
assert.equal(alpha.slug, 'alpha', 'stronger combined sector ranks first');
assert.equal(alpha.rank, 1);
assert.equal(beta.rank, 2);
assert.equal(alpha.fundamental.stocksCovered, 2, 'maps all basket constituents');
assert.equal(alpha.fundamental.metrics.pe, 18, 'PE is the median of mapped constituents');
assert.equal(alpha.fundamental.metrics.roe, 18, 'ROE is the median');
assert.equal(alpha.demand.source, 'long-term-shifts');
assert.equal(alpha.demand.demandScore, 73, 'demand = 0.65 earnings potential + 0.35 news impact');
assert.equal(alpha.flows.net1mCr, 450, 'net flow = FII + DII for 1M');
assert.equal(beta.flows.net1mCr, -70, 'negative net flow kept signed');
assert.equal(artifact.market.moneyIn[0].slug, 'alpha');
assert.equal(artifact.market.moneyOut[0].slug, 'beta');
assert.equal(artifact.market.moneyOutLabel, 'Largest outflows');
assert.equal(artifact.market.stage, 'Expansion', 'leading dominates quadrant count');
assert.equal(artifact.market.fii1mCr, 500);
assert.equal(artifact.market.dii1mCr, -100);
const expectedCombined =
  Math.round(
    (0.34 * alpha.technicalScore +
      0.28 * alpha.fundamentalScore +
      0.2 * alpha.flowScore +
      0.18 * alpha.demandScore) *
      10,
  ) / 10;
assert.equal(alpha.combinedScore, expectedCombined, 'combined score follows the documented weights');
assert.ok(alpha.combinedScore > beta.combinedScore, 'positive technical/fundamental/flow/demand outranks weak');
assert.ok(alpha.fundamental.topStocks.length === 2);
assert.equal(alpha.fundamental.topStocks[0].symbol, 'AAA', 'top fundamental stock ranks first');

// All-positive sector flows must say "smallest inflows" rather than "outflows".
const positiveFlows = structuredClone(sectorFlows);
positiveFlows.windows[1].sectors = [
  { slug: 'alpha', name: 'Alpha', fiiCr: 400, diiCr: 50, changePct: 2 },
  { slug: 'beta', name: 'Beta', fiiCr: 20, diiCr: 10, changePct: 0.4 },
];
const positive = buildSectorFundamentals({
  analysis,
  sectorAnalysis,
  sectorFlows: positiveFlows,
  longTermShifts,
  generatedAt: '2026-12-24T03:00:00.000Z',
});
assert.equal(positive.market.moneyOutLabel, 'Smallest inflows');
assert.equal(positive.market.moneyOut[0].slug, 'beta', 'smallest inflow is listed first');

// Missing long-term shifts degrades to a fundamentals-driven demand score.
const fallback = buildSectorFundamentals({
  analysis,
  sectorAnalysis,
  sectorFlows,
  longTermShifts: null,
  generatedAt: '2026-12-24T03:00:00.000Z',
});
assert.equal(fallback.sectors[0].demand.source, 'fundamentals');
assert.ok(fallback.sectors[0].demandScore >= 0 && fallback.sectors[0].demandScore <= 100);
assert.ok(fallback.market.cycleRead.length > 20);

console.log('sector-fundamentals tests passed');
