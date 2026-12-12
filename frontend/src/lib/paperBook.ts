/** Combined paper-league P&L. Pure: the page passes stored sessions in. */

export interface BookAgent {
  id: string;
  num: number;
  name: string;
  strategy: string;
  dayPnl: number;
  roundTrips: number;
  wins: number;
  losses: number;
}

export interface BookDay {
  date: string;
  weekday: string;
  totalPnl: number;
  agents: BookAgent[];
}

export interface PeriodPnl {
  key: string;
  label: string;
  pnl: number;
  sessions: number;
}

export interface TradedDay {
  date: string;
  weekday: string;
  pnl: number;
  trips: number;
}

export interface BotBook {
  id: string;
  num: number;
  name: string;
  strategy: string;
  totalPnl: number;
  wins: number;
  losses: number;
  tradedDays: TradedDay[];
}

export interface PaperBook {
  totalPnl: number;
  sessions: number;
  from: string;
  to: string;
  months: PeriodPnl[];
  weeks: PeriodPnl[];
  bots: BotBook[];
}

function r2(n: number): number {
  return Math.round(n * 100) / 100;
}

function utcDate(iso: string): Date {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(Date.UTC(y, (m ?? 1) - 1, d ?? 1));
}

/** Monday of the session's calendar week, as YYYY-MM-DD. */
export function weekStart(iso: string): string {
  const dt = utcDate(iso);
  const day = dt.getUTCDay();
  const delta = day === 0 ? -6 : 1 - day;
  dt.setUTCDate(dt.getUTCDate() + delta);
  return dt.toISOString().slice(0, 10);
}

function dayLabel(iso: string): string {
  const d = new Date(`${iso}T12:00:00`);
  return Number.isNaN(d.getTime())
    ? iso
    : d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
}

function monthLabel(key: string): string {
  const d = new Date(`${key}-01T12:00:00`);
  return Number.isNaN(d.getTime())
    ? key
    : d.toLocaleDateString('en-IN', { month: 'long', year: 'numeric' });
}

const empty: PaperBook = {
  totalPnl: 0,
  sessions: 0,
  from: '',
  to: '',
  months: [],
  weeks: [],
  bots: [],
};

export function rollupBook(days: BookDay[]): PaperBook {
  if (!days.length) return empty;
  const chrono = [...days].sort((a, b) => (a.date < b.date ? -1 : 1));
  const months = new Map<string, PeriodPnl>();
  const weeks = new Map<string, PeriodPnl>();
  const bots = new Map<string, BotBook>();

  for (const day of chrono) {
    const monthKey = day.date.slice(0, 7);
    const month = months.get(monthKey) ?? { key: monthKey, label: monthLabel(monthKey), pnl: 0, sessions: 0 };
    month.pnl = r2(month.pnl + day.totalPnl);
    month.sessions += 1;
    months.set(monthKey, month);

    const weekKey = weekStart(day.date);
    const week = weeks.get(weekKey) ?? { key: weekKey, label: `Week of ${dayLabel(weekKey)}`, pnl: 0, sessions: 0 };
    week.pnl = r2(week.pnl + day.totalPnl);
    week.sessions += 1;
    weeks.set(weekKey, week);

    for (const agent of day.agents) {
      const bot = bots.get(agent.id) ?? {
        id: agent.id,
        num: agent.num,
        name: agent.name,
        strategy: agent.strategy,
        totalPnl: 0,
        wins: 0,
        losses: 0,
        tradedDays: [],
      };
      bot.totalPnl = r2(bot.totalPnl + agent.dayPnl);
      bot.wins += agent.wins;
      bot.losses += agent.losses;
      if (agent.roundTrips > 0 || Math.abs(agent.dayPnl) > 0.005) {
        bot.tradedDays.push({
          date: day.date,
          weekday: day.weekday,
          pnl: agent.dayPnl,
          trips: agent.roundTrips,
        });
      }
      bots.set(agent.id, bot);
    }
  }

  for (const bot of bots.values()) {
    bot.tradedDays.sort((a, b) => (a.date < b.date ? 1 : -1));
  }

  return {
    totalPnl: r2(chrono.reduce((sum, day) => sum + day.totalPnl, 0)),
    sessions: chrono.length,
    from: chrono[0].date,
    to: chrono[chrono.length - 1].date,
    months: [...months.values()].sort((a, b) => (a.key < b.key ? 1 : -1)),
    weeks: [...weeks.values()].sort((a, b) => (a.key < b.key ? 1 : -1)),
    bots: [...bots.values()].sort((a, b) => b.totalPnl - a.totalPnl || a.num - b.num),
  };
}
