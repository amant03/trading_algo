import type { FundamentalSeries, FundamentalYear } from './fundamentalSeries';

/** Charts on a Screener company page, in the same series order the page requests. */
export type ScreenerChartId = 'pe' | 'pb' | 'salesMargin' | 'evEbitda' | 'mcapSales';

export const SCREENER_CHARTS: Record<ScreenerChartId, { label: string; query: string }> = {
  pe: { label: 'P/E', query: 'Price to Earning-Median PE-EPS' },
  pb: { label: 'P/B', query: 'Price to book value-Median PBV-Book value' },
  salesMargin: { label: 'Sales & Margin', query: 'GPM-OPM-NPM-Quarter Sales' },
  evEbitda: { label: 'EV/EBITDA', query: 'EV Multiple-Median EV Multiple-EBITDA' },
  mcapSales: { label: 'Mkt Cap / Sales', query: 'Market Cap to Sales-Median Market Cap to Sales-Sales' },
};

export const SCREENER_RANGES = [
  { id: '1m', label: '1M', days: 30 },
  { id: '6m', label: '6M', days: 180 },
  { id: '1y', label: '1Yr', days: 365 },
  { id: '3y', label: '3Yr', days: 1095 },
  { id: '5y', label: '5Yr', days: 1825 },
  { id: '10y', label: '10Yr', days: 3652 },
  { id: 'max', label: 'Max', days: 10000 },
] as const;

export type ScreenerRangeId = (typeof SCREENER_RANGES)[number]['id'];

const DAY_SET = new Set<number>(SCREENER_RANGES.map((range) => range.days));

export function isScreenerChartId(value: string): value is ScreenerChartId {
  return Object.prototype.hasOwnProperty.call(SCREENER_CHARTS, value);
}

export function isScreenerDays(value: number): boolean {
  return DAY_SET.has(value);
}

/** Screener light-theme chart colours (skeleton.css). */
export const CHART_LINE = 'hsl(243, 93%, 67%)';
export const CHART_BAR = 'hsl(225, 90%, 88%)';
export const CHART_BAR_ACTIVE = 'hsl(243, 72%, 63%)';
export const CHART_OPM = '#f08c00';
export const CHART_NPM = '#0ea5a0';
export const CHART_MEDIAN = 'hsl(0, 0%, 70%)';

const BAR_METRICS = new Set(['EPS', 'Quarter Sales', 'Sales', 'Book value', 'EBITDA', 'Quarter EBITDA']);

export interface ChartPoint {
  /** UTC midnight, milliseconds. */
  t: number;
  v: number;
}

export interface ChartSeries {
  metric: string;
  label: string;
  points: ChartPoint[];
  axis: 'left' | 'right';
  kind: 'bar' | 'line' | 'median';
  color: string;
}

export interface ChartScale {
  min: number;
  max: number;
  ticks: number[];
}

export interface ScreenerSearchHit {
  id: number;
  url: string;
}

export interface ScreenerDataset {
  metric?: string;
  label?: string;
  values?: unknown;
}

export interface ScreenerChartPayload {
  symbol: string;
  chart: ScreenerChartId;
  days: number;
  source: 'screener.in';
  fetchedAt: string;
  confidence: 'high';
  companyId: number;
  consolidated: boolean;
  series: ChartSeries[];
}

export function matchScreenerCompany(
  symbol: string,
  hits: ScreenerSearchHit[],
): { id: number; consolidated: boolean } | null {
  const sym = symbol.trim().toLowerCase();
  if (!sym) return null;
  const standalone = `/company/${sym}/`;
  const consolidated = `/company/${sym}/consolidated/`;
  const hit = hits.find((row) => {
    const url = row.url.trim().toLowerCase();
    return url === standalone || url === consolidated;
  });
  if (!hit || !Number.isFinite(hit.id)) return null;
  return { id: hit.id, consolidated: hit.url.trim().toLowerCase() === consolidated };
}

