import type { TechComputation } from '../ai';
import type { StockAnalysis } from '../types';
import type { TechRow } from './lenses';
import { ema } from '../indicators';

export type RatingLabel = 'Strong sell' | 'Sell' | 'Neutral' | 'Buy' | 'Strong buy' | 'No coverage';
export type RatingSignal = 'buy' | 'neutral' | 'sell';

export interface RatingItem {
  name: string;
  value: string;
  signal: RatingSignal;
}

export interface TechnicalRating {
  label: RatingLabel;
  score: number;
  buy: number;
  neutral: number;
  sell: number;
  oscillators: RatingItem[];
  movingAverages: RatingItem[];
}

export interface AnalystRating {
  label: RatingLabel;
  score: number;
  covered: boolean;
  rating: string | null;
  scoreOutOf100: number | null;
  grade: string | null;
  target: number | null;
  targetLabel: string;
  upside: number | null;
  analysts: number | null;
}

const BUY: RatingSignal = 'buy';
const NEUTRAL: RatingSignal = 'neutral';
const SELL: RatingSignal = 'sell';

function scoreLabel(score: number, covered = true): RatingLabel {
  if (!covered) return 'No coverage';
  if (score >= 0.6) return 'Strong buy';
  if (score >= 0.2) return 'Buy';
  if (score <= -0.6) return 'Strong sell';
  if (score <= -0.2) return 'Sell';
  return 'Neutral';
}

function labelFromCounts(buy: number, neutral: number, sell: number): RatingLabel {
  const total = buy + neutral + sell;
  if (!total) return 'No coverage';
  if (sell === 0 && buy / total >= 0.65) return 'Strong buy';
  if (buy === 0 && sell / total >= 0.65) return 'Strong sell';
  if (buy > sell) return 'Buy';
  if (sell > buy) return 'Sell';
  return 'Neutral';
}

function signalFromMa(price: number, ma: number | null): RatingSignal | null {
  if (ma == null) return null;
  return price > ma ? BUY : price < ma ? SELL : NEUTRAL;
}

function maItem(name: string, price: number, ma: number | null, formatter: (n: number) => string): RatingItem | null {
  const signal = signalFromMa(price, ma);
  if (!signal || ma == null) return null;
  return { name, value: formatter(ma), signal };
}

export function technicalRating(tech: TechComputation | null): TechnicalRating {
  if (!tech) {
    return {
      label: 'No coverage',
      score: 0,
      buy: 0,
      neutral: 0,
      sell: 0,
      oscillators: [],
      movingAverages: [],
    };
  }

  const { price, closes, highs, lows } = tech;
  const priceLabel = (n: number): string => n.toLocaleString('en-IN', { maximumFractionDigits: 2 });
  const oscillators: RatingItem[] = [];

  if (tech.r14 != null) {
    oscillators.push({
      name: 'RSI (14)',
      value: tech.r14.toFixed(1),
      signal: tech.r14 < 30 ? BUY : tech.r14 > 70 ? SELL : tech.r14 >= 55 ? BUY : tech.r14 <= 45 ? SELL : NEUTRAL,
    });
  }

  if (tech.stK != null && tech.stD != null) {
    oscillators.push({
      name: 'Stochastic %K',
      value: tech.stK.toFixed(0),
      signal: tech.stK < 20 ? BUY : tech.stK > 80 ? SELL : tech.stK > tech.stD ? BUY : tech.stK < tech.stD ? SELL : NEUTRAL,
    });
  }

  if (tech.macdLine != null && tech.macdSig != null) {
    oscillators.push({
      name: 'MACD',
      value: tech.macdLine > tech.macdSig ? 'Above signal' : 'Below signal',
      signal: tech.macdLine > tech.macdSig ? BUY : tech.macdLine < tech.macdSig ? SELL : NEUTRAL,
    });
  }

  if (tech.bbPctB != null) {
    oscillators.push({
      name: 'Bollinger %B',
      value: `${tech.bbPctB.toFixed(0)}%`,
      signal: tech.bbPctB < 0 ? BUY : tech.bbPctB > 100 ? SELL : NEUTRAL,
    });
  }

  if (closes.length >= 6) {
    const momentum = (price / closes[closes.length - 6] - 1) * 100;
    oscillators.push({
      name: 'Momentum (5D)',
      value: `${momentum >= 0 ? '+' : ''}${momentum.toFixed(1)}%`,
      signal: momentum > 0.75 ? BUY : momentum < -0.75 ? SELL : NEUTRAL,
    });
  }

  if (highs.length >= 14 && lows.length >= 14) {
    const hi = Math.max(...highs.slice(-14));
    const lo = Math.min(...lows.slice(-14));
    if (hi > lo) {
      const wr = (-100 * (hi - price)) / (hi - lo);
      oscillators.push({
        name: 'Williams %R',
        value: wr.toFixed(0),
        signal: wr < -80 ? BUY : wr > -20 ? SELL : NEUTRAL,
      });
    }
  }

  const movingAverages: RatingItem[] = [];
  const s20 = maItem('Price vs SMA20', price, tech.s20, priceLabel);
  const s50 = maItem('Price vs SMA50', price, tech.s50, priceLabel);
  const s200 = maItem('Price vs SMA200', price, tech.s200, priceLabel);
  const e21 = maItem('Price vs EMA21', price, (() => {
    const series = ema(closes, 21);
    for (let i = series.length - 1; i >= 0; i -= 1) if (series[i] != null) return series[i]!;
    return null;
  })(), priceLabel);
  for (const item of [s20, s50, s200, e21]) if (item) movingAverages.push(item);

  if (tech.s20 != null && tech.s50 != null) {
    movingAverages.push({
      name: 'SMA20 vs SMA50',
      value: tech.s20 > tech.s50 ? 'Above' : 'Below',
      signal: tech.s20 > tech.s50 ? BUY : tech.s20 < tech.s50 ? SELL : NEUTRAL,
    });
  }
  if (tech.s50 != null && tech.s200 != null) {
    movingAverages.push({
      name: 'SMA50 vs SMA200',
      value: tech.s50 > tech.s200 ? 'Above' : 'Below',
      signal: tech.s50 > tech.s200 ? BUY : tech.s50 < tech.s200 ? SELL : NEUTRAL,
    });
  }

  const all = [...oscillators, ...movingAverages];
  const buy = all.filter((i) => i.signal === BUY).length;
  const neutral = all.filter((i) => i.signal === NEUTRAL).length;
  const sell = all.filter((i) => i.signal === SELL).length;
  const total = buy + neutral + sell;
  const score = total ? (buy - sell) / total : 0;

  return {
    label: labelFromCounts(buy, neutral, sell),
    score,
    buy,
    neutral,
    sell,
    oscillators,
    movingAverages,
  };
}

