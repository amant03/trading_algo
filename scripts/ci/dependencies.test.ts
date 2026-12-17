import assert from 'node:assert/strict';
import {
  cleanAmountToken,
  docHash,
  explicitShare,
  isEquitySecurity,
  isIntraGroupUnlisted,
  isPlausibleCounterpartyName,
  parseAmount,
  parseAnnualReports,
  parseRptAmountAfterName,
  planQuarterDocs,
  planTargetDocs,
  rankDedupe,
  type DepRow,
} from './dependencies.ts';
import type { ConcallDoc } from './concall-mine.ts';

// ---- doc hashing: the watch diff key -------------------------------------------
assert.equal(docHash('https://example.com/a.pdf'), docHash('https://example.com/a.pdf'), 'hash is stable');
assert.notEqual(docHash('https://example.com/a.pdf'), docHash('https://example.com/b.pdf'), 'hash differs per url');

// ---- glued PDF digit-soup amounts are rejected ----------------------------------
assert.equal(cleanAmountToken('1926165519261655'), null, 'glued 16-digit run rejected');
assert.equal(cleanAmountToken('1,926'), 1926, 'international grouping ok');
assert.equal(cleanAmountToken('12,34,567'), 1234567, 'Indian grouping ok');
assert.equal(cleanAmountToken('51705170'), 51705170, 'plain 8-digit token parses (cap applies later)');
assert.equal(parseAmount('JSW Energy ----1,9261,655'), null, 'mis-grouped glued run yields no amount, not a slice of it');
assert.equal(parseAmount('JSW Energy 2,926 and 1,655'), 2926, 'clean tokens still parse (year-valued tokens excluded separately)');
assert.equal(parseAmount('total 1926165519261655'), null, 'glued-only text yields no amount');
assert.equal(parseAmount('paid 51,70,517 crores'), 5170517 > 5_000_000 ? null : 5170517, 'cap respected or value kept consistently');

// ---- annual report discovery: plural, newest first, deduped ---------------------
const arHtml = `
<div class="documents annual-reports">
  <ul>
    <li><a href="https://www.bseindia.com/ar2026.pdf">Annual Report 2026</a></li>
    <li><a href="https://www.bseindia.com/ar2025.pdf">Annual Report 2025</a></li>
    <li><a href="https://www.bseindia.com/ar2025.pdf">Annual Report 2025</a></li>
    <li><a href="https://www.bseindia.com/ar2024.pdf">Annual Report 2024</a></li>
    <li><a href="https://www.bseindia.com/ar2023.pdf">Annual Report 2023</a></li>
  </ul>
</div>`;
const ars = parseAnnualReports(arHtml);
assert.deepEqual(ars.map((a) => a.year), [2026, 2025, 2024, 2023], `years newest-first deduped: ${JSON.stringify(ars.map((a) => a.year))}`);
assert.equal(ars[0].label, 'Annual Report 2026');

