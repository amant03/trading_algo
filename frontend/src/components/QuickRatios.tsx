import type { StockAnalysis } from '../types';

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
 *  valuation, book value, yield, returns, face value and the 52-week range. */
export default function QuickRatios({ analysis }: { analysis?: StockAnalysis }) {
  if (!analysis) return null;
  const view = analysis.financials?.views[analysis.financials.defaultView] ?? null;
  const snap = view?.snapshot ?? null;
  const m = analysis.metrics;
  const pick = (a: number | null | undefined, b: number | null | undefined = null): number | null =>
    a ?? b ?? null;

  const rows: { label: string; value: string }[] = [
    { label: 'Market cap', value: cr(pick(snap?.marketCap, analysis.marketCap)) },
    { label: 'Current price', value: num(pick(analysis.price, snap?.price)) },
    { label: 'Stock P/E', value: num(pick(snap?.pe, m.pe)) },
    { label: 'Book value', value: num(pick(snap?.bookValue, m.bookValue)) },
    { label: 'Dividend yield', value: pct(pick(snap?.dividendYield, m.dividendYield)) },
    { label: 'ROCE', value: pct(pick(snap?.roce, m.roce)) },
    { label: 'ROE', value: pct(pick(snap?.roe, m.roe)) },
    { label: 'Face value', value: num(snap?.faceValue) },
    {
      label: 'High / Low',
      value: `${num(pick(snap?.high, m.fiftyTwoWeekHigh))} / ${num(pick(snap?.low, m.fiftyTwoWeekLow))}`,
    },
  ];

  return (
    <div className="quick-ratios">
      <div className="quick-ratios-head">
        <span className="section-kicker">Key ratios</span>
        <span className="hint">{analysis.financials?.defaultView === 'standalone' ? 'Standalone' : 'Consolidated'}</span>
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
