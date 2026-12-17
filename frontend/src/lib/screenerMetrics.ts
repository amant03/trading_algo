import { fmt } from '../format';
import type { TechRow } from './lenses';
import type { StockAnalysis } from '../types';

export type Unit = 'pct' | 'x' | 'cr' | 'rs' | 'score' | 'number';
export type Group = 'Size' | 'Valuation' | 'Profitability' | 'Growth' | 'Balance sheet' | 'Ownership' | 'Scores';

/** A ratio the query box can suggest. `code` is the short name people type (ROE, PE, MCAP). */
export interface MetricDef {
  id: string;
  label: string;
  code: string;
  unit: Unit;
  group: Group;
  aliases: string[];
}

export interface Metric extends MetricDef {
  get: (stock: StockAnalysis, tech?: TechRow) => number | null;
}

export const METRIC_GROUPS: Group[] = [
  'Size',
  'Valuation',
  'Profitability',
  'Growth',
  'Balance sheet',
  'Ownership',
  'Scores',
];

const DEFS: MetricDef[] = [
  { id: 'price', label: 'Price', code: 'Price', unit: 'rs', group: 'Size', aliases: ['ltp', 'cmp', 'last price', 'current price'] },
  { id: 'marketCap', label: 'Market cap', code: 'MCAP', unit: 'cr', group: 'Size', aliases: ['market capitalization', 'market capitalisation', 'm-cap', 'mkt cap'] },
  { id: 'avgVolume', label: 'Average volume', code: 'Volume', unit: 'number', group: 'Size', aliases: ['avg volume', 'volume'] },
  { id: 'pe', label: 'P/E', code: 'PE', unit: 'x', group: 'Valuation', aliases: ['price to earning', 'price to earnings', 'price earning'] },
  { id: 'pb', label: 'P/B', code: 'PB', unit: 'x', group: 'Valuation', aliases: ['price to book'] },
  { id: 'ps', label: 'P/S', code: 'PS', unit: 'x', group: 'Valuation', aliases: ['price to sales'] },
  { id: 'peg', label: 'PEG', code: 'PEG', unit: 'x', group: 'Valuation', aliases: ['price earnings to growth'] },
  { id: 'eps', label: 'EPS', code: 'EPS', unit: 'rs', group: 'Valuation', aliases: ['earnings per share'] },
  { id: 'bookValue', label: 'Book value', code: 'BV', unit: 'rs', group: 'Valuation', aliases: ['book value per share'] },
  { id: 'highDistance', label: 'Below 52W high', code: '52W high', unit: 'pct', group: 'Valuation', aliases: ['52 week high', 'distance from high'] },
  { id: 'lowDistance', label: 'Above 52W low', code: '52W low', unit: 'pct', group: 'Valuation', aliases: ['52 week low', 'distance from low'] },
  { id: 'upside', label: 'Upside to target', code: 'Upside', unit: 'pct', group: 'Valuation', aliases: ['target upside', 'upside'] },
  { id: 'roe', label: 'Return on equity', code: 'ROE', unit: 'pct', group: 'Profitability', aliases: ['return on equity'] },
  { id: 'roce', label: 'Return on capital employed', code: 'ROCE', unit: 'pct', group: 'Profitability', aliases: ['return on capital', 'roce'] },
  { id: 'roa', label: 'Return on assets', code: 'ROA', unit: 'pct', group: 'Profitability', aliases: ['return on assets'] },
  { id: 'netMargin', label: 'Net profit margin', code: 'NPM', unit: 'pct', group: 'Profitability', aliases: ['net margin', 'pat margin', 'npm'] },
  { id: 'operatingMargin', label: 'Operating margin', code: 'OPM', unit: 'pct', group: 'Profitability', aliases: ['operating profit margin', 'opm'] },
  { id: 'grossMargin', label: 'Gross margin', code: 'GPM', unit: 'pct', group: 'Profitability', aliases: ['gross profit margin', 'gpm'] },
  { id: 'revenueGrowth', label: 'Revenue growth', code: 'Sales growth', unit: 'pct', group: 'Growth', aliases: ['sales growth', 'net sales growth', 'revenue'] },
  { id: 'profitGrowth', label: 'Profit growth', code: 'Profit growth', unit: 'pct', group: 'Growth', aliases: ['net profit growth', 'earnings growth', 'pat growth'] },
  { id: 'debtToEquity', label: 'Debt to equity', code: 'D/E', unit: 'x', group: 'Balance sheet', aliases: ['debt equity', 'debt / equity', 'de ratio', 'leverage'] },
  { id: 'currentRatio', label: 'Current ratio', code: 'Current ratio', unit: 'x', group: 'Balance sheet', aliases: ['current assets to liabilities'] },
  { id: 'quickRatio', label: 'Quick ratio', code: 'Quick ratio', unit: 'x', group: 'Balance sheet', aliases: ['acid test'] },
  { id: 'beta', label: 'Beta', code: 'Beta', unit: 'x', group: 'Balance sheet', aliases: ['beta'] },
  { id: 'promoter', label: 'Promoter holding', code: 'Promoter', unit: 'pct', group: 'Ownership', aliases: ['promoter stake', 'promoters'] },
  { id: 'fii', label: 'FII holding', code: 'FII', unit: 'pct', group: 'Ownership', aliases: ['fii stake', 'foreign holding'] },
  { id: 'dividendYield', label: 'Dividend yield', code: 'Div yield', unit: 'pct', group: 'Ownership', aliases: ['dividend', 'div yield', 'yield'] },
  { id: 'verdict', label: 'Our score', code: 'Score', unit: 'score', group: 'Scores', aliases: ['verdict', 'tradealgo score'] },
  { id: 'overall', label: 'Overall score', code: 'Overall', unit: 'score', group: 'Scores', aliases: ['overall score', 'insights score', 'insights overall'] },
  { id: 'buffett', label: 'Buffett score', code: 'Buffett', unit: 'score', group: 'Scores', aliases: ['buffett'] },
  { id: 'lynch', label: 'Lynch score', code: 'Lynch', unit: 'score', group: 'Scores', aliases: ['peter lynch', 'lynch'] },
  { id: 'graham', label: 'Graham score', code: 'Graham', unit: 'score', group: 'Scores', aliases: ['benjamin graham', 'graham'] },
  { id: 'tech', label: 'Technical score', code: 'Technical', unit: 'score', group: 'Scores', aliases: ['tech score', 'technical'] },
];

