import assert from 'node:assert/strict';
import { parseScreenerDocuments } from '../../frontend/api/macro.ts';

const html = `
<div id="documents" class="card card-large">
  <div class="documents flex-column">
    <h3>Announcements</h3>
    <div id="company-announcements-tab">
      <div class="options small">
        <button type="button" onclick="Utils.ajaxLoad(event, '/announcements/recent/3365/')">Recent</button>
        <button type="button" onclick="Utils.ajaxLoad(event, '/announcements/important/3365/')">Important</button>
        <a class="button" href="https://www.bseindia.com/stock-share-price/tata/TCS/532540/corp-announcements/">All <i class="icon-link-ext"></i></a>
      </div>
      <ul class="list-links">
        <li class="overflow-wrap-anywhere">
          <a href="https://www.bseindia.com/stockinfo/AnnPdfOpen.aspx?Pname=one.pdf" target="_blank">
            Announcement under Regulation 30 (LODR)-Analyst / Investor Meet - Intimation
            <div class="ink-600 smaller"><time datetime="2026-11-30T19:27:42+05:30">30 Nov</time> - TCS schedules analyst meetings in December 2026.</div>
          </a>
        </li>
        <li>
          <a href="https://www.bseindia.com/stockinfo/AnnPdfOpen.aspx?Pname=two.pdf" target="_blank">
            Press Release - TCS wins a large deal
            <div class="ink-600 smaller"><time datetime="2026-12-04T11:35:55+05:30">4 Dec</time> - TCS signs a multi-year transformation deal.</div>
          </a>
        </li>
      </ul>
    </div>
  </div>
  <div class="documents annual-reports flex-column">
    <h3>Annual reports</h3>
    <ul class="list-links">
      <li>
        <a href="https://www.bseindia.com/xml-data/corpfiling/annual-2026.pdf">Annual Report 2026</a>
        <div class="flex"><span class="ink-600 smaller">from bse</span><button type="button">AI Summary</button></div>
      </li>
    </ul>
  </div>
  <div class="documents flex-column">
    <h3>Credit ratings</h3>
    <ul class="list-links">
      <li>
        <a href="https://www.icra.in/Rationale/ShowRationaleReport/?Id=145048">
          Rating update
          <div class="ink-600 smaller"> 20 Aug from icra </div>
        </a>
      </li>
    </ul>
  </div>
  <div class="documents concalls flex-column">
    <h3>Concalls</h3>
    <ul class="list-links">
      <li>
        <div class="ink-600 font-size-15 font-weight-500 nowrap">Oct 2026</div>
        <a class="button-chip" href="https://www.bseindia.com/transcript.pdf">Transcript</a>
        <button type="button" data-url="/concalls/summary/23335717/">AI Summary</button>
        <a class="button-chip" href="https://www.tcs.com/ppt.pdf">PPT</a>
        <a class="button-chip" href="https://www.tcs.com/rec.mp3">REC</a>
      </li>
    </ul>
  </div>
</div>`;

const parsed = parseScreenerDocuments(html);
assert(parsed, 'documents section should parse');
assert.equal(parsed.companyId, '3365');
assert.equal(
  parsed.allAnnouncementsUrl,
  'https://www.bseindia.com/stock-share-price/tata/TCS/532540/corp-announcements/',
);
assert.equal(parsed.announcements.recent.length, 2);
assert.equal(parsed.announcements.recent[0].date, '2026-11-30T19:27:42+05:30');
assert.match(parsed.announcements.recent[0].title, /Investor Meet/);
assert.match(parsed.announcements.recent[0].summary ?? '', /schedules analyst meetings/);
assert.equal(parsed.annualReports.length, 1);
assert.equal(parsed.annualReports[0].title, 'Annual Report 2026');
assert.equal(parsed.annualReports[0].meta, 'from bse');
assert.equal(parsed.creditRatings.length, 1);
assert.equal(parsed.creditRatings[0].title, 'Rating update');
assert.equal(parsed.creditRatings[0].meta, '20 Aug from icra');
assert.equal(parsed.creditRatings[0].date, '20 Aug');
assert.equal(parsed.concalls.length, 1);
assert.equal(parsed.concalls[0].period, 'Oct 2026');
assert.equal(parsed.concalls[0].transcript, 'https://www.bseindia.com/transcript.pdf');
assert.equal(parsed.concalls[0].ppt, 'https://www.tcs.com/ppt.pdf');
assert.equal(parsed.concalls[0].rec, 'https://www.tcs.com/rec.mp3');
assert.equal(parsed.concalls[0].aiSummaryUrl, '/concalls/summary/23335717/');

assert.equal(parseScreenerDocuments('<p>no documents</p>'), null);

const withoutRatings = html.replace(/<div class="documents flex-column">\s*<h3>Credit ratings<\/h3>[\s\S]*?<\/div>\s*(?=<div class="documents concalls)/, '');
const noRatings = parseScreenerDocuments(withoutRatings);
assert(noRatings, 'documents should parse when a company has no credit ratings');
assert.equal(noRatings.announcements.recent.length, 2);
assert.equal(noRatings.annualReports.length, 1);
assert.equal(noRatings.creditRatings.length, 0);
assert.equal(noRatings.concalls.length, 1);
assert.equal(noRatings.concalls[0].period, 'Oct 2026');

console.log('screener-documents: ok');
