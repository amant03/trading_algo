import assert from 'node:assert/strict';
import {
  auditRatioGaps,
  fillRatioGaps,
  isMissingGrowth,
  sanitizeAnalysisMetrics,
} from './fill-ratio-gaps.ts';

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

// A symbol without financials gets a minimal consolidated view from its
// Finology entry instead of staying completely blank.
const bare = { stocks: { BARE: { symbol: 'BARE', name: 'Bare Ltd', metrics: {}, financials: null as never } } };
const art2 = {
  generatedAt: '2026-12-30T00:00:00.000Z',
  data: {
    BARE: {
      symbol: 'BARE',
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
          value: 18.5,
          y1: 18.5,
          y3: 12,
          y5: 9,
          ttm: null,
          series: [],
          info: null,
        },
        {
          key: 'profit growth',
          label: 'Profit Growth',
          unit: 'pct' as const,
          chartUnit: 'cr' as const,
          value: 22,
          y1: 22,
          y3: 15,
          y5: 11,
          ttm: null,
          series: [],
          info: null,
        },
      ],
      essentials: [],
    },
  },
};
const res2 = fillRatioGaps(bare, art2);
assert.deepEqual(res2.updated, ['BARE']);
assert.deepEqual(res2.stillMissing, []);
const bareStock = bare.stocks.BARE as unknown as {
  metrics: Record<string, number | null>;
  financials: { defaultView: string; views: { consolidated: { ranges: Array<{ label: string; y1: number | null }> } } };
};
assert.equal(bareStock.financials.defaultView, 'consolidated');
assert.equal(bareStock.metrics.revenueGrowth, 18.5);
assert.equal(bareStock.metrics.earningsGrowth, 22);
assert.equal(bareStock.financials.views.consolidated.ranges.length >= 2, true);

// Legacy rows without a view are not trusted as consolidated data.
const legacy = { stocks: { LEGACY: structuredClone(emptyGrowth) } };
const resLegacy = fillRatioGaps(legacy, {
  generatedAt: '2026-12-30T00:00:00.000Z',
  data: {
    'GVT&D': {
      symbol: 'GVT&D',
      asOf: '2025',
      fetchedAt: '2026-12-22T00:00:00.000Z',
      version: 2,
      cards: artifact.data['GVT&D'].cards,
      essentials: artifact.data['GVT&D'].essentials,
    },
  },
});
assert.deepEqual(resLegacy.updated, []);

// A live Screener fill must not reintroduce the absurd tiny-base growth/margin
// values that heal-analysis quarantined earlier in the nightly job.
const outlierAnalysis = {
  stocks: {
    OUTLIER: {
      symbol: 'OUTLIER',
      metrics: { pe: 40, peg: 0, growth: 18631, earningsGrowth: 18631, revenueGrowth: 74 },
    },
    NEGBOOK: {
      symbol: 'NEGBOOK',
      metrics: { pe: null, pb: -1.85 },
    },
    CLEAN: {
      symbol: 'CLEAN',
      metrics: { pe: 20, peg: 0.8, growth: 25, earningsGrowth: 25, revenueGrowth: 18 },
    },
  },
} as unknown as Parameters<typeof sanitizeAnalysisMetrics>[0];
assert.equal(sanitizeAnalysisMetrics(outlierAnalysis), 2);
const outlierMetrics = outlierAnalysis.stocks.OUTLIER.metrics as Record<string, number | null>;
assert.equal(outlierMetrics.growth, 74);
assert.equal(outlierMetrics.peg, 0.54);
assert.equal(outlierAnalysis.stocks.NEGBOOK.metrics.pb, null);
assert.equal(outlierAnalysis.stocks.CLEAN.metrics.peg, 0.8);

console.log('fill-ratio-gaps: ok');
