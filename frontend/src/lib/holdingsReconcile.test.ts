import assert from 'node:assert/strict';
import { reconcileAnalysisHoldings } from './holdingsReconcile.ts';
import type { OwnershipSnapshot } from './shareholding.ts';
import type { StockAnalysis } from '../types.ts';

const ownership: OwnershipSnapshot = {
  symbol: 'CGCL',
  asOf: 'Dec 2026',
  quarters: [
    { date: '2026-09-30', label: 'Sep 2026' },
    { date: '2026-12-31', label: 'Dec 2026' },
  ],
  rows: [
    { key: 'promoter', label: 'Promoters', values: [59.92, 51.42] },
    { key: 'fii', label: 'FIIs', values: [13, 20.35] },
    { key: 'dii', label: 'DIIs', values: [17.05, 17.3] },
  ],
  pledge: { value: 0, asOf: 'Dec 2026', series: [] },
  fetchedAt: '2026-12-28T00:00:00Z',
};

const stock = {
  symbol: 'CGCL',
  name: 'Capri Global Capital Limited',
  metrics: {
    pe: 23.19,
    promoterHolding: 1,
    fiiHolding: 0,
  },
  management: {
    score: 52,
    grade: 'B',
    thesis: 'Management flagged in public reporting — review the listed cases before sizing a position.',
    founders: [],
    checks: [
      { key: 'regulatory', label: '1 regulatory action headline(s)', severity: 'warn' },
      { key: 'promoter', label: 'Promoter holding just 1% — weak insider alignment', severity: 'warn' },
    ],
    cases: [],
    updatedAt: '2026-12-05T07:47:18.679Z',
  },
  opinion: {
    horizon: 'lt',
    stance: 'HOLD',
    conviction: 50,
    thesis: 'Wait.',
    risks: ['Promoter holding only 1%'],
  },
  screener: undefined,
} as unknown as StockAnalysis;

const fixed = reconcileAnalysisHoldings(stock, ownership);
assert.ok(fixed, 'analysis returned');
assert.equal(fixed.metrics.promoterHolding, 51.42, 'Screener pattern wins over Yahoo 1%');
assert.equal(fixed.metrics.fiiHolding, 20.35);
assert.ok(fixed.management, 'management block preserved');
assert.equal(fixed.management.checks.find((c) => c.key === 'promoter')?.label, 'Promoter holding 51.42% — majority skin in the game');
assert.equal(fixed.management.checks.find((c) => c.key === 'promoter')?.severity, 'good');
assert.equal(fixed.management.score, 64, 'old -6 promoter penalty removed and +6 alignment added');
assert.deepEqual(fixed.opinion?.risks, [], 'false 1% promoter risk removed');
assert.equal(stock.metrics.promoterHolding, 1, 'input object is not mutated');

// A genuine low promoter holding adds the risk/check exactly once at the real value.
const lowOwnership: OwnershipSnapshot = {
  ...ownership,
  rows: [{ key: 'promoter', label: 'Promoters', values: [12.4] }],
};
const low = reconcileAnalysisHoldings(
  { ...stock, management: null } as unknown as StockAnalysis,
  lowOwnership,
);
assert.equal(low?.metrics.promoterHolding, 12.4);
assert.deepEqual(low?.opinion?.risks, ['Promoter holding only 12%']);
assert.equal(reconcileAnalysisHoldings(stock, null), stock, 'no pattern leaves analysis untouched');

// Regression: list-summary entries once carried only {score, grade} under
// management, so the stock overview crashed with "checks is not iterable"
// while the per-symbol payload was still loading.
const partialManagement = {
  ...stock,
  management: { score: 60, grade: 'B', thesis: 'Partial summary entry' },
} as unknown as StockAnalysis;
const reconciledPartial = reconcileAnalysisHoldings(partialManagement, ownership);
assert.ok(reconciledPartial?.management, 'partial management kept');
assert.ok(Array.isArray(reconciledPartial.management.checks), 'checks normalised to an array');
assert.ok(Array.isArray(reconciledPartial.management.cases), 'cases normalised to an array');
assert.ok(Array.isArray(reconciledPartial.management.founders), 'founders normalised to an array');
assert.equal(reconciledPartial.management.checks.find((c) => c.key === 'promoter')?.severity, 'good');

console.log('holdings reconcile: ok');
