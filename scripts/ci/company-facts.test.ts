import assert from 'node:assert/strict';
import { parseCompanyFacts } from './company-facts.ts';

// Trimmed to the structures the live page uses: a labelled info table, a
// contact block, a stock-details table and a Key Executives table.
const html = `
<div><h1>NHPC Limited Company Description</h1>
<div class="mb-5"><p>NHPC Limited engages in the generation of electricity.</p></div>
<table class="w-full"><tbody>
<tr class="border-b"><td class="font-semibold">Country</td><td class="text-right">India</td></tr>
<tr class="border-b"><td class="font-semibold">Founded</td><td class="text-right">1975</td></tr>
<tr class="border-b"><td class="font-semibold">Industry</td><td class="text-right"><a href="/stocks/industry/utilities-independent-power-producers/">Utilities - Independent Power Producers</a></td></tr>
<tr class="border-b"><td class="font-semibold">Sector</td><td class="text-right"><a href="/stocks/sector/utilities/">Utilities</a></td></tr>
<tr class="border-b"><td class="font-semibold">CEO</td><td class="text-right">Bhupender Gupta</td></tr>
</tbody></table>
<div>Address: NHPC Office Complex, Sector-33, Faridabad, 121003 India</div>
<table><tbody>
<tr><td>Phone</td><td>91 12 0430 6000</td></tr>
<tr><td>Website</td><td><a href="https://www.nhpcindia.com" rel="nofollow">nhpcindia.com</a></td></tr>
<tr><td>Ticker Symbol</td><td>NHPC</td></tr>
<tr><td>Exchange</td><td>National Stock Exchange of India</td></tr>
<tr><td>Fiscal Year</td><td>April - March</td></tr>
<tr><td>Reporting Currency</td><td>INR</td></tr>
<tr><td>ISIN Number</td><td>INE848E01016</td></tr>
<tr><td>SIC Code</td><td>4911</td></tr>
</tbody></table>
<h2>Key Executives</h2>
<table><thead><tr><th>Name</th><th>Position</th></tr></thead><tbody>
<tr><td>Bhupender Gupta</td><td>Chairman &amp; Managing Director</td></tr>
<tr><td>Rajendra Prasad Goyal</td><td>Director (Finance)</td></tr>
</tbody></table>
`;

const facts = parseCompanyFacts(html, 'NHPC', '2026-12-15T00:00:00.000Z');
assert.ok(facts, 'facts parsed');
assert.equal(facts.symbol, 'NHPC');
assert.equal(facts.country, 'India');
assert.equal(facts.founded, '1975');
assert.equal(facts.sector, 'Utilities');
assert.equal(facts.industry, 'Utilities - Independent Power Producers');
assert.equal(facts.ceo, 'Bhupender Gupta');
assert.match(facts.address ?? '', /Faridabad/);
assert.equal(facts.phone, '91 12 0430 6000');
assert.equal(facts.website, 'https://www.nhpcindia.com');
assert.equal(facts.exchange, 'National Stock Exchange of India');
assert.equal(facts.fiscalYear, 'April - March');
assert.equal(facts.reportingCurrency, 'INR');
assert.equal(facts.isin, 'INE848E01016');
assert.deepEqual(facts.executives, [
  { name: 'Bhupender Gupta', position: 'Chairman & Managing Director' },
  { name: 'Rajendra Prasad Goyal', position: 'Director (Finance)' },
]);
assert.equal(facts.fetchedAt, '2026-12-15T00:00:00.000Z');

// Pages without the company tables (404 shells, other layouts) yield null.
assert.equal(parseCompanyFacts('<html><body>Page not found</body></html>', 'ZZZZ', '2026-12-15T00:00:00.000Z'), null);

console.log('company-facts: ok');
