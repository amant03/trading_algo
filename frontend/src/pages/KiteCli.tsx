import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { fetchWithTimeout } from '../api';
import { useAuth } from '../auth';
import AdvChart, { type AdvRangeId } from '../components/charts/AdvChart';
import StockLink from '../components/StockLink';
import { cls, fmt, fmtCompact, fmtMoney, fmtPct, fmtSessionStamp, timeAgo } from '../format';
import { bollinger, macd, rsi } from '../indicators';
import { ensureFundamentals, refreshSymbols, useLive } from '../ws';
import { usePageMeta } from '../seo';
import {
  KITE_SHORTCUTS,
  KITE_WORKSPACES,
  completeKiteCommand,
  executeKiteCommand,
  formatKitePrice,
  type KiteBidsResponse,
  type KiteChartResponse,
  type KiteCliContext,
  type KiteCliResult,
  type KiteLine,
  type KiteMfNavResponse,
  type KiteMfSearchResponse,
  type KiteOptionsResponse,
  type KiteRemoteHit,
  type KiteWorkspaceId,
} from '../lib/kiteCli';
import {
  activeWatchlistSymbols,
  addKiteNote,
  addKiteSip,
  cancelKiteAlert,
  cancelKiteGtt,
  cancelKiteOrder,
  loadKitePaper,
  placeKiteOrder,
  portfolioSnapshot,
  removeKiteNote,
  removeKiteSip,
  saveKitePaper,
  settleKitePaper,
  type KiteOrderType,
  type KitePaperState,
  type KiteProduct,
  type KiteSide,
  type QuoteMap,
} from '../lib/kitePaper';
import { KITE_THEMES, kiteTheme } from '../lib/kiteThemes';
import type { HistoryRow, Snapshot } from '../types';

type ScreenId = KiteWorkspaceId | 'console';

const HISTORY_KEY = 'tradealgo.kitecli.history.v1';
const HISTORY_LIMIT = 50;
const MAX_ENTRIES = 80;

const QUICK_COMMANDS = [
  'kite market ltp NSE:INFY',
  'kite option chain NIFTY',
  'kite portfolio summary',
  'kite bids ipos',
  'kite stock INFY',
];

// ---------------------------------------------------------------------------
// API helpers and local paper-book hook
// ---------------------------------------------------------------------------

async function getJson<T>(path: string, timeoutMs = 12_000): Promise<T> {
  const res = await fetchWithTimeout(path, { cache: 'no-store' }, timeoutMs);
  if (!res.ok) {
    const body = (await res.json().catch(() => null)) as { error?: string } | null;
    throw new Error(body?.error || `Request failed (${res.status})`);
  }
  return (await res.json()) as T;
}

function fetchOptionsApi(symbol: string, expiry?: string): Promise<KiteOptionsResponse> {
  const qs = new URLSearchParams({ resource: 'options', symbol });
  if (expiry) qs.set('expiry', expiry);
  return getJson<KiteOptionsResponse>(`/api/chart?${qs.toString()}`, 20_000);
}

function fetchBidsApi(): Promise<KiteBidsResponse> {
  return getJson<KiteBidsResponse>('/api/chart?resource=bids', 20_000);
}

function fetchMfApi(query: { search?: string; code?: string }): Promise<KiteMfSearchResponse | KiteMfNavResponse> {
  const qs = new URLSearchParams({ resource: 'mf' });
  if (query.search) qs.set('search', query.search);
  if (query.code) qs.set('code', query.code);
  return getJson<KiteMfSearchResponse | KiteMfNavResponse>(`/api/chart?${qs.toString()}`, 15_000);
}

function searchRemoteSymbols(query: string): Promise<KiteRemoteHit[]> {
  return getJson<{ hits?: KiteRemoteHit[] }>(`/api/search?q=${encodeURIComponent(query)}`, 8000)
    .then((body) => (Array.isArray(body.hits) ? body.hits : []))
    .catch(() => []);
}

function fetchChartRows(symbol: string, range: string): Promise<KiteChartResponse> {
  return getJson<KiteChartResponse>(
    `/api/chart?symbol=${encodeURIComponent(symbol)}&range=${encodeURIComponent(range)}`,
    15_000,
  );
}

function useKitePaperBook(): {
  paper: KitePaperState;
  paperRef: { current: KitePaperState };
  setPaper: (next: KitePaperState) => void;
} {
  const [paper, setPaperState] = useState<KitePaperState>(() => loadKitePaper());
  const paperRef = useRef(paper);
  paperRef.current = paper;
  const setPaper = useCallback((next: KitePaperState) => {
    paperRef.current = next;
    setPaperState(next);
    saveKitePaper(next);
  }, []);
  return { paper, paperRef, setPaper };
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
    // session history still works
  }
}

function feedLabel(mode: string): string {
  if (mode === 'live') return 'Live stream';
  if (mode === 'relay') return 'Live relay';
  if (mode === 'polling') return 'REST polling';
  if (mode === 'snapshot') return 'Published snapshot';
  return 'Offline';
}

// ---------------------------------------------------------------------------
// Console rendering
// ---------------------------------------------------------------------------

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
  if (line.href.startsWith('http')) {
    return (
      <div className="kcli-line">
        <a className="kcli-link" href={line.href} target="_blank" rel="noopener noreferrer">
          {content}
        </a>
      </div>
    );
  }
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
// Shared workspace widgets
// ---------------------------------------------------------------------------

function WorkspaceEmpty({ children }: { children: React.ReactNode }) {
  return <div className="kcli-empty">{children}</div>;
}

