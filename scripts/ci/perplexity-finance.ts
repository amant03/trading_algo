/**
 * Perplexity Finance sections for every NSE stock.
 *
 * The public finance page reads three unauthenticated JSON endpoints:
 *   /rest/finance/bulls-vs-bears-summary/{ticker}  -> Key Issues
 *   /rest/finance/timeline/{ticker}/entries        -> Notable Price Movement
 *   /rest/finance/publisher-news/{ticker}          -> Stories & Analysis
 *
 * The collector mirrors those calls with curl (the edge rejects Node's TLS
 * fingerprint), keeps the artifact incremental and merges into the previous
 * copy so one failed symbol never drops good data.
 *
 * Run: node node_modules/tsx/dist/cli.mjs scripts/ci/perplexity-finance.ts
 */

import { execFile } from 'node:child_process';
import { existsSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);

export interface KeyIssueSource {
  title: string;
  url: string;
  date: string | null;
}

export interface KeyIssue {
  issue: string;
  positive: string;
  negative: string;
  sources: KeyIssueSource[];
}

export interface PriceMovement {
  date: string | null;
  description: string;
  price: number | null;
  changePct: number | null;
  afterHoursChangePct: number | null;
  sources: { title: string; url: string }[];
}

export interface PublisherStory {
  title: string;
  url: string;
  source: string;
  publishedAt: string | null;
  image: string | null;
}

export interface PerplexityRow {
  symbol: string;
  ticker: string;
  fetchedAt: string;
  version: number;
  keyIssues: KeyIssue[];
  movements: PriceMovement[];
}

interface Artifact {
  generatedAt: string;
  sources: Record<string, string>;
  count: number;
  data: Record<string, PerplexityRow>;
}

interface AnalysisLike {
  stocks?: Record<string, { symbol?: string; marketCap?: number }>;
}

// v2 keeps the full timeline narrative (v1 truncated every description to
// 360 chars) and bumps the version so every saved row is re-fetched once.
const ENTRY_VERSION = 2;
const UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/152.0.7977.167 Safari/537.36';
const BASE = 'https://www.perplexity.ai';
const DESCRIPTION_LIMIT = 360;
/** Timeline narratives run 600-1000 chars on the finance page; keep them whole. */
const MOVEMENT_DESCRIPTION_LIMIT = 2000;
const MOVEMENT_SOURCES_LIMIT = 5;
const ARTIFACT_PATH = join(process.cwd(), 'frontend', 'public', 'perplexity-finance.json');

const API_HEADERS = [
  '-H',
  'Accept: */*',
  '-H',
  'x-app-apiclient: default',
  '-H',
  'x-app-apiversion: 2.18',
  '-H',
  'sec-fetch-dest: empty',
  '-H',
  'sec-fetch-mode: cors',
  '-H',
  'sec-fetch-site: same-origin',
];

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function text(value: unknown, limit = 0): string {
  const out = typeof value === 'string' ? value.replace(/\s+/g, ' ').trim() : '';
  if (!limit || out.length <= limit) return out;
  const cut = out.slice(0, limit);
  const space = cut.lastIndexOf(' ');
  return `${(space > limit * 0.6 ? cut.slice(0, space) : cut).trimEnd()}...`;
}

