import assert from 'node:assert/strict';
import {
  buildManagementRisks,
  sortLegalCases,
  sortManagementChecks,
} from './managementRisk';
import type { LegalCase, ManagementFlag } from '../types';

const cases: LegalCase[] = [
  { kind: 'civil', title: 'Civil petition', source: 'Wire', url: 'https://example.test/civil', date: '2026-12-10T00:00:00Z' },
  { kind: 'criminal', title: 'Criminal complaint', source: 'Wire', url: 'https://example.test/criminal', date: '2026-12-01T00:00:00Z' },
  { kind: 'regulatory', title: 'SEBI order', source: 'Wire', url: 'https://example.test/sebi', date: '2026-12-12T00:00:00Z' },
];

const checks: ManagementFlag[] = [
  { key: 'promoter', label: 'Promoter holding 60%', severity: 'good' },
  { key: 'civil', label: '1 civil/court headline', severity: 'warn' },
  { key: 'criminal', label: '1 criminal-flagged headline', severity: 'bad' },
];

// Seriousness order: criminal -> regulatory -> civil.
assert.deepEqual(
  sortLegalCases(cases).map((c) => c.kind),
  ['criminal', 'regulatory', 'civil'],
);

// Checks put warnings/concerns before clean signals.
assert.deepEqual(
  sortManagementChecks(checks).map((c) => c.severity),
  ['bad', 'warn', 'good'],
);

// Preview feed: legal cases first, then only warn/bad checks; good checks excluded.
const risks = buildManagementRisks({ cases, checks });
assert.equal(risks.length, 5);
assert.deepEqual(
  risks.map((r) => (r.kind === 'case' ? r.legal.kind : r.severity)),
  ['criminal', 'regulatory', 'civil', 'bad', 'warn'],
);
assert.ok(!risks.some((r) => r.kind === 'check' && r.label.includes('Promoter')));

console.log('managementRisk: ok');
