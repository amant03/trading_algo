import assert from 'node:assert/strict';
import { genuinePeers, peerLabel } from './concallPeers';
import type { PeerInfo } from '../types';

const pharma: PeerInfo[] = [
  { symbol: 'SUNPHARMA', name: 'Sun Pharma', industry: 'Pharmaceuticals', sector: 'Healthcare' },
  { symbol: 'CIPLA', name: 'Cipla', industry: 'Pharmaceuticals', sector: 'Healthcare' },
  { symbol: 'NH', name: 'Hospital chain', industry: 'Hospitals', sector: 'Healthcare' },
  { symbol: 'LUPIN', name: 'Self', industry: 'Pharmaceuticals', sector: 'Healthcare' },
  { symbol: 'sunpharma', name: 'Duplicate', industry: 'Pharmaceuticals', sector: 'Healthcare' },
  { symbol: 'TCS', name: 'Other sector', industry: 'Information Technology Services', sector: 'Technology' },
];

// Same industry only: hospitals (same sector, other industry) and TCS are out, self and duplicates are out.
const lupinPeers = genuinePeers(pharma, 'LUPIN', 'Pharmaceuticals', 'Healthcare');
assert.deepEqual(lupinPeers.map((p) => p.symbol), ['CIPLA', 'SUNPHARMA']);
assert.ok(lupinPeers.every((p) => p.tier === 1), 'exact industry matches are tier 1');

// Same industry head counts as the same segment; a different head does not.
const banks = genuinePeers(
  [
    { symbol: 'AXISBANK', name: 'Axis', industry: 'Banks - Private', sector: 'Banks' },
    { symbol: 'BAJFINANCE', name: 'Bajaj Finance', industry: 'NBFC - Diversified', sector: 'Financial Services' },
    { symbol: 'SBIN', name: 'SBI', industry: 'Banks - Regional', sector: 'Banks' },
  ],
  'HDFCBANK',
  'Banks - Regional',
  'Banks',
);
assert.deepEqual(banks.map((p) => `${p.symbol}:${p.tier}`), ['SBIN:1', 'AXISBANK:2']);

// No industry on file for the stock: the peer list's own modal industry is
// the segment; the off-segment hospital name stays out.
const sectorOnly = genuinePeers(pharma, 'LUPIN', null, 'Healthcare');
assert.deepEqual(sectorOnly.map((p) => p.symbol), ['CIPLA', 'SUNPHARMA']);
assert.ok(sectorOnly.every((p) => p.tier === 1));

// Peer list with no industries at all (sector fallback upstream): same sector only.
const noIndustryPeers = genuinePeers(
  [
    { symbol: 'ABC', name: null, industry: null, sector: 'Healthcare' },
    { symbol: 'XYZ', name: null, industry: null, sector: 'Technology' },
  ],
  'LUPIN',
  null,
  'Healthcare',
);
assert.deepEqual(noIndustryPeers.map((p) => `${p.symbol}:${p.tier}`), ['ABC:2']);

// Nothing on file to match against and no peer industry group: no genuine claim.
assert.deepEqual(
  genuinePeers([{ symbol: 'ABC', name: null, industry: null, sector: 'Healthcare' }], 'LUPIN', null, null),
  [],
);
// A clear modal peer industry defines the segment even with no own industry on file.
assert.deepEqual(
  genuinePeers(pharma, 'LUPIN', null, null).map((p) => p.symbol),
  ['CIPLA', 'SUNPHARMA'],
);

// Taxonomies differ: the live profile industry for a pharma stock reads
// "Drug Manufacturers - Specialty & Generic" while the peer table says
// "Pharmaceuticals". The modal peer industry is the segment; the hospital
// name in the same sector stays excluded.
const liveTaxonomy = genuinePeers(
  [
    { symbol: 'SUNPHARMA', name: 'Sun Pharma', industry: 'Pharmaceuticals', sector: 'Healthcare' },
    { symbol: 'CIPLA', name: 'Cipla', industry: 'Pharmaceuticals', sector: 'Healthcare' },
    { symbol: 'DRREDDY', name: 'Dr Reddy', industry: 'Pharmaceuticals', sector: 'Healthcare' },
    { symbol: 'NH', name: 'Hospital chain', industry: 'Hospitals', sector: 'Healthcare' },
  ],
  'LUPIN',
  'Drug Manufacturers - Specialty & Generic',
  'Healthcare',
);
assert.deepEqual(liveTaxonomy.map((p) => p.symbol), ['CIPLA', 'DRREDDY', 'SUNPHARMA']);
assert.ok(liveTaxonomy.every((p) => p.tier === 1), 'modal peer industry is tier 1 across taxonomies');

