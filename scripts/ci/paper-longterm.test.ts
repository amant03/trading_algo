import assert from 'node:assert/strict';
import { runLongTermStep, type PatternMatchInput, type PriceBar } from './paper-longterm.ts';

const match = (over: Partial<PatternMatchInput>): PatternMatchInput => ({
  symbol: 'AAA',
  name: 'Alpha Ltd',
  patternId: 'ascending_triangle',
  pattern: 'Ascending Triangle',
  family: 'continuation',
  direction: 'bullish',
  confidence: 82,
  asOf: '2026-12-01',
  price: 102,
  trigger: 100,
  stop: 90,
  target: 130,
  note: 'Flat resistance with higher lows.',
  ...over,
});

const bar = (close: number, over: Partial<PriceBar> = {}): PriceBar => ({
  date: '2026-12-02',
  open: close,
  high: close * 1.01,
  low: close * 0.99,
  close,
  ...over,
});

// --- Watchlist + buy-zone entry. ---------------------------------------------
const first = runLongTermStep(
  null,
  [
    match({}),
    match({ symbol: 'BBB', name: 'Beta Ltd', patternId: 'double_bottom', pattern: 'Double Bottom', family: 'reversal', trigger: 200, stop: 180, target: 260, price: 190 }),
  ],
  { AAA: bar(104), BBB: bar(190) },
  { now: '2026-12-02T10:00:00.000Z', asOf: '2026-12-01' },
);
const breakout = first.bots.find((b) => b.id === 'longterm-breakout');
assert.ok(breakout?.open, 'breakout bot enters when price is inside the trigger buy zone');
assert.equal(breakout?.open?.symbol, 'AAA');
assert.equal(breakout?.open?.stop, 90);
assert.equal(breakout?.open?.target, 130);
assert.ok((breakout?.open?.qty ?? 0) >= 1 && (breakout?.open?.qty ?? 0) * (breakout?.open?.entryPrice ?? 0) <= 10_000);
const betaWatch = first.watchlist.find((w) => w.symbol === 'BBB');
assert.equal(betaWatch?.status, 'waiting', 'a setup below trigger is monitored as waiting');

// --- Target exit books a win and does not re-enter the same match. -----------
const hitTarget = runLongTermStep(
  first,
  [
    match({}),
    match({ symbol: 'BBB', name: 'Beta Ltd', patternId: 'double_bottom', pattern: 'Double Bottom', family: 'reversal', trigger: 200, stop: 180, target: 260, price: 190 }),
  ],
  { AAA: bar(134, { open: 131, high: 135, low: 130 }), BBB: bar(190) },
  { now: '2026-12-10T10:00:00.000Z', asOf: '2026-12-01' },
);
const closedTarget = hitTarget.closed.find((c) => c.symbol === 'AAA');
assert.ok(closedTarget, 'target touch closes the long-term position');
assert.equal(closedTarget?.exitReason, 'target');
assert.ok((closedTarget?.pnl ?? 0) > 0, 'target exit records a profit after charges');
assert.equal(hitTarget.bots.find((b) => b.id === 'longterm-breakout')?.open, null, 'bot is flat after target');
assert.equal(hitTarget.open.length, 0, 'closed match is not re-entered');

// --- Stop exit caps the loss at the pattern invalidation. --------------------
const stopLoss = runLongTermStep(
  first,
  [match({})],
  { AAA: bar(88, { open: 92, high: 93, low: 88 }) },
  { now: '2026-12-10T10:00:00.000Z', asOf: '2026-12-01' },
);
const stopped = stopLoss.closed.find((c) => c.symbol === 'AAA');
assert.equal(stopped?.exitReason, 'stop-loss');
assert.ok((stopped?.pnl ?? 0) < 0, 'stop exit records a loss');

// --- Missing price keeps the open mark instead of forcing an exit. ---------
const noPrice = runLongTermStep(first, [match({})], {}, { now: '2026-12-10T10:00:00.000Z' });
assert.ok(noPrice.bots.find((b) => b.id === 'longterm-breakout')?.open, 'missing quote does not close a position');

// --- Confluence eligibility: two weak patterns beat one weak pattern. -------
const weak = (symbol: string, patternId: string, family: string): PatternMatchInput =>
  match({ symbol, patternId, pattern: patternId, family, confidence: 66, trigger: 100, stop: 90, target: 130 });
const oneWeak = runLongTermStep(
  null,
  [weak('CCC', 'rectangle', 'breakout')],
  { CCC: bar(104) },
  { now: '2026-12-02T10:00:00.000Z' },
);
assert.ok(!oneWeak.bots.find((b) => b.id === 'longterm-confluence')?.open, 'single 66% pattern not enough for confluence');
const twoWeak = runLongTermStep(
  null,
  [weak('CCC', 'rectangle', 'breakout'), weak('CCC', 'island_reversal', 'breakout')],
  { CCC: bar(104) },
  { now: '2026-12-02T10:00:00.000Z' },
);
assert.ok(twoWeak.bots.find((b) => b.id === 'longterm-confluence')?.open, 'two bullish matches on one stock qualify confluence');

// --- Bearish patterns are monitored nowhere and never bought. ---------------
const bearish = runLongTermStep(
  null,
  [match({ direction: 'bearish' })],
  { AAA: bar(104) },
  { now: '2026-12-02T10:00:00.000Z' },
);
assert.equal(bearish.open.length, 0);
assert.equal(bearish.watchlist.length, 0);

// --- Stale scans are not traded on. -----------------------------------------
const stale = runLongTermStep(
  null,
  [match({ asOf: '2026-01-01' })],
  { AAA: bar(104) },
  { now: '2026-12-02T10:00:00.000Z' },
);
assert.equal(stale.open.length, 0, 'stale pattern scan does not open positions');
assert.equal(stale.watchlist.length, 0, 'stale pattern scan is not monitored');

console.log('paper-longterm: ok');
