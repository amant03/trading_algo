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

/** Chart series colours: cobalt ratio line on a pale cobalt bar tint, with
 *  amber/teal for the margin lines and a grey dashed median. The API in
 *  frontend/api/chart.ts carries the same values for live payloads. */
export const CHART_LINE = '#1f4ed8';
export const CHART_BAR = 'rgba(31, 78, 216, 0.16)';
export const CHART_BAR_ACTIVE = 'rgba(31, 78, 216, 0.34)';
export const CHART_OPM = '#b45309';
export const CHART_NPM = '#0d7568';
export const CHART_MEDIAN = '#78808c';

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
    // A results restatement can land weeks after the quarter, which would draw two overlapping bars.
    const plotted = style.kind === 'bar' ? collapseClosePoints(points, 45 * 86_400_000) : points;
    out.push({ metric, label, points: plotted, ...style });
  }
  return out;
}

const SERIES_LABELS: Record<string, string> = {
  'Price to Earning': 'P/E',
  'Price to book value': 'P/B',
  'EV Multiple': 'EV/EBITDA',
  'Market Cap to Sales': 'Mkt Cap / Sales',
  GPM: 'GPM %',
  OPM: 'OPM %',
  NPM: 'NPM %',
};

const MEDIAN_LABELS: Record<string, string> = {
  'Median PE': 'Median P/E',
  'Median PBV': 'Median P/B',
  'Median EV Multiple': 'Median EV/EBITDA',
  'Median Market Cap to Sales': 'Median Mkt Cap / Sales',
};

/** Short display label: ratios use their market names, the median carries its level. */
export function seriesLabel(item: ChartSeries): string {
  if (item.metric.startsWith('Median')) {
    const base = MEDIAN_LABELS[item.metric] ?? item.metric;
    const last = item.points[item.points.length - 1];
    return last ? `${base} ${formatTooltipNumber(last.v)}` : item.label;
  }
  return SERIES_LABELS[item.metric] ?? item.label;
}

export function axisTitle(series: ChartSeries[], axis: 'left' | 'right'): string {
  const first =
    series.find((item) => item.axis === axis && item.kind !== 'median') ?? series.find((item) => item.axis === axis);
  if (!first || first.kind === 'median') return '';
  if (
    axis === 'right' &&
    series.some((item) => item.axis === 'right' && (item.metric === 'GPM' || item.metric === 'OPM' || item.metric === 'NPM'))
  ) {
    return 'Margin %';
  }
  return seriesLabel(first);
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
  return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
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
  if (Math.abs(v - Math.round(v)) < 1e-6) return String(Math.round(v));
  const decimals = abs >= 1 ? 1 : 2;
  return v.toFixed(decimals).replace(/\.?0+$/, '');
}

export interface TooltipColumn {
  metric: string;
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
      metric: item.metric,
      label: seriesLabel(item),
      value: formatTooltipNumber(point.v),
      headline: columns.length === 0,
    });
  }
  return columns;
}

interface ScaleCandidate {
  scale: ChartScale;
  intervals: number;
  padding: number;
}

function roundTicks(min: number, step: number, intervals: number): number[] {
  const ticks: number[] = [];
  for (let i = 0; i <= intervals; i += 1) {
    const value = Number((min + step * i).toPrecision(12));
    ticks.push(value === 0 ? 0 : value);
  }
  return ticks;
}

function niceSteps(span: number): number[] {
  const exp = Math.floor(Math.log10(Math.max(span, 1e-9)));
  const out = new Set<number>();
  for (let e = exp - 2; e <= exp + 2; e += 1) {
    for (const n of [1, 2, 2.5, 5]) out.add(Number((n * 10 ** e).toPrecision(12)));
  }
  return [...out].sort((a, b) => a - b);
}

function valuesOf(series: ChartSeries[], axis: 'left' | 'right'): number[] {
  const values: number[] = [];
  for (const item of series) {
    if (item.axis !== axis) continue;
    for (const point of item.points) values.push(point.v);
  }
  return values;
}

/** Nice scale candidates with a bounded tick count. EPS bars are lifted off
 *  zero (near 80% of the low); sales and book value bars start at 0. */
