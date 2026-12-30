// Publish the dashboard technical lens.
//
// Scrapes the same scanner in.tradingview.com uses (India, NSE, daily),
// then the global TradingView scanner if the India endpoint is thin.
// Each row carries all 26 technical points (11 oscillators, equal weight,
// and 15 moving averages, equal weight; the two groups then count 50/50).
//
// Coverage follows frontend/public/analysis.json: every symbol with a
// fundamental file gets a technical row when TradingView has one, so the
// Technical and Blended lenses cover the whole fundamental screener instead
// of only the top 220 market-cap names. Without analysis.json it falls back
// to the top market-cap names.
//
// Writes frontend/public/tech-screen.json. If the scrape fails or comes back
// thin and a previous file is already on disk (the workflow pre-stages it),
// that file is left in place so a bad run does not blank the charts.
//
// Run: npx tsx scripts/ci/tech-screen.ts
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { TECH_COLUMNS, nseTickerMap, parseScanRows, type TechRow } from '../../frontend/src/lib/lenses.ts';

const OUT = join(process.cwd(), 'frontend', 'public', 'tech-screen.json');
const ANALYSIS = join(process.cwd(), 'frontend', 'public', 'analysis.json');
const UNIVERSE = join(process.cwd(), 'frontend', 'public', 'universe.json');
const LIMIT = 220;
const FULL_RANGE = 6000;
const MIN_ROWS = 40;
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126 Safari/537.36';

interface ScanBody { data?: { s: string; d: unknown[] }[] }

function analysisSymbols(): string[] {
  if (!existsSync(ANALYSIS)) return [];
  try {
    const parsed = JSON.parse(readFileSync(ANALYSIS, 'utf8')) as { stocks?: Record<string, unknown> };
    return Object.keys(parsed.stocks ?? {}).map((s) => s.toUpperCase());
  } catch {
    return [];
  }
}

/** All listed symbols in the universe feed. Coverage-batch names (and BSE,
 *  which the universe lists without a market cap so it sorts late) still have
 *  chart data; including the universe means their Technical read is published
 *  even before an analysis entry exists. */
function universeSymbols(): string[] {
  if (!existsSync(UNIVERSE)) return [];
  try {
    const parsed = JSON.parse(readFileSync(UNIVERSE, 'utf8')) as {
      stocks?: { symbol?: string }[];
    };
    return (parsed.stocks ?? [])
      .map((row) => String(row?.symbol ?? '').trim().toUpperCase())
      .filter(Boolean);
  } catch {
    return [];
  }
}

function remapToAnalysis(rows: TechRow[], byTicker: Map<string, string>): TechRow[] {
  const seen = new Set<string>();
  const out: TechRow[] = [];
  for (const row of rows) {
    const symbol = byTicker.get(row.tv) ?? row.symbol;
    if (seen.has(symbol)) continue;
    seen.add(symbol);
    out.push({ ...row, symbol });
  }
  out.sort((a, b) => (b.techScore ?? -1) - (a.techScore ?? -1));
  return out;
}

async function scan(
  url: string,
  body: unknown,
  label: string,
  alias?: { byTicker: Map<string, string> },
): Promise<TechRow[]> {
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      const res = await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
          'User-Agent': UA,
          Origin: 'https://in.tradingview.com',
          Referer: 'https://in.tradingview.com/',
        },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(20_000),
      });
      if (res.status === 429) {
        await new Promise((r) => setTimeout(r, 4000 * attempt));
        continue;
      }
      if (!res.ok) {
        console.log(`tech-screen: ${label} http ${res.status} (attempt ${attempt})`);
        await new Promise((r) => setTimeout(r, 1500 * attempt));
        continue;
      }
      const json = (await res.json()) as ScanBody;
      let hits = json.data ?? [];
      if (alias) {
        const wanted = new Set([...alias.byTicker.keys()].map((t) => t.split(':').pop() ?? t));
        hits = hits.filter((hit) => wanted.has((String(hit.s).split(':').pop() ?? '').toUpperCase()));
      }
      let rows = parseScanRows(hits);
      if (alias) rows = remapToAnalysis(rows, alias.byTicker);
      console.log(`tech-screen: ${label} returned ${rows.length} names`);
      return rows;
    } catch (err) {
      console.log(`tech-screen: ${label} failed (attempt ${attempt}): ${err instanceof Error ? err.message : err}`);
      await new Promise((r) => setTimeout(r, 1500 * attempt));
    }
  }
  return [];
}

function indiaBody(limit: number) {
  return {
    filter: [{ left: 'exchange', operation: 'equal', right: 'NSE' }],
    options: { lang: 'en' },
    symbols: { query: { types: [] }, tickers: [] },
    sort: { sortBy: 'market_cap_basic', sortOrder: 'desc' },
    range: [0, limit],
    columns: [...TECH_COLUMNS],
    markets: ['india'],
  };
}

