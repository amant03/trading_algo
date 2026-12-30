import assert from 'node:assert/strict';
import { sanitizeGrowth, sanitizeMargins } from './heal-analysis.ts';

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

console.log('heal-analysis: ok');
