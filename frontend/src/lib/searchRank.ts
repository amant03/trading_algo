// Stock-box ranking. Queries are typed the way people say the company
// ("tata motors", "state bank") or the brand they know ("dominos pizza"),
// while listings are stored as tickers (TMCV, SBIN, JUBLFOOD). Matching the
// space-stripped query against the ticker drops those searches, and
// alphabetical order then fills the box with ETFs.

export interface SearchCandidate {
  symbol: string;
  name: string;
  series?: string;
  mktCap?: number | null;
  aliases?: string[];
  /** Curated majors win an exact name/alias match over an unrelated ticker. */
  priority?: number;
}

export interface SearchMatch {
  kind: 'symbol' | 'name' | 'alias';
  /** The raw brand/alias text that matched, for display under the company name. */
  alias?: string;
}

export type RankedSearchResult<T> = T & { match?: SearchMatch };

/** Tickers the market stopped using, but people still type. */
const FORMER_TICKERS: Record<string, string[]> = {
  ETERNAL: ['ZOMATO'],
};

const FUND_NAME = /\b(ETF|BEES|MUTUAL FUND)\b/;

function isFund(row: SearchCandidate, name: string): boolean {
  return row.series === 'B' || FUND_NAME.test(name);
}

function tickersOf(symbol: string): string[] {
  const sym = symbol.toUpperCase();
  return [sym, ...(FORMER_TICKERS[sym] ?? [])];
}

/** Case- and punctuation-insensitive text: "Domino's" -> "DOMINOS". */
function norm(value: string): string {
  return value
    .toUpperCase()
    .replace(/['’`]/g, '')
    .replace(/&/g, ' AND ')
    .replace(/[^A-Z0-9]+/g, ' ')
    .trim()
    .replace(/\s+/g, ' ');
}

function wordsOf(value: string): string[] {
  return value.split(/[^A-Z0-9&]+/).filter(Boolean);
}

function prefixWords(queryWords: string[], candidateWords: string[]): boolean {
  return queryWords.every((w) => candidateWords.some((nw) => nw.startsWith(w)));
}

/** Damerau-lite edit distance capped at max, used for typos in brand names. */
function withinEdits(a: string, b: string, max: number): boolean {
  if (Math.abs(a.length - b.length) > max) return false;
  if (a === b) return true;
  const dp: number[][] = Array.from({ length: a.length + 1 }, () => new Array<number>(b.length + 1).fill(0));
  for (let i = 0; i <= a.length; i += 1) dp[i][0] = i;
  for (let j = 0; j <= b.length; j += 1) dp[0][j] = j;
  for (let i = 1; i <= a.length; i += 1) {
    for (let j = 1; j <= b.length; j += 1) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + cost);
      // Transposition (e.g. "domnio" vs "domino") counts as one edit.
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        dp[i][j] = Math.min(dp[i][j], dp[i - 2][j - 2] + 1);
      }
    }
  }
  return dp[a.length][b.length] <= max;
}

function tokenFuzzyMatch(queryWord: string, candidateWord: string): boolean {
  if (candidateWord.startsWith(queryWord)) return true;
  // "dominos" should still find the alias "domino's pizza" once punctuation
  // is stripped, and "domino" should find it too.
  if (queryWord.startsWith(candidateWord) && candidateWord.length >= 4 && queryWord.length - candidateWord.length <= 1) {
    return true;
  }
  const max = queryWord.length >= 8 ? 2 : queryWord.length >= 4 ? 1 : 0;
  if (max === 0) return false;
  return withinEdits(queryWord, candidateWord, max);
}

function fuzzyWords(queryWords: string[], candidateWords: string[]): boolean {
  if (queryWords.some((w) => w.length < 3)) return false;
  return queryWords.every((w) => candidateWords.some((nw) => tokenFuzzyMatch(w, nw)));
}

