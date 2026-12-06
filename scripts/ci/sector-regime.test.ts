// The Bot Brain's sector gate has one job: do not open a fresh long in a
// basket that is weakening or lagging, and only allow an improving basket
// while its rotation score is still positive. This test reads the published
// artifact and checks the real quadrants, so a scoring regression cannot
// silently turn the gate into a no-op.
import { readFileSync, existsSync } from 'fs';
import { join } from 'path';
import { loadSectorRegime, resetSectorRegimeCache } from './sector-regime.ts';

function assert(cond: unknown, message: string): asserts cond {
  if (!cond) throw new Error(message);
}

const file = join(process.cwd(), 'frontend', 'public', 'sector-analysis.json');
if (!existsSync(file)) {
  console.log('sector-regime test skipped: sector-analysis.json not published yet');
  process.exit(0);
}

interface Row {
  slug: string;
  quadrant: 'leading' | 'improving' | 'weakening' | 'lagging';
  rotationScore: number;
}
const data = JSON.parse(readFileSync(file, 'utf8')) as {
  asOf: string;
  sectors: Row[];
  symbolSectors: Record<string, string>;
};
const regime = loadSectorRegime();
assert(regime.size.baskets > 0, 'artifact published but the regime loaded no baskets');

const symbolFor = (slug: string): string | null =>
  Object.entries(data.symbolSectors).find(([, s]) => s === slug)?.[0] ?? null;

const leading = data.sectors.find((s) => s.quadrant === 'leading' && symbolFor(s.slug));
assert(leading, 'no leading sector with a mapped symbol');
const leadSym = symbolFor(leading.slug)!;
const lead = regime.judge(leadSym, data.asOf);
assert(lead.allowed && lead.quadrant === 'leading', `${leadSym} (${leading.slug}) should be allowed: ${lead.reason}`);

const lagging = data.sectors.find((s) => s.quadrant === 'lagging' && symbolFor(s.slug));
assert(lagging, 'no lagging sector with a mapped symbol');
const lagSym = symbolFor(lagging.slug)!;
const lag = regime.judge(lagSym, data.asOf);
assert(!lag.allowed && lag.quadrant === 'lagging', `${lagSym} (${lagging.slug}) should be blocked: ${lag.reason}`);

const weak = data.sectors.find((s) => s.quadrant === 'weakening' && symbolFor(s.slug));
assert(weak, 'no weakening sector with a mapped symbol');
const weakSym = symbolFor(weak.slug)!;
const weakVerdict = regime.judge(weakSym, data.asOf);
assert(!weakVerdict.allowed, `${weakSym} (${weak.slug}) should be blocked: ${weakVerdict.reason}`);

const improving = data.sectors.find((s) => s.quadrant === 'improving' && s.rotationScore > 0 && symbolFor(s.slug));
if (improving) {
  const sym = symbolFor(improving.slug)!;
  const v = regime.judge(sym, data.asOf);
  assert(v.allowed, `${sym} (${improving.slug}) improving with positive score should be allowed: ${v.reason}`);
}

const improvingWeak = data.sectors.find((s) => s.quadrant === 'improving' && s.rotationScore <= 0 && symbolFor(s.slug));
if (improvingWeak) {
  const sym = symbolFor(improvingWeak.slug)!;
  const v = regime.judge(sym, data.asOf);
  assert(!v.allowed, `${sym} (${improvingWeak.slug}) improving but weak score should be blocked: ${v.reason}`);
}

// Unknown names are allowed: the gate must not block a stock whose industry
// the map has never seen.
const unknown = regime.judge('THISISNOTREAL', data.asOf);
assert(unknown.allowed, 'unknown symbol should not be blocked by the sector gate');

// No look-ahead: a date before the first stored session resolves to no
// snapshot, and the gate stays open rather than inventing a regime.
const before = regime.judge(leadSym, '2000-01-01');
assert(before.allowed && before.quadrant == null, 'a pre-history date must not borrow a future quadrant');

resetSectorRegimeCache();
console.log(`sector-regime tests passed (${data.asOf}, ${regime.size.baskets} baskets)`);
