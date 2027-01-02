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
import { withDerivedGrowth } from '../lib/statementsModel';
import { useBasis } from '../lib/basisContext';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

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

function formatCell(value: number | null | undefined, row: ScreenerRow, signed = false): string {
  if (value == null || !Number.isFinite(value)) return '—';
  const unit = /profit before tax|\bpbt\b/i.test(row.label) ? 'number' : row.unit;
  let text: string;
  if (unit === 'pct') text = formatPct(value);
  else if (unit === 'rs') text = value.toFixed(2);
  else if (Math.abs(value) < 100 && !Number.isInteger(value)) text = value.toFixed(2);
  else text = Math.round(value).toLocaleString('en-IN');
  return signed && value > 0 ? `+${text}` : text;
}

function visibleChildren(row: ScreenerRow): ScreenerRow[] {
  const children = row.children ?? [];
  const isProfit = /net profit|profit after tax|^pat$/.test(row.key);
  return children.filter((child) => {
    if (!child.values.some((v) => v != null)) return false;
    // The growth row is already visible at the top level of the table.
    if (isProfit && /profit growth/.test(child.key)) return false;
    return true;
  });
}

function hasExpandedRows(table: ScreenerTable | null | undefined): boolean {
  if (!table?.rows?.length) return false;
  const visit = (rows: ScreenerRow[]): boolean =>
    rows.some((row) => visibleChildren(row).length > 0 || (row.children ? visit(row.children) : false));
  return visit(table.rows);
}

function StatementTable({
  table,
  caption,
  lag,
}: {
  table: ScreenerTable | null | undefined;
  caption: string;
  lag: 1 | 4;
}) {
  const [expanded, setExpanded] = useState<Set<string>>(() => new Set());
  const prepared = useMemo(() => withDerivedGrowth(table, lag), [table, lag]);
  if (!prepared?.years?.length || !prepared.rows?.length) return null;
  const rows = prepared.rows.filter(
    (row) => row.values.some((v) => v != null) || visibleChildren(row).length > 0,
  );
  if (!rows.length) return null;
  const latestIndex = prepared.years.length - 1;
  const toggle = (key: string) => {
    setExpanded((current) => {
      const next = new Set(current);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const renderRow = (row: ScreenerRow, depth: number, path: string): JSX.Element[] => {
    const rowKey = `${path}/${row.key}`;
    const children = visibleChildren(row);
    const open = expanded.has(rowKey);
    const isChangeRow = /growth|change|yoy|qoq/i.test(row.key) || /growth|change|yoy|qoq/i.test(row.label);
    const cells = prepared.years.map((period, index) => {
      const value = row.values[index] ?? null;
      const unit = /profit before tax|\bpbt\b/i.test(row.label) ? 'number' : row.unit;
      const positive = isChangeRow && value != null && value > 0;
      const negative = value != null && value < 0 && (isChangeRow || unit !== 'pct');
      return (
        <td
          key={`${row.key}-${period}-${index}`}
          className={`num mono${index === latestIndex ? ' is-latest' : ''}${positive ? ' is-positive' : ''}${negative ? ' is-negative' : ''}`}
        >
          {formatCell(value, row, isChangeRow)}
        </td>
      );
    });
    const elements: JSX.Element[] = [
      <tr
        key={rowKey}
        className={[
          depth > 0 ? 'stmt-child-row' : '',
          isChangeRow ? 'is-growth' : '',
          row.emphasis ? 'is-emphasis' : '',
        ].filter(Boolean).join(' ')}
      >
        <th scope="row" className="stmt-rowhead">
          {children.length > 0 ? (
            <button
              type="button"
              className="stmt-toggle"
              aria-expanded={open}
              style={depth > 0 ? { paddingLeft: depth * 12 } : undefined}
              onClick={() => toggle(rowKey)}
            >
              <span className="stmt-toggle-label">{cleanLabel(row)}</span>
              <span className="stmt-toggle-icon" aria-hidden="true">{open ? '−' : '+'}</span>
            </button>
          ) : (
            <span className="stmt-label" style={depth > 0 ? { paddingLeft: depth * 12 } : undefined}>
              {cleanLabel(row)}
            </span>
          )}
        </th>
        {cells}
      </tr>,
    ];
    if (open && children.length) {
      for (const child of children) {
        elements.push(...renderRow(child, depth + 1, rowKey));
      }
    }
    return elements;
  };

  return (
    <div className="stmt-table-wrap">
      <table className="stmt-table">
        <caption className="sr-only">{caption}</caption>
        <thead>
          <tr>
            <th scope="col" className="stmt-rowhead">Rs. Cr</th>
            {prepared.years.map((period, index) => (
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
        <tbody>{rows.flatMap((row) => renderRow(row, 0, 'root'))}</tbody>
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
      schedulesFetchedAt: a?.schedulesFetchedAt ?? b?.schedulesFetchedAt ?? null,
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
  const breakups = Boolean(
    hasExpandedRows(view?.quarters) || hasExpandedRows(view?.pl) || hasExpandedRows(view?.cf),
  );
  const hintSuffix = breakups ? ' · + opens the break-up' : '';

  return (
    <section
      className="panel stmt-panel"
      id="overview-financial-statements"
      aria-labelledby="overview-statements-title"
    >
      <div className="panel-title">
        <div className="stmt-title-block">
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
              <h4>Quarterly results</h4>
              <span className="hint">Latest reported quarters · YoY growth{hintSuffix}</span>
            </div>
            <StatementTable
              key={`${symbol}-${activeView}-quarters`}
              table={view?.quarters}
              caption={`${symbol} quarterly results`}
              lag={4}
            />
            {!view?.quarters?.rows?.length && (
              <div className="stmt-empty">No quarterly results on file yet.</div>
            )}
          </div>

          <div className="stmt-section">
            <div className="stmt-section-head">
              <h4>Profit &amp; loss</h4>
              <span className="hint">Annual reported statement{hintSuffix}</span>
            </div>
            <StatementTable
              key={`${symbol}-${activeView}-pl`}
              table={view?.pl}
              caption={`${symbol} profit and loss statement`}
              lag={1}
            />
            {!view?.pl?.rows?.length && (
              <div className="stmt-empty">No annual profit &amp; loss statement on file yet.</div>
            )}
          </div>

          <div className="stmt-section">
            <div className="stmt-section-head">
              <h4>Cash flow</h4>
              <span className="hint">Annual reported statement{hintSuffix}</span>
            </div>
            <StatementTable
              key={`${symbol}-${activeView}-cf`}
              table={view?.cf}
              caption={`${symbol} cash flow statement`}
              lag={1}
            />
            {!view?.cf?.rows?.length && (
              <div className="stmt-empty">No cash flow statement on file yet.</div>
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
