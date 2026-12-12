import assert from 'node:assert/strict';
import { stripYahooTicker, yahooTicker } from '../../api/chart.ts';

assert.equal(yahooTicker('NIFTY'), '^NSEI');
assert.equal(yahooTicker('NIFTY50'), '^NSEI');
assert.equal(yahooTicker('SENSEX'), '^BSESN');
assert.equal(yahooTicker('BANKNIFTY'), '^NSEBANK');
assert.equal(yahooTicker('NIFTYIT'), '^CNXIT');
assert.equal(yahooTicker('NIFTYMIDCAP'), '^NSEMDCP50');
assert.equal(yahooTicker('RELIANCE'), 'RELIANCE.NS');

assert.equal(stripYahooTicker('^NSEI'), 'NIFTY50');
assert.equal(stripYahooTicker('^BSESN'), 'SENSEX');
assert.equal(stripYahooTicker('^NSEBANK'), 'BANKNIFTY');
assert.equal(stripYahooTicker('^CNXIT'), 'NIFTYIT');
assert.equal(stripYahooTicker('^NSEMDCP50'), 'NIFTYMIDCAP');
assert.equal(stripYahooTicker('RELIANCE.NS'), 'RELIANCE');

console.log('chart indices: ok');
