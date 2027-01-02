/**
 * Data-release gate.
 *
 * The nightly automation publishes market data straight to the `automation-data`
 * branch, where the deployed UI reads it. A malformed or impossible artifact
 * (NaN price, future timestamp, empty news feed, broken signal) would go live
 * silently. This validator checks structure and invariants before publish.
 *
 * Usage:
 *   tsx scripts/ci/validate-artifacts.ts
 *   tsx scripts/ci/validate-artifacts.ts --root published/frontend/public --allow-missing
 *
 * Exit code 1 on errors. Warnings do not fail the build.
 */
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { auditOwnership } from './audit-ownership.ts';

export type Severity = 'error' | 'warning';

export interface Issue {
  file: string;
  severity: Severity;
  check: string;
  message: string;
}

export interface FileResult {
  file: string;
  present: boolean;
  bytes: number;
  records: number | null;
  issues: Issue[];
}

export interface Report {
  generatedAt: string;
  root: string;
  files: FileResult[];
  errors: number;
  warnings: number;
}

type Validator = (data: unknown, file: string, issues: Issue[]) => number | null;

const DAY_MS = 86_400_000;
const NOW = Date.now();

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isNum(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

function isStr(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

function isHttpUrl(value: unknown): boolean {
  if (!isStr(value)) return false;
  try {
    const url = new URL(value);
    return url.protocol === 'http:' || url.protocol === 'https:';
  } catch {
    return false;
  }
}

function toEpoch(value: unknown): number | null {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string') {
    const parsed = Date.parse(value);
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
}

function error(file: string, check: string, message: string): Issue {
  return { file, severity: 'error', check, message };
}

function warning(file: string, check: string, message: string): Issue {
  return { file, severity: 'warning', check, message };
}

function checkTimestamp(file: string, value: unknown, field: string, issues: Issue[]): void {
  const epoch = toEpoch(value);
  if (epoch === null) {
    issues.push(error(file, field, `${field} is missing or not a valid date`));
    return;
  }
  if (epoch > NOW + 2 * DAY_MS) {
    issues.push(error(file, field, `${field} is more than 2 days in the future`));
  }
}

function walkNumbers(file: string, value: unknown, issues: Issue[], path = '', depth = 0): void {
  if (depth > 8) return;
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) issues.push(error(file, path || 'value', `non-finite number at ${path || 'root'}`));
    return;
  }
  if (Array.isArray(value)) {
    for (let i = 0; i < value.length; i += 1) walkNumbers(file, value[i], issues, `${path}[${i}]`, depth + 1);
    return;
  }
  if (isRecord(value)) {
    for (const [key, child] of Object.entries(value)) {
      walkNumbers(file, child, issues, path ? `${path}.${key}` : key, depth + 1);
    }
  }
}

function validateSnapshot(data: unknown, file: string, issues: Issue[]): number | null {
  if (!isRecord(data)) {
    issues.push(error(file, 'root', 'snapshot must be an object'));
    return null;
  }
  checkTimestamp(file, data.generatedAt, 'generatedAt', issues);

  const overview = isRecord(data.overview) ? data.overview : null;
  if (!overview) issues.push(error(file, 'overview', 'overview is missing'));

  // The full instrument universe sits at the top level; overview carries the
  // market summary (index, movers, sectors).
  const instruments = data.instruments;
  let records: number | null = null;
  if (!Array.isArray(instruments)) {
    issues.push(error(file, 'instruments', 'instruments must be an array'));
  } else {
    records = instruments.length;
    if (instruments.length === 0) issues.push(error(file, 'instruments', 'no instruments'));
    for (const [index, instrument] of instruments.entries()) {
      if (!isRecord(instrument)) {
        issues.push(error(file, `instruments[${index}]`, 'instrument must be an object'));
        continue;
      }
      if (!isStr(instrument.symbol)) issues.push(error(file, `instruments[${index}].symbol`, 'symbol required'));
      if (!isNum(instrument.price) || instrument.price <= 0) {
        issues.push(error(file, `instruments[${index}].price`, 'price must be a positive number'));
      }
    }
  }

  if (overview) {
    if (isRecord(overview.index) && overview.index.price !== null && overview.index.price !== undefined) {
      const price = overview.index.price;
      if (!isNum(price) || price <= 0) issues.push(error(file, 'overview.index.price', 'index price must be positive'));
    }

    for (const key of ['gainers', 'losers', 'mostActive', 'sectorPerformance']) {
      const value = overview[key];
      if (value !== undefined && !Array.isArray(value)) {
        issues.push(error(file, `overview.${key}`, `${key} must be an array`));
      }
    }
  }

  if (isRecord(data.report)) {
    for (const key of ['instruments', 'candles', 'signals', 'orders', 'trades', 'openPositions', 'news']) {
      const value = data.report[key];
      if (!isNum(value) || value < 0) issues.push(error(file, `report.${key}`, `${key} must be a non-negative number`));
    }
  } else {
    issues.push(warning(file, 'report', 'report block is missing'));
  }

  walkNumbers(file, data, issues);
  return records;
}

function validateAnalysis(data: unknown, file: string, issues: Issue[]): number | null {
  if (!isRecord(data)) {
    issues.push(error(file, 'root', 'analysis must be an object'));
    return null;
  }
  checkTimestamp(file, data.generatedAt, 'generatedAt', issues);

  const stocks = isRecord(data.stocks) ? data.stocks : null;
  if (!stocks) {
    issues.push(error(file, 'stocks', 'stocks map is missing'));
  } else {
    const entries = Object.entries(stocks);
    if (entries.length === 0) issues.push(error(file, 'stocks', 'stocks map is empty'));
    for (const [symbol, stock] of entries) {
      if (!isRecord(stock)) {
        issues.push(error(file, `stocks.${symbol}`, 'stock must be an object'));
        continue;
      }
      if (!isStr(stock.symbol)) issues.push(error(file, `stocks.${symbol}.symbol`, 'symbol required'));
      if (stock.price !== null && stock.price !== undefined && (!isNum(stock.price) || stock.price <= 0)) {
        issues.push(error(file, `stocks.${symbol}.price`, 'price must be positive or null'));
      }
    }
  }

  if (isRecord(data.sparklines)) {
    for (const [symbol, points] of Object.entries(data.sparklines)) {
      if (!Array.isArray(points)) {
        issues.push(error(file, `sparklines.${symbol}`, 'sparkline must be an array'));
        continue;
      }
      for (const [index, point] of points.entries()) {
        if (!Array.isArray(point) || point.length < 2) {
          issues.push(error(file, `sparklines.${symbol}[${index}]`, 'point must be [timestamp, price]'));
          continue;
        }
        if (!isNum(point[1]) || point[1] <= 0) {
          issues.push(error(file, `sparklines.${symbol}[${index}][1]`, 'sparkline price must be positive'));
        }
      }
    }
  }

  walkNumbers(file, data, issues);
  return stocks ? Object.keys(stocks).length : null;
}

function validateNews(data: unknown, file: string, issues: Issue[]): number | null {
  if (!isRecord(data)) {
    issues.push(error(file, 'root', 'news must be an object'));
    return null;
  }
  checkTimestamp(file, data.generatedAt, 'generatedAt', issues);

  const items = isRecord(data.items) ? data.items : null;
  if (!items) {
    issues.push(error(file, 'items', 'items map is missing'));
    return null;
  }

  let records = 0;
  for (const [symbol, rows] of Object.entries(items)) {
    if (!Array.isArray(rows)) {
      issues.push(error(file, `items.${symbol}`, 'symbol items must be an array'));
      continue;
    }
    records += rows.length;
    for (const [index, item] of rows.entries()) {
      if (!isRecord(item)) {
        issues.push(error(file, `items.${symbol}[${index}]`, 'item must be an object'));
        continue;
      }
      if (!isStr(item.title)) issues.push(error(file, `items.${symbol}[${index}].title`, 'title required'));
      if (!isStr(item.source)) issues.push(error(file, `items.${symbol}[${index}].source`, 'source required'));
      if (!isHttpUrl(item.url)) issues.push(error(file, `items.${symbol}[${index}].url`, 'url must be http(s)'));
      const published = toEpoch(item.publishedAt);
      if (published === null) {
        issues.push(error(file, `items.${symbol}[${index}].publishedAt`, 'publishedAt must be a date'));
      } else if (published > NOW + 2 * DAY_MS) {
        issues.push(error(file, `items.${symbol}[${index}].publishedAt`, 'publishedAt is in the future'));
      }
    }
  }

  if (records === 0) issues.push(warning(file, 'items', 'no news items'));
  return records;
}