function scaleCandidates(domain: { min: number; max: number }): ScaleCandidate[] {
  const span = domain.max - domain.min;
  if (!(span > 0)) return [];
  const out: ScaleCandidate[] = [];
  for (const step of niceSteps(span)) {
    const lo = Math.floor(domain.min / step + 1e-9) * step;
    const hi = Math.ceil(domain.max / step - 1e-9) * step;
    if (!(hi > lo)) continue;
    const intervals = Math.round((hi - lo) / step);
    if (intervals < 2 || intervals > 8) continue;
    const padding = (domain.min - lo + (hi - domain.max)) / span;
    out.push({
      scale: {
        min: Number(lo.toPrecision(12)),
        max: Number(hi.toPrecision(12)),
        ticks: roundTicks(lo, step, intervals),
      },
      intervals,
      padding,
    });
  }
  return out;
}

function axisDomain(series: ChartSeries[], axis: 'left' | 'right'): { min: number; max: number } | null {
  const values = valuesOf(series, axis);
  if (!values.length) return null;
  const dataMin = Math.min(...values);
  const dataMax = Math.max(...values);
  const eps = axis === 'left' && series.some((item) => item.axis === 'left' && item.metric === 'EPS');
  const margin =
    axis === 'right' &&
    series.some(
      (item) => item.axis === 'right' && (item.metric === 'GPM' || item.metric === 'OPM' || item.metric === 'NPM'),
    );

  if (eps && dataMin >= 0) {
    const floor = dataMin * 0.8;
    return { min: floor, max: Math.max(dataMax * 1.02, floor + 1e-6) };
  }
  if (margin && dataMin >= -25 && dataMin >= 0 && dataMax <= 100 && dataMax >= 80) {
    return { min: 0, max: 100 };
  }
  if (axis === 'left' && dataMin >= 0) {
    return { min: 0, max: dataMax === 0 ? 1 : dataMax * 1.05 };
  }
  if (margin && dataMin < -25) {
    return { min: 0, max: Math.max(dataMax, 0) * 1.05 || 1 };
  }
  const span = dataMax - dataMin || Math.abs(dataMax) || 1;
  return { min: dataMin - span * 0.08, max: dataMax + span * 0.06 };
}

function pickScale(candidates: ScaleCandidate[], target: number): ScaleCandidate | null {
  let best: ScaleCandidate | null = null;
  let bestScore = Infinity;
  for (const candidate of candidates) {
    const score = Math.abs(candidate.intervals - target) * 0.6 + candidate.padding * 0.8;
    if (score < bestScore) {
      best = candidate;
      bestScore = score;
    }
  }
  return best;
}

/** Single-axis nice scale with about `targetIntervals` grid steps. */
export function scaleFor(series: ChartSeries[], axis: 'left' | 'right', targetIntervals = 5): ChartScale | null {
  const domain = axisDomain(series, axis);
  if (!domain) return null;
  const picked = pickScale(scaleCandidates(domain), targetIntervals);
  if (picked) return picked.scale;
  return { min: domain.min, max: domain.max, ticks: [domain.min, domain.max] };
}

/** Left and right scales share a tick count when a nice pair exists, so every
 *  gridline lines up on both axes. Otherwise each axis keeps its nicest ticks. */
export function pairedScales(
  series: ChartSeries[],
  targetIntervals = 5,
): { left: ChartScale | null; right: ChartScale | null } {
  const leftDomain = axisDomain(series, 'left');
  const rightDomain = axisDomain(series, 'right');
  const leftCands = leftDomain ? scaleCandidates(leftDomain) : [];
  const rightCands = rightDomain ? scaleCandidates(rightDomain) : [];
  const leftBest = pickScale(leftCands, targetIntervals);
  const rightBest = pickScale(rightCands, targetIntervals);
  if (leftBest && rightBest) {
    let pair: { left: ScaleCandidate; right: ScaleCandidate; score: number } | null = null;
    for (const left of leftCands) {
      for (const right of rightCands) {
        if (left.intervals !== right.intervals) continue;
        const intervals = left.intervals;
        if (intervals < 3 || intervals > 7) continue;
        const score = Math.abs(intervals - targetIntervals) * 1.2 + (left.padding + right.padding) * 0.5;
        if (!pair || score < pair.score) pair = { left, right, score };
      }
    }
    if (pair && pair.score < 1.8) return { left: pair.left.scale, right: pair.right.scale };
  }
  return {
    left: leftBest ? leftBest.scale : null,
    right: rightBest ? rightBest.scale : null,
  };
}

