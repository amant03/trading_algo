export interface ScreenerRatios {
  marketCapCr: number | null;
  pe: number | null;
  bookValue: number | null;
  dividendYield: number | null;
  roce: number | null;
  roe: number | null;
  high: number | null;
  low: number | null;
}

export interface ShareholdingRow {
  symbol: string;
  asOf: string;
  asOfDate: string | null;
  promoter: number | null;
  fii: number | null;
  dii: number | null;
  government: number | null;
  public: number | null;
  shareholders: number | null;
  pledge: number | null;
  pledgeAsOf: string | null;
  ratios?: ScreenerRatios | null;
  fetchedAt: string;
  sources: { shareholding: string; pledge: string };
}

interface Artifact {
  generatedAt: string;
  data?: Record<string, ShareholdingRow>;
}

let cache: Promise<Record<string, ShareholdingRow>> | null = null;

/** Load the ownership artifact once per session. Missing entries are normal:
 *  the nightly Screener batch fills the universe incrementally. */
export async function loadShareholding(symbol: string): Promise<ShareholdingRow | null> {
  const key = symbol.trim().toUpperCase();
  if (!key) return null;
  if (!cache) {
    cache = fetch('/shareholding.json', { cache: 'no-store' })
      .then(async (res) => {
        if (!res.ok) return {};
        const json = (await res.json()) as Artifact;
        return json.data ?? {};
      })
      .catch(() => ({}));
  }
  const data = await cache;
  return data[key] ?? null;
}

export function formatPct(value: number | null, empty = '—'): string {
  return value == null ? empty : `${value.toFixed(2)}%`;
}

export function formatCount(value: number | null): string {
  return value == null ? '—' : value.toLocaleString('en-IN');
}
