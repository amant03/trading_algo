import { useEffect, useId, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import StockLink from '../components/StockLink';
import { fmtSessionStamp } from '../format';
import { loadChartPatterns, type ChartPatternsFile, type PatternDef } from '../lib/chartPatterns';
import './TechnicalCharts.css';

const money = (n: number | null | undefined): string =>
  n == null || !isFinite(n) ? '—' : `₹${n.toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;

function Spark({ values }: { values: number[] }) {
  const gradId = `tc-spark-${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`;
  if (values.length < 2) return <span className="muted">—</span>;
  const w = 110;
  const h = 30;
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = Math.max(max - min, 1e-9);
  const pts = values
    .map((v, i) => `${((i / (values.length - 1)) * w).toFixed(1)},${(h - 3 - ((v - min) / span) * (h - 6)).toFixed(1)}`)
    .join(' ');
  const up = values[values.length - 1] >= values[0];
  const color = up ? 'var(--up)' : 'var(--down)';
  const last = pts.split(' ').pop()!.split(',');
  return (
    <svg viewBox={`0 0 ${w} ${h}`} className="tc-spark" aria-hidden="true">
      <defs>
        <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={color} stopOpacity="0.20" />
          <stop offset="100%" stopColor={color} stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={`M${pts.replace(/ /g, ' L')} L${w},${h} L0,${h} Z`} fill={`url(#${gradId})`} />
      <polyline points={pts} fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx={Number(last[0])} cy={Number(last[1])} r="2" fill={color} />
    </svg>
  );
}

function confidenceClass(n: number): string {
  return n >= 75 ? 'strong' : n >= 65 ? 'good' : 'ok';
}

export default function TechnicalCharts() {
  const [data, setData] = useState<ChartPatternsFile | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [family, setFamily] = useState<'all' | PatternDef['family']>('all');
  const [direction, setDirection] = useState<'all' | 'bullish' | 'bearish'>('all');
  const [patternId, setPatternId] = useState<string>('all');
  const [query, setQuery] = useState('');

  useEffect(() => {
    let alive = true;
    const load = () => {
      void loadChartPatterns(true).then((best) => {
        if (!alive) return;
        if (best) {
          setData((prev) => (!prev || Date.parse(best.generatedAt) >= (Date.parse(prev.generatedAt) || 0) ? best : prev));
          setErr(null);
        } else {
          setErr('The chart-pattern scan has not been published yet.');
        }
      });
    };
    load();
    const t = setInterval(load, 120_000);
    return () => {
      alive = false;
      clearInterval(t);
    };
  }, []);

  const counts = useMemo(() => {
    const map = new Map<string, number>();
    for (const m of data?.matches ?? []) map.set(m.patternId, (map.get(m.patternId) ?? 0) + 1);
    return map;
  }, [data]);

  const filtered = useMemo(() => {
    if (!data) return [];
    const q = query.trim().toUpperCase();
    return data.matches.filter(
      (m) =>
        (family === 'all' || m.family === family) &&
        (direction === 'all' || m.direction === direction) &&
        (patternId === 'all' || m.patternId === patternId) &&
        (!q || m.symbol.includes(q) || m.name.toUpperCase().includes(q)),
    );
  }, [data, family, direction, patternId, query]);

  if (err) return <div className="empty">{err}</div>;
  if (!data) return <div className="empty">Loading the 30-pattern scan…</div>;

  const bullish = data.matches.filter((m) => m.direction === 'bullish').length;
  const bearish = data.matches.filter((m) => m.direction === 'bearish').length;

  return (
    <div className="tc-page">
      <header className="tc-hero panel reveal">
        <div>
          <h1>Technical charts</h1>
          <p>
            Thirty classic chart patterns scanned across Indian stocks. Each match carries the pattern, a confidence
            score, the trigger, the invalidation and a measured target. The bullish matches are tracked as long-term
            paper trades — entered in the trigger zone, stopped at the pattern invalidation, held to the measured target.
          </p>
          <Link className="btn slim" to="/paper?tab=longterm">Open long-term paper trades</Link>
        </div>
        <div className="tc-hero-stats">
          <div><span>Patterns</span><b>{data.patternCount}</b><small>library</small></div>
          <div><span>Stocks scanned</span><b>{data.scanned}</b><small>{data.universe} universe</small></div>
          <div><span>Matches</span><b>{data.matches.length}</b><small>{bullish} bullish · {bearish} bearish</small></div>
          <div><span>Updated</span><b className="tc-updated">{fmtSessionStamp(data.generatedAt)}</b><small>IST</small></div>
        </div>
      </header>

      <section className="panel reveal tc-controls">
        <div className="tc-filter-row">
          <label>
            Family
            <select value={family} onChange={(e) => setFamily(e.target.value as typeof family)}>
              <option value="all">All families</option>
              <option value="reversal">Reversal</option>
              <option value="continuation">Continuation</option>
              <option value="candlestick">Candlestick</option>
              <option value="breakout">Breakout</option>
            </select>
          </label>
          <label>
            Direction
            <select value={direction} onChange={(e) => setDirection(e.target.value as typeof direction)}>
              <option value="all">Both</option>
              <option value="bullish">Bullish</option>
              <option value="bearish">Bearish</option>
            </select>
          </label>
          <label>
            Pattern
            <select value={patternId} onChange={(e) => setPatternId(e.target.value)}>
              <option value="all">All 30</option>
              {data.patterns.map((p) => (
                <option key={p.id} value={p.id}>{p.name} ({counts.get(p.id) ?? 0})</option>
              ))}
            </select>
          </label>
          <label className="tc-search">
            Stock
            <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Symbol or name" />
          </label>
          <button type="button" className="btn slim" onClick={() => { setFamily('all'); setDirection('all'); setPatternId('all'); setQuery(''); }}>
            Reset
          </button>
        </div>
        <div className="tc-result-line">
          <b>{filtered.length}</b> matches {patternId !== 'all' ? `for ${data.patterns.find((p) => p.id === patternId)?.name}` : ''}
          {query ? ` · “${query}”` : ''}
        </div>
      </section>

      <section className="panel reveal tc-patterns-panel">
        <div className="panel-title">
          <h3>Pattern library</h3>
          <span className="hint">tap a pattern to filter matches</span>
        </div>
        <div className="tc-pattern-grid">
          {data.patterns.map((p) => (
            <button
              type="button"
              key={p.id}
              className={`tc-pattern-card ${p.direction}${patternId === p.id ? ' active' : ''}`}
              onClick={() => setPatternId(patternId === p.id ? 'all' : p.id)}
            >
              <div className="tc-pattern-head">
                <b>{p.name}</b>
                <span>{counts.get(p.id) ?? 0}</span>
              </div>
              <span className="tc-pattern-family">{p.family} · {p.direction}</span>
              <p>{p.description}</p>
              <small>{p.tradePlan}</small>
            </button>
          ))}
        </div>
      </section>

      <section className="panel reveal tc-matches-panel">
        <div className="panel-title">
          <h3>Stocks matching now</h3>
          <span className="hint">confidence is heuristic, not a guarantee</span>
        </div>
        {filtered.length ? (
          <div className="table tc-table">
            <div className="tr head">
              <span>Stock</span><span>Pattern</span><span>Confidence</span><span>Price</span><span>Trigger</span><span>Stop</span><span>Target</span><span>Trend</span>
            </div>
            {filtered.slice(0, 80).map((m, i) => (
              <div className="tr" key={`${m.symbol}-${m.patternId}-${i}`}>
                <span>
                  <StockLink className="mono tc-sym" symbol={m.symbol}>{m.symbol}</StockLink>
                  <small className="muted">{m.name}</small>
                </span>
                <span>
                  <b>{m.pattern}</b>
                  <small className="muted">{m.family} · {m.direction}</small>
                </span>
                <span>
                  <span className={`tc-conf ${confidenceClass(m.confidence)}`}>{m.confidence}%</span>
                </span>
                <span className="mono">{money(m.price)}</span>
                <span className="mono up">{money(m.trigger)}</span>
                <span className="mono down">{money(m.stop)}</span>
                <span className="mono">{money(m.target)}</span>
                <span><Spark values={m.spark} /></span>
              </div>
            ))}
          </div>
        ) : (
          <div className="empty">No pattern match for this filter right now.</div>
        )}
        {filtered.length > 80 && <p className="muted tc-more">Showing the top 80 of {filtered.length} matches. Narrow the filters to see more.</p>}
      </section>

      <section className="panel reveal tc-agents-panel">
        <div className="panel-title">
          <h3>Pattern agents</h3>
          <span className="hint">three extra ₹10,000 paper accounts</span>
        </div>
        <div className="tc-agent-grid">
          <article>
            <span className="tc-agent-num">Agent 11</span>
            <h4>Pattern Breakout</h4>
            <p>Continuation patterns only: triangles, flags, pennants, cup-and-handle, channels. Buys the trigger in the morning.</p>
            <div className="tc-agent-count">{data.matches.filter((m) => m.family === 'continuation' && m.direction === 'bullish').length} live bullish continuation matches</div>
          </article>
          <article>
            <span className="tc-agent-num">Agent 12</span>
            <h4>Pattern Reversal</h4>
            <p>Bullish reversals: inverse head-and-shoulders, double/triple bottoms, falling wedge, V bottom, morning star.</p>
            <div className="tc-agent-count">{data.matches.filter((m) => (m.family === 'reversal' || m.family === 'candlestick') && m.direction === 'bullish').length} live bullish reversal matches</div>
          </article>
          <article>
            <span className="tc-agent-num">Agent 13</span>
            <h4>Pattern Confluence</h4>
            <p>Requires two bullish patterns on the same stock, or one match at 75%+ confidence. The most selective agent.</p>
            <div className="tc-agent-count">{data.matches.filter((m) => m.direction === 'bullish' && m.confidence >= 75).length} high-confidence matches</div>
          </article>
        </div>
        <p className="muted tc-disclaimer">
          Pattern matching is geometric and heuristic. It is not a prediction. The long-term pattern book uses each
          pattern&apos;s own trigger, invalidation stop and measured target across daily bars, with paper positions
          monitored in Paper Trades → Long term. This page is research, not advice.
        </p>
      </section>
    </div>
  );
}
