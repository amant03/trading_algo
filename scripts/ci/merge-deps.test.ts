import assert from 'node:assert/strict';
import { mergeDepStores } from './merge-deps.ts';
import type { DepEntry, StoreFile } from './dependencies.ts';

const row = (name: string, symbol: string | null, side: 'supplier' | 'customer'): DepEntry['suppliers'][number] => ({
  name, symbol, side, evidence: `evidence for ${name}`, source: 'Annual Report 2026', basis: 'disclosed-report',
});

const entry = (patch: Partial<DepEntry>): DepEntry => ({
  suppliers: [], customers: [], sources: [], checkedAt: '2026-12-01T00:00:00.000Z',
  note: null, engineVersion: 7, about: null, costSplit: null, revenueGeo: null, factors: [],
  coverage: {
    pageFound: true, annualReportsRead: 3, annualReportsAvailable: 3, annualYears: [2026, 2025, 2024],
    quartersRead: 8, quartersAvailable: 8, quartersFrom: 'Nov 2026', quartersTo: 'Jan 2025',
    ratingsRead: 1, docsRead: 12, docsFailed: 0, complete: true, readAt: '2026-12-01T00:00:00.000Z',
  },
  readDocHashes: ['hash-a'], watchCheckedAt: null,
  ...patch,
});

const store = (data: Record<string, DepEntry>): StoreFile => ({
  generatedAt: '2026-12-01T00:00:00.000Z', thresholdCr: 1000, universe: 5139,
  coverage: 0, engineVersion: 7, data,
});

// Shard winner (complete, more docs) is authoritative: the junk base row it
// dropped must NOT be resurrected by the union.
const base = store({
  RELIANCE: entry({
    suppliers: [row('Junk Glued Amounts Limited', null, 'supplier'), row('Oil India Limited', 'OIL', 'supplier')],
    coverage: { ...entry({}).coverage!, docsRead: 4, complete: false, quartersRead: 3 },
    readDocHashes: ['hash-old'],
  }),
  ONLYBASE: entry({ suppliers: [row('Coal India Limited', 'COALINDIA', 'supplier')] }),
});
const shard = store({
  RELIANCE: entry({
    suppliers: [row('Oil India Limited', 'OIL', 'supplier')],
    customers: [row('Finolex Cables Limited', 'FINCABLES', 'customer')],
    sources: [{ label: 'Annual Report 2026', url: 'https://example.com/ar.pdf' }],
    readDocHashes: ['hash-a', 'hash-b'],
  }),
  ONLYSHARD: entry({ customers: [row('Titan Company Limited', 'TITAN', 'customer')] }),
});

const merged = mergeDepStores(base, [shard]);
assert.deepEqual(Object.keys(merged.data).sort(), ['ONLYBASE', 'ONLYSHARD', 'RELIANCE'], 'symbol union across base + shards');
const rel = merged.data.RELIANCE;
assert.equal(rel.suppliers.length, 1, 'dropped junk base row stays dropped under a shard winner');
assert.equal(rel.suppliers[0].symbol, 'OIL', 'winner supplier kept');
assert.equal(rel.customers[0].symbol, 'FINCABLES', 'winner customer kept');
assert.deepEqual([...(rel.readDocHashes ?? [])].sort(), ['hash-a', 'hash-b', 'hash-old'], 'hashes union across stores');
assert.equal(rel.coverage?.docsRead, 3, 'coverage docsRead reflects unioned hashes');
assert.equal(merged.data.ONLYBASE.suppliers[0].symbol, 'COALINDIA', 'base-only symbol survives');
assert.equal(merged.data.ONLYSHARD.customers[0].symbol, 'TITAN', 'shard-only symbol survives');
assert.equal(merged.coverage, 3, 'coverage recount');

// When the base wins (shard entry shallower), base rows are kept.
const shallowShard = store({
  RELIANCE: entry({
    suppliers: [row('Petronet LNG Limited', 'PLL', 'supplier')],
    coverage: { ...entry({}).coverage!, docsRead: 2, complete: false },
    readDocHashes: ['hash-shallow'],
  }),
});
const merged2 = mergeDepStores(base, [shallowShard]);
assert.ok(merged2.data.RELIANCE.suppliers.some((r) => r.symbol === 'OIL'), 'base winner keeps its rows');
assert.ok(merged2.data.RELIANCE.suppliers.some((r) => r.symbol === 'PLL'), 'shard rows union in when base wins');

console.log('merge-deps.test: all assertions passed');
