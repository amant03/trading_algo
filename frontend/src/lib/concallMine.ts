// Extractive read of a concall transcript, annual-report passage, or rating
// rationale. Every line kept here is a sentence from the filing. Nothing is
// invented, and journalist questions are dropped so the SWOT is what
// management said.

export type Tone = 'confident' | 'cautious' | 'mixed';

export interface Swot {
  willDo: string[];
  willEndure: string[];
  strengths: string[];
  weaknesses: string[];
  opportunities: string[];
  threats: string[];
}

export interface MinedProse {
  eventDate: string | null;
  summary: string;
  highlights: string[];
  /** Number-bearing results lines (revenue, PAT, margins, generation…). */
  financials: string[];
  /** Guidance, capex and commissioning-target lines. */
  outlook: string[];
  /** Delay, clearance, provision and other risk lines. */
  risks: string[];
  swot: Swot;
  tone: Tone;
}

export interface PxBar {
  day: string;
  c: number;
}

export interface PriceMove {
  return1d: number | null;
  return5d: number | null;
  excess1d: number | null;
  excess5d: number | null;
  sessions: number;
  priceBefore: number | null;
  priceAfter: number | null;
}

export interface NewsHit {
  title: string;
  source: string;
  url: string;
  publishedAt: string;
  overlap: string;
  aroundFiling: boolean;
}

