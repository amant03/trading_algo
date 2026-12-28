import assert from 'node:assert/strict';
import { auditOwnership } from './audit-ownership.ts';

const analysis = {
  stocks: {
    HINDCOPPER: {
      symbol: 'HINDCOPPER',
      metrics: { promoterHolding: 1 },
      opinion: { risks: ['Promoter holding only 1%'] },
      management: {
        checks: [{ key: 'promoter', label: 'Promoter holding just 1% — weak insider alignment', severity: 'warn' }],
      },
    },
    POWERGRID: {
      symbol: 'POWERGRID',
      metrics: { promoterHolding: 51.34 },
      opinion: { risks: [] },
      management: {
        checks: [{ key: 'promoter', label: 'Promoter holding 51.34% — majority skin in the game', severity: 'good' }],
      },
    },
    MISSINGROW: {
      symbol: 'MISSINGROW',
      metrics: { promoterHolding: 1 },
      management: { checks: [{ key: 'promoter', label: 'Promoter holding just 1% — weak insider alignment', severity: 'warn' }] },
    },
    MISSINGMETRIC: {
      symbol: 'MISSINGMETRIC',
      metrics: { promoterHolding: null },
      opinion: { risks: ['Promoter holding only 1%'] },
      management: { checks: [{ key: 'promoter', label: 'Promoter holding just 1% — weak insider alignment', severity: 'warn' }] },
    },
    GENUINELOW: {
      symbol: 'GENUINELOW',
      metrics: { promoterHolding: 1.25 },
      opinion: { risks: ['Promoter holding only 1%'] },
      management: { checks: [{ key: 'promoter', label: 'Promoter holding just 1.25% — weak insider alignment', severity: 'warn' }] },
    },
  },
};

const shareholding = {
  data: {
    HINDCOPPER: { promoter: 60.14 },
    POWERGRID: { promoter: 51.34 },
    GENUINELOW: { promoter: 1.25 },
  },
};

const findings = auditOwnership(analysis, shareholding);
const kindsFor = (symbol: string) => findings.filter((f) => f.symbol === symbol).map((f) => f.kind);

assert.deepEqual(kindsFor('POWERGRID'), []);
assert.deepEqual(kindsFor('HINDCOPPER'), [
  'management-shareholding-mismatch',
  'metric-shareholding-mismatch',
  'risk-shareholding-mismatch',
]);
assert.deepEqual(kindsFor('MISSINGROW'), ['proxy-without-pattern']);
assert.deepEqual(kindsFor('MISSINGMETRIC'), [
  'management-promoter-without-metric',
  'risk-promoter-without-metric',
]);
// A genuinely low promoter row is fine as long as the label rounds to whole
// percent (1.25% -> "only 1%" is the existing display convention).
assert.deepEqual(kindsFor('GENUINELOW'), []);

// Stale management label after metrics were fixed is still caught.
const stale = auditOwnership(
  {
    stocks: {
      X: {
        metrics: { promoterHolding: 60.14 },
        management: { checks: [{ key: 'promoter', label: 'Promoter holding just 1% — weak insider alignment', severity: 'warn' }] },
      },
    },
  },
  { data: { X: { promoter: 60.14 } } },
);
assert.deepEqual(stale.map((f) => f.kind).sort(), ['management-metric-mismatch', 'management-shareholding-mismatch']);

console.log('audit-ownership: ok');
