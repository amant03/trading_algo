// Revenue by country for every covered stock, from TradingView's public
// financials "Revenue breakdown by country" data (the same data shown on
// TradingView's Segments page). The browser loads it over TradingView's
// unauthenticated quote websocket, so this script reuses that protocol with
// no cookies, no login and one symbol in flight at a time.
//
// Writes: frontend/public/revenue-geography.json
// Run: npx tsx scripts/ci/revenue-geography.ts
//
// Env knobs:
//   REVENUE_GEO_MAX          symbols fetched per run (default 250)
//   REVENUE_GEO_GAP_MS       pacing between symbol requests (default 300)
//   REVENUE_GEO_STALE_DAYS   refresh entries older than this (default 30)
//   REVENUE_GEO_FORCE=1      refetch even fresh entries
//   REVENUE_GEO_SYMBOLS      comma-separated symbols (targeted run)
//   REVENUE_GEO_ANALYSIS     analysis.json path
//   REVENUE_GEO_TVMAP        tv-map.json path
//   REVENUE_GEO_OUT          output path (default frontend/public/revenue-geography.json)

import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { randomBytes, randomInt } from 'node:crypto';
import { dirname, join } from 'node:path';
import WebSocket from 'ws';

const PUB = join(process.cwd(), 'frontend', 'public');
const OUT = process.env.REVENUE_GEO_OUT || join(PUB, 'revenue-geography.json');
const ANALYSIS_FILE = process.env.REVENUE_GEO_ANALYSIS || join(PUB, 'analysis.json');
const TVMAP_FILE = process.env.REVENUE_GEO_TVMAP || join(PUB, 'tv-map.json');
const UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
const WS_URL = 'wss://data.tradingview.com/socket.io/websocket?auth=sessionid';
const SOURCE_LABEL = 'TradingView public financials segments (revenue breakdown by country)';
const SOURCE_URL = 'https://in.tradingview.com/symbols/{ticker}/financials-segments/';
const STALE_DAYS = Math.max(1, Number(process.env.REVENUE_GEO_STALE_DAYS ?? 30) || 30);
const MISSING_RETRY_DAYS = 7;

export interface RevenueGeographyPart {
  label: string;
  pct: number;
}

export interface RevenueGeographyEntry {
  symbol: string;
  period: string | null;
  indiaPct: number | null;
  outsidePct: number | null;
  parts: RevenueGeographyPart[];
  sourceUrl: string | null;
  fetchedAt: string;
}

export interface RevenueGeographyArtifact {
  generatedAt: string;
  source: string;
  sourceUrl: string;
  stats: { symbols: number; withData: number };
  stocks: Record<string, RevenueGeographyEntry>;
}

interface RegionYear {
  date?: number | string;
  segments?: Array<{ label?: unknown; value?: unknown }>;
}

const round2 = (value: number): number => Math.round(value * 100) / 100;

/** Extract payloads from TradingView's socket.io `~m~<length>~m~<json>` frames. */
export function splitSocketFrames(text: string): string[] {
  const frames: string[] = [];
  let offset = 0;
  while (offset < text.length) {
    const match = /^~m~(\d+)~m~/.exec(text.slice(offset));
    if (!match) break;
    const start = offset + match[0].length;
    const end = start + Number(match[1]);
    frames.push(text.slice(start, end));
    offset = end;
  }
  return frames;
}

/**
 * Latest annual country split from TradingView's `revenue_seg_by_region_h`.
 * Values are absolute currency amounts in the annual period; the pie chart
 * needs shares, so normalise each year's positive segments to 100%.
 */
export function parseRegionHistory(history: unknown): { period: string | null; parts: RevenueGeographyPart[] } | null {
  if (!Array.isArray(history)) return null;
  let best: { year: string; parts: RevenueGeographyPart[] } | null = null;
  let bestDate = -Infinity;
  for (const raw of history) {
    if (!raw || typeof raw !== 'object') continue;
    const row = raw as RegionYear;
    const dateNum = Number(row.date);
    if (!Number.isFinite(dateNum)) continue;
    if (dateNum < bestDate) continue;
    if (!Array.isArray(row.segments)) continue;
    const merged = new Map<string, { label: string; value: number }>();
    for (const seg of row.segments) {
      if (!seg || typeof seg !== 'object') continue;
      const label = String(seg.label ?? '')
        .replace(/\s+/g, ' ')
        .trim();
      const value = Number(seg.value);
      if (!label || !Number.isFinite(value) || value <= 0) continue;
      const key = label.toLowerCase();
      const existing = merged.get(key);
      if (existing) existing.value += value;
      else merged.set(key, { label, value });
    }
    const entries = [...merged.values()];
    const total = entries.reduce((sum, item) => sum + item.value, 0);
    if (!(total > 0)) continue;
    const parts = entries
      .map((item) => ({ label: item.label, pct: round2((item.value / total) * 100) }))
      .filter((part) => part.pct > 0)
      .sort((a, b) => b.pct - a.pct || a.label.localeCompare(b.label));
    if (!parts.length) continue;
    bestDate = dateNum;
    best = { year: String(row.date), parts };
  }
  if (!best) return null;
  return { period: best.year, parts: best.parts };
}

