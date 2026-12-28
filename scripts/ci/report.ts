import { pool } from '@trading/shared';
import { writeFileSync, mkdirSync, readFileSync, existsSync } from 'fs';
import { join } from 'path';

const API = process.env.REPORT_API_URL ?? 'http://127.0.0.1:8080';

const YAHOO_UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0 Safari/537.36';

async function fetchJson(path: string): Promise<unknown | null> {
  try {
    const res = await fetch(`${API}${path}`);
    if (!res.ok) return null;
    return (await res.json()) as unknown;
  } catch {
    return null;
  }
}

/** Real NIFTY 50 level from Yahoo Finance (^NSEI chart endpoint — free, no key).
 *  Returns null when no real quote can be obtained so the snapshot ships
 *  `index: null` instead of the market-data simulator's synthetic level. */
async function fetchNiftyIndex(): Promise<Record<string, unknown> | null> {
  try {
    const res = await fetch(
      'https://query1.finance.yahoo.com/v8/finance/chart/%5ENSEI?range=5d&interval=1d',
      { headers: { 'User-Agent': YAHOO_UA }, signal: AbortSignal.timeout(15_000) },
    );
    if (!res.ok) return null;
    const body = (await res.json()) as {
      chart?: {
        result?: Array<{
          timestamp?: number[];
          indicators?: {
            quote?: Array<{
              open?: (number | null)[];
              high?: (number | null)[];
              low?: (number | null)[];
              close?: (number | null)[];
            }>;
          };
        }>;
      };
    };
    const result = body.chart?.result?.[0];
    const stamps = result?.timestamp ?? [];
    const quote = result?.indicators?.quote?.[0];
    const bars: Array<{ ts: number; open: number; high: number; low: number; close: number }> = [];
    for (let i = 0; i < stamps.length; i++) {
      const close = quote?.close?.[i];
      if (typeof close !== 'number' || !isFinite(close) || close <= 0) continue;
      const open = quote?.open?.[i];
      const high = quote?.high?.[i];
      const low = quote?.low?.[i];
      bars.push({
        ts: stamps[i] * 1000,
        open: typeof open === 'number' && open > 0 ? open : close,
        high: typeof high === 'number' && high > 0 ? high : close,
        low: typeof low === 'number' && low > 0 ? low : close,
        close,
      });
    }
    // Two bars are required to derive prevClose/change honestly.
    if (bars.length < 2) return null;
    const last = bars[bars.length - 1];
    const prev = bars[bars.length - 2];
    const change = last.close - prev.close;
    const r4 = (n: number): number => Math.round(n * 10000) / 10000;
    return {
      instrumentId: 0,
      symbol: 'NIFTY50',
      price: r4(last.close),
      prevClose: r4(prev.close),
      change: r4(change),
      changePct: r4((change / prev.close) * 100),
      dayOpen: r4(last.open),
      dayHigh: r4(last.high),
      dayLow: r4(last.low),
      dayVolume: 0,
      ts: last.ts,
      timestamp: last.ts,
      source: 'yahoo-finance:^NSEI',
    };
  } catch {
    return null;
  }
}

interface DailySignalRow {
  id?: string | number;
  symbol?: string;
  strategy?: string;
  direction?: string;
  price?: number;
  strength?: number;
  reason?: string;
  indicatorSnapshot?: Record<string, unknown> | null;
  ts?: number;
}

/** Snapshot signal feed, sourced from scripts/ci/signals.ts output
 *  (frontend/public/signals.json): the same 8 strategies the algorithm-engine
 *  runs, but over REAL Yahoo daily bars. The API's /api/signals feed is
 *  produced over the simulator's GBM 1m bars, so it is only used when the
 *  real-data file is missing — and every row is badged as simulated. */
