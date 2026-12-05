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

const headerSample = `
<div data-company-id="1" id="company-info"></div>
<ul id="top-ratios">
  <li><span class="name">Market Cap</span><span class="nowrap value">₹ <span class="number">1,04,860</span> Cr.</span></li>
  <li><span class="name">Stock P/E</span><span class="nowrap value"><span class="number">58.3</span></span></li>
</ul>`;
const header = parseCompanyProfile(headerSample);
assert.equal(header.ratios.length, 2, 'header ratios parsed');
assert.equal(header.ratios[0].label, 'Market Cap');
assert.match(header.ratios[0].value, /1,04,860 Cr/);

const longNote = `<div class="company-profile">${'x'.repeat(25000)}<div class="commentary"><p>TAIL_MARKER still in the note</p></div></div>`;
assert.match(parseCompanyProfile(longNote).pointsHtml, /TAIL_MARKER/);

// Pros/cons live in the separate #analysis card, not in company-profile, and
// their own "Pros"/"Cons" heading must not be rendered twice.
const pcSample = `
<div class="company-profile"><div class="sub show-more-box about"><p>A description long enough for the parser to keep around.</p></div></div>
<section id="analysis" class="card card-large">
  <div class="pros" style="flex-basis: 50%;"><p class="title">Pros</p><ul><li>Good ROE track record</li></ul></div>
  <div class="cons" style="flex-basis: 50%;"><p class="title">Cons</p><ul><li>Trading at 7 times book value</li></ul></div>
</section>`;
const pc = parseCompanyProfile(pcSample);
assert.match(pc.prosHtml, /Good ROE track record/);
assert.match(pc.consHtml, /7 times book value/);
assert.doesNotMatch(pc.prosHtml, /<p[^>]*>\s*Pros\s*<\/p>/i);
assert.doesNotMatch(pc.consHtml, /<p[^>]*>\s*Cons\s*<\/p>/i);
// A page with no #analysis card still answers with strings, not undefined.
const bare = parseCompanyProfile('<div class="company-profile"><div class="about"><p>Only the description is here.</p></div></div>');
assert.equal(bare.prosHtml, '');
assert.equal(bare.consHtml, '');

const live = '.scratch/bosch.html';
if (fs.existsSync(live)) {
  const html = fs.readFileSync(live, 'utf8');
  const real = parseCompanyProfile(html);
  assert.ok(real.aboutHtml.length > 40, real.aboutHtml.slice(0, 80));
  assert.match(real.aboutHtml, /Bosch/i);
  assert.ok(real.pointsHtml.length > 40, real.pointsHtml.slice(0, 120));
  assert.equal(typeof real.prosHtml, 'string');
  assert.equal(typeof real.consHtml, 'string');
  assert.doesNotMatch(real.aboutHtml + real.pointsHtml, /<script|onclick=/i);
  console.log('live about', real.aboutHtml.slice(0, 140).replace(/\s+/g, ' '));
  console.log('live points', real.pointsHtml.slice(0, 140).replace(/\s+/g, ' '));
}

console.log('companyProfile ok');
