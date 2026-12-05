// About and key points from a Screener.in company page. The public HTML is the
// source; tags are reduced to a small set before the overview renders them.
// frontend/api/macro.ts keeps its own copy of this parser: that function
// cannot import this file.

export interface CompanyProfile {
  aboutHtml: string;
  pointsHtml: string;
  prosHtml: string;
  consHtml: string;
}

const ALLOWED = new Set(['p', 'br', 'strong', 'b', 'em', 'i', 'sup', 'a', 'ul', 'li']);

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
  const slice = profileAt >= 0 ? html.slice(profileAt, profileAt + 120000) : html;
  const about = divInner(slice, 'about');
  const points = divInner(slice, 'commentary');
  // Pros/cons sit in the separate #analysis card, not in company-profile, so
  // they need their own anchor — scanning from the profile window alone would
  // miss them on pages where the card falls outside it.
  const analysisAt = slice.indexOf('id="analysis"');
  const analysis = analysisAt >= 0 ? slice.slice(analysisAt) : slice;
  const dropTitle = (s: string) => s.replace(/<p[^>]*>\s*(Pros|Cons)\s*<\/p>/i, '').trim();
  const pros = divInner(analysis, 'pros');
  const cons = divInner(analysis, 'cons');
  return {
    aboutHtml: about ? sanitizeBrief(about) : '',
    pointsHtml: points ? sanitizeBrief(points) : '',
    prosHtml: pros ? dropTitle(sanitizeBrief(pros)) : '',
    consHtml: cons ? dropTitle(sanitizeBrief(cons)) : '',
  };
}
