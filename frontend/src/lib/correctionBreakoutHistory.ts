import { fetchWithTimeout } from '../api';
import type { CorrectionRow } from './correctionBreakout';

export type PredictionOutcomeStatus = 'pending' | 'breakout' | 'no_breakout' | 'failed';

export interface PredictionNewsItem {
  title: string;
  url: string;
  source: string;
  publishedAt: string;
}

export interface PredictionOutcome {
  status: PredictionOutcomeStatus;
  evaluatedAt: string;
  horizonSessions: number;
  sessionsTracked: number;
  entryPrice: number;
  lastClose: number | null;
  lastDate: string | null;
  returnPct: number | null;
  maxHighPct: number | null;
  maxDrawdownPct: number | null;
  maxVolumeRatio: number | null;
  avgVolumeRatio: number | null;
  breakoutDate: string | null;
  breakoutClose: number | null;
  breakoutVolumeRatio: number | null;
  breakoutGapPct: number | null;
  daysToBreakout: number | null;
  levelBrokenDate: string | null;
  levelBrokenVolumeRatio: number | null;
  heldAboveLevel: boolean | null;
  resolvedDate: string | null;
  verdict: string;
  why: string[];
  rsiAtPrediction: number;
  rsiAtResolution: number | null;
  macdAtPrediction: number;
  macdAtResolution: number | null;
  indexSymbol: string | null;
  marketReturnPct: number | null;
  news: PredictionNewsItem[];
}

export interface PredictionSnapshot extends CorrectionRow {
  id: string;
  predictedDate: string;
  predictedAt: string;
  source: 'live' | 'backfill';
  firstSeenDate: string;
  lastSeenDate: string;
  seenCount: number;
}

export interface BreakoutPrediction extends PredictionSnapshot {
  outcome: PredictionOutcome;
}

export interface HistoryStats {
  total: number;
  pending: number;
  resolved: number;
  breakouts: number;
  noBreakout: number;
  failed: number;
  hitRatePct: number | null;
  avgReturnPct: number | null;
  medianReturnPct: number | null;
  avgDaysToBreakout: number | null;
  preBreakout: {
    total: number;
    resolved: number;
    breakouts: number;
    hitRatePct: number | null;
  };
  alreadyBreakout: {
    total: number;
    tracked: number;
    heldAbovePct: number | null;
  };
  lastPredictionDate: string | null;
}

export interface CorrectionBreakoutHistory {
  generatedAt: string;
  schemaVersion: number;
  method: string;
  horizonSessions: number;
  retentionDays: number;
  stats: HistoryStats;
  predictions: BreakoutPrediction[];
}

const URLS = [
  '/data/correction-breakout-history.json',
  '/correction-breakout-history.json',
  'https://raw.githubusercontent.com/amant03/trading_algo/automation-data/frontend/public/correction-breakout-history.json',
];

async function readHistory(url: string): Promise<CorrectionBreakoutHistory | null> {
  try {
    const res = await fetchWithTimeout(url, { cache: 'no-store' }, url.startsWith('/') ? 10_000 : 15_000);
    if (!res.ok) return null;
    const type = res.headers.get('content-type') ?? '';
    if (type.includes('text/html')) return null;
    const data = (await res.json()) as CorrectionBreakoutHistory;
    if (!Array.isArray(data?.predictions)) return null;
    return data;
  } catch {
    return null;
  }
}

let cached: Promise<CorrectionBreakoutHistory | null> | null = null;

export function loadCorrectionBreakoutHistory(): Promise<CorrectionBreakoutHistory | null> {
  if (!cached) {
    cached = (async () => {
      for (const url of URLS) {
        const data = await readHistory(url);
        if (data) return data;
      }
      return null;
    })();
  }
  return cached;
}
