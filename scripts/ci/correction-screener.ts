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
const LIMIT = Number(process.env.CORRECTION_UNIVERSE_LIMIT ?? 900);
const CONCURRENCY = Number(process.env.CORRECTION_CONCURRENCY ?? 8);
const MIN_CONFIDENCE = Number(process.env.CORRECTION_MIN_CONFIDENCE ?? 55);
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
  breakoutLevel: number;
  breakoutDistancePct: number;
  offLowPct: number;
  volumeRatio: number;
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
    breakoutLevel: round(breakoutLevel, 2),
    breakoutDistancePct: round(breakoutDistancePct),
    offLowPct: round(offLowPct),
    volumeRatio: round(volumeRatio, 2),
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

function readJson<T>(name: string): T | null {
  const path = join(PUBLIC, name);
  if (!existsSync(path)) return null;
  try {
    return JSON.parse(readFileSync(path, 'utf8').replace(/^\uFEFF/, '')) as T;
  } catch {
    return null;
  }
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

  let done = 0;
  let withHistory = 0;
  const candidates: CorrectionRow[] = [];

  await mapLimit(listings, Math.max(1, CONCURRENCY), async (listing) => {
    const bars = await fetchBars(listing.symbol, listing.exchange);
    await sleep(60);
    done += 1;
    if (!bars.length) return;
    withHistory += 1;
    const signal = computeCorrectionSignal(bars);
    if (!signal?.qualifies) return;

    const rank = rankBySymbol.get(listing.symbol);
    const stock = fundamentals[listing.symbol];
    const techRow = techBySymbol.get(listing.symbol) ?? null;
    const techRating = techRow ? technicalRatingFromRow(techRow) : null;
    const analyst = stock ? analystRating(stock) : null;
    const sector =
      String(rank?.sector ?? stock?.sector ?? techRow?.sector ?? '').trim() || 'Unknown';

    candidates.push({
      ...signal,
      symbol: listing.symbol,
      name: listing.name,
      sector,
      exchange: listing.exchange,
      marketCap: listing.marketCap ?? stock?.marketCap ?? null,
      cap: listing.cap,
      overallScore: rank?.overall ?? null,
      shortTermScore: rank?.technical ?? null,
      longTermScore: rank?.fundamental ?? null,
      overallLabel: rank?.label ?? null,
      technicalScore: techRow?.techScore ?? null,
      technicalRating: techRating?.label ?? null,
      analystRating: analyst?.rating ?? analyst?.label ?? null,
      analystScore: analyst?.scoreOutOf100 ?? null,
    });
    if (done % 50 === 0) {
      console.log(`correction-screener: ${done}/${listings.length} scanned, ${candidates.length} qualifying`);
    }
  });

  const stageOrder: Record<CorrectionStage, number> = { breakout: 2, near_breakout: 1, basing: 0 };
  candidates.sort(
    (a, b) =>
      b.confidence - a.confidence ||
      stageOrder[b.stage] - stageOrder[a.stage] ||
      a.breakoutDistancePct - b.breakoutDistancePct,
  );

  const artifact = {
    generatedAt: new Date().toISOString(),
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
  console.log(
    `correction-screener: ${candidates.length} qualifying of ${withHistory} with history (${listings.length} scanned) -> ${OUT}`,
  );
}

const isMain = process.argv[1] !== undefined && fileURLToPath(import.meta.url) === process.argv[1];
if (isMain) {
  main().catch((error) => {
    console.error('correction-screener failed:', error instanceof Error ? error.message : error);
    process.exit(1);
  });
}