function KiteChartPanel({ symbols }: { symbols: string[] }) {
  const options = useMemo(() => {
    const out: string[] = [];
    for (const raw of [...symbols, 'NIFTY50', 'RELIANCE', 'INFY', 'TCS', 'HDFCBANK']) {
      const sym = raw.trim().toUpperCase();
      if (sym && !out.includes(sym)) out.push(sym);
    }
    return out.slice(0, 8);
  }, [symbols]);
  const [symbol, setSymbol] = useState(options[0] ?? 'NIFTY50');
  const [range, setRange] = useState<AdvRangeId>('6mo');
  const [rows, setRows] = useState<HistoryRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const quote = useLive((s) => s.snapshots[symbol]);

  useEffect(() => {
    if (options.length && !options.includes(symbol)) setSymbol(options[0]);
  }, [options, symbol]);

  useEffect(() => {
    let cancel = false;
    setLoading(true);
    setError(null);
    fetchChartRows(symbol, range)
      .then((data) => {
        if (cancel) return;
        const next = (data.rows ?? []).filter(
          (row) => Number.isFinite(row.t) && Number.isFinite(row.o) && Number.isFinite(row.c),
        ) as HistoryRow[];
        setRows(next);
        if (!next.length) setError(`No candles for ${symbol} ${range}.`);
      })
      .catch((err) => {
        if (cancel) return;
        setRows([]);
        setError(err instanceof Error ? err.message : 'Chart unavailable.');
      })
      .finally(() => {
        if (!cancel) setLoading(false);
      });
    return () => {
      cancel = true;
    };
  }, [symbol, range]);

  const indicator = useMemo(() => {
    const closes = rows.map((r) => r.c);
    if (closes.length < 20) return null;
    const rsiSeries = rsi(closes, 14);
    const macdSeries = macd(closes, 12, 26, 9);
    const bands = bollinger(closes, 20, 2);
    const last = <T,>(series: T[]): T | null => (series.length ? series[series.length - 1] : null);
    return {
      rsi: last(rsiSeries),
      macdLine: last(macdSeries.line),
      macdSignal: last(macdSeries.signal),
      bbUpper: last(bands.upper),
      bbLower: last(bands.lower),
    };
  }, [rows]);

  return (
    <div className="kcli-block kcli-chart-panel">
      <div className="kcli-chart-toolbar">
        <h3>Chart</h3>
        <div className="kcli-symbol-pills" role="group" aria-label="Chart symbol">
          {options.map((sym) => (
            <button
              key={sym}
              type="button"
              className={cls('kcli-pill', sym === symbol && 'active')}
              aria-pressed={sym === symbol}
              onClick={() => setSymbol(sym)}
            >
              {sym}
            </button>
          ))}
        </div>
      </div>
      {error && !rows.length ? (
        <p className="kcli-inline-empty">{loading ? `Loading ${symbol} ${range}...` : error}</p>
      ) : (
        <AdvChart
          symbol={symbol}
          rows={rows}
          livePrice={quote?.price ?? null}
          liveTs={quote?.ts ?? null}
          prevClose={quote?.prevClose ?? null}
          range={range}
          onRangeChange={setRange}
        />
      )}
      {loading && rows.length ? <p className="kcli-inline-empty">Updating candles...</p> : null}
      {indicator ? (
        <div className="kcli-indicator-strip" aria-label="Chart indicators">
          <span>
            RSI(14) <b className="mono">{indicator.rsi != null ? indicator.rsi.toFixed(1) : '-'}</b>
          </span>
          <span>
            MACD <b className="mono">{indicator.macdLine != null ? indicator.macdLine.toFixed(2) : '-'}</b>
            <span className="dim"> / signal </span>
            <b className="mono">{indicator.macdSignal != null ? indicator.macdSignal.toFixed(2) : '-'}</b>
          </span>
          <span>
            Bollinger(20,2) <b className="mono">{indicator.bbLower != null ? fmt(indicator.bbLower) : '-'}</b>
            <span className="dim"> to </span>
            <b className="mono">{indicator.bbUpper != null ? fmt(indicator.bbUpper) : '-'}</b>
          </span>
        </div>
      ) : null}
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
              <th className="num">Change</th>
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

function OverviewWatchlist({ paper }: { paper: KitePaperState }) {
  const siteWatchlist = useLive((s) => s.watchlist);
  const snapshots = useLive((s) => s.snapshots);
  const instruments = useLive((s) => s.instruments);
  const universe = useLive((s) => s.universe);
  const fundamentals = useLive((s) => s.fundamentals);
  const active = paper.activeWatchlist;
  const symbols = activeWatchlistSymbols(paper, siteWatchlist);

  const rows = useMemo(() => {
    const meta = new Map<string, { name: string; sector: string }>();
    for (const u of universe) meta.set(u.symbol, { name: u.name, sector: '' });
    for (const inst of instruments) {
      const prev = meta.get(inst.symbol);
      meta.set(inst.symbol, { name: inst.name || prev?.name || inst.symbol, sector: inst.sector || prev?.sector || '' });
    }
    for (const sym of Object.keys(fundamentals)) {
      if (meta.has(sym)) continue;
      const a = fundamentals[sym];
      meta.set(sym, { name: a.name || sym, sector: a.sector || '' });
    }
    return symbols
      .map((symbol) => {
        const quote = snapshots[symbol];
        return {
          symbol,
          name: meta.get(symbol)?.name ?? symbol,
          price: quote?.price ?? null,
          changePct: quote?.changePct ?? null,
        };
      })
      .sort((a, b) => a.symbol.localeCompare(b.symbol));
  }, [symbols, snapshots, instruments, universe, fundamentals]);

  return (
    <div className="kcli-block">
      <div className="kcli-block-head">
        <h3>Watchlist - {active}</h3>
        <span className="kcli-caption">
          Manage: <code>kite watchlist add NSE:TCS --confirm</code>
        </span>
      </div>
      {rows.length ? (
        <table className="kcli-table">
          <thead>
            <tr>
              <th>Symbol</th>
              <th className="num">Last</th>
              <th className="num">Change</th>
            </tr>
          </thead>
          <tbody>
            {rows.slice(0, 10).map((row) => (
              <tr key={row.symbol}>
                <td>
                  <StockLink symbol={row.symbol} className="kcli-sym">
                    {row.symbol}
                  </StockLink>
                  <span className="kcli-cell-sub">{row.name}</span>
                </td>
                <td className="num">{row.price != null ? fmt(row.price) : '-'}</td>
                <td className={cls('num', row.changePct != null ? (row.changePct >= 0 ? 'up' : 'down') : 'dim')}>
                  {row.changePct != null ? fmtPct(row.changePct) : '-'}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <p className="kcli-inline-empty">
          No symbols in this watchlist yet. Use <code>kite watchlist add NSE:TCS --confirm</code> or create a new list with{' '}
          <code>kite watchlist create swings</code>.
        </p>
      )}
    </div>
  );
}

function OverviewWorkspace({ paper }: { paper: KitePaperState }) {
  const overview = useLive((s) => s.overview);
  const siteWatchlist = useLive((s) => s.watchlist);
  const activeSymbols = activeWatchlistSymbols(paper, siteWatchlist);

  const sectors = overview?.sectorPerformance ?? [];
  const sectorRows = [...sectors.slice(0, 5), ...sectors.slice(-5).reverse()].filter(
    (row, pos, all) => all.findIndex((other) => other.sector === row.sector) === pos,
  );

  return (
    <div className="kcli-ws">
      {!overview ? (
        <WorkspaceEmpty>Waiting for market data. The overview fills in as soon as the live feed or snapshot arrives.</WorkspaceEmpty>
      ) : (
        <>
          <div className="kcli-ws-band">
            <div className="kcli-index">
              <span className="kcli-label">{overview.index.symbol || 'NIFTY 50'}</span>
              <strong className={cls('kcli-big mono', overview.index.changePct >= 0 ? 'up' : 'down')}>
                {fmt(overview.index.price)}
              </strong>
              <span className={cls('mono kcli-index-chg', overview.index.changePct >= 0 ? 'up' : 'down')}>
                {fmtPct(overview.index.changePct)}
              </span>
              {overview.updatedAt ? <span className="kcli-caption mono">{fmtSessionStamp(overview.updatedAt)}</span> : null}
            </div>
            <div className="kcli-breadth" aria-label="Market breadth">
              <div>
                <span className="kcli-label">Advancers</span>
                <b className="mono up">{overview.market.advancers}</b>
              </div>
              <div>
                <span className="kcli-label">Decliners</span>
                <b className="mono down">{overview.market.decliners}</b>
              </div>
              <div>
                <span className="kcli-label">Unchanged</span>
                <b className="mono muted">{overview.market.unchanged}</b>
              </div>
            </div>
          </div>
          <div className="kcli-ws-grid-3">
            <MoverTable title="Top gainers" rows={(overview.gainers ?? []).slice(0, 5)} />
            <MoverTable title="Top losers" rows={(overview.losers ?? []).slice(0, 5)} />
            <MoverTable title="Most active" rows={(overview.topVolume ?? []).slice(0, 5)} volume />
          </div>
          {sectorRows.length ? (
            <div className="kcli-block">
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
        </>
      )}
      <div className="kcli-ws-grid-2">
        <OverviewWatchlist paper={paper} />
        <KiteChartPanel symbols={activeSymbols} />
      </div>
      <div className="kcli-ws-foot">
        <span>Quotes from the live feed; click a symbol to open its stock page in a new tab.</span>
        <Link className="kcli-ws-link" to="/insights">
          Open Market Insights
        </Link>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Trading workspace
// ---------------------------------------------------------------------------

function TradingWorkspace({
  paper,
  setPaper,
}: {
  paper: KitePaperState;
  setPaper: (next: KitePaperState) => void;
}) {
  const snapshots = useLive((s) => s.snapshots);
  const instruments = useLive((s) => s.instruments);
  const universe = useLive((s) => s.universe);
  const [symbol, setSymbol] = useState('INFY');
  const [side, setSide] = useState<KiteSide>('BUY');
  const [orderType, setOrderType] = useState<KiteOrderType>('MARKET');
  const [product, setProduct] = useState<KiteProduct>('CNC');
  const [qty, setQty] = useState('1');
  const [price, setPrice] = useState('');
  const [review, setReview] = useState<{
    symbol: string;
    side: KiteSide;
    qty: number;
    orderType: KiteOrderType;
    limitPrice: number | null;
    product: KiteProduct;
    livePrice: number | null;
  } | null>(null);
  const [message, setMessage] = useState<{ text: string; ok: boolean } | null>(null);

  const upper = symbol.trim().toUpperCase();
  const quote = snapshots[upper];
  useEffect(() => {
    if (/^[A-Z0-9][A-Z0-9&-]{0,19}$/.test(upper) && !useLive.getState().snapshots[upper]) {
      void refreshSymbols([upper]);
    }
  }, [upper]);

  const symbolOptions = useMemo(() => {
    const set = new Set<string>();
    for (const inst of instruments) set.add(inst.symbol);
    for (const u of universe.slice(0, 300)) set.add(u.symbol);
    return [...set].sort().slice(0, 400);
  }, [instruments, universe]);

  const qtyNumber = Math.floor(Number(qty));
  const limitPrice = orderType === 'LIMIT' ? Number(price) : null;
  const estPrice = orderType === 'LIMIT' ? (Number.isFinite(limitPrice) ? limitPrice ?? 0 : 0) : quote?.price ?? 0;
  const snap = useMemo(() => portfolioSnapshot(paper, snapshots as QuoteMap), [paper, snapshots]);

  const startReview = (event: FormEvent) => {
    event.preventDefault();
    setMessage(null);
    if (!/^[A-Z0-9][A-Z0-9&-]{0,19}$/.test(upper)) {
      setMessage({ text: 'Enter a valid symbol, for example INFY or NSE:INFY.', ok: false });
      return;
    }
    if (!Number.isFinite(qtyNumber) || qtyNumber <= 0) {
      setMessage({ text: 'Quantity must be a positive whole number.', ok: false });
      return;
    }
    if (orderType === 'LIMIT' && (limitPrice == null || !Number.isFinite(limitPrice) || limitPrice <= 0)) {
      setMessage({ text: 'Limit price must be above zero.', ok: false });
      return;
    }
    setReview({
      symbol: upper,
      side,
      qty: qtyNumber,
      orderType,
      limitPrice: orderType === 'LIMIT' ? limitPrice : null,
      product,
      livePrice: quote?.price ?? null,
    });
  };

  const confirmOrder = () => {
    if (!review) return;
    const livePrice = useLive.getState().snapshots[review.symbol]?.price ?? review.livePrice;
    const result = placeKiteOrder(
      paper,
      {
        symbol: review.symbol,
        side: review.side,
        qty: review.qty,
        orderType: review.orderType,
        limitPrice: review.limitPrice,
        product: review.product,
        source: 'manual',
      },
      livePrice,
    );
    setPaper(result.state);
    setReview(null);
    if (result.error) {
      setMessage({ text: result.error, ok: false });
    } else if (result.order.status === 'COMPLETE') {
      setMessage({
        text: `${result.order.id} filled: ${result.order.side} ${result.order.qty} ${result.order.symbol} at Rs ${formatKitePrice(result.order.avgPrice)}.`,
        ok: true,
      });
    } else {
      setMessage({
        text: `${result.order.id} is OPEN: LIMIT ${result.order.side} ${result.order.qty} ${result.order.symbol} at Rs ${formatKitePrice(result.order.limitPrice)}.`,
        ok: true,
      });
    }
  };

  return (
    <div className="kcli-ws">
      <div className="kcli-trade-grid">
        <form className="kcli-ticket" onSubmit={startReview}>
          <div className="kcli-ticket-head">
            <div>
              <h3>Paper order ticket</h3>
              <p>Simulated fills against the live quote store. Nothing goes to an exchange.</p>
            </div>
            <div className="kcli-seg" role="group" aria-label="Order side">
              <button type="button" className={cls(side === 'BUY' && 'active buy')} aria-pressed={side === 'BUY'} onClick={() => { setSide('BUY'); setReview(null); }}>
                Buy
              </button>
              <button type="button" className={cls(side === 'SELL' && 'active sell')} aria-pressed={side === 'SELL'} onClick={() => { setSide('SELL'); setReview(null); }}>
                Sell
              </button>
            </div>
          </div>

          <div className="kcli-form-grid">
            <label className="kcli-field">
              <span>Symbol</span>
              <input
                className="input"
                list="kcli-trade-symbols"
                value={symbol}
                onChange={(event) => { setSymbol(event.target.value.toUpperCase()); setReview(null); }}
                placeholder="INFY"
                autoComplete="off"
              />
              <datalist id="kcli-trade-symbols">
                {symbolOptions.map((sym) => (
                  <option key={sym} value={sym} />
                ))}
              </datalist>
            </label>
            <label className="kcli-field">
              <span>Quantity</span>
              <input
                className="input"
                type="number"
                min={1}
                step={1}
                value={qty}
                onChange={(event) => { setQty(event.target.value); setReview(null); }}
              />
            </label>
            <label className="kcli-field">
              <span>Order type</span>
              <select className="select" value={orderType} onChange={(event) => { setOrderType(event.target.value as KiteOrderType); setReview(null); }}>
                <option value="MARKET">Market</option>
                <option value="LIMIT">Limit</option>
              </select>
            </label>
            <label className="kcli-field">
              <span>Product</span>
              <select className="select" value={product} onChange={(event) => { setProduct(event.target.value as KiteProduct); setReview(null); }}>
                <option value="CNC">CNC (delivery)</option>
                <option value="MIS">MIS (intraday)</option>
              </select>
            </label>
            <label className="kcli-field">
              <span>{orderType === 'LIMIT' ? 'Limit price' : 'Live price'}</span>
              <input
                className="input"
                type="number"
                step="0.05"
                min="0"
                value={orderType === 'LIMIT' ? price : quote ? String(quote.price) : ''}
                placeholder={orderType === 'LIMIT' ? '0.00' : 'waiting for quote'}
                disabled={orderType !== 'LIMIT'}
                onChange={(event) => { setPrice(event.target.value); setReview(null); }}
              />
            </label>
            <div className="kcli-field kcli-field-note">
              <span>Estimate</span>
              <b className="mono">{estPrice > 0 ? fmtMoney(estPrice * Math.max(0, qtyNumber || 0)) : '-'}</b>
              <small>Margins available {fmtMoney(snap.marginsAvailable)}</small>
            </div>
          </div>

          {!review ? (
            <div className="kcli-ticket-actions">
              <button type="submit" className={cls('btn', side === 'BUY' ? 'primary' : 'danger')}>
                Review {side === 'BUY' ? 'buy' : 'sell'} order
              </button>
              <span className="kcli-caption">
                {quote ? (
                  <>
                    {upper} last {fmt(quote.price)} ({fmtPct(quote.changePct)})
                  </>
                ) : (
                  'Waiting for a live quote for this symbol'
                )}
              </span>
            </div>
          ) : (
            <div className="kcli-review" role="group" aria-label="Order confirmation">
              <h4>Review before submitting</h4>
              <div className="kcli-review-grid">
                <span>Symbol <b>{review.symbol}</b></span>
                <span>Side <b className={review.side === 'BUY' ? 'up' : 'down'}>{review.side}</b></span>
                <span>Quantity <b>{review.qty}</b></span>
                <span>Type <b>{review.orderType === 'LIMIT' ? `LIMIT @ ${formatKitePrice(review.limitPrice)}` : 'MARKET'}</b></span>
                <span>Product <b>{review.product}</b></span>
                <span>Live <b>{review.livePrice != null ? formatKitePrice(review.livePrice) : '-'}</b></span>
              </div>
              <div className="kcli-ticket-actions">
                <button type="button" className={cls('btn', review.side === 'BUY' ? 'primary' : 'danger')} onClick={confirmOrder}>
                  Confirm {review.side === 'BUY' ? 'buy' : 'sell'} {review.qty} {review.symbol}
                </button>
                <button type="button" className="btn" onClick={() => setReview(null)}>
                  Cancel
                </button>
              </div>
            </div>
          )}
          {message ? (
            <p className={cls('kcli-msg', message.ok ? 'ok' : 'err')} role="status">
              {message.text}
            </p>
          ) : null}
        </form>

        <div className="kcli-block kcli-trade-side">
          <div className="kcli-block-head">
            <h3>Account</h3>
            <span className="kcli-caption">Paper only</span>
          </div>
          <dl className="kcli-facts kcli-facts-2">
            <div className="kcli-fact">
              <dt>Equity</dt>
              <dd>{fmtMoney(snap.equity)}</dd>
            </div>
            <div className="kcli-fact">
              <dt>Cash</dt>
              <dd>{fmtMoney(snap.cash)}</dd>
            </div>
            <div className="kcli-fact">
              <dt>Margins</dt>
              <dd>{fmtMoney(snap.marginsAvailable)}</dd>
            </div>
            <div className="kcli-fact">
              <dt>Open orders</dt>
              <dd>{snap.openOrders}</dd>
            </div>
          </dl>
          <h3 className="kcli-mini-head">Recent orders</h3>
          {paper.orders.length ? (
            <table className="kcli-table">
              <thead>
                <tr>
                  <th>ID</th>
                  <th>Symbol</th>
                  <th>Side</th>
                  <th className="num">Qty</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {paper.orders.slice(0, 6).map((order) => (
                  <tr key={order.id}>
                    <td className="mono dim">{order.id}</td>
                    <td><StockLink symbol={order.symbol} className="kcli-sym">{order.symbol}</StockLink></td>
                    <td className={order.side === 'BUY' ? 'up' : 'down'}>{order.side}</td>
                    <td className="num">{order.qty}</td>
                    <td className={cls('kcli-order-status', order.status === 'COMPLETE' ? 'up' : order.status === 'REJECTED' ? 'down' : order.status === 'OPEN' ? 'amber' : 'muted')}>
                      {order.status}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <p className="kcli-inline-empty">No orders yet.</p>
          )}
        </div>
      </div>
      <div className="kcli-ws-foot">
        <span>Delivery orders settle into holdings; MIS orders stay in intraday positions.</span>
        <Link className="kcli-ws-link" to="/paper">
          Open Paper Trades
        </Link>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Portfolio workspace
// ---------------------------------------------------------------------------

function SipPanel({ paper, setPaper }: { paper: KitePaperState; setPaper: (next: KitePaperState) => void }) {
  const [navs, setNavs] = useState<Record<number, KiteMfNavResponse | null>>({});
  const [code, setCode] = useState('');
  const [amount, setAmount] = useState('5000');
  const [day, setDay] = useState('5');
  const [msg, setMsg] = useState<{ text: string; ok: boolean } | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let cancel = false;
    for (const sip of paper.sips) {
      if (Object.prototype.hasOwnProperty.call(navs, sip.schemeCode)) continue;
      fetchMfApi({ code: String(sip.schemeCode) })
        .then((res) => {
          if (!cancel) setNavs((prev) => ({ ...prev, [sip.schemeCode]: res as KiteMfNavResponse }));
        })
        .catch(() => {
          if (!cancel) setNavs((prev) => ({ ...prev, [sip.schemeCode]: null }));
        });
    }
    return () => {
      cancel = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [paper.sips]);

  const addSip = async (event: FormEvent) => {
    event.preventDefault();
    setMsg(null);
    const schemeCode = Number(code);
    const amountNum = Number(amount);
    const dayNum = Number(day);
    if (!Number.isFinite(schemeCode) || schemeCode <= 0) {
      setMsg({ text: 'Enter a valid scheme code.', ok: false });
      return;
    }
    if (!Number.isFinite(amountNum) || amountNum <= 0) {
      setMsg({ text: 'Enter a monthly amount above zero.', ok: false });
      return;
    }
    setBusy(true);
    try {
      const nav = (await fetchMfApi({ code: String(Math.floor(schemeCode)) })) as KiteMfNavResponse;
      const res = addKiteSip(paper, { schemeCode: nav.schemeCode, schemeName: nav.schemeName, amount: amountNum, day: dayNum });
      if (res.error || !res.sip) {
        setMsg({ text: res.error ?? 'Could not save SIP.', ok: false });
      } else {
        setPaper(res.state);
        setMsg({ text: `${res.sip.id} saved for ${res.sip.schemeName}.`, ok: true });
        setCode('');
      }
    } catch (error) {
      setMsg({ text: error instanceof Error ? error.message : 'Could not load the scheme.', ok: false });
    } finally {
      setBusy(false);
    }
  };

  const removeSip = (id: string) => {
    const res = removeKiteSip(paper, id);
    if (!res.error) setPaper(res.state);
  };

  return (
    <div className="kcli-block">
      <div className="kcli-block-head">
        <h3>SIP plans</h3>
        <span className="kcli-caption">Local paper plan list with live AMFI NAV</span>
      </div>
      <form className="kcli-sip-form" onSubmit={addSip}>
        <label className="kcli-field">
          <span>Scheme code</span>
          <input className="input" value={code} onChange={(e) => setCode(e.target.value)} placeholder="118989" inputMode="numeric" />
        </label>
        <label className="kcli-field">
          <span>Monthly amount</span>
          <input className="input" type="number" min="1" value={amount} onChange={(e) => setAmount(e.target.value)} />
        </label>
        <label className="kcli-field">
          <span>Debit day</span>
          <input className="input" type="number" min="1" max="28" value={day} onChange={(e) => setDay(e.target.value)} />
        </label>
        <button type="submit" className="btn" disabled={busy || !code.trim()}>
          {busy ? 'Checking...' : 'Add SIP'}
        </button>
      </form>
      {msg ? <p className={cls('kcli-msg', msg.ok ? 'ok' : 'err')} role="status">{msg.text}</p> : null}
      {paper.sips.length ? (
        <table className="kcli-table kcli-table-full">
          <thead>
            <tr>
              <th>ID</th>
              <th>Scheme</th>
              <th className="num">Monthly</th>
              <th className="num">Day</th>
              <th className="num">NAV</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {paper.sips.map((sip) => {
              const nav = navs[sip.schemeCode];
              return (
                <tr key={sip.id}>
                  <td className="mono dim">{sip.id}</td>
                  <td>
                    <span className="kcli-sip-name">{nav?.schemeName || sip.schemeName}</span>
                    <span className="kcli-cell-sub mono">{sip.schemeCode}</span>
                  </td>
                  <td className="num">{fmtMoney(sip.amount)}</td>
                  <td className="num">{sip.day}</td>
                  <td className="num">{nav?.nav != null ? formatKitePrice(nav.nav) : '-'}</td>
                  <td className="num">
                    <button type="button" className="kcli-mini-btn" onClick={() => removeSip(sip.id)}>
                      Remove
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      ) : (
        <p className="kcli-inline-empty">
          No SIP plans yet. Add one here or use <code>kite sip add 118989 5000 --confirm</code>.
        </p>
      )}
    </div>
  );
}

function PortfolioWorkspace({
  paper,
  setPaper,
}: {
  paper: KitePaperState;
  setPaper: (next: KitePaperState) => void;
}) {
  const snapshots = useLive((s) => s.snapshots);
  const snap = useMemo(() => portfolioSnapshot(paper, snapshots as QuoteMap), [paper, snapshots]);
  const pnlTone = (value: number | null | undefined) => (value == null ? '' : value >= 0 ? 'up' : 'down');

  const moveMissingQuotes = useCallback(() => {
    const symbols = [...new Set([...Object.keys(paper.holdings), ...Object.keys(paper.positions)])];
    const current = useLive.getState().snapshots;
    const missing = symbols.filter((s) => !current[s]);
    if (missing.length) void refreshSymbols(missing);
  }, [paper.holdings, paper.positions]);

  useEffect(() => {
    moveMissingQuotes();
  }, [moveMissingQuotes]);

  return (
    <div className="kcli-ws">
      <div className="kcli-figure-grid kcli-figure-grid-4">
        <div className="kcli-figure">
          <span>Equity</span>
          <b className="mono">{fmtMoney(snap.equity)}</b>
        </div>
        <div className="kcli-figure">
          <span>Cash</span>
          <b className="mono">{fmtMoney(snap.cash)}</b>
        </div>
        <div className="kcli-figure">
          <span>Margins available</span>
          <b className="mono">{fmtMoney(snap.marginsAvailable)}</b>
        </div>
        <div className="kcli-figure">
          <span>Invested</span>
          <b className="mono">{fmtMoney(snap.invested)}</b>
        </div>
        <div className="kcli-figure">
          <span>Holdings value</span>
          <b className="mono">{fmtMoney(snap.holdingsValue)}</b>
        </div>
        <div className="kcli-figure">
          <span>Unrealised P&L</span>
          <b className={cls('mono', pnlTone(snap.unrealizedPnl))}>{fmtMoney(snap.unrealizedPnl)}</b>
        </div>
        <div className="kcli-figure">
          <span>Realised P&L</span>
          <b className={cls('mono', pnlTone(snap.realizedPnl))}>{fmtMoney(snap.realizedPnl)}</b>
        </div>
        <div className="kcli-figure">
          <span>Total P&L</span>
          <b className={cls('mono', pnlTone(snap.totalPnl))}>
            {fmtMoney(snap.totalPnl)} <small>{snap.totalReturnPct >= 0 ? '+' : ''}{snap.totalReturnPct.toFixed(2)}%</small>
          </b>
        </div>
      </div>
      <p className="kcli-kicker-line">
        Paper account - starts with {fmtMoney(snap.initialCapital)} in simulated cash · open orders {snap.openOrders} · GTTs {snap.activeGtts} · alerts {snap.activeAlerts}
      </p>

      <div className="kcli-block">
        <h3>Holdings (CNC)</h3>
        {snap.holdings.length ? (
          <div className="kcli-table-scroll">
            <table className="kcli-table kcli-table-full">
              <thead>
                <tr>
                  <th>Symbol</th>
                  <th className="num">Qty</th>
                  <th className="num">Avg</th>
                  <th className="num">Last</th>
                  <th className="num">Value</th>
                  <th className="num">P&L</th>
                  <th className="num">P&L %</th>
                </tr>
              </thead>
              <tbody>
                {snap.holdings.map((row) => (
                  <tr key={row.symbol}>
                    <td>
                      <StockLink symbol={row.symbol} className="kcli-sym">{row.symbol}</StockLink>
                    </td>
                    <td className="num">{row.qty}</td>
                    <td className="num">{fmt(row.avgPrice)}</td>
                    <td className="num">{row.lastPrice != null ? fmt(row.lastPrice) : '-'}</td>
                    <td className="num">{row.value != null ? fmtMoney(row.value) : '-'}</td>
                    <td className={cls('num', pnlTone(row.pnl))}>{row.pnl != null ? fmtMoney(row.pnl) : '-'}</td>
                    <td className={cls('num', pnlTone(row.pnl))}>{row.pnlPct != null ? `${row.pnlPct >= 0 ? '+' : ''}${row.pnlPct.toFixed(1)}%` : '-'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="kcli-inline-empty">No holdings yet. Place a CNC paper buy from the Trading workspace.</p>
        )}
      </div>

      <div className="kcli-block">
        <h3>Positions (MIS)</h3>
        {snap.positions.length ? (
          <div className="kcli-table-scroll">
            <table className="kcli-table kcli-table-full">
              <thead>
                <tr>
                  <th>Symbol</th>
                  <th className="num">Qty</th>
                  <th className="num">Avg</th>
                  <th className="num">Last</th>
                  <th className="num">Value</th>
                  <th className="num">P&L</th>
                  <th className="num">P&L %</th>
                </tr>
              </thead>
              <tbody>
                {snap.positions.map((row) => (
                  <tr key={row.symbol}>
                    <td>
                      <StockLink symbol={row.symbol} className="kcli-sym">{row.symbol}</StockLink>
                    </td>
                    <td className="num">{row.qty}</td>
                    <td className="num">{fmt(row.avgPrice)}</td>
                    <td className="num">{row.lastPrice != null ? fmt(row.lastPrice) : '-'}</td>
                    <td className="num">{row.value != null ? fmtMoney(row.value) : '-'}</td>
                    <td className={cls('num', pnlTone(row.pnl))}>{row.pnl != null ? fmtMoney(row.pnl) : '-'}</td>
                    <td className={cls('num', pnlTone(row.pnl))}>{row.pnlPct != null ? `${row.pnlPct >= 0 ? '+' : ''}${row.pnlPct.toFixed(1)}%` : '-'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="kcli-inline-empty">No open intraday positions.</p>
        )}
      </div>

      <SipPanel paper={paper} setPaper={setPaper} />
      <div className="kcli-ws-foot">
        <span>All values are simulated paper P&L using the latest quotes; no broker account is connected.</span>
        <Link className="kcli-ws-link" to="/paper">
          Open Paper Trades
        </Link>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Option Chain workspace
// ---------------------------------------------------------------------------

function OptionChainWorkspace() {
  const [input, setInput] = useState('NIFTY');
  const [symbol, setSymbol] = useState('NIFTY');
  const [expiry, setExpiry] = useState('');
  const [data, setData] = useState<KiteOptionsResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showAll, setShowAll] = useState(false);

  const load = useCallback((nextSymbol: string, nextExpiry?: string) => {
    setLoading(true);
    setError(null);
    fetchOptionsApi(nextSymbol, nextExpiry)
      .then((payload) => {
        setData(payload);
        setSymbol(payload.symbol);
        setInput(payload.symbol);
        setExpiry(payload.expiry);
      })
      .catch((err) => {
        setData(null);
        setError(err instanceof Error ? err.message : 'Option chain unavailable.');
      })
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    load('NIFTY');
  }, [load]);

  const applySymbol = (event: FormEvent) => {
    event.preventDefault();
    const next = input.trim().toUpperCase().replace(/^(NSE|BSE):/, '');
    if (!next) return;
    load(next);
  };

  const changeExpiry = (next: string) => {
    setExpiry(next);
    load(symbol, next);
  };

  const rows = useMemo(() => data?.rows ?? [], [data]);
  const underlying = data?.underlyingValue ?? null;
  const nearestStrike = useMemo(() => {
    if (underlying == null || !rows.length) return null;
    let best = rows[0].strike;
    let diff = Math.abs(best - underlying);
    for (const row of rows) {
      const d = Math.abs(row.strike - underlying);
      if (d < diff) {
        diff = d;
        best = row.strike;
      }
    }
    return best;
  }, [rows, underlying]);

  const visibleRows = useMemo(() => {
    if (showAll || underlying == null || rows.length <= 21) return rows;
    const atmIndex = Math.max(0, rows.findIndex((row) => row.strike === nearestStrike));
    let start = Math.max(0, atmIndex - 10);
    const end = Math.min(rows.length, start + 21);
    start = Math.max(0, end - 21);
    return rows.slice(start, end);
  }, [rows, underlying, nearestStrike, showAll]);

  return (
    <div className="kcli-ws">
      <div className="kcli-option-toolbar">
        <form className="kcli-option-symbol" onSubmit={applySymbol}>
          <label className="kcli-field">
            <span>Underlying</span>
            <input
              className="input"
              value={input}
              onChange={(event) => setInput(event.target.value.toUpperCase())}
              placeholder="NIFTY or INFY"
              autoComplete="off"
            />
          </label>
          <button type="submit" className="btn" disabled={loading}>
            Load chain
          </button>
        </form>
        <label className="kcli-field">
          <span>Expiry</span>
          <select
            className="select"
            value={expiry}
            disabled={!data?.expiries?.length || loading}
            onChange={(event) => changeExpiry(event.target.value)}
          >
            {(data?.expiries ?? []).map((exp) => (
              <option key={exp} value={exp}>{exp}</option>
            ))}
          </select>
        </label>
        <button type="button" className="btn" disabled={loading} onClick={() => load(symbol, expiry)}>
          Refresh
        </button>
      </div>

      {loading && !data ? <WorkspaceEmpty>Loading option chain for {input}...</WorkspaceEmpty> : null}
      {error ? (
        <div className="kcli-empty">
          {error}
          <div style={{ marginTop: 8 }}>
            <button type="button" className="btn" onClick={() => load(symbol, expiry)}>Retry</button>
          </div>
        </div>
      ) : null}
      {data ? (
        <>
          <div className="kcli-option-summary">
            <div>
              <span className="kcli-label">Underlying</span>
              <b className="mono">{data.underlyingValue != null ? fmt(data.underlyingValue) : '-'}</b>
            </div>
            <div>
              <span className="kcli-label">Expiry</span>
              <b className="mono">{data.expiry}</b>
            </div>
            <div>
              <span className="kcli-label">Put / call OI</span>
              <b className="mono">{data.pcr != null ? data.pcr.toFixed(2) : '-'}</b>
            </div>
            <div>
              <span className="kcli-label">Total CE OI</span>
              <b className="mono">{data.totalCeOi != null ? fmtCompact(data.totalCeOi) : '-'}</b>
            </div>
            <div>
              <span className="kcli-label">Total PE OI</span>
              <b className="mono">{data.totalPeOi != null ? fmtCompact(data.totalPeOi) : '-'}</b>
            </div>
          </div>

          <div className="kcli-table-scroll">
            <table className="kcli-table kcli-option-table">
              <thead>
                <tr>
                  <th colSpan={3} className="kcli-opt-side-head">Calls</th>
                  <th className="num">Strike</th>
                  <th colSpan={3} className="kcli-opt-side-head">Puts</th>
                </tr>
                <tr>
                  <th className="num">OI</th>
                  <th className="num">LTP</th>
                  <th className="num">IV</th>
                  <th className="num">Strike</th>
                  <th className="num">IV</th>
                  <th className="num">LTP</th>
                  <th className="num">OI</th>
                </tr>
              </thead>
              <tbody>
                {visibleRows.map((row) => {
                  const atm = nearestStrike != null && row.strike === nearestStrike;
                  return (
                    <tr key={row.strike} className={atm ? 'is-atm' : undefined}>
                      <td className="num">{row.ce?.oi != null ? fmtCompact(row.ce.oi) : '-'}</td>
                      <td className={cls('num', row.ce?.changePct != null ? (row.ce.changePct >= 0 ? 'up' : 'down') : undefined)}>
                        {row.ce?.ltp != null ? formatKitePrice(row.ce.ltp) : '-'}
                      </td>
                      <td className="num">{row.ce?.iv != null ? row.ce.iv.toFixed(1) : '-'}</td>
                      <td className="num kcli-strike">{formatKitePrice(row.strike)}</td>
                      <td className="num">{row.pe?.iv != null ? row.pe.iv.toFixed(1) : '-'}</td>
                      <td className={cls('num', row.pe?.changePct != null ? (row.pe.changePct >= 0 ? 'up' : 'down') : undefined)}>
                        {row.pe?.ltp != null ? formatKitePrice(row.pe.ltp) : '-'}
                      </td>
                      <td className="num">{row.pe?.oi != null ? fmtCompact(row.pe.oi) : '-'}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <div className="kcli-option-foot">
            <p className="kcli-caption">
              Source: {data.source || 'NSE'} · showing {visibleRows.length} of {rows.length} strikes · highlighted row is nearest to the underlying.
            </p>
            {rows.length > 21 ? (
              <button type="button" className="kcli-mini-btn" onClick={() => setShowAll((value) => !value)}>
                {showAll ? 'Show around ATM' : `Show all ${rows.length} strikes`}
              </button>
            ) : null}
          </div>
          <KiteChartPanel symbols={[data.symbol]} />
          <div className="kcli-ws-foot">
            <span>Live exchange option chain; contracts are data only and are not traded in this paper account.</span>
            <StockLink symbol={data.symbol} className="kcli-ws-link">
              Open stock page
            </StockLink>
          </div>
        </>
      ) : null}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Orders workspace
// ---------------------------------------------------------------------------

function OrdersWorkspace({
  paper,
  setPaper,
}: {
  paper: KitePaperState;
  setPaper: (next: KitePaperState) => void;
}) {
  const [noteText, setNoteText] = useState('');

  const cancelOrder = (id: string) => {
    const res = cancelKiteOrder(paper, id);
    if (!res.error) setPaper(res.state);
  };
  const cancelGtt = (id: string) => {
    const res = cancelKiteGtt(paper, id);
    if (!res.error) setPaper(res.state);
  };
  const cancelAlert = (id: string) => {
    const res = cancelKiteAlert(paper, id);
    if (!res.error) setPaper(res.state);
  };
  const addNote = (event: FormEvent) => {
    event.preventDefault();
    const res = addKiteNote(paper, noteText);
    if (res.note) {
      setPaper(res.state);
      setNoteText('');
    }
  };
  const deleteNote = (id: string) => {
    const res = removeKiteNote(paper, id);
    if (!res.error) setPaper(res.state);
  };

  const orders = paper.orders.slice(0, 20);
  const trades = paper.trades.slice(0, 10);
  const gtts = paper.gtts.slice(0, 20);
  const alerts = paper.alerts.slice(0, 20);

  return (
    <div className="kcli-ws">
      <div className="kcli-block">
        <div className="kcli-block-head">
          <h3>Order book</h3>
          <span className="kcli-caption">Paper orders · open limit orders stay here until filled or cancelled</span>
        </div>
        {orders.length ? (
          <div className="kcli-table-scroll">
            <table className="kcli-table kcli-table-full">
              <thead>
                <tr>
                  <th>ID</th>
                  <th>Time</th>
                  <th>Symbol</th>
                  <th>Side</th>
                  <th className="num">Qty</th>
                  <th>Type</th>
                  <th>Product</th>
                  <th>Status</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {orders.map((order) => (
                  <tr key={order.id}>
                    <td className="mono dim">{order.id}</td>
                    <td className="mono kcli-cell-muted">{fmtSessionStamp(order.createdAt)}</td>
                    <td><StockLink symbol={order.symbol} className="kcli-sym">{order.symbol}</StockLink></td>
                    <td className={order.side === 'BUY' ? 'up' : 'down'}>{order.side}</td>
                    <td className="num">{order.qty}</td>
                    <td className="mono">
                      {order.orderType === 'LIMIT' ? `LIMIT ${formatKitePrice(order.limitPrice)}` : 'MARKET'}
                    </td>
                    <td className="kcli-cell-muted">{order.product}</td>
                    <td className={cls(order.status === 'COMPLETE' ? 'up' : order.status === 'REJECTED' ? 'down' : order.status === 'OPEN' ? 'amber' : 'dim')}>
                      {order.status}
                    </td>
                    <td className="num">
                      {order.status === 'OPEN' ? (
                        <button type="button" className="kcli-mini-btn" onClick={() => cancelOrder(order.id)}>
                          Cancel
                        </button>
                      ) : null}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="kcli-inline-empty">No orders yet. Place one in Trading or with <code>kite order place BUY INFY 1</code>.</p>
        )}
      </div>

      <div className="kcli-ws-grid-2">
        <div className="kcli-block">
          <h3>GTT orders</h3>
          {gtts.length ? (
            <table className="kcli-table">
              <thead>
                <tr>
                  <th>ID</th>
                  <th>Symbol</th>
                  <th>Side</th>
                  <th className="num">Trigger</th>
                  <th>Status</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {gtts.map((gtt) => (
                  <tr key={gtt.id}>
                    <td className="mono dim">{gtt.id}</td>
                    <td><StockLink symbol={gtt.symbol} className="kcli-sym">{gtt.symbol}</StockLink></td>
                    <td className={gtt.side === 'BUY' ? 'up' : 'down'}>{gtt.side}</td>
                    <td className="num">{formatKitePrice(gtt.triggerPrice)}</td>
                    <td className={gtt.status === 'ACTIVE' ? 'amber' : gtt.status === 'TRIGGERED' ? 'up' : 'dim'}>{gtt.status}</td>
                    <td className="num">
                      {gtt.status === 'ACTIVE' ? (
                        <button type="button" className="kcli-mini-btn" onClick={() => cancelGtt(gtt.id)}>Cancel</button>
                      ) : null}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <p className="kcli-inline-empty">No GTT orders. Create one with <code>kite gtt create BUY INFY 1 --trigger 1000 --confirm</code>.</p>
          )}
        </div>

        <div className="kcli-block">
          <h3>Price alerts</h3>
          {alerts.length ? (
            <table className="kcli-table">
              <thead>
                <tr>
                  <th>ID</th>
                  <th>Symbol</th>
                  <th>When</th>
                  <th className="num">Price</th>
                  <th>Status</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {alerts.map((alert) => (
                  <tr key={alert.id}>
                    <td className="mono dim">{alert.id}</td>
                    <td><StockLink symbol={alert.symbol} className="kcli-sym">{alert.symbol}</StockLink></td>
                    <td>{alert.condition}</td>
                    <td className="num">{formatKitePrice(alert.price)}</td>
                    <td className={alert.status === 'ACTIVE' ? 'amber' : alert.status === 'TRIGGERED' ? 'up' : 'dim'}>
                      {alert.status}{alert.orderSide ? ` · ATO ${alert.orderSide} ${alert.orderQty}` : ''}
                    </td>
                    <td className="num">
                      {alert.status === 'ACTIVE' ? (
                        <button type="button" className="kcli-mini-btn" onClick={() => cancelAlert(alert.id)}>Cancel</button>
                      ) : null}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <p className="kcli-inline-empty">No alerts. Create one with <code>kite alert create NSE:INFY above 1200 --confirm</code>.</p>
          )}
        </div>
      </div>

      <div className="kcli-block">
        <h3>Recent fills</h3>
        {trades.length ? (
          <div className="kcli-table-scroll">
            <table className="kcli-table kcli-table-full">
              <thead>
                <tr>
                  <th>Trade</th>
                  <th>Time</th>
                  <th>Symbol</th>
                  <th>Side</th>
                  <th className="num">Qty</th>
                  <th className="num">Price</th>
                  <th>Product</th>
                  <th className="num">Realised</th>
                </tr>
              </thead>
              <tbody>
                {trades.map((trade) => (
                  <tr key={trade.id}>
                    <td className="mono dim">{trade.id}</td>
                    <td className="mono kcli-cell-muted">{fmtSessionStamp(trade.ts)}</td>
                    <td><StockLink symbol={trade.symbol} className="kcli-sym">{trade.symbol}</StockLink></td>
                    <td className={trade.side === 'BUY' ? 'up' : 'down'}>{trade.side}</td>
                    <td className="num">{trade.qty}</td>
                    <td className="num">{fmt(trade.price)}</td>
                    <td className="kcli-cell-muted">{trade.product}</td>
                    <td className={cls('num', trade.realizedPnl > 0 ? 'up' : trade.realizedPnl < 0 ? 'down' : 'dim')}>
                      {trade.realizedPnl !== 0 ? fmtMoney(trade.realizedPnl) : '-'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="kcli-inline-empty">No fills yet.</p>
        )}
      </div>

      <div className="kcli-block">
        <div className="kcli-block-head">
          <h3>Trading notes</h3>
          <span className="kcli-caption">Saved locally in this browser</span>
        </div>
        <form className="kcli-note-form" onSubmit={addNote}>
          <label className="sr-only" htmlFor="kcli-note-input">Note</label>
          <input
            id="kcli-note-input"
            className="input"
            value={noteText}
            maxLength={500}
            placeholder="Add a note about a trade, setup or reminder"
            onChange={(event) => setNoteText(event.target.value)}
          />
          <button type="submit" className="btn" disabled={!noteText.trim()}>Add note</button>
        </form>
        {paper.notes.length ? (
          <ul className="kcli-note-list">
            {paper.notes.map((note) => (
              <li key={note.id}>
                <span className="mono dim">{note.id}</span>
                <span className="mono dim kcli-note-time">{fmtSessionStamp(note.createdAt)}</span>
                <span className="kcli-note-text">{note.text}</span>
                <button type="button" className="kcli-mini-btn" onClick={() => deleteNote(note.id)}>Remove</button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="kcli-inline-empty">No notes yet.</p>
        )}
      </div>

      <div className="kcli-ws-foot">
        <span>Limit orders, GTTs and alerts are checked against incoming quotes while this page is open.</span>
        <Link className="kcli-ws-link" to="/paper">
          Open Paper Trades
        </Link>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Bids workspace
// ---------------------------------------------------------------------------

type BidTab = 'ipos' | 'actions' | 'gsec' | 'auctions';

function BidsWorkspace() {
  const [data, setData] = useState<KiteBidsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<BidTab>('ipos');

  const load = useCallback(() => {
    setLoading(true);
    setError(null);
    fetchBidsApi()
      .then((payload) => setData(payload))
      .catch((err) => {
        setData(null);
        setError(err instanceof Error ? err.message : 'Bids data unavailable.');
      })
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const tabs: { id: BidTab; label: string; count: number }[] = [
    { id: 'ipos', label: 'IPOs', count: data?.ipos.length ?? 0 },
    { id: 'actions', label: 'Corporate actions', count: data?.corporateActions.length ?? 0 },
    { id: 'gsec', label: 'Government securities', count: data?.gsec.length ?? 0 },
    { id: 'auctions', label: 'Auctions', count: data?.links?.length ?? 0 },
  ];

  return (
    <div className="kcli-ws">
      <div className="kcli-ws-tools">
        <div className="kcli-sort" role="group" aria-label="Bids category">
          {tabs.map((item) => (
            <button
              key={item.id}
              type="button"
              className={cls('kcli-sort-btn', tab === item.id && 'active')}
              aria-pressed={tab === item.id}
              onClick={() => setTab(item.id)}
            >
              {item.label} <span className="mono dim">{item.count}</span>
            </button>
          ))}
        </div>
        <button type="button" className="btn" onClick={load} disabled={loading}>
          {loading ? 'Refreshing...' : 'Refresh'}
        </button>
      </div>

      {loading && !data ? <WorkspaceEmpty>Loading IPOs and corporate actions from NSE...</WorkspaceEmpty> : null}
      {error ? (
        <div className="kcli-empty">
          {error}
          <div style={{ marginTop: 8 }}>
            <button type="button" className="btn" onClick={load}>Retry</button>
          </div>
        </div>
      ) : null}

      {data && tab === 'ipos' ? (
        <div className="kcli-block">
          <h3>Open IPOs</h3>
          {data.ipos.length ? (
            <div className="kcli-table-scroll">
              <table className="kcli-table kcli-table-full">
                <thead>
                  <tr>
                    <th>Symbol</th>
                    <th>Company</th>
                    <th>Price band</th>
                    <th>Opens</th>
                    <th>Closes</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {data.ipos.map((ipo) => (
                    <tr key={ipo.symbol}>
                      <td className="mono kcli-cell-muted">{ipo.symbol}</td>
                      <td>{ipo.name}</td>
                      <td className="mono">{ipo.price}</td>
                      <td className="mono kcli-cell-muted">{ipo.startDate}</td>
                      <td className="mono kcli-cell-muted">{ipo.endDate}</td>
                      <td className="kcli-cell-muted">{ipo.status || '-'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="kcli-inline-empty">No open IPOs in the current NSE feed.</p>
          )}
          <p className="kcli-inline-empty">Applications are not placed here; open the NSE issue page for the official form.</p>
        </div>
      ) : null}

      {data && (tab === 'actions' || tab === 'gsec') ? (
        <div className="kcli-block">
          <h3>{tab === 'gsec' ? 'Government securities actions' : 'Upcoming corporate actions'}</h3>
          {(tab === 'gsec' ? data.gsec : data.corporateActions).length ? (
            <div className="kcli-table-scroll">
              <table className="kcli-table kcli-table-full">
                <thead>
                  <tr>
                    <th>Ex date</th>
                    <th>Symbol</th>
                    <th>Series</th>
                    <th>Purpose</th>
                  </tr>
                </thead>
                <tbody>
                  {(tab === 'gsec' ? data.gsec : data.corporateActions).map((row, index) => (
                    <tr key={`${row.symbol}-${row.exDate}-${index}`}>
                      <td className="mono kcli-cell-muted">{row.exDate}</td>
                      <td>
                        {tab === 'actions' ? (
                          <StockLink symbol={row.symbol} className="kcli-sym">{row.symbol}</StockLink>
                        ) : (
                          <span className="mono">{row.symbol}</span>
                        )}
                      </td>
                      <td className="mono kcli-cell-muted">{row.series || '-'}</td>
                      <td>{row.purpose}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="kcli-inline-empty">No rows in the next 45 days from the NSE feed.</p>
          )}
        </div>
      ) : null}

      {data && tab === 'auctions' ? (
        <div className="kcli-block">
          <h3>Auctions and government securities</h3>
          <p className="kcli-inline-empty">
            Live auction listings are published on the NSE debt market pages. Open the official pages below to browse
            current auctions and government securities.
          </p>
          <div className="kcli-links">
            {(data.links ?? []).map((link) => (
              <a key={link.url} className="kcli-ws-link" href={link.url} target="_blank" rel="noopener noreferrer">
                {link.label}
              </a>
            ))}
          </div>
        </div>
      ) : null}

      {data ? (
        <div className="kcli-ws-foot">
          <span>
            Source: {data.source || 'NSE'} · fetched {data.fetchedAt ? timeAgo(Date.parse(data.fetchedAt)) : '-'}
          </span>
          {data.links?.[1] ? (
            <a className="kcli-ws-link" href={data.links[1].url} target="_blank" rel="noopener noreferrer">
              Open NSE corporate actions
            </a>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Page shell
// ---------------------------------------------------------------------------

export default function KiteCli() {
  usePageMeta({
    title: 'Kite CLI - Command Terminal | TradeAlgo',
    description:
      'Keyboard terminal for NSE quotes, option chains, charts, paper trading, portfolio, GTT orders, alerts, SIPs and IPO bids. Paper orders are simulated; no broker connection.',
    path: '/kite-cli',
  });

  const mode = useLive((s) => s.mode);
  const overviewUpdated = useLive((s) => s.overview?.updatedAt ?? null);
  const snapshotAt = useLive((s) => s.snapshotAt);
  const { paper, paperRef, setPaper } = useKitePaperBook();

  const context = useMemo<KiteCliContext>(
    () => ({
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
      toggleWatch: (symbol) => useLive.getState().toggleWatch(symbol),
      paper: () => paperRef.current,
      setPaper,
      fetchOptions: fetchOptionsApi,
      fetchBids: fetchBidsApi,
      fetchMf: fetchMfApi,
    }),
    [paperRef, setPaper],
  );

  // Settle resting limit orders, GTTs and price alerts whenever quotes change.
  useEffect(() => {
    const settle = (quotes: Record<string, Snapshot>) => {
      const settled = settleKitePaper(paperRef.current, quotes as QuoteMap);
      if (settled.changed) setPaper(settled.state);
    };
    settle(useLive.getState().snapshots);
    const unsubscribe = useLive.subscribe((state) => settle(state.snapshots));
    return unsubscribe;
  }, [paperRef, setPaper]);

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
  const activeTheme = kiteTheme(paper.theme);
  const themeStyle = (activeTheme.vars ?? undefined) as CSSProperties | undefined;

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

  useEffect(() => {
    if (screen !== 'console') return;
    const el = screenRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [screen, entries, busy]);

  useEffect(() => {
    if (screen === 'console') return;
    const el = screenRef.current;
    if (el) el.scrollTop = 0;
  }, [screen]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      const typing =
        !!target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable);
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        inputRef.current?.focus();
        inputRef.current?.select();
        return;
      }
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
            Quotes, option chains, charts, paper trading, portfolio, GTT orders, alerts, SIPs and IPO bids from one
            keyboard terminal. Orders are simulated on this device; no broker connection or live order routing.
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
            <h2>Keyboard shortcuts and theme</h2>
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
          <div className="kcli-theme-row">
            <label htmlFor="kcli-theme-select">Terminal theme</label>
            <select
              id="kcli-theme-select"
              className="select kcli-theme-select"
              value={paper.theme}
              onChange={(event) => setPaper({ ...paper, theme: event.target.value, updatedAt: Date.now() })}
            >
              {KITE_THEMES.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.label}
                </option>
              ))}
            </select>
            <span className="kcli-caption">{KITE_THEMES.length} built-in themes · also `kite theme &lt;name&gt;`</span>
          </div>
          <p className="kcli-help-note">
            Type <code>kite help</code> in the prompt for every command and flag.
          </p>
        </section>
      ) : null}

      <section className="kcli-terminal" aria-label="Kite CLI terminal" style={themeStyle}>
        <div className={cls('kcli-screen', screen === 'console' ? 'is-console' : 'is-workspace')} ref={screenRef}>
          {screen === 'console' ? (
            <div className="kcli-console">
              {entries.length === 0 ? (
                <div className="kcli-welcome">
                  <h2>TradeAlgo market terminal</h2>
                  <p>
                    Type a command below, or switch to one of the six workspaces above. Start with{' '}
                    <code>kite help</code> for the full command list.
                  </p>
                  <p>
                    Examples: <code>kite option chain NIFTY</code>, <code>kite order place BUY INFY 1</code>,{' '}
                    <code>kite portfolio summary</code>, <code>kite bids ipos</code>.
                  </p>
                  <p>
                    Trading, portfolio, orders, GTTs, alerts, SIPs and notes are stored in this browser as a paper
                    account. No broker login is needed and no real orders are placed.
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
              {screen === 'overview' ? <OverviewWorkspace paper={paper} /> : null}
              {screen === 'trading' ? <TradingWorkspace paper={paper} setPaper={setPaper} /> : null}
              {screen === 'portfolio' ? <PortfolioWorkspace paper={paper} setPaper={setPaper} /> : null}
              {screen === 'optionchain' ? <OptionChainWorkspace /> : null}
              {screen === 'orders' ? <OrdersWorkspace paper={paper} setPaper={setPaper} /> : null}
              {screen === 'bids' ? <BidsWorkspace /> : null}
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
