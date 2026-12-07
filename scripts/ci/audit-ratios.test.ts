import assert from 'node:assert/strict';
import { auditEntry, compareSnapshots, type ArtifactEntry, type RatioCard } from './audit-ratios.ts';

const card = (key: string, value: number | null, series = 5): RatioCard => ({
  key,
  label: key,
  value,
  y1: value,
  y3: value,
  y5: value,
  series: Array.from({ length: series }, (_, i) => ({ label: String(2022 + i), value: value ?? 0 })),
});

const good: ArtifactEntry = {
  symbol: 'GOOD',
  asOf: '2026',
  fetchedAt: new Date().toISOString(),
  cards: Array.from({ length: 8 }, (_, i) => card(`ratio-${i}`, 10 + i)),
  essentials: [{ key: 'market cap', label: 'Market Cap', value: '100 Cr' }],
};

assert.deepEqual(auditEntry('GOOD', good), []);

const missing = auditEntry('NOPE', undefined);
assert.equal(missing[0].code, 'missing');
assert.equal(missing[0].severity, 'warning');

const bad: ArtifactEntry = {
  ...good,
  symbol: 'BAD',
  cards: [card('a', 1), card('b', null, 0), card('a', 2), { ...card('c', 3), label: '' }],
  essentials: [],
};
const badCodes = auditEntry('BAD', bad).map((issue) => issue.code);
assert(badCodes.includes('cards-low'));
assert(badCodes.includes('essentials-missing'));
assert(badCodes.includes('card-empty'));
assert(badCodes.includes('card-duplicate'));
assert(badCodes.includes('card-invalid'));

const compare = compareSnapshots('GOOD', good, {
  source: 'live',
  cards: good.cards.map((entry) => ({ ...entry, value: entry.value == null ? null : entry.value + 1 })),
  essentials: good.essentials,
});
assert.equal(compare.status, 'mismatch');
assert(compare.notes.some((note) => note.startsWith('value diff')));

const match = compareSnapshots('GOOD', good, {
  source: 'live',
  cards: good.cards,
  essentials: good.essentials,
});
assert.equal(match.status, 'ok');

const artifactEcho = compareSnapshots('GOOD', good, {
  source: 'artifact',
  cards: good.cards,
  essentials: good.essentials,
});
assert.equal(artifactEcho.status, 'unverified');

console.log('audit-ratios: ok');
