// X (Twitter) news for the website — major business channels break stories
// on X first, hours before the same item reaches Google News RSS.
//
// Sources, in priority order (all unauthenticated, no cookies, no logged-in
// session — see docs/devops/SCRAPING-POLICY.md):
//   1. Official X API v2 recent search, when X_BEARER_TOKEN is set
//      (pay-per-use at current pricing; one search call covers all handles).
//   2. X's public syndication/embed endpoints — the unauthenticated payload
//      behind embedded timelines on third-party sites. Heavily rate-limited
//      and frequently empty from datacenter IPs, so it is best-effort only.
//   3. A rotating pool of public Nitter RSS mirrors (X_NITTER_INSTANCES),
//      tried per handle with consecutive-failure health tracking — mirrors
//      flap between 429/bot-check/healthy minute to minute, so no single
//      mirror is ever load-bearing. Mirrors the X site never sees us.
//
// A post becomes website news two ways:
//   - matched to covered symbols (cashtag, hashtag, or the strict company
//     identity in frontend/src/lib/newsRelevance.ts) it merges into
//     news.json's per-symbol buckets via scripts/ci/news.ts;
//   - either way it lands in frontend/public/x-news.json (7-day window) so
//     macro breaking posts with no single symbol still reach the dashboard.
//
// Env knobs:
//   X_BEARER_TOKEN        official API bearer token (GitHub secret)
//   X_SYNDICATION=0       skip the syndication/embed source entirely
//   X_NEWS=0              disable X collection inside news.ts
//   X_HANDLES             comma list replacing the curated handle list
//   X_NITTER_INSTANCES    comma list of mirror base URLs
//   X_MAX_PER_HANDLE      posts kept per handle per run (default 60)
//   X_GAP_MS              pacing between mirror requests (default 350)

import { mkdirSync, readFileSync, writeFileSync } from 'fs';
import { join } from 'path';
import { newsWords } from '../../frontend/src/lib/newsRelevance.js';

const UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0 Safari/537.36';
const FETCH_TIMEOUT_MS = 12_000;
const KEEP_DAYS = 7;
const MAX_ITEMS = 400;

export interface XHandle {
  handle: string;
  name: string;
}

export const X_HANDLES: XHandle[] = [
  { handle: 'CNBCTV18Live', name: 'CNBC-TV18' },
  { handle: 'ETNOWlive', name: 'ET NOW' },
  { handle: 'ETMarkets', name: 'ETMarkets' },
  { handle: 'EconomicTimes', name: 'Economic Times' },
  { handle: 'moneycontrolcom', name: 'Moneycontrol' },
  { handle: 'NDTVProfit', name: 'NDTV Profit' },
  { handle: 'ZeeBusiness', name: 'Zee Business' },
  { handle: 'livemint', name: 'Mint' },
  { handle: 'bsindia', name: 'Business Standard' },
  { handle: 'ForbesIndia', name: 'Forbes India' },
  { handle: 'TOIBusiness', name: 'TOI Business' },
  { handle: 'BSEIndia', name: 'BSE India' },
  { handle: 'NSEIndia', name: 'NSE India' },
  { handle: 'business', name: 'Bloomberg' },
  { handle: 'BloombergTV', name: 'Bloomberg TV' },
  { handle: 'Reuters', name: 'Reuters' },
];

export type XPostSource = 'x-api' | 'x-syndication' | 'x-nitter-rss';

export interface XPost {
  id: string;
  handle: string;
  name: string;
  /** Cleaned post text used as the headline (URLs stripped, # kept off hashtags). */
  text: string;
  url: string;
  expandedUrl?: string;
  publishedAt: string;
  source: XPostSource;
}

/** news.json Article shape plus X provenance. */
export interface XNewsArticle {
  title: string;
  source: string;
  sourceUrl?: string;
  url: string;
  publishedAt: string;
  symbol: string;
  via: 'x';
  handle: string;
}

