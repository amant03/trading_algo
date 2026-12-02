// NSE daily bars from Yahoo are stamped 09:15 IST (03:45:00.000Z).
// The market-data backfill also writes a synthetic 1d series on a
// different clock, around the old base price. Plotting both produces
// the zigzag "random line" on the dashboard.

export type DailyPoint = [number, number];

function epochMs(ts: number): number {
  if (!Number.isFinite(ts)) return NaN;
  return ts < 1e12 ? ts * 1000 : ts;
}

/** True for a Yahoo NSE daily bar (session open, exact second). */
export function isNseSessionStamp(ts: number): boolean {
  const ms = epochMs(ts);
  if (!Number.isFinite(ms)) return false;
  const d = new Date(ms);
  return d.getUTCHours() === 3
    && d.getUTCMinutes() === 45
    && d.getUTCSeconds() === 0
    && d.getUTCMilliseconds() === 0;
}

function istDay(ms: number): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(ms);
}

/**
 * One close per NSE session.
 * When the series contains real session bars, synthetic prints
 * (other clocks, including weekend filler) are dropped.
 * A series with no session bars keeps the latest print of each IST day
 * so a simulator-only book still draws a single path.
 */
export function sessionDailyPoints(points: DailyPoint[] | undefined | null): DailyPoint[] {
  if (!points?.length) return [];
  const byDay = new Map<string, { ts: number; close: number; session: boolean }>();
  let anySession = false;
  for (const [rawTs, rawClose] of points) {
    const ts = epochMs(rawTs);
    const close = Number(rawClose);
    if (!Number.isFinite(ts) || !(close > 0)) continue;
    const session = isNseSessionStamp(ts);
    if (session) anySession = true;
    const day = istDay(ts);
    const prev = byDay.get(day);
    if (!prev || (session && !prev.session) || (session === prev.session && ts >= prev.ts)) {
      byDay.set(day, { ts, close, session });
    }
  }
  const out: DailyPoint[] = [];
  for (const day of [...byDay.keys()].sort()) {
    const bar = byDay.get(day)!;
    if (anySession && !bar.session) continue;
    out.push([bar.ts, bar.close]);
  }
  return out;
}

export function sessionDailyCloses(points: DailyPoint[] | undefined | null): number[] {
  return sessionDailyPoints(points).map((p) => p[1]);
}
