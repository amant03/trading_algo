/**
 * Time & price correction breakout screener.
 *
 * Finds stocks that already corrected in price (a meaningful drawdown from
 * their prior peak), have spent enough time basing (the correction has aged),
 * are tightening into a base, and whose momentum is turning up near the
 * breakout level. Ranks the shortlist by a transparent rule-based confidence
 * score (0-100) — a model check, not a forecast or recommendation.
 *
 * Daily bars come from Yahoo Finance (NSE .NS, BSE .BO fallback). Latest
 * technical/analyst/overall scores are joined from the published artifacts
 * (tech-screen.json, analysis.json, sector-analysis.json, news.json).
 *
 * Writes: frontend/public/correction-breakout.json
 *         frontend/public/correction-breakout-history.json (stored predictions + outcomes)
 * Run: npx tsx scripts/ci/correction-screener.ts
 */
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { atr, macd, rsi, sma } from '../../frontend/src/indicators.ts';
import { buildOverallRanking } from '../../frontend/src/lib/overallRanking.ts';
import { analystRating, technicalRatingFromRow } from '../../frontend/src/lib/ratings.ts';
import type { TechRow } from '../../frontend/src/lib/lenses.ts';
import type { SectorAnalysis } from '../../frontend/src/lib/sectorAnalysis.ts';
import type { NewsArticle, StockAnalysis } from '../../frontend/src/types.ts';

const PUBLIC = process.env.CORRECTION_IN_DIR || join(process.cwd(), 'frontend', 'public');
const OUT = process.env.CORRECTION_OUT || join(PUBLIC, 'correction-breakout.json');
const HISTORY_OUT = process.env.CORRECTION_HISTORY_OUT || join(PUBLIC, 'correction-breakout-history.json');
const HISTORY_IN = process.env.CORRECTION_HISTORY_IN || HISTORY_OUT;
const LIMIT = Number(process.env.CORRECTION_UNIVERSE_LIMIT ?? 900);
const CONCURRENCY = Number(process.env.CORRECTION_CONCURRENCY ?? 8);
const MIN_CONFIDENCE = Number(process.env.CORRECTION_MIN_CONFIDENCE ?? 55);
const HORIZON = Number(process.env.CORRECTION_HORIZON ?? 20);
const BACKFILL_SESSIONS = Number(process.env.CORRECTION_BACKFILL_SESSIONS ?? 20);
const RETENTION_DAYS = Number(process.env.CORRECTION_RETENTION_DAYS ?? 120);
const MAX_PREDICTIONS = Number(process.env.CORRECTION_MAX_PREDICTIONS ?? 8000);
const INDEX_TICKER = '^NSEI';
const HOSTS = ['https://query1.finance.yahoo.com', 'https://query2.finance.yahoo.com'];
const UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126 Safari/537.36';

export interface Bar {
  t: number;
  o: number;
  h: number;
  l: number;
  c: number;
  v: number;
}

export type CorrectionStage = 'breakout' | 'near_breakout' | 'basing';

export interface CorrectionSignal {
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
  baseLow: number;
  baseHigh: number;
  breakoutLevel: number;
  breakoutDistancePct: number;
  offLowPct: number;
  volumeRatio: number;
  lastVolRatio: number;
  rsi14: number;
  rsiChange5d: number;
  macdHist: number;
  aboveSma20: boolean;
  aboveSma50: boolean;
  aboveSma200: boolean;
  atrPct: number;
  scores: {
    price: number;
    time: number;
    base: number;
    momentum: number;
    proximity: number;
  };
  reasons: string[];
  risks: string[];
}

const clamp = (n: number, lo: number, hi: number): number => Math.max(lo, Math.min(hi, n));
const round = (n: number, digits = 1): number => Math.round(n * 10 ** digits) / 10 ** digits;
const avg = (values: number[]): number => (values.length ? values.reduce((a, b) => a + b, 0) / values.length : 0);

function isoDay(epochSec: number): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date(epochSec * 1000));
}

function seriesAt(series: (number | null)[], index: number): number | null {
  const v = series[index];
  return v != null && Number.isFinite(v) ? v : null;
}

/**
 * Pure signal from daily bars (oldest first). Exported for tests and audit.
 */
