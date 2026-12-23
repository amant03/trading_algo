// Per-stock news via Google News RSS, plus breaking posts from major
// business channels on X (scripts/ci/x-news.ts -> x-news.json, matched posts
// merged into the per-symbol buckets below).
//
// Every automation run this pulls the latest headlines for each NSE symbol,
// merges them with whatever is already in `frontend/public/news.json`, prunes
// anything older than 7 days and writes the result back. The deployed UI reads
// this file straight off the `automation-data` branch (raw.githubusercontent)
// so news updates every 2 hours during market hours with zero redeploys.
//
// Symbol coverage follows the fundamentals coverage (SEED + whatever is in
// `analysis.json`), so the nightly analysis batch automatically widens the
// news net too. HEADLESS-ness: no DB required — pure Google News RSS.
//
// Symbols are fetched in a persisted round-robin cursor (stored in news.json)
// so every covered stock is refreshed over consecutive runs instead of only
// the first N entries. All RSS rows older than 7 days are dropped on ingest.
//
// Env knobs:
//   NEWS_MAX_SYMBOLS  cap on how many symbols are live-fetched this run
//                     (market-hours runs use a smaller slice than the nightly run)

import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'fs';
import { join } from 'path';
import { INSTRUMENTS as SEED } from '../../services/shared/src/instruments-data.js';
import { isStockArticleTitle } from '../../frontend/src/lib/newsRelevance.js';
import {
  buildSymbolIndex,
  configuredHandles,
  fetchXPosts,
  isMarketPost,
  matchSymbolsForText,
  mergeXItems,
  postToCoreItem,
  type XNewsItem,
} from './x-news.js';
import { isFreshNews, normalizeNewsTitle, rotateSymbols } from './news-core.js';

const NEWS_FILE = join(process.cwd(), 'frontend', 'public', 'news.json');
const X_NEWS_FILE = join(process.cwd(), 'frontend', 'public', 'x-news.json');
const ANALYSIS_FILE = join(process.cwd(), 'frontend', 'public', 'analysis.json');
const KEEP_DAYS = 7;
const PER_SYMBOL = 12;
const FETCH_TIMEOUT_MS = 10_000;
const POOL_SIZE = 8;
const US_UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0 Safari/537.36';

interface Article {
  title: string;
  source: string;
  sourceUrl?: string;
  url: string;
  publishedAt: string; // ISO
  symbol: string;
  /** Set for posts collected from X (scripts/ci/x-news.ts). */
  via?: 'x';
  handle?: string;
}

function decode(s: string): string {
  return s
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&nbsp;/g, ' ');
}

// Relevance lives in frontend/src/lib/newsRelevance.ts: a headline counts as
// this stock's news only when it carries the symbol phrase or every core
// company token. Any-token matching is what put Bajaj Finance stories into
// Bajaj Auto's bucket.

async function fetchRss(query: string): Promise<Article[]> {
  const url =
    'https://news.google.com/rss/search?q=' +
    encodeURIComponent(query) +
    '&hl=en-IN&gl=IN&ceid=IN:en';
  try {
    const res = await fetch(url, {
      headers: { 'User-Agent': US_UA, Accept: 'application/rss+xml' },
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
    });
    if (!res.ok) return [];
    const xml = await res.text();
    const items = xml.match(/<item>[\s\S]*?<\/item>/g) ?? [];
    const out: Article[] = [];
    for (const it of items) {
      const titleM = it.match(/<title>([\s\S]*?)<\/title>/);
      const linkM = it.match(/<link>([\s\S]*?)<\/link>/);
      const dateM = it.match(/<pubDate>([^<]*?)<\/pubDate>/);
      const srcM = it.match(/<source[^>]*>([\s\S]*?)<\/source>/);
      if (!titleM || !linkM) continue;
      const raw = decode(titleM[1].trim());
      if (!raw) continue;
      out.push({
        title: raw.replace(/^Top Stories\s*/, ''),
        source: srcM ? decode(srcM[1].trim()) : 'Google News',
        url: linkM[1].trim(),
        publishedAt: dateM ? new Date(dateM[1]).toISOString() : new Date().toISOString(),
        symbol: '',
      });
    }
    return out;
  } catch {
    return [];
  }
}

