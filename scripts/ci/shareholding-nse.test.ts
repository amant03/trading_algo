import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  bseXbrlUrl,
  buildBseScripIndex,
  buildShareholdingRow,
  compareShareholding,
  mergeHoldingSeries,
  parseBseQuarter,
  parseBseScripList,
  parseBseShpIndex,
  parseNseDate,
  parseNseMaster,
  parseScreenerPage,
  parseShareholdingXbrl,
  quarterLabel,
  readerProxyUrl,
  toNumber,
  type OfficialShareholding,
  type ScreenerShareholding,
  type ShareholdingRow,
} from './shareholding-nse.ts';
import { parseFinologyPledge, parseScreenerShareholding } from './shareholding.ts';

const here = dirname(fileURLToPath(import.meta.url));
const read = (name: string): string => readFileSync(join(here, 'fixtures', name), 'utf8');

// ---------------------------------------------------------------------------
// NSE XBRL: real TCS Sep 2026 filing (trimmed)
// ---------------------------------------------------------------------------
const tcsXbrl = parseShareholdingXbrl(read('nse-shareholding-xbrl-tcs.xml'));
if (!tcsXbrl) throw new Error('TCS XBRL should parse');
assert.equal(tcsXbrl.asOfDate, '2026-09-30');
assert.equal(tcsXbrl.asOf, 'Sep 2026');
assert.equal(tcsXbrl.promoter, 71.77, 'latest quarter wins over older comparative fact');
assert.equal(tcsXbrl.fii, 9.01);
assert.equal(tcsXbrl.dii, 13.57);
assert.equal(tcsXbrl.government, 0);
assert.equal(tcsXbrl.public, 5.65, 'public is non-institution holding, not public total');
assert.equal(tcsXbrl.publicTotal, 28.23);
assert.equal(tcsXbrl.shareholders, 2579099);
assert.equal(tcsXbrl.bseScripCode, '500209');
assert.equal(tcsXbrl.complete, true);
assert.equal(tcsXbrl.grossOk, true);
assert.deepEqual(tcsXbrl.derived, []);

// ---------------------------------------------------------------------------
// XBRL edge cases: omitted zero rows
// ---------------------------------------------------------------------------
const hdfcXbrl = parseShareholdingXbrl(read('nse-shareholding-xbrl-hdfcbank.xml'));
if (!hdfcXbrl) throw new Error('HDFC XBRL should parse');
assert.equal(hdfcXbrl.promoter, 0, 'nil promoter row is derived when public total is 100%');
assert.equal(hdfcXbrl.fii, 39.4);
assert.equal(hdfcXbrl.dii, 43.63);
assert.equal(hdfcXbrl.government, 0, 'nil government row is derived from the public total');
assert.equal(hdfcXbrl.public, 16.97);
assert.equal(hdfcXbrl.publicTotal, 100);
assert.equal(hdfcXbrl.complete, true);
assert.equal(hdfcXbrl.grossOk, true);
assert.ok(hdfcXbrl.derived.includes('promoter'));
assert.ok(hdfcXbrl.derived.includes('government'));

const iciciXbrl = parseShareholdingXbrl(read('nse-shareholding-xbrl-icicibank.xml'));
if (!iciciXbrl) throw new Error('ICICI XBRL should parse');
assert.equal(iciciXbrl.promoter, 0);
assert.equal(iciciXbrl.fii, 34.68, 'ADR/GDR deposits are excluded from FII');
assert.equal(iciciXbrl.dii, 41.78);
assert.equal(iciciXbrl.government, 0.22);
assert.equal(iciciXbrl.public, 23.32, 'ADR/GDR deposits are reported under public');
assert.equal(iciciXbrl.publicTotal, 100);
assert.equal(iciciXbrl.complete, true);
assert.equal(iciciXbrl.grossOk, true);

