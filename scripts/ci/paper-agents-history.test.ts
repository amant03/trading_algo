import assert from 'node:assert/strict';
import {
  carryPatternLiveResults,
  dayIntradayTotal,
  intradayAgentPnl,
  intradayAgentRecord,
  isFrozenPublishedDay,
  patternBandOk,
  retainHistory,
  type DayFile,
} from './paper-agents.ts';

// Frozen history: once a session is published closed it never gets rewritten
// by a later replay, so its P&L is stable when rechecked days later.
assert.equal(isFrozenPublishedDay({ status: 'closed' }, '2026-12-10', '2026-12-15'), true);
assert.equal(isFrozenPublishedDay({ status: 'closed' }, '2026-12-15', '2026-12-15'), false);
assert.equal(isFrozenPublishedDay({ status: 'open' }, '2026-12-14', '2026-12-15'), false);
assert.equal(isFrozenPublishedDay(undefined, '2026-12-14', '2026-12-15'), false);

// Old archived sessions stored all books in top-level dayPnl; derive intraday
// from the intraday book so the leaderboard/brain stay intraday-only.
const combinedOld = {
  dayPnl: 160,
  wins: 3,
  losses: 2,
  roundTrips: 5,
  trades: [],
  open: [],
  books: [
    { horizon: 'intraday', allocated: 5000, cash: 5120, equity: 5120, realizedPnl: 120, dayPnl: 120, wins: 2, losses: 1, roundTrips: 3 },
    { horizon: 'swing', allocated: 3000, cash: 4000, equity: 4000, realizedPnl: 40, dayPnl: 40, wins: 1, losses: 1, roundTrips: 2 },
  ],
} as unknown as DayFile['agents'][number];
assert.equal(intradayAgentPnl(combinedOld), 120);
assert.deepEqual(intradayAgentRecord(combinedOld), { wins: 2, losses: 1, roundTrips: 3 });
assert.equal(dayIntradayTotal({ totalPnl: 160, agents: [combinedOld] }), 120);
const splitNew = { ...combinedOld, longTerm: { dayPnl: 40 } } as unknown as DayFile['agents'][number];
splitNew.dayPnl = 120;
assert.equal(intradayAgentPnl(splitNew), 120);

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
