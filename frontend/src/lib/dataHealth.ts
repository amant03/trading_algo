export interface DataHealthFile {
  file: string;
  present: boolean;
  bytes: number;
  records: number | null;
  errors: number;
  warnings: number;
}

export interface DataHealth {
  generatedAt: string;
  summary: {
    files: number;
    present: number;
    errors: number;
    warnings: number;
    quotes: { sampled: number; passed: number; failed: number };
  };
  coverage: {
    instruments: number;
    analysis: number;
    universe: number;
    signalSymbols: number;
    newsSymbols: number;
  };
  files: DataHealthFile[];
  freshness: {
    key: string;
    label: string;
    asOf: string | number | null;
    ageSeconds: number | null;
    maxAgeSeconds?: number;
    source: string;
  }[];
  quotes: {
    sampled: number;
    passed: number;
    failed: number;
    examples: { symbol: string; issue: string }[];
  };
  latencyEndpoints: { label: string; url: string }[];
  note: string;
}

const URLS = [
  '/data-health.json',
  'https://cdn.jsdelivr.net/gh/amant03/trading_algo@automation-data/frontend/public/data-health.json',
  'https://raw.githubusercontent.com/amant03/trading_algo/automation-data/frontend/public/data-health.json',
];

export function pickDataHealth(files: Array<DataHealth | null | undefined>): DataHealth | null {
  let best: DataHealth | null = null;
  let bestAt = '';
  for (const file of files) {
    if (!file || typeof file.summary?.files !== 'number') continue;
    if (!best || (file.generatedAt ?? '') > bestAt) {
      best = file;
      bestAt = file.generatedAt ?? '';
    }
  }
  return best;
}

async function readHealth(url: string): Promise<DataHealth | null> {
  try {
    const res = await fetch(url, { cache: 'no-store', signal: AbortSignal.timeout(10_000) });
    if (!res.ok) return null;
    const type = res.headers.get('content-type') ?? '';
    if (type.includes('text/html')) return null;
    return (await res.json()) as DataHealth;
  } catch {
    return null;
  }
}

let cached: Promise<DataHealth | null> | null = null;

export function loadDataHealth(): Promise<DataHealth | null> {
  if (!cached) cached = Promise.all(URLS.map((url) => readHealth(url))).then((files) => pickDataHealth(files));
  return cached;
}

export function ageText(seconds: number | null): string {
  if (seconds == null) return '—';
  if (seconds < 60) return `${Math.max(0, Math.round(seconds))}s ago`;
  if (seconds < 3600) return `${Math.round(seconds / 60)}m ago`;
  if (seconds < 86_400) return `${(seconds / 3600).toFixed(1)}h ago`;
  return `${(seconds / 86_400).toFixed(1)}d ago`;
}

export function ageTone(seconds: number | null): 'good' | 'watch' | 'bad' {
  if (seconds == null) return 'watch';
  if (seconds <= 900) return 'good';
  if (seconds <= 7200) return 'watch';
  return 'bad';
}
