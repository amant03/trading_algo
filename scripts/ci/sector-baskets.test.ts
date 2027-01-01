import assert from 'node:assert/strict';
import { buildBaskets } from './sector-baskets.ts';

// Two private banks in the same basket: only the larger is in the top-8 index
// member slice, but both must be mapped so the overall score's sector trend
// input exists for every covered stock (not only the largest constituents).
const banks = Array.from({ length: 10 }, (_, index) => ({
  symbol: `BANK${index}`,
  name: `Bank ${index}`,
  sector: 'Banks',
  industry: 'Banks - Regional',
  marketCap: (10 - index) * 1_000_000,
}));
const result = buildBaskets(banks, new Set(banks.map((b) => b.symbol)));
const privateBanks = result.baskets.find((b) => b.slug === 'private-banks');
assert.ok(privateBanks);
assert.equal(privateBanks.members.length, 8, 'index uses the largest 8 constituents');
assert.equal(result.symbolSectors.BANK0, 'private-banks');
assert.equal(result.symbolSectors.BANK9, 'private-banks', 'the smallest constituent is still mapped');
assert.equal(Object.keys(result.symbolSectors).length, 10);

// Current analysis sector/industry buckets resolve to the right basket
// (each basket needs >=3 constituents to survive the index filter).
const sample = [
  { symbol: 'AUBANK', sector: 'Banks', industry: 'Banks - Regional', marketCap: 1 },
  { symbol: 'BANKB', sector: 'Banks', industry: 'Banks - Regional', marketCap: 1 },
  { symbol: 'BANKC', sector: 'Banks', industry: 'Banks - Regional', marketCap: 1 },
  { symbol: 'JUBLFOOD', sector: 'Consumer Cyclical', industry: 'Restaurants', marketCap: 1 },
  { symbol: 'DEVYANI', sector: 'Consumer Cyclical', industry: 'Restaurants', marketCap: 1 },
  { symbol: 'REST', sector: 'Consumer Cyclical', industry: 'Restaurants', marketCap: 1 },
  { symbol: 'THERMAX', sector: 'Industrials', industry: 'Conglomerates', marketCap: 1 },
  { symbol: 'GODREJIND', sector: 'Industrials', industry: 'Conglomerates', marketCap: 1 },
  { symbol: 'BEML', sector: 'Industrials', industry: 'Conglomerates', marketCap: 1 },
  { symbol: 'SKYGOLD', sector: 'Consumer Cyclical', industry: 'Luxury Goods', marketCap: 1 },
  { symbol: 'TITAN', sector: 'Consumer Cyclical', industry: 'Luxury Goods', marketCap: 1 },
  { symbol: 'KALYANKJIL', sector: 'Consumer Cyclical', industry: 'Luxury Goods', marketCap: 1 },
  { symbol: 'JSWDULUX', sector: null, industry: null, marketCap: 1 },
  { symbol: 'ASIANPAINT', sector: 'Industrials', industry: 'Paints', marketCap: 1 },
  { symbol: 'BERGEPAINT', sector: 'Industrials', industry: 'Paints', marketCap: 1 },
];
const mapped = buildBaskets(sample, new Set(sample.map((s) => s.symbol)));
assert.equal(mapped.symbolSectors.AUBANK, 'private-banks');
assert.equal(mapped.symbolSectors.JUBLFOOD, 'retail');
assert.equal(mapped.symbolSectors.SKYGOLD, 'jewellery');
assert.equal(mapped.symbolSectors.THERMAX, 'capital-goods');
assert.equal(mapped.symbolSectors.JSWDULUX, 'paints');

console.log('sector-baskets: ok');
