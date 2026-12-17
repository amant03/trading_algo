// Merge sharded dependencies stores into one.
//
// The deep workflow runs N matrix shards in parallel; each reads the same
// base dependencies.json and writes its own shard file containing updated
// entries for its slice of symbols. This script folds base + shards back
// into a single store:
//
//   * per symbol, the winner is the entry with the most docs read
//     (then the freshest checkedAt)
//   * a winning shard entry (engine >= 7, with coverage) is AUTHORITATIVE
//     for its symbol — base rows are not unioned back in, so rows a rebuild
//     deliberately dropped (junk that failed sanitisation) stay dropped
//   * read-doc hashes and sources always union, so incremental progress
//     from every shard survives
//
// Usage: merge-deps.ts <base.json> <out.json> <shard1.json> [shard2.json …]
// Missing shard files are skipped with a warning (a failed matrix leg
// must not lose the other legs' work). Run the dependencies engine with
// DEPS_PER_RUN=0 afterwards to rebuild the reverse graph canonically.

import { readFileSync, writeFileSync, existsSync } from 'fs';
import { fileURLToPath } from 'url';
import type { DepEntry, DepRow, StoreFile } from './dependencies.ts';

function normName(s: string): string {
  return s.toLowerCase().replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, ' ')
    .replace(/\b(ltd|limited|pvt|private|plc|inc|llc|the|co|corp|corporation)\b/g, ' ')
    .replace(/\s+/g, ' ').trim();
}

function rowKey(r: DepRow): string {
  return `${r.side}|${r.symbol ?? ''}|${normName(r.name)}`;
}

function compareWinner(a: DepEntry, b: DepEntry): number {
  // Current engine version always wins first: a rebuilt v8 entry with fewer
  // stored hashes (e.g. a doc that moved) must beat a legacy v7 entry with
  // more hashes, otherwise old junk rows would survive every merge.
  const va = a.engineVersion ?? 0;
  const vb = b.engineVersion ?? 0;
  if (va !== vb) return vb - va;
  const ca = a.coverage?.complete ? 1 : 0;
  const cb = b.coverage?.complete ? 1 : 0;
  if (ca !== cb) return cb - ca;
  const da = a.coverage?.docsRead ?? a.readDocHashes?.length ?? 0;
  const db = b.coverage?.docsRead ?? b.readDocHashes?.length ?? 0;
  if (da !== db) return db - da;
  const ta = Date.parse(a.checkedAt ?? '');
  const tb = Date.parse(b.checkedAt ?? '');
  return (Number.isFinite(tb) ? tb : 0) - (Number.isFinite(ta) ? ta : 0);
}

