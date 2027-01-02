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

// Filing evidence creates links only when the company's own risk sentence
// names a direct commodity input (e.g. ENRIN's copper and aluminium).
const enrinLinks = deriveCommodityLinks({
  symbol: 'ENRIN',
  sectorText: 'Producer Manufacturing Electrical Products',
  filingFactors: [
    {
      label: 'Steel & metal prices',
      evidence:
        "Commodity price risk The Company's exposure to price risk of copper and aluminium ('the Commodities') arise from purchases related to these commodities.",
    },
  ],
});
assert.deepEqual(enrinLinks.map((l) => l.id), ['copper', 'aluminium']);
assert.equal(enrinLinks[0].basis, 'filing');
assert.equal(enrinLinks[0].confidence, 'high');
assert.ok(enrinLinks[0].evidence?.includes('copper and aluminium'));
// Macro commentary, product compounds and excluded sectors never create links.
assert.deepEqual(
  deriveCommodityLinks({
    symbol: 'HONASA',
    sectorText: 'Consumer Non-Durables Household/Personal Care',
    filingFactors: [
      {
        evidence:
          "With close to 85% of its crude oil imported, the economy is exposed to price shocks that feed into inflation and raise input costs across energy-intensive sectors.",
      },
    ],
  }),
  [],
);
assert.deepEqual(
  deriveCommodityLinks({
    symbol: 'DCMSHRIRAM',
    sectorText: 'Producer Manufacturing Electrical Products',
    filingFactors: [
      {
        evidence:
          'We are accelerating downstream integration (Aluminium Chloride, Calcium Chloride, ECH) and captive renewable power projects.',
      },
    ],
  }),
  [],
);
assert.deepEqual(
  deriveCommodityLinks({
    symbol: 'LAURUSLABS',
    sectorSlug: 'cdmo',
    sectorText: 'Health Technology Pharmaceuticals: Major',
    filingFactors: [
      {
        evidence:
          'The conflict led to a sharp rise in crude oil prices, disrupted energy supply and put pressure on input costs and raw material availability.',
      },
    ],
  }),
  [],
);

console.log('commodity links: ok');
