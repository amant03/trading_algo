export interface DataHealthFile {
  file: string;
  present: boolean;
  bytes: number;
  records: number | null;
  errors: number;
  warnings: number;
}

export type DataHealthDimension =
  | 'accuracy'
  | 'consistency'
  | 'validity'
  | 'completeness'
  | 'freshness'
  | 'provenance'
  | 'uniqueness';

export interface DataHealthIssue {
  check: string;
  dimension: DataHealthDimension;
  severity: 'error' | 'warning';
  symbol?: string;
  field: string;
  message: string;
  observed?: string | number | null;
  expected?: string | number | null;
  source?: string;
}

export interface DataHealthCheck {
  id: string;
  dimension: DataHealthDimension;
  label: string;
  description: string;
  method: string;
  authority: string;
  status: 'pass' | 'warn' | 'fail' | 'skip';
  evaluated: number;
  passed: number;
  failed: number;
  warnings: number;
  errors: number;
  examples: DataHealthIssue[];
  durationMs: number;
  note?: string;
}

export interface DataHealthDimensionSummary {
  checks: number;
  passed: number;
  warnings: number;
  errors: number;
  score: number;
}

export interface DataHealthArtifactProvenance {
  file: string;
  label: string;
  generatedAt: string | null;
  source: string;
  method: string;
  records: number | null;
  ageHours: number | null;
  status: 'ok' | 'stale' | 'missing';
}

export interface DataHealth {
  generatedAt: string;
  summary: {
    files: number;
    present: number;
    errors: number;
    warnings: number;
    score?: number;
    quotes: { sampled: number; passed: number; failed: number };
    checks?: { total: number; passed: number; warnings: number; failed: number; skipped: number };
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
  checks?: DataHealthCheck[];
  dimensions?: Partial<Record<DataHealthDimension, DataHealthDimensionSummary>>;
  issues?: DataHealthIssue[];
  provenance?: {
    artifacts: DataHealthArtifactProvenance[];
    coverage: { label: string; present: number; total: number; note: string }[];
  };
  standards?: string[];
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

export const DIMENSION_LABELS: Record<DataHealthDimension, string> = {
  accuracy: 'Accuracy',
  consistency: 'Consistency',
  validity: 'Validity',
  completeness: 'Completeness',
  freshness: 'Freshness',
  provenance: 'Provenance',
  uniqueness: 'Uniqueness',
};

export const DIMENSION_NOTES: Record<DataHealthDimension, string> = {
  accuracy: 'Values recomputed from their own inputs and arithmetic identities.',
  consistency: 'The same fact agrees across artifacts and independent providers.',
  validity: 'Ranges, enums, URLs, dates and numerical sanity.',
  completeness: 'Required fields and symbol coverage.',
  freshness: 'Artifact age against the refresh schedule.',
  provenance: 'Every shown fact can be traced to a filing or source link.',
  uniqueness: 'No duplicate symbols, ISINs, headlines or counterparties.',
};
