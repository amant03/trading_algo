/**
 * Plain-text formatting helpers for the Paper Trades ledger.
 * Keeps separators between real items only and renders counts, win/loss
 * records and timestamps in readable sentence case rather than dot soup.
 */

export type MetaPart = string | number | null | undefined | false;

export function joinMeta(parts: readonly MetaPart[]): string {
  return parts
    .filter((p): p is string | number => p !== null && p !== undefined && p !== false)
    .map((p) => String(p).trim())
    .filter((s) => s.length > 0)
    .join(' · ');
}

export function formatCount(n: number, singular: string, plural?: string): string {
  return `${n} ${n === 1 ? singular : (plural ?? `${singular}s`)}`;
}

export function formatWinLoss(wins: number, losses: number): string {
  return `${formatCount(wins, 'win')}, ${formatCount(losses, 'loss', 'losses')}`;
}

export function formatRelativeAge(minutes: number): string {
  const m = Math.max(0, Math.floor(minutes));
  if (m <= 0) return 'Updated just now';
  if (m < 60) return `Updated ${m}m ago`;
  if (m < 24 * 60) return `Updated ${Math.floor(m / 60)}h ago`;
  return `Updated ${Math.floor(m / (24 * 60))}d ago`;
}

export function sessionStatusText(status: string | null | undefined): string {
  switch (status) {
    case 'open':
      return 'Market open';
    case 'closed':
      return 'Closed session';
    case 'holiday':
      return 'Market holiday';
    case 'pre-open':
      return 'Pre-open';
    default:
      return status ? status.charAt(0).toUpperCase() + status.slice(1) : '';
  }
}
