import type { Quadrant, SectorRow } from './sectorAnalysis';

export type RegimeId = Quadrant;
export type RegimeFilter = 'all' | RegimeId;
export type SectorSortKey = 'name' | 'regime' | 'score' | 'rs' | 'momentum' | 'weekly' | 'monthly' | 'breadth' | 'leader';
export type SortDir = 'asc' | 'desc';

export interface SectorRegimeMeta {
  id: RegimeId;
  label: string;
  subtitle: string;
  rule: string;
  order: number;
  matches: (row: RegimeSubject) => boolean;
}

type RegimeSubject = {
  quadrant?: Quadrant | string | null;
  rsScore?: number | null;
  momentumScore?: number | null;
};

const QUADRANT_IDS: readonly Quadrant[] = ['leading', 'improving', 'weakening', 'lagging'];

function isQuadrant(value: unknown): value is Quadrant {
  return typeof value === 'string' && (QUADRANT_IDS as readonly string[]).includes(value);
}

function finiteOrZero(value: number | null | undefined): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : 0;
}

/**
 * Exact regime assignment used by the published sector scan
 * (`scripts/ci/sector-analysis.ts`): quadrants are the signs of the
 * percentile-ranked relative-strength (`rsScore`) and `momentumScore` values.
 * Non-finite components are treated as neutral 0 so a partial row still lands
 * in exactly one regime deterministically.
 */
export function quadrantFromScores(rsScore: number | null | undefined, momentumScore: number | null | undefined): Quadrant {
  const rs = finiteOrZero(rsScore);
  const mom = finiteOrZero(momentumScore);
  if (rs >= 0 && mom >= 0) return 'leading';
  if (rs < 0 && mom >= 0) return 'improving';
  if (rs >= 0 && mom < 0) return 'weakening';
  return 'lagging';
}

/** Canonical regime of a sector row; falls back to score signs if `quadrant` is missing or unrecognised. */
export function regimeOf(row: RegimeSubject): Quadrant {
  if (isQuadrant(row?.quadrant)) return row.quadrant;
  return quadrantFromScores(row?.rsScore, row?.momentumScore);
}

/** Strip decorative arrow suffixes from legacy names while leaving natural casing and acronyms intact. */
export function cleanSectorName(name: string | null | undefined): string {
  return String(name ?? '')
    .replace(/[\s\u2190-\u2199\u2B08\u2B09\u27A4]+$/u, '')
    .trim();
}

const REGIME_DEFS: ReadonlyArray<Omit<SectorRegimeMeta, 'matches'>> = [
  { id: 'leading', label: 'Leading', subtitle: 'Strong and rising', rule: 'RS ≥ 0, momentum ≥ 0', order: 0 },
  { id: 'improving', label: 'Improving', subtitle: 'Weak but gaining', rule: 'RS < 0, momentum ≥ 0', order: 1 },
  { id: 'weakening', label: 'Weakening', subtitle: 'Strong but fading', rule: 'RS ≥ 0, momentum < 0', order: 2 },
  { id: 'lagging', label: 'Lagging', subtitle: 'Weak and falling', rule: 'RS < 0, momentum < 0', order: 3 },
];

/** Single canonical set of four regime labels and descriptions used everywhere on the sector screens. */
export const REGIMES: readonly SectorRegimeMeta[] = REGIME_DEFS.map((def) => ({
  ...def,
  matches: (row: RegimeSubject) => regimeOf(row) === def.id,
}));

const REGIME_BY_ID: Record<Quadrant, SectorRegimeMeta> = {
  leading: REGIMES[0],
  improving: REGIMES[1],
  weakening: REGIMES[2],
  lagging: REGIMES[3],
};

export const REGIME_LABELS: Record<Quadrant, string> = {
  leading: REGIME_BY_ID.leading.label,
  improving: REGIME_BY_ID.improving.label,
  weakening: REGIME_BY_ID.weakening.label,
  lagging: REGIME_BY_ID.lagging.label,
};

export function regimeLabel(quadrant: Quadrant | string | null | undefined): string {
  return isQuadrant(quadrant) ? REGIME_BY_ID[quadrant].label : String(quadrant ?? '');
}

export function regimeSubtitle(quadrant: Quadrant | string | null | undefined): string {
  return isQuadrant(quadrant) ? REGIME_BY_ID[quadrant].subtitle : '';
}

export function defaultSortDirFor(key: SectorSortKey): SortDir {
  return key === 'name' || key === 'regime' ? 'asc' : 'desc';
}

