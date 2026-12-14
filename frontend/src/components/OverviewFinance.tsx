import type { StockAnalysis } from '../types';
import { overviewModel, type FlowStep, type YearBar } from '../lib/overviewModel';

const BLUE = 'var(--accent)';
const GREEN = 'var(--up)';
const ACCENT = 'var(--accent)';
const RED = 'var(--down)';
const INK = 'var(--text)';
const DIM = 'var(--muted)';

function crLabel(cr: number | null): string {
  if (cr == null || !Number.isFinite(cr)) return 'â€”';
  if (Math.abs(cr) >= 100000) return `${(cr / 100000).toFixed(2)}L Cr`;
  return `${Math.round(cr).toLocaleString('en-IN')} Cr`;
}

function xLabel(v: number | null, digits = 1): string {
  if (v == null || !Number.isFinite(v)) return 'â€”';
  return `${v.toFixed(digits)}Ã—`;
}

function pct(v: number | null): string {
  if (v == null || !Number.isFinite(v)) return 'â€”';
  return `${v.toFixed(Math.abs(v) >= 100 ? 0 : 1)}%`;
}

function Ring({ parts, center }: { parts: { name: string; value: number; color: string }[]; center: string }) {
  const total = parts.reduce((s, p) => s + Math.max(p.value, 0), 0);
  const r = 42;
  const c = 2 * Math.PI * r;
  const arcs: { color: string; dash: string; offset: number }[] = [];
  let cursor = 0;
  if (total > 0) {
    for (const p of parts) {
      const len = (Math.max(p.value, 0) / total) * c;
      if (len <= 0) continue;
      arcs.push({ color: p.color, dash: `${len} ${c - len}`, offset: -cursor });
      cursor += len;
    }
  }
  return (
    <div className="ov-ring">
      <svg viewBox="0 0 120 120" width="128" height="128" aria-hidden="true">
        <circle cx="60" cy="60" r={r} fill="none" stroke="rgba(148,163,184,0.16)" strokeWidth="12" />
        {arcs.map((a, i) => (
          <circle
            key={i}
            cx="60"
            cy="60"
            r={r}
            fill="none"
            stroke={a.color}
            strokeWidth="12"
            strokeDasharray={a.dash}
            strokeDashoffset={a.offset}
            transform="rotate(-90 60 60)"
          />
        ))}
        <text x="60" y="57" textAnchor="middle" fill={INK} fontSize="14" fontWeight="700">{center}</text>
        <text x="60" y="74" textAnchor="middle" fill={DIM} fontSize="10.5">Market cap</text>
      </svg>
      <ul className="ov-legend">
        {parts.map((p) => (
          <li key={p.name}><i style={{ background: p.color }} />{p.name}</li>
        ))}
      </ul>
    </div>
  );
}

function LineChart({ years, a, b }: { years: YearBar[]; a: { key: 'margin' | 'roe' | 'opm'; name: string; color: string }; b: { key: 'margin' | 'roe' | 'opm'; name: string; color: string } }) {
  const w = 420;
  const h = 168;
  const pad = { l: 28, r: 8, t: 12, b: 22 };
  const vals = years.flatMap((y) => [y[a.key], y[b.key]]).filter((n): n is number => n != null);
  const max = Math.max(10, ...vals);
  const min = Math.min(0, ...vals);
  const span = max - min || 1;
  const x = (i: number) => pad.l + (years.length <= 1 ? (w - pad.l - pad.r) / 2 : (i / (years.length - 1)) * (w - pad.l - pad.r));
  const y = (v: number) => pad.t + (1 - (v - min) / span) * (h - pad.t - pad.b);
  const path = (key: 'margin' | 'roe' | 'opm') => years
    .map((row, i) => (row[key] == null ? null : `${i === 0 || years[i - 1][key] == null ? 'M' : 'L'}${x(i).toFixed(1)},${y(row[key] as number).toFixed(1)}`))
    .filter(Boolean)
    .join(' ');
  return (
    <svg viewBox={`0 0 ${w} ${h}`} className="ov-chart" role="img">
      {[0, 0.5, 1].map((t) => {
        const yy = pad.t + t * (h - pad.t - pad.b);
        const label = max - t * span;
        return (
          <g key={t}>
            <line x1={pad.l} x2={w - pad.r} y1={yy} y2={yy} stroke="rgba(148,163,184,0.14)" />
            <text x={pad.l - 4} y={yy + 3} textAnchor="end" fill={DIM} fontSize="11.5">{Math.round(label)}</text>
          </g>
        );
      })}
      <path d={path(a.key)} fill="none" stroke={a.color} strokeWidth="2" />
      <path d={path(b.key)} fill="none" stroke={b.color} strokeWidth="2" />
      {years.map((row, i) => (
        <text key={row.label} x={x(i)} y={h - 6} textAnchor="middle" fill={DIM} fontSize="11.5">{row.label}</text>
      ))}
    </svg>
  );
}

