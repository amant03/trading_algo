import assert from 'node:assert/strict';
import { commodityLinksForStock, deriveCommodityLinks } from './commodityLinks.ts';

assert.equal(commodityLinksForStock('MGL', 'gas-distribution')[0].ticker, 'NG=F');
assert.equal(commodityLinksForStock('IOC', 'oil-gas')[0].ticker, 'BZ=F');
assert.equal(commodityLinksForStock('MRF', 'tyres')[0].ticker, 'BZ=F');
assert.equal(commodityLinksForStock('ASIANPAINT', 'paints')[0].ticker, 'BZ=F');
assert.equal(commodityLinksForStock('TITAN', 'jewellery')[0].ticker, 'GC=F');
assert.equal(commodityLinksForStock('HINDALCO', 'metals')[0].ticker, 'ALI=F');
assert.equal(commodityLinksForStock('TATASTEEL', 'metals')[0].ticker, 'TIO=F');
assert.deepEqual(
  commodityLinksForStock('VEDL', 'metals').map((l) => l.ticker),
  ['ALI=F', 'ZNC=F'],
  'multi-link industries keep every commodity linkage',
);
assert.deepEqual(
  commodityLinksForStock('HINDZINC', 'metals').map((l) => l.ticker),
  ['ZNC=F', 'SI=F'],
  'by-product commodities are kept alongside the main input',
);
assert.equal(commodityLinksForStock('TITAN', null, 'Jewellery')[0].ticker, 'GC=F');
assert.equal(commodityLinksForStock('MGL', null, 'Utilities - Regulated Gas')[0].ticker, 'NG=F');
assert.deepEqual(commodityLinksForStock('COALINDIA', 'oil-gas'), []);
assert.deepEqual(commodityLinksForStock('TCS', 'it'), []);

// False-positive guards: pharma/health, telecom, media and power utilities do
// not get a petro/metals link from broad text or macro risk factor labels.
assert.deepEqual(
  deriveCommodityLinks({
    symbol: 'LAURUSLABS',
    sectorSlug: 'cdmo',
    sectorText: 'Health Technology Pharmaceuticals: Major',
    rawInputs: [],
    factorLabels: ['Crude oil prices'],
    rawMaterialPct: 39.6,
  }),
  [],
);
assert.deepEqual(
  deriveCommodityLinks({
    symbol: 'ACUTAAS',
    sectorSlug: 'chemicals',
    sectorText: 'Health Technology Pharmaceuticals: Major',
    rawMaterialPct: 42.3,
    factorLabels: [],
  }),
  [],
);
assert.deepEqual(
  deriveCommodityLinks({
    symbol: 'APOLLOHOSP',
    sectorText: 'Health Services Hospital/Nursing Management',
    rawInputs: ['Plastics'],
    factorLabels: ['Crude oil prices'],
    rawMaterialPct: 52,
  }),
  [],
);
assert.deepEqual(commodityLinksForStock('SUNPHARMA', null, 'Health Technology Pharmaceuticals: Major'), []);
assert.deepEqual(commodityLinksForStock('DISHTV', null, 'Consumer Services Cable/Satellite TV'), []);
assert.deepEqual(commodityLinksForStock('BHARTIARTL', null, 'Communications Wireless Telecommunications'), []);
assert.deepEqual(commodityLinksForStock('NTPC', null, 'Utilities Electric Utilities'), []);

// Supplier lists and materiality do not create links on their own.
assert.deepEqual(
  deriveCommodityLinks({
    symbol: 'AARTIIND',
    sectorText: 'Industrial Services Environmental Services',
    rawInputs: ['Crude oil'],
    rawMaterialPct: 55,
  }),
  [],
);

console.log('commodity links: ok');
