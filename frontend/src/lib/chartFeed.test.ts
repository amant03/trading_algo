import assert from 'node:assert/strict';
import { GET } from '../../api/chart.ts';

// Yahoo's NSE mirror can answer a recently listed stock's daily range with a
// single "current day" row even when the BSE listing has the full history.
// The chart feed must not stop at that one-row response.
function yahooBody(rows: number) {
  const ts = Array.from({ length: rows }, (_, i) => 1_798_000_000 + i * 86_400);
  return {
    chart: {
      result: [
        {
          meta: { shortName: 'TEST IPO', regularMarketPrice: 100, chartPreviousClose: 99 },
          timestamp: ts,
          indicators: {
            quote: [
              {
                open: ts.map(() => 100),
                high: ts.map(() => 101),
                low: ts.map(() => 99),
                close: ts.map(() => 100.5),
                volume: ts.map(() => 1000),
              },
            ],
          },
        },
      ],
    },
  };
}

const realFetch = globalThis.fetch;
const requested: string[] = [];
globalThis.fetch = (async (input: string | URL | Request) => {
  const url = String(input);
  requested.push(url);
  const rows = /\/TESTIPO\.NS(\?|$)/.test(url) ? 1 : 4;
  return new Response(JSON.stringify(yahooBody(rows)), {
    status: 200,
    headers: { 'Content-Type': 'application/json' },
  });
}) as typeof fetch;

try {
  const res = await GET(new Request('http://localhost/api/chart?symbol=TESTIPO&range=1y'));
  assert.equal(res.status, 200);
  const body = (await res.json()) as { rows?: unknown[] };
  assert.ok(requested.some((url) => url.includes('TESTIPO.BO')), 'should fall back to the BSE ticker');
  assert.equal(body.rows?.length, 4, 'should return the fuller BSE history, not the one-row NS quote');

  const before = requested.length;
  globalThis.fetch = (async (input: string | URL | Request) => {
    const url = String(input);
    requested.push(url);
    const rows = /interval=1wk/.test(url) && /\.BO(\?|$)/.test(url) ? 4 : 1;
    return new Response(JSON.stringify(yahooBody(rows)), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  }) as typeof fetch;
  const fallbackRes = await GET(new Request('http://localhost/api/chart?symbol=TESTFALL&range=1y'));
  const fallbackBody = (await fallbackRes.json()) as { interval?: string; rows?: unknown[] };
  assert.ok(requested.length > before, 'should try the fallback intervals');
  assert.equal(fallbackBody.interval, '1wk');
  assert.equal(fallbackBody.rows?.length, 4, 'a one-row response should not stop the interval fallbacks');
} finally {
  globalThis.fetch = realFetch;
}

console.log('chart feed: ok');
