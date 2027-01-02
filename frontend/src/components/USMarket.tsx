import { useCallback, useEffect, useMemo, useState } from 'react';
import type { USQuote } from '../../api/us';

// Direct TradingView scan (same call tvscreener's StockScreener makes) used as a
// browser fallback when the /api/us relay is unreachable. Mirrors
// frontend/api/us.ts columns/payload.
const SCAN_URL = 'https://scanner.tradingview.com/global/scan';
const COLUMNS = [
  'name',
  'description',
  'close',
  'change',
  'change_abs',
  'volume',
  'market_cap_basic',
  'price_earnings_ttm',
  'sector',
  'exchange',
  'Recommend.All',
];

async function fetchDirect(limit: number): Promise<USQuote[]> {
  const res = await fetch(SCAN_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Origin: 'https://www.tradingview.com',
      Referer: 'https://www.tradingview.com/',
    },
    body: JSON.stringify({
      filter: [],
      options: { lang: 'en' },
      symbols: { query: { types: [] }, tickers: [] },
      sort: { sortBy: 'market_cap_basic', sortOrder: 'desc' },
      range: [0, limit],
      columns: COLUMNS,
      markets: ['america'],
    }),
  });
  if (!res.ok) throw new Error(`direct scan failed: ${res.status}`);
  const body = (await res.json()) as { data?: { s: string; d: (number | string | null)[] }[] };
  return (body.data ?? []).map((row) => {
    const d = row.d ?? [];
    const num = (v: unknown): number | null => (typeof v === 'number' && isFinite(v) ? v : null);
    const str = (v: unknown): string => (typeof v === 'string' ? v : '');
    const ticker = (str(row.s).split(':').pop() ?? str(row.s)).toUpperCase();
    return {
      symbol: ticker,
      name: str(d[1]) || str(d[0]) || ticker,
      price: num(d[2]),
      change: num(d[4]),
      changePct: num(d[3]),
      volume: num(d[5]) != null ? Math.round(num(d[5]) as number) : null,
      marketCap: num(d[6]),
      pe: num(d[7]),
      sector: str(d[8]),
      exchange: str(d[9]),
      rating: num(d[10]),
    };
  });
}

type SortKey = 'symbol' | 'price' | 'changePct' | 'volume' | 'marketCap' | 'pe' | 'rating';

const money = (n: number | null | undefined): string =>
  n == null || !isFinite(n) ? '—' : `$${n.toLocaleString('en-US', { maximumFractionDigits: n < 10 ? 2 : 0 })}`;

const compact = (n: number | null | undefined): string => {
  if (n == null || !isFinite(n)) return '—';
  const abs = Math.abs(n);
  if (abs >= 1e12) return `$${(n / 1e12).toFixed(2)}T`;
  if (abs >= 1e9) return `$${(n / 1e9).toFixed(2)}B`;
  if (abs >= 1e6) return `$${(n / 1e6).toFixed(1)}M`;
  if (abs >= 1e3) return `${(n / 1e3).toFixed(1)}K`;
  return `${n}`;
};

const ratingLabel = (r: number | null): string => {
  if (r == null || !isFinite(r)) return '—';
  if (r >= 0.5) return 'Strong buy';
  if (r >= 0.1) return 'Buy';
  if (r <= -0.5) return 'Strong sell';
  if (r <= -0.1) return 'Sell';
  return 'Neutral';
};

const ratingTone = (r: number | null): 'up' | 'down' | 'neutral' => {
  if (r == null || !isFinite(r)) return 'neutral';
  if (r >= 0.1) return 'up';
  if (r <= -0.1) return 'down';
  return 'neutral';
};