// ---- quarterly planning: 8 quarters, ppt companions only for newest rows --------
const rows: ConcallDoc[] = [
  { period: 'Nov 2026', url: 'https://x/t1.pdf', kind: 'transcript', pptUrl: 'https://x/p1.pdf' },
  { period: 'Jul 2026', url: 'https://x/t2.pdf', kind: 'transcript', pptUrl: 'https://x/p2.pdf' },
  { period: 'Apr 2026', url: 'https://x/t3.pdf', kind: 'transcript', pptUrl: 'https://x/p3.pdf' },
  { period: 'Jan 2026', url: 'https://x/p4.pdf', kind: 'ppt' },
  { period: 'Oct 2025', url: 'https://x/t5.pdf', kind: 'transcript' },
  { period: 'Jul 2025', url: 'https://x/t6.pdf', kind: 'transcript' },
  { period: 'Apr 2025', url: 'https://x/t7.pdf', kind: 'transcript' },
  { period: 'Jan 2025', url: 'https://x/t8.pdf', kind: 'transcript' },
  { period: 'Oct 2024', url: 'https://x/t9.pdf', kind: 'transcript' },
];
const quarters = planQuarterDocs(rows, 8, 2);
const qUrls = quarters.map((q) => q.url);
assert.ok(qUrls.includes('https://x/t1.pdf') && qUrls.includes('https://x/p1.pdf'), 'newest quarter: transcript + ppt companion');
assert.ok(qUrls.includes('https://x/p2.pdf'), 'second quarter ppt companion kept');
assert.ok(!qUrls.includes('https://x/p3.pdf'), 'ppt companions stop after the newest two rows');
assert.ok(qUrls.includes('https://x/p4.pdf'), 'ppt-only row is read as the quarter doc');
assert.ok(qUrls.includes('https://x/t8.pdf'), 'eighth quarter included');
assert.ok(!qUrls.includes('https://x/t9.pdf'), 'ninth quarter outside the 8-quarter target');
assert.equal(new Set(qUrls).size, qUrls.length, 'no duplicate doc urls');

// ---- full target set: 3 ARs + 8 quarters + ratings ------------------------------
const targets = planTargetDocs({
  annualReports: ars,
  rationale: [{ url: 'https://crisil.example/r.pdf', label: 'CRISIL rationale' }],
  concallRows: rows,
  about: null,
  companyId: null,
}, 3, 8);
assert.equal(targets.filter((t) => t.kind === 'annual-report').length, 3, 'reads 3 annual reports');
assert.equal(targets.filter((t) => t.kind === 'rating').length, 1, 'rating included');
assert.equal(targets[0].kind, 'annual-report', 'newest annual report first');
assert.equal(targets[0].year, 2026);

// ---- intra-group unlisted names are not market counterparties -------------------
assert.equal(isIntraGroupUnlisted('JSW Jaigarh Port Limited', 'JSW Steel Limited', null), true, 'JSW group port dropped (3-letter brand)');
assert.equal(isIntraGroupUnlisted('JSW Severfield Structures Limited', 'JSW Steel Limited', null), true, 'JSW group structure dropped');
assert.equal(isIntraGroupUnlisted('L&T Realty Developers Limited', 'Larsen & Toubro Limited', null), true, 'L&T initials form dropped');
assert.equal(isIntraGroupUnlisted('Tata Sons Private Limited', 'Tata Consultancy Services Limited', null), true, 'Tata Sons dropped for a Tata name');
assert.equal(isIntraGroupUnlisted('Finolex Cables Limited', 'JSW Steel Limited', null), false, 'unrelated unlisted vendor kept');
assert.equal(isIntraGroupUnlisted('Apollo Tubes Limited', 'Asian Paints Limited', null), false, 'acronym rule must not eat unrelated names');
const listedFake = { symbol: 'TATATECH' } as unknown as Parameters<typeof isIntraGroupUnlisted>[2];
assert.equal(isIntraGroupUnlisted('Tata Technologies Limited', 'Tata Consultancy Services Limited', listedFake), false, 'listed group names stay (real market link)');

// ---- mention merging across filings ---------------------------------------------
const mkRow = (patch: Partial<DepRow>): DepRow => ({
  name: 'Oil India Limited', symbol: 'OIL', side: 'supplier',
  evidence: 'sourced from Oil India Limited regularly', source: 'Concall transcript Jul 2026',
  basis: 'disclosed-report', amount: null, share: null, via: null, ...patch,
});
const merged = rankDedupe([
  mkRow({}),
  mkRow({ source: 'Annual Report 2026', evidence: 'purchase from Oil India Limited', amount: 450 }),
  mkRow({ name: 'Coal India Limited', symbol: 'COALINDIA', source: 'Annual Report 2025' }),
  mkRow({ name: 'Coal India Limited', symbol: 'COALINDIA', side: 'customer', source: 'Annual Report 2025' }),
], null);
assert.equal(merged.suppliers.length, 2, 'same counterparty merged, sides kept separate');
const oil = merged.suppliers.find((r) => r.symbol === 'OIL');
assert.ok(oil, 'OIL row present');
assert.equal(oil.mentions, 2, `named in 2 filings: ${oil.mentions}`);
assert.equal(merged.customers.length, 1, 'customer side separate');
assert.equal(merged.suppliers[0].mentions !== undefined, true, 'mentions stamped on ranked rows');

