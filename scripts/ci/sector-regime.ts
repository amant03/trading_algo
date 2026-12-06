// Read the sector-rotation artifact for the paper brain.
//
// The artifact is produced by scripts/ci/sector-analysis.ts and carries a
// daily snapshot of every basket's quadrant. The brain uses it as a regime
// filter: longs are allowed in leading sectors, and in improving sectors only
// while their rotation score is positive. A weakening or lagging sector is
// where the stop-loss is most likely to be hit — the ledger split in the
// artifact shows that gap in rupees, not in theory.

import { readFileSync, existsSync } from 'fs';
import { join } from 'path';

export type SectorQuadrant = 'leading' | 'improving' | 'weakening' | 'lagging';

interface Snapshot {
  rs: number;
  mom: number;
  rot: number;
  q: SectorQuadrant;
}

interface Artifact {
  asOf?: string;
  symbolSectors?: Record<string, string>;
  history?: { dates?: string[]; snapshots?: Record<string, Record<string, Snapshot>> };
}

export interface SectorVerdict {
  allowed: boolean;
  quadrant: SectorQuadrant | null;
  rotation: number | null;
  slug: string | null;
  reason: string;
}

export interface SectorRegime {
  asOf: string | null;
  slugFor: (symbol: string) => string | null;
  at: (date: string, slug: string) => Snapshot | null;
  judge: (symbol: string, date: string) => SectorVerdict;
  /** Number of mapped symbols / snapshots, for a one-line startup log. */
  size: { symbols: number; dates: number; baskets: number };
}

const EMPTY: SectorRegime = {
  asOf: null,
  slugFor: () => null,
  at: () => null,
  judge: () => ({ allowed: true, quadrant: null, rotation: null, slug: null, reason: 'no sector map' }),
  size: { symbols: 0, dates: 0, baskets: 0 },
};

let cached: SectorRegime | null = null;

export function loadSectorRegime(): SectorRegime {
  if (cached) return cached;
  const file = join(process.cwd(), 'frontend', 'public', 'sector-analysis.json');
  if (!existsSync(file)) {
    cached = EMPTY;
    return cached;
  }
  try {
    const raw = JSON.parse(readFileSync(file, 'utf8')) as Artifact;
    const map = raw.symbolSectors ?? {};
    const dates = raw.history?.dates ?? [];
    const snapshots = raw.history?.snapshots ?? {};
    const basketCount = new Set(Object.values(map)).size;

    const lastSnapshotDate = (date: string): string | null => {
      // Use the latest stored session at or before the replay date. Never
      // read a future snapshot — that would flatter the backtest.
      for (let i = dates.length - 1; i >= 0; i--) if (dates[i] <= date) return dates[i];
      return null;
    };

    const regime: SectorRegime = {
      asOf: raw.asOf ?? null,
      slugFor: (symbol: string) => map[symbol.toUpperCase()] ?? null,
      at: (date: string, slug: string) => {
        const d = lastSnapshotDate(date);
        return d ? snapshots[d]?.[slug] ?? null : null;
      },
      judge: (symbol: string, date: string) => {
        const slug = map[symbol.toUpperCase()];
        if (!slug) {
          return { allowed: true, quadrant: null, rotation: null, slug: null, reason: 'sector unknown — allowed' };
        }
        const s = regime.at(date, slug);
        if (!s) {
          return { allowed: true, quadrant: null, rotation: null, slug, reason: 'no sector history — allowed' };
        }
        const allowed = s.q === 'leading' || (s.q === 'improving' && s.rot > 0);
        return {
          allowed,
          quadrant: s.q,
          rotation: s.rot,
          slug,
          reason: allowed
            ? `${slug} is ${s.q} (score ${s.rot})`
            : `${slug} is ${s.q} (score ${s.rot}) — no fresh long`,
        };
      },
      size: { symbols: Object.keys(map).length, dates: dates.length, baskets: basketCount },
    };
    cached = regime;
    return regime;
  } catch {
    cached = EMPTY;
    return cached;
  }
}

export function resetSectorRegimeCache(): void {
  cached = null;
}