export function indiaShareFromParts(parts: RevenueGeographyPart[]): {
  indiaPct: number | null;
  outsidePct: number | null;
} {
  const india = parts.find((part) => /^(india|domestic)(\b|\s|$)/i.test(part.label));
  if (!india) return { indiaPct: null, outsidePct: null };
  const indiaPct = round2(Math.max(0, Math.min(100, india.pct)));
  return { indiaPct, outsidePct: round2(100 - indiaPct) };
}

function readJson<T>(path: string): T | null {
  try {
    return JSON.parse(readFileSync(path, 'utf8').replace(/^\uFEFF/, '')) as T;
  } catch {
    return null;
  }
}

function numberEnv(key: string, fallback: number): number {
  const value = Number(process.env[key]);
  return Number.isFinite(value) && value >= 0 ? value : fallback;
}

function wantedSymbols(): Map<string, string> {
  const wanted = new Map<string, string>();
  const parsed = readJson<{ stocks?: Record<string, { symbol?: string; name?: string } | undefined> }>(ANALYSIS_FILE);
  for (const [key, stock] of Object.entries(parsed?.stocks ?? {})) {
    const symbol = (stock?.symbol || key).trim().toUpperCase();
    if (symbol) wanted.set(symbol, String(stock?.name ?? '').trim());
  }
  const only = (process.env.REVENUE_GEO_SYMBOLS ?? '')
    .split(',')
    .map((s) => s.trim().toUpperCase())
    .filter(Boolean);
  if (only.length) {
    const filtered = new Map<string, string>();
    for (const symbol of only) filtered.set(symbol, wanted.get(symbol) ?? '');
    return filtered;
  }
  return wanted;
}

function readTickerMap(): Record<string, string> {
  const parsed = readJson<{ map?: Record<string, string> }>(TVMAP_FILE);
  return parsed?.map ?? {};
}

function readPrevious(): { stocks: Record<string, RevenueGeographyEntry>; migrating: boolean } {
  const parsed = readJson<RevenueGeographyArtifact>(OUT);
  if (!parsed?.stocks) return { stocks: {}, migrating: false };
  if (!/tradingview/i.test(String(parsed.source ?? ''))) return { stocks: {}, migrating: true };
  return { stocks: parsed.stocks, migrating: false };
}

function tickerFor(symbol: string, map: Record<string, string>): string {
  return map[symbol] || `NSE:${symbol}`;
}

function symbolPageUrl(ticker: string): string {
  const slug = ticker.replace(':', '-');
  return `https://in.tradingview.com/symbols/${encodeURIComponent(slug)}/financials-segments/`;
}

const sleep = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

function rawText(data: unknown): string {
  if (typeof data === 'string') return data;
  if (Buffer.isBuffer(data)) return data.toString('utf8');
  if (Array.isArray(data)) return Buffer.concat(data as Buffer[]).toString('utf8');
  if (data instanceof ArrayBuffer) return Buffer.from(data).toString('utf8');
  return String(data);
}

interface QuoteRequest {
  resolve: (fields: Record<string, unknown>) => void;
  reject: (error: Error) => void;
  timer: NodeJS.Timeout;
  merged: Record<string, unknown>;
}

/** One unauthenticated TradingView quote session, reused for a small batch. */
class TradingViewClient {
  private ws: WebSocket | null = null;
  private sessionId = '';
  private pending = new Map<string, QuoteRequest>();
  private ready: Promise<void> | null = null;

  constructor(private readonly timeoutMs: number) {}

  private pack(message: unknown): string {
    const json = JSON.stringify(message);
    return `~m~${json.length}~m~${json}`;
  }

  private send(method: string, params: unknown[]): void {
    this.ws?.send(this.pack({ m: method, p: params }));
  }