export function computeCorrectionSignal(bars: Bar[]): CorrectionSignal | null {
  if (bars.length < 120) return null;
  const n = bars.length;
  const closes = bars.map((b) => b.c);
  const price = closes[n - 1];
  if (!(price > 0)) return null;

  // Prior peak: highest high in the last 2 years, ignoring the most recent
  // two weeks (a new high this week means there is no completed correction).
  const peakEnd = n - 10;
  const peakStart = Math.max(0, n - 504);
  if (peakEnd <= peakStart) return null;
  let peakIdx = peakStart;
  let peak = bars[peakStart].h;
  for (let i = peakStart + 1; i <= peakEnd; i += 1) {
    if (bars[i].h > peak) {
      peak = bars[i].h;
      peakIdx = i;
    }
  }
  if (!(peak > 0)) return null;
  const drawdownPct = ((peak - price) / peak) * 100;
  if (drawdownPct < 8 || drawdownPct > 60) return null;

  const correctionBars = n - 1 - peakIdx;
  const correctionWeeks = correctionBars / 5;
  if (correctionWeeks < 6) return null;

  // Low after the peak and recovery off it.
  let lowAfter = bars[peakIdx].l;
  let lowIdx = peakIdx;
  for (let i = peakIdx + 1; i < n; i += 1) {
    if (bars[i].l < lowAfter) {
      lowAfter = bars[i].l;
      lowIdx = i;
    }
  }
  if (!(lowAfter > 0)) return null;
  const offLowPct = ((price - lowAfter) / lowAfter) * 100;
  if (offLowPct < 4) return null;

  const sma20 = sma(closes, 20);
  const sma50 = sma(closes, 50);
  const sma200 = sma(closes, 200);
  const rsi14 = rsi(closes, 14);
  const macdR = macd(closes, 12, 26, 9);
  const atrSeries = atr(bars, 14);
  const rLast = seriesAt(rsi14, n - 1);
  const rPrev5 = seriesAt(rsi14, n - 6);
  const s20 = seriesAt(sma20, n - 1);
  const s20Prev = seriesAt(sma20, n - 6);
  const s50 = seriesAt(sma50, n - 1);
  const s200 = seriesAt(sma200, n - 1);
  const histLast = seriesAt(macdR.hist, n - 1);
  const histPrev = seriesAt(macdR.hist, n - 4);
  const atrLast = seriesAt(atrSeries, n - 1);
  if (rLast == null || s20 == null || s50 == null) return null;

  // Base window: the last 20-45 sessions, starting after the correction low
  // (at least the last 20 sessions).
  const baseLook = Math.min(45, Math.max(20, n - lowIdx));
  const baseBars = bars.slice(n - baseLook);
  const baseHigh = Math.max(...baseBars.map((b) => b.h));
  const baseLow = Math.min(...baseBars.map((b) => b.l));
  if (!(baseLow > 0)) return null;
  const baseRangePct = ((baseHigh - baseLow) / baseLow) * 100;
  const baseWeeks = baseBars.length / 5;

  // Breakout level: prior 20-bar resistance (excludes today's bar, so a
  // breakout day reads as just through the level rather than chasing itself).
  const prior = bars.slice(Math.max(0, n - 21), n - 1);
  const breakoutLevel = Math.max(...prior.map((b) => b.h));
  if (!(breakoutLevel > 0)) return null;
  const breakoutDistancePct = ((breakoutLevel - price) / breakoutLevel) * 100;

  // Volume expansion / accumulation.
  const vol5 = avg(bars.slice(-5).map((b) => b.v).filter((v) => v > 0));
  const vol20 = avg(bars.slice(-20).map((b) => b.v).filter((v) => v > 0));
  const volumeRatio = vol20 > 0 ? vol5 / vol20 : 1;
  const lastVol = bars[n - 1].v;
  const lastVolRatio = vol20 > 0 ? lastVol / vol20 : 1;

  const aboveSma20 = price >= s20;
  const aboveSma50 = price >= s50;
  const aboveSma200 = s200 != null ? price >= s200 : false;
  const atrPct = atrLast != null ? (atrLast / price) * 100 : 0;

  // Scores (0-100 each) -----------------------------------------------------
  // Price correction: healthiest basing comes after a 15-35% correction; a
  // tiny dip is not a cycle and a >50% collapse needs more proof.
  const priceScore = clamp(Math.round(100 - Math.abs(drawdownPct - 25) * 2.4), 20, 100);

  // Time correction: 16-44 weeks of basing is ideal; fresh 6-week dips score
  // lower, multi-year stale bases taper off.
  const timeScore =
    correctionWeeks < 16
      ? clamp(Math.round(((correctionWeeks - 4) / 12) * 100), 0, 100)
      : correctionWeeks <= 44
        ? 100
        : clamp(Math.round(100 - ((correctionWeeks - 44) / 34) * 30), 65, 100);

  // Base tightness.
  const baseScore =
    baseRangePct <= 8
      ? 100
      : baseRangePct <= 12
        ? 88
        : baseRangePct <= 16
          ? 76
          : baseRangePct <= 20
            ? 64
            : baseRangePct <= 25
              ? 52
              : baseRangePct <= 30
                ? 40
                : 24;

  // Momentum turn: RSI building (not overbought), price above the short
  // averages, averages turning up, MACD histogram improving.
  const rsiScore =
    rLast > 72
      ? 30
      : rLast > 65
        ? 65
        : rLast >= 50
          ? 92
          : rLast >= 42
            ? 72
            : rLast >= 35
              ? 45
              : 20;
  const rsiChange5d = rPrev5 != null ? rLast - rPrev5 : 0;
  const rsiSlopeBonus = rsiChange5d > 0 ? 8 : rsiChange5d < -6 ? -8 : 0;
  const trendScore =
    (aboveSma20 ? 30 : price >= s20 * 0.985 ? 16 : 0) +
    (s20 >= s50 ? 25 : s20Prev != null && s20 > s20Prev ? 12 : 0) +
    (s200 != null && price >= s200 ? 20 : s200 != null && price >= s200 * 0.95 ? 8 : 0) +
    (s20Prev != null && s20 > s20Prev ? 25 : 0);
  let macdScore = histLast != null && histLast > 0 ? 70 : histLast != null ? 35 : 40;
  if (histLast != null && histPrev != null) {
    if (histLast > histPrev) macdScore += 15;
    else if (histLast < histPrev) macdScore -= 10;
  }
  // Recent bullish cross: histogram flipped positive in the last 5 bars.
  if (histLast != null && histLast > 0) {
    for (let i = Math.max(1, n - 5); i < n; i += 1) {
      const prev = seriesAt(macdR.hist, i - 1);
      const cur = seriesAt(macdR.hist, i);
      if (prev != null && cur != null && prev <= 0 && cur > 0) {
        macdScore += 12;
        break;
      }
    }
  }
  const rsiTotal = clamp(rsiScore + rsiSlopeBonus, 0, 100);
  const momentumScore = clamp(
    Math.round(0.4 * rsiTotal + 0.35 * clamp(trendScore, 0, 100) + 0.25 * clamp(macdScore, 0, 100)),
    0,
    100,
  );

  // Proximity to the breakout level + volume behaviour.
  const proxScore =
    breakoutDistancePct < -6
      ? 25
      : breakoutDistancePct <= 0
        ? 60
        : breakoutDistancePct <= 2
          ? 100
          : breakoutDistancePct <= 4
            ? 88
            : breakoutDistancePct <= 6
              ? 76
              : breakoutDistancePct <= 8
                ? 62
                : breakoutDistancePct <= 12
                  ? 42
                  : 20;
  const volScore =
    volumeRatio >= 1.5
      ? 100
      : volumeRatio >= 1.15
        ? 85
        : volumeRatio >= 0.95
          ? 68
          : volumeRatio >= 0.75
            ? 55
            : 40;
  const proximityScore = clamp(Math.round(0.7 * proxScore + 0.3 * volScore), 0, 100);

  const confidence = clamp(
    Math.round(
      0.2 * priceScore +
        0.2 * timeScore +
        0.2 * baseScore +
        0.25 * momentumScore +
        0.15 * proximityScore,
    ),
    0,
    100,
  );

  const justBroke = breakoutDistancePct < 0 && breakoutDistancePct >= -6;
  const volumeConfirmed = lastVolRatio >= 1.15 || volumeRatio >= 1.15;
  let stage: CorrectionStage = 'basing';
  if (justBroke && volumeConfirmed && momentumScore >= 52) stage = 'breakout';
  else if (breakoutDistancePct <= 4 && momentumScore >= 52) stage = 'near_breakout';

  const reasons: string[] = [
    `Corrected ${round(drawdownPct)}% from the ${round(peak, 2)} peak ${round(correctionWeeks)} weeks ago`,
    `Base range ${round(baseRangePct)}% over the last ${round(baseWeeks)} weeks`,
    breakoutDistancePct >= 0
      ? `${round(breakoutDistancePct)}% below the ${round(breakoutLevel, 2)} breakout level`
      : `Closed ${round(-breakoutDistancePct)}% above the ${round(breakoutLevel, 2)} breakout level`,
    `RSI ${round(rLast)}${rsiChange5d > 0 ? ' and rising' : ''}; momentum score ${momentumScore}/100`,
    `Volume ${round(volumeRatio, 2)}x the 20-day average`,
  ];
  const risks: string[] = [];
  if (rLast > 72) risks.push(`RSI ${round(rLast)} is overheated — wait for a pullback or confirm with volume`);
  if (breakoutDistancePct < -3 && breakoutDistancePct > -8) risks.push('Still some distance below resistance; a failed push can roll over');
  if (s200 != null && price < s200) risks.push(`Below the 200-DMA (${round(s200, 2)}) — long-term trend still repairing`);
  if (baseRangePct > 25) risks.push('Base is wide; range can still shake out before a real breakout');
  if (volumeRatio < 0.9) risks.push('Volume is quiet — needs expansion on the breakout');
  if (offLowPct > 35) risks.push(`Already ${round(offLowPct)}% off the correction low; chasing risk is higher`);

  const qualifies =
    confidence >= MIN_CONFIDENCE &&
    momentumScore >= 50 &&
    breakoutDistancePct <= 8 &&
    (stage === 'breakout' || stage === 'near_breakout' || (stage === 'basing' && breakoutDistancePct <= 6));

  return {
    qualifies,
    confidence,
    stage,
    price: round(price, 2),
    peak: round(peak, 2),
    peakDate: isoDay(bars[peakIdx].t),
    drawdownPct: round(drawdownPct),
    correctionWeeks: round(correctionWeeks),
    baseWeeks: round(baseWeeks),
    baseRangePct: round(baseRangePct),
    baseLow: round(baseLow, 2),
    baseHigh: round(baseHigh, 2),
    breakoutLevel: round(breakoutLevel, 2),
    breakoutDistancePct: round(breakoutDistancePct),
    offLowPct: round(offLowPct),
    volumeRatio: round(volumeRatio, 2),
    lastVolRatio: round(lastVolRatio, 2),
    rsi14: round(rLast),
    rsiChange5d: round(rsiChange5d),
    macdHist: histLast != null ? round(histLast, 3) : 0,
    aboveSma20,
    aboveSma50,
    aboveSma200,
    atrPct: round(atrPct),
    scores: {
      price: priceScore,
      time: timeScore,
      base: baseScore,
      momentum: momentumScore,
      proximity: proximityScore,
    },
    reasons,
    risks,
  };
}