/** The published TradingView technical read (the same row the Screener
 *  Insights ranking scores) rendered through the stock-page rating shape. */
export function technicalRatingFromRow(row: TechRow | null): TechnicalRating {
  if (!row || row.techScore == null) {
    return {
      label: 'No coverage',
      score: 0,
      buy: 0,
      neutral: 0,
      sell: 0,
      oscillators: [],
      movingAverages: [],
    };
  }
  const label: RatingLabel =
    row.rating === 'Strong Buy'
      ? 'Strong buy'
      : row.rating === 'Strong Sell'
        ? 'Strong sell'
        : row.rating ?? 'No coverage';
  const signal = (value: TechRow['points'][number]['signal']): RatingSignal =>
    value === 'Buy' ? 'buy' : value === 'Sell' ? 'sell' : 'neutral';
  const points = row.points ?? [];
  const oscillators = points
    .filter((point) => point.group === 'oscillator')
    .map((point) => ({ name: point.label, value: point.value, signal: signal(point.signal) }));
  const movingAverages = points
    .filter((point) => point.group === 'ma')
    .map((point) => ({ name: point.label, value: point.value, signal: signal(point.signal) }));

  return {
    label,
    score: Math.max(-1, Math.min(1, (row.techScore - 50) / 50)),
    buy: row.buy,
    neutral: row.neutral,
    sell: row.sell,
    oscillators,
    movingAverages,
  };
}

const BASE_ANALYST_SCORE: Record<string, number> = {
  'Strong Buy': 0.85,
  Buy: 0.45,
  Hold: 0,
  Sell: -0.45,
  'Strong Sell': -0.85,
};

export function analystRating(analysis: StockAnalysis | null): AnalystRating {
  if (!analysis) {
    return {
      label: 'No coverage',
      score: 0,
      covered: false,
      rating: null,
      scoreOutOf100: null,
      grade: null,
      target: null,
      targetLabel: '1 year price target',
      upside: null,
      analysts: null,
    };
  }

  const { verdict, price } = analysis;
  const target = verdict.targetMean ?? verdict.fairValueMid;
  const upside = target != null && price > 0 ? (target / price - 1) * 100 : null;
  let score = BASE_ANALYST_SCORE[verdict.rating] ?? 0;

  if (upside != null) {
    if (upside >= 20) score = Math.max(score, 0.65);
    else if (upside >= 8) score = Math.max(score, 0.3);
    else if (upside <= -20) score = Math.min(score, -0.65);
    else if (upside <= -8) score = Math.min(score, -0.3);
  }

  return {
    label: scoreLabel(score, true),
    score,
    covered: true,
    rating: verdict.rating,
    scoreOutOf100: verdict.score,
    grade: verdict.grade,
    target,
    targetLabel: verdict.targetMean != null ? '1 year price target' : 'Model fair value',
    upside,
    analysts: verdict.analysts ?? null,
  };
}
