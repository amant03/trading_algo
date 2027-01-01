import assert from 'node:assert/strict';
import {
  formatIstDateTime,
  istToday,
  mergeLiveToday,
  resolveTodayDay,
  shouldPollLiveToday,
} from './agentLeagueDay.ts';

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

// Live polling: weekdays after 09:05 IST until the published file has a
// closed session for today. A delayed GitHub publish must not stop the live
// replay from running after the 15:30 close.
const monMorning = new Date('2026-12-14T04:30:00Z'); // 10:00 IST Monday
const monEarly = new Date('2026-12-14T03:30:00Z'); // 09:00 IST Monday
const monEvening = new Date('2026-12-14T11:30:00Z'); // 17:00 IST Monday
const saturday = new Date('2026-12-19T05:00:00Z'); // 10:30 IST Saturday
assert.equal(shouldPollLiveToday(monMorning, []), true, 'polls during market hours');
assert.equal(shouldPollLiveToday(monMorning, [{ date: '2026-12-14', status: 'open' }]), true, 'open row still polls');
assert.equal(shouldPollLiveToday(monMorning, [{ date: '2026-12-14', status: 'closed' }]), false, 'closed row stops polling');
assert.equal(shouldPollLiveToday(monEvening, [{ date: '2026-12-11', status: 'closed' }]), true, 'still polls if today was never published');
assert.equal(shouldPollLiveToday(monEarly, []), false, 'pre-open has no bars to replay');
assert.equal(shouldPollLiveToday(saturday, []), false, 'weekend never polls');

// Merging the live day: today replaces a stale/missing row and becomes newest.
const liveDay = { date: '2026-12-14', status: 'open', bars: 40, totalPnl: 12 };
const published = {
  ts: '2026-12-11T12:00:00.000Z',
  today: { date: '2026-12-11', status: 'closed', bars: 75, totalPnl: -5 },
  days: [{ date: '2026-12-11', status: 'closed', bars: 75, totalPnl: -5 }],
};
const merged = mergeLiveToday(published, { ts: '2026-12-14T05:00:00.000Z', today: liveDay });
assert.equal(merged.today?.date, '2026-12-14');
assert.equal(merged.days[0].date, '2026-12-14');
assert.equal(merged.days.length, 2, 'history keeps the previous session');
assert.equal(merged.ts, '2026-12-14T05:00:00.000Z');

// A newer closed published session is never overwritten by an older live card.
const closedStore = {
  ts: '2026-12-14T10:30:00.000Z',
  today: { date: '2026-12-14', status: 'closed', bars: 75, totalPnl: 12 },
  days: [{ date: '2026-12-14', status: 'closed', bars: 75, totalPnl: 12 }],
};
const kept = mergeLiveToday(closedStore, { ts: '2026-12-14T10:20:00.000Z', today: liveDay });
assert.equal(kept, closedStore, 'closed published day stays');

// Empty live results (holiday/pre-open) leave the store untouched.
assert.equal(mergeLiveToday(published, { ts: '2026-12-14T04:00:00.000Z', today: null }), published);

console.log('agentLeagueDay: ok');
