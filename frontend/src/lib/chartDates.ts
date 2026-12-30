export type ChartRangeId = '1d' | '5d' | '1mo' | '6mo' | '1y' | '3y' | '5y' | '10y' | 'max';

const IST = 'Asia/Kolkata';

/** Ranges longer than a year label their x-axis dates with the year too. */
export function chartDateShowsYear(range: string): boolean {
  return range === '3y' || range === '5y' || range === '10y' || range === 'max';
}

export function formatChartDateLabel(epochSec: number, range: ChartRangeId): string {
  const d = new Date(epochSec * 1000);
  if (range === '1d') {
    return d.toLocaleTimeString('en-IN', {
      timeZone: IST,
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    });
  }
  if (chartDateShowsYear(range)) {
    return d.toLocaleDateString('en-IN', {
      timeZone: IST,
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });
  }
  // 5D spans multiple sessions: label its X axis with dates, not clock times.
  return d.toLocaleDateString('en-IN', {
    timeZone: IST,
    day: '2-digit',
    month: 'short',
  });
}