function validateSignals(data: unknown, file: string, issues: Issue[]): number | null {
  if (!isRecord(data)) {
    issues.push(error(file, 'root', 'signals must be an object'));
    return null;
  }
  checkTimestamp(file, data.generatedAt, 'generatedAt', issues);

  const buckets = isRecord(data.data) ? data.data : null;
  if (!buckets) {
    issues.push(error(file, 'data', 'data map is missing'));
    return null;
  }

  let records = 0;
  for (const [symbol, signals] of Object.entries(buckets)) {
    if (!Array.isArray(signals)) {
      issues.push(error(file, `data.${symbol}`, 'signals must be an array'));
      continue;
    }
    records += signals.length;
    for (const [index, signal] of signals.entries()) {
      if (!isRecord(signal)) {
        issues.push(error(file, `data.${symbol}[${index}]`, 'signal must be an object'));
        continue;
      }
      if (!isStr(signal.symbol)) issues.push(error(file, `data.${symbol}[${index}].symbol`, 'symbol required'));
      if (!isStr(signal.strategy)) issues.push(error(file, `data.${symbol}[${index}].strategy`, 'strategy required'));
      if (signal.direction !== 'BUY' && signal.direction !== 'SELL') {
        issues.push(error(file, `data.${symbol}[${index}].direction`, 'direction must be BUY or SELL'));
      }
      if (!isNum(signal.price) || signal.price <= 0) {
        issues.push(error(file, `data.${symbol}[${index}].price`, 'price must be positive'));
      }
      if (signal.strength !== undefined && (!isNum(signal.strength) || signal.strength < 0 || signal.strength > 100)) {
        issues.push(error(file, `data.${symbol}[${index}].strength`, 'strength must be 0..100'));
      }
    }
  }

  if (records === 0) issues.push(warning(file, 'data', 'no signals in the artifact'));
  return records;
}

function validateCoverage(data: unknown, file: string, issues: Issue[]): number | null {
  if (!isRecord(data)) {
    issues.push(error(file, 'root', 'coverage must be an object'));
    return null;
  }
  checkTimestamp(file, data.generatedAt, 'generatedAt', issues);

  const universe = data.universe;
  if (!isNum(universe) || universe <= 0) issues.push(error(file, 'universe', 'universe must be positive'));

  if (isRecord(data.totals) && isNum(universe)) {
    for (const [key, value] of Object.entries(data.totals)) {
      if (!isNum(value) || value < 0 || value > universe) {
        issues.push(error(file, `totals.${key}`, 'total must be between 0 and universe'));
      }
    }
  } else {
    issues.push(error(file, 'totals', 'totals map is missing'));
  }

  if (isRecord(data.gaps)) {
    for (const [key, value] of Object.entries(data.gaps)) {
      if (!Array.isArray(value)) issues.push(error(file, `gaps.${key}`, 'gap list must be an array'));
    }
  }

  return isNum(universe) ? universe : null;
}

function validateDependencies(data: unknown, file: string, issues: Issue[]): number | null {
  if (!isRecord(data)) {
    issues.push(error(file, 'root', 'dependencies must be an object'));
    return null;
  }
  checkTimestamp(file, data.generatedAt, 'generatedAt', issues);

  const symbols = isRecord(data.data) ? data.data : null;
  if (!symbols) {
    issues.push(error(file, 'data', 'data map is missing'));
    return null;
  }

  for (const [symbol, entry] of Object.entries(symbols)) {
    if (!isRecord(entry)) {
      issues.push(error(file, `data.${symbol}`, 'entry must be an object'));
      continue;
    }
    for (const key of ['suppliers', 'customers', 'signals', 'relatedParties', 'relatedGroups', 'relatedPartyGroups']) {
      if (entry[key] !== undefined && entry[key] !== null && !Array.isArray(entry[key])) {
        issues.push(error(file, `data.${symbol}.${key}`, `${key} must be an array`));
      }
    }
    // The engine writes "" when a symbol has not been checked yet; that is
    // valid state, not a malformed date.
    if (entry.checkedAt !== undefined && entry.checkedAt !== null && entry.checkedAt !== '' && toEpoch(entry.checkedAt) === null) {
      issues.push(error(file, `data.${symbol}.checkedAt`, 'checkedAt must be a date'));
    }
  }

  return Object.keys(symbols).length;
}

function validateCommodityMap(data: unknown, file: string, issues: Issue[]): number | null {
  if (!isRecord(data)) {
    issues.push(error(file, 'root', 'commodity-map must be an object'));
    return null;
  }
  checkTimestamp(file, data.generatedAt, 'generatedAt', issues);
  if (data.schemaVersion !== 1) {
    issues.push(error(file, 'schemaVersion', 'schemaVersion must be 1'));
  }
  walkNumbers(file, data, issues);
  const symbols = isRecord(data.symbols) ? data.symbols : null;
  if (!symbols) {
    issues.push(error(file, 'symbols', 'symbols map is missing'));
    return null;
  }
  const roles = new Set(['cost', 'revenue', 'input']);
  const bases = new Set(['symbol', 'sector-slug', 'sector-text', 'filing']);
  let emitted = 0;
  const add = (check: string, message: string): void => {
    if (emitted >= 80) return;
    emitted += 1;
    issues.push(error(file, check, message));
  };
  for (const [symbol, raw] of Object.entries(symbols)) {
    if (!isRecord(raw)) {
      add(`symbols.${symbol}`, 'entry must be an object');
      continue;
    }
    if (!isStr(raw.name)) add(`symbols.${symbol}.name`, 'name required');
    if (!Array.isArray(raw.links)) {
      add(`symbols.${symbol}.links`, 'links must be an array');
    } else {
      for (const [index, link] of raw.links.entries()) {
        const path = `symbols.${symbol}.links[${index}]`;
        if (!isRecord(link)) {
          add(path, 'link must be an object');
          continue;
        }
        if (!isStr(link.id)) add(`${path}.id`, 'id required');
        if (!isStr(link.name)) add(`${path}.name`, 'name required');
        if (!isStr(link.ticker)) add(`${path}.ticker`, 'ticker required');
        if (!isStr(link.role) || !roles.has(link.role)) add(`${path}.role`, 'role must be cost/revenue/input');
        if (!isStr(link.note)) add(`${path}.note`, 'note required');
        if (link.basis !== undefined && (!isStr(link.basis) || !bases.has(link.basis))) {
          add(`${path}.basis`, 'basis is invalid');
        }
      }
    }
    if (raw.costSplit !== null && raw.costSplit !== undefined) {
      if (!Array.isArray(raw.costSplit)) {
        add(`symbols.${symbol}.costSplit`, 'costSplit must be an array or null');
      } else {
        for (const [index, row] of raw.costSplit.entries()) {
          if (!isRecord(row) || !isStr(row.label) || !isNum(row.pct) || row.pct < 0 || row.pct > 100) {
            add(`symbols.${symbol}.costSplit[${index}]`, 'costSplit row needs label and pct in 0..100');
          }
        }
      }
    }
    if (raw.rawMaterialPct !== null && raw.rawMaterialPct !== undefined) {
      if (!isNum(raw.rawMaterialPct) || raw.rawMaterialPct < 0 || raw.rawMaterialPct > 100) {
        add(`symbols.${symbol}.rawMaterialPct`, 'rawMaterialPct must be 0..100');
      }
    }
    if (!Array.isArray(raw.factorLabels)) {
      add(`symbols.${symbol}.factorLabels`, 'factorLabels must be an array');
    }
  }
  return Object.keys(symbols).length;
}

function validateUniverse(data: unknown, file: string, issues: Issue[]): number | null {
  if (!isRecord(data)) {
    issues.push(error(file, 'root', 'universe must be an object'));
    return null;
  }
  checkTimestamp(file, data.generatedAt, 'generatedAt', issues);

  const stocks = Array.isArray(data.stocks) ? data.stocks : null;
  if (!stocks) {
    issues.push(error(file, 'stocks', 'stocks must be an array'));
    return null;
  }
  if (isNum(data.count) && data.count !== stocks.length) {
    issues.push(error(file, 'count', `count ${data.count} does not match ${stocks.length} stocks`));
  }
  for (const [index, stock] of stocks.entries()) {
    if (!isRecord(stock)) {
      issues.push(error(file, `stocks[${index}]`, 'stock must be an object'));
      continue;
    }
    if (!isStr(stock.symbol)) issues.push(error(file, `stocks[${index}].symbol`, 'symbol required'));
    if (!isStr(stock.name)) issues.push(error(file, `stocks[${index}].name`, 'name required'));
  }
  return stocks.length;
}

function validateSectors(data: unknown, file: string, issues: Issue[]): number | null {
  if (!isRecord(data)) {
    issues.push(error(file, 'root', 'sectors must be an object'));
    return null;
  }
  checkTimestamp(file, data.updatedAt, 'updatedAt', issues);
  const sectors = isRecord(data.sectors) ? data.sectors : null;
  if (!sectors) {
    issues.push(error(file, 'sectors', 'sectors map is missing'));
    return null;
  }
  if (isNum(data.count) && data.count !== Object.keys(sectors).length) {
    issues.push(error(file, 'count', 'count does not match sectors length'));
  }
  return Object.keys(sectors).length;
}

const RATING_SENTIMENTS = new Set(['positive', 'neutral', 'negative']);
const RATING_CONFIDENCE = new Set(['high', 'medium', 'low', 'none']);