export function axisDates(t0: number, t1: number, count = 8): number[] {
  if (!(t1 > t0)) return [t0];
  const dates: number[] = [];
  const steps = Math.max(2, count);
  for (let i = 0; i < steps; i += 1) dates.push(t0 + ((t1 - t0) * i) / (steps - 1));
  return dates;
}

export interface AxisTick {
  t: number;
  label: string;
}

const DAY_MS = 86_400_000;

function monthTicks(t0: number, t1: number, stepMonths: number, maxTicks: number, spanDays: number): AxisTick[] {
  const start = new Date(t0);
  let total = start.getUTCFullYear() * 12 + start.getUTCMonth();
  const rem = ((total % stepMonths) + stepMonths) % stepMonths;
  if (rem !== 0) total += stepMonths - rem;
  let t = Date.UTC(Math.floor(total / 12), total % 12, 1);
  const out: AxisTick[] = [];
  for (let guard = 0; guard < 400 && t <= t1; guard += 1) {
    if (t >= t0) {
      const d = new Date(t);
      let label: string;
      if (stepMonths >= 12) label = String(d.getUTCFullYear());
      else if (spanDays > 730) label = `${MONTHS[d.getUTCMonth()]} ${String(d.getUTCFullYear()).slice(-2)}`;
      else label = `${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
      out.push({ t, label });
      if (out.length > maxTicks) return out;
    }
    total += stepMonths;
    t = Date.UTC(Math.floor(total / 12), total % 12, 1);
  }
  return out;
}

/** Calendar-aligned x-axis ticks: day steps for a month, month steps for a
 *  year or two, half-years for three years, and Jan year marks for long ranges. */
export function axisTicks(t0: number, t1: number, maxTicks = 6): AxisTick[] {
  if (!(t1 > t0)) return [{ t: t0, label: formatAxisDate(t0) }];
  const max = Math.max(2, Math.floor(maxTicks));
  const spanDays = (t1 - t0) / DAY_MS;
  if (spanDays <= 70) {
    const stepDays = [2, 5, 7, 14, 21, 30].find((step) => spanDays / step <= max) ?? 30;
    const stepMs = stepDays * DAY_MS;
    const first = Math.ceil(t0 / stepMs) * stepMs;
    const ticks: AxisTick[] = [];
    for (let i = 0; i < 40; i += 1) {
      const t = first + i * stepMs;
      if (t > t1) break;
      const d = new Date(t);
      ticks.push({ t, label: `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}` });
    }
    if (ticks.length >= 2) return ticks;
  }
  for (const step of [1, 2, 3, 6, 12, 24, 60, 120, 240, 600]) {
    const ticks = monthTicks(t0, t1, step, max, spanDays);
    if (ticks.length >= 2 && ticks.length <= max) return ticks;
  }
  return axisDates(t0, t1, Math.min(4, max)).map((t) => ({ t, label: formatAxisDate(t) }));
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

  const line = (key: 'pe' | 'pb' | 'evEbitda' | 'mcapSales'): ChartPoint[] =>
    data.ratios[key].points.filter((point) => within(point.t, last, days)).map((point) => ({ t: point.t, v: point.v }));

  const years = data.years
    .map((year) => ({ year, t: yearMillis(year, last) }))
    .filter((row): row is { year: FundamentalYear; t: number } => row.t != null && within(row.t, last, days));

  const out: ChartSeries[] = [];
  if (chart === 'pe') {
    const points = line('pe');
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
    const points = line('pb');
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
    const points = line('evEbitda');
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
    const points = line('mcapSales');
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
