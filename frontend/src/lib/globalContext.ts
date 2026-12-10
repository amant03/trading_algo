export interface UncertaintyComponent {
  key: string;
  label: string;
  value: number;
  unit: string;
  percentile: number;
  asOf: string;
  source: string;
}

export interface GlobalForecast {
  institution: string;
  metric: string;
  value: number;
  year: string;
  asOf: string;
  url: string;
  note: string;
}

export interface GlobalHeadline {
  title: string;
  source: string;
  url: string;
  publishedAt: string;
  horizon: 'short' | 'long' | 'both';
  institutions: string[];
}

export interface GlobalContext {
  generatedAt: string;
  uncertainty: {
    score: number;
    label: string;
    asOf: string;
    note: string;
    components: UncertaintyComponent[];
  };
  market: {
    short: string;
    long: string;
    nifty: { weekPct: number | null; monthPct: number | null; yearPct: number | null; above50: boolean; above200: boolean };
  };
  forecasts: GlobalForecast[];
  headlines: GlobalHeadline[];
  sources: { uncertainty: string; forecasts: string[]; headlines: string };
  note: string;
}

const URLS = [
  '/global-context.json',
  'https://cdn.jsdelivr.net/gh/amant03/trading_algo@automation-data/frontend/public/global-context.json',
  'https://raw.githubusercontent.com/amant03/trading_algo/automation-data/frontend/public/global-context.json',
];

export function pickGlobalContext(
  files: Array<GlobalContext | null | undefined>,
): GlobalContext | null {
  let best: GlobalContext | null = null;
  let bestAt = '';
  for (const file of files) {
    if (!file || typeof file.uncertainty?.score !== 'number') continue;
    const at = file.generatedAt ?? '';
    if (!best || at > bestAt) {
      best = file;
      bestAt = at;
    }
  }
  return best;
}

async function readContext(url: string): Promise<GlobalContext | null> {
  try {
    const res = await fetch(url, { cache: 'no-store', signal: AbortSignal.timeout(10_000) });
    if (!res.ok) return null;
    const type = res.headers.get('content-type') ?? '';
    if (type.includes('text/html')) return null;
    return (await res.json()) as GlobalContext;
  } catch {
    return null;
  }
}

let cached: Promise<GlobalContext | null> | null = null;

export function loadGlobalContext(): Promise<GlobalContext | null> {
  if (!cached) {
    cached = Promise.all(URLS.map((url) => readContext(url))).then((files) => pickGlobalContext(files));
  }
  return cached;
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export function headlineDate(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return `${String(date.getDate()).padStart(2, '0')} ${MONTHS[date.getMonth()]} ${date.getFullYear()}`;
}

export function meterTone(score: number): string {
  if (score <= 45) return 'calm';
  if (score <= 65) return 'watch';
  if (score <= 80) return 'high';
  return 'extreme';
}