function validateCreditRatings(data: unknown, file: string, issues: Issue[]): number | null {
  if (!isRecord(data)) {
    issues.push(error(file, 'root', 'credit-ratings must be an object'));
    return null;
  }
  checkTimestamp(file, data.generatedAt, 'generatedAt', issues);
  const ratings = isRecord(data.ratings) ? data.ratings : null;
  if (!ratings) {
    issues.push(error(file, 'ratings', 'ratings map is missing'));
    return null;
  }
  for (const [symbol, raw] of Object.entries(ratings)) {
    if (!isRecord(raw)) {
      issues.push(error(file, `ratings.${symbol}`, 'rating record must be an object'));
      continue;
    }
    if (!isStr(raw.checkedAt)) {
      issues.push(error(file, `ratings.${symbol}.checkedAt`, 'checkedAt is required'));
    }
    if (!isNum(raw.score) || raw.score < -1 || raw.score > 1) {
      issues.push(error(file, `ratings.${symbol}.score`, 'score must be within -1..1'));
    }
    if (!Array.isArray(raw.items)) {
      issues.push(error(file, `ratings.${symbol}.items`, 'items must be an array'));
      continue;
    }
    if (raw.confidence !== undefined && !RATING_CONFIDENCE.has(String(raw.confidence))) {
      issues.push(error(file, `ratings.${symbol}.confidence`, 'unknown confidence'));
    }
    for (const [i, item] of raw.items.entries()) {
      if (!isRecord(item)) {
        issues.push(error(file, `ratings.${symbol}.items[${i}]`, 'item must be an object'));
        continue;
      }
      if (!isStr(item.agency)) issues.push(error(file, `ratings.${symbol}.items[${i}].agency`, 'agency is required'));
      if (item.sentiment !== undefined && !RATING_SENTIMENTS.has(String(item.sentiment))) {
        issues.push(error(file, `ratings.${symbol}.items[${i}].sentiment`, 'unknown sentiment'));
      }
      if (item.url !== undefined && item.url !== '' && !isHttpUrl(item.url)) {
        issues.push(error(file, `ratings.${symbol}.items[${i}].url`, 'url must be http(s)'));
      }
    }
  }
  return Object.keys(ratings).length;
}

const QUADRANTS = new Set(['leading', 'improving', 'weakening', 'lagging']);

function validateSectorAnalysis(data: unknown, file: string, issues: Issue[]): number | null {
  if (!isRecord(data)) {
    issues.push(error(file, 'root', 'sector-analysis must be an object'));
    return null;
  }
  checkTimestamp(file, data.asOf, 'asOf', issues);
  const sectors = Array.isArray(data.sectors) ? data.sectors : null;
  if (!sectors || sectors.length === 0) {
    issues.push(error(file, 'sectors', 'sectors must be a non-empty array'));
    return null;
  }
  for (const [i, row] of sectors.entries()) {
    if (!isRecord(row)) {
      issues.push(error(file, `sectors[${i}]`, 'sector row must be an object'));
      continue;
    }
    if (!isStr(row.slug) || !isStr(row.name)) {
      issues.push(error(file, `sectors[${i}]`, 'slug and name are required'));
    }
    if (!QUADRANTS.has(String(row.quadrant))) {
      issues.push(error(file, `sectors[${i}].quadrant`, `unknown quadrant ${String(row.quadrant)}`));
    }
    for (const key of ['rsScore', 'momentumScore', 'rotationScore'] as const) {
      if (!isNum(row[key])) issues.push(error(file, `sectors[${i}].${key}`, `${key} must be finite`));
    }
    if (isNum(row.rsScore) && isNum(row.momentumScore) && isNum(row.rotationScore)) {
      const expected = 0.6 * row.rsScore + 0.4 * row.momentumScore;
      if (Math.abs(expected - row.rotationScore) > 0.25) {
        issues.push(
          error(file, `sectors[${i}].rotationScore`, `rotation ${row.rotationScore} does not equal 0.6*RS + 0.4*momentum (${expected.toFixed(2)})`),
        );
      }
      const expectedQuadrant =
        row.rsScore >= 0 && row.momentumScore >= 0
          ? 'leading'
          : row.rsScore < 0 && row.momentumScore >= 0
            ? 'improving'
            : row.rsScore >= 0 && row.momentumScore < 0
              ? 'weakening'
              : 'lagging';
      if (row.quadrant !== expectedQuadrant) {
        issues.push(error(file, `sectors[${i}].quadrant`, `signs imply ${expectedQuadrant}, stored ${String(row.quadrant)}`));
      }
    }
  }
  const history = isRecord(data.history) ? data.history : null;
  if (!history || !Array.isArray(history.dates) || !isRecord(history.snapshots)) {
    issues.push(error(file, 'history', 'history dates/snapshots are required'));
  } else if (history.dates.length > 0 && String(data.asOf) < String(history.dates[history.dates.length - 1])) {
    issues.push(warning(file, 'asOf', 'asOf is older than the latest history snapshot'));
  }
  const members = isRecord(data.members) ? data.members : null;
  if (!members) issues.push(warning(file, 'members', 'members map is missing'));
  const edge = isRecord(data.edge) ? data.edge : null;
  if (!edge) {
    issues.push(warning(file, 'edge', 'edge block is missing — Bot Brain gate has no evidence'));
  } else if (isRecord(edge.overlay) && !isNum(edge.overlay.excess)) {
    issues.push(warning(file, 'edge.overlay.excess', 'overlay excess is not finite'));
  }
  return sectors.length;
}

function validateSectorFundamentals(data: unknown, file: string, issues: Issue[]): number | null {
  if (!isRecord(data)) {
    issues.push(error(file, 'root', 'sector-fundamentals must be an object'));
    return null;
  }
  checkTimestamp(file, data.generatedAt, 'generatedAt', issues);
  const sectors = Array.isArray(data.sectors) ? data.sectors : null;
  if (!sectors || sectors.length === 0) {
    issues.push(error(file, 'sectors', 'sectors must be a non-empty array'));
    return null;
  }
  for (const [i, row] of sectors.entries()) {
    if (!isRecord(row)) {
      issues.push(error(file, `sectors[${i}]`, 'sector row must be an object'));
      continue;
    }
    if (!isStr(row.slug) || !isStr(row.name)) {
      issues.push(error(file, `sectors[${i}]`, 'slug and name are required'));
    }
    for (const key of ['combinedScore', 'technicalScore', 'fundamentalScore', 'flowScore', 'demandScore'] as const) {
      if (!isNum(row[key]) || row[key] < 0 || row[key] > 100) {
        issues.push(error(file, `sectors[${i}].${key}`, `${key} must be within 0..100`));
      }
    }
    const fundamental = isRecord(row.fundamental) ? row.fundamental : null;
    if (!fundamental) issues.push(error(file, `sectors[${i}].fundamental`, 'fundamental block is required'));
    else if (!isNum(fundamental.stocksCovered) || fundamental.stocksCovered < 0) {
      issues.push(error(file, `sectors[${i}].fundamental.stocksCovered`, 'stocksCovered must be a non-negative number'));
    }
    if (!isRecord(row.technical)) issues.push(error(file, `sectors[${i}].technical`, 'technical block is required'));
    if (!isRecord(row.flows)) issues.push(error(file, `sectors[${i}].flows`, 'flows block is required'));
    if (!isRecord(row.demand)) issues.push(error(file, `sectors[${i}].demand`, 'demand block is required'));
  }
  const market = isRecord(data.market) ? data.market : null;
  if (!market) {
    issues.push(error(file, 'market', 'market block is required'));
  } else {
    if (!isStr(market.stage)) issues.push(error(file, 'market.stage', 'stage is required'));
    if (!isStr(market.cycleRead)) issues.push(error(file, 'market.cycleRead', 'cycleRead is required'));
    if (!isRecord(market.quadrantCounts)) {
      issues.push(error(file, 'market.quadrantCounts', 'quadrantCounts is required'));
    }
  }
  return sectors.length;
}

function validateSectorNews(data: unknown, file: string, issues: Issue[]): number | null {
  if (!isRecord(data)) {
    issues.push(error(file, 'root', 'sector-news must be an object'));
    return null;
  }
  checkTimestamp(file, data.generatedAt, 'generatedAt', issues);
  const sectors = isRecord(data.sectors) ? data.sectors : null;
  if (!sectors) {
    issues.push(error(file, 'sectors', 'sectors map is missing'));
    return null;
  }
  let records = 0;
  for (const [sector, rows] of Object.entries(sectors)) {
    if (!Array.isArray(rows)) {
      issues.push(error(file, `sectors.${sector}`, 'rows must be an array'));
      continue;
    }
    records += rows.length;
    for (const [index, item] of rows.entries()) {
      if (!isRecord(item)) {
        issues.push(error(file, `sectors.${sector}[${index}]`, 'item must be an object'));
        continue;
      }
      if (!isStr(item.title)) issues.push(error(file, `sectors.${sector}[${index}].title`, 'title required'));
      if (!isHttpUrl(item.url)) issues.push(error(file, `sectors.${sector}[${index}].url`, 'url must be http(s)'));
    }
  }
  return records;
}

function validateXNews(data: unknown, file: string, issues: Issue[]): number | null {
  if (!isRecord(data)) {
    issues.push(error(file, 'root', 'x-news must be an object'));
    return null;
  }
  checkTimestamp(file, data.generatedAt, 'generatedAt', issues);
  const items = Array.isArray(data.items) ? data.items : null;
  if (!items) {
    issues.push(error(file, 'items', 'items array is missing'));
    return null;
  }
  for (const [index, item] of items.entries()) {
    if (!isRecord(item)) {
      issues.push(error(file, `items[${index}]`, 'item must be an object'));
      continue;
    }
    if (!isStr(item.title)) issues.push(error(file, `items[${index}].title`, 'title required'));
    if (!isStr(item.source)) issues.push(error(file, `items[${index}].source`, 'source required'));
    if (!isHttpUrl(item.url)) issues.push(error(file, `items[${index}].url`, 'url must be http(s)'));
    if (item.via !== undefined && item.via !== 'x') {
      issues.push(error(file, `items[${index}].via`, "via must be 'x' when present"));
    }
    if (item.expandedUrl !== undefined && !isHttpUrl(item.expandedUrl)) {
      issues.push(error(file, `items[${index}].expandedUrl`, 'expandedUrl must be http(s)'));
    }
    const published = toEpoch(item.publishedAt);
    if (published === null) {
      issues.push(error(file, `items[${index}].publishedAt`, 'publishedAt must be a date'));
    } else if (published > NOW + 2 * DAY_MS) {
      issues.push(error(file, `items[${index}].publishedAt`, 'publishedAt is in the future'));
    }
  }
  return items.length;
}

