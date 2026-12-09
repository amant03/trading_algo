// Perplexity Finance reader — Notable Price Movement + Key Issues.
//
// Perplexity's finance pages are client-rendered and block plain server-side
// HTML requests (403). The public reader `r.jina.ai` returns the same rendered
// page as HTML when asked with `X-Return-Format: html`, without any login,
// cookie or browser profile. That is the only endpoint this script uses.
//
// Data is AI-generated commentary, so every entry carries `source`, `fetchedAt`
// and `confidence: medium`. The UI labels it as an AI summary and links back to
// the Perplexity page; exchange prices remain the authority.
//
// Output (per-symbol files keep the dashboard light):
//   frontend/public/perplexity/<SYMBOL>.json
//   frontend/public/perplexity/index.json
//
// Env:
//   PERPLEXITY_SYMBOLS=JSWENERGY,RELIANCE   explicit sample
//   PERPLEXITY_BATCH=120                    rotating daily coverage
//   PERPLEXITY_GAP_MS=1200                  politeness gap
//   PERPLEXITY_POOL=2                       parallel readers

import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'fs';
import { join } from 'path';

const ROOT = process.cwd();
const OUT_DIR = join(ROOT, 'frontend', 'public', 'perplexity');
const INDEX_FILE = join(OUT_DIR, 'index.json');
const UNIVERSE_FILE = join(ROOT, 'frontend', 'public', 'universe.json');
const ANALYSIS_FILE = join(ROOT, 'frontend', 'public', 'analysis.json');
const GAP_MS = Number(process.env.PERPLEXITY_GAP_MS ?? 1200);
const POOL = Math.max(1, Math.min(4, Number(process.env.PERPLEXITY_POOL ?? 2)));
const BATCH = Math.max(1, Number(process.env.PERPLEXITY_BATCH ?? 120));
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0 Safari/537.36';

interface NotableItem {
  date: string;
  price: number | null;
  changePct: number | null;
  text: string;
  sources: number;
}

interface KeyIssues {
  symbol: string;
  ipoDate: string;
  ceo: string;
  employees: string;
  sector: string;
  industry: string;
  country: string;
  exchange: string;
  description: string;
}

interface PerplexityStock {
  symbol: string;
  ticker: string;
  title: string;
  source: string;
  sourceUrl: string;
  fetchedAt: string;
  confidence: 'medium';
  notable: NotableItem[];
  keyIssues: KeyIssues | null;
  note: string;
}

interface IndexEntry {
  symbol: string;
  ticker: string;
  title: string;
  fetchedAt: string;
  notableCount: number;
  hasKeyIssues: boolean;
}

interface IndexFile {
  generatedAt: string;
  source: string;
  coverage: { totalUniverse: number; covered: number; batch: number };
  symbols: Record<string, IndexEntry>;
}

const sleep = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));

function decodeEntities(s: string): string {
  return s
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#x27;|&#39;|&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&mdash;/g, '—')
    .replace(/&ndash;/g, '–')
    .replace(/&rsquo;/g, '’')
    .replace(/&lsquo;/g, '‘')
    .replace(/&ldquo;/g, '“')
    .replace(/&rdquo;/g, '”');
}

function textLines(html: string): string[] {
  const cleaned = html
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, '\n');
  return decodeEntities(cleaned)
    .split('\n')
    .map((s) => s.replace(/\s+/g, ' ').trim())
    .filter(Boolean);
}

