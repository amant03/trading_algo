import { useEffect, useId, useMemo, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import StockLink from '../components/StockLink';
import { openStock } from '../lib/stockNav';
import {
  loadSectorAnalysis,
  type MemberDetail,
  type SectorAnalysis,
  type SectorRow,
} from '../lib/sectorAnalysis';
import { cleanSectorName, regimeLabel } from '../lib/sectorBoard';
import { cls, fmt, fmtCompact } from '../format';
import { usePageMeta } from '../seo';
import './sectors.css';
import './sector-detail.css';

const pct = (n: number | null | undefined): string =>
  n == null ? '—' : `${n >= 0 ? '+' : ''}${n.toFixed(1)}%`;

const dateLabel = (d: string): string =>
  new Date(`${d}T12:00:00+05:30`).toLocaleDateString('en-IN', { day: '2-digit', month: 'short' });

function MiniSpark({ points, up }: { points: number[]; up: boolean }) {
  if (points.length < 3) return <span className="dim">—</span>;
  const W = 64;
  const H = 20;
  const min = Math.min(...points);
  const max = Math.max(...points);
  const span = max - min || 1;
  const d = points
    .map((v, i) => {
      const x = (i / (points.length - 1)) * W;
      const y = H - 1 - ((v - min) / span) * (H - 2);
      return `${i === 0 ? 'M' : 'L'}${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');
  const color = up ? 'var(--up)' : 'var(--down)';
  return (
    <svg className="sd-spark" viewBox={`0 0 ${W} ${H}`} aria-hidden="true">
      <path d={`${d} L${W},${H} L0,${H} Z`} fill={color} opacity="0.12" />
      <path d={d} fill="none" stroke={color} strokeWidth="1.9" strokeLinejoin="round" strokeLinecap="round" />
    </svg>
  );
}

function LineChart({
  labels,
  series,
  height = 270,
  fill = false,
}: {
  labels: string[];
  series: { label: string; values: (number | null)[]; color: string }[];
  height?: number;
  fill?: boolean;
}) {
  const [hover, setHover] = useState<number | null>(null);
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const W = 980;
  const pad = { l: 48, r: 18, t: 18, b: 30 };
  const iw = W - pad.l - pad.r;
  const ih = height - pad.t - pad.b;
  const all = series.flatMap((s) => s.values.filter((v): v is number => v != null));
  if (!labels.length || !all.length) return <div className="empty">No history yet.</div>;
  let min = Math.min(...all);
  let max = Math.max(...all);
  if (max === min) {
    max += 1;
    min -= 1;
  }
  const span = max - min;
  min -= span * 0.08;
  max += span * 0.08;
  const x = (i: number): number => pad.l + (labels.length <= 1 ? iw / 2 : (i / (labels.length - 1)) * iw);
  const y = (v: number): number => pad.t + ih - ((v - min) / (max - min)) * ih;
  const ticks = Array.from({ length: 5 }, (_, i) => min + ((max - min) / 4) * i);
  const labelIdx = [0, Math.floor((labels.length - 1) / 2), labels.length - 1];
  const fmtValue = (v: number): string => (Math.abs(v) >= 100 ? v.toFixed(0) : v.toFixed(1));
  const active = hover != null ? Math.max(0, Math.min(labels.length - 1, hover)) : null;
  const onMove = (event: React.PointerEvent<SVGSVGElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    if (!rect.width || labels.length < 2) return;
    const vx = ((event.clientX - rect.left) / rect.width) * W;
    const ratio = Math.max(0, Math.min(1, (vx - pad.l) / iw));
    setHover(Math.round(ratio * (labels.length - 1)));
  };
  const tipLeft = active != null ? Math.min(84, Math.max(16, (x(active) / W) * 100)) : 0;

  return (
    <div className="sd-chart-wrap">
      <svg
        className="sd-chart"
        viewBox={`0 0 ${W} ${height}`}
        role="img"
        aria-label="Sector history chart"
        onPointerMove={onMove}
        onPointerLeave={() => setHover(null)}
        onPointerDown={onMove}
      >
        <defs>
          {series.map((s, index) => (
            <linearGradient key={s.label} id={`${uid}-${index}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={s.color} stopOpacity="0.18" />
              <stop offset="62%" stopColor={s.color} stopOpacity="0.04" />
              <stop offset="100%" stopColor={s.color} stopOpacity="0" />
            </linearGradient>
          ))}
        </defs>
        {ticks.map((tick) => (
          <g key={tick}>
            <line className="sd-chart-grid" x1={pad.l} x2={W - pad.r} y1={y(tick)} y2={y(tick)} />
            <text x={pad.l - 8} y={y(tick) + 3} textAnchor="end" className="sd-chart-tick">
              {fmtValue(tick)}
            </text>
          </g>
        ))}
        {min < 0 && max > 0 && (
          <line className="sd-chart-zero" x1={pad.l} x2={W - pad.r} y1={y(0)} y2={y(0)} />
        )}
        {labelIdx.map((i) => (
          <text key={i} x={x(i)} y={height - 8} textAnchor={i === 0 ? 'start' : i === labels.length - 1 ? 'end' : 'middle'} className="sd-chart-tick">
            {dateLabel(labels[i])}
          </text>
        ))}
        {series.map((s, index) => {
          let started = false;
          let d = '';
          let lastIndex = -1;
          s.values.forEach((v, i) => {
            if (v == null) {
              started = false;
              return;
            }
            d += `${started ? 'L' : 'M'}${x(i).toFixed(1)},${y(v).toFixed(1)}`;
            started = true;
            lastIndex = i;
          });
          const bottom = (pad.t + ih).toFixed(1);
          return (
            <g key={s.label}>
              {fill && d && (
                <path
                  d={`${d} L${x(lastIndex).toFixed(1)},${bottom} L${x(Math.max(0, lastIndex - s.values.length + 1)).toFixed(1)},${bottom} Z`}
                  fill={`url(#${uid}-${index})`}
                />
              )}
              <path d={d} fill="none" stroke={s.color} strokeWidth="2.4" strokeLinejoin="round" strokeLinecap="round" />
              {lastIndex >= 0 && (
                <g>
                  <circle cx={x(lastIndex)} cy={y(s.values[lastIndex] as number)} r="7" fill={s.color} opacity="0.14" />
                  <circle cx={x(lastIndex)} cy={y(s.values[lastIndex] as number)} r="3.4" fill={s.color} stroke="var(--panel)" strokeWidth="2" />
                </g>
              )}
            </g>
          );
        })}
        {active != null && (
          <g>
            <line className="sd-chart-cross" x1={x(active)} x2={x(active)} y1={pad.t} y2={pad.t + ih} />
            {series.map((s) => {
              const v = s.values[active];
              if (v == null) return null;
              return (
                <g key={`dot-${s.label}`}>
                  <circle cx={x(active)} cy={y(v)} r="8" fill={s.color} opacity="0.14" />
                  <circle cx={x(active)} cy={y(v)} r="4" fill={s.color} stroke="var(--panel)" strokeWidth="2" />
                </g>
              );
            })}
          </g>
        )}
      </svg>
      {active != null && (
        <div className="sd-chart-tip" style={{ left: `${tipLeft}%` }}>
          <b>{dateLabel(labels[active])}</b>
          {series.map((s) => {
            const v = s.values[active];
            return (
              <span key={s.label}>
                <i style={{ background: s.color }} />
                {s.label}
                <strong>{v == null ? '—' : fmtValue(v)}</strong>
              </span>
            );
          })}
        </div>
      )}
    </div>
  );
}

