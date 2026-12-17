import assert from 'node:assert/strict';
import { TECH_COLUMNS, nseTickerMap, parseScanRows } from './lenses.ts';

// TradingView spells some NSE symbols with an underscore; send both spellings
// and map the returned ticker back to the canonical analysis symbol.
const map = nseTickerMap(['SPARC', 'BAJAJ-AUTO', 'M&M']);
assert.ok(map.tickers.includes('NSE:SPARC'));
assert.ok(map.tickers.includes('NSE:M&M'));
assert.ok(map.tickers.includes('NSE:BAJAJ-AUTO'));
assert.ok(map.tickers.includes('NSE:BAJAJ_AUTO'));
assert.equal(map.byTicker.get('NSE:BAJAJ_AUTO'), 'BAJAJ-AUTO');
assert.equal(map.byTicker.get('NSE:SPARC'), 'SPARC');
assert.equal(map.byTicker.get('NSE:BAD SYMBOL'), undefined);

// A scan row yields a complete technical reading (26 points, 0–100 score).
const d: unknown[] = TECH_COLUMNS.map(() => null);
const put = (key: (typeof TECH_COLUMNS)[number], value: unknown): void => {
  d[TECH_COLUMNS.indexOf(key)] = value;
};
put('description', 'Sun Pharma Advanced Research Company Limited');
put('sector', 'Healthcare');
put('close', 173.91);
put('change', -1.2);
put('Recommend.All', -0.6);
put('Recommend.Other', -0.2727);
put('Recommend.MA', -0.9333);
put('RSI', 24.5);
const rows = parseScanRows([{ s: 'NSE:SPARC', d }]);
assert.equal(rows.length, 1);
assert.equal(rows[0].symbol, 'SPARC');
assert.equal(rows[0].techScore, 20);
assert.equal(rows[0].rating, 'Strong Sell');
assert.equal(rows[0].points.length, 26);
assert.equal(rows[0].points.filter((p) => p.group === 'oscillator').length, 11);
assert.equal(rows[0].points.filter((p) => p.group === 'ma').length, 15);

// A missing rating is dropped instead of producing an empty row.
const empty = TECH_COLUMNS.map(() => null);
assert.deepEqual(parseScanRows([{ s: 'NSE:SPARC', d: empty }]), []);

console.log('lenses: ok');
