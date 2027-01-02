import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Quadrant, SectorRow } from './sectorAnalysis.ts';
import {
  REGIMES,
  REGIME_LABELS,
  cleanSectorName,
  countByRegime,
  defaultSortDirFor,
  filterAndSortSectors,
  quadrantFromScores,
  regimeLabel,
  regimeOf,
} from './sectorBoard.ts';

function makeRow(overrides: Partial<SectorRow> & { slug: string; name: string }): SectorRow {
  return {
    rsScore: 0,
    momentumScore: 0,
    rotationScore: 0,
    quadrant: 'leading',
    weeklyReturn: null,
    monthlyReturn: null,
    threeMonthReturn: null,
    yearReturn: null,
    rsi: null,
    avgRsi: null,
    avgAdx: null,
    breadth: 50,
    breadth200: 50,
    positive1M: 50,
    median1M: null,
    members: 8,
    topStock: null,
    bestStock: null,
    worstStock: null,
    largest: [],
    spark: [],
    ...overrides,
  };
}

const SAMPLE: SectorRow[] = [
  makeRow({
    slug: 'cdmo', name: 'CDMO', quadrant: 'leading', rsScore: 100, momentumScore: 100, rotationScore: 100,
    weeklyReturn: -1.1, monthlyReturn: 6.16, breadth: 88,
    topStock: { symbol: 'BIOCON', name: 'Biocon Limited', return: 22.78 },
  }),
  makeRow({
    slug: 'it', name: 'IT', quadrant: 'leading', rsScore: 78.38, momentumScore: 78.38, rotationScore: 78.38,
    weeklyReturn: -2.64, monthlyReturn: -3.37, breadth: 38,
    topStock: { symbol: 'COFORGE', name: 'Coforge Limited', return: 9.1 },
  }),
  makeRow({
    slug: 'nbfc', name: 'NBFC', quadrant: 'improving', rsScore: -30, momentumScore: 40, rotationScore: -2,
    weeklyReturn: 1.2, monthlyReturn: 2.5, breadth: 55,
    topStock: { symbol: 'BAJFINANCE', name: 'Bajaj Finance Limited', return: 8.4 },
  }),
  makeRow({
    slug: 'metals', name: 'Metals', quadrant: 'improving', rsScore: -60, momentumScore: 20, rotationScore: -28,
    weeklyReturn: null, monthlyReturn: null, breadth: 30,
    topStock: { symbol: 'TATASTEEL', name: 'Tata Steel Limited', return: -1.5 },
  }),
  makeRow({
    slug: 'oil-gas', name: 'Oil & Gas', quadrant: 'weakening', rsScore: 40, momentumScore: -20, rotationScore: 16,
    weeklyReturn: 0.5, monthlyReturn: 1.1, breadth: 62,
    topStock: { symbol: 'ONGC', name: 'Oil and Natural Gas Corporation', return: 4.2 },
  }),
  makeRow({
    slug: 'cement', name: 'Cement', quadrant: 'lagging', rsScore: -50, momentumScore: -70, rotationScore: -58,
    weeklyReturn: -4.1, monthlyReturn: -8.3, breadth: 12,
    topStock: { symbol: 'ULTRACEMCO', name: 'UltraTech Cement Limited', return: -6.2 },
  }),
];

test('canonical regime metadata has one label set with truthful subtitles', () => {
  assert.deepEqual(REGIMES.map((r) => r.id), ['leading', 'improving', 'weakening', 'lagging']);
  assert.deepEqual(REGIMES.map((r) => r.label), ['Leading', 'Improving', 'Weakening', 'Lagging']);
  assert.deepEqual(
    REGIMES.map((r) => r.subtitle),
    ['Strong and rising', 'Weak but gaining', 'Strong but fading', 'Weak and falling'],
  );
  assert.equal(new Set(REGIMES.map((r) => r.label)).size, 4);
  assert.equal(new Set(REGIMES.map((r) => r.subtitle)).size, 4);
  for (const meta of REGIMES) {
    assert.equal(REGIME_LABELS[meta.id], meta.label);
    assert.equal(regimeLabel(meta.id), meta.label);
  }
  // Legacy drifted labels must never reappear in canonical metadata.
  const drifted = ['Money flowing in', 'Building strength', 'Losing momentum', 'Underperforming'];
  for (const label of REGIMES.map((r) => r.label)) assert.ok(!drifted.includes(label));
});

