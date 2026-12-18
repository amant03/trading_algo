import { useEffect, useMemo, useState } from 'react';
import { useLive } from '../ws';
import { combineScores, fundaBuy, techBuy, type TechRow } from './lenses';
import type { StockAnalysis } from '../types';

/**
 * Technical screen feed — published by scripts/ci/tech-screen.ts on every
 * automation run. Same mirror ladder as the other snapshot files:
 * automation-data first (no redeploy), then main, then the file shipped with
 * this build, then the local backend as a last resort.
 */

export interface TechFile {
  asOf?: string;
  source?: string;
  rows?: TechRow[];
  error?: string;
}

const TECH_URLS = [
  'https://cdn.jsdelivr.net/gh/amant03/trading_algo@automation-data/frontend/public/tech-screen.json',
  'https://raw.githubusercontent.com/amant03/trading_algo/automation-data/frontend/public/tech-screen.json',
  'https://cdn.jsdelivr.net/gh/amant03/trading_algo@main/frontend/public/tech-screen.json',
  'https://raw.githubusercontent.com/amant03/trading_algo/main/frontend/public/tech-screen.json',
  '/tech-screen.json',
];

async function fetchTech(url: string): Promise<TechFile | null> {
  try {
    const res = await fetch(url, { cache: 'no-store', signal: AbortSignal.timeout(8000) });
    if (!res.ok) return null;
    const ct = res.headers.get('content-type') ?? '';
    if (ct.includes('text/html')) return null;
    const data = (await res.json()) as TechFile;
    return data.rows?.length ? data : null;
  } catch {
    return null;
  }
}

function techFreshness(file: TechFile): number {
  const t = Date.parse(file.asOf ?? '');
  return Number.isFinite(t) ? t : 0;
}

async function loadTechFresh(): Promise<TechFile> {
  // Prefer the freshest published file: automation-data (no redeploy) or the
  // copy shipped with this build. This keeps an old automation-data artifact
  // from hiding a newer, wider technical file deployed with the app.
  const [automation, shipped] = await Promise.all([
    fetchTech(TECH_URLS[1]),
    fetchTech(TECH_URLS[4]),
  ]);
  const found = [automation, shipped].filter((f): f is TechFile => f !== null);
  if (found.length) {
    found.sort((a, b) => techFreshness(b) - techFreshness(a) || (b.rows?.length ?? 0) - (a.rows?.length ?? 0));
    return found[0];
  }
  for (const url of [TECH_URLS[0], TECH_URLS[2], TECH_URLS[3]]) {
    const data = await fetchTech(url);
    if (data) return data;
  }
  try {
    const res = await fetch('/api/techscreen?limit=200', { cache: 'no-store' });
    const ct = res.headers.get('content-type') ?? '';
    if (res.ok && !ct.includes('text/html')) {
      const data = (await res.json()) as TechFile;
      if (data.rows?.length) return data;
    }
  } catch {
    /* published file is the source of truth */
  }
  throw new Error('Technical screen has not been published yet. The automation scrape fills it.');
}

const TECH_CACHE_TTL = 5 * 60 * 1000;
let techCache: { at: number; file: TechFile; rows: TechRow[] } | null = null;
let techInflight: Promise<TechFile> | null = null;

/** Rows already loaded this session, so switching Screener -> Stock can seed
 *  the same technical score synchronously instead of flashing a fallback. */
export function peekTechRows(): TechRow[] | null {
  return techCache?.rows ?? null;
}

export function loadTech(): Promise<TechFile> {
  if (techCache && Date.now() - techCache.at < TECH_CACHE_TTL) return Promise.resolve(techCache.file);
  if (techInflight) return techInflight;
  const task = loadTechFresh()
    .then((file) => {
      techCache = { at: Date.now(), file, rows: file.rows ?? [] };
      return file;
    })
    .finally(() => {
      if (techInflight === task) techInflight = null;
    });
  techInflight = task;
  return task;
}

export interface Pick {
  symbol: string;
  name: string;
  sector: string;
  techScore: number;
  fundaScore: number;
  combined: number;
  rating: string;
}

export interface ScreenData {
  loading: boolean;
  err: string | null;
  asOf: string | null;
  source: string;
  combined: Pick[];
  bothCount: number;
}

/**
 * One shared read of the published technical screen joined with the
 * fundamental files — the dashboard preview, the stats strip and the
 * full Screener all speak from the same numbers.
 */
export function useScreenData(): ScreenData {
  const fundamentals = useLive((s) => s.fundamentals);
  const [techRows, setTechRows] = useState<TechRow[]>([]);
  const [asOf, setAsOf] = useState<string | null>(null);
  const [source, setSource] = useState('');
  const [err, setErr] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancel = false;
    setLoading(true);
    loadTech()
      .then((data) => {
        if (cancel) return;
        setTechRows(data.rows ?? []);
        setAsOf(data.asOf ?? null);
        setSource(data.source ? `automation · ${data.source}` : 'automation · TradingView India');
        setErr(null);
      })
      .catch((e: unknown) => {
        if (cancel) return;
        setErr(e instanceof Error ? e.message : 'Technical scan failed');
      })
      .finally(() => {
        if (!cancel) setLoading(false);
      });
    return () => {
      cancel = true;
    };
  }, []);

  return useMemo(() => {
    const fundaBySym = new Map<string, StockAnalysis>();
    for (const f of Object.values(fundamentals)) {
      if (f?.screens?.buffett && f.screens.lynch && f.screens.graham && f.verdict) {
        fundaBySym.set(f.symbol.toUpperCase(), f);
      }
    }
    const rows: Pick[] = [];
    let bothCount = 0;
    for (const tech of techRows) {
      const funda = fundaBySym.get(tech.symbol);
      if (!funda || tech.techScore == null) continue;
      const combined = combineScores(tech.techScore, funda.verdict.score);
      if (combined == null) continue;
      const both = techBuy(tech.techScore) && fundaBuy(funda.verdict.score, funda.verdict.rating);
      if (both) bothCount += 1;
      rows.push({
        symbol: tech.symbol,
        name: funda.name ?? tech.name,
        sector: funda.sector ?? tech.sector ?? '',
        techScore: tech.techScore,
        fundaScore: funda.verdict.score,
        combined,
        rating: funda.verdict.rating,
      });
    }
    rows.sort((a, b) => b.combined - a.combined || b.techScore - a.techScore);
    return { loading, err, asOf, source, combined: rows, bothCount };
  }, [fundamentals, techRows, loading, err, asOf, source]);
}
