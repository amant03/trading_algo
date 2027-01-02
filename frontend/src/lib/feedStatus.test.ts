import assert from 'node:assert/strict';
import { feedNotice, tapeTimestampLabel } from './feedStatus.ts';

const now = Date.UTC(2026, 0, 1, 10, 0, 0);
const recent = new Date(now - 12 * 60_000).toISOString();

assert.equal(feedNotice({ mode: 'live', updatedAt: recent, snapshotAt: null, now }), null);
assert.equal(feedNotice({ mode: 'relay', updatedAt: recent, snapshotAt: null, now }), null);

const polling = feedNotice({ mode: 'polling', updatedAt: recent, snapshotAt: null, now });
assert.ok(polling);
assert.match(polling.text, /few seconds|refresh/i);
assert.ok(!/REST|WebSocket|backend|browser|proxy/i.test(`${polling.text} ${polling.detail ?? ''}`), 'no stack trace vocabulary for users');
assert.match(polling.detail ?? '', /12m ago/, 'relative age is readable');

const snapshot = feedNotice({ mode: 'snapshot', updatedAt: null, snapshotAt: recent, now });
assert.ok(snapshot);
assert.match(snapshot.text, /saved market snapshot|last published/i);
assert.ok(!/simulated|client-side|WebSocket|REST|investment advice/i.test(`${snapshot.text} ${snapshot.detail ?? ''}`), 'snapshot banner stays specific and non-technical');

const offline = feedNotice({ mode: 'offline', updatedAt: null, snapshotAt: null, now });
assert.ok(offline);
assert.match(offline.text, /reconnect|unavailable|stale/i);

assert.equal(tapeTimestampLabel('live', recent, now), null);
assert.equal(tapeTimestampLabel('relay', recent, now), null);
const stamp = tapeTimestampLabel('snapshot', recent, now);
assert.ok(stamp && !/SNAPSHOT/.test(stamp), 'tape stamp uses sentence case');
assert.match(stamp ?? '', /Snapshot/);
assert.equal(tapeTimestampLabel('snapshot', null, now), 'Saved prices');
console.log('feedStatus ok');