function globalBody(limit: number) {
  return {
    filter: [{ left: 'exchange', operation: 'equal', right: 'NSE' }],
    options: { lang: 'en' },
    symbols: { query: { types: [] }, tickers: [] },
    sort: { sortBy: 'market_cap_basic', sortOrder: 'desc' },
    range: [0, limit],
    columns: [...TECH_COLUMNS],
    markets: ['india'],
  };
}

const SYMBOL_CHUNK = 250;

function tickerBody(tickers: string[]) {
  return {
    symbols: { query: { types: [] }, tickers },
    options: { lang: 'en' },
    columns: [...TECH_COLUMNS],
  };
}

/** Query every requested symbol directly. The market-cap range scan below
 *  silently drops small caps past the scanner's row cap (356 analysed names
 *  had no technical row), which left their Day and Short-term cells empty in
 *  the Insights table. Explicit ticker queries cover them. */
async function scanSymbolTickers(
  url: string,
  label: string,
  alias: { byTicker: Map<string, string> },
): Promise<TechRow[]> {
  const tickers = [...alias.byTicker.keys()];
  const bySymbol = new Map<string, TechRow>();
  for (let i = 0; i < tickers.length; i += SYMBOL_CHUNK) {
    const chunk = tickers.slice(i, i + SYMBOL_CHUNK);
    const rows = await scan(url, tickerBody(chunk), label, alias);
    for (const row of rows) bySymbol.set(row.symbol, row);
  }
  return [...bySymbol.values()].sort((a, b) => (b.techScore ?? -1) - (a.techScore ?? -1));
}

function previousCount(): number {
  if (!existsSync(OUT)) return 0;
  try {
    const prev = JSON.parse(readFileSync(OUT, 'utf8')) as { count?: number; rows?: unknown[] };
    return prev.rows?.length ?? prev.count ?? 0;
  } catch {
    return 0;
  }
}

async function main(): Promise<void> {
  const analysed = analysisSymbols();
  const symbols = [...new Set([...analysed, ...universeSymbols()])];
  const alias = symbols.length ? nseTickerMap(symbols) : undefined;
  const range = alias ? FULL_RANGE : LIMIT;
  // The freshness guard is based on the analyst-covered set; the wider
  // universe naturally has names with no TradingView match.
  const minExpected = analysed.length ? Math.max(MIN_ROWS, Math.round(analysed.length * 0.7)) : MIN_ROWS;
  let rows: TechRow[] = [];
  let source = 'in.tradingview.com';
  if (alias) {
    rows = await scanSymbolTickers('https://scanner.tradingview.com/india/scan', 'in.tradingview.com symbols', alias);
    if (rows.length < minExpected) {
      const global = await scanSymbolTickers('https://scanner.tradingview.com/global/scan', 'tradingview.com global symbols', alias);
      if (global.length > rows.length) {
        rows = global;
        source = 'tradingview.com';
      }
    }
  }
  if (rows.length < minExpected) {
    const broad = await scan('https://scanner.tradingview.com/india/scan', indiaBody(range), 'in.tradingview.com', alias);
    if (broad.length > rows.length) {
      rows = broad;
      source = 'in.tradingview.com';
    }
    if (rows.length < minExpected) {
      const global = await scan('https://scanner.tradingview.com/global/scan', globalBody(range), 'tradingview.com global', alias);
      if (global.length > rows.length) {
        rows = global;
        source = 'tradingview.com';
      }
    }
  }
  if (rows.length < MIN_ROWS || rows.length < minExpected) {
    const kept = previousCount();
    if (kept > rows.length) {
      console.log(`tech-screen: scrape thin (${rows.length} names, expected ~${alias ? symbols.length : MIN_ROWS}); keeping previous file (${kept} names)`);
      return;
    }
    if (rows.length < MIN_ROWS) {
      console.error('tech-screen: no rows and no previous file');
      process.exitCode = 1;
      return;
    }
  }
  const payload = {
    asOf: new Date().toISOString(),
    source,
    market: 'india',
    count: rows.length,
    rows,
  };
  writeFileSync(OUT, JSON.stringify(payload));
  const top = rows[0];
  const coverage = symbols.length
    ? ` (${rows.length}/${symbols.length} requested, ${analysed.length} analysed)`
    : '';
  console.log(`tech-screen: wrote ${rows.length} names${coverage} from ${source}; top ${top?.symbol} ${top?.techScore} ${top?.rating}`);
}

main().catch((err) => {
  console.error('tech-screen failed:', err instanceof Error ? err.message : err);
  process.exitCode = 1;
});