export interface XNewsItem extends Omit<XNewsArticle, 'symbol'> {
  id: string;
  symbols: string[];
  expandedUrl?: string;
}

const MARKET_RE =
  /\b(nifty|bank ?nifty|fin ?nifty|sensex|midcap|smallcap|rbi|sebi|budget|fii|dii|crude|rupee|inflation|repo rate|stock market|share market|market cap|ipo|listing gain|block deal|bulk deal|dividend|buyback|results?|earnings|q[1-4] (?:fy)?|sensex)\b/i;

const INDIA_HINT_RE = /\b(india|indian|nifty|sensex|bse|nse|rbi|sebi|rupee|dalal|bank ?nifty)\b/i;

/** Global wires firehose mostly non-India news; require an India hook. */
const GLOBAL_HANDLES = new Set(['reuters', 'business', 'bloombergTV'.toLowerCase()]);

/**
 * Company-name tokens that appear in ordinary English headlines. A
 * single-token company identity built on one of these ("3M India" -> india,
 * "JM Financial" -> financial, "Deep Industries" -> deep) matches unrelated
 * posts under the loose core-token rule, so the X matcher additionally
 * requires the contiguous full-name phrase (see isStrongTitleMatch).
 */
const COMMON_NAME_TOKENS = new Set([
  'india', 'indian', 'financial', 'finance', 'bank', 'banking', 'deep',
  'national', 'global', 'general', 'united', 'first', 'prime', 'capital',
]);

function decodeEntities(s: string): string {
  return s
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, n: string) => String.fromCodePoint(Number(n)))
    .replace(/&amp;/g, '&');
}

/** True for URLs whose parsed hostname is not X/Twitter itself. */
export function isOffXUrl(url: string): boolean {
  try {
    const host = new URL(url).hostname.replace(/^www\./, '');
    return host !== 'x.com' && host !== 'twitter.com' && host !== 't.co';
  } catch {
    return false;
  }
}