function validateTechScreen(data: unknown, file: string, issues: Issue[]): number | null {
  if (!isRecord(data)) {
    issues.push(error(file, 'root', 'tech-screen must be an object'));
    return null;
  }
  checkTimestamp(file, data.asOf, 'asOf', issues);
  const rows = Array.isArray(data.rows) ? data.rows : null;
  if (!rows) {
    issues.push(error(file, 'rows', 'rows must be an array'));
    return null;
  }
  if (isNum(data.count) && data.count !== rows.length) {
    issues.push(error(file, 'count', `count ${data.count} does not match ${rows.length} rows`));
  }
  for (const [index, row] of rows.entries()) {
    if (!isRecord(row)) {
      issues.push(error(file, `rows[${index}]`, 'row must be an object'));
      continue;
    }
    if (!isStr(row.symbol)) issues.push(error(file, `rows[${index}].symbol`, 'symbol required'));
    if (!isNum(row.price) || row.price <= 0) issues.push(error(file, `rows[${index}].price`, 'price must be positive'));
  }
  return rows.length;
}

function validateChartEvents(data: unknown, file: string, issues: Issue[]): number | null {
  if (!isRecord(data)) {
    issues.push(error(file, 'root', 'chart-events must be an object'));
    return null;
  }
  checkTimestamp(file, data.asOf, 'asOf', issues);
  const symbols = isRecord(data.symbols) ? data.symbols : null;
  if (!symbols) {
    issues.push(error(file, 'symbols', 'symbols map is missing'));
    return null;
  }
  if (isNum(data.count) && data.count !== Object.keys(symbols).length) {
    issues.push(error(file, 'count', 'count does not match symbols length'));
  }
  return Object.keys(symbols).length;
}

function validateChartPatterns(data: unknown, file: string, issues: Issue[]): number | null {
  if (!isRecord(data)) {
    issues.push(error(file, 'root', 'chart-patterns must be an object'));
    return null;
  }
  checkTimestamp(file, data.generatedAt, 'generatedAt', issues);
  const patterns = Array.isArray(data.patterns) ? data.patterns : null;
  if (!patterns || patterns.length === 0) {
    issues.push(error(file, 'patterns', 'patterns must be a non-empty array'));
    return null;
  }
  if (isNum(data.patternCount) && data.patternCount !== patterns.length) {
    issues.push(error(file, 'patternCount', `patternCount ${data.patternCount} does not match ${patterns.length} patterns`));
  }
  const matches = Array.isArray(data.matches) ? data.matches : null;
  if (!matches) {
    issues.push(error(file, 'matches', 'matches must be an array'));
    return null;
  }
  for (const [i, row] of matches.entries()) {
    if (!isRecord(row)) {
      issues.push(error(file, `matches.${i}`, 'match must be an object'));
      continue;
    }
    if (typeof row.symbol !== 'string' || !row.symbol) {
      issues.push(error(file, `matches.${i}.symbol`, 'symbol is required'));
    }
    if (typeof row.patternId !== 'string' || !row.patternId) {
      issues.push(error(file, `matches.${i}.patternId`, 'patternId is required'));
    }
    if (!isNum(row.confidence) || row.confidence < 0 || row.confidence > 100) {
      issues.push(error(file, `matches.${i}.confidence`, 'confidence must be between 0 and 100'));
    }
  }
  return matches.length;
}

function validateTvRank(data: unknown, file: string, issues: Issue[]): number | null {
  if (!isRecord(data)) {
    issues.push(error(file, 'root', 'tv-rank must be an object'));
    return null;
  }
  checkTimestamp(file, data.asOf, 'asOf', issues);
  const rows = Array.isArray(data.rows) ? data.rows : null;
  if (!rows) {
    issues.push(error(file, 'rows', 'rows must be an array'));
    return null;
  }
  if (isNum(data.count) && data.count !== rows.length) {
    issues.push(error(file, 'count', `count ${data.count} does not match ${rows.length} rows`));
  }
  return rows.length;
}

function validateFills(data: unknown, file: string, issues: Issue[]): number | null {
  if (!isRecord(data)) {
    issues.push(error(file, 'root', 'fills must be an object'));
    return null;
  }
  checkTimestamp(file, data.generatedAt, 'generatedAt', issues);
  if (!isRecord(data.stats)) issues.push(error(file, 'stats', 'stats map is missing'));
  if (!isRecord(data.fundamentals)) issues.push(error(file, 'fundamentals', 'fundamentals map is missing'));
  if (!isRecord(data.quotes)) issues.push(error(file, 'quotes', 'quotes map is missing'));
  return isRecord(data.fundamentals) ? Object.keys(data.fundamentals).length : null;
}

function validateFiiDii(data: unknown, file: string, issues: Issue[]): number | null {
  if (!isRecord(data)) {
    issues.push(error(file, 'root', 'fii-dii must be an object'));
    return null;
  }
  checkTimestamp(file, data.generatedAt, 'generatedAt', issues);
  const days = Array.isArray(data.days) ? data.days : null;
  if (!days) {
    issues.push(error(file, 'days', 'days must be an array'));
    return null;
  }
  for (const [index, day] of days.entries()) {
    if (!isRecord(day)) {
      issues.push(error(file, `days[${index}]`, 'day must be an object'));
      continue;
    }
    if (!isStr(day.date)) issues.push(error(file, `days[${index}].date`, 'date required'));
    for (const key of ['fiiCash', 'diiCash', 'fiiIdxFut', 'fiiIdxOpt']) {
      const value = day[key];
      if (value !== null && value !== undefined && !isNum(value)) {
        issues.push(error(file, `days[${index}].${key}`, `${key} must be a number or null`));
      }
    }
  }
  return days.length;
}

function validateConcalls(data: unknown, file: string, issues: Issue[]): number | null {
  if (!isRecord(data)) {
    issues.push(error(file, 'root', 'concalls must be an object'));
    return null;
  }
  checkTimestamp(file, data.generatedAt, 'generatedAt', issues);
  const entries = isRecord(data.data) ? data.data : null;
  if (!entries) {
    issues.push(error(file, 'data', 'data map is missing'));
    return null;
  }
  for (const [symbol, entry] of Object.entries(entries)) {
    if (!isRecord(entry)) {
      issues.push(error(file, `data.${symbol}`, 'entry must be an object'));
      continue;
    }
    if (!isStr(entry.symbol)) issues.push(error(file, `data.${symbol}.symbol`, 'symbol required'));
    if (entry.latest !== null && entry.latest !== undefined) {
      if (!isRecord(entry.latest)) {
        issues.push(error(file, `data.${symbol}.latest`, 'latest must be an object or null'));
      } else {
        if (!isStr(entry.latest.summary)) issues.push(error(file, `data.${symbol}.latest.summary`, 'summary required'));
        if (entry.latest.url !== undefined && !isHttpUrl(entry.latest.url)) {
          issues.push(error(file, `data.${symbol}.latest.url`, 'url must be http(s)'));
        }
      }
    }
    for (const key of ['calls', 'announcements', 'newsMatches', 'impacts']) {
      if (entry[key] !== undefined && !Array.isArray(entry[key])) {
        issues.push(error(file, `data.${symbol}.${key}`, `${key} must be an array`));
      }
    }
  }
  return Object.keys(entries).length;
}

function validatePaperWeek(data: unknown, file: string, issues: Issue[]): number | null {
  if (!isRecord(data)) {
    issues.push(error(file, 'root', 'paper week must be an object'));
    return null;
  }
  checkTimestamp(file, data.ts, 'ts', issues);
  for (const key of ['in', 'us']) {
    if (data[key] !== undefined && !Array.isArray(data[key])) {
      issues.push(error(file, key, `${key} must be an array`));
    }
  }
  return Array.isArray(data.in) ? data.in.length : null;
}

function validatePaperLearning(data: unknown, file: string, issues: Issue[]): number | null {
  if (!isRecord(data)) {
    issues.push(error(file, 'root', 'paper learning must be an object'));
    return null;
  }
  checkTimestamp(file, data.updatedAt, 'updatedAt', issues);
  if (!isRecord(data.strategies)) issues.push(error(file, 'strategies', 'strategies map is missing'));
  if (data.lessons !== undefined && !Array.isArray(data.lessons)) {
    issues.push(error(file, 'lessons', 'lessons must be an array'));
  }
  return isRecord(data.strategies) ? Object.keys(data.strategies).length : null;
}

