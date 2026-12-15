import assert from 'node:assert/strict';
import { buildArtifact, classifyClient, parseCsv, parseDealRows } from './named-deals.ts';

const csv = [
  '"Date ","Symbol ","Security Name ","Client Name ","Buy / Sell ","Quantity Traded ","Trade Price / Wght. Avg. Price ","Remarks "',
  '"01-DEC-2026","XYZ","XYZ Ltd","SBI MUTUAL FUND","BUY","1,00,000","100.50","-"',
  '"02-DEC-2026","XYZ","XYZ Ltd","SOCIETE GENERALE","SELL","2,00,000","50.25","-"',
  '"03-DEC-2026","XYZ","XYZ Ltd","QE SECURITIES LLP","BUY","3,00,000","10.00","-"',
  '"03-DEC-2026","XYZ","XYZ Ltd","QE SECURITIES LLP","BUY","3,00,000","10.00","-"',
  '"04-DEC-2026","ABC","ABC Ltd","NORGES BANK ON ACCOUNT OF THE GOVERNMENT PENSION FUND GLOBAL","BUY","10,000","2000","-"',
].join('\n');

assert.equal(parseCsv(csv).length, 6);
const deals = parseDealRows(csv, 'bulk');
assert.equal(deals.length, 5);
assert.deepEqual(
  deals.map((deal) => [deal.symbol, deal.side, deal.category, deal.qty, deal.valueCr]),
  [
    ['XYZ', 'BUY', 'DII', 100_000, 1],
    ['XYZ', 'SELL', 'FII', 200_000, 1],
    ['XYZ', 'BUY', 'Other', 300_000, 0.3],
    ['XYZ', 'BUY', 'Other', 300_000, 0.3],
    ['ABC', 'BUY', 'FII', 10_000, 2],
  ],
);
assert.equal(deals[0].date, '2026-12-01');

assert.equal(classifyClient('SBI MUTUAL FUND'), 'DII');
assert.equal(classifyClient('LIC OF INDIA'), 'DII');
assert.equal(classifyClient('HDFC LIFE INSURANCE COMPANY LIMITED'), 'DII');
assert.equal(classifyClient('FRANKLIN TEMPLETON MUTUAL FUND'), 'DII');
assert.equal(classifyClient('HSBC MUTUAL FUND'), 'DII');
assert.equal(classifyClient('SOCIETE GENERALE'), 'FII');
assert.equal(classifyClient('GOLDMAN SACHS BANK EUROPE SE'), 'FII');
assert.equal(classifyClient('NORGES BANK ON ACCOUNT OF THE GOVERNMENT PENSION FUND GLOBAL'), 'FII');
assert.equal(classifyClient('CRAFT EMERGING MARKET FUND PCC-CITADEL CAPITAL FUND'), 'FII');
assert.equal(classifyClient('FIDELITY INDIA FUND'), 'FII');
assert.equal(classifyClient('ALLIANZ GLOBAL INVESTORS GMBH ACTING ON BEHALF OF ALLIANZ SOA FONDS'), 'FII');
assert.equal(classifyClient('CAPITAL GROUP ASIAN HORIZON FUND (LUX)'), 'FII');
assert.equal(classifyClient('NATIONAL PENSION SYSTEM (NPS) TRUST'), 'DII');
assert.equal(classifyClient('MOTILAL OSWAL ASSET MANAGEMENT COMPANY LIMITED'), 'DII');
assert.equal(classifyClient('DSP INDIA FUND IFSC'), 'DII');
assert.equal(classifyClient('GHISALLO MASTER FUND LP'), 'FII');
assert.equal(classifyClient('SMALLCAP WORLD FUND INC'), 'FII');
assert.equal(classifyClient('ABU DHABI INVESTMENT AUTHORITY'), 'FII');
assert.equal(classifyClient('WILLIAM BLAIR EMERGING MARKETS GROWTH FUND'), 'FII');
assert.equal(classifyClient('DSP INDIA ABSOLUTE RETURN FUND'), 'DII');
assert.equal(classifyClient('CARNELIAN ASSET MANAGEMENT & ADVISORS PRIVATE LIMITED'), 'DII');
assert.equal(classifyClient('MINERVA VENTURES FUND'), null);
assert.equal(classifyClient('CHANAKYA OPPORTUNITIES FUND I'), null);
assert.equal(classifyClient('QE SECURITIES LLP'), null);
assert.equal(classifyClient('CANARA BANK'), null);
assert.equal(classifyClient('GRT STRATEGIC VENTURES LLP'), null);
assert.equal(classifyClient('ALPHAGREP SECURITIES PRIVATE LIMITED'), null);
assert.equal(classifyClient(''), null);

const artifact = buildArtifact(deals, '2026-10-10', '2026-12-09', '2026-12-10T00:00:00.000Z');
assert.equal(artifact.stats.deals, 4);
assert.equal(artifact.stats.symbols, 2);
assert.equal(artifact.stats.fii, 2);
assert.equal(artifact.stats.dii, 1);
assert.equal(artifact.stats.other, 1);
assert.equal(artifact.deals.XYZ.length, 3);
assert.equal(artifact.deals.XYZ[0].date, '2026-12-03');
assert.equal(artifact.deals.ABC[0].client.includes('NORGES'), true);
// The price is NSE's trade / weighted-average price, never the close; a
// repeated identical price is one negotiated price split across clients.
assert.match(artifact.note, /weighted-average/);
assert.match(artifact.note, /not the closing price/);
assert.match(artifact.note, /one negotiated price split across clients/);

console.log('named-deals: ok');
