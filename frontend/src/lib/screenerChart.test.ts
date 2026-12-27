import assert from 'node:assert/strict';
import { buildFundamentalSeries } from './fundamentalSeries.ts';
import {
  axisTicks,
  axisTitle,
  CHART_NPM,
  CHART_OPM,
  chartFromFundamentalSeries,
  formatAxisNumber,
  formatTooltipDate,
  formatTooltipNumber,
  matchScreenerCompany,
  orderSeries,
  pairedScales,
  parseScreenerDatasets,
  pointAsOf,
  scaleFor,
  SCREENER_CHARTS,
  seriesLabel,
  tooltipColumns,
} from './screenerChart.ts';
import type { HistoryRow, StockAnalysis } from '../types';

assert.equal(SCREENER_CHARTS.pe.query, 'Price to Earning-Median PE-EPS');
assert.equal(SCREENER_CHARTS.salesMargin.query, 'GPM-OPM-NPM-Quarter Sales');
assert.equal(SCREENER_CHARTS.evEbitda.query, 'EV Multiple-Median EV Multiple-EBITDA');
assert.equal(SCREENER_CHARTS.pb.query, 'Price to book value-Median PBV-Book value');
assert.equal(SCREENER_CHARTS.mcapSales.query, 'Market Cap to Sales-Median Market Cap to Sales-Sales');

const tcs = matchScreenerCompany('TCS', [
  { id: 3365, url: '/company/TCS/consolidated/' },
  { id: 3747, url: '/company/WSTCSTPAPR/consolidated/' },
]);
assert.deepEqual(tcs, { id: 3365, consolidated: true });
assert.equal(matchScreenerCompany('TCS', [{ id: 9, url: '/company/TCSL/consolidated/' }]), null);
assert.equal(matchScreenerCompany('m&m', [{ id: 4, url: '/company/M&M/' }])?.consolidated, false);

const parsed = parseScreenerDatasets([
  {
    metric: 'EPS',
    label: 'TTM EPS',
    values: [
      ['2022-01-12', 101.77],
      ['2026-10-08', 151.04],
    ],
  },
  {
    metric: 'Price to Earning',
    label: 'PE',
    values: [
      ['2021-12-17', 36.2],
      ['2025-08-29', 22.6],
      ['2026-12-11', 17.5],
    ],
  },
  {
    metric: 'Median PE',
    label: 'Median PE = 28.9',
    values: [
      ['2021-12-17', '28.9'],
      ['2026-12-11', '28.9'],
    ],
  },
]);
assert.equal(parsed[0].kind, 'bar');
assert.equal(parsed[0].axis, 'left');
assert.equal(parsed[1].kind, 'line');
assert.equal(parsed[1].axis, 'right');
assert.equal(parsed[2].kind, 'median');
assert.equal(parsed[2].points[0].v, 28.9);

const restated = parseScreenerDatasets([
  {
    metric: 'EPS',
    label: 'TTM EPS',
    values: [
      ['2022-04-11', 104.75],
      ['2022-04-12', 104.7],
      ['2022-07-08', 105.46],
    ],
  },
]);
assert.equal(restated[0].points.length, 2);
assert.equal(restated[0].points[0].v, 104.7);
assert.equal(restated[0].points[1].v, 105.46);

const restatedWeeksLater = parseScreenerDatasets([
  {
    metric: 'Book value',
    label: 'Book Value',
    values: [
      ['2023-04-20', 241.02],
      ['2023-07-12', 241.02],
      ['2023-07-29', 242.05],
      ['2023-10-12', 243.11],
    ],
  },
]);
assert.deepEqual(
  restatedWeeksLater[0].points.map((point) => point.v),
  [241.02, 242.05, 243.11],
  'restatements weeks apart collapse into one quarterly bar',
);

const peDay = Date.parse('2025-08-29T00:00:00Z');
const eps = pointAsOf(parsed[0].points, peDay);
assert.equal(eps?.v, 101.77);
const ordered = orderSeries(parsed, SCREENER_CHARTS.pe.query);
assert.deepEqual(
  ordered.map((series) => series.metric),
  ['Price to Earning', 'Median PE', 'EPS'],
);
const columns = tooltipColumns(ordered, peDay);
assert.deepEqual(
  columns.map((column) => column.label),
  ['P/E', 'TTM EPS'],
);
assert.equal(columns[0].metric, 'Price to Earning');
assert.equal(columns[0].headline, true);
assert.equal(columns[0].value, '22.6');
assert.equal(columns[1].value, '101.77');
assert.equal(formatTooltipDate(peDay), '29 Aug 2025');
assert.equal(formatTooltipNumber(136.19), '136.19');
assert.equal(formatTooltipNumber(65799), '65799');
assert.equal(formatTooltipNumber(100), '100');
assert.equal(formatAxisNumber(3.5), '3.5');
assert.equal(formatAxisNumber(4), '4');
assert.equal(formatAxisNumber(7.5), '7.5');
assert.equal(formatAxisNumber(150000), '1,50,000');
assert.equal(seriesLabel(ordered[0]), 'P/E');
assert.equal(seriesLabel(ordered[1]), 'Median P/E 28.9');
assert.equal(seriesLabel(ordered[2]), 'TTM EPS');
assert.equal(axisTitle(ordered, 'left'), 'TTM EPS');
assert.equal(axisTitle(ordered, 'right'), 'P/E');

