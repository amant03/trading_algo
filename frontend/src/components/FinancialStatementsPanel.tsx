import { useEffect, useMemo, useState } from 'react';
import type { ConsolidationView, ScreenerRow, ScreenerTable, StockAnalysis } from '../types';
import {
  loadStatements,
  statementsFromAnalysis,
  statementsViewFor,
  statementsViews,
  type StatementsEntry,
  type StatementsView,
} from '../lib/statements';
import { useBasis } from '../lib/basisContext';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

const HIDDEN_ROW_KEYS = /growth/i;

function cleanLabel(row: ScreenerRow): string {
  if (row.key.startsWith('cfo ebitda')) return 'CFO / EBITDA';
  return row.label.replace(/\s*\+$/, '').trim();
}

function periodLabel(period: string): string {
  if (/^ttm$/i.test(period)) return 'TTM';
  const m = period.match(/^(\d{4})-(\d{2})-\d{2}$/);
  if (m) return `${MONTHS[Number(m[2]) - 1] ?? m[2]} ${m[1]}`;
  return period;
}

function formatPct(value: number): string {
  const digits = Math.abs(value) >= 100 ? 0 : 2;
  return `${value.toFixed(digits).replace(/(\.\d*?)0+$/, '$1').replace(/\.$/, '')}%`;
}

function formatCell(value: number | null | undefined, row: ScreenerRow): string {
  if (value == null || !Number.isFinite(value)) return '—';
  const unit = /profit before tax|\bpbt\b/i.test(row.label) ? 'number' : row.unit;
  if (unit === 'pct') return formatPct(value);
  if (unit === 'rs') return value.toFixed(2);
  if (Math.abs(value) < 100 && !Number.isInteger(value)) return value.toFixed(2);
  return Math.round(value).toLocaleString('en-IN');
}

