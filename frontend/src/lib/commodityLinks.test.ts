import assert from 'node:assert/strict';
import { commodityLinksForStock } from './commodityLinks.ts';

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

console.log('commodity links: ok');
