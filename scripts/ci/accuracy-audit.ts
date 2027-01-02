/**
 * Data accuracy audit for the published website artifacts.
 *
 * This is the "is what we show right?" layer on top of the structural
 * validator (validate-artifacts.ts) and the coverage audit
 * (audit-data-quality.ts). It follows the standard data-quality dimensions:
 *
 *   accuracy     – values recomputed from their own inputs / arithmetic identities
 *   consistency  – the same fact agrees across artifacts and providers
 *   validity     – ranges, enums, URLs, dates, numerical sanity
 *   completeness – required fields and coverage
 *   freshness    – artifact age against its refresh schedule
 *   provenance   – every shown fact can be traced to a source
 *   uniqueness   – no duplicate symbols, ISINs, headlines or counterparties
 *
 * The checks are deterministic, offline and read-only. They never scrape and
 * never write to an artifact. Output is consumed by data-health.ts -> the
 * website's Data health page.
 */

import { existsSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gradeFor } from '../../frontend/src/lib/funda.ts';
import { isUsableSummary } from './concall-mine.ts';

export type AccuracyDimension =
  | 'accuracy'
  | 'consistency'
  | 'validity'
  | 'completeness'
  | 'freshness'
  | 'provenance'
  | 'uniqueness';

export type AccuracySeverity = 'error' | 'warning';

export interface AccuracyIssue {
  check: string;
  dimension: AccuracyDimension;
  severity: AccuracySeverity;
  symbol?: string;
  field: string;
  message: string;
  observed?: string | number | null;
  expected?: string | number | null;
  source?: string;
}

export interface AccuracyCheck {
  id: string;
  dimension: AccuracyDimension;
  label: string;
  description: string;
  method: string;
  authority: string;
  status: 'pass' | 'warn' | 'fail' | 'skip';
  evaluated: number;
  passed: number;
  failed: number;
  warnings: number;
  errors: number;
  examples: AccuracyIssue[];
  durationMs: number;
  note?: string;
}

export interface AccuracyDimensionSummary {
  checks: number;
  passed: number;
  warnings: number;
  errors: number;
  score: number;
}

export interface ProvenanceArtifact {
  file: string;
  label: string;
  generatedAt: string | null;
  source: string;
  method: string;
  records: number | null;
  ageHours: number | null;
  status: 'ok' | 'stale' | 'missing';
}

export interface AccuracyReport {
  generatedAt: string;
  root: string;
  score: number;
  dimensions: Record<AccuracyDimension, AccuracyDimensionSummary>;
  checks: AccuracyCheck[];
  issues: AccuracyIssue[];
  provenance: {
    artifacts: ProvenanceArtifact[];
    coverage: { label: string; present: number; total: number; note: string }[];
  };
  standards: string[];
}

interface CheckMeta {
  id: string;
  dimension: AccuracyDimension;
  label: string;
  description: string;
  method: string;
  authority: string;
}

const isRecord = (v: unknown): v is Record<string, any> => Boolean(v) && typeof v === 'object' && !Array.isArray(v);
const asArray = <T = unknown>(v: unknown): T[] => (Array.isArray(v) ? v as T[] : []);
const asRecord = (v: unknown): Record<string, any> => (isRecord(v) ? v : {});

function num(value: unknown): number | null {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string' && value.trim() !== '') {
    const n = Number(value);
    return Number.isFinite(n) ? n : null;
  }
  return null;
}

function isHttpUrl(value: unknown): boolean {
  if (typeof value !== 'string') return false;
  try {
    const u = new URL(value.trim());
    return u.protocol === 'https:' || u.protocol === 'http:';
  } catch {
    return false;
  }
}

function isIsoDate(value: unknown): boolean {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  return Number.isFinite(Date.parse(`${value}T00:00:00Z`));
}

function timestampMs(value: unknown): number | null {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string' && value.trim()) {
    const t = Date.parse(value);
    return Number.isFinite(t) ? t : null;
  }
  return null;
}

function relDiff(a: number, b: number): number {
  const base = Math.max(Math.abs(a), Math.abs(b), 1e-9);
  return Math.abs(a - b) / base;
}

/** Verdict rating is a deterministic score band in lib/funda.ts. */
export function ratingForScore(score: number): string {
  if (score >= 72) return 'Strong Buy';
  if (score >= 58) return 'Buy';
  if (score >= 44) return 'Hold';
  if (score >= 32) return 'Sell';
  return 'Strong Sell';
}

/** ISO 6166 / ISIN check digit: letters map to two digits, then Luhn. */
export function validIsin(value: string): boolean {
  const v = value.trim().toUpperCase();
  if (!/^[A-Z]{2}[A-Z0-9]{9}[0-9]$/.test(v)) return false;
  const digits = [...v].map((ch) => {
    if (ch >= 'A' && ch <= 'Z') return String(ch.charCodeAt(0) - 55);
    return ch;
  }).join('');
  let sum = 0;
  let double = false;
  for (let i = digits.length - 1; i >= 0; i--) {
    let n = Number(digits[i]);
    if (double) {
      n *= 2;
      if (n > 9) n -= 9;
    }
    sum += n;
    double = !double;
  }
  return sum % 10 === 0;
}

function loadJson(root: string, file: string): unknown {
  const path = join(root, file);
  if (!existsSync(path)) return null;
  try {
    return JSON.parse(readFileSync(path, 'utf8')) as unknown;
  } catch {
    return null;
  }
}

const DIMENSION_WEIGHT: Record<AccuracyDimension, number> = {
  accuracy: 1.4,
  consistency: 1.3,
  validity: 1.2,
  freshness: 1.0,
  provenance: 0.9,
  completeness: 0.8,
  uniqueness: 0.8,
};

function issueMaker(meta: CheckMeta) {
  return (
    severity: AccuracySeverity,
    field: string,
    message: string,
    extra: Partial<AccuracyIssue> = {},
  ): AccuracyIssue => ({
    check: meta.id,
    dimension: meta.dimension,
    severity,
    field,
    message,
    ...extra,
  });
}

function finish(
  meta: CheckMeta,
  evaluated: number,
  issues: AccuracyIssue[],
  started: number,
  note?: string,
): AccuracyCheck {
  const errors = issues.filter((i) => i.severity === 'error').length;
  const warnings = issues.filter((i) => i.severity === 'warning').length;
  const failedEntities = new Set(issues.map((i) => (i.symbol ? `sym:${i.symbol}` : `field:${i.field}`))).size;
  const failed = Math.min(evaluated, failedEntities);
  const passed = Math.max(0, evaluated - failed);
  const status: AccuracyCheck['status'] = evaluated === 0
    ? 'skip'
    : errors > 0
      ? 'fail'
      : warnings > 0
        ? 'warn'
        : 'pass';
  return {
    ...meta,
    status,
    evaluated,
    passed,
    failed,
    warnings,
    errors,
    examples: [...issues]
      .sort((a, b) => (a.severity === b.severity ? 0 : a.severity === 'error' ? -1 : 1))
      .slice(0, 8),
    durationMs: Math.max(0, Date.now() - started),
    ...(note ? { note } : {}),
  };
}

// ---------------------------------------------------------------------------
// Individual checks
// ---------------------------------------------------------------------------

function checkQuoteArithmetic(snapshot: unknown, now: number): AccuracyCheck {
  const meta: CheckMeta = {
    id: 'quote-arithmetic',
    dimension: 'accuracy',
    label: 'Quote arithmetic',
    description: 'Every live snapshot quote is positive, inside its day range, and its change % equals change / previous close.',
    method: 'Recompute change % from price and change; enforce high >= low and price within the day band (±0.5% tolerance).',
    authority: 'Live snapshot instruments (NSE quote overlay)',
  };
  const started = Date.now();
  const mk = issueMaker(meta);
  const instruments = asArray<Record<string, any>>(asRecord(snapshot).instruments);
  if (!instruments.length) return finish(meta, 0, [], started, 'snapshot instruments unavailable');
  const issues: AccuracyIssue[] = [];
  for (const row of instruments) {
    const symbol = typeof row.symbol === 'string' ? row.symbol : '?';
    const price = num(row.price);
    const high = num(row.dayHigh);
    const low = num(row.dayLow);
    const change = num(row.change);
    const changePct = num(row.changePct);
    const volume = num(row.dayVolume);
    if (price == null || !(price > 0)) issues.push(mk('error', 'price', 'price is missing or not positive', { symbol, observed: row.price ?? null }));
    if (typeof row.price === 'number' && !Number.isFinite(row.price)) issues.push(mk('error', 'price', 'price is not finite', { symbol }));
    if (high != null && low != null && high < low) issues.push(mk('error', 'dayHigh', 'day high is below day low', { symbol, observed: `${high} < ${low}` }));
    if (price != null && high != null && high > 0 && price > high * 1.005) issues.push(mk('error', 'price', 'price is above day high', { symbol, observed: price, expected: `<= ${high}` }));
    if (price != null && low != null && low > 0 && price < low * 0.995) issues.push(mk('error', 'price', 'price is below day low', { symbol, observed: price, expected: `>= ${low}` }));
    if (price != null && change != null && changePct != null) {
      const prev = price - change;
      if (prev > 0) {
        const expected = (change / prev) * 100;
        if (Math.abs(expected - changePct) > 0.15) {
          issues.push(mk('error', 'changePct', 'change percent does not match change / previous close', {
            symbol,
            observed: changePct,
            expected: Number(expected.toFixed(2)),
          }));
        }
      }
    }
    if (volume != null && volume < 0) issues.push(mk('error', 'dayVolume', 'day volume cannot be negative', { symbol, observed: volume }));
    if (typeof row.price === 'number' && price != null && price > 0 && high != null && low != null && high > 0 && low > 0 && (high - low) / price > 0.5) {
      issues.push(mk('warning', 'dayHigh/dayLow', 'intraday range exceeds 50% of price — verify split/untraded quote', { symbol, observed: `${low}-${high}` }));
    }
    if (typeof row.price === 'number' && price != null && price > 0 && row.ts != null) {
      const ts = timestampMs(row.ts);
      if (ts != null && ts > now + 86_400_000) issues.push(mk('warning', 'ts', 'quote timestamp is in the future', { symbol, observed: String(row.ts) }));
    }
  }
  return finish(meta, instruments.length, issues, started);
}

