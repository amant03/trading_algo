import assert from 'node:assert/strict';
import { evaluateCommodityMapHealth } from './commodity-map-health.ts';

const NOW = Date.parse('2026-12-28T08:00:00Z');
const hoursAgo = (hours: number) => new Date(NOW - hours * 3_600_000).toISOString();

function link(id: string, ticker: string) {
  return { id, name: id, ticker, role: 'cost', note: 'test', basis: 'symbol', confidence: 'high' };
}

function entry(symbol: string, linkId?: string, ticker?: string) {
  return {
    symbol,
    name: symbol,
    sector: 'Test',
    industry: 'Test',
    sectorSlug: 'test',
    marketCapCr: 1000,
    links: linkId && ticker ? [link(linkId, ticker)] : [],
    costSplit: [{ label: 'Raw materials', pct: 50 }],
    rawMaterialPct: 50,
    factorLabels: ['Input costs'],
    coverage: { pageFound: true, complete: true, checkedAt: hoursAgo(24) },
  };
}

function healthyArtifact() {
  const symbols: Record<string, ReturnType<typeof entry>> = {};
  for (let i = 0; i < 4600; i += 1) symbols[`SYM${i}`] = entry(`SYM${i}`, i < 1300 ? 'brent' : undefined, i < 1300 ? 'BZ=F' : undefined);
  const required: [string, string, string][] = [
    ['RELIANCE', 'brent', 'BZ=F'],
    ['IOC', 'brent', 'BZ=F'],
    ['MRF', 'brent', 'BZ=F'],
    ['ASIANPAINT', 'brent', 'BZ=F'],
    ['TITAN', 'gold', 'GC=F'],
    ['HINDALCO', 'aluminium', 'ALI=F'],
    ['TATASTEEL', 'iron-ore', 'TIO=F'],
    ['MGL', 'natural-gas', 'NG=F'],
    ['COROMANDEL', 'natural-gas', 'NG=F'],
  ];
  for (const [symbol, id, ticker] of required) symbols[symbol] = entry(symbol, id, ticker);
  for (const symbol of ['BAJFINANCE', 'HDFCBANK', 'TCS']) symbols[symbol] = entry(symbol);
  const commodities: Record<string, { id: string; name: string; ticker: string }> = {};
  for (const id of ['brent', 'natural-gas', 'gold', 'aluminium', 'iron-ore', 'copper', 'zinc', 'cotton', 'silver']) {
    commodities[id] = { id, name: id, ticker: 'X=F' };
  }
  return {
    generatedAt: hoursAgo(2),
    schemaVersion: 1,
    source: 'test',
    method: 'test',
    inputs: {},
    counts: {
      universe: 4600,
      symbols: Object.keys(symbols).length,
      linked: 1309,
      withCostSplit: Object.keys(symbols).length,
      withFactors: Object.keys(symbols).length,
      withFilingLinks: 0,
      byCommodity: { brent: 1304 },
    },
    commodities,
    symbols,
  };
}

const workflowOk = {
  latestCompleted: {
    conclusion: 'success',
    status: 'completed',
    created_at: hoursAgo(2),
    html_url: 'https://github.com/amant03/trading_algo/actions/runs/1',
  },
};

const healthy = evaluateCommodityMapHealth({ now: NOW, artifact: healthyArtifact(), workflow: workflowOk });
assert.equal(healthy.status, 'PASS', JSON.stringify(healthy.findings));
assert.equal(healthy.ok, true);

const missing = evaluateCommodityMapHealth({ now: NOW, artifact: null, workflow: workflowOk });
assert.equal(missing.ok, false);
assert.ok(missing.findings.some((f) => f.code === 'artifact_missing'));

const stale = evaluateCommodityMapHealth({
  now: NOW,
  artifact: { ...healthyArtifact(), generatedAt: hoursAgo(24 * 8 + 2) },
  workflow: workflowOk,
});
assert.ok(stale.findings.some((f) => f.code === 'artifact_stale'));

const aging = evaluateCommodityMapHealth({
  now: NOW,
  artifact: { ...healthyArtifact(), generatedAt: hoursAgo(24 * 7 + 1) },
  workflow: workflowOk,
});
assert.equal(aging.status, 'WARN');
assert.equal(aging.ok, true);
assert.ok(aging.findings.some((f) => f.code === 'artifact_aging'));

const low = healthyArtifact();
low.symbols = Object.fromEntries(Object.entries(low.symbols).slice(0, 10));
low.counts.symbols = 10;
low.counts.linked = 1;
low.counts.withCostSplit = 1;
const lowReport = evaluateCommodityMapHealth({ now: NOW, artifact: low, workflow: workflowOk });
assert.ok(lowReport.findings.some((f) => f.code === 'coverage_symbols_low'));
assert.ok(lowReport.findings.some((f) => f.code === 'coverage_linked_low'));
assert.ok(lowReport.findings.some((f) => f.code === 'coverage_cost_split_low'));

const wrong = healthyArtifact();
wrong.symbols.MGL = entry('MGL', 'brent', 'BZ=F');
wrong.symbols.BAJFINANCE = entry('BAJFINANCE', 'brent', 'BZ=F');
wrong.symbols.MRF = { ...entry('MRF', 'brent', 'BZ=F'), costSplit: null as unknown as { label: string; pct: number }[] };
const wrongReport = evaluateCommodityMapHealth({ now: NOW, artifact: wrong, workflow: workflowOk });
assert.ok(wrongReport.findings.some((f) => f.code === 'required_link_missing' && f.message.includes('MGL')));
assert.ok(wrongReport.findings.some((f) => f.code === 'forbidden_link_present' && f.message.includes('BAJFINANCE')));
assert.ok(wrongReport.findings.some((f) => f.code === 'required_cost_split_missing' && f.message.includes('MRF')));

const failedWorkflow = evaluateCommodityMapHealth({
  now: NOW,
  artifact: healthyArtifact(),
  workflow: { latestCompleted: { ...workflowOk.latestCompleted, conclusion: 'failure' } },
});
assert.ok(failedWorkflow.findings.some((f) => f.code === 'workflow_not_success'));
assert.equal(failedWorkflow.ok, false);

const schemaBad = healthyArtifact();
(schemaBad.symbols.RELIANCE.links[0] as { ticker: string }).ticker = '';
const schemaReport = evaluateCommodityMapHealth({ now: NOW, artifact: schemaBad, workflow: workflowOk });
assert.ok(schemaReport.findings.some((f) => f.code === 'artifact_invalid_schema'));

console.log('commodity-map-health: ok');
