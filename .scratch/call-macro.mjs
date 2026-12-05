import { GET, POST } from '../frontend/api/macro.ts';

const quotes = await GET(new Request('http://local/api/macro'));
console.log('GET', quotes.status, (await quotes.text()).slice(0, 160));

const bad = await POST(new Request('http://local/api/macro?concallAi=read', {
  method: 'POST',
  body: '{}',
  headers: { 'content-type': 'application/json' },
}));
console.log('POST', bad.status, await bad.text());