  private handlePayload(payload: string): void {
    if (payload.startsWith('~h~')) {
      this.ws?.send(`~m~${payload.length}~m~${payload}`);
      return;
    }
    let message: { m?: string; p?: unknown[] };
    try {
      message = JSON.parse(payload) as { m?: string; p?: unknown[] };
    } catch {
      return;
    }
    if (message.m === 'qsd') {
      const info = message.p?.[1] as { n?: string; s?: string; v?: Record<string, unknown> } | undefined;
      if (!info?.n) return;
      const request = this.pending.get(info.n);
      if (!request) return;
      if (info.v && typeof info.v === 'object') Object.assign(request.merged, info.v);
      return;
    }
    if (message.m === 'quote_completed') {
      const symbol = message.p?.[1];
      if (typeof symbol !== 'string') return;
      const request = this.pending.get(symbol);
      if (!request) return;
      clearTimeout(request.timer);
      this.pending.delete(symbol);
      this.send('quote_remove_symbols', [this.sessionId, symbol]);
      request.resolve(request.merged);
    }
  }

  private handleMessage(data: unknown): void {
    const text = rawText(data);
    for (const payload of splitSocketFrames(text)) this.handlePayload(payload);
  }

  connect(): Promise<void> {
    if (this.ready) return this.ready;
    this.ready = new Promise<void>((resolve, reject) => {
      const ws = new WebSocket(WS_URL, {
        headers: {
          Origin: 'https://in.tradingview.com',
          'User-Agent': UA,
          'Accept-Language': 'en-IN,en;q=0.9',
        },
        perMessageDeflate: false,
      });
      this.ws = ws;
      let started = false;
      const startup = setTimeout(() => {
        if (!started) reject(new Error('tradingview session handshake timeout'));
      }, 12_000);
      ws.on('message', (data) => {
        const text = rawText(data);
        if (!started && text.includes('session_id')) {
          started = true;
          clearTimeout(startup);
          this.sessionId = `qs_${randomBytes(6).toString('hex')}`;
          this.send('set_data_quality', ['low']);
          this.send('set_auth_token', ['unauthorized_user_token']);
          this.send('set_locale', ['en', 'IN']);
          this.send('quote_create_session', [this.sessionId]);
          resolve();
          return;
        }
        this.handleMessage(data);
      });
      ws.on('error', (error) => {
        if (!started) {
          clearTimeout(startup);
          reject(error);
        }
        this.failAll(new Error(`tradingview socket error: ${error.message}`));
      });
      ws.on('close', () => {
        if (!started) {
          clearTimeout(startup);
          reject(new Error('tradingview socket closed before handshake'));
        }
        this.failAll(new Error('tradingview socket closed'));
      });
    });
    return this.ready;
  }

  private failAll(error: Error): void {
    for (const [symbol, request] of this.pending) {
      clearTimeout(request.timer);
      this.pending.delete(symbol);
      request.reject(error);
    }
    this.ws = null;
    this.ready = null;
  }

  private async ensureConnected(): Promise<void> {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) {
      this.ready = null;
      await this.connect();
    } else {
      await this.ready;
    }
  }

  async quote(ticker: string): Promise<Record<string, unknown>> {
    await this.ensureConnected();
    const ws = this.ws;
    if (!ws) throw new Error('tradingview socket unavailable');
    return new Promise<Record<string, unknown>>((resolve, reject) => {
      const request: QuoteRequest = {
        merged: {},
        resolve,
        reject,
        timer: setTimeout(() => {
          this.pending.delete(ticker);
          this.send('quote_remove_symbols', [this.sessionId, ticker]);
          reject(new Error(`timeout waiting for ${ticker}`));
        }, this.timeoutMs),
      };
      this.pending.set(ticker, request);
      this.send('quote_add_symbols', [this.sessionId, ticker]);
    });
  }

  close(): void {
    const ws = this.ws;
    this.ws = null;
    this.ready = null;
    if (ws) {
      try {
        ws.close();
      } catch {
        // already closed
      }
    }
  }
}

function statsOf(stocks: Record<string, RevenueGeographyEntry>): { symbols: number; withData: number } {
  return {
    symbols: Object.keys(stocks).length,
    withData: Object.values(stocks).filter((entry) => entry.parts.length > 0).length,
  };
}

function writeArtifact(stocks: Record<string, RevenueGeographyEntry>): RevenueGeographyArtifact {
  const artifact: RevenueGeographyArtifact = {
    generatedAt: new Date().toISOString(),
    source: SOURCE_LABEL,
    sourceUrl: SOURCE_URL,
    stats: statsOf(stocks),
    stocks,
  };
  mkdirSync(dirname(OUT), { recursive: true });
  const tmp = `${OUT}.tmp`;
  writeFileSync(tmp, `${JSON.stringify(artifact)}\n`);
  renameSync(tmp, OUT);
  return artifact;
}

