// Merge the two chart-pattern scanners into one frontend feed.
//
//   scripts/ci/chart-patterns.ts        -> .scratch/chart-pattern-scan.json (12 patterns)
//   scripts/ci/chart-patterns-extra.ts  -> frontend/public/chart-patterns-extra.json (18 patterns)
//   this file                           -> frontend/public/chart-patterns.json (30 patterns)
//
// The first scanner is the existing, stricter geometry engine. The extra
// scanner adds the remaining patterns without touching that file.

import { existsSync, readFileSync, writeFileSync, mkdirSync } from 'fs';
import { join } from 'path';
import { decodeEntities } from '../../frontend/src/format.ts';

const ROOT = process.cwd();
const BASE_FILE = join(ROOT, '.scratch', 'chart-pattern-scan.json');
const EXTRA_FILE = join(ROOT, '.scratch', 'chart-patterns-extra.json');
const OUT_FILE = join(ROOT, 'frontend', 'public', 'chart-patterns.json');

interface PatternDef {
  id: string;
  name: string;
  family: 'reversal' | 'continuation' | 'candlestick' | 'breakout';
  direction: 'bullish' | 'bearish' | 'neutral';
  description: string;
  tradePlan: string;
}

interface MatchRow {
  symbol: string;
  name: string;
  sector: string;
  patternId: string;
  pattern: string;
  family: PatternDef['family'];
  direction: PatternDef['direction'];
  confidence: number;
  asOf: string;
  price: number;
  trigger: number;
  stop: number;
  target: number;
  note: string;
  spark: number[];
}

interface BaseArtifact {
  generatedAt?: string;
  patterns?: { id: string; name: string; bias: string; about: string; count?: number; matches?: Record<string, unknown>[] }[];
  universe?: { listed?: number; scanned?: number; withHistory?: number };
}

interface ExtraArtifact {
  generatedAt?: string;
  patterns?: PatternDef[];
  matches?: MatchRow[];
  universe?: number;
  scanned?: number;
}

const FAMILY: Record<string, PatternDef['family']> = {
  double_bottom: 'reversal',
  double_top: 'reversal',
  head_and_shoulders: 'reversal',
  inverse_head_and_shoulders: 'reversal',
  ascending_triangle: 'continuation',
  descending_triangle: 'continuation',
  symmetrical_triangle: 'continuation',
  rising_wedge: 'reversal',
  falling_wedge: 'reversal',
  bull_flag: 'continuation',
  bear_flag: 'continuation',
  cup_and_handle: 'continuation',
};

const TRADE_PLAN: Record<string, string> = {
  double_bottom: 'Buy the neckline break; stop below the second low; target = neckline + base depth.',
  double_top: 'Avoid/short below the neckline; stop above the second top.',
  head_and_shoulders: 'Avoid/short below the neckline; stop above the right shoulder.',
  inverse_head_and_shoulders: 'Buy the neckline reclaim; stop below the right shoulder; target = head-to-neckline.',
  ascending_triangle: 'Buy the flat-resistance break; stop below the last higher low.',
  descending_triangle: 'Avoid/short below flat support; stop above the last lower high.',
  symmetrical_triangle: 'Trade the breakout; stop inside the triangle.',
  rising_wedge: 'Avoid/short below the lower line; stop above the last high.',
  falling_wedge: 'Buy above the upper line; stop below the last low.',
  bull_flag: 'Buy the flag high; stop below the flag low; target = pole height.',
  bear_flag: 'Avoid/short below the flag low; stop above the flag high.',
  cup_and_handle: 'Buy the rim; stop below the handle; target = cup depth.',
};

function num(value: unknown): number | null {
  const n = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(n) ? n : null;
}

function readJson<T>(file: string): T | null {
  if (!existsSync(file)) return null;
  try {
    return JSON.parse(readFileSync(file, 'utf8')) as T;
  } catch {
    return null;
  }
}

function targetFor(direction: string, trigger: number, stop: number): number {
  const risk = Math.abs(trigger - stop) || trigger * 0.02;
  return direction === 'bearish' ? trigger - risk * 1.5 : trigger + risk * 1.5;
}

function fromBase(base: BaseArtifact | null): { patterns: PatternDef[]; matches: MatchRow[]; generatedAt?: string; universe?: number; scanned?: number } {
  if (!base?.patterns) return { patterns: [], matches: [] };
  const patterns: PatternDef[] = [];
  const matches: MatchRow[] = [];
  for (const p of base.patterns) {
    const family = FAMILY[p.id] ?? 'reversal';
    const direction = p.bias === 'bearish' ? 'bearish' : p.bias === 'neutral' ? 'neutral' : 'bullish';
    patterns.push({
      id: p.id,
      name: p.name,
      family,
      direction,
      description: p.about ?? '',
      tradePlan: TRADE_PLAN[p.id] ?? 'Trade the trigger with a stop at the pattern invalidation.',
    });
    for (const raw of p.matches ?? []) {
      const symbol = String(raw.symbol ?? '');
      const trigger = num(raw.trigger) ?? 0;
      const stop = num(raw.invalidation) ?? 0;
      if (!symbol || !trigger || !stop) continue;
      matches.push({
        symbol,
        name: decodeEntities(String(raw.name ?? symbol)),
        sector: decodeEntities(String(raw.cap ?? '')),
        patternId: p.id,
        pattern: p.name,
        family,
        direction,
        confidence: Math.round(num(raw.quality) ?? 0),
        asOf: String(raw.asOf ?? ''),
        price: num(raw.price) ?? trigger,
        trigger,
        stop,
        target: targetFor(direction, trigger, stop),
        note: String(raw.detail ?? ''),
        spark: Array.isArray(raw.spark) ? (raw.spark as number[]).filter((v) => Number.isFinite(v)) : [],
      });
    }
  }
  return {
    patterns,
    matches,
    generatedAt: base.generatedAt,
    universe: base.universe?.listed,
    scanned: base.universe?.withHistory,
  };
}

function main(): void {
  const base = readJson<BaseArtifact>(BASE_FILE);
  const extra = readJson<ExtraArtifact>(EXTRA_FILE);
  const a = fromBase(base);
  const b = extra ?? { patterns: [], matches: [] };

  const patternById = new Map<string, PatternDef>();
  for (const p of [...a.patterns, ...(b.patterns ?? [])]) patternById.set(p.id, p);

  const matchByKey = new Map<string, MatchRow>();
  for (const m of [...a.matches, ...(b.matches ?? [])]) {
    const key = `${m.symbol}|${m.patternId}`;
    const cur = matchByKey.get(key);
    if (!cur || m.confidence > cur.confidence) matchByKey.set(key, m);
  }

  const patterns = [...patternById.values()];
  const matches = [...matchByKey.values()].sort((x, y) => y.confidence - x.confidence);
  mkdirSync(join(ROOT, 'frontend', 'public'), { recursive: true });
  writeFileSync(
    OUT_FILE,
    JSON.stringify({
      generatedAt: new Date().toISOString(),
      patternCount: patterns.length,
      universe: Math.max(a.universe ?? 0, b.universe ?? 0),
      scanned: Math.max(a.scanned ?? 0, b.scanned ?? 0),
      patterns,
      matches,
    }),
  );
  console.log(
    `chart-patterns-feed: ${patterns.length} patterns · ${matches.length} matches · base=${a.matches.length} extra=${(b.matches ?? []).length}`,
  );
}

main();
