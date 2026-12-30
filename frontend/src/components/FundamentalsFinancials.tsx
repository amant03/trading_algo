import { useState } from 'react';
import type { ConsolidationView, RatioUnit, ScreenerFundamentals, ScreenerRow, ScreenerView, ScreenerYearMetrics } from '../types';

interface Props {
  symbol: string;
  financials: ScreenerFundamentals | null;
}

const cr2 = (v: number | null | undefined): string => (v == null || !Number.isFinite(v) ? '—' : v.toFixed(2));
const cr1 = (v: number | null | undefined): string => (v == null || !Number.isFinite(v) ? '—' : v.toFixed(1));
const cr0 = (v: number | null | undefined): string => (v == null || !Number.isFinite(v) ? '—' : String(Math.round(v)));

function fmtUnit(v: number | null | undefined, unit: RatioUnit | 'pct' | 'x' | 'days' | 'cr'): string {
  if (v == null || !Number.isFinite(v)) return '—';
  if (unit === 'pct') return `${cr1(v)}%`;
  if (unit === 'days') return `${cr0(v)} d`;
  if (unit === 'x') return cr2(v);
  if (unit === 'cr') return compactCr(v);
  if (unit === 'rs') return cr2(v);
  return cr2(v);
}

/** Indian-style compact: 16676 Cr stays as-is; 116973 Cr -> 1.17L Cr. */
function compactCr(value: number | null): string {
  if (value == null || !Number.isFinite(value)) return '—';
  const n = Math.abs(value);
  if (n >= 100000) return `${(value / 100000).toFixed(2)}L Cr`;
  return `${value.toLocaleString('en-IN')} Cr`;
}

/** KPI chips with a one-line plain-English definition on hover (domain made accessible). */
const KPI: { key: string; label: string; unit?: 'pct' | 'rs' | 'cr'; why: string }[] = [
  { key: 'marketCap', label: 'Market Cap', unit: 'cr', why: 'Total value of all shares — the company’s size.' },
  { key: 'price', label: 'Current Price', unit: 'rs', why: 'Latest traded price on the exchange.' },
  { key: 'high', label: '52-wk High', unit: 'rs', why: 'Highest price in the past year.' },
  { key: 'low', label: '52-wk Low', unit: 'rs', why: 'Lowest price in the past year.' },
  { key: 'pe', label: 'Stock P/E', why: 'Price relative to one year of earnings — how many years of profit you are paying for.' },
  { key: 'bookValue', label: 'Book Value', unit: 'rs', why: 'Net assets per share — what shareholders own on paper.' },
  { key: 'dividendYield', label: 'Div Yield', unit: 'pct', why: 'Yearly dividend as a percent of the price.' },
  { key: 'roce', label: 'ROCE', unit: 'pct', why: 'Return on the capital invested in the business, in percent.' },
  { key: 'roe', label: 'ROE', unit: 'pct', why: 'Return on shareholders’ equity, in percent.' },
  { key: 'faceValue', label: 'Face Value', unit: 'rs', why: 'The original printed price of one share.' },
];

const MATRIX: { key: Exclude<keyof ScreenerYearMetrics, 'year'>; label: string; fmt: (v: number | null) => string }[] = [
  { key: 'sales', label: 'Sales', fmt: compactCr },
  { key: 'netProfit', label: 'Net Profit', fmt: compactCr },
  { key: 'netMargin', label: 'Net Margin', fmt: (v) => fmtUnit(v, 'pct') },
  { key: 'operatingMargin', label: 'Op Margin', fmt: (v) => fmtUnit(v, 'pct') },
  { key: 'eps', label: 'EPS', fmt: cr2 },
  { key: 'roe', label: 'ROE', fmt: (v) => fmtUnit(v, 'pct') },
  { key: 'roce', label: 'ROCE', fmt: (v) => fmtUnit(v, 'pct') },
  { key: 'roa', label: 'ROA', fmt: (v) => fmtUnit(v, 'pct') },
  { key: 'netWorth', label: 'Net Worth', fmt: compactCr },
  { key: 'totalDebt', label: 'Total Debt', fmt: compactCr },
  { key: 'totalAssets', label: 'Total Assets', fmt: compactCr },
];

const BANK_KEYS = /npa|casa|credit|deposit|car |capital adequacy|provision|nim|yield on|cost of/;
const REALTY_KEYS = /debtor|inventory|working capital|payable|conversion/;

function sectorRows(kind: string | undefined, rows: ScreenerRow[]): ScreenerRow[] {
  if (kind === 'bank' || kind === 'nbfc') {
    const hit = rows.filter((r) => BANK_KEYS.test(r.label.toLowerCase()) || BANK_KEYS.test(r.key));
    return hit.length ? hit : rows;
  }
  if (kind === 'realty') {
    const hit = rows.filter((r) => REALTY_KEYS.test(r.label.toLowerCase()) || REALTY_KEYS.test(r.key));
    return hit.length ? hit : rows;
  }
  return rows;
}