const xTicks5y = axisTicks(Date.parse('2021-12-17T00:00:00Z'), Date.parse('2026-12-17T00:00:00Z'), 6);
assert.deepEqual(
  xTicks5y.map((tick) => tick.label),
  ['Jan 2022', 'Jan 2023', 'Jan 2024', 'Jan 2025', 'Jan 2026'],
);
const xTicks1m = axisTicks(Date.parse('2026-11-17T00:00:00Z'), Date.parse('2026-12-17T00:00:00Z'), 6);
assert.ok(xTicks1m.length >= 2 && xTicks1m.length <= 6);
assert.ok(xTicks1m.every((tick) => !tick.label.includes('2026')));
const xTicksLongShortData = axisTicks(
  Date.parse('2026-11-17T00:00:00Z'),
  Date.parse('2026-12-17T00:00:00Z'),
  6,
  true,
);
assert.ok(xTicksLongShortData.length >= 2);
assert.ok(
  xTicksLongShortData.every((tick) => tick.label.includes('2026')),
  'a long-range selection still shows the year when the stock has only weeks of history',
);
const paired = pairedScales(ordered);
assert.ok(paired.left && paired.right);
assert.ok(paired.left.min <= 101.77 && paired.left.max >= 151.04);
assert.ok(paired.right.min <= 17.5 && paired.right.max >= 36.2);

const epsScale = scaleFor(parsed, 'left');
assert.ok(epsScale);
assert.ok(epsScale.min < 101.77, 'EPS bars are lifted off zero');
assert.ok(epsScale.min > 70);
assert.ok(epsScale.max >= 151.04);

const sales = parseScreenerDatasets([
  {
    metric: 'GPM',
    label: 'GPM %',
    values: [
      ['2022-12-31', 100],
      ['2026-09-30', 100],
    ],
  },
  {
    metric: 'OPM',
    label: 'OPM %',
    values: [
      ['2022-12-31', 27.48],
      ['2026-09-30', 25.71],
    ],
  },
  {
    metric: 'NPM',
    label: 'NPM %',
    values: [
      ['2022-12-31', 20.06],
      ['2026-09-30', 19.04],
    ],
  },
  {
    metric: 'Quarter Sales',
    label: 'Quarter Sales',
    values: [
      ['2022-12-31', 48885],
      ['2026-09-30', 73188],
    ],
  },
]);
assert.equal(sales.find((series) => series.metric === 'OPM')?.color, CHART_OPM);
assert.equal(sales.find((series) => series.metric === 'NPM')?.color, CHART_NPM);
const salesScale = scaleFor(sales, 'left');
assert.equal(salesScale?.min, 0);
assert.ok((salesScale?.max ?? 0) >= 73188);
const marginScale = scaleFor(sales, 'right');
assert.equal(marginScale?.min, 0);
assert.equal(marginScale?.max, 100);
const salesPair = pairedScales(sales);
assert.ok(salesPair.left && salesPair.right);
assert.equal(salesPair.left.ticks.length, salesPair.right.ticks.length, 'aligned gridlines when nice pair exists');

const bank = {
  symbol: 'BANKX',
  price: 120,
  marketCap: 120_000_000_000,
  financials: {
    defaultView: 'consolidated',
    views: {
      consolidated: {
        exists: true,
        snapshot: { faceValue: 2, price: 120, marketCap: 120000 },
        pl: {
          years: ['2025-03-31', '2026-03-31', 'TTM'],
          rows: [
            { key: 'revenue', label: 'revenue', values: [1000, 1200, 1300] },
            { key: 'financing profit', label: 'financing profit', values: [200, 240, 260] },
            { key: 'financing margin', label: 'financing margin', values: [20, 20, 20] },
            { key: 'net profit', label: 'net profit', values: [100, 120, 130] },
            { key: 'eps', label: 'eps', values: [10, 12, 13] },
          ],
        },
        bs: {
          years: ['2025-03-31', '2026-03-31', '2026-09-30'],
          rows: [
            { key: 'equity capital', label: 'equity capital', values: [100, 100, 100] },
            { key: 'reserves', label: 'reserves', values: [900, 1000, 1100] },
            { key: 'borrowing', label: 'borrowing', values: [500, 600, 650] },
          ],
        },
      },
    },
  },
} as unknown as StockAnalysis;

const priceRows: HistoryRow[] = [
  { t: Date.parse('2025-03-31T00:00:00Z') / 1000, c: 100 },
  { t: Date.parse('2026-03-31T00:00:00Z') / 1000, c: 120 },
  { t: Date.parse('2026-09-30T00:00:00Z') / 1000, c: 130 },
];
const built = buildFundamentalSeries(bank, priceRows);
assert.ok(built);
const pe = chartFromFundamentalSeries(built, 'pe', 1825);
assert.ok(pe.some((series) => series.metric === 'EPS' && series.kind === 'bar' && series.points.length >= 2));
assert.ok(pe.some((series) => series.metric === 'Price to Earning' && series.points.length >= 2));
const margins = chartFromFundamentalSeries(built, 'salesMargin', 1825);
assert.ok(margins.some((series) => series.metric === 'Sales' && series.kind === 'bar'));
assert.ok(margins.some((series) => series.metric === 'OPM'));

console.log('screenerChart: ok');
