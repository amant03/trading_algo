// Revenue split between India and outside India, published by
// scripts/ci/revenue-geography.ts -> revenue-geography.json from Tijori
// Finance's public Location Wise Break-Up tables.

export interface RevenueGeographyPart {
  label: string;
  pct: number;
}

export interface RevenueGeographyEntry {
  symbol: string;
  period: string | null;
  indiaPct: number | null;
  outsidePct: number | null;
  parts: RevenueGeographyPart[];
  sourceUrl: string | null;
  fetchedAt: string;
}

export interface RevenueGeographyArtifact {
  generatedAt: string;
  source: string;
  sourceUrl: string;
  stats: { symbols: number; withData: number };
  stocks: Record<string, RevenueGeographyEntry>;
}

const URLS = [
  '/data/revenue-geography.json',
  '/data/revenue-geography.json',
  '/revenue-geography.json',
];

let cached: Promise<RevenueGeographyArtifact | null> | null = null;

export function loadRevenueGeographyArtifact(): Promise<RevenueGeographyArtifact | null> {
  if (!cached) {
    cached = (async () => {
      for (const url of URLS) {
        try {
          const res = await fetch(url, { cache: 'no-store', signal: AbortSignal.timeout(12_000) });
          if (!res.ok) continue;
          const ct = res.headers.get('content-type') ?? '';
          if (ct.includes('text/html')) continue;
          const data = (await res.json()) as RevenueGeographyArtifact;
          if (data?.stocks && typeof data.stocks === 'object') return data;
        } catch {
          // try the next source
        }
      }
      cached = null;
      return null;
    })();
  }
  return cached;
}

export async function loadRevenueGeography(symbol: string): Promise<RevenueGeographyEntry | null> {
  const artifact = await loadRevenueGeographyArtifact();
  return artifact?.stocks[symbol.trim().toUpperCase()] ?? null;
}
