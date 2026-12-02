import assert from 'node:assert/strict';
import fs from 'node:fs';
import { parseCompanyProfile, sanitizeBrief } from './companyProfile';

const sample = `
<div class="company-profile">
  <div class="sub show-more-box about"><p>Bosch Ltd builds <strong>mobility</strong> parts. <sup><a href="https://www.screener.in/file.pdf#page=168">[1]</a></sup></p><script>alert(1)</script></div>
  <div class="sub commentary always-show-more-box"><p><strong>Mobility Solutions</strong> leads the book.</p><p onclick="x()">Second line <a href="javascript:alert(1)">bad</a></p></div>
</div>`;

const profile = parseCompanyProfile(sample);
assert.match(profile.aboutHtml, /mobility/);
assert.doesNotMatch(profile.aboutHtml, /script|alert/);
assert.match(profile.aboutHtml, /href="https:\/\/www\.screener\.in\/file\.pdf#page=168"/);
assert.match(profile.pointsHtml, /Mobility Solutions/);
assert.doesNotMatch(profile.pointsHtml, /onclick|javascript/);
assert.equal(sanitizeBrief('<img src=x onerror=alert(1)>'), '');

const longNote = `<div class="company-profile">${'x'.repeat(25000)}<div class="commentary"><p>TAIL_MARKER still in the note</p></div></div>`;
assert.match(parseCompanyProfile(longNote).pointsHtml, /TAIL_MARKER/);

const live = '.scratch/bosch.html';
if (fs.existsSync(live)) {
  const html = fs.readFileSync(live, 'utf8');
  const real = parseCompanyProfile(html);
  assert.ok(real.aboutHtml.length > 40, real.aboutHtml.slice(0, 80));
  assert.match(real.aboutHtml, /Bosch/i);
  assert.ok(real.pointsHtml.length > 40, real.pointsHtml.slice(0, 120));
  assert.doesNotMatch(real.aboutHtml + real.pointsHtml, /<script|onclick=/i);
  console.log('live about', real.aboutHtml.slice(0, 140).replace(/\s+/g, ' '));
  console.log('live points', real.pointsHtml.slice(0, 140).replace(/\s+/g, ' '));
}

console.log('companyProfile ok');