function validateShareholding(data: unknown, file: string, issues: Issue[]): number | null {
  if (!isRecord(data)) {
    issues.push(error(file, 'root', 'shareholding must be an object'));
    return null;
  }
  checkTimestamp(file, data.generatedAt, 'generatedAt', issues);
  const rows = isRecord(data.data) ? data.data : null;
  if (!rows) {
    issues.push(error(file, 'data', 'data map is missing'));
    return null;
  }
  for (const [symbol, row] of Object.entries(rows)) {
    if (!isRecord(row)) {
      issues.push(error(file, `data.${symbol}`, 'row must be an object'));
      continue;
    }
    if (!isStr(row.symbol)) issues.push(error(file, `data.${symbol}.symbol`, 'symbol required'));
    if (!isStr(row.asOf)) issues.push(error(file, `data.${symbol}.asOf`, 'asOf required'));
    for (const key of ['promoter', 'fii', 'dii', 'government', 'public', 'pledge']) {
      const value = row[key];
      if (value !== null && value !== undefined && (!isNum(value) || value < 0 || value > 100)) {
        issues.push(error(file, `data.${symbol}.${key}`, `${key} must be 0..100 or null`));
      }
    }
    for (const key of ['fiiSeries', 'diiSeries']) {
      const series = row[key];
      if (series === undefined) continue;
      if (!Array.isArray(series)) {
        issues.push(error(file, `data.${symbol}.${key}`, `${key} must be an array`));
        continue;
      }
      for (const [index, point] of series.entries()) {
        if (!isRecord(point) || !isStr(point.date) || !isStr(point.label)) {
          issues.push(error(file, `data.${symbol}.${key}.${index}`, 'point needs date and label'));
          continue;
        }
        if (point.value !== null && (!isNum(point.value) || point.value < 0 || point.value > 100)) {
          issues.push(error(file, `data.${symbol}.${key}.${index}.value`, 'value must be 0..100 or null'));
        }
      }
    }
    if (!isRecord(row.sources)) issues.push(error(file, `data.${symbol}.sources`, 'sources map required'));
  }
  return Object.keys(rows).length;
}

function validateInstitutionalActivity(data: unknown, file: string, issues: Issue[]): number | null {
  if (!isRecord(data)) {
    issues.push(error(file, 'root', 'institutional-activity must be an object'));
    return null;
  }
  checkTimestamp(file, data.generatedAt, 'generatedAt', issues);
  const stocks = Array.isArray(data.stocks) ? data.stocks : null;
  const sectors = Array.isArray(data.sectors) ? data.sectors : null;
  if (!stocks || !sectors) {
    issues.push(error(file, 'root', 'stocks and sectors arrays are required'));
    return null;
  }
  if (!isNum(data.coverage) || data.coverage < 0) {
    issues.push(error(file, 'coverage', 'coverage must be a non-negative number'));
  }
  for (const [index, stock] of stocks.entries()) {
    if (!isRecord(stock) || !isStr(stock.symbol) || !isStr(stock.name)) {
      issues.push(error(file, `stocks.${index}`, 'stock needs symbol and name'));
      continue;
    }
    for (const key of ['fiiDeltaPp', 'diiDeltaPp', 'fiiValueCr', 'diiValueCr', 'price', 'fiiQty', 'diiQty']) {
      const value = stock[key];
      if (value !== null && value !== undefined && !isNum(value)) {
        issues.push(error(file, `stocks.${index}.${key}`, `${key} must be a number or null`));
      }
    }
  }
  for (const [index, sector] of sectors.entries()) {
    if (!isRecord(sector) || !isStr(sector.slug) || !isStr(sector.name)) {
      issues.push(error(file, `sectors.${index}`, 'sector needs slug and name'));
      continue;
    }
    if (!isNum(sector.stocks)) issues.push(error(file, `sectors.${index}.stocks`, 'stocks count required'));
  }
  return stocks.length;
}

function validateSectorFlows(data: unknown, file: string, issues: Issue[]): number | null {
  if (!isRecord(data)) {
    issues.push(error(file, 'root', 'sector-flows must be an object'));
    return null;
  }
  checkTimestamp(file, data.generatedAt, 'generatedAt', issues);
  if (!isStr(data.asOf)) issues.push(error(file, 'asOf', 'asOf date is required'));
  const windows = Array.isArray(data.windows) ? data.windows : null;
  if (!windows || !windows.length) {
    issues.push(error(file, 'windows', 'windows array is required'));
    return null;
  }
  let rows = 0;
  for (const [index, window] of windows.entries()) {
    if (!isRecord(window) || !isStr(window.id) || !isStr(window.from) || !isStr(window.to)) {
      issues.push(error(file, `windows.${index}`, 'window needs id, from and to'));
      continue;
    }
    if (!isNum(window.sessions) || window.sessions < 1) {
      issues.push(error(file, `windows.${index}.sessions`, 'sessions must be a positive number'));
    }
    const sectors = Array.isArray(window.sectors) ? window.sectors : null;
    if (!sectors || !sectors.length) {
      issues.push(error(file, `windows.${index}.sectors`, 'sector rows are required'));
      continue;
    }
    let fii = 0;
    let dii = 0;
    for (const [rowIndex, sector] of sectors.entries()) {
      if (!isRecord(sector) || !isStr(sector.slug) || !isStr(sector.name)) {
        issues.push(error(file, `windows.${index}.sectors.${rowIndex}`, 'sector needs slug and name'));
        continue;
      }
      if (!isNum(sector.fiiCr) || !isNum(sector.diiCr)) {
        issues.push(error(file, `windows.${index}.sectors.${rowIndex}`, 'sector flows must be finite numbers'));
        continue;
      }
      fii += sector.fiiCr;
      dii += sector.diiCr;
      rows += 1;
    }
    if (isNum(window.fiiTotalCr) && Math.abs(fii - window.fiiTotalCr) > 1) {
      issues.push(error(file, `windows.${index}.fiiTotalCr`, 'sector FII rows do not add up to the window total'));
    }
    if (isNum(window.diiTotalCr) && Math.abs(dii - window.diiTotalCr) > 1) {
      issues.push(error(file, `windows.${index}.diiTotalCr`, 'sector DII rows do not add up to the window total'));
    }
  }
  if (data.reported) {
    const reported = data.reported;
    if (!isRecord(reported) || !isHttpUrl(reported.url)) {
      issues.push(error(file, 'reported', 'reported FPI needs a source URL'));
    } else if (!isRecord(reported.period) || !Array.isArray(reported.period.sectors)) {
      issues.push(error(file, 'reported.period', 'reported period needs sector rows'));
    }
  }
  return rows;
}

function validateNamedDeals(data: unknown, file: string, issues: Issue[]): number | null {
  if (!isRecord(data)) {
    issues.push(error(file, 'root', 'named-deals must be an object'));
    return null;
  }
  checkTimestamp(file, data.generatedAt, 'generatedAt', issues);
  const window = isRecord(data.window) ? data.window : null;
  if (!window || !isStr(window.from) || !isStr(window.to)) {
    issues.push(error(file, 'window', 'window.from and window.to are required'));
  }
  const deals = isRecord(data.deals) ? data.deals : null;
  if (!deals) {
    issues.push(error(file, 'deals', 'deals map is required'));
    return null;
  }
  let rows = 0;
  for (const [symbol, list] of Object.entries(deals)) {
    if (!isStr(symbol) || !Array.isArray(list)) {
      issues.push(error(file, `deals.${symbol}`, 'each symbol needs an array of deals'));
      continue;
    }
    for (const [index, deal] of list.entries()) {
      if (!isRecord(deal)) {
        issues.push(error(file, `deals.${symbol}.${index}`, 'deal must be an object'));
        continue;
      }
      if (deal.side !== 'BUY' && deal.side !== 'SELL') {
        issues.push(error(file, `deals.${symbol}.${index}.side`, 'side must be BUY or SELL'));
      }
      if (deal.category !== 'FII' && deal.category !== 'DII' && deal.category !== 'Other') {
        issues.push(error(file, `deals.${symbol}.${index}.category`, 'category must be FII, DII or Other'));
      }
      if (deal.type !== 'bulk' && deal.type !== 'block') {
        issues.push(error(file, `deals.${symbol}.${index}.type`, 'type must be bulk or block'));
      }
      if (!isStr(deal.client) || !isStr(deal.date)) {
        issues.push(error(file, `deals.${symbol}.${index}`, 'client and date are required'));
      }
      for (const key of ['qty', 'price', 'valueCr']) {
        if (!isNum(deal[key]) || (deal[key] as number) < 0) {
          issues.push(error(file, `deals.${symbol}.${index}.${key}`, `${key} must be a non-negative number`));
        }
      }
      rows += 1;
    }
  }
  return rows;
}

function validateCompanyFacts(data: unknown, file: string, issues: Issue[]): number | null {
  if (!isRecord(data)) {
    issues.push(error(file, 'root', 'company-facts must be an object'));
    return null;
  }
  checkTimestamp(file, data.generatedAt, 'generatedAt', issues);
  const facts = isRecord(data.facts) ? data.facts : null;
  if (!facts) {
    issues.push(error(file, 'facts', 'facts map is required'));
    return null;
  }
  let rows = 0;
  for (const [symbol, entry] of Object.entries(facts)) {
    if (!isRecord(entry)) {
      issues.push(error(file, `facts.${symbol}`, 'entry must be an object'));
      continue;
    }
    if (entry.website !== undefined && !isHttpUrl(entry.website)) {
      issues.push(error(file, `facts.${symbol}.website`, 'website must be http(s)'));
    }
    if (entry.executives !== undefined && !Array.isArray(entry.executives)) {
      issues.push(error(file, `facts.${symbol}.executives`, 'executives must be an array'));
    }
    rows += 1;
  }
  return rows;
}

