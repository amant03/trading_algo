import { useEffect, useState } from 'react';
import type { StockAnalysis } from '../types';
import { loadRatios, type RatiosSnapshot } from '../lib/ratios';

function num(value: number | null | undefined, digits = 2): string {
  if (value == null || !Number.isFinite(value)) return '—';
  return value.toLocaleString('en-IN', {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });
}

function pct(value: number | null | undefined): string {
  if (value == null || !Number.isFinite(value)) return '—';
  return `${num(value, 2)}%`;
}

function cr(value: number | null | undefined): string {
  if (value == null || !Number.isFinite(value)) return '—';
  // Some entries carry market cap in rupees, others in crore. Normalise the
  // rupee form before printing.
  const crore = Math.abs(value) >= 1e7 ? value / 1e7 : value;
  return `${crore.toLocaleString('en-IN', { maximumFractionDigits: 0 })} Cr`;
}

/** The compact fields on the right of a company page: market cap, price,
 *  valuation, book value, yield, returns, face value and the 52-week range.
 *  Values come from the live Company Essentials block when available, with
 *  the stored analysis as the fallback. */
export default function QuickRatios({ symbol, analysis }: { symbol: string; analysis?: StockAnalysis }) {
  const [ratios, setRatios] = useState<RatiosSnapshot | null>(null);

  useEffect(() => {
    let live = true;
    setRatios(null);
    loadRatios(symbol)
      .then((data) => {
        if (live) setRatios(data);
      })
      .catch(() => {
        if (live) setRatios(null);
      });
    return () => {
      live = false;
    };
  }, [symbol]);

  if (!analysis && !ratios) return null;
  const view = analysis?.financials?.views[analysis.financials.defaultView] ?? null;
  const snap = view?.snapshot ?? null;
  const m = analysis?.metrics;
  const pick = (a: number | null | undefined, b: number | null | undefined = null): number | null =>
    a ?? b ?? null;
  const essential = (...keys: string[]): string | null => {
    for (const key of keys) {
      const value = ratios?.essentials.find((entry) => entry.key === key)?.value;
      if (value) return value;
    }
    return null;
  };

  const rows: { label: string; value: string }[] = [
    {
      label: 'Market Cap',
      value: essential('market cap') ?? cr(pick(snap?.marketCap, analysis?.marketCap)),
    },
    { label: 'Enterprise Value', value: essential('enterprise value') ?? '—' },
    { label: 'No. of Shares', value: essential('no of shares') ?? '—' },
    { label: 'P/E', value: essential('p e', 'stock p e') ?? num(pick(snap?.pe, m?.pe)) },
    { label: 'P/B', value: essential('p b') ?? num(pick(snap?.pb, m?.pb)) },
    { label: 'Face Value', value: essential('face value') ?? num(snap?.faceValue) },
    {
      label: 'Div. Yield',
      value: essential('div yield', 'dividend yield') ?? pct(pick(snap?.dividendYield, m?.dividendYield)),
    },
    {
      label: 'Book Value (TTM)',
      value: essential('book value ttm', 'book value') ?? num(pick(snap?.bookValue, m?.bookValue)),
    },
    { label: 'CASH', value: essential('cash') ?? '—' },
    { label: 'DEBT', value: essential('debt') ?? '—' },
    {
      label: 'Promoter Holding',
      value: essential('promoter holding') ?? pct(m?.promoterHolding),
    },
    { label: 'EPS (TTM)', value: essential('eps ttm', 'eps') ?? num(m?.eps) },
    {
      label: 'Sales Growth',
      value: essential('sales growth') ?? pct(m?.revenueGrowth),
    },
    { label: 'ROE', value: essential('roe') ?? pct(pick(snap?.roe, m?.roe)) },
    { label: 'ROCE', value: essential('roce') ?? pct(pick(snap?.roce, m?.roce)) },
    {
      label: 'Profit Growth',
      value: essential('profit growth') ?? pct(m?.earningsGrowth),
    },
  ];

  return (
    <div className="quick-ratios">
      <div className="quick-ratios-head">
        <span className="section-kicker">Key ratios</span>
        <span className="hint">Latest reported</span>
      </div>
      <dl className="quick-ratios-grid">
        {rows.map((row) => (
          <div key={row.label}>
            <dt>{row.label}</dt>
            <dd>{row.value}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