test('each row maps to exactly one regime predicate and matches rendered label', () => {
  for (const row of SAMPLE) {
    const matched = REGIMES.filter((r) => r.matches(row));
    assert.equal(matched.length, 1, `${row.name} matches exactly one regime`);
    assert.equal(matched[0].id, row.quadrant);
    assert.equal(regimeOf(row), row.quadrant);
    assert.equal(regimeLabel(regimeOf(row)), REGIMES.find((r) => r.id === row.quadrant)!.label);
  }
});

test('quadrantFromScores matches the sector-analysis pipeline sign rules and boundaries', () => {
  assert.equal(quadrantFromScores(10, 10), 'leading');
  assert.equal(quadrantFromScores(0, 0), 'leading');
  assert.equal(quadrantFromScores(-0, 0), 'leading');
  assert.equal(quadrantFromScores(0, -0.01), 'weakening');
  assert.equal(quadrantFromScores(-0.01, 0), 'improving');
  assert.equal(quadrantFromScores(-10, 5), 'improving');
  assert.equal(quadrantFromScores(10, -5), 'weakening');
  assert.equal(quadrantFromScores(-10, -5), 'lagging');
  // Non-finite components are treated as neutral 0 deterministically.
  assert.equal(quadrantFromScores(Number.NaN, 5), 'leading');
  assert.equal(quadrantFromScores(Number.NaN, -5), 'weakening');
  assert.equal(quadrantFromScores(-5, Number.NaN), 'improving');
  assert.equal(quadrantFromScores(Number.POSITIVE_INFINITY, -5), 'weakening');
});

test('regimeOf falls back to score signs when quadrant is missing or unknown', () => {
  const unknown = { quadrant: 'surging' as unknown as Quadrant, rsScore: -12, momentumScore: 25 };
  assert.equal(regimeOf(unknown), 'improving');
  const missing = { quadrant: undefined as unknown as Quadrant, rsScore: 12, momentumScore: -25 };
  assert.equal(regimeOf(missing), 'weakening');
  assert.equal(regimeLabel('unknown'), 'unknown');
  assert.equal(regimeLabel(undefined), '');
});

test('cleanSectorName strips glued arrow suffixes without touching names or acronyms', () => {
  assert.equal(cleanSectorName('CDMO \u2197'), 'CDMO');
  assert.equal(cleanSectorName('Oil & Gas \u2198'), 'Oil & Gas');
  assert.equal(cleanSectorName('Capital Goods \u2191'), 'Capital Goods');
  assert.equal(cleanSectorName('Pharma \u2192  '), 'Pharma');
  assert.equal(cleanSectorName('NBFC \u2193'), 'NBFC');
  assert.equal(cleanSectorName('IT'), 'IT');
  assert.equal(cleanSectorName('Cables & Wires'), 'Cables & Wires');
  assert.equal(cleanSectorName('  PSU Banks  '), 'PSU Banks');
  assert.equal(cleanSectorName(''), '');
  assert.equal(cleanSectorName(null), '');
  assert.equal(cleanSectorName(undefined), '');
});

test('defaultSortDirFor sorts text ascending and numeric metrics descending by default', () => {
  assert.equal(defaultSortDirFor('name'), 'asc');
  assert.equal(defaultSortDirFor('regime'), 'asc');
  for (const key of ['score', 'rs', 'momentum', 'weekly', 'monthly', 'breadth', 'leader'] as const) {
    assert.equal(defaultSortDirFor(key), 'desc');
  }
});

test('filterAndSortSectors defaults to rotation score descending without mutating input', () => {
  const frozenInput = Object.freeze(SAMPLE.map((r) => Object.freeze({ ...r })));
  const beforeOrder = frozenInput.map((r) => r.slug);
  const out = filterAndSortSectors(frozenInput);
  assert.deepEqual(out.map((r) => r.slug), ['cdmo', 'it', 'oil-gas', 'nbfc', 'metals', 'cement']);
  assert.deepEqual(frozenInput.map((r) => r.slug), beforeOrder, 'input array order unchanged');
  assert.notEqual(out, frozenInput, 'returns a new array');
  assert.deepEqual(filterAndSortSectors([]), [], 'empty input returns empty array');
  assert.deepEqual(filterAndSortSectors([], {}).length, 0);
});

