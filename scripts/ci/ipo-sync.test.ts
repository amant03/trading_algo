import assert from 'node:assert/strict';
import { parseNseListedDate, parseNseRows, applySebiBands, type Stock } from './universe.ts';
import { selectIpoCandidates } from './ipo-sync.ts';

assert.equal(parseNseListedDate('18-DEC-2026'), '2026-12-18');
assert.equal(parseNseListedDate('1-JAN-2026'), '2026-01-01');
assert.equal(parseNseListedDate('31-FEB-2026'), null);
assert.equal(parseNseListedDate('not-a-date'), null);
assert.equal(parseNseListedDate(''), null);

const csv = [
  'SYMBOL,NAME OF COMPANY, SERIES, DATE OF LISTING, PAID UP VALUE, MARKET LOT, ISIN NUMBER, FACE VALUE',
  'ATOMBERG,Atomberg Technologies Limited,EQ,18-DEC-2026,10,1,INE000A01001,10',
  'OLDCO,Old Company Limited,BE,03-MAY-1995,10,1,INE000A01002,10',
  'SKIPPED,Some Debt Instrument,N1,01-JAN-2026,1000,1,INE000A01003,1000',
].join('\n');

const parsed = parseNseRows(csv);
assert.equal(parsed.length, 2, 'only EQ/BE/BZ rows kept');
assert.deepEqual(
  parsed.map((s) => [s.symbol, s.name, s.series, s.listedAt, s.isin]),
  [
    ['ATOMBERG', 'Atomberg Technologies Limited', 'EQ', '2026-12-18', 'INE000A01001'],
    ['OLDCO', 'Old Company Limited', 'BE', '1995-05-03', 'INE000A01002'],
  ],
);

const merged: Stock[] = Array.from({ length: 260 }, (_, i) => ({
  symbol: `S${i + 1}`,
  name: `Stock ${i + 1}`,
  exchange: i % 2 === 0 ? ('NSE' as const) : ('BSE' as const),
  series: 'EQ',
  isin: '',
  cap: 'small' as const,
  mktCap: 10_000 - i,
  listedAt: null,
}));
merged.push({
  symbol: 'NOCAP',
  name: 'No cap',
  exchange: 'BSE',
  series: 'B',
  isin: '',
  cap: 'large',
  mktCap: null,
  listedAt: null,
});
applySebiBands(merged);
assert.equal(merged[0].cap, 'large');
assert.equal(merged[99].cap, 'large');
assert.equal(merged[100].cap, 'mid');
assert.equal(merged[249].cap, 'mid');
assert.equal(merged[250].cap, 'small');
assert.equal(merged[259].cap, 'small');
assert.equal(merged[260].symbol, 'NOCAP');
assert.equal(merged[260].cap, 'small');

const now = Date.parse('2026-12-18T00:00:00.000Z');
const stocks: Stock[] = [
  { symbol: 'NEWIPO', name: 'New IPO', exchange: 'NSE', series: 'EQ', isin: '', cap: 'small', mktCap: null, listedAt: '2026-12-18' },
  { symbol: 'RECENT', name: 'Recent', exchange: 'BSE', series: 'B', isin: '', cap: 'small', mktCap: 100, listedAt: '2026-11-01' },
  { symbol: 'APPEARED', name: 'Appeared in NSE', exchange: 'NSE', series: 'EQ', isin: '', cap: 'small', mktCap: null, listedAt: null },
  { symbol: 'COVERED', name: 'Covered', exchange: 'NSE', series: 'EQ', isin: '', cap: 'small', mktCap: null, listedAt: '2026-12-18' },
  { symbol: 'BSEFUND', name: 'New BSE fund', exchange: 'BSE', series: 'B', isin: '', cap: 'small', mktCap: null, listedAt: null },
  { symbol: 'STALE', name: 'Old listing', exchange: 'BSE', series: 'B', isin: '', cap: 'small', mktCap: null, listedAt: '2020-01-01' },
];
const candidates = selectIpoCandidates(stocks, new Set(['COVERED']), {
  now,
  recentDays: 180,
  previousSymbols: new Set(stocks.map((s) => s.symbol).filter((s) => s !== 'APPEARED' && s !== 'NEWIPO')),
});
assert.deepEqual(
  candidates.map((c) => [c.symbol, c.reason]),
  [
    ['NEWIPO', 'recent'],
    ['RECENT', 'recent'],
    ['APPEARED', 'new-nse'],
  ],
);

console.log('ipo-sync: ok');
