import assert from 'node:assert/strict';
import { carryPatternLiveResults, patternBandOk, retainHistory, type DayFile } from './paper-agents.ts';

const archived = retainHistory(
  [
    { date: '2026-12-08', totalPnl: 1 },
    { date: '2026-12-04', totalPnl: 2 },
    { date: '2026-12-09', totalPnl: 3 },
  ],
  [{ date: '2026-12-10', totalPnl: 4 }, { date: '2026-12-09', totalPnl: 9 }],
  10,
);

assert.deepEqual(archived.map((d) => d.date), ['2026-12-10', '2026-12-09', '2026-12-08', '2026-12-04']);
assert.equal(archived[1].totalPnl, 9);

const capped = retainHistory(
  [{ date: '2026-12-01' }, { date: '2026-12-02' }, { date: '2026-12-03' }],
  [{ date: '2026-12-04' }],
  2,
);
assert.deepEqual(capped.map((d) => d.date), ['2026-12-04', '2026-12-03']);

// Pattern trigger band: forming patterns sit BELOW trigger at detection.
assert.equal(patternBandOk(null, 99, 100), false, 'below trigger never enters');
assert.equal(patternBandOk(null, 100, 100), true, 'at trigger enters');
assert.equal(patternBandOk(null, 105, 100), true, 'within +6% enters');
assert.equal(patternBandOk(101, 108, 100), false, 'already above yesterday, +8%: chase, no entry');
assert.equal(patternBandOk(99, 108, 100), true, 'crossing bar up to +10% enters');
assert.equal(patternBandOk(99, 111, 100), false, 'crossing bar beyond +10% is a chase');
assert.equal(patternBandOk(null, 108, 100), false, 'no prev bar and +8% is a chase');
assert.equal(patternBandOk(null, 100, 0), false, 'bad trigger never enters');

// Carry-forward: a full replay flats pattern agents; live-produced entries survive.
const mkAgent = (over: Record<string, unknown>) =>
  ({
    id: 'agent-11', num: 11, name: 'Pattern Breakout', strategy: 'pattern_breakout', family: 'pattern',
    tagline: '', logic: '', rules: [], startCapital: 10_000, cash: 10_000, equity: 10_000,
    realizedPnl: 0, dayPnl: 0, dayPnlPct: 0, wins: 0, losses: 0, roundTrips: 0, winRate: null,
    biggestWin: 0, biggestLoss: 0, stopLossPct: 0.02, maxLossCap: 200, trades: [], open: [],
    ...over,
  }) as DayFile['agents'][number];
const mkDay = (date: string, agents: DayFile['agents']): DayFile =>
  ({ date, weekday: 'Mon', status: 'closed', bars: 0, totalPnl: 0, agents });
const liveEntry = mkAgent({ roundTrips: 1, dayPnl: -45, patternStats: { feedSymbols: 3, bandSymbols: 1, signals: 1 } });
const flatEntry = mkAgent({ riskNote: 'Pattern agent — trades only the live Technical Charts feed.' });
const freshDays = [mkDay('2026-12-14', [flatEntry])];
carryPatternLiveResults(freshDays, [mkDay('2026-12-14', [liveEntry])]);
assert.equal(freshDays[0].agents[0].roundTrips, 1, 'live pattern result survives a later full replay');
assert.equal(freshDays[0].agents[0].patternStats?.signals, 1);
const freshFlat = [mkDay('2026-12-14', [flatEntry])];
carryPatternLiveResults(freshFlat, [mkDay('2026-12-14', [mkAgent({})])]);
assert.equal(freshFlat[0].agents[0].roundTrips, 0, 'flat-vs-flat stays flat');
carryPatternLiveResults(freshFlat, undefined);
assert.equal(freshFlat[0].agents[0].roundTrips, 0, 'no previous store is a no-op');

console.log('paper-agents history ok');
