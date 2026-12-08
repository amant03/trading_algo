import assert from 'node:assert/strict';
import {
  currentStreak,
  flowScale,
  fnoNet,
  latestCashDay,
  pickFiiDii,
  sumLast,
  summarizeFlows,
  type FiiDiiFile,
  type FlowDay,
} from './fiiDii.ts';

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

const withLaterFpi = [
  ...days,
  day('2026-12-08', null, null, { fpiEquityNet: 120, fDate: 'Tue 08 Dec, 2026' }),
];
const laterFile: FiiDiiFile = { ...file, days: withLaterFpi, generatedAt: '2026-12-08T14:00:00.000Z' };
const later = summarizeFlows(laterFile);
assert.equal(later.latest?.date, '2026-12-04');
assert.equal(later.fpi?.date, '2026-12-08');
assert.equal(later.fii5d, -150);
assert.equal(latestCashDay(withLaterFpi)?.date, '2026-12-04');

const older: FiiDiiFile = { ...file, generatedAt: '2026-12-05T00:00:00.000Z' };
const newer: FiiDiiFile = {
  ...file,
  generatedAt: '2026-12-08T14:00:00.000Z',
  days: [...days, day('2026-12-07', 10, 20, { fDate: 'Mon 07 Dec, 2026' })],
};
assert.equal(pickFiiDii([older, newer])?.generatedAt, newer.generatedAt);
assert.equal(pickFiiDii([null, older])?.days.at(-1)?.date, '2026-12-04');

console.log('fii-dii: ok');
