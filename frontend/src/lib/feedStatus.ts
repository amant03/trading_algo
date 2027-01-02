export type FeedNoticeMode = 'live' | 'relay' | 'polling' | 'snapshot' | 'offline';

export interface FeedNoticeInput {
  mode: FeedNoticeMode;
  updatedAt: number | string | null;
  snapshotAt: number | string | null;
  now?: number;
}

export interface FeedNotice {
  tone: 'polling' | 'snapshot' | 'offline';
  text: string;
  detail: string | null;
}

function toTime(value: number | string | null): number | null {
  if (value == null) return null;
  const ms = typeof value === 'number' ? value : Date.parse(value);
  return Number.isFinite(ms) ? ms : null;
}

function shortAge(ms: number): string {
  const s = Math.max(0, Math.floor(ms / 1000));
  if (s < 45) return 'just now';
  const m = Math.floor(s / 60);
  if (m < 60) return `${Math.max(1, m)}m ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ago`;
  return `${Math.floor(h / 24)}d ago`;
}

/**
 * Non-default connection states only, phrased for someone reading prices.
 * Never leaks transport details (REST, WebSocket, backend, proxy) or generic
 * marketing disclaimers; normal live/relay modes render nothing.
 */
export function feedNotice({ mode, updatedAt, snapshotAt, now = Date.now() }: FeedNoticeInput): FeedNotice | null {
  if (mode === 'live' || mode === 'relay') return null;
  const stamp = toTime(snapshotAt) ?? toTime(updatedAt);
  const age = stamp != null ? shortAge(now - stamp) : null;

  if (mode === 'polling') {
    return {
      tone: 'polling',
      text: 'Prices are refreshing every few seconds.',
      detail: age ? `Last update ${age}` : null,
    };
  }
  if (mode === 'snapshot') {
    return {
      tone: 'snapshot',
      text: 'Showing the last published market snapshot, not live prices.',
      detail: age ? `Snapshot saved ${age}` : null,
    };
  }
  return {
    tone: 'offline',
    text: 'Reconnecting to market quotes. Prices shown may be stale.',
    detail: age ? `Last update ${age}` : null,
  };
}

export function tapeTimestampLabel(
  mode: FeedNoticeMode,
  snapshotAt: number | string | null,
  now = Date.now(),
): string | null {
  if (mode === 'live' || mode === 'relay') return null;
  const stamp = toTime(snapshotAt);
  return stamp != null ? `Snapshot · ${shortAge(now - stamp)}` : 'Saved prices';
}