const bseXbrl = parseShareholdingXbrl(read('bse-shareholding-xbrl-example.xml'));
if (!bseXbrl) throw new Error('BSE XBRL should parse');
assert.equal(bseXbrl.promoter, 55.57);
assert.equal(bseXbrl.fii, 0, 'absent FPI row is derived as zero when the residual is zero');
assert.equal(bseXbrl.dii, 12.57);
assert.equal(bseXbrl.government, 0, 'absent government row is derived as zero');
assert.equal(bseXbrl.public, 31.86);
assert.equal(bseXbrl.publicTotal, 44.43);
assert.equal(bseXbrl.shareholders, 52);
assert.equal(bseXbrl.bseScripCode, '544518');
assert.equal(bseXbrl.complete, true);
assert.equal(bseXbrl.grossOk, true);
assert.ok(bseXbrl.derived.includes('fii'));
assert.ok(bseXbrl.derived.includes('government'));

assert.equal(parseShareholdingXbrl('<html>not xbrl</html>'), null);
assert.equal(parseShareholdingXbrl('<xbrli:xbrl/>'), null);

// ---------------------------------------------------------------------------
// NSE master list
// ---------------------------------------------------------------------------
const master = parseNseMaster(read('nse-shareholding-master-tcs.json'));
if (!master) throw new Error('NSE master should parse');
assert.equal(master.asOfDate, '2026-09-30');
assert.equal(master.latest.date, '30-SEP-2026');
assert.equal(toNumber(master.latest.pr_and_prgrp), 71.77);
assert.equal(toNumber(master.latest.public_val), 28.23);
assert.match(String(master.latest.xbrl), /SHP_1741905/);

const revised = parseNseMaster(
  JSON.stringify([
    { date: '30-JUN-2026', revisedData: 'N', xbrl: 'old', broadcastDate: '15-JUL-2026 10:00:00' },
    { date: '30-SEP-2026', revisedData: 'N', xbrl: 'original', broadcastDate: '19-OCT-2026 10:00:00' },
    { date: '30-SEP-2026', revisedData: 'Y', xbrl: 'revision', broadcastDate: '25-OCT-2026 10:00:00' },
  ]),
);
if (!revised) throw new Error('revised master should parse');
assert.equal(revised.latest.xbrl, 'revision', 'revision wins a same-quarter tie');

assert.equal(parseNseMaster('not json'), null);
assert.equal(parseNseMaster('[]'), null);
assert.equal(parseNseMaster('{}'), null);
assert.equal(parseNseMaster(JSON.stringify([{ date: 'bogus' }])), null);

// ---------------------------------------------------------------------------
// BSE index + scrip mapping
// ---------------------------------------------------------------------------
const bseIndex = parseBseShpIndex(read('bse-shp-index-infy.json'));
if (!bseIndex) throw new Error('BSE index should parse');
assert.equal(bseIndex.asOfDate, '2026-09-30');
assert.equal(bseIndex.asOf, 'Sep 2026');
assert.equal(bseIndex.latest.quarter, 'September 2026');
assert.equal(
  bseIndex.latest.xbrlFile,
  '500209_25102026091000_SHP.xml',
  'revised filing wins over the original for the same quarter',
);
assert.equal(
  bseXbrlUrl(bseIndex.latest),
  'https://www.bseindia.com/XBRLFILES/SHPXBRLDataXML/500209_25102026091000_SHP.xml',
);
assert.equal(
  bseXbrlUrl({
    xbrlFile: '540615_2272017163218_SHP.xml',
    xbrlUrl: '/XBRL1/540615_2272017163218_SHP.xml',
  }),
  'https://www.bseindia.com/XBRL1/540615_2272017163218_SHP.xml',
  'old filings are served from /XBRL1/, not the modern folder',
);
assert.equal(parseBseShpIndex('{}'), null);
assert.equal(parseBseShpIndex('not json'), null);

