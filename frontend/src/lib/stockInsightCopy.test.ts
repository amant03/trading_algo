import assert from 'node:assert/strict';
import test from 'node:test';
import {
  STOCK_INSIGHTS_FRAMING,
  evidenceStanceOf,
  indicatorVoteSummary,
  patternLevelObservation,
} from './stockInsightCopy';

const FORBIDDEN_ADVICE =
  /buy on dips|accumulate|reduce\s*\/\s*stay\s*away|what to do with|avoid fresh entry|buy zone|sell zone|stop loss|chasing the current price|preserve capital/i;
const FORBIDDEN_STANCE_WORDS = /\b(buy|sell|accumulate|reduce)\b/i;

const CASES: { name: string; technical: number | null; fundamental: number | null }[] = [
  { name: 'both missing', technical: null, fundamental: null },
  { name: 'strong both combined >= 0.4', technical: 0.8, fundamental: 0.9 },
  { name: 'weak both combined <= -0.4', technical: -0.8, fundamental: -0.9 },
  { name: 'moderately favourable both >= 0.2', technical: 0.25, fundamental: 0.3 },
  { name: 'both mildly negative <= -0.2', technical: -0.25, fundamental: -0.3 },
  { name: 'mixed opposing signs', technical: 0.5, fundamental: -0.3 },
  { name: 'near zero both', technical: 0, fundamental: 0 },
  { name: 'technical only strong positive', technical: 0.6, fundamental: null },
  { name: 'technical only strong negative', technical: -0.6, fundamental: null },
  { name: 'technical only neutral', technical: 0.1, fundamental: null },
  { name: 'fundamental only strong positive', technical: null, fundamental: 0.6 },
  { name: 'fundamental only strong negative', technical: null, fundamental: -0.6 },
  { name: 'fundamental only neutral', technical: null, fundamental: -0.1 },
  { name: 'exact boundary +0.4 combined', technical: 0.4, fundamental: 0.4 },
  { name: 'exact boundary -0.2 both', technical: -0.2, fundamental: -0.2 },
];

test('evidenceStanceOf never emits buy/sell trade instructions across all branches', () => {
  for (const c of CASES) {
    const out = evidenceStanceOf({ technical: c.technical, fundamental: c.fundamental, companyName: 'Reliance Industries' });
    assert.ok(out.label.length > 3, `${c.name}: non-empty label`);
    assert.ok(out.why.length > 20, `${c.name}: non-empty explanation`);
    assert.ok(['positive', 'caution', 'mixed', 'neutral'].includes(out.tone), `${c.name}: descriptive tone`);
    assert.doesNotMatch(out.label, FORBIDDEN_ADVICE, `${c.name} label: ${out.label}`);
    assert.doesNotMatch(out.why, FORBIDDEN_ADVICE, `${c.name} why: ${out.why}`);
    assert.doesNotMatch(out.label, FORBIDDEN_STANCE_WORDS, `${c.name} label avoids buy/sell verbs: ${out.label}`);
    assert.doesNotMatch(out.why, FORBIDDEN_STANCE_WORDS, `${c.name} why avoids buy/sell verbs: ${out.why}`);
  }
});

test('evidenceStanceOf preserves threshold mapping of the original evidence branches', () => {
  assert.equal(evidenceStanceOf({ technical: null, fundamental: null }).tone, 'neutral');
  assert.equal(evidenceStanceOf({ technical: 0.8, fundamental: 0.9 }).label, 'Evidence leans favourable');
  assert.equal(evidenceStanceOf({ technical: 0.25, fundamental: 0.3 }).label, 'Checks are moderately favourable');
  assert.equal(evidenceStanceOf({ technical: -0.25, fundamental: -0.3 }).label, 'Several checks need caution');
  assert.equal(evidenceStanceOf({ technical: 0.5, fundamental: -0.3 }).label, 'Evidence is mixed');
  assert.match(evidenceStanceOf({ technical: null, fundamental: null, companyName: 'TCS' }).why, /TCS/);
});

test('patternLevelObservation describes observed pattern geometry without trade instructions', () => {
  for (const direction of ['bullish', 'bearish']) {
    const text = patternLevelObservation({
      pattern: 'Ascending Triangle',
      direction,
      confidence: 72,
      trigger: 1240.5,
      target: 1310,
      stop: 1198.25,
    });
    assert.match(text, /Ascending Triangle/);
    assert.match(text, /72%/);
    assert.match(text, /1,240\.50/);
    assert.match(text, /1,310\.00/);
    assert.match(text, /1,198\.25/);
    assert.match(text, /trigger level/i);
    assert.match(text, /invalidation level/i);
    assert.doesNotMatch(text, FORBIDDEN_ADVICE);
    assert.doesNotMatch(text, /\b(buy|sell|stop)\b/i);
  }
});

test('indicatorVoteSummary attributes buy/sell counts explicitly to indicator signals', () => {
  const s = indicatorVoteSummary({ buy: 1, neutral: 3, sell: 8 });
  assert.match(s, /1 buy · 3 neutral · 8 sell/);
  assert.match(s, /indicator signals/);
});

test('STOCK_INSIGHTS_FRAMING is short, factual and states non-recommendation', () => {
  assert.ok(STOCK_INSIGHTS_FRAMING.length < 160);
  assert.match(STOCK_INSIGHTS_FRAMING, /not a recommendation to trade/i);
  assert.doesNotMatch(STOCK_INSIGHTS_FRAMING, FORBIDDEN_ADVICE);
});
