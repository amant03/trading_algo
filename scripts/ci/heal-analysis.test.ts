import assert from 'node:assert/strict';
import { sanitizeMargins } from './heal-analysis.ts';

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

console.log('heal-analysis: ok');