function checkMarketPlausibility(analysisStocks: Record<string, any>): AccuracyCheck {
  const meta: CheckMeta = {
    id: 'market-plausibility',
    dimension: 'validity',
    label: 'Market and ratio plausibility',
    description: 'Stored prices, 52-week bands, holdings and multiples sit inside economically possible ranges.',
    method: 'Range checks: positive price/market cap, 0–100% holdings and yield, high >= low, price near the 52-week band, finite PE/PB/ROE.',
    authority: 'Fundamentals artifact (analysis.json); Screener/Yahoo source values',
  };
  const started = Date.now();
  const mk = issueMaker(meta);
  const issues: AccuracyIssue[] = [];
  const entries = Object.entries(analysisStocks);
  for (const [sym, raw] of entries) {
    const s = asRecord(raw);
    const metrics = asRecord(s.metrics);
    const price = num(s.price);
    const marketCap = num(s.marketCap);
    if (price == null || !(price > 0)) issues.push(mk('error', 'price', 'price missing or not positive', { symbol: sym, observed: s.price ?? null }));
    if (marketCap == null || !(marketCap > 0)) issues.push(mk('warning', 'marketCap', 'market cap missing or not positive', { symbol: sym, observed: s.marketCap ?? null }));
    for (const [key, label] of [
      ['promoterHolding', 'Promoter holding'],
      ['fiiHolding', 'FII holding'],
      ['dividendYield', 'Dividend yield'],
    ] as const) {
      const v = num(metrics[key]);
      if (v != null && (v < 0 || v > 100)) {
        issues.push(mk('error', key, `${label} must be 0..100%`, { symbol: sym, observed: v }));
      }
    }
    const high = num(metrics.fiftyTwoWeekHigh);
    const low = num(metrics.fiftyTwoWeekLow);
    if (high != null && high <= 0) issues.push(mk('warning', 'fiftyTwoWeekHigh', '52-week high is zero or negative', { symbol: sym, observed: high }));
    if (low != null && low <= 0) issues.push(mk('warning', 'fiftyTwoWeekLow', '52-week low is zero or negative', { symbol: sym, observed: low }));
    if (high != null && low != null && high > 0 && low > 0 && high < low) {
      issues.push(mk('error', 'fiftyTwoWeekHigh', '52-week high is below 52-week low', { symbol: sym, observed: `${high} < ${low}` }));
    }
    if (price != null && price > 0 && high != null && high > 0 && price > high * 1.25) {
      issues.push(mk('warning', 'price', 'price is more than 25% above the stored 52-week high', { symbol: sym, observed: price, expected: `<= ${high}` }));
    }
    if (price != null && price > 0 && low != null && low > 0 && price < low * 0.75) {
      issues.push(mk('warning', 'price', 'price is more than 25% below the stored 52-week low', { symbol: sym, observed: price, expected: `>= ${low}` }));
    }
    const pe = num(metrics.pe);
    if (pe != null && pe === 0) issues.push(mk('error', 'pe', 'P/E is zero (invalid)', { symbol: sym, observed: 0 }));
    if (pe != null && pe > 10_000) issues.push(mk('warning', 'pe', 'P/E is implausibly high — verify EPS input', { symbol: sym, observed: pe }));
    const pb = num(metrics.pb);
    if (pb != null && pb < 0) issues.push(mk('error', 'pb', 'P/B cannot be negative', { symbol: sym, observed: pb }));
    if (pb != null && pb === 0) issues.push(mk('warning', 'pb', 'P/B is zero — book value may be missing', { symbol: sym, observed: pb }));
    const roe = num(metrics.roe);
    if (roe != null && Math.abs(roe) > 1000) issues.push(mk('warning', 'roe', 'ROE outside ±1000% — verify equity base', { symbol: sym, observed: roe }));
    const debt = num(metrics.debtToEquity);
    if (debt != null && debt < 0) issues.push(mk('warning', 'debtToEquity', 'negative debt/equity usually means negative net worth — confirm', { symbol: sym, observed: debt }));
    const beta = num(metrics.beta);
    if (beta != null && Math.abs(beta) > 10) issues.push(mk('warning', 'beta', 'beta is implausibly large', { symbol: sym, observed: beta }));
  }
  return finish(meta, entries.length, issues, started);
}

function checkSnapshotPriceConsistency(snapshot: unknown, analysisStocks: Record<string, any>): AccuracyCheck {
  const meta: CheckMeta = {
    id: 'snapshot-price-crosscheck',
    dimension: 'consistency',
    label: 'Live quote vs fundamentals price',
    description: 'The live overlay price and the nightly fundamentals price agree within the expected market-drift tolerance.',
    method: 'Compare snapshot.instruments[].price with analysis.stocks[].price for every overlapping symbol; >15% is a warning, >60% is an error.',
    authority: 'NSE quote overlay vs Screener/Yahoo fundamentals snapshot (independent providers)',
  };
  const started = Date.now();
  const mk = issueMaker(meta);
  const instruments = asArray<Record<string, any>>(asRecord(snapshot).instruments);
  const issues: AccuracyIssue[] = [];
  let evaluated = 0;
  for (const row of instruments) {
    const sym = typeof row.symbol === 'string' ? row.symbol : '';
    const live = num(row.price);
    const nightly = num(asRecord(analysisStocks[sym]).price);
    if (!sym || live == null || nightly == null || live <= 0 || nightly <= 0) continue;
    evaluated += 1;
    const diff = relDiff(live, nightly);
    if (diff > 0.60) {
      issues.push(mk('error', 'price', 'live quote and fundamentals price differ by more than 60%', {
        symbol: sym,
        observed: `live ${live}, analysis ${nightly} (${(diff * 100).toFixed(1)}%)`,
        source: 'snapshot.json vs analysis.json',
      }));
    } else if (diff > 0.15) {
      issues.push(mk('warning', 'price', 'live quote and fundamentals price differ by more than 15%', {
        symbol: sym,
        observed: `live ${live}, analysis ${nightly} (${(diff * 100).toFixed(1)}%)`,
        source: 'snapshot.json vs analysis.json',
      }));
    }
  }
  return finish(meta, evaluated, issues, started, evaluated ? undefined : 'no overlapping snapshot/analysis symbols');
}

function checkVerdictRecompute(analysisStocks: Record<string, any>): AccuracyCheck {
  const meta: CheckMeta = {
    id: 'verdict-recompute',
    dimension: 'accuracy',
    label: 'Verdict arithmetic and bands',
    description: 'Score, grade, rating, screen blend and fair-value margin of safety are internally consistent.',
    method: 'Recompute grade and rating from the score, blend the three screen scores with 0.45/0.35/0.20 weights, verify fair-value ordering and recompute margin of safety = (fair value − price) / fair value.',
    authority: 'Model rules in frontend/src/lib/funda.ts',
  };
  const started = Date.now();
  const mk = issueMaker(meta);
  const issues: AccuracyIssue[] = [];
  const entries = Object.entries(analysisStocks);
  for (const [sym, raw] of entries) {
    const s = asRecord(raw);
    const v = asRecord(s.verdict);
    const screens = asRecord(s.screens);
    const price = num(s.price);
    if (!Object.keys(v).length) {
      issues.push(mk('error', 'verdict', 'verdict block is missing', { symbol: sym }));
      continue;
    }
    const score = num(v.score);
    if (score == null || score < 0 || score > 100 || !Number.isInteger(score)) {
      issues.push(mk('error', 'score', 'verdict score must be an integer 0..100', { symbol: sym, observed: v.score ?? null }));
    } else {
      if (v.grade !== gradeFor(score)) issues.push(mk('error', 'grade', 'grade does not match score band', { symbol: sym, observed: v.grade ?? null, expected: gradeFor(score) }));
      if (v.rating !== ratingForScore(score)) issues.push(mk('error', 'rating', 'rating does not match score band', { symbol: sym, observed: v.rating ?? null, expected: ratingForScore(score) }));
    }
    const screenScores: number[] = [];
    for (const key of ['buffett', 'lynch', 'graham'] as const) {
      const screen = asRecord(screens[key]);
      const sc = num(screen.score);
      if (sc == null) {
        issues.push(mk('error', `screens.${key}`, `${key} screen score is missing`, { symbol: sym }));
        continue;
      }
      screenScores.push(sc);
      if (screen.grade !== gradeFor(sc)) {
        issues.push(mk('warning', `screens.${key}.grade`, 'screen grade does not match its score band (stale grade cache?)', {
          symbol: sym,
          observed: screen.grade ?? null,
          expected: gradeFor(sc),
        }));
      }
    }
    if (score != null && screenScores.length === 3) {
      const expected = Math.round(0.45 * screenScores[0] + 0.35 * screenScores[1] + 0.2 * screenScores[2]);
      if (Math.abs(expected - score) > 1) {
        issues.push(mk('error', 'score', 'verdict score does not match the weighted screen blend', { symbol: sym, observed: score, expected }));
      }
    }
    const mid = num(v.fairValueMid);
    const low = num(v.fairValueLow);
    const high = num(v.fairValueHigh);
    const mos = num(v.marginOfSafety);
    if (mid == null) {
      if (low != null || high != null) issues.push(mk('error', 'fairValue', 'fair-value band present while fair-value midpoint is null', { symbol: sym }));
      if (mos != null && Math.abs(mos) > 0.5) issues.push(mk('error', 'marginOfSafety', 'margin of safety should be 0 when no fair value exists', { symbol: sym, observed: mos }));
    } else if (mid > 0) {
      if (low != null && high != null && !(low <= mid && mid <= high)) {
        issues.push(mk('error', 'fairValue', 'fair value low <= mid <= high is violated', { symbol: sym, observed: `${low} / ${mid} / ${high}` }));
      }
      if (price != null && price > 0 && mos != null) {
        const expected = Math.round(((mid - price) / mid) * 100);
        const tolerance = Math.max(1, Math.abs(expected) * 0.02);
        if (Math.abs(expected - mos) > tolerance) {
          issues.push(mk('error', 'marginOfSafety', 'margin of safety does not match (fair value − price) / fair value', {
            symbol: sym,
            observed: mos,
            expected,
          }));
        }
      }
    }
    const opinion = asRecord(s.opinion);
    if (opinion.stance && !['BUY', 'HOLD', 'SELL'].includes(String(opinion.stance))) {
      issues.push(mk('error', 'opinion.stance', 'unknown opinion stance', { symbol: sym, observed: opinion.stance }));
    }
    const conviction = num(opinion.conviction);
    if (conviction != null && (conviction < 0 || conviction > 100)) {
      issues.push(mk('error', 'opinion.conviction', 'conviction must be 0..100', { symbol: sym, observed: conviction }));
    }
    if (opinion.stance === 'BUY' && v.modelUnreliable === true) {
      issues.push(mk('warning', 'opinion.stance', 'BUY stance while the model is marked unreliable', { symbol: sym }));
    }
  }
  return finish(meta, entries.length, issues, started);
}

