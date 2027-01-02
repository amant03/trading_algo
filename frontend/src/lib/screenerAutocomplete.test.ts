import assert from 'node:assert/strict';
import { test } from 'node:test';
import { queryKeyDecision, type QueryKeyContext } from './screenerAutocomplete.ts';

const base: QueryKeyContext = {
  open: true,
  optionCount: 5,
  activeIndex: 0,
  phase: 'metric',
  fragment: 'roe',
};

test('Tab is never intercepted: returns none with preventDefault false whether open or closed', () => {
  for (const open of [true, false]) {
    for (const optionCount of [0, 5]) {
      for (const phase of ['metric', 'op', 'value', 'value2', 'join'] as const) {
        const decision = queryKeyDecision('Tab', { ...base, open, optionCount, phase });
        assert.equal(decision.type, 'none');
        assert.equal(decision.preventDefault, false);
      }
    }
  }
});

test('ArrowDown and ArrowUp wrap highlight vertically while suggestions are open', () => {
  assert.deepEqual(queryKeyDecision('ArrowDown', { ...base, activeIndex: 4 }), {
    type: 'highlight',
    index: 0,
    preventDefault: true,
  });
  assert.deepEqual(queryKeyDecision('ArrowDown', { ...base, activeIndex: 1 }), {
    type: 'highlight',
    index: 2,
    preventDefault: true,
  });
  assert.deepEqual(queryKeyDecision('ArrowUp', { ...base, activeIndex: 0 }), {
    type: 'highlight',
    index: 4,
    preventDefault: true,
  });
  assert.deepEqual(queryKeyDecision('ArrowUp', { ...base, activeIndex: 2 }), {
    type: 'highlight',
    index: 1,
    preventDefault: true,
  });
});

test('Arrow keys leave native behaviour alone when popup is closed or empty', () => {
  assert.deepEqual(queryKeyDecision('ArrowDown', { ...base, open: false }), {
    type: 'none',
    preventDefault: false,
  });
  assert.deepEqual(queryKeyDecision('ArrowUp', { ...base, optionCount: 0 }), {
    type: 'none',
    preventDefault: false,
  });
});

test('Enter selects highlighted option only when popup is open with options', () => {
  assert.deepEqual(queryKeyDecision('Enter', { ...base, activeIndex: 2 }), {
    type: 'select',
    index: 2,
    preventDefault: true,
  });
  assert.deepEqual(queryKeyDecision('Enter', { ...base, activeIndex: 99 }), {
    type: 'select',
    index: 4,
    preventDefault: true,
  });
});

test('Enter runs the screener when suggestion popup is closed (or has no options)', () => {
  assert.deepEqual(queryKeyDecision('Enter', { ...base, open: false }), {
    type: 'run',
    preventDefault: true,
  });
  assert.deepEqual(queryKeyDecision('Enter', { ...base, optionCount: 0 }), {
    type: 'run',
    preventDefault: true,
  });
});

test('Enter in value phase commits the typed number when popup is closed', () => {
  assert.deepEqual(queryKeyDecision('Enter', { ...base, open: false, phase: 'value', fragment: '15' }), {
    type: 'commit-value',
    preventDefault: true,
  });
  assert.deepEqual(queryKeyDecision('Enter', { ...base, open: false, phase: 'value2', fragment: '40' }), {
    type: 'commit-value',
    preventDefault: true,
  });
});

test('Escape closes suggestions without preventing default or clearing text (caller keeps fragment and focus)', () => {
  assert.deepEqual(queryKeyDecision('Escape', { ...base, open: true }), {
    type: 'close',
    preventDefault: false,
  });
  assert.deepEqual(queryKeyDecision('Escape', { ...base, open: false }), {
    type: 'close',
    preventDefault: false,
  });
});

test('Backspace on an empty fragment deletes the previous token; ordinary typing is untouched', () => {
  assert.deepEqual(queryKeyDecision('Backspace', { ...base, fragment: '' }), {
    type: 'backspace-token',
    preventDefault: true,
  });
  assert.deepEqual(queryKeyDecision('Backspace', { ...base, fragment: 'r' }), {
    type: 'none',
    preventDefault: false,
  });
  assert.deepEqual(queryKeyDecision('a', base), { type: 'none', preventDefault: false });
  assert.deepEqual(queryKeyDecision('Home', base), { type: 'none', preventDefault: false });
});
