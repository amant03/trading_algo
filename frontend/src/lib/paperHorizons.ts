/**
 * Paper league horizon split.
 *
 * The published JSON keeps each bot's intraday book at the top level and puts
 * the overnight swing/trend books under `longTerm` (with per-horizon `books`).
 * Older archived sessions predate that split, so these helpers also derive an
 * intraday-only view from the `books` snapshots. Paper Trades must never blend
 * carried long-term mark-to-market into a session's P&L.
 */

export type Horizon = 'intraday' | 'swing' | 'trend';

export interface HorizonBook {
  horizon: string;
  allocated?: number;
  cash?: number;
  equity?: number;
  realizedPnl?: number;
  dayPnl?: number;
  wins?: number;
  losses?: number;
  roundTrips?: number;
}

export interface HorizonTrade {
  horizon?: string;
  exitClass?: string;
  pnl?: number;
}

export interface HorizonOpen {
  horizon?: string;
}

export interface LongTermSnapshotFields {
  dayPnl: number;
  dayPnlPct?: number;
  cash?: number;
  equity?: number;
  allocated?: number;
  realizedPnl?: number;
  wins: number;
  losses: number;
  roundTrips: number;
  winRate?: number | null;
  biggestWin?: number;
  biggestLoss?: number;
  trades?: HorizonTrade[];
  open?: HorizonOpen[];
}

export interface AgentLike {
  dayPnl: number;
  dayPnlPct?: number;
  wins: number;
  losses: number;
  roundTrips: number;
  winRate?: number | null;
  biggestWin?: number;
  biggestLoss?: number;
  cash?: number;
  equity?: number;
  realizedPnl?: number;
  trades: HorizonTrade[];
  open?: HorizonOpen[];
  books?: HorizonBook[];
  longTerm?: LongTermSnapshotFields;
}

export interface IntradaySnapshot {
  dayPnl: number;
  dayPnlPct: number;
  wins: number;
  losses: number;
  roundTrips: number;
  winRate: number | null;
  biggestWin: number;
  biggestLoss: number;
  cash?: number;
  equity?: number;
  realizedPnl?: number;
  allocated?: number;
}

export interface LongTermSnapshot extends IntradaySnapshot {
  trades: HorizonTrade[];
  open: HorizonOpen[];
}

const r2 = (n: number): number => Math.round(n * 100) / 100;

export function isLongTermHorizon(horizon: string | undefined): boolean {
  return horizon === 'swing' || horizon === 'trend';
}

export function isLongTermTrade(t: HorizonTrade): boolean {
  return isLongTermHorizon(t.horizon);
}

export function intradayTrades<T extends HorizonTrade>(trades: T[] | undefined): T[] {
  return (trades ?? []).filter((t) => !isLongTermTrade(t));
}

export function longTermTrades<T extends HorizonTrade>(trades: T[] | undefined): T[] {
  return (trades ?? []).filter(isLongTermTrade);
}

export function intradayOpen<T extends HorizonOpen>(open: T[] | undefined): T[] {
  return (open ?? []).filter((p) => !isLongTermHorizon(p.horizon));
}

export function longTermOpen<T extends HorizonOpen>(open: T[] | undefined): T[] {
  return (open ?? []).filter((p) => isLongTermHorizon(p.horizon));
}

function winRateOf(wins: number, losses: number): number | null {
  const n = wins + losses;
  return n > 0 ? Math.round((wins / n) * 100) : null;
}

function extremeExits(trades: HorizonTrade[]): { biggestWin: number; biggestLoss: number } {
  let biggestWin = 0;
  let biggestLoss = 0;
  for (const t of trades) {
    if (t.exitClass === 'entry' || t.pnl == null || !Number.isFinite(t.pnl)) continue;
    if (t.pnl >= 0) biggestWin = Math.max(biggestWin, t.pnl);
    else biggestLoss = Math.min(biggestLoss, t.pnl);
  }
  return { biggestWin: r2(biggestWin), biggestLoss: r2(biggestLoss) };
}

/** True when this session carries enough snapshot data to separate horizons. */
export function hasHorizonSplit(agent: AgentLike): boolean {
  return Boolean(agent.longTerm) || Boolean(agent.books?.length);
}

