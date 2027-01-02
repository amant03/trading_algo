import assert from 'node:assert/strict';
import { test } from 'node:test';
import { screenerQuoteFor } from './screenerQuote.ts';

test('live snapshot pair wins together when price is positive and changePct is finite', () => {
  const quote = screenerQuoteFor(1341.6, -0.64, 1230.7, 1.25);
  assert.deepEqual(quote, { price: 1230.7, changePct: 1.25, source: 'snapshot' });
});

test('zero day change from live snapshot is valid and stays 0 (not treated as missing)', () => {
  const quote = screenerQuoteFor(100, 2.5, 102, 0);
  assert.deepEqual(quote, { price: 102, changePct: 0, source: 'snapshot' });
});

test('missing snapshot changePct falls back to whole cached pair (never cached price + live changePct)', () => {
  const quote = screenerQuoteFor(1341.6, -0.5, 1230.7, undefined);
  assert.deepEqual(quote, { price: 1341.6, changePct: -0.5, source: 'cached' });
});

test('null or NaN snapshot changePct falls back to whole cached pair', () => {
  assert.deepEqual(screenerQuoteFor(1341.6, -0.5, 1230.7, null), {
    price: 1341.6,
    changePct: -0.5,
    source: 'cached',
  });
  assert.deepEqual(screenerQuoteFor(1341.6, -0.5, 1230.7, Number.NaN), {
    price: 1341.6,
    changePct: -0.5,
    source: 'cached',
  });
});

test('zero or negative snapshot price is ignored and never mixed with snapshot changePct', () => {
  assert.deepEqual(screenerQuoteFor(1341.6, -0.5, 0, 3.4), {
    price: 1341.6,
    changePct: -0.5,
    source: 'cached',
  });
  assert.deepEqual(screenerQuoteFor(1341.6, -0.5, -12, 3.4), {
    price: 1341.6,
    changePct: -0.5,
    source: 'cached',
  });
});

test('missing snapshot price falls back to cached pair even when snapshot changePct exists', () => {
  assert.deepEqual(screenerQuoteFor(1341.6, -0.5, undefined, 3.4), {
    price: 1341.6,
    changePct: -0.5,
    source: 'cached',
  });
  assert.deepEqual(screenerQuoteFor(1341.6, -0.5, null, 3.4), {
    price: 1341.6,
    changePct: -0.5,
    source: 'cached',
  });
});

test('both sources missing returns null price and null changePct for em dash rendering', () => {
  assert.deepEqual(screenerQuoteFor(null, null, undefined, undefined), {
    price: null,
    changePct: null,
    source: 'cached',
  });
  assert.deepEqual(screenerQuoteFor(undefined, undefined), {
    price: null,
    changePct: null,
    source: 'cached',
  });
});

test('non-finite cached inputs are sanitised to null and never mixed with partial snapshot fields', () => {
  assert.deepEqual(screenerQuoteFor(Number.NaN, Number.POSITIVE_INFINITY, 0, 4.2), {
    price: null,
    changePct: null,
    source: 'cached',
  });
  // Cached price present without cached changePct still returns only cached fields.
  assert.deepEqual(screenerQuoteFor(500, undefined, 0, 4.2), {
    price: 500,
    changePct: null,
    source: 'cached',
  });
});
