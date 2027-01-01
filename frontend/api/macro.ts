// The concall reader below is copied from src/lib/concallMine.ts and
// src/lib/concallAi.ts. Vercel compiles each api/*.ts as its own function and
// does not bundle relative imports, so importing those files crashes this
// route before it can answer.

// Extractive read of a concall transcript, annual-report passage, or rating
// rationale. Every line kept here is a sentence from the filing. Nothing is
// invented, and journalist questions are dropped so the SWOT is what
// management said.

type Tone = 'confident' | 'cautious' | 'mixed';

interface Swot {
  willDo: string[];
  willEndure: string[];
  strengths: string[];
  weaknesses: string[];
  opportunities: string[];
  threats: string[];
}

interface MinedProse {
  eventDate: string | null;
  summary: string;
  highlights: string[];
  financials: string[];
  outlook: string[];
  risks: string[];
  swot: Swot;
  tone: Tone;
}

interface PxBar {
  day: string;
  c: number;
}

interface PriceMove {
  return1d: number | null;
  return5d: number | null;
  excess1d: number | null;
  excess5d: number | null;
  sessions: number;
  priceBefore: number | null;
  priceAfter: number | null;
}

interface NewsHit {
  title: string;
  source: string;
  url: string;
  publishedAt: string;
  overlap: string;
  aroundFiling: boolean;
}

interface DocLink {
  url: string;
  label: string;
  date: string | null;
}

const MONTHS: Record<string, string> = {
  january: '01', jan: '01', february: '02', feb: '02', march: '03', mar: '03',
  april: '04', apr: '04', may: '05', june: '06', jun: '06', july: '07', jul: '07',
  august: '08', aug: '08', september: '09', sep: '09', sept: '09', october: '10',
  oct: '10', november: '11', nov: '11', december: '12', dec: '12',
};

const GENERIC = new Set([
  'revenue', 'growth', 'margin', 'quarter', 'operating', 'company', 'business',
  'market', 'india', 'limited', 'year', 'percent', 'results', 'financial',
  'management', 'board', 'call', 'earnings', 'stock', 'share', 'price',
  'today', 'also', 'will', 'have', 'from', 'that', 'this', 'with', 'their',
  'about', 'after', 'which', 'there', 'been', 'were', 'said', 'says',
  'first', 'street', 'analyst', 'shares', 'nifty', 'stock', 'september',
  'october', 'november', 'december', 'january', 'february', 'march', 'april',
  'august', 'pharma', 'bank', 'limited',
]);

function emptySwot(): Swot {
  return { willDo: [], willEndure: [], strengths: [], weaknesses: [], opportunities: [], threats: [] };
}

function clip(s: string, max: number): string {
  const t = s.replace(/\s+/g, ' ').trim();
  if (t.length <= max) return t;
  const cut = t.slice(0, max);
  const sp = cut.lastIndexOf(' ');
  return `${(sp > 40 ? cut.slice(0, sp) : cut).trim()}…`;
}

function toIso(monthName: string, day: string, year: string): string | null {
  const mo = MONTHS[monthName.toLowerCase()];
  if (!mo) return null;
  const d = Number(day);
  const y = Number(year);
  if (!d || d > 31 || y < 1990 || y > 2100) return null;
  return `${year}-${mo}-${String(d).padStart(2, '0')}`;
}

function parseLongDate(s: string): string | null {
  const m = s.match(/\b([A-Za-z]+)\s+(\d{1,2}),\s+(\d{4})\b/);
  if (!m) return null;
  return toIso(m[1], m[2], m[3]);
}

/** "26 Jun 2025" or "26 Jun" (year inferred so the date is not in the future). */
function parseLooseDate(s: string, today = new Date()): string | null {
  const iso = s.match(/\b(20\d{2})-(\d{2})-(\d{2})\b/);
  if (iso) return `${iso[1]}-${iso[2]}-${iso[3]}`;
  const withYear = s.match(/\b(\d{1,2})\s+([A-Za-z]{3,9})\s+(20\d{2})\b/);
  if (withYear) return toIso(withYear[2], withYear[1], withYear[3]);
  const noYear = s.match(/\b(\d{1,2})\s+([A-Za-z]{3,9})\b/);
  if (!noYear) return null;
  const todayIso = today.toISOString().slice(0, 10);
  const year = today.getUTCFullYear();
  let isoDay = toIso(noYear[2], noYear[1], String(year));
  if (isoDay && isoDay > todayIso) isoDay = toIso(noYear[2], noYear[1], String(year - 1));
  return isoDay;
}

function isSpeaker(line: string): boolean {
  if (line.length < 3 || line.length > 42) return false;
  if (/[0-9?]/.test(line)) return false;
  return /^[A-Z][a-z]+(?:\s+[A-Z][a-z.]*){0,3}$/.test(line);
}

/** Slide decks glue the next label onto the previous value. Put the space back. */
function loosenSlides(raw: string): string {
  return raw
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .replace(/%(?=\d)/g, '% ')
    .replace(/(\d)(?=[A-Z])/g, '$1 ');
}

function reflow(raw: string): string {
  const cleaned = raw
    .replace(/YoY\.(?=[a-z])/g, 'YoY. ')
    .replace(/ﬁ/g, 'fi')
    .replace(/ﬂ/g, 'fl')
    .replace(/ﬀ/g, 'ff')
    .replace(/\r/g, '')
    .replace(/External Document[^\n]*/gi, '')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n[ \t]+/g, '\n');
  const lines = cleaned
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l && !/^\d+$/.test(l) && !/^page \d+/i.test(l));
  const out: string[] = [];
  for (const line of lines) {
    if (!out.length || isSpeaker(line)) {
      out.push(line);
      continue;
    }
    const prev = out[out.length - 1];
    if (isSpeaker(prev) || (/[.!?:]$/.test(prev) && /^[A-Z("]/.test(line))) {
      out.push(line);
      continue;
    }
    out[out.length - 1] = `${prev} ${line}`;
  }
  return out.join('\n');
}

function isQuestion(s: string): boolean {
  if (s.includes('?')) return true;
  return /^(could you|can you|would you|what |why |how |when |where |is there|do you|does the|have you|my |please |thanks|thank you|good (morning|evening|afternoon)|operator\b|over to you|i am going to hand)/i.test(s);
}

function isBoilerplate(s: string): boolean {
  return /phone\s*#|\bphone\s*:|\bcin\b|investor\.relations@|jeejeebhoy|nariman point|dalal street|national stock exchange|bombay stock exchange|bse limited|dear sir|yours (sincerely|faithfully)|company secretary|membership no|registered office|regd\.?\s+office|tel\.?:|scrip code|sub:\s+transcript|analyst\s*(?:and|&|\/)?\s*institutional investor meet|this is for your information|does not discuss|do not discuss|refer to annexure|1 crore =|concluded at|transcript of the|maker chambers|boulevard|we will be covering|leaving us approximately|take around \d+ minutes|minutes for (the )?(questions|q\b)|welcome to the|good morning everyone|ladies and gentlemen|signal an operator|pressing \*|touch-tone|need assistance during the conference|on behalf of [a-z ]{2,40} securities|welcome you all|we will begin (?:the|this) (?:call|conference)|begin the call with|please (?:mute|unmute)|you (?:may|can) press|office complex|sector-\d{1,3},|faridabad|@[\w.-]+\.(?:in|com)\b|pursuant to regulation|attached herewith|in reference to our (?:earlier|letter)|unpublished price sensitive|for your (?:information|records)/i.test(s);
}

function substance(s: string): number {
  let n = 0;
  if (/\d/.test(s)) n += 2;
  if (/%|\$|₹|\bbn\b|\bcrore\b|\bbps\b/i.test(s)) n += 2;
  if (/guidan|outlook|margin|headwind|capex|pipeline|order book|demand|pricing|wage|attrition|volume|cash flow|dividend|deal|revenue|\bpat\b|profit|ebitda/i.test(s)) n += 3;
  if (/\b(we will|we expect|we plan|we aim|we guide|guidance)\b/i.test(s)) n += 2;
  if (s.length > 240) n -= 1;
  return n;
}

function sentencesOf(text: string): string[] {
  return text
    .split(/\n+/)
    // PDF bullets (private-use glyphs / and •) sit between the full stop
    // and the next capital, which would otherwise glue two sentences —
    // and the length penalty that goes with it — into one chunk.
    .flatMap((block) => (isSpeaker(block) ? [] : block.split(/(?<=[.!])\s*[\uF0B7\uF0D8•▪]?\s*(?=[A-Z])/)))
    .map((s) => s
      .replace(/^[\uF0B7\uF0D8•▪\s]+/, '')
      .replace(/\s+/g, ' ')
      // Inline speaker labels ("Saroj Kumar Roy: So last year also...") are
      // not part of management's sentence.
      .replace(/^(?:[A-Z][a-z]+(?:\s+[A-Z][a-z.]+){1,3}):\s+/, '')
      // Filing headers glue their date into the next sentence ("...Tolvaptan, November 4, 2026 partially offset...").
      .replace(/,\s+[A-Z][a-z]+\s+\d{1,2},\s+\d{4}(?=\s+[a-z])/g, '')
      // Page headers do the same without the comma ("NHPC Limited November 05, 2026 happening in second half...").
      .replace(/\s+[A-Z][A-Za-z ]{2,30}?\s+(?:January|February|March|April|May|June|July|August|September|October|November|December)\s+\d{1,2},\s+\d{4}(?=\s+[a-z])/g, '')
      .trim())
    .filter((s) => s.length >= 36 && s.length <= 420 && !isQuestion(s) && !isBoilerplate(s) && !/editor.?s comment|\[inaudible\]|crosstalk/i.test(s));
}

function bucketOf(s: string): keyof Swot | null {
  const l = s.toLowerCase();
  const pressure = /headwind|wage|compensation|pricing intensity|cost inflation|raw material|input cost/.test(l);
  const response = /offset|mitigat|absorb|manage|working on|we will|continue|project /.test(l);
  if (pressure && response) return 'willEndure';
  if (/guidance (is|remains|of|for|at)\b|\bwe (will|plan|aim|expect|intend)\b|\bcapex\b|commissioning|order book|we are expanding/.test(l)) return 'willDo';
  if (/uncertain|slowdown|geopolitic|tariff|macro|weak demand|pricing intensity|headwind|intensifying competition/.test(l)) return 'threats';
  if (/softer|declin|muted|downward|lower than|narrowed|delay|missed|weaker/.test(l)) return 'weaknesses';
  if (/opportunit|pipeline|mega deal|new market|expansion|ai revenue|export order/.test(l)) return 'opportunities';
  if (/record|strong|healthy|stable at|robust|standout|improved|highest|free cash/.test(l)) return 'strengths';
  return null;
}

function toneOf(lines: string[]): Tone {
  const blob = lines.join(' ').toLowerCase();
  const cautious = (blob.match(/softer|downward|headwind|uncertain|weaker|decline|muted|cut /g) ?? []).length;
  const confident = (blob.match(/record|strong|healthy|raise|upgrade|highest|robust|standout/g) ?? []).length;
  if (cautious >= 2 && confident >= 2) return 'mixed';
  if (cautious > confident) return 'cautious';
  if (confident > cautious) return 'confident';
  return 'mixed';
}

function eventDateFromText(text: string): string | null {
  const head = text.slice(0, 6000);
  const pref = head.match(/(?:held on|directors on|meeting on)\s+(?:[A-Za-z]+,\s+)?([A-Za-z]+ \d{1,2}, \d{4})/i);
  if (pref) return parseLongDate(pref[1]);
  return parseLongDate(head);
}

function pushUnique(bucket: string[], line: string, max: number): void {
  if (bucket.length >= max) return;
  const key = line.toLowerCase().slice(0, 72);
  if (bucket.some((x) => x.toLowerCase().slice(0, 72) === key)) return;
  bucket.push(clip(line, 220));
}

/** Group filing sentences into a summary, highlights, and a management SWOT. */
/**
 * Where the Q&A actually starts. Moderators preview the format at the top
 * ("we will begin with opening remarks, then take questions"), and some
 * transcripts repeat the phrase before management has said anything
 * substantive — taking the first match truncates the opening remarks
 * (NHPC's results overview sat after an early preview mention). Require
 * question-like content shortly after the marker.
 */
function qaCut(text: string): number {
  const re = /open (?:the )?floor|forum is open|open for (?:q&a|questions)|question-and-answer|q\s*&\s*a(?:\s+session)?|we will now take questions|now (?:open|take) (?:the )?questions/gi;
  for (const m of text.matchAll(re)) {
    if (text.slice(m.index, m.index + 1000).includes('?')) return m.index;
  }
  return -1;
}

function mineProse(raw: string): MinedProse {
  const text = reflow(raw);
  const eventDate = eventDateFromText(text);
  const openCut = qaCut(text);
  const opening = openCut > 200 ? text.slice(0, openCut) : text;
  const ranked = (src: string, bonus: number) =>
    sentencesOf(src)
      .map((s) => ({ s, n: substance(s) + bonus }))
      .filter((x) => x.n >= 3)
      .sort((a, b) => b.n - a.n);

  const rankedAll = ranked(text, 0);
  const picked: string[] = [];
  const seen = new Set<string>();
  for (const row of [...ranked(opening, 2), ...rankedAll]) {
    const key = row.s.toLowerCase().slice(0, 80);
    if (seen.has(key)) continue;
    seen.add(key);
    picked.push(row.s);
    if (picked.length >= 12) break;
  }

  const swot = emptySwot();
  for (const s of picked) {
    const b = bucketOf(s);
    if (b) pushUnique(swot[b], s, 3);
  }
  // Headwinds often show up in answers, after the opening boasts. Pull those
  // in even when they are not the highest-scoring lines.
  for (const row of rankedAll) {
    const b = bucketOf(row.s);
    if (b === 'willEndure' || b === 'threats' || b === 'weaknesses') pushUnique(swot[b], row.s, 3);
  }
  // A guidance line can also be the thing they will do; if willDo is empty,
  // lift the first guidance-like highlight into it.
  if (!swot.willDo.length) {
    const g = picked.find((s) => /guidance|we will|we expect|we plan/i.test(s));
    if (g) pushUnique(swot.willDo, g, 3);
  }

  // Categorised sections, mirroring how a call summary is read: the numbers
  // first, then guidance, then what could go wrong. Opening-boosted lines
  // first (management's own framing), then the whole call.
  const financials: string[] = [];
  const outlook: string[] = [];
  const risks: string[] = [];
  // The same results lines get repeated by two speakers; dedupe financials
  // on their digit signature so a repeat does not spend a second slot.
  const financialKeys = new Set<string>();
  const pushFinancial = (s: string): void => {
    if (financials.length >= 5) return;
    const key = (s.match(/\d[\d,.%]*/g) ?? []).join('|');
    if (key && financialKeys.has(key)) return;
    financialKeys.add(key);
    pushUnique(financials, s, 5);
  };
  for (const row of [...ranked(opening, 2), ...rankedAll]) {
    const s = row.s;
    // Results lines first: dividend/cash lines outscore them on raw
    // substance (the word "dividend" itself scores), so take the
    // revenue/PAT/generation lines in a first pass, then fill any
    // remaining slots with the broader number-bearing sentences.
    if (/\d/.test(s) && /\b(revenue|pat|ebitda|pbt|profit|generation|sales)\b/i.test(s)) {
      pushFinancial(s);
    }
  }
  for (const row of [...ranked(opening, 2), ...rankedAll]) {
    const s = row.s;
    if (
      /\d/.test(s) &&
      /\b(revenue|pat|profit|ebitda|pbt|sales|generation|income|margin|depreciation|finance cost|dividend|receivable|capacity|mw|mu)\b/i.test(s)
    ) {
      pushFinancial(s);
    }
    if (
      /expect|target|guidan|capex|commissioning|commissioned|projected|will (?:invest|spend|complete|add|continue)|plans? to|\bby (?:fy|20\d\d|january|february|march|april|may|june|july|august|september|october|november|december)\b/i.test(s)
    ) {
      pushUnique(outlook, s, 5);
    }
    const bucket = bucketOf(s);
    if (
      bucket === 'threats' ||
      bucket === 'weaknesses' ||
      /risk|delay|clearance|approval|provision|overdue|receivable|uncertain|hurdle|constraint|shortfall|pending/i.test(s)
    ) {
      pushUnique(risks, s, 4);
    }
  }
  // Risk lines often carry no numbers ("commissioning has been delayed by
  // grid constraints", "subject to clearances"), so the substance-ranked
  // pool above can miss them entirely. Scan every sentence for them.
  for (const s of sentencesOf(text)) {
    if (risks.length >= 4) break;
    if (/risk|delay|delayed|clearance|approval|provision|overdue|uncertain|hurdle|constraint|shortfall|pending|subject to/i.test(s)) {
      pushUnique(risks, s, 4);
    }
  }

  const highlights = picked.slice(0, 5).map((s) => clip(s, 220));
  // Summary = management's opening overview in document order, not the
  // top-ranked sentences: ranked picks surface whatever scores highest
  // anywhere in the call and can open with call-script boilerplate.
  const openingLead = sentencesOf(opening)
    .filter((s) => substance(s) >= 4)
    .slice(0, 3);
  const summary = clip(
    (openingLead.length ? openingLead : highlights.slice(0, 3)).join(' '),
    560,
  );
  return {
    eventDate,
    summary,
    highlights,
    financials,
    outlook,
    risks,
    swot,
    tone: toneOf(rankedAll.slice(0, 40).map((r) => r.s)),
  };
}

/** Management prose, short enough for a free reader. Questions and cover-page lines are left out. */
function transcriptSlice(raw: string, max = 11000): string {
  const text = reflow(raw);
  const openCut = qaCut(text);
  const opening = (openCut > 400 ? text.slice(0, openCut) : text.slice(0, 5000))
    .split('\n')
    .filter((line) => !isSpeaker(line) && !isBoilerplate(line) && !isQuestion(line) && line.length > 24)
    .join(' ');
  const parts: string[] = [];
  let used = 0;
  const push = (bit: string) => {
    const s = bit.replace(/\s+/g, ' ').trim();
    if (!s || used >= max) return;
    const room = max - used;
    const cut = s.length > room ? s.slice(0, room) : s;
    parts.push(cut);
    used += cut.length + 1;
  };
  push(opening.slice(0, 4500));
  const seen = new Set<string>();
  for (const s of sentencesOf(text)) {
    if (substance(s) < 2) continue;
    const key = s.toLowerCase().slice(0, 80);
    if (seen.has(key)) continue;
    seen.add(key);
    push(s);
    if (used >= max) break;
  }
  return parts.join('\n').trim();
}

function mineRating(raw: string): { action: string; summary: string } {
  const text = raw
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/\s+/g, ' ')
    .trim();
  const bits = text
    .split(/(?<=[.])\s+(?=[A-Z])/)
    .map((s) => s.trim())
    .filter((s) =>
      s.length > 40 && s.length < 400
      && /re-?affirm|affirm|upgrad|downgrad|outlook|AAA|AA\+|CRISIL [A-Z]|ICRA [A-Z]|CARE [A-Z]/i.test(s)
      && !isBoilerplate(s),
    );
  const blob = `${text.slice(0, 4000)} ${bits.slice(0, 4).join(' ')}`.toLowerCase();
  let action = 'update';
  if (/downgrad/.test(blob)) action = 'downgraded';
  else if (/\bupgrad/.test(blob)) action = 'upgraded';
  else if (/re-?affirm/.test(blob)) action = 'affirmed';
  else if (/\bassigned\b/.test(blob)) action = 'assigned';
  return { action, summary: clip(bits.slice(0, 2).join(' '), 420) };
}

function section(html: string, marker: string, span = 28000): string {
  const i = html.indexOf(marker);
  if (i < 0) return '';
  return html.slice(i, i + span);
}

interface ConcallDoc {
  period: string | null;
  url: string;
  kind: 'transcript' | 'ppt';
  /** companion links shown on the same concall row, when the page has them */
  pptUrl?: string | null;
  recUrl?: string | null;
}

function isFilingError(text: string): boolean {
  return /cloudfront|the request could not be satisfied|generated by cloudfront|access denied|attention required|just a moment/i.test(text.slice(0, 800));
}

/** A stored summary that is a cover page or an error page should be read again. */
function isUsableSummary(summary: string): boolean {
  if (!summary || summary.trim().length < 40 || isFilingError(summary)) return false;
  const head = summary.slice(0, 200);
  if (/^transcript\b/i.test(head) || /moderator:/i.test(head) || /ladies and gentlemen/i.test(head)) return false;
  // Operator/host script opening a "summary" means the miner picked the
  // call's framing lines instead of management's overview (seen on NHPC).
  if (/^(should you need assistance|on behalf of|welcome|good (morning|evening|afternoon)|operator\b|please signal)/i.test(head)) return false;
  return true;
}

function periodOf(text: string): string | null {
  return (text.match(/\b([A-Z][a-z]{2}\s+20\d{2})\b/) ?? [])[1] ?? null;
}

function periodFromIso(iso: string | null): string | null {
  if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return null;
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const month = months[Number(iso.slice(5, 7)) - 1];
  if (!month) return null;
  return `${month} ${iso.slice(0, 4)}`;
}

function absUrl(href: string): string {
  return href.replace(/&amp;/g, '&');
}

function anchorKind(anchor: string, url: string): 'transcript' | 'ppt' | 'rec' | null {
  const title = (anchor.match(/title="([^"]*)"/i) ?? [])[1] ?? '';
  const text = anchor.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
  if (/raw transcript/i.test(title) || /^transcript$/i.test(text)) return 'transcript';
  // Screener labels the recording link "REC"; it is often an mp3 or a video.
  if (/^rec$/i.test(text) || /\.mp3(?:$|\?)/i.test(url)) return 'rec';
  if (/^ppt$/i.test(text) || /presentation/i.test(title)) return 'ppt';
  return null;
}

function parseConcallMarkdown(text: string): ConcallDoc[] {
  const out: ConcallDoc[] = [];
  const re = /(?:^|\n)\*\s+([A-Z][a-z]{2}\s+20\d{2})\s*\n+\[(Transcript|PPT)\]\((https?:\/\/[^)\s]+)/g;
  for (const m of text.matchAll(re)) {
    const kind = /^ppt$/i.test(m[2]) ? 'ppt' : 'transcript';
    out.push({ period: m[1], url: m[3], kind });
    if (out.length >= 16) break;
  }
  return out;
}

function earningsTranscripts(html: string): ConcallDoc[] {
  const start = html.indexOf('>Announcements<');
  const out: ConcallDoc[] = [];
  if (start >= 0) {
    const end = html.indexOf('annual-reports', start);
    const sec = html.slice(start, end > start ? end : start + 80000);
    let seen = 0;
    for (const m of sec.matchAll(/<a href="(https?:\/\/[^"]+)"[^>]*>([\s\S]*?)<\/a>/g)) {
      seen += 1;
      if (seen > 40) break;
      const title = m[2].split(/<div|<time|<span/i)[0].replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
      if (!/earnings call transcript|concall transcript/i.test(title)) continue;
      const stamp = (m[2].match(/datetime="([^"]+)"/) ?? [])[1] ?? '';
      const url = absUrl(m[1]);
      if (!/^https?:\/\//i.test(url)) continue;
      out.push({ period: periodFromIso(stamp ? stamp.slice(0, 10) : null), url, kind: 'transcript' });
      if (out.length >= 4) break;
    }
    return out;
  }
  const mark = html.search(/#{2,3}\s+Announcements/i);
  if (mark < 0) return [];
  const end = html.slice(mark + 10).search(/\n#{2,3}\s+/);
  const sec = html.slice(mark, end > 0 ? mark + 10 + end : mark + 12000);
  for (const m of sec.matchAll(/\*\s+\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/g)) {
    if (!/earnings call transcript|concall transcript/i.test(m[1])) continue;
    out.push({ period: periodOf(m[1]), url: m[2], kind: 'transcript' });
    if (out.length >= 4) break;
  }
  return out;
}

/** Every concall row: the transcript file when it is linked, otherwise the presentation. */
function parseConcallDocs(html: string): ConcallDoc[] {
  const sec = section(html, 'class="documents concalls', 80000);
  if (!sec) return parseConcallMarkdown(html);
  const out: ConcallDoc[] = [];
  for (const li of sec.split(/<li\b/).slice(1)) {
    const period = periodOf(li);
    let transcript: string | null = null;
    let ppt: string | null = null;
    let rec: string | null = null;
    for (const m of li.matchAll(/<a\b[^>]*>[\s\S]*?<\/a>/g)) {
      const href = (m[0].match(/href="([^"]+)"/i) ?? [])[1];
      if (!href) continue;
      const url = absUrl(href);
      if (!/^https?:\/\//i.test(url)) continue;
      const kind = anchorKind(m[0], url);
      if (kind === 'transcript' && !transcript) transcript = url;
      if (kind === 'ppt' && !ppt) ppt = url;
      if (kind === 'rec' && !rec) rec = url;
    }
    // The row's own file stays the primary url; the other links ride along as
    // companions so the Documents tab can show Transcript / PPT / REC like
    // Screener does.
    if (transcript) out.push({ period, url: transcript, kind: 'transcript', pptUrl: ppt, recUrl: rec });
    else if (ppt) out.push({ period, url: ppt, kind: 'ppt', recUrl: rec });
    if (out.length >= 16) break;
  }
  return out;
}

/**
 * What to read for this company. A published transcript wins. If the concall
 * row only shows the transcript as a dead chip, the earnings-call filing is
 * next, then the investor presentation.
 */
function selectConcallDocs(html: string): ConcallDoc[] {
  const docs = parseConcallDocs(html);
  const transcripts = docs.filter((d) => d.kind === 'transcript');
  const seen = new Set(transcripts.map((d) => d.url));
  const filed = transcripts.length ? [] : earningsTranscripts(html).filter((d) => {
    if (seen.has(d.url)) return false;
    seen.add(d.url);
    return true;
  });
  const ppts = docs.filter((d) => d.kind === 'ppt' && !seen.has(d.url));
  // A filing named "transcript" is often only the cover letter. Keep the
  // presentation behind it so the read can fall through when the file has no prose.
  return [...transcripts, ...filed, ...ppts];
}

function parseConcallLinks(html: string): { period: string | null; url: string }[] {
  return selectConcallDocs(html).map(({ period, url }) => ({ period, url }));
}

function announcementFromMarkdown(label: string, url: string): { title: string; url: string; date: string | null } | null {
  const head = label.split(' - ')[0].replace(/\s+\d+\s*h$/i, '').trim();
  const dated = head.match(/^(.*?)(?:\s+)(\d{1,2}\s+[A-Za-z]{3,9}(?:\s+20\d{2})?)$/);
  const title = (dated ? dated[1] : head).trim();
  if (title.length < 8 || /^annual report/i.test(title)) return null;
  const date = dated ? parseLooseDate(dated[2]) : null;
  return { title: clip(title, 180), url, date };
}

function parseAnnouncements(html: string): { title: string; url: string; date: string | null }[] {
  const start = html.indexOf('>Announcements<');
  if (start < 0) {
    const mark = html.search(/#{2,3}\s+Announcements/i);
    if (mark < 0) return [];
    const end = html.slice(mark + 10).search(/\n#{2,3}\s+/);
    const sec = html.slice(mark, end > 0 ? mark + 10 + end : mark + 8000);
    const out: { title: string; url: string; date: string | null }[] = [];
    for (const m of sec.matchAll(/\*\s+\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/g)) {
      const row = announcementFromMarkdown(m[1], m[2]);
      if (!row) continue;
      out.push(row);
      if (out.length >= 6) break;
    }
    return out;
  }
  const end = html.indexOf('annual-reports', start);
  const sec = html.slice(start, end > start ? end : start + 22000);
  const out: { title: string; url: string; date: string | null }[] = [];
  for (const m of sec.matchAll(/<a href="(https?:\/\/[^"]+)"[^>]*>([\s\S]*?)<\/a>/g)) {
    const url = m[1].replace(/&amp;/g, '&');
    const inner = m[2];
    const title = inner.split(/<div|<time|<span/i)[0].replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
    if (title.length < 8) continue;
    const stamp = (inner.match(/datetime="([^"]+)"/) ?? [])[1] ?? '';
    const date = stamp ? stamp.slice(0, 10) : null;
    out.push({ title: clip(title, 180), url, date });
    if (out.length >= 6) break;
  }
  return out;
}

function parseAnnualLink(html: string): { url: string; label: string; year: string | null } | null {
  const sec = section(html, 'class="documents annual-reports', 6000);
  const m = sec.match(/href="([^"]+)"[^>]*>\s*Annual Report\s+(\d{4})/i);
  if (m) return { url: m[1].replace(/&amp;/g, '&'), label: `Annual Report ${m[2]}`, year: m[2] };
  const md = html.match(/\[Annual Report\s+(\d{4})\]\((https?:\/\/[^)\s]+)\)/i);
  if (!md) return null;
  return { url: md[2], label: `Annual Report ${md[1]}`, year: md[1] };
}

function parseRatingLink(html: string, today = new Date()): DocLink | null {
  const sec = section(html, 'class="documents credit-ratings', 9000);
  const md = html.match(/\[(Rating update[^\]]*)\]\((https?:\/\/[^)\s]+)\)/i);
  const m = sec.match(/<a href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/i) ?? (md ? [md[0], md[2], md[1]] as RegExpMatchArray : null);
  if (!m) return null;
  const url = m[1].replace(/&amp;/g, '&');
  const inner = m[2].replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
  const agency = /crisil/i.test(url) ? 'CRISIL' : /icra/i.test(url) ? 'ICRA' : /careratings/i.test(url) ? 'CARE' : /indiaratings/i.test(url) ? 'India Ratings' : 'Rating';
  return { url, label: `${agency} rating`, date: parseLooseDate(inner, today) };
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function move(series: PxBar[], eventDay: string): { prev: number; on: number; later: number; sessions: number } | null {
  const i = series.findIndex((b) => b.day >= eventDay);
  if (i <= 0) return null;
  const last = Math.min(i + 4, series.length - 1);
  if (last < i) return null;
  return { prev: series[i - 1].c, on: series[i].c, later: series[last].c, sessions: last - (i - 1) };
}

/** Close-to-close from the session before the filing through that day and five sessions. */
function priceReaction(stock: PxBar[], market: PxBar[], eventDay: string | null): PriceMove {
  const empty: PriceMove = {
    return1d: null, return5d: null, excess1d: null, excess5d: null, sessions: 0, priceBefore: null, priceAfter: null,
  };
  if (!eventDay) return empty;
  const s = move(stock, eventDay);
  if (!s || s.prev <= 0) return empty;
  const return1d = round2(((s.on / s.prev) - 1) * 100);
  const return5d = round2(((s.later / s.prev) - 1) * 100);
  const m = move(market, eventDay);
  const excess1d = m && m.prev > 0 ? round2(return1d - ((m.on / m.prev) - 1) * 100) : null;
  const excess5d = m && m.prev > 0 ? round2(return5d - ((m.later / m.prev) - 1) * 100) : null;
  return { return1d, return5d, excess1d, excess5d, sessions: s.sessions, priceBefore: round2(s.prev), priceAfter: round2(s.on) };
}

function matchNews(
  prose: string,
  articles: { title: string; source: string; url: string; publishedAt: string }[],
  eventDay: string | null,
  ignore: string[],
): NewsHit[] {
  const skip = new Set(ignore.map((t) => t.toLowerCase()));
  const nameBlob = ignore.join(' ').toLowerCase();
  const tokens = [...new Set(
    prose.toLowerCase().replace(/[^a-z0-9% ]/g, ' ').split(/\s+/).filter((t) => {
      if (t.length < 5 || GENERIC.has(t) || skip.has(t)) return false;
      if (nameBlob.includes(t)) return false;
      return true;
    }),
  )];
  if (!tokens.length) return [];
  const scored = articles.map((a) => {
    const title = a.title.toLowerCase();
    const hit = tokens.filter((t) => title.includes(t));
    const distinctive = hit.filter((t) => t.length >= 6);
    if (distinctive.length < 1 && hit.length < 2) return null;
    const published = Date.parse(a.publishedAt);
    const event = eventDay ? Date.parse(`${eventDay}T00:00:00Z`) : NaN;
    const days = Number.isFinite(published) && Number.isFinite(event) ? Math.abs(published - event) / 86_400_000 : 99;
    const aroundFiling = days <= 12;
    return { a, hit, score: hit.length + (aroundFiling ? 2 : 0) - days / 30, aroundFiling };
  }).filter((x): x is NonNullable<typeof x> => x != null);
  scored.sort((a, b) => b.score - a.score);
  const seen = new Set<string>();
  const out: NewsHit[] = [];
  for (const row of scored) {
    const key = row.a.title.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 80);
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({
      title: row.a.title,
      source: row.a.source,
      url: row.a.url,
      publishedAt: row.a.publishedAt,
      overlap: row.hit.slice(0, 4).join(', '),
      aroundFiling: row.aroundFiling,
    });
    if (out.length >= 4) break;
  }
  return out;
}

// Turns a free-model reply into a concall brief or an industry comparison.
// The network call lives in the stock-page API: a browser POST to the free
// reader is challenged, and this file stays free of that.

interface AiBrief {
  summary: string;
  highlights: string[];
  swot: Swot;
  tone: Tone;
  from: 'transcript' | 'extract';
}

interface CompareSide {
  symbol: string;
  period: string | null;
  summary: string;
  points: string[];
}

interface CompareResult {
  industryIssues: string[];
  companyOnly: string[];
  competitorOnly: string[];
  read: string;
}

const READ_SYSTEM = [
  'You transcribe Indian listed-company earnings calls into a management brief.',
  'Reply with JSON only, no markdown.',
  'Use only facts that appear in the source. Do not invent numbers, names, or plans.',
  'summary: 2 to 4 plain sentences of what management said.',
  'highlights: 3 to 5 short sentences from the call.',
  'swot keys: willDo, willEndure, strengths, weaknesses, opportunities, threats.',
  'Each key is an array of 0 to 3 short lines.',
  'willDo is what they said they will do. willEndure is a pressure they named and how they will handle it.',
  'tone is one of confident, cautious, mixed.',
  'Keep every line under 180 characters.',
].join(' ');

const COMPARE_SYSTEM = [
  'You compare earnings-call notes from one company (its latest quarter and the four quarters before it) against competitors in the same industry.',
  'Reply with JSON only, no markdown.',
  'industryIssues: themes that appear both in the company notes and in at least one competitor.',
  'companyOnly: themes only this company raised.',
  'competitorOnly: themes the competitors raised that this company did not.',
  'read: 2 or 3 sentences on the industry picture and how the latest quarter differs across the period.',
  'Use only the notes provided. Do not invent facts. 2 to 5 short lines per list.',
].join(' ');

/** The first complete JSON object. The free reader sometimes pastes the brief twice. */
function firstJsonObject(raw: string): string | null {
  const start = raw.indexOf('{');
  if (start < 0) return null;
  let depth = 0;
  let inStr = false;
  let esc = false;
  for (let i = start; i < raw.length; i++) {
    const ch = raw[i];
    if (inStr) {
      if (esc) { esc = false; continue; }
      if (ch === '\\') { esc = true; continue; }
      if (ch === '"') inStr = false;
      continue;
    }
    if (ch === '"') { inStr = true; continue; }
    if (ch === '{') depth += 1;
    else if (ch === '}') {
      depth -= 1;
      if (depth === 0) return raw.slice(start, i + 1);
    }
  }
  return null;
}

function parseModelJson(raw: string): unknown {
  const trimmed = raw.trim();
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/);
  const body = firstJsonObject(fenced ? fenced[1] : trimmed);
  if (!body) return null;
  try {
    return JSON.parse(body);
  } catch {
    return null;
  }
}

function lineOf(value: unknown, max: number): string[] {
  if (!Array.isArray(value)) return [];
  const out: string[] = [];
  for (const item of value) {
    if (typeof item !== 'string') continue;
    const t = item.replace(/\s+/g, ' ').trim();
    if (t.length < 8) continue;
    out.push(t.length > 220 ? `${t.slice(0, 217).trim()}…` : t);
    if (out.length >= max) break;
  }
  return out;
}

function blankSwot(): Swot {
  return { willDo: [], willEndure: [], strengths: [], weaknesses: [], opportunities: [], threats: [] };
}

function parseAiBrief(raw: string, from: AiBrief['from']): AiBrief | null {
  const json = parseModelJson(raw);
  if (!json || typeof json !== 'object') return null;
  const row = json as Record<string, unknown>;
  const summary = typeof row.summary === 'string' ? row.summary.replace(/\s+/g, ' ').trim() : '';
  if (summary.length < 40) return null;
  const swotIn = row.swot && typeof row.swot === 'object' ? row.swot as Record<string, unknown> : {};
  const swot = blankSwot();
  (Object.keys(swot) as (keyof Swot)[]).forEach((key) => {
    swot[key] = lineOf(swotIn[key], 3);
  });
  const tone: Tone = row.tone === 'confident' || row.tone === 'cautious' || row.tone === 'mixed' ? row.tone : 'mixed';
  return {
    summary: summary.slice(0, 700),
    highlights: lineOf(row.highlights, 5),
    swot,
    tone,
    from,
  };
}

function parseAiCompare(raw: string): CompareResult | null {
  const json = parseModelJson(raw);
  if (!json || typeof json !== 'object') return null;
  const row = json as Record<string, unknown>;
  const read = typeof row.read === 'string' ? row.read.replace(/\s+/g, ' ').trim() : '';
  const industryIssues = lineOf(row.industryIssues, 5);
  const companyOnly = lineOf(row.companyOnly, 5);
  const competitorOnly = lineOf(row.competitorOnly, 5);
  if (read.length < 20 && !industryIssues.length && !companyOnly.length && !competitorOnly.length) return null;
  return { industryIssues, companyOnly, competitorOnly, read: read.slice(0, 600) };
}

function clipPoint(s: string): string {
  const t = s.replace(/\s+/g, ' ').trim();
  return t.length > 180 ? `${t.slice(0, 177).trim()}…` : t;
}

function comparePrompt(company: CompareSide[], competitors: CompareSide[]): string {
  const block = (side: CompareSide) => {
    const points = side.points.slice(0, 4).map(clipPoint).filter(Boolean);
    return [
      `${side.symbol} ${side.period ?? ''}`.trim(),
      side.summary.replace(/\s+/g, ' ').trim().slice(0, 500),
      points.length ? `Notes: ${points.join(' | ')}` : '',
    ].filter(Boolean).join('\n');
  };
  return [
    `This company (${company[0]?.symbol ?? ''}):`,
    ...company.map(block),
    'Competitors in the same industry:',
    ...competitors.map(block),
  ].join('\n\n');
}

// Global commodity quotes for the dashboard (Yahoo chart meta).
// Brent/WTI, gold/silver, copper/aluminium, and USD/INR.
// India has no clean public tape for these in the NSE relay.

export interface MacroQuote {
  id: string;
  name: string;
  group: 'Crude oil' | 'Bullion' | 'Metals' | 'Currency';
  ticker: string;
  unit: string;
  price: number;
  changePct: number;
}

const YAHOO_HOSTS = [
  'https://query1.finance.yahoo.com',
  'https://query2.finance.yahoo.com',
];

const YAHOO_HEADERS: Record<string, string> = {
  'User-Agent':
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36',
  Accept: 'application/json,text/plain,*/*',
  'Accept-Language': 'en-IN,en;q=0.9',
  Referer: 'https://finance.yahoo.com/',
  Origin: 'https://finance.yahoo.com',
};

const SPECS: { id: string; name: string; group: MacroQuote['group']; ticker: string; unit: string }[] = [
  { id: 'brent', name: 'Brent crude', group: 'Crude oil', ticker: 'BZ=F', unit: 'USD/bbl' },
  { id: 'wti', name: 'WTI crude', group: 'Crude oil', ticker: 'CL=F', unit: 'USD/bbl' },
  { id: 'gold', name: 'Gold', group: 'Bullion', ticker: 'GC=F', unit: 'USD/oz' },
  { id: 'silver', name: 'Silver', group: 'Bullion', ticker: 'SI=F', unit: 'USD/oz' },
  { id: 'copper', name: 'Copper', group: 'Metals', ticker: 'HG=F', unit: 'USD/lb' },
  { id: 'aluminium', name: 'Aluminium', group: 'Metals', ticker: 'ALI=F', unit: 'USD/t' },
  { id: 'usdinr', name: 'USD / INR', group: 'Currency', ticker: 'INR=X', unit: '₹ per $' },
];

type ChartBody = {
  chart?: {
    result?: Array<{ meta?: Record<string, unknown> }>;
  };
};

const num = (meta: Record<string, unknown> | undefined, key: string): number | null => {
  const v = meta?.[key];
  return typeof v === 'number' && isFinite(v) ? v : null;
};

async function yahooChart(ticker: string): Promise<ChartBody | null> {
  const path =
    `/v8/finance/chart/${encodeURIComponent(ticker)}` +
    '?range=5d&interval=1d&includePrePost=false';
  for (const host of YAHOO_HOSTS) {
    try {
      const res = await fetch(`${host}${path}`, {
        headers: YAHOO_HEADERS,
        signal: AbortSignal.timeout(8000),
      });
      if (!res.ok) continue;
      return (await res.json()) as ChartBody;
    } catch {
      continue;
    }
  }
  return null;
}

async function one(spec: (typeof SPECS)[number]): Promise<MacroQuote | null> {
  const body = await yahooChart(spec.ticker);
  const meta = body?.chart?.result?.[0]?.meta;
  const price = num(meta, 'regularMarketPrice');
  const prev =
    num(meta, 'chartPreviousClose') ??
    num(meta, 'previousClose') ??
    num(meta, 'regularMarketPreviousClose');
  if (price == null || prev == null || prev <= 0) return null;
  return {
    id: spec.id,
    name: spec.name,
    group: spec.group,
    ticker: spec.ticker,
    unit: spec.unit,
    price,
    changePct: ((price - prev) / prev) * 100,
  };
}

let cache: { at: number; quotes: MacroQuote[] } | null = null;
const TTL_MS = 60_000;

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json',
      'Cache-Control': 'public, max-age=60',
    },
  });
}

// ---- per-symbol analysis (the full analysis.json is now 13+ MB) ------------
// The build (and the Lightsail deploy) writes one small file per symbol under
// /analysis/<SYMBOL>.json (fresh data is at /data/analysis). Serve that
// directly. A missing symbol falls through to the on-demand /api/funda relay
// instead of downloading/parsing the whole book.
function analysisJson(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json',
      'Cache-Control': 'public, max-age=300, stale-while-revalidate=600',
    },
  });
}

async function analysisResponse(request: Request, rawSymbol: string): Promise<Response> {
  const symbol = rawSymbol.trim().toUpperCase();
  if (!/^[A-Z0-9][A-Z0-9&-]{0,19}$/.test(symbol)) {
    return analysisJson({ error: 'missing or invalid symbol' }, 400);
  }
  let origin = '';
  try {
    origin = new URL(request.url).origin;
  } catch {
    origin = '';
  }
  const file = `${encodeURIComponent(symbol)}.json`;
  const direct = origin ? [`${origin}/analysis/${file}`, `${origin}/data/analysis/${file}`] : [];
  for (const url of direct) {
    try {
      const res = await fetch(url, {
        headers: { Accept: 'application/json' },
        signal: AbortSignal.timeout(4_000),
      });
      if (!res.ok) continue;
      const ct = res.headers.get('content-type') ?? '';
      if (ct.includes('text/html')) continue;
      const data = (await res.json()) as { generatedAt?: string; stock?: unknown; sparkline?: unknown };
      if (data?.stock && typeof data.stock === 'object') {
        return analysisJson({
          generatedAt: data.generatedAt ?? null,
          stock: data.stock,
          sparkline: data.sparkline ?? null,
        });
      }
    } catch {
      // try the next path
    }
  }
  return analysisJson({ error: 'analysis not available', symbol }, 404);
}

async function getMacro(request?: Request): Promise<Response> {
  // Dependency lookup shares this function. A separate /api/deps file is a 13th
  // serverless function, and the Hobby plan rejects the deployment at 12.
  // /api/macro with no query is still the commodity tape. /api/macro?deps=SYMBOL
  // and the /api/deps rewrite (which keeps ?symbol=) return one dependency map.
  if (request) {
    const q = new URL(request.url).searchParams;
    // Peer comparison shares this function too. /api/macro?peers=SYMBOL and
    // /api/macro?suggest= read the company page. A bare ?symbol= is still deps.
    if (q.has('analysis')) return analysisResponse(request, q.get('analysis') ?? '');
    if (q.has('concall')) return concallResponse(request);
    if (q.has('profile')) return finologyResponse(request);
    if (q.has('ownership')) return ownershipResponse(request);
    if (q.has('mf')) return mutualFundHoldingsResponse(request);
    if (q.has('nav')) return navResponse(request);
    if (q.has('ratios')) return ratiosResponse(request);
    if (q.has('perplexity')) return perplexityResponse(request);
    if (q.has('ogImage')) return ogImageResponse(request);
    if (q.has('documents')) return documentsResponse(request);
    if (q.has('ratings')) return ratingsResponse(request);
    if (q.has('global')) return globalResponse(request);
    if (q.has('peers') || q.has('suggest')) return peersResponse(request);
    const raw = (q.get('deps') ?? q.get('symbol') ?? '').trim().toUpperCase();
    if (raw) return depsResponse(request, raw);
  }
  const now = Date.now();
  if (cache && now - cache.at < TTL_MS) {
    return json({ quotes: cache.quotes, source: 'cache', asOf: cache.at });
  }
  const quotes = (await Promise.all(SPECS.map(one))).filter((q): q is MacroQuote => q != null);
  if (!quotes.length) return json({ error: 'commodity quotes unavailable', quotes: [] }, 502);
  cache = { at: now, quotes };
  return json({ quotes, source: 'yahoo', asOf: now });
}

export async function GET(request?: Request): Promise<Response> {
  try {
    return await getMacro(request);
  } catch (err) {
    const message = err instanceof Error ? `${err.name}: ${err.message}` : 'macro failed';
    return new Response(JSON.stringify({ error: message }), {
      status: 500,
      headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
    });
  }
}

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0 Safari/537.36';
const SYM_RE = /^[A-Z][A-Z0-9&-]{0,19}$/;

interface Row {
  name: string;
  symbol: string | null;
  side: 'supplier' | 'customer';
  evidence: string;
  source: string;
  basis: 'disclosed-report';
  amount: number | null;
  share: number | null;
  mentions?: number;
}

interface DepCoverageLike {
  pageFound: boolean;
  annualReportsRead: number;
  annualReportsAvailable: number;
  annualYears: number[];
  quartersRead: number;
  quartersAvailable: number;
  quartersFrom: string | null;
  quartersTo: string | null;
  ratingsRead: number;
  docsRead: number;
  docsFailed: number;
  complete: boolean;
  readAt: string | null;
}

interface Entry {
  suppliers: Row[];
  customers: Row[];
  sources: { label: string; url: string }[];
  checkedAt: string;
  note: string | null;
  engineVersion: number;
  about: { text: string; highlights: string[] } | null;
  costSplit: { label: string; pct: number }[] | null;
  revenueGeo: null;
  factors: { label: string; evidence: string; source: string }[];
  coverage?: DepCoverageLike | null;
  readDocHashes?: string[];
  watchCheckedAt?: string | null;
}

interface Co {
  symbol: string;
  name: string;
  phrase: string;
}

function jsonHeaders(): Record<string, string> {
  return {
    'Content-Type': 'application/json',
    'Cache-Control': 'no-store, max-age=0',
    'Access-Control-Allow-Origin': '*',
  };
}

function requestText(url: string, timeoutMs: number, headers: Record<string, string>): Promise<{ ok: boolean; status: number; text: string }> {
  return fetch(url, { headers, signal: AbortSignal.timeout(timeoutMs) }).then(async (res) => ({
    ok: res.ok,
    status: res.status,
    text: await res.text(),
  }));
}

const HTML_HEADERS = { 'User-Agent': UA, Accept: 'text/html,application/xhtml+xml' };

/** Screener page with BSE/numeric-slug fallback through its public search API. */
async function fetchScreenerPage(symbol: string): Promise<{ ok: boolean; status: number; text: string; url: string }> {
  const directUrl = `https://www.screener.in/company/${encodeURIComponent(symbol)}/`;
  const direct = await requestText(directUrl, 12000, HTML_HEADERS);
  if (direct.ok || direct.status !== 404) return { ...direct, url: directUrl };
  try {
    const search = await requestText(
      `https://www.screener.in/api/company/search/?q=${encodeURIComponent(symbol)}`,
      8000,
      { 'User-Agent': UA, Accept: 'application/json' },
    );
    if (!search.ok) return { ...direct, url: directUrl };
    const hits = JSON.parse(search.text) as { url?: string }[];
    const path = Array.isArray(hits) ? hits.find((h) => typeof h.url === 'string' && h.url.startsWith('/company/'))?.url : undefined;
    if (!path) return { ...direct, url: directUrl };
    const url = `https://www.screener.in${path}`;
    const page = await requestText(url, 12000, HTML_HEADERS);
    return { ...page, url };
  } catch {
    return { ...direct, url: directUrl };
  }
}

function cleanHtml(t: string): string {
  return t
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;|&#160;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/\s+/g, ' ')
    .trim();
}

function titleCase(s: string): string {
  return s.replace(/[A-Za-z][A-Za-z]*/g, (w, offset: number) => {
    if (offset > 0 && /^(and|or|of|the|its|in)$/i.test(w)) return w.toLowerCase();
    return w.charAt(0).toUpperCase() + w.slice(1).toLowerCase();
  });
}

// The company description plus the Key Points beside it. The Dependencies
// panel used to receive one paragraph cut at 600 characters, which read as a
// broken About; this takes every paragraph in the about block (clipped only
// for sanity) and the key-point lines next to it.
function mineAbout(html: string): { text: string; highlights: string[] } | null {
  const ci = html.indexOf('company-profile');
  if (ci < 0) return null;
  const sec = html.slice(ci, ci + 120000);
  const strip = (s: string): string => s
    .replace(/<[^>]+>/g, ' ')
    .replace(/&#x([0-9a-f]+);/gi, (_m, h: string) => String.fromCharCode(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_m, d: string) => String.fromCharCode(Number(d)))
    .replace(/&amp;/g, '&')
    .replace(/&nbsp;/g, ' ')
    .replace(/\[\d+\]/g, '')
    .replace(/\s+/g, ' ')
    .trim();

  const about = divInner(sec, 'about');
  const paras: string[] = [];
  if (about) {
    for (const m of about.matchAll(/<p[^>]*>([\s\S]{20,4000}?)<\/p>/gi)) {
      const t = strip(m[1]);
      if (t.length >= 60) paras.push(t);
    }
    // A page that renders the description without paragraph tags.
    if (!paras.length) {
      const t = strip(about);
      if (t.length >= 80) paras.push(t);
    }
  }
  const text = clip(paras.join(' '), 2400);
  if (text.length < 80) return null;

  const points = divInner(sec, 'commentary');
  const highlights: string[] = [];
  const seen = new Set<string>();
  if (points) {
    for (const m of points.matchAll(/<p[^>]*>([\s\S]{20,4000}?)<\/p>/gi)) {
      const chunks = m[1].split(/<br\s*\/?>/i);
      let kept = 0;
      for (const chunk of chunks) {
        const t = strip(chunk).replace(/^[–—-]\s*/, '').trim();
        // A label-only chunk ("Revenue Breakup (Q2 FY27):") says nothing on
        // its own, and list rows too short to stand alone are skipped too.
        if (t.length < 30 || t.length > 400 || /:$/.test(t)) continue;
        const key = t.toLowerCase();
        if (seen.has(key)) continue;
        seen.add(key);
        highlights.push(clip(t, 300));
        kept += 1;
        if (highlights.length >= 4 || kept >= 2) break;
      }
      if (highlights.length >= 4) break;
    }
  }
  return { text, highlights };
}

const SCHED_LABELS: [RegExp, string][] = [
  [/material cost/i, 'Raw materials'],
  [/manufacturing cost/i, 'Manufacturing'],
  [/employee cost/i, 'Employee costs'],
  [/other cost/i, 'Other costs'],
];

async function fetchCostSchedule(companyId: string): Promise<{ label: string; pct: number }[] | null> {
  for (const scope of ['&consolidated=', '']) {
    try {
      const res = await requestText(
        `https://www.screener.in/api/company/${companyId}/schedules/?parent=Expenses&section=profit-loss${scope}`,
        8000,
        { 'User-Agent': UA, Accept: '*/*', 'X-Requested-With': 'XMLHttpRequest' },
      );
      if (!res.ok) continue;
      const j = JSON.parse(res.text) as Record<string, Record<string, string>>;
      const years = Object.values(j).flatMap((v) => Object.keys(v ?? {})).filter((k) => /^Mar (19|20)\d\d$/.test(k)).sort();
      if (!years.length) continue;
      const latest = years[years.length - 1];
      const out: { label: string; pct: number }[] = [];
      for (const [rawLabel, vals] of Object.entries(j)) {
        const v = Number(String(vals?.[latest] ?? '').replace(/%/g, '').trim());
        if (!isFinite(v) || v < 0.5 || v > 100) continue;
        const mapped = SCHED_LABELS.find(([re]) => re.test(rawLabel));
        out.push({ label: mapped ? mapped[1] : rawLabel.replace(/\s*%\s*$/, '').trim().slice(0, 40), pct: Math.round(v * 10) / 10 });
        if (out.length >= 8) break;
      }
      if (out.length >= 2) return out;
    } catch { /* next scope */ }
  }
  return null;
}

const DEEP_PROSE_RE = /\b(?:initiatives?|efficiency|productivity|prioritiz\w*|modernization|rationalization|transformation|requirements?|contractors?|benefits?|stewardship|environmental?|environment|stakeholders?|compliance|governance|sustainability|operations?|operational|augmented|focused|deliver(?:ing|ed)?|providing|supporting|expected|abide|grievances?|resolutions?|surveys?|feedback|spending|takeouts?|consolidation|discipline|declarations?|aspects?|manual|protection)\b/i;
const DEEP_GOV_RE = /\b(?:directorship|committee membership|chairmanship|board of directors|audit committee|nomination|remuneration committee|ministry of|government of|representatives? from|corporate social responsibility|\bcsr\b|secretarial standards?|code of conduct|supplier code|human rights|esg standards?|environmental product declaration|\besic\b|provident fund|employee state insurance|gratuity|statutory dues)\b/i;
const DEEP_BLOCK_RE = /^(?:public sector undertakings?|central government(?: departments?)?|state governments?|original equipment manufacturers?(?:\s*\(oems?\))?|supplier code of conduct|nil(?:\s+c\.?\s*impact)?|i would say|india private)$/i;

function plausibleDeepName(raw: string): boolean {
  const name = raw.replace(/\s+/g, ' ').trim();
  if (name.length < 3 || name.length > 90) return false;
  if (DEEP_PROSE_RE.test(name) || DEEP_GOV_RE.test(name) || DEEP_BLOCK_RE.test(name)) return false;
  if (/[?!:;]/.test(name)) return false;
  if (/\d/.test(name) && !/\b(3m|63)\b/i.test(name)) return false;
  const words = name.split(/\s+/).filter(Boolean);
  if (words.length > 8) return false;
  const suffix = /\b(?:limited|ltd|private|pvt|plc|inc|corp|corporation|llc)\b\.?/i.test(name);
  if (!suffix) {
    if (words.length > 5) return false;
    for (const w of words) {
      if (/^(?:and|of|the|for|&|\(|\)|-)$/i.test(w)) continue;
      if (!/^[A-Z0-9]/.test(w)) return false;
    }
  } else if (!/^[A-Z]/.test(name) || words.length < 2) {
    return false;
  }
  return true;
}

function mineInputs(text: string, source: string): Row[] {
  const rows: Row[] = [];
  const seen = new Set<string>();
  // PDF lists break lines mid-phrase ("acts\nof god"); flatten first so
  // phrase filters and dedupe keys see ordinary spaces.
  const flat = text.replace(/\s+/g, ' ');
  const re = /raw materials?\s+(?:such as|like|including)\s+([^.]{5,240})/gi;
  const riskList = /\b(?:risk|uncertain|adverse|may (?:affect|impact)|could (?:affect|impact)|laws?|regulations?|acts of|terrorism|pandemics?|tax and accounting|pricing environment|rates or prices|foreign laws|foreign exchange|currency|exchange rate|interest rates?|geopolitical|supply chain disruptions?|changes in)\b/i;
  let m: RegExpExecArray | null;
  while ((m = re.exec(flat)) && rows.length < 20) {
    const before = flat.slice(Math.max(0, m.index - 140), m.index);
    if (riskList.test(before) || riskList.test(m[1])) continue;
    const evidence = m[0].slice(0, 240);
    for (const raw of m[1].split(/\s*,\s*|\s+and\s+/)) {
      let p = raw.replace(/\b(?:amongst|among)\s+others\b/gi, '').replace(/[.;]+$/g, '').replace(/\s+etc\.?$/i, '').trim();
      p = p.split(/\b(?:which|that)\b/i)[0].replace(/^(?:and|or)\s+/i, '').trim();
      if (p.length < 3 || p.length > 40) continue;
      if (p.split(/\s+/).length > 4) continue;
      if (/^(others|etc|other|including)$/i.test(p)) continue;
      if (/\b(declined|increased|decreased|dropped|surges?|prices? (?:of|declined|increased|rose|fell)|acts of|terrorism|pandemics?|tax and accounting|pricing environment|rates or prices|foreign laws|changes in|laws?|regulations?|foreign exchange|currency|interest rates?|geopolitical)\b/i.test(p)) continue;
      if (DEEP_PROSE_RE.test(p)) continue;
      if (/\b(?:cost|labour|labor|efficient|efficiency|operations?|benefits?|customers?|suppliers?|vendors?|products?|services?|standards?|policies|conditions?|demand|supply|markets?)\b/i.test(p)) continue;
      if (!/[a-z]/i.test(p)) continue;
      const name = titleCase(p);
      const k = name.toLowerCase();
      if (seen.has(k)) continue;
      seen.add(k);
      rows.push({
        name, symbol: null, side: 'supplier', evidence, source,
        basis: 'disclosed-report', amount: null, share: null,
      });
    }
  }
  return rows;
}

const DROP = new Set('limited ltd private pvt company co the and of india indian group'.split(' '));

function phraseOf(name: string): string {
  return name.toLowerCase().replace(/&/g, ' and ').replace(/[^a-z0-9 ]/g, ' ').split(/\s+/).filter((w) => w && !DROP.has(w)).join(' ');
}

let companies: Co[] | null = null;

async function loadCompanies(origin: string): Promise<Co[]> {
  if (companies) return companies;
  try {
    const res = await fetch(new URL('/universe.json', origin).href, { signal: AbortSignal.timeout(8000) });
    if (!res.ok) {
      companies = [];
      return companies;
    }
    const raw = await res.json() as { stocks?: { symbol: string; name: string; mktCap?: number | null }[] };
    const ranked = (raw.stocks ?? [])
      .filter((s) => s.symbol && s.name && (s.mktCap ?? 0) > 0)
      .sort((a, b) => (b.mktCap ?? 0) - (a.mktCap ?? 0))
      .slice(0, 800);
    companies = ranked
      .map((s) => ({ symbol: s.symbol, name: s.name, phrase: phraseOf(s.name) }))
      .filter((s) => s.phrase.length >= 8 && s.phrase.includes(' '));
    return companies;
  } catch {
    companies = [];
    return companies;
  }
}

function pushRow(rows: Row[], seen: Set<string>, row: Row): void {
  const k = `${row.side}|${(row.symbol ?? row.name).toLowerCase()}`;
  if (seen.has(k)) return;
  seen.add(k);
  rows.push(row);
}

function mineCounterparties(text: string, source: string, selfSym: string, selfPhrase: string, listed: Co[]): Row[] {
  const rows: Row[] = [];
  const seen = new Set<string>();
  const cos = listed.filter((c) => c.symbol !== selfSym && c.phrase !== selfPhrase);
  const flat = text.replace(/\s+/g, ' ');
  const listRe = /(?:major\s+)?(?:customers?|clients?|buyers?|offtakers?|suppliers?|vendors?)\s+(?:include|includes|comprise|comprises|such as|:)\s+(.{8,240}?)(?:\.|$)/gi;
  let m: RegExpExecArray | null;
  while ((m = listRe.exec(flat))) {
    const chunk = m[1];
    if (DEEP_PROSE_RE.test(chunk) || DEEP_GOV_RE.test(chunk)) continue;
    if (/^[^.?!]{0,80}\b(?:are|is|will|would|can|could|should|may|might|must|have|has|had|deliver|delivering|provide|providing|support|supporting|enable|maintain|achieve|expand|launch|offer|reduce|increase|improve|manage|monitor|leverage|focus)\b/i.test(chunk)) continue;
    const side: 'supplier' | 'customer' = /supplier|vendor/.test(m[0].toLowerCase()) ? 'supplier' : 'customer';
    const evidence = m[0].slice(0, 240);
    for (const co of cos) {
      const re = new RegExp(`\\b${co.phrase.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i');
      if (!re.test(chunk)) continue;
      pushRow(rows, seen, {
        name: co.name, symbol: co.symbol, side, evidence, source,
        basis: 'disclosed-report', amount: null, share: null,
      });
    }
    for (const em of chunk.matchAll(/([A-Z][A-Za-z0-9&.'\- ]{2,50}?(?:Limited|Ltd|Private Limited|Private))/g)) {
      const name = em[1].replace(/\s+/g, ' ').trim();
      if (selfPhrase && phraseOf(name) === selfPhrase) continue;
      if (!plausibleDeepName(name)) continue;
      pushRow(rows, seen, {
        name, symbol: null, side, evidence, source,
        basis: 'disclosed-report', amount: null, share: null,
      });
    }
  }
  return rows;
}

const FACTOR_MAP: [RegExp, string][] = [
  [/crude|petroleum product|palm oil/i, 'Crude & edible-oil prices'],
  [/steel|iron ore|metal prices|aluminium|aluminum/i, 'Steel & metal prices'],
  [/forex|\bdollar\b|currency|exchange rate|\brupee\b/i, 'USD-INR / forex'],
  [/interest rate|borrowing cost|\brepo\b/i, 'Interest rates'],
  [/monsoon|rainfall/i, 'Monsoon'],
  [/tariff|customs duty|anti-dumping/i, 'Trade tariffs'],
  [/regulat|subsidy|government policy/i, 'Regulation & policy'],
  [/competit|market share|pricing pressure/i, 'Competition'],
  [/\bdemand\b|cyclical|slowdown|downturn/i, 'Demand cyclicality'],
  [/raw material|input cost|commodity/i, 'Input costs'],
];
const RISK = /offset by|constrained by|exposed to|exposure to|sensitive to|susceptible|volatile|volatility|headwind|cyclical|slowdown|adverse|pressure|uncertain/i;

function mineFactors(text: string, source: string): { label: string; evidence: string; source: string }[] {
  const out: { label: string; evidence: string; source: string }[] = [];
  const seen = new Set<string>();
  const parts = text.split(/(?<=[.!?;])\s+(?=[A-Z0-9("])/g);
  for (const sent of parts) {
    if (sent.length < 40 || sent.length > 500) continue;
    const mk = RISK.exec(sent);
    if (!mk || mk.index == null) continue;
    for (const [re, label] of FACTOR_MAP) {
      const fm = re.exec(sent);
      if (!fm || fm.index == null || Math.abs(fm.index - mk.index) > 200) continue;
      if (seen.has(label)) break;
      seen.add(label);
      const at = Math.max(0, Math.min(fm.index, mk.index) - 40);
      out.push({ label, evidence: sent.slice(at, at + 220).trim(), source });
      break;
    }
    if (out.length >= 6) break;
  }
  return out;
}

async function buildEntry(symbol: string, origin: string): Promise<Entry> {
  const page = await fetchScreenerPage(symbol);
  if (!page.ok) throw new Error(`Screener returned ${page.status}`);
  const html = page.text;
  const about = mineAbout(html);
  const selfName = (html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i) ?? [])[1]?.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim() ?? symbol;
  const selfPhrase = phraseOf(selfName);
  const companyId = (html.match(/data-company-id="(\d+)"/) ?? [])[1] ?? null;
  const sources: { label: string; url: string }[] = [
    { label: 'Company filings page', url: page.url },
  ];
  const ratingUrl = [...html.matchAll(/href="(https:\/\/(?:www\.crisil\.com|www\.icra\.in|www\.careratings\.com|www\.indiaratings\.co\.in)[^"]+)"/g)]
    .map((m) => m[1].replace(/ /g, '%20'))
    .filter((url) => /\.(pdf|html)/i.test(url) || /RatingDocs/i.test(url))[0] ?? null;

  const [costSplit, rating] = await Promise.all([
    companyId ? fetchCostSchedule(companyId) : Promise.resolve(null),
    ratingUrl
      ? requestText(ratingUrl, 8000, HTML_HEADERS).catch(() => null)
      : Promise.resolve(null),
  ]);

  let text = '';
  let ratingLabel = 'Rating rationale';
  if (rating && rating.ok && ratingUrl) {
    text = cleanHtml(rating.text);
    const agency = ratingUrl.includes('crisil') ? 'CRISIL' : ratingUrl.includes('icra') ? 'ICRA' : ratingUrl.includes('careratings') ? 'CARE' : 'India Ratings';
    ratingLabel = `${agency} rationale`;
    sources.push({ label: ratingLabel, url: ratingUrl });
  }

  const listed = await loadCompanies(origin);
  const suppliers = [...mineInputs(text, ratingLabel)];
  const customers: Row[] = [];
  const named = mineCounterparties(text, ratingLabel, symbol, selfPhrase, listed);
  for (const row of named) (row.side === 'supplier' ? suppliers : customers).push(row);

  const note = customers.length === 0 && /no single customer|diversified customer base/i.test(text)
    ? 'No single customer contributes a material share of revenue — the book is diversified.'
    : null;

  return {
    suppliers,
    customers,
    sources,
    checkedAt: new Date().toISOString(),
    note,
    engineVersion: 6,
    about,
    costSplit,
    revenueGeo: null,
    factors: mineFactors(text, ratingLabel),
  };
}

// ---- Deep on-demand read (?deps=SYMBOL&deep=1) ---------------------------------
// The batch engine mines up to 8 quarterly results + 3 annual reports per
// name; this endpoint does the same read live, inside the serverless time
// budget. Docs are worked newest-first with 3 parallel readers until the
// budget runs out; whatever finished is returned with coverage + doc
// hashes, and the client re-calls with ?have=<hashes> to continue where
// the last round stopped. Hashes are the batch engine's (sha256, 16 hex),
// so a batch-read entry's hashes can seed `have` directly.

interface DeepTarget {
  kind: 'annual-report' | 'quarter-transcript' | 'quarter-ppt' | 'rating';
  label: string;
  url: string;
  period?: string | null;
  year?: number | null;
}

async function deepDocHash(url: string): Promise<string> {
  try {
    const subtle = (globalThis as { crypto?: Crypto }).crypto?.subtle;
    if (subtle) {
      const buf = await subtle.digest('SHA-256', new TextEncoder().encode(url));
      return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('').slice(0, 16);
    }
  } catch { /* fall through */ }
  let h = 0x811c9dc5;
  for (let i = 0; i < url.length; i++) { h ^= url.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
  return h.toString(16).padStart(8, '0') + url.length.toString(16).padStart(8, '0');
}

function parseAnnualReportsPlural(html: string): { url: string; label: string; year: number }[] {
  const idx = html.indexOf('documents annual-reports');
  const sec = idx >= 0 ? html.slice(idx, idx + 14000) : html.slice(0, 4000);
  const byYear = new Map<number, { url: string; label: string; year: number }>();
  for (const m of sec.matchAll(/href="([^"]+\.pdf[^"]*)"[^>]*>\s*Annual Report\s+(\d{4})/gi)) {
    const year = Number(m[2]);
    if (!byYear.has(year)) byYear.set(year, { url: m[1].replace(/&amp;/g, '&'), label: `Annual Report ${year}`, year });
  }
  return [...byYear.values()].sort((a, b) => b.year - a.year);
}

function planDeepTargets(html: string): { targets: DeepTarget[]; annualReportsAvailable: number; quartersAvailable: number } {
  const ars = parseAnnualReportsPlural(html).slice(0, 3).map((a): DeepTarget => ({
    kind: 'annual-report', label: a.label, url: a.url, year: a.year,
  }));
  const rows = parseConcallDocs(html);
  const primaries: DeepTarget[] = [];
  const companions: DeepTarget[] = [];
  const seen = new Set<string>();
  rows.slice(0, 8).forEach((row, i) => {
    const period = row.period ?? undefined;
    if (row.kind === 'transcript') {
      if (!seen.has(row.url)) { seen.add(row.url); primaries.push({ kind: 'quarter-transcript', label: period ? `Concall transcript ${period}` : 'Concall transcript', url: row.url, period: row.period }); }
      if (i < 2 && row.pptUrl && !seen.has(row.pptUrl)) {
        seen.add(row.pptUrl);
        companions.push({ kind: 'quarter-ppt', label: period ? `Investor presentation ${period}` : 'Investor presentation', url: row.pptUrl, period: row.period });
      }
    } else if (!seen.has(row.url)) {
      seen.add(row.url);
      primaries.push({ kind: 'quarter-ppt', label: period ? `Investor presentation ${period}` : 'Investor presentation', url: row.url, period: row.period });
    }
  });
  const ratings: DeepTarget[] = [];
  const ratingLabels = new Set<string>();
  for (const mm of html.matchAll(/href="(https:\/\/(?:www\.crisil\.com|www\.icra\.in|www\.careratings\.com|www\.indiaratings\.co\.in)[^"]+?)(?:"|>)/g)) {
    const url = mm[1].replace(/ /g, '%20');
    if (!(/\.(pdf|html)/i.test(url) || /RatingDocs/i.test(url))) continue;
    const agency = url.includes('crisil') ? 'CRISIL' : url.includes('icra') ? 'ICRA' : url.includes('careratings') ? 'CARE' : 'India Ratings';
    const label = `${agency} rationale`;
    if (ratingLabels.has(label)) continue;
    ratingLabels.add(label);
    ratings.push({ kind: 'rating', label, url });
    if (ratings.length >= 2) break;
  }
  // Newest-first interleave: value-densest docs land inside the budget.
  const ordered: DeepTarget[] = [];
  const seenAllTargets = new Set<string>();
  const push = (t?: DeepTarget) => { if (t && !seenAllTargets.has(t.url)) { seenAllTargets.add(t.url); ordered.push(t); } };
  push(ars[0]); push(primaries[0]); push(ratings[0]);
  push(ars[1]); push(primaries[1]); push(primaries[2]);
  push(ars[2]);
  for (const q of primaries.slice(3)) push(q);
  for (const c of companions) push(c);
  push(ratings[1]);
  return { targets: ordered, annualReportsAvailable: Math.min(3, parseAnnualReportsPlural(html).length), quartersAvailable: Math.min(8, rows.length) };
}

async function fetchDeepPdfText(url: string, timeoutMs: number): Promise<string | null> {
  try {
    const res = await fetch(url, { headers: { 'User-Agent': UA, Accept: '*/*' }, signal: AbortSignal.timeout(timeoutMs) });
    if (!res.ok) return null;
    const buf = Buffer.from(await res.arrayBuffer());
    if (buf.length > 25 * 1024 * 1024 || buf.length < 10) return null;
    if (buf.subarray(0, 4).toString() !== '%PDF') return null;
    const mod = await import('pdf-parse/lib/pdf-parse.js');
    const pdfParse = ((mod as { default?: unknown }).default ?? mod) as (b: Buffer) => Promise<{ text?: string }>;
    const parsed = await pdfParse(buf);
    const text = (parsed.text ?? '').replace(/ﬁ/g, 'fi').replace(/ﬂ/g, 'fl').replace(/[ \t]+/g, ' ').trim();
    return text.length > 200 ? text : null;
  } catch { return null; }
}

async function fetchDeepDocText(t: DeepTarget, timeoutMs: number): Promise<string | null> {
  if (t.kind === 'rating') {
    const txt = await ratingText(t.url).catch(() => '');
    return txt ? txt.replace(/\s+/g, ' ').trim() : null;
  }
  return fetchDeepPdfText(t.url, timeoutMs);
}

const phraseReCache = new Map<string, RegExp>();
function listedPhraseRe(phrase: string): RegExp {
  let re = phraseReCache.get(phrase);
  if (!re) {
    re = new RegExp(`\\b${phrase.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i');
    phraseReCache.set(phrase, re);
  }
  return re;
}

const DEEP_REL = /customers?\s+(?:include|comprise)|clients?\s+(?:include|comprise)|supplies to|supplied to|supplying to|supply to|sold to|sells? to|caters? to|sourced from|procured from|purchased from|purchases from|buying from|major (?:customers?|clients?|suppliers?|vendors?)/i;
const DEEP_BOILER = /does not create|rating committee|analytical approach|thank you|good morning|good afternoon|question-and-answer|disclaimer|ladies and gentlemen|conference call|offer to sell|not an offer/i;

function mineSentencesDeep(text: string, source: string, selfSym: string, selfPhrase: string, listed: Co[]): Row[] {
  const rows: Row[] = [];
  const seen = new Set<string>();
  const cos = listed.filter((c) => c.symbol !== selfSym && c.phrase !== selfPhrase);
  if (!cos.length) return rows;
  const flat = text.replace(/\s+/g, ' ');
  for (const sent of flat.split(/(?<=[.!?;])\s+(?=[A-Z0-9("])/g)) {
    if (sent.length < 60 || sent.length > 900 || DEEP_BOILER.test(sent)) continue;
    if (DEEP_GOV_RE.test(sent)) continue;
    if (!DEEP_REL.test(sent)) continue;
    const l = sent.toLowerCase();
    const fromSup = /(sourced from|procured from|purchased from|purchases from)/.test(l);
    const toCust = /(supplies to|supplied to|supplying to|sold to|sells to|customers? include|clients? include|caters? to)/.test(l);
    let side: 'supplier' | 'customer' | null = null;
    if (fromSup && !toCust) side = 'supplier';
    else if (toCust && !fromSup) side = 'customer';
    else if (/supplier|vendor/.test(l) && !/customer|client/.test(l)) side = 'supplier';
    else if (/customer|client|offtake/.test(l)) side = 'customer';
    else if (/raw material/.test(l)) side = 'supplier';
    if (!side) continue;
    // Table fragments ("…Limited 1 7 Titan Company Limited 1 - …") carry
    // bare column numbers between names; require a verb near the name.
    const sm = sent.match(/(\d{1,2}(?:\.\d+)?)\s*%/);
    const shareRaw = sm ? Number(sm[1]) : null;
    const share = shareRaw != null && shareRaw > 0 && shareRaw <= 100 ? shareRaw : null;
    for (const co of cos) {
      const re = listedPhraseRe(co.phrase);
      const m = re.exec(sent);
      if (!m) continue;
      const near = l.slice(Math.max(0, m.index - 70), m.index + 80);
      if ((/\blimited\s+\d+\s+\d+\b/.test(near) || /-{3,}/.test(near)) && !/(supplies to|sold to|sourced from|purchased from|customers? include|clients? include)/.test(near)) continue;
      pushRow(rows, seen, {
        name: co.name, symbol: co.symbol, side, evidence: sent.slice(0, 240), source,
        basis: 'disclosed-report', amount: null, share,
      });
    }
    if (rows.length >= 40) break;
  }
  return rows;
}

function cleanDeepAmount(tok: string): number | null {
  const t = tok.replace(/[()]/g, '').trim();
  if (!/^\d/.test(t)) return null;
  const digits = t.replace(/,/g, '');
  if (!t.includes(',') && /^\d+$/.test(t) && t.length > 11) return null;
  if (digits.replace(/\D/g, '').length > 13) return null;
  if (/^\d{1,3}(,\d{3})*(\.\d+)?$/.test(t) || /^\d{1,2}(,\d{2})*(,\d{3})(\.\d+)?$/.test(t) || /^\d+(\.\d+)?$/.test(t)) {
    const v = Number(digits);
    return v >= 1 && v <= 5_000_000 ? v : null;
  }
  return null;
}

/** Listed-only related-party miner for annual reports (deep mode). */
function mineRptDeep(text: string, source: string, selfSym: string, selfPhrase: string, listed: Co[]): Row[] {
  const rows: Row[] = [];
  const seen = new Set<string>();
  const byPhrase = new Map<string, Co>();
  for (const c of listed) {
    if (c.symbol !== selfSym && c.phrase !== selfPhrase && c.phrase.length >= 8 && !byPhrase.has(c.phrase)) byPhrase.set(c.phrase, c);
  }
  if (!byPhrase.size) return rows;
  let side: 'supplier' | 'customer' | null = null;
  const lines = text.split(/\n+/).map((l) => l.replace(/\s+/g, ' ').trim()).filter((l) => l.length > 0);
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (line.length > 220) continue;
    if (/(interest|dividend|remuneration|royalt|guarantee)/i.test(line) && !/purchase|sale/i.test(line)) { side = null; continue; }
    if (/^(purchase|purchases|sale|sales|services received|services rendered|rendering of services)\b/i.test(line)) {
      side = /purchase|services received/i.test(line) ? 'supplier' : 'customer';
      continue;
    }
    if (!side) continue;
    if (/-{4,}/.test(line)) continue;
    const window = `${line} ${lines[i + 1] ?? ''} ${lines[i + 2] ?? ''}`;
    for (const em of line.matchAll(/([A-Z][A-Za-z0-9&.'()\-]{2,60}?(?:Limited|Ltd|Private Limited|Private))\b/g)) {
      const co = byPhrase.get(phraseOf(em[1]));
      if (!co) continue;
      const after = window.slice(em.index + em[0].length, em.index + em[0].length + 130);
      let amount: number | null = null;
      for (const tok of after.match(/\d[\d,]*(?:\.\d+)?/g) ?? []) {
        const v = cleanDeepAmount(tok);
        if (v != null && !(v >= 1900 && v <= 2100 && Number.isInteger(v))) { amount = v; break; }
      }
      if (amount == null && !/(sale of|sales to|supplied to|supplies to|purchase of|purchases from)/i.test(line)) continue;
      pushRow(rows, seen, {
        name: co.name, symbol: co.symbol, side, evidence: window.slice(0, 240), source,
        basis: 'disclosed-report', amount, share: null,
      });
      if (rows.length >= 40) break;
    }
    if (rows.length >= 40) break;
  }
  return rows;
}

async function buildDeepEntry(
  symbol: string,
  origin: string,
  haveHashes: Set<string>,
  budgetMs: number,
): Promise<{ entry: Entry; pending: number }> {
  const started = Date.now();
  const deadline = started + budgetMs;
  const page = await fetchScreenerPage(symbol);
  if (!page.ok) throw new Error(`Screener returned ${page.status}`);
  const html = page.text;
  const about = mineAbout(html);
  const selfName = (html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i) ?? [])[1]?.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim() ?? symbol;
  const selfPhrase = phraseOf(selfName);
  const companyId = (html.match(/data-company-id="(\d+)"/) ?? [])[1] ?? null;
  const listedP = loadCompanies(origin);
  const costP: Promise<{ label: string; pct: number }[] | null> = companyId
    ? fetchCostSchedule(companyId).catch(() => null)
    : Promise.resolve(null);

  const { targets, annualReportsAvailable, quartersAvailable } = planDeepTargets(html);
  const hashByUrl = new Map<string, string>();
  for (const t of targets) hashByUrl.set(t.url, await deepDocHash(t.url));
  const pendingTargets = targets.filter((t) => !haveHashes.has(hashByUrl.get(t.url) ?? ''));

  // Parallel readers until the budget deadline; unfinished docs stay
  // pending and the client resumes them next round via `have`.
  const texts = new Map<string, string | null>();
  const attempted = new Set<string>();
  let cursor = 0;
  const worker = async () => {
    while (true) {
      const idx = cursor;
      cursor += 1;
      if (idx >= pendingTargets.length) return;
      const t = pendingTargets[idx];
      const remaining = deadline - Date.now();
      if (remaining <= 2000) { texts.set(t.url, null); continue; }
      attempted.add(t.url);
      const timeout = Math.max(3000, Math.min(15000, remaining));
      texts.set(t.url, await fetchDeepDocText(t, timeout));
    }
  };
  await Promise.all(Array.from({ length: Math.min(3, Math.max(1, pendingTargets.length)) }, worker));
  const listed = await listedP;

  const byKey = new Map<string, { row: Row; sources: Set<string> }>();
  const addRows = (rows: Row[]) => {
    for (const r of rows) {
      const cleanName = r.name.replace(/\s+/g, ' ').trim();
      const k = `${r.side}|${(r.symbol ?? cleanName).toLowerCase()}`;
      const ex = byKey.get(k);
      if (ex) {
        ex.sources.add(r.source);
        ex.row.mentions = ex.sources.size;
        if (ex.row.share == null && r.share != null) ex.row.share = r.share;
        if (ex.row.amount == null && r.amount != null) ex.row.amount = r.amount;
      } else {
        byKey.set(k, { row: { ...r, name: cleanName, mentions: 1 }, sources: new Set([r.source]) });
      }
    }
  };

  const readOk = new Set<string>();
  const factors: Entry['factors'] = [];
  const factorLabels = new Set<string>();
  let diversified = false;
  for (const t of targets) {
    const h = hashByUrl.get(t.url) ?? '';
    if (haveHashes.has(h)) { readOk.add(h); continue; }
    const text = texts.get(t.url);
    if (!text) continue;
    readOk.add(h);
    if (/no single customer|diversified customer/i.test(text)) diversified = true;
    addRows(mineInputs(text, t.label));
    addRows(mineCounterparties(text, t.label, symbol, selfPhrase, listed));
    addRows(mineSentencesDeep(text, t.label, symbol, selfPhrase, listed));
    if (t.kind === 'annual-report') addRows(mineRptDeep(text, t.label, symbol, selfPhrase, listed));
    for (const f of mineFactors(text, t.label)) {
      if (factorLabels.has(f.label)) continue;
      factorLabels.add(f.label);
      if (factors.length < 6) factors.push(f);
    }
  }

  const hashed = targets.filter((t) => readOk.has(hashByUrl.get(t.url) ?? ''));
  const quarterHashed = hashed.filter((t) => t.kind === 'quarter-transcript' || t.kind === 'quarter-ppt');
  const quarterPeriods = [...new Set(quarterHashed.map((t) => t.period).filter((p): p is string => Boolean(p)))];
  const coverage: DepCoverageLike = {
    pageFound: true,
    annualReportsRead: hashed.filter((t) => t.kind === 'annual-report').length,
    annualReportsAvailable,
    annualYears: hashed.filter((t) => t.kind === 'annual-report').map((t) => t.year ?? 0).filter(Boolean).sort((a, b) => b - a),
    quartersRead: new Set(quarterHashed.map((t) => t.period ?? t.url)).size,
    quartersAvailable,
    quartersFrom: quarterPeriods[0] ?? null,
    quartersTo: quarterPeriods[quarterPeriods.length - 1] ?? null,
    ratingsRead: hashed.filter((t) => t.kind === 'rating').length,
    docsRead: readOk.size,
    docsFailed: pendingTargets.filter((t) => attempted.has(t.url) && !texts.get(t.url)).length,
    complete: hashed.length === targets.length,
    readAt: new Date().toISOString(),
  };

  const sourceSeen = new Set<string>();
  const sources = [
    { label: 'Company filings page', url: page.url },
    ...hashed.map((t) => ({ label: t.label, url: t.url })),
  ].filter((s) => {
    if (sourceSeen.has(s.url)) return false;
    sourceSeen.add(s.url);
    return true;
  });

  const allRows = [...byKey.values()].map((v) => v.row);
  const costSplit = await costP.catch(() => null);
  const entry: Entry = {
    suppliers: allRows.filter((r) => r.side === 'supplier'),
    customers: allRows.filter((r) => r.side === 'customer'),
    sources,
    checkedAt: new Date().toISOString(),
    note: diversified && !allRows.some((r) => r.side === 'customer') ? 'No single customer contributes a material share of revenue — the book is diversified.' : null,
    engineVersion: 7,
    about,
    costSplit,
    revenueGeo: null,
    factors,
    coverage,
    readDocHashes: [...readOk].slice(-80),
    watchCheckedAt: new Date().toISOString(),
  };
  return { entry, pending: targets.length - hashed.length };
}

async function depsResponse(request: Request, symbol: string): Promise<Response> {
  if (!SYM_RE.test(symbol)) {
    return new Response(JSON.stringify({ error: 'missing or invalid symbol' }), { status: 400, headers: jsonHeaders() });
  }
  try {
    const q = new URL(request.url).searchParams;
    if (q.get('deep') === '1') {
      const have = new Set((q.get('have') ?? '').split(',').map((s) => s.trim()).filter((s) => /^[0-9a-f]{8,64}$/.test(s)));
      const budgetRaw = Number(q.get('budget') ?? '');
      const budgetMs = Number.isFinite(budgetRaw) && budgetRaw > 0 ? Math.min(50_000, Math.max(5_000, budgetRaw)) : 45_000;
      const { entry, pending } = await buildDeepEntry(symbol, request.url, have, budgetMs);
      return new Response(JSON.stringify({ symbol, entry, deep: { pending, complete: entry.coverage?.complete ?? false } }), { status: 200, headers: jsonHeaders() });
    }
    const entry = await buildEntry(symbol, request.url);
    return new Response(JSON.stringify({ symbol, entry }), { status: 200, headers: jsonHeaders() });
  } catch (e) {
    return new Response(
      JSON.stringify({ error: e instanceof Error ? e.message : 'lookup failed' }),
      { status: 502, headers: jsonHeaders() },
    );
  }
}

// Inlined on purpose. Vercel does not ship relative imports with this function,
// and a separate api file would be a 13th serverless function.
// About and key points from a Screener.in company page. The public HTML is the
// source; tags are reduced to a small set before the overview renders them.

interface CompanyProfile {
  aboutHtml: string;
  pointsHtml: string;
  prosHtml: string;
  consHtml: string;
  /** The "top ratios" card on the right of Screener's company header. */
  ratios: { label: string; value: string }[];
  /** True when Screener exposes a Read More link whose full note is gated. */
  noteGated: boolean;
}

const ALLOWED = new Set(['p', 'br', 'strong', 'b', 'em', 'i', 'sup', 'a', 'ul', 'li', 'h3', 'h4']);

function sanitizeBrief(html: string): string {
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

/** The market-cap / P/E / ROE block that sits on the right of Screener's header. */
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

function parseCompanyProfile(html: string): CompanyProfile {
  // Search the entire page, never a fixed window: large company pages put
  // #analysis well past the old 120k cutoff, which silently dropped pros/cons.
  const profileAt = html.indexOf('class="company-profile"');
  const profile = profileAt >= 0 ? html.slice(profileAt) : html;
  const about = divInner(profile, 'about');
  const points = divInner(profile, 'commentary');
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

// Screener company-page Documents section: announcements, annual reports,
// credit ratings and concalls. All four are server-rendered, so one anonymous
// page read is enough; the "Important" announcements tab is one extra fragment.

interface DocItem {
  title: string;
  url: string;
  date: string | null;
  meta: string | null;
  summary: string | null;
}

interface DocumentConcall {
  period: string;
  transcript: string | null;
  ppt: string | null;
  rec: string | null;
  aiSummaryUrl: string | null;
}

interface ScreenerDocuments {
  companyId: string | null;
  allAnnouncementsUrl: string | null;
  announcements: { recent: DocItem[]; important: DocItem[] };
  annualReports: DocItem[];
  creditRatings: DocItem[];
  concalls: DocumentConcall[];
}

function docText(html: string): string {
  return decode(html.replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim();
}

function parseDocItems(html: string): DocItem[] {
  const out: DocItem[] = [];
  for (const match of html.matchAll(/<li[^>]*>([\s\S]*?)<\/li>/gi)) {
    const block = match[1];
    const link = /<a[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/i.exec(block);
    if (!link) continue;
    const url = link[1];
    const inner = link[2];
    const time = /<time[^>]*datetime="([^"]+)"[^>]*>([\s\S]*?)<\/time>/i.exec(inner);
    const summaryBlock = /<div[^>]*class="[^"]*ink-600[^"]*"[^>]*>([\s\S]*?)<\/div>/i.exec(inner);
    const summary = summaryBlock
      ? docText(summaryBlock[1].replace(/<time[\s\S]*?<\/time>/i, '')).replace(/^[\s\-–—]+/, '')
      : null;
    const title = docText(
      inner
        .replace(/<div[^>]*class="[^"]*ink-600[^"]*"[^>]*>[\s\S]*?<\/div>/i, '')
        .replace(/<time[\s\S]*?<\/time>/i, ''),
    );
    if (!title) continue;
    const meta = summaryBlock ? null : docText(inner);
    out.push({ title, url, date: time?.[1] ?? null, meta, summary: summary || null });
  }
  return out;
}

export function parseScreenerDocuments(html: string): ScreenerDocuments | null {
  const start = html.indexOf('id="documents"');
  if (start < 0) return null;
  const section = html.slice(start, start + 80000);
  const annStart = section.indexOf('company-announcements-tab');
  const annualStart = section.indexOf('Annual reports');
  const creditStart = section.indexOf('Credit ratings');
  const concallStart = section.indexOf('documents concalls');
  if (annStart < 0 || annualStart < 0) return null;

  const afterAnnual = [creditStart, concallStart].filter((index) => index > annualStart);
  const annualEnd = afterAnnual.length ? Math.min(...afterAnnual) : undefined;
  const announcementHtml = section.slice(annStart, annualStart);
  const annualHtml = section.slice(annualStart, annualEnd);
  const creditHtml =
    creditStart > annualStart
      ? section.slice(creditStart, concallStart > creditStart ? concallStart : undefined)
      : '';
  const concallHtml = concallStart > annualStart ? section.slice(concallStart) : '';

  const companyId = /\/announcements\/recent\/(\d+)\//i.exec(announcementHtml)?.[1] ?? null;
  const allAnnouncementsUrl =
    /<a[^>]*href="([^"]+)"[^>]*class="[^"]*button[^"]*"[^>]*>\s*All\b/i.exec(announcementHtml)?.[1] ??
    /<a[^>]*class="[^"]*button[^"]*"[^>]*href="([^"]+)"[^>]*>\s*All\b/i.exec(announcementHtml)?.[1] ??
    null;

  const annualReports: DocItem[] = [];
  for (const match of annualHtml.matchAll(/<li[^>]*>([\s\S]*?)<\/li>/gi)) {
    const block = match[1];
    const link = /<a[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/i.exec(block);
    if (!link) continue;
    const title = docText(link[2]);
    if (!title) continue;
    const meta = /<span[^>]*>\s*(from\s+[^<]+)<\/span>/i.exec(block)?.[1]?.trim() ?? null;
    annualReports.push({ title, url: link[1], date: null, meta, summary: null });
  }

  const creditRatings: DocItem[] = [];
  for (const match of creditHtml.matchAll(/<li[^>]*>([\s\S]*?)<\/li>/gi)) {
    const block = match[1];
    const link = /<a[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/i.exec(block);
    if (!link) continue;
    const inner = link[2];
    const metaBlock = /<div[^>]*class="[^"]*ink-600[^"]*"[^>]*>([\s\S]*?)<\/div>/i.exec(inner);
    const meta = metaBlock ? docText(metaBlock[1]) : null;
    const title = docText(inner.replace(/<div[^>]*class="[^"]*ink-600[^"]*"[^>]*>[\s\S]*?<\/div>/i, ''));
    if (!title) continue;
    creditRatings.push({
      title,
      url: link[1],
      date: /(\d{1,2}\s+[A-Za-z]{3}(?:\s+\d{4})?)/.exec(meta ?? '')?.[1] ?? null,
      meta,
      summary: null,
    });
  }

  const concalls: DocumentConcall[] = [];
  for (const match of concallHtml.matchAll(/<li[^>]*>([\s\S]*?)<\/li>/gi)) {
    const block = match[1];
    const period = docText(
      /<div[^>]*class="[^"]*ink-600[^"]*"[^>]*>([\s\S]*?)<\/div>/i.exec(block)?.[1] ?? '',
    );
    if (!period) continue;
    const anchor = (label: string): string | null => {
      for (const a of block.matchAll(/<a[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/gi)) {
        if (docText(a[2]).toLowerCase() === label) return a[1];
      }
      return null;
    };
    const summary = /<button[^>]*data-url="([^"]*\/concalls\/summary\/[^"]*)"[^>]*>/i.exec(block)?.[1] ?? null;
    concalls.push({
      period,
      transcript: anchor('transcript'),
      ppt: anchor('ppt'),
      rec: anchor('rec'),
      aiSummaryUrl: summary,
    });
  }

  return {
    companyId,
    allAnnouncementsUrl,
    announcements: { recent: parseDocItems(announcementHtml), important: [] },
    annualReports,
    creditRatings,
    concalls,
  };
}

// ---- credit rating rationales -------------------------------------------------------
//
// Screener lists the latest CRISIL/ICRA/CARE/India Ratings links. The rating
// level and outlook are parsed from the agency page/PDF. DRHP-style "agency
// link only" rows are dropped when no rating or action can be read.

type RatingSentiment = 'positive' | 'neutral' | 'negative';

interface AgencyRating {
  agency: string;
  rating: string | null;
  outlook: string | null;
  action: string | null;
  sentiment: RatingSentiment;
  date: string | null;
  url: string;
  note: string;
}

// Keep in sync with scripts/ci/credit-ratings.ts (Vercel cannot import it).
const RATING_TOKEN =
  'AAA|AA\\+|AA-|AA|A\\+|A-|A|BBB\\+|BBB-|BBB|BB\\+|BB-|BB|B\\+|B-|B|C|D';
const OUTLOOK_WORD =
  'Rating Watch Negative|Rating Watch Positive|Watch Negative|Watch Positive|Stable|Positive|Negative';
const RATING_PAIR = new RegExp(
  `(${RATING_TOKEN})\\s*(?:\\/|;|,|\\(|\\s)\\s*(${OUTLOOK_WORD})`,
  'i',
);
const RATING_THEN_OUTLOOK = new RegExp(
  `(${RATING_TOKEN})\\b[.]?\\s[^.]{0,70}?\\boutlook\\b[^.]{0,40}?\\b(${OUTLOOK_WORD})\\b`,
  'i',
);
const OUTLOOK_PHRASE = new RegExp(
  `\\boutlook\\s+(?:remains|is|revised to|continues to be)\\s+(${OUTLOOK_WORD})\\b|\\b(${OUTLOOK_WORD})\\s+outlook\\b`,
  'i',
);

function ratingAgency(url: string): string {
  if (/crisil/i.test(url)) return 'CRISIL';
  if (/icra/i.test(url)) return 'ICRA';
  if (/careratings/i.test(url)) return 'CARE';
  if (/indiaratings/i.test(url)) return 'India Ratings';
  if (/brickwork/i.test(url)) return 'Brickwork';
  if (/acuite/i.test(url)) return 'Acuite';
  return 'Rating agency';
}

function ratingSentiment(action: string | null, outlook: string | null): RatingSentiment {
  const text = `${action ?? ''} ${outlook ?? ''}`.toLowerCase();
  if (/downgrad|watch negative|outlook negative|negative outlook|issuer not coop|default/.test(text)) return 'negative';
  if (/upgrad|watch positive|outlook positive|positive outlook/.test(text)) return 'positive';
  if (/positive/i.test(outlook ?? '')) return 'positive';
  if (/negative/i.test(outlook ?? '')) return 'negative';
  return 'neutral';
}

function ratingAction(text: string): string | null {
  if (/\bdowngrad/i.test(text)) return 'Downgraded';
  if (/\bupgrad/i.test(text)) return 'Upgraded';
  if (/\bre-?affirm/i.test(text)) return 'Reaffirmed';
  if (/\baffirm(?:s|ed|ing)?\b/i.test(text)) return 'Affirmed';
  if (/\bassign/i.test(text)) return 'Assigned';
  if (/\bwithdraw/i.test(text)) return 'Withdrawn';
  if (/\brevis/i.test(text)) return 'Revised';
  if (/\brating watch|watch (?:positive|negative)/i.test(text)) return 'On watch';
  return null;
}

function cleanRatingText(value: string | undefined | null): string | null {
  const text = (value ?? '').replace(/\s+/g, ' ').trim();
  return text || null;
}

function normalizeOutlook(raw: string | null | undefined): string | null {
  const text = (raw ?? '').toLowerCase();
  if (!text) return null;
  if (/watch negative/.test(text)) return 'Watch Negative';
  if (/watch positive/.test(text)) return 'Watch Positive';
  if (/negative/.test(text)) return 'Negative';
  if (/positive/.test(text)) return 'Positive';
  if (/stable/.test(text)) return 'Stable';
  return null;
}

function outlookPhrase(text: string): string | null {
  const match = OUTLOOK_PHRASE.exec(text);
  return normalizeOutlook(match?.[1] ?? match?.[2]);
}

function pickRating(text: string): { rating: string | null; outlook: string | null } {
  const pair = RATING_PAIR.exec(text);
  if (pair) {
    return {
      rating: pair[1]?.toUpperCase() ?? null,
      outlook: normalizeOutlook(pair[2]) ?? outlookPhrase(text),
    };
  }
  const split = RATING_THEN_OUTLOOK.exec(text);
  if (split) return { rating: split[1]?.toUpperCase() ?? null, outlook: normalizeOutlook(split[2]) };
  return { rating: null, outlook: outlookPhrase(text) };
}

function absorbRating(current: AgencyRating | null, next: AgencyRating): AgencyRating | null {
  if (!next.rating && !next.outlook && !next.action) return current;
  if (!current) return next;
  const rating = current.rating ?? next.rating;
  const outlook = current.outlook ?? next.outlook;
  const action = current.action ?? next.action;
  const base = current.rating ? current : next;
  return { ...base, rating, outlook, action, sentiment: ratingSentiment(action, outlook) };
}

function parseRatingDocument(
  agency: string,
  text: string,
  title: string,
  url: string,
  date: string | null = null,
): AgencyRating {
  const body = text.replace(/\s+/g, ' ');
  const picked = pickRating(body);
  const action = ratingAction(`${title} ${body.slice(0, 1200)}`);
  const outlook = picked.outlook ?? outlookPhrase(body);
  return {
    agency,
    rating: picked.rating,
    outlook,
    action,
    sentiment: ratingSentiment(action, outlook),
    date,
    url,
    note: title.slice(0, 180),
  };
}

function aggregateRatingSentiment(items: AgencyRating[]): number {
  if (!items.length) return 0;
  const score = items.reduce(
    (sum, item) => sum + (item.sentiment === 'positive' ? 1 : item.sentiment === 'negative' ? -1 : 0),
    0,
  );
  return Math.round((score / items.length) * 100) / 100;
}

const RATINGS_TTL = 12 * 3600 * 1000;
const RATINGS_RETRY_TTL = 3 * 60 * 1000;
const ratingsCache = new Map<string, { at: number; ttl: number; body: unknown }>();

function ratingPageText(html: string): string {
  let out = '';
  let inTag = false;
  for (const char of html) {
    if (char === '<') {
      inTag = true;
      continue;
    }
    if (char === '>') {
      inTag = false;
      out += ' ';
      continue;
    }
    if (!inTag) out += char;
  }
  return decode(out).replace(/\s+/g, ' ').trim();
}

async function ratingReaderText(url: string): Promise<string> {
  try {
    const res = await fetch(`https://r.jina.ai/${url}`, {
      headers: { 'User-Agent': PEERS_UA, Accept: 'text/plain' },
      signal: AbortSignal.timeout(30_000),
    });
    if (!res.ok) return '';
    return (await res.text()).replace(/\s+/g, ' ').trim();
  } catch {
    return '';
  }
}

async function ratingText(url: string): Promise<string> {
  try {
    const icra = /icra\.in\/Rationale\/ShowRationaleReport\/?\?Id=(\d+)/i.exec(url);
    const target = icra ? `https://www.icra.in/Rating/ShowRationalReportFilePdfViewer/${icra[1]}` : url;
    const res = await fetch(target, {
      headers: { 'User-Agent': PEERS_UA, Accept: 'text/html,application/pdf,*/*' },
      signal: AbortSignal.timeout(20_000),
    });
    if (!res.ok) return '';
    if (/\.pdf(?:$|\?)/i.test(target) || (res.headers.get('content-type') ?? '').includes('pdf')) {
      const buf = Buffer.from(await res.arrayBuffer());
      if (buf.length > 12 * 1024 * 1024) return '';
      const mod = await import('pdf-parse/lib/pdf-parse.js');
      const pdfParse = ((mod as { default?: unknown }).default ?? mod) as (b: Buffer) => Promise<{ text?: string }>;
      const parsed = await pdfParse(buf);
      return (parsed.text ?? '').replace(/\s+/g, ' ').trim();
    }
    let text = ratingPageText(await res.text());
    // India Ratings (and some agency portals) render via JavaScript: the raw
    // HTML is a 70-char shell. Read the rendered Markdown through the text
    // proxy before treating the rationale as unreadable.
    if (text.length < 200 || !/(?:AAA|AA[+-]?|A[+-]?|BBB[+-]?|BB[+-]?|B[+-]?|C|D)\b/.test(text)) {
      const rendered = await ratingReaderText(url);
      if (rendered.length > text.length) text = rendered;
    }
    return text;
  } catch {
    return '';
  }
}

async function ratingsResponse(request: Request): Promise<Response> {
  const symbol = (new URL(request.url).searchParams.get('ratings') ?? '').trim().toUpperCase();
  if (!PEERS_SYM.test(symbol)) return peersJson({ error: 'missing or invalid symbol' }, 400);

  const hit = ratingsCache.get(symbol);
  if (hit && Date.now() - hit.at < hit.ttl) return peersJson(hit.body);

  try {
    const html = await companyHtml(symbol);
    if (!html) return peersJson({ error: 'company page unavailable' }, 502);
    const docs = parseScreenerDocuments(html);
    // Newest filing per agency is often a facility update that omits the
    // grade and outlook. Keep a few older rationales and stop once both
    // are filled, so a missing outlook is a missing document, not a skip.
    const groups: DocItem[][] = [];
    const byAgency = new Map<string, DocItem[]>();
    for (const item of docs?.creditRatings ?? []) {
      const agency = ratingAgency(item.url);
      let bucket = byAgency.get(agency);
      if (!bucket) {
        if (groups.length >= 4) continue;
        bucket = [];
        byAgency.set(agency, bucket);
        groups.push(bucket);
      }
      if (bucket.length < 3) bucket.push(item);
    }
    if (!groups.length) {
      const body = { symbol, generatedAt: new Date().toISOString(), score: 0, items: [], note: 'No credit rating rationale found on the company page.' };
      ratingsCache.set(symbol, { at: Date.now(), ttl: RATINGS_TTL, body });
      return peersJson(body);
    }

    const items = (
      await Promise.all(
        groups.map(async (bucket) => {
          let merged: AgencyRating | null = null;
          for (const item of bucket) {
            if (merged?.rating && merged.outlook) break;
            const text = await ratingText(item.url);
            if (!text || text.length < 80) continue;
            const parsed = parseRatingDocument(ratingAgency(item.url), text, item.title, item.url, item.date);
            merged = absorbRating(merged, parsed);
          }
          if (!merged?.rating && !merged?.action) return null;
          return merged;
        }),
      )
    ).filter((item): item is AgencyRating => Boolean(item));

    const body = {
      symbol,
      generatedAt: new Date().toISOString(),
      score: aggregateRatingSentiment(items),
      items,
      note: 'Agency rating, outlook and action parsed from the latest published rationale. A stable/reaffirmed rating is neutral; an upgrade or positive outlook is positive; a downgrade, negative outlook or issuer-not-cooperating is negative.',
    };
    // A timeout that parsed nothing must not stick for 12 hours; a page
    // with no rating links is a real empty and can.
    ratingsCache.set(symbol, { at: Date.now(), ttl: items.length ? RATINGS_TTL : RATINGS_RETRY_TTL, body });
    capCache(ratingsCache, PAGE_CACHE_MAX);
    return peersJson(body);
  } catch (err) {
    return peersJson({ error: err instanceof Error ? err.message : 'ratings lookup failed' }, 502);
  }
}

async function documentsResponse(request: Request): Promise<Response> {
  const symbol = (new URL(request.url).searchParams.get('documents') ?? '').trim().toUpperCase();
  if (!PEERS_SYM.test(symbol)) return peersJson({ error: 'missing or invalid symbol' }, 400);

  const hit = documentsCache.get(symbol);
  if (hit && Date.now() - hit.at < DOCUMENTS_TTL) return peersJson(hit.body);

  try {
    const html = await companyHtml(symbol);
    if (!html) return peersJson({ error: 'company page unavailable' }, 502);
    const parsed = parseScreenerDocuments(html);
    if (!parsed) return peersJson({ error: 'documents section unavailable' }, 404);

    const body = { symbol, ...parsed, fetchedAt: new Date().toISOString() };
    documentsCache.set(symbol, { at: Date.now(), body });
    capCache(documentsCache, PAGE_CACHE_MAX);
    return peersJson(body);
  } catch (err) {
    return peersJson({ error: err instanceof Error ? err.message : 'documents lookup failed' }, 502);
  }
}

// GET /api/macro?global=BTC-USD
// Quote, profile, statistics and news for a global instrument (crypto, FX,
// bullion, commodity, index, ETF or international stock). Yahoo's quoteSummary
// needs an anonymous crumb/cookie handshake; the chart meta is the fallback.

interface GlobalNewsItem {
  title: string;
  url: string;
  source: string;
  publishedAt: string;
}

interface GlobalStat {
  label: string;
  value: string;
}

const GLOBAL_TTL = 5 * 60 * 1000;
const globalCache = new Map<string, { at: number; body: unknown }>();
let yahooSession: { at: number; cookie: string; crumb: string } | null = null;

function yValue(module: Record<string, unknown> | undefined, key: string): number | null {
  const value = module?.[key];
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (value && typeof value === 'object') {
    const raw = (value as { raw?: unknown }).raw;
    if (typeof raw === 'number' && Number.isFinite(raw)) return raw;
  }
  return null;
}

function yString(module: Record<string, unknown> | undefined, key: string): string | null {
  const value = module?.[key];
  return typeof value === 'string' && value.trim() ? value.trim() : null;
}

function moneyCompact(value: number | null, currency?: string | null): string | null {
  if (value == null) return null;
  const symbol = currency === 'INR' ? '₹' : currency === 'USD' ? '$' : currency === 'EUR' ? '€' : currency === 'GBP' ? '£' : '';
  const abs = Math.abs(value);
  if (abs >= 1e12) return `${symbol}${(value / 1e12).toFixed(2)}T`;
  if (abs >= 1e9) return `${symbol}${(value / 1e9).toFixed(2)}B`;
  if (abs >= 1e6) return `${symbol}${(value / 1e6).toFixed(2)}M`;
  if (abs >= 1e3) return `${symbol}${(value / 1e3).toFixed(1)}K`;
  return `${symbol}${value.toFixed(2)}`;
}

function fmtNum(value: number | null, digits = 2): string | null {
  return value == null ? null : value.toLocaleString('en-IN', { maximumFractionDigits: digits });
}

function pct(value: number | null): string | null {
  if (value == null) return null;
  const p = Math.abs(value) <= 1.5 ? value * 100 : value;
  return `${p.toFixed(2)}%`;
}

function rawPct(value: number | null): string | null {
  return value == null ? null : `${value.toFixed(2)}%`;
}

async function yahooSessionGet(): Promise<{ cookie: string; crumb: string } | null> {
  if (yahooSession && Date.now() - yahooSession.at < 30 * 60 * 1000) return yahooSession;
  try {
    const home = await fetch('https://fc.yahoo.com', {
      headers: { 'User-Agent': PEERS_UA, Accept: 'text/html' },
      redirect: 'manual',
      signal: AbortSignal.timeout(8_000),
    });
    const setCookies =
      (home.headers as Headers & { getSetCookie?: () => string[] }).getSetCookie?.() ?? [];
    const cookie = setCookies.map((entry) => entry.split(';')[0]).join('; ');
    if (!cookie) return null;
    const crumbRes = await fetch('https://query1.finance.yahoo.com/v1/test/getcrumb', {
      headers: { 'User-Agent': PEERS_UA, Cookie: cookie, Accept: 'text/plain' },
      signal: AbortSignal.timeout(8_000),
    });
    if (!crumbRes.ok) return null;
    const crumb = (await crumbRes.text()).trim();
    if (!crumb || crumb.length > 40) return null;
    yahooSession = { at: Date.now(), cookie, crumb };
    return yahooSession;
  } catch {
    return null;
  }
}

function globalClass(symbol: string, quoteType: string | null): string {
  const type = (quoteType ?? '').toUpperCase();
  if (type === 'CRYPTOCURRENCY') return 'crypto';
  if (type === 'CURRENCY') return 'forex';
  if (type === 'INDEX') return 'index';
  if (type === 'ETF') return 'etf';
  if (type === 'FUTURE') return /^(GC|SI|PL)=/.test(symbol.toUpperCase()) ? 'bullion' : 'commodity';
  return 'stock';
}

function newsQueryFor(symbol: string, name: string): string {
  const key = symbol.toUpperCase();
  const fixed: Record<string, string> = {
    'BTC-USD': 'Bitcoin',
    'ETH-USD': 'Ethereum',
    'SOL-USD': 'Solana',
    'XRP-USD': 'XRP',
    'GC=F': 'gold price',
    'SI=F': 'silver price',
    'CL=F': 'crude oil',
    'NG=F': 'natural gas',
    'HG=F': 'copper price',
    'INR=X': 'USD INR',
    'USDINR=X': 'USD INR',
    '^NSEI': 'Nifty 50',
    '^NSEBANK': 'Bank Nifty',
    '^GSPC': 'S&P 500',
    '^IXIC': 'Nasdaq',
    '^DJI': 'Dow Jones',
  };
  return fixed[key] ?? (name.replace(/\s+(USD|Futures?.*)$/i, '').trim() || symbol);
}

function parseGoogleNews(xml: string): GlobalNewsItem[] {
  const out: GlobalNewsItem[] = [];
  for (const match of xml.matchAll(/<item>([\s\S]*?)<\/item>/gi)) {
    const block = match[1];
    const rawTitle = /<title>(?:<!\[CDATA\[)?([\s\S]*?)(?:\]\]>)?<\/title>/i.exec(block)?.[1] ?? '';
    const link = /<link>(?:<!\[CDATA\[)?([\s\S]*?)(?:\]\]>)?<\/link>/i.exec(block)?.[1] ?? '';
    const pub = /<pubDate>([\s\S]*?)<\/pubDate>/i.exec(block)?.[1] ?? '';
    const source = /<source[^>]*>([\s\S]*?)<\/source>/i.exec(block)?.[1] ?? '';
    let title = decode(rawTitle).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
    const cleanSource = decode(source).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
    if (cleanSource && title.endsWith(` - ${cleanSource}`)) {
      title = title.slice(0, -(cleanSource.length + 3)).trim();
    }
    if (!title || !link) continue;
    out.push({
      title,
      url: decode(link).trim(),
      source: cleanSource || 'News',
      publishedAt: pub ? new Date(pub).toISOString() : new Date().toISOString(),
    });
    if (out.length >= 8) break;
  }
  return out;
}

async function globalNews(symbol: string, name: string): Promise<GlobalNewsItem[]> {
  const q = newsQueryFor(symbol, name);
  try {
    const res = await fetch(
      `https://news.google.com/rss/search?q=${encodeURIComponent(q)}&hl=en-IN&gl=IN&ceid=IN:en`,
      {
        headers: { 'User-Agent': PEERS_UA, Accept: 'application/rss+xml,text/xml' },
        signal: AbortSignal.timeout(8_000),
      },
    );
    if (!res.ok) return [];
    return parseGoogleNews(await res.text());
  } catch {
    return [];
  }
}

async function globalResponse(request: Request): Promise<Response> {
  const symbol = (new URL(request.url).searchParams.get('global') ?? '').trim();
  if (!/^[A-Za-z0-9^.=_/-]{1,24}$/.test(symbol)) {
    return peersJson({ error: 'missing or invalid symbol' }, 400);
  }

  const hit = globalCache.get(symbol);
  if (hit && Date.now() - hit.at < GLOBAL_TTL) return peersJson(hit.body);

  let result: Record<string, Record<string, unknown>> = {};
  const session = await yahooSessionGet();
  if (session) {
    try {
      const res = await fetch(
        `https://query1.finance.yahoo.com/v10/finance/quoteSummary/${encodeURIComponent(symbol)}` +
          `?modules=assetProfile,summaryDetail,defaultKeyStatistics,financialData,price,quoteType,incomeStatementHistory` +
          `&crumb=${encodeURIComponent(session.crumb)}`,
        {
          headers: {
            'User-Agent': PEERS_UA,
            Cookie: session.cookie,
            Accept: 'application/json',
          },
          signal: AbortSignal.timeout(10_000),
        },
      );
      if (res.ok) {
        const json = (await res.json()) as {
          quoteSummary?: { result?: Array<Record<string, Record<string, unknown>>> };
        };
        result = json.quoteSummary?.result?.[0] ?? {};
      }
    } catch {
      result = {};
    }
  }

  let meta: Record<string, unknown> = {};
  try {
    const res = await fetch(
      `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(symbol)}` +
        `?range=5d&interval=1d&includePrePost=false`,
      { headers: { 'User-Agent': PEERS_UA, Accept: 'application/json' }, signal: AbortSignal.timeout(8_000) },
    );
    if (res.ok) {
      const json = (await res.json()) as {
        chart?: { result?: Array<{ meta?: Record<string, unknown> }> };
      };
      meta = json.chart?.result?.[0]?.meta ?? {};
    }
  } catch {
    // quoteSummary alone can still provide the quote
  }

  const priceMod = result.price;
  const quoteTypeMod = result.quoteType;
  const summary = result.summaryDetail;
  const keyStats = result.defaultKeyStatistics;
  const financial = result.financialData;
  const profileMod = result.assetProfile;

  const name =
    yString(priceMod, 'longName') ??
    yString(priceMod, 'shortName') ??
    yString(quoteTypeMod, 'longName') ??
    yString(quoteTypeMod, 'shortName') ??
    (typeof meta.longName === 'string' ? meta.longName : null) ??
    (typeof meta.shortName === 'string' ? meta.shortName : null) ??
    symbol;
  const quoteType = yString(quoteTypeMod, 'quoteType') ?? yString(priceMod, 'quoteType');
  const currency = yString(priceMod, 'currency') ?? (typeof meta.currency === 'string' ? meta.currency : null);
  const exchange =
    yString(priceMod, 'exchangeName') ??
    yString(quoteTypeMod, 'exchange') ??
    (typeof meta.exchangeName === 'string' ? meta.exchangeName : null);

  const metaNum = (key: string): number | null => {
    const value = meta[key];
    return typeof value === 'number' && Number.isFinite(value) ? value : null;
  };
  const priceValue = yValue(priceMod, 'regularMarketPrice') ?? metaNum('regularMarketPrice');
  const previousClose =
    yValue(priceMod, 'regularMarketPreviousClose') ??
    metaNum('chartPreviousClose') ??
    metaNum('previousClose');
  const changeRaw = yValue(priceMod, 'regularMarketChange');
  const changePctRaw = yValue(priceMod, 'regularMarketChangePercent');
  const change = changeRaw ?? (priceValue != null && previousClose != null ? priceValue - previousClose : null);
  const changePct =
    changePctRaw != null
      ? changePctRaw * 100
      : change != null && previousClose
        ? (change / previousClose) * 100
        : null;
  const dayHigh = yValue(priceMod, 'regularMarketDayHigh') ?? yValue(summary, 'dayHigh') ?? metaNum('regularMarketDayHigh');
  const dayLow = yValue(priceMod, 'regularMarketDayLow') ?? yValue(summary, 'dayLow') ?? metaNum('regularMarketDayLow');
  const volume = yValue(priceMod, 'regularMarketVolume') ?? yValue(summary, 'volume') ?? metaNum('regularMarketVolume');
  const marketCap = yValue(priceMod, 'marketCap') ?? yValue(summary, 'marketCap');
  const fiftyTwoLow = yValue(summary, 'fiftyTwoWeekLow') ?? metaNum('fiftyTwoWeekLow');
  const fiftyTwoHigh = yValue(summary, 'fiftyTwoWeekHigh') ?? metaNum('fiftyTwoWeekHigh');

  const quote = {
    price: priceValue,
    change,
    changePct,
    previousClose,
    open: yValue(priceMod, 'regularMarketOpen') ?? yValue(summary, 'open'),
    dayHigh,
    dayLow,
    volume,
    marketCap,
    fiftyTwoWeekLow: fiftyTwoLow,
    fiftyTwoWeekHigh: fiftyTwoHigh,
    currency,
  };

  const stats: GlobalStat[] = [];
  const add = (label: string, value: string | null) => {
    if (value != null && value !== '—') stats.push({ label, value });
  };
  add('Market cap', moneyCompact(marketCap, currency));
  add('Enterprise value', moneyCompact(yValue(keyStats, 'enterpriseValue'), currency));
  add('P/E (TTM)', fmtNum(yValue(summary, 'trailingPE')));
  add('Forward P/E', fmtNum(yValue(summary, 'forwardPE') ?? yValue(keyStats, 'forwardPE')));
  add('PEG ratio', fmtNum(yValue(keyStats, 'pegRatio')));
  add('Price/Sales', fmtNum(yValue(summary, 'priceToSalesTrailing12Months')));
  add('Price/Book', fmtNum(yValue(keyStats, 'priceToBook')));
  add('EPS (TTM)', moneyCompact(yValue(keyStats, 'trailingEps'), currency));
  add('Dividend yield', pct(yValue(summary, 'dividendYield')));
  add('Beta', fmtNum(yValue(summary, 'beta') ?? yValue(keyStats, 'beta')));
  add('Revenue', moneyCompact(yValue(financial, 'totalRevenue'), currency));
  add('Gross margin', pct(yValue(financial, 'grossMargins')));
  add('Operating margin', pct(yValue(financial, 'operatingMargins')));
  add('Profit margin', pct(yValue(financial, 'profitMargins')));
  add('ROE', pct(yValue(financial, 'returnOnEquity')));
  add('ROA', pct(yValue(financial, 'returnOnAssets')));
  add('Debt/Equity', rawPct(yValue(financial, 'debtToEquity')));
  add('Current ratio', fmtNum(yValue(financial, 'currentRatio')));
  add('Total cash', moneyCompact(yValue(financial, 'totalCash'), currency));
  add('Total debt', moneyCompact(yValue(financial, 'totalDebt'), currency));
  add('Shares outstanding', moneyCompact(yValue(keyStats, 'sharesOutstanding')));
  add('Float', moneyCompact(yValue(keyStats, 'floatShares')));
  add('Avg volume', (() => {
    const value = yValue(summary, 'averageVolume');
    return value != null && value > 0 ? moneyCompact(value) : null;
  })());
  add('Day range', dayLow != null && dayHigh != null ? `${fmtNum(dayLow)} – ${fmtNum(dayHigh)}` : null);
  add('52-week range', fiftyTwoLow != null && fiftyTwoHigh != null ? `${fmtNum(fiftyTwoLow)} – ${fmtNum(fiftyTwoHigh)}` : null);
  add('Open interest', moneyCompact(yValue(summary, 'openInterest')));
  add('Circulating supply', moneyCompact(yValue(summary, 'circulatingSupply') ?? yValue(keyStats, 'circulatingSupply')));
  add('Max supply', moneyCompact(yValue(summary, 'maxSupply') ?? yValue(keyStats, 'maxSupply')));
  add('Bid', (() => {
    const value = yValue(summary, 'bid');
    return value != null && value > 0 ? fmtNum(value) : null;
  })());
  add('Ask', (() => {
    const value = yValue(summary, 'ask');
    return value != null && value > 0 ? fmtNum(value) : null;
  })());

  const profile = {
    sector: yString(profileMod, 'sector'),
    industry: yString(profileMod, 'industry'),
    description: yString(profileMod, 'longBusinessSummary'),
    website: yString(profileMod, 'website'),
    country: yString(profileMod, 'country'),
    employees: yValue(profileMod, 'fullTimeEmployees'),
  };

  const incomeMod = result.incomeStatementHistory as
    | { incomeStatementHistory?: Array<Record<string, unknown>> }
    | undefined;
  const shares = yValue(keyStats, 'sharesOutstanding');
  const financialYears = (incomeMod?.incomeStatementHistory ?? [])
    .map((row) => {
      const end = yValue(row, 'endDate');
      if (end == null) return null;
      const date = new Date(end * 1000).toISOString().slice(0, 10);
      const revenue = yValue(row, 'totalRevenue');
      const operatingIncome = yValue(row, 'operatingIncome');
      const netIncome = yValue(row, 'netIncome');
      return {
        label: `FY${date.slice(2, 4)}`,
        date,
        revenue,
        operatingIncome,
        netIncome,
        eps: netIncome != null && shares ? netIncome / shares : null,
        shares,
      };
    })
    .filter((y): y is NonNullable<typeof y> => y != null)
    .sort((a, b) => a.date.localeCompare(b.date));
  const financials = financialYears.length
    ? {
        years: financialYears,
        shares,
        marketCap,
        price: priceValue,
        debt: yValue(financial, 'totalDebt'),
        cash: yValue(financial, 'totalCash'),
        source: 'yahoo' as const,
      }
    : null;

  const news = await globalNews(symbol, name);
  const body = {
    symbol,
    name,
    className: globalClass(symbol, quoteType),
    quoteType,
    exchange,
    currency,
    quote,
    profile,
    stats,
    news,
    financials,
    fetchedAt: new Date().toISOString(),
  };
  globalCache.set(symbol, { at: Date.now(), body });
  capCache(globalCache, PAGE_CACHE_MAX);
  return peersJson(body);
}

// Screener.in peer-comparison table, parsed from the company page HTML.
// The peers widget is server-rendered inside #peers (key-insight columns and
// the standard ratio columns). Anonymous visitors cannot POST custom columns,
// so anything beyond this table is filled from our own fundamentals.

interface PeerCell {
  text: string;
  value: number | null;
}

interface PeerColumn {
  id: string;
  label: string;
  unit: string | null;
  hint: string | null;
  group: 'key-insights' | 'standard';
}

interface PeerRow {
  companyId: string;
  symbol: string | null;
  name: string;
  self: boolean;
  note: string | null;
  /** Screener's optional section label, e.g. "Other similar companies". */
  group: string | null;
  cells: PeerCell[];
}

interface PeerComparison {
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
  // Numeric entities first: `&amp;#39;` must stay the literal text "&#39;",
  // not collapse into an apostrophe on a second pass.
  const cp = (n: number): string => {
    if (!Number.isFinite(n) || n < 0 || n > 0x10ffff) return '';
    try { return String.fromCodePoint(n); } catch { return ''; }
  };
  return s
    .replace(/&#x([0-9a-f]+);/gi, (_m, hex: string) => cp(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_m, dec: string) => cp(Number(dec)))
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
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

function parseCell(raw: string): PeerCell {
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

// The company-name cell is the one carrying class="text". Screener used to
// prefix it with a checkbox column (also class="text") and no longer does, so
// skip any header holding a checkbox and take the first remaining one - that
// is column 1 on the old markup, column 0 on the current. Rows share the
// header's layout, so the index applies to them and to the footer too.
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

/** Screener groups "other similar companies" with colspan/rowspan cells. Expand
 *  them so every row still lines up with the header instead of shifting its
 *  values into the wrong columns (which compared P/E against market cap). */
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

function parsePeerComparison(html: string): PeerComparison | null {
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
      const expanded: { text: string; value: number | null }[] = [];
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

// A concall for one symbol, from the same function so the deploy stays at 12.
// The stored cc/*.json file only covers part of the book. This reads the
// company page and the latest transcript (or the presentation, when that is
// all that is published) when the stock page has nothing usable on file.
//
// GET /api/macro?concall=TRENT

const CONCALL_TTL = 6 * 3600 * 1000;
const concallCache = new Map<string, { at: number; body: unknown }>();

function concallJson(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json',
      'Cache-Control': 'public, max-age=3600',
      'Access-Control-Allow-Origin': '*',
    },
  });
}

async function screenerHtml(symbol: string): Promise<string | null> {
  const encoded = encodeURIComponent(symbol);
  for (const url of [
    `https://www.screener.in/company/${encoded}/consolidated/`,
    `https://www.screener.in/company/${encoded}/`,
  ]) {
    try {
      const res = await fetch(url, {
        headers: { 'User-Agent': PEERS_UA, Accept: 'text/html' },
        signal: AbortSignal.timeout(12_000),
      });
      if (!res.ok) continue;
      const html = await res.text();
      if (html.includes('documents concalls') || html.includes('>Announcements<') || html.includes('Annual Report')) return html;
    } catch {
      // try the standalone page
    }
  }
  return null;
}

async function filingText(url: string): Promise<string | null> {
  // The transcript is usually a BSE/NSE PDF behind a viewer URL. Try the
  // direct filing URL first (with the exchange referer), then the original
  // link, then a neutral request. A single blocked redirect used to discard
  // an otherwise readable transcript.
  const attempts: { url: string; referer?: string }[] = [];
  try {
    const parsed = new URL(url);
    const host = parsed.hostname.toLowerCase();
    const onBse = host === 'bseindia.com' || host.endsWith('.bseindia.com');
    const onNse = host === 'nseindia.com' || host.endsWith('.nseindia.com');
    if (onBse) {
      const pname = parsed.searchParams.get('Pname');
      if (pname) {
        for (const bucket of ['AttachHis', 'AttachLive', 'AttachCorp']) {
          attempts.push({
            url: `https://www.bseindia.com/xml-data/corpfiling/${bucket}/${encodeURIComponent(pname)}`,
            referer: 'https://www.bseindia.com/',
          });
        }
      }
    }
    if (onNse) {
      attempts.push({ url, referer: 'https://www.nseindia.com/' });
    }
  } catch {
    // fall through to the generic attempts
  }
  attempts.push(
    { url, referer: 'https://www.bseindia.com/' },
    { url, referer: 'https://www.screener.in/' },
    { url },
  );

  for (const attempt of attempts) {
    try {
      const res = await fetch(attempt.url, {
        headers: {
          'User-Agent': PEERS_UA,
          Accept: '*/*',
          ...(attempt.referer ? { Referer: attempt.referer } : {}),
        },
        signal: AbortSignal.timeout(12_000),
        redirect: 'follow',
      });
      if (!res.ok) continue;
      const buf = Buffer.from(await res.arrayBuffer());
      if (buf.length < 5 || buf.subarray(0, 4).toString() !== '%PDF' || buf.length > 8_000_000) continue;
      // A static dynamic import lets Vercel's file tracer include pdf-parse.
      // A top-level import crashes this function on Vercel because pdf-parse's
      // index reads a bundled test PDF when it has no parent module.
      const mod = await import('pdf-parse/lib/pdf-parse.js');
      const pdfParse = ((mod as { default?: unknown }).default ?? mod) as (b: Buffer) => Promise<{ text?: string }>;
      const parsed = await pdfParse(buf);
      const text = String(parsed.text ?? '')
        .replace(/\uFB01/g, 'fi')
        .replace(/\uFB02/g, 'fl')
        .replace(/[ \t]+/g, ' ')
        .trim();
      if (text.length < 200 || isFilingError(text)) continue;
      return text;
    } catch {
      // try the next source
    }
  }
  return null;
}

function pageName(html: string, symbol: string): string {
  const h1 = html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i);
  const text = h1 ? h1[1].replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim() : '';
  return text || symbol;
}

async function concallResponse(request: Request): Promise<Response> {
  const symbol = (new URL(request.url).searchParams.get('concall') ?? '').trim().toUpperCase();
  if (!PEERS_SYM.test(symbol)) return concallJson({ error: 'missing or invalid symbol' }, 400);
  const hit = concallCache.get(symbol);
  if (hit && Date.now() - hit.at < CONCALL_TTL) return concallJson(hit.body);

  const html = await screenerHtml(symbol);
  if (!html) return concallJson({ error: 'company page unavailable' }, 404);
  const docs = selectConcallDocs(html);
  const calls = [];
  let fetched = 0;
  for (const doc of docs) {
    if (calls.length >= 2 || fetched >= 3) break;
    fetched += 1;
    const kind = doc.kind === 'ppt' ? 'presentation' as const : 'transcript' as const;
    const text = await filingText(doc.url);
    const mined = text ? mineProse(doc.kind === 'ppt' ? loosenSlides(text) : text) : null;
    const summary = mined?.summary && !isFilingError(mined.summary) ? mined.summary : '';
    if (!summary) continue;
    calls.push({
      period: doc.period,
      url: doc.url,
      eventDate: mined?.eventDate ?? null,
      summary,
      highlights: mined?.highlights ?? [],
      ...(mined?.financials?.length ? { financials: mined.financials } : {}),
      ...(mined?.outlook?.length ? { outlook: mined.outlook } : {}),
      ...(mined?.risks?.length ? { risks: mined.risks } : {}),
      swot: mined?.swot ?? { willDo: [], willEndure: [], strengths: [], weaknesses: [], opportunities: [], threats: [] },
      tone: mined?.tone ?? 'mixed',
      kind,
      pptUrl: doc.pptUrl ?? null,
      recUrl: doc.recUrl ?? null,
    });
  }
  if (!calls.length && docs[0]) {
    const doc = docs[0];
    calls.push({
      period: doc.period,
      url: doc.url,
      eventDate: null,
      summary: '',
      highlights: [],
      swot: { willDo: [], willEndure: [], strengths: [], weaknesses: [], opportunities: [], threats: [] },
      tone: 'mixed' as const,
      kind: doc.kind === 'ppt' ? 'presentation' as const : 'transcript' as const,
      pptUrl: doc.pptUrl ?? null,
      recUrl: doc.recUrl ?? null,
    });
  }
  const withText = calls.filter((c) => c.summary);
  const annualLink = parseAnnualLink(html);
  const ratingLink = parseRatingLink(html);
  const body = {
    symbol,
    name: pageName(html, symbol),
    checkedAt: new Date().toISOString(),
    readAt: withText.length ? new Date().toISOString() : null,
    latest: withText[0] ?? null,
    prior: withText[1] ?? null,
    calls,
    annual: annualLink ? { label: annualLink.label, url: annualLink.url, year: annualLink.year, summary: '', highlights: [] } : null,
    rating: ratingLink ? { label: ratingLink.label, url: ratingLink.url, date: ratingLink.date, action: 'update', summary: '' } : null,
    announcements: parseAnnouncements(html).map((a) => ({ ...a, summary: a.title })),
    impacts: [],
    newsMatches: [],
    transcriptUrl: docs.find((d) => d.kind === 'transcript')?.url ?? docs[0]?.url ?? null,
  };
  if (!calls.length && !body.announcements.length && !body.annual) {
    return concallJson({ error: 'no concall on file' }, 404);
  }
  concallCache.set(symbol, { at: Date.now(), body });
  return concallJson(body);
}

// Peer comparison for one NSE symbol, served from the macro function so the
// deployment stays inside the 12-function cap.
//
// GET /api/macro?peers=BOSCHLTD
// GET /api/macro?suggest=return%20on%20equity




const PEERS_UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0 Safari/537.36';
const PEERS_SYM = /^[A-Z0-9&-]{1,20}$/;
const PEERS_TTL = 6 * 3600 * 1000;
const SCREENER_ENV = (globalThis as { process?: { env?: Record<string, string | undefined> } }).process?.env ?? {};
const SCREENER_COOKIE = (SCREENER_ENV.SCREENER_COOKIE ?? SCREENER_ENV.SCREENER_SESSION ?? '').trim();
const SCREENER_COOKIE_HEADER = SCREENER_COOKIE
  ? (SCREENER_COOKIE.includes('=') ? SCREENER_COOKIE : `sessionid=${SCREENER_COOKIE}`)
  : '';

/** The full key-points modal is gated. When a session cookie is configured,
 *  read it server-side so every stock gets the complete note, not a heading. */
async function fullKeyPoints(html: string): Promise<string | null> {
  if (!SCREENER_COOKIE) return null;
  const link = html.match(/data-url="(\/wiki\/company\/\d+\/commentary[^"]*)"/i);
  if (!link) return null;
  try {
    const res = await fetch(`https://www.screener.in${link[1]}`, {
      headers: {
        'User-Agent': PEERS_UA,
        Accept: 'text/html,application/xhtml+xml',
        Referer: 'https://www.screener.in/',
        Cookie: SCREENER_COOKIE_HEADER,
      },
      signal: AbortSignal.timeout(12_000),
    });
    if (!res.ok) return null;
    const page = await res.text();
    if (/<title>\s*Register\b/i.test(page) || /id="id_username"/.test(page)) return null;
    const inner = divInner(page, 'commentary') ?? divInner(page, 'modal-content') ?? divInner(page, 'modal-body');
    const clean = inner ? sanitizeBrief(inner) : '';
    return clean.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().length >= 120 ? clean : null;
  } catch {
    return null;
  }
}

type PeersBody = PeerComparison & {
  profile: CompanyProfile;
  view?: 'consolidated' | 'standalone';
};

// Sent when the company page is readable but #peers is not. The About section
// rides on the same response, so it must not be swallowed by a 404 here.
const EMPTY_PEERS: PeerComparison = {
  companyId: null,
  nameHeader: 'Company',
  broad: null,
  industry: null,
  columns: [],
  rows: [],
  medianLabel: 'Median',
  median: [],
};

const pageCache = new Map<string, { at: number; body: PeersBody }>();

/** Serverless instances live long enough for per-symbol caches to grow without
 *  bound — evict the oldest entries past a fixed ceiling (issues.md D5). */
function capCache(cache: Map<string, { at: number }>, max: number): void {
  if (cache.size <= max) return;
  const oldest = [...cache.entries()].sort((a, b) => a[1].at - b[1].at);
  for (let i = 0; i < cache.size - max; i++) cache.delete(oldest[i][0]);
}
const PAGE_CACHE_MAX = 500;
const READ_CACHE_MAX = 300;

const DOCUMENTS_TTL = 6 * 3600 * 1000;
const documentsCache = new Map<string, { at: number; body: unknown }>();

function peersJson(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json',
      'Cache-Control': 'no-store, max-age=0',
      'Access-Control-Allow-Origin': '*',
    },
  });
}

// Screener renamed a few NSE tickers (ICICI Pru Life -> ICICILIFE, Maharashtra
// Scooters -> BAJAJNIV, HEG -> HEGRAPHITE, Tata Motors -> TMCV, Novartis India
// -> EVONILE, Shukra Pharma -> SHUKRAMED). Keep the symbol lookup working for
// the ratings/documents readers. Keep in sync with scripts/ci/score-inputs.ts.
const SCREENER_SYMBOL_ALIASES: Record<string, string> = {
  ICICIPRULI: 'ICICILIFE',
  MAHSCOOTER: 'BAJAJNIV',
  HEG: 'HEGRAPHITE',
  TATAMOTORS: 'TMCV',
  NOVARTIND: 'EVONILE',
  SHUKRAPHAR: 'SHUKRAMED',
};

async function companyHtml(
  symbol: string,
  view: 'consolidated' | 'standalone' = 'consolidated',
): Promise<string | null> {
  const key = symbol.trim().toUpperCase();
  const alias = SCREENER_SYMBOL_ALIASES[key];
  const candidates = alias ? [key, alias] : [key];
  const views =
    view === 'standalone' ? ['standalone', 'consolidated'] : ['consolidated', 'standalone'];
  for (const candidate of candidates) {
    const encoded = encodeURIComponent(candidate);
    for (const targetView of views) {
      const url =
        targetView === 'consolidated'
          ? `https://www.screener.in/company/${encoded}/consolidated/`
          : `https://www.screener.in/company/${encoded}/`;
      try {
        const res = await fetch(url, {
          headers: { 'User-Agent': PEERS_UA, Accept: 'text/html' },
          signal: AbortSignal.timeout(20_000),
        });
        if (!res.ok) continue;
        const html = await res.text();
        // The About section and the peer table come from the same page, but
        // either can be missing on its own. Take the page when it has either.
        if (
          html.includes('id="peers"') ||
          html.includes('class="company-profile"') ||
          html.includes('id="quarterly-shp"')
        ) {
          return html;
        }
      } catch {
        // try the other consolidation view
      }
    }
  }
  return null;
}

async function suggest(q: string): Promise<Response> {
  const term = q.replace(/[^\w\s./%+-]/g, ' ').trim().slice(0, 60);
  if (term.length < 2) return peersJson([]);
  try {
    const res = await fetch(`https://www.screener.in/api/ratio/search/?q=${encodeURIComponent(term)}`, {
      headers: { 'User-Agent': PEERS_UA, Accept: 'application/json' },
      signal: AbortSignal.timeout(8_000),
    });
    if (!res.ok) return peersJson([]);
    const data = (await res.json()) as { name?: string; description?: string; unit?: string }[];
    const out = (Array.isArray(data) ? data : [])
      .filter((r) => typeof r?.name === 'string')
      .slice(0, 8)
      .map((r) => ({ name: r.name as string, description: r.description ?? '', unit: r.unit ?? '' }));
    return peersJson(out);
  } catch {
    return peersJson([]);
  }
}

const FINOLOGY_TTL = 6 * 3600 * 1000;
const finologyCache = new Map<string, { at: number; body: FinologyNote }>();

interface FinologyNote {
  symbol: string;
  html: string;
  summaryHtml: string;
  briefHtml: string;
  sourceUrl: string;
  asOf: string;
}

function escapeHtmlText(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function inlineMarkdown(s: string): string {
  let text = escapeHtmlText(s);
  text = text.replace(/\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/g, (_m, label: string, url: string) => {
    return `<a href="${url}" target="_blank" rel="noopener noreferrer">${label}</a>`;
  });
  text = text.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
  // Source prose occasionally runs words together around a bold name or a
  // full stop ("Mumbai.As", "market,**BSE**provides"). Restore the spaces in
  // text nodes only, never inside an href or tag name.
  text = text.replace(/(^|>)([^<]*)(?=<|$)/g, (_m, open: string, body: string) =>
    open + body.replace(/([.,;:])(?=[A-Z])/g, '$1 '),
  );
  text = text.replace(/([.,;:])(<strong>)/g, '$1 $2');
  text = text.replace(/<\/(strong)>(?=[A-Za-z0-9])/g, '</$1> ');
  return text;
}

function markdownToHtml(markdown: string): string {
  const lines = markdown.replace(/\r/g, '').split('\n');
  const out: string[] = [];
  let inList = false;
  const closeList = () => {
    if (inList) {
      out.push('</ul>');
      inList = false;
    }
  };

  for (const raw of lines) {
    const line = raw.trimEnd();
    if (!line.trim()) {
      closeList();
      continue;
    }
    if (/^\[\]\(/.test(line.trim()) || /^---+$/.test(line.trim())) continue;
    if (/finology|screener\.in/i.test(line)) continue;
    const heading = line.match(/^(#{2,6})\s+(.*)$/);
    if (heading) {
      closeList();
      const tag = heading[1].length >= 4 ? 'h4' : 'h3';
      out.push(`<${tag}>${inlineMarkdown(heading[2])}</${tag}>`);
      continue;
    }
    const bullet = line.match(/^\s*[-*]\s+(.*)$/);
    if (bullet) {
      if (!inList) {
        out.push('<ul>');
        inList = true;
      }
      out.push(`<li>${inlineMarkdown(bullet[1])}</li>`);
      continue;
    }
    closeList();
    out.push(`<p>${inlineMarkdown(line)}</p>`);
  }
  closeList();
  return out.join('').replace(/<p>\s*<\/p>/g, '');
}

function trimFinologyFooter(markdown: string): string {
  const stop = markdown.search(
    /\n(?:\*\*)?(?:Sources\s*&\s*References|References)(?:\*\*)?\s*\n|\nWant to filter out|\nThe information presented above|\nThe best stock screening|\nFinology®|\nCopyright ©|\nSEBI Registration|\nHow to Use/i,
  );
  return stop > 0 ? markdown.slice(0, stop) : markdown;
}

function extractFinologySection(markdown: string): string | null {
  const heading = /^##\s+.*Business Overview.*Financial Analysis.*$/im.exec(markdown);
  if (!heading) return null;
  const start = heading.index + heading[0].length;
  const rest = markdown.slice(start);
  const next = rest.slice(1).search(/\n##\s+/);
  const body = trimFinologyFooter((next >= 0 ? rest.slice(0, next + 1) : rest).slice(0, 45000));
  const html = markdownToHtml(body).trim();
  return html.length >= 100 ? html : null;
}

function extractFinologyBrief(markdown: string): string {
  const heading = /^#{3,6}\s+Brief about .*$/im.exec(markdown);
  if (!heading) return '';
  const start = heading.index + heading[0].length;
  const rest = markdown.slice(start);
  const next = rest.slice(1).search(/\n#{2,6}\s+/);
  const body = (next >= 0 ? rest.slice(0, next + 1) : rest).slice(0, 24000);
  return markdownToHtml(body).trim();
}

/** Some newer Finology pages skip the dedicated Business Overview heading and
 *  open straight into the company description. Keep that public prose rather
 *  than returning an empty profile. */
function extractFinologyFallback(markdown: string): string | null {
  const marker = markdown.indexOf('Markdown Content:');
  let body = marker >= 0 ? markdown.slice(marker + 'Markdown Content:'.length) : markdown;
  const end = body.search(/\n(?:\*\*Awards and Accreditations\*\*|Awards and Accreditations|#{2,6}\s+)/);
  if (end > 0) body = body.slice(0, end);
  const html = markdownToHtml(trimFinologyFooter(body).slice(0, 30000)).trim();
  return looksLikeProse(html) ? html : null;
}

/** Reject navigation chrome that the reader puts before the real article. */
function looksLikeProse(html: string): boolean {
  const text = innerText(html);
  if (text.length < 100) return false;
  if (/(?:ticker\.finology\.in|https?:\/\/)/i.test(text)) return false;
  if (/^\s*(?:Home|Market|IPO|Screener|Bundles|Super Investors|Sector|Discover)\b/i.test(text)) return false;
  const words = text.split(/\s+/).filter(Boolean).length;
  if (words < 12) return false;
  const stops = (text.match(/[.!?](?:\s|$)/g) ?? []).length;
  return stops >= 2;
}

/** Several pages leave the "Brief about" block empty but still publish a full
 *  company-profile article under a "Share Price ... Company Profile" heading.
 *  Use that article, and its "About" subsection for the card summary. */
function extractFinologyArticle(markdown: string): { html: string; aboutHtml: string } | null {
  const heading = /^##\s+.*Share Price.*(?:Company Profile|Company Analysis|Financials).*$/im.exec(markdown);
  if (!heading) return null;
  const rest = markdown.slice(heading.index + heading[0].length);
  const stop = rest.search(/\n##\s+(?:Frequently Asked|FAQs?\b|Disclaimer|Related|Trending|Latest|Popular|More )/i);
  const body = trimFinologyFooter((stop > 0 ? rest.slice(0, stop) : rest).slice(0, 45000));
  const html = markdownToHtml(body).trim();
  if (!looksLikeProse(html)) return null;

  const aboutHeading = /^###\s+About\s+.*$/im.exec(body);
  if (aboutHeading) {
    const after = body.slice(aboutHeading.index + aboutHeading[0].length);
    const next = after.search(/\n#{2,4}\s+/);
    const aboutBody = (next > 0 ? after.slice(0, next) : after).slice(0, 14000);
    const about = markdownToHtml(aboutBody).trim();
    if (looksLikeProse(about)) return { html, aboutHtml: about };
  }
  return { html, aboutHtml: companyParagraphs(html) };
}

/** Build the profile payload from one anonymous page read. Shared by the live
 *  endpoint and the nightly profile collector. */
export function buildFinologyNote(
  symbol: string,
  markdown: string,
): Pick<FinologyNote, 'html' | 'summaryHtml' | 'briefHtml' | 'asOf'> | null {
  const standard = extractFinologySection(markdown);
  const generic = standard ? null : extractFinologyFallback(markdown);
  const article = standard || generic ? null : extractFinologyArticle(markdown);
  const html = standard ?? generic ?? article?.html ?? null;
  if (!html) return null;
  return {
    html,
    summaryHtml: standard || generic ? firstParagraphs(html) : article?.aboutHtml || firstParagraphs(html),
    briefHtml: extractFinologyBrief(markdown),
    asOf: new Date().toISOString(),
  };
}

function firstParagraphs(html: string, maxChars = 700): string {
  const paras = [...html.matchAll(/<p>[\s\S]*?<\/p>/gi)].map((m) => m[0]);
  const out: string[] = [];
  let length = 0;
  for (const para of paras) {
    if (!para.trim()) continue;
    out.push(para);
    length += para.replace(/<[^>]+>/g, '').length;
    if (length >= maxChars || out.length >= 2) break;
  }
  return out.join('');
}

/** Skip "Welcome to this analysis page" intros and start at the company. */
function companyParagraphs(html: string, maxChars = 800): string {
  const paras = [...html.matchAll(/<p>[\s\S]*?<\/p>/gi)].map((m) => m[0]);
  const out: string[] = [];
  let length = 0;
  for (const para of paras) {
    const text = para.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
    if (!text) continue;
    if (/^(?:welcome to|this page|the page|read on|in this section|explore |note:)/i.test(text)) continue;
    if (/price chart on this page|15-minute delay|data with a \d+-minute/i.test(text)) continue;
    out.push(para);
    length += text.length;
    if (length >= maxChars || out.length >= 2) break;
  }
  return out.length ? out.join('') : firstParagraphs(html, maxChars);
}

/** Full Business Overview + Financial Analysis from Finology's public page.
 *  Fetched anonymously through the reader proxy, never with a user's session. */
async function fetchFinologyMarkdown(symbol: string): Promise<string | null> {
  const res = await fetch(`https://r.jina.ai/https://ticker.finology.in/company/${encodeURIComponent(symbol)}`, {
    headers: { 'User-Agent': PEERS_UA, Accept: 'text/plain' },
    signal: AbortSignal.timeout(20_000),
  });
  if (!res.ok) return null;
  return res.text();
}

/** Only the shareholding section, so the pledge table arrives without the
 *  whole 900 KB page. The reader translates the section to HTML; a narrow CSS
 *  target keeps the response small and stable. */
async function fetchFinologyPledgeHtml(symbol: string): Promise<string | null> {
  const res = await fetch(`https://r.jina.ai/https://ticker.finology.in/company/${encodeURIComponent(symbol)}`, {
    headers: {
      'User-Agent': PEERS_UA,
      Accept: 'text/html',
      'X-Return-Format': 'html',
      'X-Target-Selector': '#mainContent_DivShp',
    },
    signal: AbortSignal.timeout(20_000),
  });
  if (!res.ok) return null;
  return res.text();
}

const PROFILE_ARTIFACT_TTL = 30 * 60 * 1000;
const PROFILE_ARTIFACT_FRESH = 30 * 24 * 3600 * 1000;

interface ProfileArtifactEntry extends FinologyNote {
  fetchedAt?: string;
}

interface ProfileArtifact {
  generatedAt: string;
  data?: Record<string, ProfileArtifactEntry>;
}

let profileArtifactCache: { at: number; data: Record<string, ProfileArtifactEntry> } | null = null;

async function artifactProfile(request: Request, symbol: string): Promise<ProfileArtifactEntry | null> {
  if (profileArtifactCache && Date.now() - profileArtifactCache.at < PROFILE_ARTIFACT_TTL) {
    return profileArtifactCache.data[symbol] ?? null;
  }
  try {
    const origin = new URL(request.url).origin;
    const res = await fetch(`${origin}/data/company-profiles.json`, {
      headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(6_000),
    });
    if (!res.ok) return null;
    const json = (await res.json()) as ProfileArtifact;
    const data = json?.data && typeof json.data === 'object' ? json.data : {};
    profileArtifactCache = { at: Date.now(), data };
    return data[symbol] ?? null;
  } catch {
    return null;
  }
}

async function finologyResponse(request: Request): Promise<Response> {
  const symbol = (new URL(request.url).searchParams.get('profile') ?? '').trim().toUpperCase();
  if (!PEERS_SYM.test(symbol)) return peersJson({ error: 'missing or invalid symbol' }, 400);

  const hit = finologyCache.get(symbol);
  if (hit && Date.now() - hit.at < FINOLOGY_TTL) return peersJson(hit.body);

  const artifact = await artifactProfile(request, symbol);
  const artifactAge = artifact ? Date.now() - Date.parse(artifact.asOf) : Number.POSITIVE_INFINITY;
  if (artifact?.html && Number.isFinite(artifactAge) && artifactAge < PROFILE_ARTIFACT_FRESH) {
    finologyCache.set(symbol, { at: Date.now(), body: artifact });
    capCache(finologyCache, PAGE_CACHE_MAX);
    return peersJson(artifact);
  }

  const cacheAndReturn = (body: FinologyNote): Response => {
    finologyCache.set(symbol, { at: Date.now(), body });
    capCache(finologyCache, PAGE_CACHE_MAX);
    return peersJson(body);
  };

  try {
    const markdown = await fetchFinologyMarkdown(symbol);
    const note = markdown ? buildFinologyNote(symbol, markdown) : null;
    if (note) {
      return cacheAndReturn({
        symbol,
        ...note,
        sourceUrl: `https://ticker.finology.in/company/${symbol}`,
      });
    }
  } catch {
    // fall through to the company page
  }

  // No usable profile block on Finology (some pages leave it blank). The
  // company page's public About section covers the same ground anonymously.
  try {
    const html = await companyHtml(symbol);
    if (html) {
      const profile = parseCompanyProfile(html);
      const about = profile.aboutHtml.trim();
      const points = profile.pointsHtml.trim();
      if (about || points) {
        const body = `${about}${points}`;
        return cacheAndReturn({
          symbol,
          html: body,
          summaryHtml: firstParagraphs(about || points, 800),
          briefHtml: '',
          sourceUrl: `https://www.screener.in/company/${encodeURIComponent(symbol)}/`,
          asOf: new Date().toISOString(),
        });
      }
    }
  } catch {
    // keep the stale artifact below rather than blanking a known profile
  }

  if (artifact?.html) {
    finologyCache.set(symbol, { at: Date.now(), body: artifact });
    capCache(finologyCache, PAGE_CACHE_MAX);
    return peersJson(artifact);
  }
  return peersJson({ error: 'No company profile for this symbol' }, 404);
}

async function peersResponse(request: Request): Promise<Response> {
  const url = new URL(request.url);
  const q = url.searchParams.get('suggest');
  if (q != null) return suggest(q);

  const symbol = (url.searchParams.get('peers') ?? '').trim().toUpperCase();
  if (!PEERS_SYM.test(symbol)) {
    return peersJson({ error: 'missing or invalid symbol' }, 400);
  }

  const rawView = (url.searchParams.get('view') ?? '').trim().toLowerCase();
  const view: 'consolidated' | 'standalone' = rawView === 'standalone' ? 'standalone' : 'consolidated';
  const cacheKey = `${symbol}:${view}`;
  const hit = pageCache.get(cacheKey);
  if (hit && Date.now() - hit.at < PEERS_TTL) return peersJson(hit.body);

  const html = await companyHtml(symbol, view);
  if (!html) return peersJson({ error: 'company page unavailable' }, 404);

  const profile = parseCompanyProfile(html);
  const fullPoints = await fullKeyPoints(html);
  if (fullPoints) {
    const current = profile.pointsHtml.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
    const next = fullPoints.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
    if (next.length > current.length) profile.pointsHtml = fullPoints;
    profile.noteGated = false;
  }
  const parsed = parsePeerComparison(html);
  if (!parsed) {
    // The About section does not depend on the peer table. Answer with the
    // profile alone so a markup change in #peers cannot blank the company
    // note; the peer panel falls back to its own list on an empty table.
    if (!profile.aboutHtml && !profile.pointsHtml) {
      return peersJson({ error: 'peer comparison unavailable' }, 404);
    }
    const empty: PeersBody = { ...EMPTY_PEERS, profile, view };
    pageCache.set(cacheKey, { at: Date.now(), body: empty });
    capCache(pageCache, PAGE_CACHE_MAX);
    return peersJson(empty);
  }

  for (const row of parsed.rows) {
    if (row.self) row.symbol = symbol;
  }
  const body: PeersBody = { ...parsed, profile, view };
  pageCache.set(cacheKey, { at: Date.now(), body });
  capCache(pageCache, PAGE_CACHE_MAX);
  return peersJson(body);
}

// GET /api/macro?ownership=TCS
// Quarterly shareholding pattern for any covered symbol, with the promoter
// pledge series read from the anonymous Finology reader. Both fetches are
// cookie-free; the response is cached for six hours per symbol.

type OwnershipRowKey = 'promoter' | 'fii' | 'dii' | 'government' | 'public' | 'shareholders';

interface OwnershipRow {
  key: OwnershipRowKey;
  label: string;
  values: (number | null)[];
}

interface OwnershipQuarter {
  date: string;
  label: string;
}

interface PledgePoint {
  label: string;
  promoter: number | null;
  pledge: number | null;
}

export interface OwnershipInvestor {
  name: string;
  kind: 'fii' | 'dii';
  latest: number | null;
  previous: number | null;
  deltaPp: number | null;
  lastLabel: string | null;
  lastValue: number | null;
  series: { label: string; value: number }[];
  url: string | null;
}

interface OwnershipBody {
  symbol: string;
  asOf: string | null;
  quarters: OwnershipQuarter[];
  rows: OwnershipRow[];
  pledge: { value: number | null; asOf: string | null; series: PledgePoint[] };
  investors: OwnershipInvestor[];
  fetchedAt: string;
}

const OWNERSHIP_TTL = 6 * 3600 * 1000;
const OWNERSHIP_QUARTERS = 12;
const ownershipCache = new Map<string, { at: number; body: OwnershipBody }>();

const SHP_ROWS: { key: OwnershipRowKey; label: string; aliases: string[] }[] = [
  { key: 'promoter', label: 'Promoters', aliases: ['promoters'] },
  { key: 'fii', label: 'FIIs', aliases: ['fiis'] },
  { key: 'dii', label: 'DIIs', aliases: ['diis'] },
  { key: 'government', label: 'Government', aliases: ['government'] },
  { key: 'public', label: 'Public', aliases: ['public'] },
  { key: 'shareholders', label: 'No. of Shareholders', aliases: ['no. of shareholders', 'shareholders'] },
];

function shpNumber(text: string): number | null {
  const cleaned = text.replace(/%/g, '').replace(/,/g, '').trim();
  if (!cleaned || cleaned === '-' || cleaned.toLowerCase() === 'na') return null;
  const parsed = Number(cleaned);
  return Number.isFinite(parsed) ? parsed : null;
}

export function parseShareholdingPattern(html: string): { quarters: OwnershipQuarter[]; rows: OwnershipRow[] } | null {
  const start = html.lastIndexOf('id="quarterly-shp"');
  if (start < 0) return null;
  const table = html
    .slice(start)
    .match(/<table[^>]*class="[^"]*data-table[^"]*"[^>]*>[\s\S]*?<\/table>/i)?.[0];
  if (!table) return null;

  const head = table.match(/<thead>([\s\S]*?)<\/thead>/i)?.[1] ?? '';
  const allQuarters = [...head.matchAll(/<th[^>]*data-date-key="([^"]+)"[^>]*>([\s\S]*?)<\/th>/gi)].map((match) => ({
    date: match[1],
    label: cleanHtml(match[2]),
  }));
  if (!allQuarters.length) return null;
  const quarters = allQuarters.slice(-OWNERSHIP_QUARTERS);
  const drop = allQuarters.length - quarters.length;

  const body = table.match(/<tbody>([\s\S]*?)<\/tbody>/i)?.[1] ?? '';
  const found = new Map<string, (number | null)[]>();
  for (const rowMatch of body.matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/gi)) {
    const cells = [...rowMatch[1].matchAll(/<td[^>]*>([\s\S]*?)<\/td>/gi)].map((cell) => cleanHtml(cell[1]));
    if (cells.length < 2) continue;
    const label = cells[0].replace(/\s*\+\s*$/, '').trim().toLowerCase();
    found.set(label, cells.slice(1).map(shpNumber));
  }

  const rows: OwnershipRow[] = [];
  for (const row of SHP_ROWS) {
    const values = row.aliases.map((alias) => found.get(alias)).find(Boolean);
    if (!values) continue;
    rows.push({ key: row.key, label: row.label, values: values.slice(drop, drop + quarters.length) });
  }
  if (!rows.length) return null;
  return { quarters, rows };
}

/** Screener puts the numeric company id on the #company-info element. */
export function parseScreenerCompanyId(html: string): string | null {
  return html.match(/\bdata-company-id="([^"]+)"/)?.[1]?.trim() || null;
}

/**
 * Screener's investor endpoint returns { "Holder name": { "Sep 2026": "3.48", ...,
 * setAttributes: { "data-person-url": "/people/..." } } }. Turn it into a
 * quarter-aligned series and attach the latest two filing values.
 */
export function parseShareholdingInvestors(
  payload: unknown,
  kind: 'fii' | 'dii',
  quarters: string[],
): OwnershipInvestor[] {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) return [];
  const latestLabel = quarters[quarters.length - 1] ?? null;
  const previousLabel = quarters[quarters.length - 2] ?? null;
  const out: OwnershipInvestor[] = [];
  for (const [name, raw] of Object.entries(payload as Record<string, unknown>)) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) continue;
    const record = raw as Record<string, unknown>;
    const attrs =
      record.setAttributes && typeof record.setAttributes === 'object' && !Array.isArray(record.setAttributes)
        ? (record.setAttributes as Record<string, unknown>)
        : null;
    const personPath = typeof attrs?.['data-person-url'] === 'string' ? (attrs['data-person-url'] as string) : null;
    const series: { label: string; value: number }[] = [];
    for (const label of quarters) {
      const value = shpNumber(String(record[label] ?? ''));
      if (value !== null) series.push({ label, value });
    }
    if (!series.length) continue;
    const latest = latestLabel ? shpNumber(String(record[latestLabel] ?? '')) : null;
    const previous = previousLabel ? shpNumber(String(record[previousLabel] ?? '')) : null;
    const deltaPp =
      latest !== null && previous !== null ? Math.round((latest - previous) * 100) / 100 : null;
    const last = series[series.length - 1];
    out.push({
      name,
      kind,
      latest,
      previous,
      deltaPp,
      lastLabel: last.label,
      lastValue: last.value,
      series,
      url: personPath ? new URL(personPath, 'https://www.screener.in').toString() : null,
    });
  }
  const strength = (investor: OwnershipInvestor) => investor.latest ?? investor.lastValue ?? 0;
  return out.sort((a, b) => strength(b) - strength(a) || a.name.localeCompare(b.name));
}

async function screenerInvestors(
  companyId: string,
  classification: 'foreign_institutions' | 'domestic_institutions',
): Promise<unknown> {
  try {
    const res = await fetch(
      `https://www.screener.in/api/3/${encodeURIComponent(companyId)}/investors/${classification}/quarterly/`,
      {
        headers: { 'User-Agent': PEERS_UA, Accept: 'application/json' },
        signal: AbortSignal.timeout(15_000),
      },
    );
    if (!res.ok) return null;
    return (await res.json()) as unknown;
  } catch {
    return null;
  }
}

export function parsePledgeHtml(html: string): { value: number | null; asOf: string | null; series: PledgePoint[] } {
  const empty = { value: null, asOf: null, series: [] as PledgePoint[] };
  const re = /Promoter\s*Pledging/gi;
  let marker = -1;
  let match: RegExpExecArray | null;
  while ((match = re.exec(html))) marker = match.index;
  if (marker < 0) return empty;

  const table = html.slice(marker).match(/<table[^>]*>([\s\S]*?)<\/table>/i)?.[0];
  if (!table) return empty;

  const headRow =
    (table.match(/<thead>[\s\S]*?<\/thead>/i)?.[0] ?? table).match(/<tr[^>]*>([\s\S]*?)<\/tr>/i)?.[1] ?? '';
  const header = [...headRow.matchAll(/<t[hd][^>]*>([\s\S]*?)<\/t[hd]>/gi)].map((cell) =>
    cleanHtml(cell[1]).toLowerCase(),
  );
  const pledgeIndex = header.findIndex((cell) => cell.includes('pledge'));
  if (pledgeIndex < 0) return empty;
  const dateIndex = Math.max(0, header.findIndex((cell) => cell.includes('date')));
  const promoterIndex = header.findIndex((cell) => cell.includes('promoter'));

  const body = table.match(/<tbody>([\s\S]*?)<\/tbody>/i)?.[1] ?? table;
  const series: PledgePoint[] = [];
  for (const rowMatch of body.matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/gi)) {
    const cells = [...rowMatch[1].matchAll(/<td[^>]*>([\s\S]*?)<\/td>/gi)].map((cell) => cleanHtml(cell[1]));
    if (cells.length <= pledgeIndex) continue;
    const label = cells[dateIndex] ?? '';
    const pledge = shpNumber(cells[pledgeIndex]);
    if (!label || pledge === null) continue;
    series.push({
      label,
      promoter: promoterIndex >= 0 ? shpNumber(cells[promoterIndex] ?? '') : null,
      pledge,
    });
  }
  if (!series.length) return empty;
  return { value: series[0].pledge, asOf: series[0].label, series: series.slice(0, OWNERSHIP_QUARTERS) };
}

async function ownershipResponse(request: Request): Promise<Response> {
  const symbol = (new URL(request.url).searchParams.get('ownership') ?? '').trim().toUpperCase();
  if (!PEERS_SYM.test(symbol)) return peersJson({ error: 'missing or invalid symbol' }, 400);

  const hit = ownershipCache.get(symbol);
  if (hit && Date.now() - hit.at < OWNERSHIP_TTL) return peersJson(hit.body);

  try {
    const [screener, finology] = await Promise.allSettled([companyHtml(symbol), fetchFinologyPledgeHtml(symbol)]);
    if (screener.status !== 'fulfilled' || !screener.value) {
      return peersJson({ error: 'company page unavailable' }, 502);
    }
    const pattern = parseShareholdingPattern(screener.value);
    if (!pattern) return peersJson({ error: 'shareholding pattern unavailable' }, 404);
    const pledge =
      finology.status === 'fulfilled' && finology.value
        ? parsePledgeHtml(finology.value)
        : { value: null, asOf: null, series: [] };
    const quarterLabels = pattern.quarters.map((quarter) => quarter.label);
    const companyId = parseScreenerCompanyId(screener.value);
    const [fiiRaw, diiRaw] = companyId
      ? await Promise.all([
          screenerInvestors(companyId, 'foreign_institutions'),
          screenerInvestors(companyId, 'domestic_institutions'),
        ])
      : [null, null];
    const investors = [
      ...parseShareholdingInvestors(fiiRaw, 'fii', quarterLabels),
      ...parseShareholdingInvestors(diiRaw, 'dii', quarterLabels),
    ];

    const body: OwnershipBody = {
      symbol,
      asOf: pattern.quarters[pattern.quarters.length - 1]?.label ?? null,
      quarters: pattern.quarters,
      rows: pattern.rows,
      pledge,
      investors,
      fetchedAt: new Date().toISOString(),
    };
    ownershipCache.set(symbol, { at: Date.now(), body });
    capCache(ownershipCache, PAGE_CACHE_MAX);
    return peersJson(body);
  } catch (err) {
    return peersJson({ error: err instanceof Error ? err.message : 'shareholding lookup failed' }, 502);
  }
}

// GET /api/macro?mf=ETERNAL
// Monthly mutual-fund portfolio holdings for one stock, proxied and cached
// server-side so the UI never sends the reader to an external tracker.

export interface MutualFundTrackerRow {
  name: string;
  fundHouse: string | null;
  manager: string | null;
  aumCr: number | null;
  pctOfAum: number | null;
  shares: number | null;
  previousShares: number | null;
  changeShares: number | null;
  monthlyShares: { label: string; shares: number | null }[];
}

export interface MutualFundTracker {
  symbol: string;
  asOf: string | null;
  months: string[];
  fundCount: number;
  totalFunds: number;
  totalShares: number | null;
  previousTotalShares: number | null;
  changeShares: number | null;
  funds: MutualFundTrackerRow[];
  fetchedAt: string;
  source: string;
}

const RV_UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
const MF_TTL = 6 * 3600 * 1000;
const mfCache = new Map<string, { at: number; body: MutualFundTracker | null }>();
let rvIndex: { at: number; map: Map<string, number> } | null = null;

function rvNum(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

export function normalizeMutualFundTracker(
  symbol: string,
  payload: unknown,
  fetchedAt = new Date().toISOString(),
): MutualFundTracker | null {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) return null;
  const body = payload as Record<string, unknown>;
  const rawRows = Array.isArray(body.stock_data) ? body.stock_data : [];
  if (!rawRows.length) return null;
  const labels = [body.month_name_1, body.month_name_2, body.month_name_3, body.month_name_4].filter(
    (value): value is string => typeof value === 'string' && value.trim() !== '',
  );
  const rows: MutualFundTrackerRow[] = [];
  for (const raw of rawRows) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) continue;
    const row = raw as Record<string, unknown>;
    const name = typeof row.s_name1 === 'string' ? row.s_name1.trim() : '';
    if (!name) continue;
    const shares = rvNum(row.month_name_1);
    const previousShares = rvNum(row.month_name_2);
    const monthlyShares = [
      { label: typeof body.month_name_1 === 'string' ? body.month_name_1 : 'Latest', shares },
      { label: typeof body.month_name_2 === 'string' ? body.month_name_2 : 'Prev', shares: previousShares },
      { label: typeof body.month_name_3 === 'string' ? body.month_name_3 : '', shares: rvNum(row.month_name_3) },
      { label: typeof body.month_name_4 === 'string' ? body.month_name_4 : '', shares: rvNum(row.month_name_4) },
    ].filter((point) => point.label);
    if (!monthlyShares.some((point) => point.shares !== null)) continue;
    rows.push({
      name,
      fundHouse: typeof row.fund_house === 'string' && row.fund_house.trim() ? row.fund_house.trim() : null,
      manager: typeof row.fund_mgr1 === 'string' && row.fund_mgr1.trim() ? row.fund_mgr1.trim() : null,
      aumCr: rvNum(row.aum),
      pctOfAum: rvNum(row.percent_aum),
      shares,
      previousShares,
      changeShares: shares !== null && previousShares !== null ? shares - previousShares : null,
      monthlyShares,
    });
  }
  if (!rows.length) return null;
  const strength = (row: MutualFundTrackerRow) =>
    row.shares ?? row.previousShares ?? row.monthlyShares.find((point) => point.shares !== null)?.shares ?? 0;
  rows.sort((a, b) => strength(b) - strength(a) || a.name.localeCompare(b.name));
  const totalShares = rows.reduce((sum, row) => sum + (row.shares ?? 0), 0);
  const previousTotalShares = rows.reduce((sum, row) => sum + (row.previousShares ?? 0), 0);
  const hasCurrent = rows.some((row) => row.shares !== null);
  const hasPrevious = rows.some((row) => row.previousShares !== null);
  return {
    symbol: symbol.trim().toUpperCase(),
    asOf: typeof body.first_month_end === 'string' ? body.first_month_end : null,
    months: labels,
    fundCount: rows.filter((row) => row.shares !== null && row.shares > 0).length,
    totalFunds: rows.length,
    totalShares: hasCurrent ? totalShares : null,
    previousTotalShares: hasPrevious ? previousTotalShares : null,
    changeShares: hasCurrent && hasPrevious ? totalShares - previousTotalShares : null,
    funds: rows,
    fetchedAt,
    source: 'AMFI / AMC monthly portfolio disclosures',
  };
}

function rvCookieHeader(res: Response): string {
  const headerWithCookies = res.headers as Headers & { getSetCookie?: () => string[] };
  const list = typeof headerWithCookies.getSetCookie === 'function' ? headerWithCookies.getSetCookie() : [];
  return list.map((value) => value.split(';')[0]).join('; ');
}

async function rvFincode(symbol: string): Promise<number | null> {
  if (!rvIndex || Date.now() - rvIndex.at > 24 * 3600 * 1000) {
    const res = await fetch('https://www.rupeevest.com/mf_stock_portfolio/get_search_data_stock', {
      headers: {
        'User-Agent': RV_UA,
        Accept: 'application/json, text/javascript, */*; q=0.01',
        'X-Requested-With': 'XMLHttpRequest',
        Referer: 'https://www.rupeevest.com/Mutual-Fund-Holdings',
      },
      signal: AbortSignal.timeout(20_000),
    });
    if (!res.ok) return null;
    const data = (await res.json()) as {
      stock_data_search?: { fincode?: number; stock_search?: string }[];
    };
    const map = new Map<string, number>();
    for (const row of data.stock_data_search ?? []) {
      const parts = (row.stock_search ?? '').split('|').map((part) => part.trim());
      const ticker = (parts[2] ?? '').toUpperCase();
      if (ticker && typeof row.fincode === 'number') map.set(ticker, row.fincode);
    }
    rvIndex = { at: Date.now(), map };
  }
  return rvIndex.map.get(symbol) ?? null;
}

async function fetchMutualFundTracker(symbol: string): Promise<MutualFundTracker | null> {
  const fincode = await rvFincode(symbol);
  if (!fincode) return null;
  const pageUrl = `https://www.rupeevest.com/Mutual-Fund-Holdings/${fincode}`;
  const pageRes = await fetch(pageUrl, {
    headers: { 'User-Agent': RV_UA, Accept: 'text/html' },
    signal: AbortSignal.timeout(20_000),
  });
  if (!pageRes.ok) return null;
  const html = await pageRes.text();
  const csrf = html.match(/<meta name="csrf-token" content="([^"]+)"/)?.[1] ?? '';
  const cookie = rvCookieHeader(pageRes);
  const res = await fetch('https://www.rupeevest.com/mf_stock_portfolio/get_stock_detail_new', {
    method: 'POST',
    headers: {
      'User-Agent': RV_UA,
      Accept: 'application/json, text/javascript, */*; q=0.01',
      'X-Requested-With': 'XMLHttpRequest',
      'X-CSRF-Token': csrf,
      Referer: pageUrl,
      Cookie: cookie,
      'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8',
      'X-Robots-Tag': 'noindex',
    },
    body: `fincode=${fincode}`,
    signal: AbortSignal.timeout(20_000),
  });
  if (!res.ok) return null;
  const payload = await res.json();
  return normalizeMutualFundTracker(symbol, payload);
}

async function mutualFundHoldingsResponse(request: Request): Promise<Response> {
  const symbol = (new URL(request.url).searchParams.get('mf') ?? '').trim().toUpperCase();
  if (!PEERS_SYM.test(symbol)) return peersJson({ error: 'missing or invalid symbol' }, 400);
  const hit = mfCache.get(symbol);
  if (hit && Date.now() - hit.at < MF_TTL) return peersJson({ tracker: hit.body });
  try {
    const tracker = await fetchMutualFundTracker(symbol);
    mfCache.set(symbol, { at: Date.now(), body: tracker });
    capCache(mfCache, PAGE_CACHE_MAX);
    return peersJson({ tracker });
  } catch {
    return peersJson({ tracker: null, error: 'mutual fund holdings unavailable' }, 502);
  }
}

// GET /api/macro?ratios=TCS
// Financial-ratio cards from the company page: the value, the 1/3/5-year
// averages, the five-year chart series and the info-button text. The live
// section is read through the reader because the company page rejects direct
// requests from the serverless runtime; a pre-built artifact from the nightly
// scraper answers instantly when it is fresh.

type RatioUnit = 'pct' | 'x' | 'days' | 'rs' | 'cr' | 'number';

interface RatioEssential {
  key: string;
  label: string;
  value: string;
}

interface RatioCard {
  key: string;
  label: string;
  unit: RatioUnit;
  /** Sales/Profit growth charts plot rupees crore while their averages are % */
  chartUnit: RatioUnit;
  value: number | null;
  y1: number | null;
  y3: number | null;
  y5: number | null;
  /** Screener TTM figure for this ratio (growth series + top-strip ratios). */
  ttm?: number | null;
  series: { label: string; value: number }[];
  info: string | null;
  /** Finology publishes "NA" for ratios with no meaningful value. */
  na?: boolean;
  /** Chart data came from Finology's other statement view; keep TTM out so
   *  year/period figures stay consistent with the chart. */
  noTtm?: boolean;
}

interface RatiosBody {
  symbol: string;
  asOf: string | null;
  cards: RatioCard[];
  essentials: RatioEssential[];
  fetchedAt: string;
  source: 'live' | 'artifact';
  view: 'consolidated' | 'standalone';
}

interface RatiosArtifactEntry {
  symbol: string;
  asOf: string | null;
  fetchedAt: string;
  version?: number;
  view?: 'consolidated' | 'standalone';
  cards: RatioCard[];
  essentials?: RatioEssential[];
}

interface RatiosArtifact {
  generatedAt: string;
  data?: Record<string, RatiosArtifactEntry>;
}

const RATIOS_TTL = 6 * 3600 * 1000;
const RATIOS_ARTIFACT_TTL = 30 * 60 * 1000;
const RATIOS_ARTIFACT_FRESH = 45 * 24 * 3600 * 1000;
const ratiosCache = new Map<string, { at: number; body: RatiosBody }>();
let ratiosArtifactCache: { at: number; data: Record<string, RatiosArtifactEntry> } | null = null;

/** Strip tags while respecting quoted attributes: a tooltip may contain a
 *  literal `>` (for example "PE > growth") and a naive tag regex would cut
 *  the tag early and leak the rest of the tooltip into the card label. */
function stripRatioTags(html: string): string {
  let out = '';
  let index = 0;
  while (index < html.length) {
    if (html[index] === '<') {
      let quote: string | null = null;
      let cursor = index + 1;
      for (; cursor < html.length; cursor += 1) {
        const char = html[cursor];
        if (quote) {
          if (char === quote) quote = null;
        } else if (char === '"' || char === "'") {
          quote = char;
        } else if (char === '>') {
          cursor += 1;
          break;
        }
      }
      out += ' ';
      index = cursor;
    } else {
      out += html[index];
      index += 1;
    }
  }
  return out;
}

function ratioNumber(text: string): number | null {
  const cleaned = ratioText(text)
    .replace(/%/g, '')
    .replace(/,/g, '')
    .replace(/[₹]/g, '')
    .trim();
  if (!cleaned || cleaned === '-' || /^n\/?a$/i.test(cleaned)) return null;
  const match = cleaned.match(/-?\d+(?:\.\d+)?/);
  if (!match) return null;
  const parsed = Number(match[0]);
  return Number.isFinite(parsed) ? parsed : null;
}

function ratioText(value: string): string {
  return stripRatioTags(value)
    .replace(/&#x([0-9a-f]+);/gi, (_m, hex: string) => {
      const code = parseInt(hex, 16);
      return Number.isFinite(code) ? String.fromCodePoint(code) : '';
    })
    .replace(/&#(\d+);/g, (_m, dec: string) => {
      const code = Number(dec);
      return Number.isFinite(code) ? String.fromCodePoint(code) : '';
    })
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/g, "'")
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/\s+/g, ' ')
    .trim();
}

function ratioKey(label: string): string {
  return label
    .toLowerCase()
    .replace(/\+$/g, '')
    .replace(/%/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function ratioUnit(label: string, key: string): RatioUnit {
  const text = label.toLowerCase();
  if (/%/.test(text) || /\b(roe|roce|roa|npa|nim|car|margin|growth|yield|casa|payout)\b/.test(text)) return 'pct';
  if (/\bdays\b/.test(text)) return 'days';
  if (/debt ?\/? ?equity|debt to equity|price to cash flow|interest cover|peg|current ratio|quick ratio|cfo ?\/? ?pat/.test(key)) {
    return 'x';
  }
  if (/\beps\b|book value|face value/.test(text)) return 'rs';
  return 'number';
}

function ratioLabel(head: string): string {
  return ratioText(
    head
      .replace(/<span[^>]*class=['"]?infolink['"]?[\s\S]*?<\/span>/gi, ' ')
      .replace(/-->/g, ' ')
      .replace(/[↑↓]/g, ' '),
  ).replace(/\s*\+\s*$/, '');
}

function ratioInfo(head: string): string | null {
  const original = /(?:^|\s)data-original-title=(?:"([^"]*)"|'([^']*)')/i.exec(head);
  const title = /(?:^|\s)title=(?:"([^"]*)"|'([^']*)')/i.exec(head);
  const raw = (original?.[1] || original?.[2])?.trim() ? original : title;
  const value = (raw?.[1] || raw?.[2] || '').trim();
  if (!value) return null;
  return ratioText(value);
}

function ratioSeries(body: string): { label: string; value: number }[] {
  const rawValues = /data-chart_values="([^"]*)"/i.exec(body)?.[1];
  if (!rawValues) return [];
  const rawLabels = /data-chart_labels="([^"]*)"/i.exec(body)?.[1];
  try {
    const values = JSON.parse(rawValues) as unknown;
    const labels = rawLabels ? (JSON.parse(rawLabels) as unknown) : [];
    if (!Array.isArray(values)) return [];
    const labelList = Array.isArray(labels) ? labels : [];
    return values
      .map((value, index) => ({
        label: String(labelList[index] ?? index + 1).trim(),
        value: Number(value),
      }))
      .filter((point) => Number.isFinite(point.value));
  } catch {
    return [];
  }
}

/** Screener-style cards put the headline in <h2><span class="Number">X</span>,
 *  while others use <span class="h2">X</span> or <span class="h2"><span
 *  class="Number">X</span></span>. Read both shapes. */
function ratioHeadline(body: string): number | null {
  const h2 = /<h2[^>]*>([\s\S]*?)<\/h2>/i.exec(body)?.[1];
  if (h2) {
    const value = ratioNumber(h2);
    if (value !== null) return value;
  }
  const span =
    /<span[^>]*class=(?:"[^"]*\bh2\b[^"]*"|'[^']*\bh2\b[^']*')[^>]*>([\s\S]*?)<\/span>/i.exec(
      body,
    )?.[1];
  return span ? ratioNumber(span) : null;
}

export function parseFinologyEssentials(html: string): RatioEssential[] {
  const start = html.indexOf('id="mainContent_updAddRatios"');
  if (start < 0) return [];
  const end = html.indexOf('class="noteremarks"', start);
  const section = html.slice(start, end > start ? end : Math.min(html.length, start + 30000));
  const out: RatioEssential[] = [];
  for (const match of section.matchAll(
    /<div[^>]*class=(?:"[^"]*\bcompess\b[^"]*"|'[^']*\bcompess\b[^']*')[^>]*>([\s\S]*?)<\/div>/gi,
  )) {
    const block = match[1];
    const small = block.match(/<small>([\s\S]*?)<\/small>/i);
    if (!small) continue;
    const label = ratioText(small[1])
      .replace(/-->\s*$/, '')
      .replace(/\s*\+\s*$/, '')
      .trim();
    if (!label || /add your ratio/i.test(label)) continue;
    const value = block.match(/<p>([\s\S]*?)<\/p>/i)?.[1];
    const text = value ? ratioText(value) : '';
    if (!text) continue;
    out.push({ key: ratioKey(label), label, value: text });
  }
  return out;
}

export function parseFinologyRatios(
  html: string,
): { asOf: string | null; cards: RatioCard[]; essentials: RatioEssential[] } | null {
  const start = html.indexOf('id="ratios"');
  if (start < 0) return null;
  const stops = ['id="mainContent_ShareHolding"', 'id="mainContent_ProsAndCons"', '</body>']
    .map((marker) => html.indexOf(marker, start))
    .filter((index) => index > start);
  const section = html.slice(start, stops.length ? Math.min(...stops) : html.length);

  const heads = [...section.matchAll(/<h4[^>]*>[\s\S]*?<\/h4>/gi)];
  if (!heads.length) return null;

  const cards: RatioCard[] = [];
  const seen = new Set<string>();
  let asOf: string | null = null;

  for (let i = 0; i < heads.length; i += 1) {
    const head = heads[i];
    const bodyEnd = i + 1 < heads.length ? (heads[i + 1].index ?? section.length) : section.length;
    const body = section.slice((head.index ?? 0) + head[0].length, bodyEnd);
    const label = ratioLabel(head[0]);
    if (!label || label.length > 80) continue;
    const key = ratioKey(label);
    if (!key || seen.has(key)) continue;
    seen.add(key);

    const unit = ratioUnit(label, key);
    const chartUnit: RatioUnit =
      key === 'sales growth' || key === 'profit growth' || key === 'income growth' ? 'cr' : unit;
    const series = ratioSeries(body);

    let y1: number | null = null;
    let y3: number | null = null;
    let y5: number | null = null;
    for (const match of body.matchAll(
      /<span class="duration">([\s\S]*?)<\/span>\s*<span class="durationvalue">([\s\S]*?)<\/span>/gi,
    )) {
      const duration = ratioText(match[1]).toLowerCase();
      const value = ratioNumber(match[2]);
      if (duration.startsWith('1')) y1 = value;
      else if (duration.startsWith('3')) y3 = value;
      else if (duration.startsWith('5')) y5 = value;
    }

    let value = y1;
    if (value == null) value = ratioHeadline(body);
    // Growth charts plot absolute sales/profit (chartUnit cr) while their
    // averages are percentages; never mistake the last bar for a growth rate.
    if (value == null && series.length && chartUnit === unit) value = series[series.length - 1].value;
    const info = ratioInfo(head[0]);
    const na = value == null && y1 == null && y3 == null && y5 == null && !series.length;
    // A card with no number and no info is a malformed/empty tile, not a
    // ratio. Keep genuine Finology "NA" cards (PEG, EPS growth) so the page
    // still shows all eight tiles.
    if (na && !info) continue;

    if (!asOf && series.length) asOf = series[series.length - 1].label;
    cards.push({
      key,
      label,
      unit,
      chartUnit,
      value,
      y1,
      y3,
      y5,
      ttm: null,
      series,
      info,
      ...(na ? { na: true } : {}),
    });
  }

  return cards.length ? { asOf, cards, essentials: parseFinologyEssentials(html) } : null;
}

export interface ScreenerTtm {
  salesGrowth: number | null;
  profitGrowth: number | null;
  ratios: Record<string, number>;
}

/** TTM growth from the last four quarterly columns versus the prior four.
 *  Used when Screener's compounded-growth table is empty for a company. */
export function parseScreenerQuarterTtm(html: string): { salesGrowth: number | null; profitGrowth: number | null } {
  const section = html.match(/<section[^>]*id=(?:"quarters"|'quarters')[^>]*>([\s\S]*?)<\/section>/i)?.[1] ?? '';
  if (!section) return { salesGrowth: null, profitGrowth: null };
  const rows = new Map<string, (number | null)[]>();
  for (const tr of section.matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/gi)) {
    const cells = [...tr[1].matchAll(/<t[dh][^>]*>([\s\S]*?)<\/t[dh]>/gi)].map((m) => m[1]);
    if (cells.length < 5) continue;
    const label = ratioKey(ratioText(cells[0]));
    if (label !== 'sales' && label !== 'revenue' && label !== 'net profit') continue;
    if (rows.has(label)) continue;
    rows.set(label, cells.slice(1).map((cell) => ratioNumber(cell)));
  }
  const yoy = (row: (number | null)[] | undefined): number | null => {
    if (!row || row.length < 8) return null;
    const recent = row.slice(-4);
    const prior = row.slice(-8, -4);
    if (recent.some((v) => v == null) || prior.some((v) => v == null)) return null;
    const a = recent.reduce<number>((s, v) => s + (v as number), 0);
    const b = prior.reduce<number>((s, v) => s + (v as number), 0);
    if (!(b > 0)) return null;
    return Math.round(((a - b) / b) * 1000) / 10;
  };
  return {
    salesGrowth: yoy(rows.get('sales') ?? rows.get('revenue')),
    profitGrowth: yoy(rows.get('net profit')),
  };
}

/** Screener's TTM growth rows (`ranges-table`) and top-strip TTM ratios. */
export function parseScreenerTtm(html: string): ScreenerTtm {
  const out: ScreenerTtm = { salesGrowth: null, profitGrowth: null, ratios: {} };
  for (const match of html.matchAll(/<table[^>]*class=(?:"[^"]*\branges-table\b[^"]*"|'[^']*\branges-table\b[^']*')[^>]*>([\s\S]*?)<\/table>/gi)) {
    const block = match[1];
    const head = block.match(/<th[^>]*>([\s\S]*?)<\/th>/i);
    const label = head ? ratioText(head[1]).toLowerCase() : '';
    const ttmCell = block.match(/<td[^>]*>\s*TTM\s*:?\s*<\/td>\s*<td[^>]*>([\s\S]*?)<\/td>/i);
    const value = ttmCell ? ratioNumber(ttmCell[1]) : null;
    if (label.includes('sales growth')) out.salesGrowth = value;
    else if (label.includes('profit growth')) out.profitGrowth = value;
  }
  const top = html.match(/<ul[^>]*id=(?:"top-ratios"|'top-ratios')[^>]*>([\s\S]*?)<\/ul>/i)?.[1] ?? '';
  for (const item of top.matchAll(/<li[^>]*>([\s\S]*?)<\/li>/gi)) {
    const block = item[1];
    const name = block.match(/<span[^>]*class=(?:"[^"]*\bname\b[^"]*"|'[^']*\bname\b[^']*')[^>]*>([\s\S]*?)<\/span>/i)?.[1];
    if (!name) continue;
    const key = ratioKey(ratioText(name));
    const nums = [...block.matchAll(/<span[^>]*class=(?:"[^"]*\bnumber\b[^"]*"|'[^']*\bnumber\b[^']*')[^>]*>([\s\S]*?)<\/span>/gi)]
      .map((cell) => ratioNumber(cell[1]))
      .filter((value): value is number => value != null);
    if (!nums.length) continue;
    if (
      key === 'roe' ||
      key === 'roce' ||
      key === 'stock p e' ||
      key === 'p e' ||
      key === 'book value' ||
      key === 'dividend yield' ||
      key === 'debt to equity' ||
      key === 'peg'
    ) {
      out.ratios[key] = nums[0];
    }
  }
  if (out.salesGrowth == null || out.profitGrowth == null) {
    const quarterly = parseScreenerQuarterTtm(html);
    if (out.salesGrowth == null) out.salesGrowth = quarterly.salesGrowth;
    if (out.profitGrowth == null) out.profitGrowth = quarterly.profitGrowth;
  }
  return out;
}

function withScreenerTtm(cards: RatioCard[], ttm: ScreenerTtm): RatioCard[] {
  const ratios = ttm.ratios;
  const pick = (...keys: string[]): number | null => {
    for (const key of keys) {
      const value = ratios[key];
      if (value != null) return value;
    }
    return null;
  };
  return cards.map((card) => {
    if (card.noTtm) return { ...card, ttm: null };
    let value: number | null = null;
    if (card.key === 'sales growth') value = ttm.salesGrowth;
    else if (card.key === 'profit growth') value = ttm.profitGrowth;
    else if (card.key === 'roe') value = pick('roe');
    else if (card.key === 'roce') value = pick('roce');
    else if (card.key === 'debt equity' || card.key === 'debt to equity') value = pick('debt to equity');
    else if (card.key === 'stock p e' || card.key === 'p e') value = pick('stock p e', 'p e');
    else if (card.key === 'book value') value = pick('book value');
    else if (card.key === 'dividend yield') value = pick('dividend yield');
    else if (card.key === 'peg') value = pick('peg');
    return { ...card, ttm: value ?? card.ttm ?? null };
  });
}

async function screenerTtmFor(
  symbol: string,
  view: 'consolidated' | 'standalone' = 'consolidated',
): Promise<ScreenerTtm> {
  try {
    // Read the SAME statement view the page is showing so the TTM overlay
    // cannot mix a consolidated Screener figure into standalone cards.
    const encoded = encodeURIComponent(symbol);
    const url =
      view === 'consolidated'
        ? `https://www.screener.in/company/${encoded}/consolidated/`
        : `https://www.screener.in/company/${encoded}/`;
    const page = await requestText(url, 12000, HTML_HEADERS);
    if (page.ok && page.text.includes('ranges-table')) return parseScreenerTtm(page.text);
  } catch {
    // fall back to no TTM values
  }
  return { salesGrowth: null, profitGrowth: null, ratios: {} };
}

/** Finology rejects `&` in company URLs; these NSE symbols live under their
 *  SCRIP-<fincode> page instead. */
const FINOLOGY_SCRIP: Record<string, string> = {
  'ARE&M': 'SCRIP-100008',
  'GMRP&UI': 'SCRIP-305653',
  'GVT&D': 'SCRIP-122275',
  'IL&FSENGG': 'SCRIP-132907',
  'IL&FSTRANS': 'SCRIP-210277',
  'J&KBANK': 'SCRIP-132209',
  'M&M': 'SCRIP-100520',
  'M&MFIN': 'SCRIP-132720',
  'S&SPOWER': 'SCRIP-117273',
  'SURANAT&P': 'SCRIP-117530',
};

export function finologyCompanySlug(symbol: string): string {
  const key = symbol.trim().toUpperCase();
  return FINOLOGY_SCRIP[key] ?? encodeURIComponent(key);
}

export async function fetchFinologyRatiosHtml(
  symbol: string,
  consolidated = true,
): Promise<string | null> {
  try {
    const page = `https://ticker.finology.in/company/${finologyCompanySlug(symbol)}${consolidated ? '?mode=C' : ''}`;
    const res = await fetch(`https://r.jina.ai/${page}`, {
      headers: {
        'User-Agent': PEERS_UA,
        Accept: 'text/html',
        'X-Return-Format': 'html',
        'X-Target-Selector': '#mainContent_updAddRatios, #ratios',
      },
      signal: AbortSignal.timeout(20_000),
    });
    if (!res.ok) return null;
    const html = await res.text();
    return html.includes('id="ratios"') ? html : null;
  } catch {
    return null;
  }
}

/** Consolidated Finology pages can render empty/zero tiles for companies
 *  that only publish standalone accounts; treat those as unusable so the
 *  caller retries the standalone page instead of serving zeros. */
export function hasUsableFinologyRatios(
  parsed: NonNullable<ReturnType<typeof parseFinologyRatios>>,
): boolean {
  const positive = (value: string | undefined): boolean => {
    if (!value) return false;
    const m = value.replace(/,/g, '').match(/-?\d+(?:\.\d+)?/);
    return Boolean(m && Number(m[0]) > 0);
  };
  if (!parsed.essentials.some((e) => /market cap/.test(e.key) && positive(e.value))) {
    return false;
  }
  // Some consolidated pages render the same placeholder value in every ratio
  // tile (e.g. ENRIN's empty consolidated view) — reject that as unusable.
  const core = ['sales growth', 'profit growth', 'roe', 'roce']
    .map((key) => parsed.cards.find((c) => c.key === key)?.value)
    .filter((v): v is number => v != null && Number.isFinite(v));
  if (core.length >= 2 && new Set(core.map((v) => v.toFixed(2))).size === 1 && core.every((v) => v > 0)) {
    return false;
  }
  if (parsed.essentials.some((e) => /market cap|p e|book value|eps/.test(e.key) && positive(e.value))) {
    return true;
  }
  return parsed.cards.some(
    (c) => (c.value != null && c.value !== 0) || c.series.some((p) => p.value !== 0),
  );
}

type FinologyRatiosParsed = NonNullable<ReturnType<typeof parseFinologyRatios>>;
type FinologyRatioCard = FinologyRatiosParsed['cards'][number];

/** A card is chart-worthy when it carries a multi-year non-zero series. */
export function hasFinologyChartData(card: FinologyRatioCard | undefined): boolean {
  if (!card || card.series.length < 3) return false;
  return card.series.some((point) => Number.isFinite(point.value) && point.value !== 0);
}

/** True when enough of the core ratio cards have real multi-year charts. */
export function hasUsableFinologyCharts(parsed: FinologyRatiosParsed): boolean {
  return ['sales growth', 'profit growth', 'roe', 'roce'].filter((key) =>
    hasFinologyChartData(parsed.cards.find((card) => card.key === key)),
  ).length >= 2;
}

/**
 * Some companies' consolidated Finology page renders just a stub chart (GVT&D
 * shows a single 2010 bar) while the default Finology company page carries the
 * full 5-year ratio charts. Keep the consolidated essentials/values, but take
 * missing/stub ratio charts from the fallback parse.
 */
export function mergeFinologyChartFallback(
  primary: FinologyRatiosParsed,
  fallback: FinologyRatiosParsed,
): FinologyRatiosParsed {
  const fallbackByKey = new Map(fallback.cards.map((card) => [card.key, card]));
  const merged: FinologyRatioCard[] = primary.cards.map((card) => {
    const alt = fallbackByKey.get(card.key);
    if (!alt) return card;
    const useAltChart = hasFinologyChartData(alt) && !hasFinologyChartData(card);
    if (useAltChart) return { ...alt, ttm: null, noTtm: true };
    if (card.value == null && alt.value != null && !hasFinologyChartData(alt)) {
      return { ...card, value: alt.value, y1: card.y1 ?? alt.y1, y3: card.y3 ?? alt.y3, y5: card.y5 ?? alt.y5 };
    }
    return card;
  });
  const known = new Set(merged.map((card) => card.key));
  for (const card of fallback.cards) {
    if (!known.has(card.key) && card.series.length >= 2) merged.push(card);
  }
  const asOf =
    fallback.asOf && (!primary.asOf || fallback.asOf > primary.asOf) ? fallback.asOf : primary.asOf;
  return { ...primary, cards: merged, asOf };
}

/** Fetch the requested statement view only. Never borrow the other view's
 *  cards or charts: a mixed-basis card is worse than no chart. */
async function fetchFinologyRatiosForView(
  symbol: string,
  view: 'consolidated' | 'standalone',
): Promise<FinologyRatiosParsed | null> {
  const html = await fetchFinologyRatiosHtml(symbol, view === 'consolidated');
  const parsed = html ? parseFinologyRatios(html) : null;
  return parsed && hasUsableFinologyRatios(parsed) ? parsed : null;
}

async function artifactRatios(request: Request, symbol: string): Promise<RatiosArtifactEntry | null> {
  if (ratiosArtifactCache && Date.now() - ratiosArtifactCache.at < RATIOS_ARTIFACT_TTL) {
    return ratiosArtifactCache.data[symbol] ?? null;
  }
  try {
    const origin = new URL(request.url).origin;
    const res = await fetch(`${origin}/data/finology-ratios.json`, {
      headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(6_000),
    });
    if (!res.ok) return null;
    const json = (await res.json()) as RatiosArtifact;
    const data = json?.data && typeof json.data === 'object' ? json.data : {};
    ratiosArtifactCache = { at: Date.now(), data };
    return data[symbol] ?? null;
  } catch {
    return null;
  }
}

interface PerplexityArtifact {
  data?: Record<string, Record<string, unknown>>;
}

let perplexityArtifactCache: { at: number; data: Record<string, Record<string, unknown>> } | null = null;
const perplexityCache = new Map<string, { at: number; body: Record<string, unknown> }>();
// Per-ticker rows change daily, and the artifact can be replaced during the
// day. Keep this short so a refreshed snapshot is visible without a 30-minute
// stale window; the parsed artifact itself is still cached for 10 minutes.
const PERPLEXITY_TTL = 5 * 60 * 1000;
const PERPLEXITY_ARTIFACT_TTL = 10 * 60 * 1000;
const OG_IMAGE_TTL = 24 * 3600 * 1000;
const ogImageCache = new Map<string, { at: number; image: string | null }>();

async function artifactPerplexity(
  request: Request,
  symbol: string,
): Promise<Record<string, unknown> | null> {
  if (perplexityArtifactCache && Date.now() - perplexityArtifactCache.at < PERPLEXITY_ARTIFACT_TTL) {
    return perplexityArtifactCache.data[symbol] ?? null;
  }
  // Data artifacts are synced from the automation-data branch to our own
  // server's /data directory by the deploy workflow. Keep the bundled copy as
  // a fallback for local dev/Vercel builds.
  const origin = new URL(request.url).origin;
  const urls = [
    `${origin}/data/perplexity-finance.json`,
    `${origin}/perplexity-finance.json`,
  ];
  for (const url of urls) {
    try {
      const res = await fetch(url, {
        headers: { Accept: 'application/json' },
        signal: AbortSignal.timeout(8_000),
      });
      if (!res.ok) continue;
      const ct = res.headers.get('content-type') ?? '';
      if (ct.includes('text/html')) continue;
      const json = (await res.json()) as PerplexityArtifact;
      const data = json?.data && typeof json.data === 'object' ? json.data : {};
      if (!Object.keys(data).length) continue;
      perplexityArtifactCache = { at: Date.now(), data };
      return data[symbol] ?? null;
    } catch {
      // try the next mirror
    }
  }
  return null;
}

async function perplexityResponse(request: Request): Promise<Response> {
  const symbol = (new URL(request.url).searchParams.get('perplexity') ?? '').trim().toUpperCase();
  if (!PEERS_SYM.test(symbol)) return peersJson({ error: 'missing or invalid symbol' }, 400);
  const hit = perplexityCache.get(symbol);
  if (hit && Date.now() - hit.at < PERPLEXITY_TTL) return peersJson(hit.body);
  const row = await artifactPerplexity(request, symbol);
  if (!row) return peersJson({ error: 'not available yet', symbol }, 404);
  const body = { ...row, source: 'artifact' };
  perplexityCache.set(symbol, { at: Date.now(), body });
  capCache(perplexityCache, PAGE_CACHE_MAX);
  return peersJson(body);
}

/** Only public http(s) hosts: the image proxy must not become an SSRF hop. */
function publicHttpUrl(raw: string): URL | null {
  try {
    const url = new URL(raw);
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return null;
    if (url.username || url.password) return null;
    if (url.port && url.port !== '80' && url.port !== '443') return null;
    const host = url.hostname.toLowerCase();
    if (!host.includes('.')) return null;
    if (/^\d{1,3}(?:\.\d{1,3}){3}$/.test(host)) return null;
    if (/^\d{1,3}(?:\.\d{1,3}){3}\./.test(host)) return null;
    if (
      /(?:^|\.)(?:localhost|local|internal|home\.arpa|nip\.io|sslip\.io|xip\.io|localtest\.me|lvh\.me)$/.test(
        host,
      )
    ) {
      return null;
    }
    return url;
  } catch {
    return null;
  }
}

/** Google News RSS links hide the publisher behind a JS redirect; decode the
 *  article id through the page's batchexecute call so we can read the real
 *  article's og:image instead of the Google News logo. */
function googleNewsArticle(raw: string): { id: string; url: string } | null {
  try {
    const url = new URL(raw);
    if (!/(^|\.)news\.google\.com$/i.test(url.hostname)) return null;
    const match = url.pathname.match(/\/articles\/([^/]+)/);
    if (!match?.[1]) return null;
    return { id: match[1], url: url.toString() };
  } catch {
    return null;
  }
}

async function resolveGoogleNewsArticle(id: string, html: string): Promise<string | null> {
  const ts = /data-n-a-ts="(\d+)"/.exec(html)?.[1];
  const sig = /data-n-a-sg="([^"]+)"/.exec(html)?.[1];
  if (!ts || !sig) return null;
  const inner = [
    'garturlreq',
    [
      ['X', 'X', ['X', 'X'], null, null, 1, 1, 'US:en', null, 1, null, null, null, null, null, 0, 1],
      'X',
      'X',
      1,
      [1, 1, 1],
      1,
      1,
      null,
      0,
      0,
      null,
      0,
    ],
    id,
    Number(ts),
    sig,
  ];
  try {
    const res = await fetch('https://news.google.com/_/DotsSplashUi/data/batchexecute', {
      method: 'POST',
      headers: {
        'User-Agent': PEERS_UA,
        'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8',
      },
      body: `f.req=${encodeURIComponent(JSON.stringify([[['Fbv4je', JSON.stringify(inner), null, 'generic']]]))}`,
      signal: AbortSignal.timeout(8_000),
    });
    if (!res.ok) return null;
    const text = await res.text();
    const json = JSON.parse(text.replace(/^\)\]\}'\n\n/, '')) as unknown;
    const payload = Array.isArray(json) ? (json[0] as unknown[] | undefined)?.[2] : null;
    if (typeof payload !== 'string') return null;
    const parsed = JSON.parse(payload) as unknown;
    const resolved = Array.isArray(parsed) ? parsed[1] : null;
    return typeof resolved === 'string' ? resolved : null;
  } catch {
    return null;
  }
}

async function fetchArticleHtml(raw: string): Promise<string | null> {
  try {
    const res = await fetch(raw, {
      headers: { 'User-Agent': PEERS_UA, Accept: 'text/html,application/xhtml+xml' },
      redirect: 'follow',
      signal: AbortSignal.timeout(8_000),
    });
    if (!res.ok) return null;
    const declared = Number(res.headers.get('content-length') ?? 0);
    if (Number.isFinite(declared) && declared >= 1_500_000) return null;
    return (await res.text()).slice(0, 1_500_000);
  } catch {
    return null;
  }
}

function ogImageFromHtml(html: string, base: string): string | null {
  const patterns = [
    /<meta[^>]+property=["']og:image(?::url)?["'][^>]+content=["']([^"']+)["']/i,
    /<meta[^>]+content=["']([^"']+)["'][^>]+property=["']og:image(?::url)?["']/i,
    /<meta[^>]+name=["']twitter:image(?::src)?["'][^>]+content=["']([^"']+)["']/i,
    /<link[^>]+rel=["']image_src["'][^>]+href=["']([^"']+)["']/i,
  ];
  for (const pattern of patterns) {
    const match = html.match(pattern);
    const candidate = match?.[1] ? publicHttpUrl(new URL(match[1], base).toString()) : null;
    if (candidate) {
      // Google News serves its own logo when a publisher has no share image;
      // show our neutral fallback instead of Google branding.
      if (/(^|\.)(googleusercontent\.com|news\.google\.com)$/i.test(candidate.hostname)) continue;
      return candidate.toString();
    }
  }
  return null;
}

async function ogImageResponse(request: Request): Promise<Response> {
  const raw = (new URL(request.url).searchParams.get('ogImage') ?? '').trim();
  const target = publicHttpUrl(raw);
  if (!target) return peersJson({ error: 'invalid url' }, 400);

  const key = target.toString();
  const hit = ogImageCache.get(key);
  if (hit && Date.now() - hit.at < OG_IMAGE_TTL) return peersJson({ image: hit.image });

  let image: string | null = null;
  let pageUrl = key;
  let html: string | null = null;
  const googleNews = googleNewsArticle(key);
  if (googleNews) {
    html = await fetchArticleHtml(googleNews.url);
    const resolved = html ? await resolveGoogleNewsArticle(googleNews.id, html) : null;
    const publisher = resolved ? publicHttpUrl(resolved) : null;
    if (publisher) {
      pageUrl = publisher.toString();
      html = null;
    }
  }
  if (!html) html = await fetchArticleHtml(pageUrl);
  if (html) image = ogImageFromHtml(html, pageUrl);

  if (ogImageCache.size > 600) ogImageCache.clear();
  ogImageCache.set(key, { at: Date.now(), image });
  return peersJson({ image });
}

async function ratiosResponse(request: Request): Promise<Response> {
  const url = new URL(request.url);
  const symbol = (url.searchParams.get('ratios') ?? '').trim().toUpperCase();
  if (!PEERS_SYM.test(symbol)) return peersJson({ error: 'missing or invalid symbol' }, 400);
  const rawView = (url.searchParams.get('view') ?? '').trim().toLowerCase();
  const view: 'consolidated' | 'standalone' = rawView === 'standalone' ? 'standalone' : 'consolidated';

  const cacheKey = `${symbol}:${view}`;
  const hit = ratiosCache.get(cacheKey);
  if (hit && Date.now() - hit.at < RATIOS_TTL) return peersJson(hit.body);

  const artifact = await artifactRatios(request, symbol);
  const artifactMatches = Boolean(artifact && artifact.view === view);
  const artifactAge = artifact ? Date.now() - Date.parse(artifact.fetchedAt) : Number.POSITIVE_INFINITY;
  // Only a same-view, v3+ artifact may answer. A consolidated artifact is
  // ignored on the standalone request (and vice versa).
  if (
    artifact &&
    artifactMatches &&
    artifact.cards.length &&
    artifact.essentials?.length &&
    (artifact.version ?? 0) >= 3 &&
    Number.isFinite(artifactAge) &&
    artifactAge < RATIOS_ARTIFACT_FRESH
  ) {
    const ttm = await screenerTtmFor(symbol, view);
    const body: RatiosBody = {
      symbol,
      asOf: artifact.asOf,
      cards: withScreenerTtm(artifact.cards, ttm),
      essentials: artifact.essentials ?? [],
      fetchedAt: artifact.fetchedAt,
      source: 'artifact',
      view,
    };
    ratiosCache.set(cacheKey, { at: Date.now(), body });
    capCache(ratiosCache, PAGE_CACHE_MAX);
    return peersJson(body);
  }

  try {
    const [parsed, ttm] = await Promise.all([fetchFinologyRatiosForView(symbol, view), screenerTtmFor(symbol, view)]);
    if (!parsed) throw new Error('ratio section unavailable');
    const body: RatiosBody = {
      symbol,
      asOf: parsed.asOf,
      cards: withScreenerTtm(parsed.cards, ttm),
      essentials: parsed.essentials,
      fetchedAt: new Date().toISOString(),
      source: 'live',
      view,
    };
    ratiosCache.set(cacheKey, { at: Date.now(), body });
    capCache(ratiosCache, PAGE_CACHE_MAX);
    return peersJson(body);
  } catch (err) {
    if (artifact && artifactMatches && artifact.cards.length) {
      const ttm = await screenerTtmFor(symbol, view);
      const body: RatiosBody = {
        symbol,
        asOf: artifact.asOf,
        cards: withScreenerTtm(artifact.cards, ttm),
        essentials: artifact.essentials ?? [],
        fetchedAt: artifact.fetchedAt,
        source: 'artifact',
        view,
      };
      ratiosCache.set(cacheKey, { at: Date.now(), body });
      capCache(ratiosCache, PAGE_CACHE_MAX);
      return peersJson(body);
    }
    return peersJson({ error: err instanceof Error ? err.message : 'ratio charts unavailable' }, 502);
  }
}

// GET /api/macro?nav=118955
// Five-year NAV history for one mutual-fund scheme (AMFI NAV mirror on
// mfapi.in, unauthenticated and cookie-free). The scheme code is the AMFI
// code returned by the fund-details lookup; the series is cached for 12h.
export interface FundNavPoint {
  date: string;
  nav: number;
}

export interface FundNavHistory {
  schemeCode: number;
  schemeName: string | null;
  fundHouse: string | null;
  schemeCategory: string | null;
  points: FundNavPoint[];
  asOf: string | null;
  fetchedAt: string;
  source: string;
}

const NAV_TTL = 12 * 3600 * 1000;
const navCache = new Map<number, { at: number; body: FundNavHistory }>();

async function navResponse(request: Request): Promise<Response> {
  const raw = (new URL(request.url).searchParams.get('nav') ?? '').trim();
  if (!/^\d{1,10}$/.test(raw)) return peersJson({ error: 'missing or invalid scheme code' }, 400);
  const code = Number(raw);
  const hit = navCache.get(code);
  if (hit && Date.now() - hit.at < NAV_TTL) return peersJson(hit.body);
  try {
    const res = await fetch(`https://api.mfapi.in/mf/${code}`, {
      headers: { Accept: 'application/json', 'User-Agent': UA },
      signal: AbortSignal.timeout(15_000),
    });
    if (!res.ok) return peersJson({ error: 'nav history unavailable' }, 502);
    const payload = (await res.json()) as {
      meta?: Record<string, unknown>;
      data?: { date?: unknown; nav?: unknown }[];
    };
    const byDate = new Map<string, number>();
    for (const row of payload.data ?? []) {
      if (typeof row?.date !== 'string') continue;
      const match = /^(\d{2})-(\d{2})-(\d{4})$/.exec(row.date.trim());
      if (!match) continue;
      const nav = Number(row.nav);
      if (!Number.isFinite(nav) || nav <= 0) continue;
      byDate.set(`${match[3]}-${match[2]}-${match[1]}`, nav);
    }
    const all = [...byDate.entries()]
      .map(([date, nav]) => ({ date, nav }))
      .sort((a, b) => a.date.localeCompare(b.date));
    if (!all.length) return peersJson({ error: 'nav history unavailable' }, 404);
    const lastDate = all[all.length - 1].date;
    const cutoff = new Date(`${lastDate}T00:00:00Z`);
    cutoff.setUTCFullYear(cutoff.getUTCFullYear() - 5);
    const cutoffIso = cutoff.toISOString().slice(0, 10);
    const points = all.filter((point) => point.date >= cutoffIso).slice(-1400);
    const meta = payload.meta ?? {};
    const text = (value: unknown): string | null =>
      typeof value === 'string' && value.trim() ? value.trim() : null;
    const body: FundNavHistory = {
      schemeCode: code,
      schemeName: text(meta.scheme_name),
      fundHouse: text(meta.fund_house),
      schemeCategory: text(meta.scheme_category),
      points,
      asOf: lastDate,
      fetchedAt: new Date().toISOString(),
      source: 'AMFI NAV history (mfapi.in mirror)',
    };
    navCache.set(code, { at: Date.now(), body });
    if (navCache.size > 80) navCache.clear();
    return peersJson(body);
  } catch {
    return peersJson({ error: 'nav history unavailable' }, 502);
  }
}

// Free reader for one concall, and for a four-call industry comparison.
// The browser cannot call the reader itself: a POST that carries an Origin
// is challenged. This function calls it with no Origin header.
//
// POST /api/macro?concallAi=read     { url, excerpt? }
// POST /api/macro?concallAi=compare  { symbol, company: [2], competitors: [2] }

// Free first, keyed providers behind it. A cooldown or outage on one provider
// falls through to the next; cooling is reported only when every provider is
// cooling, so one dead endpoint does not take the reader down. Keyed providers
// are optional — set OPENAI_API_KEY / OPENROUTER_API_KEY / GEMINI_API_KEY in
// the deployment and they become the fallback.
interface AiProvider {
  kind: 'openai' | 'gemini';
  url: string;
  model: string;
  key?: string;
  label: string;
}

// Read through globalThis so this file stays type-checkable without Node
// types (the frontend tsconfig does not carry @types/node); absent at
// runtime means "no keyed providers configured".
const AI_ENV = (globalThis as { process?: { env?: Record<string, string | undefined> } }).process?.env ?? {};

function aiProviders(): AiProvider[] {
  const out: AiProvider[] = [];
  const openrouter = AI_ENV.OPENROUTER_API_KEY;
  if (openrouter) {
    // OpenRouter first when configured: the free router costs nothing, then
    // OPENROUTER_MODEL (default a small OpenAI model) as the paid fallback.
    out.push({ kind: 'openai', url: 'https://openrouter.ai/api/v1/chat/completions', model: 'openrouter/free', key: openrouter, label: 'OpenRouter free' });
    const model = (AI_ENV.OPENROUTER_MODEL ?? '').trim() || 'openai/gpt-4o-mini';
    if (model !== 'openrouter/free') {
      out.push({ kind: 'openai', url: 'https://openrouter.ai/api/v1/chat/completions', model, key: openrouter, label: 'OpenRouter' });
    }
  }
  out.push({ kind: 'openai', url: 'https://text.pollinations.ai/openai', model: 'openai', label: 'Free reader' });
  const openai = AI_ENV.OPENAI_API_KEY;
  if (openai) out.push({ kind: 'openai', url: 'https://api.openai.com/v1/chat/completions', model: 'gpt-4o-mini', key: openai, label: 'OpenAI' });
  const gemini = AI_ENV.GEMINI_API_KEY;
  if (gemini) out.push({ kind: 'gemini', url: `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${gemini}`, model: 'gemini-2.0-flash', label: 'Gemini' });
  return out;
}

const readCache = new Map<string, { at: number; brief: AiBrief }>();
const READ_TTL = 24 * 3600 * 1000;

function aiJson(body: unknown, status = 200, cache = false): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json',
      'Cache-Control': cache ? 'public, max-age=86400' : 'no-store',
      'Access-Control-Allow-Origin': '*',
    },
  });
}

function allowedFilingUrl(raw: string): boolean {
  try {
    const u = new URL(raw);
    if (u.protocol !== 'https:') return false;
    const host = u.hostname.toLowerCase();
    return host === 'bseindia.com'
      || host.endsWith('.bseindia.com')
      || host === 'nseindia.com'
      || host.endsWith('.nseindia.com')
      || host === 'screener.in'
      || host.endsWith('.screener.in');
  } catch {
    return false;
  }
}

function retrySeconds(res: Response): number {
  const n = Number(res.headers.get('retry-after'));
  if (Number.isFinite(n) && n > 0) return Math.min(90, Math.ceil(n));
  return 45;
}

async function callAiProvider(p: AiProvider, system: string, user: string, timeoutMs = 18_000): Promise<{ text: string; via: string } | { retrySec: number } | null> {
  try {
    const headers: Record<string, string> = { 'Content-Type': 'application/json', Accept: 'application/json' };
    if (p.key) headers.Authorization = `Bearer ${p.key}`;
    if (p.kind === 'openai' && p.url.includes('openrouter')) {
      headers['HTTP-Referer'] = AI_ENV.PUBLIC_ORIGIN || 'http://localhost:5173';
      headers['X-Title'] = 'TradeAlgo concall reader';
    }
    const prompt = user.slice(0, 18000);
    const body = p.kind === 'gemini'
      ? { systemInstruction: { parts: [{ text: system }] }, contents: [{ role: 'user', parts: [{ text: prompt }] }] }
      : { model: p.model, messages: [{ role: 'system', content: system }, { role: 'user', content: prompt }], stream: false };
    const res = await fetch(p.url, {
      method: 'POST',
      headers,
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(Math.max(1000, timeoutMs)),
    });
    if (res.status === 402 || res.status === 429) return { retrySec: retrySeconds(res) };
    if (!res.ok) return null;
    const json = await res.json() as {
      choices?: { message?: { content?: unknown } }[];
      candidates?: { content?: { parts?: { text?: unknown }[] } }[];
    };
    const content = p.kind === 'gemini'
      ? json.candidates?.[0]?.content?.parts?.[0]?.text
      : json.choices?.[0]?.message?.content;
    return typeof content === 'string' && content.trim() ? { text: content, via: p.label } : null;
  } catch {
    return null;
  }
}

async function freeAi(system: string, user: string, budgetMs = 28_000): Promise<{ text: string; via: string } | { retrySec: number } | null> {
  let cooling: { retrySec: number } | null = null;
  const deadline = Date.now() + budgetMs;
  for (const provider of aiProviders()) {
    const remaining = deadline - Date.now();
    if (remaining < 1200) break;
    const out = await callAiProvider(provider, system, user, Math.min(18_000, remaining));
    if (out && 'text' in out) return out;
    if (out && 'retrySec' in out) {
      cooling = cooling ? { retrySec: Math.min(cooling.retrySec, out.retrySec) } : out;
    }
    // null = hard failure (network, 5xx, unusable payload): try the next one.
  }
  return cooling;
}

function sideOf(value: unknown): CompareSide | null {
  if (!value || typeof value !== 'object') return null;
  const row = value as Record<string, unknown>;
  const symbol = typeof row.symbol === 'string' ? row.symbol.trim().toUpperCase() : '';
  if (!PEERS_SYM.test(symbol)) return null;
  const summary = typeof row.summary === 'string' ? row.summary.replace(/\s+/g, ' ').trim().slice(0, 500) : '';
  if (summary.length < 20) return null;
  const period = typeof row.period === 'string' ? row.period.slice(0, 24) : null;
  const points = Array.isArray(row.points)
    ? row.points.filter((p): p is string => typeof p === 'string').map((p) => p.replace(/\s+/g, ' ').trim().slice(0, 180)).filter((p) => p.length > 8).slice(0, 4)
    : [];
  return { symbol, period, summary, points };
}

function sides(value: unknown, n: number): CompareSide[] | null {
  if (!Array.isArray(value) || value.length !== n) return null;
  const out: CompareSide[] = [];
  for (const item of value) {
    const side = sideOf(item);
    if (!side) return null;
    out.push(side);
  }
  return out;
}

async function readAi(request: Request): Promise<Response> {
  let body: { url?: unknown; excerpt?: unknown };
  try {
    body = await request.json() as { url?: unknown; excerpt?: unknown };
  } catch {
    return aiJson({ error: 'invalid body' }, 400);
  }
  const url = typeof body.url === 'string' ? body.url.trim() : '';
  if (!allowedFilingUrl(url)) return aiJson({ error: 'unsupported filing' }, 400);
  const hit = readCache.get(url);
  if (hit && Date.now() - hit.at < READ_TTL) return aiJson(hit.brief, 200, true);

  const pdf = await filingText(url);
  const transcript = pdf ? transcriptSlice(pdf) : '';
  const excerpt = typeof body.excerpt === 'string' ? body.excerpt.replace(/\s+/g, ' ').trim().slice(0, 8000) : '';
  const source = transcript.length >= 200 ? transcript : excerpt;
  const from: AiBrief['from'] = transcript.length >= 200 ? 'transcript' : 'extract';
  if (source.length < 80) return aiJson({ error: 'transcript unreadable' }, 404);

  const reply = await freeAi(READ_SYSTEM, `Source:\n${source}`);
  if (!reply) return aiJson({ error: 'reader unavailable' }, 502);
  if ('retrySec' in reply) return aiJson({ error: 'cooling', retrySec: reply.retrySec }, 429);
  const brief = parseAiBrief(reply.text, from);
  if (!brief) return aiJson({ error: 'reader returned an unusable brief' }, 502);
  readCache.set(url, { at: Date.now(), brief });
  capCache(readCache, READ_CACHE_MAX);
  return aiJson(brief, 200, true);
}

async function compareAi(request: Request): Promise<Response> {
  let body: { company?: unknown; competitors?: unknown };
  try {
    body = await request.json() as { company?: unknown; competitors?: unknown };
  } catch {
    return aiJson({ error: 'invalid body' }, 400);
  }
  const company = sides(body.company, 2);
  const competitors = sides(body.competitors, 2);
  if (!company || !competitors) return aiJson({ error: 'need two company calls and two competitor calls' }, 400);
  if (company[0].symbol !== company[1].symbol) return aiJson({ error: 'the two company calls must be the same symbol' }, 400);
  if (competitors[0].symbol === competitors[1].symbol || competitors.some((c) => c.symbol === company[0].symbol)) {
    return aiJson({ error: 'pick two other companies' }, 400);
  }
  const reply = await freeAi(COMPARE_SYSTEM, comparePrompt(company, competitors));
  if (!reply) return aiJson({ error: 'reader unavailable' }, 502);
  if ('retrySec' in reply) return aiJson({ error: 'cooling', retrySec: reply.retrySec }, 429);
  const compared = parseAiCompare(reply.text);
  if (!compared) return aiJson({ error: 'reader returned an unusable comparison' }, 502);
  return aiJson(compared);
}

// ---- Ask: site assistant grounded in this site's own data -------------------
//
// POST /api/macro?concallAi=chat { messages: [{role, content}], symbol?, path? }
//
// Answers company questions from the nightly artifacts (analysis.json for
// verdict/ratios/peers/financials, cc/{SYM}.json for concall reads,
// shareholding.json, dependencies.json, news.json), market questions from the
// Insights/Sectors artifacts, and concept questions from the Learn curriculum
// index. Every citation is restricted to a server-built link map of this
// site's own pages and sections, so a reader can always open the exact section
// the fact came from. When the free AI reader is unavailable, factual digests
// built from the same data still answer with the same internal citations.

const CHAT_SYSTEM = [
  'You are Ask, the assistant inside TradeAlgo, a research terminal for Indian equities.',
  'Reply with JSON only, no markdown fences: {"answer":"...","sources":[{"label":"...","path":"..."}]}.',
  'Facts must come only from SITE DATA. Never invent numbers, dates, names or URLs.',
  'Answer the user\'s exact question in the first sentence with the concrete fact, figure, rank or name requested.',
  'Answer the question completely inside the chat using the concrete facts, figures and explanation from SITE DATA.',
  'Never tell the user to open a page, tab, section, chart or website to see the answer. Links are supporting citations only, never a substitute for answering in chat.',
  'For a narrow metric question, lead with that metric, its value, its period and its basis (consolidated or standalone); add prior year or TTM when SITE DATA has it. Do not replace it with a generic definition or a full company profile.',
  'For a ranking or shortlist question, name the #1 stock/sector first, then list the top names with their scores or metric values, and state the ranking rule.',
  'For a company question, cover the business, verdict/rating, valuation, key ratios, financials, model checks, management, peers, latest concall highlights and risks when present in SITE DATA.',
  'When the question names a company or sector, use that company/sector data. Do not return a Learn chapter instead of company or market data.',
  'For market mood questions, copy the exact Market read score and label from MARKET DATA; never recompute, estimate or change that score.',
  'If SITE DATA is missing or partial, say plainly what is not on file instead of guessing or redirecting.',
  'Use only paths from LINK MAP, copied exactly. Cite facts inline like [Earnings calls](/stock/LUPIN?tab=explore&section=concalls).',
  'Simple questions: 2 to 5 plain sentences. Detailed questions: short structured bullets with - lines and bold section labels.',
  'answer may use **bold**, - bullet lines and internal markdown links. Keep it under 2000 characters.',
  'sources: 1 to 4 entries copied from LINK MAP that support the answer.',
  'Describe what the site shows; never present a verdict or stance as personal advice.',
].join(' ');

export const CHAT_DISCLAIMER =
  'Disclaimer: This is only for educational purposes. Do not trade with this data; it is not investment advice.';

export function withChatDisclaimer(answer: string): string {
  const text = String(answer ?? '').trim();
  if (/educational purposes/i.test(text) && /do not trade/i.test(text)) return text;
  return text ? `${text}\n\n${CHAT_DISCLAIMER}` : CHAT_DISCLAIMER;
}

function looksLikeRedirectOnly(answer: string): boolean {
  const redirect = /\b(?:see|check|view|open|visit|refer|head to|go to|look at)\b[^.\n]{0,80}\b(?:section|page|tab|charts?|website|site|screen|insights|fundamentals|technical)\b/i;
  if (!redirect.test(answer)) return false;
  const numbers = answer.match(/\d+(?:\.\d+)?/g) ?? [];
  return numbers.length < 2 || answer.length < 180;
}

export interface ChatSource {
  label: string;
  path: string;
}

export function chatStockLinks(symbol: string): ChatSource[] {
  const sym = symbol.trim().toUpperCase();
  return [
    { label: 'Overview', path: `/stock/${sym}` },
    { label: 'Stock Insights', path: `/stock/${sym}?tab=insights` },
    { label: 'Fundamentals', path: `/stock/${sym}?tab=explore&section=fundamentals` },
    { label: 'Technical', path: `/stock/${sym}?tab=explore&section=technical` },
    { label: 'Sector news', path: `/stock/${sym}?tab=explore&section=news` },
    { label: 'Supply chain', path: `/stock/${sym}?tab=explore&section=dependencies` },
    { label: 'Earnings calls', path: `/stock/${sym}?tab=explore&section=concalls` },
    { label: 'AI Analyst', path: `/stock/${sym}?tab=explore&section=ai` },
  ];
}

/** The site's own top-level and section pages, used as the assistant's link map. */
const CHAT_GENERIC_LINKS: ChatSource[] = [
  { label: 'Market Insights', path: '/insights' },
  { label: 'Movers and sectors', path: '/insights#movers' },
  { label: 'Big money flows', path: '/insights#flows' },
  { label: 'Top ideas', path: '/insights#insights' },
  { label: 'Market news', path: '/insights#news' },
  { label: 'Strategy signals', path: '/insights#signals' },
  { label: 'Global backdrop', path: '/insights#global' },
  { label: 'Commodities', path: '/insights#macro' },
  { label: 'Screener', path: '/screener' },
  { label: 'Sectors', path: '/sectors' },
  { label: 'Compare companies', path: '/compare' },
  { label: 'Technical Charts', path: '/technical-charts' },
  { label: 'Paper Trades', path: '/paper' },
  { label: 'Learn', path: '/learn' },
];

export const CHAT_LEARN_TOPICS: { match: RegExp; label: string; path: string }[] = [
  { match: /\bconcalls?\b|earnings calls?|transcript/i, label: 'Anatomy of a stock page', path: '/learn/terminal/stock-page' },
  { match: /\brsi\b/i, label: 'RSI without the superstition', path: '/learn/charts/rsi' },
  { match: /\bmacd\b|\bbollinger\b/i, label: 'MACD and Bollinger Bands', path: '/learn/charts/macd-and-bands' },
  { match: /moving average|\bsma\b|\bema\b/i, label: 'Moving averages', path: '/learn/charts/moving-averages' },
  { match: /support|resistance/i, label: 'Trend, support and resistance', path: '/learn/charts/trend-and-levels' },
  { match: /candles?|candlestick/i, label: 'How a candle is built', path: '/learn/charts/candles' },
  { match: /\bvolume\b|\bvwap\b|relative volume/i, label: 'Volume, relative volume and VWAP', path: '/learn/charts/volume' },
  { match: /cash flow/i, label: 'Cash flow', path: '/learn/business/cash-flow' },
  { match: /annual report/i, label: 'Reading an annual report', path: '/learn/business/annual-report-reading' },
  { match: /balance sheet|three statements|p&l|profit and loss|income statement|net profit|revenue/i, label: 'Three statements, one company', path: '/learn/business/three-statements' },
  { match: /pe ratio|p\/e|\broe\b|\broce\b|ratios?|margin/i, label: 'Ratio families', path: '/learn/business/ratios' },
  { match: /valuation|intrinsic|fair value/i, label: 'Value is a range', path: '/learn/business/value-is-a-range' },
  { match: /peer|competitor/i, label: 'Peers', path: '/learn/business/peers' },
  { match: /\bfii\b|\bdii\b|foreign investor|flows/i, label: 'Evidence: grade the source', path: '/learn/terminal/evidence' },
  { match: /screener|screening/i, label: 'The screener', path: '/learn/terminal/screener' },
  { match: /fundamental/i, label: 'Fundamentals on this site', path: '/learn/terminal/fundamentals' },
  { match: /stop loss|stops/i, label: 'A stop is an instruction', path: '/learn/risk/stops' },
  { match: /position siz|how much.*(stock|invest)/i, label: 'Size from the loss', path: '/learn/risk/size' },
  { match: /drawdown/i, label: 'Drawdown', path: '/learn/risk/drawdown' },
  { match: /greeks?|delta|theta|vega/i, label: 'Greeks', path: '/learn/options/greeks' },
  { match: /options?|option strateg/i, label: 'An option is a right', path: '/learn/options/a-right' },
  { match: /futures?/i, label: 'Margin is a deposit', path: '/learn/futures/margin' },
  { match: /mutual fund|\bsip\b/i, label: 'Funds: pooled and priced daily', path: '/learn/money/funds' },
  { match: /compound/i, label: 'Compounding and returns', path: '/learn/money/compounding-and-returns' },
  { match: /order book/i, label: 'The order book, spread and depth', path: '/learn/market/the-order-book' },
  { match: /dividend/i, label: 'Corporate actions', path: '/learn/market/corporate-actions' },
  { match: /\bipo\b|listing/i, label: 'IPOs and listings', path: '/learn/market/ipos-and-listings' },
  { match: /demat|broker|exchange/i, label: 'Exchanges, brokers and depositaries', path: '/learn/market/exchanges-and-brokers' },
  { match: /backtest/i, label: 'How backtests lie', path: '/learn/systems/backtests-lie' },
];

/** Learn chapters matched by the question's topic vocabulary (no fallback). */
export function chatLearnMatches(text: string): ChatSource[] {
  const out: ChatSource[] = [];
  const seen = new Set<string>();
  for (const topic of CHAT_LEARN_TOPICS) {
    if (!topic.match.test(text) || seen.has(topic.path)) continue;
    seen.add(topic.path);
    out.push({ label: topic.label, path: topic.path });
    if (out.length >= 3) break;
  }
  return out;
}

export function chatLearnLinks(text: string): ChatSource[] {
  const out = chatLearnMatches(text);
  if (!out.length) out.push({ label: 'Glossary', path: '/learn/glossary' });
  return out;
}

export interface ChatConceptAnswer {
  answer: string;
  links: ChatSource[];
}

/**
 * Curated plain-language answers to the basic questions beginners actually
 * ask. Each pattern is anchored to a definition-style question, so a company
 * or live-data question ("What is the ROE of Infosys?") never lands here.
 */
const CHAT_CONCEPTS: { match: RegExp; answer: string; links: ChatSource[] }[] = [
  {
    match: /^(?:what(?:'s| is| are)|define|explain)\s+(?:a\s+|an\s+|the\s+)?stock market\??$/i,
    answer: 'The stock market is a regulated marketplace where investors buy and sell shares of listed companies. In India, the main exchanges are the NSE and BSE, and SEBI regulates them. Companies raise money in the primary market through an IPO; after listing, investors trade those shares with each other in the secondary market.',
    links: [{ label: 'Exchanges, brokers and depositories', path: '/learn/market/exchanges-and-brokers' }],
  },
  {
    match: /^(?:what(?:'s| is| are)|define|explain)\s+(?:a\s+|an\s+|the\s+)?(?:stock|share|equity share)\??$/i,
    answer: 'A share (or stock) is part-ownership of a company. As a shareholder you have a residual claim on the company\'s profits and assets, can receive dividends if declared, and usually get voting rights. Share prices can rise or fall, so your investment is at risk.',
    links: [{ label: 'A share is a claim on what is left', path: '/learn/business/a-share-is-a-claim' }],
  },
  {
    match: /^(?:what(?:'s| is| are)|explain|define)\s+(?:the\s+)?difference between nse and bse\??$/i,
    answer: 'NSE (National Stock Exchange) is India\'s largest exchange by trading volume and its benchmark index is the Nifty 50. BSE (Bombay Stock Exchange) is Asia\'s oldest exchange and its benchmark is the Sensex. Both are SEBI-regulated, most large companies list on both, and prices stay close because of arbitrage; your broker routes orders to the exchange automatically.',
    links: [{ label: 'Exchanges, brokers and depositories', path: '/learn/market/exchanges-and-brokers' }],
  },
  {
    match: /^(?:what(?:'s| is| are)|explain|define)\s+(?:the\s+)?nifty(?:\s*50)?\??$/i,
    answer: 'Nifty 50 is the National Stock Exchange (NSE)\'s benchmark index of 50 large, liquid Indian companies across sectors. It is a free-float market-cap weighted index and is used as a scorecard for the Indian market. You cannot buy the index directly, but you can invest through Nifty 50 index funds or ETFs.',
    links: [{ label: 'Read the mood without worshipping it', path: '/learn/terminal/insights' }],
  },
  {
    match: /^(?:what(?:'s| is| are)|explain|define)\s+(?:the\s+)?sensex\??$/i,
    answer: 'Sensex is the Bombay Stock Exchange (BSE)\'s benchmark index of 30 large, well-established Indian companies. It is a free-float market-cap weighted index and is one of India\'s oldest market barometers. You can invest in it through Sensex index funds or ETFs.',
    links: [{ label: 'Exchanges, brokers and depositories', path: '/learn/market/exchanges-and-brokers' }],
  },
  {
    match: /^(?:what(?:'s| is| are)|define|explain)\s+sebi\??$/i,
    answer: 'SEBI is the Securities and Exchange Board of India, the statutory regulator of Indian securities markets. It protects investors, regulates stock exchanges, brokers, mutual funds and intermediaries, and enforces disclosure and fair-market rules.',
    links: [{ label: 'Exchanges, brokers and depositories', path: '/learn/market/exchanges-and-brokers' }],
  },
  {
    match: /^(?:what(?:'s| is| are)|define|explain)\s+(?:a\s+|an\s+|the\s+)?demat account\??$/i,
    answer: 'A demat account holds your shares and other securities in electronic form, like a locker for investments. It is maintained by a Depository Participant (DP) connected to NSDL or CDSL. Delivery-based share purchases in India need a demat account, and a linked trading account is used to place orders.',
    links: [{ label: 'Exchanges, brokers and depositories', path: '/learn/market/exchanges-and-brokers' }],
  },
  {
    match: /^(?:what(?:'s| is| are)|define|explain)\s+(?:a\s+|an\s+|the\s+)?trading account\??$/i,
    answer: 'A trading account is opened with a SEBI-registered stock broker to place buy and sell orders on the NSE or BSE. It is linked to your bank account for funds and to your demat account for share delivery. The demat account holds the shares; the trading account executes the trades.',
    links: [{ label: 'Exchanges, brokers and depositories', path: '/learn/market/exchanges-and-brokers' }],
  },
  {
    match: /^do i need (?:a )?demat account (?:to buy|for buying) shares\??$/i,
    answer: 'Yes. Delivery-based buying and selling of shares in India requires a demat account because shares are held electronically with NSDL or CDSL. You also need a linked trading account with a SEBI-registered broker to place the order. A demat account is not mandatory for regular mutual fund folios, though ETFs and demat-form mutual funds need one.',
    links: [{ label: 'Exchanges, brokers and depositories', path: '/learn/market/exchanges-and-brokers' }],
  },
  {
    match: /^how (?:do|can) i start investing in (?:stocks|the stock market|shares)\??$/i,
    answer: 'Open a demat and trading account with a SEBI-registered broker and complete KYC with PAN, Aadhaar and bank details. Before buying, build an emergency fund and clear high-cost debt, decide your goal and horizon, and start small with diversified funds or a few well-researched large-cap stocks. Avoid tips and leverage, and remember equity can fall in the short term.',
    links: [{ label: 'Money you can lose, in the right order', path: '/learn/money/money-you-can-lose' }, { label: 'Final checklist: before investing', path: '/learn/money/checklist' }],
  },
  {
    match: /^how much money (?:do i need|is needed|should i have) to (?:start|begin) investing\??$/i,
    answer: 'There is no fixed regulatory minimum. You can buy a single share of many companies for a few hundred rupees, or start a mutual fund SIP with as little as ₹100–₹500 per month depending on the scheme. What matters more is that the money is surplus, you have an emergency fund, and you invest consistently for the long term.',
    links: [{ label: 'Money you can lose, in the right order', path: '/learn/money/money-you-can-lose' }],
  },
  {
    match: /^what(?:'s| is) the difference between investing and trading\??$/i,
    answer: 'Investing means buying ownership in a business or fund and holding for the long-term, relying on earnings growth, cash flows and compounding. Trading means buying and selling over short-term periods to profit from price moves, which needs active monitoring and has higher costs and risk. Many beginners mix the two and turn a losing trade into an accidental long-term investment.',
    links: [{ label: 'Futures vs shares: same price, different animal', path: '/learn/futures/futures-vs-shares' }],
  },
  {
    match: /^what are the (?:indian stock market )?trading hours(?: of the indian stock market)?\??$/i,
    answer: 'The NSE and BSE equity cash market normally trades from 9:15 AM to 3:30 PM IST, Monday to Friday, excluding exchange holidays. The pre-open session runs from about 9:00 AM to 9:08 AM. Orders placed after 3:30 PM are queued as after-market orders for the next session.',
    links: [{ label: 'A trading session on the exchanges', path: '/learn/market/a-session' }],
  },
  {
    match: /^what(?:'s| is) t\+1 settlement\??$/i,
    answer: 'T+1 settlement means a trade on day T is settled on the next working day: shares and funds are exchanged one working day after the trade. T is trade day and T+1 is the settlement day. Indian equity cash markets moved to a T+1 cycle, which reduces the time between trade and final settlement.',
    links: [{ label: 'Settlement and ownership', path: '/learn/market/settlement-and-ownership' }],
  },
  {
    match: /^can i trade after (?:the )?market hours\??$/i,
    answer: 'No normal continuous trading happens after 3:30 PM IST. You can place an after-market order (AMO), which your broker sends to the exchange when the next session opens; it may fill at the next day\'s opening price. The order is not executed at that night\'s closing price.',
    links: [{ label: 'A trading session on the exchanges', path: '/learn/market/a-session' }],
  },
  {
    match: /^(?:what(?:'s| is| are)|define|explain)\s+(?:a\s+|an\s+|the\s+)?stock exchange\??$/i,
    answer: 'A stock exchange is a SEBI-regulated marketplace where buy and sell orders for listed securities are matched electronically. India\'s main exchanges are the NSE and BSE. The exchange matches trades; your broker routes your order, the clearing corporation settles it, and the depository records ownership.',
    links: [{ label: 'Exchanges, brokers and depositories', path: '/learn/market/exchanges-and-brokers' }],
  },
  {
    match: /^(?:what(?:'s| is| are)|define|explain)\s+(?:a\s+|an\s+|the\s+)?market order\??$/i,
    answer: 'A market order is an instruction to buy or sell immediately at the best available price. It prioritises execution over price, so the fill can be slightly different from the last traded price, especially in illiquid stocks. Use a limit order when controlling price matters more than certainty of execution.',
    links: [{ label: 'Order types: market, limit, stop and validity', path: '/learn/market/order-types' }],
  },
  {
    match: /^(?:what(?:'s| is| are)|define|explain)\s+(?:a\s+|an\s+|the\s+)?limit order\??$/i,
    answer: 'A limit order tells the broker to buy or sell only at your specified price or better: a buy limit executes at or below your price, and a sell limit at or above it. It may not execute if the market never reaches your price. It controls price but not certainty of execution.',
    links: [{ label: 'Order types: market, limit, stop and validity', path: '/learn/market/order-types' }],
  },
  {
    match: /^(?:what(?:'s| is| are)|define|explain)\s+(?:a\s+|an\s+|the\s+)?stop[- ]loss order\??$/i,
    answer: 'A stop-loss order (SL) waits for a trigger price and then sends a buy or sell order to exit a position and limit further loss. A stop-loss market (SL-M) order becomes a market order at the trigger, while a stop-loss limit order sets a limit price and may not fill in a gap. A stop is an instruction to attempt an exit, not a guaranteed floor price.',
    links: [{ label: 'A stop is an instruction, not a floor', path: '/learn/risk/stops' }, { label: 'Order types: market, limit, stop and validity', path: '/learn/market/order-types' }],
  },
  {
    match: /^(?:what(?:'s| is| are)|define|explain)\s+intraday trading\??$/i,
    answer: 'Intraday trading means buying and selling the same stock within the same trading day, with the position squared off before the market closes. Brokers offer intraday product types such as MIS with leverage. It is short-term, volatile and leveraged, so beginners should master cash-market delivery investing first.',
    links: [{ label: 'Futures vs shares: same price, different animal', path: '/learn/futures/futures-vs-shares' }],
  },
  {
    match: /^(?:what(?:'s| is| are)|define|explain)\s+delivery trading\??$/i,
    answer: 'Delivery trading means buying shares and taking them into your demat account (CNC product type), so you own them and can hold as long as you like. There is no same-day square-off; you pay the full value and your risk is limited to the price move in the shares you own.',
    links: [{ label: 'Settlement and ownership', path: '/learn/market/settlement-and-ownership' }],
  },
  {
    match: /^(?:what(?:'s| is| are)|define|explain)\s+(?:a\s+|an\s+|the\s+)?contract note\??$/i,
    answer: 'A contract note is the broker\'s legal confirmation of a trade, showing the security, quantity, price, order time, brokerage, statutory charges such as STT and GST, and the net settlement obligation. Check it against your order and keep it for tax and reconciliation.',
    links: [{ label: 'Charges and costs: read the contract note', path: '/learn/money/charges-and-costs' }],
  },
  {
    match: /^(?:what(?:'s| is| are)|define|explain)\s+stt\??$/i,
    answer: 'STT is Securities Transaction Tax, a tax levied by the government on specified securities transactions such as buying and selling listed equity shares and equity derivatives. It is collected through your broker and appears in the contract note; rates differ by segment.',
    links: [{ label: 'Charges and costs: read the contract note', path: '/learn/money/charges-and-costs' }],
  },
  {
    match: /^(?:what(?:'s| is| are)|define|explain)\s+brokerage\??$/i,
    answer: 'Brokerage is the fee your stock broker charges for executing trades, usually a flat fee per order or a percentage, and often zero for delivery trades at discount brokers. It is only one cost: STT, exchange and SEBI charges, stamp duty, GST and DP charges also apply.',
    links: [{ label: 'Charges and costs: read the contract note', path: '/learn/money/charges-and-costs' }],
  },
  {
    match: /^(?:what are|what(?:'s| is)|explain|define)\s+stcg and ltcg\??$/i,
    answer: 'STCG is short-term capital gain and LTCG is long-term capital gain. For listed equity shares and equity-oriented mutual funds, a holding period of up to 12 months is short-term and more than 12 months is long-term. Under current Indian rules (post July 2024), STCG is taxed at 20% and LTCG at 12.5% above the ₹1.25 lakh annual exemption, plus surcharge and cess; verify current law or ask a tax adviser.',
    links: [{ label: 'Tax shape: buckets, holding periods, losses', path: '/learn/money/tax-shape' }],
  },
  {
    match: /^how (?:are|is) (?:long[- ]term capital gains|ltcg) taxed on shares\??$/i,
    answer: 'For listed equity shares and equity-oriented mutual funds held for more than 12 months, LTCG is taxed at 12.5% on gains above ₹1.25 lakh per financial year under the current post-July-2024 rules. Surcharge and cess may apply, and the rules can change, so confirm with your tax adviser.',
    links: [{ label: 'Tax shape: buckets, holding periods, losses', path: '/learn/money/tax-shape' }],
  },
  {
    match: /^how (?:are|is) dividends taxed in india\??$/i,
    answer: 'Since April 2020, dividends from Indian companies are taxable in the shareholder\'s hands at their income-tax slab rate. The company may deduct TDS if dividends from it exceed ₹5,000 in a financial year, and the dividend must be reported in your income-tax return. Form 15G/15H may apply if your income is below the taxable limit.',
    links: [{ label: 'Corporate actions: dividends, splits, bonus and more', path: '/learn/market/corporate-actions' }],
  },
  {
    match: /^what(?:'s| is) tds on dividends\??$/i,
    answer: 'A company must deduct TDS at 10% on dividends paid to a resident individual if the total dividend from that company exceeds ₹5,000 in a financial year. TDS is a prepaid tax credit, not an extra tax; you claim it while filing your return. Form 15G/15H can avoid TDS if you have no taxable income.',
    links: [{ label: 'Corporate actions: dividends, splits, bonus and more', path: '/learn/market/corporate-actions' }],
  },
  {
    match: /^(?:what(?:'s| is| are)|define|explain)\s+(?:a\s+|an\s+|the\s+)?stock split\??$/i,
    answer: 'A stock split divides each existing share into more shares and lowers the face value proportionally. For example, a 1:2 split turns one ₹10 share into two ₹5 shares, and the market price adjusts roughly in half. The company\'s value and your total holding value do not change just because of the split.',
    links: [{ label: 'Corporate actions: dividends, splits, bonus and more', path: '/learn/market/corporate-actions' }],
  },
  {
    match: /^(?:what(?:'s| is| are)|define|explain)\s+(?:a\s+|an\s+|the\s+)?bonus issue\??$/i,
    answer: 'A bonus issue gives existing shareholders free additional shares from the company\'s reserves, in a fixed ratio such as 1:1. It increases the number of shares and reduces reserves; the share price adjusts proportionally, so total value does not rise just because of the bonus. No cash is paid by the shareholder.',
    links: [{ label: 'Corporate actions: dividends, splits, bonus and more', path: '/learn/market/corporate-actions' }],
  },
  {
    match: /^(?:what(?:'s| is| are)|define|explain)\s+(?:a\s+|an\s+|the\s+)?rights issue\??$/i,
    answer: 'A rights issue offers existing shareholders the right to buy new shares in proportion to their holding, usually at a discount to the market price. You can subscribe, renounce or ignore the entitlement; if you do not subscribe, your ownership percentage can be diluted.',
    links: [{ label: 'Corporate actions: dividends, splits, bonus and more', path: '/learn/market/corporate-actions' }],
  },
  {
    match: /^(?:what(?:'s| is| are)|define|explain)\s+(?:a\s+|an\s+|the\s+)?buyback\??$/i,
    answer: 'A buyback is when a company repurchases its own shares from existing shareholders, either through a tender offer or the open market. It returns cash to shareholders and reduces the number of shares outstanding; it can support earnings per share but also signals that the company may lack better growth opportunities. Tax treatment differs from dividends.',
    links: [{ label: 'Corporate actions: dividends, splits, bonus and more', path: '/learn/market/corporate-actions' }],
  },
  {
    match: /^(?:what(?:'s| is| are)|define|explain)\s+(?:a\s+|an\s+|the\s+)?(?:ex[- ]dividend date|ex[- ]date)\??$/i,
    answer: 'The ex-dividend date is the first trading day on which a buyer does not get the upcoming dividend. To be eligible you must buy on or before the day before the ex-date; shares bought on or after it trade without the dividend. The record date is used by the company to fix the list of eligible shareholders.',
    links: [{ label: 'Corporate actions: dividends, splits, bonus and more', path: '/learn/market/corporate-actions' }],
  },
  {
    match: /^(?:what(?:'s| is| are)|define|explain)\s+(?:a\s+|an\s+|the\s+)?record date\??$/i,
    answer: 'A record date is the date a company uses to determine which shareholders are entitled to a corporate action such as a dividend, bonus issue, split or rights issue. You need the shares settled in your demat account by that date; exchanges announce the ex-date and record date together.',
    links: [{ label: 'Corporate actions: dividends, splits, bonus and more', path: '/learn/market/corporate-actions' }],
  },
  {
    match: /^(?:what(?:'s| is| are)|define|explain)\s+(?:a\s+|an\s+|the\s+)?(?:qip|qualified institutional placement)\??$/i,
    answer: 'A QIP (Qualified Institutional Placement) is a way for a listed company to raise money by issuing new shares to qualified institutional buyers such as mutual funds, insurers and foreign institutional investors. It is faster than a public issue but increases the share count and can dilute existing shareholders.',
    links: [{ label: 'Corporate actions: dividends, splits, bonus and more', path: '/learn/market/corporate-actions' }],
  },
  {
    match: /^(?:what(?:'s| is| are)|define|explain)\s+(?:a\s+|an\s+|the\s+)?(?:ofs|offer for sale)\??$/i,
    answer: 'An OFS (Offer for Sale) is an exchange mechanism where a promoter or large shareholder sells existing shares to the public, usually through a floor-price window. The company does not receive the money; the selling shareholder does, and the total number of listed shares stays the same.',
    links: [{ label: 'Corporate actions: dividends, splits, bonus and more', path: '/learn/market/corporate-actions' }],
  },
  {
    match: /^(?:what(?:'s| is| are)|define|explain)\s+(?:a\s+|an\s+|the\s+)?(?:stock buyback vs dividend|buyback vs dividend)\??$/i,
    answer: 'Both a buyback and a dividend return cash to shareholders, but differently. A dividend pays cash per share and is taxed in your hands at your slab rate. A buyback repurchases shares, reducing the outstanding share count and typically supporting EPS; the tax treatment is different and can change with the budget. Companies choose based on cash needs, valuation and shareholder tax considerations.',
    links: [{ label: 'Corporate actions: dividends, splits, bonus and more', path: '/learn/market/corporate-actions' }],
  },
  {
    match: /^(?:what(?:'s| is| are)|define|explain)\s+(?:a\s+|an\s+|the\s+)?market capitali[sz]ation\??$/i,
    answer: 'Market capitalisation is the total market value of a company\'s shares: current share price multiplied by the total number of outstanding shares. It is used to classify companies as large, mid or small cap and changes every day with the share price.',
    links: [{ label: 'A share is a claim on what is left', path: '/learn/business/a-share-is-a-claim' }],
  },
  {
    match: /^(?:what(?:'s| is| are)|define|explain)\s+(?:a\s+|an\s+|the\s+)?large[- ]cap stock\??$/i,
    answer: 'A large-cap stock is a company with a large market capitalisation, typically among the top 100 listed Indian companies by market cap. These are usually established businesses with more stable cash flows and liquidity, although they can still fall in a downturn and grow more slowly than smaller companies.',
    links: [{ label: 'Fundamentals without the fairy tales', path: '/learn/terminal/fundamentals' }],
  },
  {
    match: /^(?:what(?:'s| is| are)|define|explain)\s+(?:a\s+|an\s+|the\s+)?mid[- ]cap stock\??$/i,
    answer: 'A mid-cap stock is a company in the middle of the market-cap range, broadly the 101st to 250th largest listed Indian companies. Mid-caps can offer higher growth than large caps but usually come with more volatility, lower liquidity and higher business risk.',
    links: [{ label: 'Fundamentals without the fairy tales', path: '/learn/terminal/fundamentals' }],
  },
  {
    match: /^(?:what(?:'s| is| are)|define|explain)\s+(?:a\s+|an\s+|the\s+)?small[- ]cap stock\??$/i,
    answer: 'A small-cap stock is a company below the top 250 listed Indian companies by market capitalisation. Small-caps can offer high growth but carry higher risk: thinner liquidity, more volatile prices, weaker disclosure and greater chance of business failure. Position size should be smaller and research deeper.',
    links: [{ label: 'Fundamentals without the fairy tales', path: '/learn/terminal/fundamentals' }],
  },
  {
    match: /^(?:what(?:'s| is| are)|define|explain)\s+(?:a\s+|an\s+|the\s+)?blue[- ]?chip stock\??$/i,
    answer: 'A blue-chip stock is a large, well-established, financially strong company with a long operating record, reputable management and usually good liquidity. Blue chips are generally more stable than small-caps, but they are not risk-free and can be expensive or slow-growing.',
    links: [{ label: 'Fundamentals without the fairy tales', path: '/learn/terminal/fundamentals' }],
  },
  {
    match: /^(?:what(?:'s| is| are)|define|explain)\s+(?:a\s+|an\s+|the\s+)?penny stock\??$/i,
    answer: 'A penny stock is a very low-priced share of a small, thinly traded or poorly disclosed company, often quoted in paise or a few rupees. A low price does not make it cheap: penny stocks are highly speculative, can be manipulated and may be hard to sell.',
    links: [{ label: 'Fundamentals without the fairy tales', path: '/learn/terminal/fundamentals' }],
  },
  {
    match: /^(?:what(?:'s| is| are)|define|explain)\s+(?:a\s+|an\s+|the\s+)?bull market\??$/i,
    answer: 'A bull market is a sustained period of rising share prices and optimistic investor sentiment, usually defined as a rise of 20% or more from recent lows. Earnings growth, liquidity and confidence often support it, but bull markets do not last forever and valuations can become stretched.',
    links: [{ label: 'Why prices move', path: '/learn/market/why-prices-move' }],
  },
  {
    match: /^(?:what(?:'s| is| are)|define|explain)\s+(?:a\s+|an\s+|the\s+)?bear market\??$/i,
    answer: 'A bear market is a sustained period of falling share prices and pessimistic sentiment, commonly defined as a decline of 20% or more from recent highs. Earnings downgrades, tight liquidity, recession fears or shocks can cause it. Bear markets are part of equity cycles and can create long-term opportunities for patient investors.',
    links: [{ label: 'Why prices move', path: '/learn/market/why-prices-move' }],
  },
  {
    match: /^(?:what(?:'s| is| are)|define|explain)\s+(?:a\s+|an\s+|the\s+)?market correction\??$/i,
    answer: 'A market correction is a decline of about 10% or more from a recent peak in an index or stock. It is a normal part of equity markets and is smaller than a bear market (usually 20%+). Corrections can reset valuations and test your risk tolerance and position sizing.',
    links: [{ label: 'Drawdown: the hole is deeper on the way back', path: '/learn/risk/drawdown' }],
  },
  {
    match: /^(?:what(?:'s| is| are)|define|explain)\s+(?:a\s+|an\s+|the\s+)?circuit limit\??$/i,
    answer: 'A circuit limit is the maximum percentage a stock or index is allowed to move in a trading session, set by the exchange as an upper and lower price band (for example 5%, 10% or 20%). It is a circuit breaker to limit extreme moves; when the band is hit, trading may be restricted or halted.',
    links: [{ label: 'A stop is an instruction, not a floor', path: '/learn/risk/stops' }],
  },
  {
    match: /^(?:what(?:'s| is| are)|define|explain)\s+(?:an?\s+)?upper circuit\??$/i,
    answer: 'An upper circuit is when a stock rises to the maximum permitted price for the day and buyers queue up with few sellers willing to sell. Trading may be restricted at that band. Hitting an upper circuit is not automatically bullish; it often reflects a sudden news-driven supply-demand mismatch and can reverse.',
    links: [{ label: 'A stop is an instruction, not a floor', path: '/learn/risk/stops' }],
  },
  {
    match: /^(?:what(?:'s| is| are)|define|explain)\s+sector rotation\??$/i,
    answer: 'Sector rotation is the movement of money and leadership from one sector to another as the economic cycle, earnings and investor preferences change. Falling-rate or defensive phases may favour different sectors than a growth or commodity upcycle. It helps diversification and timing context, but chasing last month\'s leading sector is risky.',
    links: [{ label: 'Read the mood without worshipping it', path: '/learn/terminal/insights' }],
  },
  {
    match: /^(?:what(?:'s| is| are)|define|explain)\s+(?:fii and dii|foreign institutional investors? and domestic institutional investors?)\??$/i,
    answer: 'FIIs (Foreign Institutional Investors, now largely registered as FPIs) are foreign funds, hedge funds and institutions investing in Indian markets. DIIs are domestic institutional investors such as Indian mutual funds, insurers, banks and pension funds. Their net buying and selling affect liquidity and sentiment, but one day\'s flow is not a reliable prediction.',
    links: [{ label: 'Read the mood without worshipping it', path: '/learn/terminal/insights' }],
  },
  {
    match: /^what does fii buying mean\??$/i,
    answer: 'FII buying means foreign institutional investors were net buyers of Indian equities during a period: their purchases exceeded their sales. It can support prices, liquidity and sentiment, but FII flows are volatile and should be read alongside valuations, earnings and domestic flows, not as a standalone buy signal.',
    links: [{ label: 'Read the mood without worshipping it', path: '/learn/terminal/insights' }],
  },
  {
    match: /^(?:what(?:'s| is| are)|define|explain)\s+market breadth\??$/i,
    answer: 'Market breadth measures participation: how many stocks are advancing versus declining. If 1,500 stocks rise and 1,000 fall, breadth is positive even if the index is flat. Broad breadth confirms a rally; a rising index driven by a few heavyweights on weak breadth is narrower and more fragile.',
    links: [{ label: 'Read the mood without worshipping it', path: '/learn/terminal/insights' }],
  },
  {
    match: /^(?:what(?:'s| is| are)|define|explain)\s+volatility\??$/i,
    answer: 'Volatility is how much an asset\'s price fluctuates over time, usually measured by the standard deviation of returns. High volatility means larger swings in both directions and more uncertainty over short periods. India VIX is a common gauge of expected Nifty volatility.',
    links: [{ label: 'Volatility: realised movement vs the price of fear', path: '/learn/options/volatility-and-iv' }],
  },
  {
    match: /^(?:what(?:'s| is| are)|define|explain)\s+beta(?: in stocks)?\??$/i,
    answer: 'Beta measures how sensitive a stock is to moves in the broader market. A beta of 1 means it has historically moved roughly with the market, above 1 means more volatile (amplifies market moves), and below 1 means less volatile. Beta does not measure business quality or total risk.',
    links: [{ label: 'Fundamentals without the fairy tales', path: '/learn/terminal/fundamentals' }],
  },
  {
    match: /^(?:what(?:'s| is| are)|define|explain)\s+liquidity(?: in the stock market)?\??$/i,
    answer: 'Liquidity is how easily you can buy or sell a stock without moving its price much. High-volume stocks with tight bid-ask spreads are liquid; illiquid stocks have wide spreads and a large order can cause slippage, making it harder to exit in a hurry.',
    links: [{ label: 'The order book, spread and depth', path: '/learn/market/the-order-book' }],
  },
  {
    match: /^(?:what(?:'s| is| are)|define|explain)\s+fundamental analysis\??$/i,
    answer: 'Fundamental analysis studies the business behind the stock: revenue and profit growth, margins, return on equity and capital, debt, cash flows, management quality, competitive advantages, peers and valuation. The goal is to estimate what the business is worth and whether the current price offers a margin of safety.',
    links: [{ label: 'Fundamentals without the fairy tales', path: '/learn/terminal/fundamentals' }],
  },
  {
    match: /^(?:what(?:'s| is| are)|define|explain)\s+technical analysis\??$/i,
    answer: 'Technical analysis studies price charts, volume, trends, support and resistance, candlestick patterns and indicators such as RSI and MACD to gauge supply and demand and possible short-term direction. It describes probabilities and risk levels, not certainties, and is mostly used for timing rather than deciding what a business is worth.',
    links: [{ label: 'Trend, support and resistance and zones', path: '/learn/charts/trend-and-levels' }],
  },
  {
    match: /^(?:what(?:'s| is| are)|define|explain)\s+eps\??$/i,
    answer: 'EPS (Earnings Per Share) is the company\'s net profit divided by the number of outstanding shares. It shows how much profit was earned per share; a rising EPS over several years usually indicates growing profitability, but buybacks or accounting changes can also affect it.',
    links: [{ label: 'Ratio families: five questions, five gauges', path: '/learn/business/ratios' }],
  },
  {
    match: /^(?:what(?:'s| is| are)|define|explain)\s+(?:the\s+)?p\/e(?: ratio)?\??$/i,
    answer: 'The P/E (price-to-earnings) ratio is the share price divided by earnings per share (or market cap divided by net profit). It shows how many rupees investors are paying for each rupee of annual earnings. A high P/E implies high growth expectations, while a low P/E can mean value or a troubled business; always compare with peers, history and growth.',
    links: [{ label: 'Ratio families: five questions, five gauges', path: '/learn/business/ratios' }],
  },
  {
    match: /^(?:what(?:'s| is) a good p\/e ratio\??|how (?:do i|to) know if a p\/e ratio is good\??)$/i,
    answer: 'There is no universal good P/E number. Compare a company\'s P/E with its own 5–10 year history, close peers in the same industry and its earnings growth. A low P/E can be cheap or a value trap if earnings are falling or debt is high; a high P/E can be justified by durable high growth. Loss-making companies have no meaningful P/E.',
    links: [{ label: 'Ratio families: five questions, five gauges', path: '/learn/business/ratios' }, { label: 'Peers: compare like with like, or not at all', path: '/learn/business/peers' }],
  },
  {
    match: /^(?:what(?:'s| is| are)|define|explain)\s+(?:the\s+)?p\/b(?: ratio)?\??$/i,
    answer: 'The P/B (price-to-book) ratio is the share price divided by book value per share. It compares what the market is paying with the company\'s net worth on the balance sheet. P/B is especially useful for banks and asset-heavy businesses; a high P/B can reflect high returns on equity, while below 1 can signal undervaluation or poor asset quality.',
    links: [{ label: 'Ratio families: five questions, five gauges', path: '/learn/business/ratios' }],
  },
  {
    match: /^(?:what(?:'s| is| are)|define|explain)\s+(?:the\s+)?peg(?: ratio)?\??$/i,
    answer: 'The PEG ratio divides the P/E ratio by the expected or historical earnings growth rate. It tries to answer whether a high P/E is justified by growth: a PEG around or below 1 is often considered reasonable, while above 2 suggests high expectations. It is only a rough screen because growth estimates are uncertain.',
    links: [{ label: 'Ratio families: five questions, five gauges', path: '/learn/business/ratios' }],
  },
  {
    match: /^(?:what(?:'s| is| are)|define|explain)\s+(?:roe|return on equity)\??$/i,
    answer: 'ROE (Return on Equity) is net profit divided by shareholders\' equity, expressed as a percentage. It measures how efficiently the company earns profit on shareholders\' money; a consistently high ROE (for example 15%+) is generally good, but check whether it is driven by heavy debt or a shrinking equity base. DuPont analysis splits ROE into margin, asset turnover and leverage.',
    links: [{ label: 'Quality, growth and leverage: ROE, ROCE, ROA', path: '/learn/business/quality-growth-leverage' }],
  },
  {
    match: /^(?:what(?:'s| is| are)|define|explain)\s+(?:roce|return on capital employed)\??$/i,
    answer: 'ROCE (Return on Capital Employed) is earnings before interest and tax (EBIT) divided by capital employed (roughly equity plus debt), expressed as a percentage. It measures how efficiently all capital — shareholders\' and borrowed — is used. It is often more comparable than ROE across companies with different debt levels; 15%+ is a common quality yardstick, depending on the sector.',
    links: [{ label: 'Quality, growth and leverage: ROE, ROCE, ROA', path: '/learn/business/quality-growth-leverage' }],
  },
  {
    match: /^(?:what(?:'s| is| are)|define|explain)\s+(?:roa|return on assets)\??$/i,
    answer: 'ROA (Return on Assets) is net profit divided by total assets, expressed as a percentage. It shows how much profit the company generates from all the assets it controls, regardless of how those assets are financed. Compare ROA within the same industry because asset intensity varies widely.',
    links: [{ label: 'Quality, growth and leverage: ROE, ROCE, ROA', path: '/learn/business/quality-growth-leverage' }],
  },
  {
    match: /^(?:what(?:'s| is| are)|define|explain)\s+(?:the\s+)?debt[- ]to[- ]equity(?: ratio)?\??$/i,
    answer: 'Debt-to-equity is total debt divided by shareholders\' equity. It measures leverage: how much the company relies on borrowed money versus owners\' capital. Higher D/E means more fixed interest obligations and risk in a downturn; what is acceptable depends on the sector (banks and NBFCs are structurally leveraged, while many manufacturers should stay low).',
    links: [{ label: 'Ratio families: five questions, five gauges', path: '/learn/business/ratios' }],
  },
  {
    match: /^(?:what(?:'s| is| are)|define|explain)\s+(?:the\s+)?interest coverage ratio\??$/i,
    answer: 'The interest coverage ratio is EBIT (operating profit before interest and tax) divided by interest expense. It shows how many times the company\'s operating earnings cover its interest bill. Higher is safer; a ratio around 3–4x or more is often comfortable, while below 2x warrants caution, depending on the sector.',
    links: [{ label: 'Ratio families: five questions, five gauges', path: '/learn/business/ratios' }],
  },
  {
    match: /^(?:what(?:'s| is| are)|define|explain)\s+(?:the\s+)?current ratio\??$/i,
    answer: 'The current ratio is current assets divided by current liabilities. It checks short-term liquidity: whether the company has enough near-term assets to pay obligations due within a year. Around 2x is a common conservative yardstick, but the right level depends on the industry; a very high ratio may also mean idle cash or slow inventory.',
    links: [{ label: 'Ratio families: five questions, five gauges', path: '/learn/business/ratios' }],
  },
  {
    match: /^(?:what(?:'s| is| are)|define|explain)\s+(?:the\s+)?quick ratio\??$/i,
    answer: 'The quick ratio is (current assets minus inventory) divided by current liabilities. It is a stricter liquidity test because inventory may not be easy to sell quickly. Around 1x or higher is generally comfortable, but compare with peers and the company\'s working-capital cycle.',
    links: [{ label: 'Ratio families: five questions, five gauges', path: '/learn/business/ratios' }],
  },
  {
    match: /^(?:what(?:'s| is| are)|define|explain)\s+operating margin\??$/i,
    answer: 'Operating margin is operating profit (EBIT) divided by revenue, expressed as a percentage. It shows how much of each rupee of sales remains after operating costs, before interest and tax. Compare it over time and against peers; a rising margin can signal pricing power or cost efficiency.',
    links: [{ label: 'Ratio families: five questions, five gauges', path: '/learn/business/ratios' }],
  },
  {
    match: /^(?:what(?:'s| is| are)|define|explain)\s+net (?:profit )?margin\??$/i,
    answer: 'Net profit margin is net profit divided by revenue, expressed as a percentage. It shows how much of each rupee of sales turns into final profit after all costs, interest and tax. Compare it with peers and the company\'s own history; low-margin businesses can still earn good returns if asset turnover is high.',
    links: [{ label: 'Ratio families: five questions, five gauges', path: '/learn/business/ratios' }],
  },
  {
    match: /^(?:what(?:'s| is| are)|define|explain)\s+dividend yield\??$/i,
    answer: 'Dividend yield is the annual dividend per share divided by the current share price, expressed as a percentage. A 3% yield means ₹3 of annual dividend for a ₹100 share. A high yield can be attractive income, but check whether the dividend is sustainable and not just a falling share price or a one-off payout.',
    links: [{ label: 'Ratio families: five questions, five gauges', path: '/learn/business/ratios' }],
  },
  {
    match: /^(?:what(?:'s| is| are)|define|explain)\s+book value\??$/i,
    answer: 'Book value is a company\'s net worth from its balance sheet: total assets minus total liabilities (and intangible adjustments), divided by the number of shares for book value per share. It is an accounting measure, not market value; asset-light companies can trade far above book value.',
    links: [{ label: 'Ratio families: five questions, five gauges', path: '/learn/business/ratios' }],
  },
  {
    match: /^(?:what(?:'s| is| are)|define|explain)\s+(?:a\s+|an\s+|the\s+)?balance sheet\??$/i,
    answer: 'The balance sheet is a snapshot of a company\'s financial position on a date. It lists assets (what the company owns), liabilities (what it owes) and shareholders\' equity, and follows the identity assets = liabilities + equity. Compare it across years to see debt, cash, inventory and net worth.',
    links: [{ label: 'Three statements, one company', path: '/learn/business/three-statements' }],
  },
  {
    match: /^(?:what(?:'s| is| are)|define|explain)\s+(?:a\s+|an\s+|the\s+)?(?:profit and loss|p&l|income) statement\??$/i,
    answer: 'The profit and loss (P&L) statement shows a company\'s revenue, expenses and profit over a period such as a quarter or financial year. It starts with sales, subtracts operating costs, depreciation, interest and tax, and ends with net profit. It measures performance over time; the balance sheet is a snapshot at one date.',
    links: [{ label: 'Three statements, one company', path: '/learn/business/three-statements' }],
  },
  {
    match: /^(?:what(?:'s| is| are)|define|explain)\s+(?:a\s+|an\s+|the\s+)?cash flow statement\??$/i,
    answer: 'The cash flow statement tracks actual cash moving in and out over a period in three buckets: operating (from customers and payments), investing (capex, acquisitions, investments) and financing (debt, equity, dividends). It reconciles accounting profit with real cash and helps spot profit that is not being collected.',
    links: [{ label: 'Cash flow: where profit becomes money', path: '/learn/business/cash-flow' }],
  },
  {
    match: /^(?:what(?:'s| is| are)|define|explain)\s+free cash flow\??$/i,
    answer: 'Free cash flow (FCF) is operating cash flow minus capital expenditure needed to maintain and grow the business. It is the cash left for debt repayment, dividends, buybacks or reinvestment. Consistently positive FCF is a strong quality sign; reported profit without cash flow is a warning.',
    links: [{ label: 'Cash flow: where profit becomes money', path: '/learn/business/cash-flow' }],
  },
  {
    match: /^(?:what(?:'s| is| are)|define|explain)\s+working capital\??$/i,
    answer: 'Working capital is current assets minus current liabilities. It measures the short-term funds tied up in day-to-day operations such as inventory and receivables, net of payables. A very high working-capital requirement can strain cash flow; negative working capital can be a strength for some business models and a warning for others.',
    links: [{ label: 'Cash flow: where profit becomes money', path: '/learn/business/cash-flow' }],
  },
  {
    match: /^(?:what(?:'s| is| are)|define|explain)\s+ebitda\??$/i,
    answer: 'EBITDA is Earnings Before Interest, Tax, Depreciation and Amortisation. It is a rough proxy for operating cash generation before financing, tax and accounting non-cash charges. It is not the same as cash flow or free cash flow — it ignores working-capital changes and actual capex.',
    links: [{ label: 'Three statements, one company', path: '/learn/business/three-statements' }],
  },
  {
    match: /^(?:what(?:'s| is| are)|define|explain)\s+promoter holding\??$/i,
    answer: 'Promoter holding is the percentage of shares owned by the company\'s founders/promoters. High promoter ownership can mean skin in the game, while a steady fall or very low holding may be a governance watch-out. Look at the trend over quarters, not just one number.',
    links: [{ label: 'Quality, growth and leverage: ROE, ROCE, ROA', path: '/learn/business/quality-growth-leverage' }],
  },
  {
    match: /^(?:what(?:'s| is| are)|define|explain)\s+promoter pledge\??$/i,
    answer: 'Promoter pledge is the percentage of promoter-owned shares pledged as collateral for loans. A high pledge ratio is risky because a fall in the share price can trigger share sales or margin calls, and it may signal cash stress. Check the pledge trend and the reason behind it.',
    links: [{ label: 'Quality, growth and leverage: ROE, ROCE, ROA', path: '/learn/business/quality-growth-leverage' }],
  },
  {
    match: /^(?:what(?:'s| is| are)|define|explain)\s+shareholding pattern\??$/i,
    answer: 'The shareholding pattern is the split of a company\'s shares among promoters, FIIs/FPIs, DIIs, mutual funds and the public, updated quarterly. It helps you see who owns the business and whether institutional or promoter ownership is rising or falling. Compare the trend over several quarters.',
    links: [{ label: 'Fundamentals without the fairy tales', path: '/learn/terminal/fundamentals' }],
  },
  {
    match: /^(?:what(?:'s| is| are)|define|explain)\s+(?:a\s+|an\s+|the\s+)?(?:concall|earnings call|conference call)\??$/i,
    answer: 'A concall (earnings call/conference call) is a call after quarterly results where management explains performance and answers analyst questions on growth, margins, demand, capex, risks and guidance. Transcripts and summaries help you judge management\'s tone and whether their promises are being kept.',
    links: [{ label: 'Anatomy of a stock page, in reading order', path: '/learn/terminal/stock-page' }, { label: 'Evidence: grade the source before the story', path: '/learn/terminal/evidence' }],
  },
  {
    match: /^(?:what(?:'s| is| are)|define|explain)\s+(?:an?\s+)?annual report\??$/i,
    answer: 'An annual report is a company\'s yearly disclosure to shareholders, containing audited financial statements, management discussion and analysis (MD&A), notes, auditor\'s report, governance and shareholding details. Read it in a fixed order: auditor opinion, financials, notes on debt/contingencies, management commentary and ownership.',
    links: [{ label: 'Reading an annual report without drowning', path: '/learn/business/annual-report-reading' }],
  },
  {
    match: /^(?:what(?:'s| is| are)|define|explain)\s+margin of safety\??$/i,
    answer: 'Margin of safety is the discount between a company\'s estimated intrinsic/fair value and its current share price. If you estimate fair value at ₹100 and buy at ₹70, the margin of safety is about 30%. It protects you against estimation errors, bad luck and business surprises; it is not a promise that the price will rise.',
    links: [{ label: 'Value is a range, not a number', path: '/learn/business/value-is-a-range' }],
  },
  {
    match: /^(?:what(?:'s| is| are)|define|explain)\s+(?:a\s+|an\s+|the\s+)?dcf(?: valuation| model)?\??$/i,
    answer: 'DCF (Discounted Cash Flow) valuation estimates a company\'s value by projecting future free cash flows and discounting them back to present value using a required rate of return. It is sensitive to growth, margin and discount-rate assumptions, so the output is a range, not a precise number.',
    links: [{ label: 'Value is a range, not a number', path: '/learn/business/value-is-a-range' }],
  },
  {
    match: /^(?:what(?:'s| is| are)|define|explain)\s+enterprise value\??$/i,
    answer: 'Enterprise value (EV) is the total value of the operating business: market capitalisation plus debt (and minority/preference capital) minus cash and equivalents. It is roughly what an acquirer would pay for the whole business. EV/EBITDA is often used to compare companies with different debt levels.',
    links: [{ label: 'A share is a claim on what is left', path: '/learn/business/a-share-is-a-claim' }],
  },
  {
    match: /^(?:what(?:'s| is| are)|define|explain)\s+(?:a\s+|an\s+|the\s+)?stock screener\??$/i,
    answer: 'A stock screener is a tool that filters the market universe by chosen criteria such as market cap, P/E, ROE, debt, growth, technical score or sector, and ranks the matches. TradeAlgo\'s Screener combines a technical lens, a fundamental verdict and an equal 50/50 blend; a screen is a research shortlist, not a buy list.',
    links: [{ label: 'Three lenses, one honest blend', path: '/learn/terminal/screener' }],
  },
  {
    match: /^(?:what(?:'s| is| are)|define|explain)\s+(?:a\s+|an\s+|the\s+)?candlestick\??$/i,
    answer: 'A candlestick shows four prices for a period: open, high, low and close. The body is the range between open and close, and the upper/lower wicks show the high and low. Colour and body size describe whether buyers or sellers dominated that period; patterns are probabilities, not guarantees.',
    links: [{ label: 'How a candle is built', path: '/learn/charts/candles' }],
  },
  {
    match: /^(?:what(?:'s| is| are)|define|explain)\s+(?:a\s+|an\s+|the\s+)?doji(?: candle)?\??$/i,
    answer: 'A doji is a candlestick where the open and close are equal or almost equal, so the body is tiny or nonexistent and the wicks show movement both ways. It signals indecision and uncertainty between buyers and sellers; wait for the next candle or a level break for confirmation rather than trading the doji alone.',
    links: [{ label: 'How a candle is built', path: '/learn/charts/candles' }],
  },
  {
    match: /^(?:what(?:'s| is| are)|define|explain)\s+support and resistance\??$/i,
    answer: 'Support is a price zone where buying has previously appeared and declines have paused; resistance is a zone where selling has previously appeared and rallies have stalled. They are hypotheses drawn from prior price action, not guaranteed floors or ceilings, and levels can break or flip roles when revisited with volume.',
    links: [{ label: 'Trend, support and resistance and zones', path: '/learn/charts/trend-and-levels' }],
  },
  {
    match: /^(?:what(?:'s| is| are)|define|explain)\s+(?:a\s+|an\s+|the\s+)?moving average\??$/i,
    answer: 'A moving average averages the last N closing prices and updates each new candle, smoothing out short-term noise to show trend. The simple moving average (SMA) weights all days equally; the exponential moving average (EMA) gives more weight to recent prices. It is lagging, not a forecast.',
    links: [{ label: 'Moving averages: SMA, EMA and lag', path: '/learn/charts/moving-averages' }],
  },
  {
    match: /^(?:what(?:'s| is| are)|explain)?\s*(?:the\s+)?difference between sma and ema\??$/i,
    answer: 'SMA (simple moving average) averages all closes in the window equally and is smoother; EMA (exponential moving average) gives more weight to recent closes and turns faster. EMA reacts sooner to price changes but can give more false signals in choppy markets; both are lagging summaries of price.',
    links: [{ label: 'Moving averages: SMA, EMA and lag', path: '/learn/charts/moving-averages' }],
  },
  {
    match: /^(?:what(?:'s| is| are)|define|explain)\s+rsi\??$/i,
    answer: 'RSI compares recent up closes with recent down closes on a 0–100 scale. It is a momentum oscillator, usually over 14 periods: readings above 70 are often called overbought and below 30 oversold. RSI can stay overbought in a strong uptrend or oversold in a downtrend, so use it with trend and support/resistance, not as a standalone buy or sell signal. Learn more: [RSI without the superstition](/learn/charts/rsi).',
    links: [{ label: 'RSI without the superstition', path: '/learn/charts/rsi' }],
  },
  {
    match: /^(?:what does rsi below 30 mean|what is rsi below 30)\??$/i,
    answer: 'RSI below 30 is commonly read as oversold: selling has been strong and price has fallen sharply. It does not guarantee an immediate rebound — in a strong downtrend, RSI can stay below 30 for a long time. Wait for price confirmation and a defined stop; use it as a caution/context signal, not a standalone buy call.',
    links: [{ label: 'RSI without the superstition', path: '/learn/charts/rsi' }],
  },
  {
    match: /^(?:what(?:'s| is| are)|define|explain)\s+macd\??$/i,
    answer: 'MACD (Moving Average Convergence Divergence) is a momentum indicator built from the difference between a fast EMA (often 12) and a slow EMA (often 26), with a 9-period signal line and a histogram. MACD line crossing above the signal is read as improving momentum; it lags price and can whipsaw in sideways markets.',
    links: [{ label: 'MACD and Bollinger Bands', path: '/learn/charts/macd-and-bands' }],
  },
  {
    match: /^(?:what(?:'s| is| are)|define|explain)\s+bollinger bands\??$/i,
    answer: 'Bollinger Bands are a middle moving average (usually 20-period) with upper and lower bands placed two standard deviations above and below it. They wrap price in a volatility envelope: bands widen when volatility rises and squeeze when it falls. Touching a band is not automatically a buy or sell signal.',
    links: [{ label: 'MACD and Bollinger Bands', path: '/learn/charts/macd-and-bands' }],
  },
  {
    match: /^(?:what(?:'s| is| are)|define|explain)\s+vwap\??$/i,
    answer: 'VWAP (Volume-Weighted Average Price) is the average price of a stock over a period weighted by volume traded at each price, usually reset each trading day. It is a benchmark for whether current price is above or below the day\'s typical transaction price; it is not a forecast or a magic support line.',
    links: [{ label: 'Volume, relative volume and VWAP', path: '/learn/charts/volume' }],
  },
  {
    match: /^how (?:is|do you use) volume (?:used )?in technical analysis\??$/i,
    answer: 'Volume counts how many shares changed hands. Rising volume shows participation and can confirm a breakout or trend; falling volume on a rally warns that fewer buyers are driving it. High volume does not tell direction by itself, and spikes can be news, index rebalancing or manipulation; compare with average volume.',
    links: [{ label: 'Volume, relative volume and VWAP', path: '/learn/charts/volume' }],
  },
  {
    match: /^(?:what(?:'s| is| are)|define|explain)\s+(?:a\s+|an\s+|the\s+)?breakout\??$/i,
    answer: 'A breakout is when price moves decisively above a resistance zone or below a support zone, often on higher volume, suggesting the prior range may be ending. Confirmation can come from a close beyond the level, volume expansion and a retest. Breakouts fail often, so plan an invalidation/stop before entering.',
    links: [{ label: 'Patterns and false breakouts', path: '/learn/charts/patterns-and-false-breakouts' }],
  },
  {
    match: /^(?:what(?:'s| is| are)|define|explain)\s+(?:a\s+|an\s+|the\s+)?false breakout\??$/i,
    answer: 'A false breakout is when price briefly crosses a support or resistance level, attracts breakout traders, then quickly reverses back into the range. It traps late entrants and can accelerate the opposite move. Waiting for a candle close, volume confirmation or a retest reduces — but does not eliminate — false-breakout risk.',
    links: [{ label: 'Patterns and false breakouts', path: '/learn/charts/patterns-and-false-breakouts' }],
  },
  {
    match: /^(?:what(?:'s| is| are)|define|explain)\s+(?:a\s+|an\s+|the\s+)?trend\??$/i,
    answer: 'A trend is the direction of price over time: an uptrend makes higher highs and higher lows, a downtrend makes lower highs and lower lows, and a sideways range moves between support and resistance. Trends are descriptions of past price action, not guarantees; every trend eventually pauses or reverses.',
    links: [{ label: 'Trend, support and resistance and zones', path: '/learn/charts/trend-and-levels' }],
  },
  {
    match: /^(?:what(?:'s| is| are)|define|explain)\s+(?:a\s+|an\s+|the\s+)?stop[- ]loss\??$/i,
    answer: 'A stop-loss is a pre-set exit rule: if price falls to (or below) a chosen level, you sell to cap the loss and prevent a small mistake from becoming a large one. Place it at a level that proves your entry thesis wrong, not at an arbitrary percentage. In gaps or circuits, the actual exit price can be worse than the stop; a stop is not a guaranteed floor.',
    links: [{ label: 'A stop is an instruction, not a floor', path: '/learn/risk/stops' }],
  },
  {
    match: /^(?:what(?:'s| is| are)|define|explain)\s+risk[- ]reward ratio\??$/i,
    answer: 'The risk-reward ratio compares the amount you risk to the amount you aim to make. If you risk ₹1 to make ₹2, the ratio is 1:2. A 1:2 setup does not need to win every time to be profitable, but it only works if your stop and target are realistic and you actually follow them.',
    links: [{ label: 'A stop is an instruction, not a floor', path: '/learn/risk/stops' }],
  },
  {
    match: /^(?:what(?:'s| is| are)|define|explain)\s+position sizing\??$/i,
    answer: 'Position sizing means choosing how many shares to buy from your risk budget rather than from how excited you are. Formula: quantity = (capital × risk % per trade) ÷ (entry price − stop price). If you risk 1% of ₹1,00,000 (₹1,000) and the stop is ₹20 below entry, buy about 50 shares.',
    links: [{ label: 'Size from the loss, not from the lot you fancy', path: '/learn/risk/size' }],
  },
  {
    match: /^what does (?:overbought|overbought mean)\??$/i,
    answer: 'Overbought means price has risen quickly and momentum is stretched, often shown by RSI above 70 or price far above a moving average. It warns that a pullback or pause is possible, not that price must fall immediately — strong trends can stay overbought for a long time. Use it with trend, volume and a risk plan.',
    links: [{ label: 'RSI without the superstition', path: '/learn/charts/rsi' }],
  },
  {
    match: /^what does (?:oversold|oversold mean)\??$/i,
    answer: 'Oversold means price has fallen sharply and momentum is stretched to the downside, often shown by RSI below 30. It suggests a bounce is possible, not guaranteed — stocks in strong downtrends can stay oversold and keep falling. Wait for price confirmation and respect your stop.',
    links: [{ label: 'RSI without the superstition', path: '/learn/charts/rsi' }],
  },
  {
    match: /^(?:what(?:'s| is| are)|define|explain)\s+divergence in technical analysis\??$/i,
    answer: 'Divergence happens when price makes a new high or low but an indicator such as RSI or MACD fails to confirm it, moving in the opposite direction. Bearish divergence (price higher, momentum lower) hints that the uptrend is losing steam; bullish divergence is the mirror. It is a warning, not a guaranteed reversal — wait for price confirmation.',
    links: [{ label: 'RSI without the superstition', path: '/learn/charts/rsi' }],
  },
  {
    match: /^(?:what(?:'s| is| are)|define|explain)\s+(?:a\s+|an\s+|the\s+)?golden (?:crossover|cross)\??$/i,
    answer: 'A golden crossover is when the 50-day moving average crosses above the 200-day moving average, often read as a long-term bullish trend signal. It is lagging by design and can whipsaw in sideways markets; the opposite (50-day below 200-day) is called a death cross. Use it as context, not a standalone trade trigger.',
    links: [{ label: 'Moving averages: SMA, EMA and lag', path: '/learn/charts/moving-averages' }],
  },
  {
    match: /^(?:what(?:'s| is| are)|define|explain)\s+(?:a\s+|an\s+|the\s+)?mutual fund\??$/i,
    answer: 'A mutual fund pools money from many investors and invests it in a diversified portfolio of stocks, bonds or other securities under a stated mandate. A professional fund manager runs the portfolio, and each investor owns units whose value is the Net Asset Value (NAV). Mutual funds are regulated by SEBI and charge an expense ratio.',
    links: [{ label: 'Funds: pooled, priced daily, and never magic', path: '/learn/money/funds' }],
  },
  {
    match: /^(?:what(?:'s| is| are)|define|explain)\s+sip\??$/i,
    answer: 'SIP (Systematic Investment Plan) invests a fixed amount at regular intervals, usually monthly, into a mutual fund scheme. It builds discipline and averages your purchase price across market ups and downs (rupee-cost averaging), but it does not guarantee profits. You can start with small amounts such as ₹500 per month depending on the scheme.',
    links: [{ label: 'Funds: pooled, priced daily, and never magic', path: '/learn/money/funds' }],
  },
  {
    match: /^(?:what(?:'s| is| are)|define|explain)\s+nav\??$/i,
    answer: 'NAV (Net Asset Value) is the value per unit of a mutual fund scheme: total market value of its assets minus liabilities, divided by the number of outstanding units. It is calculated at the end of each business day and is the price at which you buy or redeem units (plus applicable charges).',
    links: [{ label: 'Funds: pooled, priced daily, and never magic', path: '/learn/money/funds' }],
  },
  {
    match: /^(?:what(?:'s| is| are)|define|explain)\s+(?:an?\s+)?expense ratio\??$/i,
    answer: 'The expense ratio is the annual fee a mutual fund or ETF charges to manage the fund, expressed as a percentage of assets. It covers fund management, administration and distribution costs and is deducted from the fund\'s NAV daily. Small differences compound over long periods; direct plans usually have lower expense ratios than regular plans.',
    links: [{ label: 'Funds: pooled, priced daily, and never magic', path: '/learn/money/funds' }],
  },
  {
    match: /^(?:what(?:'s| is| are)|define|explain)\s+(?:an?\s+)?index fund\??$/i,
    answer: 'An index fund is a passive mutual fund or ETF that tries to mirror a market index such as the Nifty 50 or Sensex by holding its constituents in similar weights. It has no active stock-picking, usually low expense ratio and tracks the index minus costs and tracking error. It still falls when the index falls.',
    links: [{ label: 'Funds: pooled, priced daily, and never magic', path: '/learn/money/funds' }],
  },
  {
    match: /^(?:what(?:'s| is| are)|define|explain)\s+(?:an?\s+)?etf\??$/i,
    answer: 'An ETF (Exchange-Traded Fund) is a basket of securities that trades on a stock exchange like a single share during market hours. It can track an index, sector, commodity or active strategy. Its market price may differ slightly from its NAV (premium/discount), and you need a demat/trading account to buy it.',
    links: [{ label: 'Funds: pooled, priced daily, and never magic', path: '/learn/money/funds' }],
  },
  {
    match: /^(?:what(?:'s| is| are)|explain)?\s*sip vs\.? lump[- ]?sum(?: investment)?\??$/i,
    answer: 'A SIP invests a fixed amount regularly (say monthly), spreading your buying across market levels and building discipline. A lump-sum investment puts the full amount in on one day, which can be better if markets rise but feels worse in a fall. SIP suits regular income and reduces timing stress; lump sum suits surplus cash and a long horizon. Neither guarantees returns.',
    links: [{ label: 'Funds: pooled, priced daily, and never magic', path: '/learn/money/funds' }],
  },
  {
    match: /^(?:what(?:'s| is) the difference between direct and regular (?:mutual fund )?plans?\??|direct vs\.? regular (?:mutual fund )?plan\??)$/i,
    answer: 'A direct plan is bought straight from the AMC or platform without a distributor commission, so its expense ratio is usually lower. A regular plan is bought through a distributor whose commission is built into a higher expense ratio, in exchange for advice and service. Over long periods, lower costs can add meaningfully to returns.',
    links: [{ label: 'Funds: pooled, priced daily, and never magic', path: '/learn/money/funds' }],
  },
  {
    match: /^do i need (?:a )?demat account for mutual funds\??$/i,
    answer: 'No, a demat account is not mandatory for regular mutual fund plans: units can be held in a folio/statement with the AMC or registrar. A demat account is needed if you buy ETFs or specifically choose to hold mutual fund units in demat form. You do need KYC completed to invest in mutual funds.',
    links: [{ label: 'Funds: pooled, priced daily, and never magic', path: '/learn/money/funds' }],
  },
  {
    match: /^(?:what(?:'s| is| are)|define|explain)\s+cagr\??$/i,
    answer: 'CAGR (Compound Annual Growth Rate) is the smoothed annual rate at which an investment would have grown from its starting value to its ending value over a number of years, assuming steady compounding. It ignores the path in between and is useful to compare long-term returns; it is not the same as actual yearly returns.',
    links: [{ label: 'Compounding, CAGR, XIRR and real returns', path: '/learn/money/compounding-and-returns' }],
  },
  {
    match: /^(?:what(?:'s| is| are)|define|explain)\s+xirr\??$/i,
    answer: 'XIRR (Extended Internal Rate of Return) calculates an annualised return when cash flows happen on irregular dates, such as monthly SIPs, top-ups or withdrawals. It accounts for the timing and size of each cash flow, so it is more accurate than simple point-to-point returns for SIP investments.',
    links: [{ label: 'Compounding, CAGR, XIRR and real returns', path: '/learn/money/compounding-and-returns' }],
  },
  {
    match: /^(?:what(?:'s| is| are)|define|explain)\s+asset allocation\??$/i,
    answer: 'Asset allocation is how you divide money across asset classes such as equity, debt/bonds, gold and cash. The right mix depends on your goals, time horizon and ability to tolerate falls. Diversifying across assets reduces the impact of any one market falling, though it cannot remove risk entirely.',
    links: [{ label: 'Asset allocation: goals, horizons and buckets', path: '/learn/money/asset-allocation' }],
  },
  {
    match: /^(?:what(?:'s| is| are)|define|explain)\s+(?:a\s+|an\s+|the\s+)?ipo\??$/i,
    answer: 'An IPO (Initial Public Offering) is when a private company sells its shares to the public for the first time and lists on a stock exchange such as the NSE or BSE. Investors apply through ASBA/UPI during the issue window; allotment may be partial or none if oversubscribed. After listing, the shares trade in the secondary market.',
    links: [{ label: 'IPOs and listings', path: '/learn/market/ipos-and-listings' }],
  },
  {
    match: /^(?:what(?:'s| is| are)|define|explain)\s+asba\??$/i,
    answer: 'ASBA stands for Application Supported by Blocked Amount. It is the SEBI-mandated way to apply for IPOs and rights issues: the application money stays in your bank account, is only blocked until allotment, and is debited only for shares allotted. Unblocked money is released automatically if you get no allotment.',
    links: [{ label: 'IPOs and listings', path: '/learn/market/ipos-and-listings' }],
  },
  {
    match: /^(?:what(?:'s| is| are)|define|explain)\s+(?:a\s+|an\s+|the\s+)?price band in an ipo\??$/i,
    answer: 'An IPO price band is the lower-to-upper price range within which investors can bid in a book-built issue. Bids above the upper end are rejected; bids at the cut-off accept whatever final price is discovered within the band. The band is set by the company and merchant bankers based on valuation and demand.',
    links: [{ label: 'IPOs and listings', path: '/learn/market/ipos-and-listings' }],
  },
  {
    match: /^(?:what(?:'s| is| are)|define|explain)\s+grey market premium\??$/i,
    answer: 'Grey market premium is an unofficial price quoted for IPO shares before listing, in an unregulated over-the-counter market. It reflects speculative demand, not company fundamentals, and is not reliable or SEBI-regulated: premiums can vanish before listing and investors can lose money chasing them.',
    links: [{ label: 'IPOs and listings', path: '/learn/market/ipos-and-listings' }],
  },
  {
    match: /^(?:what(?:'s| is| are)|define|explain)\s+(?:a\s+|an\s+|the\s+)?futures contract\??$/i,
    answer: 'A futures contract is a standardised agreement to buy or sell an underlying asset (an index, stock or commodity) at a fixed price on a future date. Both parties have an obligation, and the exchange collects margin and settles profits/losses daily (mark-to-market). Futures have leverage, expiry and basis risk.',
    links: [{ label: 'A future is a promise with a date', path: '/learn/futures/a-promise' }, { label: 'Margin is a deposit, not a discount', path: '/learn/futures/margin' }],
  },
  {
    match: /^(?:what(?:'s| is| are)|define|explain)\s+(?:an?\s+)?options contract\??$/i,
    answer: 'An options contract gives the buyer a right — but not an obligation — to buy (call option) or sell (put option) the underlying at a fixed strike price on or before expiry. The buyer pays a non-refundable premium to the seller, who takes on the obligation. Options can be used for hedging or speculation and can lose 100% of the premium.',
    links: [{ label: 'An option is a right, not a duty', path: '/learn/options/a-right' }],
  },
  {
    match: /^(?:what(?:'s| is| are)|define|explain)\s+(?:a\s+|an\s+|the\s+)?call option\??$/i,
    answer: 'A call option gives its buyer the right to buy (not an obligation to buy) the underlying at the strike price before or at expiry. The buyer pays a premium to the seller. Calls gain value when the underlying rises above the strike plus premium, but the maximum loss for the buyer is the premium paid; sellers have much larger risk.',
    links: [{ label: 'An option is a right, not a duty', path: '/learn/options/a-right' }],
  },
  {
    match: /^(?:what(?:'s| is| are)|define|explain)\s+(?:a\s+|an\s+|the\s+)?put option\??$/i,
    answer: 'A put option gives its buyer the right to sell (not an obligation to sell) the underlying at the strike price before or at expiry, in exchange for a premium paid to the seller. Puts can profit when the underlying falls or act as insurance for a shareholding; a long put\'s maximum loss is the premium paid.',
    links: [{ label: 'An option is a right, not a duty', path: '/learn/options/a-right' }],
  },
  {
    match: /^(?:what(?:'s| is| are)|define|explain)\s+(?:the\s+)?strike price\??$/i,
    answer: 'The strike price (exercise price) is the fixed price at which an option buyer can buy (call) or sell (put) the underlying. Choosing a strike relative to the current market price determines whether the option is in-the-money, at-the-money or out-of-the-money, and affects its premium and risk.',
    links: [{ label: 'Moneyness: where the strike sits', path: '/learn/options/moneyness' }],
  },
  {
    match: /^(?:what(?:'s| is| are)|define|explain)\s+(?:the\s+)?option premium\??$/i,
    answer: 'Option premium is the price the buyer pays the seller for the option right. It is made of intrinsic value (how far in-the-money the option is) plus time/extrinsic value, which reflects time to expiry, volatility, interest rates and expected dividends. Time value usually decays as expiry approaches.',
    links: [{ label: 'Premium: intrinsic value plus the price of waiting', path: '/learn/options/premium' }],
  },
  {
    match: /^(?:what(?:'s| is| are)|define|explain)\s+open interest\??$/i,
    answer: 'Open interest is the total number of outstanding option or futures contracts that have not been closed or expired. It rises when new positions open and falls when positions close. Open interest shows how much money is committed, while volume counts how many contracts traded today; neither alone predicts direction.',
    links: [{ label: 'The order book, spread and depth', path: '/learn/market/the-order-book' }, { label: 'An option is a right, not a duty', path: '/learn/options/a-right' }],
  },
  {
    match: /^(?:what(?:'s| is| are)|define|explain)\s+expiry in (?:f&o|futures and options)\??$/i,
    answer: 'Expiry is the day a futures or options contract ends and is settled. Indian index options and futures typically expire on scheduled weekly/monthly days and are cash-settled; individual stock derivatives usually expire monthly and are physically settled. Time value collapses into expiry, and positions must be closed, rolled or settled.',
    links: [{ label: 'Expiry: the day the sketch becomes the settlement', path: '/learn/options/expiry' }],
  },
  {
    match: /^(?:what(?:'s| is| are)|define|explain)\s+margin in futures(?: trading)?\??$/i,
    answer: 'Margin in futures is the deposit the exchange and broker require to open and carry a leveraged position. Initial margin covers the position, and variation margin settles daily mark-to-market gains/losses. Margin is not a fee or a discount; leverage magnifies both gains and losses, and you can be asked for more margin or squared off if your buffer runs out.',
    links: [{ label: 'Margin is a deposit, not a discount', path: '/learn/futures/margin' }],
  },
  {
    match: /^why do most f&o traders lose money\??$/i,
    answer: 'Most individual F&O traders lose because leverage magnifies small errors, transaction costs and bid-ask spreads add up, option time value decays, and many trade without a tested edge or strict stop/position-size rules. A SEBI study found about 9 in 10 individual F&O traders incurred net losses between FY22 and FY24. Treat F&O as advanced, not a shortcut.',
    links: [{ label: 'Margin is a deposit, not a discount', path: '/learn/futures/margin' }, { label: 'Costs: the toll decides more trades than indicators do', path: '/learn/systems/costs' }],
  },
  {
    match: /^(?:what(?:'s| is| are)|define|explain)\s+hedging\??$/i,
    answer: 'Hedging means taking an offsetting position to reduce an existing risk. For example, an investor holding a stock portfolio can buy protective puts or sell index futures to cushion a fall. A hedge has a cost and basis risk; it is insurance for a risk you already hold, not a way to guarantee profits.',
    links: [{ label: 'Hedging with futures: shrink a risk you already have', path: '/learn/futures/hedging' }, { label: 'Hedging with options: paying to change the shape of a portfolio', path: '/learn/option-strategies/hedging-with-options' }],
  },
  {
    match: /^should beginners (?:trade|use) (?:in )?f&o\??$/i,
    answer: 'No. Beginners should avoid futures and options until they understand cash-market investing, position sizing and stop-losses, and have a tested rule set. F&O is leveraged, high-risk, has expiry/time-decay and high failure rates for individual traders. Start with delivery equities or funds and practise on paper first.',
    links: [{ label: 'Final checklist: before investing', path: '/learn/money/checklist' }, { label: 'Paper trading is the first honest test', path: '/learn/systems/paper-is-the-test' }],
  },
  {
    match: /^how many stocks should i (?:own|hold|buy|have in my portfolio)\??$/i,
    answer: 'For a beginner, roughly 8–15 well-researched stocks across sectors is a practical balance: enough to diversify company-specific risk without owning so many that you cannot track them. Five bank stocks are not diversification because they share the same sector risk. Position size (say no single stock above 10–15% of the portfolio) matters as much as the count.',
    links: [{ label: 'Asset allocation: goals, horizons and buckets', path: '/learn/money/asset-allocation' }, { label: 'Portfolio heat: three small bets can be one big one', path: '/learn/risk/portfolio-heat' }],
  },
  {
    match: /^how much (?:should i|money should i|capital should i) risk per trade\??$/i,
    answer: 'A common risk-management rule is to risk no more than 1–2% of your total trading capital on a single trade. If you have ₹1,00,000 and risk 1%, the maximum loss you accept on that trade is ₹1,000. Size the quantity from the entry-to-stop distance, not from how confident you feel.',
    links: [{ label: 'Size from the loss, not from the lot you fancy', path: '/learn/risk/size' }, { label: 'Your one-page risk sheet, filled in', path: '/learn/risk/a-sheet' }],
  },
  {
    match: /^should i use a stop[- ]loss\??$/i,
    answer: 'Yes for any trade or short-term position: decide your exit level before you buy, so a small loss does not become a large one. A stop-loss is an instruction to attempt an exit, not a guaranteed price — gaps and circuits can fill below it. Long-term investors may use position sizing and a thesis-breaker review instead of tight daily stops, but they still need a rule for when to sell.',
    links: [{ label: 'A stop is an instruction, not a floor', path: '/learn/risk/stops' }],
  },
  {
    match: /^should i buy stocks (?:based on|on|from) tips\??$/i,
    answer: 'No. Unverified tips from friends, Telegram groups or social media are a classic way beginners lose money, and some are pump-and-dump schemes. Only SEBI-registered research analysts and investment advisers can give regulated recommendations; even then, verify the logic and risk yourself. Research the business and never invest based on a forwarded message.',
    links: [{ label: 'Final checklist: before investing', path: '/learn/money/checklist' }, { label: 'Evidence: grade the source before the story', path: '/learn/terminal/evidence' }],
  },
  {
    match: /^should i average down on a losing stock\??$/i,
    answer: 'Only if your original thesis is still intact, the business fundamentals have not deteriorated, and the position still fits your risk limit. Averaging down blindly on a broken company increases exposure to a losing idea and can turn a small mistake into a large loss. Write down what new evidence justifies adding, and never average down just to lower your average price.',
    links: [{ label: 'A stop is an instruction, not a floor', path: '/learn/risk/stops' }, { label: 'Journal every trade, review every week', path: '/learn/risk/journal-and-review' }],
  },
  {
    match: /^how can i get rich quickly in (?:the )?stock market\??$/i,
    answer: 'There is no reliable shortcut. Trying to get rich quickly usually means taking concentrated bets or leverage, which can wipe out capital; anyone promising guaranteed high returns is a red flag. Real wealth comes from earning more, saving consistently, owning good businesses or diversified funds for years, and letting compounding work. Expect volatility and never invest money you cannot afford to lose.',
    links: [{ label: 'Compounding, CAGR, XIRR and real returns', path: '/learn/money/compounding-and-returns' }, { label: 'Money you can lose, in the right order', path: '/learn/money/money-you-can-lose' }],
  },
  {
    match: /^is the stock market gambling\??$/i,
    answer: 'Investing is not gambling when you own shares of real businesses and hold for the long term: you share in earnings and dividends, and the odds improve with research, diversification and time. Short-term leveraged trading without a plan can resemble gambling because it depends on luck and magnifies losses. Either way, equity carries real risk and returns are not guaranteed.',
    links: [{ label: 'A share is a claim on what is left', path: '/learn/business/a-share-is-a-claim' }, { label: 'Revenge, FOMO and the other ways you trade yourself', path: '/learn/risk/the-person' }],
  },
  {
    match: /^should i take a loan to invest in stocks\??$/i,
    answer: 'No — avoid borrowing to invest in stocks, especially for beginners. Leverage magnifies losses as well as gains, and loan EMIs/interest must be paid regardless of market direction. Invest only surplus money you will not need for at least 3–5 years after maintaining an emergency fund, and never use credit-card debt or a personal loan for equities.',
    links: [{ label: 'Money you can lose, in the right order', path: '/learn/money/money-you-can-lose' }],
  },
  {
    match: /^is it a good time to buy stocks when the market is high\??$/i,
    answer: 'Trying to time the market usually fails, even for professionals. What matters is your time horizon, asset allocation and whether you have a margin of safety; a high market can get higher, and a fall can get deeper. Invest regularly (SIP) or stagger purchases, keep a cash buffer, and avoid chasing hot stocks just because the market is rising.',
    links: [{ label: 'Asset allocation: goals, horizons and buckets', path: '/learn/money/asset-allocation' }, { label: 'Value is a range, not a number', path: '/learn/business/value-is-a-range' }],
  },
  {
    match: /^how (?:do i|to) (?:pick|choose|select|find) (?:a )?good (?:stock|company)(?: for beginners| as a beginner)?\??$/i,
    answer: 'Start with the business: what it sells, who its customers are, and whether it has a durable advantage. Then check 3–5 years of revenue and profit growth, ROE/ROCE, debt-to-equity, interest coverage and free cash flow; compare valuation (P/E, P/B, EV/EBITDA) with close peers and history; and review promoter holding, governance and risks. Use a screener to shortlist and read the annual report/concall before buying. A good company at a bad price can still be a poor investment.',
    links: [{ label: 'Final checklist: before investing', path: '/learn/money/checklist' }, { label: 'Three lenses, one honest blend', path: '/learn/terminal/screener' }],
  },
  {
    match: /^how can i control (?:my )?emotions (?:while|during|in) trading\??$/i,
    answer: 'Write a plan before the market opens: entry, exit, position size and maximum daily loss. Use stop-losses and risk only 1–2% per trade, keep a trading journal, and step away after a loss instead of revenge trading. Avoid screens when you feel FOMO, reduce size when emotional, and review mistakes weekly. Discipline is a system, not willpower.',
    links: [{ label: 'Revenge, FOMO and the other ways you trade yourself', path: '/learn/risk/the-person' }, { label: 'Journal every trade, review every week', path: '/learn/risk/journal-and-review' }],
  },
  {
    match: /^why is diversification important\??$/i,
    answer: 'Diversification spreads your money across stocks, sectors and asset classes so that one bad company or sector does not sink your entire portfolio. It reduces company-specific risk (unsystematic risk) but not overall market risk — in a broad crash, most stocks can fall together. Spreading across unrelated sectors and keeping single-stock weights capped is the practical version.',
    links: [{ label: 'Asset allocation: goals, horizons and buckets', path: '/learn/money/asset-allocation' }, { label: 'Portfolio heat: three small bets can be one big one', path: '/learn/risk/portfolio-heat' }],
  },
  {
    match: /^should i invest all my money in one stock\??$/i,
    answer: 'No. Putting all your money in one stock concentrates company-specific risk: a fraud, bad acquisition, regulatory shock or plain business decline can wipe out a large part of your savings. Diversify across sectors and market caps, cap single-stock exposure (often 5–15% depending on conviction), and never invest essential or borrowed money.',
    links: [{ label: 'Asset allocation: goals, horizons and buckets', path: '/learn/money/asset-allocation' }, { label: 'Portfolio heat: three small bets can be one big one', path: '/learn/risk/portfolio-heat' }],
  },
  {
    match: /^how often should i review my portfolio\??$/i,
    answer: 'Review periodically rather than reacting to every price tick: a quick check monthly/quarterly, a deeper review around annual reports and results, and rebalancing when weights drift beyond your bands (or at least once a year). Check whether the original thesis still holds, not just whether the price moved.',
    links: [{ label: 'Rebalancing and review: tending the mix', path: '/learn/money/rebalancing-and-review' }],
  },
  {
    match: /^what(?:'s| is) the 1% risk rule\??$/i,
    answer: 'The 1% risk rule says you risk no more than 1% of your trading capital on any single trade. With ₹1,00,000, your maximum loss on one trade is ₹1,000. If your entry is ₹100 and stop-loss ₹95 (₹5 risk per share), you buy 200 shares (₹1,000 ÷ ₹5), not all-in. Some traders use 1–2% as a ceiling.',
    links: [{ label: 'Size from the loss, not from the lot you fancy', path: '/learn/risk/size' }],
  },
  {
    match: /^(?:what(?:'s| is) fomo(?: in trading)?|what does fomo mean(?: in trading)?)\??$/i,
    answer: 'FOMO is Fear Of Missing Out: the urge to buy an already-rising stock because others are making money and you do not want to feel left behind. It often leads to buying near peaks, ignoring valuation and position size. A written plan, predefined entry criteria and a cooling-off rule help you avoid FOMO trades.',
    links: [{ label: 'Revenge, FOMO and the other ways you trade yourself', path: '/learn/risk/the-person' }],
  },
  {
    match: /^(?:what(?:'s| is) revenge trading|what is revenge trading)\??$/i,
    answer: 'Revenge trading is jumping back into a trade immediately after a loss to "win the money back", usually with larger size or no plan. It is driven by emotion, not a valid setup, and often turns one loss into a losing streak. Stop trading for the day, journal the loss and follow a maximum daily loss limit.',
    links: [{ label: 'Revenge, FOMO and the other ways you trade yourself', path: '/learn/risk/the-person' }, { label: 'Journal every trade, review every week', path: '/learn/risk/journal-and-review' }],
  },
  {
    match: /^how much return should i expect from (?:the )?stock(?:s| market)?\??$/i,
    answer: 'There is no guaranteed return from stocks. Over long periods (10+ years), diversified Indian equity indices have historically delivered high-single to low-double-digit annualised nominal returns, but with large swings and flat or negative decades possible. Use a broad index fund/SIP for market-like returns, diversify, and match equity exposure to your horizon and risk capacity.',
    links: [{ label: 'Compounding, CAGR, XIRR and real returns', path: '/learn/money/compounding-and-returns' }, { label: 'Asset allocation: goals, horizons and buckets', path: '/learn/money/asset-allocation' }],
  },
  {
    match: /^is the stock market safe\??$/i,
    answer: 'Not in the short term. Equity prices can be volatile and you can lose money, especially in individual stocks or over short periods. Risk can be managed — not removed — by diversifying across sectors/assets, holding a long horizon (3–5+ years for money you can spare), avoiding leverage and keeping an emergency fund. If you need the money soon, equity is not safe.',
    links: [{ label: 'Money you can lose, in the right order', path: '/learn/money/money-you-can-lose' }, { label: 'Drawdown: the hole is deeper on the way back', path: '/learn/risk/drawdown' }],
  },
  {
    match: /^can i (?:start|do|invest in) (?:a )?sip (?:with|of) ₹?500(?: per month| a month| monthly)?\??$/i,
    answer: 'Yes. Many mutual fund schemes allow a SIP starting from ₹500 per month (some from ₹100), though the minimum varies by fund house and plan. Start with an amount you can sustain every month, complete KYC, choose a diversified/index fund matching your goal, and remember SIPs do not guarantee profits.',
    links: [{ label: 'Funds: pooled, priced daily, and never magic', path: '/learn/money/funds' }],
  },
  {
    match: /^(?:what(?:'s| is) (?:the )?power of compounding|how does compounding work)\??$/i,
    answer: 'Compounding means your returns earn returns of their own: interest/gains are added to the principal, so the base grows every period. Over long periods, time matters more than the exact entry price; starting early and staying invested lets compounding do the heavy lifting. It works both ways — costs and losses also compound.',
    links: [{ label: 'Compounding, CAGR, XIRR and real returns', path: '/learn/money/compounding-and-returns' }],
  },
  {
    match: /^should i (?:follow|trust|use) (?:social media |telegram )?stock tips\??$/i,
    answer: 'No. Social media and Telegram stock tips are often unverified, paid promotions or pump-and-dump schemes; SEBI has warned against unregistered advisers and has taken action against manipulation. Verify any adviser\'s SEBI registration, ask for the reasoning and risks, and do your own research. A tip that promises guaranteed multibagger returns is a red flag.',
    links: [{ label: 'Final checklist: before investing', path: '/learn/money/checklist' }, { label: 'Evidence: grade the source before the story', path: '/learn/terminal/evidence' }],
  },
  {
    match: /^(?:what(?:'s| is) a trading journal|how do i keep a trading journal)\??$/i,
    answer: 'A trading journal records every trade before, during and after: date, instrument, setup/reason, entry, stop, size, exit, result, fees, and how you felt/obeyed rules. Review it weekly to find patterns such as ignoring stops, overtrading after losses or chasing FOMO. It turns experience into feedback instead of memory.',
    links: [{ label: 'Journal every trade, review every week', path: '/learn/risk/journal-and-review' }],
  },
  {
    match: /^why do (?:most )?traders fail\??$/i,
    answer: 'Traders most often fail because they risk too much per trade, use leverage without understanding it, trade without a tested edge or plan, ignore stop-losses, overtrade, let revenge/FOMO drive decisions, and underestimate costs and slippage. Surviving long enough to learn requires small risk (1–2% per trade), a journal and a rulebook.',
    links: [{ label: 'A system is a falsifiable bet', path: '/learn/systems/a-bet' }, { label: 'Costs: the toll decides more trades than indicators do', path: '/learn/systems/costs' }],
  },
];

export function chatConceptAnswer(text: string): ChatConceptAnswer | null {
  let q = String(text ?? '')
    .replace(/[’‘]/g, "'")
    .replace(/^(?:what do you mean by|what is meant by|tell me about|explain|define|meaning of)\s+/i, 'what is ')
    .replace(/\b(?:please|simply|in simple words|in simple terms|in plain english|in easy words|for a beginner|for beginners)\b/gi, ' ')
    .replace(/[?!.]+$/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  q = q.replace(/^what is\s+(?:a\s+|an\s+|the\s+)?(?:definition of|meaning of)\s+/i, 'what is ');
  if (!q || q.length > 240) return null;
  for (const entry of CHAT_CONCEPTS) {
    if (!entry.match.test(q)) continue;
    return { answer: entry.answer, links: entry.links.map((link) => ({ ...link })) };
  }
  return null;
}

const CHAT_STOPWORDS = new Set([
  'PE', 'ROE', 'ROCE', 'EPS', 'FII', 'DII', 'NSE', 'BSE', 'IPO', 'RSI', 'MACD', 'EMA', 'SMA', 'WMA',
  'GDP', 'RBI', 'SEBI', 'USA', 'USD', 'INR', 'FY', 'Q1', 'Q2', 'Q3', 'Q4', 'PAT', 'EBITDA', 'EBIT',
  'API', 'AI', 'IT', 'FMCG', 'PSU', 'ETF', 'WHAT', 'WHEN', 'WHERE', 'WHICH', 'THIS', 'THAT', 'THE',
  'AND', 'FOR', 'ARE', 'YOU', 'HOW', 'CAN', 'ITS', 'IT', 'IN', 'ON', 'OF', 'IS', 'DO', 'ME',
  'SIP', 'EMI', 'NAV', 'AUM', 'CAGR', 'XIRR', 'LTCG', 'STCG', 'TDS', 'GST', 'PB', 'ROA', 'DCF',
  'YOY', 'QOQ', 'FUT', 'OPT', 'CE', 'DIV',
]);

/** Candidate tickers before validation: the page context first, then ALL-CAPS tokens. */
export function chatSymbolsIn(text: string, contextSymbol: string | null | undefined): string[] {
  const out: string[] = [];
  const seen = new Set<string>();
  const push = (raw: string) => {
    const sym = raw.trim().toUpperCase();
    if (!sym || seen.has(sym) || CHAT_STOPWORDS.has(sym) || !PEERS_SYM.test(sym)) return;
    seen.add(sym);
    out.push(sym);
  };
  if (contextSymbol) push(contextSymbol);
  for (const m of text.matchAll(/\b[A-Z][A-Z0-9&-]{1,19}\b/g)) push(m[0]);
  return out.slice(0, 4);
}

/** Tokens that are also tickers in the universe; skip lowercase matching for them. */
const CHAT_AMBIGUOUS_SYMBOLS = new Set([
  'IDEA', 'OIL', 'GOOD', 'OPEN', 'HIGH', 'LOW', 'BUY', 'SELL', 'HOLD', 'RISK', 'GAIN', 'LOSS',
  'FUND', 'STOCK', 'SHARE', 'MARKET', 'NEWS', 'CASH', 'DEBT', 'RATE', 'BOND', 'GOLD', 'SILVER',
  'POWER', 'STEEL', 'AUTO', 'BANK', 'TECH', 'REAL', 'TRUE', 'BLUE', 'STAR', 'SUN', 'JUST', 'DIAL',
  'YES', 'NOW', 'ALL', 'ONE', 'TWO', 'TOP', 'BEST', 'SAFE', 'GROW', 'LIFE', 'HOME', 'CARE', 'MIND',
  'WORK', 'TIME', 'NEXT', 'FAST', 'EASY', 'FINE', 'PURE', 'CORE', 'EDGE', 'NOVA', 'ZERO', 'MAX',
  'ACE', 'ALPHA', 'OMEGA', 'DELTA', 'GAMMA', 'SIGMA', 'BETA', 'KITE', 'AURA', 'VIBE', 'WAVE', 'LINK',
  'GRID', 'NEST', 'TREE', 'ROOT', 'SEED', 'DATA', 'GAS', 'EMS',
]);

function escapeChatRegex(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function normalizeChatName(value: string): string {
  return String(value ?? '')
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9]+/g, ' ')
    .replace(/\b(limited|ltd|inc|incorporated|corp|corporation|company|co|plc)\b/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

const CHAT_NAME_NOISE = new Set(['of', 'the', 'and', 'for', 'de', 'da']);

/**
 * Everyday names people use for listed companies. Keys are normalised through
 * normalizeChatName, so "L&T" is "l and t" and "M&M" is "m and m".
 */
const CHAT_SYMBOL_ALIASES: Record<string, string> = {
  sbi: 'SBIN',
  'state bank': 'SBIN',
  'state bank of india': 'SBIN',
  hdfc: 'HDFCBANK',
  'hdfc bank': 'HDFCBANK',
  'hdfc amc': 'HDFCAMC',
  'hdfc life': 'HDFCLIFE',
  icici: 'ICICIBANK',
  'icici bank': 'ICICIBANK',
  'icici prudential': 'ICICIPRULI',
  kotak: 'KOTAKBANK',
  'kotak bank': 'KOTAKBANK',
  axis: 'AXISBANK',
  'axis bank': 'AXISBANK',
  pnb: 'PNB',
  'punjab national bank': 'PNB',
  'bank of baroda': 'BANKBARODA',
  lic: 'LICI',
  'life insurance corporation': 'LICI',
  'sbi life': 'SBILIFE',
  'l and t': 'LT',
  'larsen and toubro': 'LT',
  'm and m': 'M&M',
  'mahindra and mahindra': 'M&M',
};

function chatEditDistance(a: string, b: string, limit = 2): number {
  if (a === b) return 0;
  if (Math.abs(a.length - b.length) > limit) return limit + 1;
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i += 1) {
    const row = [i];
    let rowMin = i;
    for (let j = 1; j <= b.length; j += 1) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      const value = Math.min(row[j - 1] + 1, prev[j] + 1, prev[j - 1] + cost);
      row.push(value);
      if (value < rowMin) rowMin = value;
    }
    if (rowMin > limit) return limit + 1;
    prev = row;
  }
  return prev[b.length];
}

/** Common finance/English words that must not fuzzy-match similar tickers or names. */
const CHAT_FUZZY_SKIP = new Set([
  'delivery', 'trend', 'price', 'trade', 'trading', 'market', 'margin', 'order', 'value', 'growth',
  'split', 'bonus', 'dividend', 'option', 'options', 'futures', 'stock', 'stocks', 'share', 'shares',
  'company', 'sector', 'index', 'nifty', 'sensex', 'bank', 'banks', 'banking', 'finance', 'financial',
  'profit', 'revenue', 'sales', 'debt', 'equity', 'return', 'returns', 'risk', 'ratio', 'interest',
  'capital', 'cash', 'flow', 'balance', 'sheet', 'credit', 'rating', 'call', 'put', 'strike', 'premium',
  'expiry', 'volume', 'support', 'resistance', 'candle', 'pattern', 'breakout', 'moving', 'average',
  'money', 'invest', 'investing', 'investment', 'fund', 'funds', 'mutual', 'broker', 'brokerage',
  'tax', 'taxes', 'portfolio', 'circuit', 'upper', 'lower', 'bubble', 'crash', 'rally', 'correction',
]);

/** 0 = no match, 1 = exact token, 2 = one/two-letter typo match. */
function chatNameTokenMatch(nameToken: string, queryToken: string): number {
  if (nameToken === queryToken) return 1;
  if (CHAT_FUZZY_SKIP.has(queryToken)) return 0;
  if (nameToken.length < 5 || queryToken.length < 5) return 0;
  const maxDist = nameToken.length >= 9 ? 2 : 1;
  if (Math.abs(nameToken.length - queryToken.length) > maxDist) return 0;
  return chatEditDistance(nameToken, queryToken, maxDist) <= maxDist ? 2 : 0;
}

/**
 * Resolve tickers from the current question using explicit tickers, common
 * aliases, lowercase symbols and exact/fuzzy company names. A named company
 * wins over the page-context symbol, so asking about Bank of Maharashtra from
 * another stock page does not silently answer for the page's stock.
 */
export function resolveChatSymbols(
  text: string,
  contextSymbol: string | null | undefined,
  stocks: Record<string, unknown> | null | undefined,
): string[] {
  const out: string[] = [];
  const seen = new Set<string>();
  const push = (raw: string) => {
    const sym = String(raw ?? '').trim().toUpperCase();
    if (!sym || seen.has(sym) || !PEERS_SYM.test(sym) || out.length >= 4) return;
    seen.add(sym);
    out.push(sym);
  };

  const known = stocks && typeof stocks === 'object' ? stocks : null;
  const explicit = chatSymbolsIn(text, null);
  if (!known) {
    if (contextSymbol) push(contextSymbol);
    for (const sym of explicit) push(sym);
    return out;
  }

  const qWords = normalizeChatName(text).split(/\s+/).filter(Boolean);
  const qNorm = ` ${qWords.join(' ')} `;
  const qTokens = new Set(qWords);
  const firstPos = new Map<string, number>();
  qWords.forEach((word, index) => {
    if (!firstPos.has(word)) firstPos.set(word, index);
  });
  const hits: { sym: string; score: number; pos: number }[] = [];
  const consider = (symRaw: string, score: number, pos: number) => {
    const sym = symRaw.toUpperCase();
    if (seen.has(sym) || !Object.prototype.hasOwnProperty.call(known, sym)) return;
    const existing = hits.find((hit) => hit.sym === sym);
    if (existing) {
      existing.score = Math.max(existing.score, score);
      existing.pos = Math.min(existing.pos, pos);
    } else {
      hits.push({ sym, score, pos });
    }
  };

  for (const sym of explicit) {
    const at = firstPos.get(sym.toLowerCase());
    consider(sym, 300 + sym.length, at ?? Number.MAX_SAFE_INTEGER);
  }

  for (const [symRaw, rawRow] of Object.entries(known)) {
    const sym = symRaw.toUpperCase();
    if (seen.has(sym) || hits.some((hit) => hit.sym === sym && hit.score >= 200)) continue;
    const row = rawRow && typeof rawRow === 'object' ? rawRow as Record<string, unknown> : {};
    const name = typeof row.name === 'string' ? row.name : '';
    const base = normalizeChatName(name);
    if (!base) continue;

    const exact = qNorm.match(new RegExp(`(?:^| )${escapeChatRegex(base)}(?: |$)`));
    if (exact && exact.index != null) {
      const pos = qNorm.slice(0, exact.index).trim().split(/\s+/).filter(Boolean).length;
      consider(sym, 220 + base.length, pos);
      continue;
    }

    const nameTokens = [...new Set(base.split(/\s+/).filter((token) => token && !CHAT_NAME_NOISE.has(token)))];
    if (!nameTokens.length) continue;
    if (nameTokens.length === 1 && CHAT_AMBIGUOUS_SYMBOLS.has(sym)) continue;

    let exactCount = 0;
    let fuzzyCount = 0;
    let minPos = Number.MAX_SAFE_INTEGER;
    let matchedAll = true;
    for (const nameToken of nameTokens) {
      let best = 0;
      let bestPos = Number.MAX_SAFE_INTEGER;
      for (const qToken of qWords) {
        const kind = chatNameTokenMatch(nameToken, qToken);
        if (!kind) continue;
        const pos = firstPos.get(qToken) ?? Number.MAX_SAFE_INTEGER;
        if (kind === 1) {
          best = 1;
          bestPos = pos;
          break;
        }
        if (best < 2) {
          best = 2;
          bestPos = Math.min(bestPos, pos);
        }
      }
      if (!best) {
        matchedAll = false;
        break;
      }
      if (best === 1) exactCount += 1;
      else fuzzyCount += 1;
      minPos = Math.min(minPos, bestPos);
    }
    if (!matchedAll) continue;
    if (nameTokens.length > 1 && exactCount === 0) continue;
    if (exactCount === 0 && fuzzyCount === 0) continue;
    const score = 160 + exactCount * 12 - fuzzyCount * 8 + base.length;
    consider(sym, score, minPos);
  }

  for (const [alias, symRaw] of Object.entries(CHAT_SYMBOL_ALIASES)) {
    if (!qNorm.includes(` ${alias} `)) continue;
    const at = qNorm.indexOf(` ${alias} `);
    const pos = qNorm.slice(0, at).trim().split(/\s+/).filter(Boolean).length;
    // A full-name match at the same position wins, keeping HDFC AMC separate
    // from the HDFC Bank alias when the whole company name is in the question.
    if (hits.some((hit) => hit.score >= 220 && hit.pos === pos)) continue;
    // A longer alias starting with this one ("hdfc amc" over "hdfc") wins.
    const shadowed = Object.entries(CHAT_SYMBOL_ALIASES).some(([other, otherSym]) =>
      other !== alias
      && other.length > alias.length
      && other.startsWith(`${alias} `)
      && qNorm.includes(` ${other} `)
      && Object.prototype.hasOwnProperty.call(known, otherSym),
    );
    if (shadowed) continue;
    consider(symRaw, 170 + alias.length, pos);
  }

  for (const [symRaw] of Object.entries(known)) {
    const sym = symRaw.toUpperCase();
    const lower = sym.toLowerCase();
    if (lower.length < 3 || CHAT_AMBIGUOUS_SYMBOLS.has(sym) || !qTokens.has(lower)) continue;
    const at = firstPos.get(lower);
    consider(sym, 140 + lower.length, at ?? Number.MAX_SAFE_INTEGER);
  }

  // Mention order reads better than score order ("compare TCS and INFY").
  hits.sort((a, b) => a.pos - b.pos || b.score - a.score);
  for (const hit of hits) {
    if (out.length >= 4) break;
    push(hit.sym);
  }

  // Only fall back to whichever stock page the user is on when the question
  // did not name a company itself.
  if (!out.length && contextSymbol) {
    const ctx = String(contextSymbol).trim().toUpperCase();
    if (PEERS_SYM.test(ctx)) push(ctx);
  }
  return out;
}

function chatNum(value: unknown, digits = 1): string | null {
  if (value == null || value === '') return null;
  const n = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(n)) return null;
  return Number.isInteger(n) ? String(n) : n.toFixed(digits).replace(/\.0$/, '');
}

function chatCrore(value: unknown): string | null {
  if (value == null || value === '') return null;
  const n = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(n) || n <= 0) return null;
  return `${Math.round(n / 1e7).toLocaleString('en-IN')} Cr`;
}

function chatCr(value: unknown): string | null {
  const n = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(n)) return null;
  const abs = Math.abs(n).toLocaleString('en-IN', { maximumFractionDigits: 0 });
  return `Rs ${n < 0 ? '-' : ''}${abs} Cr`;
}

function chatPct(value: unknown, digits = 1): string | null {
  const n = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(n)) return null;
  return `${n >= 0 ? '+' : ''}${n.toFixed(digits)}%`;
}

function chatObj(value: unknown): Record<string, any> {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? value as Record<string, any>
    : {};
}

function chatCap(s: string): string {
  return s ? `${s[0].toUpperCase()}${s.slice(1)}` : s;
}

export interface ChatStockExtras {
  shareholding?: unknown;
  dependencies?: unknown;
  news?: unknown;
}

/** Compact factual sheet for one company, assembled only from site artifacts. */
export function digestStockForChat(analysis: unknown, concall: unknown, extras: ChatStockExtras = {}): string {
  const a = chatObj(analysis);
  const c = chatObj(concall);
  const ex = chatObj(extras);
  const sym = String(a.symbol ?? c.symbol ?? '');
  const name = String(a.name ?? c.name ?? sym);
  const lines: string[] = [];
  const head: string[] = [`${name} (${sym})`];
  if (a.sector || a.industry) head.push([a.sector, a.industry].filter(Boolean).join(' · '));
  const price = chatNum(a.price);
  const cap = chatCrore(a.marketCap);
  if (price) head.push(`Price Rs ${price}`);
  if (cap) head.push(`Market cap Rs ${cap}`);
  lines.push(head.join(' — '));

  const verdict = chatObj(a.verdict);
  if (verdict.rating) {
    const bits = [`Site verdict: ${verdict.rating}`];
    if (verdict.score != null) bits.push(`score ${verdict.score}/100`);
    if (verdict.grade) bits.push(`grade ${verdict.grade}`);
    const fair = chatNum(verdict.fairValueMid, 0);
    if (fair) bits.push(`fair value mid Rs ${fair}`);
    if (verdict.marginOfSafety != null) bits.push(`margin of safety ${chatNum(verdict.marginOfSafety, 0)}%`);
    lines.push(bits.join(' · '));
    if (typeof verdict.summary === 'string' && verdict.summary.trim()) lines.push(clip(verdict.summary, 280));
  }
  const opinion = chatObj(a.opinion);
  if (opinion.stance) {
    lines.push(`Long-term stance: ${opinion.stance}${opinion.conviction != null ? ` (${opinion.conviction}% conviction)` : ''}${typeof opinion.thesis === 'string' ? ` — ${clip(opinion.thesis, 300)}` : ''}`);
    const risks = Array.isArray(opinion.risks) ? opinion.risks.filter((r: unknown): r is string => typeof r === 'string' && r.trim().length > 0).slice(0, 3) : [];
    if (risks.length) lines.push(`Stated risks: ${risks.map((r: string) => clip(r, 150)).join('; ')}`);
  }
  const m = chatObj(a.metrics);
  const metricBits = [
    m.pe != null ? `PE ${chatNum(m.pe)}` : null,
    m.pb != null ? `PB ${chatNum(m.pb)}` : null,
    m.peg != null ? `PEG ${chatNum(m.peg, 2)}` : null,
    m.eps != null ? `EPS Rs ${chatNum(m.eps)}` : null,
    m.bookValue != null ? `Book value Rs ${chatNum(m.bookValue)}` : null,
    m.roe != null ? `ROE ${chatNum(m.roe)}%` : null,
    m.roce != null ? `ROCE ${chatNum(m.roce)}%` : null,
    m.roa != null ? `ROA ${chatNum(m.roa)}%` : null,
    m.netMargin != null ? `Net margin ${chatNum(m.netMargin)}%` : null,
    m.revenueGrowth != null ? `Revenue growth ${chatNum(m.revenueGrowth)}%` : null,
    m.earningsGrowth != null ? `Earnings growth ${chatNum(m.earningsGrowth)}%` : null,
    m.debtToEquity != null ? `Debt/Eq ${chatNum(m.debtToEquity, 2)}` : null,
    m.dividendYield != null ? `Dividend yield ${chatNum(m.dividendYield)}%` : null,
    m.beta != null ? `Beta ${chatNum(m.beta, 2)}` : null,
    m.promoterHolding != null ? `Promoter ${chatNum(m.promoterHolding)}%` : null,
    m.fiiHolding != null ? `FII ${chatNum(m.fiiHolding)}%` : null,
    m.fiftyTwoWeekLow != null && m.fiftyTwoWeekHigh != null ? `52w ${chatNum(m.fiftyTwoWeekLow, 0)}-${chatNum(m.fiftyTwoWeekHigh, 0)}` : null,
  ].filter(Boolean);
  if (metricBits.length) lines.push(`Metrics: ${metricBits.join(' · ')}`);

  const screens = chatObj(a.screens);
  const screenBits: string[] = [];
  for (const key of ['buffett', 'lynch', 'graham'] as const) {
    const row = chatObj(screens[key]);
    if (typeof row.grade !== 'string' || !row.grade.trim()) continue;
    screenBits.push(`${chatCap(key)} ${row.grade}${row.score != null ? ` (${row.score})` : ''}${typeof row.thesis === 'string' ? `: ${clip(row.thesis, 110)}` : ''}`);
  }
  if (screenBits.length) lines.push(`Model checks: ${screenBits.join(' · ')}`);

  const fin = chatObj(a.financials);
  const views = chatObj(fin.views);
  const view = chatObj(views[String(fin.defaultView ?? '')] || views.standalone || views.consolidated);
  const derived = chatObj(view.derived);
  const finBits: string[] = [];
  if (derived.latestYear) finBits.push(`FY ${String(derived.latestYear).slice(0, 4)}`);
  if (derived.sales != null) finBits.push(`sales Rs ${chatNum(derived.sales, 0)} Cr`);
  if (derived.netProfit != null) finBits.push(`net profit Rs ${chatNum(derived.netProfit, 0)} Cr`);
  if (derived.operatingMargin != null) finBits.push(`OPM ${chatNum(derived.operatingMargin)}%`);
  if (derived.totalDebt != null) finBits.push(`total debt Rs ${chatNum(derived.totalDebt, 0)} Cr`);
  if (derived.interestCoverage != null) finBits.push(`interest cover ${chatNum(derived.interestCoverage)}x`);
  if (finBits.length) lines.push(`Annual financials: ${finBits.join(' · ')}`);

  const management = chatObj(a.management);
  if (management.score != null || management.grade) {
    const mgmtBits = [`Management check${management.grade ? ` ${management.grade}` : ''}${management.score != null ? ` (${management.score}/100)` : ''}`];
    if (typeof management.thesis === 'string' && management.thesis.trim()) mgmtBits.push(clip(management.thesis, 180));
    const warns = Array.isArray(management.checks)
      ? management.checks.map(chatObj).filter((row: Record<string, any>) => row.severity === 'warn' && typeof row.label === 'string').slice(0, 2)
      : [];
    if (warns.length) mgmtBits.push(`Flags: ${warns.map((row: Record<string, any>) => clip(String(row.label), 110)).join('; ')}`);
    lines.push(mgmtBits.join(' — '));
  }

  const peers = Array.isArray(a.peers)
    ? a.peers.map((p: any) => String(p?.symbol ?? '')).filter(Boolean).slice(0, 6)
    : [];
  if (peers.length) lines.push(`Peers on file: ${peers.join(', ')}`);
  if (typeof a.description === 'string' && a.description.trim()) lines.push(clip(a.description, 280));

  const calls = Array.isArray(c.calls) ? c.calls.map(chatObj) : [];
  const latest = [chatObj(c.latest), ...calls].find((row) => typeof row.summary === 'string' && row.summary.trim()) ?? null;
  if (latest) {
    const summary = typeof latest.summary === 'string' ? latest.summary : '';
    lines.push(`Latest concall ${latest.period ?? ''} tone ${latest.tone ?? 'mixed'}: ${clip(summary, 420)}`);
    const highlights = Array.isArray(latest.highlights) ? latest.highlights.slice(0, 2) : [];
    for (const h of highlights) if (typeof h === 'string') lines.push(`- ${clip(h, 180)}`);
    const swot = chatObj(latest.swot);
    const swotBits: string[] = [];
    for (const key of ['willDo', 'willEndure', 'strengths', 'weaknesses', 'opportunities', 'threats'] as const) {
      const cells = Array.isArray(swot[key]) ? swot[key].slice(0, 2).map((s: unknown) => clip(String(s), 140)) : [];
      if (cells.length) swotBits.push(`${key}: ${cells.join(' / ')}`);
    }
    if (swotBits.length) lines.push(`SWOT stated: ${swotBits.join(' · ')}`);
    const extraCallBits = [
      Array.isArray(latest.financials) && latest.financials.length ? `Financials: ${latest.financials.slice(0, 2).map((s: unknown) => clip(String(s), 170)).join(' / ')}` : '',
      Array.isArray(latest.outlook) && latest.outlook.length ? `Outlook: ${latest.outlook.slice(0, 2).map((s: unknown) => clip(String(s), 170)).join(' / ')}` : '',
      Array.isArray(latest.risks) && latest.risks.length ? `Risks: ${latest.risks.slice(0, 2).map((s: unknown) => clip(String(s), 170)).join(' / ')}` : '',
    ].filter(Boolean);
    if (extraCallBits.length) lines.push(extraCallBits.join(' · '));
    if (calls.length > 1) lines.push(`Calls on file: ${calls.length}`);
    if (c.quarterly) lines.push('A quarterly report deck is linked for this call on the Earnings calls section.');
  }
  const annual = chatObj(c.annual);
  if (annual.label) lines.push(`Annual report: ${annual.label}${typeof annual.summary === 'string' && annual.summary.trim() ? ` — ${clip(annual.summary, 240)}` : ''}`);
  const rating = chatObj(c.rating);
  if (rating.label) lines.push(`Credit rating: ${rating.label}${typeof rating.action === 'string' && rating.action ? ` (${rating.action})` : ''}${typeof rating.summary === 'string' && rating.summary.trim() ? ` — ${clip(rating.summary, 240)}` : ''}`);

  const sh = chatObj(ex.shareholding);
  if (Object.keys(sh).length) {
    const shBits = [
      sh.asOf ? `as of ${sh.asOf}` : null,
      sh.promoter != null ? `promoter ${chatNum(sh.promoter)}%` : null,
      sh.fii != null ? `FII ${chatNum(sh.fii)}%` : null,
      sh.dii != null ? `DII ${chatNum(sh.dii)}%` : null,
      sh.public != null ? `public ${chatNum(sh.public)}%` : null,
      sh.pledge != null ? `pledge ${chatNum(sh.pledge)}%` : null,
    ].filter(Boolean);
    if (shBits.length) lines.push(`Shareholding: ${shBits.join(' · ')}`);
  }

  const dep = chatObj(ex.dependencies);
  const depAbout = chatObj(dep.about);
  if (typeof depAbout.text === 'string' && depAbout.text.trim()) {
    lines.push(`Company profile: ${clip(depAbout.text, 420)}`);
  }
  const depHighlights = Array.isArray(depAbout.highlights)
    ? depAbout.highlights.filter((row: unknown): row is string => typeof row === 'string' && row.trim().length > 0).slice(0, 3)
    : [];
  if (depHighlights.length) {
    lines.push(`Business highlights: ${depHighlights.map((row) => clip(row, 200)).join('; ')}`);
  }
  const party = (row: unknown): string => {
    const r = chatObj(row);
    const n = typeof r.name === 'string' ? r.name : '';
    if (!n) return '';
    return `${clip(n, 70)}${r.symbol ? ` (${r.symbol})` : ''}${r.source ? `, ${r.source}` : ''}`;
  };
  const suppliers = Array.isArray(dep.suppliers) ? dep.suppliers.map(party).filter(Boolean).slice(0, 3) : [];
  const customers = Array.isArray(dep.customers) ? dep.customers.map(party).filter(Boolean).slice(0, 3) : [];
  if (suppliers.length || customers.length) {
    lines.push(`Supply-chain disclosures: suppliers: ${suppliers.length ? suppliers.join('; ') : 'none on file'}; customers: ${customers.length ? customers.join('; ') : 'none on file'}`);
  }

  const newsRows = Array.isArray(ex.news) ? ex.news.map(chatObj).filter((row: Record<string, any>) => typeof row.title === 'string' && row.title.trim()).slice(0, 3) : [];
  if (newsRows.length) {
    lines.push(`Recent headlines on file: ${newsRows.map((row: Record<string, any>) => `${clip(String(row.title), 120)}${row.source ? ` (${row.source})` : ''}${row.publishedAt ? ` ${String(row.publishedAt).slice(0, 10)}` : ''}`).join('; ')}`);
  }

  // Extras are loaded only when the question asks about ownership, supply
  // chain or news: keep those lines near the top so the answer (and the
  // fallback slice) reaches them before the long concall block.
  const extraLines = lines.filter((line) => /^(Company profile:|Business highlights:|Shareholding:|Supply-chain disclosures:|Recent headlines on file:)/.test(line));
  const ordered = extraLines.length ? (() => {
    const rest = lines.filter((line) => !extraLines.includes(line));
    const anchor = rest.findIndex((line) => line.startsWith('Model checks:'));
    const at = anchor >= 0 ? anchor + 1 : Math.min(rest.length, 3);
    rest.splice(at, 0, ...extraLines);
    return rest;
  })() : lines;
  return ordered.filter(Boolean).join('\n');
}

export interface ChatStockRow {
  symbol?: string;
  analysis?: unknown;
  concall?: unknown;
}

interface ParsedChatStockRow {
  sym: string;
  name: string;
  a: Record<string, any>;
  c: Record<string, any>;
  verdict: Record<string, any>;
  metrics: Record<string, any>;
  opinion: Record<string, any>;
}

function latestCallForChat(concall: unknown): Record<string, any> | null {
  const c = chatObj(concall);
  const calls = Array.isArray(c.calls) ? c.calls.map(chatObj) : [];
  return [chatObj(c.latest), ...calls].find((row) => typeof row.summary === 'string' && row.summary.trim()) ?? null;
}

function parseChatStockRow(row: ChatStockRow): ParsedChatStockRow {
  const a = chatObj(row.analysis);
  const c = chatObj(row.concall);
  const sym = String(row.symbol ?? a.symbol ?? c.symbol ?? '').trim().toUpperCase();
  const name = String(a.name ?? c.name ?? sym);
  return {
    sym,
    name,
    a,
    c,
    verdict: chatObj(a.verdict),
    metrics: chatObj(a.metrics),
    opinion: chatObj(a.opinion),
  };
}

function stockQualityBits(r: ParsedChatStockRow): string {
  const m = r.metrics;
  return [
    m.roe != null ? `ROE ${chatNum(m.roe)}%` : null,
    m.roce != null ? `ROCE ${chatNum(m.roce)}%` : null,
    m.netMargin != null ? `net margin ${chatNum(m.netMargin)}%` : null,
    m.roa != null ? `ROA ${chatNum(m.roa)}%` : null,
    m.operatingMargin != null ? `operating margin ${chatNum(m.operatingMargin)}%` : null,
  ].filter(Boolean).join(' · ');
}

function stockValuationBits(r: ParsedChatStockRow): string {
  const m = r.metrics;
  return [
    m.pe != null ? `PE ${chatNum(m.pe)}` : null,
    m.pb != null ? `PB ${chatNum(m.pb)}` : null,
    m.peg != null ? `PEG ${chatNum(m.peg, 2)}` : null,
    m.eps != null ? `EPS ₹${chatNum(m.eps)}` : null,
    m.bookValue != null ? `book value ₹${chatNum(m.bookValue)}` : null,
    r.verdict.fairValueMid != null ? `fair value ₹${chatNum(r.verdict.fairValueMid, 0)}` : null,
    r.verdict.marginOfSafety != null ? `margin of safety ${chatNum(r.verdict.marginOfSafety, 0)}%` : null,
    m.dividendYield != null ? `dividend yield ${chatNum(m.dividendYield)}%` : null,
    m.fiftyTwoWeekLow != null && m.fiftyTwoWeekHigh != null
      ? `52w ₹${chatNum(m.fiftyTwoWeekLow, 0)}–₹${chatNum(m.fiftyTwoWeekHigh, 0)}`
      : null,
  ].filter(Boolean).join(' · ');
}

function stockModelCheckBits(r: ParsedChatStockRow): string {
  const screens = chatObj(r.a.screens);
  return (['buffett', 'lynch', 'graham'] as const)
    .map((key) => {
      const row = chatObj(screens[key]);
      if (typeof row.grade !== 'string' || !row.grade.trim()) return null;
      return `${chatCap(key)} ${row.grade}${row.score != null ? ` (${row.score})` : ''}`;
    })
    .filter(Boolean)
    .join(' · ');
}

function buildSingleStockFallback(question: string, r: ParsedChatStockRow, extraDigest = ''): string {
  const m = r.metrics;
  const rating = typeof r.verdict.rating === 'string' && r.verdict.rating.trim() ? r.verdict.rating.trim() : '';
  const score = typeof r.verdict.score === 'number' && Number.isFinite(r.verdict.score) ? r.verdict.score : null;
  const grade = typeof r.verdict.grade === 'string' ? r.verdict.grade.trim() : '';
  const price = chatNum(r.a.price);
  const latest = latestCallForChat(r.c);
  const asksConcall = /\b(concall|earnings call|transcript|guidance|management commentary)\b/i.test(question);

  if (asksConcall && latest) {
    const lines = [`**Latest concall ${latest.period ?? ''}** — ${r.name} (${r.sym})`];
    if (latest.tone) lines.push(`- Tone: ${latest.tone}`);
    lines.push(`- Summary: ${clip(String(latest.summary ?? ''), 520)}`);
    const highlights = Array.isArray(latest.highlights)
      ? latest.highlights.filter((h: unknown): h is string => typeof h === 'string' && h.trim().length > 0).slice(0, 4)
      : [];
    if (highlights.length) lines.push(`- Highlights: ${highlights.map((h) => clip(h, 180)).join('; ')}`);
    const rows: [string, string][] = [];
    const pushList = (label: string, value: unknown) => {
      const cells = Array.isArray(value) ? value.filter((v): v is string => typeof v === 'string' && v.trim().length > 0).slice(0, 3) : [];
      if (cells.length) rows.push([label, cells.map((v) => clip(v, 190)).join('; ')]);
    };
    pushList('Financials', latest.financials);
    pushList('Outlook', latest.outlook);
    pushList('Risks', latest.risks);
    for (const [label, text] of rows) lines.push(`- ${label}: ${text}`);
    const swot = chatObj(latest.swot);
    const swotBits: string[] = [];
    for (const key of ['willDo', 'willEndure', 'strengths', 'weaknesses', 'opportunities', 'threats'] as const) {
      const cells = Array.isArray(swot[key])
        ? swot[key].filter((v: unknown): v is string => typeof v === 'string' && v.trim().length > 0).slice(0, 2)
        : [];
      if (cells.length) swotBits.push(`${key}: ${cells.map((v) => clip(String(v), 130)).join(' / ')}`);
    }
    if (swotBits.length) lines.push(`- SWOT stated: ${swotBits.join(' · ')}`);
    if (rating || score != null) {
      lines.push(`- Site verdict: ${rating || 'n/a'}${score != null ? ` (${score}/100${grade ? `, ${grade}` : ''})` : ''}`);
    }
    return lines.join('\n');
  }

  const lines: string[] = [];
  if (rating) {
    const scoreBit = score != null ? ` (${score}/100${grade ? `, ${grade}` : ''})` : '';
    const priceBit = price ? ` at ₹${price}` : '';
    lines.push(`**${r.name} (${r.sym}) is rated ${rating}**${scoreBit}${priceBit}.`);
  } else {
    lines.push(`**${r.name} (${r.sym})**${price ? ` — price ₹${price}` : ''}.`);
  }
  if (typeof r.verdict.summary === 'string' && r.verdict.summary.trim()) {
    lines.push('', clip(r.verdict.summary, 360));
  }

  const details: string[] = [];
  const quality = stockQualityBits(r);
  if (quality) details.push(`- Quality: ${quality}`);
  const valuation = stockValuationBits(r);
  if (valuation) details.push(`- Valuation: ${valuation}`);
  const growthBits = [
    m.revenueGrowth != null ? `Revenue growth ${chatNum(m.revenueGrowth)}%` : null,
    m.earningsGrowth != null ? `Earnings growth ${chatNum(m.earningsGrowth)}%` : null,
    m.debtToEquity != null ? `Debt/Equity ${chatNum(m.debtToEquity, 2)}` : null,
    m.beta != null ? `Beta ${chatNum(m.beta, 2)}` : null,
    m.promoterHolding != null ? `Promoter holding ${chatNum(m.promoterHolding)}%` : null,
    m.fiiHolding != null ? `FII holding ${chatNum(m.fiiHolding)}%` : null,
  ].filter(Boolean);
  if (growthBits.length) details.push(`- Growth & ownership: ${growthBits.join(' · ')}`);
  const checks = stockModelCheckBits(r);
  if (checks) details.push(`- Model checks: ${checks}`);
  const fin = chatObj(r.a.financials);
  const views = chatObj(fin.views);
  const view = chatObj(views[String(fin.defaultView ?? '')] || views.standalone || views.consolidated);
  const derived = chatObj(view.derived);
  const finBits = [
    derived.latestYear ? `FY ${String(derived.latestYear).slice(0, 4)}` : null,
    derived.sales != null ? `sales ₹${chatNum(derived.sales, 0)} Cr` : null,
    derived.netProfit != null ? `net profit ₹${chatNum(derived.netProfit, 0)} Cr` : null,
    derived.operatingMargin != null ? `operating margin ${chatNum(derived.operatingMargin)}%` : null,
    derived.totalDebt != null ? `total debt ₹${chatNum(derived.totalDebt, 0)} Cr` : null,
  ].filter(Boolean);
  if (finBits.length) details.push(`- Annual financials: ${finBits.join(' · ')}`);
  const management = chatObj(r.a.management);
  if (management.grade || management.score != null || typeof management.thesis === 'string') {
    let line = `- Management: ${management.grade ?? ''}${management.score != null ? ` (${management.score}/100)` : ''}`.replace(/\s+/g, ' ').trim();
    if (typeof management.thesis === 'string' && management.thesis.trim()) line += ` — ${clip(management.thesis, 240)}`;
    details.push(line);
  }
  const peers = Array.isArray(r.a.peers)
    ? r.a.peers.map((p: any) => String(p?.symbol ?? '')).filter(Boolean).slice(0, 6)
    : [];
  if (peers.length) details.push(`- Peers: ${peers.join(', ')}`);
  if (r.opinion.stance || r.opinion.thesis) {
    let line = `- Long-term stance: ${r.opinion.stance ?? 'n/a'}${r.opinion.conviction != null ? ` (${r.opinion.conviction}% conviction)` : ''}`;
    if (typeof r.opinion.thesis === 'string' && r.opinion.thesis.trim()) line += ` — ${clip(r.opinion.thesis, 300)}`;
    details.push(line);
  }
  if (latest) {
    details.push(`- Latest concall ${latest.period ?? ''}: ${clip(String(latest.summary ?? ''), 380)}`);
    const highlights = Array.isArray(latest.highlights)
      ? latest.highlights.filter((h: unknown): h is string => typeof h === 'string' && h.trim().length > 0).slice(0, 2)
      : [];
    for (const h of highlights) details.push(`  - ${clip(h, 190)}`);
  }
  const risks = Array.isArray(r.opinion.risks)
    ? r.opinion.risks.filter((x: unknown): x is string => typeof x === 'string' && x.trim().length > 0).slice(0, 3)
    : [];
  if (risks.length) details.push(`- Risks: ${risks.map((x) => clip(x, 170)).join('; ')}`);
  const extras = extraDigest
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => /^(Company profile:|Business highlights:|Shareholding:|Supply-chain disclosures:|Recent headlines on file:)/.test(line));
  for (const line of extras) details.push(`- ${line}`);

  if (details.length) lines.push('', '**Details**', ...details);
  lines.push('', `Source: [${r.name} Stock Insights](/stock/${r.sym}?tab=insights)`);
  return lines.join('\n');
}

function buildComparisonFallback(rows: ParsedChatStockRow[]): string {
  const ranked = [...rows].sort((a, b) => Number(b.verdict.score ?? -1) - Number(a.verdict.score ?? -1));
  const winner = ranked[0];
  const winRating = typeof winner.verdict.rating === 'string' ? winner.verdict.rating : 'n/a';
  const winScore = typeof winner.verdict.score === 'number' ? `${winner.verdict.score}/100` : 'n/a';
  const others = ranked.slice(1).map((r) => {
    const rating = typeof r.verdict.rating === 'string' ? r.verdict.rating : 'n/a';
    const score = typeof r.verdict.score === 'number' ? ` (${r.verdict.score}/100)` : '';
    return `${r.sym} ${rating}${score}`;
  });
  const lines = [
    `**${winner.sym} ranks best** — ${winner.name} is ${winRating} (${winScore})${others.length ? ` vs ${others.join(', ')}` : ''}.`,
    '',
    '**Why:**',
  ];
  lines.push(`- Verdict score: ${ranked.map((r) => `${r.sym} ${r.verdict.score != null ? `${r.verdict.score}/100` : 'n/a'}${r.verdict.grade ? ` (${r.verdict.grade})` : ''}`).join(' vs ')}`);
  lines.push(`- Valuation: ${ranked.map((r) => {
    const bits = stockValuationBits(r);
    return `${r.sym} ${bits || 'valuation not on file'}`;
  }).join(' vs ')}`);
  lines.push(`- Quality: ${ranked.map((r) => {
    const bits = stockQualityBits(r);
    return `${r.sym} ${bits || 'quality metrics not on file'}`;
  }).join(' vs ')}`);
  const checkBits = ranked.map((r) => {
    const checks = stockModelCheckBits(r);
    return `${r.sym} ${checks || 'not on file'}`;
  });
  if (checkBits.some((line) => !line.endsWith('not on file'))) lines.push(`- Model checks: ${checkBits.join(' vs ')}`);
  lines.push(`- Latest concalls: ${ranked.map((r) => {
    const latest = latestCallForChat(r.c);
    return `${r.sym} ${latest ? `${latest.period ?? 'latest call'}: ${clip(String(latest.summary ?? ''), 220)}` : 'no concall summary on file'}`;
  }).join(' vs ')}`);
  lines.push('', '**Company snapshots**');
  for (const r of ranked) {
    const bits: string[] = [];
    const price = chatNum(r.a.price);
    if (price) bits.push(`price ₹${price}`);
    const rating = typeof r.verdict.rating === 'string' ? r.verdict.rating : '';
    if (rating) {
      const score = typeof r.verdict.score === 'number' ? ` (${r.verdict.score}/100${r.verdict.grade ? `, ${r.verdict.grade}` : ''})` : '';
      bits.push(`${rating}${score}`);
    }
    if (r.metrics.pe != null) bits.push(`PE ${chatNum(r.metrics.pe)}`);
    if (r.metrics.roe != null) bits.push(`ROE ${chatNum(r.metrics.roe)}%`);
    const latest = latestCallForChat(r.c);
    if (latest?.period) bits.push(`latest call ${latest.period}`);
    lines.push(`- [${r.name} (${r.sym})](/stock/${r.sym}?tab=insights)${bits.length ? `: ${bits.join(' · ')}` : ''}`);
  }
  return lines.join('\n');
}

/**
 * Readable, self-contained stock answer built from site artifacts. Used when
 * the AI reader is unavailable so chat still contains the facts instead of a
 * pointer to another page.
 */
export function buildStockFallbackAnswer(
  question: string,
  stocks: ChatStockRow[],
  comparison = false,
  extraDigest = '',
): string {
  const rows = (Array.isArray(stocks) ? stocks : [])
    .map(parseChatStockRow)
    .filter((row) => Boolean(row.sym || row.name));
  if (!rows.length) return 'No company data is on file for that question.';
  const asksCompare = comparison
    || (rows.length > 1 && /\b(compare|vs|versus|better|which)\b/i.test(question));
  if (asksCompare && rows.length > 1) return buildComparisonFallback(rows);
  if (!asksCompare) {
    const peerAnswer = buildStockPeersAnswer(question, stocks);
    if (peerAnswer) return peerAnswer;
  }
  const metricAnswer = buildStockMetricAnswer(question, stocks);
  if (metricAnswer) return metricAnswer;
  if (rows.length === 1) return buildSingleStockFallback(question, rows[0], extraDigest);
  return rows.map((row) => buildSingleStockFallback(question, row, extraDigest)).join('\n\n');
}

/* ---------- Focused answers: company metrics and ranked lists ---------- */

function chatFinite(value: unknown): number | null {
  if (value == null || value === '') return null;
  const n = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(n) ? n : null;
}

function chatInrCr(value: unknown): string | null {
  const n = chatFinite(value);
  if (n == null) return null;
  return `₹${n < 0 ? '-' : ''}${Math.abs(n).toLocaleString('en-IN', { maximumFractionDigits: 0 })} Cr`;
}

function chatRupee(value: unknown, digits = 2): string | null {
  const n = chatFinite(value);
  if (n == null) return null;
  return `₹${n < 0 ? '-' : ''}${Math.abs(n).toLocaleString('en-IN', { maximumFractionDigits: digits })}`;
}

function chatStockFinancialView(analysis: unknown): {
  view: Record<string, any>;
  derived: Record<string, any>;
  snapshot: Record<string, any>;
  years: Record<string, any>[];
  latest: Record<string, any> | null;
  ttm: Record<string, any> | null;
  kind: string;
} {
  const a = chatObj(analysis);
  const fin = chatObj(a.financials);
  const views = chatObj(fin.views);
  const requested = String(fin.defaultView ?? '').trim();
  const view = chatObj(
    views[requested]
    || views.consolidated
    || views.standalone,
  );
  const derived = chatObj(view.derived);
  const snapshot = chatObj(view.snapshot);
  const years = (Array.isArray(derived.byYear) ? derived.byYear : []).map(chatObj);
  const annual = years.filter((row) => /^\d{4}/.test(String(row.year ?? '')));
  const latest = annual.length ? annual[annual.length - 1] : null;
  const ttm = years.find((row) => String(row.year ?? '').toUpperCase() === 'TTM') ?? null;
  const kind = String(view.kind ?? requested ?? '').trim();
  return { view, derived, snapshot, years, latest, ttm, kind };
}

export interface ChatMetricAsk {
  key: string;
  label: string;
}

/** Financial metrics explicitly requested by a question, in reading order. */
export function chatMetricAsks(text: string): ChatMetricAsk[] {
  const q = String(text ?? '');
  const asks: ChatMetricAsk[] = [];
  const add = (key: string, label: string) => {
    if (!asks.some((ask) => ask.key === key)) asks.push({ key, label });
  };
  const has = (re: RegExp) => re.test(q);

  if (has(/\b(?:profit|earnings|net profit)\s+growth\b|\bgrowth\s+in\s+(?:profit|earnings)\b/i)) add('earningsGrowth', 'Profit growth');
  if (has(/\b(?:sales|revenue|turnover|income)\s+growth\b|\bgrowth\s+in\s+(?:sales|revenue|turnover)\b/i)) add('revenueGrowth', 'Revenue growth');
  if (has(/\b(?:net|profit)\s+margin\b|\bnet margin\b/i)) add('netMargin', 'Net margin');
  if (has(/\b(?:operating|opm)\s+margin\b|\bopm\b/i)) add('operatingMargin', 'Operating margin');
  if (has(/\b(?:fair\s+value|intrinsic\s+value|valuation|target\s+price|margin\s+of\s+safety|upside)\b/i)) add('fairValue', 'Fair value');
  if (has(/\bp\/e\b|\bpe\s+ratio\b|\bprice\s*(?:to|\/)\s*earnings\b|\bpe\b/i)) add('pe', 'PE ratio');
  if (has(/\bp\/b\b|\bpb\s+ratio\b|\bprice\s*(?:to|\/)\s*book\b|\bpb\b/i)) add('pb', 'P/B ratio');
  if (has(/\bpeg\b/i)) add('peg', 'PEG');
  if (has(/\broe\b|return on equity/i)) add('roe', 'ROE');
  if (has(/\broce\b|return on capital employed/i)) add('roce', 'ROCE');
  if (has(/\broa\b|return on assets/i)) add('roa', 'ROA');
  if (!asks.some((ask) => ask.key === 'earningsGrowth')
    && has(/\b(?:net\s+profit|profit\s+after\s+tax|\bpat\b|net\s+earnings|net\s+income|profit|earnings)\b/i)) {
    add('netProfit', 'Net profit');
  }
  if (!asks.some((ask) => ask.key === 'revenueGrowth')
    && has(/\b(?:sales|revenue|turnover|total\s+income|top\s+line)\b/i)) {
    add('sales', 'Revenue');
  }
  if (has(/\b(?:market\s+cap|market\s+capitali[sz]ation|mcap)\b/i)) add('marketCap', 'Market cap');
  if (!asks.some((ask) => ask.key === 'fairValue' || ask.key === 'pe' || ask.key === 'pb')
    && has(/\b(?:share\s+price|stock\s+price|current\s+price|price|cmp|trading\s+at)\b/i)) {
    add('price', 'Share price');
  }
  if (has(/\bdividend(?:\s+yield)?\b/i)) add('dividendYield', 'Dividend yield');
  if (has(/\beps\b|earnings\s+per\s+share/i)) add('eps', 'EPS');
  if (has(/\bbook\s+value\b/i)) add('bookValue', 'Book value');
  if (has(/\b(?:debt\s*(?:to|\/)\s*equity|debt\/equity|d\/e)\b/i)) add('debtToEquity', 'Debt/Equity');
  else if (has(/\b(?:total\s+debt|debt)\b/i)) add('totalDebt', 'Total debt');
  if (has(/\bpromoter(?:\s+holding|\s+stake|\s+ownership)?\b/i)) add('promoterHolding', 'Promoter holding');
  if (has(/\bfii(?:\s+holding|\s+stake|\s+ownership)?\b/i)) add('fiiHolding', 'FII holding');
  if (has(/\b52[-\s]?week\b|\b52w\b/i)) add('fiftyTwoWeek', '52-week range');
  if (has(/\bbeta\b/i)) add('beta', 'Beta');
  if (has(/\bnet\s+worth\b/i)) add('netWorth', 'Net worth');
  if (has(/\bface\s+value\b/i)) add('faceValue', 'Face value');
  return asks;
}

function chatFiscalYear(value: unknown): string {
  const year = String(value ?? '').match(/^(\d{4})/);
  return year ? `FY ${year[1]}` : '';
}

function chatGrowthText(current: number | null, prior: number | null): string | null {
  if (current == null || prior == null || prior === 0) return null;
  const change = ((current - prior) / Math.abs(prior)) * 100;
  const direction = change >= 0 ? 'up' : 'down';
  return `${direction} ${Math.abs(change).toFixed(1).replace(/\.0$/, '')}%`;
}

interface ChatMetricFact {
  label: string;
  value: string | null;
  period?: string;
  notes: string[];
}

function chatMetricFact(analysis: unknown, key: string): ChatMetricFact {
  const a = chatObj(analysis);
  const m = chatObj(a.metrics);
  const verdict = chatObj(a.verdict);
  const fin = chatStockFinancialView(a);
  const { derived, snapshot, latest, ttm, kind } = fin;
  const basis = kind ? `, ${kind}` : '';
  const missing = (label: string): ChatMetricFact => ({ label, value: null, notes: [] });

  if (key === 'netProfit' || key === 'sales') {
    const isProfit = key === 'netProfit';
    const label = isProfit ? 'Net profit' : 'Revenue';
    const current = chatFinite(isProfit ? latest?.netProfit ?? derived.netProfit : latest?.sales ?? derived.sales);
    if (current == null) return missing(label);
    const latestYear = latest?.year ?? derived.latestYear;
    const priorYearRow = fin.years.filter((row) => /^\d{4}/.test(String(row.year ?? ''))).slice(-2)[0];
    const prior = chatFinite(isProfit ? priorYearRow?.netProfit : priorYearRow?.sales);
    const priorYear = priorYearRow?.year;
    const ttmValue = chatFinite(isProfit ? ttm?.netProfit : ttm?.sales);
    const growth = chatGrowthText(current, prior);
    const notes: string[] = [];
    if (prior != null && priorYear) {
      notes.push(`${chatFiscalYear(priorYear)} ${isProfit ? 'net profit' : 'revenue'} was ${chatInrCr(prior)}${growth ? `; ${chatFiscalYear(latestYear)} is ${growth}` : ''}.`);
    }
    if (ttmValue != null) {
      notes.push(`TTM ${isProfit ? 'net profit' : 'revenue'} is ${chatInrCr(ttmValue)}.`);
    }
    return { label, value: chatInrCr(current), period: `${chatFiscalYear(latestYear)}${basis}`, notes };
  }

  if (key === 'netWorth' || key === 'totalDebt') {
    const isWorth = key === 'netWorth';
    const value = chatFinite(isWorth ? derived.netWorth : derived.totalDebt);
    if (value == null) return missing(isWorth ? 'Net worth' : 'Total debt');
    return {
      label: isWorth ? 'Net worth' : 'Total debt',
      value: chatInrCr(value),
      period: `${chatFiscalYear(derived.latestYear)}${basis}`,
      notes: [],
    };
  }

  if (key === 'fairValue') {
    const fair = chatFinite(verdict.fairValueMid);
    if (fair == null) return missing('Fair value');
    const low = chatFinite(verdict.fairValueLow);
    const high = chatFinite(verdict.fairValueHigh);
    const mos = chatFinite(verdict.marginOfSafety);
    const price = chatFinite(a.price);
    const notes: string[] = [];
    if (low != null && high != null) notes.push(`Fair-value range: ${chatRupee(low, 0)}–${chatRupee(high, 0)}.`);
    if (mos != null) notes.push(`Margin of safety: ${mos >= 0 ? '+' : ''}${mos.toFixed(0)}%${price != null ? ` vs current price ${chatRupee(price, 0)}` : ''}.`);
    return { label: 'Fair value', value: chatRupee(fair, 0), period: 'site valuation model', notes };
  }

  if (key === 'fiftyTwoWeek') {
    const low = chatFinite(m.fiftyTwoWeekLow);
    const high = chatFinite(m.fiftyTwoWeekHigh);
    if (low == null || high == null) return missing('52-week range');
    return { label: '52-week range', value: `${chatRupee(low, 0)}–${chatRupee(high, 0)}`, notes: [] };
  }

  if (key === 'faceValue') {
    const value = chatFinite(snapshot.faceValue);
    if (value == null) return missing('Face value');
    return { label: 'Face value', value: chatRupee(value), notes: [] };
  }

  if (key === 'marketCap') {
    const value = chatFinite(a.marketCap);
    if (value == null) return missing('Market cap');
    return { label: 'Market cap', value: chatInrCr(value / 1e7), notes: [] };
  }

  if (key === 'price') {
    const value = chatFinite(a.price);
    if (value == null) return missing('Share price');
    return { label: 'Share price', value: chatRupee(value), notes: [] };
  }

  if (key === 'eps' || key === 'bookValue') {
    const value = chatFinite(m[key]);
    if (value == null) return missing(key === 'eps' ? 'EPS' : 'Book value');
    return {
      label: key === 'eps' ? 'EPS' : 'Book value',
      value: chatRupee(value),
      ...(derived.latestYear ? { period: chatFiscalYear(derived.latestYear) } : {}),
      notes: [],
    };
  }

  const percentLabels: Record<string, string> = {
    roe: 'ROE',
    roce: 'ROCE',
    roa: 'ROA',
    netMargin: 'Net margin',
    operatingMargin: 'Operating margin',
    revenueGrowth: 'Revenue growth',
    earningsGrowth: 'Profit growth',
    dividendYield: 'Dividend yield',
    promoterHolding: 'Promoter holding',
    fiiHolding: 'FII holding',
  };
  if (key in percentLabels) {
    const value = chatFinite(m[key]);
    if (value == null) return missing(percentLabels[key]);
    return { label: percentLabels[key], value: `${value.toFixed(1).replace(/\.0$/, '')}%`, notes: [] };
  }

  const numberLabels: Record<string, string> = {
    pe: 'PE ratio',
    pb: 'P/B ratio',
    peg: 'PEG',
    beta: 'Beta',
    debtToEquity: 'Debt/Equity',
  };
  if (key in numberLabels) {
    const value = chatFinite(m[key]);
    if (value == null) return missing(numberLabels[key]);
    return { label: numberLabels[key], value: value.toFixed(2).replace(/\.?0+$/, '') || '0', notes: [] };
  }

  return missing(key);
}

function chatMetricInlineLabel(ask: ChatMetricAsk): string {
  const names: Record<string, string> = {
    netProfit: 'net profit',
    sales: 'revenue',
    netWorth: 'net worth',
    totalDebt: 'total debt',
    fairValue: 'fair value',
    fiftyTwoWeek: '52-week range',
    faceValue: 'face value',
    marketCap: 'market cap',
    price: 'share price',
    eps: 'EPS',
    bookValue: 'book value',
    roe: 'ROE',
    roce: 'ROCE',
    roa: 'ROA',
    netMargin: 'net margin',
    operatingMargin: 'operating margin',
    revenueGrowth: 'revenue growth',
    earningsGrowth: 'profit growth',
    dividendYield: 'dividend yield',
    promoterHolding: 'promoter holding',
    fiiHolding: 'FII holding',
    pe: 'PE ratio',
    pb: 'P/B ratio',
    peg: 'PEG',
    beta: 'beta',
    debtToEquity: 'Debt/Equity',
  };
  return names[ask.key] ?? ask.label;
}

/** Direct, focused answer for a company metric question. */
export function buildStockMetricAnswer(question: string, stocks: ChatStockRow[]): string | null {
  const asks = chatMetricAsks(question);
  if (!asks.length) return null;
  const rows = (Array.isArray(stocks) ? stocks : [])
    .map(parseChatStockRow)
    .filter((row) => Boolean(row.sym || row.name));
  if (!rows.length) return null;

  if (rows.length === 1) {
    const r = rows[0];
    const facts = asks.map((ask) => ({ ask, fact: chatMetricFact(r.a, ask.key) }));
    const lines: string[] = [];
    if (facts.length === 1) {
      const { ask, fact } = facts[0];
      const inlineLabel = chatMetricInlineLabel(ask);
      if (!fact.value) {
        lines.push(`**${r.name} (${r.sym}) — ${inlineLabel} is not on file.**`);
        lines.push('', `The site's published data does not carry ${inlineLabel} for ${r.name}. Try a broader company question for the figures that are available.`);
        return lines.join('\n');
      }
      const period = fact.period ? ` in ${fact.period}` : '';
      lines.push(`**${r.name} (${r.sym}) ${inlineLabel}: ${fact.value}${period}.**`);
      for (const note of fact.notes) lines.push(`- ${note}`);
      const rating = typeof r.verdict.rating === 'string' ? r.verdict.rating.trim() : '';
      const score = chatFinite(r.verdict.score);
      if (rating || score != null) {
        lines.push('', `Site verdict for context: **${rating || 'n/a'}**${score != null ? ` (${score}/100${r.verdict.grade ? `, ${r.verdict.grade}` : ''})` : ''}.`);
      }
      return lines.join('\n');
    }
    lines.push(`**${r.name} (${r.sym}) — key figures**`);
    for (const { ask, fact } of facts) {
      if (!fact.value) {
        lines.push(`- **${ask.label}:** not on file for this company`);
      } else {
        const period = fact.period ? ` (${fact.period})` : '';
        lines.push(`- **${ask.label}:** ${fact.value}${period}`);
        for (const note of fact.notes) lines.push(`  - ${note}`);
      }
    }
    return lines.join('\n');
  }

  const lines = [`**${asks.map((ask) => ask.label).join(', ')} by company**`];
  for (const r of rows) {
    const parts = asks.map((ask) => {
      const fact = chatMetricFact(r.a, ask.key);
      return `${ask.label} ${fact.value ?? 'not on file'}`;
    });
    lines.push(`- **${r.name} (${r.sym})**: ${parts.join(' · ')}`);
  }
  return lines.join('\n');
}

/** Focused list of the listed peers on file for a company. */
export function buildStockPeersAnswer(question: string, stocks: ChatStockRow[]): string | null {
  if (!/\b(?:peers?|competitors?)\b/i.test(question)) return null;
  const rows = (Array.isArray(stocks) ? stocks : [])
    .map(parseChatStockRow)
    .filter((row) => Boolean(row.sym || row.name));
  if (!rows.length) return null;
  const lines: string[] = [];
  for (const r of rows) {
    const peers = Array.isArray(r.a.peers)
      ? r.a.peers.map(chatObj).filter((peer) => typeof peer.symbol === 'string' && peer.symbol.trim())
      : [];
    if (!peers.length) {
      lines.push(`**${r.name} (${r.sym}) — peers are not on file.**`);
      continue;
    }
    lines.push(`**${r.name} (${r.sym}) — peers on file**`);
    for (const peer of peers.slice(0, 10)) {
      const name = typeof peer.name === 'string' && peer.name.trim() ? peer.name.trim() : String(peer.symbol);
      const detail = [peer.industry, peer.sector].filter((value) => typeof value === 'string' && value.trim()).join(' · ');
      lines.push(`- **${name} (${peer.symbol})**${detail ? ` — ${detail}` : ''}`);
    }
    lines.push('', 'These are the closest listed comparables in the site data; compare business mix, growth, margins, ROE/ROCE, debt and valuation before ranking them.');
  }
  return lines.join('\n');
}

/** True when the question asks for a ranked list of stocks, not one company. */
export function isChatRankingQuestion(question: string): boolean {
  const q = String(question ?? '');
  if (/\bwhich\s+(?:stock|company|share|bank)\b/i.test(q)) return true;
  if (/\b(?:best|top|highest|lowest|cheapest|largest|biggest|leading)\b[^?]{0,45}\b(?:stock|stocks|company|companies|shares?|banks?|ideas?)\b/i.test(q)) return true;
  if (/\b(?:top\s+ideas?|top\s+picks?|rank(?:ed|ing)?|according\s+to\s+insights?|insights?\s+(?:ranking|top|best))\b/i.test(q)) return true;
  return false;
}

interface ChatRankCandidate {
  sym: string;
  name: string;
  sector: string;
  industry: string;
  a: Record<string, any>;
  metrics: Record<string, any>;
  verdict: Record<string, any>;
  derived: Record<string, any>;
  snapshot: Record<string, any>;
  funda: number | null;
  tech: number | null;
  blended: number | null;
}

export function chatTechScores(techFile: unknown): Map<string, number> {
  const rows = chatObj(techFile).rows;
  const out = new Map<string, number>();
  if (!Array.isArray(rows)) return out;
  for (const raw of rows) {
    const row = chatObj(raw);
    const sym = typeof row.symbol === 'string' ? row.symbol.trim().toUpperCase() : '';
    const score = chatFinite(row.techScore);
    if (sym && score != null) out.set(sym, score);
  }
  return out;
}

function buildChatRankCandidates(stocks: Record<string, unknown> | null | undefined, techFile?: unknown): ChatRankCandidate[] {
  if (!stocks || typeof stocks !== 'object') return [];
  const tech = chatTechScores(techFile);
  const out: ChatRankCandidate[] = [];
  for (const [symRaw, rawRow] of Object.entries(stocks)) {
    const sym = symRaw.trim().toUpperCase();
    const a = chatObj(rawRow);
    const verdict = chatObj(a.verdict);
    const metrics = chatObj(a.metrics);
    const fin = chatStockFinancialView(a);
    const funda = chatFinite(verdict.score);
    const techScore = tech.get(sym) ?? null;
    const blended = funda != null && techScore != null
      ? Math.round(techScore * 0.5 + funda * 0.5)
      : null;
    out.push({
      sym,
      name: typeof a.name === 'string' && a.name.trim() ? a.name.trim() : sym,
      sector: typeof a.sector === 'string' ? a.sector.trim() : '',
      industry: typeof a.industry === 'string' ? a.industry.trim() : '',
      a,
      metrics,
      verdict,
      derived: fin.derived,
      snapshot: fin.snapshot,
      funda,
      tech: techScore,
      blended,
    });
  }
  return out;
}

const CHAT_SECTOR_ALIASES: { re: RegExp; label: string; test: (text: string, sector: string, industry: string) => boolean }[] = [
  {
    re: /\b(?:it\s+(?:sector|stocks?|companies|services|space)|information\s+technology|software\s+(?:stocks?|companies|sector)|tech\s+(?:stocks?|companies|sector))\b/i,
    label: 'IT',
    test: (text, sector) => /\bIT\b/i.test(text) || /software|information technology/i.test(text) || /^(?:it|technology)/i.test(sector),
  },
  {
    re: /\b(?:pharma|pharmaceuticals?|drug\s+(?:stocks?|companies|makers?))\b/i,
    label: 'pharma',
    test: (text) => /pharma|healthcare|drug/i.test(text),
  },
  {
    re: /\b(?:hospitals?|healthcare\s+services?)\b/i,
    label: 'hospitals',
    test: (text) => /hospital|healthcare services|medical facilities/i.test(text),
  },
  {
    re: /\b(?:auto\s+ancillary|auto\s+parts?|auto\s+components?)\b/i,
    label: 'auto ancillary',
    test: (text) => /auto ancillary|auto parts|auto components/i.test(text),
  },
  {
    re: /\b(?:auto|automobile|automotive|car\s+(?:stocks?|makers?|companies))\b/i,
    label: 'auto',
    test: (_text, sector, industry) => /^auto/i.test(sector) || /automobile|auto|vehicle/i.test(industry),
  },
  {
    re: /\b(?:fmcg|consumer\s+staples|consumer\s+goods)\b/i,
    label: 'FMCG',
    test: (_text, sector, industry) => /fmcg|consumer staples|consumer goods|personal care|packaged foods|food products/i.test(`${sector} ${industry}`),
  },
  {
    re: /\b(?:metals?|steel|mining)\b/i,
    label: 'metals',
    test: (text) => /metal|steel|mining|mineral/i.test(text),
  },
  {
    re: /\b(?:oil|gas|energy|petroleum|refiner(?:y|ies)|refining)\b/i,
    label: 'oil, gas and energy',
    test: (text) => /oil|gas|energy|petroleum|refin|coal/i.test(text),
  },
  {
    re: /\bpower\b/i,
    label: 'power',
    test: (text) => /power|electric|utilit/i.test(text),
  },
  {
    re: /\bcement\b/i,
    label: 'cement',
    test: (text) => /cement/i.test(text),
  },
  {
    re: /\b(?:chemicals?|specialty\s+chemicals?|speciality\s+chemicals?)\b/i,
    label: 'chemicals',
    test: (text) => /chemical/i.test(text),
  },
  {
    re: /\bdefen[cs]e\b/i,
    label: 'defence',
    test: (text) => /defen[cs]e|aerospace/i.test(text),
  },
  {
    re: /\b(?:real\s+estate|realty|property)\b/i,
    label: 'real estate',
    test: (text) => /real estate|realty|construction/i.test(text),
  },
  {
    re: /\b(?:infrastructure|capital\s+goods)\b/i,
    label: 'capital goods and infrastructure',
    test: (text) => /capital goods|infrastructure|engineering|construction|electrical equipment|industrial/i.test(text),
  },
  {
    re: /\brailways?\b/i,
    label: 'railways',
    test: (text) => /railway|rail/i.test(text),
  },
  {
    re: /\b(?:telecom|telecommunication)\b/i,
    label: 'telecom',
    test: (text) => /telecom|communication/i.test(text),
  },
  {
    re: /\binsurance\b/i,
    label: 'insurance',
    test: (text) => /insurance/i.test(text),
  },
  {
    re: /\b(?:finance|financial\s+services|nbfcs?)\b/i,
    label: 'financials',
    test: (text) => /financ|bank|nbfc/i.test(text),
  },
  {
    re: /\bretail(?:ing|ers?)?\b/i,
    label: 'retail',
    test: (text) => /retail/i.test(text),
  },
  {
    re: /\bhotels?\b/i,
    label: 'hotels',
    test: (text) => /hotel|hospitality|resort/i.test(text),
  },
  {
    re: /\btextiles?\b/i,
    label: 'textiles',
    test: (text) => /textile|apparel|garment/i.test(text),
  },
  {
    re: /\blogistics\b/i,
    label: 'logistics',
    test: (text) => /logistic|shipping|transport|freight|courier/i.test(text),
  },
  {
    re: /\b(?:renewables?|solar|wind\s+energy)\b/i,
    label: 'renewables',
    test: (text) => /renewable|solar|wind|green energy/i.test(text),
  },
  {
    re: /\b(?:jewellery|jewelry|gold\s+retail)\b/i,
    label: 'jewellery',
    test: (text) => /jewel/i.test(text),
  },
  {
    re: /\b(?:media|entertainment|broadcast)\b/i,
    label: 'media',
    test: (text) => /media|entertainment|broadcast|publishing/i.test(text),
  },
  {
    re: /\b(?:agro\s+chemicals?|agrochemicals?|fertilizers?|fertilisers?|pesticides?)\b/i,
    label: 'agro chemicals',
    test: (text) => /agro|fertil|pesticide|agricultur/i.test(text),
  },
  {
    re: /\b(?:consumer\s+durables?|electronics|ems)\b/i,
    label: 'consumer durables and electronics',
    test: (text) => /consumer durables|electronic|ems|equipment/i.test(text),
  },
];

function chatQuestionSector(question: string, sectorAnalysis: unknown): { label: string; slug?: string; test: (row: ChatRankCandidate) => boolean } | null {
  const q = String(question ?? '');
  const sa = chatObj(sectorAnalysis);
  const symbolSectors = chatObj(sa.symbolSectors);
  const sectorRows = (Array.isArray(sa.sectors) ? sa.sectors : []).map(chatObj);
  const slugOf = (sym: string): string => String(symbolSectors[sym] ?? '').trim();
  const slugLabel = (slug: string): string => {
    const row = sectorRows.find((item: Record<string, any>) => item.slug === slug);
    return typeof row?.name === 'string' && row.name.trim() ? row.name.trim() : slug;
  };

  const psuMatch = q.match(/\b(?:psu|public[- ]sector|government)\s+banks?\b/i);
  if (psuMatch) {
    const label = slugLabel('psu-banks');
    return {
      label: psuMatch[0].toLowerCase().includes('public') ? 'PSU banks' : 'PSU banks',
      slug: 'psu-banks',
      test: (row) => slugOf(row.sym) === 'psu-banks'
        || /public sector bank/i.test(row.industry)
        || (sectorRows.length > 0 && /psu banks/i.test(label) && slugOf(row.sym) === 'psu-banks'),
    };
  }
  if (/\bprivate(?:\s+sector)?\s+banks?\b/i.test(q)) {
    return {
      label: 'private banks',
      slug: 'private-banks',
      test: (row) => slugOf(row.sym) === 'private-banks'
        || (sectorRows.length === 0 && /banks - regional/i.test(row.industry) && !/public sector bank/i.test(row.industry)),
    };
  }
  if (/\b(?:nbfcs?|non[- ]banking\s+financial|shadow\s+banks?)\b/i.test(q)) {
    return {
      label: 'NBFCs',
      slug: 'nbfc',
      test: (row) => slugOf(row.sym) === 'nbfc' || /nbfc|non[- ]?banking/i.test(`${row.sector} ${row.industry}`),
    };
  }
  if (/\b(?:banking|banks?|bank\s+(?:stocks?|shares?|companies))\b/i.test(q)) {
    return {
      label: 'banking',
      test: (row) => {
        const text = `${row.sector} ${row.industry}`;
        if (/non[- ]?banking|nbfc/i.test(text)) return false;
        const slug = slugOf(row.sym);
        if (slug === 'psu-banks' || slug === 'private-banks') return true;
        return /\bbanks?\b/i.test(text);
      },
    };
  }

  for (const alias of CHAT_SECTOR_ALIASES) {
    if (!alias.re.test(q)) continue;
    return {
      label: alias.label,
      test: (row) => alias.test(`${row.sector} ${row.industry}`, row.sector, row.industry),
    };
  }

  const qNorm = ` ${normalizeChatName(q)} `;
  for (const sector of sectorRows) {
    const slug = typeof sector.slug === 'string' ? sector.slug.trim() : '';
    const name = typeof sector.name === 'string' ? normalizeChatName(sector.name) : '';
    if (!slug || name.length < 4 || slug === 'psu-banks' || slug === 'private-banks' || slug === 'nbfc') continue;
    if (!qNorm.includes(` ${name} `)) continue;
    return {
      label: typeof sector.name === 'string' ? sector.name.trim() : slug,
      slug,
      test: (row) => slugOf(row.sym) === slug,
    };
  }
  return null;
}

interface ChatRankSpec {
  key: string;
  label: string;
  direction: 'asc' | 'desc';
  unit: 'cr' | 'rupee' | 'pct' | 'number' | 'mcap';
}

function chatRankingSpec(question: string): ChatRankSpec | null {
  const q = String(question ?? '');
  const asks = chatMetricAsks(q);
  const low = /\b(?:lowest|smallest|least|cheapest|minimum|min)\b/i.test(q)
    && !/\b(?:highest|largest|biggest|maximum|max|most|best|top)\b/i.test(q);
  const pick = (key: string, label: string, unit: ChatRankSpec['unit'], defaultDirection: 'asc' | 'desc' = 'desc'): ChatRankSpec => ({
    key,
    label,
    unit,
    direction: key === 'pe' || key === 'pb' || key === 'peg' || key === 'debtToEquity'
      ? (/\b(?:highest|largest|biggest|maximum|max|most)\b/i.test(q) ? 'desc' : 'asc')
      : (low ? 'asc' : defaultDirection),
  });

  if (/\bcheapest\b/i.test(q) && !asks.length) return pick('pe', 'PE ratio', 'number', 'asc');
  for (const ask of asks) {
    switch (ask.key) {
      case 'netProfit': return pick('netProfit', 'net profit', 'cr');
      case 'sales': return pick('sales', 'revenue', 'cr');
      case 'netWorth': return pick('netWorth', 'net worth', 'cr');
      case 'marketCap': return pick('marketCap', 'market cap', 'mcap');
      case 'pe': return pick('pe', 'PE ratio', 'number', 'asc');
      case 'pb': return pick('pb', 'P/B ratio', 'number', 'asc');
      case 'peg': return pick('peg', 'PEG', 'number', 'asc');
      case 'roe': return pick('roe', 'ROE', 'pct');
      case 'roce': return pick('roce', 'ROCE', 'pct');
      case 'roa': return pick('roa', 'ROA', 'pct');
      case 'revenueGrowth': return pick('revenueGrowth', 'revenue growth', 'pct');
      case 'earningsGrowth': return pick('earningsGrowth', 'profit growth', 'pct');
      case 'netMargin': return pick('netMargin', 'net margin', 'pct');
      case 'operatingMargin': return pick('operatingMargin', 'operating margin', 'pct');
      case 'dividendYield': return pick('dividendYield', 'dividend yield', 'pct');
      case 'eps': return pick('eps', 'EPS', 'rupee');
      case 'bookValue': return pick('bookValue', 'book value', 'rupee');
      case 'price': return pick('price', 'share price', 'rupee');
      case 'debtToEquity': return pick('debtToEquity', 'debt-to-equity', 'number', 'asc');
      case 'totalDebt': return pick('totalDebt', 'total debt', 'cr', 'asc');
      case 'fiftyTwoWeek': return null;
      case 'fairValue': return null;
      case 'promoterHolding': return pick('promoterHolding', 'promoter holding', 'pct');
      case 'fiiHolding': return pick('fiiHolding', 'FII holding', 'pct');
      case 'beta': return pick('beta', 'beta', 'number');
      default: break;
    }
  }
  return null;
}

function chatRankValue(row: ChatRankCandidate, key: string): number | null {
  if (key === 'funda') return row.funda;
  if (key === 'tech') return row.tech;
  if (key === 'blended') return row.blended;
  if (key === 'netProfit') return chatFinite(row.derived.netProfit);
  if (key === 'sales') return chatFinite(row.derived.sales);
  if (key === 'netWorth') return chatFinite(row.derived.netWorth);
  if (key === 'totalDebt') return chatFinite(row.derived.totalDebt);
  if (key === 'marketCap') return chatFinite(row.a.marketCap);
  if (key === 'price') return chatFinite(row.a.price);
  if (key === 'faceValue') return chatFinite(row.snapshot.faceValue);
  return chatFinite(row.metrics[key]);
}

function chatRankValueText(value: number, spec: ChatRankSpec): string {
  if (spec.unit === 'cr') return chatInrCr(value) ?? '';
  if (spec.unit === 'mcap') return chatInrCr(value / 1e7) ?? '';
  if (spec.unit === 'rupee') return chatRupee(value) ?? '';
  if (spec.unit === 'pct') return `${value.toFixed(1).replace(/\.0$/, '')}%`;
  return value.toFixed(2).replace(/\.?0+$/, '') || '0';
}

export interface ChatRankingResult {
  answer: string;
  sources: ChatSource[];
  symbols: string[];
}

/** Deterministic ranking answer from site artifacts: sector, metric or Top ideas. */
export function buildChatRankingAnswer(
  question: string,
  stocks: Record<string, unknown> | null | undefined,
  techFile?: unknown,
  sectorAnalysis?: unknown,
): ChatRankingResult | null {
  if (!isChatRankingQuestion(question)) return null;
  const all = buildChatRankCandidates(stocks, techFile);
  if (!all.length) return null;
  const sector = chatQuestionSector(question, sectorAnalysis);
  const scoped = sector ? all.filter((row) => sector.test(row)) : all;
  const scopeLabel = sector ? sector.label : 'stocks';
  if (!scoped.length) {
    return {
      answer: `No ${scopeLabel} stocks are on file in the published site data right now.`,
      sources: [{ label: 'Screener', path: '/screener' }],
      symbols: [],
    };
  }

  const spec = chatRankingSpec(question);
  const wantsFundamentalOnly = /\b(?:fundamental|verdict|rating|business\s+score)\b/i.test(question)
    && !/\b(?:technical|chart|blended|combined|insights?|top\s+ideas?)\b/i.test(question);
  const wantsTechnical = /\b(?:technical|chart)\b/i.test(question)
    && !/\b(?:fundamental|verdict|blended|combined|insights?)\b/i.test(question);
  const techAvailable = all.some((row) => row.tech != null);

  let key = 'blended';
  let basis = 'combined';
  if (spec) {
    key = spec.key;
    basis = spec.label;
  } else if (wantsFundamentalOnly || !techAvailable) {
    key = 'funda';
    basis = 'site verdict score';
  } else if (wantsTechnical) {
    key = 'tech';
    basis = 'technical score';
  }
  const direction: 'asc' | 'desc' = spec
    ? spec.direction
    : 'desc';

  const ranked = scoped
    .map((row) => ({ row, value: chatRankValue(row, key) }))
    .filter((item): item is { row: ChatRankCandidate; value: number } => item.value != null && Number.isFinite(item.value))
    .filter((item) => !(['pe', 'pb', 'peg', 'debtToEquity'].includes(key) && item.value <= 0))
    .sort((a, b) => (direction === 'asc' ? a.value - b.value : b.value - a.value)
      || (b.row.tech ?? -1) - (a.row.tech ?? -1)
      || (b.row.funda ?? -1) - (a.row.funda ?? -1)
      || a.row.sym.localeCompare(b.row.sym));

  if (!ranked.length) {
    return {
      answer: `No ${scopeLabel} on file publish ${spec ? spec.label : basis} in the site data right now.`,
      sources: [{ label: 'Screener', path: '/screener' }],
      symbols: [],
    };
  }

  const topMatch = question.match(/\b(?:top|best|first)\s+(\d{1,2})\b/i);
  const limit = Math.min(10, Math.max(1, Number(topMatch?.[1] ?? 5)));
  const picked = ranked.slice(0, limit);
  const top = picked[0];
  const ratingOf = (row: ChatRankCandidate): string => {
    const rating = typeof row.verdict.rating === 'string' ? row.verdict.rating.trim() : '';
    const grade = typeof row.verdict.grade === 'string' ? row.verdict.grade.trim() : '';
    return rating ? `${rating}${grade ? `, ${grade}` : ''}` : '';
  };
  const stockLink = (row: ChatRankCandidate): string => `[${row.name} (${row.sym})](/stock/${row.sym}?tab=insights)`;
  const scoreText = (row: ChatRankCandidate): string => {
    if (key === 'blended') {
      return `**${row.blended ?? 'n/a'}/100** combined (technical ${row.tech ?? 'n/a'}, fundamental ${row.funda ?? 'n/a'}${ratingOf(row) ? `, ${ratingOf(row)}` : ''})`;
    }
    if (key === 'funda') return `**${row.funda ?? 'n/a'}/100** site verdict${ratingOf(row) ? ` (${ratingOf(row)})` : ''}`;
    if (key === 'tech') return `**${row.tech ?? 'n/a'}/100** technical`;
    const text = chatRankValueText(ranked.find((item) => item.row.sym === row.sym)?.value ?? 0, spec as ChatRankSpec);
    return `**${text}** ${spec?.label ?? basis}${ratingOf(row) ? ` (${ratingOf(row)})` : ''}`;
  };

  const lines: string[] = [];
  if (sector) {
    if (spec) {
      const word = direction === 'asc' ? 'lowest' : 'highest';
      lines.push(`**${top.row.name} (${top.row.sym}) has the ${word} ${spec.label} among ${scopeLabel} stocks** — ${scoreText(top.row)}.`);
    } else if (key === 'blended') {
      lines.push(`**${top.row.name} (${top.row.sym}) is the top ${scopeLabel} stock on the site's Insights ranking** — ${scoreText(top.row)}.`);
    } else if (key === 'funda') {
      lines.push(`**${top.row.name} (${top.row.sym}) is the top ${scopeLabel} stock by site verdict score** — ${scoreText(top.row)}.`);
    } else {
      lines.push(`**${top.row.name} (${top.row.sym}) is the top ${scopeLabel} stock by technical score** — ${scoreText(top.row)}.`);
    }
  } else if (spec) {
    const word = direction === 'asc' ? 'lowest' : 'highest';
    lines.push(`**${top.row.name} (${top.row.sym}) has the ${word} ${spec.label} across the site universe** — ${scoreText(top.row)}.`);
  } else if (key === 'blended') {
    lines.push(`**${top.row.name} (${top.row.sym}) is the #1 stock on the site's Insights Top ideas ranking** — ${scoreText(top.row)}.`);
  } else if (key === 'funda') {
    lines.push(`**${top.row.name} (${top.row.sym}) ranks #1 by site verdict score** — ${scoreText(top.row)}.`);
  } else {
    lines.push(`**${top.row.name} (${top.row.sym}) ranks #1 by technical score** — ${scoreText(top.row)}.`);
  }

  lines.push('');
  lines.push(`**Top ${picked.length} ${scopeLabel}${spec ? ` by ${spec.label}` : ''}**`);
  for (const item of picked) {
    lines.push(`- ${stockLink(item.row)} — ${scoreText(item.row)}`);
  }

  if (sector && !spec && key === 'blended') {
    const fundamentalLeader = scoped
      .filter((row) => row.funda != null)
      .sort((a, b) => (b.funda ?? -1) - (a.funda ?? -1) || a.sym.localeCompare(b.sym))[0];
    if (fundamentalLeader && fundamentalLeader.sym !== top.row.sym) {
      lines.push('', `On the fundamental verdict alone, **${fundamentalLeader.name} (${fundamentalLeader.sym})** leads ${scopeLabel} at **${fundamentalLeader.funda}/100** (${ratingOf(fundamentalLeader) || 'rated'}).`);
    }
  }

  lines.push('');
  if (spec) {
    lines.push(`Ranked across ${ranked.length} ${scopeLabel} that publish ${spec.label.toLowerCase()} in the site data.`);
  } else if (key === 'blended') {
    lines.push('Ranking rule: 50% technical (chart) + 50% fundamental (business) score, rounded — the same combined score behind Top ideas on Insights.');
  } else if (key === 'funda') {
    lines.push('Ranking rule: site fundamental verdict score out of 100 (Buffett 45% + Lynch 35% + Graham 20%).');
  } else {
    lines.push('Ranking rule: latest published technical score out of 100.');
  }

  const sources: ChatSource[] = [];
  const addSource = (label: string, path: string) => {
    if (sources.some((source) => source.path === path) || sources.length >= 4) return;
    sources.push({ label, path });
  };
  if (sector?.slug) addSource(`Sector: ${sector.label}`, `/sector/${sector.slug}`);
  addSource(`${top.row.sym} Stock Insights`, `/stock/${top.row.sym}?tab=insights`);
  if (spec || key === 'funda') addSource(`${top.row.sym} Fundamentals`, `/stock/${top.row.sym}?tab=explore&section=fundamentals`);
  if (key === 'blended') addSource('Top ideas', '/insights#insights');
  addSource('Screener', '/screener');

  const symbols = picked.map((item) => item.row.sym);
  return { answer: lines.join('\n'), sources, symbols };
}

/* ---------- Market and Learn digests ---------- */

// Deterministic headline tone, copied from src/lib/sentiment.ts because
// Vercel compiles api/*.ts standalone without bundling src imports. Keeping
// the same word lists means the assistant and the Insights page read every
// headline the same way.
const CHAT_BULL_WORDS = [
  'surge', 'surged', 'surges', 'surging', 'rally', 'rallies', 'rallied', 'jump', 'jumps', 'jumped',
  'soar', 'soars', 'soared', 'record', 'profits', 'profit', 'beats', 'beat', 'upgrade', 'upgrades',
  'upgraded', 'outperform', 'buyback', 'dividend', 'bonus', 'split', 'approval', 'approves', 'approved',
  'wins', 'bags', 'breakout', 'growth', 'grows', 'doubles', 'triples', 'multibagger', 'hits high',
  'all-time high', '52-week high', 'order win', 'deal win', 'turnaround', 'bullish',
];

const CHAT_BEAR_WORDS = [
  'fall', 'falls', 'fell', 'falling', 'drop', 'drops', 'dropped', 'dropping', 'plunge', 'plunged',
  'crash', 'crashed', 'loss', 'losses', 'misses', 'missed', 'downgrade', 'downgraded', 'downgrades',
  'selloff', 'sell-off', 'fraud', 'scam', 'probe', 'raid', 'raided', 'default', 'bankrupt',
  'penalty', 'fined', 'fine', 'fire', 'strike', 'recall', 'weak', 'slump', 'slumps', 'slumped',
  'sinks', 'sink', 'tumble', 'tumbles', 'tumbled', 'concern', 'warning', 'warns', 'cuts', 'cut',
  'fires', 'layoff', 'layoffs', 'scam', 'bearish', 'all-time low', '52-week low', 'crisis',
];

const CHAT_NEGATED_BULL =
  /\b(?:profit|earnings|quarterly)\s+warn(?:s|ed|ing)?\b|\bwarn(?:s|ed|ing)?\s+of\s+(?:a\s+)?(?:profit|earnings)\b|\bgrowth\s+(?:slows?|slowing|drops?|falls?|cools?)\b/;

const CHAT_NARROWING_LOSS =
  /\b(?:net\s+)?loss(?:es)?\s+(?:narrowed|narrowing|reduced|cut|shrank|fell|halved)\b|\bnarrow(?:ed|ing)\s+(?:the\s+)?(?:net\s+)?loss/;

function chatWordHits(titleLower: string, word: string): boolean {
  return new RegExp(`\\b${word}`).test(titleLower);
}

export function classifyChatSentiment(title: string): 'bullish' | 'bearish' | 'neutral' {
  const t = String(title ?? '').toLowerCase();
  if (CHAT_NEGATED_BULL.test(t)) return 'bearish';
  if (CHAT_NARROWING_LOSS.test(t)) return 'bullish';
  let score = 0;
  for (const w of CHAT_BULL_WORDS) if (chatWordHits(t, w)) score += 1;
  for (const w of CHAT_BEAR_WORDS) if (chatWordHits(t, w)) score -= 1;
  if (score > 0) return 'bullish';
  if (score < 0) return 'bearish';
  return 'neutral';
}

export interface ChatMarketMoodInput {
  indexChangePct: number | null;
  advancers: number | null;
  decliners: number | null;
  newsPositive: number;
  newsNegative: number;
  newsNeutral: number;
}

export interface ChatMarketMoodResult {
  mood: 'positive' | 'leaning-positive' | 'mixed' | 'leaning-cautious' | 'cautious' | 'unknown';
  label: string;
  score: number | null;
  roundedScore: number | null;
  factors: { key: 'index' | 'breadth' | 'news'; score: number | null; weight: number }[];
}

/** Same weights, transforms and thresholds as src/lib/marketMood.ts. */
export function computeChatMarketMood(input: ChatMarketMoodInput): ChatMarketMoodResult {
  const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));
  const indexScore = input.indexChangePct != null && Number.isFinite(input.indexChangePct)
    ? clamp(50 + 50 * Math.tanh(input.indexChangePct / 0.9), 0, 100)
    : null;
  const adv = input.advancers != null && Number.isFinite(input.advancers) ? Math.max(0, input.advancers) : null;
  const dec = input.decliners != null && Number.isFinite(input.decliners) ? Math.max(0, input.decliners) : null;
  const breadthScore = adv != null && dec != null && adv + dec > 0
    ? clamp((adv / (adv + dec)) * 100, 0, 100)
    : null;
  const pos = Math.max(0, input.newsPositive);
  const neg = Math.max(0, input.newsNegative);
  const neu = Math.max(0, input.newsNeutral);
  const newsScore = pos + neg + neu > 0
    ? clamp(50 + 50 * ((pos - neg) / (pos + neg + neu)), 0, 100)
    : null;
  const factors: ChatMarketMoodResult['factors'] = [
    { key: 'index', score: indexScore, weight: 0.35 },
    { key: 'breadth', score: breadthScore, weight: 0.45 },
    { key: 'news', score: newsScore, weight: 0.2 },
  ];
  const available = factors.filter((factor) => factor.score != null);
  const weightUsed = available.reduce((sum, factor) => sum + factor.weight, 0);
  const score = weightUsed > 0
    ? available.reduce((sum, factor) => sum + (factor.score as number) * factor.weight, 0) / weightUsed
    : null;
  const mood: ChatMarketMoodResult['mood'] = score == null
    ? 'unknown'
    : score >= 65
      ? 'positive'
      : score >= 56
        ? 'leaning-positive'
        : score >= 44
          ? 'mixed'
          : score >= 36
            ? 'leaning-cautious'
            : 'cautious';
  const label: Record<ChatMarketMoodResult['mood'], string> = {
    positive: 'Positive',
    'leaning-positive': 'Leaning positive',
    mixed: 'Mixed',
    'leaning-cautious': 'Leaning cautious',
    cautious: 'Cautious',
    unknown: 'Waiting for data',
  };
  return { mood, label: label[mood], score, roundedScore: score == null ? null : Math.round(score), factors };
}

function chatDate(value: unknown): string {
  if (typeof value === 'string' && value.trim()) return value.slice(0, 10);
  if (typeof value === 'number' && Number.isFinite(value)) {
    const d = new Date(value);
    if (!Number.isNaN(d.getTime())) return d.toISOString().slice(0, 10);
  }
  return '';
}

export function digestMarketMoodForChat(snapshot: unknown): string | null {
  const snap = chatObj(snapshot);
  const overview = chatObj(snap.overview);
  const index = chatObj(overview.index);
  const market = chatObj(overview.market);
  const indexChange = typeof index.changePct === 'number' && Number.isFinite(index.changePct) ? index.changePct : null;
  const adv = typeof market.advancers === 'number' && Number.isFinite(market.advancers) ? Math.max(0, market.advancers) : null;
  const dec = typeof market.decliners === 'number' && Number.isFinite(market.decliners) ? Math.max(0, market.decliners) : null;
  let pos = 0;
  let neg = 0;
  let neu = 0;
  const news = Array.isArray(snap.news) ? snap.news : [];
  for (const item of news) {
    const row = chatObj(item);
    const rawTone = String(row.sentiment ?? '').toUpperCase();
    const tone = rawTone === 'BULLISH' || rawTone === 'BEARISH' || rawTone === 'NEUTRAL'
      ? rawTone
      : classifyChatSentiment(typeof row.headline === 'string' ? row.headline : String(row.title ?? '')).toUpperCase();
    if (tone === 'BULLISH') pos += 1;
    else if (tone === 'BEARISH') neg += 1;
    else neu += 1;
  }
  const mood = computeChatMarketMood({
    indexChangePct: indexChange,
    advancers: adv,
    decliners: dec,
    newsPositive: pos,
    newsNegative: neg,
    newsNeutral: neu,
  });
  if (mood.score == null || mood.roundedScore == null) return null;
  const asOf = chatDate(overview.updatedAt) || chatDate(snap.generatedAt) || chatDate(chatObj(snap.report).timestamp);
  const factor = (key: 'index' | 'breadth' | 'news') => mood.factors.find((row) => row.key === key)?.score;
  const factorText = (value: number | null | undefined) => value != null && Number.isFinite(value) ? ` · factor score ${Math.round(value)}/100` : '';
  const lines = [`Market read${asOf ? ` (${asOf})` : ''}: ${mood.label} (${mood.roundedScore}/100).`];
  const quoteBits = [
    index.price != null ? `Nifty 50 ${chatNum(index.price, 2)}` : null,
    indexChange != null ? `(${indexChange >= 0 ? '+' : ''}${indexChange.toFixed(2)}%)` : null,
  ].filter(Boolean);
  if (quoteBits.length) lines.push(`- Index: ${quoteBits.join(' ')}${factorText(factor('index'))}`);
  if (adv != null && dec != null) lines.push(`- Breadth: ${adv} up / ${dec} down${factorText(factor('breadth'))}`);
  if (pos + neg + neu > 0) lines.push(`- News tone: ${pos} positive / ${neg} negative / ${neu} neutral${factorText(factor('news'))}`);
  return lines.join('\n');
}

export function digestSectorFlowsForChat(sectorAnalysis: unknown, sectorFlows: unknown): string | null {
  const sa = chatObj(sectorAnalysis);
  const sectors = (Array.isArray(sa.sectors) ? sa.sectors : [])
    .map(chatObj)
    .filter((row: Record<string, any>) => typeof row.name === 'string' && typeof row.rotationScore === 'number' && Number.isFinite(row.rotationScore));
  const lines: string[] = [];
  if (sectors.length) {
    const sorted = [...sectors].sort((a, b) => b.rotationScore - a.rotationScore);
    const header = chatObj(sa.header);
    const bits = [
      `${sectors.length} sectors`,
      header.marketBreadth != null ? `${chatNum(header.marketBreadth, 0)}% breadth` : null,
      header.strongestSector ? `strongest ${header.strongestSector}` : null,
      header.weakestSector ? `weakest ${header.weakestSector}` : null,
    ].filter(Boolean);
    lines.push(`Sector rotation${sa.asOf ? ` (as of ${chatDate(sa.asOf)})` : ''}: ${bits.join('; ')}.`);
    const lead = sorted.slice(0, 5).map((s) => `${s.name} (${s.quadrant ?? 'n/a'}, score ${chatNum(s.rotationScore)}, 1M ${chatPct(s.monthlyReturn) ?? 'n/a'})`);
    lines.push(`Leading by rotation score: ${lead.join('; ')}.`);
    const lag = sorted.slice(-3).reverse().map((s) => `${s.name} (${s.quadrant ?? 'n/a'}, score ${chatNum(s.rotationScore)}, 1M ${chatPct(s.monthlyReturn) ?? 'n/a'})`);
    lines.push(`Weakest by rotation score: ${lag.join('; ')}.`);
  }
  const flows = chatObj(sectorFlows);
  const windows = (Array.isArray(flows.windows) ? flows.windows : []).map(chatObj);
  const w = windows.find((row: Record<string, any>) => row.id === '1d') ?? windows[0];
  if (w) {
    const flowBits = [
      w.fiiTotalCr != null ? `FII net ${chatCr(w.fiiTotalCr)}` : null,
      w.diiTotalCr != null ? `DII net ${chatCr(w.diiTotalCr)}` : null,
    ].filter(Boolean);
    if (flowBits.length) {
      const when = [w.label, w.from && w.to ? `${w.from} to ${w.to}` : null].filter(Boolean).join(', ');
      lines.push(`Institutional cash flows${when ? ` (${when})` : ''}: ${flowBits.join('; ')}.`);
    }
    const fs = (Array.isArray(w.sectors) ? w.sectors : [])
      .map(chatObj)
      .filter((row: Record<string, any>) => typeof row.name === 'string');
    const byFii = fs.filter((row: Record<string, any>) => typeof row.fiiCr === 'number' && Number.isFinite(row.fiiCr));
    if (byFii.length) {
      const buy = [...byFii].sort((a, b) => b.fiiCr - a.fiiCr).slice(0, 2).map((row) => `${row.name} ${chatCr(row.fiiCr)}`);
      const sell = [...byFii].sort((a, b) => a.fiiCr - b.fiiCr).slice(0, 2).map((row) => `${row.name} ${chatCr(row.fiiCr)}`);
      lines.push(`FII sector flows in this window: buying ${buy.join(', ')}; selling ${sell.join(', ')}.`);
    }
    const byDii = fs.filter((row: Record<string, any>) => typeof row.diiCr === 'number' && Number.isFinite(row.diiCr));
    if (byDii.length) {
      const buy = [...byDii].sort((a, b) => b.diiCr - a.diiCr).slice(0, 2).map((row) => `${row.name} ${chatCr(row.diiCr)}`);
      lines.push(`DII sector flows in this window: buying ${buy.join(', ')}.`);
    }
  }
  return lines.length ? lines.join('\n') : null;
}

export function digestGlobalForChat(globalContext: unknown): string | null {
  const g = chatObj(globalContext);
  const uncertainty = chatObj(g.uncertainty);
  const market = chatObj(g.market);
  const lines: string[] = [];
  if (uncertainty.label || uncertainty.score != null) {
    lines.push(`Global uncertainty${chatDate(uncertainty.asOf) ? ` (${chatDate(uncertainty.asOf)})` : ''}: ${uncertainty.label ?? 'n/a'}${uncertainty.score != null ? ` (${uncertainty.score}/100)` : ''}.`);
  }
  if (typeof market.short === 'string' && market.short.trim()) lines.push(`Market context: ${clip(market.short, 320)}`);
  if (typeof market.long === 'string' && market.long.trim()) lines.push(`Longer view: ${clip(market.long, 320)}`);
  return lines.length ? lines.join('\n') : null;
}

export function digestMarketNewsForChat(snapshot: unknown): string | null {
  const snap = chatObj(snapshot);
  const news = (Array.isArray(snap.news) ? snap.news : [])
    .map(chatObj)
    .filter((row: Record<string, any>) => typeof row.headline === 'string' && row.headline.trim());
  if (!news.length) return null;
  const rows = news.slice(0, 5).map((row: Record<string, any>) => `${clip(String(row.headline), 130)}${row.symbol ? ` (${row.symbol})` : ''}${row.sentiment ? ` [${row.sentiment}]` : ''}`);
  return `Recent market headlines on file: ${rows.join('; ')}.`;
}

export function digestTopIdeasForChat(stocks: unknown): string | null {
  const map = chatObj(stocks);
  const rows = Object.entries(map)
    .map(([sym, raw]) => {
      const row = chatObj(raw);
      const verdict = chatObj(row.verdict);
      return { sym, name: typeof row.name === 'string' ? row.name : sym, score: verdict.score, rating: verdict.rating, grade: verdict.grade };
    })
    .filter((row) => typeof row.score === 'number' && Number.isFinite(row.score))
    .sort((a, b) => (b.score as number) - (a.score as number))
    .slice(0, 6);
  if (!rows.length) return null;
  return `Top stocks by site fundamental verdict score (from analysis.json): ${rows.map((r) => `${r.sym} ${r.name} (${r.rating ?? 'n/a'}, ${r.score}/100, ${r.grade ?? 'n/a'})`).join('; ')}.`;
}

export function digestMentionedSectorsForChat(sectorAnalysis: unknown, question: string): { digest: string | null; links: ChatSource[] } {
  const sa = chatObj(sectorAnalysis);
  const sectors = (Array.isArray(sa.sectors) ? sa.sectors : [])
    .map(chatObj)
    .filter((row: Record<string, any>) => typeof row.name === 'string' && typeof row.slug === 'string');
  if (!sectors.length) return { digest: null, links: [] };
  const q = question.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  const hits = sectors.filter((row) => {
    const name = String(row.name);
    const words = [name.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim(), String(row.slug).replace(/-/g, ' ')];
    return words.some((word) => {
      if (!word) return false;
      if (word.length <= 3) {
        return new RegExp(`\\b${escapeChatRegex(word)}\\b`).test(question) && question.includes(name);
      }
      return new RegExp(`(?:^| )${escapeChatRegex(word)}(?: |$)`, 'i').test(q);
    });
  });
  if (!hits.length) return { digest: null, links: [] };
  const picked = hits.sort((a, b) => Number(b.rotationScore ?? -999) - Number(a.rotationScore ?? -999)).slice(0, 2);
  const lines = picked.map((row) => {
    const top = chatObj(row.topStock);
    return `${row.name}: ${row.quadrant ?? 'n/a'} quadrant, rotation score ${chatNum(row.rotationScore) ?? 'n/a'}, 1M ${chatPct(row.monthlyReturn) ?? 'n/a'}, 3M ${chatPct(row.threeMonthReturn) ?? 'n/a'}, breadth ${row.breadth != null ? `${chatNum(row.breadth, 0)}%` : 'n/a'}${top.symbol ? `, top stock ${top.symbol} (${chatPct(top.return) ?? 'n/a'})` : ''}.`;
  });
  return {
    digest: `Sector detail: ${lines.join(' ')}`,
    links: picked.map((row) => ({ label: `Sector: ${row.name}`, path: `/sector/${row.slug}` })),
  };
}

interface ChatLearnRow {
  path: string;
  title: string;
  strap: string;
  terms: { term: string; definition: string }[];
  text: string;
}

function chatQueryTokens(text: string): string[] {
  const stop = new Set([
    'what', 'when', 'where', 'which', 'who', 'why', 'how', 'does', 'did', 'are', 'is', 'was', 'were',
    'the', 'and', 'for', 'with', 'from', 'that', 'this', 'these', 'those', 'into', 'about', 'can',
    'could', 'should', 'would', 'please', 'explain', 'simply', 'tell', 'give', 'show', 'find', 'use',
    'used', 'using', 'means', 'mean', 'meaning', 'define', 'definition', 'difference', 'between',
    'you', 'your', 'its', 'it', 'they', 'them', 'their', 'some', 'any', 'much', 'many', 'more', 'most',
    'have', 'has', 'had', 'will', 'just', 'like', 'want', 'need', 'know', 'read', 'reading', 'work',
    'works', 'site', 'page', 'section', 'stock', 'stocks', 'company', 'companies', 'market', 'india',
    'indian', 'today', 'now',
  ]);
  return [...new Set(
    String(text ?? '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, ' ')
      .split(' ')
      .filter((word) => word.length >= 2 && !stop.has(word)),
  )].slice(0, 16);
}

export interface ChatLearnHit {
  path: string;
  title: string;
  excerpt: string;
  score: number;
}

function learnExcerpt(row: ChatLearnRow, tokens: string[], max = 760): string {
  const chunks = row.text
    .split(/\n+|(?<=[.!?])\s+/)
    .map((s) => s.replace(/\s+/g, ' ').trim())
    .filter((s) => s.length >= 30);
  if (!chunks.length) return clip(row.text, max);
  const scored = chunks.map((text, index) => ({
    text,
    index,
    score: tokens.reduce((sum, token) => sum + (text.toLowerCase().includes(token) ? 1 : 0), 0),
  }));
  const picked = scored
    .filter((row) => row.score > 0)
    .sort((a, b) => b.score - a.score || a.index - b.index)
    .slice(0, 4)
    .sort((a, b) => a.index - b.index)
    .map((row) => row.text);
  return clip(picked.length ? picked.join(' ') : chunks.slice(0, 3).join(' '), max);
}

function chatIncludes(text: string, token: string): boolean {
  if (text.includes(token)) return true;
  return token.length > 3 && token.endsWith('s') && text.includes(token.slice(0, -1));
}

/** Retrieve the Learn chapters that best match a concept question. */
export function searchLearnForChat(index: unknown, text: string, preferredPaths: string[] = []): ChatLearnHit[] {
  const rowsRaw = chatObj(index).chapters;
  if (!Array.isArray(rowsRaw)) return [];
  const rows: ChatLearnRow[] = rowsRaw
    .map((raw) => {
      const row = chatObj(raw);
      return {
        path: typeof row.path === 'string' ? row.path : '',
        title: typeof row.title === 'string' ? row.title : '',
        strap: typeof row.strap === 'string' ? row.strap : '',
        terms: Array.isArray(row.terms)
          ? row.terms
              .map(chatObj)
              .filter((term: Record<string, any>) => typeof term.term === 'string' && typeof term.definition === 'string')
              .map((term: Record<string, any>) => ({ term: String(term.term), definition: String(term.definition) }))
          : [],
        text: typeof row.text === 'string' ? row.text : '',
      };
    })
    .filter((row) => row.path.startsWith('/learn/') && row.title && row.text);
  const tokens = chatQueryTokens(text);
  if (!rows.length || !tokens.length) return [];
  const phrase = tokens.join(' ');
  const preferred = new Set(preferredPaths);
  const scored = rows.map((row) => {
    const title = row.title.toLowerCase();
    const strap = row.strap.toLowerCase();
    const termText = row.terms.map((term) => `${term.term} ${term.definition}`).join(' ').toLowerCase();
    const body = row.text.toLowerCase();
    let score = preferred.has(row.path) ? 48 : 0;
    if (phrase.length >= 4 && phrase.length <= 80) {
      if (chatIncludes(title, phrase)) score += 80;
      if (chatIncludes(strap, phrase)) score += 25;
    }
    for (const token of tokens) {
      if (chatIncludes(title, token)) score += 12;
      if (chatIncludes(strap, token)) score += 5;
      if (chatIncludes(termText, token)) score += 4;
      if (chatIncludes(body, token)) score += 1;
    }
    for (const term of row.terms) {
      const t = term.term.toLowerCase().trim();
      if (t.length >= 2 && new RegExp(`(?:^| )${escapeChatRegex(t)}(?: |$)`).test(phrase)) score += 18 + Math.min(12, t.length);
    }
    for (let i = 0; i < tokens.length - 1; i++) {
      const bigram = `${tokens[i]} ${tokens[i + 1]}`;
      if (chatIncludes(title, bigram)) score += 10;
      else if (chatIncludes(termText, bigram)) score += 6;
      else if (chatIncludes(body, bigram)) score += 2;
    }
    return { row, score };
  }).filter((hit) => hit.score >= 8);
  scored.sort((a, b) => b.score - a.score || a.row.path.localeCompare(b.row.path));
  const picked = scored.slice(0, 3);
  const top = preferred.size
    ? [...scored.filter((hit) => preferred.has(hit.row.path)).slice(0, 2), ...picked]
    : picked;
  const seen = new Set<string>();
  return top
    .filter(({ row }) => {
      if (seen.has(row.path)) return false;
      seen.add(row.path);
      return true;
    })
    .slice(0, 3)
    .map(({ row, score }) => ({
      path: row.path,
      title: row.title,
      excerpt: learnExcerpt(row, tokens),
      score,
    }));
}

/* ---------- Answer sanitising, source ranking and prompt building ---------- */

/** Only paths that were in the server link map may stay as markdown links. */
export function sanitizeChatAnswer(raw: string, allowed: ReadonlySet<string>): string {
  return String(raw ?? '')
    .replace(/\r\n/g, '\n')
    .replace(/\[([^\]\n]+)\]\(([^)\s]+)\)/g, (_whole, label: string, path: string) => (allowed.has(path) ? `[${label}](${path})` : label))
    .replace(/^#{1,6}\s+/gm, '')
    .trim()
    .slice(0, 3200);
}

export function rankChatSources(links: ChatSource[], question: string, symbols: string[] = []): ChatSource[] {
  const q = String(question ?? '').toLowerCase();
  const rankStop = new Set([
    'the', 'and', 'for', 'with', 'from', 'what', 'how', 'why', 'when', 'where', 'which', 'who',
    'does', 'did', 'are', 'was', 'were', 'can', 'could', 'should', 'would', 'please', 'explain',
    'simply', 'tell', 'about', 'into', 'this', 'that', 'these', 'those', 'its', 'you', 'your',
    'give', 'show', 'find', 'use', 'used', 'using',
  ]);
  const qTokens = [...new Set(
    q.replace(/[^a-z0-9]+/g, ' ').split(' ').filter((word) => word.length >= 3 && !rankStop.has(word)),
  )];
  const mentions = (re: RegExp) => re.test(q);
  const scoreOf = (link: ChatSource): number => {
    const path = link.path.toLowerCase();
    const label = link.label.toLowerCase();
    let score = 0;
    if (mentions(/concall|earnings call|transcript|swot|guidance|management commentary/)) {
      if (path.includes('section=concalls')) score += 55;
      if (path === '/learn/terminal/stock-page') score += 25;
    }
    if (mentions(/ratio|\broe\b|\broce\b|\bpe\b|p\/e|margin|fundamental|balance sheet|cash flow|revenue|profit|debt|valuation|fair value|financial|growth/)) {
      if (path.includes('section=fundamentals')) score += 45;
      if (path.startsWith('/learn/business/')) score += 12;
    }
    if (mentions(/peer|competitor|compare|\bvs\b|versus/)) {
      if (path.includes('tab=insights')) score += 32;
      if (path === '/compare') score += 32;
      if (/^\/stock\/[^?]+$/.test(path)) score += 14;
    }
    if (mentions(/verdict|view on|outlook|thesis|insight|summary|overview|about the company|what does/)) {
      if (path.includes('tab=insights')) score += 36;
      if (/^\/stock\/[^?]+$/.test(path)) score += 30;
    }
    if (mentions(/rsi|macd|bollinger|moving average|\bsma\b|\bema\b|candle|support|resistance|technical|trend|chart/)) {
      if (path.includes('section=technical')) score += 45;
      if (path === '/technical-charts') score += 24;
    }
    if (mentions(/news|headline|announcement|article/)) {
      if (path.includes('section=news')) score += 45;
      if (path === '/insights#news') score += 30;
    }
    if (mentions(/supply chain|depend|supplier|customer|vendor|buyer/)) {
      if (path.includes('section=dependencies')) score += 55;
    }
    if (mentions(/holding|shareholding|promoter|pledge|ownership/)) {
      if (path.includes('tab=insights')) score += 30;
    }
    if (mentions(/fii|dii|big money|institutional flow|flows/)) {
      if (path === '/insights#flows') score += 42;
      if (path === '/learn/terminal/evidence') score += 20;
    }
    if (mentions(/market mood|market read|breadth|nifty|sensex|market today|market doing|how is the market/)) {
      if (path === '/insights') score += 42;
      if (path === '/insights#movers') score += 24;
    }
    if (mentions(/sector|rotation/)) {
      if (path === '/sectors') score += 35;
      if (path.startsWith('/sector/')) score += 48;
      if (path === '/insights#movers') score += 24;
    }
    if (mentions(/top ideas|top picks|best stock|strong on both|screener|rank|attractive/)) {
      if (path === '/insights#insights') score += 40;
      if (path === '/screener') score += 40;
    }
    if (mentions(/global|vix|crude|gold|silver|rupee|usd|bond|yield|commodit/)) {
      if (path === '/insights#global') score += 35;
      if (path === '/insights#macro') score += 35;
    }
    if (mentions(/signal|strategy/) && path === '/insights#signals') score += 30;
    if (/^\/learn\/[a-z0-9-]+\/[a-z0-9-]+$/.test(path)) {
      score += 14;
      if (qTokens.some((token) => label.includes(token) || (token.endsWith('s') && label.includes(token.slice(0, -1))))) score += 46;
    } else if (path.startsWith('/learn/')) {
      score += 4;
    }
    for (const token of qTokens) {
      if (label.includes(token)) score += 5;
    }
    if (symbols.some((sym) => path.includes(`/stock/${sym.toLowerCase()}`))) score += 8;
    return score;
  };
  return links
    .map((link, index) => ({ link, index, score: scoreOf(link) }))
    .sort((a, b) => b.score - a.score || a.index - b.index)
    .map((row) => row.link);
}

function pickChatSources(rawSources: unknown, links: ChatSource[], question: string, symbols: string[], min = 2): ChatSource[] {
  const allowed = new Map(links.map((link) => [link.path, link]));
  const out: ChatSource[] = [];
  const seen = new Set<string>();
  const add = (link: ChatSource, label?: string) => {
    if (seen.has(link.path) || out.length >= 4) return;
    seen.add(link.path);
    out.push({ label: clip(label && label.trim() ? label : link.label, 80), path: link.path });
  };
  if (Array.isArray(rawSources)) {
    for (const raw of rawSources) {
      const row = chatObj(raw);
      const path = typeof row.path === 'string' ? row.path : '';
      const link = allowed.get(path);
      if (!link) continue;
      add(link, typeof row.label === 'string' ? row.label : undefined);
      if (out.length >= 4) break;
    }
  }
  if (out.length < min) {
    for (const link of rankChatSources(links, question, symbols)) {
      if (out.length >= min) break;
      add(link);
    }
  }
  if (!out.length && links.length) add(links[0]);
  return out;
}

function dedupeChatLinks(links: ChatSource[]): ChatSource[] {
  const out: ChatSource[] = [];
  const seen = new Set<string>();
  for (const link of links) {
    if (!link || !link.path || seen.has(link.path)) continue;
    seen.add(link.path);
    out.push(link);
  }
  return out;
}

export function buildChatUserPrompt(
  question: string,
  messages: { role: 'user' | 'assistant'; content: string }[],
  dataSections: string[],
  links: ChatSource[],
): string {
  const prior = messages.slice(0, -1).slice(-4);
  const historyLines: string[] = [];
  let historyChars = 0;
  for (const msg of prior.reverse()) {
    const line = `${msg.role === 'user' ? 'User' : 'Assistant'}: ${clip(msg.content, 420)}`;
    if (historyChars + line.length > 1900) break;
    historyLines.unshift(line);
    historyChars += line.length + 1;
  }
  const MAX_PROMPT = 17400;
  const questionBlock = `CURRENT QUESTION:\n${String(question ?? '').slice(0, 2000)}`;
  const linkLines = links.map((link) => `- ${link.label}: ${link.path}`).join('\n').slice(0, 3400);
  const linkBlock = `LINK MAP (only these paths may be used; copy them exactly):\n${linkLines}`;
  const historyBlock = historyLines.length ? `RECENT CONVERSATION:\n${historyLines.join('\n')}` : '';
  const dataHeader = 'SITE DATA:\n';
  const fixedSize = questionBlock.length + linkBlock.length + historyBlock.length + dataHeader.length + 32;
  const dataLimit = Math.max(1600, MAX_PROMPT - fixedSize);
  const dataText = dataSections.map((part) => String(part ?? '').trim()).filter(Boolean).join('\n\n').slice(0, dataLimit);
  const blocks = [questionBlock];
  if (historyBlock) blocks.push(historyBlock);
  blocks.push(`${dataHeader}${dataText || 'No company, market or Learn data matched this question.'}`);
  blocks.push(linkBlock);
  return blocks.join('\n\n').slice(0, MAX_PROMPT);
}

/* ---------- Site artifact fetching ---------- */

const CHAT_TTL = 10 * 60 * 1000;
const CHAT_FAIL_TTL = 60 * 1000;
const CHAT_ARTIFACT_CDN = 'https://cdn.jsdelivr.net/gh/amant03/trading_algo@automation-data/frontend/public';
const CHAT_ARTIFACT_RAW = 'https://raw.githubusercontent.com/amant03/trading_algo/automation-data/frontend/public';
const CHAT_MAIN_CDN = 'https://cdn.jsdelivr.net/gh/amant03/trading_algo@main/frontend/public';
const CHAT_MAIN_RAW = 'https://raw.githubusercontent.com/amant03/trading_algo/main/frontend/public';
const chatFileCache = new Map<string, { at: number; body: unknown }>();

function chatUrlCandidates(path: string, origin: string | undefined, mode: 'artifact' | 'code'): string[] {
  const base = origin ? origin.replace(/\/$/, '') : '';
  // Self-hosted deployments mirror the automation-data public directory at
  // /data. Prefer it, then the bundled same-origin copy; GitHub/CDN URLs are
  // only a dev fallback.
  const local = base ? [`${base}/data/${path}`, `${base}/${path}`] : [];
  const artifact = [`${CHAT_ARTIFACT_CDN}/${path}`, `${CHAT_ARTIFACT_RAW}/${path}`];
  const code = [`${CHAT_MAIN_CDN}/${path}`, `${CHAT_MAIN_RAW}/${path}`, ...artifact];
  if (mode === 'code') return [...local, ...code];
  return [...local, ...artifact];
}

async function chatFetchJson(url: string, ms: number): Promise<unknown | null> {
  try {
    const res = await fetch(url, {
      headers: { Accept: 'application/json', 'User-Agent': 'tradealgo-assistant' },
      signal: AbortSignal.timeout(ms),
    });
    if (!res.ok) return null;
    return await res.json() as unknown;
  } catch {
    return null;
  }
}

async function siteJson(path: string, origin: string | undefined, mode: 'artifact' | 'code' = 'artifact'): Promise<unknown | null> {
  const key = `${mode}:${path}`;
  const hit = chatFileCache.get(key);
  if (hit && Date.now() - hit.at < (hit.body == null ? CHAT_FAIL_TTL : CHAT_TTL)) return hit.body;
  for (const url of chatUrlCandidates(path, origin, mode)) {
    const body = await chatFetchJson(url, 8000);
    if (body != null) {
      chatFileCache.set(key, { at: Date.now(), body });
      capCache(chatFileCache, 80);
      return body;
    }
  }
  chatFileCache.set(key, { at: Date.now(), body: null });
  capCache(chatFileCache, 80);
  return null;
}

const CHAT_LIVE_TTL = 15_000;
const chatLiveCache = new Map<string, { at: number; live: unknown; news: unknown }>();

async function chatFetchPublicJson(url: string, ms: number): Promise<unknown | null> {
  try {
    const res = await fetch(url, {
      headers: { Accept: 'application/json', 'User-Agent': 'tradealgo-assistant' },
      signal: AbortSignal.timeout(ms),
    });
    if (!res.ok) return null;
    const ct = res.headers.get('content-type') ?? '';
    if (ct.includes('text/html')) return null;
    return await res.json() as unknown;
  } catch {
    return null;
  }
}

/** Live tape and headlines from the same endpoints the Insights page reads. */
async function chatLiveMarket(origin: string | undefined): Promise<{ live: unknown; news: unknown }> {
  if (!origin) return { live: null, news: null };
  const hit = chatLiveCache.get(origin);
  if (hit && Date.now() - hit.at < CHAT_LIVE_TTL) return { live: hit.live, news: hit.news };
  const base = origin.replace(/\/$/, '');
  const [live, news] = await Promise.all([
    chatFetchPublicJson(`${base}/api/live`, 6500),
    chatFetchPublicJson(`${base}/api/news?limit=48`, 6500),
  ]);
  if (live != null || news != null) {
    chatLiveCache.set(origin, { at: Date.now(), live, news });
    capCache(chatLiveCache, 8);
  }
  return { live, news };
}

/**
 * Convert /api/live + /api/news into the snapshot shape expected by the mood
 * digest. Breadth uses the same 0.02% flat threshold as ws.ts, so the chat
 * score matches the Market Insights hero for the same tape.
 */
export function snapshotFromLiveMarket(live: unknown, news: unknown, fallback?: unknown): Record<string, unknown> | null {
  const l = chatObj(live);
  const quotesRaw = Array.isArray(l.quotes) ? l.quotes : [];
  const quotes = quotesRaw
    .map(chatObj)
    .filter((q: Record<string, any>) => typeof q.symbol === 'string' && Number.isFinite(Number(q.changePct)));
  if (!quotes.length) return null;
  const adv = quotes.filter((q: Record<string, any>) => Number(q.changePct) > 0.02).length;
  const dec = quotes.filter((q: Record<string, any>) => Number(q.changePct) < -0.02).length;
  const idx = chatObj(l.index);
  const fallbackSnap = chatObj(fallback);
  const fbOverview = chatObj(fallbackSnap.overview);
  const fbIndex = chatObj(fbOverview.index);
  const indexPrice = Number.isFinite(Number(idx.price)) && Number(idx.price) > 0
    ? Number(idx.price)
    : (Number.isFinite(Number(fbIndex.price)) && Number(fbIndex.price) > 0 ? Number(fbIndex.price) : null);
  const indexChange = typeof idx.changePct === 'number' && Number.isFinite(idx.changePct)
    ? idx.changePct
    : (typeof fbIndex.changePct === 'number' && Number.isFinite(fbIndex.changePct) ? fbIndex.changePct : null);
  const ts = typeof l.ts === 'number' && Number.isFinite(l.ts) ? l.ts : Date.now();
  const hitsRaw = chatObj(news).hits;
  let newsRows: Record<string, unknown>[] = [];
  if (Array.isArray(hitsRaw)) {
    newsRows = hitsRaw
      .map(chatObj)
      .filter((h: Record<string, any>) => typeof h.title === 'string' && h.title.trim())
      .map((h: Record<string, any>) => ({
        headline: String(h.title),
        symbol: h.symbol ?? null,
        url: h.url ?? null,
        sentiment: classifyChatSentiment(String(h.title)).toUpperCase(),
      }));
  }
  if (!newsRows.length && Array.isArray(fallbackSnap.news)) {
    newsRows = fallbackSnap.news as Record<string, unknown>[];
  }
  return {
    overview: {
      index: { price: indexPrice, changePct: indexChange, timestamp: ts },
      market: {
        advancers: adv,
        decliners: dec,
        unchanged: Math.max(0, quotes.length - adv - dec),
        total: quotes.length,
      },
      updatedAt: new Date(ts).toISOString(),
    },
    news: newsRows,
    generatedAt: new Date(ts).toISOString(),
  };
}

async function siteAnalysisStocks(origin?: string): Promise<Record<string, Record<string, unknown>> | null> {
  const data = await siteJson('analysis.json', origin, 'artifact');
  const rows = chatObj(data).stocks;
  return rows && typeof rows === 'object' ? rows as Record<string, Record<string, unknown>> : null;
}

async function siteCc(sym: string, origin?: string): Promise<Record<string, unknown> | null> {
  const data = await siteJson(`cc/${encodeURIComponent(sym)}.json`, origin, 'artifact');
  const row = chatObj(data);
  return row.symbol === sym ? row : null;
}

export async function POST(request: Request): Promise<Response> {
  const mode = new URL(request.url).searchParams.get('concallAi');
  if (mode === 'read') return readAi(request);
  if (mode === 'compare') return compareAi(request);
  if (mode === 'chat') return chatAsk(request);
  return aiJson({ error: 'unsupported' }, 404);
}

async function chatAsk(request: Request): Promise<Response> {
  let body: { messages?: unknown; symbol?: unknown; path?: unknown };
  try {
    body = await request.json() as { messages?: unknown; symbol?: unknown; path?: unknown };
  } catch {
    return aiJson({ error: 'invalid body' }, 400);
  }
  if (!Array.isArray(body.messages) || !body.messages.length || body.messages.length > 8) {
    return aiJson({ error: 'messages required' }, 400);
  }
  const messages: { role: 'user' | 'assistant'; content: string }[] = [];
  for (const raw of body.messages) {
    const row = chatObj(raw);
    const content = typeof row.content === 'string' ? row.content.trim() : '';
    if ((row.role !== 'user' && row.role !== 'assistant') || content.length < 1 || content.length > 2000) {
      return aiJson({ error: 'invalid message' }, 400);
    }
    messages.push({ role: row.role, content });
  }
  const lastUser = [...messages].reverse().find((m) => m.role === 'user');
  if (!lastUser) return aiJson({ error: 'a question is required' }, 400);
  const question = lastUser.content;

  // Curated beginner answers are deterministic and take priority over data
  // routing: "what is ROE?" is a concept, not a request for today's Nifty
  // mood, and it should not depend on whichever free model is reachable.
  const conceptAnswer = chatConceptAnswer(question);
  if (conceptAnswer) {
    const conceptLinks = dedupeChatLinks([...conceptAnswer.links, ...CHAT_GENERIC_LINKS]);
    const conceptAllowed = new Set(conceptLinks.map((link) => link.path));
    const answer = withChatDisclaimer(sanitizeChatAnswer(conceptAnswer.answer, conceptAllowed));
    const sources = conceptAnswer.links.slice(0, 4);
    return aiJson({ answer: answer.slice(0, 3600), sources, via: 'site data' }, 200, false);
  }

  let contextSymbol: string | null = null;
  const ctxRaw = typeof body.symbol === 'string' ? body.symbol.trim().toUpperCase() : '';
  if (ctxRaw && PEERS_SYM.test(ctxRaw)) contextSymbol = ctxRaw;
  if (!contextSymbol && typeof body.path === 'string') {
    const fromPath = body.path.match(/\/stock\/([A-Z0-9&-]{1,20})/i);
    if (fromPath) contextSymbol = fromPath[1].toUpperCase();
  }

  const origin = (() => { try { return new URL(request.url).origin; } catch { return undefined; } })();
  const learnTopicHits = chatLearnMatches(question);
  const conceptIntent = /\b(what is|what are|what about|explain|define|meaning of|how (?:do|does|to)|why (?:does|do|is|are)|difference between|should i)\b/i.test(question);
  const metricAsks = chatMetricAsks(question);
  const rankingQuestion = isChatRankingQuestion(question);
  const rankingMetric = rankingQuestion ? chatRankingSpec(question) : null;
  const marketNeeds = {
    mood: /\b(market mood|market read|market today|market now|market doing|market outlook|market update|breadth|nifty|sensex|how is the market|what(?:'s| is) happening in the market)\b/i.test(question),
    sectors: /\b(sector|sectors|sector rotation|industry rotation|leading sector|lagging sector)\b/i.test(question),
    flows: /\b(fii|dii)\b.*\b(flow|flows|buying|selling|net)\b|\bbig money\b|\binstitutional flows?\b|\bsector flows?\b/i.test(question)
      || (!contextSymbol && !chatSymbolsIn(question, null).length && /\b(fii|dii|foreign institutional|domestic institutional)\b/i.test(question)),
    global: /\b(global|vix|crude|gold|silver|rupee|usd\/inr|bond yields?|commodit)/i.test(question),
    news: /\b(market news|today'?s news|news today|top headlines|market headlines)\b/i.test(question),
    ideas: /\b(top ideas?|top picks?|top stocks?|best stocks?|best ideas?|strong on both|attractive stocks?|screener|rank(?:ed|ing)? stocks?|according to insights?|insights? (?:top|ranking|best))\b/i.test(question),
  };
  const marketAny = Object.values(marketNeeds).some(Boolean);
  const rawSeeds = chatSymbolsIn(question, null);
  const asksAboutStock = rawSeeds.length > 0
    || /\b(?:this company|the company|this stock|the stock|its|their|latest\s+(?:concall|results?|quarter|earnings)|share\s+price|stock\s+price|verdict|valuation|fundamentals?|financials?|peers?|holding|shareholding|promoter|supply\s+chain)\b/i.test(question);
  const conceptTopic = conceptIntent && learnTopicHits.length > 0 && !marketAny && !rankingQuestion && !asksAboutStock;
  const pureConcept = conceptTopic && rawSeeds.length === 0 && (!contextSymbol || !asksAboutStock);
  // A concept that names a metric ("what is ROE?") may still name a company
  // ("ROE of Bank of Maharashtra"), so load the company file unless the
  // question has no metric vocabulary at all.
  const skipStocks = pureConcept && metricAsks.length === 0;

  const stocks = skipStocks ? null : await siteAnalysisStocks(origin);
  let candidates = resolveChatSymbols(question, contextSymbol, stocks);
  const inheritPrior = !rankingQuestion || /\b(?:among|between)\s+(?:them|these|those|the)\b/i.test(question);
  if (!candidates.length && messages.length > 1 && inheritPrior) {
    const priorUsers = messages.filter((m) => m.role === 'user').slice(0, -1).slice(-3).reverse();
    for (const prior of priorUsers) {
      const prev = resolveChatSymbols(prior.content, null, stocks);
      if (prev.length) {
        candidates = prev;
        break;
      }
    }
  }
  const candidateSlice = candidates.slice(0, 3);

  const detailAsk = candidateSlice.length > 0
    && /\b(details?|about|profile|overview|tell me|everything|full|summary|summari[sz]e|analyse|analyze|research|report|business|fundamentals?|financials?|valuation|verdict|view|opinion|outlook|should i|buy|sell|hold)\b/i.test(question);
  const ownershipAsk = candidateSlice.length > 0 && (detailAsk || /\b(holding|holdings|shareholding|promoter|pledge|ownership|institutional)\b/i.test(question));
  const depsAsk = candidateSlice.length > 0 && (detailAsk || /\bsupply chain|\bdependenc|\bsupplier|\bcustomer|\bvendor|\bbuyer/i.test(question));
  const stockNewsAsk = candidateSlice.length > 0 && (detailAsk || /\bnews\b|\bheadline|\bannouncement|\barticle/i.test(question)) && !marketNeeds.news;
  const wantLearn = pureConcept || (conceptTopic && candidates.length === 0 && !contextSymbol);

  const needSectorsFile = marketNeeds.sectors || marketNeeds.flows || rankingQuestion;
  const needTechFile = rankingQuestion && !rankingMetric;
  const needMarketLive = marketNeeds.mood || marketNeeds.news;
  const [ccRows, shareFile, depFile, newsFile, snapshot, sectorAnalysis, sectorFlows, globalCtx, learnIndex, liveMarket, techFile] = await Promise.all([
    Promise.all(candidateSlice.map((sym) => siteCc(sym, origin))),
    ownershipAsk ? siteJson('shareholding.json', origin, 'artifact') : Promise.resolve(null),
    depsAsk ? siteJson('dependencies.json', origin, 'artifact') : Promise.resolve(null),
    stockNewsAsk ? siteJson('news.json', origin, 'artifact') : Promise.resolve(null),
    needMarketLive ? siteJson('snapshot.json', origin, 'artifact') : Promise.resolve(null),
    needSectorsFile ? siteJson('sector-analysis.json', origin, 'artifact') : Promise.resolve(null),
    marketNeeds.flows ? siteJson('sector-flows.json', origin, 'artifact') : Promise.resolve(null),
    marketNeeds.global ? siteJson('global-context.json', origin, 'artifact') : Promise.resolve(null),
    wantLearn ? siteJson('learn-index.json', origin, 'code') : Promise.resolve(null),
    needMarketLive ? chatLiveMarket(origin) : Promise.resolve(null),
    needTechFile ? siteJson('tech-screen.json', origin, 'artifact') : Promise.resolve(null),
  ]);

  // Ranked-list questions ("best banking stock", "top stock on Insights") are
  // answered deterministically from the published score files so the #1 name
  // and the ranking rule never depend on the model's arithmetic.
  if (rankingQuestion && candidates.length <= 1) {
    const ranked = buildChatRankingAnswer(question, stocks, techFile, sectorAnalysis);
    if (ranked) {
      const rankLinks = dedupeChatLinks([
        ...ranked.symbols.flatMap((sym) => chatStockLinks(sym)),
        ...ranked.sources,
        ...CHAT_GENERIC_LINKS,
      ]);
      const rankAllowed = new Set(rankLinks.map((link) => link.path));
      const answer = withChatDisclaimer(sanitizeChatAnswer(ranked.answer, rankAllowed));
      const sources = ranked.sources.length
        ? ranked.sources.slice(0, 4)
        : pickChatSources(null, rankLinks, question, ranked.symbols, Math.min(3, rankLinks.length));
      return aiJson({ answer: answer.slice(0, 3600), sources, via: 'site data' }, 200, false);
    }
  }

  // Narrow company metric questions ("net profit of Bank of Maharashtra") get
  // the figure, period and basis straight from the company artifact.
  if (candidates.length > 0 && metricAsks.length > 0) {
    const metricRows = candidateSlice.map((sym) => ({
      symbol: sym,
      analysis: stocks?.[sym] ?? null,
      concall: null,
    }));
    const metricAnswer = buildStockMetricAnswer(question, metricRows);
    if (metricAnswer) {
      const metricLinks = dedupeChatLinks(candidateSlice.flatMap((sym) => chatStockLinks(sym)));
      const metricAllowed = new Set(metricLinks.map((link) => link.path));
      const metricSources = dedupeChatLinks(candidateSlice.flatMap((sym) => {
        const links = chatStockLinks(sym);
        const fundamentals = links.find((link) => link.path.includes('section=fundamentals'));
        const insights = links.find((link) => link.path.includes('tab=insights'));
        return [fundamentals, insights].filter((link): link is ChatSource => Boolean(link));
      })).slice(0, 4);
      const answer = withChatDisclaimer(sanitizeChatAnswer(metricAnswer, metricAllowed));
      return aiJson({ answer: answer.slice(0, 3600), sources: metricSources, via: 'site data' }, 200, false);
    }
  }

  const peersAsk = candidates.length > 0 && /\b(?:peers?|competitors?)\b/i.test(question) && !metricAsks.length;
  if (peersAsk) {
    const peerRows = candidateSlice.map((sym) => ({
      symbol: sym,
      analysis: stocks?.[sym] ?? null,
      concall: null,
    }));
    const peerAnswer = buildStockPeersAnswer(question, peerRows);
    if (peerAnswer) {
      const peerLinks = dedupeChatLinks(candidateSlice.map((sym) => ({
        label: `${sym} Stock Insights`,
        path: `/stock/${sym}?tab=insights`,
      })));
      const peerAllowed = new Set(peerLinks.map((link) => link.path));
      const answer = withChatDisclaimer(sanitizeChatAnswer(peerAnswer, peerAllowed));
      return aiJson({ answer: answer.slice(0, 3600), sources: peerLinks.slice(0, 4), via: 'site data' }, 200, false);
    }
  }

  const ccBySymbol = new Map<string, Record<string, unknown> | null>();
  candidateSlice.forEach((sym, index) => ccBySymbol.set(sym, ccRows[index] ?? null));
  const symbols: string[] = [];
  for (const sym of candidateSlice) {
    if (stocks?.[sym] || ccBySymbol.get(sym)) symbols.push(sym);
  }

  const shareMap = chatObj(chatObj(shareFile).data);
  const depMap = chatObj(chatObj(depFile).data);
  const newsMap = chatObj(chatObj(newsFile).items);
  const stockDigests: string[] = [];
  for (const sym of symbols) {
    stockDigests.push(digestStockForChat(stocks?.[sym] ?? null, ccBySymbol.get(sym) ?? null, {
      shareholding: shareMap[sym],
      dependencies: depMap[sym],
      news: newsMap[sym],
    }));
  }

  const learnHits = wantLearn && learnIndex
    ? searchLearnForChat(learnIndex, question, learnTopicHits.map((hit) => hit.path))
    : [];
  const learnLinks = dedupeChatLinks([
    ...learnHits.map((hit) => ({ label: hit.title, path: hit.path })),
    ...learnTopicHits,
  ]);
  if (!learnLinks.length && wantLearn) learnLinks.push({ label: 'Glossary', path: '/learn/glossary' });

  const marketParts: string[] = [];
  const liveSnapshot = liveMarket
    ? snapshotFromLiveMarket(liveMarket.live, liveMarket.news, snapshot)
    : null;
  const moodSnapshot = liveSnapshot ?? snapshot;
  if (moodSnapshot) {
    const mood = digestMarketMoodForChat(moodSnapshot);
    if (mood && (marketNeeds.mood || marketNeeds.news || !marketNeeds.ideas)) marketParts.push(mood);
    if (marketNeeds.news) {
      const newsDigest = digestMarketNewsForChat(moodSnapshot);
      if (newsDigest) marketParts.push(newsDigest);
    }
  }
  if (sectorAnalysis || sectorFlows) {
    const sectorDigest = digestSectorFlowsForChat(sectorAnalysis, sectorFlows);
    if (sectorDigest) marketParts.push(sectorDigest);
  }
  const mentioned = digestMentionedSectorsForChat(sectorAnalysis, question);
  if (mentioned.digest) marketParts.push(mentioned.digest);
  if (globalCtx) {
    const globalDigest = digestGlobalForChat(globalCtx);
    if (globalDigest) marketParts.push(globalDigest);
  }
  if (marketNeeds.ideas && stocks) {
    const ideas = digestTopIdeasForChat(stocks);
    if (ideas) marketParts.push(ideas);
  }

  const learnDigest = learnHits.length
    ? learnHits.map((hit) => `${hit.title} (${hit.path}):\n${hit.excerpt}`).join('\n\n')
    : '';

  const links = dedupeChatLinks([
    ...symbols.flatMap((sym) => chatStockLinks(sym)),
    ...mentioned.links,
    ...learnLinks,
    ...CHAT_GENERIC_LINKS,
  ]);
  const dataSections = [
    stockDigests.length ? `COMPANY DATA:\n${stockDigests.join('\n\n')}` : '',
    marketParts.length ? `MARKET DATA:\n${marketParts.join('\n\n')}` : '',
    learnDigest ? `LEARN EXCERPTS:\n${learnDigest}` : '',
  ].filter(Boolean);

  const allowed = new Set(links.map((link) => link.path));

  // Pure market-mood questions are answered deterministically from the live
  // tape and headline tone, exactly like the Market Insights hero. This keeps
  // the chat score and label identical instead of trusting the model to redo
  // the arithmetic.
  const onlyMarketMood = marketNeeds.mood
    && symbols.length === 0
    && learnTopicHits.length === 0
    && !marketNeeds.sectors
    && !marketNeeds.flows
    && !marketNeeds.global
    && !marketNeeds.news
    && !marketNeeds.ideas
    && marketParts.length > 0;
  if (onlyMarketMood) {
    const marketLinks = links.filter((link) => link.path.startsWith('/insights') || link.path === '/sectors' || link.path === '/screener');
    const sources = pickChatSources(null, marketLinks.length ? marketLinks : links, question, symbols, Math.min(3, links.length));
    const answer = withChatDisclaimer(sanitizeChatAnswer(marketParts.join('\n\n'), allowed));
    return aiJson({ answer: answer.slice(0, 3600), sources, via: 'site data' }, 200, false);
  }

  const userPrompt = buildChatUserPrompt(question, messages, dataSections, links);
  let reply: { text: string; via: string } | { retrySec: number } | null = null;
  try {
    reply = await freeAi(CHAT_SYSTEM, userPrompt, 24000);
  } catch {
    reply = null;
  }
  if (reply && 'text' in reply) {
    const parsed = parseModelJson(reply.text) as Record<string, unknown> | null;
    const rawAnswer = typeof parsed?.answer === 'string' ? parsed.answer.trim() : '';
    if (rawAnswer.length >= 40 && !(stockDigests.length > 0 && looksLikeRedirectOnly(rawAnswer))) {
      const answer = withChatDisclaimer(sanitizeChatAnswer(rawAnswer, allowed));
      const sources = pickChatSources(parsed?.sources, links, question, symbols);
      if (answer.length >= 20) return aiJson({ answer: answer.slice(0, 3600), sources, via: reply.via }, 200, false);
    }
  }

  // Reader unavailable or returned nothing usable: answer from the same site
  // data, still with internal links only.
  const mentionsSymbol = symbols.some((sym) => new RegExp(`\\b${escapeChatRegex(sym)}\\b`, 'i').test(question));
  const stockCue = /concall|verdict|peer|price|margin|dividend|ratios?|fundamental|quarter|result|swot|guidance|view on|opinion|company|stock|holding|shareholding|promoter|supply chain|supplier|customer|financial|balance sheet|cash flow|screen|valuation|risk|thesis|target|fair value|outlook|news|detail|profile|business|overview|profit|revenue|sales|income|earnings|\broe\b|\broce\b|\bpe\b|debt/i.test(question);
  const conceptOnly = !mentionsSymbol && learnHits.length > 0 && conceptIntent && !/\b(price|verdict|concall|results?|quarter|holding|shareholding|supply chain|news|peers?)\b/i.test(question);
  const preferStock = stockDigests.length > 0 && (symbols.length > 0 || mentionsSymbol || stockCue || detailAsk) && !conceptOnly;

  let fallbackSources: ChatSource[];
  let answer: string;
  const useLearnFallback = learnHits.length > 0 && symbols.length === 0 && (pureConcept || !marketParts.length);
  if (preferStock) {
    fallbackSources = pickChatSources(null, links.filter((link) => link.path.startsWith('/stock/') || learnLinks.some((l) => l.path === link.path) || link.path === '/screener'), question, symbols, 3);
    const rows = symbols.map((sym) => ({
      symbol: sym,
      analysis: stocks?.[sym] ?? null,
      concall: ccBySymbol.get(sym) ?? null,
    }));
    const extraDigest = stockDigests
      .join('\n')
      .split('\n')
      .filter((line) => /^(Company profile:|Business highlights:|Shareholding:|Supply-chain disclosures:|Recent headlines on file:)/.test(line))
      .join('\n');
    const isCompare = symbols.length > 1 || /\b(compare|vs|versus|better|which)\b/i.test(question);
    answer = buildStockFallbackAnswer(question, rows, isCompare, extraDigest);
    if (isCompare && symbols.length > 1) {
      fallbackSources = symbols.slice(0, 4).map((sym) => ({
        label: `${sym} Stock Insights`,
        path: `/stock/${sym}?tab=insights`,
      }));
    }
  } else if (marketAny && marketParts.length && !useLearnFallback) {
    const marketLinks = links.filter((link) => link.path.startsWith('/sector/') || link.path.startsWith('/insights') || link.path === '/sectors' || link.path === '/screener' || link.path === '/technical-charts');
    fallbackSources = pickChatSources(null, marketLinks.length ? marketLinks : links, question, symbols, Math.min(3, links.length));
    answer = marketParts.join('\n\n');
  } else if (learnHits.length) {
    const top = learnHits.slice(0, 2);
    fallbackSources = pickChatSources(top.map((hit) => ({ label: hit.title, path: hit.path })), links, question, symbols, Math.min(2, links.length));
    const fallbackLinks = fallbackSources.map((link) => `[${link.label}](${link.path})`).join(' · ');
    answer = `${top[0].title}: ${top[0].excerpt}\n\n${top.length > 1 ? `Related: ${top.slice(1).map((hit) => `[${hit.title}](${hit.path})`).join(' · ')}\n\n` : ''}Chapter: ${fallbackLinks}`;
  } else if (marketParts.length) {
    const marketLinks = links.filter((link) => link.path.startsWith('/sector/') || link.path.startsWith('/insights') || link.path === '/sectors' || link.path === '/screener');
    fallbackSources = pickChatSources(null, marketLinks.length ? marketLinks : links, question, symbols, Math.min(3, links.length));
    answer = marketParts.join('\n\n');
  } else {
    fallbackSources = pickChatSources(null, links, question, symbols, Math.min(2, links.length));
    const fallbackLinks = fallbackSources.map((link) => `[${link.label}](${link.path})`).join(' · ');
    answer = `I could not find matching site data for that question. Related sections: ${fallbackLinks}`;
  }
  const cleaned = sanitizeChatAnswer(answer, allowed);
  return aiJson({ answer: withChatDisclaimer(cleaned).slice(0, 3600), sources: fallbackSources, via: 'site data' }, 200, false);
}
