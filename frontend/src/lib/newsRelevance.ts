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
  const selfId = identityOf(self);
  const selfHit = identityHit(words, padded, selfId);
  if (selfHit.symbolHit) return 'stock';

  let peerHit = false;
  for (const other of candidates) {
    if (other.symbol.toUpperCase() === selfId.symbol) continue;
    const otherId = identityOf(other);
    const hit = identityHit(words, padded, otherId);
    if (!hit.symbolHit && !hit.looseHit) continue;
    if (selfId.sector && otherId.sector && otherId.sector !== selfId.sector) return null;
    peerHit = true;
  }

  if (selfHit.coreHit) return 'stock';
  return peerHit ? 'sector' : null;
}

/**
 * Keep only this stock's (and its sector peers') articles, deduped by headline
 * and newest first. `instruments` supplies company names/sectors; without a
 * matching instrument the symbol itself is the identity.
 */
export function filterRelevantNews<T extends { title: string; publishedAt?: string }>(
  articles: T[],
  symbol: string,
  instruments: NewsIdentityInput[],
): T[] {
  const wanted = symbol.trim().toUpperCase();
  const selfInst = instruments.find((i) => i.symbol.toUpperCase() === wanted);
  const self: NewsIdentityInput = selfInst ?? { symbol: wanted, name: wanted, sector: '' };

  // Index other companies by their discriminating tokens so each headline only
  // checks companies it could actually be about.
  const byToken = new Map<string, NewsIdentityInput[]>();
  for (const inst of instruments) {
    if (inst.symbol.toUpperCase() === wanted) continue;
    const id = identityOf(inst);
    for (const tok of new Set([...id.coreTokens, ...id.symbolWords.filter((t) => t.length > 2)])) {
      const arr = byToken.get(tok) ?? [];
      arr.push(inst);
      byToken.set(tok, arr);
    }
  }

  const seen = new Set<string>();
  const out: T[] = [];
  for (const a of articles) {
    if (!a?.title) continue;
    const words = newsWords(a.title);
    const candidates = new Map<string, NewsIdentityInput>();
    for (const w of words) {
      for (const inst of byToken.get(w) ?? []) candidates.set(inst.symbol.toUpperCase(), inst);
    }
    if (articleKind(a.title, self, [...candidates.values()]) == null) continue;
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

export type { NewsArticle };
