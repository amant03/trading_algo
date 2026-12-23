import assert from 'node:assert/strict';
import {
  allocateSession,
  buildSectorFlows,
  buildWindows,
  nsdlCandidates,
  nsdlUrl,
  parseNsdlHtml,
  parseNsdlPeriod,
  periodLabel,
  sessionLabel,
} from './sector-flows';

// ---- NSDL report parsing --------------------------------------------------

assert.deepEqual(parseNsdlPeriod('Net Investment November 01-15, 2026'), {
  from: '2026-11-01',
  to: '2026-11-15',
});
assert.deepEqual(parseNsdlPeriod('Net Investment November 16-30, 2026'), {
  from: '2026-11-16',
  to: '2026-11-30',
});
assert.equal(parseNsdlPeriod('not a period'), null);
assert.equal(periodLabel('2026-11-16', '2026-11-30'), '16 Nov – 30 Nov, 2026');
assert.equal(sessionLabel('2026-12-08'), 'Tue 08 Dec, 2026');

const candidates = nsdlCandidates(new Date('2026-12-10T06:00:00Z'));
assert.equal(candidates[0], '2026-11-30');
assert.ok(candidates.includes('2026-11-15'));
assert.ok(!candidates.includes('2026-12-15'));
assert.equal(
  nsdlUrl('2026-11-30'),
  'https://www.fpi.nsdl.co.in/web/StaticReports/Fortnightly_Sector_wise_FII_Investment_Data/FIIInvestSector_Nov302026.html',
);

function nsdlRow(sr: string, name: string, first: string, second: string, auc: string): string {
  const cells = [sr, name];
  const block = (equity: string) => {
    const values = [equity, ...Array(10).fill('0')];
    const total = String(
      values.reduce((sum, value) => sum + Number(value.replace(/,/g, '')), 0),
    );
    cells.push(...values, total);
  };
  // 8 blocks: AUC first, USD, net first, USD, net second, USD, AUC second, USD
  block(auc);
  block(auc);
  block(first);
  block(first);
  block(second);
  block(second);
  block(auc);
  block(auc);
  return `<tr>${cells.map((cell) => `<td>${cell}</td>`).join('')}</tr>`;
}

const html = `<table>
  <tr><td></td><td></td><td>AUC as on November 15, 2026</td><td>Net Investment November 01-15, 2026</td><td>Net Investment November 16-30, 2026</td><td>AUC as on November 30, 2026</td></tr>
  <tr><td>Sr. No.</td><td>Sectors</td></tr>
  ${nsdlRow('1', 'Financial Services', '43,102', '40,216', '23,89,078')}
  ${nsdlRow('2', 'Metals &amp; Mining', '267', '-4,446', '2,61,584')}
  ${nsdlRow('3', 'Information Technology', '5,080', '3,949', '4,26,959')}
  ${nsdlRow('4', 'Healthcare', '998', '3,934', '5,84,546')}
  ${nsdlRow('5', 'Power', '705', '1,210', '2,44,835')}
  ${nsdlRow('6', 'Textiles', '-98', '-278', '21,489')}
  ${nsdlRow('', 'Sovereign', '0', '0', '0')}
  ${nsdlRow('', 'Grand Total', '84,291', '72,198', '73,90,876')}
</table>`;

const parsed = parseNsdlHtml(html, 'https://example.test/report', '2026-11-30');
assert.ok(parsed);
assert.equal(parsed.period.from, '2026-11-16');
assert.equal(parsed.period.to, '2026-11-30');
assert.equal(parsed.period.totalCr, 72198);
assert.equal(parsed.period.sectors[0].name, 'Financial Services');
assert.equal(parsed.period.sectors[0].netCr, 40216);
assert.equal(parsed.period.sectors.length, 6);
assert.equal(parsed.period.sectors.find((sector) => sector.name === 'Metals & Mining')?.netCr, -4446);
assert.equal(parsed.month.from, '2026-11-01');
assert.equal(parsed.month.totalCr, 156489);

// ---- session allocation ---------------------------------------------------

const allocation = allocateSession('2026-12-08', -1000, 2000, [
  { slug: 'fast', cap: 100, relMove: 0.02 },
  { slug: 'slow', cap: 100, relMove: -0.02 },
  { slug: 'flat', cap: 100, relMove: 0 },
]);
const fiiSum = [...allocation.fii.values()].reduce((sum, value) => sum + value, 0);
const diiSum = [...allocation.dii.values()].reduce((sum, value) => sum + value, 0);
assert.ok(Math.abs(fiiSum - -1000) < 1e-6);
assert.ok(Math.abs(diiSum - 2000) < 1e-6);
assert.ok((allocation.fii.get('fast') ?? 0) > (allocation.fii.get('slow') ?? 0));

