// Day selection for the agent league's "Today's trades" section.
//
// The published league file is refreshed by scheduled automation runs, which
// GitHub can delay for hours. When no session for the calendar today has been
// published yet, the section must still show trades rather than an empty
// state: it falls back to the newest published session and the caller labels
// it as the latest published session (never as today's result).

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
 * The session to show for today: today's own published session when present,
 * otherwise the newest published session (isFallback) so the section shows
 * trades during market hours instead of nothing. Null only when no session
 * has been published at all.
 */
export function resolveTodayDay<T extends LeagueDayLike>(
  days: T[],
  today: string,
): { day: T; isFallback: boolean } | null {
  const hit = days.find((d) => d.date === today);
  if (hit) return { day: hit, isFallback: false };
  let newest: T | null = null;
  for (const d of days) {
    if (!newest || d.date > newest.date) newest = d;
  }
  return newest ? { day: newest, isFallback: true } : null;
}
