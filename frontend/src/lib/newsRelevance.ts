import type { NewsArticle } from '../types';

export interface NewsIdentityInput {
  symbol: string;
  name: string;
  sector?: string;
}

interface Identity {
  symbol: string;
  sector: string;
  coreTokens: string[];
  symbolWords: string[];
}

const GENERIC = new Set([
  'ltd', 'limited', 'the', 'co', 'company', 'corporation', 'corp', 'group',
  'industries', 'industry', 'holding', 'holdings', 'share', 'shares', 'bonds',
  'bse', 'nse', 'and', 'of',
]);

/** Lowercase word tokens: punctuation (incl. &, -) becomes separators. */
export function newsWords(text: string): string[] {
  return text.toLowerCase().replace(/&/g, ' and ').match(/[a-z0-9]+/g) ?? [];
}

function coreTokensOf(name: string): string[] {
  return [...new Set(newsWords(name).filter((t) => t.length > 2 && !GENERIC.has(t)))];
}

function symbolWordsOf(symbol: string): string[] {
  return newsWords(symbol);
}

function identityOf(input: NewsIdentityInput): Identity {
  const symbolWords = symbolWordsOf(input.symbol);
  let coreTokens = coreTokensOf(input.name);
  if (!coreTokens.length) coreTokens = [...new Set(symbolWords.filter((t) => t.length > 2))];
  return { symbol: input.symbol.toUpperCase(), sector: (input.sector ?? '').trim(), coreTokens, symbolWords };
}

interface IdentityHit {
  symbolHit: boolean;
  /** Every core token present — the strict self-match. */
  coreHit: boolean;
  /**
   * Loose match for *other* companies: at least two core tokens (or the only
   * one). A headline rarely spells a rival's full legal name ("Mahindra
   * Lifespaces Developers"), but two discriminating tokens are enough to know
   * whose story it is.
   */
  looseHit: boolean;
}

function identityHit(titleWords: string[], titlePadded: string, id: Identity): IdentityHit {
  const phrase = id.symbolWords.join(' ');
  const symbolHit = phrase.length > 0 && titlePadded.includes(` ${phrase} `);
  const wordSet = new Set(titleWords);
  const present = id.coreTokens.filter((t) => wordSet.has(t)).length;
  const coreHit = id.coreTokens.length > 0 && present === id.coreTokens.length;
  const looseHit = present >= Math.min(2, id.coreTokens.length) && present > 0;
  return { symbolHit, coreHit, looseHit };
}

/**
 * Strict per-stock relevance for one headline: the symbol phrase itself
 * ("bajaj auto", "m and m", "grasim") or every core company token
 * ("bajaj" + "auto"). One shared token is not enough — that is how
 * Bajaj Finance leaked into Bajaj Auto's news.
 */
export function isStockArticleTitle(title: string, symbol: string, name: string): boolean {
  const words = newsWords(title);
  const hit = identityHit(words, ` ${words.join(' ')} `, identityOf({ symbol, name }));
  return hit.symbolHit || hit.coreHit;
}

export type ArticleKind = 'stock' | 'sector' | null;

function articleKindWords(
  words: string[],
  padded: string,
  selfId: Identity,
  candidates: Identity[],
): ArticleKind {
  const selfHit = identityHit(words, padded, selfId);
  if (selfHit.symbolHit) return 'stock';
  // Two or more distinct core tokens ("bank" + "maharashtra") are a strong
  // self identity. A single-token company elsewhere ("Maharashtra Corporation",
  // "B. D. Industries (Pune)") must not veto that headline for the company it
  // actually names.
  if (selfHit.coreHit && selfId.coreTokens.length >= 2) return 'stock';

  let peerHit = false;
  const wordSet = new Set(words);
  for (const otherId of candidates) {
    if (otherId.symbol === selfId.symbol) continue;
    const phrase = otherId.symbolWords.join(' ');
    const symbolHit = phrase.length > 0 && padded.includes(` ${phrase} `);
    let present = 0;
    for (const tok of otherId.coreTokens) if (wordSet.has(tok)) present += 1;
    const looseHit = present >= Math.min(2, otherId.coreTokens.length) && present > 0;
    if (!symbolHit && !looseHit) continue;
    if (selfId.sector && otherId.sector && otherId.sector !== selfId.sector) return null;
    peerHit = true;
  }

  if (selfHit.coreHit) return 'stock';
  return peerHit ? 'sector' : null;
}

