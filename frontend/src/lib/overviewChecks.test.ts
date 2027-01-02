import assert from 'node:assert/strict';
import test from 'node:test';
import {
  OVERALL_BLEND_NOTE,
  buildModelCheckRows,
  formatSignedPct,
  grahamGapLabel,
  impliedMove,
} from './overviewChecks';

test('buildModelCheckRows returns ordered rows with explicit lens captions and scores', () => {
  const rows = buildModelCheckRows({ overall: 47, shortTermScore: 32, longTermScore: 57 });
  assert.deepEqual(rows.map((r) => r.kind), ['overall', 'short', 'long']);
  assert.equal(rows[0].label, 'Overall model check');
  assert.equal(rows[1].label, 'Short term');
  assert.equal(rows[2].label, 'Long term');
  assert.equal(rows[0].value, '47');
  assert.equal(rows[0].rating, 'Hold');
  assert.equal(rows[1].value, '32');
  assert.equal(rows[1].rating, 'Sell');
  assert.equal(rows[2].value, '57');
  assert.equal(rows[2].rating, 'Hold');
  assert.ok(rows.every((r) => r.lens.length >= 8), 'every row carries an explicit lens/horizon caption');
});

test('buildModelCheckRows handles missing scores without fabricating zeroes', () => {
  const rows = buildModelCheckRows({ overall: null, shortTermScore: null, longTermScore: null });
  assert.ok(rows.every((r) => r.score === null && r.value === '—' && r.rating === 'No read'));
});

test('OVERALL_BLEND_NOTE is factual, <=20 words, and names the six weighted inputs', () => {
  const words = OVERALL_BLEND_NOTE.trim().split(/\s+/).length;
  assert.ok(words <= 20, `note has ${words} words, expected <= 20`);
  for (const term of ['technical', 'fundamental', 'credit', 'news', 'guidance', 'sector']) {
    assert.ok(OVERALL_BLEND_NOTE.toLowerCase().includes(term), `missing ${term}`);
  }
  assert.doesNotMatch(OVERALL_BLEND_NOTE, /analyst consensus|broker/i);
});

test('impliedMove and formatSignedPct compute and format target vs last price cleanly', () => {
  const m = impliedMove(1610, 1342);
  assert.ok(m != null && Math.abs(m - 19.97) < 0.01);
  assert.equal(formatSignedPct(20.014), '+20.01%');
  assert.equal(formatSignedPct(-3.4), '-3.40%');
  assert.equal(formatSignedPct(0), '+0.00%');
  assert.equal(formatSignedPct(null), '—');
  assert.equal(impliedMove(1610, 0), null);
  assert.equal(impliedMove(null, 1230), null);
});

test('grahamGapLabel states price position relative to Graham number plainly', () => {
  assert.equal(grahamGapLabel(1230, 968), 'Price 27.1% above');
  assert.equal(grahamGapLabel(900, 968), 'Price 7.0% below');
  assert.equal(grahamGapLabel(null, 968), 'Price not on file');
  assert.equal(grahamGapLabel(1230, null), 'EPS or book value missing');
});
