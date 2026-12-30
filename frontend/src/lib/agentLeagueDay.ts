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