// ---- windows: exact dates and totals -------------------------------------

const dates = Array.from({ length: 30 }, (_, index) => {
  const day = new Date(Date.UTC(2026, 10, 1 + index));
  return day.toISOString().slice(0, 10);
});
const series = {
  dates,
  sectors: {
    fast: dates.map((_, index) => 100 + index * 0.5),
    slow: dates.map((_, index) => 100 - index * 0.25),
    flat: dates.map(() => 100),
  },
};
const meta = [
  { slug: 'fast', name: 'Fast', cap: 200 },
  { slug: 'slow', name: 'Slow', cap: 100 },
  { slug: 'flat', name: 'Flat', cap: 100 },
];
const days = dates.map((date) => ({ date, fiiCash: 100, diiCash: -50 }));

const windows = buildWindows(days, meta, series);
assert.equal(windows.length, 3);
const [oneDay, oneWeek, oneMonth] = windows;
assert.equal(oneDay.sessions, 1);
assert.equal(oneDay.from, dates.at(-1));
assert.equal(oneDay.to, dates.at(-1));
assert.equal(oneWeek.sessions, 5);
assert.equal(oneWeek.from, dates.at(-5));
assert.equal(oneMonth.sessions, 21);
assert.equal(oneMonth.from, dates.at(-21));
for (const window of windows) {
  const fii = window.sectors.reduce((sum, sector) => sum + sector.fiiCr, 0);
  const dii = window.sectors.reduce((sum, sector) => sum + sector.diiCr, 0);
  assert.ok(Math.abs(fii - window.fiiTotalCr) < 0.05, `${window.id} FII rows must add to the total`);
  assert.ok(Math.abs(dii - window.diiTotalCr) < 0.05, `${window.id} DII rows must add to the total`);
}

// Cash sessions newer than the sector series (stale sector-analysis run) must
// still advance 1D/1W/1M windows, split by cap share until the series catches up.
const extendedDays = [
  ...days,
  { date: '2026-12-01', fiiCash: -1000, diiCash: 2000 },
  { date: '2026-12-02', fiiCash: 500, diiCash: -100 },
];
const extended = buildWindows(extendedDays, meta, series);
const [extDay, extWeek, extMonth] = extended;
assert.equal(extDay.to, '2026-12-02');
assert.equal(extDay.from, '2026-12-02');
assert.equal(extDay.sessions, 1);
assert.equal(extDay.fiiTotalCr, 500);
assert.equal(extDay.diiTotalCr, -100);
assert.ok(extDay.sectors.every((sector) => sector.changePct === null));
assert.equal(extWeek.to, '2026-12-02');
assert.equal(extWeek.sessions, 5);
assert.equal(extMonth.to, '2026-12-02');
assert.equal(extMonth.sessions, 21);
for (const window of extended) {
  const fii = window.sectors.reduce((sum, sector) => sum + sector.fiiCr, 0);
  const dii = window.sectors.reduce((sum, sector) => sum + sector.diiCr, 0);
  assert.ok(Math.abs(fii - window.fiiTotalCr) < 0.05, `${window.id} extended FII rows must add to total`);
  assert.ok(Math.abs(dii - window.diiTotalCr) < 0.05, `${window.id} extended DII rows must add to total`);
}
const extendedArtifact = buildSectorFlows(
  { days: extendedDays },
  { asOf: dates.at(-1), sectors: meta.map((sector) => ({ slug: sector.slug, name: sector.name })), series },
  { sectors: meta.map((sector) => ({ slug: sector.slug, marketCapCr: sector.cap })) },
  null,
  '2026-12-02T00:00:00.000Z',
);
assert.equal(extendedArtifact.asOf, '2026-12-02');

const artifact = buildSectorFlows(
  { days },
  { asOf: dates.at(-1), sectors: meta.map((sector) => ({ slug: sector.slug, name: sector.name })), series },
  { sectors: meta.map((sector) => ({ slug: sector.slug, marketCapCr: sector.cap })) },
  parsed,
  '2026-12-10T00:00:00.000Z',
);
assert.equal(artifact.asOf, dates.at(-1));
assert.equal(artifact.windows.length, 3);
assert.ok(artifact.reported);
assert.equal(artifact.reported?.period.totalCr, 72198);
assert.ok(artifact.method.includes('estimated'));
