import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  loadSectorAnalysis,
  QUADRANTS,
  arrowFor,
  type Quadrant,
  type SectorAnalysis,
  type SectorRow,
} from '../lib/sectorAnalysis';
import { cls, fmt, fmtPct } from '../format';
import './sectors.css';

const pct = (n: number | null | undefined): string =>
  n == null ? '—' : `${n >= 0 ? '+' : ''}${n.toFixed(1)}%`;

function Sparkline({ points, up }: { points: number[]; up: boolean }) {
  if (points.length < 3) return null;
  const W = 120;
  const H = 30;
  const min = Math.min(...points);
  const max = Math.max(...points);
  const span = max - min || 1;
  const d = points
    .map((v, i) => {
      const x = (i / (points.length - 1)) * W;
      const y = H - 2 - ((v - min) / span) * (H - 4);
      return `${i === 0 ? 'M' : 'L'}${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');
  return (
    <svg className="sec-spark" viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Sector index, last 60 sessions">
      <path d={d} fill="none" stroke={up ? 'var(--up)' : 'var(--down)'} strokeWidth="1.8" strokeLinejoin="round" strokeLinecap="round" />
    </svg>
  );
}

function SummaryCard({
  label,
  value,
  sub,
  tone,
}: {
  label: string;
  value: React.ReactNode;
  sub: string;
  tone?: string;
}) {
  return (
    <article className="sec-stat">
      <div className="sec-stat-label">{label}</div>
      <div className={cls('sec-stat-value', tone)}>{value}</div>
      <div className="sec-stat-sub">{sub}</div>
    </article>
  );
}

function QuadrantBoard({
  data,
  selected,
  onSelect,
}: {
  data: SectorAnalysis;
  selected: string | null;
  onSelect: (slug: string) => void;
}) {
  return (
    <div className="sec-board">
      {QUADRANTS.map((q) => {
        const rows = data.sectors
          .filter((s) => s.quadrant === q.id)
          .sort((a, b) => b.rotationScore - a.rotationScore);
        return (
          <section key={q.id} className={`sec-col ${q.tone}`}>
            <header className="sec-col-head">
              <span className="sec-col-icon" aria-hidden="true">
                {q.id === 'leading' ? '↗' : q.id === 'improving' ? '↗' : q.id === 'weakening' ? '↘' : '↘'}
              </span>
              <div>
                <h3>{q.label}</h3>
                <p>{q.note}</p>
              </div>
              <span className="sec-col-count">{rows.length}</span>
            </header>
            <div className="sec-col-rows">
              {rows.map((s) => (
                <button
                  key={s.slug}
                  type="button"
                  className={cls('sec-row', selected === s.slug && 'is-selected')}
                  onClick={() => onSelect(s.slug)}
                >
                  <span className="sec-row-name">
                    {s.name} <em aria-hidden="true">{arrowFor(s.quadrant, s.momentumScore)}</em>
                  </span>
                  <span className="sec-row-meta">
                    <span>Score <b>{Math.round(s.rotationScore)}</b></span>
                    <span>Mom <b>{s.momentumScore >= 0 ? '+' : ''}{Math.round(s.momentumScore)}</b></span>
                    {s.topStock && (
                      <span className="sec-row-top">
                        {s.topStock.symbol}
                        <b className={s.topStock.return != null && s.topStock.return >= 0 ? 'up' : 'down'}>
                          {pct(s.topStock.return)}
                        </b>
                      </span>
                    )}
                  </span>
                </button>
              ))}
              {rows.length === 0 && <div className="sec-empty">No sectors in this quadrant.</div>}
            </div>
          </section>
        );
      })}
    </div>
  );
}

function RrgChart({ data }: { data: SectorAnalysis }) {
  const W = 980;
  const H = 520;
  const pad = { l: 48, r: 22, t: 22, b: 42 };
  const iw = W - pad.l - pad.r;
  const ih = H - pad.t - pad.b;
  const x = (v: number) => pad.l + ((Math.max(-100, Math.min(100, v)) + 100) / 200) * iw;
  const y = (v: number) => pad.t + ih - ((Math.max(-100, Math.min(100, v)) + 100) / 200) * ih;
  const color: Record<Quadrant, string> = {
    leading: 'var(--up)',
    improving: 'var(--accent)',
    weakening: '#d97706',
    lagging: 'var(--down)',
  };
  // Greedy label placement: draw the strongest names first, skip a label if
  // its box would collide with one already placed. The dot and tooltip stay.
  const placed: { x1: number; x2: number; y1: number; y2: number }[] = [];
  const labelSet = new Set<string>();
  for (const s of [...data.sectors].sort((a, b) => b.rotationScore - a.rotationScore)) {
    const lx = x(s.rsScore) + 8;
    const ly = y(s.momentumScore) - 5;
    const w = s.name.length * 5.1 + 6;
    const box = { x1: lx, x2: lx + w, y1: ly, y2: ly + 11 };
    if (box.x2 > W - pad.r || box.y1 < pad.t - 4 || box.y2 > H - pad.b + 4) continue;
    if (placed.some((p) => box.x1 < p.x2 && box.x2 > p.x1 && box.y1 < p.y2 && box.y2 > p.y1)) continue;
    placed.push(box);
    labelSet.add(s.slug);
  }
  const trailDates = data.history.dates.slice(-8);

  return (
    <div className="sec-rrg-wrap">
      <svg className="sec-rrg" viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Relative rotation graph of sectors">
        <rect x={x(0)} y={pad.t} width={iw / 2} height={ih / 2} fill="rgba(15,157,110,0.07)" />
        <rect x={pad.l} y={pad.t} width={iw / 2} height={ih / 2} fill="rgba(37,99,235,0.06)" />
        <rect x={x(0)} y={y(0)} width={iw / 2} height={ih / 2} fill="rgba(217,119,6,0.07)" />
        <rect x={pad.l} y={y(0)} width={iw / 2} height={ih / 2} fill="rgba(217,45,63,0.06)" />
        {[-100, -50, 0, 50, 100].map((t) => (
          <g key={`x${t}`}>
            <line x1={x(t)} x2={x(t)} y1={pad.t} y2={pad.t + ih} stroke="var(--line)" strokeWidth={t === 0 ? 1.4 : 0.6} />
            <text x={x(t)} y={H - 16} textAnchor="middle" className="sec-rrg-tick">{t}</text>
          </g>
        ))}
        {[-100, -50, 0, 50, 100].map((t) => (
          <g key={`y${t}`}>
            <line x1={pad.l} x2={pad.l + iw} y1={y(t)} y2={y(t)} stroke="var(--line)" strokeWidth={t === 0 ? 1.4 : 0.6} />
            <text x={pad.l - 9} y={y(t) + 3} textAnchor="end" className="sec-rrg-tick">{t}</text>
          </g>
        ))}
        <text x={pad.l + iw - 6} y={pad.t + 16} textAnchor="end" className="sec-rrg-axis">Relative strength →</text>
        <text x={pad.l + 8} y={pad.t + 16} className="sec-rrg-axis">← Lagging</text>
        <text x={pad.l + 8} y={pad.t + ih - 8} className="sec-rrg-axis">Improving ↑</text>
        <text x={pad.l + iw - 6} y={pad.t + ih - 8} textAnchor="end" className="sec-rrg-axis">Weakening ↓</text>

        {data.sectors.map((s) => {
          const pts = trailDates
            .map((d) => data.history.snapshots[d]?.[s.slug])
            .filter(Boolean) as { rs: number; mom: number }[];
          if (pts.length < 2) return null;
          const path = pts.map((p, i) => `${i === 0 ? 'M' : 'L'}${x(p.rs).toFixed(1)},${y(p.mom).toFixed(1)}`).join(' ');
          return <path key={`t-${s.slug}`} d={path} fill="none" stroke={color[s.quadrant]} strokeWidth="1" opacity="0.22" />;
        })}

        {data.sectors.map((s) => (
          <g key={s.slug}>
            <circle cx={x(s.rsScore)} cy={y(s.momentumScore)} r={s.rotationScore > 40 ? 6 : 4.5} fill={color[s.quadrant]} opacity="0.92">
              <title>{`${s.name} · RS ${s.rsScore.toFixed(0)} · momentum ${s.momentumScore.toFixed(0)} · score ${s.rotationScore.toFixed(0)}`}</title>
            </circle>
            {labelSet.has(s.slug) && (
              <text
                x={x(s.rsScore) + 8}
                y={y(s.momentumScore) + 3.5}
                className="sec-rrg-label"
                fill={color[s.quadrant]}
              >
                {s.name}
              </text>
            )}
          </g>
        ))}
      </svg>
      <div className="sec-rrg-legend">
        {QUADRANTS.map((q) => (
          <span key={q.id}><i style={{ background: color[q.id] }} /> {q.short}</span>
        ))}
        <span className="hint">8-session tail · x = relative strength · y = momentum</span>
      </div>
    </div>
  );
}

function SectorDetail({ data, row }: { data: SectorAnalysis; row: SectorRow }) {
  const members = data.members[row.slug] ?? [];
  const up = (row.monthlyReturn ?? 0) >= 0;
  return (
    <section className="panel sec-detail">
      <div className="sec-detail-head">
        <div>
          <span className="section-kicker">Sector detail</span>
          <h3>
            {row.name} <span className={`sec-pill ${row.quadrant}`}>{row.quadrant}</span>
          </h3>
          <p className="muted">
            {row.members} names in the equal-weight basket · {row.breadth}% above their 50-day average.
          </p>
        </div>
        <div className="sec-detail-spark">
          <Sparkline points={row.spark} up={up} />
          <span className={up ? 'up' : 'down'}>{pct(row.monthlyReturn)} <small>1M</small></span>
        </div>
      </div>
      <div className="sec-detail-grid">
        <div><span>Rotation</span><b>{row.rotationScore.toFixed(1)}</b></div>
        <div><span>Relative strength</span><b>{row.rsScore.toFixed(1)}</b></div>
        <div><span>Momentum</span><b>{row.momentumScore.toFixed(1)}</b></div>
        <div><span>1W</span><b className={cls((row.weeklyReturn ?? 0) >= 0 ? 'up' : 'down')}>{pct(row.weeklyReturn)}</b></div>
        <div><span>1M</span><b className={cls((row.monthlyReturn ?? 0) >= 0 ? 'up' : 'down')}>{pct(row.monthlyReturn)}</b></div>
        <div><span>3M</span><b className={cls((row.threeMonthReturn ?? 0) >= 0 ? 'up' : 'down')}>{pct(row.threeMonthReturn)}</b></div>
        <div><span>1Y</span><b className={cls((row.yearReturn ?? 0) >= 0 ? 'up' : 'down')}>{pct(row.yearReturn)}</b></div>
        <div><span>RSI (14)</span><b>{row.rsi == null ? '—' : row.rsi.toFixed(0)}</b></div>
      </div>
      <div className="sec-members">
        {members.map((m) => (
          <Link key={m.symbol} to={`/stock/${m.symbol}`} className="sec-member">
            <span>{m.symbol}</span>
            <small>{m.name.replace(/\s+(Ltd|Limited|Ltd\.)$/i, '')}</small>
          </Link>
        ))}
      </div>
    </section>
  );
}

function EdgePanel({ data }: { data: SectorAnalysis }) {
  const edge = data.edge;
  const order: Quadrant[] = ['leading', 'improving', 'weakening', 'lagging'];
  return (
    <section className="panel sec-edge">
      <header className="sec-section-head">
        <div>
          <span className="section-kicker">Evidence</span>
          <h3>Does the rotation signal actually pay?</h3>
          <p>
            Every sector-date in the stored history is graded on the next {edge.horizon} sessions. A
            five-session-rebalanced book that holds only leading and improving sectors is compared with
            NIFTY 50. This is the test the Bot Brain uses before trusting a sector gate.
          </p>
        </div>
        <div className="sec-edge-verdict">
          <span className={edge.overlay.excess >= 0 ? 'up' : 'down'}>
            {edge.overlay.excess >= 0 ? '+' : ''}{edge.overlay.excess.toFixed(1)}%
          </span>
          <small>overlay vs NIFTY</small>
        </div>
      </header>
      <div className="sec-edge-grid">
        <div className="sec-edge-table">
          <table>
            <thead>
              <tr>
                <th>Quadrant</th>
                <th>Avg {edge.horizon}d</th>
                <th>Hit rate</th>
                <th>Vs NIFTY</th>
                <th>Samples</th>
              </tr>
            </thead>
            <tbody>
              {order.map((q) => {
                const r = edge.byQuadrant.find((x) => x.quadrant === q);
                if (!r) return null;
                return (
                  <tr key={q}>
                    <td><span className={`sec-qdot ${q}`} /> {q}</td>
                    <td className={cls(r.avgForwardReturn >= 0 ? 'up' : 'down')}>{pct(r.avgForwardReturn)}</td>
                    <td>{r.hitRate.toFixed(0)}%</td>
                    <td className={cls(r.avgExcess >= 0 ? 'up' : 'down')}>{pct(r.avgExcess)}</td>
                    <td className="dim">{r.samples}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {(() => {
            const lead = data.edge.transitions?.find((t) => t.quadrant === 'leading');
            const imp = data.edge.transitions?.find((t) => t.quadrant === 'improving');
            if (!lead || !imp) return null;
            return (
              <p className="sec-edge-note">
                Leading baskets were positive {lead.positiveForward.toFixed(0)}% of the time and stayed
                leading {lead.becameLeading.toFixed(0)}% of the time. Improving baskets became leading
                only {imp.becameLeading.toFixed(0)}% of the time — treat that quadrant as a watchlist,
                not a buy list.
              </p>
            );
          })()}
        </div>
        <div className="sec-edge-side">
          <div className="sec-edge-metric">
            <span>Overlay return</span>
            <b className={cls(edge.overlay.totalReturn >= 0 ? 'up' : 'down')}>{pct(edge.overlay.totalReturn)}</b>
            <small>vs NIFTY {pct(edge.overlay.benchmarkReturn)} over {edge.overlay.days} sessions</small>
          </div>
          <div className="sec-edge-metric">
            <span>Blocks won</span>
            <b>{edge.overlay.winRate.toFixed(0)}%</b>
            <small>{edge.overlay.blocks} rebalance blocks · holds {edge.overlay.avgSectorsHeld} sectors on average</small>
          </div>
          <div className="sec-edge-metric">
            <span>Max drawdown</span>
            <b className="down">{pct(edge.overlay.maxDrawdown)}</b>
            <small>NIFTY {pct(edge.overlay.benchmarkMaxDrawdown)}</small>
          </div>
        </div>
      </div>
      {data.edge.brain.trades > 0 && (
        <div className="sec-brain">
          <div>
            <span className="section-kicker">Bot Brain ledger</span>
            <h4>What the paper book already says</h4>
            <p>{data.edge.brain.verdict}</p>
          </div>
          <div className="sec-brain-grid">
            {data.edge.brain.byQuadrant.map((b) => (
              <div key={b.quadrant}>
                <span>{b.quadrant}</span>
                <b className={b.avgRet >= 0 ? 'up' : 'down'}>{pct(b.avgRet)}</b>
                <small>{b.winRate.toFixed(0)}% win · {b.trades} trips</small>
              </div>
            ))}
            {data.edge.brain.uplift && (
              <div>
                <span>gate uplift</span>
                <b className={data.edge.brain.uplift.net >= 0 ? 'up' : 'down'}>
                  {data.edge.brain.uplift.net >= 0 ? '+' : ''}₹{Math.round(data.edge.brain.uplift.net).toLocaleString('en-IN')}
                </b>
                <small>
                  {data.edge.brain.uplift.winRatePts >= 0 ? '+' : ''}{data.edge.brain.uplift.winRatePts.toFixed(0)} pts win rate ·{' '}
                  {data.edge.brain.uplift.losingTradesRemoved} cold losses skipped
                </small>
              </div>
            )}
          </div>
        </div>
      )}
    </section>
  );
}

function Leaderboard({
  data,
  onSelect,
}: {
  data: SectorAnalysis;
  onSelect: (slug: string) => void;
}) {
  const [sort, setSort] = useState<'rotation' | 'monthly' | 'weekly'>('rotation');
  const [query, setQuery] = useState('');
  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    return [...data.sectors]
      .filter((s) => !q || s.name.toLowerCase().includes(q) || s.topStock?.symbol.toLowerCase().includes(q))
      .sort((a, b) => {
        if (sort === 'rotation') return b.rotationScore - a.rotationScore;
        if (sort === 'weekly') return (b.weeklyReturn ?? -999) - (a.weeklyReturn ?? -999);
        return (b.monthlyReturn ?? -999) - (a.monthlyReturn ?? -999);
      });
  }, [data.sectors, sort, query]);

  return (
    <section className="panel sec-leaderboard">
      <header className="sec-section-head">
        <div>
          <span className="section-kicker">Sector leaderboard</span>
          <h3>Every basket, ranked</h3>
          <p>Click a row for the basket detail. Returns are the equal-weight sector index.</p>
        </div>
        <div className="sec-lb-controls">
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filter sectors…"
            aria-label="Filter sectors"
          />
          <div className="sec-sort">
            {(['rotation', 'monthly', 'weekly'] as const).map((k) => (
              <button key={k} type="button" className={sort === k ? 'active' : ''} onClick={() => setSort(k)}>
                {k === 'rotation' ? 'Score' : k === 'monthly' ? '1M' : '1W'}
              </button>
            ))}
          </div>
        </div>
      </header>
      <div className="table-wrap">
        <table className="sec-table">
          <thead>
            <tr>
              <th>#</th>
              <th>Sector</th>
              <th className="num">Score</th>
              <th className="num">RS</th>
              <th className="num">Mom</th>
              <th className="num">1W</th>
              <th className="num">1M</th>
              <th className="num">3M</th>
              <th className="num">1Y</th>
              <th className="num">RSI</th>
              <th className="num">Breadth</th>
              <th>Top stock</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((s, i) => (
              <tr key={s.slug} onClick={() => onSelect(s.slug)} tabIndex={0} role="button"
                onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onSelect(s.slug); } }}>
                <td className="dim">{i + 1}</td>
                <td>
                  <span className={`sec-qdot ${s.quadrant}`} /> <b>{s.name}</b>
                  <span className="sec-quad-label">{s.quadrant}</span>
                </td>
                <td className={cls('num', s.rotationScore >= 0 ? 'up' : 'down')}>{s.rotationScore.toFixed(0)}</td>
                <td className="num">{s.rsScore.toFixed(0)}</td>
                <td className={cls('num', s.momentumScore >= 0 ? 'up' : 'down')}>{s.momentumScore.toFixed(0)}</td>
                <td className={cls('num', (s.weeklyReturn ?? 0) >= 0 ? 'up' : 'down')}>{pct(s.weeklyReturn)}</td>
                <td className={cls('num', (s.monthlyReturn ?? 0) >= 0 ? 'up' : 'down')}>{pct(s.monthlyReturn)}</td>
                <td className={cls('num', (s.threeMonthReturn ?? 0) >= 0 ? 'up' : 'down')}>{pct(s.threeMonthReturn)}</td>
                <td className={cls('num', (s.yearReturn ?? 0) >= 0 ? 'up' : 'down')}>{pct(s.yearReturn)}</td>
                <td className="num">{s.rsi == null ? '—' : s.rsi.toFixed(0)}</td>
                <td className="num">{s.breadth}%</td>
                <td className="mono">{s.topStock?.symbol ?? '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

export default function Sectors() {
  const [data, setData] = useState<SectorAnalysis | null>(null);
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    void loadSectorAnalysis().then((d) => {
      if (!alive) return;
      setData(d);
      setLoading(false);
      if (d?.sectors[0]) setSelected(d.sectors[0].slug);
    });
    return () => {
      alive = false;
    };
  }, []);

  if (loading) return <div className="empty sec-loading">Loading sector rotation…</div>;
  if (!data) {
    return (
      <div className="empty sec-loading">
        Sector analysis is not published yet. Run <code>npx tsx scripts/ci/sector-analysis.ts</code>.
      </div>
    );
  }

  const row = data.sectors.find((s) => s.slug === selected) ?? data.sectors[0];
  const counts = data.header.quadrants;
  const asOf = new Date(`${data.asOf}T12:00:00+05:30`).toLocaleDateString('en-IN', {
    day: '2-digit', month: 'short', year: 'numeric',
  });

  return (
    <div className="sec-page">
      <header className="sec-hero">
        <div>
          <span className="section-kicker">Market · Sector rotation</span>
          <h1>See where the market is moving</h1>
          <p>
            Capital moves in cycles. Relative strength tells you what is strong; momentum tells you
            whether it is still getting stronger. Put the two together and you can see a sector turn
            before the headline does.
          </p>
        </div>
        <div className="sec-hero-side">
          <div className="sec-bench">
            <span>{data.benchmark.name}</span>
            <b className="mono">{fmt(data.benchmark.price)}</b>
            <small className={data.benchmark.changePct >= 0 ? 'up' : 'down'}>{fmtPct(data.benchmark.changePct)}</small>
          </div>
          <div className="sec-asof">Close {asOf} · {data.header.sectors} baskets</div>
        </div>
      </header>

      <div className="sec-stats">
        <SummaryCard label="Leading" value={counts.leading} sub="strong and rising" tone="up" />
        <SummaryCard label="Improving" value={counts.improving} sub="weak but gaining" tone="info" />
        <SummaryCard label="Weakening" value={counts.weakening} sub="strong but fading" tone="warn" />
        <SummaryCard label="Lagging" value={counts.lagging} sub="weak and falling" tone="down" />
        <SummaryCard label="Market breadth" value={`${data.header.marketBreadth}%`} sub="above the 50-day average" />
      </div>

      <section className="sec-section">
        <div className="sec-section-head sec-board-head">
          <div>
            <span className="section-kicker">Sector rotation quadrants</span>
            <h2>Four states, one cycle</h2>
            <p>Score = 0.6 × relative strength + 0.4 × momentum. Ranked inside each quadrant by score.</p>
          </div>
          <span className="hint">Top stock = best 1-month return in the basket</span>
        </div>
        <QuadrantBoard data={data} selected={row.slug} onSelect={setSelected} />
      </section>

      {row && <SectorDetail data={data} row={row} />}

      <section className="panel sec-rrg-panel">
        <header className="sec-section-head">
          <div>
            <span className="section-kicker">Relative rotation graph</span>
            <h3>The picture behind the table</h3>
            <p>
              Sectors travel clockwise: improving → leading → weakening → lagging → improving. A long
              tail moving up and to the right is the early part of a trend.
            </p>
          </div>
          <span className="hint">Trail: last 8 stored sessions</span>
        </header>
        <RrgChart data={data} />
      </section>

      <EdgePanel data={data} />

      <Leaderboard data={data} onSelect={setSelected} />

      <section className="panel sec-method">
        <header className="sec-section-head">
          <div>
            <span className="section-kicker">Method</span>
            <h3>How the score is built</h3>
            <p>No black box: every number on this page is reproducible from daily closes.</p>
          </div>
        </header>
        <div className="sec-method-grid">
          <div><b>Baskets</b><p>Equal-weight baskets built from our covered NSE universe, using the industry classification already stored for each stock. One stock belongs to one basket; the eight largest names make the index.</p></div>
          <div><b>Relative strength</b><p>{data.method.rs}</p></div>
          <div><b>Momentum</b><p>{data.method.momentum}</p></div>
          <div><b>Quadrants</b><p>{data.method.rotation}</p></div>
        </div>
        <p className="sec-source">
          Generated {new Date(data.generatedAt).toLocaleString('en-IN')}. Educational research, not investment advice.
        </p>
      </section>
    </div>
  );
}