function StatementTable({
  table,
  caption,
}: {
  table: ScreenerTable | null | undefined;
  caption: string;
}) {
  if (!table?.years?.length || !table.rows?.length) return null;
  const rows = table.rows.filter(
    (row) => !HIDDEN_ROW_KEYS.test(row.key) && row.values.some((v) => v != null),
  );
  if (!rows.length) return null;
  const latestIndex = table.years.length - 1;
  return (
    <div className="stmt-table-wrap">
      <table className="stmt-table">
        <caption className="sr-only">{caption}</caption>
        <thead>
          <tr>
            <th scope="col" className="stmt-rowhead">Rs. Cr</th>
            {table.years.map((period, index) => (
              <th
                key={`${period}-${index}`}
                scope="col"
                className={`num${index === latestIndex ? ' is-latest' : ''}`}
              >
                {periodLabel(period)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.key}>
              <th scope="row" className="stmt-rowhead">{cleanLabel(row)}</th>
              {table.years.map((period, index) => {
                const value = row.values[index] ?? null;
                const unit = /profit before tax|\bpbt\b/i.test(row.label) ? 'number' : row.unit;
                const negative = value != null && value < 0 && unit !== 'pct';
                return (
                  <td
                    key={`${row.key}-${period}-${index}`}
                    className={`num mono${index === latestIndex ? ' is-latest' : ''}${negative ? ' is-negative' : ''}`}
                  >
                    {formatCell(value, row)}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function mergeEntries(
  artifact: StatementsEntry | null,
  fallback: StatementsEntry | null,
): StatementsEntry | null {
  if (!artifact) return fallback;
  if (!fallback) return artifact;
  const keys = new Set<ConsolidationView>([
    ...statementsViews(artifact),
    ...statementsViews(fallback),
  ]);
  const views: Partial<Record<ConsolidationView, StatementsView>> = {};
  for (const key of keys) {
    const a = artifact.views[key];
    const b = fallback.views[key];
    if (!a && !b) continue;
    views[key] = {
      pl: a?.pl ?? b?.pl ?? null,
      cf: a?.cf ?? b?.cf ?? null,
      quarters: a?.quarters ?? b?.quarters ?? null,
      annualSource: a?.annualSource ?? b?.annualSource ?? null,
      quarterlySource: a?.quarterlySource ?? b?.quarterlySource ?? null,
    };
  }
  const artifactHasView = Boolean(artifact.views[artifact.defaultView]);
  return {
    ...fallback,
    ...artifact,
    defaultView: artifactHasView ? artifact.defaultView : fallback.defaultView,
    views,
  };
}

export default function FinancialStatementsPanel({
  symbol,
  analysis,
}: {
  symbol: string;
  analysis?: StockAnalysis | null;
}) {
  const basis = useBasis();
  const basisActive = basis.resolution.available.length > 0;
  const [artifact, setArtifact] = useState<StatementsEntry | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [viewKey, setViewKey] = useState<ConsolidationView>('consolidated');

  useEffect(() => {
    let live = true;
    setLoaded(false);
    setArtifact(null);
    loadStatements(symbol)
      .then((data) => {
        if (!live) return;
        if (data) {
          setArtifact(data);
        }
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
  }, [symbol]);

  const fromAnalysis = useMemo(() => statementsFromAnalysis(analysis), [analysis]);
  const entry = useMemo(() => mergeEntries(artifact, fromAnalysis), [artifact, fromAnalysis]);
  const views = useMemo(() => statementsViews(entry), [entry]);

  useEffect(() => {
    if (!entry) return;
    if (views.length && !views.includes(viewKey)) setViewKey(entry.defaultView);
  }, [entry, views, viewKey]);

  const activeView =
    basisActive && views.includes(basis.view)
      ? basis.view
      : views.includes(viewKey)
        ? viewKey
        : entry?.defaultView ?? 'consolidated';
  const view = statementsViewFor(entry, activeView);
  const hasAny = Boolean(view?.pl?.rows?.length || view?.cf?.rows?.length || view?.quarters?.rows?.length);

  return (
    <section
      className="panel stmt-panel"
      id="overview-financial-statements"
      aria-labelledby="overview-statements-title"
    >
      <div className="panel-title">
        <div>
          <h3 id="overview-statements-title">Financial statements</h3>
          <span className="hint">
            {hasAny
              ? `${activeView === 'consolidated' ? 'Consolidated' : 'Standalone'} · Rs. Cr unless marked`
              : 'Screener-style statements from reported financials'}
          </span>
        </div>
        {views.length > 1 && (
          <div className="seg" role="tablist" aria-label="Consolidated or standalone statements">
            {views.map((key) => (
              <button
                key={key}
                type="button"
                role="tab"
                aria-selected={key === activeView}
                className={key === activeView ? 'active' : ''}
                onClick={() => (basisActive ? basis.setView(key) : setViewKey(key))}
              >
                {key === 'consolidated' ? 'Consolidated' : 'Standalone'}
              </button>
            ))}
          </div>
        )}
      </div>

      {hasAny ? (
        <div className="stmt-sections">
          <div className="stmt-section">
            <div className="stmt-section-head">
              <h4>Profit &amp; loss</h4>
              <span className="hint">Annual reported statement</span>
            </div>
            <StatementTable table={view?.pl} caption={`${symbol} profit and loss statement`} />
            {!view?.pl?.rows?.length && (
              <div className="stmt-empty">No annual profit &amp; loss statement on file yet.</div>
            )}
          </div>

          <div className="stmt-section">
            <div className="stmt-section-head">
              <h4>Cash flow</h4>
              <span className="hint">Annual reported statement</span>
            </div>
            <StatementTable table={view?.cf} caption={`${symbol} cash flow statement`} />
            {!view?.cf?.rows?.length && (
              <div className="stmt-empty">No cash flow statement on file yet.</div>
            )}
          </div>

          <div className="stmt-section">
            <div className="stmt-section-head">
              <h4>Quarterly results</h4>
              <span className="hint">Last reported quarters</span>
            </div>
            <StatementTable table={view?.quarters} caption={`${symbol} quarterly results`} />
            {!view?.quarters?.rows?.length && (
              <div className="stmt-empty">No quarterly results on file yet.</div>
            )}
          </div>
        </div>
      ) : (
        <div className="empty">
          {loaded
            ? 'Financial statements are fetched for every covered stock; this name has no statement on file yet and will be picked up on the next refresh.'
            : 'Loading financial statements…'}
        </div>
      )}
    </section>
  );
}
