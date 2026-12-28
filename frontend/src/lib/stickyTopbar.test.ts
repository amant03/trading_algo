import { topbarCssHeight } from './stickyTopbar';

function assert(cond: unknown, message: string): asserts cond {
  if (!cond) throw new Error(message);
}

// Regression: with html zoom 1.1 on desktop, a measured 51.59px topbar must
// become ~46.9 CSS px so the fixed sticky bar's scaled top lands exactly at
// the topbar's bottom edge (no exposed strip of page content between them).
assert(Math.abs(topbarCssHeight(51.59375, 1.1) - 46.9034) < 0.001, 'divides visual height by html zoom');
assert(topbarCssHeight(46, 1) === 46, 'unzoomed heights stay unchanged');
assert(topbarCssHeight(88, Number.NaN) === 88, 'invalid zoom falls back to 1');
assert(topbarCssHeight(88, 0) === 88, 'zero zoom falls back to 1');
