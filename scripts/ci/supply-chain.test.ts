import assert from 'node:assert/strict';
import { extractRpt, extractSupplySignals, mergeSupplySignals } from './supply-chain.ts';

// ---- layout-aware Ind AS 24 table parsing --------------------------------------
const layout = `
NOTE - 36 RELATED PARTY DISCLOSURES
A. | Names of related parties and description of relationship:
i. | Ultimate Holding Company | Parent Holdings Limited, Country
ii. | Subsidiary Company | Acme Manufacturing Private Limited
iii. | Associate | Beta Components Limited
b) | Fellow Subsidiaries: | Gamma Trading Private Limited
B. | Particulars of transactions with related parties during the year:
[₹ in Millions]
Sl | Name of the related party | Relationship | For the Year ended March 31, 2026 | For the Year ended March 31, 2025
1 | Net sale of products
Parent Holdings Limited | Ultimate Holding Company | 1,000 | 900
Acme Manufacturing Private Limited | Subsidiary | 250 | 200
2 | Purchases of Goods
Beta Components Limited | Associate | 400 | 350
Acme Manufacturing Private Limited | Subsidiary | 50 | 40
Others | Fellow Subsidiaries | 120 | 100
Total | 450 | 390
`;
const rpt = extractRpt(layout, 'Annual Report 2026');
assert.equal(rpt.found, true, 'RPT note detected');
assert.equal(rpt.unit, '₹ million', 'unit detected');
assert.equal(rpt.roster.length, 4, `all four roster names captured: ${rpt.roster.map((r) => r.name).join(', ')}`);
assert.equal(rpt.roster.find((r) => r.name === 'Beta Components Limited')?.category, 'associate', 'associate category');
assert.equal(rpt.roster.find((r) => r.name === 'Gamma Trading Private Limited')?.category, 'fellow-subsidiary', 'fellow subsidiary category');
const parent = rpt.parties.find((p) => p.name === 'Parent Holdings Limited');
assert.ok(parent, 'parent transaction party parsed');
assert.equal(parent.amount, 100, '₹ million converted to ₹ crore (1,000 -> 100)');
assert.equal(parent.priorAmount, 90, 'prior year converted too');
assert.equal(rpt.parties.find((p) => p.name === 'Beta Components Limited')?.category, 'associate', 'transaction row attached to roster category');
assert.equal(rpt.parties.find((p) => p.name === 'Beta Components Limited')?.transactions[0].side, 'cost', 'purchase row is cost side');
assert.equal(rpt.parties.find((p) => p.name === 'Parent Holdings Limited')?.transactions[0].side, 'revenue', 'sale row is revenue side');
assert.equal(rpt.groups.length, 1, 'aggregate Others row captured separately from named parties');
assert.equal(rpt.groups[0].label, 'Others', 'aggregate label kept');

// ---- AS-18 bank format: prose bullets with named counterparties ----------------
const bankLayout = `
28. Related party disclosures
As per AS-18, Related Party Disclosures read with RBI Master Direction, the Bank's related parties are disclosed below:
Subsidiaries
Alpha Bank Services Limited
Beta Finance Limited
Key management personnel
Mr. A. Person, Managing Director
The significant transactions between the Bank and related parties for year ended March 31, 2026 are given below.
(₹ crore)
• | Interest paid: Alpha Bank Services Limited ₹ 347.12 crore (previous year: ₹ 382.33 crore); Beta Finance Limited ₹ 89.06 crore (previous year: ₹ 8 7. 9 0 c r o r e)
• | Receiving of services: Alpha Bank Services Limited \` 1,223.91 crore (previous year: \` 1,216.66 crore)
`;
const bank = extractRpt(bankLayout, 'Annual Report 2026');
assert.equal(bank.found, true, 'AS-18 related-party note detected');
assert.equal(bank.unit, '₹ crore', 'AS-18 unit detected');
assert.equal(bank.roster.find((r) => r.name === 'Alpha Bank Services Limited')?.category, 'subsidiary', 'AS-18 subsidiary captured');
const alpha = bank.parties.find((p) => p.name === 'Alpha Bank Services Limited');
assert.ok(alpha, 'AS-18 prose transaction parsed');
assert.ok(alpha.transactions.some((t) => t.kind === 'Interest paid' && t.side === 'financing' && t.amount === 347.12 && t.priorAmount === 382.33), 'interest paid pair parsed');
assert.ok(alpha.transactions.some((t) => t.kind === 'Receiving of services' && t.side === 'cost' && t.amount === 1223.91), 'services received parsed as cost');
const beta = bank.parties.find((p) => p.name === 'Beta Finance Limited');
assert.ok(beta?.transactions.some((t) => t.amount === 89.06 && t.priorAmount === 87.9), 'semicolon-separated second party + kerned digits parsed');

// ---- supply-chain signal mining: specific, evidence-first ---------------------
const plain = `
The Company depends on a limited number of suppliers for critical raw materials and single-source components imported from China.
The imposition of tariffs and export controls could increase input costs and disrupt supply chains.
The Company is actively exploring other sourcing options and working on projects to reduce import dependency through localization.
We continue to strengthen operational efficiency and supply chain resilience.
Corporate Social Responsibility expenditure on water and community health improved lives across villages.
Commodity price risk exposure is evaluated and managed through operating procedures and sourcing policies.
`;
const signals = extractSupplySignals(plain, 'Annual Report 2026', { docKind: 'annual-report', year: 2026 });
assert.ok(signals.some((s) => /single-source|limited number of suppliers/i.test(s.detail)), 'supplier concentration sentence captured');
assert.ok(signals.some((s) => s.kind === 'risk' && /tariff/i.test(s.theme)), 'tariff risk captured');
assert.ok(signals.some((s) => s.kind === 'mitigation' && /localization/i.test(s.detail)), 'localization action captured as mitigation');
assert.ok(!signals.some((s) => /Corporate Social Responsibility|water and community/i.test(s.detail)), 'CSR boilerplate dropped');
assert.ok(!signals.some((s) => /evaluated and managed through operating procedures/i.test(s.detail)), 'policy boilerplate dropped');
assert.ok(signals.every((s) => s.evidence === s.detail && s.source === 'Annual Report 2026'), 'every signal carries evidence and source');

const repeated = extractSupplySignals('The Company depends on a limited number of suppliers for critical raw materials.', 'Q2 FY27 call', { docKind: 'quarterly', period: 'Q2 FY27' });
const merged = mergeSupplySignals([signals, repeated], 12);
const captured = merged.find((s) => /limited number of suppliers/i.test(s.detail));
assert.ok(captured, 'deduped signal survives');
assert.ok((captured?.mentions ?? 0) >= 2, 'repeat across filings increments mentions');
assert.ok((captured?.sources ?? []).includes('Annual Report 2026'), 'original source preserved');
assert.ok((captured?.sources ?? []).includes('Q2 FY27 call'), 'new source recorded');

console.log('supply-chain.test: all assertions passed');
