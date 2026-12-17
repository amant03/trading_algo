import assert from 'node:assert/strict';
import { comparePrompt, parseAiBrief, parseAiCompare, QUARTERLY_SYSTEM } from './concallAi';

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

// The quarterly deck gets its own prompt: figures first, copied exactly.
assert.ok(/quarterly/.test(QUARTERLY_SYSTEM), 'quarterly prompt should say quarterly');
assert.ok(/revenue/.test(QUARTERLY_SYSTEM) && /margin/.test(QUARTERLY_SYSTEM), 'quarterly prompt should cover revenue and margin');
assert.ok(/exactly/.test(QUARTERLY_SYSTEM), 'quarterly prompt should demand exact figures from the deck');
const quarterlyBrief = parseAiBrief(
  '{"summary":"Revenue grew 12% year on year to Rs 16,199 crore with EBITDA margin at 25% for the quarter.","highlights":["Revenue Rs 16,199 crore, up 12% YoY.","EBITDA margin was 25% in the quarter."],"tone":"confident","swot":{"willDo":["FY27 margin guidance stays at 24% to 25%."],"willEndure":[],"strengths":["India business grew 14.7% YoY."],"weaknesses":[],"opportunities":["Over 50 products are in the pipeline."],"threats":["US competition intensified on key products."]}}',
  'transcript',
);
assert.ok(quarterlyBrief?.summary.includes('16,199'), 'quarterly brief should keep the revenue figure');

// The comparison takes the latest quarter plus a trend side for this company
// and one latest-quarter side per competitor, in any small count.
const prompt = comparePrompt(
  [
    { symbol: 'LUPIN', period: 'Nov 2026', summary: 'Latest quarter revenue grew 11% with margins at 25%.', points: [] },
    { symbol: 'LUPIN', period: 'Last 4 quarters', summary: 'Earlier quarters guided FY27 margins of 24% to 25%.', points: [] },
  ],
  [
    { symbol: 'SUNPHARMA', period: 'Nov 2026', summary: 'Latest quarter grew with specialty volumes rising.', points: [] },
  ],
);
assert.ok(prompt.includes('This company (LUPIN)'), 'prompt should name the company');
assert.ok(prompt.includes('SUNPHARMA'), 'prompt should include the competitor side');
assert.ok(!prompt.includes('two calls'), 'prompt should not hard-code the old four-call shape');

console.log('concall-ai: ok');