/**
 * Classify a headline for one stock's news list:
 * - 'stock'  — about this company (symbol phrase, or all core tokens)
 * - 'sector' — about a same-sector peer company
 * - null     — about another sector's company, or no company at all
 *              (generic market roundups, index recaps)
 * A different-sector company match wins over a weak self match, so
 * "Mahindra Lifespaces" never counts as M&M news.
 */
export function articleKind(
  title: string,
  self: NewsIdentityInput,
  candidates: NewsIdentityInput[],
): ArticleKind {
  const words = newsWords(title);
  const padded = ` ${words.join(' ')} `;
  return articleKindWords(words, padded, identityOf(self), candidates.map(identityOf));
}

interface NewsIndex {
  bySymbol: Map<string, Identity>;
  byToken: Map<string, Identity[]>;
}

// Tokenising 5,000+ companies for every symbol in news.json was the biggest
// main-thread stall on Screener/Insights. Reuse the identity/token index while
// the instruments array is unchanged.
let indexedInstruments: NewsIdentityInput[] | null = null;
let indexedValue: NewsIndex | null = null;

function newsIndex(instruments: NewsIdentityInput[]): NewsIndex {
  if (indexedInstruments === instruments && indexedValue) return indexedValue;
  const bySymbol = new Map<string, Identity>();
  const byToken = new Map<string, Identity[]>();
  for (const inst of instruments) {
    const id = identityOf(inst);
    bySymbol.set(id.symbol, id);
    const tokens = new Set([...id.coreTokens, ...id.symbolWords.filter((t) => t.length > 2)]);
    for (const tok of tokens) {
      const arr = byToken.get(tok);
      if (arr) arr.push(id);
      else byToken.set(tok, [id]);
    }
  }
  indexedInstruments = instruments;
  indexedValue = { bySymbol, byToken };
  return indexedValue;
}

function dedupeNewestFirst<T extends { title: string; publishedAt?: string }>(articles: T[]): T[] {
  const seen = new Set<string>();
  const out: T[] = [];
  for (const a of articles) {
    if (!a?.title) continue;
    const key = newsWords(a.title).join(' ');
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(a);
  }
  return out.sort((a, b) => {
    const ta = Date.parse(a.publishedAt ?? '') || 0;
    const tb = Date.parse(b.publishedAt ?? '') || 0;
    return tb - ta;
  });
}

/**
 * Keep only this stock's (and its sector peers') articles, deduped by headline
 * and newest first. `instruments` supplies company names/sectors. When the
 * instrument list has not loaded this symbol's metadata yet (e.g. the universe
 * request is still in flight), do not drop the server-filtered bucket — news.ts
 * already strips headlines that belong to another company.
 */
export function filterRelevantNews<T extends { title: string; publishedAt?: string }>(
  articles: T[],
  symbol: string,
  instruments: NewsIdentityInput[],
): T[] {
  if (!articles.length) return [];
  const wanted = symbol.trim().toUpperCase();
  const index = newsIndex(instruments);
  const self = index.bySymbol.get(wanted);
  if (!self) return dedupeNewestFirst(articles);

  const seen = new Set<string>();
  const out: T[] = [];
  for (const a of articles) {
    if (!a?.title) continue;
    const words = newsWords(a.title);
    const padded = ` ${words.join(' ')} `;
    const candidates = new Map<string, Identity>();
    for (const w of words) {
      for (const id of index.byToken.get(w) ?? []) candidates.set(id.symbol, id);
    }
    if (articleKindWords(words, padded, self, [...candidates.values()]) == null) continue;
    const key = words.join(' ');
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(a);
  }

  return out.sort((a, b) => {
    const ta = Date.parse(a.publishedAt ?? '') || 0;
    const tb = Date.parse(b.publishedAt ?? '') || 0;
    return tb - ta;
  });
}

/**
 * Merge the published per-stock feed (Google News + X/Twitter + direct
 * publisher feeds) with the live relay feed without dropping either source.
 * Dedupes by headline, newest first; when both carry the same headline the
 * earlier list wins (pass the published feed first so its direct X/publisher
 * metadata is kept).
 */
export function mergeNewsFeeds<T extends { title: string; publishedAt?: string }>(
  ...lists: T[][]
): T[] {
  const all = lists.flat().filter((a) => a?.title);
  all.sort((a, b) => {
    const ta = Date.parse(a.publishedAt ?? '') || 0;
    const tb = Date.parse(b.publishedAt ?? '') || 0;
    return tb - ta;
  });
  const seen = new Set<string>();
  const out: T[] = [];
  for (const a of all) {
    const key = newsWords(a.title).join(' ');
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(a);
  }
  return out;
}

export type { NewsArticle };