function checkRatioIdentities(analysisStocks: Record<string, any>): AccuracyCheck {
  const meta: CheckMeta = {
    id: 'ratio-identities',
    dimension: 'accuracy',
    label: 'Ratio identity checks',
    description: 'PE, PB and PEG agree with the price, EPS, book value and growth inputs that feed them.',
    method: 'PE ≈ price / EPS and PB ≈ price / book value within 15%; PEG = PE / growth within 0.06 when both inputs are positive and computable.',
    authority: 'Fundamentals arithmetic; validate-fundamentals rules',
  };
  const started = Date.now();
  const mk = issueMaker(meta);
  const issues: AccuracyIssue[] = [];
  const entries = Object.entries(analysisStocks);
  for (const [sym, raw] of entries) {
    const s = asRecord(raw);
    const m = asRecord(s.metrics);
    const price = num(s.price);
    const pe = num(m.pe);
    const pb = num(m.pb);
    const eps = num(m.eps);
    const bookValue = num(m.bookValue);
    const growth = num(m.growth ?? m.earningsGrowth ?? m.revenueGrowth);
    const peg = num(m.peg);
    if (price != null && price > 0 && pe != null && pe > 0 && eps != null && eps > 0) {
      const implied = price / eps;
      if (relDiff(pe, implied) > 0.15) {
        issues.push(mk('warning', 'pe', 'reported P/E differs from price / EPS by more than 15% (provider basis mismatch?)', {
          symbol: sym,
          observed: pe,
          expected: Number(implied.toFixed(2)),
        }));
      }
    }
    if (price != null && price > 0 && pb != null && pb > 0 && bookValue != null && bookValue > 0) {
      const implied = price / bookValue;
      if (relDiff(pb, implied) > 0.15) {
        issues.push(mk('warning', 'pb', 'reported P/B differs from price / book value by more than 15%', {
          symbol: sym,
          observed: pb,
          expected: Number(implied.toFixed(2)),
        }));
      }
    }
    if (pe != null && pe > 0 && growth != null && growth > 0) {
      if (peg == null) {
        issues.push(mk('error', 'peg', 'PEG is null even though PE and growth are positive', { symbol: sym }));
      } else if (Math.abs(peg - pe / growth) > 0.06) {
        issues.push(mk('error', 'peg', 'PEG does not equal PE / growth', { symbol: sym, observed: peg, expected: Number((pe / growth).toFixed(2)) }));
      }
    }
  }
  return finish(meta, entries.length, issues, started);
}

function checkScreenerReconcile(analysisStocks: Record<string, any>, shareholding: Record<string, any>): AccuracyCheck {
  const meta: CheckMeta = {
    id: 'screener-reconcile',
    dimension: 'consistency',
    label: 'Screener golden-source reconciliation',
    description: 'Ratios and holdings shown on the stock page agree with the Screener top-strip values they were reconciled from.',
    method: 'Compare analysis.metrics against shareholding.data[symbol].ratios (PE, ROE, ROCE, book value, dividend yield, 52-week band) with 2% / ₹0.5 tolerance, and promoter/FII within 0.5 percentage points.',
    authority: 'Screener.in top-strip ratios and shareholding pattern (source hierarchy: Screener wins)',
  };
  const started = Date.now();
  const mk = issueMaker(meta);
  const issues: AccuracyIssue[] = [];
  let evaluated = 0;
  for (const [sym, rawRow] of Object.entries(shareholding)) {
    const row = asRecord(rawRow);
    const stock = asRecord(analysisStocks[sym]);
    if (!Object.keys(stock).length) continue;
    const ratios = asRecord(row.ratios);
    if (!Object.keys(ratios).length && row.promoter == null && row.fii == null) continue;
    evaluated += 1;
    const m = asRecord(stock.metrics);
    const ratioSpecs: [string, string, number, number][] = [
      ['pe', 'pe', 0.1, 0.02],
      ['roe', 'roe', 0.1, 0.02],
      ['roce', 'roce', 0.1, 0.02],
      ['bookValue', 'bookValue', 0.5, 0.02],
      ['dividendYield', 'dividendYield', 0.05, 0.02],
      ['high', 'fiftyTwoWeekHigh', 1, 0.01],
      ['low', 'fiftyTwoWeekLow', 1, 0.01],
    ];
    for (const [goldKey, metricKey, absTol, relTol] of ratioSpecs) {
      const gold = num(ratios[goldKey]);
      const actual = num(m[metricKey]);
      if (gold == null) continue;
      if (actual == null) {
        issues.push(mk('warning', metricKey, `Screener ${goldKey} exists but analysis metric is missing`, { symbol: sym, observed: actual, expected: gold, source: 'Screener top-strip' }));
        continue;
      }
      const tolerance = Math.max(absTol, Math.abs(gold) * relTol);
      if (Math.abs(actual - gold) > tolerance) {
        issues.push(mk('warning', metricKey, `analysis metric differs from Screener ${goldKey}`, { symbol: sym, observed: actual, expected: gold, source: 'Screener top-strip' }));
      }
    }
    for (const [goldKey, metricKey, label] of [
      ['promoter', 'promoterHolding', 'promoter holding'],
      ['fii', 'fiiHolding', 'FII holding'],
    ] as const) {
      const gold = num(row[goldKey]);
      const actual = num(m[metricKey]);
      if (gold == null) continue;
      if (actual == null) {
        issues.push(mk('warning', metricKey, `Screener ${label} exists but analysis metric is missing`, { symbol: sym, observed: actual, expected: gold, source: 'Screener shareholding pattern' }));
      } else if (Math.abs(actual - gold) > 0.5) {
        issues.push(mk('warning', metricKey, `analysis ${label} differs from Screener by more than 0.5pp`, { symbol: sym, observed: actual, expected: gold, source: 'Screener shareholding pattern' }));
      }
    }
  }
  return finish(meta, evaluated, issues, started, evaluated ? undefined : 'no shareholding rows with Screener ratios');
}

function checkShareholdingIntegrity(shareholding: Record<string, any>, now: number): AccuracyCheck {
  const meta: CheckMeta = {
    id: 'shareholding-integrity',
    dimension: 'consistency',
    label: 'Shareholding pattern integrity',
    description: 'Quarterly holdings are in range, add up to the full equity, and series endpoints match the headline values.',
    method: 'Check each bucket 0–100%, sum of the present promoter/FII/DII/government/public buckets within 98–101%, latest series value equals the scalar, dates are valid and not future, and source links exist.',
    authority: 'NSE/BSE shareholding pattern + Screener cross-check',
  };
  const started = Date.now();
  const mk = issueMaker(meta);
  const issues: AccuracyIssue[] = [];
  const entries = Object.entries(shareholding);
  for (const [sym, raw] of entries) {
    const r = asRecord(raw);
    if (r.symbol != null && String(r.symbol).toUpperCase() !== sym.toUpperCase()) {
      issues.push(mk('error', 'symbol', 'row symbol does not match its map key', { symbol: sym, observed: String(r.symbol), expected: sym }));
    }
    const values: number[] = [];
    for (const key of ['promoter', 'fii', 'dii', 'government', 'public', 'pledge']) {
      const v = num(r[key]);
      if (v == null) continue;
      if (v < 0 || v > 100) issues.push(mk('error', key, `${key} must be 0..100%`, { symbol: sym, observed: v }));
      if (key !== 'pledge') values.push(v);
    }
    if (values.length >= 3) {
      const sum = values.reduce((a, b) => a + b, 0);
      if (sum > 101.1) issues.push(mk('error', 'shareholding sum', 'shareholding buckets sum above 100%', { symbol: sym, observed: Number(sum.toFixed(2)), expected: '<= 100' }));
      else if (sum < 98) issues.push(mk('warning', 'shareholding sum', 'shareholding buckets do not add up to 100% (missing category or stale row)', { symbol: sym, observed: Number(sum.toFixed(2)), expected: '~100' }));
    }
    for (const [seriesKey, scalarKey] of [['fiiSeries', 'fii'], ['diiSeries', 'dii']] as const) {
      const series = asArray<Record<string, any>>(r[seriesKey]);
      if (!series.length) continue;
      const dates = series.map((point) => String(point.date ?? ''));
      for (const point of series) {
        const v = num(point.value);
        if (v != null && (v < 0 || v > 100)) issues.push(mk('error', seriesKey, 'series value outside 0..100%', { symbol: sym, observed: v }));
        if (point.date != null && !isIsoDate(point.date)) issues.push(mk('error', seriesKey, 'series date is not YYYY-MM-DD', { symbol: sym, observed: String(point.date) }));
      }
      if (dates.some((d, i) => i > 0 && d < dates[i - 1])) issues.push(mk('warning', seriesKey, 'holding series is not sorted by date', { symbol: sym }));
      const last = num(series[series.length - 1]?.value);
      const scalar = num(r[scalarKey]);
      if (last != null && scalar != null && Math.abs(last - scalar) > 0.05) {
        issues.push(mk('warning', scalarKey, 'latest series value does not match headline holding', { symbol: sym, observed: scalar, expected: last }));
      }
    }
    if (r.asOf != null && typeof r.asOf !== 'string') issues.push(mk('error', 'asOf', 'asOf must be text', { symbol: sym }));
    if (r.asOfDate != null && !isIsoDate(r.asOfDate)) issues.push(mk('error', 'asOfDate', 'asOfDate is not YYYY-MM-DD', { symbol: sym, observed: String(r.asOfDate) }));
    const asOfMs = timestampMs(r.asOfDate);
    if (asOfMs != null && asOfMs > now + 2 * 86_400_000) issues.push(mk('warning', 'asOfDate', 'shareholding period date is in the future', { symbol: sym, observed: String(r.asOfDate) }));
    const sources = asRecord(r.sources);
    if (sources.shareholding && !isHttpUrl(sources.shareholding)) {
      issues.push(mk('warning', 'sources.shareholding', 'shareholding source link is not a valid URL', { symbol: sym, observed: String(sources.shareholding) }));
    }
  }
  return finish(meta, entries.length, issues, started);
}