function Performance({ years }: { years: YearBar[] }) {
  const w = 420;
  const h = 180;
  const pad = { l: 36, r: 28, t: 12, b: 22 };
  const maxBar = Math.max(1, ...years.flatMap((y) => [y.sales ?? 0, y.profit ?? 0]));
  const maxLine = Math.max(10, ...years.map((y) => y.margin ?? 0));
  const innerW = w - pad.l - pad.r;
  const innerH = h - pad.t - pad.b;
  const slot = innerW / years.length;
  const barW = Math.min(14, slot * 0.28);
  const yBar = (v: number) => pad.t + (1 - v / maxBar) * innerH;
  const yLine = (v: number) => pad.t + (1 - v / maxLine) * innerH;
  const line = years
    .map((row, i) => (row.margin == null ? null : `${i === 0 || years[i - 1].margin == null ? 'M' : 'L'}${(pad.l + slot * i + slot / 2).toFixed(1)},${yLine(row.margin).toFixed(1)}`))
    .filter(Boolean)
    .join(' ');
  return (
    <svg viewBox={`0 0 ${w} ${h}`} className="ov-chart" role="img">
      {years.map((row, i) => {
        const cx = pad.l + slot * i + slot / 2;
        return (
          <g key={row.label}>
            {row.sales != null && <rect x={cx - barW - 1} y={yBar(row.sales)} width={barW} height={Math.max(0, pad.t + innerH - yBar(row.sales))} fill={BLUE} rx="1" />}
            {row.profit != null && <rect x={cx + 1} y={yBar(row.profit)} width={barW} height={Math.max(0, pad.t + innerH - yBar(row.profit))} fill={GREEN} rx="1" />}
            {row.margin != null && <circle cx={cx} cy={yLine(row.margin)} r="3" fill={ACCENT} />}
            <text x={cx} y={h - 6} textAnchor="middle" fill={DIM} fontSize="11.5">{row.label}</text>
          </g>
        );
      })}
      <path d={line} fill="none" stroke={ACCENT} strokeWidth="1.6" />
    </svg>
  );
}

function Flow({ steps }: { steps: FlowStep[] }) {
  let cursor = 0;
  const bars = steps.map((s) => {
    if (s.kind === 'total') {
      const bar = { ...s, lo: Math.min(0, s.value), hi: Math.max(0, s.value) };
      cursor = s.value;
      return bar;
    }
    const next = cursor + s.value;
    const bar = { ...s, lo: Math.min(cursor, next), hi: Math.max(cursor, next) };
    cursor = next;
    return bar;
  });
  const max = Math.max(1, ...bars.map((b) => b.hi));
  const w = 420;
  const h = 180;
  const pad = { l: 8, r: 8, t: 16, b: 36 };
  const slot = (w - pad.l - pad.r) / Math.max(bars.length, 1);
  const y = (v: number) => pad.t + (1 - v / max) * (h - pad.t - pad.b);
  const base = y(0);
  return (
    <svg viewBox={`0 0 ${w} ${h}`} className="ov-chart" role="img">
      {bars.map((b, i) => {
        const cx = pad.l + slot * i + slot / 2;
        const top = y(b.hi);
        const bot = y(b.lo);
        const color = b.kind === 'total' ? BLUE : b.kind === 'up' ? GREEN : RED;
        return (
          <g key={b.label}>
            <rect x={cx - 10} y={top} width="20" height={Math.max(1, bot - top)} fill={color} rx="1" />
            <text x={cx} y={h - 18} textAnchor="middle" fill={DIM} fontSize="11">{b.label}</text>
          </g>
        );
      })}
      <line x1={pad.l} x2={w - pad.r} y1={base} y2={base} stroke="rgba(148,163,184,0.2)" />
    </svg>
  );
}