// ---- Verification history --------------------------------------------------
// Every qualifying setup is stored with the values that produced it, then
// re-checked against later daily bars. A breakout is confirmed when a session
// closes above the stored breakout level with at least 1.15x the prior 20-day
// average volume inside the horizon. A close below the base low invalidates
// the setup. Everything is deterministic and reproducible from the bars.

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

export interface EvaluateOptions {
  horizonSessions?: number;
  now?: string;
  indexBars?: Bar[];
  indexSymbol?: string;
  news?: PredictionNewsItem[];
}

const r1 = (n: number | null | undefined): number | null =>
  n != null && Number.isFinite(n) ? round(n, 1) : null;
const r2 = (n: number | null | undefined): number | null =>
  n != null && Number.isFinite(n) ? round(n, 2) : null;
const pctText = (n: number): string => `${n >= 0 ? '+' : ''}${round(n, 1)}%`;
const changePct = (from: number, to: number): number => (from > 0 ? ((to - from) / from) * 100 : 0);

function findBarIndex(bars: Bar[], date: string): number {
  for (let i = bars.length - 1; i >= 0; i -= 1) {
    const d = isoDay(bars[i].t);
    if (d === date) return i;
    if (d < date) return -1;
  }
  return -1;
}

function findBarOnOrBefore(bars: Bar[], date: string): number {
  for (let i = bars.length - 1; i >= 0; i -= 1) {
    if (isoDay(bars[i].t) <= date) return i;
  }
  return -1;
}

function volumeRatioAt(bars: Bar[], idx: number): number {
  const prior = bars
    .slice(Math.max(0, idx - 20), idx)
    .map((b) => b.v)
    .filter((v) => v > 0);
  if (!prior.length || !(bars[idx]?.v > 0)) return 0;
  const avgVol = prior.reduce((a, b) => a + b, 0) / prior.length;
  return avgVol > 0 ? bars[idx].v / avgVol : 0;
}

function indicatorAt(bars: Bar[], idx: number): { rsi: number | null; macdHist: number | null } {
  if (idx < 0 || idx >= bars.length) return { rsi: null, macdHist: null };
  const closes = bars.slice(0, idx + 1).map((b) => b.c);
  const r = seriesAt(rsi(closes, 14), closes.length - 1);
  const m = seriesAt(macd(closes, 12, 26, 9).hist, closes.length - 1);
  return { rsi: r, macdHist: m };
}