export function mergeDepStores(base: StoreFile, shards: StoreFile[]): StoreFile {
  const symbols = new Set<string>([
    ...Object.keys(base.data ?? {}),
    ...shards.flatMap((s) => Object.keys(s.data ?? {})),
  ]);
  const data: Record<string, DepEntry> = {};
  for (const sym of symbols) {
    const fromBase = base.data?.[sym] ?? null;
    const fromShards = shards.map((s) => s.data?.[sym] ?? null).filter((e): e is DepEntry => e != null);
    const candidates: { entry: DepEntry; source: 'base' | 'shard' }[] = [
      ...(fromBase ? [{ entry: fromBase, source: 'base' as const }] : []),
      ...fromShards.map((entry) => ({ entry, source: 'shard' as const })),
    ];
    if (!candidates.length) continue;
    candidates.sort((a, b) => compareWinner(a.entry, b.entry));
    const winner = candidates[0];

    const hashes = new Set<string>();
    for (const c of candidates) for (const h of c.entry.readDocHashes ?? []) hashes.add(h);

    const sourceSeen = new Set<string>();
    const sources = candidates.flatMap((c) => c.entry.sources ?? []).filter((s) => {
      if (sourceSeen.has(s.url)) return false;
      sourceSeen.add(s.url);
      return true;
    }).slice(0, 24);

    // Rows: winner first. Other SHARD entries may add rows the winner lacks.
    // BASE rows only union when the base itself won — a shard rebuild that
    // dropped a base row did so on purpose (sanitisation), and resurrecting
    // it would undo the junk filters.
    const rows: DepRow[] = [...winner.entry.suppliers, ...winner.entry.customers];
    const seen = new Set(rows.map(rowKey));
    for (const c of candidates.slice(1)) {
      if (
        c.source === 'base' && winner.source === 'shard'
        && (winner.entry.engineVersion ?? 0) >= 7
        && (winner.entry.engineVersion ?? 0) >= (c.entry.engineVersion ?? 0)
      ) continue;
      for (const r of [...c.entry.suppliers, ...c.entry.customers]) {
        const k = rowKey(r);
        if (seen.has(k)) continue;
        seen.add(k);
        rows.push(r);
      }
    }
    const suppliers = rows.filter((r) => r.side === 'supplier');
    const customers = rows.filter((r) => r.side === 'customer');

    const coverage = winner.entry.coverage
      ? { ...winner.entry.coverage, docsRead: hashes.size }
      : winner.entry.coverage;

    data[sym] = {
      ...winner.entry,
      suppliers,
      customers,
      sources,
      coverage: coverage ?? winner.entry.coverage ?? null,
      readDocHashes: [...hashes].slice(-80),
      watchCheckedAt: candidates.reduce<string | null>(
        (acc, c) => (c.entry.watchCheckedAt && (!acc || c.entry.watchCheckedAt > acc) ? c.entry.watchCheckedAt : acc),
        winner.entry.watchCheckedAt ?? null,
      ),
    };
  }

  const entries = Object.values(data);
  return {
    generatedAt: new Date().toISOString(),
    thresholdCr: base.thresholdCr ?? 0,
    topN: base.topN,
    universe: Math.max(base.universe ?? 0, ...shards.map((s) => s.universe ?? 0)),
    coverage: entries.filter((e) => e.suppliers.length + e.customers.length > 0).length,
    deepCoverage: entries.filter((e) => e.coverage?.complete).length,
    pageFound: entries.filter((e) => e.coverage?.pageFound).length,
    engineVersion: Math.max(base.engineVersion ?? 0, ...shards.map((s) => s.engineVersion ?? 0)),
    data,
  };
}

function main(): void {
  const [basePath, outPath, ...shardPaths] = process.argv.slice(2);
  if (!basePath || !outPath) {
    console.error('usage: merge-deps.ts <base.json> <out.json> [shard.json …]');
    process.exitCode = 1;
    return;
  }
  const read = (p: string): StoreFile | null => {
    if (!existsSync(p)) {
      console.log(`merge-deps: missing ${p} — skipped`);
      return null;
    }
    try {
      return JSON.parse(readFileSync(p, 'utf8')) as StoreFile;
    } catch (e) {
      console.log(`merge-deps: unreadable ${p} (${e instanceof Error ? e.message.slice(0, 80) : e}) — skipped`);
      return null;
    }
  };
  const base = read(basePath) ?? { generatedAt: '', thresholdCr: 0, universe: 0, coverage: 0, engineVersion: 0, data: {} };
  const shards = shardPaths.map(read).filter((s): s is StoreFile => s != null);
  const merged = mergeDepStores(base, shards);
  writeFileSync(outPath, JSON.stringify(merged));
  console.log(`merge-deps: ${Object.keys(merged.data).length} symbols · coverage ${merged.coverage} · deep-complete ${merged.deepCoverage ?? 0} · from ${shards.length} shard(s)`);
}

const isMain =
  (process.argv[1] !== undefined && fileURLToPath(import.meta.url) === process.argv[1])
  || process.argv.slice(1).some((a) => /(?:^|[/\\])merge-deps\.ts$/.test(a));
if (isMain) main();
