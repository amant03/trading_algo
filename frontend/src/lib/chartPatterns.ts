import { useEffect, useState } from 'react';

export interface PatternDef {
  id: string;
  name: string;
  family: 'reversal' | 'continuation' | 'candlestick' | 'breakout';
  direction: 'bullish' | 'bearish' | 'neutral';
  description: string;
  tradePlan: string;
}

export interface PatternMatch {
  symbol: string;
  name: string;
  sector: string;
  patternId: string;
  pattern: string;
  family: PatternDef['family'];
  direction: PatternDef['direction'];
  confidence: number;
  asOf: string;
  price: number;
  trigger: number;
  stop: number;
  target: number;
  note: string;
  spark: number[];
}

export interface ChartPatternsFile {
  generatedAt: string;
  patternCount: number;
  universe: number;
  scanned: number;
  patterns: PatternDef[];
  matches: PatternMatch[];
}

/**
 * One pattern turned into an actionable plan for a single stock.
 * Bullish: buy zone is the trigger and up to 6% above it — the same entry
 * window the paper pattern agents use (patternBandOk) — target is the
 * measured move, stop is the pattern invalidation. Bearish mirrors it
 * (sell/avoid zone under the trigger, invalidation at the stop above).
 */
export interface PatternPlan {
  match: PatternMatch;
  zoneLow: number;
  zoneHigh: number;
  stop: number;
  target: number;
  /** Reward/risk from the zone edge nearest the trigger. */
  rr: number | null;
  statusLabel: string;
  statusTone: 'up' | 'amber' | 'down' | '';
  price: number;
}

export function planForMatch(match: PatternMatch, livePrice?: number | null): PatternPlan {
  const price = livePrice != null && isFinite(livePrice) && livePrice > 0 ? livePrice : match.price;
  const bullish = match.direction === 'bullish';
  const zoneLow = bullish ? match.trigger : match.trigger * 0.94;
  const zoneHigh = bullish ? match.trigger * 1.06 : match.trigger;
  const risk = bullish ? match.trigger - match.stop : match.stop - match.trigger;
  const reward = bullish ? match.target - match.trigger : match.trigger - match.target;
  const rr = risk > 0 && reward > 0 ? Math.round((reward / risk) * 10) / 10 : null;

  let statusLabel: string;
  let statusTone: PatternPlan['statusTone'];
  if (bullish) {
    if (price < match.trigger) {
      statusLabel = `Wait for ₹${match.trigger.toLocaleString('en-IN')}`;
      statusTone = 'amber';
    } else if (price <= zoneHigh) {
      statusLabel = 'In the buy zone now';
      statusTone = 'up';
    } else if (price < match.target) {
      statusLabel = 'Above buy zone — extended';
      statusTone = 'amber';
    } else {
      statusLabel = 'Target reached';
      statusTone = 'up';
    }
  } else {
    if (price <= match.trigger) {
      statusLabel = 'Below trigger — pattern active';
      statusTone = 'down';
    } else if (price >= match.stop) {
      statusLabel = 'Invalidated above stop';
      statusTone = 'up';
    } else {
      statusLabel = 'Not triggered yet';
      statusTone = 'amber';
    }
  }

  return { match, zoneLow, zoneHigh, stop: match.stop, target: match.target, rr, statusLabel, statusTone, price };
}

/** Bullish first (a buyable plan beats a warning), then confidence. */
export function pickBestMatch(matches: PatternMatch[]): PatternMatch | null {
  if (!matches.length) return null;
  return [...matches].sort((a, b) => {
    const ad = a.direction === 'bullish' ? 0 : 1;
    const bd = b.direction === 'bullish' ? 0 : 1;
    return ad - bd || b.confidence - a.confidence;
  })[0];
}

const URLS = [
  'https://raw.githubusercontent.com/amant03/trading_algo/automation-data/frontend/public/chart-patterns.json',
  'https://cdn.jsdelivr.net/gh/amant03/trading_algo@automation-data/frontend/public/chart-patterns.json',
  '/chart-patterns.json',
];

let cache: { at: number; data: ChartPatternsFile } | null = null;
let inflight: Promise<ChartPatternsFile | null> | null = null;
const TTL_MS = 120_000;

/** Freshest copy of the pattern scan across mirrors, cached briefly. */
export async function loadChartPatterns(force = false): Promise<ChartPatternsFile | null> {
  if (!force && cache && Date.now() - cache.at < TTL_MS) return cache.data;
  if (inflight) return inflight;
  inflight = (async () => {
    // Lazy: keeps the pure plan helpers importable outside Vite (unit tests).
    const { fetchWithTimeout } = await import('../api');
    const stamp = Date.now();
    const results = await Promise.all(
      URLS.map(async (url) => {
        try {
          const res = await fetchWithTimeout(`${url}${url.includes('?') ? '&' : '?'}t=${stamp}`, { cache: 'no-store' }, 12_000);
          if (!res.ok) return null;
          const ct = res.headers.get('content-type') ?? '';
          if (ct.includes('text/html')) return null;
          const json = (await res.json()) as ChartPatternsFile;
          if (!json || !Array.isArray(json.matches) || !Array.isArray(json.patterns)) return null;
          return { json, stamp: Date.parse(json.generatedAt) || 0 };
        } catch {
          return null;
        }
      }),
    );
    const best = results.filter((r): r is { json: ChartPatternsFile; stamp: number } => Boolean(r)).sort((a, b) => b.stamp - a.stamp)[0];
    if (best) cache = { at: Date.now(), data: best.json };
    return best?.json ?? cache?.data ?? null;
  })().finally(() => {
    inflight = null;
  });
  return inflight;
}

export interface SymbolPatternsState {
  status: 'loading' | 'ready' | 'miss';
  matches: PatternMatch[];
  generatedAt: string | null;
}

export function useSymbolPatterns(symbol: string): SymbolPatternsState {
  const [state, setState] = useState<SymbolPatternsState>({ status: 'loading', matches: [], generatedAt: null });

  useEffect(() => {
    let alive = true;
    setState({ status: 'loading', matches: [], generatedAt: null });
    void loadChartPatterns().then((data) => {
      if (!alive) return;
      if (!data) {
        setState({ status: 'miss', matches: [], generatedAt: null });
        return;
      }
      const wanted = symbol.trim().toUpperCase();
      const matches = data.matches
        .filter((m) => m.symbol.toUpperCase() === wanted)
        .sort((a, b) => b.confidence - a.confidence);
      setState({ status: matches.length ? 'ready' : 'miss', matches, generatedAt: data.generatedAt });
    });
    return () => {
      alive = false;
    };
  }, [symbol]);

  return state;
}
