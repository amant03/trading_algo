import { fetchWithTimeout } from '../api';
import type { DerivedCommodityLink } from './commodityLinks';

export interface CommodityMapStock {
  symbol: string;
  name: string;
  sector: string | null;
  industry: string | null;
  sectorSlug: string | null;
  marketCapCr: number | null;
  links: DerivedCommodityLink[];
  costSplit: { label: string; pct: number }[] | null;
  rawMaterialPct: number | null;
  factorLabels: string[];
  coverage: { pageFound: boolean | null; complete: boolean | null; checkedAt: string | null };
}

export interface CommodityMapArtifact {
  generatedAt: string;
  schemaVersion: number;
  rulesVersion?: number;
  source: string;
  method: string;
  inputs: Record<string, string | null>;
  counts: {
    universe: number;
    symbols: number;
    linked: number;
    withCostSplit: number;
    withFactors: number;
    withFilingLinks: number;
    byCommodity: Record<string, number>;
  };
  commodities: Record<string, { id: string; name: string; ticker: string }>;
  symbols: Record<string, CommodityMapStock>;
}

const URLS = [
  '/commodity-map.json',
  '/data/commodity-map.json',
  'https://raw.githubusercontent.com/amant03/trading_algo/automation-data/frontend/public/commodity-map.json',
];

async function readMap(url: string): Promise<CommodityMapArtifact | null> {
  try {
    const res = await fetchWithTimeout(url, { cache: 'no-store' }, url.startsWith('/') ? 8000 : 12000);
    if (!res.ok) return null;
    const ct = res.headers.get('content-type') ?? '';
    if (ct.includes('text/html')) return null;
    const data = (await res.json()) as CommodityMapArtifact;
    if (!data || typeof data !== 'object' || !data.symbols || typeof data.symbols !== 'object') return null;
    return data;
  } catch {
    return null;
  }
}

let cached: Promise<CommodityMapArtifact | null> | null = null;

export function loadCommodityMap(): Promise<CommodityMapArtifact | null> {
  if (!cached) {
    cached = Promise.all(URLS.map((url) => readMap(url))).then((files) => {
      let best: CommodityMapArtifact | null = null;
      for (const file of files) {
        if (!file) continue;
        if (!best) {
          best = file;
          continue;
        }
        const fileRules = file.rulesVersion ?? 1;
        const bestRules = best.rulesVersion ?? 1;
        if (fileRules > bestRules || (fileRules === bestRules && (file.generatedAt ?? '') > (best.generatedAt ?? ''))) {
          best = file;
        }
      }
      return best;
    });
  }
  return cached;
}

export function commodityStock(
  map: CommodityMapArtifact | null,
  symbol: string,
): CommodityMapStock | null {
  if (!map) return null;
  const key = symbol.trim().toUpperCase();
  return map.symbols[key] ?? map.symbols[symbol] ?? null;
}
