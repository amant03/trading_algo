// Per-stock news via Google News RSS, plus breaking posts from major
// business channels on X (scripts/ci/x-news.ts -> x-news.json, matched posts
// merged into the per-symbol buckets below).
//
// Every automation run this pulls the latest headlines for each NSE/BSE symbol,
// merges them with whatever is already in `frontend/public/news.json`, prunes
// anything older than 7 days and writes the result back. The deployed UI reads
// this file straight off the `automation-data` branch (raw.githubusercontent)
// so news updates every 2 hours during market hours with zero redeploys.
//
// Symbol coverage is the full listed equity universe: `sectors.json`,
// `universe.json` (EQ/BE/BZ), `analysis.json` and the seed — not only the
// analyst coverage slice. The nightly run fetches the whole universe; the
// market-hours runs advance the same persisted round-robin cursor for intraday
// refreshes. All RSS rows older than 7 days are dropped on ingest.
//
// Env knobs:
//   NEWS_MAX_SYMBOLS  cap on how many symbols are live-fetched this run
//   NEWS_POOL_SIZE    parallel symbol workers (default 10)
//   NEWS_RSS_ATTEMPTS retries per query on 429/5xx/network failure (default 3)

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
import {
  buildNewsUniverse,
  buildScrapeTasks,
  isFreshNews,
  normalizeNewsTitle,
  rotateSymbols,
} from './news-core.js';

const NEWS_FILE = join(process.cwd(), 'frontend', 'public', 'news.json');
const X_NEWS_FILE = join(process.cwd(), 'frontend', 'public', 'x-news.json');
const ANALYSIS_FILE = join(process.cwd(), 'frontend', 'public', 'analysis.json');
const UNIVERSE_FILE = join(process.cwd(), 'frontend', 'public', 'universe.json');
const SECTORS_FILE = join(process.cwd(), 'frontend', 'public', 'sectors.json');
const KEEP_DAYS = 7;
const PER_SYMBOL = 12;
const FETCH_TIMEOUT_MS = 10_000;
const POOL_SIZE = Math.max(1, Number(process.env.NEWS_POOL_SIZE ?? 10) || 10);
const RSS_ATTEMPTS = Math.max(1, Number(process.env.NEWS_RSS_ATTEMPTS ?? 3) || 3);
const BATCH_SIZE = Math.max(1, Number(process.env.NEWS_BATCH_SIZE ?? 8) || 8);
const INDIVIDUAL_TOP = Math.max(0, Number(process.env.NEWS_INDIVIDUAL_TOP ?? 250) || 0);
const US_UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0 Safari/537.36';

// Quick-news publisher feeds fetched directly in addition to Google News.
// They publish market headlines minutes before Google News indexes them and
// the strict per-symbol matcher assigns each headline to its companies.
const DIRECT_FEEDS: Array<{ name: string; url: string }> = [
  { name: 'Economic Times Markets', url: 'https://economictimes.indiatimes.com/markets/rssfeeds/1977021501.cms' },
  { name: 'Economic Times Stocks', url: 'https://economictimes.indiatimes.com/markets/stocks/rssfeeds/2146842.cms' },
  { name: 'Moneycontrol', url: 'https://www.moneycontrol.com/rss/latestnews.xml' },
  { name: 'Moneycontrol Markets', url: 'https://www.moneycontrol.com/rss/marketreports.xml' },
  { name: 'Business Standard Markets', url: 'https://www.business-standard.com/rss/markets-106.rss' },
  { name: 'Livemint Markets', url: 'https://www.livemint.com/rss/markets' },
  { name: 'NDTV Profit', url: 'https://feeds.feedburner.com/ndtvprofit-latest' },
  { name: 'CNBC-TV18 Markets', url: 'https://www.cnbctv18.com/commonfeeds/v1/cne/rss/market.xml' },
];

interface Article {
  title: string;
  source: string;
  sourceUrl?: string;
  url: string;
  publishedAt: string; // ISO
  symbol: string;
  /** Set for posts collected from X (channel timelines or public X search). */
  via?: 'x';
  handle?: string;
}

