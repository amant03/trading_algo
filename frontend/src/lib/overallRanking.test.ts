import assert from 'node:assert/strict';
import { buildOverallRanking } from './overallRanking.ts';
import type { StockAnalysis } from '../types.ts';
import type { TechRow } from './lenses.ts';
import type { SectorAnalysis } from './sectorAnalysis.ts';

const analysis = (symbol: string, score: number, extra: Record<string, unknown> = {}) => ({
  symbol,
  name: `${symbol} Ltd`,
  sector: 'Industrials',
  price: 100,
  verdict: { score, rating: 'Hold', grade: 'B' },
  screens: {},
  metrics: {},
  management: null,
  ...extra,
}) as unknown as StockAnalysis;

const tech = (symbol: string, techScore: number): TechRow => ({
  symbol,
  name: `${symbol} Ltd`,
  sector: 'Industrials',
  price: 100,
  changePct: 1,
  techScore,
}) as TechRow;

const sectorAnalysis = {
  sectors: [{ slug: 'industrials', rotationScore: 40 }],
  symbolSectors: { HIGH: 'industrials' },
} as unknown as SectorAnalysis;

const rows = buildOverallRanking({
  fundamentals: {
    HIGH: analysis('HIGH', 90, {
      metrics: { debtToEquity: 0.1 },
      management: { score: 90, grade: 'A' },
    }),
    LOW: analysis('LOW', 30),
    MID: analysis('MID', 60),
  },
  techRows: [tech('HIGH', 80), tech('LOW', 20), tech('MID', 60)],
  sectorAnalysis,
  newsBySymbol: { HIGH: [{ title: 'Profit jumps on strong demand' }] },
});

assert.equal(rows.length, 3, 'every stock with a score is ranked');
assert.deepEqual(rows.map((r) => r.symbol), ['HIGH', 'MID', 'LOW'], 'sorted by descending overall score');
assert.equal(rows[0].overall, 84, 'insights weights and missing-input reweighting apply');
assert.equal(rows[0].sectorScore, 70, 'sector rotation maps to 50 + rotation / 2');
assert.equal(rows[0].credit, 70, 'credit uses the balance-sheet fallback');
assert.equal(rows.find((r) => r.symbol === 'LOW')?.overall, 26);
assert.equal(buildOverallRanking({
  fundamentals: {},
  techRows: [],
  sectorAnalysis: null,
  newsBySymbol: {},
}).length, 0);

console.log('overall-ranking: ok');