async function main(): Promise<void> {
  const wanted = wantedSymbols();
  if (!wanted.size) {
    console.log('revenue-geography: no analysis symbols; nothing to do');
    return;
  }
  const { stocks: previous, migrating } = readPrevious();
  const tickerMap = readTickerMap();
  const stocks: Record<string, RevenueGeographyEntry> = { ...previous };
  const max = migrating ? Math.max(1, wanted.size) : Math.max(1, numberEnv('REVENUE_GEO_MAX', 250) || 250);
  const gapMs = numberEnv('REVENUE_GEO_GAP_MS', 300);
  const timeoutMs = Math.max(2000, numberEnv('REVENUE_GEO_TIMEOUT_MS', 8000) || 8000);
  const sessionSize = Math.max(10, numberEnv('REVENUE_GEO_SESSION_SIZE', 120) || 120);
  const force = process.env.REVENUE_GEO_FORCE === '1';
  const staleBefore = Date.now() - STALE_DAYS * 86_400_000;
  const missingBefore = Date.now() - MISSING_RETRY_DAYS * 86_400_000;
  const queue = [...wanted.keys()]
    .filter((symbol) => {
      if (force) return true;
      const hit = previous[symbol];
      if (!hit) return true;
      const fetchedAt = Date.parse(hit.fetchedAt);
      if (!Number.isFinite(fetchedAt)) return true;
      const hasData = Array.isArray(hit.parts) && hit.parts.length > 0;
      return fetchedAt < (hasData ? staleBefore : missingBefore);
    })
    .sort((a, b) => {
      const ta = previous[a] ? Date.parse(previous[a].fetchedAt) || 0 : 0;
      const tb = previous[b] ? Date.parse(previous[b].fetchedAt) || 0 : 0;
      return ta - tb;
    })
    .slice(0, max);

  let client = new TradingViewClient(timeoutMs);
  let inSession = 0;
  let fetched = 0;
  let withData = 0;
  let failures = 0;
  let stopped = false;
  const startedAt = Date.now();

  for (const symbol of queue) {
    if (stopped) break;
    const ticker = tickerFor(symbol, tickerMap);
    try {
      const fields = await client.quote(ticker);
      const parsed = parseRegionHistory(fields.revenue_seg_by_region_h);
      const parts = parsed?.parts ?? [];
      const { indiaPct, outsidePct } = indiaShareFromParts(parts);
      stocks[symbol] = {
        symbol,
        period: parsed?.period ?? null,
        indiaPct,
        outsidePct,
        parts,
        sourceUrl: symbolPageUrl(ticker),
        fetchedAt: new Date().toISOString(),
      };
      fetched += 1;
      if (parts.length) withData += 1;
      failures = 0;
      inSession += 1;
    } catch (error) {
      failures += 1;
      console.warn(
        `revenue-geography: ${symbol} (${ticker}) failed (${error instanceof Error ? error.message : error})`,
      );
      if (failures >= 3) {
        console.warn('revenue-geography: three consecutive failures — stopping this run, keeping previous entries');
        stopped = true;
      } else if (inSession > 0) {
        // Start the retry on a fresh session; a dead socket never recovers.
        client.close();
        client = new TradingViewClient(timeoutMs);
        inSession = 0;
      }
    }
    if (!stopped && inSession >= sessionSize) {
      client.close();
      client = new TradingViewClient(timeoutMs);
      inSession = 0;
      await sleep(1200);
    }
    if (fetched > 0 && fetched % 50 === 0) {
      const artifact = writeArtifact(stocks);
      console.log(
        `revenue-geography: ${fetched}/${queue.length} fetched (${withData} with split) · ` +
          `${artifact.stats.withData}/${artifact.stats.symbols} symbols with data`,
      );
    }
    await sleep(gapMs + randomInt(0, Math.max(1, Math.floor(gapMs * 0.35)) + 1));
  }
  client.close();
  const artifact = writeArtifact(stocks);
  const seconds = Math.round((Date.now() - startedAt) / 100) / 10;
  console.log(
    `revenue-geography: fetched ${fetched}/${queue.length} this run (${withData} with split) in ${seconds}s · ` +
      `${artifact.stats.withData}/${artifact.stats.symbols} symbols with data -> ${OUT}`,
  );
}

const isDirectRun = process.argv[1]?.replace(/\\/g, '/').endsWith('revenue-geography.ts');
if (isDirectRun) {
  main().catch((error) => {
    console.error('revenue-geography failed:', error instanceof Error ? error.message : error);
    process.exitCode = 1;
  });
}
