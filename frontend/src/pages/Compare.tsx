import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { usePageMeta } from '../seo';
import type { StockAnalysis } from '../types';
import './Compare.css';

interface TechRow {
  symbol: string;
  techScore: number;
  rating: string;
}

interface ChartRow {
  t: number;
  c: number;
}

const COLORS = ['#2563eb', '#0f9d6e', '#d97706', '#7c3aed'];
const MAX = 4;

function fmtMoney(value: number | null | undefined): string {
  if (value == null || !Number.isFinite(value)) return '—';
  return `₹${value.toLocaleString('en-IN', { maximumFractionDigits: 0 })}`;
}

function fmtCr(value: number | null | undefined): string {
  if (value == null || !Number.isFinite(value)) return '—';
  return `₹${(value / 1e7).toLocaleString('en-IN', { maximumFractionDigits: 0 })} cr`;
}

function fmtPct(value: number | null | undefined): string {
  if (value == null || !Number.isFinite(value)) return '—';
  return `${value > 0 ? '+' : ''}${value.toFixed(1)}%`;
}

function fmtNum(value: number | null | undefined, digits = 1): string {
  if (value == null || !Number.isFinite(value)) return '—';
  return value.toFixed(digits);
}

export default function Compare() {
  const [params, setParams] = useSearchParams();
  const initial = (params.get('symbols') ?? 'RELIANCE,TCS').split(',').map((s) => s.trim().toUpperCase()).filter(Boolean);
  const [symbols, setSymbols] = useState<string[]>(initial.slice(0, MAX));
  const [analysis, setAnalysis] = useState<Record<string, StockAnalysis>>({});
  const [tech, setTech] = useState<Record<string, TechRow>>({});
  const [charts, setCharts] = useState<Record<string, ChartRow[]>>({});
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(true);

  usePageMeta({
    title: 'Compare stocks side by side | TradeAlgo',
    description: 'Compare Indian stocks on valuation, quality, growth, technicals, analyst targets and price performance.',
    path: '/compare',
  });

  useEffect(() => {
    let live = true;
    Promise.all([
      fetch('/analysis.json', { cache: 'no-store' }).then((res) => (res.ok ? res.json() : null)),
      fetch('/tech-screen.json', { cache: 'no-store' }).then((res) => (res.ok ? res.json() : null)),
    ]).then(([a, t]) => {
      if (!live) return;
      if (a?.stocks) setAnalysis(a.stocks);
      if (Array.isArray(t?.rows)) {
        const map: Record<string, TechRow> = {};
        for (const row of t.rows as TechRow[]) if (row?.symbol) map[row.symbol.toUpperCase()] = row;
        setTech(map);
      }
      setLoading(false);
    });
    return () => {
      live = false;
    };
  }, []);

  useEffect(() => {
    setParams(symbols.length ? { symbols: symbols.join(',') } : {}, { replace: true });
  }, [symbols, setParams]);

  useEffect(() => {
    let live = true;
    Promise.all(
      symbols.map(async (symbol) => {
        try {
          const res = await fetch(`/api/chart?symbol=${encodeURIComponent(symbol)}&range=1y`, { cache: 'no-store' });
          if (!res.ok) return [symbol, []] as const;
          const body = (await res.json()) as { rows?: ChartRow[] };
          return [symbol, body.rows ?? []] as const;
        } catch {
          return [symbol, []] as const;
        }
      }),
    ).then((rows) => {
      if (live) setCharts(Object.fromEntries(rows));
    });
    return () => {
      live = false;
    };
  }, [symbols]);

  const choices = useMemo(
    () =>
      Object.values(analysis)
        .filter((row) => row?.symbol && !symbols.includes(row.symbol.toUpperCase()))
        .filter((row) => {
          const q = query.trim().toLowerCase();
          return !q || row.symbol.toLowerCase().includes(q) || (row.name ?? '').toLowerCase().includes(q);
        })
        .sort((a, b) => (a.symbol < b.symbol ? -1 : 1))
        .slice(0, 8),
    [analysis, query, symbols],
  );

  const add = (symbol: string) => {
    const key = symbol.toUpperCase();
    if (symbols.includes(key) || symbols.length >= MAX) return;
    setSymbols([...symbols, key]);
    setQuery('');
  };

  const lines = useMemo(() => {
    const maxLen = Math.max(0, ...symbols.map((symbol) => charts[symbol]?.length ?? 0));
    if (!maxLen) return [];
    return symbols.map((symbol, index) => {
      const rows = charts[symbol] ?? [];
      if (rows.length < 2) return { symbol, color: COLORS[index], points: '' };
      const close = rows.map((row) => row.c);
      const base = close[0];
      const points = close
        .map((value, i) => {
          const x = (i / (rows.length - 1)) * 100;
          const y = 100 - (value / base) * 100;
          return `${x.toFixed(2)},${y.toFixed(2)}`;
        })
        .join(' ');
      return { symbol, color: COLORS[index], points };
    });
  }, [charts, symbols]);

  const rows: { label: string; value: (stock: StockAnalysis, techRow?: TechRow) => string; tone?: (stock: StockAnalysis, techRow?: TechRow) => string }[] = [
    { label: 'Price', value: (s) => fmtMoney(s.price) },
    { label: 'Market cap', value: (s) => fmtCr(s.marketCap) },
    { label: '1Y range', value: (s) => `${fmtMoney(s.metrics.fiftyTwoWeekLow)} – ${fmtMoney(s.metrics.fiftyTwoWeekHigh)}` },
    { label: 'P/E', value: (s) => fmtNum(s.metrics.pe, 1) },
    { label: 'P/B', value: (s) => fmtNum(s.metrics.pb, 2) },
    { label: 'PEG', value: (s) => fmtNum(s.metrics.peg, 2) },
    { label: 'ROE', value: (s) => fmtPct(s.metrics.roe) },
    { label: 'ROCE', value: (s) => fmtPct(s.metrics.roce) },
    { label: 'Net margin', value: (s) => fmtPct(s.metrics.netMargin) },
    { label: 'Revenue growth', value: (s) => fmtPct(s.metrics.revenueGrowth) },
    { label: 'Earnings growth', value: (s) => fmtPct(s.metrics.earningsGrowth) },
    { label: 'Debt / equity', value: (s) => fmtNum(s.metrics.debtToEquity, 2) },
    { label: 'Dividend yield', value: (s) => fmtPct(s.metrics.dividendYield) },
    { label: 'Model score', value: (s) => `${s.verdict.score}/100 · ${s.verdict.rating}` },
    { label: 'Technical score', value: (_s, t) => (t ? `${t.techScore}/100 · ${t.rating}` : '—') },
    { label: 'Analyst target', value: (s) => (s.verdict.targetMean == null ? '—' : fmtMoney(s.verdict.targetMean)) },
    {
      label: 'Upside to target',
      value: (s) => {
        const target = s.verdict.targetMean;
        return target == null || !s.price ? '—' : fmtPct(((target - s.price) / s.price) * 100);
      },
    },
    { label: 'Fair value', value: (s) => (s.verdict.fairValueMid == null ? '—' : fmtMoney(s.verdict.fairValueMid)) },
    {
      label: 'Margin of safety',
      value: (s) => (s.verdict.marginOfSafety == null ? '—' : `${s.verdict.marginOfSafety.toFixed(0)}%`),
    },
  ];

  if (loading) return <div className="empty">Loading comparison…</div>;

  return (
    <div className="compare-page">
      <header className="compare-head">
        <span className="compare-kicker">Compare</span>
        <h1>Put stocks side by side</h1>
        <p>Valuation, quality, growth, technicals, analyst targets and 1-year price performance.</p>
      </header>

      <div className="compare-picker">
        <div className="compare-chips">
          {symbols.map((symbol, index) => (
            <span className="compare-chip" key={symbol}>
              <i style={{ background: COLORS[index] }} />
              <b>{symbol}</b>
              <button type="button" onClick={() => setSymbols(symbols.filter((s) => s !== symbol))} aria-label={`Remove ${symbol}`}>
                ×
              </button>
            </span>
          ))}
          {symbols.length < MAX ? (
            <div className="compare-add">
              <input
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Add a stock…"
                aria-label="Add a stock to compare"
              />
              {query.trim() ? (
                <div className="compare-choices">
                  {choices.map((row) => (
                    <button type="button" key={row.symbol} onClick={() => add(row.symbol)}>
                      <b>{row.symbol}</b>
                      <span>{row.name}</span>
                    </button>
                  ))}
                  {choices.length === 0 ? <small>No match</small> : null}
                </div>
              ) : null}
            </div>
          ) : null}
        </div>
        <span className="compare-hint">Up to {MAX} stocks</span>
      </div>

      <section className="panel compare-chart-card">
        <div className="compare-chart-head">
          <h2>Normalised price · 1 year</h2>
          <div className="compare-legend">
            {symbols.map((symbol, index) => (
              <span key={symbol}><i style={{ background: COLORS[index] }} />{symbol}</span>
            ))}
          </div>
        </div>
        {lines.some((line) => line.points) ? (
          <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="compare-chart" role="img" aria-label="Normalised 1-year price comparison">
            {[20, 40, 60, 80].map((y) => (
              <line key={y} x1="0" y1={y} x2="100" y2={y} className="compare-grid" />
            ))}
            {lines.map((line) => (
              <polyline key={line.symbol} points={line.points} fill="none" stroke={line.color} strokeWidth="1.2" vectorEffect="non-scaling-stroke" />
            ))}
          </svg>
        ) : (
          <div className="empty">Chart feed unavailable.</div>
        )}
      </section>

      <section className="compare-table-wrap">
        <table className="compare-table">
          <thead>
            <tr>
              <th>Metric</th>
              {symbols.map((symbol, index) => (
                <th key={symbol}>
                  <span className="compare-dot" style={{ background: COLORS[index] }} />
                  {symbol}
                  <small>{analysis[symbol]?.name ?? ''}</small>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.label}>
                <td>{row.label}</td>
                {symbols.map((symbol) => {
                  const stock = analysis[symbol];
                  return <td key={symbol}>{stock ? row.value(stock, tech[symbol]) : '—'}</td>;
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </div>
  );
}
