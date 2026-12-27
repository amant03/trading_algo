import assert from 'node:assert/strict';
import { rankSectors, type FlowWindow, type SectorFlow } from './sectorFlows.ts';

function sector(name: string, diiCr: number, fiiCr = 0): SectorFlow {
  return { slug: name.toLowerCase(), name, marketCapCr: 1000, fiiCr, diiCr, changePct: -2 };
}

function windowOf(sectors: SectorFlow[]): FlowWindow {
  return {
    id: '1w',
    label: 'Last 1 week',
    from: '2026-12-18',
    to: '2026-12-24',
    sessions: 5,
    fiiTotalCr: 0,
    diiTotalCr: sectors.reduce((sum, item) => sum + item.diiCr, 0),
    sectors,
  };
}

// All-positive DII window (18–24 Dec 2026): the sell column falls back to the
// smallest inflows, which must be treated as inflows (buy side), not sells.
const allPositive = windowOf([
  sector('IT', 1074),
  sector('Tyres', 40.52),
  sector('Media', 46.79),
  sector('Textiles', 43.45),
]);
const smallest = rankSectors(allPositive, 'dii', 'sell', 3);
assert.equal(smallest.label, 'Smallest inflows');
assert.equal(smallest.side, 'buy');
assert.deepEqual(
  smallest.rows.map((item) => item.name),
  ['Tyres', 'Textiles', 'Media'],
);
assert.ok(smallest.rows.every((item) => item.diiCr > 0));

const bought = rankSectors(allPositive, 'dii', 'buy', 3);
assert.equal(bought.label, 'Bought');
assert.equal(bought.side, 'buy');
assert.deepEqual(
  bought.rows.map((item) => item.name),
  ['IT', 'Media', 'Textiles'],
);

// Mixed window: sell returns the largest outflows first and stays sell-side.
const mixed = windowOf([sector('IT', 100), sector('FMCG', -749), sector('Auto', -661), sector('Cement', -616)]);
const sold = rankSectors(mixed, 'dii', 'sell', 3);
assert.equal(sold.label, 'Sold');
assert.equal(sold.side, 'sell');
assert.deepEqual(
  sold.rows.map((item) => item.name),
  ['FMCG', 'Auto', 'Cement'],
);

// All-negative window: the buy column falls back to the smallest outflows and
// must still be treated as sell side.
const allNegative = windowOf([sector('Defence', -100), sector('IT', -20), sector('Auto', -50)]);
const smallestOut = rankSectors(allNegative, 'dii', 'buy', 2);
assert.equal(smallestOut.label, 'Smallest outflows');
assert.equal(smallestOut.side, 'sell');
assert.deepEqual(
  smallestOut.rows.map((item) => item.name),
  ['IT', 'Auto'],
);