// ---- counterparty quality: prose and policy phrases are not companies -------
assert.equal(isPlausibleCounterpartyName('AI initiatives focused on cost efficiency'), false, 'prose rejected');
assert.equal(isPlausibleCounterpartyName('AI-led productivity initiatives'), false, 'prose initiative rejected');
assert.equal(isPlausibleCounterpartyName('Environment (HSE) requirements for contractors'), false, 'policy phrase rejected');
assert.equal(isPlausibleCounterpartyName('VU Clients include Samsung'), false, 'glued prose rejected');
assert.equal(isPlausibleCounterpartyName('Employee State Insurance etc'), false, 'lowercase tail rejected');
assert.equal(isPlausibleCounterpartyName('Public Sector Undertakings'), false, 'blocklist rejected');
assert.equal(isPlausibleCounterpartyName('Bosch Limited'), true, 'listed-style company name kept');
assert.equal(isPlausibleCounterpartyName('Samsung'), true, 'brand customer kept');
assert.equal(isPlausibleCounterpartyName('Gold'), true, 'commodity input kept when flagged');
assert.equal(isPlausibleCounterpartyName('Gold and Diamonds', true), true, 'commodity phrase kept');

// ---- RPT amounts: row serial numbers / Nil columns are not rupees ------------
assert.equal(parseRptAmountAfterName('Sale of electricity * Nil Customer 188 Siddhivinayak Enterprises Private Limited'), null, 'Nil row serial not an amount');
assert.equal(parseRptAmountAfterName(' 188 Siddhivinayak Enterprises Private Limited'), null, 'next-row serial not an amount');
assert.equal(parseRptAmountAfterName(' 45.24 crore'), 45.24, 'decimal amount parsed');
assert.equal(parseRptAmountAfterName(' Purchase of goods 1,250.50 980.00'), 1250.5, 'grouped amount parsed');
assert.equal(parseRptAmountAfterName(' Sale of electricity 0.02 0.02 Customer'), 0.02, 'sub-crore decimal amount parsed');

// ---- share only when explicitly tied to revenue / purchases -------------------
assert.equal(explicitShare('12.5% of revenue comes from this customer'), 12.5, 'explicit revenue share parsed');
assert.equal(explicitShare('accounts for 15% of its total purchases'), 15, 'explicit purchase share parsed');
assert.equal(explicitShare('40% of wheat sourced through FPOs'), null, 'stray sourcing % not a dependency share');
assert.equal(explicitShare('89.26% shareholding'), null, 'shareholding % not a dependency share');

// ---- universe filter: operating equities only --------------------------------
assert.equal(isEquitySecurity('Nippon India Mutual Fund', '08ABB'), false, 'mutual fund unit excluded');
assert.equal(isEquitySecurity('Bharat Bond ETF', 'BHARATBOND'), false, 'ETF excluded');
assert.equal(isEquitySecurity('8.50% NCD 2027', '850NCD27'), false, 'NCD excluded');
assert.equal(isEquitySecurity('Bombay Cycle & Motor Agency Ltd.', 'BOMBCYC'), true, 'BSE equity kept');
assert.equal(isEquitySecurity('20 Microns Limited', '20MICRONS'), true, 'numeric-prefixed equity kept');
assert.equal(isEquitySecurity('Bajaj Finance Limited', 'BAJFINANCE'), true, 'NSE equity kept');

console.log('dependencies.test: all assertions passed');
