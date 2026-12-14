// Regression: the stock page shows pattern buy/sell levels, so the zone, risk
// and status maths must mirror the pattern agents (trigger to +6% buy window,
// stop as invalidation, measured target) and never invent a plan from bad data.
import { pickBestMatch, planForMatch, type PatternMatch } from './chartPatterns.ts';

function assert(cond: unknown, message: string): asserts cond {
  if (!cond) throw new Error(message);
}

const match = (partial: Partial<PatternMatch> = {}): PatternMatch => ({
  symbol: 'M&M',
  name: 'Mahindra & Mahindra',
  sector: 'Auto',
  patternId: 'triangle-up',
  pattern: 'Rising triangle',
  family: 'continuation',
  direction: 'bullish',
  confidence: 80,
  asOf: '2026-12-14',
  price: 3400,
  trigger: 3450,
  stop: 3350,
  target: 3650,
  note: 'Breakout above resistance.',
  spark: [3300, 3400, 3450],
  ...partial,
});

const near = (v: number, target: number): boolean => Math.abs(v - target) < 1e-6;

// --- bullish lifecycle -------------------------------------------------------
const waiting = planForMatch(match(), 3400);
assert(waiting.zoneLow === 3450 && near(waiting.zoneHigh, 3450 * 1.06), `buy zone should be trigger..+6%, got ${waiting.zoneLow}..${waiting.zoneHigh}`);
assert(waiting.statusLabel.startsWith('Wait for'), `below trigger must wait, got ${waiting.statusLabel}`);
assert(waiting.statusTone === 'amber', 'waiting is amber, not actionable');
assert(waiting.rr === 2, `reward/risk should be (3650-3450)/(3450-3350)=2, got ${waiting.rr}`);

const inZone = planForMatch(match(), 3500);
assert(inZone.statusLabel === 'In the buy zone now' && inZone.statusTone === 'up', `inside zone must be actionable, got ${inZone.statusLabel}`);

const extended = planForMatch(match({ target: 3900 }), 3680);
assert(extended.statusLabel.startsWith('Above buy zone'), `above zone but below target is extended, got ${extended.statusLabel}`);

const done = planForMatch(match(), 3700);
assert(done.statusLabel === 'Target reached', `at/above target must say reached, got ${done.statusLabel}`);

// Live price wins over the scan price; a missing/zero live price falls back.
assert(planForMatch(match(), null).price === 3400, 'null live price falls back to scan price');
assert(planForMatch(match(), 0).price === 3400, 'zero live price falls back to scan price');

// --- bearish mirror ----------------------------------------------------------
const bear = match({ direction: 'bearish', patternId: 'double-top', pattern: 'Double top', trigger: 3400, stop: 3500, target: 3200 });
const bearWaiting = planForMatch(bear, 3450);
assert(bearWaiting.zoneHigh === 3400 && near(bearWaiting.zoneLow, 3400 * 0.94), 'bearish zone is trigger and 6% below');
assert(bearWaiting.statusLabel === 'Not triggered yet', `above trigger is not triggered, got ${bearWaiting.statusLabel}`);
assert(bearWaiting.rr === 2, `bearish reward/risk should be 2, got ${bearWaiting.rr}`);

const bearActive = planForMatch(bear, 3350);
assert(bearActive.statusLabel === 'Below trigger — pattern active' && bearActive.statusTone === 'down', 'below trigger activates the bearish pattern');

const bearInvalid = planForMatch(bear, 3550);
assert(bearInvalid.statusLabel === 'Invalidated above stop', 'through the stop the pattern is invalid');

// --- degenerate levels -------------------------------------------------------
const flat = planForMatch(match({ trigger: 3400, stop: 3400, target: 3400 }), 3400);
assert(flat.rr === null, 'zero risk/reward must not fabricate an R:R');

// --- best match selection ----------------------------------------------------
assert(pickBestMatch([]) === null, 'no matches means no plan');
const picked = pickBestMatch([
  match({ direction: 'bearish', confidence: 95, pattern: 'Double top' }),
  match({ confidence: 65, pattern: 'Flag' }),
]);
assert(picked?.pattern === 'Flag', 'a buyable bullish match beats a higher-confidence warning');
const pickedBull = pickBestMatch([
  match({ confidence: 65, pattern: 'Flag' }),
  match({ confidence: 82, pattern: 'Cup' }),
]);
assert(pickedBull?.pattern === 'Cup', 'highest-confidence bullish match wins among bullish');

console.log('chartPatterns plan: ok');
