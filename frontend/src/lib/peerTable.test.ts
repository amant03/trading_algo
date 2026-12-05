import { readFileSync, existsSync } from 'fs';
import { parseCell, parsePeerComparison } from './peerTable';
import { formatRatio, layoutPeerColumns, medianOf, normRatio, ratioQueryNote, ratioRepresentedBy, resolveRatio } from './peerRatios';
import type { PeerColumn } from './peerTable';

function assert(cond: unknown, message: string): asserts cond {
  if (!cond) throw new Error(message);
}

const fixture = `
<div data-company-id="537" data-warehouse-id="1" id="company-info"></div>
<section id="peers">
  <p class="sub">
    <a href="/market/x/" title="Broad Industry">Auto Components</a>
    <a href="/market/y/" title="Industry">Auto Components &amp; Equipments</a>
  </p>
  <div id="peers-table-placeholder">
    <table>
      <tr>
        <th class="text"><input type="checkbox"></th>
        <th class="text"><div class="wrap-to-column">Auto component suppliers</div></th>
        <th scope="colgroup" data-column-group="key-insights" class="border-left">
          <span class="has-tooltip">
            <span class="ink-600 font-size-12 font-weight-400 nowrap">% of revenue</span><br>
            <span class="underline-link">2W/3W %</span>
            <span class="tooltip bg-base">2W/3W revenue exposure</span>
          </span>
        </th>
        <th scope="colgroup">
          <span class="has-tooltip">
            <span class="ink-600 font-size-12">Rs.</span><br>
            <span>CMP</span>
            <span class="tooltip">Current Price</span>
          </span>
        </th>
        <th scope="colgroup"><span><span>P/E</span><span class="tooltip">Price to Earning</span></span></th>
        <th scope="colgroup"><span><span>ROCE</span><span class="tooltip">Return on capital employed</span></span></th>
      </tr>
      <tr data-row-company-id="2132">
        <td class="text"><input type="checkbox"></td>
        <td class="text">
          <a href="/company/MOTHERSON/consolidated/">Samvardh. Mothe.</a>
          <span class="tooltip"><span class="font-weight-500">Global wiring</span> Larger scale.</span>
        </td>
        <td data-column-group="key-insights"><span>—</span><span class="tooltip">Manufacturing footprint · Mar 2026</span></td>
        <td>1,78,215</td>
        <td>36.4</td>
        <td>13%</td>
      </tr>
      <tr data-row-company-id="537">
        <td class="text"></td>
        <td class="text">Bosch<span class="tooltip"><span>Diversified auto tech</span></span></td>
        <td data-column-group="key-insights"><span class="inline-flex"><span>45</span><span class="tooltip">source 12</span></span></td>
        <td>53,810</td>
        <td>59.6</td>
        <td>22%</td>
      </tr>
    </table>
    <tfoot>
      <tr>
        <td></td>
        <td class="text">Median: 14 Co.<div class="font-size-12"><button>Show all 14</button></div></td>
        <td data-column-group="key-insights"></td>
        <td>980</td>
        <td>41.6</td>
        <td>19%</td>
      </tr>
    </tfoot>
  </div>
</section>
`;

const parsed = parsePeerComparison(fixture);
assert(parsed, 'fixture should parse');
assert(parsed.nameHeader === 'Auto component suppliers', `header ${parsed.nameHeader}`);
assert(parsed.broad === 'Auto Components', 'broad industry');
assert(parsed.industry === 'Auto Components & Equipments', `industry ${parsed.industry}`);
assert(parsed.columns.length === 4, `cols ${parsed.columns.length}`);
assert(parsed.columns[0].label === '2W/3W %', `insight label ${parsed.columns[0].label}`);
assert(parsed.columns[0].unit === '% of revenue', `unit ${parsed.columns[0].unit}`);
assert(parsed.columns[0].group === 'key-insights', 'insight group');
assert(parsed.columns[1].label === 'CMP' && parsed.columns[1].unit === 'Rs.', 'cmp column');
assert(parsed.columns[1].hint === 'Current Price', `hint ${parsed.columns[1].hint}`);
assert(parsed.columns[2].label === 'P/E', 'pe label');
assert(parsed.rows.length === 2, 'two rows');
assert(parsed.rows[0].symbol === 'MOTHERSON', `peer symbol ${parsed.rows[0].symbol}`);
assert(parsed.rows[0].name === 'Samvardh. Mothe.', `name ${parsed.rows[0].name}`);
assert(parsed.rows[0].cells[1].value === 178215, 'indian grouping');
assert(parsed.rows[0].cells[0].text === '—', 'dash cell');
assert(parsed.rows[0].cells[3].value === 13, 'percent cell');
assert(parsed.rows[1].self, 'bosch row is the company');
assert(parsed.rows[1].symbol === null, 'self symbol is filled by the caller');
assert(parsed.rows[1].cells[0].value === 45, `insight value ${parsed.rows[1].cells[0].value}`);
assert(!parsed.rows[1].note?.includes('source'), 'tooltip numbers stay out of the name');
assert(parsed.medianLabel === 'Median: 14 Co.', `median label ${parsed.medianLabel}`);
assert(parsed.median[1].value === 980, 'median cmp');
assert(parsed.median[0].text === '—', 'empty median');

