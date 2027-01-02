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
      ENRIN: {
        suppliers: [],
        costSplit: null,
        factors: [
          {
            label: 'Steel & metal prices',
            evidence:
              "Commodity price risk The Company's exposure to price risk of copper and aluminium ('the Commodities') arise from purchases related to these commodities.",
            source: 'Annual Report 2025',
          },
        ],
        coverage: { pageFound: true, complete: true },
      },
    },
  },
  { updatedAt: '2026-12-27T00:00:00.000Z', sectors: { RELIANCE: { sector: 'Energy Minerals', industry: 'Oil Refining/Marketing' } } },
  { generatedAt: '2026-12-27T00:00:00.000Z', symbolSectors: { RELIANCE: 'oil-gas' } },
  { generatedAt: '2026-12-27T00:00:00.000Z', stocks: [{ symbol: 'RELIANCE', name: 'Reliance Industries Ltd' }, { symbol: 'TCS', name: 'TCS Ltd' }, { symbol: 'ENRIN', name: 'Siemens Energy India Limited' }] },
  { generatedAt: '2026-12-27T00:00:00.000Z', stocks: { RELIANCE: { marketCap: 1800000000000 }, ENRIN: { marketCap: 1113200000000 } } },
  '2026-12-28T06:00:00.000Z',
);

assert.equal(map.schemaVersion, 1);
assert.equal(map.counts.symbols, 3);
assert.equal(map.counts.linked, 2);
assert.equal(map.counts.withCostSplit, 1);
assert.equal(map.counts.withFilingLinks, 1);
assert.equal(map.symbols.RELIANCE.name, 'Reliance Industries Ltd');
assert.equal(map.symbols.RELIANCE.links[0].id, 'brent');
assert.equal(map.symbols.RELIANCE.links[0].basis, 'symbol');
assert.equal(map.symbols.RELIANCE.rawMaterialPct, 65);
assert.equal(map.commodities.brent.ticker, 'BZ=F');
assert.deepEqual(map.symbols.TCS.links, []);
assert.equal(map.symbols.RELIANCE.marketCapCr, 180000);
assert.deepEqual(map.symbols.ENRIN.links.map((link) => link.id), ['copper', 'aluminium']);
assert.equal(map.symbols.ENRIN.links[0].basis, 'filing');
assert.equal(map.symbols.ENRIN.links[0].confidence, 'high');
assert.ok(map.symbols.ENRIN.links[0].evidence?.includes('copper and aluminium'));

console.log('commodity-map: ok');