function loadSnapshotSignals(
  limit: number,
  idBySymbol: Map<string, number>,
  apiFeed: unknown,
): Array<Record<string, unknown>> {
  const file = join(process.cwd(), 'frontend', 'public', 'signals.json');
  if (existsSync(file)) {
    try {
      const raw = JSON.parse(readFileSync(file, 'utf8')) as { data?: Record<string, DailySignalRow[]> };
      const rows: DailySignalRow[] = [];
      for (const sigs of Object.values(raw.data ?? {})) {
        if (Array.isArray(sigs)) rows.push(...sigs);
      }
      if (rows.length) {
        rows.sort((a, b) => Number(b.ts ?? 0) - Number(a.ts ?? 0));
        console.log(`report: snapshot signals from signals.json (real Yahoo daily bars), ${rows.length} rows`);
        return rows.slice(0, limit).map((s) => ({
          ...s,
          instrumentId: idBySymbol.get(String(s.symbol ?? '')) ?? 0,
          source: 'yahoo-daily-bars',
        }));
      }
    } catch {
      // fall through to the badged API feed below
    }
  }
  console.warn('report: signals.json unavailable — snapshot signals fall back to the simulated intraday feed (badged)');
  const rows = Array.isArray(apiFeed) ? (apiFeed as Array<Record<string, unknown>>) : [];
  return rows
    .slice(0, limit)
    .map((s) => ({ ...s, simulated: true, source: 'SIMULATED-INTRADAY' }));
}

async function main() {
  const [instruments, candles, signals, orders, trades, positions, account, latestSignals, newsCount] = await Promise.all([
    pool.query('SELECT COUNT(*) as count FROM instruments'),
    pool.query('SELECT COUNT(*) as count FROM candles'),
    pool.query('SELECT COUNT(*) as count FROM signals'),
    pool.query('SELECT COUNT(*) as count FROM orders'),
    pool.query('SELECT COUNT(*) as count FROM trades'),
    pool.query('SELECT COUNT(*) as count FROM positions WHERE quantity > 0'),
    pool.query('SELECT cash_balance, equity FROM accounts WHERE id = 1'),
    pool.query(`
      SELECT i.symbol, s.direction, s.strategy, s.reason, s.ts
      FROM signals s
      JOIN instruments i ON s.instrument_id = i.id
      ORDER BY s.ts DESC
      LIMIT 5
    `),
    pool.query('SELECT COUNT(*) as count FROM news_events'),
  ]);

  const report = {
    timestamp: new Date().toISOString(),
    instruments: +instruments.rows[0].count,
    candles: +candles.rows[0].count,
    signals: +signals.rows[0].count,
    orders: +orders.rows[0].count,
    trades: +trades.rows[0].count,
    openPositions: +positions.rows[0].count,
    news: +newsCount.rows[0].count,
    account: account.rows[0] || null,
    latestSignals: latestSignals.rows,
  };

  console.log(JSON.stringify(report, null, 2));

  writeFileSync(join(process.cwd(), 'scripts', 'ci', 'report-latest.json'), JSON.stringify(report, null, 2));

  // Snapshot for the deployed frontend: captures the live API state at the end
  // of the run so the Vercel UI can render real data even with no backend.
  // Note: no `news` key — the API's news rows are synthetic demo events (the
  // static UI ignores them anyway and reads real Google News, see ws.ts).
  const [overviewRaw, instrumentQuotes, apiSignals, niftyIndex] = await Promise.all([
    fetchJson('/api/market/overview'),
    fetchJson('/api/instruments'),
    fetchJson('/api/signals?limit=60'),
    fetchNiftyIndex(),
  ]);

  // Replace the simulator's synthetic index level with a real Yahoo ^NSEI
  // quote — null when no real quote is obtainable, never a fabricated level.
  const overview =
    overviewRaw && typeof overviewRaw === 'object'
      ? { ...(overviewRaw as Record<string, unknown>), index: niftyIndex }
      : null;

  const idBySymbol = new Map<string, number>();
  const safeInstruments = Array.isArray(instrumentQuotes)
    ? (instrumentQuotes as Array<Record<string, unknown>>).filter((row) => {
        const sym = String(row?.symbol ?? '');
        const id = Number(row?.id ?? 0);
        const price = Number(row?.price);
        if (!(sym && id)) return false;
        if (!(Number.isFinite(price) && price > 0)) {
          console.warn(`report: dropping instrument ${sym} with invalid price ${String(row?.price)}`);
          return false;
        }
        idBySymbol.set(sym, id);
        return true;
      })
    : [];

  const uiSnapshot = {
    generatedAt: report.timestamp,
    report,
    overview,
    instruments: safeInstruments,
    signals: loadSnapshotSignals(60, idBySymbol, apiSignals),
  };
  mkdirSync(join(process.cwd(), 'frontend', 'public'), { recursive: true });
  writeFileSync(
    join(process.cwd(), 'frontend', 'public', 'snapshot.json'),
    JSON.stringify(uiSnapshot),
  );

  await pool.end();
}

main().catch((e) => {
  console.error('Report generation failed:', e instanceof Error ? e.message : e);
  process.exit(1);
});
