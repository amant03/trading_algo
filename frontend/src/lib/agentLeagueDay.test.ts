import assert from 'node:assert/strict';
import { formatIstDateTime, istToday, resolveTodayDay } from './agentLeagueDay.ts';

const d14 = { date: '2026-12-14' };
const d11 = { date: '2026-12-11' };

// Today's session is published: show today's own session.
assert.equal(resolveTodayDay([d14, d11], '2026-12-14'), d14);

// Market hours, but today's session has not been published yet: do not show
// yesterday's trades on the Today's trades tab.
assert.equal(resolveTodayDay([d14, d11], '2026-12-15'), null);

// Today's session resolves even when days arrive unsorted.
assert.equal(resolveTodayDay([d11, d14], '2026-12-14'), d14);

// Nothing published at all: no day to show.
assert.equal(resolveTodayDay([], '2026-12-15'), null);

// istToday is the Asia/Kolkata calendar date, not the UTC date:
// 2026-12-14T20:06Z is already 2026-12-15 01:36 in IST.
assert.equal(istToday(new Date('2026-12-14T20:06:43Z')), '2026-12-15');
assert.equal(istToday(new Date('2026-12-15T11:27:51Z')), '2026-12-15');

// Timestamps are shown in IST even if the device timezone is UTC.
assert.match(formatIstDateTime('2026-12-30T02:43:28.000Z'), /30\/12\/2026, 08:13:28 am/);

console.log('agentLeagueDay: ok');