export interface DocLink {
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

export function emptySwot(): Swot {
  return { willDo: [], willEndure: [], strengths: [], weaknesses: [], opportunities: [], threats: [] };
}

export function clip(s: string, max: number): string {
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

export function parseLongDate(s: string): string | null {
  const m = s.match(/\b([A-Za-z]+)\s+(\d{1,2}),\s+(\d{4})\b/);
  if (!m) return null;
  return toIso(m[1], m[2], m[3]);
}

/** "26 Jun 2025" or "26 Jun" (year inferred so the date is not in the future). */
export function parseLooseDate(s: string, today = new Date()): string | null {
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
export function loosenSlides(raw: string): string {
  return raw
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .replace(/%(?=\d)/g, '% ')
    .replace(/(\d)(?=[A-Z])/g, '$1 ');
}

/**
 * Slide decks are compact label/value runs ("Margin25%PAT2,043"). Loosen the
 * glue more aggressively than loosenSlides for the AI reader: split letters
 * from digits and percentages from the next label, so "Margin 25%" and
 * "PAT 2,043" survive the slice. Keep number-bearing clauses first when the
 * deck exceeds the budget.
 */
export function deckSlice(raw: string, max = 11000): string {
  const text = loosenSlides(reflow(raw))
    .replace(/([A-Za-z])(\d)/g, '$1 $2')
    .replace(/(\d)([A-Za-z])/g, '$1 $2')
    .replace(/%\s*(?=[A-Z])/g, '% ')
    .replace(/\s+/g, ' ')
    .trim();
  if (text.length <= max) return text;
  const clauses = text
    .split(/(?<=[.!?])\s+|\s*[•▪]\s*/)
    .map((s) => s.trim())
    .filter((s) => s.length >= 8);
  const numeric = clauses.filter((s) => /\d/.test(s));
  const chosen = numeric.length >= 3 ? numeric : clauses;
  let out = '';
  for (const clause of chosen) {
    if (out.length + clause.length + 1 > max) break;
    out += `${out ? ' ' : ''}${clause}`;
  }
  return (out || text.slice(0, max)).trim();
}

export function reflow(raw: string): string {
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
  return /phone\s*#|\bphone\s*:|\bcin\b|investor\.relations@|jeejeebhoy|nariman point|dalal street|national stock exchange|bombay stock exchange|bse limited|dear sir|yours (sincerely|faithfully)|company secretary|membership no|registered office|regd\.?\s+office|tel\.?:|scrip code|sub:\s+transcript|analyst\s*(?:and|&|\/)?\s*institutional investor meet|this is for your information|does not discuss|do not discuss|refer to annexure|1 crore =|concluded at|transcript of the|maker chambers|boulevard|we will be covering|leaving us approximately|take around \d+ minutes|minutes for (the )?(questions|q\b)|welcome to the|good morning everyone|ladies and gentlemen|signal an operator|pressing \*|touch-tone|need assistance during the conference|on behalf of [a-z ]{2,40} (?:securities|capital|broking|equities)|welcome you all|we will begin (?:the|this)? ?(?:call|conference)|we will begin with|begin the call with|brief opening remarks|opening remarks from the management|followed by (?:the|a|an)\s*$|results conference call of|transcript (?:is|will be|has been)? ?(?:available|uploaded)|regulation\s*46|please (?:mute|unmute)|you (?:may|can) press|office complex|sector-\d{1,3},|faridabad|@[\w.-]+\.(?:in|com)\b|pursuant to regulation|attached herewith|in reference to our (?:earlier|letter)|unpublished price sensitive|for your (?:information|records)|^further,\s+pursuant/i.test(s);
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
  const pressure = /headwind|wage|compensation|pricing intensity|cost inflation|raw material|input cost|competition|loss of exclusivity|impacted|pressure/.test(l);
  const response = /offset|mitigat|absorb|manage|working on|we will|continue|project /.test(l);
  if (pressure && response) return 'willEndure';
  // Warned-about outcomes must be read before commitment phrasing: "We expect
  // revenue to decline this quarter" matches "we expect" but is a weakness,
  // not a plan the company is committing to.
  if (/uncertain|slowdown|geopolitic|tariff|macro|weak demand|pricing intensity|headwind|intensifying competition|increased competition|loss of exclusivity/.test(l)) return 'threats';
  if (/softer|declin|muted|downward|lower than|narrowed|delay|missed|weaker|impacted|pressure/.test(l)) return 'weaknesses';
  if (/guidance (is|remains|of|for|at)\b|\bwe (will|plan|aim|expect|intend)\b|\bcapex\b|commissioning|order book|we are expanding/.test(l)) return 'willDo';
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

export function eventDateFromText(text: string): string | null {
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

/** Group filing sentences into a summary, highlights, and a management SWOT. */
export function mineProse(raw: string): MinedProse {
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
  // Headwinds and opportunities often show up later in the call, after the
  // opening guidance fills the highlight slots. Pull them in from the full
  // ranked pool so a late pipeline line is not dropped.
  for (const row of rankedAll) {
    const b = bucketOf(row.s);
    if (b === 'willEndure' || b === 'threats' || b === 'weaknesses' || b === 'opportunities') {
      pushUnique(swot[b], row.s, 3);
    }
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

/**
 * Map an extractive read onto the same section cards the StockAnalysis/Quartr
 * summary uses. Every point is a filing sentence; empty sections are omitted.
 */
export function sectionsFromMined(mined: MinedProse): ConcallSection[] {
  const sections: ConcallSection[] = [];
  const usedAcross = new Set<string>();
  const push = (heading: string, points: string[], max = 8, crossDedupe = false): void => {
    const clean: string[] = [];
    const local = new Set<string>();
    for (const raw of points) {
      const point = raw.replace(/\s+/g, ' ').trim();
      if (point.length < 12 || point.includes('?')) continue;
      if (isBoilerplate(point) || SUMMARY_NOISE_RE.test(point)) continue;
      const key = point.toLowerCase().slice(0, 90);
      if (local.has(key)) continue;
      if (crossDedupe && usedAcross.has(key)) continue;
      local.add(key);
      usedAcross.add(key);
      clean.push(clip(point, 260));
      if (clean.length >= max) break;
    }
    if (clean.length) sections.push({ heading, points: clean });
  };

  const summaryLines = mined.summary
    .split(/(?<=[.!?])\s+/)
    .map((s) => s.trim())
    .filter((s) => s.length >= 12);
  push('Executive summary', summaryLines.length ? summaryLines : mined.highlights.slice(0, 3), 4);
  push('Financial highlights', mined.financials.length
    ? mined.financials
    : mined.highlights.filter((s) => /\d/.test(s)), 6);
  push('Outlook and guidance', mined.outlook.length ? mined.outlook : mined.swot.willDo, 6);
  push(
    'Risk factors and uncertainties',
    [...mined.risks, ...mined.swot.threats, ...mined.swot.weaknesses],
    6,
  );
  push('Segment performance and other highlights', mined.highlights, 6, true);
  push('Opportunities and strengths', [...mined.swot.opportunities, ...mined.swot.strengths], 5, true);
  push('What else management said', [...mined.swot.willDo, ...mined.swot.willEndure], 5, true);
  return sections;
}

/** Management prose, short enough for a free reader. Questions and cover-page lines are left out. */
export function transcriptSlice(raw: string, max = 11000): string {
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

export function mineRating(raw: string): { action: string; summary: string } {
  let text = raw
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/\s+/g, ' ')
    .trim();
  // Raw rationale pages carry site navigation chrome before the actual
  // rationale ("Leadership ICRA Limited ... Careers Life ... ICRA has
  // reaffirmed ..."). Start at the issuer/action phrase when it sits deep
  // inside a long run-on string.
  if (text.length > 120) {
    const action = /\b([A-Z][A-Za-z&.]+(?:\s+[A-Z][A-Za-z&.]+){0,4})\s+(?:has\s+|have\s+)?(?:re-?affirm|affirm|upgrad|downgrad|assigned)\w*/i.exec(text.slice(100));
    if (action) text = text.slice(100 + action.index);
  }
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

export interface ConcallDoc {
  period: string | null;
  url: string;
  kind: 'transcript' | 'ppt';
  /** companion links shown on the same concall row, when the page has them */
  pptUrl?: string | null;
  recUrl?: string | null;
}

/** One structured block of an earnings-call summary (same shape StockAnalysis uses). */
export interface ConcallSection {
  heading: string;
  points: string[];
}

export interface ParsedAnnouncement {
  title: string;
  url: string;
  date: string | null;
  summary: string;
}

export function isFilingError(text: string): boolean {
  return /cloudfront|the request could not be satisfied|generated by cloudfront|access denied|attention required|just a moment/i.test(text.slice(0, 800));
}

/** Operator/host framing that is never management commentary. */
const SUMMARY_NOISE_RE = /^transcript\b|^further,\s*pursuant\b|pursuant to regulation|transcript (?:is|will be|has been)? ?(?:available|uploaded)|results conference call of|moderator:|ladies and gentlemen|please signal an operator|touch-tone|welcome you all|we will begin with|brief opening remarks|opening remarks from the management|followed by the\s*$|on behalf of [^.]{0,60}(?:securities|capital|broking|equities)/i;

/** A stored summary that is a cover page or an error page should be read again. */
export function isUsableSummary(summary: string): boolean {
  if (!summary || summary.trim().length < 40 || isFilingError(summary)) return false;
  const head = summary.slice(0, 260);
  if (SUMMARY_NOISE_RE.test(head)) return false;
  // Operator/host script opening a "summary" means the miner picked the
  // call's framing lines instead of management's overview (seen on NHPC).
  if (/^(should you need assistance|on behalf of|welcome|good (morning|evening|afternoon)|operator\b|please signal)/i.test(head)) return false;
  // A summary assembled mostly from boilerplate sentences is not usable even
  // when one real line slipped in.
  const sentences = summary.split(/(?<=[.!?])\s+/).map((s) => s.trim()).filter((s) => s.length > 20);
  if (sentences.length >= 2) {
    const noise = sentences.filter((s) => isBoilerplate(s) || SUMMARY_NOISE_RE.test(s)).length;
    if (noise / sentences.length >= 0.5) return false;
  }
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
export function parseConcallDocs(html: string): ConcallDoc[] {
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
export function selectConcallDocs(html: string): ConcallDoc[] {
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

export function parseConcallLinks(html: string): { period: string | null; url: string }[] {
  return selectConcallDocs(html).map(({ period, url }) => ({ period, url }));
}

/**
 * No Screener concall row (holding companies and similar): read the quarterly
 * financial-results filing instead. Transcript-titled announcements are not a
 * quarterly-results fallback.
 */
export function quarterlyResultDoc(
  announcements: { title: string; url: string; date: string | null }[],
): ConcallDoc | null {
  for (const row of announcements) {
    if (!row?.url) continue;
    if (/transcript|earnings call|concall|conference call/i.test(row.title)) continue;
    if (!/\b(financial results|quarterly results|results for the (quarter|period)|audited.*results|unaudited.*results)\b/i.test(row.title)) continue;
    return {
      period: periodFromIso(row.date),
      url: row.url,
      kind: 'ppt',
    };
  }
  return null;
}

function announcementFromMarkdown(label: string, url: string): ParsedAnnouncement | null {
  const head = label.split(' - ')[0].replace(/\s+\d+\s*h$/i, '').trim();
  const dated = head.match(/^(.*?)(?:\s+)(\d{1,2}\s+[A-Za-z]{3,9}(?:\s+20\d{2})?)$/);
  const title = (dated ? dated[1] : head).trim();
  if (title.length < 8 || /^annual report/i.test(title)) return null;
  const date = dated ? parseLooseDate(dated[2]) : null;
  const summary = label.includes(' - ') ? clip(label.slice(label.indexOf(' - ') + 3), 240) : '';
  return { title: clip(title, 180), url, date, summary };
}

export function parseAnnouncements(html: string): ParsedAnnouncement[] {
  const start = html.indexOf('>Announcements<');
  if (start < 0) {
    const mark = html.search(/#{2,3}\s+Announcements/i);
    if (mark < 0) return [];
    const end = html.slice(mark + 10).search(/\n#{2,3}\s+/);
    const sec = html.slice(mark, end > 0 ? mark + 10 + end : mark + 8000);
    const out: ParsedAnnouncement[] = [];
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
  const out: ParsedAnnouncement[] = [];
  for (const m of sec.matchAll(/<a href="(https?:\/\/[^"]+)"[^>]*>([\s\S]*?)<\/a>/g)) {
    const url = m[1].replace(/&amp;/g, '&');
    const inner = m[2];
    const title = inner.split(/<div|<time|<span/i)[0].replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
    if (title.length < 8) continue;
    const stamp = (inner.match(/datetime="([^"]+)"/) ?? [])[1] ?? '';
    const date = stamp ? stamp.slice(0, 10) : null;
    // Screener prints its one-line note after the timestamp ("27 Nov - Lupin
    // gets US FDA approval..."). Keep it; it is the row's own summary.
    const afterTime = inner.match(/<\/time>\s*[-–—:]?\s*([\s\S]*?)(?:<\/div>|$)/i)?.[1] ?? '';
    const summary = afterTime.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
    out.push({ title: clip(title, 180), url, date, summary: clip(summary, 240) });
    if (out.length >= 6) break;
  }
  return out;
}

export function parseAnnualLink(html: string): { url: string; label: string; year: string | null } | null {
  const sec = section(html, 'class="documents annual-reports', 6000);
  const m = sec.match(/href="([^"]+)"[^>]*>\s*Annual Report\s+(\d{4})/i);
  if (m) return { url: m[1].replace(/&amp;/g, '&'), label: `Annual Report ${m[2]}`, year: m[2] };
  const md = html.match(/\[Annual Report\s+(\d{4})\]\((https?:\/\/[^)\s]+)\)/i);
  if (!md) return null;
  return { url: md[2], label: `Annual Report ${md[1]}`, year: md[1] };
}

export function parseRatingLink(html: string, today = new Date()): DocLink | null {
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
export function priceReaction(stock: PxBar[], market: PxBar[], eventDay: string | null): PriceMove {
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

export function matchNews(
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
