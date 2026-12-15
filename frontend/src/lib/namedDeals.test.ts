import assert from 'node:assert/strict';
import { sharedPriceGroups, type NamedDeal } from './namedDeals.ts';

function deal(overrides: Partial<NamedDeal>): NamedDeal {
  return {
    symbol: 'MEESHO',
    date: '2026-12-10',
    client: 'SOME FUND',
    side: 'BUY',
    qty: 1_000_000,
    price: 266.51,
    valueCr: 26.65,
    type: 'block',
    category: 'FII',
    ...overrides,
  };
}

// One negotiated block price split across many buyers (the Meesho pattern:
// buys and sells both total exactly 7 crore shares at one price).
const blockSplit = [
  deal({ client: 'SOCIETE GENERALE - ODI', qty: 13_473_959 }),
  deal({ client: 'BNP PARIBAS FINANCIAL MARKETS-ODI', qty: 7_933_725 }),
  deal({ client: 'GOLDMAN SACHS BANK EUROPE SE - ODI', qty: 7_933_724 }),
  deal({ client: 'BAJAJ LIFE INSURANCE LIMITED', qty: 2_773_957, category: 'DII' }),
];
const groups = sharedPriceGroups(blockSplit);
assert.equal(groups.length, 1);
assert.equal(groups[0].symbol, 'MEESHO');
assert.equal(groups[0].date, '2026-12-10');
assert.equal(groups[0].price, 266.51);
assert.equal(groups[0].count, 4);
assert.equal(groups[0].buys, 4);
assert.equal(groups[0].sells, 0);
assert.deepEqual(groups[0].types, ['block']);

// Ordinary bulk deals through the session carry different weighted averages.
assert.equal(
  sharedPriceGroups([
    deal({ type: 'bulk', price: 100 }),
    deal({ type: 'bulk', price: 101.25 }),
    deal({ type: 'bulk', price: 99.5 }),
  ]).length,
  0,
);

// Two identical rows are not enough signal to call it one shared price.
assert.equal(sharedPriceGroups([deal({}), deal({ client: 'OTHER FUND' })]).length, 0);

// The same price on different dates is separate groups, not one.
assert.equal(
  sharedPriceGroups([
    deal({}),
    deal({ client: 'A' }),
    deal({ client: 'B' }),
    deal({ date: '2026-12-11' }),
    deal({ date: '2026-12-11', client: 'A' }),
    deal({ date: '2026-12-11', client: 'B' }),
  ]).length,
  2,
);

// Mixed bulk/block rows at one price still group, with both types reported.
const mixedTypes = sharedPriceGroups([
  deal({ type: 'block' }),
  deal({ type: 'bulk', client: 'BULK FUND' }),
  deal({ type: 'block', client: 'BLOCK FUND' }),
]);
assert.equal(mixedTypes.length, 1);
assert.deepEqual([...mixedTypes[0].types].sort(), ['block', 'bulk']);

console.log('namedDeals shared-price tests passed');
