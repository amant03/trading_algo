import { useEffect, useMemo, useState, type PointerEvent as ReactPointerEvent } from 'react';
import type { StockAnalysis } from '../types';
import {
  cashflowForSymbol,
  findCashflowRow,
  loadCashflowArtifact,
  yearLabel,
  type CashflowArtifact,
  type CashflowStatement,
} from '../lib/cashflow';
import { useBasis } from '../lib/basisContext';

const BLUE = 'var(--accent)';
const AMBER = 'var(--amber)';
const TEAL = 'var(--accent2)';
const DIM = 'var(--muted)';

const ROW_PATTERNS = {
  cfo: [/^cash from operating activity/i, /operating.*cash/i],
  cfi: [/^cash from investing activity/i, /investing.*cash/i],
  cff: [/^cash from financing activity/i, /financing.*cash/i],
  net: [/^net cash flow/i],
  fcf: [/^free cash flow/i],
  conversion: [/cfo.*ebitda/i, /cfo.*operating profit/i],
};

function fmtCr(value: number | null | undefined): string {
  if (value == null || !Number.isFinite(value)) return '—';
  const abs = Math.abs(value);
  const sign = value < 0 ? '−' : '';
  if (abs >= 100000) return `${sign}${(abs / 100000).toFixed(2)}L Cr`;
  return `${sign}₹${Math.round(abs).toLocaleString('en-IN')} Cr`;
}

function axisCr(value: number): string {
  const abs = Math.abs(value);
  const sign = value < 0 ? '−' : '';
  if (abs >= 100000) return `${sign}${(abs / 100000).toFixed(1)}L`;
  if (abs >= 1000) return `${sign}${Math.round(abs / 1000)}k`;
  return `${sign}${Math.round(abs)}`;
}

function niceTicks(min: number, max: number, count = 4): number[] {
  if (min === max) {
    min -= 1;
    max += 1;
  }
  const span = (max - min) / Math.max(1, count - 1);
  const mag = 10 ** Math.floor(Math.log10(Math.max(span, 1e-9)));
  const norm = span / mag;
  const step = (norm <= 1 ? 1 : norm <= 2 ? 2 : norm <= 2.5 ? 2.5 : norm <= 5 ? 5 : 10) * mag;
  const lo = Math.floor(min / step) * step;
  const ticks: number[] = [];
  for (let value = lo; ticks.length < 12; value += step) {
    ticks.push(Number(value.toFixed(10)));
    if (value >= max) break;
  }
  return ticks;
}

