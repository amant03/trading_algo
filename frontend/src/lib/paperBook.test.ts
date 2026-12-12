import assert from 'node:assert/strict';
import { rollupBook, weekStart, type BookDay } from './paperBook.ts';

const agent = (
  id: string,
  num: number,
  name: string,
  dayPnl: number,
  roundTrips: number,
  wins = 0,
  losses = 0,
) => ({ id, num, name, strategy: 'ma_cross', dayPnl, roundTrips, wins, losses });

function day(date: string, totalPnl: number, agents: ReturnType<typeof agent>[]): BookDay {
  return { date, weekday: 'Thu', totalPnl, agents };
}

assert.equal(weekStart('2026-12-10'), '2026-12-07');
assert.equal(weekStart('2026-12-07'), '2026-12-07');
assert.equal(weekStart('2026-12-04'), '2026-11-30');

const book = rollupBook([
  day('2026-12-10', 100, [agent('a', 1, 'Alpha', 80, 2, 1, 1), agent('b', 2, 'Beta', 20, 1, 1, 0)]),
  day('2026-12-09', -40, [agent('a', 1, 'Alpha', -50, 1, 0, 1), agent('b', 2, 'Beta', 10, 0, 0, 0)]),
  day('2026-12-04', 30, [agent('a', 1, 'Alpha', 0, 0), agent('b', 2, 'Beta', 30, 1, 1, 0)]),
]);

assert.equal(book.sessions, 3);
assert.equal(book.totalPnl, 90);
assert.equal(book.from, '2026-12-04');
assert.equal(book.to, '2026-12-10');
assert.equal(book.months.length, 1);
assert.equal(book.months[0].key, '2026-12');
assert.equal(book.months[0].pnl, 90);
assert.equal(book.months[0].sessions, 3);
assert.deepEqual(book.weeks.map((w) => w.key), ['2026-12-07', '2026-11-30']);
assert.equal(book.weeks[0].pnl, 60);
assert.equal(book.weeks[0].sessions, 2);
assert.equal(book.weeks[1].pnl, 30);

assert.deepEqual(book.bots.map((b) => b.name), ['Beta', 'Alpha']);
assert.equal(book.bots[0].totalPnl, 60);
assert.equal(book.bots[1].totalPnl, 30);
assert.deepEqual(book.bots[1].tradedDays.map((d) => d.date), ['2026-12-10', '2026-12-09']);
assert.deepEqual(book.bots[0].tradedDays.map((d) => d.date), ['2026-12-10', '2026-12-09', '2026-12-04']);
assert.equal(book.bots[0].wins, 2);

assert.equal(rollupBook([]).sessions, 0);
assert.deepEqual(rollupBook([]).bots, []);

console.log('paperBook ok');
