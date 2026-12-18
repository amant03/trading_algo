import assert from 'node:assert/strict';
import { findBuyZoneIdeas } from './buyZoneIdeas.ts';
import type { StockAnalysis } from '../types.ts';
import type { TechRow } from './lenses.ts';
import type { PatternMatch } from './chartPatterns.ts';

const stock = (symbol: string, score: number, rating: string, mos: number, fair: number, price: number, marketCap = 1000) => ({
  symbol,
  name: `${symbol} Ltd`,
  sector: 'Industrials',
  price,
  marketCap,
  verdict: { score, rating, grade: 'A', marginOfSafety: mos, fairValueMid: fair },
  screens: {},
  metrics: {},
}) as unknown as StockAnalysis;

const tech = (symbol: string, rsi: number, price = 100): TechRow => ({
  symbol,
  name: `${symbol} Ltd`,
  sector: 'Industrials',
  price,
  changePct: 1,
  points: [{ group: 'oscillator', label: 'RSI (14)', value: String(rsi), signal: 'Neutral' }],
}) as TechRow;

const pattern = (symbol: string, trigger: number, price: number): PatternMatch => ({
  symbol,
  name: `${symbol} Ltd`,
  sector: 'Industrials',
  patternId: 'double_bottom',
  pattern: 'Double bottom',
  family: 'reversal',
  direction: 'bullish',
  confidence: 80,
  asOf: '2026-12-10',
  price,
  trigger,
  stop: trigger * 0.9,
  target: trigger * 1.2,
  note: '',
  spark: [],
});

const ideas = findBuyZoneIdeas({
  fundamentals: {
    VALUE: stock('VALUE', 80, 'Strong Buy', 25, 133, 100, 5_000),
    PATTERN: stock('PATTERN', 70, 'Buy', -20, 80, 100, 9_000),
    RSI: stock('RSI', 65, 'Buy', -10, 90, 100, 3_000),
    EXPENSIVE: stock('EXPENSIVE', 90, 'Strong Buy', -30, 70, 100, 12_000),
    WEAK: stock('WEAK', 45, 'Hold', 40, 150, 100, 15_000),
  },
  techRows: [tech('VALUE', 50), tech('PATTERN', 50), tech('RSI', 30), tech('EXPENSIVE', 50), tech('WEAK', 50)],
  patterns: [pattern('PATTERN', 95, 100)],
});

assert.deepEqual(
  ideas.map((row) => row.symbol),
  ['PATTERN', 'VALUE', 'RSI'],
  'survivors are ordered by market cap descending, not signal count or score',
);
assert.deepEqual(
  ideas.map((row) => row.marketCap),
  [9_000, 5_000, 3_000],
  'market cap is carried through for the display',
);
assert.equal(ideas.find((row) => row.symbol === 'VALUE')?.signals[0]?.kind, 'valuation');
assert.equal(ideas.find((row) => row.symbol === 'PATTERN')?.signals[0]?.kind, 'pattern');
assert.equal(ideas.find((row) => row.symbol === 'RSI')?.signals[0]?.kind, 'rsi');
assert.ok(!ideas.some((row) => row.symbol === 'EXPENSIVE'), 'a great stock without a dip trigger stays out');
assert.ok(!ideas.some((row) => row.symbol === 'WEAK'), 'a weak fundamental score stays out');

console.log('buy-zone-ideas: ok');
