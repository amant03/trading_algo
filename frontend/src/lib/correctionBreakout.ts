import { fetchWithTimeout } from '../api';

export type CorrectionStage = 'breakout' | 'near_breakout' | 'basing';

export interface CorrectionScoreParts {
  price: number;
  time: number;
  base: number;
  momentum: number;
  proximity: number;
}

export interface CorrectionRow {
  symbol: string;
  name: string;
  sector: string;
  exchange: string;
  marketCap: number | null;
  cap: string;
  qualifies: boolean;
  confidence: number;
  stage: CorrectionStage;
  price: number;
  peak: number;
  peakDate: string;
  drawdownPct: number;
  correctionWeeks: number;
  baseWeeks: number;
  baseRangePct: number;
  baseLow?: number;
  baseHigh?: number;
  breakoutLevel: number;
  breakoutDistancePct: number;
  offLowPct: number;
  volumeRatio: number;
  lastVolRatio?: number;
  rsi14: number;
  rsiChange5d: number;
  macdHist: number;
  aboveSma20: boolean;
  aboveSma50: boolean;
  aboveSma200: boolean;
  atrPct: number;
  scores: CorrectionScoreParts;
  reasons: string[];
  risks: string[];
  overallScore: number | null;
  shortTermScore: number | null;
  longTermScore: number | null;
  overallLabel: string | null;
  technicalScore: number | null;
  technicalRating: string | null;
  analystRating: string | null;
  analystScore: number | null;
}

export interface CorrectionBreakoutArtifact {
  generatedAt: string;
  schemaVersion: number;
  method: string;
  universeScanned: number;
  withHistory: number;
  count: number;
  summary: {
    breakout: number;
    nearBreakout: number;
    basing: number;
    medianConfidence: number;
  };
  rows: CorrectionRow[];
}

const URLS = [
  '/data/correction-breakout.json',
  '/correction-breakout.json',
  'https://raw.githubusercontent.com/amant03/trading_algo/automation-data/frontend/public/correction-breakout.json',
];

async function readArtifact(url: string): Promise<CorrectionBreakoutArtifact | null> {
  try {
    const res = await fetchWithTimeout(url, { cache: 'no-store' }, url.startsWith('/') ? 8000 : 12000);
    if (!res.ok) return null;
    const type = res.headers.get('content-type') ?? '';
    if (type.includes('text/html')) return null;
    const data = (await res.json()) as CorrectionBreakoutArtifact;
    if (!Array.isArray(data?.rows)) return null;
    return data;
  } catch {
    return null;
  }
}

let cached: Promise<CorrectionBreakoutArtifact | null> | null = null;

export function loadCorrectionBreakout(): Promise<CorrectionBreakoutArtifact | null> {
  if (!cached) {
    cached = Promise.all(URLS.map((url) => readArtifact(url))).then((files) => {
      let best: CorrectionBreakoutArtifact | null = null;
      for (const file of files) {
        if (!file) continue;
        if (!best || (file.generatedAt ?? '') > (best.generatedAt ?? '')) best = file;
      }
      return best;
    });
  }
  return cached;
}
