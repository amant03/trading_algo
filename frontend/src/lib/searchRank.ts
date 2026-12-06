// Stock-box ranking. Queries are typed the way people say the company
// ("tata motors", "state bank"), while listings are stored as tickers
// (TMCV, SBIN). Matching the space-stripped query against the ticker drops
// those searches, and alphabetical order then fills the box with ETFs.

export interface SearchCandidate {
  symbol: string;
  name: string;
  series?: string;
  mktCap?: number | null;
  aliases?: string[];
  /** Curated majors win an exact name/alias match over an unrelated ticker. */
  priority?: number;
}

/** Tickers the market stopped using, but people still type. */
const FORMER_TICKERS: Record<string, string[]> = {
  ETERNAL: ['ZOMATO'],
};

const FUND_NAME = /\b(ETF|BEES|MUTUAL FUND)\b/;

function isFund(row: SearchCandidate, name: string): boolean {
  return row.series === 'B' || FUND_NAME.test(name);
}

function wordsOf(value: string): string[] {
  return value.split(/[^A-Z0-9&]+/).filter(Boolean);
}

function tickersOf(symbol: string): string[] {
  const sym = symbol.toUpperCase();
  return [sym, ...(FORMER_TICKERS[sym] ?? [])];
}

export function rankSearch<T extends SearchCandidate>(rows: T[], query: string, limit = 12): T[] {
  const term = query.trim().toUpperCase();
  if (term.length < 2) return [];
  const compact = term.replace(/\s+/g, '');
  const words = term.split(/\s+/).filter((w) => w.length >= 2);
  if (compact.length < 2 || words.length === 0) return [];
  // A multi-word query is a company name ("tata motors"), not a ticker with
  // the spaces deleted. Collapsing it would exact-match a stale symbol and
  // hide the listings people meant.
  const symbolNeedle = words.length === 1 ? compact : term;

  const scored: { row: T; tier: number; cap: number }[] = [];
  for (const row of rows) {
    const tickers = tickersOf(row.symbol);
    const primaryName = (row.name || '').toUpperCase();
    const name = `${row.name || ''} ${(row.aliases ?? []).join(' ')}`.toUpperCase();
    const nameWords = wordsOf(name);
    const exact = tickers.some((t) => t === symbolNeedle);
    const nameExact = primaryName === term;
    const aliasExact = (row.aliases ?? []).some((alias) => alias.trim().toUpperCase() === term);
    const symPrefix = tickers.some((t) => t.startsWith(symbolNeedle));
    const namePrefix = name.startsWith(term);
    const wordHit = words.every((w) => nameWords.some((nw) => nw.startsWith(w)));
    const symHas = symbolNeedle.length >= 4 && words.length === 1 && tickers.some((t) => t.includes(symbolNeedle));

    let tier = -1;
    if (exact) tier = 0;
    else if (nameExact) tier = 1;
    else if (symPrefix) tier = 2;
    else if (namePrefix) tier = 3;
    else if (wordHit) tier = 4;
    else if (symHas) tier = 5;
    if (row.priority && (nameExact || aliasExact)) {
      scored.push({ row, tier: -1, cap: row.mktCap ?? 0 });
      continue;
    }
    if (tier < 0) continue;
    if (tier > 0 && isFund(row, name)) tier += 5;
    scored.push({ row, tier, cap: row.mktCap ?? 0 });
  }

  scored.sort((a, b) => a.tier - b.tier || b.cap - a.cap || a.row.symbol.localeCompare(b.row.symbol));
  const seen = new Set<string>();
  const out: T[] = [];
  for (const item of scored) {
    if (seen.has(item.row.symbol)) continue;
    seen.add(item.row.symbol);
    out.push(item.row);
    if (out.length >= limit) break;
  }
  return out;
}