const scrips = parseBseScripList(read('bse-scrip-list.json'));
assert.equal(scrips.length, 3);
const scripIndex = buildBseScripIndex(scrips);
assert.equal(scripIndex.bySymbol.get('TCS')?.scripCode, '532540');
assert.equal(scripIndex.bySymbol.get('M&M')?.scripCode, '500520');
assert.equal(scripIndex.byIsin.get('INE009A01021')?.symbol, 'INFY');
assert.deepEqual(parseBseScripList('[]'), []);

// ---------------------------------------------------------------------------
// cross-check tolerance
// ---------------------------------------------------------------------------
const holdingBase = {
  promoter: 71.77,
  fii: 9.01,
  dii: 13.57,
  government: 0,
  public: 5.66,
  shareholders: 2579099,
};
assert.equal(compareShareholding(holdingBase, holdingBase, 0.1).conflict, false);
assert.equal(
  compareShareholding(holdingBase, { ...holdingBase, fii: 9.11 }, 0.1).conflict,
  false,
  'exactly 0.10pp is inside tolerance',
);
const overTolerance = compareShareholding(holdingBase, { ...holdingBase, fii: 9.21 }, 0.1);
assert.equal(overTolerance.conflict, true);
assert.equal(overTolerance.conflicts[0].field, 'fii');
assert.equal(overTolerance.conflicts[0].deltaPp, 0.2);
const periodMismatch = compareShareholding(holdingBase, holdingBase, 0.1, '2026-09-30', '2026-06-30');
assert.equal(periodMismatch.conflict, false);
assert.equal(periodMismatch.periodMismatch, true, 'different quarters are not a value conflict');
assert.equal(compareShareholding(null, holdingBase).conflict, false);

// ---------------------------------------------------------------------------
// series merge
// ---------------------------------------------------------------------------
const series = mergeHoldingSeries(
  [
    { date: '2026-03-31', label: 'Mar 2026', value: 10 },
    { date: '2026-06-30', label: 'Jun 2026', value: 9.5 },
  ],
  '2026-09-30',
  'Sep 2026',
  9.01,
);
assert.deepEqual(
  series.map((point) => point.date),
  ['2026-03-31', '2026-06-30', '2026-09-30'],
);
assert.equal(series[2].value, 9.01);
const replaced = mergeHoldingSeries(series, '2026-09-30', 'Sep 2026', 9.02);
assert.equal(replaced.length, 3);
assert.equal(replaced[2].value, 9.02, 'same quarter replaces rather than duplicates');
assert.equal(mergeHoldingSeries(series, '2026-12-31', 'Dec 2026', null).length, 3);
const capped = mergeHoldingSeries(
  Array.from({ length: 10 }, (_, index) => ({
    date: `2024-${String((index % 12) + 1).padStart(2, '0')}-28`,
    label: `M${index}`,
    value: index,
  })),
  null,
  '',
  null,
);
assert.equal(capped.length, 8, 'series keeps the last eight quarters');

// ---------------------------------------------------------------------------
// row assembly: official wins, Screener fills only same-quarter gaps
// ---------------------------------------------------------------------------
const officialTcs: OfficialShareholding = {
  source: 'NSE',
  url: 'https://www.nseindia.com/api/corporate-share-holdings-master?index=equities&symbol=TCS',
  xbrlUrl: 'https://nsearchives.nseindia.in/corporate/xbrl/SHP_1741905_19102026063741_WEB.xml',
  asOf: tcsXbrl.asOf,
  asOfDate: tcsXbrl.asOfDate,
  promoter: tcsXbrl.promoter,
  fii: tcsXbrl.fii,
  dii: tcsXbrl.dii,
  government: tcsXbrl.government,
  public: tcsXbrl.public,
  publicTotal: tcsXbrl.publicTotal,
  shareholders: tcsXbrl.shareholders,
  bseScripCode: tcsXbrl.bseScripCode,
  complete: tcsXbrl.complete,
  grossOk: tcsXbrl.grossOk,
  derived: tcsXbrl.derived,
  notes: [],
};
const screenerTcs: ScreenerShareholding = {
  source: 'Screener.in',
  url: 'https://www.screener.in/company/TCS/consolidated/',
  asOf: 'Sep 2026',
  asOfDate: '2026-09-30',
  promoter: 71.77,
  fii: 9.01,
  dii: 13.57,
  government: 0,
  public: 5.66,
  shareholders: 2579099,
  fiiSeries: [
    { date: '2026-06-30', label: 'Jun 2026', value: 9.07 },
    { date: '2026-09-30', label: 'Sep 2026', value: 9.01 },
  ],
  diiSeries: [
    { date: '2026-06-30', label: 'Jun 2026', value: 13.41 },
    { date: '2026-09-30', label: 'Sep 2026', value: 13.57 },
  ],
};