function checkFinancialsIntegrity(analysisStocks: Record<string, any>): AccuracyCheck {
  const meta: CheckMeta = {
    id: 'financials-integrity',
    dimension: 'accuracy',
    label: 'Financial statement integrity',
    description: 'The derived headline financials agree with the latest annual row, and margins compute from sales and profit.',
    method: 'Check defaultView exists, latestYear is present, derived sales/net profit/net margin equal the latest byYear row, and netMargin ≈ netProfit / sales × 100.',
    authority: 'Screener annual statements (P&L / balance sheet / cash flow)',
  };
  const started = Date.now();
  const mk = issueMaker(meta);
  const issues: AccuracyIssue[] = [];
  let evaluated = 0;
  for (const [sym, raw] of Object.entries(analysisStocks)) {
    const s = asRecord(raw);
    const fin = asRecord(s.financials);
    if (!Object.keys(fin).length) continue;
    evaluated += 1;
    const viewKey = typeof fin.defaultView === 'string' ? fin.defaultView : '';
    const views = asRecord(fin.views);
    const view = asRecord(views[viewKey]);
    if (!viewKey || !Object.keys(view).length) {
      issues.push(mk('error', 'financials.defaultView', 'default view is missing from financials.views', { symbol: sym, observed: viewKey || null }));
      continue;
    }
    const derived = asRecord(view.derived);
    const byYear = asArray<Record<string, any>>(derived.byYear);
    if (!byYear.length) {
      issues.push(mk('warning', 'financials.derived', 'no annual financial rows on file yet', { symbol: sym }));
      continue;
    }
    const latestYear = typeof derived.latestYear === 'string' ? derived.latestYear : '';
    const latest = byYear.find((row) => row.year === latestYear);
    if (!latest) {
      issues.push(mk('warning', 'financials.derived.latestYear', 'latestYear is missing or not present in byYear', { symbol: sym, observed: latestYear || null }));
    } else {
      for (const [key, tol] of [['sales', 1], ['netProfit', 1]] as const) {
        const a = num(derived[key]);
        const b = num(latest[key]);
        if (a != null && b != null && Math.abs(a - b) > tol) {
          issues.push(mk('error', `financials.derived.${key}`, `derived ${key} does not match the latest annual row`, { symbol: sym, observed: a, expected: b }));
        }
      }
      const dm = num(derived.netMargin);
      const lm = num(latest.netMargin);
      if (dm != null && lm != null && Math.abs(dm - lm) > 0.5) {
        issues.push(mk('error', 'financials.derived.netMargin', 'derived net margin does not match the latest annual row', { symbol: sym, observed: dm, expected: lm }));
      }
    }
    for (const row of byYear) {
      const sales = num(row.sales);
      const pat = num(row.netProfit);
      const margin = num(row.netMargin);
      if (sales != null && sales > 0 && pat != null && margin != null) {
        const expected = (pat / sales) * 100;
        if (Math.abs(expected - margin) > 1) {
          issues.push(mk('warning', 'financials.byYear.netMargin', 'net margin does not equal net profit / sales', {
            symbol: sym,
            field: 'financials.byYear.netMargin',
            observed: Number(margin.toFixed(2)),
            expected: Number(expected.toFixed(2)),
            message: `FY ${String(row.year).slice(0, 4)}: net margin ${margin} vs ${expected.toFixed(2)} computed`,
          }));
          break;
        }
      }
    }
  }
  return finish(meta, evaluated, issues, started, evaluated ? undefined : 'no financial statements on file');
}

function checkCoverage(analysisStocks: Record<string, any>, shareholding: Record<string, any>, ratios: Record<string, any>): AccuracyCheck[] {
  const out: AccuracyCheck[] = [];
  const analysisCount = Object.keys(analysisStocks).length;

  {
    const meta: CheckMeta = {
      id: 'financials-coverage',
      dimension: 'completeness',
      label: 'Financial-statement coverage',
      description: 'How many fundamentals entries carry detailed financial statements.',
      method: 'Count analysis.stocks entries with a non-empty financials block; below 90% is a coverage warning.',
      authority: 'analysis.json financials coverage; on-demand /api/funda fills gaps',
    };
    const started = Date.now();
    const mk = issueMaker(meta);
    const missing = Object.entries(analysisStocks).filter(([, raw]) => !Object.keys(asRecord(asRecord(raw).financials)).length).map(([sym]) => sym);
    const issues = missing.map((sym) => mk('warning', 'financials', 'no detailed financial statements on file yet', { symbol: sym }));
    const passedCount = analysisCount - missing.length;
    out.push(finish(meta, analysisCount, issues, started, `${passedCount}/${analysisCount} covered`));
  }

  {
    const meta: CheckMeta = {
      id: 'ratio-card-coverage',
      dimension: 'completeness',
      label: 'Screener ratio coverage',
      description: 'Shareholding rows carry the Screener top-strip ratios used to reconcile PE, ROE and book value.',
      method: 'Count shareholding rows with ratios / analysis symbols; report missing coverage as a warning.',
      authority: 'shareholding.json Screener ratios',
    };
    const started = Date.now();
    const mk = issueMaker(meta);
    const issues: AccuracyIssue[] = [];
    let covered = 0;
    for (const sym of Object.keys(analysisStocks)) {
      const row = asRecord(shareholding[sym]);
      if (Object.keys(asRecord(row.ratios)).length > 0) {
        covered += 1;
      } else {
        issues.push(mk('warning', 'shareholding.ratios', 'no Screener ratio row to reconcile this stock against', { symbol: sym }));
      }
    }
    out.push(finish(meta, analysisCount, issues, started, `${covered}/${analysisCount} symbols covered`));
  }

  {
    const meta: CheckMeta = {
      id: 'finology-coverage',
      dimension: 'completeness',
      label: 'Finology key-ratio coverage',
      description: 'Finology Company Essentials and ratio cards are present for the stock page.',
      method: 'Count finology-ratios.json data rows against analysis symbols.',
      authority: 'finology-ratios.json',
    };
    const started = Date.now();
    const mk = issueMaker(meta);
    const count = Object.keys(ratios).length;
    if (!count) return out;
    const issues: AccuracyIssue[] = [];
    if (analysisCount && count / analysisCount < 0.9) {
      issues.push(mk('warning', 'finology-ratios', 'fewer than 90% of covered stocks have Finology ratio rows', { observed: `${count}/${analysisCount}`, expected: '>= 90%' }));
    }
    out.push(finish(meta, analysisCount, issues, started, `${count}/${analysisCount} symbols covered`));
  }
  return out;
}

function checkConcallAccuracy(concallEntries: Record<string, any>, now: number): AccuracyCheck[] {
  const out: AccuracyCheck[] = [];
  {
    const meta: CheckMeta = {
      id: 'concall-summary-accuracy',
      dimension: 'accuracy',
      label: 'Concall summary is useful text',
      description: 'The summary shown for the latest call is a real management summary, not a cover page or operator script.',
      method: 'Run the same isUsableSummary rule used by the UI (rejects empty, filing-error, Regulation 46 cover text, operator welcome scripts and boilerplate-majority summaries).',
      authority: 'Transcript PDFs (Screener/BSE) and StockAnalysis/Quartr summaries',
    };
    const started = Date.now();
    const mk = issueMaker(meta);
    const issues: AccuracyIssue[] = [];
    let evaluated = 0;
    for (const [sym, raw] of Object.entries(concallEntries)) {
      const entry = asRecord(raw);
      const latest = asRecord(entry.latest);
      if (!Object.keys(latest).length) continue;
      evaluated += 1;
      const summary = typeof latest.summary === 'string' ? latest.summary : '';
      if (!isUsableSummary(summary)) {
        issues.push(mk('error', 'latest.summary', 'stored summary is boilerplate or unusable; UI falls back to a cleaned extract', {
          symbol: sym,
          observed: summary.slice(0, 100),
          source: typeof latest.url === 'string' ? latest.url : undefined,
        }));
      }
      const tone = latest.tone;
      if (tone != null && !['confident', 'cautious', 'mixed'].includes(String(tone))) {
        issues.push(mk('error', 'latest.tone', 'unknown concall tone', { symbol: sym, observed: tone }));
      }
      if (latest.eventDate != null) {
        if (!isIsoDate(latest.eventDate)) {
          issues.push(mk('error', 'latest.eventDate', 'event date is not YYYY-MM-DD', { symbol: sym, observed: latest.eventDate }));
        } else if (Date.parse(`${latest.eventDate}T00:00:00Z`) > now + 2 * 86_400_000) {
          issues.push(mk('error', 'latest.eventDate', 'event date is in the future', { symbol: sym, observed: latest.eventDate }));
        }
      }
    }
    out.push(finish(meta, evaluated, issues, started, evaluated ? undefined : 'no concall reads on file'));
  }

  {
    const meta: CheckMeta = {
      id: 'concall-structure-provenance',
      dimension: 'provenance',
      label: 'Concall structure and source links',
      description: 'Structured sections are well formed and every read carries a traceable origin and valid filing link.',
      method: 'Validate section headings/points, origin values, HTTPS source URLs and require origin + source label on structured reads.',
      authority: 'cc/{SYMBOL}.json + concalls.json (Screener, StockAnalysis/Quartr, OpenRouter)',
    };
    const started = Date.now();
    const mk = issueMaker(meta);
    const issues: AccuracyIssue[] = [];
    let evaluated = 0;
    const allowedOrigins = new Set(['stockanalysis', 'openrouter', 'ai', 'screener']);
    for (const [sym, raw] of Object.entries(concallEntries)) {
      const entry = asRecord(raw);
      const calls = asArray<Record<string, any>>(entry.calls).length ? asArray<Record<string, any>>(entry.calls) : [asRecord(entry.latest)].filter((c) => Object.keys(c).length);
      if (!calls.length) continue;
      evaluated += 1;
      for (const call of calls) {
        for (const key of ['url', 'sourceUrl', 'pptUrl', 'slidesUrl', 'reportUrl', 'recUrl'] as const) {
          const value = call[key];
          if (value != null && value !== '' && !isHttpUrl(value)) {
            issues.push(mk('error', `latest.${key}`, `${key} must be an http(s) URL`, { symbol: sym, observed: String(value) }));
          }
        }
        if (call.sections != null) {
          const sections = asArray<Record<string, any>>(call.sections);
          if (!sections.length) issues.push(mk('error', 'latest.sections', 'sections block is present but empty', { symbol: sym }));
          for (const section of sections) {
            if (typeof section.heading !== 'string' || !section.heading.trim()) {
              issues.push(mk('error', 'latest.sections', 'section heading is missing', { symbol: sym }));
            }
            const points = asArray(section.points).filter((p) => typeof p === 'string' && p.trim().length >= 8);
            if (!points.length) issues.push(mk('warning', 'latest.sections', 'section has no usable points', { symbol: sym, observed: String(section.heading ?? '') }));
          }
        }
        if (call.origin != null && !allowedOrigins.has(String(call.origin))) {
          issues.push(mk('error', 'latest.origin', 'unknown concall origin', { symbol: sym, observed: String(call.origin) }));
        }
        if (call.origin === 'stockanalysis' && !isHttpUrl(call.sourceUrl)) {
          issues.push(mk('warning', 'latest.sourceUrl', 'StockAnalysis summary has no canonical summary URL', { symbol: sym }));
        }
        if (call.sections?.length && !call.origin) {
          issues.push(mk('warning', 'latest.origin', 'structured read has no origin/source label (legacy slot)', { symbol: sym }));
        }
        if (!call.origin && call === calls[0]) {
          issues.push(mk('warning', 'latest.origin', 'legacy read has no origin field; next re-mine adds transcript-extract provenance', { symbol: sym }));
        }
      }
    }
    out.push(finish(meta, evaluated, issues, started, evaluated ? undefined : 'no concalls to inspect'));
  }
  return out;
}

