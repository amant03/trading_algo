import assert from 'node:assert/strict';
import { isStockPath, openStock, stockPath } from './stockNav';

assert.equal(stockPath('RELIANCE'), '/stock/RELIANCE');
assert.equal(stockPath('M&M'), '/stock/M%26M');
assert.equal(stockPath('LUPIN', 'tab=insights'), '/stock/LUPIN?tab=insights');

assert.equal(isStockPath('/stock/RELIANCE'), true);
assert.equal(isStockPath('/stock/LUPIN?tab=insights'), true);
assert.equal(isStockPath('/stock'), true);
assert.equal(isStockPath('/stocks'), false);
assert.equal(isStockPath('/insights'), false);
assert.equal(isStockPath(undefined), false);

const calls: unknown[][] = [];
(globalThis as unknown as { window: { open: (...args: unknown[]) => null } }).window = {
  open: (...args: unknown[]) => {
    calls.push(args);
    return null;
  },
};
openStock('TCS');
assert.deepEqual(calls[0], ['/stock/TCS', '_blank', 'noopener,noreferrer']);

console.log('stockNav: ok');
