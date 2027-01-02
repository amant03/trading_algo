import assert from 'node:assert/strict';
import { rovingIndex } from './menuKeyboard.ts';

assert.equal(rovingIndex('ArrowDown', 0, 4), 1);
assert.equal(rovingIndex('ArrowDown', 3, 4), 0, 'ArrowDown wraps to the first item');
assert.equal(rovingIndex('ArrowUp', 0, 4), 3, 'ArrowUp wraps to the last item');
assert.equal(rovingIndex('ArrowUp', 2, 4), 1);
assert.equal(rovingIndex('Home', 2, 4), 0);
assert.equal(rovingIndex('End', 2, 4), 3);
assert.equal(rovingIndex('ArrowRight', 1, 4, 'horizontal'), 2);
assert.equal(rovingIndex('ArrowLeft', 0, 4, 'horizontal'), 3);
assert.equal(rovingIndex('ArrowDown', 1, 4, 'horizontal'), null, 'horizontal bars ignore vertical arrows');
assert.equal(rovingIndex('Enter', 1, 4), null);
assert.equal(rovingIndex('Tab', 1, 4), null, 'Tab keeps its native focus behaviour');
assert.equal(rovingIndex('ArrowDown', -1, 4), 0, 'no current item starts at the first item');
assert.equal(rovingIndex('ArrowUp', -1, 4), 3, 'no current item with ArrowUp starts at the last item');
assert.equal(rovingIndex('ArrowDown', 0, 0), -1, 'empty list returns -1');
console.log('menuKeyboard ok');