test('regime filter returns matching rows only and counts agree with filtered lengths', () => {
  for (const meta of REGIMES) {
    const filtered = filterAndSortSectors(SAMPLE, { regime: meta.id, sortKey: 'score', sortDir: 'desc' });
    assert.ok(filtered.length > 0);
    for (const row of filtered) {
      assert.equal(regimeOf(row), meta.id);
      assert.equal(regimeLabel(regimeOf(row)), meta.label);
    }
    assert.equal(filtered.length, SAMPLE.filter((s) => s.quadrant === meta.id).length);
  }
  const all = filterAndSortSectors(SAMPLE, { regime: 'all' });
  assert.equal(all.length, SAMPLE.length);

  const counts = countByRegime(SAMPLE);
  for (const meta of REGIMES) {
    assert.equal(counts[meta.id], filterAndSortSectors(SAMPLE, { regime: meta.id }).length);
  }
  assert.deepEqual(countByRegime([]), { leading: 0, improving: 0, weakening: 0, lagging: 0 });
});

test('regime filter combined with search query narrows within the selected regime', () => {
  const out = filterAndSortSectors(SAMPLE, { regime: 'leading', query: 'it' });
  // 'it' appears in CDMO's leader 'Biocon Limited'? No; 'IT' sector matches, and 'biocon' only matches query 'biocon'.
  assert.ok(out.every((r) => r.quadrant === 'leading'));
  assert.ok(out.some((r) => r.slug === 'it'));

  const onlyBiocon = filterAndSortSectors(SAMPLE, { query: 'biocon' });
  assert.deepEqual(onlyBiocon.map((r) => r.slug), ['cdmo']);

  const impossible = filterAndSortSectors(SAMPLE, { regime: 'lagging', query: 'biocon' });
  assert.deepEqual(impossible, []);
});

test('search is case-insensitive, trims whitespace and matches name, symbol or leader name', () => {
  assert.equal(filterAndSortSectors(SAMPLE, { query: 'oil & GAS' })[0]?.slug, 'oil-gas');
  assert.equal(filterAndSortSectors(SAMPLE, { query: '  coforge  ' })[0]?.slug, 'it');
  assert.equal(filterAndSortSectors(SAMPLE, { query: 'ultratech cement' })[0]?.slug, 'cement');
  assert.equal(filterAndSortSectors(SAMPLE, { query: '   ' }).length, SAMPLE.length);
  assert.equal(filterAndSortSectors(SAMPLE, { query: 'zzz-no-match' }).length, 0);
  assert.equal(filterAndSortSectors(SAMPLE, { query: 'cdmo \u2197' }).length, 0, 'raw arrows are not required in query');
  assert.equal(filterAndSortSectors(SAMPLE, { query: 'cdmo' }).length, 1);
});

