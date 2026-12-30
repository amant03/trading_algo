import assert from 'node:assert/strict';
import { headlineMatchesCompany, promoterCheck, syncManagementPromoter, type MgmtAnalysis } from './management.ts';

function sample(): MgmtAnalysis {
  return {
    score: 78,
    grade: 'A',
    thesis: 'Management appears clean: no material litigation in public news, aligned promoter holdings.',
    founders: [],
    checks: [
      { key: 'no-litigation', label: 'No criminal/civil/regulatory action found in public news (45-day window)', severity: 'good' },
      // The stale Yahoo heldPercentInsiders proxy that used to be carried forward.
      { key: 'promoter', label: 'Promoter holding just 1% — weak insider alignment', severity: 'warn' },
    ],
    cases: [],
    updatedAt: '2026-12-05T07:47:18.679Z',
  };
}

// POWERGRID: stale management check said 1% while the Screener shareholding
// pattern (and metrics.promoterHolding) says 51.34%.
const powergrid = sample();
assert.equal(syncManagementPromoter(powergrid, 51.34), true);
assert.deepEqual(powergrid.checks[1], promoterCheck(51.34));
assert.equal(powergrid.checks[1].label, 'Promoter holding 51.34% — majority skin in the game');
assert.equal(powergrid.checks[1].severity, 'good');
assert.equal(powergrid.score, 90, 'stale -6 weak-alignment penalty replaced by +6 majority bonus');
assert.equal(powergrid.grade, 'A+');
assert.equal(powergrid.thesis, 'Management appears clean: no material litigation in public news, aligned promoter holdings.');
assert.equal(powergrid.updatedAt, '2026-12-05T07:47:18.679Z', 'sync is not a fresh scan');
assert.equal(syncManagementPromoter(powergrid, 51.34), false, 'idempotent on re-run');

// Genuinely low promoter holding remains warned, with the right score.
assert.equal(syncManagementPromoter(powergrid, 18), true);
assert.equal(powergrid.checks[1].label, 'Promoter holding just 18% — weak insider alignment');
assert.equal(powergrid.checks[1].severity, 'warn');
assert.equal(powergrid.score, 78);

// Mid-range holding has neither bonus nor penalty.
assert.equal(syncManagementPromoter(powergrid, 35), true);
assert.equal(powergrid.checks[1].label, 'Promoter holding 35%');
assert.equal(powergrid.checks[1].severity, 'good');
assert.equal(powergrid.score, 84);

// No promoter row (null metrics): remove the stale check rather than show 0%.
assert.equal(syncManagementPromoter(powergrid, null), true);
assert.equal(powergrid.checks.some((c) => c.key === 'promoter'), false);
assert.equal(powergrid.checks.length, 1);
assert.equal(syncManagementPromoter(powergrid, null), false);

// A fresh majority check is left untouched.
const fresh: MgmtAnalysis = {
  ...sample(),
  score: 90,
  grade: 'A+',
  checks: [
    { key: 'no-litigation', label: 'No criminal/civil/regulatory action found in public news (45-day window)', severity: 'good' },
    promoterCheck(51.34),
  ],
};
assert.equal(syncManagementPromoter(fresh, 51.34), false);

// BSE/NSE are exchange acronyms first: headlines about other companies paying
// fines to the exchange must not become BSE Ltd's own legal cases.
const bseFalsePositives = [
  'Petronet LNG pays ₹5.42 lakh penalty to BSE and NSE for compliance breach - scanx.trade',
  'Burnpur Cement Receives Penalty Waivers from Both NSE and BSE for Regulatory Non-Compliance',
  'SAT Reserves Order On SpiceJet Plea Against BSE Trading Suspension',
  'RailTel fined ₹9.77 lakh by NSE and BSE for SEBI LODR non-compliance',
];
for (const title of bseFalsePositives) {
  assert.equal(headlineMatchesCompany(title, 'BSE Limited', 'BSE'), false, `not BSE Ltd: ${title}`);
}
const bseTruePositives = [
  'SEBI fines BSE Ltd for regulatory breach',
  'BSE Limited Q2 profit rises',
  'BSE shares fall after SEBI penalty order',
  'BSE Q3 results: profit up 20%',
];
for (const title of bseTruePositives) {
  assert.equal(headlineMatchesCompany(title, 'BSE Limited', 'BSE'), true, `is BSE Ltd: ${title}`);
}
// Normal company token matching is unchanged.
assert.equal(headlineMatchesCompany('SEBI penalty on Reliance Industries', 'Reliance Industries Ltd', 'RELIANCE'), true);
assert.equal(headlineMatchesCompany('Unrelated market wrap', 'Reliance Industries Ltd', 'RELIANCE'), false);

console.log('management: ok');
