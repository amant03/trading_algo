import { fetchWithTimeout } from '../api';

export type ImpactLabel = 'positive' | 'negative' | 'neutral';

export interface LongTermHeadline {
  title: string;
  source: string;
  url: string;
  publishedAt: string;
  impact: ImpactLabel;
}

export interface LongTermTheme {
  id: string;
  name: string;
  description: string;
  score: number;
  impact: ImpactLabel;
  headlineCount: number;
  positiveCount: number;
  negativeCount: number;
  globalHeadlines: LongTermHeadline[];
  indiaHeadlines: LongTermHeadline[];
}

export interface LongTermThemeImpact {
  id: string;
  name: string;
  impact: ImpactLabel;
  score: number;
  reason: string;
}

export interface LongTermShiftStock {
  symbol: string;
  name: string;
  sector: string;
  sectorSlug: string;
  marketCap: number | null;
  longTermShiftScore: number;
  earningPotential: number;
  earningsRead: string;
  sectorCycleScore: number;
  newsImpactScore: number;
  managementScore: number | null;
  managementGrade: string | null;
  managementPenalty: number;
  managementIssues: string[];
  ratings: { quality: number; growth: number; valuation: number; overall: number };
  reasons: string[];
  risks: string[];
}

export interface LongTermShiftSector {
  slug: string;
  name: string;
  score: number;
  cycle: 'leading' | 'improving' | 'weakening' | 'lagging';
  cycleLabel: string;
  cycleScore: number;
  cycleRead: string;
  rsScore: number;
  momentumScore: number;
  rotationScore: number;
  monthReturn: number | null;
  threeMonthReturn: number | null;
  yearReturn: number | null;
  breadth: number | null;
  newsImpactScore: number;
  earningsPotential: number;
  themes: LongTermThemeImpact[];
  stocks: LongTermShiftStock[];
}

export interface LongTermShiftsArtifact {
  generatedAt: string;
  schemaVersion: number;
  method: string;
  inputs: Record<string, string | null>;
  market: {
    short: string | null;
    long: string | null;
    uncertaintyScore: number | null;
    uncertaintyLabel: string | null;
    forecasts: { institution: string; metric: string; value: number | null; year: string; note: string }[];
  };
  themes: LongTermTheme[];
  sectors: LongTermShiftSector[];
  headlineCounts: { global: number; india: number };
  counts: { themes: number; sectors: number; stocks: number };
}

const URLS = [
  '/data/long-term-shifts.json',
  '/long-term-shifts.json',
  'https://raw.githubusercontent.com/amant03/trading_algo/automation-data/frontend/public/long-term-shifts.json',
];

async function readArtifact(url: string): Promise<LongTermShiftsArtifact | null> {
  try {
    const res = await fetchWithTimeout(url, { cache: 'no-store' }, url.startsWith('/') ? 8000 : 12000);
    if (!res.ok) return null;
    const type = res.headers.get('content-type') ?? '';
    if (type.includes('text/html')) return null;
    const data = (await res.json()) as LongTermShiftsArtifact;
    if (!Array.isArray(data?.themes) || !Array.isArray(data?.sectors)) return null;
    return data;
  } catch {
    return null;
  }
}

let cached: Promise<LongTermShiftsArtifact | null> | null = null;

export function loadLongTermShifts(): Promise<LongTermShiftsArtifact | null> {
  if (!cached) {
    cached = Promise.all(URLS.map((url) => readArtifact(url))).then((files) => {
      let best: LongTermShiftsArtifact | null = null;
      for (const file of files) {
        if (!file) continue;
        if (!best || (file.generatedAt ?? '') > (best.generatedAt ?? '')) best = file;
      }
      return best;
    });
  }
  return cached;
}