test('sorting by name, regime, returns, momentum and breadth is deterministic and handles nulls last', () => {
  assert.deepEqual(
    filterAndSortSectors(SAMPLE, { sortKey: 'name', sortDir: 'asc' }).map((r) => r.slug),
    ['cdmo', 'cement', 'it', 'metals', 'nbfc', 'oil-gas'],
  );
  assert.deepEqual(
    filterAndSortSectors(SAMPLE, { sortKey: 'name', sortDir: 'desc' }).map((r) => r.slug),
    ['oil-gas', 'nbfc', 'metals', 'it', 'cement', 'cdmo'],
  );

  // Canonical regime order on ascending, reverse on descending.
  assert.deepEqual(
    filterAndSortSectors(SAMPLE, { sortKey: 'regime', sortDir: 'asc' }).map((r) => r.quadrant),
    ['leading', 'leading', 'improving', 'improving', 'weakening', 'lagging'],
  );
  assert.deepEqual(
    filterAndSortSectors(SAMPLE, { sortKey: 'regime', sortDir: 'desc' }).map((r) => r.quadrant),
    ['lagging', 'weakening', 'improving', 'improving', 'leading', 'leading'],
  );

  // Null monthly/weekly returns stay at the bottom for BOTH directions.
  const monthlyDesc = filterAndSortSectors(SAMPLE, { sortKey: 'monthly', sortDir: 'desc' });
  assert.deepEqual(monthlyDesc.map((r) => r.slug), ['cdmo', 'nbfc', 'oil-gas', 'it', 'cement', 'metals']);
  const monthlyAsc = filterAndSortSectors(SAMPLE, { sortKey: 'monthly', sortDir: 'asc' });
  assert.deepEqual(monthlyAsc.map((r) => r.slug), ['cement', 'it', 'oil-gas', 'nbfc', 'cdmo', 'metals']);
  assert.equal(monthlyAsc[0]?.slug, 'cement', 'lowest numeric return first on ascending');

  const weeklyAsc = filterAndSortSectors(SAMPLE, { sortKey: 'weekly', sortDir: 'asc' });
  assert.equal(weeklyAsc[0]?.slug, 'cement');
  assert.equal(weeklyAsc[weeklyAsc.length - 1]?.slug, 'metals', 'null weekly return last on ascending');

  assert.deepEqual(
    filterAndSortSectors(SAMPLE, { sortKey: 'leader', sortDir: 'desc' }).map((r) => r.slug),
    ['cdmo', 'it', 'nbfc', 'oil-gas', 'metals', 'cement'],
  );
  assert.deepEqual(
    filterAndSortSectors(SAMPLE, { sortKey: 'breadth', sortDir: 'desc' })[0]?.slug,
    'cdmo',
  );
  assert.deepEqual(
    filterAndSortSectors(SAMPLE, { sortKey: 'momentum', sortDir: 'desc' })[0]?.slug,
    'cdmo',
  );
  assert.deepEqual(
    filterAndSortSectors(SAMPLE, { sortKey: 'rs', sortDir: 'desc' })[0]?.slug,
    'cdmo',
  );
});

test('ties break deterministically by rotation score then name regardless of input order', () => {
  const a = makeRow({ slug: 'aaa', name: 'Alpha', rotationScore: 50 });
  const b = makeRow({ slug: 'bbb', name: 'Beta', rotationScore: 50 });
  const c = makeRow({ slug: 'ccc', name: 'Gamma', rotationScore: 80 });
  const d = makeRow({ slug: 'ddd', name: 'Delta', rotationScore: Number.NaN });

  const forward = filterAndSortSectors([b, d, a, c], { sortKey: 'score', sortDir: 'desc' });
  const reversed = filterAndSortSectors([c, a, d, b], { sortKey: 'score', sortDir: 'desc' });
  assert.deepEqual(forward.map((r) => r.slug), ['ccc', 'aaa', 'bbb', 'ddd']);
  assert.deepEqual(reversed.map((r) => r.slug), ['ccc', 'aaa', 'bbb', 'ddd']);

  // Non-finite score values never poison comparator order.
  for (const row of forward) assert.equal(typeof row.slug, 'string');
});

test('handles rows with missing names, leaders and non-finite metrics without throwing', () => {
  const messy = [
    makeRow({ slug: 'm1', name: '', rotationScore: 10, monthlyReturn: 1.5, momentumScore: Number.NaN, rsScore: Number.NaN }),
    makeRow({ slug: 'm2', name: 'Pharma \u2197', rotationScore: 20, monthlyReturn: Number.POSITIVE_INFINITY }),
    makeRow({ slug: 'm3', name: 'Real Estate', rotationScore: -10, monthlyReturn: 3.2, topStock: { symbol: 'DLF', name: 'DLF', return: null } }),
  ];
  const out = filterAndSortSectors(messy, { sortKey: 'monthly', sortDir: 'desc' });
  assert.deepEqual(out.map((r) => r.slug), ['m3', 'm1', 'm2'], 'infinite monthly return treated as missing and placed last');
  assert.equal(filterAndSortSectors(messy, { query: 'pharma' })[0]?.slug, 'm2');
});