interface ScrapeStats {
  queries: number;
  failedQueries: number;
  emptyQueries: number;
  fetched: number;
  failedSymbols: number;
  failedSymbolsSample: string[];
  xSearchFetched: number;
  xSearchMatched: number;
  directFeedsOk: number;
  directFeedsFailed: number;
  directFetched: number;
  directMatched: number;
}

interface RssResult {
  rows: Article[];
  ok: boolean;
}

function decode(s: string): string {
  return s
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&nbsp;/g, ' ');
}

function readJsonFile<T>(path: string): T | null {
  if (!existsSync(path)) return null;
  try {
    return JSON.parse(readFileSync(path, 'utf8')) as T;
  } catch {
    return null;
  }
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

function backoffMs(attempt: number): number {
  return Math.min(8_000, 400 * 2 ** (attempt - 1) + Math.floor(Math.random() * 200));
}

// Relevance lives in frontend/src/lib/newsRelevance.ts: a headline counts as
// this stock's news only when it carries the symbol phrase or every core
// company token. Any-token matching is what put Bajaj Finance stories into
// Bajaj Auto's bucket.

function parseRss(xml: string, defaultSource = 'Google News'): Article[] {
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
    const parsedDate = dateM ? new Date(dateM[1]) : new Date();
    const source = srcM ? decode(srcM[1].trim()) : defaultSource;
    const isX = source.trim().toLowerCase() === 'x';
    const cleanTitle = raw.replace(/^Top Stories\s*/, '').replace(/\s+-\s+X$/i, '').trim();
    out.push({
      title: cleanTitle,
      source: isX ? 'X' : source,
      url: decode(linkM[1]).trim(),
      publishedAt: Number.isFinite(parsedDate.getTime()) ? parsedDate.toISOString() : new Date().toISOString(),
      symbol: '',
      ...(isX ? { via: 'x' as const } : {}),
    });
  }
  return out;
}

async function fetchRss(query: string): Promise<RssResult> {
  const url =
    'https://news.google.com/rss/search?q=' +
    encodeURIComponent(query) +
    '&hl=en-IN&gl=IN&ceid=IN:en';
  for (let attempt = 1; attempt <= RSS_ATTEMPTS; attempt += 1) {
    try {
      const res = await fetch(url, {
        headers: { 'User-Agent': US_UA, Accept: 'application/rss+xml,application/xml,text/xml,*/*' },
        signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
      });
      if (!res.ok) {
        if (attempt < RSS_ATTEMPTS) {
          // Google rate-limits bursts with 429/503; honour Retry-After when present.
          const retryAfter = Number(res.headers.get('retry-after') ?? '');
          await sleep(Number.isFinite(retryAfter) && retryAfter > 0 ? Math.min(retryAfter * 1000, 8_000) : backoffMs(attempt));
          continue;
        }
        return { rows: [], ok: false };
      }
      const xml = await res.text();
      return { rows: parseRss(xml), ok: true };
    } catch {
      if (attempt < RSS_ATTEMPTS) {
        await sleep(backoffMs(attempt));
        continue;
      }
      return { rows: [], ok: false };
    }
  }
  return { rows: [], ok: false };
}