assert(parseCell('0.36%').value === 0.36, 'yield');
assert(resolveRatio('PEG')?.id === 'peg', 'peg');
assert(resolveRatio('Debt to equity')?.id === 'de', 'de');
assert(resolveRatio('CMP / BV')?.id === 'pb', 'pb');
assert(resolveRatio('Return on equity')?.id === 'roe', 'roe phrase');
assert(resolveRatio('ROA 12M')?.id === 'roa', 'roa 12m');
assert(resolveRatio('plants') == null, 'unknown ratio stays unknown');
assert(ratioQueryNote('Chg in FII Hold')?.includes('FII holding'), 'fii change is not the level');
assert(ratioQueryNote('FII holding') == null, 'fii level is allowed');

const peCol = { id: 's:p-e', label: 'P/E', unit: null, hint: null, group: 'standard' } as PeerColumn;
assert(ratioRepresentedBy(peCol) === 'pe', 'screener p/e covers pe');
assert(ratioRepresentedBy(parsed.columns[0]) == null, '2w/3w is not a catalog ratio');
assert(formatRatio(158660e7, 'cr') === '1,58,660', `cr format ${formatRatio(158660e7, 'cr')}`);
assert(formatRatio(16.4, 'pct') === '16.4%', `pct ${formatRatio(16.4, 'pct')}`);
assert(formatRatio(3.31, 'x') === '3.31', 'peg format');
assert(medianOf([1, 9, 3]) === 3, 'odd median');
assert(normRatio('P/E') === 'p e', 'norm');

const live = 'c:/projects/backend/.scratch/bosch.html';
if (existsSync(live)) {
  const html = readFileSync(live, 'utf8');
  const liveParsed = parsePeerComparison(html);
  assert(liveParsed, 'live bosch page should parse');
  assert(liveParsed.rows.length >= 5, `live rows ${liveParsed.rows.length}`);
  assert(liveParsed.columns.some((c) => c.label === 'P/E'), 'live page has P/E');
  assert(liveParsed.columns.some((c) => c.group === 'key-insights'), 'live page has key insights');
  const self = liveParsed.rows.find((r) => r.self);
  assert(self?.name === 'Bosch', `self name ${self?.name}`);
  assert(liveParsed.medianLabel.startsWith('Median'), liveParsed.medianLabel);
  const pe = liveParsed.columns.findIndex((c) => c.label === 'P/E');
  assert(self && self.cells[pe].value != null && self.cells[pe].value > 10, `bosch pe ${self?.cells[pe].text}`);
  console.log(`live peers ${liveParsed.rows.length} cols ${liveParsed.columns.map((c) => c.label).join(', ')}`);
}

const shown = layoutPeerColumns(parsed.columns, ['peg', 'pb', 'roe', 'pe'], new Set(), true);
const labels = shown.map((c) => c.label);
assert(labels[0] === '2W/3W %', 'insights lead');
assert(labels.indexOf('CMP') < labels.indexOf('P/E'), 'price before pe');
assert(labels.indexOf('P/E') < labels.indexOf('PEG'), 'peg follows pe');
assert(labels.indexOf('PEG') < labels.indexOf('CMP / BV'), 'book follows peg');
assert(labels.indexOf('ROE') < labels.indexOf('ROCE'), 'returns stay together');
assert(labels.filter((l) => l === 'P/E').length === 1, 'screener p/e is not duplicated');
assert(!layoutPeerColumns(parsed.columns, ['peg'], new Set(), false).some((c) => c.group === 'key-insights'), 'insights toggle');

// Screener groups the tail of the peer set under a colspan/rowspan label.
// Those cells must not shift P/E into the market-cap column.
const groupedFixture = `
<div data-company-id="1" id="company-info"></div>
<section id="peers">
  <table>
    <tr>
      <th class="text"><span>Exchange</span></th>
      <th data-column-group="key-insights"><span>Reach</span></th>
      <th data-column-group="key-insights"><span>Members</span></th>
      <th><span>P/E</span></th>
      <th><span>Mar Cap</span></th>
    </tr>
    <tr data-row-company-id="2">
      <td class="text"><a href="/company/CDSL/">C D S L</a></td>
      <td colspan="2" rowspan="2" class="row-group-label">Other similar companies</td>
      <td>59.4</td><td>29,971</td>
    </tr>
    <tr data-row-company-id="3">
      <td class="text"><a href="/company/NSDL/">N S D L</a></td>
      <td>39.0</td><td>15,589</td>
    </tr>
  </table>
</section>`;
const grouped = parsePeerComparison(groupedFixture);
assert(grouped, 'grouped fixture should parse');
assert(grouped.rows.length === 2, `grouped rows ${grouped.rows.length}`);
assert(grouped.rows[0].group === 'Other similar companies', `group ${grouped.rows[0].group}`);
assert(grouped.rows[0].cells[0].text === '—', 'group label does not occupy Reach');
assert(grouped.rows[0].cells[2].value === 59.4, `grouped p/e ${grouped.rows[0].cells[2].text}`);
assert(grouped.rows[1].cells[3].value === 15589, 'rowspan peers align from the right');

console.log('peerTable ok');
