import assert from 'node:assert/strict';
import { METRIC_DEFS } from './screenerMetrics.ts';
import {
  SAMPLE_SCREENS,
  backspace,
  commitValue,
  completeClauses,
  emptyEditor,
  matchesClauses,
  parseQuery,
  queryTokens,
  selectSuggestion,
  setFragment,
  suggestions,
  type Suggestion,
} from './screenerQuery.ts';

function options(rows: ReturnType<typeof suggestions>): Suggestion[] {
  return rows.flatMap((row) => (row.kind === 'option' ? [row.suggestion] : []));
}

const blank = suggestions(emptyEditor(), METRIC_DEFS);
assert.equal(options(blank).length, METRIC_DEFS.length);
assert.equal(blank.some((row) => row.kind === 'header' && row.label === 'Profitability'), true);

const typedR = options(suggestions(setFragment(emptyEditor(), 'r', METRIC_DEFS), METRIC_DEFS)).map((item) => item.label);
assert.ok(typedR.includes('Return on equity'));
assert.ok(typedR.includes('Return on capital employed'));
assert.ok(typedR.includes('Revenue growth'));
assert.equal(typedR.includes('P/E'), false);
assert.equal(typedR.includes('Current ratio'), false);

const typedPe = options(suggestions(setFragment(emptyEditor(), 'pe', METRIC_DEFS), METRIC_DEFS)).map((item) => item.label);
assert.equal(typedPe[0], 'P/E');
assert.ok(typedPe.includes('PEG'));
assert.equal(typedPe.includes('Return on equity'), false);
assert.equal(typedPe.includes('Book value'), false);
assert.equal(typedPe.includes('EPS'), false);
assert.equal(typedPe.includes('Lynch score'), false);

const typedSlash = options(suggestions(setFragment(emptyEditor(), 'p/e', METRIC_DEFS), METRIC_DEFS)).map((item) => item.label);
assert.equal(typedSlash[0], 'P/E');

const roe = options(suggestions(setFragment(emptyEditor(), 'roe', METRIC_DEFS), METRIC_DEFS)).find((item) => item.value === 'roe');
assert.ok(roe);

let state = selectSuggestion(emptyEditor(), roe, METRIC_DEFS);
assert.equal(state.phase, 'op');
assert.equal(state.metricId, 'roe');
assert.deepEqual(
  options(suggestions(state, METRIC_DEFS)).map((item) => item.label),
  ['>', '>=', '<', '<=', '=', 'between'],
);

state = setFragment(state, '>', METRIC_DEFS);
assert.equal(state.phase, 'op');
assert.deepEqual(
  options(suggestions(state, METRIC_DEFS)).map((item) => item.label),
  ['>', '>='],
);

state = setFragment(emptyEditor(), 'ROE>15', METRIC_DEFS);
assert.equal(state.phase, 'value');
assert.equal(state.fragment, '15');
assert.equal(state.op, 'gt');
assert.deepEqual(queryTokens(state, METRIC_DEFS).map((token) => token.text), ['Return on equity', '>']);

state = commitValue(state);
assert.equal(state.phase, 'join');
assert.equal(state.clauses.length, 1);
assert.equal(completeClauses(state)[0].min, '15');

state = setFragment(emptyEditor(), 'ROE>15 AND ROCE', METRIC_DEFS);
assert.equal(state.phase, 'metric');
assert.equal(state.fragment, 'ROCE');
assert.equal(state.clauses[0]?.metric, 'roe');
assert.equal(state.join, 'AND');
assert.ok(options(suggestions(state, METRIC_DEFS)).some((item) => item.value === 'roce'));

state = setFragment(emptyEditor(), 'ROE>=15', METRIC_DEFS);
assert.equal(state.op, 'gte');
assert.equal(state.phase, 'value');
state = backspace(state, METRIC_DEFS);
state = backspace(state, METRIC_DEFS);
assert.equal(state.fragment, '');
assert.equal(state.phase, 'value');
state = backspace(state, METRIC_DEFS);
assert.equal(state.phase, 'op');
assert.equal(state.op, null);

const parsed = parseQuery('Market cap > 1000 AND ROE > 15 OR Dividend yield > 2', METRIC_DEFS);
assert.ok(parsed);
assert.equal(parsed.clauses.length, 3);
assert.equal(parsed.clauses[1].join, 'AND');
assert.equal(parsed.clauses[2].join, 'OR');
assert.equal(parsed.clauses[0].metric, 'marketCap');
assert.equal(matchesClauses({ marketCap: 2000, roe: 20, dividendYield: 0 }, parsed.clauses), true);
assert.equal(matchesClauses({ marketCap: 100, roe: 1, dividendYield: 3 }, parsed.clauses), true);
assert.equal(matchesClauses({ marketCap: 100, roe: 20, dividendYield: 0 }, parsed.clauses), false);

const between = parseQuery('Market cap between 1000 and 5000', METRIC_DEFS);
assert.equal(between?.clauses[0].op, 'between');
assert.equal(between?.clauses[0].min, '1000');
assert.equal(between?.clauses[0].max, '5000');
assert.equal(matchesClauses({ marketCap: 1200 }, between!.clauses), true);
assert.equal(matchesClauses({ marketCap: 9000 }, between!.clauses), false);
assert.equal(parseQuery('Not a ratio > 1', METRIC_DEFS), null);

for (const screen of SAMPLE_SCREENS) {
  const query = parseQuery(screen.query, METRIC_DEFS);
  assert.ok(query, screen.id);
  assert.ok(query.clauses.length > 0, screen.id);
}

const quality = parseQuery(SAMPLE_SCREENS[0].query, METRIC_DEFS);
assert.equal(quality?.clauses.length, 4);
assert.deepEqual(
  queryTokens(quality!, METRIC_DEFS)
    .filter((token) => token.kind === 'metric')
    .map((token) => token.text),
  ['Return on equity', 'Return on capital employed', 'Debt to equity', 'Revenue growth'],
);