export default function USMarket() {
  const [rows, setRows] = useState<USQuote[]>([]);
  const [ts, setTs] = useState<number | null>(null);
  const [source, setSource] = useState<string>('');
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState<string | null>(null);
  const [sortKey, setSortKey] = useState<SortKey>('marketCap');
  const [sortAsc, setSortAsc] = useState(false);
  const [query, setQuery] = useState('');

  const load = useCallback(async () => {
    try {
      const res = await fetch('/api/us?limit=60', { cache: 'no-store' });
      const ct = res.headers.get('content-type') ?? '';
      if (res.ok && !ct.includes('text/html')) {
        const data = (await res.json()) as { rows?: USQuote[]; ts?: number; source?: string };
        if (data.rows?.length) {
          setRows(data.rows);
          setTs(data.ts ?? Date.now());
          setSource(data.source === 'cache' ? 'cached' : 'live');
          setErr(null);
          setLoading(false);
          return;
        }
      }
      throw new Error('relay empty');
    } catch {
      // Fallback: call the TradingView scanner directly from the browser
      // (same request tvscreener's StockScreener issues).
      try {
        const direct = await fetchDirect(60);
        if (direct.length) {
          setRows(direct);
          setTs(Date.now());
          setSource('live');
          setErr(null);
        } else {
          setErr('US screener returned no rows — retry in a moment.');
        }
      } catch (e) {
        setErr(e instanceof Error ? e.message : 'US market data unavailable right now.');
      } finally {
        setLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    void load();
    const t = setInterval(() => void load(), 60_000);
    return () => clearInterval(t);
  }, [load]);

  const filtered = useMemo(() => {
    const q = query.trim().toUpperCase();
    const base = q
      ? rows.filter((r) => r.symbol.includes(q) || r.name.toUpperCase().includes(q))
      : rows;
    const val = (r: USQuote): number | string => {
      switch (sortKey) {
        case 'symbol': return r.symbol;
        case 'price': return r.price ?? Number.NEGATIVE_INFINITY;
        case 'changePct': return r.changePct ?? Number.NEGATIVE_INFINITY;
        case 'volume': return r.volume ?? Number.NEGATIVE_INFINITY;
        case 'marketCap': return r.marketCap ?? Number.NEGATIVE_INFINITY;
        case 'pe': return r.pe ?? Number.NEGATIVE_INFINITY;
        case 'rating': return r.rating ?? Number.NEGATIVE_INFINITY;
      }
    };
    return [...base].sort((a, b) => {
      const av = val(a);
      const bv = val(b);
      if (typeof av === 'string') return sortAsc ? av.localeCompare(bv as string) : (bv as string).localeCompare(av);
      return sortAsc ? (av as number) - (bv as number) : (bv as number) - (av as number);
    });
  }, [rows, query, sortKey, sortAsc]);

  const toggle = (key: SortKey) => {
    if (sortKey === key) setSortAsc(!sortAsc);
    else { setSortKey(key); setSortAsc(false); }
  };
  const arrow = (key: SortKey) => (sortKey === key ? (sortAsc ? ' ▲' : ' ▼') : '');

  return (
    <div className="us-market">
      <section className="panel us-controls-panel" aria-label="US market filters">
        <div className="us-controls-row">
          <div className="us-search-wrap">
            <svg className="us-search-icon" viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <circle cx="11" cy="11" r="7" />
              <path d="m20 20-3.2-3.2" />
            </svg>
            <input
              className="us-search-input"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search a ticker or company, e.g. AAPL, Tesla"
              aria-label="Search US stocks"
            />
          </div>
          <span className="us-status-line" role="status" aria-live="polite">
            {loading ? 'Refreshing quotes…' : `${filtered.length} stocks · ${source || 'live'}${ts ? ` · ${new Date(ts).toLocaleTimeString('en-IN')}` : ''}`}
          </span>
          <button className="btn us-refresh" onClick={() => { setLoading(true); void load(); }} disabled={loading}>
            {loading ? 'Refreshing…' : 'Refresh now'}
          </button>
        </div>
      </section>

      {err && <div className="empty">{err}</div>}
      {loading && !rows.length && !err && <div className="empty">Loading US market data…</div>}

      {filtered.length > 0 && (
        <section className="panel reveal us-table-panel" aria-label="US market quotes">
          <div className="us-table-wrap">
            <div className="table us-table">
              <div className="tr head">
                <button type="button" className="sort-btn" onClick={() => toggle('symbol')}>Symbol{arrow('symbol')}</button>
                <span>Company</span>
                <button type="button" className="sort-btn" onClick={() => toggle('price')}>Price{arrow('price')}</button>
                <button type="button" className="sort-btn" onClick={() => toggle('changePct')}>Day{arrow('changePct')}</button>
                <button type="button" className="sort-btn" onClick={() => toggle('volume')}>Volume{arrow('volume')}</button>
                <button type="button" className="sort-btn" onClick={() => toggle('marketCap')}>Market cap{arrow('marketCap')}</button>
                <button type="button" className="sort-btn" onClick={() => toggle('pe')}>P/E{arrow('pe')}</button>
                <button type="button" className="sort-btn" onClick={() => toggle('rating')}>Rating{arrow('rating')}</button>
              </div>
              {filtered.map((r) => {
                const changeTone = r.changePct == null ? '' : r.changePct > 0.005 ? 'up' : r.changePct < -0.005 ? 'down' : '';
                const tone = ratingTone(r.rating);
                return (
                  <div key={r.symbol} className="tr">
                    <span className="mono us-sym">{r.symbol}</span>
                    <span className="us-company" title={`${r.name} · ${r.sector} · ${r.exchange}`}>
                      <b>{r.name}</b>
                      <small>{r.sector || r.exchange || 'US equity'}</small>
                    </span>
                    <span className="mono us-num">{money(r.price)}</span>
                    <span className={`mono us-num ${changeTone}`}>
                      {r.changePct == null ? '—' : `${r.changePct >= 0 ? '+' : ''}${r.changePct.toFixed(2)}%`}
                    </span>
                    <span className="mono us-num muted">{r.volume != null ? r.volume.toLocaleString('en-US') : '—'}</span>
                    <span className="mono us-num">{compact(r.marketCap)}</span>
                    <span className="mono us-num">{r.pe != null ? r.pe.toFixed(1) : '—'}</span>
                    <span className="us-rating-cell">
                      <span className={`us-rating-pill ${tone}`}>{ratingLabel(r.rating)}</span>
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        </section>
      )}
    </div>
  );
}
