// Screener.in peer-comparison table, parsed from the company page HTML.
// frontend/api/macro.ts keeps its own copy of this parser: that function
// cannot import this file.
// The peers widget is server-rendered inside #peers (key-insight columns and
// the standard ratio columns). Anonymous visitors cannot POST custom columns,
// so anything beyond this table is filled from our own fundamentals.

export interface PeerCell {
  text: string;
  value: number | null;
}

export interface PeerColumn {
  id: string;
  label: string;
  unit: string | null;
  hint: string | null;
  group: 'key-insights' | 'standard';
}

export interface PeerRow {
  companyId: string;
  symbol: string | null;
  name: string;
  self: boolean;
  note: string | null;
  /** Screener's optional section label, e.g. "Other similar companies". */
  group: string | null;
  cells: PeerCell[];
}

export interface PeerComparison {
  companyId: string | null;
  nameHeader: string;
  broad: string | null;
  industry: string | null;
  columns: PeerColumn[];
  rows: PeerRow[];
  medianLabel: string;
  median: PeerCell[];
}

function decode(s: string): string {
  return s
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&nbsp;/g, ' ');
}

function innerText(html: string): string {
  return decode(html.replace(/<br\s*\/?>/gi, ' ').replace(/<[^>]+>/g, ' '))
    .replace(/\s+/g, ' ')
    .trim();
}

/** A class token, so `tooltip` does not also match `has-tooltip`. */
function openTagRe(tag: string, className: string): RegExp {
  return new RegExp(`<${tag}\\b[^>]*class="(?:[^"]*\\s)?${className}(?:\\s[^"]*)?"[^>]*>`, 'i');
}

/** Drop every element whose class list contains `className`, including nested tags of the same name. */
function removeClassBlocks(html: string, className: string, tag = 'span'): string {
  const openRe = openTagRe(tag, className);
  let out = html;
  for (let guard = 0; guard < 40; guard += 1) {
    const m = openRe.exec(out);
    if (!m) break;
    const start = m.index;
    let depth = 1;
    const tagRe = new RegExp(`</?${tag}\\b[^>]*>`, 'gi');
    tagRe.lastIndex = start + m[0].length;
    let closeEnd = -1;
    let tm: RegExpExecArray | null;
    while ((tm = tagRe.exec(out))) {
      if (tm[0].startsWith('</')) depth -= 1;
      else depth += 1;
      if (depth === 0) {
        closeEnd = tm.index + tm[0].length;
        break;
      }
    }
    if (closeEnd < 0) break;
    out = out.slice(0, start) + out.slice(closeEnd);
  }
  return out;
}

function firstBlockInner(html: string, className: string, tag = 'span'): string | null {
  const openRe = openTagRe(tag, className);
  const m = openRe.exec(html);
  if (!m) return null;
  let depth = 1;
  const tagRe = new RegExp(`</?${tag}\\b[^>]*>`, 'gi');
  tagRe.lastIndex = m.index + m[0].length;
  let tm: RegExpExecArray | null;
  while ((tm = tagRe.exec(html))) {
    if (tm[0].startsWith('</')) depth -= 1;
    else depth += 1;
    if (depth === 0) return html.slice(m.index + m[0].length, tm.index);
  }
  return null;
}

function peersSection(html: string): string | null {
  const marker = html.indexOf('id="peers"');
  if (marker < 0) return null;
  const from = html.lastIndexOf('<section', marker);
  const next = html.indexOf('<section', marker + 1);
  return html.slice(from < 0 ? marker : from, next < 0 ? undefined : next);
}

function slug(label: string): string {
  return label
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '') || 'col';
}

export function parseCell(raw: string): PeerCell {
  const text = raw.replace(/\s+/g, ' ').trim();
  if (!text || text === '—' || text === '-' || text === '–' || /^n\/?a$/i.test(text)) {
    return { text: '—', value: null };
  }
  const cleaned = text.replace(/₹/g, '').replace(/,/g, '').replace(/%$/, '').trim();
  const n = Number(cleaned);
  return { text, value: Number.isFinite(n) ? n : null };
}