export function evaluatePrediction(
  pred: PredictionSnapshot,
  bars: Bar[],
  options: EvaluateOptions = {},
): PredictionOutcome {
  const horizon = Math.max(1, Math.round(options.horizonSessions ?? 20));
  const now = options.now ?? new Date().toISOString();
  const predIdx = findBarIndex(bars, pred.predictedDate);
  const baseOutcome: PredictionOutcome = {
    status: 'pending',
    evaluatedAt: now,
    horizonSessions: horizon,
    sessionsTracked: 0,
    entryPrice: pred.price,
    lastClose: null,
    lastDate: null,
    returnPct: null,
    maxHighPct: null,
    maxDrawdownPct: null,
    maxVolumeRatio: null,
    avgVolumeRatio: null,
    breakoutDate: null,
    breakoutClose: null,
    breakoutVolumeRatio: null,
    breakoutGapPct: null,
    daysToBreakout: null,
    levelBrokenDate: null,
    levelBrokenVolumeRatio: null,
    heldAboveLevel: null,
    resolvedDate: null,
    verdict: 'Waiting for enough daily bars to evaluate this prediction.',
    why: ['No matching daily bar found for the prediction date yet.'],
    rsiAtPrediction: pred.rsi14,
    rsiAtResolution: null,
    macdAtPrediction: pred.macdHist,
    macdAtResolution: null,
    indexSymbol: options.indexSymbol ?? null,
    marketReturnPct: null,
    news: [],
  };
  if (predIdx < 0) return baseOutcome;

  const entryBar = bars[predIdx];
  const entry = entryBar.c > 0 ? entryBar.c : pred.price;
  // Corporate actions can rescale the adjusted series after the prediction was
  // stored. Scale stored levels onto today's series using the entry bar ratio.
  const scale = pred.price > 0 && entry > 0 ? entry / pred.price : 1;
  const level = pred.breakoutLevel * scale;
  const storedBaseLow =
    typeof pred.baseLow === 'number' && pred.baseLow > 0
      ? pred.baseLow
      : pred.breakoutLevel / (1 + Math.max(0, pred.baseRangePct) / 100);
  const baseLow = storedBaseLow * scale;

  const future = bars.slice(predIdx + 1, predIdx + 1 + horizon);
  let status: PredictionOutcomeStatus = 'pending';
  let breakoutIdx = -1;
  let resolvedIdx = -1;
  let lastIdx = predIdx;
  let breakoutDate: string | null = null;
  let breakoutClose: number | null = null;
  let breakoutVolumeRatio: number | null = null;
  let breakoutGapPct: number | null = null;
  let daysToBreakout: number | null = null;
  let levelBrokenDate: string | null = null;
  let levelBrokenVolumeRatio: number | null = null;
  let resolvedDate: string | null = null;
  let maxHigh = entryBar.h;
  let minLow = entryBar.l;
  let maxVolumeRatio = 0;
  let volumeRatioSum = 0;
  let volumeRatioCount = 0;

  if (pred.stage === 'breakout') {
    status = 'breakout';
    breakoutIdx = predIdx;
    resolvedIdx = predIdx;
    lastIdx = predIdx;
    breakoutDate = pred.predictedDate;
    breakoutClose = pred.price;
    breakoutVolumeRatio = pred.lastVolRatio ?? pred.volumeRatio;
    daysToBreakout = 0;
    resolvedDate = pred.predictedDate;
  }

  for (let i = 0; i < future.length; i += 1) {
    const idx = predIdx + 1 + i;
    const bar = future[i];
    const volRatio = volumeRatioAt(bars, idx);
    if (volRatio > 0) {
      maxVolumeRatio = Math.max(maxVolumeRatio, volRatio);
      volumeRatioSum += volRatio;
      volumeRatioCount += 1;
    }
    maxHigh = Math.max(maxHigh, bar.h);
    minLow = Math.min(minLow, bar.l);
    lastIdx = idx;

    if (pred.stage !== 'breakout' && status === 'pending') {
      if (bar.c > level) {
        if (!levelBrokenDate) {
          levelBrokenDate = isoDay(bar.t);
          levelBrokenVolumeRatio = volRatio > 0 ? volRatio : null;
        }
        if (volRatio >= 1.15) {
          status = 'breakout';
          breakoutIdx = idx;
          resolvedIdx = idx;
          breakoutDate = isoDay(bar.t);
          breakoutClose = bar.c;
          breakoutVolumeRatio = volRatio;
          const prev = bars[idx - 1];
          breakoutGapPct = prev && prev.c > 0 ? changePct(prev.c, bar.o) : null;
          daysToBreakout = i + 1;
          resolvedDate = breakoutDate;
        }
      } else if (bar.c < baseLow) {
        status = 'failed';
        resolvedIdx = idx;
        resolvedDate = isoDay(bar.t);
        break;
      }
    }
  }

  if (status === 'pending' && future.length >= horizon) {
    status = 'no_breakout';
    resolvedIdx = lastIdx;
    resolvedDate = isoDay(bars[lastIdx].t);
  }

  const lastBar = bars[lastIdx];
  const lastClose = lastBar.c;
  const lastDate = isoDay(lastBar.t);
  const returnPct = changePct(entry, lastClose);
  const maxHighPct = changePct(entry, maxHigh);
  const maxDrawdownPct = changePct(entry, minLow);
  const indicatorIdx =
    status === 'breakout' && breakoutIdx >= 0
      ? breakoutIdx
      : status === 'failed' && resolvedIdx >= 0
        ? resolvedIdx
        : lastIdx;
  const ind = indicatorAt(bars, indicatorIdx);
  const heldAboveLevel = status === 'breakout' ? lastClose > level : null;

  let marketReturnPct: number | null = null;
  if (options.indexBars?.length) {
    const i0 = findBarOnOrBefore(options.indexBars, pred.predictedDate);
    const i1 = findBarOnOrBefore(options.indexBars, lastDate);
    if (i0 >= 0 && i1 >= 0 && options.indexBars[i0].c > 0) {
      marketReturnPct = round(changePct(options.indexBars[i0].c, options.indexBars[i1].c), 1);
    }
  }

  const news = (options.news ?? [])
    .filter((item) => {
      if (!item.title || !item.url) return false;
      const day = String(item.publishedAt ?? '').slice(0, 10);
      return day >= pred.predictedDate && day <= lastDate;
    })
    .sort((a, b) => (a.publishedAt < b.publishedAt ? 1 : -1))
    .slice(0, 4);

  const levelTxt = round(level, 2);
  const why: string[] = [];
  if (status === 'breakout') {
    if (pred.stage === 'breakout') {
      why.push(
        `Screener already flagged a breakout on the prediction day (${pred.predictedDate}) at ${round(pred.price, 2)} with volume ${round(pred.lastVolRatio ?? pred.volumeRatio, 2)}x.`,
      );
    } else {
      why.push(
        `Closed at ${round(breakoutClose ?? lastClose, 2)} on ${breakoutDate}, ${round(changePct(level, breakoutClose ?? lastClose), 1)}% above the ${levelTxt} breakout level, ${daysToBreakout} session(s) after prediction.`,
      );
    }
    if (breakoutVolumeRatio != null) {
      why.push(
        `Breakout-day volume was ${round(breakoutVolumeRatio, 2)}x the prior 20-day average${breakoutGapPct != null ? `; opened ${pctText(breakoutGapPct)} vs prior close` : ''}.`,
      );
    }
    why.push(
      `Follow-through over ${future.length} of ${horizon} sessions: latest close ${round(lastClose, 2)} on ${lastDate} (${pctText(returnPct)} vs entry), max high ${pctText(maxHighPct)}, max drawdown ${pctText(maxDrawdownPct)}.`,
    );
    if (heldAboveLevel === false) {
      why.push(`By ${lastDate} the close slipped back below the ${levelTxt} breakout level.`);
    }
    if (ind.rsi != null) {
      why.push(`RSI moved from ${round(pred.rsi14, 1)} at prediction to ${round(ind.rsi, 1)} on the breakout day.`);
    }
  } else if (status === 'failed') {
    why.push(
      `Closed at ${round(lastClose, 2)} on ${resolvedDate}, ${round(changePct(baseLow, lastClose), 1)}% from the ${round(baseLow, 2)} base low — the setup broke down.`,
    );
    why.push(
      `Best high before failure was ${round(maxHigh, 2)} (${pctText(maxHighPct)} vs entry); max drawdown ${pctText(maxDrawdownPct)}.`,
    );
    why.push(`Return from entry ${round(entry, 2)} to failure close: ${pctText(returnPct)}.`);
    if (ind.rsi != null) {
      why.push(
        `RSI fell from ${round(pred.rsi14, 1)} to ${round(ind.rsi, 1)}; MACD histogram moved from ${round(pred.macdHist, 3)} to ${round(ind.macdHist ?? 0, 3)}.`,
      );
    }
  } else if (status === 'no_breakout') {
    why.push(
      `Never closed above the ${levelTxt} breakout level with volume confirmation in ${horizon} sessions; best high ${round(maxHigh, 2)} was ${round(changePct(level, maxHigh), 1)}% from the level.`,
    );
    if (levelBrokenDate) {
      why.push(
        `Closed above ${levelTxt} on ${levelBrokenDate} but volume was only ${round(levelBrokenVolumeRatio ?? 0, 2)}x (< 1.15x required).`,
      );
    }
    why.push(
      `Volume over the window peaked at ${round(maxVolumeRatio, 2)}x the 20-day average (avg ${round(volumeRatioCount ? volumeRatioSum / volumeRatioCount : 0, 2)}x).`,
    );
    why.push(
      `Return ${pctText(returnPct)} vs entry, max high ${pctText(maxHighPct)}, max drawdown ${pctText(maxDrawdownPct)}.`,
    );
    if (ind.rsi != null) {
      why.push(
        `RSI moved from ${round(pred.rsi14, 1)} to ${round(ind.rsi, 1)}; MACD histogram moved from ${round(pred.macdHist, 3)} to ${round(ind.macdHist ?? 0, 3)}.`,
      );
    }
  } else {
    const dist = level > 0 ? changePct(level, lastClose) : 0;
    why.push(
      `${future.length} of ${horizon} sessions tracked so far; latest close ${round(lastClose, 2)} on ${lastDate} is ${round(Math.abs(dist), 1)}% ${dist >= 0 ? 'above' : 'below'} the ${levelTxt} breakout level.`,
    );
    why.push(
      `So far: return ${pctText(returnPct)}, max high ${pctText(maxHighPct)}, max drawdown ${pctText(maxDrawdownPct)}; peak volume ${round(maxVolumeRatio, 2)}x.`,
    );
    if (levelBrokenDate) {
      why.push(
        `Closed above ${levelTxt} on ${levelBrokenDate} but volume was only ${round(levelBrokenVolumeRatio ?? 0, 2)}x — not yet confirmed.`,
      );
    }
    if (ind.rsi != null) {
      why.push(`RSI moved from ${round(pred.rsi14, 1)} to ${round(ind.rsi, 1)}.`);
    }
  }
  if (marketReturnPct != null) {
    why.push(`Nifty 50 moved ${pctText(marketReturnPct)} over the same window.`);
  }
  if (news.length) {
    why.push(
      `Headlines in the window: ${news
        .slice(0, 2)
        .map((n) => `“${n.title}” (${n.source || 'News'})`)
        .join('; ')}.`,
    );
  }

  let verdict: string;
  if (status === 'breakout') {
    if (pred.stage === 'breakout') {
      verdict = `Already breaking out on prediction day; follow-through ${pctText(returnPct)} over ${future.length} sessions${heldAboveLevel === false ? ' (slipped back below level)' : ''}.`;
    } else {
      verdict = `Breakout confirmed on ${breakoutDate}: closed ${round(breakoutClose ?? lastClose, 2)} above ${levelTxt} on ${round(breakoutVolumeRatio ?? 0, 2)}x volume (${daysToBreakout} sessions).`;
    }
  } else if (status === 'failed') {
    verdict = `Setup failed: closed below the ${round(baseLow, 2)} base low on ${resolvedDate}.`;
  } else if (status === 'no_breakout') {
    verdict = `No confirmed breakout within ${horizon} sessions; best high ${round(maxHigh, 2)} vs level ${levelTxt}.`;
  } else {
    const dist = level > 0 ? changePct(level, lastClose) : 0;
    verdict = `Pending: ${future.length}/${horizon} sessions tracked, ${round(Math.abs(dist), 1)}% ${dist >= 0 ? 'above' : 'below'} ${levelTxt}.`;
  }

  return {
    status,
    evaluatedAt: now,
    horizonSessions: horizon,
    sessionsTracked: future.length,
    entryPrice: round(entry, 2),
    lastClose: round(lastClose, 2),
    lastDate,
    returnPct: r1(returnPct),
    maxHighPct: r1(maxHighPct),
    maxDrawdownPct: r1(maxDrawdownPct),
    maxVolumeRatio: r2(maxVolumeRatio),
    avgVolumeRatio: r2(volumeRatioCount ? volumeRatioSum / volumeRatioCount : 0),
    breakoutDate,
    breakoutClose: r2(breakoutClose),
    breakoutVolumeRatio: r2(breakoutVolumeRatio),
    breakoutGapPct: r1(breakoutGapPct),
    daysToBreakout,
    levelBrokenDate,
    levelBrokenVolumeRatio: r2(levelBrokenVolumeRatio),
    heldAboveLevel,
    resolvedDate,
    verdict,
    why,
    rsiAtPrediction: round(pred.rsi14, 1),
    rsiAtResolution: r1(ind.rsi),
    macdAtPrediction: round(pred.macdHist, 3),
    macdAtResolution: ind.macdHist != null ? round(ind.macdHist, 3) : null,
    indexSymbol: options.indexSymbol ?? null,
    marketReturnPct,
    news,
  };
}