function StatementTable({
  title,
  table,
  note,
}: {
  title: string;
  table: NonNullable<ScreenerView['pl']> | NonNullable<ScreenerView['cf']> | null | undefined;
  note?: string;
}) {
  if (!table?.rows?.length || !table.years?.length) return null;
  const latest = table.years.length - 1;
  const cell = (value: number | null, unit?: RatioUnit | string): string => {
    if (value == null || !Number.isFinite(value)) return '—';
    if (unit === 'pct') return `${value.toFixed(1)}%`;
    if (unit === 'rs') return value.toFixed(2);
    return compactCr(value);
  };
  return (
    <div style={{ marginTop: 14 }}>
      <div className="hint" style={{ marginBottom: 6 }}>{title}{note ? ` — ${note}` : ''}</div>
      <div style={{ overflowX: 'auto' }}>
        <table className="s-table">
          <thead>
            <tr>
              <th className="s-rowhead">Rs Cr</th>
              {table.years.map((year, i) => (
                <th key={`${year}-${i}`} className={i === latest ? 's-cur' : ''}>
                  {year === 'TTM' ? 'TTM' : year.slice(0, 4)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {table.rows.map((row) => (
              <tr key={row.key}>
                <td className="s-rowhead">{row.label.replace(/\s*\+$/, '')}</td>
                {table.years.map((_, i) => (
                  <td key={i} className={`mono${i === latest ? ' s-cur' : ''}`}>
                    {cell(row.values[i] ?? null, row.unit)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function Row({ label, right }: { label: string; right?: string }) {
  return (
    <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10, padding: '7px 12px', borderBottom: '1px solid var(--line)' }}>
      <span style={{ fontSize: 12, color: 'var(--muted)' }}>{label}</span>
      <span className="mono" style={{ fontSize: 12, fontWeight: 600 }}>{right ?? '—'}</span>
    </div>
  );
}

/** Per-stock Screener.in fundamentals (annual matrix, sector rows, derived ratios).
 *  Not the market screener — that lives at /screener. */
export default function FundamentalsFinancials({ symbol, financials }: Props) {
  const [view, setView] = useState<ConsolidationView>(financials?.defaultView ?? 'consolidated');
  if (!financials) return null;
  const v = financials.views[view] ?? financials.views[financials.defaultView];
  if (!v) return null;
  const views = Object.keys(financials.views) as ConsolidationView[];
  const hasBoth = views.length > 1;

  const s = v.snapshot;
  const d = v.derived;
  const byYear = d?.byYear ?? [];
  const latestYear = d?.latestYear ?? null;
  const extra = sectorRows(financials.sectorKind, v.ratios?.rows ?? []);
  const kind = financials.sectorKind ?? 'generic';

  const snapValues: Record<string, number | null> = {
    marketCap: s.marketCap,
    price: s.price,
    high: s.high,
    low: s.low,
    pe: s.pe,
    bookValue: s.bookValue,
    dividendYield: s.dividendYield,
    roce: s.roce,
    roe: s.roe,
    faceValue: s.faceValue,
  };

  return (
    <div className="panel" id="company-financials">
      <div className="panel-title">
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          <h3>Reported fundamentals — {financials.name ?? symbol}</h3>
          <div className="seg" role="tablist" aria-label="Consolidated or standalone">
            {hasBoth ? (
              (['consolidated', 'standalone'] as ConsolidationView[]).filter((k) => financials.views[k]).map((k) => (
                <button
                  key={k}
                  type="button"
                  className={k === view ? 'active' : ''}
                  onClick={() => setView(k)}
                >
                  {k === 'consolidated' ? 'Consolidated' : 'Standalone'}
                </button>
              ))
            ) : (
              <span className="seg-note mono">{financials.defaultView} only</span>
            )}
          </div>
        </div>
        <span className="hint">Reported financials · {view}{view === financials.defaultView ? ' · default' : ''}</span>
      </div>

      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, margin: '12px 0 4px' }}>
        {KPI.map((k) => {
          const raw = snapValues[k.key];
          const val = k.unit === 'pct' ? fmtUnit(raw, 'pct')
            : k.unit === 'cr' ? (raw != null ? raw.toLocaleString('en-IN') + ' Cr' : '—')
            : k.unit === 'rs' ? cr2(raw)
            : cr2(raw);
          return (
            <span key={k.key} className="rel-chip" style={{ fontSize: 11 }} title={k.why}>
              <span style={{ color: 'var(--muted)' }}>{k.label}</span> <b>{val}</b>
            </span>
          );
        })}
        <span className="rel-chip" style={{ fontSize: 11 }} title="P/E divided by growth — under 1 can mean growth is cheap relative to the price.">
          <span style={{ color: 'var(--muted)' }}>PEG</span> <b>{cr2(d?.peg ?? financials.finology?.peg)}</b>
        </span>
      </div>

      {/* P&L and cash-flow statements are shown directly in Fundamentals so
          both are visible without opening the disclosure below. */}
      <StatementTable
        title="Profit & loss statement"
        table={v.pl}
        note={`${view === 'consolidated' ? 'Consolidated' : 'Standalone'}${v.pl?.years?.length === 1 ? ' · only one period published' : ''}`}
      />
      <StatementTable
        title="Cash flow statement"
        table={v.cf}
        note={view === 'consolidated' ? 'Consolidated' : 'Standalone'}
      />

      {/* Keep the headline numbers visible; the long annual matrix and
          sector-specific ratios open only when the user asks for them. */}
      <details className="disclosure fundamentals-more">
        <summary>Read more: annual financials and sector ratios</summary>
        <div className="fundamentals-more-body">
          <p className="hint" style={{ margin: '10px 0', lineHeight: 1.55 }}>
            Reported company financials. Use the consolidated/standalone switch above to compare group accounts
            with the parent company alone.
          </p>

      {(kind === 'bank' || kind === 'nbfc') && financials.bank && (
        <div className="card" style={{ marginTop: 8 }}>
          <div className="card-h" style={{ marginBottom: 6 }}>Bank credit quality</div>
          <div className="grid-d">
            <div className="stat"><div className="k">Gross NPA</div><div className="v">{fmtUnit(financials.bank.grossNpa, 'pct')}</div></div>
            <div className="stat"><div className="k">Net NPA</div><div className="v">{fmtUnit(financials.bank.netNpa, 'pct')}</div></div>
            <div className="stat"><div className="k">ROA</div><div className="v">{fmtUnit(financials.bank.roa, 'pct')}</div></div>
            <div className="stat"><div className="k">NPM</div><div className="v">{fmtUnit(financials.bank.npm, 'pct')}</div></div>
          </div>
          <div className="hint" style={{ marginTop: 4 }}>NPA from the latest quarterly reporting</div>
        </div>
      )}

      {d && (
        <div style={{ marginTop: 10 }}>
          <div className="hint" style={{ marginBottom: 6 }}>
            {d.byYear.length ? `Annual performance (Rs Cr unless marked) · latest FY ${latestYear ?? ''}` : 'Annual performance unavailable'}
          </div>
          <div style={{ overflowX: 'auto' }}>
            <table className="s-table">
              <thead>
                <tr>
                  <th className="s-rowhead">Metric</th>
                  {byYear.map((y, i) => (
                    <th key={i} className={y.year === latestYear ? 's-cur' : ''}>{y.year.slice(0, 4)}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {MATRIX.map((m) => (
                  <tr key={m.key}>
                    <td className="s-rowhead">{m.label}</td>
                    {byYear.map((y, i) => (
                      <td key={i} className={y.year === latestYear ? 's-cur' : ''}>{m.fmt(y[m.key] ?? null)}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <div className="grid-2" style={{ marginTop: 12, gap: 18 }}>
        <div>
          <div className="hint" style={{ marginBottom: 4 }}>
            {kind === 'bank' || kind === 'nbfc' ? 'Bank / NBFC ratios' : kind === 'realty' ? 'Realty cycle ratios' : `Sector ratios — ${financials.sector ?? view}`}
          </div>
          {extra.length ? (
            extra.map((r) => (
              <Row
                key={r.key}
                label={r.label}
                right={fmtUnit(r.values[r.values.length - 1], r.unit)}
              />
            ))
          ) : (
            <div className="muted" style={{ fontSize: 12 }}>No sector-specific ratio rows published for this company.</div>
          )}
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {d && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <Row label={`Revenue growth (FY ${latestYear ?? ''})`} right={fmtUnit(d.revenueGrowth, 'pct')} />
              <Row label={`Profit growth (FY ${latestYear ?? ''})`} right={fmtUnit(d.earningsGrowth, 'pct')} />
              <Row label="D/E" right={cr2(d.debtToEquity)} />
              <Row label="Current ratio" right={cr2(d.currentRatio)} />
              {d.quickRatio != null && <Row label="Quick ratio" right={cr2(d.quickRatio)} />}
              <Row label="Interest coverage" right={cr2(d.interestCoverage)} />
              {kind === 'realty' && (
                <>
                  <Row label="Debtor days" right={fmtUnit(d.debtorDays, 'days')} />
                  <Row label="Inventory days" right={fmtUnit(d.inventoryDays, 'days')} />
                  <Row label="Working capital days" right={fmtUnit(d.workingCapitalDays, 'days')} />
                </>
              )}
            </div>
          )}
          <div className="hint" style={{ fontSize: 11, lineHeight: 1.6 }}>
            Ratios calculated from reported P&amp;L, balance sheet and company disclosures. Values marked “—” are
            not published or not derivable for this company's sector.
          </div>
        </div>
      </div>
        </div>
      </details>
    </div>
  );
}
