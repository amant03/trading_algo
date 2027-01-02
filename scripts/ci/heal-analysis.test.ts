import assert from 'node:assert/strict';
import {
  sanitizeGrowth,
  sanitizeMargins,
  sanitizeMetricsForPublish,
  sanitizeValuation,
} from './heal-analysis.ts';

const metrics: Record<string, unknown> = {
  netMargin: 2920.2,
  operatingMargin: 20,
  grossMargin: -500,
  roe: 51.8,
};

const removed = sanitizeMargins(metrics);
assert.deepEqual(removed.sort(), ['grossMargin=-500', 'netMargin=2920.2'].sort());
assert.equal(metrics.netMargin, null);
assert.equal(metrics.grossMargin, null);
assert.equal(metrics.operatingMargin, 20);
assert.equal(metrics.roe, 51.8);

// Growth spikes from tiny profit bases (STLTECH +18631%, KWIL -776321%,
// MAKERSL +37500%, INDORAMA +10629%) block validate-fundamentals on carried
// entries; null the offender and let growth fall back to the sane sibling.
const growthMetrics: Record<string, unknown> = {
  growth: 18631,
  earningsGrowth: 18631,
  revenueGrowth: 74,
};
const removedGrowth = sanitizeGrowth(growthMetrics);
assert.deepEqual(removedGrowth.sort(), ['earningsGrowth=18631', 'growth=18631'].sort());
assert.equal(growthMetrics.growth, null);
assert.equal(growthMetrics.earningsGrowth, null);
assert.equal(growthMetrics.revenueGrowth, 74);
assert.deepEqual(sanitizeGrowth({ growth: -776321, revenueGrowth: 2245.3 }), ['growth=-776321']);
assert.deepEqual(sanitizeGrowth({ growth: 9999, earningsGrowth: -9999 }), []);

// Impossible multiples: negative P/B (negative net worth) and a P/E above
// 10,000 (tiny EPS base) fail validate-fundamentals; null them instead.
const valuationMetrics: Record<string, unknown> = {
  pe: 27158,
  pb: -1.85,
  peg: 814.74,
  growth: 10,
  revenueGrowth: 12,
};
assert.deepEqual(sanitizeValuation(valuationMetrics).sort(), ['pb=-1.85', 'pe=27158'].sort());
assert.equal(valuationMetrics.pe, null);
assert.equal(valuationMetrics.pb, null);
assert.equal(valuationMetrics.peg, null);

// After quarantine, growth falls back to the sane sibling and PEG is
// re-derived so the validator's pe / growth cross-check never sees a stale
// zero from the old absurd growth.
const publishMetrics: Record<string, unknown> = {
  pe: 40,
  peg: 0,
  growth: 18631,
  earningsGrowth: 18631,
  revenueGrowth: 74,
  netMargin: 1.2,
};
const removedPublish = sanitizeMetricsForPublish(publishMetrics);
assert.deepEqual(removedPublish.sort(), ['earningsGrowth=18631', 'growth=18631'].sort());
assert.equal(publishMetrics.growth, 74);
assert.equal(publishMetrics.peg, 0.54);

console.log('heal-analysis: ok');