function checkDependencyIntegrity(depEntries: Record<string, any>, now: number): AccuracyCheck[] {
  const out: AccuracyCheck[] = [];
  {
    const meta: CheckMeta = {
      id: 'dependency-integrity',
      dimension: 'validity',
      label: 'Supply-chain row validity',
      description: 'Counterparty rows have readable evidence, valid sources, bounded weights and a traceable reverse link when inferred.',
      method: 'Validate names, evidence length, source labels, HTTPS source links, 0–100% share, non-negative amounts, basis enum and inferred-reverse provenance.',
      authority: 'Annual reports, earnings calls, investor presentations and rating notes; counterparty filings for inferred links',
    };
    const started = Date.now();
    const mk = issueMaker(meta);
    const issues: AccuracyIssue[] = [];
    const allowedBasis = new Set(['disclosed-report', 'disclosed-rpt', 'disclosed-fact', 'inferred-reverse']);
    let evaluated = 0;
    for (const [sym, raw] of Object.entries(depEntries)) {
      const entry = asRecord(raw);
      const rows = [
        ...asArray<Record<string, any>>(entry.suppliers).map((row) => ({ row, side: 'supplier' })),
        ...asArray<Record<string, any>>(entry.customers).map((row) => ({ row, side: 'customer' })),
      ];
      if (!rows.length && !asArray(entry.sources).length) continue;
      evaluated += 1;
      for (const source of asArray<Record<string, any>>(entry.sources)) {
        if (typeof source.label !== 'string' || !source.label.trim()) issues.push(mk('error', 'sources', 'filing source label missing', { symbol: sym }));
        if (!isHttpUrl(source.url)) issues.push(mk('error', 'sources', 'filing source URL must be http(s)', { symbol: sym, observed: String(source.url ?? '') }));
      }
      for (const side of ['supplier', 'customer'] as const) {
        for (const row of rows.filter((r) => r.side === side).map((r) => r.row)) {
          if (typeof row.name !== 'string' || row.name.trim().length < 2) issues.push(mk('error', `${side}.name`, 'counterparty name missing', { symbol: sym }));
          if (typeof row.evidence !== 'string' || row.evidence.trim().length < 10) issues.push(mk('error', `${side}.evidence`, 'evidence quote missing or too short', { symbol: sym, observed: String(row.name ?? '') }));
          if (typeof row.source !== 'string' || !row.source.trim()) issues.push(mk('error', `${side}.source`, 'source label missing', { symbol: sym }));
          if (row.sourceUrl != null && !isHttpUrl(row.sourceUrl)) issues.push(mk('error', `${side}.sourceUrl`, 'sourceUrl must be http(s)', { symbol: sym }));
          if (row.share != null) {
            const share = num(row.share);
            if (share == null || share < 0 || share > 100) issues.push(mk('error', `${side}.share`, 'share must be 0..100%', { symbol: sym, observed: row.share }));
          }
          if (row.amount != null) {
            const amount = num(row.amount);
            if (amount == null || amount < 0) issues.push(mk('error', `${side}.amount`, 'amount must be non-negative', { symbol: sym, observed: row.amount }));
          }
          if (row.basis != null && !allowedBasis.has(String(row.basis))) issues.push(mk('error', `${side}.basis`, 'unknown basis', { symbol: sym, observed: String(row.basis) }));
          if (row.basis === 'inferred-reverse' && (!isRecord(row.via) || typeof row.via.symbol !== 'string')) {
            issues.push(mk('error', `${side}.via`, 'inferred-reverse row must name the counterparty filing it came from', { symbol: sym }));
          }
        }
      }
      for (const factor of asArray<Record<string, any>>(entry.factors)) {
        if (typeof factor.label !== 'string' || !factor.label.trim()) issues.push(mk('error', 'factors.label', 'factor label missing', { symbol: sym }));
        if (typeof factor.evidence !== 'string' || factor.evidence.trim().length < 10) issues.push(mk('error', 'factors.evidence', 'factor evidence missing', { symbol: sym, observed: String(factor.label ?? '') }));
        if (typeof factor.source !== 'string' || !factor.source.trim()) issues.push(mk('error', 'factors.source', 'factor source missing', { symbol: sym, observed: String(factor.label ?? '') }));
        if (factor.sourceUrl != null && !isHttpUrl(factor.sourceUrl)) issues.push(mk('error', 'factors.sourceUrl', 'factor sourceUrl must be http(s)', { symbol: sym }));
      }
      if (entry.checkedAt) {
        const t = timestampMs(entry.checkedAt);
        if (t != null && t > now + 86_400_000) issues.push(mk('warning', 'checkedAt', 'checkedAt is in the future', { symbol: sym, observed: String(entry.checkedAt) }));
      }
    }
    out.push(finish(meta, evaluated, issues, started, evaluated ? undefined : 'no dependency rows on file'));
  }

  {
    const meta: CheckMeta = {
      id: 'dependency-provenance',
      dimension: 'provenance',
      label: 'Supply-chain source traceability',
      description: 'Every shown counterparty and factor links to the filing it came from.',
      method: 'Measure direct sourceUrl coverage across counterparty rows and factors; report entries with missing links and legacy rows without a direct URL.',
      authority: 'dependencies.json sources + pipeline sourceUrl field',
    };
    const started = Date.now();
    const mk = issueMaker(meta);
    const issues: AccuracyIssue[] = [];
    let rowsTotal = 0;
    let rowsLinked = 0;
    let factorsTotal = 0;
    let factorsLinked = 0;
    let evaluated = 0;
    for (const [sym, raw] of Object.entries(depEntries)) {
      const entry = asRecord(raw);
      const rows = [...asArray<Record<string, any>>(entry.suppliers), ...asArray<Record<string, any>>(entry.customers)];
      const factors = asArray<Record<string, any>>(entry.factors);
      const sourceUrls = new Set(asArray<Record<string, any>>(entry.sources).map((s) => s.url).filter(Boolean));
      const hasFallback = sourceUrls.size > 0;
      if (!rows.length && !factors.length) continue;
      evaluated += 1;
      rowsTotal += rows.length;
      factorsTotal += factors.length;
      const missingRows = rows.filter((r) => !isHttpUrl(r.sourceUrl)).length;
      const missingFactors = factors.filter((f) => !isHttpUrl(f.sourceUrl)).length;
      rowsLinked += rows.length - missingRows;
      factorsLinked += factors.length - missingFactors;
      if ((missingRows > 0 || missingFactors > 0) && !hasFallback) {
        issues.push(mk('warning', 'sources', 'counterparties/factors have no direct filing URL and no filing source list', { symbol: sym }));
      } else if (missingRows > 0 || missingFactors > 0) {
        issues.push(mk('warning', 'sourceUrl', `${missingRows} of ${rows.length} counterparty rows and ${missingFactors} of ${factors.length} factors lack a direct filing URL (legacy extraction; next read stores it)`, {
          symbol: sym,
          observed: `${rows.length - missingRows}/${rows.length} rows linked`,
        }));
      }
    }
    const check = finish(meta, evaluated, issues, started, `${rowsLinked}/${rowsTotal} rows and ${factorsLinked}/${factorsTotal} factors linked directly`);
    out.push(check);
  }
  return out;
}

function checkNewsIntegrity(newsItems: Record<string, any[]>, now: number): AccuracyCheck {
  const meta: CheckMeta = {
    id: 'news-integrity',
    dimension: 'validity',
    label: 'News validity',
    description: 'Headlines have a title, source, valid link and real publication date.',
    method: 'Validate title/source/url/publishedAt, reject future dates and check the symbol stamp matches the map key.',
    authority: 'Google News RSS / X news artifacts (news.json, x-news.json)',
  };
  const started = Date.now();
  const mk = issueMaker(meta);
  const issues: AccuracyIssue[] = [];
  let evaluated = 0;
  for (const [sym, rawList] of Object.entries(newsItems)) {
    const list = asArray<Record<string, any>>(rawList);
    for (const row of list) {
      evaluated += 1;
      if (typeof row.title !== 'string' || row.title.trim().length < 5) issues.push(mk('error', 'title', 'news title missing', { symbol: sym }));
      if (typeof row.source !== 'string' || !row.source.trim()) issues.push(mk('warning', 'source', 'news source missing', { symbol: sym, observed: String(row.title ?? '') }));
      if (!isHttpUrl(row.url)) issues.push(mk('error', 'url', 'news URL must be http(s)', { symbol: sym, observed: String(row.url ?? '') }));
      if (row.symbol != null && String(row.symbol).toUpperCase() !== sym.toUpperCase()) {
        issues.push(mk('error', 'symbol', 'news row symbol does not match its map key', { symbol: sym, observed: String(row.symbol) }));
      }
      if (typeof row.publishedAt !== 'string' || !row.publishedAt.trim()) {
        issues.push(mk('error', 'publishedAt', 'news publication date missing', { symbol: sym }));
      } else {
        const ts = timestampMs(row.publishedAt);
        if (ts == null) issues.push(mk('error', 'publishedAt', 'news publication date is invalid', { symbol: sym, observed: row.publishedAt }));
        else if (ts > now + 2 * 86_400_000) issues.push(mk('error', 'publishedAt', 'news publication date is in the future', { symbol: sym, observed: row.publishedAt }));
      }
    }
  }
  return finish(meta, evaluated, issues, started);
}