function Dots({ years, field, color }: { years: YearBar[]; field: 'sales' | 'eps' | 'dps'; color: string }) {
  const vals = years.map((y) => y[field]).filter((n): n is number => n != null);
  const max = Math.max(1, ...vals);
  const w = 420;
  const h = 150;
  const pad = { l: 36, r: 12, t: 16, b: 22 };
  const x = (i: number) => pad.l + (years.length <= 1 ? 0 : (i / (years.length - 1)) * (w - pad.l - pad.r));
  const y = (v: number) => pad.t + (1 - v / max) * (h - pad.t - pad.b);
  const d = years
    .map((row, i) => (row[field] == null ? null : `${i === 0 || years[i - 1][field] == null ? 'M' : 'L'}${x(i).toFixed(1)},${y(row[field] as number).toFixed(1)}`))
    .filter(Boolean)
    .join(' ');
  return (
    <svg viewBox={`0 0 ${w} ${h}`} className="ov-chart" role="img">
      <path d={d} fill="none" stroke={color} strokeWidth="1.5" />
      {years.map((row, i) => row[field] == null ? null : (
        <g key={row.label}>
          <circle cx={x(i)} cy={y(row[field] as number)} r="4.5" fill={color} />
          <text x={x(i)} y={h - 6} textAnchor="middle" fill={DIM} fontSize="11.5">{row.label}</text>
        </g>
      ))}
    </svg>
  );
}

function DebtChart({ years }: { years: YearBar[] }) {
  const w = 420;
  const h = 168;
  const pad = { l: 36, r: 10, t: 12, b: 22 };
  const max = Math.max(1, ...years.flatMap((y) => [y.debt ?? 0, y.fcf ?? 0]));
  const slot = (w - pad.l - pad.r) / years.length;
  const y = (v: number) => pad.t + (1 - v / max) * (h - pad.t - pad.b);
  const base = y(0);
  return (
    <svg viewBox={`0 0 ${w} ${h}`} className="ov-chart" role="img">
      {years.map((row, i) => {
        const cx = pad.l + slot * i + slot / 2;
        return (
          <g key={row.label}>
            {row.debt != null && <rect x={cx - 12} y={y(Math.max(row.debt, 0))} width="10" height={Math.max(1, base - y(Math.max(row.debt, 0)))} fill={BLUE} />}
            {row.fcf != null && <rect x={cx + 2} y={y(Math.max(row.fcf, 0))} width="10" height={Math.max(1, base - y(Math.max(row.fcf, 0)))} fill={GREEN} />}
            <text x={cx} y={h - 6} textAnchor="middle" fill={DIM} fontSize="11.5">{row.label}</text>
          </g>
        );
      })}
    </svg>
  );
}

function Position({ year }: { year: YearBar | undefined }) {
  const rows = [
    { name: 'Assets', value: year?.assets ?? null, color: BLUE },
    { name: 'Equity', value: year?.equity ?? null, color: GREEN },
    { name: 'Borrowings', value: year?.debt ?? null, color: ACCENT },
  ].filter((r) => r.value != null && r.value > 0) as { name: string; value: number; color: string }[];
  const max = Math.max(1, ...rows.map((r) => r.value));
  return (
    <div className="ov-pos">
      {rows.map((r) => (
        <div key={r.name} className="ov-pos-row">
          <span>{r.name}</span>
          <div className="ov-pos-track"><i style={{ width: `${(r.value / max) * 100}%`, background: r.color }} /></div>
          <b>{crLabel(r.value)}</b>
        </div>
      ))}
      {!rows.length && <div className="empty">No balance-sheet split for this name.</div>}
    </div>
  );
}

function Legend({ items }: { items: { name: string; color: string }[] }) {
  return (
    <ul className="ov-legend ov-legend-row">
      {items.map((it) => <li key={it.name}><i style={{ background: it.color }} />{it.name}</li>)}
    </ul>
  );
}

