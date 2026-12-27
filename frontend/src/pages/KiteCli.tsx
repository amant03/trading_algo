import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { fetchWithTimeout } from '../api';
import { useAuth } from '../auth';
import StockLink from '../components/StockLink';
import { cls, fmt, fmtCompact, fmtMoney, fmtPct, fmtSessionStamp, timeAgo } from '../format';
import { ensureFundamentals, refreshSymbols, useLive } from '../ws';
import { usePageMeta } from '../seo';
import { rankSearch } from '../lib/searchRank';
import {
  KITE_SHORTCUTS,
  KITE_WORKSPACES,
  completeKiteCommand,
  executeKiteCommand,
  type KiteChartResponse,
  type KiteCliContext,
  type KiteCliResult,
  type KiteLine,
  type KitePaperDaily,
  type KitePaperData,
  type KitePaperLatest,
  type KiteRemoteHit,
  type KiteWorkspaceId,
} from '../lib/kiteCli';
import type { StockAnalysis, StockAnalysisMetrics } from '../types';

type ScreenId = KiteWorkspaceId | 'console';

const HISTORY_KEY = 'tradealgo.kitecli.history.v1';
const HISTORY_LIMIT = 50;
const MAX_ENTRIES = 80;

const QUICK_COMMANDS = [
  'kite market ltp NSE:INFY',
  'kite stock INFY',
  'kite market movers',
  'kite portfolio holdings',
  'kite watchlist list',
];

const PAPER_LATEST_URLS = [
  'https://cdn.jsdelivr.net/gh/amant03/trading_algo@automation-data/frontend/public/paper/latest.json',
  'https://raw.githubusercontent.com/amant03/trading_algo/automation-data/frontend/public/paper/latest.json',
  '/paper/latest.json',
];

const PAPER_DAILY_URLS = [
  'https://cdn.jsdelivr.net/gh/amant03/trading_algo@automation-data/frontend/public/paper/daily.json',
  'https://raw.githubusercontent.com/amant03/trading_algo/automation-data/frontend/public/paper/daily.json',
  '/paper/daily.json',
];

async function fetchFirstJson<T>(urls: string[]): Promise<T | null> {
  for (const url of urls) {
    try {
      const res = await fetchWithTimeout(url, { cache: 'no-store' }, 8000);
      if (!res.ok) continue;
      const contentType = res.headers.get('content-type') ?? '';
      if (contentType.includes('text/html')) continue;
      const data = (await res.json()) as T;
      if (data && typeof data === 'object') return data;
    } catch {
      // try the next mirror
    }
  }
  return null;
}

let paperCache: { at: number; data: KitePaperData } | null = null;
let paperInflight: Promise<KitePaperData> | null = null;

async function loadKitePaper(force = false): Promise<KitePaperData> {
  if (!force && paperCache && Date.now() - paperCache.at < 60_000) return paperCache.data;
  if (paperInflight) return paperInflight;
  paperInflight = (async () => {
    const [latest, daily] = await Promise.all([
      fetchFirstJson<KitePaperLatest>(PAPER_LATEST_URLS),
      fetchFirstJson<KitePaperDaily>(PAPER_DAILY_URLS),
    ]);
    const data: KitePaperData = { latest, daily };
    if (latest || daily) paperCache = { at: Date.now(), data };
    return data;
  })().finally(() => {
    paperInflight = null;
  });
  return paperInflight;
}

function usePaperData(): { data: KitePaperData | null; loading: boolean; error: string | null } {
  const [data, setData] = useState<KitePaperData | null>(paperCache?.data ?? null);
  const [loading, setLoading] = useState(!paperCache);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancel = false;
    if (!paperCache) setLoading(true);
    loadKitePaper()
      .then((next) => {
        if (cancel) return;
        setData(next);
        setError(!next.latest && !next.daily ? 'Paper book data could not be loaded right now.' : null);
      })
      .catch(() => {
        if (!cancel) setError('Paper book data could not be loaded right now.');
      })
      .finally(() => {
        if (!cancel) setLoading(false);
      });
    return () => {
      cancel = true;
    };
  }, []);

  return { data, loading, error };
}

async function searchRemoteSymbols(query: string): Promise<KiteRemoteHit[]> {
  try {
    const res = await fetchWithTimeout(`/api/search?q=${encodeURIComponent(query)}`, { cache: 'no-store' }, 8000);
    if (!res.ok) return [];
    const body = (await res.json()) as { hits?: KiteRemoteHit[] };
    return Array.isArray(body.hits) ? body.hits : [];
  } catch {
    return [];
  }
}

async function fetchChartRows(symbol: string, range: string): Promise<KiteChartResponse> {
  const res = await fetchWithTimeout(
    `/api/chart?symbol=${encodeURIComponent(symbol)}&range=${encodeURIComponent(range)}`,
    { cache: 'no-store' },
    15_000,
  );
  if (!res.ok) {
    const body = (await res.json().catch(() => null)) as { error?: string } | null;
    throw new Error(body?.error || `chart request failed (${res.status})`);
  }
  return (await res.json()) as KiteChartResponse;
}

function createPageContext(): KiteCliContext {
  return {
    state: () => {
      const live = useLive.getState();
      const auth = useAuth.getState();
      return {
        mode: live.mode,
        quotes: live.snapshots,
        overview: live.overview,
        instruments: live.instruments,
        universe: live.universe,
        fundamentals: live.fundamentals,
        watchlist: live.watchlist,
        user: auth.user,
        localProfile: typeof auth.token === 'string' && auth.token.startsWith('local.'),
      };
    },
    refreshSymbols,
    ensureFundamentals,
    searchRemote: searchRemoteSymbols,
    fetchChart: fetchChartRows,
    loadPaper: () => loadKitePaper(),
    toggleWatch: (symbol) => useLive.getState().toggleWatch(symbol),
  };
}

