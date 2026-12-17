import assert from 'node:assert/strict';
import { parseInline, safeAskPath } from './askChat';

// Only internal paths are linkable; external or malformed targets stay text.
assert.equal(safeAskPath('/stock/LUPIN?tab=explore&section=concalls'), '/stock/LUPIN?tab=explore&section=concalls');
assert.equal(safeAskPath('/learn/charts/rsi'), '/learn/charts/rsi');
assert.equal(safeAskPath('https://evil.example/phish'), null);
assert.equal(safeAskPath('//evil.example/phish'), null);
assert.equal(safeAskPath('javascript:alert(1)'), null);
assert.equal(safeAskPath('/stock/LUPIN\ninjected'), null);

// Inline parsing keeps bold and internal links, drops unsafe link targets.
const segments = parseInline('**Strong Buy** per [Earnings calls](/stock/LUPIN?tab=explore&section=concalls) and [spam](https://evil.example)');
assert.ok(segments.some((s) => s.bold && s.text === 'Strong Buy'), 'bold segment parsed');
assert.ok(
  segments.some((s) => s.link === '/stock/LUPIN?tab=explore&section=concalls' && s.text === 'Earnings calls'),
  'internal link segment parsed',
);
assert.ok(!segments.some((s) => s.link === 'https://evil.example'), 'external link must not become a link');
assert.ok(segments.some((s) => s.text.includes('spam')), 'unsafe link label stays as plain text');

console.log('ask-chat: ok');
