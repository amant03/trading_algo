import assert from 'node:assert/strict';
import { auditAnalysis, auditStock, healAnalysis, resolveStockBasis } from './audit-basis.ts';
import {
  metricsFromScreenerView,
  resolveBasisView,
  sectorBasisPolicy,
  viewGrowth,
  type ScreenerView,
} from '../../frontend/src/lib/funda.ts';

function view(kind: 'consolidated' | 'standalone', salesTtm: number, salesFy: number, roe: number): ScreenerView {
  return {
    kind,
    exists: true,
    snapshot: {
      price: 100,
      marketCap: 10000,
      pe: 20,
      pb: 4,
      bookValue: 25,
      dividendYield: 1,
      roce: 25,
      roe,
      faceValue: 1,
      high: 120,
      low: 70,
      peg: null,
    },
    pl: null,
    bs: null,
    cf: null,
    quarters: null,
    ratios: null,
    ranges: [
      { label: 'Compounded Sales Growth', y10: null, y5: null, y3: null, y1: salesFy, ttm: salesTtm },
      { label: 'Compounded Profit Growth', y10: null, y5: null, y3: null, y1: salesFy, ttm: salesTtm },
    ],
    derived: {
      latestYear: '2026-03-31',
      roe,
      roce: 25,
      roa: 8,
      netMargin: 12,
      operatingMargin: 18,
      revenueGrowth: salesFy,
      earningsGrowth: salesFy,
      debtToEquity: 0.2,
      currentRatio: 1.5,
      quickRatio: 1.2,
      interestCoverage: 10,
      eps: 5,
      sales: 1000,
      netProfit: 120,
      netWorth: 500,
      totalDebt: 100,
      debtorDays: 40,
      inventoryDays: null,
      workingCapitalDays: 10,
      peg: null,
      byYear: [],
    },
  };
}

assert.equal(sectorBasisPolicy('Banks', 'Banks - Regional').view, 'standalone', 'banks default to standalone');
assert.equal(sectorBasisPolicy('Financial Services', 'Non Banking Financial Company (NBFC)').view, 'standalone');
assert.equal(sectorBasisPolicy('IT - Software', 'Information Technology Services').view, 'consolidated');
assert.equal(sectorBasisPolicy('Pharmaceuticals & Biotechnology', 'Drug Manufacturers').view, 'consolidated');
assert.equal(
  resolveBasisView(['consolidated'], sectorBasisPolicy('Banks', 'Banks')).fallbackUsed,
  true,
  'bank with only consolidated data falls back with a notice',
);

const tcsView = view('consolidated', 10, 4.6, 51.8);
assert.equal(viewGrowth(tcsView).revenueGrowth, 10, 'TTM growth wins over FY YoY');
const base = {
  symbol: 'TCS',
  name: 'TCS',
  sector: 'Technology',
  industry: 'IT',
  price: 100,
  marketCap: 10000,
  pe: 99,
  pb: 99,
  ps: null,
  peg: null,
  roe: 1,
  roce: 1,
  roa: 1,
  netMargin: 1,
  operatingMargin: 1,
  grossMargin: null,
  revenueGrowth: 4.6,
  earningsGrowth: 4.6,
  growth: 4.6,
  debtToEquity: 9,
  currentRatio: null,
  quickRatio: null,
  dividendYield: 0,
  eps: 1,
  bookValue: 1,
  beta: null,
  fiftyTwoWeekHigh: null,
  fiftyTwoWeekLow: null,
  avgVolume: null,
  promoterHolding: null,
  fiiHolding: null,
  targetLow: null,
  targetMean: null,
  targetHigh: null,
  analysts: null,
  description: null,
};
const expected = metricsFromScreenerView(base as never, tcsView);
assert.equal(expected.revenueGrowth, 10);
assert.equal(expected.pe, 20);
assert.equal(expected.roe, 51.8);
assert.equal(expected.growth, 10);