function validateRevenueGeography(data: unknown, file: string, issues: Issue[]): number | null {
  if (!isRecord(data)) {
    issues.push(error(file, 'root', 'revenue-geography must be an object'));
    return null;
  }
  checkTimestamp(file, data.generatedAt, 'generatedAt', issues);
  const stocks = isRecord(data.stocks) ? data.stocks : null;
  if (!stocks) {
    issues.push(error(file, 'stocks', 'stocks map is required'));
    return null;
  }
  let rows = 0;
  for (const [symbol, entry] of Object.entries(stocks)) {
    if (!isRecord(entry)) {
      issues.push(error(file, `stocks.${symbol}`, 'entry must be an object'));
      continue;
    }
    const india = entry.indiaPct;
    const outside = entry.outsidePct;
    if (india !== null && india !== undefined && (!isNum(india) || india < 0 || india > 100)) {
      issues.push(error(file, `stocks.${symbol}.indiaPct`, 'indiaPct must be between 0 and 100'));
    }
    if (outside !== null && outside !== undefined && (!isNum(outside) || outside < 0 || outside > 100)) {
      issues.push(error(file, `stocks.${symbol}.outsidePct`, 'outsidePct must be between 0 and 100'));
    }
    if (isNum(india) && isNum(outside) && Math.abs(india + outside - 100) > 0.5) {
      issues.push(error(file, `stocks.${symbol}`, 'indiaPct + outsidePct must total ~100'));
    }
    if (entry.sourceUrl !== null && entry.sourceUrl !== undefined && !isHttpUrl(entry.sourceUrl)) {
      issues.push(error(file, `stocks.${symbol}.sourceUrl`, 'sourceUrl must be http(s)'));
    }
    if (!Array.isArray(entry.parts) && entry.parts !== undefined) {
      issues.push(error(file, `stocks.${symbol}.parts`, 'parts must be an array'));
    } else if (Array.isArray(entry.parts) && entry.parts.length) {
      let total = 0;
      for (const [index, part] of entry.parts.entries()) {
        if (!isRecord(part) || !isStr(part.label) || !part.label.trim()) {
          issues.push(error(file, `stocks.${symbol}.parts.${index}`, 'part needs a label'));
          continue;
        }
        if (!isNum(part.pct) || part.pct < 0 || part.pct > 100) {
          issues.push(error(file, `stocks.${symbol}.parts.${index}.pct`, 'pct must be between 0 and 100'));
        } else {
          total += part.pct;
        }
      }
      if (Math.abs(total - 100) > 1) {
        issues.push(
          error(
            file,
            `stocks.${symbol}.parts`,
            `country shares must total ~100 (got ${Math.round(total * 100) / 100})`,
          ),
        );
      }
    }
    rows += 1;
  }
  return rows;
}

function validateGlobalContext(data: unknown, file: string, issues: Issue[]): number | null {
  if (!isRecord(data)) {
    issues.push(error(file, 'root', 'global-context must be an object'));
    return null;
  }
  checkTimestamp(file, data.generatedAt, 'generatedAt', issues);
  const uncertainty = isRecord(data.uncertainty) ? data.uncertainty : null;
  if (!uncertainty || !isNum(uncertainty.score) || uncertainty.score < 0 || uncertainty.score > 100) {
    issues.push(error(file, 'uncertainty.score', 'score must be between 0 and 100'));
  }
  if (!isStr(uncertainty?.label)) issues.push(error(file, 'uncertainty.label', 'label is required'));
  const components = Array.isArray(uncertainty?.components) ? uncertainty.components : [];
  if (!components.length) issues.push(error(file, 'uncertainty.components', 'at least one component is required'));
  const market = isRecord(data.market) ? data.market : null;
  if (!market || !isStr(market.short) || !isStr(market.long)) {
    issues.push(error(file, 'market', 'short and long reads are required'));
  }
  const headlines = Array.isArray(data.headlines) ? data.headlines : [];
  for (const [index, headline] of headlines.entries()) {
    if (!isRecord(headline) || !isStr(headline.title) || !isStr(headline.source) || !isHttpUrl(headline.url)) {
      issues.push(error(file, `headlines.${index}`, 'headline needs title, source and URL'));
    }
  }
  return headlines.length;
}

function validateFinologyRatios(data: unknown, file: string, issues: Issue[]): number | null {
  if (!isRecord(data)) {
    issues.push(error(file, 'root', 'finology-ratios must be an object'));
    return null;
  }
  checkTimestamp(file, data.generatedAt, 'generatedAt', issues);
  const rows = isRecord(data.data) ? data.data : null;
  if (!rows) {
    issues.push(error(file, 'data', 'data map is missing'));
    return null;
  }
  for (const [symbol, row] of Object.entries(rows)) {
    if (!isRecord(row)) {
      issues.push(error(file, `data.${symbol}`, 'row must be an object'));
      continue;
    }
    if (!isStr(row.symbol)) issues.push(error(file, `data.${symbol}.symbol`, 'symbol required'));
    if (!isStr(row.fetchedAt)) issues.push(error(file, `data.${symbol}.fetchedAt`, 'fetchedAt required'));
    const cards = Array.isArray(row.cards) ? row.cards : null;
    if (!cards || cards.length === 0) {
      issues.push(error(file, `data.${symbol}.cards`, 'at least one ratio card is required'));
      continue;
    }
    for (const card of cards) {
      if (!isRecord(card) || !isStr(card.label)) {
        issues.push(error(file, `data.${symbol}.cards`, 'each card needs a label'));
        continue;
      }
      if (card.value !== null && card.value !== undefined && !isNum(card.value)) {
        issues.push(error(file, `data.${symbol}.cards`, `${card.label} value must be a number or null`));
      }
      if (!Array.isArray(card.series)) {
        issues.push(error(file, `data.${symbol}.cards`, `${card.label} series must be an array`));
      }
    }
    if (!Array.isArray(row.essentials) || row.essentials.length === 0) {
      issues.push(warning(file, `data.${symbol}.essentials`, 'Company Essentials is empty'));
    }
  }
  return Object.keys(rows).length;
}

function validatePerplexityFinance(data: unknown, file: string, issues: Issue[]): number | null {
  if (!isRecord(data)) {
    issues.push(error(file, 'root', 'perplexity-finance must be an object'));
    return null;
  }
  checkTimestamp(file, data.generatedAt, 'generatedAt', issues);
  const rows = isRecord(data.data) ? data.data : null;
  if (!rows) {
    issues.push(error(file, 'data', 'data map is missing'));
    return null;
  }
  for (const [symbol, row] of Object.entries(rows)) {
    if (!isRecord(row)) {
      issues.push(error(file, `data.${symbol}`, 'row must be an object'));
      continue;
    }
    if (!isStr(row.symbol)) issues.push(error(file, `data.${symbol}.symbol`, 'symbol required'));
    if (!isStr(row.fetchedAt)) issues.push(error(file, `data.${symbol}.fetchedAt`, 'fetchedAt required'));
    const keyIssues = Array.isArray(row.keyIssues) ? row.keyIssues : null;
    const movements = Array.isArray(row.movements) ? row.movements : null;
    if (!keyIssues) issues.push(error(file, `data.${symbol}.keyIssues`, 'keyIssues must be an array'));
    if (!movements) issues.push(error(file, `data.${symbol}.movements`, 'movements must be an array'));
    if (!keyIssues?.length && !movements?.length) {
      issues.push(warning(file, `data.${symbol}`, 'row has neither key issues nor movements'));
    }
    for (const issue of keyIssues ?? []) {
      if (!isRecord(issue) || !isStr(issue.issue)) {
        issues.push(error(file, `data.${symbol}.keyIssues`, 'each issue needs a title'));
        continue;
      }
      if (!isStr(issue.positive)) issues.push(error(file, `data.${symbol}.keyIssues`, 'positive view must be text'));
      if (!isStr(issue.negative)) issues.push(error(file, `data.${symbol}.keyIssues`, 'negative view must be text'));
    }
    for (const move of movements ?? []) {
      if (!isRecord(move) || !isStr(move.description)) {
        issues.push(error(file, `data.${symbol}.movements`, 'each movement needs a description'));
        continue;
      }
      if (!Array.isArray(move.sources)) {
        issues.push(error(file, `data.${symbol}.movements`, 'movement sources must be an array'));
      }
    }
  }
  return Object.keys(rows).length;
}

function validateCompanyProfiles(data: unknown, file: string, issues: Issue[]): number | null {
  if (!isRecord(data)) {
    issues.push(error(file, 'root', 'company-profiles must be an object'));
    return null;
  }
  checkTimestamp(file, data.generatedAt, 'generatedAt', issues);
  const rows = isRecord(data.data) ? data.data : null;
  if (!rows) {
    issues.push(error(file, 'data', 'data map is missing'));
    return null;
  }
  for (const [symbol, row] of Object.entries(rows)) {
    if (!isRecord(row)) {
      issues.push(error(file, `data.${symbol}`, 'row must be an object'));
      continue;
    }
    if (!isStr(row.symbol)) issues.push(error(file, `data.${symbol}.symbol`, 'symbol required'));
    if (!isStr(row.html) || row.html.trim().length < 40) {
      issues.push(error(file, `data.${symbol}.html`, 'profile html is required'));
    }
    if (!isStr(row.summaryHtml)) issues.push(error(file, `data.${symbol}.summaryHtml`, 'summaryHtml required'));
    if (!isStr(row.asOf)) issues.push(error(file, `data.${symbol}.asOf`, 'asOf required'));
  }
  return Object.keys(rows).length;
}

