import assert from 'node:assert/strict';
import { askPanelHeight } from './askPanelSize';

// 1280x720 viewport with the site's 1.1 desktop zoom and a ~47px layout topbar.
const shortDesktop = askPanelHeight({ viewportHeight: 720, zoom: 1.1, bottom: 82, topbarBottom: 51.6 });
assert.equal(shortDesktop, 514, 'short desktop panel shrinks to fit below the topbar');
const renderedTop = 720 - 82 * 1.1 - shortDesktop * 1.1;
assert.ok(renderedTop >= 51.6 + 10, 'panel top stays below the sticky top bar after zoom');

const tallDesktop = askPanelHeight({ viewportHeight: 1080, zoom: 1.1, bottom: 82, topbarBottom: 51.6 });
assert.equal(tallDesktop, 640, 'tall desktop uses the full 640px panel height');

const mobile = askPanelHeight({ viewportHeight: 844, zoom: 1, bottom: 70, topbarBottom: 105 });
assert.equal(mobile, 640, 'tall mobile keeps the full panel height');

const shortMobile = askPanelHeight({ viewportHeight: 600, zoom: 1, bottom: 70, topbarBottom: 105 });
assert.equal(shortMobile, 413, 'short mobile shrinks to fit below the wrapped topbar');
assert.ok(600 - 70 - shortMobile >= 105 + 10, 'short mobile panel clears the topbar');

assert.equal(askPanelHeight({ viewportHeight: 300, zoom: 1, bottom: 70, topbarBottom: 105 }), 260, 'never collapses below the minimum');

console.log('ask-panel-size: ok');
