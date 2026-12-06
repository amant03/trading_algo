import { fundaNeedsRefresh } from '../../frontend/api/funda';

function assert(cond: unknown, message: string): asserts cond {
  if (!cond) throw new Error(message);
}

const TTL = 6 * 3600 * 1000;
const now = 1_800_000_000_000;

assert(fundaNeedsRefresh(undefined, now, TTL), 'a missing cache row must be built');
assert(!fundaNeedsRefresh({ at: now - 1000 }, now, TTL), 'a fresh row is served from cache');
assert(
  !fundaNeedsRefresh({ at: now - TTL }, now, TTL),
  'a row exactly at the TTL boundary is still served',
);
assert(
  fundaNeedsRefresh({ at: now - TTL - 1 }, now, TTL),
  'a row past the TTL must be rebuilt in the same request, not dropped',
);
assert(
  fundaNeedsRefresh({ at: now }, now, TTL, true),
  'refresh=1 bypasses a fresh cache row',
);

console.log('funda relay cache ok');