export const METRIC_DEFS: MetricDef[] = DEFS;

const GETS: Record<string, Metric['get']> = {
  price: (stock) => stock.price,
  marketCap: (stock) => (stock.marketCap == null ? null : stock.marketCap / 1e7),
  avgVolume: (stock) => stock.metrics?.avgVolume ?? null,
  pe: (stock) => stock.metrics?.pe ?? null,
  pb: (stock) => stock.metrics?.pb ?? null,
  ps: (stock) => stock.metrics?.ps ?? null,
  peg: (stock) => stock.metrics?.peg ?? null,
  eps: (stock) => stock.metrics?.eps ?? null,
  bookValue: (stock) => stock.metrics?.bookValue ?? null,
  highDistance: (stock) => {
    const high = stock.metrics?.fiftyTwoWeekHigh;
    return high && high > 0 ? ((stock.price - high) / high) * 100 : null;
  },
  lowDistance: (stock) => {
    const low = stock.metrics?.fiftyTwoWeekLow;
    return low && low > 0 ? ((stock.price - low) / low) * 100 : null;
  },
  upside: (stock) => {
    const target = stock.metrics?.targetMean;
    return target && stock.price > 0 ? ((target - stock.price) / stock.price) * 100 : null;
  },
  roe: (stock) => stock.metrics?.roe ?? null,
  roce: (stock) => stock.metrics?.roce ?? null,
  roa: (stock) => stock.metrics?.roa ?? null,
  netMargin: (stock) => stock.metrics?.netMargin ?? null,
  operatingMargin: (stock) => stock.metrics?.operatingMargin ?? null,
  grossMargin: (stock) => stock.metrics?.grossMargin ?? null,
  revenueGrowth: (stock) => stock.metrics?.revenueGrowth ?? null,
  profitGrowth: (stock) => stock.metrics?.earningsGrowth ?? stock.metrics?.growth ?? null,
  debtToEquity: (stock) => stock.metrics?.debtToEquity ?? null,
  currentRatio: (stock) => stock.metrics?.currentRatio ?? null,
  quickRatio: (stock) => stock.metrics?.quickRatio ?? null,
  beta: (stock) => stock.metrics?.beta ?? null,
  promoter: (stock) => stock.metrics?.promoterHolding ?? null,
  fii: (stock) => stock.metrics?.fiiHolding ?? null,
  dividendYield: (stock) => stock.metrics?.dividendYield ?? null,
  verdict: (stock) => (stock.verdict ? stock.verdict.score : null),
  // Filled per row by CustomScreener from the shared Insights overall-score builder.
  overall: () => null,
  buffett: (stock) => stock.screens?.buffett?.score ?? null,
  lynch: (stock) => stock.screens?.lynch?.score ?? null,
  graham: (stock) => stock.screens?.graham?.score ?? null,
  tech: (_stock, tech) => tech?.techScore ?? null,
};

export const METRICS: Metric[] = DEFS.map((def) => ({
  ...def,
  get: GETS[def.id] ?? (() => null),
}));

export const METRIC_BY_ID = new Map(METRICS.map((metric) => [metric.id, metric]));

export function unitText(unit: Unit): string {
  if (unit === 'pct') return '%';
  if (unit === 'x') return 'x';
  if (unit === 'cr') return 'cr';
  if (unit === 'rs') return '₹';
  return '';
}

export function metricNames(metric: MetricDef): string[] {
  return [metric.label, metric.code, ...metric.aliases];
}

export function formatMetric(metric: MetricDef | undefined, value: number | null): string {
  if (!metric || value == null || !Number.isFinite(value)) return '—';
  if (metric.unit === 'pct') return `${value.toFixed(2)}%`;
  if (metric.unit === 'x') return `${value.toFixed(2)}x`;
  if (metric.unit === 'score') return value.toFixed(0);
  if (metric.unit === 'number') return Math.round(value).toLocaleString('en-IN');
  if (metric.unit === 'cr') return `₹${Math.round(value).toLocaleString('en-IN')} cr`;
  return fmt(value);
}
