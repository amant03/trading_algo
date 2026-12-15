import assert from 'node:assert/strict';
import { istToday, resolveTodayDay } from './agentLeagueDay.ts';

const d14 = { date: '2026-12-14' };
const d11 = { date: '2026-12-11' };

// Today's session is published: show it, not marked as a fallback.
assert.equal(resolveTodayDay([d14, d11], '2026-12-14')?.day, d14);
assert.equal(resolveTodayDay([d14, d11], '2026-12-14')?.isFallback, false);

// Market hours, but today's session has not been published yet (the file is
// still on yesterday): fall back to the newest published session so the
// Today's trades section shows trades instead of an empty state.
const fallback = resolveTodayDay([d14, d11], '2026-12-15');
assert.equal(fallback?.day, d14);
assert.equal(fallback?.isFallback, true);

// The newest published session wins even when days arrive unsorted.
assert.equal(resolveTodayDay([d11, d14], '2026-12-15')?.day, d14);

// Nothing published at all: no day to show.
assert.equal(resolveTodayDay([], '2026-12-15'), null);

// istToday is the Asia/Kolkata calendar date, not the UTC date:
// 2026-12-14T20:06Z is already 2026-12-15 01:36 in IST.
assert.equal(istToday(new Date('2026-12-14T20:06:43Z')), '2026-12-15');
assert.equal(istToday(new Date('2026-12-15T11:27:51Z')), '2026-12-15');

console.log('agentLeagueDay: ok');