/** First off-X URL in a post: the article the channel is actually pointing at. */
export function firstExternalUrl(text: string): string | undefined {
  for (const m of text.matchAll(/https?:\/\/[^\s<>"']+/g)) {
    const url = m[0].replace(/[).,;:]+$/, '');
    try {
      const host = new URL(url).hostname.replace(/^(www\.|mobile\.)/, '');
      if (host === 't.co' || host === 'x.com' || host === 'twitter.com') continue;
      return url;
    } catch {
      continue;
    }
  }
  return undefined;
}

/** Post text -> headline: drop URLs, leading RT, hashtag hashes, squash space. */
export function cleanHeadline(raw: string): string {
  let s = decodeEntities(raw).replace(/^RT\s+@\w+:\s*/, '').replace(/^Pinned:\s*/i, '');
  s = s.replace(/https?:\/\/[^\s<>"']+/g, ' ');
  s = s.replace(/#(\w)/g, '$1');
  s = s.replace(/\s+/g, ' ').trim();
  if (s.length > 320) s = `${s.slice(0, 317).trimEnd()}…`;
  return s;
}

function isoTime(v: unknown): string | null {
  if (typeof v !== 'string' || !v) return null;
  const t = Date.parse(v);
  return Number.isFinite(t) ? new Date(t).toISOString() : null;
}

function postFromParts(
  id: string,
  handle: string,
  name: string,
  rawText: string,
  publishedAtRaw: unknown,
  source: XPostSource,
  expandedHint?: string,
): XPost | null {
  const text = cleanHeadline(rawText);
  const publishedAt = isoTime(publishedAtRaw);
  if (!id || !handle || text.length < 20 || !publishedAt) return null;
  const expandedUrl = decodeEntities(expandedHint || firstExternalUrl(rawText) || '') || undefined;
  return {
    id,
    handle,
    name,
    text,
    url: `https://x.com/${handle}/status/${id}`,
    ...(expandedUrl ? { expandedUrl } : {}),
    publishedAt,
    source,
  };
}

// ---------------------------------------------------------------------------
// Parsers (pure — fixture-tested in x-news.test.ts)
// ---------------------------------------------------------------------------

export function parseNitterRss(xml: string, handle: string, name: string): XPost[] {
  const out: XPost[] = [];
  for (const item of xml.match(/<item>[\s\S]*?<\/item>/g) ?? []) {
    const title = item.match(/<title>([\s\S]*?)<\/title>/)?.[1];
    const date = item.match(/<pubDate>([^<]*?)<\/pubDate>/)?.[1];
    const guid = item.match(/<guid[^>]*>([^<]*?)<\/guid>/)?.[1]?.trim();
    const link = item.match(/<link>([^<]*?)<\/link>/)?.[1]?.trim();
    const creator = item.match(/<dc:creator>([^<]*)<\/dc:creator>/)?.[1]?.replace(/^@/, '').trim();
    if (!title || !date) continue;
    // A retweet's creator is the original author, not the channel we polled.
    if (creator && creator.toLowerCase() !== handle.toLowerCase()) continue;
    if (/^\s*RT\s+@/i.test(decodeEntities(title))) continue;
    const id = guid || link?.match(/\/status\/(\d+)/)?.[1] || '';
    const post = postFromParts(id, handle, name, title, date, 'x-nitter-rss');
    if (post) out.push(post);
  }
  return out;
}

interface ApiTweet {
  id?: string;
  text?: string;
  created_at?: string;
  author_id?: string;
  entities?: { urls?: { expanded_url?: string; url?: string }[] };
}
interface ApiUser {
  id?: string;
  username?: string;
  name?: string;
}

export function parseXApiSearch(data: unknown, names: Map<string, string>): XPost[] {
  const root = (data ?? {}) as { data?: ApiTweet[]; includes?: { users?: ApiUser[] } };
  const users = new Map<string, ApiUser>();
  for (const u of root.includes?.users ?? []) if (u.id) users.set(u.id, u);
  const out: XPost[] = [];
  for (const t of root.data ?? []) {
    const author = t.author_id ? users.get(t.author_id) : undefined;
    const handle = author?.username;
    if (!t.id || !t.text || !handle) continue;
    const expanded = t.entities?.urls?.find((u) => u.expanded_url)?.expanded_url;
    const post = postFromParts(
      t.id,
      handle,
      names.get(handle.toLowerCase()) ?? author?.name ?? handle,
      t.text,
      t.created_at,
      'x-api',
      expanded && isOffXUrl(expanded) ? expanded : undefined,
    );
    if (post) out.push(post);
  }
  return out;
}

function collectSyndicationTweets(
  node: unknown,
  handle: string,
  name: string,
  out: XPost[],
  seen: Set<string>,
  depth: number,
): void {
  if (depth > 12 || node === null || typeof node !== 'object') return;
  if (Array.isArray(node)) {
    for (const child of node) collectSyndicationTweets(child, handle, name, out, seen, depth + 1);
    return;
  }
  const rec = node as Record<string, any>;
  const legacy = rec.legacy as Record<string, any> | undefined;
  const id = (legacy?.id_str as string) || rec.id_str || rec.rest_id || '';
  const text = (legacy?.full_text as string) || (legacy?.text as string) || rec.full_text || rec.text;
  if (id && text) {
    const authorName =
      rec.core?.user_results?.result?.legacy?.screen_name ||
      rec.user?.screen_name ||
      rec.author?.screen_name ||
      '';
    if (!authorName || authorName.toLowerCase() === handle.toLowerCase()) {
      const created = legacy?.created_at || rec.created_at;
      const expanded = (legacy?.entities?.urls ?? rec.entities?.urls)?.find(
        (u: any) => u?.expanded_url,
      )?.expanded_url as string | undefined;
      const post = postFromParts(String(id), handle, name, String(text), created, 'x-syndication', expanded);
      if (post && !seen.has(post.id)) {
        seen.add(post.id);
        out.push(post);
      }
    }
  }
  for (const child of Object.values(rec)) collectSyndicationTweets(child, handle, name, out, seen, depth + 1);
}

/**
 * X's syndication/embed payloads: either raw JSON (cdn.syndication.twimg.com)
 * or an HTML page carrying a __NEXT_DATA__ / __INITIAL_STATE__ JSON blob
 * (syndication.twitter.com). Defensive walk — the shape is undocumented and
 * changes without notice, so anything unrecognised simply yields no posts.
 */
export function parseSyndicationTimeline(body: string, handle: string, name: string): XPost[] {
  if (!body || body.length < 40) return [];
  const candidates: string[] = [];
  const nextData = body.match(/<script[^>]*id="__NEXT_DATA__"[^>]*>([\s\S]*?)<\/script>/)?.[1];
  if (nextData) candidates.push(nextData);
  const initial = body.match(/__INITIAL_STATE__\s*=\s*(\{[\s\S]*?\});?\s*<\/script>/);
  if (initial) candidates.push(initial[1]);
  candidates.push(body.trim());
  const out: XPost[] = [];
  const seen = new Set<string>();
  for (const candidate of candidates) {
    try {
      const parsed = JSON.parse(candidate) as unknown;
      const before = out.length;
      collectSyndicationTweets(parsed, handle, name, out, seen, 0);
      if (out.length > before) break;
    } catch {
      continue;
    }
  }
  return out;
}

// ---------------------------------------------------------------------------
// Symbol matching (cashtag / hashtag / strict company identity)
// ---------------------------------------------------------------------------

export function buildSymbolIndex(wanted: Map<string, string>): Map<string, string[]> {
  const index = new Map<string, string[]>();
  for (const [symbol, name] of wanted) {
    const tokens = new Set([...newsWords(symbol), ...newsWords(name)].filter((t) => t.length > 2));
    for (const token of tokens) {
      const arr = index.get(token) ?? [];
      arr.push(symbol);
      index.set(token, arr);
    }
  }
  return index;
}

const NAME_STOP = new Set(['of', 'the', 'and', 'a', 'an', 'ltd', 'limited']);
const TITLE_STOP = new Set(['of', 'the', 'and', 'a', 'an', 'to', 'in', 'on', 'for']);

/**
 * Stronger than isStockArticleTitle for the X firehose. The loose rule
 * accepts any headline containing every core company token, which for
 * single-token identities ("3M India" -> ["india"], "JM Financial" ->
 * ["financial"], "Deep Industries" -> ["deep"]) matches unrelated posts.
 * Require instead: the symbol phrase itself, or the contiguous full-name
 * phrase, or a single distinctive (non-common-word) name token.
 */
export function isStrongTitleMatch(title: string, symbol: string, name: string): boolean {
  const words = newsWords(title);
  // Symbol written as a symbol: uppercase ticker ($TCS, "BEL rise") or a
  // CamelCase one-word form (HDFCBank). A lowercase dictionary word that
  // merely equals the symbol ("remain persistent", "trial spectrum") is
  // prose, not a mention — symbols collide with English words often.
  const upperSymbol = symbol.toUpperCase().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  if (new RegExp(`\\b${upperSymbol}\\b`).test(title)) return true;
  const symLower = symbol.toLowerCase().replace(/[^a-z0-9]/g, '');
  if (symLower.length >= 5) {
    for (const word of title.split(/[^A-Za-z0-9&-]+/)) {
      if (
        word.length >= 5 &&
        /[A-Z]/.test(word) &&
        word.toLowerCase().replace(/[^a-z0-9]/g, '') === symLower
      ) {
        return true;
      }
    }
  }

  // Dedupe consecutive repeats: "Mahindra & Mahindra" is one distinctive token.
  const nameSeq = newsWords(name)
    .filter((t) => !NAME_STOP.has(t))
    .filter((t, i, arr) => i === 0 || t !== arr[i - 1]);
  if (!nameSeq.length) return false;
  const titleSeq = words.filter((t) => !TITLE_STOP.has(t));
  const phrase = ` ${nameSeq.join(' ')} `;
  if (!` ${titleSeq.join(' ')} `.includes(phrase)) return false;
  if (nameSeq.length >= 2) return true;
  return !COMMON_NAME_TOKENS.has(nameSeq[0]);
}

export function matchSymbolsForText(
  text: string,
  wanted: Map<string, string>,
  index?: Map<string, string[]>,
): string[] {
  const idx = index ?? buildSymbolIndex(wanted);
  const found = new Set<string>();
  for (const m of text.matchAll(/\$([A-Za-z][A-Za-z0-9&-]{0,19})/g)) {
    const sym = m[1].toUpperCase().replace(/\.(NS|BO)$/, '');
    if (wanted.has(sym)) found.add(sym);
  }
  for (const m of text.matchAll(/#([A-Za-z][A-Za-z0-9]{1,19})\b/g)) {
    const sym = m[1].toUpperCase();
    if (sym.length >= 3 && wanted.has(sym)) found.add(sym);
  }
  const candidates = new Set<string>();
  for (const word of newsWords(text)) {
    for (const sym of idx.get(word) ?? []) candidates.add(sym);
  }
  for (const sym of candidates) {
    if (found.has(sym)) continue;
    const name = wanted.get(sym);
    if (name && isStrongTitleMatch(text, sym, name)) found.add(sym);
  }
  return [...found].sort();
}

/** Worth publishing standalone: matched to a symbol, or clearly market news. */
export function isMarketPost(text: string, symbols: string[], handle?: string): boolean {
  if (symbols.length > 0) return true;
  if (!MARKET_RE.test(text)) return false;
  if (handle && GLOBAL_HANDLES.has(handle.toLowerCase())) return INDIA_HINT_RE.test(text);
  return true;
}

export function postToArticle(post: XPost, symbol: string): XNewsArticle {
  return {
    title: post.text,
    source: `X · ${post.name} (@${post.handle})`,
    ...(post.expandedUrl ? { sourceUrl: post.expandedUrl } : {}),
    url: post.url,
    publishedAt: post.publishedAt,
    symbol,
    via: 'x',
    handle: post.handle,
  };
}

export function postToCoreItem(post: XPost, symbols: string[]): XNewsItem {
  const { symbol: _drop, ...rest } = postToArticle(post, symbols[0] ?? '');
  return {
    ...rest,
    id: post.id,
    symbols,
    ...(post.expandedUrl ? { expandedUrl: post.expandedUrl } : {}),
  };
}

// ---------------------------------------------------------------------------
// Fetching
// ---------------------------------------------------------------------------

export function configuredHandles(): XHandle[] {
  const raw = process.env.X_HANDLES?.trim();
  if (!raw) return X_HANDLES;
  const known = new Map(X_HANDLES.map((h) => [h.handle.toLowerCase(), h.name]));
  return raw
    .split(',')
    .map((h) => h.trim().replace(/^@/, ''))
    .filter((h) => /^[A-Za-z0-9_]{2,20}$/.test(h))
    .map((handle) => ({ handle, name: known.get(handle.toLowerCase()) ?? handle }));
}

/**
 * Default RSS-mirror pool, ordered by last-verified liveness. Public
 * instances flap minute-to-minute (429s, bot-check pages, suspended
 * backend accounts), so the pool needs spares: ruf.st + xcopy.uk returned
 * full RSS feeds in the latest live probe, netbub/teapawt were 429ing that
 * day but are historically reliable (teapawt's operator explicitly allows
 * scraping its instances), and mizuki.st mirrors the ruf.st service.
 * Override with X_NITTER_INSTANCES.
 */
export const DEFAULT_MIRRORS = [
  'https://ruf.st',
  'https://xcopy.uk',
  'https://nitter.netbub.com',
  'https://teapawt.org',
  'https://nitter.mizuki.st',
];

export function configuredMirrors(): string[] {
  const raw = process.env.X_NITTER_INSTANCES?.trim();
  const list = (raw ? raw.split(',') : DEFAULT_MIRRORS)
    .map((s) => s.trim().replace(/\/+$/, ''))
    .filter(Boolean);
  return list.length ? list : [...DEFAULT_MIRRORS];
}

/**
 * Consecutive-failure health per mirror. A single 429 or bot-check page
 * must not retire a mirror for the whole run (they recover minutes later);
 * three consecutive failures do. Any success resets the count.
 */
export class MirrorHealth {
  private failures = new Map<string, number>();

  constructor(mirrors: string[]) {
    for (const mirror of mirrors) this.failures.set(mirror, 0);
  }

  recordSuccess(mirror: string): void {
    this.failures.set(mirror, 0);
  }

  recordFailure(mirror: string): void {
    this.failures.set(mirror, (this.failures.get(mirror) ?? 0) + 1);
  }

  isDead(mirror: string): boolean {
    return (this.failures.get(mirror) ?? 0) >= 3;
  }
}

/** Rotate the pool so consecutive handles start on different mirrors. */
export function rotateMirrors<T>(mirrors: T[], start: number): T[] {
  if (!mirrors.length) return [];
  const offset = ((start % mirrors.length) + mirrors.length) % mirrors.length;
  return [...mirrors.slice(offset), ...mirrors.slice(0, offset)];
}

async function fetchText(url: string, headers: Record<string, string>): Promise<{ status: number; body: string }> {
  const res = await fetch(url, {
    headers: { 'User-Agent': UA, ...headers },
    signal: AbortSignal.timeout(Number(process.env.X_TIMEOUT_MS ?? FETCH_TIMEOUT_MS) || FETCH_TIMEOUT_MS),
  });
  return { status: res.status, body: res.ok ? await res.text() : '' };
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function fetchViaApi(handles: XHandle[]): Promise<XPost[]> {
  const token = process.env.X_BEARER_TOKEN?.trim();
  if (!token) return [];
  const query = `(${handles.map((h) => `from:${h.handle}`).join(' OR ')}) -is:retweet -is:reply`;
  if (query.length > 512) {
    console.warn(`x-news: api query too long (${query.length} chars), skipping official API`);
    return [];
  }
  const names = new Map(handles.map((h) => [h.handle.toLowerCase(), h.name]));
  const out: XPost[] = [];
  let nextToken: string | undefined;
  for (let page = 0; page < 2; page += 1) {
    const url =
      'https://api.x.com/2/tweets/search/recent?' +
      new URLSearchParams({
        query,
        max_results: '100',
        'tweet.fields': 'created_at,entities',
        expansions: 'author_id',
        'user.fields': 'username,name',
        ...(nextToken ? { next_token: nextToken } : {}),
      });
    try {
      const res = await fetch(url, {
        headers: { Authorization: `Bearer ${token}`, 'User-Agent': UA },
        signal: AbortSignal.timeout(Number(process.env.X_TIMEOUT_MS ?? FETCH_TIMEOUT_MS) || FETCH_TIMEOUT_MS),
      });
      if (!res.ok) {
        console.warn(`x-news: official API HTTP ${res.status} (page ${page + 1}), falling back`);
        return out;
      }
      const data = (await res.json()) as { meta?: { next_token?: string } };
      out.push(...parseXApiSearch(data, names));
      nextToken = data.meta?.next_token;
      if (!nextToken) break;
    } catch (err) {
      console.warn(`x-news: official API failed (${err instanceof Error ? err.message : err}), falling back`);
      return out;
    }
  }
  return out;
}

async function fetchViaSyndication(handles: XHandle[], gapMs: number, perHandle: number): Promise<XPost[]> {
  if (process.env.X_SYNDICATION === '0') return [];
  const out: XPost[] = [];
  let failures = 0;
  for (const { handle, name } of handles) {
    if (failures >= 3) break; // circuit-breaker: endpoint is gated/429 from this IP
    let got: XPost[] = [];
    for (const url of [
      `https://cdn.syndication.twimg.com/timeline/profile?screen_name=${encodeURIComponent(handle)}&lang=en`,
      `https://syndication.twitter.com/srv/timeline-profile/screen-name/${encodeURIComponent(handle)}`,
    ]) {
      try {
        const { status, body } = await fetchText(url, { Accept: 'text/html,application/json,*/*' });
        if (status === 200 && body) got = parseSyndicationTimeline(body, handle, name);
      } catch {
        got = [];
      }
      if (got.length) break;
    }
    if (got.length) {
      failures = 0;
      out.push(...got.slice(0, perHandle));
    } else {
      failures += 1;
    }
    await sleep(gapMs);
  }
  return out;
}

async function fetchViaMirrors(handles: XHandle[], gapMs: number, perHandle: number): Promise<XPost[]> {
  const mirrors = configuredMirrors();
  const health = new MirrorHealth(mirrors);
  const out: XPost[] = [];

  // One pass over the pool in rotated order: handles spread their first
  // attempt across mirrors instead of hammering the first one until it
  // rate-limits, and a flapping mirror only drops out after three
  // consecutive failures (see MirrorHealth).
  const tryHandle = async (handle: string, name: string, start: number): Promise<XPost[]> => {
    for (const mirror of rotateMirrors(mirrors, start)) {
      if (health.isDead(mirror)) continue;
      try {
        const { status, body } = await fetchText(`${mirror}/${encodeURIComponent(handle)}/rss`, {
          Accept: 'application/rss+xml,application/xml,*/*',
        });
        const got = status === 200 && body ? parseNitterRss(body, handle, name) : [];
        if (got.length) {
          health.recordSuccess(mirror);
          return got;
        }
        health.recordFailure(mirror);
      } catch {
        health.recordFailure(mirror);
      }
    }
    return [];
  };

  for (let idx = 0; idx < handles.length; idx += 1) {
    const { handle, name } = handles[idx];
    let got = await tryHandle(handle, name, idx);
    if (!got.length) {
      // Transient 429/bot-check pass: one paced retry before giving up on
      // this handle for the run (the previous 7-day window still carries it).
      await sleep(gapMs * 2);
      got = await tryHandle(handle, name, idx);
    }
    out.push(...got.slice(0, perHandle));
    await sleep(gapMs);
  }
  return out;
}

/**
 * Timeline mirrors include pinned posts that can be years old. Everything
 * downstream (news.json buckets, x-news.json) is a 7-day window, so drop
 * older posts at fetch time rather than letting them into per-symbol lists.
 */
export function withinWindow(posts: XPost[], now = Date.now()): XPost[] {
  const cutoff = now - KEEP_DAYS * 86_400_000;
  return posts.filter((p) => Date.parse(p.publishedAt) >= cutoff);
}

export async function fetchXPosts(): Promise<XPost[]> {
  const handles = configuredHandles();
  const gapMs = Math.max(0, Number(process.env.X_GAP_MS ?? 350) || 0);
  const perHandle = Math.max(1, Number(process.env.X_MAX_PER_HANDLE ?? 60) || 60);

  const byId = new Map<string, XPost>();
  const merge = (posts: XPost[]) => {
    for (const p of posts) if (!byId.has(p.id)) byId.set(p.id, p);
  };
  const countFor = (handle: string) =>
    [...byId.values()].filter((p) => p.handle.toLowerCase() === handle.toLowerCase()).length;
  const debug = process.env.X_DEBUG === '1';
  // Per-handle fallback: a handle the syndication endpoint refuses still
  // gets its RSS-mirror posts, and a thin syndication result is topped up.
  // Handles with zero posts from a source are the ones retried downstream.
  const thinHandles = (min: number) => handles.filter((h) => countFor(h.handle) < min);

  merge(await fetchViaApi(handles));
  if (debug) console.warn(`x-news: api -> ${byId.size} posts`);
  if (thinHandles(1).length) merge(await fetchViaSyndication(thinHandles(1), gapMs, perHandle));
  if (debug) console.warn(`x-news: syndication -> ${byId.size} posts`);
  if (thinHandles(3).length) merge(await fetchViaMirrors(thinHandles(3), gapMs, perHandle));
  if (debug) {
    for (const h of handles) console.warn(`x-news: @${h.handle} -> ${countFor(h.handle)} posts`);
  }

  return withinWindow([...byId.values()]).sort((a, b) => b.publishedAt.localeCompare(a.publishedAt));
}

// ---------------------------------------------------------------------------
// Standalone CLI: refresh frontend/public/x-news.json on its own
// (scripts/ci/news.ts is the canonical path inside automation runs).
// ---------------------------------------------------------------------------

const X_NEWS_FILE = join(process.cwd(), 'frontend', 'public', 'x-news.json');

export function mergeXItems(
  previous: XNewsItem[],
  fresh: XNewsItem[],
  now = Date.now(),
): XNewsItem[] {
  const cutoff = now - KEEP_DAYS * 86_400_000;
  const byId = new Map<string, XNewsItem>();
  for (const item of [...previous, ...fresh]) {
    const t = Date.parse(item.publishedAt);
    if (!item.id || !item.url || !item.title || !Number.isFinite(t) || t < cutoff) continue;
    byId.set(item.id, item);
  }
  return [...byId.values()]
    .sort((a, b) => b.publishedAt.localeCompare(a.publishedAt))
    .slice(0, MAX_ITEMS);
}

async function main(): Promise<void> {
  const previous: XNewsItem[] = [];
  try {
    const prev = JSON.parse(readFileSync(X_NEWS_FILE, 'utf8')) as { items?: XNewsItem[] };
    if (Array.isArray(prev.items)) previous.push(...prev.items);
  } catch {
    // missing or corrupt previous file — start from an empty window
  }

  const wanted = new Map<string, string>();
  const analysisPath = join(process.cwd(), 'frontend', 'public', 'analysis.json');
  try {
    const a = JSON.parse(readFileSync(analysisPath, 'utf8')) as { stocks?: Record<string, { name?: string }> };
    for (const [sym, e] of Object.entries(a.stocks ?? {})) {
      wanted.set(sym.toUpperCase(), typeof e?.name === 'string' ? e.name : sym);
    }
  } catch {
    // matching falls back to cashtags only
  }
  const index = buildSymbolIndex(wanted);

  // Recompute carried-over matches so matcher fixes apply immediately
  // instead of lingering for the rest of the 7-day window.
  if (wanted.size) {
    for (const item of previous) item.symbols = matchSymbolsForText(item.title, wanted, index);
  }

  const posts = await fetchXPosts();
  const fresh = posts
    .map((p) => postToCoreItem(p, matchSymbolsForText(p.text, wanted, index)))
    .filter((item) => isMarketPost(item.title, item.symbols, item.handle));
  const items = mergeXItems(previous, fresh);

  mkdirSync(join(process.cwd(), 'frontend', 'public'), { recursive: true });
  writeFileSync(
    X_NEWS_FILE,
    JSON.stringify({
      generatedAt: new Date().toISOString(),
      source: 'x',
      handles: configuredHandles(),
      items,
    }),
  );
  const matched = items.filter((i) => i.symbols.length).length;
  console.log(
    `x-news: ${posts.length} posts fetched, ${fresh.length} market posts, ${items.length} kept in 7d window (${matched} stock-matched)`,
  );
}

const isDirectRun = process.argv[1]?.replace(/\\/g, '/').endsWith('x-news.ts');
if (isDirectRun) {
  main().catch((e) => {
    console.error('x-news failed:', e instanceof Error ? e.message : e);
    process.exitCode = 1;
  });
}