async function main(): Promise<void> {
  const previous: Record<string, Article[]> = {};
  let previousCursor = 0;
  if (existsSync(NEWS_FILE)) {
    try {
      const prev = JSON.parse(readFileSync(NEWS_FILE, 'utf8')) as {
        cursor?: number;
        items?: Record<string, Article[]>;
      };
      if (prev.items) Object.assign(previous, prev.items);
      if (typeof prev.cursor === 'number' && Number.isFinite(prev.cursor)) {
        previousCursor = prev.cursor;
      }
    } catch {
      // ignore corrupt previous file
    }
  }

  const cutoff = Date.now() - KEEP_DAYS * 86_400_000;
  const merged: Record<string, Map<string, Article>> = {};

  const pushTo = (sym: string, a: Article) => {
    if (!sym) return;
    const key = normalizeNewsTitle(a.title);
    if (key.length < 12) return;
    if (!isFreshNews(a.publishedAt, cutoff)) return;
    const t = new Date(a.publishedAt).getTime();
    if (!(sym in merged)) merged[sym] = new Map();
    if (!merged[sym].has(key) || t > new Date(merged[sym].get(key)!.publishedAt).getTime()) {
      merged[sym].set(key, { ...a, symbol: sym });
    }
  };

  // seed with previous week of news
  for (const sym of Object.keys(previous)) {
    for (const a of previous[sym]) {
      if (new Date(a.publishedAt).getTime() >= cutoff) pushTo(sym, a);
    }
  }

  // ---- symbol universe: SEED + every symbol the analyst model covers ------
  const wanted = new Map<string, string>(); // symbol -> name
  for (const s of SEED) wanted.set(s.symbol, s.name);
  if (existsSync(ANALYSIS_FILE)) {
    try {
      const a = JSON.parse(readFileSync(ANALYSIS_FILE, 'utf8')) as { stocks?: Record<string, any> };
      if (a.stocks) {
        for (const [sym, e] of Object.entries(a.stocks)) {
          if (!sym || wanted.has(sym)) continue;
          wanted.set(sym, typeof e?.name === 'string' ? e.name : sym);
        }
      }
    } catch {
      // ignore corrupt analysis file
    }
  }

  const max = Number(process.env.NEWS_MAX_SYMBOLS ?? 150);
  const allSymbols = [...wanted.entries()];
  const {
    batch: symbols,
    start: startCursor,
    nextCursor,
  } = rotateSymbols(allSymbols, previousCursor, max);

  // ---- parallel live fetch (pooled) --------------------------------------
  const tasks: { sym: string; name: string; queries: string[] }[] = [];
  for (const [sym, name] of symbols) {
    tasks.push({
      sym,
      name,
      queries: [
        `"${name}" stock NSE when:7d`,
        `"${name}" OR "${sym}" NSE law suit OR fraud OR scam OR SEBI OR CBI OR ED OR court OR FIR OR investigation OR penalty when:7d`,
        `${sym} NS news India market when:7d`,
      ],
    });
  }

  let fetched = 0;
  let cursor = 0;
  const worker = async () => {
    while (true) {
      const idx = cursor;
      cursor += 1;
      if (idx >= tasks.length) return;
      const task = tasks[idx];
      const seen: string[] = [];
      for (const q of task.queries) {
        const hits = await fetchRss(q);
        fetched += hits.length;
        for (const a of hits) {
          if (!isStockArticleTitle(a.title, task.sym, task.name)) continue;
          const n = normalizeNewsTitle(a.title);
          if (seen.includes(n)) continue;
          seen.push(n);
          pushTo(task.sym, a);
        }
        await new Promise((r) => setTimeout(r, 60));
      }
    }
  };
  await Promise.all(Array.from({ length: Math.min(POOL_SIZE, tasks.length) }, worker));

  // ---- X (Twitter) breaking posts -----------------------------------------
  // Major business channels post on X first; Google News often never carries
  // X-only items (video clips, ticker updates). Best-effort: any failure
  // keeps the Google-only feed and the previous x-news.json window intact.
  let xFetched = 0;
  let xMatched = 0;
  if (process.env.X_NEWS !== '0') {
    try {
      const previousX: XNewsItem[] = [];
      if (existsSync(X_NEWS_FILE)) {
        try {
          const prev = JSON.parse(readFileSync(X_NEWS_FILE, 'utf8')) as { items?: XNewsItem[] };
          if (Array.isArray(prev.items)) previousX.push(...prev.items);
        } catch {
          // ignore corrupt previous file
        }
      }
      const index = buildSymbolIndex(wanted);
      // Recompute carried-over matches so matcher fixes apply immediately
      // instead of lingering for the rest of the 7-day window.
      if (wanted.size) {
        for (const item of previousX) item.symbols = matchSymbolsForText(item.title, wanted, index);
      }
      const posts = (await fetchXPosts()).filter(
        (p) => Date.parse(p.publishedAt) >= cutoff,
      );
      xFetched = posts.length;
      const freshX: XNewsItem[] = [];
      for (const post of posts) {
        const symbols = matchSymbolsForText(post.text, wanted, index);
        const item = postToCoreItem(post, symbols);
        if (!isMarketPost(item.title, item.symbols, item.handle)) continue;
        freshX.push(item);
        for (const sym of symbols) {
          pushTo(sym, {
            title: item.title,
            source: item.source,
            ...(item.sourceUrl ? { sourceUrl: item.sourceUrl } : {}),
            url: item.url,
            publishedAt: item.publishedAt,
            symbol: sym,
            via: 'x',
            handle: item.handle,
          });
          xMatched += 1;
        }
      }
      const xItems = mergeXItems(previousX, freshX);
      writeFileSync(
        X_NEWS_FILE,
        JSON.stringify({
          generatedAt: new Date().toISOString(),
          source: 'x',
          handles: configuredHandles(),
          items: xItems,
        }),
      );
    } catch (err) {
      console.warn(`x-news: collection failed, keeping Google-only feed (${err instanceof Error ? err.message : err})`);
    }
  }

  const items: Record<string, Article[]> = {};
  for (const sym of Object.keys(merged)) {
    // Final gate: also drops polluted articles carried forward from the
    // previous file, so they age out instead of circulating for a week.
    const name = wanted.get(sym);
    const rows = [...merged[sym].values()].filter(
      (a) => isFreshNews(a.publishedAt, cutoff) && (!name || isStockArticleTitle(a.title, sym, name)),
    );
    if (!rows.length) continue;
    items[sym] = rows
      .sort((a, b) => new Date(b.publishedAt).getTime() - new Date(a.publishedAt).getTime())
      .slice(0, PER_SYMBOL);
  }

  mkdirSync(join(process.cwd(), 'frontend', 'public'), { recursive: true });
  writeFileSync(
    NEWS_FILE,
    JSON.stringify(
      {
        generatedAt: new Date().toISOString(),
        symbols: Object.keys(items).length,
        cursor: nextCursor,
        items,
      },
      null,
      0,
    ),
  );

  console.log(
    `news: ${Object.keys(items).length} symbols with news (live fetched=${fetched}/${tasks.length}, checked ${symbols.length}/${allSymbols.length} symbols cursor ${startCursor}->${nextCursor}), 7-day window, max ${PER_SYMBOL}/symbol; x: fetched=${xFetched} matched=${xMatched}`,
  );
}

main().catch((e) => {
  console.error('news failed:', e instanceof Error ? e.message : e);
  process.exitCode = 1;
});