export function buildHistoryStats(predictions: BreakoutPrediction[]): HistoryStats {
  const pending = predictions.filter((p) => p.outcome.status === 'pending');
  const resolved = predictions.filter((p) => p.outcome.status !== 'pending');
  const breakouts = predictions.filter((p) => p.outcome.status === 'breakout');
  const pre = predictions.filter((p) => p.stage !== 'breakout');
  const preResolved = pre.filter((p) => p.outcome.status !== 'pending');
  const preBreakouts = pre.filter((p) => p.outcome.status === 'breakout');
  const already = predictions.filter((p) => p.stage === 'breakout');
  const alreadyTracked = already.filter((p) => p.outcome.sessionsTracked > 0);
  const alreadyHeld = alreadyTracked.filter((p) => p.outcome.heldAboveLevel === true);
  const returns = resolved
    .map((p) => p.outcome.returnPct)
    .filter((n): n is number => typeof n === 'number' && Number.isFinite(n));
  const sortedReturns = [...returns].sort((a, b) => a - b);
  const medianReturnPct = sortedReturns.length
    ? sortedReturns[Math.floor(sortedReturns.length / 2)]
    : null;
  const avgReturnPct = returns.length ? returns.reduce((a, b) => a + b, 0) / returns.length : null;
  const days = preBreakouts
    .map((p) => p.outcome.daysToBreakout)
    .filter((n): n is number => typeof n === 'number' && Number.isFinite(n));
  const lastPredictionDate = predictions.reduce<string | null>(
    (max, p) => (max == null || p.predictedDate > max ? p.predictedDate : max),
    null,
  );
  return {
    total: predictions.length,
    pending: pending.length,
    resolved: resolved.length,
    breakouts: breakouts.length,
    noBreakout: predictions.filter((p) => p.outcome.status === 'no_breakout').length,
    failed: predictions.filter((p) => p.outcome.status === 'failed').length,
    hitRatePct: preResolved.length ? round((preBreakouts.length / preResolved.length) * 100, 1) : null,
    avgReturnPct: r1(avgReturnPct),
    medianReturnPct: r1(medianReturnPct),
    avgDaysToBreakout: days.length ? round(days.reduce((a, b) => a + b, 0) / days.length, 1) : null,
    preBreakout: {
      total: pre.length,
      resolved: preResolved.length,
      breakouts: preBreakouts.length,
      hitRatePct: preResolved.length ? round((preBreakouts.length / preResolved.length) * 100, 1) : null,
    },
    alreadyBreakout: {
      total: already.length,
      tracked: alreadyTracked.length,
      heldAbovePct: alreadyTracked.length
        ? round((alreadyHeld.length / alreadyTracked.length) * 100, 1)
        : null,
    },
    lastPredictionDate,
  };
}