function firstH1(html: string): string {
  const m = /<h1[^>]*>([\s\S]*?)<\/h1>/i.exec(html);
  if (!m) return '';
  return decodeEntities(m[1].replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim();
}

function parsePrice(line: string): number | null {
  const m = /^[₹$]?\s*([\d,]+(?:\.\d+)?)$/.exec(line.replace(/\s/g, ''));
  if (!m) return null;
  const n = Number(m[1].replace(/,/g, ''));
  return Number.isFinite(n) ? n : null;
}

function inferSign(text: string, displayed: number): number {
  if (!Number.isFinite(displayed)) return 0;
  if (displayed < 0) return displayed;
  // The page prints the move as a coloured number, so the text itself has no
  // sign. Read only the clause about the stock, stopping before the market
  // sentence — otherwise "shares fell 1.2%" is cancelled by "Sensex rose 0.1%".
  const stockAt = text.search(/(?:shares?|stock|scrip)/i);
  const tail = stockAt >= 0 ? text.slice(stockAt) : text;
  const sentence = tail.split(/\b(?:Sensex|Nifty|market|index|benchmark)\b/i)[0].toLowerCase();
  const down = /\b(?:down|lower|fell|falling|slipped|dropped|declined|loss|lost)\b/.test(sentence);
  const up = /\b(?:up|higher|gained|gaining|rose|jumped|advanced|gain)\b/.test(sentence);
  const abs = Math.abs(displayed);
  if (down && !up) return -abs;
  if (up && !down) return abs;
  return abs;
}

function parseNotable(lines: string[]): NotableItem[] {
  const start = lines.indexOf('Notable Price Movement');
  if (start < 0) return [];
  const endCandidates = ['Stories & Analysis', 'Key Issues'].map((x) => lines.indexOf(x, start + 1)).filter((i) => i > start);
  const end = endCandidates.length ? Math.min(...endCandidates) : lines.length;
  const sec = lines.slice(start + 1, end);
  const out: NotableItem[] = [];
  const dateRe = /^[A-Z][a-z]{2} \d{1,2}$/;

  for (let i = 0; i < sec.length; i += 1) {
    if (!dateRe.test(sec[i])) continue;
    const date = sec[i];
    let j = i + 1;
    while (j < sec.length && !/^[₹$]/.test(sec[j]) && !dateRe.test(sec[j])) j += 1;
    if (j >= sec.length || !/^[₹$]/.test(sec[j])) {
      i = j - 1;
      continue;
    }
    const price = parsePrice(sec[j]);
    if (price == null) {
      i = j;
      continue;
    }
    let k = j + 1;
    if (k >= sec.length || !/^-?\d+(?:\.\d+)?%$/.test(sec[k])) {
      i = j;
      continue;
    }
    const displayed = Number.parseFloat(sec[k].replace('%', ''));
    k += 1;
    const text: string[] = [];
    while (
      k < sec.length &&
      !/^\d+ sources?$/.test(sec[k]) &&
      !dateRe.test(sec[k]) &&
      sec[k] !== 'View more'
    ) {
      text.push(sec[k]);
      k += 1;
    }
    const sources = /^\d+ sources?$/.test(sec[k] ?? '') ? Number.parseInt(sec[k], 10) : 0;
    const body = text.join(' ').trim();
    if (body) {
      out.push({ date, price, changePct: inferSign(body, displayed), text: body, sources });
    }
    i = k;
  }
  return out.slice(0, 14);
}

function parseKeyIssues(lines: string[]): KeyIssues | null {
  let start = -1;
  for (let i = 0; i < lines.length; i += 1) {
    if (lines[i] !== 'Key Issues') continue;
    if (lines.slice(i + 1, i + 5).includes('Symbol')) {
      start = i;
      break;
    }
  }
  if (start < 0) return null;

  const keys: Record<string, keyof KeyIssues> = {
    Symbol: 'symbol',
    'IPO Date': 'ipoDate',
    CEO: 'ceo',
    'Fulltime Employees': 'employees',
    Sector: 'sector',
    Industry: 'industry',
    Country: 'country',
    Exchange: 'exchange',
  };
  const out: KeyIssues = {
    symbol: '',
    ipoDate: '',
    ceo: '',
    employees: '',
    sector: '',
    industry: '',
    country: '',
    exchange: '',
    description: '',
  };
  const viewMore = lines.indexOf('View More', start + 1);
  const limit = viewMore > start ? viewMore : Math.min(lines.length, start + 40);
  let exchangeValueIndex = -1;
  for (let i = start + 1; i < limit - 1; i += 1) {
    const field = keys[lines[i]];
    if (!field) continue;
    const value = lines[i + 1];
    if (!value || value === 'View More') continue;
    out[field] = value;
    if (field === 'exchange') exchangeValueIndex = i + 1;
    i += 1;
  }
  if (exchangeValueIndex >= 0) {
    out.description = lines
      .slice(exchangeValueIndex + 1, limit)
      .filter((l) => !keys[l] && l !== 'View More')
      .join(' ')
      .trim()
      .slice(0, 2200);
  }
  return out.symbol ? out : null;
}

async function readPage(ticker: string): Promise<{ html: string } | null> {
  const url = `https://r.jina.ai/https://www.perplexity.ai/finance/${encodeURIComponent(ticker)}`;
  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      const res = await fetch(url, {
        headers: {
          'User-Agent': UA,
          Accept: 'text/html',
          'X-Return-Format': 'html',
        },
        signal: AbortSignal.timeout(90_000),
      });
      if (!res.ok) {
        await sleep(1500);
        continue;
      }
      const html = await res.text();
      if (html.length > 50_000) return { html };
    } catch {
      // retry once
    }
    await sleep(1500);
  }
  return null;
}

async function scrapeSymbol(symbol: string): Promise<PerplexityStock | null> {
  const candidates = [`${symbol}.NS`, `${symbol}.BO`];
  let best: PerplexityStock | null = null;
  for (const ticker of candidates) {
    const page = await readPage(ticker);
    if (!page) continue;
    const lines = textLines(page.html);
    const notable = parseNotable(lines);
    const keyIssues = parseKeyIssues(lines);
    if (!notable.length && !keyIssues) continue;
    const candidate: PerplexityStock = {
      symbol,
      ticker,
      title: firstH1(page.html) || symbol,
      source: 'Perplexity Finance (AI summary via r.jina.ai reader)',
      sourceUrl: `https://www.perplexity.ai/finance/${ticker}`,
      fetchedAt: new Date().toISOString(),
      confidence: 'medium',
      notable,
      keyIssues,
      note: 'AI-generated summary from Perplexity Finance. Verify prices and claims against NSE/BSE before trading.',
    };
    if (!best || notable.length + (keyIssues ? 2 : 0) > best.notable.length + (best.keyIssues ? 2 : 0)) {
      best = candidate;
    }
    if (notable.length && keyIssues) break;
  }
  return best;
}