const row = buildShareholdingRow({
  symbol: 'TCS',
  now: '2026-12-12T00:00:00.000Z',
  official: officialTcs,
  screener: screenerTcs,
  pledge: { pledge: 0, asOf: 'Sep 2026', url: 'https://ticker.finology.in/company/TCS' },
  tolerancePp: 0.1,
});
if (!row) throw new Error('row should build');
assert.equal(row.promoter, 71.77);
assert.equal(row.fii, 9.01, 'official value wins');
assert.equal(row.public, 5.65);
assert.equal(row.conflict, false, '0.01pp rounding difference is not a conflict');
assert.equal(row.confidence, 'high');
assert.equal(row.official?.source, 'NSE');
assert.equal(row.sources.nse, officialTcs.url);
assert.equal(row.sources.xbrl, officialTcs.xbrlUrl);
assert.equal(row.sources.screener, screenerTcs.url);
assert.equal(row.pledge, 0);
assert.equal(row.pledgeAsOf, 'Sep 2026');

const conflictRow = buildShareholdingRow({
  symbol: 'TCS',
  now: '2026-12-12T00:00:00.000Z',
  official: officialTcs,
  screener: { ...screenerTcs, fii: 9.21 },
  tolerancePp: 0.1,
});
if (!conflictRow) throw new Error('conflict row should build');
assert.equal(conflictRow.conflict, true);
assert.equal(conflictRow.fii, 9.01, 'official still wins after a conflict');
assert.equal(conflictRow.conflicts?.[0].field, 'fii');
assert.equal(conflictRow.screener?.fii, 9.21, 'both sides are retained');

const mismatchRow = buildShareholdingRow({
  symbol: 'TCS',
  now: '2026-12-12T00:00:00.000Z',
  official: officialTcs,
  screener: { ...screenerTcs, asOf: 'Jun 2026', asOfDate: '2026-06-30', fii: 9.5 },
  tolerancePp: 0.1,
});
if (!mismatchRow) throw new Error('mismatch row should build');
assert.equal(mismatchRow.periodMismatch, true);
assert.equal(mismatchRow.conflict, false);
assert.equal(mismatchRow.fii, 9.01, 'older-quarter Screener value never overrides official');

const screenerOnly = buildShareholdingRow({
  symbol: 'TCS',
  now: '2026-12-12T00:00:00.000Z',
  screener: screenerTcs,
});
if (!screenerOnly) throw new Error('screener-only row should build');
assert.equal(screenerOnly.confidence, 'low');
assert.equal(screenerOnly.official, null);
assert.equal(screenerOnly.promoter, 71.77);

const previous: ShareholdingRow = {
  symbol: 'TCS',
  asOf: 'Jun 2026',
  asOfDate: '2026-06-30',
  promoter: 71.77,
  fii: 9.07,
  dii: 13.41,
  government: 0.06,
  public: 5.69,
  shareholders: 2605182,
  pledge: 1.25,
  pledgeAsOf: 'Jun 2026',
  fiiSeries: [
    { date: '2025-12-31', label: 'Dec 2025', value: 10.37 },
    { date: '2026-03-31', label: 'Mar 2026', value: 9.66 },
    { date: '2026-06-30', label: 'Jun 2026', value: 9.07 },
  ],
  diiSeries: [],
  ratios: {
    marketCapCr: 100,
    pe: 20,
    bookValue: 10,
    dividendYield: 1,
    roce: 30,
    roe: 25,
    high: 100,
    low: 50,
  },
  fetchedAt: '2026-11-01T00:00:00.000Z',
  sources: { shareholding: 'https://old', pledge: 'https://old-pledge' },
};