function styleFor(metric: string): Pick<ChartSeries, 'axis' | 'kind' | 'color'> {
  if (metric.startsWith('Median')) return { axis: 'right', kind: 'median', color: CHART_MEDIAN };
  if (metric === 'OPM') return { axis: 'right', kind: 'line', color: CHART_OPM };
  if (metric === 'NPM') return { axis: 'right', kind: 'line', color: CHART_NPM };
  if (BAR_METRICS.has(metric)) return { axis: 'left', kind: 'bar', color: CHART_BAR };
  return { axis: 'right', kind: 'line', color: CHART_LINE };
}

export function collapseClosePoints(points: ChartPoint[], gapMs: number): ChartPoint[] {
  const out: ChartPoint[] = [];
  for (const point of points) {
    const prev = out[out.length - 1];
    if (prev && point.t - prev.t < gapMs) out[out.length - 1] = point;
    else out.push(point);
  }
  return out;
}

function parseTime(value: unknown): number | null {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}/.test(value)) return null;
  const t = Date.parse(`${value.slice(0, 10)}T00:00:00Z`);
  return Number.isFinite(t) ? t : null;
}

function parseValue(value: unknown): number | null {
  const n = typeof value === 'number' ? value : typeof value === 'string' ? Number(value) : NaN;
  return Number.isFinite(n) ? n : null;
}

/** Put series in the order the chart button asked for, which is also the legend and tooltip order. */
export function orderSeries(series: ChartSeries[], query: string): ChartSeries[] {
  const order = query.split('-');
  return [...series].sort((a, b) => {
    const ai = order.indexOf(a.metric);
    const bi = order.indexOf(b.metric);
    return (ai < 0 ? order.length : ai) - (bi < 0 ? order.length : bi);
  });
}

/** Normalise the JSON from `/api/company/{id}/chart/`. Median levels arrive as strings. */
export function parseScreenerDatasets(raw: ScreenerDataset[]): ChartSeries[] {
  const out: ChartSeries[] = [];
  for (const row of raw) {
    const metric = typeof row.metric === 'string' ? row.metric : '';
    const label = typeof row.label === 'string' && row.label ? row.label : metric;
    if (!metric || !Array.isArray(row.values)) continue;
    const points: ChartPoint[] = [];
    for (const pair of row.values) {
      if (!Array.isArray(pair)) continue;
      const t = parseTime(pair[0]);
      const v = parseValue(pair[1]);
      if (t == null || v == null) continue;
      points.push({ t, v });
    }
    points.sort((a, b) => a.t - b.t);
    if (!points.length) continue;
    const style = styleFor(metric);
    // A results restatement lands a day after the quarter, which would draw two bars on top of each other.
    const plotted = style.kind === 'bar' ? collapseClosePoints(points, 14 * 86_400_000) : points;
    out.push({ metric, label, points: plotted, ...style });
  }
  return out;
}

export function axisTitle(series: ChartSeries[], axis: 'left' | 'right'): string {
  const first = series.find((item) => item.axis === axis);
  if (!first) return '';
  if (first.metric === 'GPM') return 'Margin %';
  return first.label;
}

/** Last point on or before `t`, the way a quarterly bar is read against a weekly ratio. */
export function pointAsOf(points: ChartPoint[], t: number): ChartPoint | null {
  let hit: ChartPoint | null = null;
  for (const point of points) {
    if (point.t > t) break;
    hit = point;
  }
  return hit;
}

export function nearestPoint(points: ChartPoint[], t: number): ChartPoint | null {
  if (!points.length) return null;
  let best = points[0];
  let bestDist = Math.abs(best.t - t);
  for (let i = 1; i < points.length; i += 1) {
    const dist = Math.abs(points[i].t - t);
    if (dist < bestDist) {
      best = points[i];
      bestDist = dist;
    }
  }
  return best;
}