// Live-relay peer rows: industry null, sector holds the cap bucket. The
// symbols are Screener-curated for this stock, so they stay comparable.
const relayPeers = genuinePeers(
  [
    { symbol: 'SUNPHARMA', name: null, industry: null, sector: 'large' },
    { symbol: 'CIPLA', name: null, industry: null, sector: 'large' },
  ],
  'LUPIN',
  'Drug Manufacturers - Specialty & Generic',
  'Healthcare',
);
assert.deepEqual(relayPeers.map((p) => `${p.symbol}:${p.tier}`), ['CIPLA:2', 'SUNPHARMA:2']);

// A small wrong-industry cluster inside a same-sector list is not a competitor group:
// a zinc miner must not be paired with cement makers, an airline with logistics.
const cementBesideZinc: PeerInfo[] = [
  { symbol: 'AMBUJACEM', name: 'Ambuja', industry: 'Cement & Cement Products', sector: 'Commodities' },
  { symbol: 'INDIACEM', name: 'India Cements', industry: 'Cement & Cement Products', sector: 'Commodities' },
  { symbol: 'JINDALSTEL', name: 'Jindal Steel', industry: 'Iron & Steel', sector: 'Commodities' },
  { symbol: 'VEDL', name: 'Vedanta', industry: 'Diversified Metals', sector: 'Commodities' },
];
assert.deepEqual(genuinePeers(cementBesideZinc, 'HINDZINC', 'Zinc', 'Commodities'), []);
const logisticsBesideAirline: PeerInfo[] = [
  { symbol: 'MAHLOG', name: 'Mahindra Logistics', industry: 'Logistics Solution Provider', sector: 'Services' },
  { symbol: 'TCI', name: 'TCI', industry: 'Logistics Solution Provider', sector: 'Services' },
  { symbol: 'TVSSCS', name: 'TVS Supply Chain', industry: 'Logistics Solution Provider', sector: 'Services' },
  { symbol: 'GPPL', name: 'Pipavav Port', industry: 'Port & Port services', sector: 'Services' },
  { symbol: 'NIRLON', name: 'Nirlon', industry: 'Diversified Commercial Services', sector: 'Services' },
];
assert.deepEqual(genuinePeers(logisticsBesideAirline, 'INDIGO', 'Airline', 'Services'), []);

// Genuine exact-industry names are still kept when other industries are also in the list.
const tobacco: PeerInfo[] = [
  { symbol: 'GODFRYPHLP', name: 'Godfrey Phillips', industry: 'Tobacco', sector: 'Consumer Defensive' },
  { symbol: 'VSTIND', name: 'VST', industry: 'Tobacco', sector: 'Consumer Defensive' },
  { symbol: 'COLPAL', name: 'Colgate', industry: 'Household & Personal Products', sector: 'Consumer Defensive' },
  { symbol: 'CUPID', name: 'Cupid', industry: 'Household & Personal Products', sector: 'Consumer Defensive' },
];
assert.deepEqual(genuinePeers(tobacco, 'ITC', 'Tobacco', 'Consumer Defensive').map((p) => p.symbol), ['GODFRYPHLP', 'VSTIND']);

// A peer with only a real sector on file cannot be verified as same-industry when
// the stock's industry is known; live-relay cap-bucket rows stay curated peers.
assert.deepEqual(
  genuinePeers([{ symbol: 'X', name: null, industry: null, sector: 'Healthcare' }], 'LUPIN', 'Pharmaceuticals', 'Healthcare'),
  [],
);

// Same industry family: taxonomy wording can differ ("Refineries & Marketing"
// vs "Oil & Gas Refining & Marketing", "Diversified Retail" vs "Speciality Retail").
const retail: PeerInfo[] = [
  { symbol: 'TRENT', name: 'Trent', industry: 'Speciality Retail', sector: 'Consumer Discretionary' },
  { symbol: 'VMART', name: 'V-Mart', industry: 'Diversified Retail', sector: 'Consumer Discretionary' },
  { symbol: 'BOSCHLTD', name: 'Bosch', industry: 'Auto Components & Equipments', sector: 'Consumer Discretionary' },
];
assert.deepEqual(genuinePeers(retail, 'DMART', 'Diversified Retail', 'Consumer Discretionary').map((p) => p.symbol), ['VMART', 'TRENT']);

// Chip labels name the peer industry, falling back to its sector.
assert.equal(peerLabel({ symbol: 'CIPLA', name: null, industry: 'Pharmaceuticals', sector: 'Healthcare' }), 'Pharmaceuticals');
assert.equal(peerLabel({ symbol: 'X', name: null, industry: null, sector: 'Healthcare' }), 'Sector: Healthcare');
assert.equal(peerLabel({ symbol: 'X', name: null, industry: null, sector: 'large' }), 'Industry not on file');

console.log('concall-peers: ok');
