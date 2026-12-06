export interface FlowDay {
  date: string;
  fDate: string;
  fiiCash: number | null;
  diiCash: number | null;
  fiiIdxFut: number | null;
  fiiIdxOpt: number | null;
  fiiStkFut: number | null;
  fiiStkOpt: number | null;
  fpiEquityBuy: number | null;
  fpiEquitySell: number | null;
  fpiEquityNet: number | null;
  fpiEquityNetUsd: number | null;
}

export interface FiiDiiFile {
  generatedAt: string;
  sources: { nsdl: string; moneycontrol: string };
  currency: string;
  days: FlowDay[];
}

const URLS = [
  'https://cdn.jsdelivr.net/gh/amant03/trading_algo@automation-data/frontend/public/fii-dii.json',
  'https://raw.githubusercontent.com/amant03/trading_algo/automation-data/frontend/public/fii-dii.json',
  '/fii-dii.json',
];

let artifact: Promise<FiiDiiFile | null> | null = null;

/** Load the daily FII/DII artifact once per session. */
export function loadFiiDii(): Promise<FiiDiiFile | null> {
  if (!artifact) {
    artifact = (async () => {
      for (const url of URLS) {
        try {
          const res = await fetch(url, { cache: 'no-store', signal: AbortSignal.timeout(10_000) });
          if (!res.ok) continue;
          const type = res.headers.get('content-type') ?? '';
          if (type.includes('text/html')) continue;
          const data = (await res.json()) as FiiDiiFile;
          if (data && Array.isArray(data.days) && data.days.length) return data;
        } catch {
          // Mirror unreachable — try the next one.
        }
      }
      return null;
    })();
  }
  return artifact;
}

/** Sum of non-null values over the last `count` sessions. */
export function sumLast(days: FlowDay[], key: keyof FlowDay, count: number): number | null {
  const slice = days.slice(-Math.max(1, count));
  let total = 0;
  let seen = false;
  for (const day of slice) {
    const value = day[key];
    if (typeof value === 'number' && Number.isFinite(value)) {
      total += value;
      seen = true;
    }
  }
  return seen ? total : null;
}

export interface FlowStreak {
  direction: 'buy' | 'sell' | 'flat';
  days: number;
}

/** Consecutive sessions in which the flow kept the same sign (latest first). */
export function currentStreak(days: FlowDay[], key: keyof FlowDay): FlowStreak {
  let direction: FlowStreak['direction'] = 'flat';
  let count = 0;
  for (let i = days.length - 1; i >= 0; i -= 1) {
    const value = days[i][key];
    if (typeof value !== 'number' || !Number.isFinite(value) || value === 0) break;
    const sign: FlowStreak['direction'] = value > 0 ? 'buy' : 'sell';
    if (direction === 'flat') direction = sign;
    if (sign !== direction) break;
    count += 1;
  }
  return { direction, days: count };
}

/** FII index + stock futures and options, net. */
export function fnoNet(day: FlowDay): number | null {
  const parts = [day.fiiIdxFut, day.fiiIdxOpt, day.fiiStkFut, day.fiiStkOpt].filter(
    (value): value is number => typeof value === 'number' && Number.isFinite(value),
  );
  return parts.length ? parts.reduce((sum, value) => sum + value, 0) : null;
}

export interface FlowSummary {
  latest: FlowDay | null;
  previous: FlowDay | null;
  fii5d: number | null;
  dii5d: number | null;
  fii20d: number | null;
  dii20d: number | null;
  fiiStreak: FlowStreak;
  diiStreak: FlowStreak;
  fno: number | null;
  divergenceDays: number;
  sessions: number;
}

export function summarizeFlows(file: FiiDiiFile): FlowSummary {
  const days = file.days;
  const latest = days.length ? days[days.length - 1] : null;
  const previous = days.length > 1 ? days[days.length - 2] : null;
  const last20 = days.slice(-20);
  let divergenceDays = 0;
  for (const day of last20) {
    if (typeof day.fiiCash !== 'number' || typeof day.diiCash !== 'number') continue;
    if (day.fiiCash * day.diiCash < 0) divergenceDays += 1;
  }
  return {
    latest,
    previous,
    fii5d: sumLast(days, 'fiiCash', 5),
    dii5d: sumLast(days, 'diiCash', 5),
    fii20d: sumLast(days, 'fiiCash', 20),
    dii20d: sumLast(days, 'diiCash', 20),
    fiiStreak: currentStreak(days, 'fiiCash'),
    diiStreak: currentStreak(days, 'diiCash'),
    fno: latest ? fnoNet(latest) : null,
    divergenceDays,
    sessions: days.length,
  };
}

/** Bars are scaled against the largest absolute value in the window. */
export function flowScale(days: FlowDay[]): number {
  let max = 1;
  for (const day of days) {
    for (const value of [day.fiiCash, day.diiCash]) {
      if (typeof value === 'number' && Number.isFinite(value)) max = Math.max(max, Math.abs(value));
    }
  }
  return max;
}