export default function OverviewFinance({ analysis }: { analysis: StockAnalysis | null | undefined }) {
  const model = overviewModel(analysis);
  if (!model) return null;
  const latest = model.years[model.years.length - 1];
  const revenue = latest?.sales ?? null;
  const profit = latest?.profit ?? null;
  const parts = [
    { name: 'Market cap', value: model.marketCapCr ?? 0, color: BLUE },
    { name: 'Revenue', value: revenue ?? 0, color: GREEN },
    { name: 'Net income', value: profit ?? 0, color: ACCENT },
  ].filter((p) => p.value > 0);

  return (
    <div className="ov-finance">
      <section className="panel">
        <div className="panel-title">
          <h3>Valuation</h3>
          <span className="hint">what you pay per unit of earnings, sales and book value Â· annual</span>
        </div>
        <div className="ov-split">
          <div>
            <div className="ov-kicker">Summary</div>
            <div className="ov-val-row">
              <Ring parts={parts} center={model.marketCapCr != null && model.marketCapCr >= 100000 ? `${(model.marketCapCr / 100000).toFixed(2)}L` : crLabel(model.marketCapCr)} />
              <div className="ov-metrics">
                <div><span>Price to earning (P/E)</span><b>{xLabel(model.pe)}</b></div>
                <div><span>Price to sales (P/S)</span><b>{xLabel(model.ps, 2)}</b></div>
                <div><span>Dividend yield</span><b>{pct(model.yieldPct)}</b></div>
              </div>
            </div>
          </div>
          <div>
            <div className="ov-kicker">Returns and margins</div>
            {model.years.length > 1 ? (
              <>
                <LineChart
                  years={model.years}
                  a={{ key: 'roe', name: 'ROE', color: BLUE }}
                  b={{ key: 'margin', name: 'Net margin', color: ACCENT }}
                />
                <Legend items={[{ name: 'ROE %', color: BLUE }, { name: 'Net margin %', color: ACCENT }]} />
              </>
            ) : <div className="empty">Not enough annual years for a ratio chart.</div>}
          </div>
        </div>
      </section>

      <section className="panel">
        <div className="panel-title">
          <h3>Growth and profitability</h3>
          <span className="hint">is revenue and profit compounding, and at what margin Â· Rs. Cr Â· annual</span>
        </div>
        <div className="ov-split">
          <div>
            <div className="ov-kicker">Performance</div>
            <Performance years={model.years} />
            <Legend items={[{ name: 'Revenue', color: BLUE }, { name: 'Net income', color: GREEN }, { name: 'Net margin %', color: ACCENT }]} />
          </div>
          <div>
            <div className="ov-kicker">Revenue to profit Â· {latest?.label ?? ''}</div>
            {model.flow.length > 1 ? <Flow steps={model.flow} /> : <div className="empty">Profit bridge is not on this statement.</div>}
            <Legend items={[{ name: 'Total', color: BLUE }, { name: 'Added', color: GREEN }, { name: 'Deducted', color: RED }]} />
          </div>
        </div>
      </section>

      <section className="panel">
        <div className="panel-title">
          <h3>Earnings</h3>
          <span className="hint">revenue and profit per share, year by year Â· reported â€” estimates are not in this feed</span>
        </div>
        <div className="ov-split">
          <div>
            <div className="ov-kicker">Revenue Â· Rs. Cr</div>
            <Dots years={model.years} field="sales" color={GREEN} />
          </div>
          <div>
            <div className="ov-kicker">EPS Â· Rs.</div>
            <Dots years={model.years} field="eps" color={BLUE} />
          </div>
        </div>
      </section>

      <section className="panel">
        <div className="panel-title">
          <h3>Dividends</h3>
          <span className="hint">cash returned to shareholders Â· from earnings and the reported payout</span>
        </div>
        <div className="ov-split">
          <div className="ov-metrics ov-metrics-block">
            <div><span>Dividend yield</span><b>{pct(model.yieldPct)}</b></div>
            <div><span>Dividend / share Â· {latest?.label ?? 'latest'}</span><b>{latest?.dps != null ? `â‚¹${latest.dps.toFixed(1)}` : 'â€”'}</b></div>
            <div><span>Payout</span><b>{pct(latest?.payout ?? null)}</b></div>
          </div>
          <div>
            <div className="ov-kicker">Dividend per share</div>
            {model.years.some((y) => y.dps != null) ? <Dots years={model.years} field="dps" color={GREEN} /> : <div className="empty">Payout is not on this statement, so per-share dividend is not charted.</div>}
            <p className="ov-note">Per-share dividend is reported earnings per share times the reported payout. Ex-dividend and payment dates are not in this feed.</p>
          </div>
        </div>
      </section>

      <section className="panel">
        <div className="panel-title">
          <h3>Financial health</h3>
          <span className="hint">how much it owes vs what it generates Â· Rs. Cr Â· annual</span>
        </div>
        <div className="ov-split">
          <div>
            <div className="ov-kicker">Debt and free cash flow</div>
            <DebtChart years={model.years} />
            <Legend items={[{ name: 'Borrowings', color: BLUE }, { name: 'Free cash flow', color: GREEN }]} />
          </div>
          <div>
            <div className="ov-kicker">Financial position Â· {latest?.label ?? ''}</div>
            <Position year={latest} />
          </div>
        </div>
      </section>
    </div>
  );
}
