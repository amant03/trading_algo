import assert from 'node:assert/strict';
import {
  DEFAULT_CAP_FILTER,
  buildCapMap,
  capBucketOfSymbol,
  describeCapFilter,
  emptyCapFilter,
  filterByCap,
  matchesCapFilter,
  toggleCapBucket,
} from './capFilter';

const none = DEFAULT_CAP_FILTER;
assert.equal(matchesCapFilter('large', none), true);
assert.equal(matchesCapFilter(null, none), true);

// Include selected buckets only.
const includeLarge = { mode: 'include' as const, buckets: ['large' as const] };
assert.equal(matchesCapFilter('large', includeLarge), true);
assert.equal(matchesCapFilter('mid', includeLarge), false);
assert.equal(matchesCapFilter('small', includeLarge), false);

// Exclude selected buckets from the full universe.
const excludeSmall = { mode: 'exclude' as const, buckets: ['small' as const] };
assert.equal(matchesCapFilter('large', excludeSmall), true);
assert.equal(matchesCapFilter('mid', excludeSmall), true);
assert.equal(matchesCapFilter('small', excludeSmall), false);

// Multi-select: include large + mid.
const includeTwo = { mode: 'include' as const, buckets: ['large' as const, 'mid' as const] };
assert.equal(matchesCapFilter('large', includeTwo), true);
assert.equal(matchesCapFilter('mid', includeTwo), true);
assert.equal(matchesCapFilter('mega', includeTwo), false);
assert.equal(matchesCapFilter('small', includeTwo), false);

// Missing/unranked cap falls back to small.
assert.equal(matchesCapFilter(null, includeLarge), false);
assert.equal(matchesCapFilter(null, excludeSmall), false);

const toggled = toggleCapBucket(emptyCapFilter(), 'mid');
assert.deepEqual(toggled, { mode: 'include', buckets: ['mid'] });
assert.deepEqual(toggleCapBucket(toggled, 'large'), { mode: 'include', buckets: ['large', 'mid'] });
assert.deepEqual(toggleCapBucket(toggleCapBucket(toggled, 'large'), 'large'), toggled);
assert.deepEqual(toggleCapBucket({ mode: 'exclude', buckets: ['small'] }, 'small'), { mode: 'exclude', buckets: [] });

const map = buildCapMap([
  { symbol: 'MAHABANK', cap: 'mid' },
  { symbol: 'reliance', cap: 'large' },
  { symbol: 'NEWCO', cap: 'unranked' },
]);
assert.equal(capBucketOfSymbol('reliance', map), 'large');
assert.equal(capBucketOfSymbol('mahabank', map), 'mid');
assert.equal(capBucketOfSymbol('newco', map), 'small');
assert.equal(capBucketOfSymbol('missing', map), 'small');

const rows = [
  { symbol: 'RELIANCE', cap: 'large' as const },
  { symbol: 'MAHABANK', cap: 'mid' as const },
  { symbol: 'TINY', cap: 'small' as const },
];
assert.equal(filterByCap(rows, (row) => row.cap, none).length, 3);
assert.equal(filterByCap(rows, (row) => row.cap, includeLarge).length, 1);
assert.deepEqual(filterByCap(rows, (row) => row.cap, excludeSmall).map((r) => r.symbol), ['RELIANCE', 'MAHABANK']);

assert.equal(describeCapFilter(none), 'All market caps');
assert.equal(describeCapFilter(includeTwo), 'Only Large, Mid cap');
assert.equal(describeCapFilter(excludeSmall), 'Excluding Small cap');

console.log('capFilter: ok');
