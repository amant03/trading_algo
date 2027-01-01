import assert from 'node:assert/strict';
import {
  intradayAgent,
  intradayDay,
  intradaySnapshot,
  intradayTrades,
  longTermDayPnl,
  longTermSnapshot,
} from './paperHorizons.ts';

const trade = (horizon: string, exitClass: string, pnl: number) => ({
  horizon,
  exitClass,
  pnl,
  side: 'SELL',
  symbol: 'X',
  time: '10:00',
});

// New schema: top-level fields are already intraday, longTerm carries swing+trend.
const newAgent = {
  id: 'agent-01',
  num: 1,
  name: 'Trend Rider',
  strategy: 'ma_cross',
  dayPnl: 120,
  dayPnlPct: 2.4,
  wins: 2,
  losses: 1,
  roundTrips: 3,
  cash: 5120,
  equity: 5120,
  realizedPnl: 120,
  biggestWin: 80,
  biggestLoss: -20,
  trades: [
    trade('intraday', 'take-profit', 80),
    trade('intraday', 'stop-loss', -20),
    trade('swing', 'take-profit', 300),
    trade('trend', 'stop-loss', -50),
  ],
  open: [{ horizon: 'intraday', symbol: 'A' }, { horizon: 'trend', symbol: 'B' }],
  books: [
    { horizon: 'intraday', allocated: 5000, cash: 5120, equity: 5120, realizedPnl: 120, dayPnl: 120, wins: 2, losses: 1, roundTrips: 3 },
    { horizon: 'swing', allocated: 3000, cash: 3300, equity: 3300, realizedPnl: 300, dayPnl: 60, wins: 1, losses: 0, roundTrips: 1 },
    { horizon: 'trend', allocated: 2000, cash: 2000, equity: 1950, realizedPnl: -50, dayPnl: -20, wins: 0, losses: 1, roundTrips: 1 },
  ],
  longTerm: {
    dayPnl: 40,
    dayPnlPct: 0.8,
    cash: 5300,
    equity: 5250,
    allocated: 5000,
    realizedPnl: 250,
    wins: 1,
    losses: 1,
    roundTrips: 2,
    winRate: 50,
    biggestWin: 300,
    biggestLoss: -50,
    trades: [trade('swing', 'take-profit', 300), trade('trend', 'stop-loss', -50)],
    open: [{ horizon: 'trend', symbol: 'B' }],
  },
};

const i = intradaySnapshot(newAgent);
assert.equal(i.dayPnl, 120);
assert.equal(i.wins, 2);
assert.equal(i.losses, 1);
assert.equal(i.roundTrips, 3);
assert.equal(i.biggestWin, 80);
assert.equal(i.biggestLoss, -20);
assert.equal(intradayTrades(newAgent.trades).length, 2, 'intraday trade filter drops swing/trend');
assert.equal(intradayAgent(newAgent).open.length, 1, 'intraday open filter drops carried positions');
assert.equal(intradayAgent(newAgent).books?.length, 1, 'intraday view keeps only the intraday book');

const l = longTermSnapshot(newAgent);
assert.equal(l.dayPnl, 40);
assert.equal(l.trades.length, 2);
assert.equal(l.open.length, 1);
assert.equal(l.open[0].horizon, 'trend');

// Old archived schema: top-level P&L includes everything, books separate it.
const oldAgent = {
  ...newAgent,
  longTerm: undefined,
  dayPnl: 160,
  wins: 3,
  losses: 2,
  roundTrips: 5,
};
const oi = intradaySnapshot(oldAgent);
assert.equal(oi.dayPnl, 120, 'old archived day derives intraday P&L from the intraday book');
assert.equal(oi.wins, 2);
assert.equal(oi.roundTrips, 3);
const ol = longTermSnapshot(oldAgent);
assert.equal(ol.dayPnl, 40, 'old archived day derives long-term P&L from swing+trend books');
assert.equal(ol.allocated, 5000);

// Legacy pre-books session: everything it stored was intraday.
const legacy = {
  dayPnl: 50,
  dayPnlPct: 1,
  wins: 1,
  losses: 0,
  roundTrips: 1,
  trades: [{ exitClass: 'take-profit', pnl: 50 }],
  open: [],
};
assert.equal(intradaySnapshot(legacy).dayPnl, 50);
assert.equal(longTermSnapshot(legacy).dayPnl, 0);

const splitDay = {
  date: '2026-12-10',
  weekday: 'Thu',
  totalPnl: 999, // stale mixed total — must be replaced by intraday sum
  agents: [newAgent],
};
assert.equal(intradayDay(splitDay).totalPnl, 120, 'day total is intraday only');
assert.equal(longTermDayPnl(splitDay), 40, 'long-term day P&L stays separate');

const oldSplitDay = {
  date: '2026-12-09',
  weekday: 'Wed',
  totalPnl: 160,
  agents: [oldAgent],
};
assert.equal(intradayDay(oldSplitDay).totalPnl, 120);
assert.equal(longTermDayPnl(oldSplitDay), 40);

console.log('paperHorizons ok');