function Kpi({ label, value, sub, tone }: { label: string; value: string; sub?: string; tone?: string }) {
  return (
    <div className="sd-kpi">
      <span>{label}</span>
      <b className={tone}>{value}</b>
      {sub && <small>{sub}</small>}
    </div>
  );
}

function MoverCard({
  title,
  note,
  rows,
  value,
}: {
  title: string;
  note: string;
  rows: MemberDetail[];
  value: (m: MemberDetail) => string;
}) {
  return (
    <section className="sd-movers-card">
      <header>
        <h3>{title}</h3>
        <span>{note}</span>
      </header>
      {rows.map((m, i) => (
        <StockLink key={m.symbol} symbol={m.symbol} className="sd-mover">
          <span className="sd-mover-rank">{i + 1}</span>
          <span className="sd-mover-sym">{m.symbol}</span>
          <span className={cls('sd-mover-val', (m.monthlyReturn ?? 0) >= 0 ? 'up' : 'down')}>{value(m)}</span>
        </StockLink>
      ))}
      {rows.length === 0 && <div className="sd-empty">No constituents.</div>}
    </section>
  );
}

function WhyPanel({ row, members }: { row: SectorRow; members: MemberDetail[] }) {
  const checks = [
    { pass: row.rsScore > 0, label: 'Relative strength above NIFTY', value: row.rsScore.toFixed(0) },
    { pass: row.momentumScore > 0, label: 'Momentum is positive', value: row.momentumScore.toFixed(0) },
    { pass: (row.monthlyReturn ?? 0) > 0, label: '1-month return is positive', value: pct(row.monthlyReturn) },
    { pass: (row.threeMonthReturn ?? 0) > 0, label: '3-month return is positive', value: pct(row.threeMonthReturn) },
    { pass: (row.avgRsi ?? 0) >= 55, label: 'Average constituent RSI above 55', value: row.avgRsi == null ? '—' : row.avgRsi.toFixed(0) },
    { pass: row.breadth200 >= 50, label: 'Half the basket above its 200-day EMA', value: `${row.breadth200}%` },
    { pass: row.positive1M >= 50, label: 'Half the basket positive over 1 month', value: `${row.positive1M}%` },
    { pass: (row.bestStock?.return ?? 0) > 0, label: 'Best stock is still working', value: row.bestStock ? `${row.bestStock.symbol} ${pct(row.bestStock.return)}` : '—' },
  ];
  const passed = checks.filter((c) => c.pass).length;
  return (
    <section className="panel sd-why">
      <header className="sec-section-head">
        <div>
          <h3>Why is this sector rated {regimeLabel(row.quadrant)}?</h3>
          <p>Eight checks computed from the basket's prices, returns and moving averages.</p>
        </div>
        <span className="sd-why-count">{passed}/{checks.length} passed</span>
      </header>
      <div className="sd-checks">
        {checks.map((c) => (
          <div key={c.label} className={cls('sd-check', c.pass ? 'pass' : 'fail')}>
            <span aria-hidden="true">{c.pass ? '✓' : '×'}</span>
            <div>
              <b>{c.label}</b>
              <small>{c.value}</small>
            </div>
          </div>
        ))}
      </div>
      <p className="sd-why-note">
        {members.length} equal-weight constituents. A Leading sector is strong and still rising; an
        Improving sector is weak but turning up.
      </p>
    </section>
  );
}