export function rankSearch<T extends SearchCandidate>(rows: T[], query: string, limit = 12): RankedSearchResult<T>[] {
  const term = query.trim().toUpperCase();
  if (term.length < 2) return [];
  const compact = term.replace(/\s+/g, '');
  const words = term.split(/\s+/).filter((w) => w.length >= 2);
  if (compact.length < 2 || words.length === 0) return [];

  const qNorm = norm(term);
  const qTokens = qNorm.split(' ').filter(Boolean);
  if (!qTokens.length) return [];
  const qCompact = qNorm.replace(/\s+/g, '');

  // A multi-word query is a company/brand name ("tata motors", "domino's
  // pizza"), not a ticker with the spaces deleted. Collapsing it would
  // exact-match a stale symbol and hide the listings people meant.
  const symbolNeedle = words.length === 1 ? compact : term;

  const scored: { row: T; tier: number; cap: number; match: SearchMatch }[] = [];
  for (const row of rows) {
    const tickers = tickersOf(row.symbol);
    const primaryName = (row.name || '').toUpperCase();
    const fullNameRaw = `${row.name || ''} ${(row.aliases ?? []).join(' ')}`.toUpperCase();
    const nameNorm = norm(row.name || '');
    const nameWords = nameNorm.split(' ').filter(Boolean);
    const nameRawWords = wordsOf(fullNameRaw);
    const aliases = (row.aliases ?? [])
      .map((raw) => ({ raw, norm: norm(raw) }))
      .filter((alias) => alias.norm.length > 0);

    const exact = tickers.some((t) => t === symbolNeedle);
    const nameExact = primaryName === term || nameNorm === qNorm;
    const aliasExact = aliases.find((alias) => alias.norm === qNorm);
    const symPrefix = tickers.some((t) => t.startsWith(symbolNeedle));
    const namePrefix = nameNorm.startsWith(qNorm) || primaryName.startsWith(term);
    const aliasPrefix = aliases.find((alias) => alias.norm.startsWith(qNorm));
    const nameWordHit = namePrefix || prefixWords(qTokens, nameWords) || prefixWords(words, nameRawWords);
    const aliasWordHit = aliases.find((alias) => prefixWords(qTokens, alias.norm.split(' ').filter(Boolean)));
    const symHas = symbolNeedle.length >= 4 && words.length === 1 && tickers.some((t) => t.includes(symbolNeedle));

    let tier: number | null = null;
    let match: SearchMatch = { kind: 'symbol' };
    if (row.priority && (nameExact || aliasExact)) {
      tier = -1;
      match = aliasExact && !nameExact ? { kind: 'alias', alias: aliasExact.raw } : { kind: 'name' };
    } else if (exact) {
      tier = 0;
      match = { kind: 'symbol' };
    } else if (nameExact) {
      tier = 1;
      match = { kind: 'name' };
    } else if (aliasExact) {
      tier = 1;
      match = { kind: 'alias', alias: aliasExact.raw };
    } else if (symPrefix) {
      tier = 2;
      match = { kind: 'symbol' };
    } else if (namePrefix) {
      tier = 3;
      match = { kind: 'name' };
    } else if (aliasPrefix) {
      tier = 3;
      match = { kind: 'alias', alias: aliasPrefix.raw };
    } else if (aliasWordHit) {
      tier = 4;
      match = { kind: 'alias', alias: aliasWordHit.raw };
    } else if (nameWordHit) {
      tier = 4;
      match = { kind: 'name' };
    } else if (symHas) {
      tier = 5;
      match = { kind: 'symbol' };
    }

    // Fuzzy typo matching is only worth its cost when no direct match found.
    if (tier === null && qCompact.length >= 4) {
      const fuzzyAlias = aliases.find((alias) => fuzzyWords(qTokens, alias.norm.split(' ').filter(Boolean)));
      if (fuzzyAlias) {
        tier = 6;
        match = { kind: 'alias', alias: fuzzyAlias.raw };
      } else if (fuzzyWords(qTokens, nameWords)) {
        tier = 6;
        match = { kind: 'name' };
      }
    }
    if (tier === null) continue;
    if (tier > 0 && isFund(row, fullNameRaw)) tier += 5;
    scored.push({ row, tier, cap: row.mktCap ?? 0, match });
  }

  scored.sort((a, b) => a.tier - b.tier || b.cap - a.cap || a.row.symbol.localeCompare(b.row.symbol));
  const seen = new Set<string>();
  const out: RankedSearchResult<T>[] = [];
  for (const item of scored) {
    if (seen.has(item.row.symbol)) continue;
    seen.add(item.row.symbol);
    out.push({ ...item.row, match: item.match });
    if (out.length >= limit) break;
  }
  return out;
}
