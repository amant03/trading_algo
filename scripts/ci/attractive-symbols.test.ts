import assert from 'node:assert/strict';
import { GET } from '../../frontend/api/attractive.ts';

// Regression: TradingView encodes Indian tickers with "_" where the canonical
// NSE/BSE symbol has "-" (BAJAJ_AUTO, NAM_INDIA, ADVPETR_B) and BSE listings
// encode "&" as "_" too (M_M). The scan must return canonical symbols, and
// the NSE/BSE pair for one company must collapse to a single row.
function row(s: string, desc: string, close: number, exchange: string) {
  return {
    s,
    d: [desc, desc, close, 1.2, 2.0, 100_000, 80_000, 5e10, 18, 'Finance', exchange, 52, 0.4],
  };
}

const payload = {
  totalCount: 6,
  data: [
    row('NSE:BAJAJ_AUTO', 'Bajaj Auto Limited', 10633, 'NSE'),
    row('NSE:M&M', 'Mahindra & Mahindra Ltd.', 3525, 'NSE'),
    row('BSE:M_M', 'Mahindra & Mahindra Ltd.', 3525, 'BSE'),
    row('NSE:NAM_INDIA', 'Nippon India Asset Management', 800, 'NSE'),
    row('BSE:ADVPETR_B', 'Adani Petrochemicals Ltd', 50, 'BSE'),
    row('NSE:RELIANCE', 'Reliance Industries Limited', 2450, 'NSE'),
  ],
};

const originalFetch = globalThis.fetch;
globalThis.fetch = (async () =>
  new Response(JSON.stringify(payload), { status: 200, headers: { 'Content-Type': 'application/json' } })) as typeof fetch;

try {
  const res = await GET(new Request('http://local/api/attractive?market=in&limit=60'));
  assert.equal(res.status, 200);
  const body = (await res.json()) as { rows: { symbol: string; exchange: string }[] };
  const symbols = body.rows.map((r) => r.symbol);

  assert.ok(symbols.every((s) => !s.includes('_')), `no underscore symbols: ${symbols.join(', ')}`);
  assert.deepEqual(
    [...symbols].sort(),
    ['ADVPETR-B', 'BAJAJ-AUTO', 'M&M', 'NAM-INDIA', 'RELIANCE'],
    'canonical symbols, M&M deduped across NSE/BSE',
  );
  assert.equal(body.rows.find((r) => r.symbol === 'M&M')?.exchange, 'NSE', 'primary listing wins the dedupe');
} finally {
  globalThis.fetch = originalFetch;
}
