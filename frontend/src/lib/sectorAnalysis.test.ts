import assert from 'node:assert/strict';
import { pickSectorAnalysis, type SectorAnalysis } from './sectorAnalysis.ts';

function artifact(generatedAt: string, asOf: string): SectorAnalysis {
  return {
    generatedAt,
    asOf,
    sectors: [{ slug: 'banks' }],
  } as unknown as SectorAnalysis;
}

// Regression: the same-origin bundle copy (generated 6 Dec, asOf 4 Dec) was
// listed first and the loader took the first successful response, so the
// Sectors pages stayed stuck at 4 Dec while automation-data was fresh.
const staleBundle = artifact('2026-12-06T11:55:14.012Z', '2026-12-04');
const freshCdn = artifact('2026-12-14T15:32:49.481Z', '2026-12-14');

assert.equal(pickSectorAnalysis([staleBundle, freshCdn]), freshCdn, 'freshest generatedAt wins');
assert.equal(pickSectorAnalysis([freshCdn, staleBundle]), freshCdn, 'order does not matter');
assert.equal(pickSectorAnalysis([staleBundle]), staleBundle, 'only copy still wins');
assert.equal(pickSectorAnalysis([null, undefined]), null);
assert.equal(
  pickSectorAnalysis([{ ...freshCdn, sectors: [] } as SectorAnalysis, staleBundle]),
  staleBundle,
  'empty-sectors copy is skipped',
);
assert.equal(pickSectorAnalysis([{} as SectorAnalysis]), null, 'shapeless copy is skipped');

console.log('sectorAnalysis pick-freshest tests passed');
