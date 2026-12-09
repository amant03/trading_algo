import assert from 'node:assert/strict';
import { buildKeyIssues, buildPriceStory, storyDate, storySession } from './stockStory';
import type { ConcallEntry, HistoryRow, NewsArticle, StockAnalysis } from '../types';

const start = Date.UTC(2026, 8, 1) / 1000;
const rows: HistoryRow[] = Array.from({ length: 60 }, (_, index) => {
  const close = 100 + index * 0.5 + (index === 55 ? 6 : 0) - (index === 50 ? 5 : 0);
  return {
    t: start + index * 86_400,
    o: close,
    h: close + 1,
    l: close - 1,
    c: close,
    v: index === 55 ? 4_000_000 : 1_000_000,
  };
});

const story = buildPriceStory(rows);
assert.equal(story.latestDate, '2026-10-30');
assert.ok(story.weekPct != null);
assert.ok(story.monthPct != null);
assert.ok(story.high52 != null && story.low52 != null);
assert.ok(story.moves.length >= 2);
const biggest = story.moves.find((move) => move.changePct > 3);
assert.ok(biggest);
assert.ok(biggest?.tag.includes('Largest move') || biggest?.tag.includes('volume'));
assert.ok(story.moves.every((move) => /^\d{4}-\d{2}-\d{2}$/.test(move.date)));

const flat = buildPriceStory([]);
assert.equal(flat.latestDate, null);
assert.deepEqual(flat.moves, []);

assert.equal(storyDate('2026-12-08'), '08 Dec 2026');
assert.equal(storySession('2026-12-08'), 'Tue 08 Dec 2026');

const analysis = {
  symbol: 'JSWENERGY',
  screens: {
    buffett: { score: 40, grade: 'C', thesis: '', flags: ['ROE 7.6% — weak'] },
    lynch: { score: 70, grade: 'B', thesis: '', flags: [] },
    graham: { score: 45, grade: 'C', thesis: '', flags: ['P/E 37.7 — above defensive ceiling'] },
  },
  management: {
    score: 50,
    grade: 'C',
    thesis: '',
    founders: [],
    checks: [
      { key: 'promoter', label: 'Promoter holding just 1% — weak insider alignment', severity: 'warn' },
      { key: 'clean', label: 'No cases', severity: 'good' },
    ],
    cases: [],
    updatedAt: '',
  },
  opinion: {
    horizon: 'lt',
    stance: 'HOLD',
    conviction: 40,
    thesis: '',
    risks: ['Elevated leverage (D/E 2.50)', 'Low return on equity (7.6%)', 'Promoter holding only 1%'],
  },
} as unknown as StockAnalysis;

const concall = {
  symbol: 'JSWENERGY',
  name: 'JSW Energy',
  latest: {
    period: 'Oct 2026',
    swot: {
      weaknesses: [
        'Merchant tariffs softened during the quarter and realisations were below plan.',
        'Financial performance improved strongly, revenue up by 28% year over year.',
      ],
      threats: ['Regulatory delays could push back the commissioning of the new units.'],
    },
  },
} as unknown as ConcallEntry;

const headlines: NewsArticle[] = [
  {
    title: 'JSW Energy falls after broker downgrade on weak margins',
    source: 'Test Wire',
    url: 'https://example.test/1',
    publishedAt: '2026-12-08T00:00:00Z',
    symbol: 'JSWENERGY',
  },
];

const issues = buildKeyIssues(analysis, concall, headlines);
assert.ok(issues.length >= 4);
assert.equal(issues[0].source, 'Model risk screen');
assert.ok(issues.some((issue) => issue.source.includes('Concall')));
assert.ok(!issues.some((issue) => /Financial performance improved/i.test(issue.text)));
assert.ok(issues.some((issue) => issue.source.includes('Recent headline')));
assert.ok(issues.length <= 6);
// No duplicate promoter risk (opinion + management scan).
assert.equal(issues.filter((issue) => /promoter holding/i.test(issue.text)).length, 1);

assert.deepEqual(buildKeyIssues(undefined, null, []), []);