/** Pure intraday book metrics for one bot. */
export function intradaySnapshot(agent: AgentLike): IntradaySnapshot {
  const trades = intradayTrades(agent.trades);
  const book = agent.books?.find((b) => b.horizon === 'intraday');
  const extremes = extremeExits(trades);

  if (agent.longTerm) {
    const declared = Boolean(book);
    const wins = declared ? (book?.wins ?? agent.wins) : agent.wins;
    const losses = declared ? (book?.losses ?? agent.losses) : agent.losses;
    const dayPnl = declared ? (book?.dayPnl ?? agent.dayPnl) : agent.dayPnl;
    return {
      dayPnl: r2(dayPnl),
      dayPnlPct: declared && book?.allocated
        ? r2((dayPnl / book.allocated) * 100)
        : (agent.dayPnlPct ?? 0),
      wins,
      losses,
      roundTrips: wins + losses,
      winRate: winRateOf(wins, losses),
      biggestWin: extremes.biggestWin || (agent.biggestWin ?? 0),
      biggestLoss: extremes.biggestLoss || (agent.biggestLoss ?? 0),
      cash: book?.cash ?? agent.cash,
      equity: book?.equity ?? agent.equity,
      realizedPnl: book?.realizedPnl ?? agent.realizedPnl,
      allocated: book?.allocated,
    };
  }

  if (agent.books?.length) {
    if (!book) {
      return {
        dayPnl: 0,
        dayPnlPct: 0,
        wins: 0,
        losses: 0,
        roundTrips: 0,
        winRate: null,
        biggestWin: 0,
        biggestLoss: 0,
      };
    }
    const wins = book.wins ?? 0;
    const losses = book.losses ?? 0;
    const dayPnl = book.dayPnl ?? 0;
    return {
      dayPnl: r2(dayPnl),
      dayPnlPct: book.allocated ? r2((dayPnl / book.allocated) * 100) : 0,
      wins,
      losses,
      roundTrips: wins + losses,
      winRate: winRateOf(wins, losses),
      biggestWin: extremes.biggestWin,
      biggestLoss: extremes.biggestLoss,
      cash: book.cash,
      equity: book.equity,
      realizedPnl: book.realizedPnl,
      allocated: book.allocated,
    };
  }

  // Legacy pre-horizon session: everything it recorded was intraday.
  const wins = agent.wins;
  const losses = agent.losses;
  return {
    dayPnl: r2(agent.dayPnl),
    dayPnlPct: agent.dayPnlPct ?? 0,
    wins,
    losses,
    roundTrips: agent.roundTrips ?? wins + losses,
    winRate: winRateOf(wins, losses),
    biggestWin: extremes.biggestWin || (agent.biggestWin ?? 0),
    biggestLoss: extremes.biggestLoss || (agent.biggestLoss ?? 0),
    cash: agent.cash,
    equity: agent.equity,
    realizedPnl: agent.realizedPnl,
  };
}

/** Swing + trend books for one bot (always kept apart from intraday). */
export function longTermSnapshot(agent: AgentLike): LongTermSnapshot {
  const trades = longTermTrades(agent.trades);
  const open = longTermOpen(agent.open);
  if (agent.longTerm) {
    const lt = agent.longTerm;
    const wins = lt.wins;
    const losses = lt.losses;
    return {
      dayPnl: r2(lt.dayPnl),
      dayPnlPct: lt.dayPnlPct ?? 0,
      wins,
      losses,
      roundTrips: lt.roundTrips ?? wins + losses,
      winRate: lt.winRate ?? winRateOf(wins, losses),
      biggestWin: lt.biggestWin ?? 0,
      biggestLoss: lt.biggestLoss ?? 0,
      cash: lt.cash,
      equity: lt.equity,
      realizedPnl: lt.realizedPnl,
      allocated: lt.allocated,
      trades: lt.trades ?? trades,
      open: lt.open ?? open,
    };
  }

  const books = (agent.books ?? []).filter((b) => isLongTermHorizon(b.horizon));
  if (!books.length) {
    return {
      dayPnl: 0,
      dayPnlPct: 0,
      wins: 0,
      losses: 0,
      roundTrips: 0,
      winRate: null,
      biggestWin: 0,
      biggestLoss: 0,
      trades,
      open,
    };
  }
  const sum = (pick: (b: HorizonBook) => number | undefined): number =>
    r2(books.reduce((s, b) => s + (pick(b) ?? 0), 0));
  const wins = books.reduce((s, b) => s + (b.wins ?? 0), 0);
  const losses = books.reduce((s, b) => s + (b.losses ?? 0), 0);
  const dayPnl = sum((b) => b.dayPnl);
  const allocated = sum((b) => b.allocated);
  const extremes = extremeExits(trades);
  return {
    dayPnl,
    dayPnlPct: allocated ? r2((dayPnl / allocated) * 100) : 0,
    wins,
    losses,
    roundTrips: wins + losses,
    winRate: winRateOf(wins, losses),
    biggestWin: extremes.biggestWin,
    biggestLoss: extremes.biggestLoss,
    cash: sum((b) => b.cash),
    equity: sum((b) => b.equity),
    realizedPnl: sum((b) => b.realizedPnl),
    allocated,
    trades,
    open,
  };
}