function CashflowChart({ statement }: { statement: CashflowStatement }) {
  const [hover, setHover] = useState<number | null>(null);
  const cfo = findCashflowRow(statement, ROW_PATTERNS.cfo);
  const cfi = findCashflowRow(statement, ROW_PATTERNS.cfi);
  const cff = findCashflowRow(statement, ROW_PATTERNS.cff);
  const fcf = findCashflowRow(statement, ROW_PATTERNS.fcf);
  const total = statement.years.length;
  const start = Math.max(0, total - 6);
  const years = statement.years.slice(start);
  const data = years.map((year, index) => {
    const sourceIndex = start + index;
    return {
      year,
      label: yearLabel(year),
      cfo: cfo?.values[sourceIndex] ?? null,
      cfi: cfi?.values[sourceIndex] ?? null,
      cff: cff?.values[sourceIndex] ?? null,
      fcf: fcf?.values[sourceIndex] ?? null,
    };
  });
  const vals = data.flatMap((row) => [row.cfo, row.cfi, row.cff]).filter((value): value is number => value != null);
  if (!vals.length) return <div className="empty">No annual cash-flow series on file.</div>;

  const w = 460;
  const h = 220;
  const pad = { l: 40, r: 12, t: 16, b: 34 };
  const ticks = niceTicks(Math.min(0, ...vals), Math.max(0, ...vals), 4);
  const min = ticks[0];
  const max = ticks[ticks.length - 1];
  const innerW = w - pad.l - pad.r;
  const innerH = h - pad.t - pad.b;
  const slot = innerW / Math.max(data.length, 1);
  const barW = Math.max(3, Math.min(10, slot * 0.2));
  const y = (value: number) => pad.t + (1 - (value - min) / (max - min || 1)) * innerH;
  const base = y(0);
  const centers = data.map((_, index) => pad.l + slot * index + slot / 2);
  const onMove = (event: ReactPointerEvent<SVGSVGElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    const x = ((event.clientX - rect.left) / Math.max(rect.width, 1)) * w;
    let best = 0;
    let gap = Infinity;
    centers.forEach((center, index) => {
      const distance = Math.abs(center - x);
      if (distance < gap) {
        gap = distance;
        best = index;
      }
    });
    setHover(best);
  };
  const active = hover != null ? data[hover] : null;

  return (
    <div className="cf-chart-wrap">
      <div className="cf-legend">
        <span><i style={{ background: BLUE }} />Operating</span>
        <span><i style={{ background: AMBER }} />Investing</span>
        <span><i style={{ background: TEAL }} />Financing</span>
      </div>
      <svg
        viewBox={`0 0 ${w} ${h}`}
        className="ov-chart cf-chart"
        role="img"
        aria-label={`Cash flow from operations, investing and financing by year, ${data[0]?.label ?? ''} to ${data[data.length - 1]?.label ?? ''}`}
        onPointerMove={onMove}
        onPointerLeave={() => setHover(null)}
      >
        {ticks.map((tick) => (
          <g key={tick}>
            <line x1={pad.l} x2={w - pad.r} y1={y(tick)} y2={y(tick)} className="ov-grid" />
            <text x={pad.l - 5} y={y(tick) + 3} textAnchor="end" className="ov-tick">{axisCr(tick)}</text>
          </g>
        ))}
        <line x1={pad.l} x2={w - pad.r} y1={base} y2={base} className="ov-axis" />
        {data.map((row, index) => {
          const cx = centers[index];
          return (
            <g key={row.year} opacity={hover == null || hover === index ? 1 : 0.45}>
              {row.cfo != null && (
                <rect x={cx - barW * 1.5} y={Math.min(y(row.cfo), base)} width={barW} height={Math.max(1, Math.abs(base - y(row.cfo)))} fill={BLUE} rx="1.5" />
              )}
              {row.cfi != null && (
                <rect x={cx - barW * 0.5} y={Math.min(y(row.cfi), base)} width={barW} height={Math.max(1, Math.abs(base - y(row.cfi)))} fill={AMBER} rx="1.5" />
              )}
              {row.cff != null && (
                <rect x={cx + barW * 0.5} y={Math.min(y(row.cff), base)} width={barW} height={Math.max(1, Math.abs(base - y(row.cff)))} fill={TEAL} rx="1.5" />
              )}
            </g>
          );
        })}
        {hover != null && (
          <line x1={centers[hover]} x2={centers[hover]} y1={pad.t} y2={h - pad.b} stroke={DIM} strokeWidth="1" strokeDasharray="3 3" />
        )}
        {data.map((row, index) => (
          <text key={row.year} x={centers[index]} y={h - 8} textAnchor="middle" className="ov-tick ov-tick-x">{row.label}</text>
        ))}
      </svg>
      {active && (
        <div className="ov-tip cf-tip" style={{ left: `${Math.min(84, Math.max(16, (centers[hover ?? 0] / w) * 100))}%` }}>
          <div className="ov-tip-title">{active.label}</div>
          <div className="ov-tip-row"><i style={{ background: BLUE }} /><span>Operating</span><b>{fmtCr(active.cfo)}</b></div>
          <div className="ov-tip-row"><i style={{ background: AMBER }} /><span>Investing</span><b>{fmtCr(active.cfi)}</b></div>
          <div className="ov-tip-row"><i style={{ background: TEAL }} /><span>Financing</span><b>{fmtCr(active.cff)}</b></div>
          <div className="ov-tip-row"><i style={{ background: DIM }} /><span>Free cash flow</span><b>{fmtCr(active.fcf)}</b></div>
        </div>
      )}
    </div>
  );
}

function tableRows(statement: CashflowStatement) {
  const wanted = [
    { key: 'cfo', label: 'Cash from operating activity', patterns: ROW_PATTERNS.cfo },
    { key: 'cfi', label: 'Cash from investing activity', patterns: ROW_PATTERNS.cfi },
    { key: 'cff', label: 'Cash from financing activity', patterns: ROW_PATTERNS.cff },
    { key: 'net', label: 'Net cash flow', patterns: ROW_PATTERNS.net },
    { key: 'fcf', label: 'Free cash flow', patterns: ROW_PATTERNS.fcf },
    { key: 'conversion', label: 'CFO / operating profit', patterns: ROW_PATTERNS.conversion },
  ];
  const rows = wanted
    .map((item) => ({ ...item, row: findCashflowRow(statement, item.patterns) }))
    .filter((item): item is typeof item & { row: NonNullable<typeof item.row> } => Boolean(item.row));
  return rows.length ? rows : statement.rows.slice(0, 6).map((row) => ({ key: row.key, label: row.label, row, patterns: [] }));
}

