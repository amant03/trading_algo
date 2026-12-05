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

export async function loadTech(): Promise<TechFile> {
  for (const url of TECH_URLS) {
    try {
      const res = await fetch(url, { cache: 'no-store', signal: AbortSignal.timeout(8000) });
      if (!res.ok) continue;
      const ct = res.headers.get('content-type') ?? '';
      if (ct.includes('text/html')) continue;
      const data = (await res.json()) as TechFile;
      if (data.rows?.length) return data;
    } catch {
      continue;
    }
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