type YahooChart = {
  chart?: {
    result?: Array<{
      timestamp?: number[];
      indicators?: {
        quote?: Array<{
          open?: (number | null)[];
          high?: (number | null)[];
          low?: (number | null)[];
          close?: (number | null)[];
          volume?: (number | null)[];
        }>;
        adjclose?: Array<{ adjclose?: (number | null)[] }>;
      };
    }>;
  };
};

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function fetchBarsForTicker(ticker: string): Promise<Bar[]> {
  for (const host of HOSTS) {
    for (let attempt = 0; attempt < 2; attempt += 1) {
      try {
        const url =
          `${host}/v8/finance/chart/${encodeURIComponent(ticker)}?range=2y&interval=1d` +
          `&includePrePost=false&events=div%2Csplit&lang=en-IN&region=IN`;
        const res = await fetch(url, {
          headers: { 'User-Agent': UA, Accept: 'application/json' },
          signal: AbortSignal.timeout(15_000),
        });
        if (res.status === 429) {
          await sleep(1000 * (attempt + 1));
          continue;
        }
        if (!res.ok) break;
        const json = (await res.json()) as YahooChart;
        const r = json.chart?.result?.[0];
        const ts = r?.timestamp ?? [];
        const q = r?.indicators?.quote?.[0];
        const adj = r?.indicators?.adjclose?.[0]?.adjclose ?? [];
        const bars: Bar[] = [];
        for (let i = 0; i < ts.length; i += 1) {
          const o = q?.open?.[i];
          const h = q?.high?.[i];
          const l = q?.low?.[i];
          const c = q?.close?.[i];
          if (typeof o !== 'number' || typeof h !== 'number' || typeof l !== 'number' || typeof c !== 'number') continue;
          if (![o, h, l, c].every((x) => Number.isFinite(x) && x > 0)) continue;
          const a = adj[i];
          const scale = typeof a === 'number' && a > 0 ? a / c : 1;
          bars.push({
            t: ts[i],
            o: o * scale,
            h: h * scale,
            l: l * scale,
            c: c * scale,
            v: typeof q?.volume?.[i] === 'number' && (q!.volume![i] as number) > 0 ? (q!.volume![i] as number) : 0,
          });
        }
        if (bars.length >= 120) return bars;
        break;
      } catch {
        await sleep(300 * (attempt + 1));
      }
    }
  }
  return [];
}

async function fetchBars(symbol: string, exchange: string): Promise<Bar[]> {
  const primary = exchange === 'BSE' ? `${symbol}.BO` : `${symbol}.NS`;
  const bars = await fetchBarsForTicker(primary);
  if (bars.length >= 120) return bars;
  const secondary = exchange === 'BSE' ? `${symbol}.NS` : `${symbol}.BO`;
  return fetchBarsForTicker(secondary);
}

async function mapLimit<T, R>(items: T[], limit: number, fn: (item: T, index: number) => Promise<R>): Promise<R[]> {
  const out = new Array<R>(items.length);
  let next = 0;
  const workers = Array.from({ length: Math.max(1, Math.min(limit, items.length)) }, async () => {
    for (;;) {
      const index = next;
      next += 1;
      if (index >= items.length) return;
      out[index] = await fn(items[index], index);
    }
  });
  await Promise.all(workers);
  return out;
}

function readJsonPath<T>(path: string): T | null {
  if (!existsSync(path)) return null;
  try {
    return JSON.parse(readFileSync(path, 'utf8').replace(/^\uFEFF/, '')) as T;
  } catch {
    return null;
  }
}

function readJson<T>(name: string): T | null {
  return readJsonPath<T>(join(PUBLIC, name));
}

interface UniverseRow {
  symbol: string;
  name: string;
  exchange: string;
  cap?: string | null;
  mktCap?: number | null;
}

interface AnalysisFile {
  stocks?: Record<string, StockAnalysis>;
}

interface TechFile {
  rows?: TechRow[];
}

interface NewsFile {
  items?: Record<string, NewsArticle[]>;
}

export interface CorrectionRow extends CorrectionSignal {
  symbol: string;
  name: string;
  sector: string;
  exchange: string;
  marketCap: number | null;
  cap: string;
  overallScore: number | null;
  shortTermScore: number | null;
  longTermScore: number | null;
  overallLabel: string | null;
  technicalScore: number | null;
  technicalRating: string | null;
  analystRating: string | null;
  analystScore: number | null;
}

interface Listing {
  symbol: string;
  name: string;
  exchange: string;
  cap: string;
  marketCap: number | null;
}