function num(value: unknown): number | null {
  const parsed = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function readJson<T>(path: string): T | null {
  if (!existsSync(path)) return null;
  try {
    return JSON.parse(readFileSync(path, 'utf8')) as T;
  } catch {
    return null;
  }
}

/** Key Issues = the controversial issues the page shows with both sides. */
export function parseKeyIssues(data: unknown): KeyIssue[] {
  if (!data || typeof data !== 'object') return [];
  const body = data as {
    controversial_issues?: unknown;
    citations?: { title?: unknown; url?: unknown; date?: unknown }[];
  };
  const raw = Array.isArray(body.controversial_issues) ? body.controversial_issues : [];
  const citations = Array.isArray(body.citations) ? body.citations : [];
  const out: KeyIssue[] = [];
  for (const entry of raw) {
    if (!entry || typeof entry !== 'object') continue;
    const issue = entry as {
      issue?: unknown;
      positive_view?: { description?: unknown; citation_ids?: unknown };
      negative_view?: { description?: unknown; citation_ids?: unknown };
    };
    const title = text(issue.issue, 120);
    const positive = text(issue.positive_view?.description, DESCRIPTION_LIMIT);
    const negative = text(issue.negative_view?.description, DESCRIPTION_LIMIT);
    if (!title || (!positive && !negative)) continue;
    const ids = [
      ...(Array.isArray(issue.positive_view?.citation_ids) ? issue.positive_view.citation_ids : []),
      ...(Array.isArray(issue.negative_view?.citation_ids) ? issue.negative_view.citation_ids : []),
    ];
    const sources: KeyIssueSource[] = [];
    const seen = new Set<string>();
    for (const id of ids) {
      const citation = citations[Number(id)];
      const url = text(citation?.url);
      if (!url || seen.has(url)) continue;
      seen.add(url);
      sources.push({ title: text(citation?.title, 120) || url, url, date: text(citation?.date) || null });
      if (sources.length >= 3) break;
    }
    out.push({ issue: title, positive, negative, sources });
    if (out.length >= 3) break;
  }
  return out;
}

/** Notable Price Movement = the timeline entries with price and narrative. */
export function parseMovements(data: unknown): PriceMovement[] {
  // The endpoint returns a bare array today; tolerate a wrapped payload so a
  // response-shape change cannot silently empty every row.
  const rows = Array.isArray(data)
    ? data
    : data && typeof data === 'object'
      ? ((data as { entries?: unknown; data?: unknown; items?: unknown }).entries ??
        (data as { data?: unknown }).data ??
        (data as { items?: unknown }).items)
      : null;
  if (!Array.isArray(rows)) return [];
  const out: PriceMovement[] = [];
  for (const entry of rows) {
    if (!entry || typeof entry !== 'object') continue;
    const row = entry as {
      last_modified?: unknown;
      last_updated?: unknown;
      description?: unknown;
      price?: unknown;
      price_movement?: unknown;
      after_hours_price_movement?: unknown;
      sources?: { title?: unknown; url?: unknown }[];
      source_urls?: unknown[];
    };
    const description = text(row.description, MOVEMENT_DESCRIPTION_LIMIT);
    if (!description) continue;
    const date = text(row.last_modified) || text(row.last_updated) || null;
    const sources: { title: string; url: string }[] = [];
    const seen = new Set<string>();
    const pushSource = (title: unknown, url: unknown): void => {
      const href = text(url);
      if (!href || seen.has(href) || sources.length >= MOVEMENT_SOURCES_LIMIT) return;
      seen.add(href);
      sources.push({ title: text(title, 120) || href, url: href });
    };
    for (const source of Array.isArray(row.sources) ? row.sources : []) {
      pushSource(source?.title, source?.url);
    }
    // Fallback for entries that only carry the parallel URL list.
    for (const url of Array.isArray(row.source_urls) ? row.source_urls : []) {
      pushSource(null, url);
    }
    out.push({
      date,
      description,
      price: num(row.price),
      changePct: num(row.price_movement),
      afterHoursChangePct: num(row.after_hours_price_movement),
      sources,
    });
  }
  return out;
}

function movementDay(value: string | null): string {
  if (!value) return '';
  const ts = Date.parse(value);
  if (!Number.isFinite(ts)) return value.slice(0, 10);
  return new Date(ts).toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
}

function movementKey(move: PriceMovement): string {
  const day = movementDay(move.date);
  if (day) return `day:${day}`;
  return `text:${move.description.toLowerCase().replace(/\s+/g, ' ').trim().slice(0, 160)}`;
}

/** Keep every timeline entry we have ever seen. Perplexity drops old entries
 *  from the live timeline, so a refresh may only return the last few days; the
 *  saved artifact must still show the full history on the stock page. */
export function mergeMovements(previous: PriceMovement[], fresh: PriceMovement[]): PriceMovement[] {
  const byKey = new Map<string, PriceMovement>();
  for (const move of Array.isArray(previous) ? previous : []) byKey.set(movementKey(move), move);
  for (const move of Array.isArray(fresh) ? fresh : []) byKey.set(movementKey(move), move);
  const timestamp = (move: PriceMovement): number => {
    const parsed = move.date ? Date.parse(move.date) : NaN;
    return Number.isFinite(parsed) ? parsed : 0;
  };
  return [...byKey.values()].sort((a, b) => timestamp(b) - timestamp(a));
}

/** Stories & Analysis = the publisher-news cards, thumbnails included. */
export function parseStories(data: unknown): PublisherStory[] {
  if (!Array.isArray(data)) return [];
  const out: PublisherStory[] = [];
  for (const entry of data) {
    if (!entry || typeof entry !== 'object') continue;
    const row = entry as {
      title?: unknown;
      url?: unknown;
      source?: unknown;
      published_date?: unknown;
      thumbnail_url?: unknown;
    };
    const title = text(row.title, 200);
    const url = text(row.url);
    if (!title || !url) continue;
    out.push({
      title,
      url,
      source: text(row.source, 60) || 'News',
      publishedAt: text(row.published_date) || null,
      image: text(row.thumbnail_url) || null,
    });
    if (out.length >= 6) break;
  }
  return out;
}

async function curlJson(path: string, referer: string): Promise<unknown | null> {
  for (let attempt = 1; attempt <= 3; attempt += 1) {
    try {
      const { stdout } = await execFileAsync(
        'curl',
        [
          '-sS',
          '-L',
          '--compressed',
          // The edge often stalls; a short cutoff keeps the nightly batch
          // inside its job window instead of cancelling at 120 minutes.
          '--max-time',
          '15',
          '-A',
          UA,
          ...API_HEADERS,
          '-H',
          `Referer: ${referer}`,
          `${BASE}${path}`,
        ],
        { maxBuffer: 16 * 1024 * 1024 },
      );
      if (!stdout.trim()) return null;
      if (stdout.includes('Just a moment')) {
        await sleep(3_000 * attempt);
        continue;
      }
      try {
        return JSON.parse(stdout) as unknown;
      } catch {
        return null;
      }
    } catch {
      if (attempt < 3) await sleep(2_000 * attempt);
    }
  }
  return null;
}

export async function fetchSymbol(symbol: string): Promise<PerplexityRow | null> {
  const ticker = `${symbol}.NS`;
  const referer = `${BASE}/finance/${ticker}`;
  const encoded = encodeURIComponent(ticker);
  const timelinePath = `/rest/finance/timeline/${encoded}/entries`;
  const [keyIssues, timeline] = await Promise.all([
    curlJson(`/rest/finance/bulls-vs-bears-summary/${encoded}`, referer),
    // The endpoint ignores pagination params and returns the full current
    // timeline (0 to ~17 entries); never cap the parser at three again.
    curlJson(timelinePath, referer),
  ]);
  let movements = parseMovements(timeline);
  // A blank timeline is often transient (edge challenge, CDN miss): retry
  // twice before accepting it, so a blip cannot stick as an empty row.
  for (let retry = 1; !movements.length && retry <= 2; retry += 1) {
    await sleep(1_500 * retry);
    movements = parseMovements(await curlJson(timelinePath, referer));
  }
  const parsed: Omit<PerplexityRow, 'symbol' | 'ticker' | 'fetchedAt' | 'version'> = {
    keyIssues: parseKeyIssues(keyIssues),
    movements,
  };
  if (!parsed.keyIssues.length && !parsed.movements.length) return null;
  return {
    symbol,
    ticker,
    fetchedAt: new Date().toISOString(),
    version: ENTRY_VERSION,
    ...parsed,
  };
}

export function selectSymbols(artifact: Artifact): string[] {
  const explicit = process.env.PERPLEXITY_SYMBOLS?.split(',')
    .map((symbol) => symbol.trim().toUpperCase())
    .filter(Boolean);
  if (explicit && explicit.length) return explicit;

  const batch = Number(process.env.PERPLEXITY_BATCH ?? 2000);
  const staleDays = Number(process.env.PERPLEXITY_STALE_DAYS ?? 3);
  const cutoff = Date.now() - staleDays * 86_400_000;

  const universePath =
    process.env.PERPLEXITY_UNIVERSE_FILE || join(process.cwd(), 'frontend', 'public', 'analysis.json');
  const analysis = readJson<AnalysisLike>(universePath);
  // The nightly automation artifact carries the newest listed symbols; the
  // checked-in analysis.json can lag behind it.
  const symbols = [
    ...new Set([...Object.keys(analysis?.stocks ?? {}), ...Object.keys(artifact.data ?? {})]),
  ];
  return symbols
    .filter((symbol) => {
      const existing = artifact.data[symbol];
      if (!existing) return true;
      if (existing.version !== ENTRY_VERSION) return true;
      // An empty timeline is never "fresh": retry it on the next run instead
      // of waiting out the stale window with a blank section.
      if (!existing.movements?.length) return true;
      const fetched = Date.parse(existing.fetchedAt);
      return !Number.isFinite(fetched) || fetched < cutoff;
    })
    .slice(0, Number.isFinite(batch) && batch > 0 ? batch : 2000);
}

export function readArtifact(): Artifact {
  const existing = readJson<Artifact>(ARTIFACT_PATH);
  if (existing?.data && typeof existing.data === 'object') {
    return {
      generatedAt: existing.generatedAt ?? new Date(0).toISOString(),
      sources: existing.sources ?? {},
      count: Object.keys(existing.data).length,
      data: existing.data,
    };
  }
  return {
    generatedAt: new Date(0).toISOString(),
    sources: {
      keyIssues: `${BASE}/rest/finance/bulls-vs-bears-summary`,
      movements: `${BASE}/rest/finance/timeline`,
    },
    count: 0,
    data: {},
  };
}

async function mapLimit<T>(items: T[], limit: number, fn: (item: T) => Promise<void>): Promise<void> {
  let next = 0;
  const size = Math.max(1, Math.min(limit, items.length));
  await Promise.all(
    Array.from({ length: size }, async () => {
      for (;;) {
        const index = next;
        next += 1;
        if (index >= items.length) return;
        await fn(items[index]);
      }
    }),
  );
}

/** NSE cash session 09:15–15:30 IST, Mon–Fri. The Perplexity timeline is often
 *  empty while the market is open, so the saved snapshot must not be replaced. */
function isIstMarketHours(now = Date.now()): boolean {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Kolkata',
    weekday: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(new Date(now));
  const weekday = parts.find((part) => part.type === 'weekday')?.value ?? '';
  if (weekday === 'Sat' || weekday === 'Sun') return false;
  const hour = Number(parts.find((part) => part.type === 'hour')?.value ?? 0);
  const minute = Number(parts.find((part) => part.type === 'minute')?.value ?? 0);
  const minutes = hour * 60 + minute;
  return minutes >= 9 * 60 + 15 && minutes <= 15 * 60 + 30;
}

async function main(): Promise<void> {
  if (isIstMarketHours() && process.env.PERPLEXITY_FORCE !== '1') {
    console.log('perplexity-finance: market is open - keeping the saved snapshot');
    return;
  }
  const artifact = readArtifact();
  const symbols = selectSymbols(artifact);
  const concurrency = Math.max(1, Number(process.env.PERPLEXITY_CONCURRENCY ?? 1));
  const gap = Math.max(0, Number(process.env.PERPLEXITY_GAP_MS ?? 600));
  console.log(`perplexity-finance: refreshing ${symbols.length} symbols (concurrency ${concurrency})`);

  let updated = 0;
  let failed = 0;
  await mapLimit(symbols, concurrency, async (symbol) => {
    const row = await fetchSymbol(symbol);
    if (!row) {
      failed += 1;
      console.warn(`perplexity-finance: ${symbol} failed`);
    } else {
      const previous = artifact.data[symbol];
      // The timeline is intentionally blank while the session is live, and
      // older entries disappear as Perplexity rolls its window forward. Union
      // the saved history with the fresh entries so nothing is ever lost.
      const merged: PerplexityRow = {
        ...row,
        keyIssues: row.keyIssues.length ? row.keyIssues : previous?.keyIssues ?? [],
        movements: mergeMovements(previous?.movements ?? [], row.movements),
      };
      // Still no live timeline after retries: keep the old fetch stamp so the
      // row reads as stale (and is retried next run) instead of freshly empty.
      if (!row.movements.length && previous?.fetchedAt) {
        merged.fetchedAt = previous.fetchedAt;
      }
      artifact.data[symbol] = merged;
      updated += 1;
      console.log(
        `perplexity-finance: ${symbol} issues=${artifact.data[symbol].keyIssues.length} moves=${artifact.data[symbol].movements.length}`,
      );
    }
    if (gap) await sleep(gap);
  });

  if (symbols.length >= 50 && updated < symbols.length * 0.5) {
    console.error(
      `perplexity-finance: only ${updated}/${symbols.length} symbols refreshed - keeping the previous snapshot`,
    );
    process.exit(1);
  }

  artifact.generatedAt = new Date().toISOString();
  artifact.count = Object.keys(artifact.data).length;
  const tmp = `${ARTIFACT_PATH}.tmp`;
  writeFileSync(tmp, JSON.stringify(artifact));
  renameSync(tmp, ARTIFACT_PATH);
  console.log(
    `perplexity-finance: updated=${updated} failed=${failed} rows=${artifact.count} size=${Math.round(
      (JSON.stringify(artifact).length / 1024) * 10,
    ) / 10}KB`,
  );
}

const isMain = process.argv[1] !== undefined && fileURLToPath(import.meta.url) === process.argv[1];
if (isMain) {
  main().catch((error) => {
    console.error(`perplexity-finance failed: ${error instanceof Error ? error.message : String(error)}`);
    process.exit(1);
  });
}