function Constituents({
  members,
  onOpen,
}: {
  members: MemberDetail[];
  onOpen: (symbol: string) => void;
}) {
  const [sort, setSort] = useState<'score' | 'monthly' | 'rs' | 'rsi' | 'marketCap'>('score');
  const sorted = useMemo(() => {
    const copy = [...members];
    const num = (v: number | null | undefined): number => (v == null ? -999 : v);
    if (sort === 'monthly') copy.sort((a, b) => num(b.monthlyReturn) - num(a.monthlyReturn));
    else if (sort === 'rs') copy.sort((a, b) => b.rsScore - a.rsScore);
    else if (sort === 'rsi') copy.sort((a, b) => num(b.rsi) - num(a.rsi));
    else if (sort === 'marketCap') copy.sort((a, b) => b.marketCap - a.marketCap);
    else copy.sort((a, b) => b.score - a.score);
    return copy;
  }, [members, sort]);

  return (
    <section className="panel sd-constituents">
      <header className="sec-section-head">
        <div>
          <h3>Sector constituents</h3>
          <p>Equal-weight basket constituents ranked by composite stock score.</p>
        </div>
        <div className="sd-sort">
          <label htmlFor="sd-sort">Sort</label>
          <select id="sd-sort" value={sort} onChange={(e) => setSort(e.target.value as typeof sort)}>
            <option value="score">Best score</option>
            <option value="monthly">1-month return</option>
            <option value="rs">Relative strength</option>
            <option value="rsi">RSI</option>
            <option value="marketCap">Market cap</option>
          </select>
        </div>
      </header>
      <div className="table-wrap">
        <table className="sd-table">
          <thead>
            <tr>
              <th>#</th>
              <th>Stock</th>
              <th className="num">Price</th>
              <th className="num">60d</th>
              <th className="num">1D</th>
              <th className="num">1W</th>
              <th className="num">1M</th>
              <th className="num">3M</th>
              <th className="num">1Y</th>
              <th className="num">Score</th>
              <th className="num">RS</th>
              <th className="num">Mom</th>
              <th className="num">RSI</th>
              <th className="num">ADX</th>
              <th className="num">52W</th>
              <th>EMA</th>
              <th>Trend</th>
            </tr>
          </thead>
          <tbody>
            {sorted.map((m, i) => (
              <tr
                key={m.symbol}
                onClick={() => onOpen(m.symbol)}
                tabIndex={0}
                role="button"
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    onOpen(m.symbol);
                  }
                }}
              >
                <td className="dim">{i + 1}</td>
                <td>
                  <div className="sd-stock-sym">{m.symbol}</div>
                  <div className="sd-stock-name" title={m.name}>{m.name}</div>
                </td>
                <td className="num mono">{fmt(m.price)}</td>
                <td className="num"><MiniSpark points={m.spark} up={(m.monthlyReturn ?? 0) >= 0} /></td>
                <td className={cls('num', (m.dayReturn ?? 0) >= 0 ? 'up' : 'down')}>{pct(m.dayReturn)}</td>
                <td className={cls('num', (m.weeklyReturn ?? 0) >= 0 ? 'up' : 'down')}>{pct(m.weeklyReturn)}</td>
                <td className={cls('num', (m.monthlyReturn ?? 0) >= 0 ? 'up' : 'down')}>{pct(m.monthlyReturn)}</td>
                <td className={cls('num', (m.threeMonthReturn ?? 0) >= 0 ? 'up' : 'down')}>{pct(m.threeMonthReturn)}</td>
                <td className={cls('num', (m.yearReturn ?? 0) >= 0 ? 'up' : 'down')}>{pct(m.yearReturn)}</td>
                <td className="num" title={m.scoreSource === 'tradingview' ? 'Technical score from the technical screen, blended with returns' : 'Model score from trend, RSI and returns'}>
                  <b>{m.score.toFixed(1)}</b>
                </td>
                <td className={cls('num', m.rsScore >= 0 ? 'up' : 'down')}>{m.rsScore.toFixed(0)}</td>
                <td className={cls('num', (m.momentumPct ?? 0) >= 0 ? 'up' : 'down')}>{pct(m.momentumPct)}</td>
                <td className="num">{m.rsi == null ? '—' : m.rsi.toFixed(0)}</td>
                <td className="num">{m.adx == null ? '—' : m.adx.toFixed(0)}</td>
                <td className={cls('num', (m.fromHigh ?? 0) >= 0 ? 'up' : 'down')}>{pct(m.fromHigh)}</td>
                <td>
                  <span className="sd-ema">
                    <i className={m.ema20 ? 'on' : ''}>20</i>
                    <i className={m.ema50 ? 'on' : ''}>50</i>
                    <i className={m.ema200 ? 'on' : ''}>200</i>
                  </span>
                </td>
                <td>
                  <span className={`sd-trend ${m.trend.toLowerCase().replace(/\s+/g, '-')}`}>{m.trend}</span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="sd-table-note">
        EMA badges are green when the price is above that average. “52W” is the distance from the 52-week
        high. ADX is shown only where the technical screen publishes it.
      </p>
    </section>
  );
}