function columnFromHeader(thHtml: string, attrs: string, used: Set<string>): PeerColumn | null {
  const hintRaw = firstBlockInner(thHtml, 'tooltip');
  const hint = hintRaw ? innerText(hintRaw) : null;
  const unitRaw = firstBlockInner(thHtml, 'font-size-12');
  const unit = unitRaw ? innerText(unitRaw) : null;
  let body = removeClassBlocks(thHtml, 'tooltip');
  body = removeClassBlocks(body, 'font-size-12');
  const label = innerText(body);
  if (!label) return null;
  let id = `s:${slug(label)}`;
  let n = 2;
  while (used.has(id)) {
    id = `s:${slug(label)}-${n}`;
    n += 1;
  }
  used.add(id);
  const group: PeerColumn['group'] = /data-column-group="key-insights"/.test(attrs) ? 'key-insights' : 'standard';
  return { id, label, unit: unit || null, hint, group };
}

function symbolFrom(html: string): string | null {
  const m = html.match(/\/company\/([A-Za-z0-9][A-Za-z0-9&_.%-]{0,30})(?:\/|"|\?|#)/);
  if (!m) return null;
  try {
    const sym = decodeURIComponent(m[1]).replace(/\.NS$/i, '').toUpperCase();
    return /^[A-Z0-9&-]{1,20}$/.test(sym) ? sym : null;
  } catch {
    return null;
  }
}

// The company-name cell carries class="text". Screener used to prefix it with
// a checkbox column (also class="text") and no longer does, so skip any header
// holding a checkbox and take the first remaining one - column 1 on the old
// markup, column 0 on the current. Rows share the header's layout.
function nameColumnIndex(ths: RegExpExecArray[]): number {
  const at = ths.findIndex(
    (th) => /\bclass="[^"]*\btext\b/.test(th[1]) && !/<input\b[^>]*type=["']?checkbox/i.test(th[2]),
  );
  return at >= 0 ? at : 0;
}

function valueTds(rowHtml: string, nameIdx: number): RegExpExecArray[] {
  const tds = [...rowHtml.matchAll(/<td\b([^>]*)>([\s\S]*?)<\/td>/gi)];
  // Everything after the company-name cell is a ratio cell.
  return tds.slice(nameIdx + 1);
}

function cellsFromRow(rowHtml: string, count: number, nameIdx: number): PeerCell[] {
  const valueTdsOnly = valueTds(rowHtml, nameIdx);
  const cells: PeerCell[] = [];
  for (const td of valueTdsOnly) {
    const colSpan = Math.max(1, Number((td[1].match(/colspan="(\d+)"/i) ?? [])[1] ?? 1) || 1);
    const parsed = /\brow-group-label\b/.test(td[1])
      ? { text: '—', value: null }
      : parseCell(innerText(removeClassBlocks(td[2], 'tooltip')));
    for (let i = 0; i < colSpan; i += 1) {
      cells.push(i === 0 ? parsed : { text: '—', value: null });
    }
  }
  // Rows continuing a rowspan group omit the leading key-insight cells.
  while (cells.length < count) cells.unshift({ text: '—', value: null });
  return cells.slice(0, count);
}

function rowFrom(rowHtml: string, attrs: string, companyId: string | null, count: number, nameIdx: number): PeerRow | null {
  const idm = attrs.match(/data-row-company-id="(\d+)"/);
  if (!idm) return null;
  const tds = [...rowHtml.matchAll(/<td\b([^>]*)>([\s\S]*?)<\/td>/gi)];
  const nameHtml = tds[nameIdx]?.[2] ?? '';
  const noteRaw = firstBlockInner(nameHtml, 'tooltip');
  const name = innerText(removeClassBlocks(nameHtml, 'tooltip'));
  if (!name) return null;
  const self = companyId != null && idm[1] === companyId;
  const groupTd = tds.slice(nameIdx + 1).find((td) => /\brow-group-label\b/.test(td[1]));
  return {
    companyId: idm[1],
    symbol: self ? null : symbolFrom(nameHtml),
    name,
    self,
    note: noteRaw ? innerText(noteRaw) : null,
    group: groupTd ? innerText(groupTd[2]) : null,
    cells: cellsFromRow(rowHtml, count, nameIdx),
  };
}

export function parsePeerComparison(html: string): PeerComparison | null {
  const section = peersSection(html);
  if (!section) return null;
  const infoAt = html.indexOf('id="company-info"');
  const infoWin = infoAt >= 0 ? html.slice(Math.max(0, infoAt - 500), infoAt + 20) : '';
  const companyId = infoWin.match(/data-company-id="(\d+)"/)?.[1] ?? null;

  const header = section.match(/<tr\b[^>]*>([\s\S]*?)<\/tr>/i);
  if (!header) return null;
  const ths = [...header[1].matchAll(/<th\b([^>]*)>([\s\S]*?)<\/th>/gi)];
  const nameIdx = nameColumnIndex(ths);
  const nameTh = ths[nameIdx];
  const nameHeader = nameTh ? innerText(nameTh[2]) : 'Company';
  const used = new Set<string>();
  const columns: PeerColumn[] = [];
  for (const th of ths) {
    if (/\bclass="[^"]*\btext\b/.test(th[1])) continue;
    const col = columnFromHeader(th[2], th[1], used);
    if (col) columns.push(col);
  }
  if (!columns.length) return null;

  const broad = section.match(/title="Broad Industry"[^>]*>([\s\S]*?)<\/a>/i);
  const industry = section.match(/title="Industry"[^>]*>([\s\S]*?)<\/a>/i);

  const rows: PeerRow[] = [];
  for (const tr of section.matchAll(/<tr\b([^>]*)>([\s\S]*?)<\/tr>/gi)) {
    if (!/data-row-company-id=/.test(tr[1])) continue;
    const row = rowFrom(tr[2], tr[1], companyId, columns.length, nameIdx);
    if (row) rows.push(row);
  }
  if (!rows.length) return null;

  const foot = section.match(/<tfoot\b[^>]*>([\s\S]*?)<\/tfoot>/i);
  let medianLabel = 'Median';
  let median: PeerCell[] = columns.map(() => ({ text: '—', value: null }));
  if (foot) {
    const ftr = foot[1].match(/<tr\b[^>]*>([\s\S]*?)<\/tr>/i);
    if (ftr) {
      const tds = [...ftr[1].matchAll(/<td\b([^>]*)>([\s\S]*?)<\/td>/gi)];
      const labelTd = tds[nameIdx];
      if (labelTd) medianLabel = innerText(labelTd[2].split(/<div\b/i)[0]) || medianLabel;
      const medianValues = tds.slice(nameIdx + 1);
      const expanded: PeerCell[] = [];
      for (const td of medianValues) {
        const colSpan = Math.max(1, Number((td[1].match(/colspan="(\d+)"/i) ?? [])[1] ?? 1) || 1);
        const parsedCell = parseCell(innerText(removeClassBlocks(td[2], 'tooltip')));
        for (let i = 0; i < colSpan; i += 1) {
          expanded.push(i === 0 ? parsedCell : { text: '—', value: null });
        }
      }
      while (expanded.length < columns.length) expanded.unshift({ text: '—', value: null });
      median = columns.map((_, i) => expanded[i] ?? { text: '—', value: null });
    }
  }

  return {
    companyId,
    nameHeader: nameHeader || 'Company',
    broad: broad ? innerText(broad[1]) : null,
    industry: industry ? innerText(industry[1]) : null,
    columns,
    rows,
    medianLabel,
    median,
  };
}
