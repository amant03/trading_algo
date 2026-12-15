import assert from 'node:assert/strict';
import { techInfoFor } from './techInfo.ts';

// Every label variant the site already renders must resolve.
const labels = [
  'RSI (14)',
  'Stochastic RSI (3, 3, 14, 14)',
  'Stochastic %K',
  'Stochastic (14,3,3)',
  'MACD',
  'MACD (12,26,9)',
  'Bollinger %B',
  'Bollinger %B (20,2)',
  'Bands',
  'CCI (20)',
  'ADX (14)',
  'Awesome Oscillator',
  'Momentum (10)',
  'Momentum (5D)',
  'Williams %R',
  'Bull Bear Power',
  'Ultimate Oscillator (7, 14, 28)',
  'ATR (14)',
  'Supertrend (14,3)',
  'Anchored VWAP (range)',
  'VWMA (20)',
  'Ichimoku (9, 26, 52)',
  'Hull MA (9)',
  'Trend (SMA50/200)',
  'SMA20 vs SMA50',
  'SMA50 vs SMA200',
  'Price vs SMA20',
  'Price vs SMA200',
  'Price vs EMA21',
  'EMA (10)',
  'SMA (100)',
  'SMA20',
  'EMA21',
  'Volume',
];
for (const label of labels) {
  assert.ok(techInfoFor(label), `${label} should have an explanation`);
}

// Order matters: stochastic RSI is not plain stochastic, and crosses are
// not single averages.
assert.match(techInfoFor('Stochastic RSI (3, 3, 14, 14)')!, /run through RSI again/);
assert.match(techInfoFor('SMA20 vs SMA50')!, /short-window average/);
assert.match(techInfoFor('Trend (SMA50/200)')!, /50-day average/);
assert.match(techInfoFor('RSI (14)')!, /Above 70/);

// Non-technical labels get no tip (fundamental rows stay tip-free here).
assert.equal(techInfoFor('ROE'), undefined);
assert.equal(techInfoFor('Debt to equity'), undefined);

console.log('techInfo: ok');