export async function main(): Promise<void> {
  const analysis = readJson<AnalysisFile>('analysis.json');
  const techFile = readJson<TechFile>('tech-screen.json');
  const sectorAnalysis = readJson<SectorAnalysis>('sector-analysis.json');
  const newsFile = readJson<NewsFile>('news.json');
  const universe = readJson<{ stocks?: UniverseRow[] }>('universe.json');
  const generatedAt = new Date().toISOString();

  const prevHistory = readJsonPath<CorrectionBreakoutHistory>(HISTORY_IN);
  const existingPredictions = Array.isArray(prevHistory?.predictions) ? prevHistory.predictions : [];
  const needsBackfill = existingPredictions.length === 0 && BACKFILL_SESSIONS > 0;

  const fundamentals = analysis?.stocks ?? {};
  const techRows = techFile?.rows ?? [];
  const newsBySymbol = newsFile?.items ?? {};
  const marketCapBySymbol: Record<string, number> = {};
  for (const [symbol, stock] of Object.entries(fundamentals)) {
    if (typeof stock?.marketCap === 'number' && stock.marketCap > 0) marketCapBySymbol[symbol] = stock.marketCap;
  }
  const ranking = buildOverallRanking({
    fundamentals,
    techRows,
    sectorAnalysis: sectorAnalysis ?? null,
    newsBySymbol,
    marketCapBySymbol,
  });
  const rankBySymbol = new Map(ranking.map((row) => [row.symbol.toUpperCase(), row]));
  const techBySymbol = new Map(techRows.map((row) => [row.symbol.toUpperCase(), row]));

  const bySymbol = new Map<string, Listing>();
  for (const row of universe?.stocks ?? []) {
    const symbol = String(row.symbol ?? '').trim().toUpperCase();
    if (!symbol || bySymbol.has(symbol)) continue;
    if (!/^[A-Z0-9][A-Z0-9&-]{0,19}$/.test(symbol)) continue;
    const capValue = typeof row.mktCap === 'number' && Number.isFinite(row.mktCap) && row.mktCap > 0 ? row.mktCap * 1e7 : null;
    const analysisCap = fundamentals[symbol]?.marketCap;
    bySymbol.set(symbol, {
      symbol,
      name: String(row.name ?? fundamentals[symbol]?.name ?? symbol),
      exchange: String(row.exchange ?? 'NSE').toUpperCase(),
      cap: String(row.cap ?? 'small'),
      marketCap:
        typeof analysisCap === 'number' && analysisCap > 0
          ? analysisCap
          : capValue,
    });
  }
  for (const [symbol, stock] of Object.entries(fundamentals)) {
    if (bySymbol.has(symbol)) continue;
    if (!/^[A-Z0-9][A-Z0-9&-]{0,19}$/.test(symbol)) continue;
    bySymbol.set(symbol, {
      symbol,
      name: stock?.name ?? symbol,
      exchange: 'NSE',
      cap: 'small',
      marketCap: typeof stock?.marketCap === 'number' ? stock.marketCap : null,
    });
  }

  const listings = [...bySymbol.values()]
    .sort((a, b) => (b.marketCap ?? 0) - (a.marketCap ?? 0))
    .slice(0, Number.isFinite(LIMIT) && LIMIT > 0 ? LIMIT : 900);
  console.log(`correction-screener: scanning ${listings.length} stocks for time & price correction bases`);

  const indexBars = await fetchBarsForTicker(INDEX_TICKER).catch(() => [] as Bar[]);
  console.log(
    `correction-screener: index bars ${indexBars.length ? `${indexBars.length} (${INDEX_TICKER})` : 'unavailable'}`,
  );

  const newsForSymbol = (symbol: string): PredictionNewsItem[] =>
    (newsBySymbol[symbol] ?? [])
      .filter((a) => a && a.title && a.url)
      .map((a) => ({
        title: a.title,
        url: a.url,
        source: a.source || 'News',
        publishedAt: a.publishedAt || '',
      }));

  const evalOptionsFor = (symbol: string) => ({
    horizonSessions: HORIZON,
    now: generatedAt,
    indexBars,
    indexSymbol: 'NIFTY 50',
    news: newsForSymbol(symbol),
  });

  const existingBySymbol = new Map<string, BreakoutPrediction[]>();
  for (const p of existingPredictions) {
    if (!p?.symbol || !p.id) continue;
    const sym = p.symbol.toUpperCase();
    const arr = existingBySymbol.get(sym) ?? [];
    arr.push({ ...p, symbol: sym });
    existingBySymbol.set(sym, arr);
  }

  const makeRow = (listing: Listing, signal: CorrectionSignal, live: boolean): CorrectionRow => {
    const rank = rankBySymbol.get(listing.symbol);
    const stock = fundamentals[listing.symbol];
    const techRow = techBySymbol.get(listing.symbol) ?? null;
    const techRating = techRow ? technicalRatingFromRow(techRow) : null;
    const analyst = stock ? analystRating(stock) : null;
    const sector =
      String(rank?.sector ?? stock?.sector ?? techRow?.sector ?? '').trim() || 'Unknown';
    return {
      ...signal,
      symbol: listing.symbol,
      name: listing.name,
      sector,
      exchange: listing.exchange,
      marketCap: listing.marketCap ?? stock?.marketCap ?? null,
      cap: listing.cap,
      overallScore: live ? rank?.overall ?? null : null,
      shortTermScore: live ? rank?.technical ?? null : null,
      longTermScore: live ? rank?.fundamental ?? null : null,
      overallLabel: live ? rank?.label ?? null : null,
      technicalScore: live ? techRow?.techScore ?? null : null,
      technicalRating: live ? techRating?.label ?? null : null,
      analystRating: live ? analyst?.rating ?? analyst?.label ?? null : null,
      analystScore: live ? analyst?.scoreOutOf100 ?? null : null,
    };
  };

  type SymbolResult = {
    symbol: string;
    fetched: boolean;
    candidates: CorrectionRow[];
    predictions: BreakoutPrediction[];
  };

  let done = 0;
  let withHistory = 0;

  const results = await mapLimit(
    listings,
    Math.max(1, CONCURRENCY),
    async (listing): Promise<SymbolResult> => {
      const bars = await fetchBars(listing.symbol, listing.exchange);
      await sleep(60);
      done += 1;
      if (!bars.length) {
        return { symbol: listing.symbol, fetched: false, candidates: [], predictions: [] };
      }
      withHistory += 1;

      const opts = evalOptionsFor(listing.symbol);
      const symbolPredictions: BreakoutPrediction[] = (existingBySymbol.get(listing.symbol) ?? []).map(
        (p) => ({ ...p, outcome: evaluatePrediction(p, bars, opts) }),
      );

      const n = bars.length;
      const todayDate = isoDay(bars[n - 1].t);
      // One stored prediction per symbol per horizon window: a fresh setup is
      // only opened after the previous prediction's verification window ends.
      const findBlocking = (date: string, idx: number): BreakoutPrediction | undefined =>
        symbolPredictions.find((p) => {
          if (p.predictedDate > date) return false;
          const pIdx = findBarIndex(bars, p.predictedDate);
          if (pIdx >= 0) return idx - pIdx < HORIZON;
          return !p.outcome.resolvedDate || p.outcome.resolvedDate > date;
        });
      const upsert = (pred: BreakoutPrediction): void => {
        const at = symbolPredictions.findIndex((p) => p.id === pred.id);
        if (at >= 0) symbolPredictions[at] = pred;
        else symbolPredictions.push(pred);
      };

      // One-time seed: replay the deterministic screener over recent sessions so
      // the verification page has an immediate track record to inspect.
      if (needsBackfill && n > 121) {
        const startIdx = Math.max(120, n - 1 - Math.max(0, Math.round(BACKFILL_SESSIONS)));
        for (let idx = startIdx; idx <= n - 2; idx += 1) {
          const date = isoDay(bars[idx].t);
          if (findBlocking(date, idx)) continue;
          const sig = computeCorrectionSignal(bars.slice(0, idx + 1));
          if (!sig?.qualifies) continue;
          const row = makeRow(listing, sig, false);
          const snap: PredictionSnapshot = {
            ...row,
            id: `${row.symbol}-${date}`,
            predictedDate: date,
            predictedAt: `${date}T10:00:00.000Z`,
            source: 'backfill',
            firstSeenDate: date,
            lastSeenDate: date,
            seenCount: 1,
          };
          upsert({ ...snap, outcome: evaluatePrediction(snap, bars, opts) });
        }
      }

      const signal = computeCorrectionSignal(bars);
      const candidates: CorrectionRow[] = [];
      if (signal?.qualifies) {
        const currentRow = makeRow(listing, signal, true);
        candidates.push(currentRow);
        const active = findBlocking(todayDate, n - 1);
        if (active) {
          if (active.lastSeenDate !== todayDate) {
            active.lastSeenDate = todayDate;
            active.seenCount = (active.seenCount ?? 1) + 1;
          }
        } else {
          const snap: PredictionSnapshot = {
            ...currentRow,
            id: `${currentRow.symbol}-${todayDate}`,
            predictedDate: todayDate,
            predictedAt: generatedAt,
            source: 'live',
            firstSeenDate: todayDate,
            lastSeenDate: todayDate,
            seenCount: 1,
          };
          upsert({ ...snap, outcome: evaluatePrediction(snap, bars, opts) });
        }
      }

      if (done % 50 === 0) {
        console.log(`correction-screener: ${done}/${listings.length} scanned`);
      }
      return { symbol: listing.symbol, fetched: true, candidates, predictions: symbolPredictions };
    },
  );

  const candidates: CorrectionRow[] = [];
  const predictionById = new Map<string, BreakoutPrediction>();
  const processedSymbols = new Set<string>();
  for (const result of results) {
    if (result.fetched) processedSymbols.add(result.symbol);
    for (const row of result.candidates) candidates.push(row);
    for (const p of result.predictions) predictionById.set(p.id, p);
  }

  // Symbols no longer in the current scan universe still need their stored
  // predictions evaluated. Fetch them once more (bounded by concurrency).
  const unseen = [...existingBySymbol.keys()].filter((sym) => !processedSymbols.has(sym));
  if (unseen.length) {
    console.log(
      `correction-screener: evaluating ${unseen.length} stored-prediction symbols outside the scan universe`,
    );
    await mapLimit(unseen, Math.max(1, CONCURRENCY), async (symbol) => {
      const listing = bySymbol.get(symbol);
      const bars = await fetchBars(symbol, listing?.exchange ?? 'NSE');
      await sleep(60);
      if (!bars.length) return;
      const opts = evalOptionsFor(symbol);
      for (const p of existingBySymbol.get(symbol) ?? []) {
        predictionById.set(p.id, { ...p, outcome: evaluatePrediction(p, bars, opts) });
      }
    });
  }

  // Prune old predictions, keeping anything still pending, then cap the file.
  const cutoffMs = Date.parse(generatedAt) - RETENTION_DAYS * 86_400_000;
  const retained = [...predictionById.values()]
    .filter((p) => {
      if (p.outcome.status === 'pending') return true;
      const ts = Date.parse(p.predictedAt || p.predictedDate);
      return !Number.isFinite(ts) || ts >= cutoffMs;
    })
    .sort((a, b) =>
      a.predictedDate < b.predictedDate
        ? 1
        : a.predictedDate > b.predictedDate
          ? -1
          : b.predictedAt.localeCompare(a.predictedAt),
    )
    .slice(0, Math.max(100, MAX_PREDICTIONS));
  const stats = buildHistoryStats(retained);
  const history: CorrectionBreakoutHistory = {
    generatedAt,
    schemaVersion: 1,
    method:
      'Stored Correction & breakout predictions re-checked against later Yahoo daily bars. Breakout confirmed = close above the stored breakout level with volume >= 1.15x the prior 20-day average within the horizon; failed = close below the stored base low; no_breakout = horizon ended without confirmation. Evidence is descriptive, not causal.',
    horizonSessions: HORIZON,
    retentionDays: RETENTION_DAYS,
    stats,
    predictions: retained,
  };

  const stageOrder: Record<CorrectionStage, number> = { breakout: 2, near_breakout: 1, basing: 0 };
  candidates.sort(
    (a, b) =>
      b.confidence - a.confidence ||
      stageOrder[b.stage] - stageOrder[a.stage] ||
      a.breakoutDistancePct - b.breakoutDistancePct,
  );

  const artifact = {
    generatedAt,
    schemaVersion: 1,
    method:
      'Deterministic daily-bar model check: price correction from the prior peak, time correction (base age), base tightness, momentum turn (RSI/MACD/moving averages) and proximity/volume near the 20-day breakout level. Confidence 0-100 ranks the shortlist; scores describe a setup, not a forecast or recommendation.',
    universeScanned: listings.length,
    withHistory,
    count: candidates.length,
    summary: {
      breakout: candidates.filter((row) => row.stage === 'breakout').length,
      nearBreakout: candidates.filter((row) => row.stage === 'near_breakout').length,
      basing: candidates.filter((row) => row.stage === 'basing').length,
      medianConfidence: candidates.length
        ? Math.round([...candidates].map((row) => row.confidence).sort((a, b) => a - b)[Math.floor(candidates.length / 2)])
        : 0,
    },
    rows: candidates,
  };

  mkdirSync(dirname(OUT), { recursive: true });
  const tmp = `${OUT}.tmp`;
  writeFileSync(tmp, `${JSON.stringify(artifact)}\n`);
  renameSync(tmp, OUT);

  mkdirSync(dirname(HISTORY_OUT), { recursive: true });
  const historyTmp = `${HISTORY_OUT}.tmp`;
  writeFileSync(historyTmp, `${JSON.stringify(history)}\n`);
  renameSync(historyTmp, HISTORY_OUT);

  console.log(
    `correction-screener: ${candidates.length} qualifying of ${withHistory} with history (${listings.length} scanned) -> ${OUT}`,
  );
  console.log(
    `correction-screener: history ${stats.total} predictions (${stats.breakouts} breakouts, ${stats.noBreakout} no-breakout, ${stats.failed} failed, ${stats.pending} pending; hit rate ${stats.hitRatePct ?? 'n/a'}%) -> ${HISTORY_OUT}`,
  );
}

const isMain = process.argv[1] !== undefined && fileURLToPath(import.meta.url) === process.argv[1];
if (isMain) {
  main().catch((error) => {
    console.error('correction-screener failed:', error instanceof Error ? error.message : error);
    process.exit(1);
  });
}
