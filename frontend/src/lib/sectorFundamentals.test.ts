import assert from 'node:assert/strict';
import { pickSectorFundamentals, type SectorFundamentalsArtifact } from './sectorFundamentals.ts';

function artifact(generatedAt: string, asOf: string): SectorFundamentalsArtifact {
  return {
    generatedAt,
    asOf,
    market: { stage: 'Expansion' },
    sectors: [{ slug: 'it', name: 'IT' }],
  } as unknown as SectorFundamentalsArtifact;
}

const stale = artifact('2026-12-10T00:00:00.000Z', '2026-12-08');
const fresh = artifact('2026-12-24T01:00:00.000Z', '2026-12-24');
assert.equal(pickSectorFundamentals([stale, fresh]), fresh, 'freshest generatedAt wins');
assert.equal(pickSectorFundamentals([fresh, stale]), fresh, 'order does not matter');
assert.equal(pickSectorFundamentals([stale]), stale, 'only copy wins');
assert.equal(pickSectorFundamentals([null, undefined]), null);
assert.equal(
  pickSectorFundamentals([{ ...fresh, sectors: [] } as SectorFundamentalsArtifact, stale]),
  stale,
  'empty-sectors copy is skipped',
);
assert.equal(
  pickSectorFundamentals([{ generatedAt: '2099-01-01T00:00:00.000Z', sectors: [{ slug: 'x' }] } as unknown as SectorFundamentalsArtifact, stale]),
  stale,
  'copy without market block is skipped',
);

console.log('sectorFundamentals pick-freshest tests passed');
