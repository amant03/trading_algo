// About and key points from a Screener.in company page. The public HTML is the
// source; tags are reduced to a small set before the overview renders them.
// frontend/api/macro.ts keeps its own copy of this parser: that function
// cannot import this file.

export interface CompanyProfile {
  aboutHtml: string;
  pointsHtml: string;
  prosHtml: string;
  consHtml: string;
  /** The market-cap / P/E / ROE block from Screener's company header. */
  ratios: { label: string; value: string }[];
  /** True when Screener exposes a Read More link whose full note is gated. */
  noteGated: boolean;
}

const ALLOWED = new Set(['p', 'br', 'strong', 'b', 'em', 'i', 'sup', 'a', 'ul', 'li', 'h3', 'h4']);

export function sanitizeBrief(html: string): string {
  let s = html
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/<style[\s\S]*?<\/style>/gi, '')
    .replace(/<!--[\s\S]*?-->/g, '');
  s = s.replace(/<a\b([^>]*)>/gi, (_full, attrs: string) => {
    const href = /href="([^"]+)"/i.exec(attrs)?.[1] ?? '';
    if (!/^https?:\/\//i.test(href)) return '<span>';
    return `<a href="${href.replace(/"/g, '')}" target="_blank" rel="noopener noreferrer">`;
  });
  s = s.replace(/<\/?([a-z0-9]+)(\s[^>]*)?>/gi, (full, tag: string) => {
    const t = tag.toLowerCase();
    if (t === 'span') return full.startsWith('</') ? '' : '';
    if (!ALLOWED.has(t)) return '';
    if (full.startsWith('</')) return `</${t}>`;
    if (t === 'a') return full;
    if (t === 'br') return '<br>';
    return `<${t}>`;
  });
  return s.replace(/<span>/g, '').replace(/\s+\n/g, '\n').trim();
}

function divInner(html: string, className: string): string | null {
  const re = new RegExp(`<div\\b[^>]*class="[^"]*\\b${className}\\b[^"]*"[^>]*>`, 'i');
  const m = re.exec(html);
  if (!m) return null;
  let depth = 1;
  const tagRe = /<\/?div\b[^>]*>/gi;
  tagRe.lastIndex = m.index + m[0].length;
  let tm: RegExpExecArray | null;
  while ((tm = tagRe.exec(html))) {
    if (tm[0].startsWith('</')) depth -= 1;
    else depth += 1;
    if (depth === 0) return html.slice(m.index + m[0].length, tm.index);
  }
  return null;
}

export function parseCompanyProfile(html: string): CompanyProfile {
  const profileAt = html.indexOf('class="company-profile"');
  const profile = profileAt >= 0 ? html.slice(profileAt) : html;
  const about = divInner(profile, 'about');
  const points = divInner(profile, 'commentary');
  // #analysis is a separate card. Search the whole page so a long company
  // profile cannot push it outside the scan window.
  const analysisAt = html.indexOf('id="analysis"');
  const analysis = analysisAt >= 0 ? html.slice(analysisAt) : html;
  const pros = divInner(analysis, 'pros');
  const cons = divInner(analysis, 'cons');
  const dropTitle = (s: string) => s.replace(/<p[^>]*>\s*(Pros|Cons)\s*<\/p>/i, '').trim();
  const textOf = (html: string): string => html.replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim();
  const keyed = (html: string, title: boolean): string => {
    if (!html) return '';
    const cleaned = title ? dropTitle(html) : html;
    return textOf(cleaned) ? cleaned : '';
  };
  return {
    aboutHtml: about ? sanitizeBrief(about) : '',
    pointsHtml: keyed(points ?? '', false) ? sanitizeBrief(points ?? '') : '',
    prosHtml: keyed(pros ?? '', true) ? sanitizeBrief(keyed(pros ?? '', true)) : '',
    consHtml: keyed(cons ?? '', true) ? sanitizeBrief(keyed(cons ?? '', true)) : '',
    ratios: parseTopRatios(html),
    noteGated: /data-url="\/wiki\/company\/\d+\/commentary/i.test(html),
  };
}

/** Read the header ratio list without trusting nested span boundaries. */
function innerText(html: string): string {
  return html
    .replace(/<br\s*\/?>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/\s+/g, ' ')
    .trim();
}

function parseTopRatios(html: string): { label: string; value: string }[] {
  const marker = html.indexOf('id="top-ratios"');
  if (marker < 0) return [];
  const close = html.indexOf('</ul>', marker);
  const block = html.slice(marker, close >= 0 ? close : marker + 20000);
  const out: { label: string; value: string }[] = [];
  for (const piece of block.split(/<li\b/i).slice(1)) {
    const body = piece.split(/<\/li>/i)[0];
    const name = body.match(/<span\b[^>]*class="[^"]*\bname\b[^"]*"[^>]*>([\s\S]*?)<\/span>/i);
    const valueAt = body.search(/<span\b[^>]*class="[^"]*\bnowrap\b[^"]*\bvalue\b[^"]*"[^>]*>/i);
    if (!name || valueAt < 0) continue;
    const valueHtml = body.slice(valueAt).replace(/^<span\b[^>]*>/i, '');
    const label = innerText(name[1]);
    const value = innerText(valueHtml);
    if (!label || !value) continue;
    if (!out.some((row) => row.label === label)) out.push({ label, value });
    if (out.length >= 12) break;
  }
  return out;
}
