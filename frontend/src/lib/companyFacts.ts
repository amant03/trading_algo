// Company facts (sector, industry, founded, CEO, exchange details, key
// executives) collected from StockAnalysis company pages by
// scripts/ci/company-facts.ts -> company-facts.json. Factual fields only;
// the authored About prose on stock pages stays with Screener/Finology.

export interface CompanyFacts {
  symbol: string;
  country?: string;
  founded?: string;
  industry?: string;
  sector?: string;
  ceo?: string;
  address?: string;
  phone?: string;
  website?: string;
  exchange?: string;
  fiscalYear?: string;
  reportingCurrency?: string;
  isin?: string;
  sic?: string;
  executives: { name: string; position: string }[];
  fetchedAt: string;
}

export interface CompanyFactsArtifact {
  generatedAt: string;
  source: string;
  sourceUrl: string;
  stats: { symbols: number };
  facts: Record<string, CompanyFacts>;
}

const URLS = [
  'https://cdn.jsdelivr.net/gh/amant03/trading_algo@automation-data/frontend/public/company-facts.json',
  'https://raw.githubusercontent.com/amant03/trading_algo/automation-data/frontend/public/company-facts.json',
  '/company-facts.json',
];

let cached: Promise<CompanyFactsArtifact | null> | null = null;

export function loadCompanyFactsArtifact(): Promise<CompanyFactsArtifact | null> {
  if (!cached) {
    cached = (async () => {
      for (const url of URLS) {
        try {
          const res = await fetch(url, { cache: 'no-store', signal: AbortSignal.timeout(12_000) });
          if (!res.ok) continue;
          const ct = res.headers.get('content-type') ?? '';
          if (ct.includes('text/html')) continue;
          const data = (await res.json()) as CompanyFactsArtifact;
          if (data?.facts && typeof data.facts === 'object') return data;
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

export async function loadCompanyFacts(symbol: string): Promise<CompanyFacts | null> {
  const artifact = await loadCompanyFactsArtifact();
  return artifact?.facts[symbol.trim().toUpperCase()] ?? null;
}

export function stockAnalysisCompanyUrl(symbol: string): string {
  return `https://stockanalysis.com/quote/nse/${encodeURIComponent(symbol.trim().toUpperCase())}/company/`;
}