function checkUniverseAndReferential(
  analysisStocks: Record<string, any>,
  universeStocks: Record<string, any>[],
  snapshot: unknown,
  analysisRaw: Record<string, any>,
  universeRaw: Record<string, any>,
): AccuracyCheck {
  const meta: CheckMeta = {
    id: 'universe-referential-integrity',
    dimension: 'consistency',
    label: 'Universe and referential integrity',
    description: 'Every fundamentals/snapshot symbol resolves in the universe, ISINs pass the ISO 6166 check digit and market caps are plausible.',
    method: 'Check declared universe count, ISO 6166 ISIN check digit, analysis symbols present in the universe, snapshot symbols resolvable and market-cap validity.',
    authority: 'universe.json (NSE/BSE listed universe) vs analysis/snapshot artifacts',
  };
  const started = Date.now();
  const mk = issueMaker(meta);
  const issues: AccuracyIssue[] = [];
  if (universeRaw.count != null && Number(universeRaw.count) !== universeStocks.length) {
    issues.push(mk('error', 'universe.count', 'declared universe count does not match the stocks array', { observed: universeRaw.count, expected: universeStocks.length }));
  }
  const universeSymbols = new Set<string>();
  for (const raw of universeStocks) {
    const row = asRecord(raw);
    const sym = String(row.symbol ?? '').trim().toUpperCase();
    if (!sym) {
      issues.push(mk('error', 'universe.symbol', 'universe row has no symbol'));
      continue;
    }
    universeSymbols.add(sym);
    if (row.isin == null || String(row.isin).trim() === '' || String(row.isin).trim().toUpperCase() === 'NA') {
      issues.push(mk('warning', 'universe.isin', 'ISIN missing (or stored as literal NA)', { symbol: sym, observed: row.isin ?? null }));
    } else if (!validIsin(String(row.isin))) {
      issues.push(mk('error', 'universe.isin', 'ISIN fails the ISO 6166 format/check digit', { symbol: sym, observed: String(row.isin) }));
    }
    const mcap = row.mktCap != null ? num(row.mktCap) : null;
    if (row.mktCap != null && (mcap == null || mcap <= 0)) issues.push(mk('warning', 'universe.mktCap', 'market cap is negative/zero/invalid', { symbol: sym, observed: row.mktCap }));
  }
  const snapshotSymbols = asArray<Record<string, any>>(asRecord(snapshot).instruments).map((i) => String(i.symbol ?? '').toUpperCase()).filter(Boolean);
  const missingAnalysis = Object.keys(analysisStocks).filter((sym) => !universeSymbols.has(sym.toUpperCase()));
  for (const sym of missingAnalysis) issues.push(mk('warning', 'universe.membership', 'fundamentals symbol is not present in the universe list', { symbol: sym }));
  const snapshotMissingUniverse = [...new Set(snapshotSymbols)].filter((sym) => !universeSymbols.has(sym));
  for (const sym of snapshotMissingUniverse) issues.push(mk('warning', 'snapshot.membership', 'live snapshot symbol is not present in the universe list', { symbol: sym }));
  const evaluated = universeStocks.length + Object.keys(analysisStocks).length + snapshotSymbols.length;
  return finish(meta, evaluated, issues, started, `${universeStocks.length} universe rows, ${Object.keys(analysisStocks).length} fundamentals, ${snapshotSymbols.length} live quotes`);
}

function checkUniqueness(
  universeStocks: Record<string, any>[],
  snapshot: unknown,
  shareholding: Record<string, any>,
  newsItems: Record<string, any>,
  depEntries: Record<string, any>,
  concallEntries: Record<string, any>,
  sectorAnalysis: unknown,
): AccuracyCheck {
  const meta: CheckMeta = {
    id: 'uniqueness',
    dimension: 'uniqueness',
    label: 'Symbol, headline and counterparty uniqueness',
    description: 'The same stock, ISIN, headline, counterparty or source document is not stored twice.',
    method: 'Detect duplicate universe symbols and ISINs, snapshot symbols, shareholding series dates, news URL/title pairs per symbol, counterparties per side, concall transcript URLs per symbol and sector slugs.',
    authority: 'Primary keys and natural keys of each artifact (symbol, ISIN, URL, date)',
  };
  const started = Date.now();
  const mk = issueMaker(meta);
  const issues: AccuracyIssue[] = [];
  let evaluated = 0;

  const seenSymbols = new Set<string>();
  const seenIsins = new Map<string, string>();
  for (const raw of universeStocks) {
    const row = asRecord(raw);
    const sym = String(row.symbol ?? '').trim().toUpperCase();
    if (!sym) continue;
    evaluated += 1;
    if (seenSymbols.has(sym)) issues.push(mk('error', 'universe.symbol', 'duplicate universe symbol', { symbol: sym }));
    seenSymbols.add(sym);
    const rawIsin = String(row.isin ?? '').trim().toUpperCase();
    if (rawIsin && rawIsin !== 'NA') {
      evaluated += 1;
      if (seenIsins.has(rawIsin)) {
        issues.push(mk('error', 'universe.isin', 'duplicate ISIN shared by two symbols', { symbol: sym, observed: `${rawIsin} also on ${seenIsins.get(rawIsin)}` }));
      } else {
        seenIsins.set(rawIsin, sym);
      }
    }
  }

  const seenSnapshot = new Set<string>();
  for (const row of asArray<Record<string, any>>(asRecord(snapshot).instruments)) {
    const sym = String(row.symbol ?? '').trim().toUpperCase();
    if (!sym) continue;
    evaluated += 1;
    if (seenSnapshot.has(sym)) issues.push(mk('error', 'snapshot.symbol', 'duplicate symbol in snapshot instruments', { symbol: sym }));
    seenSnapshot.add(sym);
  }

  for (const [sym, raw] of Object.entries(shareholding)) {
    const row = asRecord(raw);
    for (const seriesKey of ['fiiSeries', 'diiSeries'] as const) {
      const seenDates = new Set<string>();
      for (const point of asArray<Record<string, any>>(row[seriesKey])) {
        const date = String(point.date ?? '');
        evaluated += 1;
        if (seenDates.has(date)) issues.push(mk('warning', seriesKey, 'duplicate date in holding series', { symbol: sym, observed: date }));
        seenDates.add(date);
      }
    }
  }

  for (const [sym, rawList] of Object.entries(newsItems)) {
    const seen = new Set<string>();
    for (const row of asArray<Record<string, any>>(rawList)) {
      evaluated += 1;
      const key = `${String(row.url ?? '')}|${String(row.title ?? '')}`;
      if (seen.has(key)) issues.push(mk('warning', 'duplicate', 'duplicate headline row on the same symbol', { symbol: sym, observed: String(row.title ?? '').slice(0, 80) }));
      seen.add(key);
    }
  }

  for (const [sym, raw] of Object.entries(depEntries)) {
    const entry = asRecord(raw);
    for (const side of ['supplier', 'customer'] as const) {
      const seen = new Set<string>();
      for (const row of asArray<Record<string, any>>(entry[`${side}s`])) {
        evaluated += 1;
        const key = String(row.symbol ?? row.name ?? '').trim().toLowerCase();
        if (!key) continue;
        if (seen.has(key)) issues.push(mk('warning', `${side}s`, 'duplicate counterparty on the same side', { symbol: sym, observed: String(row.symbol ?? row.name ?? '') }));
        seen.add(key);
      }
    }
  }

  for (const [sym, raw] of Object.entries(concallEntries)) {
    const entry = asRecord(raw);
    const calls = asArray<Record<string, any>>(entry.calls).length
      ? asArray<Record<string, any>>(entry.calls)
      : [asRecord(entry.latest)].filter((c) => Object.keys(c).length);
    const seen = new Set<string>();
    for (const call of calls) {
      evaluated += 1;
      const key = String(call.url ?? call.sourceUrl ?? `${call.eventDate ?? ''}|${call.period ?? ''}`).trim();
      if (!key) continue;
      if (seen.has(key)) issues.push(mk('warning', 'calls', 'duplicate concall entry on the same symbol', { symbol: sym, observed: key }));
      seen.add(key);
    }
  }

  const seenSlugs = new Set<string>();
  for (const row of asArray<Record<string, any>>(asRecord(sectorAnalysis).sectors)) {
    const slug = String(row.slug ?? '');
    if (!slug) continue;
    evaluated += 1;
    if (seenSlugs.has(slug)) issues.push(mk('error', 'sectors.slug', 'duplicate sector slug', { symbol: String(row.name ?? slug), observed: slug }));
    seenSlugs.add(slug);
  }

  return finish(meta, evaluated, issues, started, `${evaluated} natural keys checked`);
}

function checkSectorIntegrity(sectorAnalysis: unknown): AccuracyCheck {
  const meta: CheckMeta = {
    id: 'sector-integrity',
    dimension: 'accuracy',
    label: 'Sector rotation arithmetic',
    description: 'Sector rotation scores follow the documented 0.6 × relative-strength + 0.4 × momentum formula and stay bounded.',
    method: 'Recompute rotationScore for every sector; verify quadrant is valid and breadth/returns are finite.',
    authority: 'sector-analysis.json methodology (0.6 RS + 0.4 momentum)',
  };
  const started = Date.now();
  const mk = issueMaker(meta);
  const sectorData = asRecord(sectorAnalysis);
  const sectors = asArray<Record<string, any>>(sectorData.sectors);
  if (!sectors.length) return finish(meta, 0, [], started, 'sector-analysis.json unavailable');
  const issues: AccuracyIssue[] = [];
  const quadrants = new Set(['leading', 'improving', 'weakening', 'lagging']);
  for (const row of sectors) {
    const slug = String(row.slug ?? '');
    const name = String(row.name ?? slug);
    if (!slug || !name) issues.push(mk('error', 'sectors.identity', 'sector slug/name missing', { observed: slug || name || null }));
    if (!quadrants.has(String(row.quadrant))) issues.push(mk('error', 'sectors.quadrant', 'unknown sector quadrant', { symbol: name, observed: row.quadrant }));
    const rs = num(row.rsScore);
    const mom = num(row.momentumScore);
    const rot = num(row.rotationScore);
    if (rs == null || mom == null || rot == null) {
      issues.push(mk('error', 'sectors.scores', 'rotation inputs/scores must be finite numbers', { symbol: name }));
    } else {
      const expected = 0.6 * rs + 0.4 * mom;
      if (Math.abs(expected - rot) > 0.25) {
        issues.push(mk('error', 'sectors.rotationScore', 'rotationScore does not equal 0.6 × RS + 0.4 × momentum', { symbol: name, observed: rot, expected: Number(expected.toFixed(2)) }));
      }
    }
    for (const key of ['breadth', 'breadth200', 'positive1M'] as const) {
      const value = num(row[key]);
      if (value != null && (value < 0 || value > 100)) issues.push(mk('error', `sectors.${key}`, `${key} must be 0..100%`, { symbol: name, observed: value }));
    }
  }
  return finish(meta, sectors.length, issues, started);
}

