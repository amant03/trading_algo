import assert from 'node:assert/strict';
import { ratioById } from './peerRatios.ts';
import type { StockAnalysis } from '../types.ts';

function analysisWith(metrics: Partial<StockAnalysis['metrics']>): StockAnalysis {
  return {
    symbol: 'LUPIN',
    metrics: { promoterHolding: 0, fiiHolding: 0, ...metrics },
  } as unknown as StockAnalysis;
}

const promoter = ratioById('promoter');
const fii = ratioById('fii');
assert.ok(promoter && fii, 'promoter and fii ratio defs exist');

// Yahoo insiders 0 is a missing-data sentinel in this feed: a zero holding
// from metrics alone must read as "not available", never a fabricated 0%.
assert.equal(promoter.read(analysisWith({})), null);
assert.equal(fii.read(analysisWith({})), null);

// The Screener shareholding row (shareholding.json) is authoritative and
// wins over the quote-feed proxy — this is the Lupin case: metrics say 0,
// the shareholding pattern says 46.84 promoter / 23.28 FII.
assert.equal(promoter.read(analysisWith({}), { promoter: 46.84, fii: 23.28 }), 46.84);
assert.equal(fii.read(analysisWith({}), { promoter: 46.84, fii: 23.28 }), 23.28);
assert.equal(promoter.read(analysisWith({ promoterHolding: 12 })), 12);
assert.equal(promoter.read(analysisWith({ promoterHolding: 12 }), { promoter: null }), 12);
assert.equal(promoter.read(analysisWith({ promoterHolding: 12 }), { promoter: 0 }), null, 'genuine zero promoter in the pattern reads as unavailable');

console.log('peerRatios: ok');