function readHistory(): string[] {
  try {
    const raw = localStorage.getItem(HISTORY_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((item): item is string => typeof item === 'string').slice(-HISTORY_LIMIT);
  } catch {
    return [];
  }
}

function writeHistory(history: string[]): void {
  try {
    localStorage.setItem(HISTORY_KEY, JSON.stringify(history.slice(-HISTORY_LIMIT)));
  } catch {
    // storage unavailable: session history still works
  }
}

function feedLabel(mode: string): string {
  if (mode === 'live') return 'Live stream';
  if (mode === 'relay') return 'Live relay';
  if (mode === 'polling') return 'REST polling';
  if (mode === 'snapshot') return 'Published snapshot';
  return 'Offline';
}

interface ConsoleEntry {
  id: number;
  command: string;
  lines: KiteLine[];
  json?: unknown;
  ok: boolean;
  ts: number;
}

function ConsoleLine({ line }: { line: KiteLine }) {
  const content = (
    <span className="kcli-line-text">
      {line.spans.map((span, index) => (
        <span key={index} className={span.tone ? `kcli-${span.tone}` : undefined}>
          {span.text}
        </span>
      ))}
    </span>
  );
  if (!line.href) return <div className="kcli-line">{content}</div>;
  const external = line.href.startsWith('/stock/') || line.href.startsWith('/asset/');
  return (
    <div className="kcli-line">
      <Link
        className="kcli-link"
        to={line.href}
        {...(external ? { target: '_blank', rel: 'noopener noreferrer' } : {})}
      >
        {content}
      </Link>
    </div>
  );
}

function ConsoleEntryView({ entry }: { entry: ConsoleEntry }) {
  return (
    <div className="kcli-entry">
      <div className="kcli-cmdline">
        <span className="kcli-cmdprompt">kite</span>
        <span className="kcli-cmdsep" aria-hidden="true">
          &gt;
        </span>
        <span className="kcli-cmdtext">{entry.command}</span>
      </div>
      {entry.json !== undefined ? (
        <pre className="kcli-json">{JSON.stringify(entry.json, null, 2)}</pre>
      ) : (
        <div className={cls('kcli-output', !entry.ok && 'is-error')}>
          {entry.lines.map((line, index) => (
            <ConsoleLine key={index} line={line} />
          ))}
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Workspaces
// ---------------------------------------------------------------------------

function OverviewWorkspace() {
  const overview = useLive((s) => s.overview);
  if (!overview) {
    return (
      <div className="kcli-empty">
        Waiting for market data. The overview fills in as soon as the live feed or the published snapshot arrives.
      </div>
    );
  }
  const index = overview.index;
  const market = overview.market;
  const gainers = (overview.gainers ?? []).slice(0, 5);
  const losers = (overview.losers ?? []).slice(0, 5);
  const volume = (overview.topVolume ?? []).slice(0, 5);
  const sectors = overview.sectorPerformance ?? [];
  const sectorRows = [...sectors.slice(0, 5), ...sectors.slice(-5).reverse()].filter(
    (row, pos, all) => all.findIndex((other) => other.sector === row.sector) === pos,
  );
  const indexTone = index.changePct > 0 ? 'up' : index.changePct < 0 ? 'down' : '';

  return (
    <div className="kcli-ws">
      <div className="kcli-ws-band">
        <div className="kcli-index">
          <span className="kcli-label">{index.symbol || 'NIFTY 50'}</span>
          <strong className={cls('kcli-big mono', indexTone)}>{fmt(index.price)}</strong>
          <span className={cls('mono kcli-index-chg', indexTone)}>{fmtPct(index.changePct)}</span>
          {overview.updatedAt ? (
            <span className="kcli-caption mono">{fmtSessionStamp(overview.updatedAt)}</span>
          ) : null}
        </div>
        <div className="kcli-breadth" aria-label="Market breadth">
          <div>
            <span className="kcli-label">Advancers</span>
            <b className="mono up">{market.advancers}</b>
          </div>
          <div>
            <span className="kcli-label">Decliners</span>
            <b className="mono down">{market.decliners}</b>
          </div>
          <div>
            <span className="kcli-label">Unchanged</span>
            <b className="mono muted">{market.unchanged}</b>
          </div>
        </div>
      </div>

      <div className="kcli-ws-grid-3">
        <MoverTable title="Top gainers" rows={gainers} />
        <MoverTable title="Top losers" rows={losers} />
        <MoverTable title="Most active" rows={volume} volume />
      </div>

      {sectorRows.length ? (
        <div className="kcli-block kcli-sectors">
          <h3>Sector performance</h3>
          <div className="kcli-sector-grid">
            {sectorRows.map((row) => (
              <div className="kcli-sector-row" key={row.sector}>
                <span>{row.sector}</span>
                <span className="kcli-sector-nums">
                  <b className={cls('mono', row.changePct >= 0 ? 'up' : 'down')}>{fmtPct(row.changePct)}</b>
                  <small className="mono dim">{row.count}</small>
                </span>
              </div>
            ))}
          </div>
        </div>
      ) : null}

      <div className="kcli-ws-foot">
        <span>Live quotes from the market feed; click a symbol to open its stock page in a new tab.</span>
        <Link className="kcli-ws-link" to="/insights">
          Open Market Insights
        </Link>
      </div>
    </div>
  );
}

function MoverTable({
  title,
  rows,
  volume = false,
}: {
  title: string;
  rows: { symbol: string; price: number; changePct: number; dayVolume: number }[];
  volume?: boolean;
}) {
  return (
    <div className="kcli-block">
      <h3>{title}</h3>
      {rows.length ? (
        <table className="kcli-table">
          <thead>
            <tr>
              <th>Symbol</th>
              <th className="num">{volume ? 'Volume' : 'Last'}</th>
              <th className="num">{volume ? 'Change' : 'Change'}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.symbol}>
                <td>
                  <StockLink symbol={row.symbol} className="kcli-sym">
                    {row.symbol}
                  </StockLink>
                </td>
                <td className="num">{volume ? (row.dayVolume ? fmtCompact(row.dayVolume) : '-') : fmt(row.price)}</td>
                <td className={cls('num', row.changePct >= 0 ? 'up' : 'down')}>{fmtPct(row.changePct)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <p className="kcli-inline-empty">No quote rows yet.</p>
      )}
    </div>
  );
}

function MarketsWorkspace() {
  const snapshots = useLive((s) => s.snapshots);
  const instruments = useLive((s) => s.instruments);
  const [filter, setFilter] = useState('');
  const [sort, setSort] = useState<'change' | 'volume' | 'name'>('change');

  const meta = useMemo(() => {
    const map = new Map<string, { name: string; sector: string }>();
    for (const inst of instruments) {
      map.set(inst.symbol, { name: inst.name || inst.symbol, sector: inst.sector || '' });
    }
    return map;
  }, [instruments]);

  const rows = useMemo(() => {
    const query = filter.trim().toUpperCase();
    const list = Object.values(snapshots)
      .map((quote) => {
        const info = meta.get(quote.symbol);
        return {
          ...quote,
          name: info?.name ?? quote.symbol,
          sector: info?.sector ?? '',
        };
      })
      .filter((row) => !query || row.symbol.includes(query) || row.name.toUpperCase().includes(query));
    if (sort === 'volume') list.sort((a, b) => b.dayVolume - a.dayVolume);
    else if (sort === 'name') list.sort((a, b) => a.symbol.localeCompare(b.symbol));
    else list.sort((a, b) => b.changePct - a.changePct);
    return list.slice(0, 60);
  }, [snapshots, meta, filter, sort]);

  return (
    <div className="kcli-ws">
      <div className="kcli-ws-tools">
        <label className="sr-only" htmlFor="kcli-market-filter">
          Filter symbols
        </label>
        <input
          id="kcli-market-filter"
          className="input kcli-filter"
          value={filter}
          placeholder="Filter symbol or company"
          onChange={(event) => setFilter(event.target.value)}
        />
        <div className="kcli-sort" role="group" aria-label="Sort markets">
          {(['change', 'volume', 'name'] as const).map((key) => (
            <button
              key={key}
              type="button"
              className={cls('kcli-sort-btn', sort === key && 'active')}
              aria-pressed={sort === key}
              onClick={() => setSort(key)}
            >
              {key === 'change' ? 'Change' : key === 'volume' ? 'Volume' : 'A to Z'}
            </button>
          ))}
        </div>
      </div>
      {rows.length ? (
        <table className="kcli-table kcli-table-full">
          <thead>
            <tr>
              <th>Company</th>
              <th>Sector</th>
              <th className="num">Last</th>
              <th className="num">Change</th>
              <th className="num">Volume</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.symbol}>
                <td>
                  <StockLink symbol={row.symbol} className="kcli-sym">
                    {row.symbol}
                  </StockLink>
                  <span className="kcli-cell-sub">{row.name}</span>
                </td>
                <td className="kcli-cell-muted">{row.sector || '-'}</td>
                <td className="num">{fmt(row.price)}</td>
                <td className={cls('num', row.changePct >= 0 ? 'up' : 'down')}>{fmtPct(row.changePct)}</td>
                <td className="num">{row.dayVolume ? fmtCompact(row.dayVolume) : '-'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <div className="kcli-empty">
          No live quotes match this filter. Clear the filter or wait for the quote feed to populate.
        </div>
      )}
      <div className="kcli-ws-foot">
        <span>Showing up to 60 names from the current quote store.</span>
        <Link className="kcli-ws-link" to="/screener">
          Open Screener
        </Link>
      </div>
    </div>
  );
}

function metricValue(
  analysis: StockAnalysis,
  key: keyof StockAnalysisMetrics,
): number | null {
  const direct = analysis.metrics?.[key];
  if (typeof direct === 'number' && Number.isFinite(direct)) return direct;
  const derived = analysis.financials?.views?.[analysis.financials.defaultView]?.derived;
  if (!derived) return null;
  switch (key) {
    case 'roe':
      return derived.roe;
    case 'roce':
      return derived.roce;
    case 'roa':
      return derived.roa;
    case 'netMargin':
      return derived.netMargin;
    case 'operatingMargin':
      return derived.operatingMargin;
    case 'revenueGrowth':
      return derived.revenueGrowth;
    case 'earningsGrowth':
      return derived.earningsGrowth;
    case 'debtToEquity':
      return derived.debtToEquity;
    case 'currentRatio':
      return derived.currentRatio;
    case 'quickRatio':
      return derived.quickRatio;
    case 'eps':
      return derived.eps;
    case 'peg':
      return derived.peg;
    default:
      return null;
  }
}

function metricText(value: number | null, suffix = ''): string {
  if (value == null || !Number.isFinite(value)) return '-';
  return `${Number(value.toFixed(2))}${suffix}`;
}

function ratingTone(rating: string): string {
  if (rating === 'Strong Buy' || rating === 'Buy') return 'up';
  if (rating === 'Strong Sell' || rating === 'Sell') return 'down';
  return 'amber';
}

function ResearchWorkspace() {
  const universe = useLive((s) => s.universe);
  const instruments = useLive((s) => s.instruments);
  const fundamentals = useLive((s) => s.fundamentals);
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const analysis = useLive((s) => (selected ? s.fundamentals[selected] : undefined));
  const quote = useLive((s) => (selected ? s.snapshots[selected] : undefined));

  const catalog = useMemo(() => {
    const map = new Map<string, { symbol: string; name: string; sector: string; series?: string; mktCap?: number | null }>();
    for (const u of universe) {
      map.set(u.symbol, { symbol: u.symbol, name: u.name, sector: '', series: u.series, mktCap: u.mktCap });
    }
    for (const inst of instruments) {
      const prev = map.get(inst.symbol);
      map.set(inst.symbol, {
        symbol: inst.symbol,
        name: inst.name || prev?.name || inst.symbol,
        sector: inst.sector || prev?.sector || '',
        series: prev?.series,
        mktCap: inst.marketCap || prev?.mktCap || null,
      });
    }
    for (const sym of Object.keys(fundamentals)) {
      if (map.has(sym)) continue;
      const row = fundamentals[sym];
      map.set(sym, {
        symbol: sym,
        name: row.name || sym,
        sector: row.sector || '',
        mktCap: row.marketCap ?? null,
      });
    }
    return [...map.values()];
  }, [universe, instruments, fundamentals]);

  const results = useMemo(() => rankSearch(catalog, query, 8), [catalog, query]);

  useEffect(() => {
    if (!selected) return;
    let cancel = false;
    setLoading(true);
    void refreshSymbols([selected]);
    void ensureFundamentals([selected])
      .catch(() => {})
      .finally(() => {
        if (!cancel) setLoading(false);
      });
    return () => {
      cancel = true;
    };
  }, [selected]);

  const choose = (symbol: string) => {
    setSelected(symbol);
    setQuery('');
  };

  const startSymbols = ['RELIANCE', 'INFY', 'TCS', 'HDFCBANK'];

  return (
    <div className="kcli-ws">
      <div className="kcli-search-wrap">
        <label className="sr-only" htmlFor="kcli-research-search">
          Search a stock for research
        </label>
        <input
          id="kcli-research-search"
          className="input kcli-search-input"
          value={query}
          placeholder="Search a company or symbol"
          onChange={(event) => setQuery(event.target.value)}
        />
        {query.trim().length >= 2 ? (
          <div className="kcli-search-results" role="listbox" aria-label="Search results">
            {results.length ? (
              results.map((row) => (
                <button
                  key={row.symbol}
                  type="button"
                  role="option"
                  className="kcli-search-result"
                  onClick={() => choose(row.symbol)}
                >
                  <span className="kcli-search-sym mono">{row.symbol}</span>
                  <span className="kcli-search-name">{row.name}</span>
                </button>
              ))
            ) : (
              <div className="kcli-search-none">No match in the covered universe.</div>
            )}
          </div>
        ) : null}
      </div>

      {!selected ? (
        <div className="kcli-research-empty">
          <p className="kcli-empty" style={{ padding: '4px 0 10px' }}>
            Search a listed company to read its Stock Insight: rating, fair value, key ratios and model checks.
          </p>
          <div className="kcli-picks" aria-label="Suggested symbols">
            {startSymbols.map((symbol) => (
              <button key={symbol} type="button" className="kcli-pick" onClick={() => choose(symbol)}>
                {symbol}
              </button>
            ))}
          </div>
        </div>
      ) : (
        <ResearchCard
          symbol={selected}
          analysis={analysis}
          quote={quote}
          loading={loading}
        />
      )}
    </div>
  );
}

function ResearchCard({
  symbol,
  analysis,
  quote,
  loading,
}: {
  symbol: string;
  analysis: StockAnalysis | undefined;
  quote: { price: number; changePct: number; ts: number } | undefined;
  loading: boolean;
}) {
  if (!analysis) {
    return (
      <div className="kcli-research">
        <div className="kcli-research-head">
          <span className="kcli-research-sym mono">{symbol}</span>
          {quote ? (
            <span className={cls('mono', quote.changePct >= 0 ? 'up' : 'down')}>
              {fmt(quote.price)} ({fmtPct(quote.changePct)})
            </span>
          ) : null}
        </div>
        {loading ? (
          <p className="kcli-empty" style={{ padding: '4px 0' }}>
            Loading research for {symbol}...
          </p>
        ) : (
          <p className="kcli-empty" style={{ padding: '4px 0' }}>
            No research model is published for {symbol} yet. Open the stock page for whatever data is available.
          </p>
        )}
        <div>
          <StockLink symbol={symbol} className="kcli-ws-link">
            Open stock page
          </StockLink>
        </div>
      </div>
    );
  }

  const verdict = analysis.verdict;
  const tone = ratingTone(verdict.rating);
  const fairText =
    verdict.fairValueMid != null
      ? `${fmtMoney(verdict.fairValueMid)}${
          verdict.fairValueLow != null && verdict.fairValueHigh != null
            ? ` (${fmtMoney(verdict.fairValueLow)} to ${fmtMoney(verdict.fairValueHigh)})`
            : ''
        }`
      : '-';
  const pe = metricValue(analysis, 'pe');
  const pb = metricValue(analysis, 'pb');
  const roe = metricValue(analysis, 'roe');
  const roce = metricValue(analysis, 'roce');
  const debt = metricValue(analysis, 'debtToEquity');
  const dividend = metricValue(analysis, 'dividendYield');
  const screens = analysis.screens;

  return (
    <div className="kcli-research">
      <div className="kcli-research-head">
        <h3>{analysis.name || symbol}</h3>
        <span className="kcli-research-sym mono">{symbol}</span>
        {quote ? (
          <span className={cls('mono', quote.changePct >= 0 ? 'up' : 'down')}>
            {fmt(quote.price)} ({fmtPct(quote.changePct)})
          </span>
        ) : null}
      </div>
      <p className="kcli-research-summary">{verdict.summary}</p>

      <dl className="kcli-facts">
        <div className="kcli-fact">
          <dt>Rating</dt>
          <dd className={tone}>
            {verdict.rating} <small className="mono">({verdict.score}/100)</small>
          </dd>
        </div>
        <div className="kcli-fact">
          <dt>Fair value</dt>
          <dd>{fairText}</dd>
        </div>
        <div className="kcli-fact">
          <dt>Margin of safety</dt>
          <dd className={verdict.marginOfSafety >= 0 ? 'up' : 'down'}>
            {verdict.marginOfSafety >= 0 ? '+' : ''}
            {verdict.marginOfSafety.toFixed(1)}%
          </dd>
        </div>
        <div className="kcli-fact">
          <dt>Market cap</dt>
          <dd>{analysis.marketCap ? fmtCompact(analysis.marketCap) : '-'}</dd>
        </div>
        <div className="kcli-fact">
          <dt>P/E</dt>
          <dd>{metricText(pe)}</dd>
        </div>
        <div className="kcli-fact">
          <dt>P/B</dt>
          <dd>{metricText(pb)}</dd>
        </div>
        <div className="kcli-fact">
          <dt>ROE</dt>
          <dd>{metricText(roe, '%')}</dd>
        </div>
        <div className="kcli-fact">
          <dt>ROCE</dt>
          <dd>{metricText(roce, '%')}</dd>
        </div>
        <div className="kcli-fact">
          <dt>Debt / equity</dt>
          <dd>{metricText(debt)}</dd>
        </div>
        <div className="kcli-fact">
          <dt>Dividend yield</dt>
          <dd>{metricText(dividend, '%')}</dd>
        </div>
      </dl>

      {screens ? (
        <div className="kcli-checks">
          {[
            { label: 'Business quality', result: screens.buffett },
            { label: 'Growth', result: screens.lynch },
            { label: 'Valuation', result: screens.graham },
          ].map((row) => (
            <div className="kcli-check" key={row.label}>
              <h4>{row.label}</h4>
              <b className="mono">{row.result.score}</b>
              <span className="mono dim">/ 100</span>
              <p>{row.result.thesis}</p>
            </div>
          ))}
        </div>
      ) : null}

      <div className="kcli-ws-foot">
        <span>Model checks are prompts to investigate, not a recommendation.</span>
        <StockLink symbol={symbol} className="kcli-ws-link">
          Open full analysis
        </StockLink>
      </div>
    </div>
  );
}

function PortfolioWorkspace() {
  const { data, loading, error } = usePaperData();
  const latest = data?.latest ?? null;
  if (loading && !latest) return <div className="kcli-empty">Loading the published paper book...</div>;
  if (error && !latest) {
    return (
      <div className="kcli-empty">
        {error}{' '}
        <Link className="kcli-ws-link" to="/paper">
          Open Paper Trades
        </Link>
      </div>
    );
  }
  if (!latest) {
    return <div className="kcli-empty">No paper book data has been published yet.</div>;
  }
  const positions = latest.openPositions ?? [];
  const pnlTone = (value: number | null | undefined) =>
    value == null ? '' : value >= 0 ? 'up' : 'down';

  return (
    <div className="kcli-ws">
      <div className="kcli-figure-grid">
        <div className="kcli-figure">
          <span>Equity</span>
          <b className="mono">{fmtMoney(latest.equity)}</b>
        </div>
        <div className="kcli-figure">
          <span>Cash</span>
          <b className="mono">{fmtMoney(latest.cash)}</b>
        </div>
        <div className="kcli-figure">
          <span>Invested</span>
          <b className="mono">{fmtMoney(latest.invested)}</b>
        </div>
        <div className="kcli-figure">
          <span>Total return</span>
          <b className={cls('mono', pnlTone(latest.totalReturnPct))}>
            {latest.totalReturnPct != null ? `${latest.totalReturnPct >= 0 ? '+' : ''}${latest.totalReturnPct.toFixed(2)}%` : '-'}
          </b>
        </div>
        <div className="kcli-figure">
          <span>Day P&L</span>
          <b className={cls('mono', pnlTone(latest.dayPnl))}>{fmtMoney(latest.dayPnl)}</b>
        </div>
        <div className="kcli-figure">
          <span>Trading days</span>
          <b className="mono">{latest.tradingDays ?? '-'}</b>
        </div>
      </div>
      <p className="kcli-kicker-line">
        {latest.account || 'Paper league'}
        {latest.asOf ? ` · as of ${latest.asOf}` : ''}
      </p>

      {positions.length ? (
        <table className="kcli-table kcli-table-full">
          <thead>
            <tr>
              <th>Strategy</th>
              <th>Stock</th>
              <th className="num">Qty</th>
              <th className="num">Entry</th>
              <th className="num">Last</th>
              <th className="num">P&L</th>
              <th className="num">P&L %</th>
              <th className="num">Days</th>
            </tr>
          </thead>
          <tbody>
            {positions.map((pos) => (
              <tr key={`${pos.strategy}-${pos.symbol}`}>
                <td className="kcli-cell-muted">{pos.label || pos.strategy}</td>
                <td>
                  <StockLink symbol={pos.symbol} className="kcli-sym">
                    {pos.symbol}
                  </StockLink>
                </td>
                <td className="num">{pos.qty}</td>
                <td className="num">{fmt(pos.entryPrice)}</td>
                <td className="num">{fmt(pos.lastPrice)}</td>
                <td className={cls('num', pos.unrealized >= 0 ? 'up' : 'down')}>{fmtMoney(pos.unrealized)}</td>
                <td className={cls('num', pos.unrealizedPct >= 0 ? 'up' : 'down')}>
                  {pos.unrealizedPct >= 0 ? '+' : ''}
                  {pos.unrealizedPct.toFixed(1)}%
                </td>
                <td className="num">{pos.heldDays}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <div className="kcli-empty" style={{ padding: '12px 0' }}>
          No open positions in the published paper book.
        </div>
      )}

      <div className="kcli-ws-foot">
        <span>Simulated paper book only. Nothing here is sent to an exchange.</span>
        <Link className="kcli-ws-link" to="/paper">
          Open Paper Trades
        </Link>
      </div>
    </div>
  );
}

function OrdersWorkspace() {
  const { data, loading, error } = usePaperData();
  const latest = data?.latest ?? null;
  const daily = data?.daily ?? null;
  if (loading && !latest && !daily) return <div className="kcli-empty">Loading the paper ledger...</div>;
  if (error && !latest && !daily) {
    return (
      <div className="kcli-empty">
        {error}{' '}
        <Link className="kcli-ws-link" to="/paper">
          Open Paper Trades
        </Link>
      </div>
    );
  }
  const labels = new Map<string, string>();
  for (const row of latest?.strategies ?? []) labels.set(row.id, row.label);
  const transactions = (latest?.transactions ?? []).slice(0, 12);
  const today = daily?.today ?? null;

  return (
    <div className="kcli-ws">
      {today ? (
        <div className="kcli-today-line">
          <span className="kcli-label">Today’s paper ledger</span>
          <span className="mono">{today.date || '-'}</span>
          <span className="kcli-cell-muted">{today.status || '-'}</span>
          <span className={cls('mono', (today.dayPnl ?? 0) >= 0 ? 'up' : 'down')}>
            {fmtMoney(today.dayPnl ?? 0)}
          </span>
        </div>
      ) : null}

      {transactions.length ? (
        <table className="kcli-table kcli-table-full">
          <thead>
            <tr>
              <th>Day</th>
              <th>Strategy</th>
              <th>Side</th>
              <th>Stock</th>
              <th className="num">Qty</th>
              <th className="num">Price</th>
              <th className="num">P&L</th>
            </tr>
          </thead>
          <tbody>
            {transactions.map((row, index) => {
              const pnl = row.pnl ?? 0;
              return (
                <tr key={`${row.day}-${row.strategy}-${row.symbol}-${row.side}-${index}`}>
                  <td className="mono kcli-cell-muted">{row.day}</td>
                  <td className="kcli-cell-muted">{labels.get(row.strategy) || row.strategy}</td>
                  <td className={row.side === 'BUY' ? 'up' : 'down'}>{row.side}</td>
                  <td>
                    <StockLink symbol={row.symbol} className="kcli-sym">
                      {row.symbol}
                    </StockLink>
                  </td>
                  <td className="num">{row.qty}</td>
                  <td className="num">{fmt(row.price)}</td>
                  <td className={cls('num', row.side === 'SELL' ? (pnl >= 0 ? 'up' : 'down') : 'dim')}>
                    {row.side === 'SELL' ? fmtMoney(pnl) : '-'}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      ) : (
        <div className="kcli-empty" style={{ padding: '12px 0' }}>
          No recent paper fills have been published yet.
        </div>
      )}

      <div className="kcli-ws-foot">
        <span>Recent simulated fills from the paper book.</span>
        <Link className="kcli-ws-link" to="/paper">
          Open Paper Trades
        </Link>
      </div>
    </div>
  );
}

function WatchlistWorkspace() {
  const watchlist = useLive((s) => s.watchlist);
  const snapshots = useLive((s) => s.snapshots);
  const instruments = useLive((s) => s.instruments);
  const universe = useLive((s) => s.universe);
  const fundamentals = useLive((s) => s.fundamentals);

  const rows = useMemo(() => {
    const meta = new Map<string, { name: string; sector: string }>();
    for (const u of universe) meta.set(u.symbol, { name: u.name, sector: '' });
    for (const inst of instruments) {
      const prev = meta.get(inst.symbol);
      meta.set(inst.symbol, { name: inst.name || prev?.name || inst.symbol, sector: inst.sector || prev?.sector || '' });
    }
    for (const sym of Object.keys(fundamentals)) {
      if (meta.has(sym)) continue;
      const analysis = fundamentals[sym];
      meta.set(sym, { name: analysis.name || sym, sector: analysis.sector || '' });
    }
    return watchlist
      .map((symbol) => {
        const info = meta.get(symbol);
        const quote = snapshots[symbol];
        return {
          symbol,
          name: info?.name ?? symbol,
          sector: info?.sector ?? '',
          price: quote?.price ?? null,
          changePct: quote?.changePct ?? null,
          volume: quote?.dayVolume ?? null,
        };
      })
      .sort((a, b) => a.symbol.localeCompare(b.symbol));
  }, [watchlist, snapshots, instruments, universe, fundamentals]);

  if (!watchlist.length) {
    return (
      <div className="kcli-empty">
        Your watchlist is empty. Add a symbol from the prompt with <code>kite watchlist add NSE:TCS --confirm</code>, or{' '}
        <Link className="kcli-ws-link" to="/watchlist">
          open the Watchlist page
        </Link>
        .
      </div>
    );
  }

  return (
    <div className="kcli-ws">
      <table className="kcli-table kcli-table-full">
        <thead>
          <tr>
            <th>Company</th>
            <th>Sector</th>
            <th className="num">Last</th>
            <th className="num">Change</th>
            <th className="num">Volume</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.symbol}>
              <td>
                <StockLink symbol={row.symbol} className="kcli-sym">
                  {row.symbol}
                </StockLink>
                <span className="kcli-cell-sub">{row.name}</span>
              </td>
              <td className="kcli-cell-muted">{row.sector || '-'}</td>
              <td className="num">{row.price != null ? fmt(row.price) : '-'}</td>
              <td className={cls('num', row.changePct != null ? (row.changePct >= 0 ? 'up' : 'down') : 'dim')}>
                {row.changePct != null ? fmtPct(row.changePct) : '-'}
              </td>
              <td className="num">{row.volume ? fmtCompact(row.volume) : '-'}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="kcli-ws-foot">
        <span>
          Change from the prompt: <code>kite watchlist add NSE:TCS --confirm</code>
        </span>
        <Link className="kcli-ws-link" to="/watchlist">
          Open Watchlist
        </Link>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Page
// ---------------------------------------------------------------------------

export default function KiteCli() {
  usePageMeta({
    title: 'Kite CLI - Command Terminal | TradeAlgo',
    description:
      'Query NSE quotes, stock research and the paper book from a keyboard terminal. A TradeAlgo web terminal; it does not connect to a broker or place live orders.',
    path: '/kite-cli',
  });

  const mode = useLive((s) => s.mode);
  const overviewUpdated = useLive((s) => s.overview?.updatedAt ?? null);
  const snapshotAt = useLive((s) => s.snapshotAt);
  const context = useMemo(() => createPageContext(), []);

  const [screen, setScreen] = useState<ScreenId>('console');
  const [showHelp, setShowHelp] = useState(false);
  const [input, setInput] = useState('');
  const [entries, setEntries] = useState<ConsoleEntry[]>([]);
  const [busy, setBusy] = useState(false);
  const [history, setHistory] = useState<string[]>(() => readHistory());
  const [historyIndex, setHistoryIndex] = useState<number | null>(null);

  const entryId = useRef(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const screenRef = useRef<HTMLDivElement>(null);

  const activeWorkspace = screen === 'console' ? null : KITE_WORKSPACES.find((w) => w.id === screen) ?? null;
  const updatedAt = overviewUpdated ?? snapshotAt;
  const feed = feedLabel(mode);

  const runCommand = useCallback(
    async (raw: string) => {
      const command = raw.trim();
      if (!command || busy) return;
      setInput('');
      setHistoryIndex(null);
      setHistory((prev) => {
        const next = [...prev, command].slice(-HISTORY_LIMIT);
        writeHistory(next);
        return next;
      });
      setBusy(true);
      try {
        const result: KiteCliResult = await executeKiteCommand(command, context);
        if (result.clear) {
          setEntries([]);
        } else {
          entryId.current += 1;
          const entry: ConsoleEntry = {
            id: entryId.current,
            command,
            lines: result.lines,
            ...(result.json !== undefined ? { json: result.json } : {}),
            ok: result.ok,
            ts: Date.now(),
          };
          setEntries((prev) => [...prev.slice(-(MAX_ENTRIES - 1)), entry]);
        }
        setScreen('console');
      } catch (error) {
        entryId.current += 1;
        const message = error instanceof Error ? error.message : 'unknown error';
        setEntries((prev) => [
          ...prev.slice(-(MAX_ENTRIES - 1)),
          {
            id: entryId.current,
            command,
            ok: false,
            lines: [{ spans: [{ text: `Command failed: ${message}`, tone: 'error' }] }],
            ts: Date.now(),
          },
        ]);
        setScreen('console');
      } finally {
        setBusy(false);
        inputRef.current?.focus();
      }
    },
    [busy, context],
  );

  // Keep the console pinned to the newest output.
  useEffect(() => {
    if (screen !== 'console') return;
    const el = screenRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [screen, entries, busy]);

  // Reset workspace scroll when switching away from the console.
  useEffect(() => {
    if (screen === 'console') return;
    const el = screenRef.current;
    if (el) el.scrollTop = 0;
  }, [screen]);

  // Global workspace shortcuts when the prompt is not focused.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      const typing =
        !!target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable);
      if (typing) return;
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      if (event.key === '?') {
        event.preventDefault();
        setShowHelp((value) => !value);
        return;
      }
      if (event.key === 'Escape') {
        if (showHelp) setShowHelp(false);
        return;
      }
      if (/^[0-6]$/.test(event.key)) {
        event.preventDefault();
        if (event.key === '0') setScreen('console');
        else {
          const workspace = KITE_WORKSPACES[Number(event.key) - 1];
          if (workspace) setScreen(workspace.id);
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [showHelp]);

  const openWorkspace = (id: ScreenId) => {
    setScreen(id);
    setShowHelp(false);
  };

  const onInputKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'ArrowUp') {
      if (!history.length) return;
      event.preventDefault();
      const nextIndex = historyIndex == null ? history.length - 1 : Math.max(0, historyIndex - 1);
      setHistoryIndex(nextIndex);
      setInput(history[nextIndex] ?? '');
    } else if (event.key === 'ArrowDown') {
      if (historyIndex == null) return;
      event.preventDefault();
      if (historyIndex >= history.length - 1) {
        setHistoryIndex(null);
        setInput('');
      } else {
        const nextIndex = historyIndex + 1;
        setHistoryIndex(nextIndex);
        setInput(history[nextIndex] ?? '');
      }
    } else if (event.key === 'Tab') {
      const completion = completeKiteCommand(input);
      if (completion) {
        event.preventDefault();
        setInput(completion);
      }
    } else if (event.key.toLowerCase() === 'l' && event.ctrlKey) {
      event.preventDefault();
      setEntries([]);
    } else if (event.key === 'Escape') {
      if (showHelp) setShowHelp(false);
    }
  };

  return (
    <div className="kcli-page">
      <header className="kcli-head">
        <div>
          <h1 className="kcli-title">Kite CLI</h1>
          <p className="kcli-sub">
            Market data, stock research and the paper book from a keyboard. Runs in your browser on TradeAlgo
            data; it does not connect to a broker.
          </p>
        </div>
        <div className="kcli-feed" title="Data source currently feeding the terminal">
          <span className="kcli-label">Feed</span>
          <span className="kcli-feed-value">{feed}</span>
          {updatedAt ? <span className="kcli-feed-time mono">{timeAgo(updatedAt)}</span> : null}
        </div>
      </header>

      <div className="kcli-bar">
        <nav className="kcli-tabs" aria-label="Kite CLI workspaces">
          {KITE_WORKSPACES.map((workspace) => (
            <button
              key={workspace.id}
              type="button"
              className={cls('kcli-tab', screen === workspace.id && 'active')}
              aria-pressed={screen === workspace.id}
              title={workspace.hint}
              onClick={() => openWorkspace(workspace.id)}
            >
              <span className="kcli-tab-num mono" aria-hidden="true">
                {workspace.num}
              </span>
              {workspace.label}
            </button>
          ))}
          <button
            type="button"
            className={cls('kcli-tab', screen === 'console' && 'active')}
            aria-pressed={screen === 'console'}
            title="Command output"
            onClick={() => openWorkspace('console')}
          >
            <span className="kcli-tab-num mono" aria-hidden="true">
              0
            </span>
            Output
          </button>
        </nav>
        <button
          type="button"
          className="kcli-shortcuts-btn"
          aria-expanded={showHelp}
          onClick={() => setShowHelp((value) => !value)}
        >
          Shortcuts (?)
        </button>
      </div>

      {showHelp ? (
        <section className="kcli-help" aria-label="Shortcuts">
          <div className="kcli-help-head">
            <h2>Keyboard shortcuts</h2>
            <button type="button" className="kcli-help-close" onClick={() => setShowHelp(false)}>
              Close
            </button>
          </div>
          <div className="kcli-help-rows">
            {KITE_SHORTCUTS.map((shortcut) => (
              <div className="kcli-shortcut" key={shortcut.keys}>
                <kbd>{shortcut.keys}</kbd>
                <span>{shortcut.action}</span>
              </div>
            ))}
          </div>
          <p className="kcli-help-note">
            Type <code>kite help</code> in the prompt for every command and flag.
          </p>
        </section>
      ) : null}

      <section className="kcli-terminal" aria-label="Kite CLI terminal">
        <div className={cls('kcli-screen', screen === 'console' ? 'is-console' : 'is-workspace')} ref={screenRef}>
          {screen === 'console' ? (
            <div className="kcli-console">
              {entries.length === 0 ? (
                <div className="kcli-welcome">
                  <h2>TradeAlgo market terminal</h2>
                  <p>
                    Type a command below, or switch to a workspace with the tabs above. Start with{' '}
                    <code>kite help</code> for the full command list.
                  </p>
                  <p>
                    Examples: <code>kite market ltp NSE:INFY</code>, <code>kite stock INFY</code>,{' '}
                    <code>kite portfolio holdings</code>.
                  </p>
                </div>
              ) : (
                entries.map((entry) => <ConsoleEntryView key={entry.id} entry={entry} />)
              )}
              {busy ? (
                <div className="kcli-entry kcli-running" role="status">
                  <div className="kcli-cmdline">
                    <span className="kcli-cmdprompt">kite</span>
                    <span className="kcli-cmdsep" aria-hidden="true">
                      &gt;
                    </span>
                    <span className="kcli-cmdtext kcli-muted">working...</span>
                  </div>
                </div>
              ) : null}
            </div>
          ) : (
            <>
              {activeWorkspace ? (
                <div className="kcli-ws-head">
                  <h2>{activeWorkspace.title}</h2>
                  <p>{activeWorkspace.hint}</p>
                </div>
              ) : null}
              {screen === 'overview' ? <OverviewWorkspace /> : null}
              {screen === 'markets' ? <MarketsWorkspace /> : null}
              {screen === 'research' ? <ResearchWorkspace /> : null}
              {screen === 'portfolio' ? <PortfolioWorkspace /> : null}
              {screen === 'orders' ? <OrdersWorkspace /> : null}
              {screen === 'watchlist' ? <WatchlistWorkspace /> : null}
            </>
          )}
        </div>

        <form
          className="kcli-prompt"
          onSubmit={(event) => {
            event.preventDefault();
            void runCommand(input);
          }}
        >
          <label className="sr-only" htmlFor="kcli-command">
            Kite CLI command
          </label>
          <span className="kcli-prompt-label mono" aria-hidden="true">
            kite &gt;
          </span>
          <input
            id="kcli-command"
            ref={inputRef}
            className="kcli-prompt-input"
            value={input}
            placeholder="market ltp NSE:INFY"
            autoComplete="off"
            autoCapitalize="off"
            spellCheck={false}
            onChange={(event) => {
              setInput(event.target.value);
              setHistoryIndex(null);
            }}
            onKeyDown={onInputKeyDown}
            disabled={busy}
          />
          <button type="submit" className="btn primary kcli-run" disabled={busy || !input.trim()}>
            Run
          </button>
        </form>

        <div className="kcli-quick" aria-label="Example commands">
          <span className="kcli-quick-label">Try</span>
          {QUICK_COMMANDS.map((command) => (
            <button
              key={command}
              type="button"
              className="kcli-quick-btn"
              disabled={busy}
              onClick={() => void runCommand(command)}
            >
              {command}
            </button>
          ))}
        </div>
      </section>
    </div>
  );
}