export default function CashFlowPanel({
  symbol,
  analysis,
}: {
  symbol: string;
  analysis?: StockAnalysis | null;
}) {
  const basis = useBasis();
  const basisView = basis.resolution.available.length > 0 ? basis.view : (analysis?.financials?.defaultView ?? 'consolidated');
  const [artifact, setArtifact] = useState<CashflowArtifact | null>(null);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    let live = true;
    setLoaded(false);
    loadCashflowArtifact()
      .then((result) => {
        if (!live) return;
        setArtifact(result);
      })
      .catch(() => {
        if (live) setArtifact(null);
      })
      .finally(() => {
        if (live) setLoaded(true);
      });
    return () => {
      live = false;
    };
  }, []);

  const statement = useMemo(
    () => cashflowForSymbol(artifact, analysis, symbol, basisView),
    [artifact, analysis, symbol, basisView],
  );

  const latestIndex = statement ? statement.years.length - 1 : -1;
  const rows = statement ? tableRows(statement) : [];
  const valueOf = (key: string): number | null => {
    if (!statement || latestIndex < 0) return null;
    const row = rows.find((item) => item.key === key)?.row;
    return row?.values[latestIndex] ?? null;
  };
  const isPctRow = (unit?: string, key?: string) =>
    unit === 'pct' || /cfo.*ebitda/i.test(key ?? '');

  const metricTiles = [
    { key: 'cfo', label: 'Operating cash flow' },
    { key: 'fcf', label: 'Free cash flow' },
    { key: 'net', label: 'Net cash flow' },
  ];

  const visibleYears = statement ? Math.min(6, statement.years.length) : 0;
  const yearStart = statement ? statement.years.length - visibleYears : 0;

  return (
    <section className="panel cf-panel" id="overview-cash-flow" aria-label="Cash flow">
      <div className="panel-title">
        <div>
          <h3>Cash flow</h3>
          <span className="hint">
            {statement?.asOf ? `latest reported year · ${yearLabel(statement.asOf)} · Rs. Cr` : 'Screener.in annual statements'}
          </span>
        </div>
        {statement?.fetchedAt && (
          <span className="hint">
            updated {new Date(statement.fetchedAt).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })}
          </span>
        )}
      </div>

      {statement ? (
        <>
          <div className="cf-kpis">
            {metricTiles.map((tile) => {
              const value = valueOf(tile.key);
              return (
                <div key={tile.key} className="cf-kpi">
                  <span>{tile.label}</span>
                  <b className={value == null ? '' : value >= 0 ? 'up' : 'down'}>{fmtCr(value)}</b>
                </div>
              );
            })}
            <div className="cf-kpi">
              <span>Cash conversion</span>
              <b>{valueOf('conversion') != null ? `${valueOf('conversion')!.toFixed(0)}%` : '—'}</b>
            </div>
          </div>

          <div className="cf-body">
            <div className="cf-chart-col">
              <CashflowChart statement={statement} />
              <p className="cf-source">
                Source: <a href="https://www.screener.in/" target="_blank" rel="noopener noreferrer">Screener.in</a> annual cash-flow statements · refreshed every 2–3 days.
              </p>
            </div>
            <div className="cf-table-wrap">
              <table className="cf-table">
                <thead>
                  <tr>
                    <th>Rs. Cr</th>
                    {statement.years.slice(yearStart).map((year) => (
                      <th key={year} className="num">{yearLabel(year)}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {rows.map((item) => (
                    <tr key={item.key}>
                      <td>{item.label}</td>
                      {statement.years.slice(yearStart).map((year, index) => {
                        const value = item.row.values[yearStart + index] ?? null;
                        const pctRow = isPctRow(item.row.unit, item.row.label);
                        return (
                          <td key={year} className={`num mono ${value != null && !pctRow && value < 0 ? 'down' : ''}`}>
                            {value == null ? '—' : pctRow ? `${value.toFixed(0)}%` : Math.round(value).toLocaleString('en-IN')}
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      ) : (
        <div className="empty">
          {loaded
            ? 'Cash-flow statements are fetched from Screener.in for every covered stock; this name has no filing yet and will be picked up on the next 2–3 day refresh.'
            : 'Loading cash-flow statements…'}
        </div>
      )}
    </section>
  );
}