export default function SectorDetail() {
  const { slug = '' } = useParams();
  const [searchParams, setSearchParams] = useSearchParams();
  const [data, setData] = useState<SectorAnalysis | null>(null);
  const [loading, setLoading] = useState(true);
  const chartParam = searchParams.get('chart');
  const chartMode: 'rotation' | 'rs' | 'momentum' | 'vs' =
    chartParam === 'rs' || chartParam === 'momentum' || chartParam === 'vs' ? chartParam : 'rotation';
  const setChartMode = (next: 'rotation' | 'rs' | 'momentum' | 'vs') => {
    if (next === chartMode) return;
    const params = new URLSearchParams(searchParams);
    if (next === 'rotation') params.delete('chart');
    else params.set('chart', next);
    setSearchParams(params, { replace: true });
  };

  useEffect(() => {
    let alive = true;
    void loadSectorAnalysis().then((d) => {
      if (!alive) return;
      setData(d);
      setLoading(false);
    });
    return () => {
      alive = false;
    };
  }, []);

  const row = data?.sectors.find((s) => s.slug === slug);
  const members = data?.memberDetails?.[slug] ?? [];
  const asOf = data
    ? new Date(`${data.asOf}T12:00:00+05:30`).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })
    : '';

  usePageMeta({
    title: row ? `${row.name} Sector Analysis — Stocks, RS & Momentum | TradeAlgo` : 'Sector Analysis | TradeAlgo',
    description: row
      ? `${row.name} sector analysis: ${members.length} constituents ranked by score, relative strength, momentum, RSI and trend, with the sector's rotation history and why-it-matters checks.`
      : 'Sector rotation analysis for Indian stocks.',
    path: `/sector/${slug}`,
  });

  const history = useMemo(() => {
    if (!data || !row) return { labels: [], rotation: [], rs: [], momentum: [] };
    const labels = data.history.dates;
    const snaps = labels.map((d) => data.history.snapshots[d]?.[row.slug]);
    return {
      labels,
      rotation: snaps.map((s) => s?.rot ?? null),
      rs: snaps.map((s) => s?.rs ?? null),
      momentum: snaps.map((s) => s?.mom ?? null),
    };
  }, [data, row]);

  if (loading) return <div className="empty sd-loading">Loading sector analysis…</div>;
  if (!data) return <div className="empty sd-loading">Sector analysis is not published yet.</div>;
  if (!row) {
    return (
      <div className="empty sd-loading">
        No sector called “{slug}”. <Link to="/sectors">Back to the sector desk</Link>
      </div>
    );
  }

  const gainers = [...members].sort((a, b) => (b.monthlyReturn ?? -999) - (a.monthlyReturn ?? -999)).slice(0, 3);
  const losers = [...members].sort((a, b) => (a.monthlyReturn ?? 999) - (b.monthlyReturn ?? 999)).slice(0, 3);
  const largest = [...members].sort((a, b) => b.marketCap - a.marketCap).slice(0, 3);
  const related = data.sectors
    .filter((s) => s.slug !== row.slug && s.quadrant === row.quadrant)
    .slice(0, 4);

  const chartSeries =
    chartMode === 'vs'
      ? [
          { label: 'Sector', values: data.series.sectors[row.slug] ?? [], color: 'var(--accent)' },
          { label: 'NIFTY 50', values: data.series.benchmark, color: 'var(--muted)' },
        ]
      : chartMode === 'rs'
        ? [{ label: 'Relative strength', values: history.rs, color: 'var(--accent)' }]
        : chartMode === 'momentum'
          ? [{ label: 'Momentum', values: history.momentum, color: 'var(--amber)' }]
          : [{ label: 'Rotation', values: history.rotation, color: 'var(--up)' }];
  const chartLabels = chartMode === 'vs' ? data.series.dates : history.labels;

  return (
    <div className="sd-page">
      <nav className="sd-crumb" aria-label="Breadcrumb">
        <Link to="/sectors">Sectors</Link>
        <span>/</span>
        <span>{cleanSectorName(row.name)}</span>
      </nav>

      <header className="sd-hero">
        <div>
          <div className="sd-hero-top">
            <span className="sd-regime-tag">{regimeLabel(row.quadrant)}</span>
            <span className="sd-asof">Close {asOf}</span>
          </div>
          <h1>{cleanSectorName(row.name)} sector analysis</h1>
          <p>
            {members.length} equal-weight constituents in the {regimeLabel(row.quadrant)} regime, with a rotation score of{' '}
            {row.rotationScore.toFixed(0)} and momentum score of {row.momentumScore.toFixed(0)}.
          </p>
          <div className="sd-hero-links">
            <Link to="/sectors" className="btn slim">All sectors</Link>
            <Link to="/sectors?view=chart" className="btn slim">Open rotation map</Link>
          </div>
        </div>
        <div className="sd-hero-score">
          <div>
            <span>Rotation</span>
            <b className={row.rotationScore >= 0 ? 'up' : 'down'}>{row.rotationScore.toFixed(0)}</b>
          </div>
          <div>
            <span>Momentum</span>
            <b className={row.momentumScore >= 0 ? 'up' : 'down'}>{row.momentumScore >= 0 ? '+' : ''}{row.momentumScore.toFixed(0)}</b>
          </div>
        </div>
      </header>

      <div className="sd-kpis">
        <Kpi label="Relative strength" value={row.rsScore.toFixed(0)} tone={row.rsScore >= 0 ? 'up' : 'down'} />
        <Kpi label="1 week" value={pct(row.weeklyReturn)} tone={(row.weeklyReturn ?? 0) >= 0 ? 'up' : 'down'} />
        <Kpi label="1 month" value={pct(row.monthlyReturn)} tone={(row.monthlyReturn ?? 0) >= 0 ? 'up' : 'down'} />
        <Kpi label="3 months" value={pct(row.threeMonthReturn)} tone={(row.threeMonthReturn ?? 0) >= 0 ? 'up' : 'down'} />
        <Kpi label="1 year" value={pct(row.yearReturn)} tone={(row.yearReturn ?? 0) >= 0 ? 'up' : 'down'} />
        <Kpi label="Avg RSI" value={row.avgRsi == null ? '—' : row.avgRsi.toFixed(0)} sub="constituents" />
        <Kpi label="Avg ADX" value={row.avgAdx == null ? '—' : row.avgAdx.toFixed(0)} sub="where published" />
        <Kpi label="Breadth" value={`${row.breadth200}%`} sub="above 200-day EMA" />
      </div>

      <div className="sd-movers">
        <MoverCard title="Top gainers" note="1-month return" rows={gainers} value={(m) => pct(m.monthlyReturn)} />
        <MoverCard title="Weakest names" note="1-month return" rows={losers} value={(m) => pct(m.monthlyReturn)} />
        <MoverCard title="Largest names" note="market cap" rows={largest} value={(m) => fmtCompact(m.marketCap)} />
      </div>

      <section className="panel sd-chart-panel">
        <header className="sec-section-head">
          <div>
            <h3>{chartMode === 'vs' ? 'Sector vs NIFTY' : `${chartMode === 'rs' ? 'Relative strength' : chartMode === 'momentum' ? 'Momentum' : 'Rotation'} history`}</h3>
            <p>
              {chartMode === 'vs'
                ? 'Both series are normalised to 100 at the start of the window. A rising line means the sector is beating the index.'
                : 'Scores over the stored 120-session window. Momentum leads price; rotation is the 0.6/0.4 blend.'}
            </p>
          </div>
          <div className="sd-chart-tabs" role="tablist" aria-label="Chart metric">
            {([
              ['rotation', 'Rotation'],
              ['rs', 'Relative strength'],
              ['momentum', 'Momentum'],
              ['vs', 'vs NIFTY'],
            ] as const).map(([id, label]) => (
              <button key={id} type="button" role="tab" aria-selected={chartMode === id} className={chartMode === id ? 'active' : ''} onClick={() => setChartMode(id)}>
                {label}
              </button>
            ))}
          </div>
        </header>
        <LineChart labels={chartLabels} series={chartSeries} fill={chartMode !== 'vs'} />
        <div className="sd-chart-legend">
          {chartSeries.map((s) => (
            <span key={s.label}><i style={{ background: s.color }} /> {s.label}</span>
          ))}
          <span className="hint">{chartLabels.length} sessions</span>
        </div>
      </section>

      <WhyPanel row={row} members={members} />

      <Constituents members={members} onOpen={(symbol) => openStock(symbol)} />

      <section className="panel sd-about">
        <header className="sec-section-head">
          <div>
            <h3>Methodology</h3>
            <p>Calculated from daily closing prices and the published technical screen.</p>
          </div>
        </header>
        <div className="sd-about-grid">
          <div>
            <b>Basket</b>
            <p>
              The {row.name} basket is an equal-weight index of {members.length} NSE names from our covered
              universe. It is rebalanced daily by equal weight, not by market cap, so one giant cannot hide a
              weak sector.
            </p>
          </div>
          <div>
            <b>Stock score</b>
            <p>
              45% technical score (technical screen where available, otherwise a trend/RSI model), 30% 1-month
              return percentile, 15% 3-month return percentile and 10% relative-strength percentile inside the
              basket.
            </p>
          </div>
          <div>
            <b>RS & momentum</b>
            <p>
              Stock RS is the blended excess return vs NIFTY over 1M/3M/6M/1Y, percentile-ranked inside the
              sector. Momentum is the stock's 1-month return; the sector momentum is the 21-session change in
              the sector's relative-strength blend.
            </p>
          </div>
          <div>
            <b>Data basis</b>
            <p>
              Sector baskets are equal-weight indices of covered NSE names, built from daily closing prices. Last
              close {asOf}. Educational research, not investment advice. Prices can be delayed or adjusted; verify
              before acting.
            </p>
          </div>
        </div>
        {related.length > 0 && (
          <div className="sd-related">
            <span>Other {regimeLabel(row.quadrant)} sectors</span>
            {related.map((s) => (
              <Link key={s.slug} to={`/sector/${s.slug}`}>{cleanSectorName(s.name)}</Link>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
