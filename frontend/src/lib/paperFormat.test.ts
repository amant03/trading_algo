import assert from 'node:assert/strict';
import {
  formatCount,
  formatRelativeAge,
  formatWinLoss,
  joinMeta,
  sessionStatusText,
} from './paperFormat.ts';

// joinMeta: clean separators, never a trailing or doubled dot.
assert.equal(joinMeta(['Closed session', '11 of 14 bots traded', '15 round trips']), 'Closed session · 11 of 14 bots traded · 15 round trips');
assert.equal(joinMeta(['First', null, undefined, '', '   ', false, 'Second']), 'First · Second');
assert.equal(joinMeta([]), '');
assert.equal(joinMeta([null, undefined, '']), '');
assert.equal(joinMeta(['  Trimmed  ', 0, 12]), 'Trimmed · 0 · 12');
assert(!joinMeta(['A', null, 'B']).endsWith('·'), 'never ends with a stray dot');
assert(!joinMeta([null, 'A']).startsWith('·'), 'never starts with a stray dot');

// formatCount: singular and irregular plurals.
assert.equal(formatCount(1, 'trade'), '1 trade');
assert.equal(formatCount(4, 'trade'), '4 trades');
assert.equal(formatCount(1, 'round trip'), '1 round trip');
assert.equal(formatCount(15, 'round trip'), '15 round trips');

// formatWinLoss: plain words instead of cryptic W/L shorthand.
assert.equal(formatWinLoss(2, 0), '2 wins, 0 losses');
assert.equal(formatWinLoss(1, 1), '1 win, 1 loss');
assert.equal(formatWinLoss(0, 3), '0 wins, 3 losses');

// formatRelativeAge: plain timestamp copy rather than "published 189m ago".
assert.equal(formatRelativeAge(0), 'Updated just now');
assert.equal(formatRelativeAge(-3), 'Updated just now');
assert.equal(formatRelativeAge(1), 'Updated 1m ago');
assert.equal(formatRelativeAge(42), 'Updated 42m ago');
assert.equal(formatRelativeAge(189), 'Updated 3h ago');
assert.equal(formatRelativeAge(60), 'Updated 1h ago');
assert.equal(formatRelativeAge(60 * 27), 'Updated 1d ago');

// sessionStatusText: sentence-case metadata, never dot badges or raw lowercase codes.
assert.equal(sessionStatusText('closed'), 'Closed session');
assert.equal(sessionStatusText('open'), 'Market open');
assert.equal(sessionStatusText('holiday'), 'Market holiday');
assert.equal(sessionStatusText('pre-open'), 'Pre-open');

console.log('paperFormat: ok');