function loadIndex(): IndexFile {
  const fresh: IndexFile = {
    generatedAt: new Date().toISOString(),
    source: 'Perplexity Finance',
    coverage: { totalUniverse: 0, covered: 0, batch: BATCH },
    symbols: {},
  };
  try {
    if (!existsSync(INDEX_FILE)) return fresh;
    const raw = JSON.parse(readFileSync(INDEX_FILE, 'utf8')) as Partial<IndexFile>;
    return {
      ...fresh,
      ...raw,
      symbols: raw.symbols ?? {},
      coverage: { ...fresh.coverage, ...(raw.coverage ?? {}) },
    };
  } catch {
    return fresh;
  }
}

function loadUniverse(): string[] {
  const explicit = (process.env.PERPLEXITY_SYMBOLS ?? '')
    .split(',')
    .map((s) => s.trim().toUpperCase())
    .filter(Boolean);
  if (explicit.length) return explicit;

  const fromAnalysis: string[] = [];
  try {
    if (existsSync(ANALYSIS_FILE)) {
      const a = JSON.parse(readFileSync(ANALYSIS_FILE, 'utf8')) as { stocks?: Record<string, unknown> };
      fromAnalysis.push(...Object.keys(a.stocks ?? {}));
    }
  } catch {
    // ignore
  }
  const fromUniverse: string[] = [];
  try {
    if (existsSync(UNIVERSE_FILE)) {
      const u = JSON.parse(readFileSync(UNIVERSE_FILE, 'utf8')) as { stocks?: { symbol?: string; series?: string }[] };
      for (const row of u.stocks ?? []) {
        if (row.symbol && row.series !== 'B') fromUniverse.push(row.symbol);
      }
    }
  } catch {
    // ignore
  }
  return [...new Set([...fromAnalysis, ...fromUniverse])].filter((s) => /^[A-Z0-9][A-Z0-9&-]{0,19}$/.test(s));
}

async function main(): Promise<void> {
  const all = loadUniverse();
  const index = loadIndex();
  const explicit = Boolean(process.env.PERPLEXITY_SYMBOLS);
  const stale = all
    .filter((s) => !index.symbols[s])
    .concat(all.filter((s) => index.symbols[s]));
  const batch = explicit ? all : stale.slice(0, BATCH);

  console.log(
    `perplexity-finance: ${all.length} symbols · batch ${batch.length}/${BATCH} · covered ${Object.keys(index.symbols).length}`,
  );

  mkdirSync(OUT_DIR, { recursive: true });
  let cursor = 0;
  let done = 0;
  const worker = async (): Promise<void> => {
    while (true) {
      const i = cursor;
      cursor += 1;
      if (i >= batch.length) return;
      const symbol = batch[i];
      try {
        const stock = await scrapeSymbol(symbol);
        if (stock) {
          writeFileSync(join(OUT_DIR, `${symbol}.json`), JSON.stringify(stock));
          index.symbols[symbol] = {
            symbol,
            ticker: stock.ticker,
            title: stock.title,
            fetchedAt: stock.fetchedAt,
            notableCount: stock.notable.length,
            hasKeyIssues: Boolean(stock.keyIssues),
          };
          done += 1;
          console.log(
            `  ${symbol}: ${stock.ticker} · ${stock.notable.length} movements · ${stock.keyIssues ? 'key issues' : 'no key issues'}`,
          );
        } else {
          console.log(`  ${symbol}: no readable Perplexity page`);
        }
      } catch (e) {
        console.log(`  ${symbol}: ${e instanceof Error ? e.message : 'failed'}`);
      }
      await sleep(GAP_MS);
    }
  };
  await Promise.all(Array.from({ length: Math.min(POOL, batch.length) }, worker));

  index.generatedAt = new Date().toISOString();
  index.coverage = {
    totalUniverse: explicit
      ? Math.max(index.coverage.totalUniverse ?? 0, Object.keys(index.symbols).length)
      : all.length,
    covered: Object.keys(index.symbols).length,
    batch: batch.length,
  };
  writeFileSync(INDEX_FILE, JSON.stringify(index));
  console.log(
    `perplexity-finance: wrote ${done} files · covered ${index.coverage.covered}/${index.coverage.totalUniverse}`,
  );
}

main().catch((e) => {
  console.error('perplexity-finance failed:', e instanceof Error ? e.message : e);
  process.exitCode = 1;
});