// Build a stock whose model used FY growth instead of TTM growth: audit catches it.
const stock = {
  symbol: 'TCS',
  name: 'TCS',
  sector: 'Technology',
  industry: 'IT',
  price: 100,
  marketCap: 10000,
  metrics: { ...expected, revenueGrowth: 4.6, earningsGrowth: 4.6, growth: 4.6 },
  financials: {
    symbol: 'TCS',
    name: 'TCS',
    broadSector: 'Technology',
    sector: 'IT - Software',
    industry: 'IT',
    sectorKind: 'generic',
    defaultView: 'consolidated',
    views: { consolidated: tcsView },
    finology: { view: 'consolidated', peg: null, essentials: [], ratios: [], bank: null },
  },
  verdict: { score: 50 },
  screens: {},
} as never;
const issues = auditStock('TCS', stock);
assert(issues.some((issue) => issue.code === 'ttm-growth-mismatch'), 'TTM vs model growth mismatch is flagged');

// A bank defaulting to consolidated is flagged; heal moves it to standalone.
const bankViewC = view('consolidated', 12, 10, 14);
const bankViewS = view('standalone', 9, 8, 16);
const bank = {
  symbol: 'HDFCBANK',
  name: 'HDFC Bank',
  sector: 'Banks',
  industry: 'Banks - Regional',
  price: 100,
  marketCap: 10000,
  metrics: { ...metricsFromScreenerView(base as never, bankViewC) },
  financials: {
    symbol: 'HDFCBANK',
    name: 'HDFC Bank',
    broadSector: 'Banks',
    sector: 'Banks',
    industry: 'Banks - Regional',
    sectorKind: 'bank',
    defaultView: 'consolidated',
    views: { consolidated: bankViewC, standalone: bankViewS },
    finology: { view: 'consolidated', peg: null, essentials: [], ratios: [], bank: null },
  },
  verdict: { score: 50 },
  screens: {},
} as never;
assert.equal(resolveStockBasis(bank as never).selected, 'standalone');
const bankIssues = auditStock('HDFCBANK', bank);
assert(bankIssues.some((issue) => issue.code === 'default-view-mismatch'), 'bank consolidated default is flagged');
const analysis = { stocks: { HDFCBANK: bank, TCS: stock } } as never;
const healed = healAnalysis(analysis);
assert(healed.changed.includes('HDFCBANK'));
assert.equal((analysis as never as { stocks: { HDFCBANK: { financials: { defaultView: string } } } }).stocks.HDFCBANK.financials.defaultView, 'standalone');
assert.equal(healed.clearedFinology, 1, 'mismatched Finology snapshot is cleared');
const after = auditAnalysis(analysis);
assert.equal(after.issues.filter((issue) => issue.severity === 'error').length, 0, 'healed analysis has no basis errors');

// Heal must also drop a stale management promoter check when the authoritative
// metric is null; otherwise validate-artifacts fails on CRSL after ratio-gaps.
const stalePromoterStock = {
  symbol: 'CRSL',
  name: 'CRSL',
  sector: 'Financials',
  industry: 'Capital Markets',
  price: 100,
  marketCap: 1000,
  metrics: { ...(metricsFromScreenerView(base as never, tcsView)), promoterHolding: null },
  financials: {
    symbol: 'CRSL',
    name: 'CRSL',
    broadSector: 'Financials',
    sector: 'Financials',
    industry: 'Capital Markets',
    sectorKind: 'generic',
    defaultView: 'consolidated',
    views: { consolidated: tcsView },
    finology: { view: 'consolidated', peg: null, essentials: [], ratios: [], bank: null },
  },
  management: {
    score: 78,
    grade: 'A',
    thesis: 'Management appears clean',
    founders: [],
    checks: [{ key: 'promoter', label: 'Promoter holding just 0.07% — weak insider alignment', severity: 'warn' }],
    cases: [],
    updatedAt: '2027-01-01T00:00:00.000Z',
  },
  verdict: { score: 50 },
  screens: {},
} as never;
const staleAnalysis = { stocks: { CRSL: stalePromoterStock } } as never;
const staleHealed = healAnalysis(staleAnalysis);
assert(staleHealed.changed.includes('CRSL'), 'stale promoter check counts as a heal change');
assert.equal(
  (stalePromoterStock as never as { management: { checks: { key: string }[] } }).management.checks.some(
    (check) => check.key === 'promoter',
  ),
  false,
  'promoter check is removed when metrics.promoterHolding is null',
);

console.log('audit-basis: ok');