/** Copy of an agent with every top-level P&L/trade field scoped to intraday. */
export function intradayAgent<T extends AgentLike>(agent: T): T {
  const snap = intradaySnapshot(agent);
  const books = agent.books ? agent.books.filter((b) => b.horizon === 'intraday') : undefined;
  return {
    ...agent,
    dayPnl: snap.dayPnl,
    dayPnlPct: snap.dayPnlPct,
    wins: snap.wins,
    losses: snap.losses,
    roundTrips: snap.roundTrips,
    winRate: snap.winRate,
    biggestWin: snap.biggestWin,
    biggestLoss: snap.biggestLoss,
    cash: snap.cash ?? agent.cash,
    equity: snap.equity ?? agent.equity,
    realizedPnl: snap.realizedPnl ?? agent.realizedPnl,
    trades: intradayTrades(agent.trades),
    open: intradayOpen(agent.open),
    ...(books ? { books } : {}),
  } as T;
}

/** Copy of a day with top-level totalPnl scoped to the intraday books. */
export function intradayDay<
  D extends { totalPnl: number; agents: AgentLike[] },
>(day: D): D {
  const agents = day.agents.map((a) => intradayAgent(a));
  const split = day.agents.some(hasHorizonSplit);
  const totalPnl = split ? r2(agents.reduce((s, a) => s + a.dayPnl, 0)) : day.totalPnl;
  return { ...day, agents, totalPnl } as D;
}

export function longTermDayPnl(day: { agents: AgentLike[]; longTermPnl?: number }): number {
  const split = day.agents.some(hasHorizonSplit);
  if (!split) return 0;
  if (typeof day.longTermPnl === 'number') return r2(day.longTermPnl);
  return r2(day.agents.reduce((s, a) => s + longTermSnapshot(a).dayPnl, 0));
}

export function longTermDayTotal<K extends { agents: AgentLike[] }>(
  day: K,
): { dayPnl: number; wins: number; losses: number; roundTrips: number; winRate: number | null; trades: HorizonTrade[]; open: HorizonOpen[]; realizedPnl: number; equity: number; allocated: number } {
  let dayPnl = 0;
  let wins = 0;
  let losses = 0;
  let roundTrips = 0;
  let realizedPnl = 0;
  let equity = 0;
  let allocated = 0;
  const trades: HorizonTrade[] = [];
  const open: HorizonOpen[] = [];
  for (const a of day.agents) {
    const s = longTermSnapshot(a);
    dayPnl += s.dayPnl;
    wins += s.wins;
    losses += s.losses;
    roundTrips += s.roundTrips;
    realizedPnl += s.realizedPnl ?? 0;
    equity += s.equity ?? 0;
    allocated += s.allocated ?? 0;
    trades.push(...s.trades);
    open.push(...s.open);
  }
  return {
    dayPnl: r2(dayPnl),
    wins,
    losses,
    roundTrips,
    winRate: winRateOf(wins, losses),
    trades,
    open,
    realizedPnl: r2(realizedPnl),
    equity: r2(equity),
    allocated: r2(allocated),
  };
}
