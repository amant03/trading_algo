import assert from 'node:assert/strict';
import { currentStreak, flowScale, fnoNet, sumLast, summarizeFlows, type FiiDiiFile, type FlowDay } from './fiiDii.ts';

const day = (date: string, fii: number | null, dii: number | null, extra: Partial<FlowDay> = {}): FlowDay => ({
  date,
  fDate: date,
  fiiCash: fii,
  diiCash: dii,
  fiiIdxFut: null,
  fiiIdxOpt: null,
  fiiStkFut: null,
  fiiStkOpt: null,
  fpiEquityBuy: null,
  fpiEquitySell: null,
  fpiEquityNet: null,
  fpiEquityNetUsd: null,
  ...extra,
});

const days = [
  day('2026-11-28', 100, -50),
  day('2026-12-01', 200, 100),
  day('2026-12-02', -300, 200),
  day('2026-12-03', -100, 300),
  day('2026-12-04', -50, 400),
];

assert.equal(sumLast(days, 'fiiCash', 3), -450);
assert.equal(sumLast(days, 'diiCash', 3), 900);
assert.equal(sumLast([], 'fiiCash', 3), null);

assert.deepEqual(currentStreak(days, 'fiiCash'), { direction: 'sell', days: 3 });
assert.deepEqual(currentStreak(days, 'diiCash'), { direction: 'buy', days: 4 });

assert.equal(fnoNet(day('x', 0, 0, { fiiIdxFut: 10, fiiIdxOpt: -3, fiiStkFut: 2 })), 9);
assert.equal(fnoNet(day('x', 0, 0)), null);

const file: FiiDiiFile = {
  generatedAt: '2026-12-05T00:00:00.000Z',
  sources: { nsdl: 'NSDL', moneycontrol: 'Moneycontrol' },
  currency: 'INR cr',
  days,
};
const summary = summarizeFlows(file);
assert.equal(summary.latest?.date, '2026-12-04');
assert.equal(summary.previous?.date, '2026-12-03');
assert.equal(summary.fii5d, -150);
assert.equal(summary.dii5d, 950);
assert.equal(summary.divergenceDays, 4);
assert.equal(summary.sessions, 5);

assert.equal(flowScale(days), 400);
assert.equal(flowScale([]), 1);

console.log('fii-dii: ok');