function validatePaperLatest(data: unknown, file: string, issues: Issue[]): number | null {
  if (!isRecord(data)) {
    issues.push(error(file, 'root', 'paper latest must be an object'));
    return null;
  }
  checkTimestamp(file, data.ts, 'ts', issues);
  if (!isNum(data.initialCapital) || data.initialCapital <= 0) {
    issues.push(error(file, 'initialCapital', 'initialCapital must be positive'));
  }
  for (const key of ['cash', 'equity']) {
    if (!isNum(data[key])) issues.push(error(file, key, `${key} must be a finite number`));
  }
  return null;
}

function validateCashflow(data: unknown, file: string, issues: Issue[]): number | null {
  if (!isRecord(data)) {
    issues.push(error(file, 'root', 'cashflow must be an object'));
    return null;
  }
  checkTimestamp(file, data.generatedAt, 'generatedAt', issues);
  const rows = isRecord(data.data) ? data.data : null;
  if (!rows) {
    issues.push(error(file, 'data', 'data map is missing'));
    return null;
  }
  for (const [symbol, row] of Object.entries(rows)) {
    if (!isRecord(row)) {
      issues.push(error(file, `data.${symbol}`, 'statement must be an object'));
      continue;
    }
    if (!isStr(row.symbol)) issues.push(error(file, `data.${symbol}.symbol`, 'symbol required'));
    if (!isStr(row.fetchedAt)) issues.push(error(file, `data.${symbol}.fetchedAt`, 'fetchedAt required'));
    if (!Array.isArray(row.years)) issues.push(error(file, `data.${symbol}.years`, 'years must be an array'));
    if (!Array.isArray(row.rows) || !row.rows.length) {
      issues.push(error(file, `data.${symbol}.rows`, 'rows must be a non-empty array'));
      continue;
    }
    for (const [index, line] of row.rows.entries()) {
      if (!isRecord(line) || !isStr(line.label) || !Array.isArray(line.values)) {
        issues.push(error(file, `data.${symbol}.rows[${index}]`, 'cash-flow row needs label and values[]'));
      }
    }
  }
  return Object.keys(rows).length;
}

function validateLongTermShifts(data: unknown, file: string, issues: Issue[]): number | null {
  if (!isRecord(data)) {
    issues.push(error(file, 'root', 'long-term-shifts must be an object'));
    return null;
  }
  checkTimestamp(file, data.generatedAt, 'generatedAt', issues);
  const themes = Array.isArray(data.themes) ? data.themes : null;
  const sectors = Array.isArray(data.sectors) ? data.sectors : null;
  if (!themes || !themes.length) issues.push(error(file, 'themes', 'themes must be a non-empty array'));
  if (!sectors || !sectors.length) issues.push(error(file, 'sectors', 'sectors must be a non-empty array'));
  let stocks = 0;
  for (const [index, sector] of (sectors ?? []).entries()) {
    if (!isRecord(sector) || !isStr(sector.slug) || !isStr(sector.name)) {
      issues.push(error(file, `sectors[${index}]`, 'sector needs slug and name'));
      continue;
    }
    const members = Array.isArray(sector.stocks) ? sector.stocks : [];
    stocks += members.length;
    for (const [stockIndex, stock] of members.entries()) {
      if (!isRecord(stock) || !isStr(stock.symbol) || !isNum(stock.longTermShiftScore)) {
        issues.push(error(file, `sectors[${index}].stocks[${stockIndex}]`, 'stock needs symbol and longTermShiftScore'));
      }
    }
  }
  return stocks;
}

function validateCorrectionBreakout(data: unknown, file: string, issues: Issue[]): number | null {
  if (!isRecord(data)) {
    issues.push(error(file, 'root', 'correction-breakout must be an object'));
    return null;
  }
  checkTimestamp(file, data.generatedAt, 'generatedAt', issues);
  const rows = Array.isArray(data.rows) ? data.rows : null;
  if (!rows) {
    issues.push(error(file, 'rows', 'rows must be an array'));
    return null;
  }
  if (isNum(data.count) && data.count !== rows.length) {
    issues.push(error(file, 'count', `count ${data.count} does not match ${rows.length} rows`));
  }
  const stages = new Set(['breakout', 'near_breakout', 'basing']);
  for (const [index, row] of rows.entries()) {
    if (!isRecord(row)) {
      issues.push(error(file, `rows[${index}]`, 'row must be an object'));
      continue;
    }
    if (!isStr(row.symbol)) issues.push(error(file, `rows[${index}].symbol`, 'symbol required'));
    if (!isStr(row.stage) || !stages.has(row.stage)) {
      issues.push(error(file, `rows[${index}].stage`, 'stage must be breakout, near_breakout or basing'));
    }
    if (!isNum(row.confidence) || row.confidence < 0 || row.confidence > 100) {
      issues.push(error(file, `rows[${index}].confidence`, 'confidence must be 0-100'));
    }
    if (!isNum(row.price) || row.price <= 0) {
      issues.push(error(file, `rows[${index}].price`, 'price must be positive'));
    }
  }
  return rows.length;
}

function validateCorrectionBreakoutHistory(data: unknown, file: string, issues: Issue[]): number | null {
  if (!isRecord(data)) {
    issues.push(error(file, 'root', 'correction-breakout-history must be an object'));
    return null;
  }
  checkTimestamp(file, data.generatedAt, 'generatedAt', issues);
  if (!isNum(data.horizonSessions) || data.horizonSessions <= 0) {
    issues.push(error(file, 'horizonSessions', 'horizonSessions must be positive'));
  }
  const predictions = Array.isArray(data.predictions) ? data.predictions : null;
  if (!predictions) {
    issues.push(error(file, 'predictions', 'predictions must be an array'));
    return null;
  }
  const statuses = new Set(['pending', 'breakout', 'no_breakout', 'failed']);
  const stages = new Set(['breakout', 'near_breakout', 'basing']);
  for (const [index, row] of predictions.entries()) {
    if (!isRecord(row)) {
      issues.push(error(file, `predictions[${index}]`, 'prediction must be an object'));
      continue;
    }
    if (!isStr(row.id)) issues.push(error(file, `predictions[${index}].id`, 'id required'));
    if (!isStr(row.symbol)) issues.push(error(file, `predictions[${index}].symbol`, 'symbol required'));
    if (!isStr(row.predictedDate)) {
      issues.push(error(file, `predictions[${index}].predictedDate`, 'predictedDate required'));
    }
    if (!isStr(row.stage) || !stages.has(row.stage)) {
      issues.push(error(file, `predictions[${index}].stage`, 'stage must be breakout, near_breakout or basing'));
    }
    if (!isNum(row.confidence) || row.confidence < 0 || row.confidence > 100) {
      issues.push(error(file, `predictions[${index}].confidence`, 'confidence must be 0-100'));
    }
    if (!isNum(row.price) || row.price <= 0) {
      issues.push(error(file, `predictions[${index}].price`, 'price must be positive'));
    }
    const outcome = isRecord(row.outcome) ? row.outcome : null;
    if (!outcome) {
      issues.push(error(file, `predictions[${index}].outcome`, 'outcome required'));
      continue;
    }
    if (!isStr(outcome.status) || !statuses.has(outcome.status)) {
      issues.push(error(file, `predictions[${index}].outcome.status`, 'invalid outcome status'));
    }
    if (!Array.isArray(outcome.why)) {
      issues.push(error(file, `predictions[${index}].outcome.why`, 'why must be an array'));
    }
  }
  return predictions.length;
}

function validatePaperState(data: unknown, file: string, issues: Issue[]): number | null {
  if (!isRecord(data)) {
    issues.push(error(file, 'root', 'paper state must be an object'));
    return null;
  }
  if (!isNum(data.initialCapital) || data.initialCapital <= 0) {
    issues.push(error(file, 'initialCapital', 'initialCapital must be positive'));
  }
  if (!isNum(data.cash)) issues.push(error(file, 'cash', 'cash must be a finite number'));
  const trades = Array.isArray(data.trades) ? data.trades : null;
  if (!trades) issues.push(error(file, 'trades', 'trades must be an array'));
  return trades?.length ?? null;
}

function validatePaperLongterm(data: unknown, file: string, issues: Issue[]): number | null {
  if (!isRecord(data)) {
    issues.push(error(file, 'root', 'paper longterm book must be an object'));
    return null;
  }
  checkTimestamp(file, data.ts, 'ts', issues);
  const bots = Array.isArray(data.bots) ? data.bots : null;
  if (!bots || bots.length === 0) {
    issues.push(error(file, 'bots', 'bots must be a non-empty array'));
  } else {
    for (const [i, bot] of bots.entries()) {
      if (!isRecord(bot) || !isStr(bot.id) || !isStr(bot.name)) {
        issues.push(error(file, `bots[${i}]`, 'bot needs id and name'));
        continue;
      }
      for (const key of ['allocated', 'cash', 'equity', 'totalPnl']) {
        if (!isNum(bot[key])) issues.push(error(file, `bots[${i}].${key}`, `${key} must be finite`));
      }
    }
  }
  for (const key of ['open', 'watchlist', 'closed']) {
    if (!Array.isArray(data[key])) issues.push(error(file, key, `${key} must be an array`));
  }
  const summary = isRecord(data.summary) ? data.summary : null;
  if (!summary) issues.push(error(file, 'summary', 'summary block missing'));
  else for (const key of ['equity', 'totalPnl', 'openPositions', 'watching', 'closedTrades']) {
    if (!isNum(summary[key])) issues.push(error(file, `summary.${key}`, `${key} must be finite`));
  }
  walkNumbers(file, data, issues);
  return bots?.length ?? null;
}

