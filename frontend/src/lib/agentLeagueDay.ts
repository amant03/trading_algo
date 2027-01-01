// Day selection for the agent league's "Today's trades" section.
//
// Today's trades must only ever show today's own NSE session. Falling back to
// the newest published session made the tab display the previous trading day
// whenever today's automation publish was late or blocked. When today's session
// has not been published yet the caller shows a waiting state instead.

export interface LeagueDayLike {
  date: string;
}

/** Today's date in Asia/Kolkata as yyyy-mm-dd. */
export function istToday(now = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now);
}

/**
 * Today's own published session, or null when today has not been published
 * yet. Callers present the latest published session as a clearly-labelled
 * fallback before the market opens, so the page never sits empty while data
 * exists (see AgentLeague).
 */
export function resolveTodayDay<T extends LeagueDayLike>(days: T[], today: string): T | null {
  return days.find((d) => d.date === today) ?? null;
}

export interface LiveDayLike extends LeagueDayLike {
  status?: string;
  bars?: number;
}

export interface LiveStoreLike<D extends LiveDayLike> {
  ts: string;
  today: D | null;
  days: D[];
}

function istClock(now: Date): { weekday: string; minutes: number } {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Kolkata',
    weekday: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(now);
  const weekday = parts.find((p) => p.type === 'weekday')?.value ?? '';
  const hour = Number(parts.find((p) => p.type === 'hour')?.value ?? 0);
  const minute = Number(parts.find((p) => p.type === 'minute')?.value ?? 0);
  return { weekday, minutes: hour * 60 + minute };
}

/**
 * Should the Today's trades tab ask the on-demand live endpoint for today's
 * session? GitHub's scheduled paper-live workflow is frequently delayed for
 * hours, so the browser asks Vercel to replay today's bars itself. Stop once
 * the published file already carries a closed session for today.
 */
export function shouldPollLiveToday(
  now: Date,
  publishedDays: { date: string; status?: string }[],
): boolean {
  const { weekday, minutes } = istClock(now);
  if (weekday === 'Sat' || weekday === 'Sun') return false;
  if (minutes < 9 * 60 + 15) return false;
  const today = istToday(now);
  const publishedToday = publishedDays.find((d) => d.date === today);
  return !publishedToday || publishedToday.status === 'open';
}

/**
 * Fold today's live-computed session into the published league file. A closed
 * published session that is at least as fresh wins; otherwise today's live
 * card replaces the stale/missing row.
 */
export function mergeLiveToday<D extends LiveDayLike, T extends LiveStoreLike<D>>(
  store: T,
  live: { ts: string; today: D | null },
): T {
  const liveDay = live.today;
  if (!liveDay?.date) return store;
  const publishedToday =
    store.today?.date === liveDay.date ? store.today : store.days.find((d) => d.date === liveDay.date);
  const liveAt = Date.parse(live.ts) || 0;
  const publishedAt = Date.parse(store.ts) || 0;
  if (publishedToday && (publishedToday.status === 'closed' || publishedAt >= liveAt)) return store;
  return {
    ...store,
    ts: live.ts,
    today: liveDay,
    days: [liveDay, ...store.days.filter((d) => d.date !== liveDay.date)],
  };
}

/** Format an ISO timestamp in IST regardless of the viewer's device timezone. */
export function formatIstDateTime(iso: string | number | Date | null | undefined): string {
  if (iso == null) return '';
  const date = iso instanceof Date ? iso : new Date(iso);
  if (!Number.isFinite(date.getTime())) return typeof iso === 'string' ? iso : '';
  return date.toLocaleString('en-IN', {
    timeZone: 'Asia/Kolkata',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: true,
  });
}
