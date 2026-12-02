import assert from 'node:assert/strict';
import { parseAiBrief, parseAiCompare } from './concallAi';

const briefRaw = '```json\n{"summary":"Management guided revenue growth of 1% to 2% and kept the margin band at 20% to 22%. Large deals were $5.2 bn.","highlights":["Large deals were $5.2 bn.","Margin band stays 20% to 22%."],"tone":"cautious","swot":{"willDo":["Margin band stays 20% to 22%."],"willEndure":["Wage hikes land in the second half and will be offset by productivity."],"strengths":["Large deals were $5.2 bn."],"weaknesses":[],"opportunities":["A mega deal is net new."],"threats":["Demand is softer than the first-half plan."]}}\n```';

const brief = parseAiBrief(briefRaw, 'transcript');
assert.ok(brief, 'brief did not parse');
assert.equal(brief.from, 'transcript');
assert.equal(brief.tone, 'cautious');
assert.ok(brief.summary.includes('20% to 22%'));
assert.equal(brief.highlights.length, 2);
assert.ok(brief.swot.willEndure[0]?.includes('offset'));
assert.equal(brief.swot.weaknesses.length, 0);

const doubled = '{"summary":"Management guided revenue growth of 1% to 2% and kept the margin band at 20% to 22%. Large deals were $5.2 bn.","highlights":["Large deals were $5.2 bn."],"tone":"mixed","swot":{"willDo":[],"willEndure":[],"strengths":[],"weaknesses":[],"opportunities":[],"threats":[]}}, junk {"summary":"second"}';
assert.ok(parseAiBrief(doubled, 'transcript')?.summary.includes('20% to 22%'), 'a doubled reply should keep the first brief');

assert.equal(parseAiBrief('not json', 'extract'), null);
assert.equal(parseAiBrief('{"summary":"too short"}', 'extract'), null);

const compared = parseAiCompare('{"read":"Both calls describe softer discretionary demand and wage pressure.","industryIssues":["Softer discretionary demand"],"companyOnly":["A guidance cut to 1% to 2%"],"competitorOnly":["Higher visa costs"]}');
assert.ok(compared, 'compare did not parse');
assert.equal(compared.industryIssues[0], 'Softer discretionary demand');
assert.equal(compared.competitorOnly[0], 'Higher visa costs');
assert.equal(parseAiCompare('{"read":"no"}'), null);

console.log('concall-ai: ok');
