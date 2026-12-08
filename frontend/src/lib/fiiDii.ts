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

function cashDate(file: FiiDiiFile): string {
  for (let i = file.days.length - 1; i >= 0; i -= 1) {
    const day = file.days[i];
    if (typeof day.fiiCash === 'number' || typeof day.diiCash === 'number') return day.date;
  }
  return file.days[file.days.length - 1]?.date ?? '';
}

/** Prefer the snapshot whose cash session is newest, then the one fetched latest. */
export function pickFiiDii(files: Array<FiiDiiFile | null | undefined>): FiiDiiFile | null {
  let best: FiiDiiFile | null = null;
  let bestKey = '';
  for (const file of files) {
    if (!file || !Array.isArray(file.days) || file.days.length === 0) continue;
    const key = `${cashDate(file)}|${file.generatedAt ?? ''}`;
    if (!best || key > bestKey) {
      best = file;
      bestKey = key;
    }
  }
  return best;
}

async function readFiiDii(url: string): Promise<FiiDiiFile | null> {
  try {
    const res = await fetch(url, { cache: 'no-store', signal: AbortSignal.timeout(10_000) });
    if (!res.ok) return null;
    const type = res.headers.get('content-type') ?? '';
    if (type.includes('text/html')) return null;
    const data = (await res.json()) as FiiDiiFile;
    return data && Array.isArray(data.days) && data.days.length ? data : null;
  } catch {
    return null;
  }
}

/** Load the daily FII/DII artifact once per session, keeping the freshest mirror. */
export function loadFiiDii(): Promise<FiiDiiFile | null> {
  if (!artifact) {
    artifact = Promise.all(URLS.map((url) => readFiiDii(url))).then((files) => pickFiiDii(files));
  }
  return artifact;
}

/** Latest session that actually has FII or DII cash. A later FPI-only row is not this. */
export function latestCashDay(days: FlowDay[]): FlowDay | null {
  for (let i = days.length - 1; i >= 0; i -= 1) {
    const day = days[i];
    if (typeof day.fiiCash === 'number' || typeof day.diiCash === 'number') return day;
  }
  return days.length ? days[days.length - 1] : null;
}

/** Latest session with an NSDL FPI equity print. May be a day ahead of provisional cash. */
export function latestFpiDay(days: FlowDay[]): FlowDay | null {
  for (let i = days.length - 1; i >= 0; i -= 1) {
    const day = days[i];
    if (typeof day.fpiEquityNet === 'number') return day;
  }
  return null;
}

export function cashDays(days: FlowDay[]): FlowDay[] {
  return days.filter((day) => typeof day.fiiCash === 'number' || typeof day.diiCash === 'number');
}

/** Calendar date in India, YYYY-MM-DD. */
export function todayIst(now = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(now);
}

/** Fetch time for the stamp next to the session date. */
export function formatIst(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleString('en-IN', {
    timeZone: 'Asia/Kolkata',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  });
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
  fpi: FlowDay | null;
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
  const days = cashDays(file.days);
  const latest = latestCashDay(file.days);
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
    fpi: latestFpiDay(file.days),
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