function checkFiiDiiIntegrity(fiiDii: unknown, now: number): AccuracyCheck {
  const meta: CheckMeta = {
    id: 'fii-dii-integrity',
    dimension: 'validity',
    label: 'FII/DII flow validity',
    description: 'Flow sessions have unique sorted dates, finite rupee values and source attribution.',
    method: 'Check date order/uniqueness, finite numeric flows, non-future dates and declared source labels.',
    authority: 'NSDL FPI Monitor + Moneycontrol/NSE compiled cash and F&O flows',
  };
  const started = Date.now();
  const mk = issueMaker(meta);
  const data = asRecord(fiiDii);
  const days = asArray<Record<string, any>>(data.days);
  if (!days.length) return finish(meta, 0, [], started, 'fii-dii.json unavailable');
  const issues: AccuracyIssue[] = [];
  const dates = new Set<string>();
  for (const day of days) {
    const date = String(day.date ?? '');
    if (!isIsoDate(date)) issues.push(mk('error', 'date', 'flow session date is not YYYY-MM-DD', { observed: date || null }));
    else {
      const ts = Date.parse(`${date}T00:00:00Z`);
      if (ts > now + 2 * 86_400_000) issues.push(mk('error', 'date', 'flow session date is in the future', { observed: date }));
    }
    if (dates.has(date)) issues.push(mk('warning', 'date', 'duplicate flow session date', { observed: date }));
    dates.add(date);
    for (const key of ['fiiCash', 'diiCash', 'fiiIdxFut', 'fiiIdxOpt', 'fiiStkFut', 'fiiStkOpt'] as const) {
      const v = day[key];
      if (v != null && num(v) == null) issues.push(mk('error', key, 'flow value is not a finite number', { observed: String(v), source: date }));
    }
  }
  const sorted = [...dates];
  if (sorted.some((d, i) => i > 0 && d < sorted[i - 1])) issues.push(mk('warning', 'days', 'flow sessions are not sorted by date'));
  return finish(meta, days.length, issues, started);
}

const FRESHNESS_SPECS: { file: string; label: string; maxAgeHours: number; source: string }[] = [
  { file: 'snapshot.json', label: 'Live snapshot', maxAgeHours: 12, source: 'NSE quote overlay' },
  { file: 'analysis.json', label: 'Fundamentals', maxAgeHours: 48, source: 'Screener/Yahoo nightly batch' },
  { file: 'shareholding.json', label: 'Shareholding', maxAgeHours: 24 * 10, source: 'NSE/BSE + Screener pattern' },
  { file: 'news.json', label: 'News', maxAgeHours: 24, source: 'Google News RSS' },
  { file: 'signals.json', label: 'Signals', maxAgeHours: 24, source: 'Daily signal batch' },
  { file: 'sector-analysis.json', label: 'Sector rotation', maxAgeHours: 36, source: 'Sector rotation batch' },
  { file: 'sector-fundamentals.json', label: 'Sector fundamentals + pulse', maxAgeHours: 36, source: 'Sector fundamentals roll-up' },
  { file: 'fii-dii.json', label: 'FII/DII flows', maxAgeHours: 36, source: 'NSDL/Moneycontrol/NSE' },
  { file: 'sector-flows.json', label: 'Sector FII/DII flows', maxAgeHours: 36, source: 'NSE totals + Yahoo sector baskets + NSDL fortnightly' },
  { file: 'named-deals.json', label: 'Named deals', maxAgeHours: 36, source: 'NSE bulk/block deals' },
  { file: 'global-context.json', label: 'Global lens', maxAgeHours: 36, source: 'Global market context' },
  { file: 'concalls.json', label: 'Concall reads', maxAgeHours: 48, source: 'Screener/StockAnalysis/OpenRouter concall jobs' },
  { file: 'dependencies.json', label: 'Supply-chain map', maxAgeHours: 48, source: 'Annual reports/earnings calls batch' },
  { file: 'commodity-map.json', label: 'Commodity & cost map', maxAgeHours: 24 * 8, source: 'Weekly all-stock commodity linkage build' },
  { file: 'finology-ratios.json', label: 'Finology ratios', maxAgeHours: 24 * 8, source: 'Finology ratios job' },
  { file: 'universe.json', label: 'Universe', maxAgeHours: 24 * 14, source: 'NSE/BSE universe + IPO sync' },
  { file: 'sector-news.json', label: 'Sector news', maxAgeHours: 36, source: 'Sector news batch' },
  { file: 'institutional-activity.json', label: 'Institutional activity', maxAgeHours: 24 * 10, source: 'Shareholding quarter roll-up' },
];

function artifactRecords(data: Record<string, any>): number | null {
  if (Array.isArray(data.stocks)) return data.stocks.length;
  if (isRecord(data.stocks)) return Object.keys(data.stocks).length;
  if (Array.isArray(data.instruments)) return data.instruments.length;
  if (Array.isArray(data.sectors)) return data.sectors.length;
  if (isRecord(data.sectors)) return Object.keys(data.sectors).length;
  if (Array.isArray(data.days)) return data.days.length;
  if (isRecord(data.deals)) return Object.keys(data.deals).length;
  if (isRecord(data.items)) {
    const values = Object.values(data.items);
    return values.length && values.every(Array.isArray)
      ? values.reduce((sum, list) => sum + list.length, 0)
      : values.length;
  }
  if (Array.isArray(data.headlines)) return data.headlines.length;
  if (isRecord(data.data)) return Object.keys(data.data).length;
  if (isRecord(data.symbols)) return Object.keys(data.symbols).length;
  return null;
}

function loadFreshnessArtifacts(root: string, now: number): { artifacts: ProvenanceArtifact[]; issues: AccuracyIssue[] } {
  const meta = {
    id: 'artifact-freshness',
    dimension: 'freshness' as const,
    label: 'Artifact freshness',
    description: 'Every feed is present and younger than its refresh window.',
    method: 'Compare each artifact generatedAt timestamp to its SLA window and report stale/missing feeds.',
    authority: 'Automation schedule and artifact timestamps',
  };
  const mk = issueMaker(meta);
  const artifacts: ProvenanceArtifact[] = [];
  const issues: AccuracyIssue[] = [];
  for (const spec of FRESHNESS_SPECS) {
    const raw = loadJson(root, spec.file);
    const data = asRecord(raw);
    const generatedAt = typeof data.generatedAt === 'string' ? data.generatedAt : null;
    const ms = timestampMs(generatedAt);
    const ageHours = ms == null ? null : Math.round(((now - ms) / 3_600_000) * 10) / 10;
    const missing = raw == null;
    const future = !missing && ms != null && ms > now + 3_600_000;
    const stale = !missing && ageHours != null && ageHours > spec.maxAgeHours;
    artifacts.push({
      file: spec.file,
      label: spec.label,
      generatedAt,
      source: spec.source,
      method: 'generatedAt timestamp in artifact',
      records: artifactRecords(data),
      ageHours,
      status: missing ? 'missing' : stale || future ? 'stale' : 'ok',
    });
    if (missing) issues.push(mk('warning', spec.file, 'artifact is missing', { source: spec.source }));
    else if (ageHours == null) issues.push(mk('warning', spec.file, 'artifact has no valid generatedAt', { source: spec.source }));
    else if (future) issues.push(mk('warning', spec.file, 'artifact generatedAt is in the future', { observed: generatedAt, expected: `<= ${new Date(now).toISOString()}`, source: spec.source }));
    else if (stale) issues.push(mk('warning', spec.file, `artifact is stale: ${ageHours}h old (limit ${spec.maxAgeHours}h)`, { observed: ageHours, expected: `<= ${spec.maxAgeHours}h`, source: spec.source }));
  }
  return { artifacts, issues };
}

function checkArtifactProvenance(root: string, analysisRaw: Record<string, any>, shareholding: Record<string, any>, newsItems: Record<string, any>, depEntries: Record<string, any>): AccuracyCheck {
  const meta: CheckMeta = {
    id: 'artifact-provenance',
    dimension: 'provenance',
    label: 'Source provenance coverage',
    description: 'Artifacts carry timestamps, and rows can be traced to their source (Screener reconciliation, shareholding source link, news source, dependency filing list).',
    method: 'Check generatedAt timestamps, analysis Screener reconciliation markers (where present), shareholding source URLs, news source names and dependency filing lists.',
    authority: 'Source hierarchy: NSE/BSE exchange > Screener > Finology/Yahoo (per docs/devops/SCRAPING-POLICY.md)',
  };
  const started = Date.now();
  const mk = issueMaker(meta);
  const issues: AccuracyIssue[] = [];
  let evaluated = 0;
  const files: [string, Record<string, any>][] = [
    ['analysis.json', analysisRaw],
    ['shareholding.json', asRecord(loadJson(root, 'shareholding.json'))],
    ['news.json', asRecord(loadJson(root, 'news.json'))],
    ['dependencies.json', asRecord(loadJson(root, 'dependencies.json'))],
    ['commodity-map.json', asRecord(loadJson(root, 'commodity-map.json'))],
  ];
  for (const [file, data] of files) {
    evaluated += 1;
    if (!timestampMs(data.generatedAt)) issues.push(mk('warning', file, 'artifact has no valid generatedAt timestamp'));
  }
  for (const sym of Object.keys(shareholding)) {
    evaluated += 1;
    const sources = asRecord(asRecord(shareholding[sym]).sources);
    if (!isHttpUrl(sources.shareholding) && !isHttpUrl(sources.pledge)) {
      issues.push(mk('warning', 'sources', 'shareholding row has no source link', { symbol: sym }));
    }
  }
  let newsMissing = 0;
  let newsTotal = 0;
  for (const list of Object.values(newsItems)) {
    for (const row of asArray<Record<string, any>>(list)) {
      newsTotal += 1;
      if (!isHttpUrl(row.url) || typeof row.source !== 'string' || !row.source.trim()) newsMissing += 1;
    }
  }
  evaluated += newsTotal;
  if (newsMissing) issues.push(mk('warning', 'news.provenance', `${newsMissing} of ${newsTotal} news rows lack a source/url`, { observed: `${newsTotal - newsMissing}/${newsTotal}`, expected: '100%' }));
  let depTotal = 0;
  for (const [sym, raw] of Object.entries(depEntries)) {
    const entry = asRecord(raw);
    const rows = [...asArray(entry.suppliers), ...asArray(entry.customers)];
    if (!rows.length) continue;
    depTotal += 1;
    const hasSource = asArray<Record<string, any>>(entry.sources).some((s) => isHttpUrl(s.url));
    if (!hasSource) {
      issues.push(mk('warning', 'sources', 'dependency entry has no filing source URL', { symbol: sym }));
    }
  }
  evaluated += depTotal;
  return finish(meta, evaluated, issues, started);
}