export function timeBounds(series: ChartSeries[]): { t0: number; t1: number } | null {
  let t0 = Infinity;
  let t1 = -Infinity;
  for (const item of series) {
    for (const point of item.points) {
      if (point.t < t0) t0 = point.t;
      if (point.t > t1) t1 = point.t;
    }
  }
  if (!Number.isFinite(t0) || !(t1 > t0)) return null;
  return { t0, t1 };
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export function formatTooltipDate(t: number): string {
  const d = new Date(t);
  const dd = String(d.getUTCDate()).padStart(2, '0');
  const mon = MONTHS[d.getUTCMonth()].toUpperCase();
  const yy = String(d.getUTCFullYear()).slice(-2);
  return `${dd} ${mon} ${yy}`;
}

export function formatAxisDate(t: number): string {
  const d = new Date(t);
  return `${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
}

/** Tooltip numbers keep Screener's precision: 22.6, 136.19, 65799. */
export function formatTooltipNumber(v: number): string {
  if (!Number.isFinite(v)) return '—';
  const abs = Math.abs(v);
  if (abs >= 1000) {
    const rounded = Math.abs(v - Math.round(v)) < 0.05 ? Math.round(v) : Math.round(v * 10) / 10;
    return String(rounded);
  }
  if (Math.abs(v - Math.round(v)) < 1e-6) return String(Math.round(v));
  return v
    .toFixed(2)
    .replace(/(\.\d*?)0+$/, '$1')
    .replace(/\.$/, '');
}

export function formatAxisNumber(v: number): string {
  if (!Number.isFinite(v)) return '';
  const abs = Math.abs(v);
  const sign = v < 0 ? '-' : '';
  if (abs >= 1e12) return `${sign}${(abs / 1e12).toFixed(1)}T`;
  if (abs >= 1e9) return `${sign}${(abs / 1e9).toFixed(1)}B`;
  if (abs >= 1e6) return `${sign}${(abs / 1e6).toFixed(1)}M`;
  if (abs >= 1000) return Math.round(v).toLocaleString('en-IN');
  if (Math.abs(v - Math.round(v)) < 1e-6) return Math.round(v).toLocaleString('en-IN');
  return abs >= 10 ? v.toFixed(1) : v.toFixed(2);
}

export interface TooltipColumn {
  label: string;
  value: string;
  headline: boolean;
}

/** Columns under the hovered date. The median is omitted; the first line is the headline. */
export function tooltipColumns(series: ChartSeries[], t: number): TooltipColumn[] {
  const columns: TooltipColumn[] = [];
  for (const item of series) {
    if (item.kind === 'median') continue;
    const point = pointAsOf(item.points, t);
    if (!point) continue;
    columns.push({
      label: item.label,
      value: formatTooltipNumber(point.v),
      headline: columns.length === 0,
    });
  }
  return columns;
}

function niceStep(span: number, target: number): number {
  const rough = span / Math.max(1, target);
  if (!(rough > 0)) return 1;
  const pow = 10 ** Math.floor(Math.log10(rough));
  const fraction = rough / pow;
  const nice = fraction <= 1.5 ? 1 : fraction <= 3 ? 2 : fraction <= 7 ? 5 : 10;
  return nice * pow;
}

function tickList(min: number, max: number, step: number): number[] {
  const count = Math.round((max - min) / step);
  const ticks: number[] = [];
  const places = step >= 1 ? 0 : Math.min(4, Math.ceil(-Math.log10(step)));
  for (let i = 0; i <= count && ticks.length < 12; i += 1) {
    const value = min + step * i;
    ticks.push(Number(value.toFixed(places)));
  }
  return ticks;
}

function valuesOf(series: ChartSeries[], axis: 'left' | 'right'): number[] {
  const values: number[] = [];
  for (const item of series) {
    if (item.axis !== axis) continue;
    for (const point of item.points) values.push(point.v);
  }
  return values;
}

/** Y scale. EPS bars are lifted off zero (Screener floors them near 80% of the low). Sales bars start at 0. */
export function scaleFor(series: ChartSeries[], axis: 'left' | 'right'): ChartScale | null {
  const values = valuesOf(series, axis);
  if (!values.length) return null;
  const dataMin = Math.min(...values);
  const dataMax = Math.max(...values);
  const eps = axis === 'left' && series.some((item) => item.axis === 'left' && item.metric === 'EPS');
  const margin =
    axis === 'right' && series.some((item) => item.metric === 'GPM' || item.metric === 'OPM' || item.metric === 'NPM');

  if (eps && dataMin >= 0) {
    const floor = dataMin * 0.8;
    const stepGuess = niceStep(Math.max(1, dataMax - floor), 8);
    const ceil = Math.ceil((dataMax * 1.02) / stepGuess) * stepGuess;
    const step = niceStep(Math.max(stepGuess, ceil - floor), 8);
    const ticks: number[] = [];
    const first = Math.ceil(floor / step) * step;
    if (first - floor > step * 0.35) ticks.push(Number(floor.toFixed(2)));
    for (const tick of tickList(first, ceil, step)) ticks.push(tick);
    return { min: floor, max: ceil, ticks };
  }

  if (margin && dataMin >= -25 && dataMin >= 0 && dataMax <= 100 && dataMax >= 80) {
    return { min: 0, max: 100, ticks: tickList(0, 100, 10) };
  }

  let min = dataMin;
  let max = dataMax;
  if (axis === 'left' && dataMin >= 0) {
    min = 0;
    max = dataMax === 0 ? 1 : dataMax * 1.05;
  } else if (margin && dataMin < -25) {
    min = 0;
    max = Math.max(dataMax, 0) * 1.05 || 1;
  } else {
    const span = dataMax - dataMin || Math.abs(dataMax) || 1;
    min = dataMin - span * 0.08;
    max = dataMax + span * 0.06;
  }
  if (!(max > min)) max = min + 1;
  const step = niceStep(max - min, axis === 'left' ? 8 : 7);
  const niceMin = Math.floor(min / step) * step;
  const niceMax = Math.ceil(max / step) * step;
  return { min: niceMin, max: niceMax, ticks: tickList(niceMin, niceMax, step) };
}

export function axisDates(t0: number, t1: number, count = 8): number[] {
  if (!(t1 > t0)) return [t0];
  const dates: number[] = [];
  const steps = Math.max(2, count);
  for (let i = 0; i < steps; i += 1) dates.push(t0 + ((t1 - t0) * i) / (steps - 1));
  return dates;
}

function within(t: number, last: number, days: number): boolean {
  if (days >= 10000) return true;
  return t >= last - days * 86_400_000;
}

function pushSeries(out: ChartSeries[], metric: string, label: string, points: ChartPoint[]): void {
  if (points.length) out.push({ metric, label, points, ...styleFor(metric) });
}

function yearMillis(year: FundamentalYear, lastTs: number): number | null {
  if (year.date === 'TTM') return lastTs;
  return parseTime(year.date);
}

/**
 * Annual statements + price history, drawn with the same series roles as Screener.
 * Used for US listings (no Screener page) and as a fallback when the chart feed is down.
 * Sales stay in the statement's own unit (crore for India, dollars for the US feed).
 */
export function chartFromFundamentalSeries(
  data: FundamentalSeries,
  chart: ScreenerChartId,
  days: number,
): ChartSeries[] {
  const lastTs = data.price[data.price.length - 1]?.t ?? data.years[data.years.length - 1]?.date ?? 0;
  const last = typeof lastTs === 'number' ? lastTs : Date.parse(`${lastTs}T00:00:00Z`);
  if (!Number.isFinite(last)) return [];
  const money = (crore: number): number => (data.currency === 'USD' ? crore * 1e7 : crore);

  const line = (key: 'pe' | 'pb' | 'evEbitda' | 'mcapSales', metric: string, label: string): ChartPoint[] =>
    data.ratios[key].points.filter((point) => within(point.t, last, days)).map((point) => ({ t: point.t, v: point.v }));

  const years = data.years
    .map((year) => ({ year, t: yearMillis(year, last) }))
    .filter((row): row is { year: FundamentalYear; t: number } => row.t != null && within(row.t, last, days));

  const out: ChartSeries[] = [];
  if (chart === 'pe') {
    const points = line('pe', 'Price to Earning', 'P/E');
    pushSeries(out, 'Price to Earning', 'P/E', points);
    const avg = data.ratios.pe.avg5y;
    if (avg != null && points.length >= 2) {
      pushSeries(out, 'Median PE', `Median P/E = ${formatTooltipNumber(avg)}`, [
        { t: points[0].t, v: avg },
        { t: points[points.length - 1].t, v: avg },
      ]);
    }
    pushSeries(
      out,
      'EPS',
      'EPS',
      years
        .filter((row) => row.year.eps != null && row.year.eps > 0)
        .map((row) => ({ t: row.t, v: row.year.eps as number })),
    );
  } else if (chart === 'pb') {
    const points = line('pb', 'Price to book value', 'P/B');
    pushSeries(out, 'Price to book value', 'P/B', points);
    const avg = data.ratios.pb.avg5y;
    if (avg != null && points.length >= 2) {
      pushSeries(out, 'Median PBV', `Median P/B = ${formatTooltipNumber(avg)}`, [
        { t: points[0].t, v: avg },
        { t: points[points.length - 1].t, v: avg },
      ]);
    }
    pushSeries(
      out,
      'Book value',
      'Book value',
      years.flatMap((row) => {
        const shares = row.year.shares;
        if (row.year.netWorth == null || shares == null || shares <= 0) return [];
        const bv = (row.year.netWorth * 1e7) / shares;
        return bv > 0 ? [{ t: row.t, v: bv }] : [];
      }),
    );
  } else if (chart === 'salesMargin') {
    pushSeries(
      out,
      'OPM',
      'OPM %',
      years.flatMap((row) => (row.year.opm == null ? [] : [{ t: row.t, v: row.year.opm }])),
    );
    pushSeries(
      out,
      'NPM',
      'NPM %',
      years.flatMap((row) => (row.year.npm == null ? [] : [{ t: row.t, v: row.year.npm }])),
    );
    pushSeries(
      out,
      'Sales',
      'Sales',
      years.flatMap((row) => (row.year.sales == null ? [] : [{ t: row.t, v: money(row.year.sales) }])),
    );
  } else if (chart === 'evEbitda') {
    const points = line('evEbitda', 'EV Multiple', 'EV/EBITDA');
    pushSeries(out, 'EV Multiple', 'EV/EBITDA', points);
    const avg = data.ratios.evEbitda.avg5y;
    if (avg != null && points.length >= 2) {
      pushSeries(out, 'Median EV Multiple', `Median EV/EBITDA = ${formatTooltipNumber(avg)}`, [
        { t: points[0].t, v: avg },
        { t: points[points.length - 1].t, v: avg },
      ]);
    }
    pushSeries(
      out,
      'EBITDA',
      'EBITDA',
      years.flatMap((row) =>
        row.year.ebitda != null && row.year.ebitda > 0 ? [{ t: row.t, v: money(row.year.ebitda) }] : [],
      ),
    );
  } else {
    const points = line('mcapSales', 'Market Cap to Sales', 'Mkt Cap / Sales');
    pushSeries(out, 'Market Cap to Sales', 'Mkt Cap / Sales', points);
    const avg = data.ratios.mcapSales.avg5y;
    if (avg != null && points.length >= 2) {
      pushSeries(out, 'Median Market Cap to Sales', `Median Mkt Cap / Sales = ${formatTooltipNumber(avg)}`, [
        { t: points[0].t, v: avg },
        { t: points[points.length - 1].t, v: avg },
      ]);
    }
    pushSeries(
      out,
      'Sales',
      'Sales',
      years.flatMap((row) => (row.year.sales == null ? [] : [{ t: row.t, v: money(row.year.sales) }])),
    );
  }
  return out;
}