const carried = buildShareholdingRow({
  symbol: 'TCS',
  now: '2026-12-12T00:00:00.000Z',
  prev: previous,
  official: { ...officialTcs, shareholders: null },
  pledge: { pledge: null, asOf: null, url: 'https://ticker.finology.in/company/TCS' },
  tolerancePp: 0.1,
});
if (!carried) throw new Error('carried row should build');
assert.equal(carried.pledge, 1.25, 'failed pledge fetch preserves the prior value');
assert.equal(carried.pledgeAsOf, 'Jun 2026');
assert.deepEqual(
  carried.fiiSeries?.map((point) => point.date),
  ['2025-12-31', '2026-03-31', '2026-06-30', '2026-09-30'],
  'new official quarter appends to the incremental series',
);
assert.equal(carried.ratios?.pe, 20, 'ratios are preserved when Screener is unavailable');

// ---------------------------------------------------------------------------
// reused Screener/Finology parsers (same helpers the collector calls)
// ---------------------------------------------------------------------------
const screener = parseScreenerShareholding(read('screener-shareholding-tcs.html'));
if (!screener) throw new Error('Screener fixture should parse');
assert.equal(screener.asOfDate, '2026-09-30');
assert.equal(screener.promoter, 71.77);
assert.equal(screener.fii, 9.01);
assert.equal(screener.dii, 13.57);
assert.equal(screener.public, 5.66);
assert.equal(screener.shareholders, 2579099);

const pledge = parseFinologyPledge(read('finology-pledge-tcs.html'));
assert.equal(pledge.pledge, 0);
assert.equal(pledge.asOf, 'Sep 2026');

// The reader proxy path returns the same raw HTML, so the Screener page
// parser must produce the identical ownership row (this is the GitHub Actions
// fallback when Screener returns 403 to datacenter IPs).
const viaReader = parseScreenerPage(
  'https://www.screener.in/company/TCS/consolidated/',
  read('screener-shareholding-tcs.html'),
);
if (!viaReader) throw new Error('Screener reader HTML should parse');
assert.equal(viaReader.shareholding.promoter, 71.77);
assert.equal(viaReader.shareholding.fii, 9.01);
assert.equal(viaReader.shareholding.asOf, 'Sep 2026');
assert.equal(viaReader.ratios, null, 'fixture carries only the shareholding table');
assert.equal(
  readerProxyUrl('https://www.screener.in/company/TCS/consolidated/'),
  'https://r.jina.ai/https://www.screener.in/company/TCS/consolidated/',
);
assert.equal(readerProxyUrl('https://r.jina.ai/x'), 'https://r.jina.ai/x', 'already wrapped URL is not double-prefixed');

// ---------------------------------------------------------------------------
// date/number helpers
// ---------------------------------------------------------------------------
assert.equal(parseNseDate('30-SEP-2026'), '2026-09-30');
assert.equal(parseNseDate('1-JAN-2027'), '2027-01-01');
assert.equal(parseNseDate('2026-09-30'), null);
assert.equal(parseBseQuarter('September 2026'), '2026-09-30');
assert.equal(parseBseQuarter('Sep-2026'), '2026-09-30');
assert.equal(parseBseQuarter('February 2028'), '2028-02-29');
assert.equal(parseBseQuarter('nope'), null);
assert.equal(quarterLabel('2026-09-30'), 'Sep 2026');
assert.equal(quarterLabel(null), '');
assert.equal(toNumber('71.77%'), 71.77);
assert.equal(toNumber('25,79,099'), 2579099);
assert.equal(toNumber('-'), null);
assert.equal(toNumber('NA'), null);
assert.equal(toNumber(undefined), null);

console.log('shareholding-nse: ok');