export interface SectorFilterSortOptions {
  regime?: RegimeFilter;
  query?: string;
  sortKey?: SectorSortKey;
  sortDir?: SortDir;
}

function finiteOrNull(value: number | null | undefined): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

function compareNumeric(av: number | null, bv: number | null, dir: number): number {
  if (av == null && bv == null) return 0;
  if (av == null) return 1; // missing values always sort last
  if (bv == null) return -1;
  return (av - bv) * dir;
}

function metricValue(row: SectorRow, key: SectorSortKey): number | null {
  switch (key) {
    case 'score': return finiteOrNull(row.rotationScore);
    case 'rs': return finiteOrNull(row.rsScore);
    case 'momentum': return finiteOrNull(row.momentumScore);
    case 'weekly': return finiteOrNull(row.weeklyReturn);
    case 'monthly': return finiteOrNull(row.monthlyReturn);
    case 'breadth': return finiteOrNull(row.breadth);
    case 'leader': return finiteOrNull(row.topStock?.return);
    default: return null;
  }
}

function compareRows(a: SectorRow, b: SectorRow, key: SectorSortKey, dir: number): number {
  let cmp = 0;
  if (key === 'name') {
    cmp = cleanSectorName(a.name).localeCompare(cleanSectorName(b.name), 'en', { sensitivity: 'base' }) * dir;
  } else if (key === 'regime') {
    cmp = (REGIME_BY_ID[regimeOf(a)].order - REGIME_BY_ID[regimeOf(b)].order) * dir;
  } else {
    cmp = compareNumeric(metricValue(a, key), metricValue(b, key), dir);
  }
  if (cmp !== 0) return cmp;

  // Deterministic tie-breakers: stronger score first, then name, then slug.
  const scoreTie = compareNumeric(finiteOrNull(a.rotationScore), finiteOrNull(b.rotationScore), -1);
  if (scoreTie !== 0) return scoreTie;
  const nameTie = cleanSectorName(a.name).localeCompare(cleanSectorName(b.name), 'en', { sensitivity: 'base' });
  if (nameTie !== 0) return nameTie;
  return String(a.slug ?? '').localeCompare(String(b.slug ?? ''), 'en');
}

function isRegimeFilter(value: unknown): value is RegimeFilter {
  return value === 'all' || isQuadrant(value);
}

const SORT_KEYS: readonly SectorSortKey[] = [
  'name', 'regime', 'score', 'rs', 'momentum', 'weekly', 'monthly', 'breadth', 'leader',
];

/**
 * Pure filter + sort for the sector comparison table. Never mutates the input
 * array or its rows; missing numeric metrics always sort after real numbers.
 */
export function filterAndSortSectors(
  rows: readonly SectorRow[],
  options: SectorFilterSortOptions = {},
): SectorRow[] {
  const source = Array.isArray(rows) ? rows : [];
  const regime: RegimeFilter = isRegimeFilter(options.regime) ? options.regime : 'all';
  const query = String(options.query ?? '').trim().toLowerCase();
  const sortKey: SectorSortKey = SORT_KEYS.includes(options.sortKey as SectorSortKey)
    ? (options.sortKey as SectorSortKey)
    : 'score';
  const sortDir: SortDir = options.sortDir === 'asc' || options.sortDir === 'desc'
    ? options.sortDir
    : defaultSortDirFor(sortKey);
  const dir = sortDir === 'asc' ? 1 : -1;

  return source
    .filter((row) => {
      if (regime !== 'all' && !REGIME_BY_ID[regime].matches(row)) return false;
      if (!query) return true;
      const haystacks = [
        cleanSectorName(row.name).toLowerCase(),
        String(row.slug ?? '').toLowerCase(),
        String(row.topStock?.symbol ?? '').toLowerCase(),
        String(row.topStock?.name ?? '').toLowerCase(),
      ];
      return haystacks.some((text) => text.includes(query));
    })
    .slice()
    .sort((a, b) => compareRows(a, b, sortKey, dir));
}

/** Count of sectors per canonical regime, using the same predicate as the table filter. */
export function countByRegime(rows: readonly SectorRow[]): Record<Quadrant, number> {
  const counts: Record<Quadrant, number> = { leading: 0, improving: 0, weakening: 0, lagging: 0 };
  if (!Array.isArray(rows)) return counts;
  for (const row of rows) counts[regimeOf(row)] += 1;
  return counts;
}
