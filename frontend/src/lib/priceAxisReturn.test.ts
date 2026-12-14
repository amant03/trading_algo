import assert from 'node:assert/strict';
import { returnFromPrice, formatAxisReturn } from './priceAxisReturn';

assert.equal(returnFromPrice(100, 112), 12);
assert.equal(returnFromPrice(200, 150), -25);
assert.equal(returnFromPrice(1284.7, 1284.7), 0);
assert.equal(returnFromPrice(0, 100), null, 'zero buy price cannot be a basis');
assert.equal(returnFromPrice(-5, 100), null);
assert.equal(returnFromPrice(100, 0), null);
assert.equal(returnFromPrice(null, 100), null);
assert.equal(returnFromPrice(100, undefined), null);
assert.equal(returnFromPrice(Number.NaN, 100), null);

assert.equal(formatAxisReturn(12), '+12.00%');
assert.equal(formatAxisReturn(0.794), '+0.79%');
assert.equal(formatAxisReturn(-4.6), '−4.60%');
assert.equal(formatAxisReturn(812.34), '+812.3%');
assert.equal(formatAxisReturn(2450), '+2450%');
assert.equal(formatAxisReturn(null), null);
assert.equal(formatAxisReturn(Number.POSITIVE_INFINITY), null);
