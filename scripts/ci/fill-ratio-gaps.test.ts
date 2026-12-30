import assert from 'node:assert/strict';
import { auditRatioGaps, fillRatioGaps, isMissingGrowth } from './fill-ratio-gaps.ts';

const emptyGrowth = {
  symbol: 'GVT&D',
  financials: {
    defaultView: 'consolidated',
    views: {
      consolidated: {
        ranges: [
          { label: 'Compounded Sales Growth', y10: null, y5: null, y3: null, y1: null, ttm: null },
          { label: 'Compounded Profit Growth', y10: null, y5: null, y3: null, y1: null, ttm: null },
        ],
        derived: { revenueGrowth: null, earningsGrowth: null },
      },
    },
  },
  metrics: { revenueGrowth: 12, earningsGrowth: null },
};

assert.equal(isMissingGrowth(emptyGrowth), true);

const fullGrowth = {
  symbol: 'TCS',
  financials: {
    defaultView: 'consolidated',
    views: {
      consolidated: {
        ranges: [
          { label: 'Compounded Sales Growth', y1: 8.2, y3: 10, y5: 11 },
          { label: 'Compounded Profit Growth', y1: 9.1, y3: 10, y5: 12 },
        ],
      },
    },
  },
};

assert.equal(isMissingGrowth(fullGrowth), false);

const analysis = {
  stocks: {
    'GVT&D': structuredClone(emptyGrowth),
    TCS: structuredClone(fullGrowth),
  },
};

const artifact = {
  generatedAt: '2026-12-30T00:00:00.000Z',
  data: {
    'GVT&D': {
      symbol: 'GVT&D',
      asOf: '2026',
      fetchedAt: '2026-12-30T00:00:00.000Z',
      version: 3,
      view: 'consolidated' as const,
      cards: [
        {
          key: 'sales growth',
          label: 'Sales Growth',
          unit: 'pct' as const,
          chartUnit: 'cr' as const,
          value: 60.92,
          y1: 60.92,
          y3: null,
          y5: null,
          ttm: null,
          series: [],
          info: null,
        },
        {
          key: 'profit growth',
          label: 'Profit Growth',
          unit: 'pct' as const,
          chartUnit: 'cr' as const,
          value: 39.31,
          y1: 39.31,
          y3: null,
          y5: null,
          ttm: null,
          series: [],
          info: null,
        },
      ],
      essentials: [
        { key: 'p e', label: 'P/E', value: '123.4' },
        { key: 'market cap', label: 'Market Cap', value: '₹ 1,23,456 Cr.' },
      ],
    },
  },
};

assert.deepEqual(auditRatioGaps(analysis), ['GVT&D']);
const result = fillRatioGaps(analysis, artifact);
assert.deepEqual(result.updated, ['GVT&D']);
assert.deepEqual(result.stillMissing, []);
const stock = analysis.stocks['GVT&D'] as unknown as {
  metrics: Record<string, number | null>;
  financials: {
    views: { consolidated: { ranges: Array<{ label: string; y1: number | null }> } };
    finology: { view?: string };
  };
};
const ranges = stock.financials.views.consolidated.ranges;
assert.equal(ranges.find((r) => /sales growth/i.test(r.label))?.y1, 60.92);
assert.equal(ranges.find((r) => /profit growth/i.test(r.label))?.y1, 39.31);
assert.equal(stock.metrics.revenueGrowth, 60.9);
assert.equal(stock.metrics.earningsGrowth, 39.3);
assert.equal(stock.metrics.growth, 39.3);
assert.equal(stock.financials.finology.view, 'consolidated');

console.log('fill-ratio-gaps: ok');