async function fetchPublisherFeed(feed: { name: string; url: string }): Promise<RssResult> {
  for (let attempt = 1; attempt <= 2; attempt += 1) {
    try {
      const res = await fetch(feed.url, {
        headers: { 'User-Agent': US_UA, Accept: 'application/rss+xml,application/xml,text/xml,*/*' },
        signal: AbortSignal.timeout(15_000),
      });
      if (!res.ok) {
        if (attempt < 2) {
          await sleep(backoffMs(attempt));
          continue;
        }
        return { rows: [], ok: false };
      }
      const rows = parseRss(await res.text(), feed.name).filter((a) => /^https?:\/\//i.test(a.url));
      return { rows, ok: true };
    } catch {
      if (attempt < 2) {
        await sleep(backoffMs(attempt));
        continue;
      }
      return { rows: [], ok: false };
    }
  }
  return { rows: [], ok: false };
}

async function main(): Promise<void> {
  const previous: Record<string, Article[]> = {};
  let previousCursor = 0;
  let previousFullRunAt: string | null = null;
  let previousGeneratedAt: string | null = null;
  const previousFile = readJsonFile<{
    generatedAt?: string;
    cursor?: number;
    items?: Record<string, Article[]>;
    meta?: { lastFullRunAt?: string | null };
  }>(NEWS_FILE);
  if (previousFile) {
    if (previousFile.items) Object.assign(previous, previousFile.items);
    if (typeof previousFile.cursor === 'number' && Number.isFinite(previousFile.cursor)) {
      previousCursor = previousFile.cursor;
    }
    if (
      typeof previousFile.generatedAt === 'string' &&
      Number.isFinite(Date.parse(previousFile.generatedAt))
    ) {
      previousGeneratedAt = previousFile.generatedAt;
    }
    if (
      typeof previousFile.meta?.lastFullRunAt === 'string' &&
      Number.isFinite(Date.parse(previousFile.meta.lastFullRunAt))
    ) {
      previousFullRunAt = previousFile.meta.lastFullRunAt;
    }
  }

  const startedAt = Date.now();
  const cutoff = startedAt - KEEP_DAYS * 86_400_000;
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

  // ---- full listed-equity universe: seed + analysis + sectors + universe --
  const analysis = readJsonFile<{ stocks?: Record<string, { name?: string }> }>(ANALYSIS_FILE);
  const universe = readJsonFile<{
    stocks?: Array<{ symbol?: string; name?: string; series?: string; mktCap?: number | null }>;
  }>(UNIVERSE_FILE);
  const sectors = readJsonFile<{ sectors?: Record<string, unknown> }>(SECTORS_FILE);
  const wanted = buildNewsUniverse({
    seed: SEED,
    analysis: analysis?.stocks ?? null,
    universe,
    sectors,
  });

  const max = Number(process.env.NEWS_MAX_SYMBOLS ?? 150);
  const allSymbols = [...wanted.entries()];
  const {
    batch: symbols,
    start: startCursor,
    nextCursor,
  } = rotateSymbols(allSymbols, previousCursor, max);

  // The largest names get individual queries (never crowded out by the RSS
  // 100-item cap); smaller caps share batched OR queries to stay under
  // Google's datacenter-IP rate limit.
  const individual = new Set(
    [...(universe?.stocks ?? [])]
      .map((row) => ({
        symbol: String(row?.symbol ?? '').trim().toUpperCase(),
        mktCap: typeof row?.mktCap === 'number' && Number.isFinite(row.mktCap) ? row.mktCap : 0,
      }))
      .filter((row) => wanted.has(row.symbol))
      .sort((a, b) => b.mktCap - a.mktCap)
      .slice(0, INDIVIDUAL_TOP)
      .map((row) => row.symbol),
  );
  const tasks = buildScrapeTasks(symbols, { individual, batchSize: BATCH_SIZE });

  // ---- parallel live fetch (pooled, retried, stats tracked) --------------
  const stats: ScrapeStats = {
    queries: 0,
    failedQueries: 0,
    emptyQueries: 0,
    fetched: 0,
    failedSymbols: 0,
    failedSymbolsSample: [],
    xSearchFetched: 0,
    xSearchMatched: 0,
    directFeedsOk: 0,
    directFeedsFailed: 0,
    directFetched: 0,
    directMatched: 0,
  };
  let cursor = 0;
  const worker = async () => {
    while (true) {
      const idx = cursor;
      cursor += 1;
      if (idx >= tasks.length) return;
      const task = tasks[idx];
      let okQueries = 0;
      for (const q of task.queries) {
        stats.queries += 1;
        const isXQuery = q.startsWith('site:x.com');
        const res = await fetchRss(q);
        if (!res.ok) {
          stats.failedQueries += 1;
        } else {
          okQueries += 1;
          if (!res.rows.length) stats.emptyQueries += 1;
          stats.fetched += res.rows.length;
          if (isXQuery) stats.xSearchFetched += res.rows.length;
          for (const a of res.rows) {
            for (const [sym, name] of task.symbols) {
              if (!isStockArticleTitle(a.title, sym, name)) continue;
              pushTo(sym, a);
              if (isXQuery) stats.xSearchMatched += 1;
            }
          }
        }
        await sleep(60);
      }
      if (task.queries.length > 0 && okQueries === 0) {
        for (const [sym] of task.symbols) {
          stats.failedSymbols += 1;
          if (stats.failedSymbolsSample.length < 50) stats.failedSymbolsSample.push(sym);
        }
      }
    }
  };
  await Promise.all(Array.from({ length: Math.min(POOL_SIZE, tasks.length) }, worker));

  // ---- direct publisher RSS feeds (quick headlines across platforms) ------
  const symbolIndex = buildSymbolIndex(wanted);
  await Promise.all(
    DIRECT_FEEDS.map(async (feed) => {
      const res = await fetchPublisherFeed(feed);
      if (res.ok) stats.directFeedsOk += 1;
      else stats.directFeedsFailed += 1;
      stats.directFetched += res.rows.length;
      for (const a of res.rows) {
        if (!isFreshNews(a.publishedAt, cutoff)) continue;
        const symbols = matchSymbolsForText(a.title, wanted, symbolIndex);
        for (const sym of symbols) {
          pushTo(sym, a);
          stats.directMatched += 1;
        }
      }
    }),
  );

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
      const index = symbolIndex;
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

  const nowIso = new Date().toISOString();
  const fullCoverage = allSymbols.length > 0 && symbols.length >= allSymbols.length;
  const sourceSet = new Set<string>();
  let xSymbols = 0;
  let xArticles = 0;
  for (const rows of Object.values(items)) {
    let hasX = false;
    for (const row of rows) {
      sourceSet.add(row.source);
      if (row.via === 'x') {
        hasX = true;
        xArticles += 1;
      }
    }
    if (hasX) xSymbols += 1;
  }
  const meta = {
    totalSymbols: allSymbols.length,
    checkedSymbols: symbols.length,
    tasks: tasks.length,
    batchSize: BATCH_SIZE,
    cursorStart: startCursor,
    cursorNext: nextCursor,
    fullCoverage,
    // Carry the last full pass across partial market-hours batches. On the
    // very first run after upgrading from an older news.json (no meta), seed
    // it from the previous snapshot time so the health check has a baseline.
    lastFullRunAt: fullCoverage ? nowIso : (previousFullRunAt ?? previousGeneratedAt),
    queries: stats.queries,
    failedQueries: stats.failedQueries,
    emptyQueries: stats.emptyQueries,
    fetchedArticles: stats.fetched,
    symbolsWithNews: Object.keys(items).length,
    failedSymbols: stats.failedSymbols,
    failedSymbolsSample: stats.failedSymbolsSample,
    xFetched,
    xMatched,
    xSearchFetched: stats.xSearchFetched,
    xSearchMatched: stats.xSearchMatched,
    xArticles,
    xSymbols,
    directFeedsOk: stats.directFeedsOk,
    directFeedsFailed: stats.directFeedsFailed,
    directFetched: stats.directFetched,
    directMatched: stats.directMatched,
    distinctSources: sourceSet.size,
    durationMs: Date.now() - startedAt,
  };

  mkdirSync(join(process.cwd(), 'frontend', 'public'), { recursive: true });
  writeFileSync(
    NEWS_FILE,
    JSON.stringify(
      {
        generatedAt: nowIso,
        symbols: Object.keys(items).length,
        cursor: nextCursor,
        meta,
        items,
      },
      null,
      0,
    ),
  );

  console.log(
    `news: ${Object.keys(items).length} symbols with news (live fetched=${stats.fetched}, tasks=${tasks.length}, checked ${symbols.length}/${allSymbols.length} symbols cursor ${startCursor}->${nextCursor}, failedQueries=${stats.failedQueries}/${stats.queries}, failedSymbols=${stats.failedSymbols}, sources=${sourceSet.size}), 7-day window, max ${PER_SYMBOL}/symbol; x: timeline=${xFetched}/${xMatched}, search=${stats.xSearchFetched}/${stats.xSearchMatched}, symbols=${xSymbols}; feeds: ${stats.directFeedsOk}/${DIRECT_FEEDS.length} feeds, ${stats.directMatched} matches`,
  );
}

main().catch((e) => {
  console.error('news failed:', e instanceof Error ? e.message : e);
  process.exitCode = 1;
});