// ---------------------------------------------------------------------------
// Public entry point
// ---------------------------------------------------------------------------

export function runAccuracyAudit(root: string, now = Date.now()): AccuracyReport {
  const analysisRaw = asRecord(loadJson(root, 'analysis.json'));
  const analysisStocks = asRecord(analysisRaw.stocks);
  const snapshot = loadJson(root, 'snapshot.json');
  const shareholding = asRecord(asRecord(loadJson(root, 'shareholding.json')).data);
  const ratios = asRecord(asRecord(loadJson(root, 'finology-ratios.json')).data);
  const concallEntries = asRecord(asRecord(loadJson(root, 'concalls.json')).data);
  const depEntries = asRecord(asRecord(loadJson(root, 'dependencies.json')).data);
  const newsItems = asRecord(asRecord(loadJson(root, 'news.json')).items);
  const universeRaw = asRecord(loadJson(root, 'universe.json'));
  const universeStocks = asArray<Record<string, any>>(universeRaw.stocks);
  const sectorAnalysis = loadJson(root, 'sector-analysis.json');
  const fiiDii = loadJson(root, 'fii-dii.json');

  const checks: AccuracyCheck[] = [];
  checks.push(checkQuoteArithmetic(snapshot, now));
  checks.push(checkMarketPlausibility(analysisStocks));
  checks.push(checkSnapshotPriceConsistency(snapshot, analysisStocks));
  checks.push(checkVerdictRecompute(analysisStocks));
  checks.push(checkRatioIdentities(analysisStocks));
  checks.push(checkScreenerReconcile(analysisStocks, shareholding));
  checks.push(checkShareholdingIntegrity(shareholding, now));
  checks.push(checkFinancialsIntegrity(analysisStocks));
  checks.push(...checkCoverage(analysisStocks, shareholding, ratios));
  checks.push(...checkConcallAccuracy(concallEntries, now));
  checks.push(...checkDependencyIntegrity(depEntries, now));
  checks.push(checkNewsIntegrity(newsItems, now));
  checks.push(checkUniverseAndReferential(analysisStocks, universeStocks, snapshot, analysisRaw, universeRaw));
  checks.push(checkUniqueness(universeStocks, snapshot, shareholding, newsItems, depEntries, concallEntries, sectorAnalysis));
  checks.push(checkSectorIntegrity(sectorAnalysis));
  checks.push(checkFiiDiiIntegrity(fiiDii, now));

  const freshness = loadFreshnessArtifacts(root, now);
  const freshnessMeta: CheckMeta = {
    id: 'artifact-freshness',
    dimension: 'freshness',
    label: 'Artifact freshness',
    description: 'Every feed is present and younger than its refresh window.',
    method: 'Compare each artifact generatedAt timestamp to its SLA window and report stale/missing feeds.',
    authority: 'Automation schedule and artifact timestamps',
  };
  checks.push(finish(freshnessMeta, freshness.artifacts.length, freshness.issues, Date.now()));
  checks.push(checkArtifactProvenance(root, analysisRaw, shareholding, newsItems, depEntries));

  // Provenance table is cheap to build from the freshness scan plus known sources.
  const provenance: AccuracyReport['provenance'] = {
    artifacts: freshness.artifacts,
    coverage: (() => {
      const stocks = Object.values(analysisStocks);
      const shareRows = Object.values(shareholding);
      const analysisSource = typeof analysisRaw.source === 'string' && analysisRaw.source.trim() ? analysisRaw.source.trim() : '';
      const reconciledAt = typeof analysisRaw.screenerReconciledAt === 'string' ? analysisRaw.screenerReconciledAt : '';
      let newsTotal = 0;
      let newsWithSource = 0;
      for (const list of Object.values(newsItems)) {
        for (const row of asArray<Record<string, any>>(list)) {
          newsTotal += 1;
          if (isHttpUrl(row.url) && typeof row.source === 'string' && row.source.trim()) newsWithSource += 1;
        }
      }
      let callTotal = 0;
      let callLinked = 0;
      let callOrigin = 0;
      for (const raw of Object.values(concallEntries)) {
        const entry = asRecord(raw);
        const calls = asArray<Record<string, any>>(entry.calls).length
          ? asArray<Record<string, any>>(entry.calls)
          : [asRecord(entry.latest)].filter((c) => Object.keys(c).length);
        for (const call of calls) {
          callTotal += 1;
          if (isHttpUrl(call.url) || isHttpUrl(call.sourceUrl)) callLinked += 1;
          if (typeof call.origin === 'string' && call.origin.trim()) callOrigin += 1;
        }
      }
      let depTotal = 0;
      let depLinked = 0;
      for (const raw of Object.values(depEntries)) {
        const entry = asRecord(raw);
        const rows = [...asArray(entry.suppliers), ...asArray(entry.customers)];
        if (!rows.length) continue;
        depTotal += 1;
        if (asArray<Record<string, any>>(entry.sources).some((source) => isHttpUrl(source.url))) depLinked += 1;
      }
      return [
        {
          label: 'Fundamentals source stamp',
          present: analysisSource && stocks.length ? stocks.length : 0,
          total: stocks.length,
          note: `Artifact source: ${analysisSource || 'not recorded'}; Screener reconciliation ${reconciledAt ? `stamped ${reconciledAt.slice(0, 10)}` : 'not stamped'}.`,
        },
        {
          label: 'Shareholding source link',
          present: shareRows.filter((raw) => isHttpUrl(asRecord(asRecord(raw).sources).shareholding)).length,
          total: shareRows.length,
          note: 'Screener/NSE row source link stored alongside the shareholding pattern.',
        },
        {
          label: 'News source + URL',
          present: newsWithSource,
          total: newsTotal,
          note: 'Publisher and link on every stored headline.',
        },
        {
          label: 'Concall filing link',
          present: callLinked,
          total: callTotal,
          note: `Origin label present on ${callOrigin} of ${callTotal} calls; the next re-mine writes stockanalysis/openrouter/screener.`,
        },
        {
          label: 'Supply-chain filing source',
          present: depLinked,
          total: depTotal,
          note: 'Entry-level filing source list; the next read also writes a direct per-row sourceUrl.',
        },
      ];
    })(),
  };

  const dimensionKeys: AccuracyDimension[] = ['accuracy', 'consistency', 'validity', 'completeness', 'freshness', 'provenance', 'uniqueness'];
  const dimensions = Object.fromEntries(
    dimensionKeys.map((dim) => {
      const rows = checks.filter((c) => c.dimension === dim && c.status !== 'skip');
      const totalScore = rows.reduce((sum, c) => sum + (c.evaluated > 0 ? (c.passed / c.evaluated) * 100 : 100), 0);
      const summary: AccuracyDimensionSummary = {
        checks: rows.length,
        passed: rows.filter((c) => c.status === 'pass').length,
        warnings: rows.reduce((n, c) => n + c.warnings, 0),
        errors: rows.reduce((n, c) => n + c.errors, 0),
        score: rows.length ? Math.round(totalScore / rows.length) : 100,
      };
      return [dim, summary];
    }),
  ) as Record<AccuracyDimension, AccuracyDimensionSummary>;

  const scored = checks.filter((c) => c.status !== 'skip');
  const weightSum = scored.reduce((sum, c) => sum + (DIMENSION_WEIGHT[c.dimension] ?? 1), 0);
  const score = scored.length
    ? Math.round(scored.reduce((sum, c) => sum + (c.evaluated > 0 ? (c.passed / c.evaluated) * 100 : 100) * (DIMENSION_WEIGHT[c.dimension] ?? 1), 0) / weightSum)
    : 100;

  const topIssues = checks
    .flatMap((check) => check.examples)
    .sort((a, b) => (a.severity === b.severity ? 0 : a.severity === 'error' ? -1 : 1))
    .slice(0, 160);

  return {
    generatedAt: new Date(now).toISOString(),
    root,
    score,
    dimensions,
    checks,
    issues: topIssues,
    provenance,
    standards: [
      'Every check recomputes or reconciles a displayed value rather than merely checking that a field exists.',
      'Checks use the documented source hierarchy: NSE/BSE exchange > Screener > Finology/Yahoo fallback.',
      'Errors mean a value is impossible or internally contradictory; warnings mean it is unverified, stale, legacy or needs a source cross-check.',
      'The score is a weighted rule-pass rate across accuracy, consistency, validity, completeness, freshness, provenance and uniqueness — not a statistical probability of correctness.',
    ],
  };
}

// A tiny CLI for local/CI use: npx tsx scripts/ci/accuracy-audit.ts --root frontend/public
const isMain = process.argv[1] !== undefined && fileURLToPath(import.meta.url) === process.argv[1];
if (isMain) {
  const rootArg = process.argv.indexOf('--root');
  const root = resolve(rootArg >= 0 ? process.argv[rootArg + 1] : 'frontend/public');
  const report = runAccuracyAudit(root);
  const fail = process.argv.includes('--fail');
  console.log(`accuracy-audit: score ${report.score}/100 · ${report.checks.length} checks`);
  for (const check of report.checks) {
    console.log(`  [${check.status.toUpperCase().padEnd(4)}] ${check.id} — ${check.passed}/${check.evaluated} passed · ${check.errors} errors · ${check.warnings} warnings`);
    for (const example of check.examples.slice(0, 3)) {
      console.log(`         ${example.severity}: ${example.symbol ? `${example.symbol} ` : ''}${example.field}: ${example.message}`);
    }
  }
  if (process.argv.includes('--json')) {
    console.log(JSON.stringify(report, null, 2));
  }
  if (fail && report.checks.some((c) => c.status === 'fail')) process.exitCode = 1;
}
