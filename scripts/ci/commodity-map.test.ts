import assert from 'node:assert/strict';
import { buildCommodityMap } from './commodity-map.ts';

const map = buildCommodityMap(
  {
    generatedAt: '2026-12-28T00:00:00.000Z',
    universe: 2,
    data: {
      RELIANCE: {
        suppliers: [],
        costSplit: [
          { label: 'Raw materials', pct: 65 },
          { label: 'Employee costs', pct: 3 },
        ],
        factors: [{ label: 'Crude oil prices', evidence: 'Crude volatility', source: 'Annual Report' }],
        checkedAt: '2026-12-27T00:00:00.000Z',
        coverage: { pageFound: true, complete: true, checkedAt: '2026-12-27T00:00:00.000Z' },
      },
      TCS: {
        suppliers: [],
        costSplit: null,
        factors: [],
        coverage: { pageFound: true, complete: true },
      },
    },
  },
  { updatedAt: '2026-12-27T00:00:00.000Z', sectors: { RELIANCE: { sector: 'Energy Minerals', industry: 'Oil Refining/Marketing' } } },
  { generatedAt: '2026-12-27T00:00:00.000Z', symbolSectors: { RELIANCE: 'oil-gas' } },
  { generatedAt: '2026-12-27T00:00:00.000Z', stocks: [{ symbol: 'RELIANCE', name: 'Reliance Industries Ltd' }, { symbol: 'TCS', name: 'TCS Ltd' }] },
  { generatedAt: '2026-12-27T00:00:00.000Z', stocks: { RELIANCE: { marketCap: 1800000000000 } } },
  '2026-12-28T06:00:00.000Z',
);

assert.equal(map.schemaVersion, 1);
assert.equal(map.counts.symbols, 2);
assert.equal(map.counts.linked, 1);
assert.equal(map.counts.withCostSplit, 1);
assert.equal(map.symbols.RELIANCE.name, 'Reliance Industries Ltd');
assert.equal(map.symbols.RELIANCE.links[0].id, 'brent');
assert.equal(map.symbols.RELIANCE.links[0].basis, 'symbol');
assert.equal(map.symbols.RELIANCE.rawMaterialPct, 65);
assert.equal(map.commodities.brent.ticker, 'BZ=F');
assert.deepEqual(map.symbols.TCS.links, []);
assert.equal(map.symbols.RELIANCE.marketCapCr, 180000);

console.log('commodity-map: ok');