function validatePaperDaily(data: unknown, file: string, issues: Issue[]): number | null {
  if (!isRecord(data)) {
    issues.push(error(file, 'root', 'paper daily must be an object'));
    return null;
  }
  const today = isRecord(data.today) ? data.today : null;
  if (!today) issues.push(error(file, 'today', 'today block is missing'));
  if (today) {
    if (!isStr(today.date)) issues.push(error(file, 'today.date', 'date required'));
    for (const key of ['capital', 'equity']) {
      if (!isNum(today[key])) issues.push(error(file, `today.${key}`, `${key} must be finite`));
    }
  }
  const days = Array.isArray(data.days) ? data.days : null;
  if (!days) issues.push(error(file, 'days', 'days must be an array'));
  return days?.length ?? null;
}

interface Spec {
  file: string;
  core: boolean;
  validate: Validator;
}

export const SPECS: Spec[] = [
  { file: 'snapshot.json', core: true, validate: validateSnapshot },
  { file: 'analysis.json', core: true, validate: validateAnalysis },
  { file: 'news.json', core: true, validate: validateNews },
  { file: 'x-news.json', core: false, validate: validateXNews },
  { file: 'signals.json', core: true, validate: validateSignals },
  { file: 'universe.json', core: true, validate: validateUniverse },
  { file: 'coverage.json', core: false, validate: validateCoverage },
  { file: 'dependencies.json', core: false, validate: validateDependencies },
  { file: 'commodity-map.json', core: false, validate: validateCommodityMap },
  { file: 'cashflow.json', core: false, validate: validateCashflow },
  { file: 'long-term-shifts.json', core: false, validate: validateLongTermShifts },
  { file: 'correction-breakout.json', core: false, validate: validateCorrectionBreakout },
  { file: 'correction-breakout-history.json', core: false, validate: validateCorrectionBreakoutHistory },
  { file: 'sectors.json', core: false, validate: validateSectors },
  { file: 'sector-analysis.json', core: false, validate: validateSectorAnalysis },
  { file: 'sector-fundamentals.json', core: false, validate: validateSectorFundamentals },
  { file: 'credit-ratings.json', core: false, validate: validateCreditRatings },
  { file: 'sector-news.json', core: false, validate: validateSectorNews },
  { file: 'tech-screen.json', core: false, validate: validateTechScreen },
  { file: 'chart-events.json', core: false, validate: validateChartEvents },
  { file: 'chart-patterns.json', core: false, validate: validateChartPatterns },
  { file: 'tv-rank.json', core: false, validate: validateTvRank },
  { file: 'fills.json', core: false, validate: validateFills },
  { file: 'fii-dii.json', core: false, validate: validateFiiDii },
  { file: 'sector-flows.json', core: false, validate: validateSectorFlows },
  { file: 'named-deals.json', core: false, validate: validateNamedDeals },
  { file: 'company-facts.json', core: false, validate: validateCompanyFacts },
  { file: 'revenue-geography.json', core: false, validate: validateRevenueGeography },
  { file: 'global-context.json', core: false, validate: validateGlobalContext },
  { file: 'concalls.json', core: false, validate: validateConcalls },
  { file: 'shareholding.json', core: false, validate: validateShareholding },
  { file: 'institutional-activity.json', core: false, validate: validateInstitutionalActivity },
  { file: 'finology-ratios.json', core: false, validate: validateFinologyRatios },
  { file: 'perplexity-finance.json', core: false, validate: validatePerplexityFinance },
  { file: 'company-profiles.json', core: false, validate: validateCompanyProfiles },
  { file: 'paper/latest.json', core: false, validate: validatePaperLatest },
  { file: 'paper/state.json', core: false, validate: validatePaperState },
  { file: 'paper/daily.json', core: false, validate: validatePaperDaily },
  { file: 'paper/longterm.json', core: false, validate: validatePaperLongterm },
  { file: 'paper/week.json', core: false, validate: validatePaperWeek },
  { file: 'paper/learning.json', core: false, validate: validatePaperLearning },
];

export function validateDocument(file: string, data: unknown): Issue[] {
  const spec = SPECS.find((candidate) => candidate.file === file);
  if (!spec) throw new Error(`Unknown artifact: ${file}`);
  const issues: Issue[] = [];
  spec.validate(data, file, issues);
  return issues;
}

export function validateArtifactSet(root: string, options: { allowMissing?: boolean; skipOwnership?: boolean } = {}): Report {
  const files: FileResult[] = [];
  const parsed = new Map<string, unknown>();

  for (const spec of SPECS) {
    const path = join(root, spec.file);
    if (!existsSync(path)) {
      const severity: Severity = spec.core && !options.allowMissing ? 'error' : 'warning';
      files.push({
        file: spec.file,
        present: false,
        bytes: 0,
        records: null,
        issues: [{ file: spec.file, severity, check: 'presence', message: 'artifact is missing' }],
      });
      continue;
    }

    const bytes = statSync(path).size;
    let data: unknown;
    const issues: Issue[] = [];
    try {
      data = JSON.parse(readFileSync(path, 'utf8'));
    } catch (err) {
      issues.push(error(spec.file, 'json', err instanceof Error ? err.message : 'invalid JSON'));
      files.push({ file: spec.file, present: true, bytes, records: null, issues });
      continue;
    }

    const records = spec.validate(data, spec.file, issues);
    parsed.set(spec.file, data);
    files.push({ file: spec.file, present: true, bytes, records, issues });
  }

  // Cross-artifact gate: promoter/FII holdings and every management/opinion
  // sentence derived from them must agree with the shareholding pattern, and
  // a stock with no pattern row must not publish a legacy quote-feed proxy.
  const analysisFile = files.find((file) => file.file === 'analysis.json');
  if (!options.skipOwnership && analysisFile && parsed.has('analysis.json') && parsed.has('shareholding.json')) {
    const analysisData = parsed.get('analysis.json');
    const shareData = parsed.get('shareholding.json');
    const stockCount =
      isRecord(analysisData) && isRecord(analysisData.stocks) ? Object.keys(analysisData.stocks).length : 0;
    const shareCount =
      isRecord(shareData) && isRecord(shareData.data) ? Object.keys(shareData.data).length : 0;
    // Cross-check only when the shareholding artifact covers most of the book.
    // Main's checked-in frontend/public copy is intentionally stale/partial
    // (workflows that validate local staging copies without pre-staging
    // shareholding would otherwise fail on 800+ false mismatch errors); the
    // live published copy covers ~99% and is enforced here and in daily-agent.
    if (stockCount > 0 && shareCount / stockCount >= 0.5) {
      for (const finding of auditOwnership(analysisData, shareData)) {
        analysisFile.issues.push(
          error('analysis.json', `ownership-${finding.kind}`, `${finding.symbol}: ${finding.message}`),
        );
      }
    } else {
      analysisFile.issues.push(
        warning('analysis.json', 'ownership-check-skipped', 'shareholding pattern artifact covers <50% of the analysis book; ownership cross-check skipped'),
      );
    }
  }

  const errors = files.reduce((total, file) => total + file.issues.filter((issue) => issue.severity === 'error').length, 0);
  const warnings = files.reduce(
    (total, file) => total + file.issues.filter((issue) => issue.severity === 'warning').length,
    0,
  );

  return {
    generatedAt: new Date().toISOString(),
    root,
    files,
    errors,
    warnings,
  };
}

function readArg(name: string): string | undefined {
  const index = process.argv.indexOf(name);
  return index >= 0 ? process.argv[index + 1] : undefined;
}

function main(): void {
  const root = resolve(readArg('--root') ?? 'frontend/public');
  const reportPath = resolve(readArg('--report') ?? 'reports/artifact-validation.json');
  const allowMissing = process.argv.includes('--allow-missing');
  const skipOwnership = process.argv.includes('--skip-ownership');
  const json = process.argv.includes('--json');

  const report = validateArtifactSet(root, { allowMissing, skipOwnership });

  mkdirSync(dirname(reportPath), { recursive: true });
  writeFileSync(reportPath, `${JSON.stringify(report, null, 2)}\n`);

  if (json) {
    console.log(JSON.stringify(report, null, 2));
  } else {
    console.log(`Artifact validation: ${root}`);
    for (const file of report.files) {
      const errors = file.issues.filter((issue) => issue.severity === 'error').length;
      const warnings = file.issues.filter((issue) => issue.severity === 'warning').length;
      const marker = errors > 0 ? 'FAIL' : warnings > 0 ? 'WARN' : ' OK ';
      const records = file.records === null ? '' : ` (${file.records} records)`;
      console.log(`  [${marker}] ${file.file}${records}`);
      for (const issue of file.issues) {
        console.log(`         ${issue.severity}: ${issue.check}: ${issue.message}`);
      }
    }
    console.log(`\nErrors: ${report.errors}, warnings: ${report.warnings}`);
    console.log(`Report: ${reportPath}`);
  }

  process.exit(report.errors > 0 ? 1 : 0);
}

const isMain = process.argv[1] !== undefined && resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) main();
