// Supply-chain intelligence extracted from filings.
//
// Two jobs, both deterministic and evidence-first:
//   1. Read a company's Related Party (Ind AS 24) disclosure tables from the
//      layout-preserving PDF text produced by scripts/ci/dependencies.ts.
//      We keep every disclosed related party name grouped by relationship,
//      and every named transaction row (sale/purchase/service/loan/...)
//      with the current and prior-year amount converted to ₹ crore.
//   2. Pull supply-chain-specific risks, challenges, opportunities and
//      management actions out of annual reports, quarterly transcripts,
//      investor presentations and rating rationales. Every signal carries the
//      verbatim sentence and its filing source; macro boilerplate is ignored.
//
// The parser never invents a counterparty, a relationship or a number. When a
// table cell is unreadable it is left out rather than guessed.

export type RptTxnSide = 'cost' | 'revenue' | 'financing' | 'other';

export interface RptTxn {
  kind: string;
  side: RptTxnSide;
  amount: number | null;
  priorAmount: number | null;
}

export interface RptParty {
  name: string;
  relation: string;
  category: RptRelationCategory;
  transactions: RptTxn[];
  amount: number | null;
  priorAmount: number | null;
}

export interface RptGroup {
  label: string;
  relation: string;
  transactions: RptTxn[];
  amount: number | null;
  priorAmount: number | null;
}

export type RptRelationCategory =
  | 'holding'
  | 'subsidiary'
  | 'fellow-subsidiary'
  | 'associate'
  | 'joint-venture'
  | 'promoter'
  | 'kmp'
  | 'director'
  | 'relative'
  | 'trust'
  | 'other';

export interface RptRosterEntry {
  name: string;
  relation: string;
  category: RptRelationCategory;
}

export interface RptExtraction {
  found: boolean;
  unit: string | null;
  /** transaction-level related parties (may include financing/dividend/KMP rows) */
  parties: RptParty[];
  /** aggregate rows such as "Others | Fellow Subsidiaries | 3,282 | 2,129" */
  groups: RptGroup[];
  /** every name listed in the "Names of related parties" section */
  roster: RptRosterEntry[];
}

export type SignalKind = 'risk' | 'challenge' | 'opportunity' | 'mitigation';

export interface SupplySignal {
  kind: SignalKind;
  theme: string;
  /** Short, specific label shown as the signal heading. */
  label: string;
  /** Verbatim filing sentence (trimmed at a word boundary). */
  detail: string;
  /** Same as detail today; kept separate for the evidence drawer / future excerpts. */
  evidence: string;
  source: string;
  docKind: 'annual-report' | 'quarterly' | 'rating';
  year?: number | null;
  period?: string | null;
  severity?: 'high' | 'medium' | 'low';
  mentions?: number;
  sources?: string[];
}

// ---------------------------------------------------------------------------
// Layout-table helpers
// ---------------------------------------------------------------------------

const PAGE_NOISE =
  /^(?:company overview|business overview|esg|notice|statutory reports|financial statements|standalone|consolidated|integrated report|annual report.*|\d{1,4}|notes?\s+to\s+the.*|.*annual report \d{4}[-–/]\d{2,4}.*)$/i;

const LEGAL_SUFFIX_RE_SRC =
  '(?:Private\\s+Limited|Pvt\\.?\\s+Limited|Pvt\\.?\\s+Ltd\\.?|Public\\s+Limited|Limited|Ltd\\.?|LLC|L\\.L\\.C\\.?|LLP|L\\.L\\.P\\.?|Inc\\.?|Incorporated|GmbH|B\\.V\\.?|N\\.V\\.?|S\\.A\\.S\\.?|S\\.A\\.?|S\\.L\\.U\\.?|S\\.L\\.?|S\\.p\\.A\\.?|S\\.r\\.l\\.?|S\\.R\\.L\\.?|Sdn\\.?\\s+Bhd\\.?|Pte\\.?\\s+Ltd\\.?|Pty\\.?\\s+Ltd\\.?|PLC|Corporation|Corp\\.?|K\\.K\\.?|AG|SE|Kft\\.?|Zrt\\.?|s\\.r\\.o\\.?|LTDA\\.?|Ltda\\.?|S\\.de\\s+R\\.L\\.\\s+de\\s+C\\.V\\.?|KGaA|SAS|S\\.A\\.U\\.?|A\\.S\\.?|ASA|AB|Oy|Sarl|Sàrl|SpA|Foundation|Trust|Society)';
const LEGAL_SUFFIX_END = new RegExp(`${LEGAL_SUFFIX_RE_SRC}\\.?$`, 'i');

function cleanLine(l: string): string {
  return l.replace(/\u00a0/g, ' ').replace(/\s+/g, ' ').trim();
}

function splitCells(line: string): string[] {
  return line.split(/\s+\|\s+/).map((s) => cleanLine(s)).filter(Boolean);
}

function cleanEntityName(raw: string): string | null {
  let s = cleanLine(raw);
  // Remove serial numbers ("12  Acme..." / "12. Acme..." / "12 | Acme...").
  s = s.replace(/^(?:\d{1,3}\s*[.)|]?\s+)+/, '');
  // Remove footnote markers and references.
  s = s.replace(/\((?:Refer\s+)?Footnotes?\s*\d+[^)]*\)/gi, '');
  s = s.replace(/\((?:Formerly known as|till|upto|up to|w\.e\.f\.?|appointed|ceased|resigned|merged|name changed)[^)]*\)/gi, '');
  s = s.replace(/\s+\*+$/, '');
  s = s.replace(/^[*#@^$~]+\s*/, '');
  s = s.replace(/^(?:and|or)\s+/i, '');
  s = s.replace(/[;:,]+$/, '').trim();
  s = s.replace(/^(?:a|b|c|d|e|f|g|h|i|ii|iii|iv|v|vi|vii|viii|ix|x)[.)]\s+/i, '');
  if (!s || s.length < 3 || s.length > 110) return null;
  if (/^(?:name of|relationship|nature of|sl\.?\s*no|sr\.?\s*no|particulars|total|others?|subsidiaries|associates|joint ventures?|key managerial|related part|category|annexure|note\b)/i.test(s)) return null;
  if (/\b(?:limited|pvt|private|llp|inc|llc|gmbh|corp|corporation|plc|pte|ltd|trust|foundation|society|b\.v\.|s\.a\.|s\.a\.s\.|sdn|bhd|pty|ag|se|kft|s\.r\.o\.|spa|ltda|sa|nv|bv|cv|oy|ab|as|a\/s)\b\.?/i.test(s)) return s;
  if (/^(?:mr|mrs|ms|dr|shri|smt)\.?\s+/i.test(s)) return s;
  return null;
}

/** Extract the company name at the start of a messy table cell. */
function entityFromCell(raw: string): string | null {
  let s = cleanLine(raw);
  if (s.includes(' | ')) s = s.split(' | ').pop()!.trim();
  // Drop a trailing country / relationship description after the legal suffix.
  const re = new RegExp(`^([A-Z0-9][^|]{1,95}\\b${LEGAL_SUFFIX_RE_SRC})\\b`, 'i');
  const m = s.match(re);
  if (m) {
    const n = cleanEntityName(m[1]);
    if (!n) return null;
    // Reject category headings such as "Ultimate Holding Company".
    if (!/\b(?:limited|ltd|llp|inc|llc|gmbh|b\.v|s\.a|plc|corp|pvt|private|foundation|trust|society)\b/i.test(n)) return null;
    return n;
  }
  if (/^(?:mr|mrs|ms|dr|shri|smt)\.?\s+/i.test(s)) return cleanPersonName(s);
  return null;
}

function cleanPersonName(raw: string): string {
  let s = cleanLine(raw);
  // Strip relationship / date / designation parentheticals, then a trailing
  // role outside parentheses ("Ms. Vinita Gupta Chief Executive Officer").
  s = s.replace(/\s*\([^)]*\)/g, '').trim();
  s = s.replace(/\s+(?:Chief|Managing|Executive|Director|Company\s+Secretary|Independent|Non[- ]Executive|Whole\s*time|Joint\s+Managing|President|Vice\s+President|CFO|CEO|COO|Partner|Chairman)\b.*$/i, '').trim();
  return s;
}

function looksLikePersonName(raw: string): boolean {
  const s = cleanLine(raw);
  if (!s || s.length > 70) return false;
  if (/^(?:dependent|relative|others?|subsidiar|associate|joint|key\s+managerial|independent\s+director|non[- ]executive|whole\s*time|category|name\s+of|relationship)/i.test(s)) return false;
  if (/\b(?:limited|ltd|private|llp|inc|gmbh|corp|trust|foundation)\b/i.test(s)) return false;
  const words = s.split(/\s+/);
  if (words.length < 2 || words.length > 6) return false;
  return /^[A-Z]/.test(s);
}

/** Split glued names on one PDF row: "A Limited (Refer Footnote 9)B Ltda." */
function splitGluedEntityNames(line: string): string[] {
  const out: string[] = [];
  if (/\b(?:limited|ltd)\s+employees?\b[^|]{0,50}\b(?:trust|fund)\b/i.test(line)) {
    const n = cleanEntityName(line);
    return n ? [n] : [];
  }
  const re = new RegExp(`([A-Z][A-Za-z0-9&.,'()\\- ]{1,85}?${LEGAL_SUFFIX_RE_SRC})(?=$|[\\s,;)]*(?:[A-Z]|$))`, 'g');
  let m: RegExpExecArray | null;
  while ((m = re.exec(line))) {
    const name = cleanEntityName(m[1]);
    if (!name) continue;
    if (/^(?:ultimate|intermediate|holding|subsidiary|associate|joint|fellow|key managerial|independent|non[- ]executive|other|related)\b/i.test(name)
      && !/\b(?:limited|ltd|llp|inc|llc|gmbh|b\.v|s\.a|plc|corp|pvt|private)\b/i.test(name)) continue;
    out.push(name);
  }
  if (!out.length) {
    const single = entityFromCell(line) ?? cleanEntityName(line);
    if (single) out.push(single);
  }
  return out;
}

function categoryFromText(text: string): { category: RptRelationCategory; relation: string } | null {
  const t = text.toLowerCase();
  if (/ultimate\s+holding|intermediate\s+holding|holding\s+company|parent\s+(?:company|of the)/.test(t)) {
    return { category: 'holding', relation: /ultimate/.test(t) ? 'Ultimate holding company' : 'Holding company' };
  }
  if (/fellow\s+subsidiar/.test(t)) return { category: 'fellow-subsidiary', relation: 'Fellow subsidiary' };
  if (/joint(?:ly)?\s*(?:venture|controlled)|joint\s+venture|jv\b/.test(t)) return { category: 'joint-venture', relation: 'Joint venture' };
  if (/associate/.test(t)) return { category: 'associate', relation: 'Associate' };
  if (/subsidiar/.test(t)) return { category: 'subsidiary', relation: 'Subsidiary' };
  if (/relative|wife\s+of|daughter\s+of|son\s+of|spouse\s+of|\bhuf\b/.test(t)) return { category: 'relative', relation: 'Relative of KMP' };
  if (/key\s+managerial|key\s+management\s+personnel|\bkmp\b|whole\s*time\s+director|managing\s+director|executive\s+director/.test(t)) {
    return { category: 'kmp', relation: 'Key managerial personnel' };
  }
  if (/independent\s+director|non[- ]executive\s+director/.test(t)) return { category: 'director', relation: 'Director' };
  if (/promoter|significant\s+influence/.test(t)) return { category: 'promoter', relation: 'Promoter / significant influence' };
  if (/provident\s+fund|superannuation|gratuity|trust|foundation|society/.test(t)) {
    return { category: 'trust', relation: 'Trust / foundation' };
  }
  if (/other\s+related|enterpris|entities|entities?\s+in\s+which|common\s+control/.test(t)) {
    return { category: 'other', relation: 'Other related party' };
  }
  return null;
}

const CATEGORY_FROM_RELATION = (relation: string): RptRelationCategory => {
  const c = categoryFromText(relation);
  if (c) return c.category;
  if (/subsidiar/i.test(relation)) return 'subsidiary';
  if (/associate/i.test(relation)) return 'associate';
  if (/joint/i.test(relation)) return 'joint-venture';
  if (/fellow/i.test(relation)) return 'fellow-subsidiary';
  if (/holding/i.test(relation)) return 'holding';
  if (/promoter|significant influence/i.test(relation)) return 'promoter';
  if (/key managerial|kmp/i.test(relation)) return 'kmp';
  if (/director/i.test(relation)) return 'director';
  if (/relative/i.test(relation)) return 'relative';
  return 'other';
};

const normalizePersonName = (s: string): string =>
  s
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9]+/g, ' ')
    .replace(/\bltd\b/g, 'limited')
    .replace(/\bpvt\b/g, 'private')
    .replace(/\bco\b/g, 'company')
    .replace(/\binc\b/g, 'incorporated')
    .replace(/\bcorp\b/g, 'corporation')
    .replace(/\s+/g, ' ')
    .trim();

function hasLegalEnding(s: string): boolean {
  return LEGAL_SUFFIX_END.test(s.replace(/[.,\s]+$/, ''));
}

// ---------------------------------------------------------------------------
// RPT section slicing
// ---------------------------------------------------------------------------

const RPT_HEADING =
  /(?:related\s+part(?:y|ies)\s+(?:disclosures?|transactions?|disclosure)|disclosures?\s+(?:on|of|regarding)\s+related\s+part(?:y|ies)|related\s+part(?:y|ies)\s*[-–—:]\s*(?:disclosures?|transactions?))/i;

const NEXT_NOTE =
  /^\s*(?:NOTE\s*[:\-–—]?\s*\d+|\d{1,2}[.)]\s*(?:NON[- ]CASH|TRADE|EARNINGS|SEGMENT|CONTINGENT|COMMITMENTS|REVENUE|EMPLOYEE|SUBSEQUENT|EVENTS|CAPITAL|BORROWING|LOANS?|INVESTMENT|PROVISIONS?|TAX|DISCLOSURE|FINANCIAL|RELATED|LEASES?|IMPAIRMENT|INVENTOR|CASH\s+FLOW|OPERATING|OTHER|DISCONTINUED|BUSINESS\s+COMBINATION|FAIR\s+VALUE|RELATED\s+PART))/i;

function isRptHeadingLine(line: string): boolean {
  if (!RPT_HEADING.test(line) || line.length > 150) return false;
  if (/(?:policy|materiality|approval|shareholders|resolution|explanatory|ordinary\s+course|arm'?s\s+length|audit\s+committee|board\s+of\s+directors|corporate\s+governance|related\s+party\s+transaction\s+policy|minimum\s+information|members\s+may|notice)/i.test(line)) {
    return false;
  }
  // A bare "RELATED PARTY TRANSACTIONS" heading in corporate governance or
  // the AGM notice is not the Ind AS 24 note; actual notes carry a number,
  // NOTE/ANNEXURE/Ind AS marker or the word "disclosures".
  if (/^(?:RELATED\s+PARTY\s+TRANSACTIONS?|RELATED\s+PARTIES)\b/i.test(line) && !/(?:NOTE|ANNEXURE|Ind\s+AS|DISCLOSURES?|\d)/i.test(line)) return false;
  const letters = line.replace(/[^A-Za-z]/g, '');
  const upper = line.replace(/[^A-Z]/g, '').length;
  const upperRatio = letters.length ? upper / letters.length : 0;
  const headingish =
    /^\s*(?:NOTE|Note|ANNEXURE|Annexure|Ind\s+AS|\d{1,2}[.)]?\s+Related)/.test(line)
    || (upperRatio > 0.6 && line.length <= 100)
    || /(?:disclosures?|transactions?)\s*[:–—-]?\s*$/i.test(line);
  if (!headingish) return false;
  // Real notes are followed by a roster/transaction table, not a prose sentence.
  if (/\b(?:is|are|was|were|shall|will|would|must|may|has|have)\b/.test(line) && line.split(/\s+/).length > 13) return false;
  return true;
}

function extractRptBlocks(lines: string[]): string[][] {
  const blocks: string[][] = [];
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i];
    if (!isRptHeadingLine(l)) continue;
    // Skip table-of-contents style lines that just point elsewhere.
    const firstChunk = lines.slice(i + 1, Math.min(lines.length, i + 14)).join(' ');
    if (/^(?:\.{3,}|\s*$)/.test(l.replace(RPT_HEADING, '').trim()) && firstChunk.length < 80) continue;
    const block: string[] = [l];
    let j = i + 1;
    const limit = Math.min(lines.length, i + 700);
    for (; j < limit; j++) {
      const cur = lines[j];
      if (NEXT_NOTE.test(cur) && block.length > 6) break;
      if (/^(?:FORM\s+AOC|Name\s+of\s+the\s+Subsidiary\s+Company|Statement\s+containing\s+salient)/i.test(cur) && block.length > 12) break;
      if (/^\s*(?:independent auditor'?s report|balance sheet|statement of profit and loss|cash flow statement)/i.test(cur) && block.length > 20) break;
      block.push(cur);
    }
    const text = block.join('\n');
    const hasList = /(?:names?\s+of\s+related\s+part(?:y|ies)|list\s+of\s+related\s+part(?:y|ies)|description\s+of\s+relationships?|subsidiaries|key\s+management\s+personnel|relatives\s+of\s+key\s+management)/i.test(text);
    const hasTxnTable = /(?:particulars?\s+of\s+transactions?|details?\s+of\s+(?:related\s+party\s+)?transaction|type\s+of\s+transaction|material\s+related\s+party\s+transaction|transactions?\s+with\s+related\s+part(?:y|ies)\s*[:.]|related\s+party\s+transactions?\s+during|significant\s+transactions\s+between|related\s+party\s+balances\s+and\s+transactions|Items\s*\/\s*Related\s+party)/i.test(text);
    const head = block.slice(0, 20).join(' ');
    const hasNoteMarker = /(?:NOTE\s*[:\-–—]?\s*\d+|ANNEXURE|Ind\s+AS\s*-?\s*\d+|AS[-\s]?18|Accounting\s+Standard\s*18)/i.test(head);
    if (!((hasList || hasTxnTable) && hasNoteMarker)) continue;
    // AGM-notice / SEBI RPT Industry Standards boilerplate uses the same
    // words but is not the Ind AS 24 financial-statement note.
    if (/Name of the listed entity|Part A: Details of related party|Minimum information to be provided to the Audit Committee|RPT Industry Standards|Corporate Governance/i.test(block.slice(0, 90).join(' '))) continue;
    blocks.push(block);
    // Don't re-open nested blocks inside the note we just collected.
    i = Math.max(i, j - 1);
  }
  return blocks;
}

// ---------------------------------------------------------------------------
// Roster ("Names of related parties")
// ---------------------------------------------------------------------------

const ROSTER_START =
  /^(?:(?:\(?[ivx]+\)|\d{1,2}|[A-E])[.)]?\s*\|?\s*)?(?:names?\s+of\s+related\s+part(?:y|ies)|list\s+of\s+related\s+part(?:y|ies)|relationships?\s*(?:[:–—-]|$)|category\s+[ivx0-9]+)/i;

const TXN_START =
  /^(?:(?:\(?[ivx]+\)|\d{1,2}|[A-E])[.)]?\s*\|?\s*)?(?:transactions?\s+(?:with|during)|particulars?\s+of\s+(?:transactions?|related)|details?\s+of\s+(?:related\s+party\s+)?transactions?|material\s+related\s+party\s+transaction|balances?\s+(?:outstanding|due\s+(?:from|to)))/i;

interface RosterState {
  map: Map<string, RptRosterEntry>;
  list: RptRosterEntry[];
  category: RptRelationCategory;
  relation: string;
}

function emptyRoster(): RosterState {
  return { map: new Map(), list: [], category: 'other', relation: 'Related party' };
}

function addRosterName(state: RosterState, raw: string, cat?: { category: RptRelationCategory; relation: string } | null): void {
  const names = splitGluedEntityNames(raw);
  for (const name of names) {
    const key = normalizePersonName(name);
    if (!key || key.length < 3) continue;
    if (/^(?:name of|relationship|nature of|sl no|sr no|particulars|total|others?|subsidiaries|associates|joint ventures?|key managerial|related part|category|annexure|note|footnote)/i.test(name)) continue;
    if (state.map.has(key)) continue;
    const category = cat?.category ?? state.category;
    const relation = cat?.relation ?? state.relation;
    const entry: RptRosterEntry = { name, relation, category };
    state.map.set(key, entry);
    state.list.push(entry);
  }
}

function parseRoster(lines: string[], start: number, end: number, state: RosterState, _source: string): void {
  for (let i = start; i < end; i++) {
    const line = cleanLine(lines[i]);
    if (!line || PAGE_NOISE.test(line)) continue;
    if (/^\s*(?:ANNEXURE|Ind\s+AS|NOTE|Notes?\s+to)/i.test(line)) continue;
    if (/Integrated\s+Report|Annual\s+Report|Corporate\s+Overview|Statutory\s+Reports|Financial\s+Statements\s*\|/i.test(line)) continue;
    if (/^(?:names?\s+of\s+related|list\s+of|relationships?|category\s+[ivx0-9]+|\(?[ivx]+\)\s*names)/i.test(line)) {
      const c = categoryFromText(line);
      if (c) { state.category = c.category; state.relation = c.relation; }
      // Heading may also carry a name after a separator: "i. Subsidiary | Acme Ltd."
      const cells = splitCells(line);
      const last = cells.length >= 2 ? entityFromCell(cells[cells.length - 1]) : null;
      if (last) addRosterName(state, last, c ?? categoryFromText(cells.slice(0, -1).join(' ')));
      continue;
    }
    // Category labels such as "aSubsidiaries" or "Category II: Joint Venture:".
    const categoryOnly = /^(?:[a-z][.)]?\s*)?(?:subsidiaries?|associates?|joint\s+ventures?|jointly\s+controlled\s+entit(?:y|ies)|fellow\s+subsidiar(?:y|ies)|key\s+(?:managerial|management)\s+personnel(?:\s*\(kmp\))?|independent\s+directors?|non[- ]executive\s+directors?|whole\s*time\s+directors?|relatives?\s+of\s+key\s+managerial\s+personnel|other\s+related\s+part(?:y|ies)|entities?\s+in\s+which.*|enterprises?.*significant\s+influence.*|parties?\s+where\s+control\s+exists|parties?\s+under\s+common\s+control.*|promoters?|trusts?|post[- ]employment\s+benefit\s+plans?)\s*:?\s*$/i.test(line);
    if (categoryOnly) {
      const c = categoryFromText(line);
      if (c) { state.category = c.category; state.relation = c.relation; }
      continue;
    }
    // Footnote markers / narrative lines.
    if (/^(?:footnote|\*|#|@|\^|note\s*\d|\d+\s+(?:incorporated|with effect|w\.e\.f|holds?)\b)/i.test(line)) continue;
    if (/relationship\s+with|principal\s+place\s+of\s+business|holding\s+percentage|name\s+of\s+investee|as\s+on\s+march/i.test(line)) continue;

    const cells = splitCells(line);
    if (cells.length >= 2) {
      // A table row (e.g. "MICO Trading Private Limited | Subsidiary | India | 100% | 100%")
      // or a two-column roster page ("Acme Limited | Beta Limited").
      const nonNumeric = cells.filter((c) => !/^(?:\d+(?:\.\d+)?%?|-|nil|na|n\/a)$/i.test(c));
      if (nonNumeric.length >= 2) {
        const catFromCell = nonNumeric.map((c) => categoryFromText(c)).find(Boolean) ?? null;
        let added = 0;
        for (const c of nonNumeric) {
          // Skip a category cell itself ("Subsidiary", "Associates").
          const asCat = categoryFromText(c);
          if (asCat && !entityFromCell(c)) continue;
          const ent = entityFromCell(c);
          if (ent) {
            const foundCat = catFromCell ?? categoryFromText(c);
            addRosterName(state, ent, foundCat);
            added += 1;
          } else if ((state.category === 'kmp' || state.category === 'director' || state.category === 'relative' || catFromCell?.category === 'kmp')
            && looksLikePersonName(c)) {
            addRosterName(state, cleanPersonName(c), catFromCell ?? { category: state.category, relation: state.relation });
            added += 1;
          }
        }
        if (catFromCell) {
          state.category = catFromCell.category;
          state.relation = catFromCell.relation;
        }
        if (added > 0 || catFromCell) continue;
      }
    }

    // A pipe-separated row with no recognisable company/person name is a
    // table header or description, not a related-party name.
    if (line.includes(' | ')) continue;

    // Plain name line. Only a genuine section label updates the category;
    // names that merely contain "HUF" or "Wife of Managing Director" keep the
    // surrounding category.
    let raw = line;
    const catLabel = categoryOnly
      || /^(?:category\s+[ivx0-9]+|parties?\s+(?:where|under)|entities?|enterprises?|relatives?\s+of|key\s+(?:managerial|management)|independent\s+directors?|non[- ]executive\s+directors?|whole\s*time\s+directors?|other\s+related|subsidiar|associate|joint\s+venture|fellow\s+subsidiar|promoters?|trusts?|post[- ]employment)/i.test(line);
    const cat = catLabel ? categoryFromText(line) : null;
    if (cat) {
      // E.g. "a) Subsidiaries: Acme Limited" or "Key Management Personnel: Mr X"
      const afterColon = line.split(/[:–—-]\s*/).slice(1).join(' ');
      if (afterColon && (entityFromCell(afterColon) || /^(?:mr|mrs|ms|dr|shri|smt)\.?\s+/i.test(afterColon))) raw = afterColon;
      else {
        state.category = cat.category; state.relation = cat.relation; continue;
      }
    }
    // Wrapped company names: "Robert Bosch India Manufacturing and" followed by
    // "Technology Private Limited" on the next line. Only join when the first
    // line clearly trails off (conjunction / preposition / legal prefix).
    let look = i + 1;
    while (look < end && (!lines[look] || PAGE_NOISE.test(lines[look]))) look += 1;
    const trailsOff = /(?:\b(?:and|of|for|the|India|Private|Pvt\.?|Limited|Ltd\.?|&)|\()(?:\s*)$/i.test(raw);
    if (trailsOff && look < end && !entityFromCell(raw) && raw.length <= 85 && /^[A-Z]/.test(raw)) {
      const nextRaw = cleanLine(lines[look]);
      if (!nextRaw.includes(' | ') && nextRaw.length <= 55 && !/^(?:ANNEXURE|Ind\s+AS|NOTE|Footnotes?|Relationships?)/i.test(nextRaw)) {
        const combined = entityFromCell(`${raw} ${nextRaw}`);
        if (combined && combined.toLowerCase().startsWith(raw.split(/\s+/)[0].toLowerCase())) {
          addRosterName(state, combined, null);
          i = look;
          continue;
        }
      }
    }
    // Skip obvious descriptive prose.
    if (/\b(?:is a|are|was|were|has been|have been|engaged in|carrying on|incorporated in|located in|having|provides?|manufactures?|operates?)\b/i.test(raw) && !entityFromCell(raw) && !/^(?:mr|mrs|ms|dr|shri|smt)\.?\s+/i.test(raw)) continue;
    if (raw.length > 100) continue;
    const names = splitGluedEntityNames(raw);
    if (names.length) {
      // Name lines that merely mention "Wife of Managing Director" in
      // parentheses must keep the surrounding section's category.
      for (const n of names) addRosterName(state, n, null);
    } else if (/^[A-Z]/.test(raw) && raw.split(/\s+/).length <= 8
      && !/\b(?:is|are|was|were|has|have|had|will|would|shall|should|may|might|can|could)\b/i.test(raw)
      && ['other', 'trust', 'kmp', 'director', 'relative', 'promoter', 'subsidiary', 'associate', 'joint-venture', 'fellow-subsidiary'].includes(state.category)) {
      // A trust/foundation/other related party without a legal suffix, or a
      // KMP/relative with no "Mr./Ms." prefix.
      addRosterName(state, cleanPersonName(raw), null);
    }
  }
}

// ---------------------------------------------------------------------------
// Amount parsing
// ---------------------------------------------------------------------------

function parseAmountCell(cell: string): number | null | undefined {
  const s = cleanLine(cell).replace(/[₹`"'']/g, '');
  if (!s) return undefined;
  if (/^(?:-|–|—|nil|na|n\/a)$/i.test(s)) return null;
  const neg = /^\(.*\)$/.test(s);
  const clean = s.replace(/[()]/g, '').replace(/,/g, '');
  if (!/^\d+(?:\.\d+)?$/.test(clean)) return undefined;
  const n = Number(clean);
  if (!Number.isFinite(n)) return undefined;
  if (n >= 1900 && n <= 2100 && !s.includes('.') && !s.includes(',')) return undefined;
  return neg ? -n : n;
}

/** Last two cells look like current-year / prior-year amounts. */
function parseRowAmounts(line: string): { amounts: [number | null, number | null]; unitless: boolean; left: string; cells: string[] } | null {
  const cells = splitCells(line);
  if (cells.length < 2) return null;
  const a = parseAmountCell(cells[cells.length - 1]);
  const b = parseAmountCell(cells[cells.length - 2]);
  if (a === undefined || b === undefined) {
    // Some tables print a single amount (e.g. only current year) or a glued pair.
    const one = parseAmountCell(cells[cells.length - 1]);
    if (one !== undefined && cells.length >= 2 && /^\s*(?:\d|\(|-|nil)/i.test(cells[cells.length - 1]) && !/^\d{4}$/.test(cells[cells.length - 1].trim())) {
      const left = cells.slice(0, -1).join(' | ');
      if (/(?:limited|ltd|private|llp|gmbh|inc|corp|others|total)/i.test(left)) {
        return { amounts: [one, null], unitless: false, left, cells };
      }
    }
    return null;
  }
  const leftCells = cells.slice(0, -2);
  if (!leftCells.length) return null;
  return { amounts: [b, a], unitless: false, left: leftCells.join(' | '), cells };
}

function convertToCrore(amount: number | null, unit: string | null): number | null {
  if (amount == null || !unit) return amount;
  if (/million/i.test(unit)) return Math.round((amount / 10) * 100) / 100;
  if (/billion/i.test(unit)) return Math.round(amount * 100 * 100) / 100;
  if (/lakh/i.test(unit)) return Math.round((amount / 100) * 100) / 100;
  return amount;
}

function detectUnit(lines: string[]): string | null {
  const head = lines.join(' ');
  const m = head.match(/\b(?:₹|Rs\.?|INR|`|I)?\s*(?:in|In)\s+(crores?|millions?|billions?|lakhs?)\b/i)
    ?? head.match(/\b(crores?|millions?|billions?|lakhs?)\b/i);
  if (!m) return null;
  const unit = m[1].toLowerCase();
  if (unit.startsWith('crore')) return '₹ crore';
  if (unit.startsWith('million')) return '₹ million';
  if (unit.startsWith('billion')) return '₹ billion';
  if (unit.startsWith('lakh')) return '₹ lakh';
  return null;
}

// ---------------------------------------------------------------------------
// Transaction section parsing
// ---------------------------------------------------------------------------

const TXN_KEYWORD =
  /\b(?:sale|sales|purchase|purchases|service|services|revenue|income|expense|expenses|rent|rental|interest|loan|loans|dividend|dividends|royalt(?:y|ies)|commission|reimbursement|guarantee|guarantees|investment|investments|deposit|deposits|advance|advances|contribution|contributions|remuneration|compensation|fee|fees|charges|wages|material|materials|goods|assets?|lease|leases|finance|cost|costs|csr|donation|donations|sitting|professional|technical|supplies|supply|consumption|power|fuel|programming|distribution|selling|insurance|premium|other\s+operating)\b/i;

const TXN_SKIP =
  /^(?:total|sub[- ]?total|particulars|type of transaction|year ended|march\s+31|for the year|as at|sl\.?\s*no|sr\.?\s*no|name of the|relationship|figures in|note\b|footnote|\*|#|@|\^|\$|less\b|add\b)/i;

function looksLikeTransactionHeading(line: string, hasAmounts: boolean): string | null {
  if (hasAmounts) return null;
  let t = cleanLine(line);
  if (!t || t.length > 110) return null;
  if (TXN_SKIP.test(t)) return null;
  if (/^(?:ANNEXURE|Notes?\s+to|Ind\s+AS|NOTE)/i.test(t)) return null;
  t = t.replace(/^\s*\d{1,2}\s*[.)|]?\s*/, '').replace(/^[A-Z][.)]\s*/, '').trim();
  if (!t || t.length < 4 || t.length > 95) return null;
  if (!TXN_KEYWORD.test(t)) return null;
  if (/\b(?:limited|ltd|private|llp|gmbh|inc\.?|corp\.?|llc|plc)\b/i.test(t)) return null;
  if (/\b(?:is|are|was|were|has|have|will|would|shall|should|may|can|does|do)\b/i.test(t) && t.split(/\s+/).length > 8) return null;
  return t.replace(/\s+/g, ' ').trim();
}

function classifyTxn(kind: string): RptTxnSide {
  const k = kind.toLowerCase();
  if (/\b(?:interest\s+(?:earned|income)|dividend\s+(?:received|income)|rental\s+income|lease\s+rental.*income|commission\s+received|royalt.*received)\b/.test(k)) return 'revenue';
  if (/\b(?:loans?|borrowings?|interest|deposits?|advances?|investments?|guarantees?|dividends?|finance|repayments?|repaid|redemption|securities?|sblc|equity)\b/.test(k)) {
    if (/\b(?:advance\s+to\s+suppliers?|advances?\s+for\s+(?:goods|services|supplies))\b/.test(k)) return 'cost';
    return 'financing';
  }
  if (/\b(?:remuneration|compensation|sitting\s+fees?|employee\s+benefit|donations?|csr|transfer\s+of\s+(?:assets|liabilit(?:y|ies))|sale\s+of\s+specified\s+business|advance\s+consideration)\b/.test(k)) return 'other';
  if (/\b(?:purchase|procurement|receiving\s+of\s+services?|services?\s+received|expenses?|rent\s+expense|lease\s+rental|royalt.*(?:paid|expense)|commission\s+paid|professional|technical\s+service\s+fee|reimbursement.*paid|charges|cost|consumption|power|fuel|programming|selling|distribution|supplies|supply\s+of\s+goods|materials?|goods|expenses?\s+for\s+receiving\s+services?)\b/.test(k)) {
    if (/\b(?:sale|sales|revenue|income|rental\s+income|rendering\s+of\s+services?)\b/.test(k) && !/\b(?:purchase|expense|paid|receiv)/.test(k)) return 'revenue';
    return 'cost';
  }
  if (/\b(?:sale|sales|revenue|income|rendering\s+of\s+services?|income\s+from\s+services?|services?\s+rendered|commission\s+received|royalt.*received|other\s+operating|rental\s+income)\b/.test(k)) return 'revenue';
  return 'other';
}

interface DraftRow {
  name: string;
  relation: string;
  txnKind: string;
  side: RptTxnSide;
  amount: number | null;
  priorAmount: number | null;
  raw: string;
}

function relationFromLeft(left: string): { name: string; relation: string } {
  const cells = splitCells(left);
  if (cells.length >= 2) {
    return { name: cells[0], relation: cells.slice(1).join(' ') };
  }
  const t = cleanLine(left);
  // Try to split "Acme Limited Fellow Subsidiary" or "Acme Limited | Fellow Subsidiary".
  const rel = categoryFromText(t);
  if (rel) {
    const idx = t.search(/(?:ultimate\s+holding|intermediate\s+holding|holding\s+company|fellow\s+subsidiar|subsidiary|associate|jointly?\s+controlled|joint\s+venture|key\s+managerial|\bkmp\b|promoter|relative|independent\s+director|non[- ]executive\s+director|enterprises?|other\s+related)/i);
    if (idx > 0) {
      return { name: t.slice(0, idx).trim(), relation: t.slice(idx).trim() };
    }
  }
  return { name: t, relation: '' };
}

function resolveRosterName(state: RosterState, rawName: string): RptRosterEntry | null {
  const key = normalizePersonName(rawName);
  if (!key) return null;
  const exact = state.map.get(key);
  if (exact) return exact;
  // Prefix match handles wrapped names and appended designations, but never
  // collapses two different legal entities ("Robert Bosch GmbH" vs "LLC").
  let best: RptRosterEntry | null = null;
  let bestLen = 0;
  for (const [k, v] of state.map) {
    if (k.length < 8) continue;
    const related = key.startsWith(`${k} `) || k.startsWith(`${key} `);
    if (!related) continue;
    const rest = key.startsWith(k) ? key.slice(k.length).trim() : k.slice(key.length).trim();
    if (/(?:^|\s)(?:gmbh|llc|inc|incorporated|ltd|limited|plc|corp|corporation|b\.?v|n\.?v|s\.?a|ag|pte)(?:\s|$)/i.test(rest)) continue;
    if (rest.split(/\s+/).length > 6) continue;
    if (k.length > bestLen) { best = v; bestLen = k.length; }
  }
  return best;
}

function isGroupLabel(name: string): boolean {
  return /^(?:others?|fellow\s+subsidiaries|subsidiaries|associates|joint\s+ventures?|key\s+managerial\s+personnel|independent\s+directors|relatives?|employees?|promoters?|group\s+companies|other\s+related\s+entities)$/i.test(cleanLine(name));
}

function parseTransactions(
  lines: string[],
  start: number,
  end: number,
  state: RosterState,
  unit: string | null,
  _recovery: { rosterEnd: number },
): { parties: RptParty[]; groups: RptGroup[] } {
  const drafts: DraftRow[] = [];
  let txnKind = '';
  let txnSide: RptTxnSide = 'other';
  let current: DraftRow | null = null;
  let inTable = false;

  const flush = () => {
    if (current && current.txnKind && !isGroupLabel(current.name)) drafts.push(current);
    current = null;
  };

  for (let i = start; i < end; i++) {
    const line = cleanLine(lines[i]);
    if (!line || PAGE_NOISE.test(line)) continue;
    if (/^(?:ANNEXURE|Notes?\s+to|Ind\s+AS|NOTE\s*[:\-]|Figure|\(₹|\(`|\(I\s+in|\(in\s+(?:crore|million))/i.test(line)) continue;
    if (/^\s*[`₹]?\s*in\s+(?:crore|million|lakh|billion)/i.test(line)) continue;

    const rowAmt = parseRowAmounts(line);
    if (rowAmt) {
      inTable = true;
      const { name: rawName, relation: rawRel } = relationFromLeft(rowAmt.left);
      if (/^total\b/i.test(rawName)) { flush(); continue; }
      // In aggregate tables a transaction heading sits on the same line as its
      // total ("Purchase of goods | 9,567.6 | 8,758.4"). It is a heading, not a party.
      const sameLineHeading = looksLikeTransactionHeading(rawName, false);
      if (sameLineHeading && !isGroupLabel(rawName)) {
        flush();
        txnKind = sameLineHeading;
        txnSide = classifyTxn(sameLineHeading);
        // If this row also carries the group label in the relationship column,
        // keep that group row below.
        if (!rawRel || !isGroupLabel(rawRel)) continue;
      }
      if (!txnKind) continue;
      if (isGroupLabel(rawName)) {
        flush();
        const txn: RptTxn = {
          kind: txnKind,
          side: txnSide,
          amount: convertToCrore(rowAmt.amounts[0], unit),
          priorAmount: convertToCrore(rowAmt.amounts[1], unit),
        };
        const gkey = normalizePersonName(rawName);
        // groups are collected after this loop separately in caller state; skip duplicates here
        void gkey; void txn;
        continue;
      }
      // Material table rows often carry only a name in "Particulars | 2025-26 | 2024-25".
      // Name validation happens after continuation lines are folded in, because
      // long party names commonly break before "Ltd." / "Private Limited".
      const name = cleanEntityName(rawName) ?? (rawName.length <= 90 ? rawName : null);
      if (!name) { flush(); continue; }
      flush();
      current = {
        name,
        relation: rawRel,
        txnKind,
        side: txnSide,
        amount: convertToCrore(rowAmt.amounts[0], unit),
        priorAmount: convertToCrore(rowAmt.amounts[1], unit),
        raw: line,
      };
      continue;
    }

    // Not a row with amounts. Could be a transaction heading, a continuation, or noise.
    const maybeHeading = looksLikeTransactionHeading(line, false);
    if (maybeHeading) {
      // If we are in a two-column material table, the right column's headings also matter;
      // headings with legal suffixes were rejected above, so this is safe.
      flush();
      txnKind = maybeHeading;
      txnSide = classifyTxn(maybeHeading);
      inTable = true;
      continue;
    }

    // Continuation line of the previous wrapped party/relationship row.
    if (inTable && current && line.length <= 100) {
      if (TXN_SKIP.test(line) || /^\*|^#|^@|^\^/.test(line)) continue;
      if (NEXT_NOTE.test(line)) break;
      if (rowAmt === null && /^[A-Za-z0-9&.,'()\- ]+$/.test(line)) {
        const cells = splitCells(line);
        if (cells.length >= 2 && cells[0].length <= 35 && cells[1].length <= 80) {
          // "Ltd. | party" -> first cell finishes the name, second the relationship.
          if (cells[0].length <= 22 && /(?:ltd|limited|private|pvt|gmbh|inc|corp|llc|ag|b\.v\.|s\.a\.|ltda|plc|company)\.?$/i.test(cells[0])) {
            current.name = `${current.name} ${cells[0]}`.replace(/\s+/g, ' ').trim();
            current.relation = `${current.relation} ${cells.slice(1).join(' ')}`.trim();
          } else if (/^(?:related\s+party|party|subsidiary|associate|joint|fellow|holding|company|llp|limited|ltd)/i.test(cells[0])) {
            current.relation = `${current.relation} ${cells.join(' ')}`.trim();
          } else if (hasLegalEnding(cells[cells.length - 1])) {
            // e.g. "Bosch Global Software Technologies | Private Limited" (name wrapped)
            current.name = `${current.name} ${cells[0]}`.replace(/\s+/g, ' ').trim();
            current.relation = `${current.relation} ${cells.slice(1).join(' ')}`.trim();
          } else {
            current.relation = `${current.relation} ${cells.join(' ')}`.trim();
          }
        } else {
          const one = cells[0] ?? line;
          if (/^(?:related\s+party|party|fellow\s+subsidiar|subsidia|associate|joint|holding|material\s+related)/i.test(one)) {
            current.relation = `${current.relation} ${one}`.trim();
          } else if (hasLegalEnding(one) || /^(?:ltd\.?|limited|private\s+limited|pvt\.?\s*ltd\.?|gmbh|inc\.?|corp\.?|llc|plc|ag|b\.v\.?|s\.a\.?|ltda\.?|company|\(up\s+to|\(w\.e\.f)/i.test(one)) {
            if (!hasLegalEnding(current.name)) current.name = `${current.name} ${one}`.replace(/\s+/g, ' ').trim();
            else current.relation = `${current.relation} ${one}`.trim();
          } else if (one.split(/\s+/).length <= 7 && /^[A-Z]/.test(one) && !/^(?:total|figures|note|the\s+company|these\s+)/i.test(one)) {
            // Could be a wrapped name continuation ("Private Limited") or relationship continuation.
            if (!hasLegalEnding(current.name) && current.name.split(/\s+/).length < 8) {
              current.name = `${current.name} ${one}`.replace(/\s+/g, ' ').trim();
            } else {
              current.relation = `${current.relation} ${one}`.trim();
            }
          }
        }
      }
      continue;
    }
  }
  flush();

  // Merge drafts by (party, transaction kind) and attach roster relation.
  const grouped = new Map<string, RptParty>();
  for (const d of drafts) {
    const roster = resolveRosterName(state, d.name);
    const name = roster?.name ?? d.name.replace(/\s+/g, ' ').trim();
    const person = /^(?:mr|mrs|ms|dr|shri|smt)\.?\s+/i.test(name);
    if (!roster && !person && !hasLegalEnding(name)
      && !/\b(?:limited|ltd|llp|gmbh|inc|llc|corp|corporation|plc|b\.v|s\.a|pte|pvt)\b/i.test(name)) continue;
    // Labels such as "Profit Before Tax" or "Directors' sitting fees" are table
    // line items, not counterparties.
    if (/^(?:profit|loss|revenue|expense|total|short[- ]term|post[- ]employment|directors'|commission\s+to|key\s+managerial|remuneration|sitting\s+fees?|dividend\s+and\s+transfer|of\s+which|figures?|balance|other\s+income|other\s+expense|earnings|basic|diluted|tax\s+expense|finance\s+cost|employee\s+benefit)/i.test(name)) continue;
    const key = normalizePersonName(name);
    if (!key || key.length < 3) continue;
    let p = grouped.get(key);
    if (!p) {
      const relation = roster?.relation || d.relation || 'Related party';
      p = {
        name,
        relation,
        category: roster?.category ?? CATEGORY_FROM_RELATION(relation),
        transactions: [],
        amount: null,
        priorAmount: null,
      };
      grouped.set(key, p);
    } else if (p.relation === 'Related party' && d.relation) {
      p.relation = d.relation;
      p.category = CATEGORY_FROM_RELATION(d.relation);
    }
    const dup = p.transactions.find((t) => t.kind === d.txnKind && t.side === d.side && t.amount === d.amount && t.priorAmount === d.priorAmount);
    if (!dup) p.transactions.push({ kind: d.txnKind, side: d.side, amount: d.amount, priorAmount: d.priorAmount });
  }
  const parties = [...grouped.values()];
  for (const p of parties) {
    const amts = p.transactions.map((t) => Math.abs(t.amount ?? 0)).filter((n) => n > 0);
    const priors = p.transactions.map((t) => Math.abs(t.priorAmount ?? 0)).filter((n) => n > 0);
    p.amount = amts.length ? Math.max(...amts) : null;
    p.priorAmount = priors.length ? Math.max(...priors) : null;
  }
  return { parties, groups: [] };
}

function parseGroupRows(
  lines: string[],
  start: number,
  end: number,
  unit: string | null,
): RptGroup[] {
  const out: RptGroup[] = [];
  let txnKind = '';
  for (let i = start; i < end; i++) {
    const line = cleanLine(lines[i]);
    if (!line || PAGE_NOISE.test(line)) continue;
    const rowAmt = parseRowAmounts(line);
    if (rowAmt) {
      const { name, relation } = relationFromLeft(rowAmt.left);
      if (isGroupLabel(name)) {
        if (!txnKind) continue;
        const amount = convertToCrore(rowAmt.amounts[0], unit);
        const priorAmount = convertToCrore(rowAmt.amounts[1], unit);
        out.push({
          label: name,
          relation: relation || name,
          transactions: [{ kind: txnKind, side: classifyTxn(txnKind), amount, priorAmount }],
          amount,
          priorAmount,
        });
        continue;
      }
      const sameLineHeading = looksLikeTransactionHeading(name, false);
      if (sameLineHeading) {
        txnKind = sameLineHeading;
        continue;
      }
      continue;
    }
    const heading = looksLikeTransactionHeading(line, false);
    if (heading) txnKind = heading;
  }
  // Merge same label.
  const merged = new Map<string, RptGroup>();
  for (const g of out) {
    const key = normalizePersonName(g.label);
    const cur = merged.get(key);
    if (!cur) merged.set(key, g);
    else {
      for (const t of g.transactions) {
        if (!cur.transactions.some((x) => x.kind === t.kind && x.amount === t.amount)) cur.transactions.push(t);
      }
      cur.amount = Math.max(cur.amount ?? 0, g.amount ?? 0) || null;
    }
  }
  return [...merged.values()];
}

/**
 * AS-18 / bank-format related-party notes disclose named transactions in
 * bullets instead of a table:
 *   "• Interest paid: HDFC Life Insurance Company Limited ₹347.12 crore
 *    (previous year: ₹382.33 crore); HDFC ERGO ..."
 * Parse those sentences against the roster and attach them as transactions.
 */
function parseNarrativeTransactions(
  lines: string[],
  start: number,
  end: number,
  state: RosterState,
  unit: string | null,
): RptParty[] {
  const entries = [...state.map.values()].sort((a, b) => b.name.length - a.name.length);
  if (!entries.length) return [];
  const reCache = new Map<string, RegExp>();
  const nameRe = (n: string): RegExp => {
    let re = reCache.get(n);
    if (!re) {
      const escaped = n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s+');
      re = new RegExp(escaped, 'i');
      reCache.set(n, re);
    }
    return re;
  };
  // Join wrapped bullet continuations first: a name or amount can split over
  // 2-3 layout lines.
  const bullets: string[] = [];
  let cur = '';
  for (let i = start; i < end; i++) {
    const l = cleanLine(lines[i]);
    if (!l) continue;
    if (PAGE_NOISE.test(l)) continue;
    if (/^[•●▪\-–—]/.test(l)) {
      if (cur) bullets.push(cur);
      cur = l;
    } else if (cur) {
      if (/^(?:The\s+Bank|The\s+Group|SCHEDULES|Items\s*\/|Statutory\s+Reports|Integrated\s+Annual|\d{1,4}\s*\||\d{3,4}\s*$)/i.test(l)) {
        bullets.push(cur);
        cur = '';
      } else if (l.includes(' | ') && l.split('|').length > 3) {
        // A numeric table row starts after the bullet list / section heading.
        if (/(?:crore|million|lakh|billion)/i.test(cur)) { bullets.push(cur); cur = ''; }
      } else {
        cur += ` ${l}`;
      }
    }
  }
  if (cur) bullets.push(cur);
  const parties = new Map<string, RptParty>();
  for (const rawLine of bullets) {
    if (!/(?:crore|million|lakh|billion)/i.test(rawLine)) continue;
    let text = rawLine
      .replace(/^[•●▪\-–—]\s*/, '')
      .replace(/\s*\|\s*/g, ' ')
      .replace(/`/g, '₹')
      .replace(/\bc\s*r\s*o\s*r\s*e\b/gi, 'crore')
      .replace(/\bm\s*i\s*l\s*l\s*i\s*o\s*n\s*s?\b/gi, 'million')
      .replace(/\bl\s*a\s*k\s*h\s*s?\b/gi, 'lakh');
    // Re-join digit runs split by PDF kerning ("8 7. 9 0" -> "87.90").
    for (let k = 0; k < 6; k++) {
      text = text.replace(/(\d)\s+(?=[\d.])/g, '$1').replace(/(\.)\s+(?=\d)/g, '$1');
    }
    text = text.replace(/\s+/g, ' ').trim();
    let lineKind = '';
    for (const chunk of text.split(/\s*;\s*/)) {
      let work = chunk.trim();
      if (!work) continue;
      const cm = work.match(/^([A-Za-z][A-Za-z /&()-]{3,65}):\s*(.+)$/);
      if (cm) {
        const prefix = cm[1].trim();
        if (TXN_KEYWORD.test(prefix)) {
          lineKind = prefix;
          work = cm[2].trim();
        }
      }
      if (!lineKind) continue;
      const matched: { index: number; entry: RptRosterEntry }[] = [];
      for (const entry of entries) {
        const m = nameRe(entry.name).exec(work);
        if (m && m.index != null) matched.push({ index: m.index, entry });
      }
      if (!matched.length) continue;
      matched.sort((a, b) => a.index - b.index);
      const side = classifyTxn(lineKind);
      for (let j = 0; j < matched.length; j++) {
        const hit = matched[j];
        const segEnd = j + 1 < matched.length ? matched[j + 1].index : work.length;
        const seg = work.slice(hit.index + hit.entry.name.length, segEnd);
        const am = seg.match(/(?:₹|Rs\.?|INR)?\s*(\d[\d,]*(?:\.\d+)?)\s*(crore|million|lakh|billion)\b/i);
        if (!am) continue;
        let amount = Number(am[1].replace(/,/g, ''));
        if (!Number.isFinite(amount) || amount <= 0) continue;
        amount = convertToCrore(amount, `₹ ${am[2].toLowerCase()}`) ?? amount;
        let priorAmount: number | null = null;
        const pm = seg.match(/previous\s+year[^)]*?(\d[\d,]*(?:\.\d+)?)\s*(crore|million|lakh|billion)?/i);
        if (pm) {
          const pv = Number(pm[1].replace(/,/g, ''));
          if (Number.isFinite(pv) && pv > 0) priorAmount = convertToCrore(pv, `₹ ${(pm[2] ?? am[2]).toLowerCase()}`) ?? pv;
        }
        const key = normalizePersonName(hit.entry.name);
        let p = parties.get(key);
        if (!p) {
          p = {
            name: hit.entry.name,
            relation: hit.entry.relation,
            category: hit.entry.category,
            transactions: [],
            amount: null,
            priorAmount: null,
          };
          parties.set(key, p);
        }
        if (!p.transactions.some((t) => t.kind === lineKind && t.side === side && t.amount === amount)) {
          p.transactions.push({ kind: lineKind, side, amount, priorAmount });
          p.amount = Math.max(p.amount ?? 0, amount) || null;
          if (priorAmount != null) p.priorAmount = Math.max(p.priorAmount ?? 0, priorAmount) || null;
        }
      }
    }
  }
  void unit;
  return [...parties.values()];
}

// ---------------------------------------------------------------------------
// Public RPT extractor
// ---------------------------------------------------------------------------

export function extractRpt(layoutText: string, source: string): RptExtraction {
  void source;
  const lines = layoutText.split(/\r?\n/).map((l) => cleanLine(l)).filter(Boolean);
  if (!lines.length) return { found: false, unit: null, parties: [], groups: [], roster: [] };
  const blocks = extractRptBlocks(lines);
  if (!blocks.length) return { found: false, unit: null, parties: [], groups: [], roster: [] };

  const rosterState = emptyRoster();
  const allParties = new Map<string, RptParty>();
  const allGroups = new Map<string, RptGroup>();
  let unit: string | null = null;

  for (const block of blocks) {
    const blockUnit = detectUnit(block);
    if (!unit && blockUnit) unit = blockUnit;
    // Find section boundaries inside this block.
    let listStart = -1;
    let txStart = -1;
    for (let i = 0; i < block.length; i++) {
      const l = block[i];
      if (listStart < 0 && ROSTER_START.test(l) && !/transaction/i.test(l)) listStart = i + 1;
      if (txStart < 0 && TXN_START.test(l) && (i > 0 || !ROSTER_START.test(l))) txStart = i + 1;
    }
    if (txStart < 0) {
      // LUPIN-style: headings "A) Relationships -" then "B) Transactions with the related parties:"
      const bIdx = block.findIndex((l) => /^[B-D][.)]\s*(?:transactions?|balances?)/i.test(l));
      if (bIdx >= 0) txStart = bIdx + 1;
      if (listStart < 0) {
        const aIdx = block.findIndex((l) => /^[A-D][.)]\s*(?:relationships?|names?\s+of\s+related)/i.test(l));
        if (aIdx >= 0) listStart = aIdx + 1;
      }
    }
    // AS-18 bank/NBFC format: "The significant transactions between the Bank
    // and related parties..." followed by prose bullets and relationship tables.
    if (txStart < 0) {
      const asIdx = block.findIndex((l) => /(?:significant\s+transactions\s+between|related\s+party\s+balances\s+and\s+transactions|Items\s*\/\s*Related\s+party)/i.test(l));
      if (asIdx >= 0) txStart = asIdx;
    }
    // If no explicit list marker, look for the first relationship-category line.
    if (listStart < 0) {
      const idx = block.findIndex((l) => /^(?:[a-z][.)]?\s*)?(?:subsidiaries|associates|joint\s+ventures?|key\s+managerial|relationships?|names?\s+of\s+related)/i.test(l) && l.length <= 100);
      if (idx >= 0) listStart = idx;
    }
    const rosterEnd = txStart > (listStart >= 0 ? listStart : 0) ? txStart - 1 : block.length;
    if (listStart >= 0) parseRoster(block, listStart, rosterEnd, rosterState, source);

    // Parse transactions from txStart (and any material-transaction section anywhere in block).
    if (txStart >= 0 && txStart < block.length) {
      // Stop before balance-outstanding / KMP / other-entity tables, which use a
      // different column layout than the main party-wise transaction table.
      let txEnd = block.length;
      for (let i = txStart; i < block.length; i++) {
        const l = block[i];
        if (/^(?:(?:\(?[ivx]+\)|[A-E]|\d{1,2})[.)]?\s*\|?\s*)?(?:balances?\s+(?:outstanding|as\s+at|due\s+(?:from|to))|outstanding\s+balances?)\b/i.test(l)) {
          txEnd = i;
          break;
        }
        if (/^[C-E][.)]\s*\|?\s*(?:particulars\s+of\s+transactions\s+with\s+KMP|transactions\s+with\s+other\s+entities|balances?\b)/i.test(l)) {
          txEnd = i;
          break;
        }
        if (/^(?:FORM\s+AOC|Name\s+of\s+the\s+Subsidiary\s+Company|Statement\s+containing\s+salient|Independent\s+Auditor)/i.test(l)) {
          txEnd = i;
          break;
        }
      }
      const parsed = parseTransactions(block, txStart, txEnd, rosterState, blockUnit ?? unit, { rosterEnd: 0 });
      for (const p of parsed.parties) {
        const key = normalizePersonName(p.name);
        const cur = allParties.get(key);
        if (!cur) allParties.set(key, p);
        else {
          for (const t of p.transactions) {
            if (!cur.transactions.some((x) => x.kind === t.kind && x.side === t.side && x.amount === t.amount)) cur.transactions.push(t);
          }
          cur.amount = Math.max(cur.amount ?? 0, p.amount ?? 0) || null;
          cur.priorAmount = Math.max(cur.priorAmount ?? 0, p.priorAmount ?? 0) || null;
        }
      }
      for (const g of parseGroupRows(block, txStart, txEnd, blockUnit ?? unit)) {
        const key = normalizePersonName(g.label);
        const cur = allGroups.get(key);
        if (!cur) allGroups.set(key, { ...g, transactions: [...g.transactions] });
        else for (const t of g.transactions) {
          if (!cur.transactions.some((x) => x.kind === t.kind && x.amount === t.amount)) cur.transactions.push(t);
        }
      }
      for (const p of parseNarrativeTransactions(block, txStart, txEnd, rosterState, blockUnit ?? unit)) {
        const key = normalizePersonName(p.name);
        const cur = allParties.get(key);
        if (!cur) allParties.set(key, p);
        else {
          for (const t of p.transactions) {
            if (!cur.transactions.some((x) => x.kind === t.kind && x.side === t.side && x.amount === t.amount)) cur.transactions.push(t);
          }
          cur.amount = Math.max(cur.amount ?? 0, p.amount ?? 0) || null;
          cur.priorAmount = Math.max(cur.priorAmount ?? 0, p.priorAmount ?? 0) || null;
        }
      }
    }
    // Material RPT sections can sit later in the block after balance tables; scan the
    // entire block for a second transaction section if not captured above.
    const materialIdx = block.findIndex((l) => /major\s+related\s+party\s+transactions?|material\s+related\s+party\s+transaction/i.test(l));
    if (materialIdx >= 0 && (txStart < 0 || materialIdx > txStart + 80)) {
      const parsed = parseTransactions(block, materialIdx + 1, block.length, rosterState, blockUnit ?? unit, { rosterEnd: 0 });
      for (const p of parsed.parties) {
        const key = normalizePersonName(p.name);
        const cur = allParties.get(key);
        if (!cur) allParties.set(key, p);
        else {
          for (const t of p.transactions) {
            if (!cur.transactions.some((x) => x.kind === t.kind && x.side === t.side && x.amount === t.amount)) cur.transactions.push(t);
          }
          cur.amount = Math.max(cur.amount ?? 0, p.amount ?? 0) || null;
        }
      }
    }
  }

  return {
    found: rosterState.list.length > 0 || allParties.size > 0 || allGroups.size > 0,
    unit,
    parties: [...allParties.values()].sort((a, b) => (b.amount ?? 0) - (a.amount ?? 0)),
    groups: [...allGroups.values()],
    roster: rosterState.list,
  };
}

// ---------------------------------------------------------------------------
// Supply-chain signal mining
// ---------------------------------------------------------------------------

interface ThemeRule {
  id: string;
  theme: string;
  baseKind: SignalKind;
  re: RegExp;
  weight: number;
  /** Some themes are specific enough that a supply-chain cue is optional. */
  standalone?: boolean;
}

const THEME_RULES: ThemeRule[] = [
  {
    id: 'supplier_concentration',
    theme: 'Supplier concentration',
    baseKind: 'risk',
    weight: 6,
    re: /\b(single[- ]source\s+(?:supplier|vendor|sourcing|supply|raw\s+material|component|input)|sole[- ]supplier|single\s+(?:supplier|vendor)|supplier\s+concentration|sourcing\s+concentration|limited\s+number\s+of\s+(?:suppliers?|vendors?)|dependen\w*\s+on\s+(?:a\s+|one\s+|few\s+|certain\s+)?(?:suppliers?|vendors?|key\s+raw|critical\s+raw|imports?)|(?:key|critical)\s+raw\s+materials?\s+(?:are\s+)?(?:imported|scarce|constrained|single|depend|shortage|availability)|raw\s+material\s+(?:security|availability|dependen)|import\s+dependen\w*|vendor\s+concentration)\b/i,
  },
  {
    id: 'customer_concentration',
    theme: 'Customer concentration',
    baseKind: 'risk',
    weight: 5,
    re: /\b(customer\s+concentration|top\s+(?:five|5|ten|10)\s+customers?|largest\s+customer|single\s+customer|few\s+customers?|major\s+customers?\s+(?:account|contribute|represent)|no\s+single\s+customer|dependen\w*\s+on\s+(?:a\s+|one\s+|few\s+)?customers?|customer\s+base\s+(?:is\s+)?(?:concentrat|diversif)|offtake\s+concentration)\b/i,
  },
  {
    id: 'raw_materials',
    theme: 'Raw material & input costs',
    baseKind: 'challenge',
    weight: 3,
    re: /\b(raw\s+materials?|input\s+costs?|commodity\s+(?:price|cost|volatil)|rm\s+cost|crude|steel|aluminium|aluminum|copper|zinc|rubber|polymer|resin|\bapi\b|active\s+pharmaceutical|packaging\s+material|power\s+(?:cost|tariff)|fuel\s+cost|pulp|cement|coal)\b/i,
  },
  {
    id: 'trade',
    theme: 'Tariffs & trade policy',
    baseKind: 'risk',
    weight: 5,
    re: /\b(tariffs?|customs\s+duty|import\s+duty|export\s+duty|anti[- ]dumping|trade\s+barrier|trade\s+polic(?:y|ies)|export\s+control|(?:international|trade|economic)\s+sanctions?|rules\s+of\s+origin|trade\s+restriction|reciprocal\s+tariff|duty\s+hike)\b/i,
  },
  {
    id: 'vendor_outsourcing',
    theme: 'Vendor & outsourcing risk',
    baseKind: 'risk',
    weight: 5,
    re: /\b(?:outsourcing|third[- ]party\s+(?:vendor|service\s+provider|risk|dependenc\w*)|vendor\s+(?:risk|concentration|due\s+diligence)|managed\s+service\s+provider|cloud\s+(?:vendor|provider)|service\s+provider\s+risk|supplier\s+audits?)\b/i,
  },
  {
    id: 'geopolitics',
    theme: 'Geopolitical disruption',
    baseKind: 'risk',
    weight: 5,
    re: /\b(geopolitic\w*|red\s+sea|strait\s+of\s+hormuz|suez|canal|war\b|armed\s+conflict|middle\s+east|ukraine|russia|israel|iran|shipping\s+lane|maritime|blockade|port\s+closure)\b/i,
  },
  {
    id: 'logistics',
    theme: 'Freight & logistics',
    baseKind: 'challenge',
    weight: 4,
    re: /\b(freight|logistic\w*|shipping|container|port\s+congestion|warehous\w*|transport(?:ation)?\s+cost|lead\s+time|delivery\s+delay|supply[- ]chain\s+disruption|supply\s+disruption|route\s+disruption|air\s+freight|sea\s+freight)\b/i,
  },
  {
    id: 'fx_import',
    theme: 'Currency & import exposure',
    baseKind: 'challenge',
    weight: 2,
    re: /\b(forex|foreign\s+exchange|currency\s+(?:volatil|risk|fluctuat|movement)|exchange\s+rate|rupee|usd[- /]inr|rupee\s+depreciat|import(?:ed)?\s+(?:cost|raw|component|content)|currency\s+hedg)\b/i,
  },
  {
    id: 'capacity',
    theme: 'Capacity & supply availability',
    baseKind: 'challenge',
    weight: 3,
    re: /\b(capacity\s+(?:expansion|addition|constraint|utilization|utilisation|creation)|debottleneck\w*|backward\s+integration|forward\s+integration|new\s+(?:plant|facility|line)|commissioning|supply\s+constraint|shortage|availability\s+of\s+(?:raw\s+materials?|components?|inputs?|semiconductors?|chips?|supplies|goods)|ramp[- ]up|capacity\s+shortfall)\b/i,
  },
  {
    id: 'inventory',
    theme: 'Inventory & working capital',
    baseKind: 'challenge',
    weight: 2,
    re: /\b(inventory|working\s+capital|channel\s+(?:stock|inventory)|stock\s+level|days\s+of\s+inventory|receivable\s+cycle|payable\s+cycle|cash\s+conversion|stock\s+build|destocking|restocking)\b/i,
  },
  {
    id: 'quality',
    theme: 'Quality & compliance',
    baseKind: 'risk',
    weight: 4,
    re: /\b(product\s+recall|voluntary\s+recall|recall\s+of\s+(?:products?|batches?|lots?)|fda\s+(?:inspection|warning|import\s+alert|approval|observation|action)|cgmp|good\s+manufacturing\s+practic|regulatory\s+(?:approval|inspection|action)|supplier\s+audits?|business\s+continuity|product\s+withdrawal|contamination|quality\s+(?:issue|failure|risk)|compliance\s+risk)\b/i,
  },
  {
    id: 'order_demand',
    theme: 'Order book & demand',
    baseKind: 'challenge',
    weight: 2,
    re: /\b(order\s+book|order\s+inflow|order\s+intake|new\s+orders?|bid\s+pipeline|(?:customer|long[- ]term|committed|contracted)\s+offtake|capacity\s+booking|order\s+execution|order\s+conversion|order\s+backlog|book[- ]to[- ]bill)\b/i,
  },
  {
    id: 'localisation',
    theme: 'Localisation & partnerships',
    baseKind: 'opportunity',
    weight: 3,
    re: /\b(locali[sz]ation|make\s+in\s+india|\bpli\b|production[- ]linked\s+incentive|joint\s+venture|strategic\s+(?:partnership|alliance)|long[- ]term\s+(?:agreement|contract)|vendor\s+development|alternate\s+sourcing|dual\s+sourcing|supplier\s+development|backward\s+integration|indigeni[sz]ation|supply[- ]chain\s+diversification)\b/i,
  },
  {
    id: 'efficiency',
    theme: 'Procurement & efficiency',
    baseKind: 'opportunity',
    weight: 2,
    re: /\b(cost\s+(?:optimis|reduction|efficienc|saving)|procurement\s+(?:efficienc|saving|cost)|supply[- ]chain\s+(?:efficienc|optimis|resilien|transformation|digital)|s&op|inventory\s+(?:efficienc|optimis)|value\s+engineering|indigeni[sz]ation)\b/i,
  },
  {
    id: 'mitigation',
    theme: 'Supply-chain mitigation',
    baseKind: 'mitigation',
    weight: 3,
    re: /\b(mitigat\w*|diversif\w*\s+(?:supplier|sourcing|geograph|vendor|raw\s+material)|de[- ]risk\w*|resilien\w*|alternate\s+supplier|second\s+source|hedg\w*|buffer\s+stock|safety\s+stock|multi[- ]sourc\w*)\b/i,
  },
];

const SUPPLY_CUE =
  /\b(supplier|vendor|customer|client|procurement|sourcing|sourced|supply|raw\s+material|input\s+cost|component|inventory|logistics|freight|shipping|port|warehouse|order\s+book|offtake|capacity|plant|production|manufactur|import|export|commodity|material|packaging|distribution|channel|supply\s+chain|inbound|outbound|lead\s+time|delivery)\b/i;

const BOILERPLATE =
  /\b(?:forward[- ]looking\s+statements?|safe\s+harbou?r|does\s+not\s+create|rating\s+committee|analytical\s+approach|methodology|criteria|disclaimer|confidential|all\s+rights\s+reserved|registered\s+office|corporate\s+identity\s+number|cin\s*:|this\s+presentation|investor\s+presentation\s+is|no\s+offer\s+or\s+solicitation|thank\s+you|good\s+morning|good\s+afternoon|question[- ]and[- ]answer|ladies\s+and\s+gentlemen|members\s+may\s+recall|accorded\s+their\s+approval|explanatory\s+statement|annual\s+general\s+meeting|audit\s+committee|board\s+of\s+directors|sitting\s+fees|remuneration\s+(?:paid|payable)|related\s+party\s+transactions?|secretarial\s+audit|stock\s+exchanges?|sebi\s*\(|listing\s+regulations?|this\s+is\s+to\s+inform|we\s+hereby|posted\s+on\s+(?:the|our)\s+website|compliance\s+with\s+(?:the\s+)?(?:companies\s+act|listing)|our\s+commitment\s+to\s+supply\s+chain|code\s+of\s+conduct|business\s+responsibility\s+and\s+sustainability|corporate\s+governance|business\s+ethics|access\s+to\s+and\s+affordability|global\s+procurement\s+organization|senior\s+leadership\s+driving|oversight\s+of\s+sustainable\s+procurement|remains\s+committed|sustainable\s+operations|asset\s+protection|customs\s+duty\s+liability|export\s+incentive\s+scheme|integrated\s+report|sustainability\s+report|business\s+responsibility\s+report|market\s+risk\s+comprises|foreign\s+currency\s+risk|main\s+objectives\s+are\s+as\s+follows|maintain\s+(?:aaa|investment\s+grade)|other\s+price\s+risk|interest\s+rate\s+risk|covered,\s*inter\s+alia|earnings\s+before\s+interest|ebid\b|i\s+mean|i\s+would\s+not\s+like\s+to\s+disclose|give\s+us\s+a\s+quarter|update\s+you\s+more|thank\s+you\s+very\s+much|\bsir\b|\bma'?am\b|analyst|moderator|operator|very,\s*very|very\s+full|very\s+comfortable|order\s+book\s+situation)\b/i;

const SPEAKER_PREFIX = /^[A-Z][a-z]+(?:\s+[A-Z][a-z]+){0,2}\s*:\s*/;

/** Strip layout pipes, page headers, footers and table rows before prose mining. */
function proseFromLayout(text: string): string {
  const out: string[] = [];
  const rawLines = text.split(/\r?\n/).map(cleanLine).filter(Boolean);
  const verbish = /\b(?:is|are|was|were|has|have|had|will|would|can|could|should|may|might|remain|remains|continue|continues|expect|expects|face|faces|saw|see|seen|increase|decrease|impact|affect|mitigat\w*|depend\w*|rel(?:y|ies|ied)|drive|support|help|lead|pose|present|require|requires|create|provide|offer|plan|plans|focus|focused|built|commissioned|expanded|entered|signed|secured|reported|grew|rose|fell|stood|include|includes|supports?|operates?|manufactures?)\b/i;
  for (let i = 0; i < rawLines.length; i++) {
    const line = rawLines[i];
    if (!line) continue;
    if (PAGE_NOISE.test(line)) continue;
    if (line.includes(' | ')) continue; // table row or side-by-side column row
    if (/^(?:ANNUAL REPORT|Notes?\s+to\s+the|COMPANY OVERVIEW|BUSINESS OVERVIEW|STATUTORY REPORTS|FINANCIAL STATEMENTS|Integrated Annual Report)/i.test(line)) continue;
    if (/^\d{1,4}$/.test(line)) continue;
    if (line.length < 3) continue;
    // Uppercase section headings are not prose sentences.
    if (line === line.toUpperCase() && /[A-Z]{3}/.test(line) && line.split(/\s+/).length <= 8) continue;
    // A short title-case line with no verb, no sentence punctuation and no
    // comma, followed by a capitalised line, is a section heading ("Mitigating
    // measures:", "Supply Chain Volatility and Input Cost Inflation").
    const words = line.split(/\s+/);
    if (words.length <= 10 && !/[.!?;]$/.test(line) && !verbish.test(line) && !line.includes(',')
      && /^[A-Z]/.test(line) && !/^(?:Mr|Mrs|Ms|Dr|Shri|Smt)\.?/i.test(line)) {
      const next = rawLines.slice(i + 1).find((l) => l && !PAGE_NOISE.test(l));
      if (next && /^[A-Z0-9“"(]/.test(next)) continue;
    }
    const digits = (line.match(/[\d().,%]/g) ?? []).length;
    if (digits / Math.max(1, line.length) > 0.55) continue;
    out.push(line.replace(/^[•●▪\-–—]\s*/, ''));
  }
  return out.join(' ');
}

const MACRO_ONLY =
  /\b(?:global\s+growth|world\s+economy|global\s+economy|gdp\s+growth|monetary\s+policy|central\s+bank|federal\s+reserve|rbi\b|inflation\s+(?:remained|moderated|eased)|geopolitical\s+(?:tensions?|uncertainty)|supply[- ]chain\s+disruptions?\s+(?:and|or)\s+(?:geopolitical|trade))\b/i;

const OPP_MARKERS =
  /\b(?:opportunit\w*|expand(?:ing|ed|s)?\s+(?:into|to|our|capacity|presence)|new\s+(?:customer|market|geograph|product|order|contract)|order\s+(?:win|book|inflow)|strong\s+(?:demand|order)|locali[sz]\w*|backward\s+integration|strategic\s+(?:partnership|alliance)|joint\s+venture|\bpli\b|production[- ]linked|cost\s+(?:saving|optimis|efficienc)|efficienc\w*|capacity\s+(?:addition|expansion)|debottleneck\w*|diversif\w*|alternate\s+sourcing|dual\s+sourcing|indigeni[sz]\w*|resilien\w*|market\s+share\s+gain|premiumi[sz]ation)\b/i;

const RISK_MARKERS =
  /\b(?:risk|uncertain\w*|disrupt\w*|shortage|constraint|tariff|geopolitic\w*|sanction\w*|single[- ]source|sole[- ]supplier|concentrat\w*|depend\w*|vulnerab\w*|expos\w*|inflation\w*|volatil\w*|pressure|headwind|challeng\w*|delay\w*|recall\w*|fda\b|cgmp|slowdown|declin\w*|adverse|may\s+impact|could\s+impact|affect\w*|sensitive|tight\w*|stressed|stress)\b/i;

const MITIGATION_MARKERS =
  /\b(?:mitigat\w*|diversif\w*\s+(?:supplier|sourcing|geograph|vendor|raw\s+material)|de[- ]risk\w*|hedg\w*|alternate\s+(?:supplier|sourcing)|second\s+source|dual\s+sourcing|buffer\s+stock|safety\s+stock|multi[- ]sourc\w*|backward\s+integration|locali[sz]\w*|indigeni[sz]\w*)\b/i;

const CSR_OR_AWARD =
  /\b(?:corporate\s+social\s+responsibility|\bcsr\b|award|honou?red|inaugurat\w*|anniversary|milestone|litres?|water|wellness|community|volunteer\w*|plantation|trees?|solar\s+rooftop|renewable\s+energy|carbon\s+(?:footprint|emission)|emissions?|co2|co₂|metric\s+tons?|zero\s+waste|landfill|accidents?|sustainable\s+packaging|diversity|women|sports|culture|school|hospital|philanthrop\w*|lives|health[- ]aware|best\s+execution\s+plant|environment\s+and\s+society|ev[- ]based\s+transport|waste\s+reduc\w*|energy\s+saving|chiller|solar\s+system|led\s+lighting|rainwater)\b/i;

const TABLE_OR_ACCOUNTING =
  /\b(?:indicate\s+whether|material\s+issue\s+identified|rationale\s+for\s+identifying|approach\s+to\s+adapt|in\s+case\s+of\s+risk|going\s+concern|audit\s+evidence|internal\s+financial\s+control|basis\s+for\s+opinion|key\s+audit\s+matter|material\s+uncertainty|hedging\s+instrument|comprehensive\s+income|effective\s+portion|fair\s+value\s+hedge|cash\s+flow\s+hedge|primary\s+obligor|revenue\s+arrangement|performance\s+obligation|estimated\s+shelf\s+life|allowance\s+for|provision\s+for\s+slow|carrying\s+amount|deferred\s+tax|actuarial|gross\s+block|capital\s+work[- ]in[- ]progress|depreciation|amortisation|impairment|physically\s+verified|no\s+discrepanc|turnover\s*\(times\)|debtors\s+turnover|current\s+ratio|fixed\s+assets?\s*\))\b/i;

const ACCOUNTING_ALLOW =
  /\b(?:capacity|plant|commissioning|new\s+facility|debottleneck|expansion|order\s+book|supplier|customer|tariff|supply\s+chain|raw\s+material|sourcing)\b/i;

const POLICY_BOILER =
  /\b(?:policy|policies|code\s+of\s+conduct|guidelines?|commitment\s+to|our\s+principle|primary\s+kpi|compliance\s+rate|is\s+evaluated\s+and\s+managed|exposure\s+is\s+managed|disclosure\s+of\s+commodity\s+price\s+risk|market\s+risk\s+with\s+respect|hedging\s+activities|risk\s+management\s+framework)\b/i;

const LOW_SIGNAL_RE =
  /^(?:our\s+commitment|a\s+primary\s+kpi|collectively,|supported\s+by\s+empowered|building\s+on\s+the\s+milestone|as\s+the\s+plant\s+since|in\s+\d{4},\s+we\s+deepened|expenditure\s+related\s+to|during\s+the\s+current\s+financial\s+year,\s+we\s+expanded\s+our\s+captive|fixed\s+assets\)|gross\s+block|debtors\s+turnover|material\s+issue\s+identified)/i;

const GENERIC_STATEMENT_RE =
  /\b(?:we\s+continue\s+to\s+strengthen|our\s+expanding\s+product\s+basket|rising\s+demand\s+for\s+highly\s+potent|supported\s+by\s+empowered\s+teams)\b/i;

function splitSentences(text: string): string[] {
  const plain = text
    .replace(/\s*\|\s*/g, ' ')
    .replace(/\u00a0/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return plain
    .split(/(?<=[.!?;])\s+(?=[A-Z0-9("“])/g)
    .map((s) => s.trim())
    .filter((s) => s.length >= 35 && s.length <= 520);
}

function trimAtWord(s: string, max: number): string {
  const t = s.replace(/\s+/g, ' ').trim();
  if (t.length <= max) return t;
  const cut = t.slice(0, max);
  const sp = cut.lastIndexOf(' ');
  return `${(sp > max * 0.55 ? cut.slice(0, sp) : cut).trim()}…`;
}

function chooseTheme(sentence: string): ThemeRule | null {
  let best: ThemeRule | null = null;
  for (const rule of THEME_RULES) {
    if (!rule.re.test(sentence)) continue;
    if (!best || rule.weight > best.weight) best = rule;
  }
  if (!best) return null;
  // A theme needs a supply-chain cue unless it is intrinsically a supply-chain statement.
  if (!SUPPLY_CUE.test(sentence) && !/supplier|customer|sourcing|logistics|freight|tariff|supply|inventory|order\s+book|procurement/i.test(best.id)) {
    return null;
  }
  if (best.id === 'localisation') {
    // "Resilient value chains" / a general partnership mention is not enough;
    // require a concrete sourcing, manufacturing or customer action.
    if (!/\b(?:local\s+component\s+share|locali[sz]ation\s+rate|locali[sz]ation\s+of|locali[sz]e|local\s+sourcing|indigeni[sz]\w*|\bpli\b|production[- ]linked|backward\s+integration|alternate\s+sourcing|dual\s+sourcing|vendor\s+development|supplier\s+development|joint\s+venture\s+with|strategic\s+partnership|long[- ]term\s+(?:supply|offtake|purchase|sales)\s+agreement)\b/i.test(sentence)) {
      return null;
    }
    if (/\b(?:well\s+placed\s+to\s+contribute|clear\s+focus\s+on\s+locali[sz]ation)\b/i.test(sentence)) return null;
  }
  if (best.id === 'mitigation') {
    if (!/\b(?:sourcing\s+diversification|diversification\s+of\s+sourcing|diversif\w*\s+(?:supplier|vendor|raw\s+material|sourcing)|alternate\s+(?:supplier|sourcing)|second\s+source|dual\s+sourcing|multi[- ]sourc\w*|substitute\s+sources?|reduc\w*\s+import\s+dependen\w*|locali[sz]\w*|indigeni[sz]\w*|backward\s+integration|hedg\w*\s+(?:raw\s+material|commodity|input|forex)|safety\s+stock|buffer\s+stock|supplier\s+development|vendor\s+development)\b/i.test(sentence)) return null;
    if (!/\b(?:supplier|vendor|sourcing|raw\s+material|input|component|import|supply\s+chain|logistics|freight|inventory|capacity|plant|production)\b/i.test(sentence)) return null;
  }
  if (best.id === 'customer_concentration') {
    if (/\bcredit\s+risk\b|\bcredit\s+worthiness\b|\btrade\s+receivables?\b/i.test(sentence) && !/%/.test(sentence)) return null;
  }
  if (best.id === 'logistics') {
    if (!/\b(?:risk|cost|delay|disrupt|pressure|inflation|increase|shortage|constraint|impact|volatil|uncertain|challeng|freight\s+(?:cost|rate)|logistics\s+cost)\b/i.test(sentence)) return null;
    if (/\b(?:freight\s+movement|last[- ]mile\s+connectivity)\b/i.test(sentence) && !/\b(?:cost|delay|disrupt|shortage|constraint|capacity|rate)\b/i.test(sentence)) return null;
  }
  if (best.id === 'inventory') {
    if (!/\b(?:risk|shortage|constraint|pressure|build[- ]?up|destock\w*|stock[- ]?out|stock\s+level|days\s+of|efficienc|release|working\s+capital\s+(?:pressure|cycle|release|requirement)|obsolescen\w*|write[- ]?down|inflation)\b/i.test(sentence)) return null;
  }
  if (best.id === 'trade') {
    if (/\b(?:electricity|green\s+power|solar|renewable|state[- ]level)\b/i.test(sentence) && !/\b(?:import|export|customs|duty|goods|trade\s+barrier|origin)\b/i.test(sentence)) return null;
  }
  if (best.id === 'capacity') {
    if (!/\b(?:capacity|plant|facility|production|supply|shortage|commissioning|debottleneck|warehouse|factory)\b/i.test(sentence)) return null;
  }
  if (best.id === 'quality') {
    if (/\b(?:business\s+continuity|succession\s+planning|information\s+security|customer\s+privacy)\b/i.test(sentence)
      && !/\b(?:supplier|vendor|third[- ]party|outsourcing|manufactur|plant|product|facility|recall|fda|cgmp)\b/i.test(sentence)) return null;
  }
  if (best.id === 'raw_materials') {
    if (/\b(?:as\s+a\s+lender|as\s+a\s+banker|lender\s+or\s+banker)\b/i.test(sentence)) return null;
  }
  if (best.id === 'vendor_outsourcing') {
    if (!/\b(?:third[- ]party|outsourc\w*|vendor|service\s+provider|supplier|cloud)\b/i.test(sentence)) return null;
  }
  if (best.id === 'fx_import') {
    if (/\b(?:inter\s+alia|artificial\s+intelligence|climate\s+risks)\b/i.test(sentence) && !/\b(?:forex|currency|exchange\s+rate|import|export)\b/i.test(sentence)) return null;
  }
  return best;
}

function classifyKind(sentence: string, rule: ThemeRule): SignalKind {
  const opp = OPP_MARKERS.test(sentence);
  const risk = RISK_MARKERS.test(sentence);
  const mit = MITIGATION_MARKERS.test(sentence);
  if (/\b(?:reduc\w*|lower\w*|cut\w*)\b[^.]{0,80}\b(?:import\s+dependen\w*|supplier\s+concentration|sourcing\s+concentration|dependence\s+on\s+(?:imports?|suppliers?))\b/i.test(sentence)) {
    return 'mitigation';
  }
  if (rule.id === 'quality' && /\b(?:supplier\s+audits?|audited|periodic\s+audit|ensured|verified|quality\s+system|business\s+continuity\s+plan)\b/i.test(sentence) && !/\b(?:recall|fda\s+warning|import\s+alert|contamination|failure|shortage)\b/i.test(sentence)) {
    return 'mitigation';
  }
  if (rule.id === 'localisation' || rule.id === 'efficiency') {
    if (opp || !risk) return 'opportunity';
  }
  if (rule.id === 'mitigation' && mit) return 'mitigation';
  if (mit && !risk && (/\b(?:has|have|is|are|continues?|focus|undertaken|implemented|adopted|through)\b/i.test(sentence)) && !/\b(?:risk|volatil|inflation|tariff|disrupt)\b/i.test(sentence)) {
    return 'mitigation';
  }
  if (opp && !risk) {
    return 'opportunity';
  }
  if (rule.baseKind === 'risk') return 'risk';
  if (rule.baseKind === 'challenge') {
    return /\b(?:risk|uncertain|disrupt|shortage|constraint|tariff|geopolitic|single[- ]source|sole[- ]supplier|concentrat\w*|recall\w*|fda\b|cgmp|delay\w*|sanction)\b/i.test(sentence) ? 'risk' : 'challenge';
  }
  return rule.baseKind;
}

function severityFor(sentence: string, rule: ThemeRule, kind: SignalKind): 'high' | 'medium' | 'low' {
  const high = /\b(?:single[- ]source|sole[- ]supplier|material\s+risk|highly\s+concentrat|significant\s+risk|severe|critical\s+shortage|production\s+halt|recall|factory\s+(?:shutdown|closure)|force\s+majeure|cannot\s+meet|inability\s+to\s+source|major\s+disruption)\b/i;
  const pct = sentence.match(/(\d{1,2}(?:\.\d+)?)\s*%\s+of\s+(?:its\s+)?(?:revenue|sales|purchases?|procurement|raw\s+material)/i);
  if (high.test(sentence) || (pct && Number(pct[1]) >= 20)) return 'high';
  if (rule.weight >= 4 && kind === 'risk') return 'medium';
  if (kind === 'opportunity' || kind === 'mitigation') return 'medium';
  return 'low';
}

function specificLabel(rule: ThemeRule, sentence: string, kind: SignalKind): string {
  // Pull a short striking qualifier when the sentence states a named driver.
  const label = rule.theme;
  return kind === 'mitigation' && rule.id !== 'mitigation' ? `${label} · management action` : label;
}

export function extractSupplySignals(
  text: string,
  source: string,
  meta: { docKind: 'annual-report' | 'quarterly' | 'rating'; year?: number | null; period?: string | null },
): SupplySignal[] {
  const out: SupplySignal[] = [];
  for (const rawSpoken of splitSentences(proseFromLayout(text))) {
    const rawOriginal = rawSpoken.replace(SPEAKER_PREFIX, '').trim();
    if (!rawOriginal || rawOriginal.endsWith('?')) continue;
    if (BOILERPLATE.test(rawOriginal)) continue;
    if (CSR_OR_AWARD.test(rawOriginal)) continue;
    if (TABLE_OR_ACCOUNTING.test(rawOriginal) && !ACCOUNTING_ALLOW.test(rawOriginal)) continue;
    if (LOW_SIGNAL_RE.test(rawOriginal)) continue;
    if (GENERIC_STATEMENT_RE.test(rawOriginal)) continue;
    if (POLICY_BOILER.test(rawOriginal)) continue;
    if (/\b(?:global\s+(?:ethylene|polymer|chemical|steel|aluminium|aluminum|cement|auto|pharma)\s+demand|demand\s+increased\s+by\s+capacity\s+addition|global\s+[^.]{0,40}\s+demand\s+increased)\b/i.test(rawOriginal)) continue;
    const raw = rawOriginal.replace(/^(?:mitigating\s+measures?|risk|risks|opportunit(?:y|ies)|challenges?|threats?|outlook|key\s+risks?|risk\s+management)\s*:\s*/i, '')
      .replace(/^(?:market\s+dynamics|business\s+environment|industry\s+overview)\s+/i, '')
      .trim();
    if (raw !== rawOriginal && raw.length < 25) continue;
    if (raw.split(/\s+/).length < 7) continue;
    const letters = (raw.match(/[A-Za-z]/g) ?? []).length;
    if (letters / Math.max(1, raw.length) < 0.55) continue;
    if (MACRO_ONLY.test(raw) && !/\b(?:the\s+company|our|we\b|the\s+group|the\s+industry|the\s+company's|its\s+(?:supply|operations|plant|margin|cost))\b/i.test(raw)) continue;
    if (/^(?:Q\d+|Question|Analyst|Operator|Moderator)\b/i.test(raw)) continue;
    // Skip table-of-contents / heading fragments with no verb.
    if (!/\b(?:is|are|was|were|has|have|had|will|would|can|could|should|may|might|remain|remains|continue|continues|expect|expects|face|faces|saw|see|seen|increase|decrease|impact|affect|mitigat\w*|depend\w*|rel(?:y|ies|ied)|drive|support|help|lead|pose|present|require|requires|create|provide|offer|plan|plans|focus|focused|built|commissioned|expanded|entered|signed|secured|reported|grew|rose|fell|stood)\b/i.test(raw)) continue;
    // Sentences assembled from malformed PDF cells tend to break grammar or
    // carry unresolved numeric fragments. Require a coherent length and
    // reject a few common cell-splice artefacts.
    if (/\b(?:FY\s?\d{2}\s*peak|Y-o-Y\s+growth|% YoY,|^\s*\d|\s\|\s)/i.test(raw)) continue;
    const rule = chooseTheme(raw);
    if (!rule) continue;
    const kind = classifyKind(raw, rule);
    const detail = trimAtWord(raw, 420);
    out.push({
      kind,
      theme: rule.theme,
      label: specificLabel(rule, raw, kind),
      detail,
      evidence: detail,
      source,
      docKind: meta.docKind,
      year: meta.year ?? null,
      period: meta.period ?? null,
      severity: severityFor(raw, rule, kind),
      mentions: 1,
      sources: [source],
    });
  }
  return out;
}

function signalKey(s: SupplySignal): string {
  return s.detail
    .toLowerCase()
    .replace(/[^a-z0-9 ]/g, ' ')
    .replace(/\b(?:the|a|an|and|or|of|to|in|for|on|by|with|as|is|are|was|were|be|been|has|have|had|that|this|it|its|our|we|company|group)\b/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 140);
}

function similarity(a: string, b: string): number {
  const A = new Set(a.split(' ').filter(Boolean));
  const B = new Set(b.split(' ').filter(Boolean));
  if (!A.size || !B.size) return 0;
  let inter = 0;
  for (const t of A) if (B.has(t)) inter += 1;
  return inter / (A.size + B.size - inter);
}

const KIND_RANK: Record<SignalKind, number> = { risk: 4, challenge: 3, opportunity: 2, mitigation: 1 };
const SEV_RANK: Record<string, number> = { high: 3, medium: 2, low: 1 };

export function mergeSupplySignals(lists: SupplySignal[][], max = 16): SupplySignal[] {
  const groups: SupplySignal[] = [];
  for (const list of lists) {
    for (const s of list) {
      const key = signalKey(s);
      if (!key) continue;
      const hit = groups.find((g) => g.theme === s.theme && similarity(signalKey(g), key) >= 0.5);
      if (hit) {
        hit.mentions = (hit.mentions ?? 1) + 1;
        if ((KIND_RANK[s.kind] ?? 0) > (KIND_RANK[hit.kind] ?? 0)) {
          hit.kind = s.kind;
          hit.label = s.label;
        }
        hit.sources = [...new Set([...(hit.sources ?? [hit.source]), s.source])].slice(0, 5);
        if ((SEV_RANK[s.severity ?? 'low'] ?? 0) > (SEV_RANK[hit.severity ?? 'low'] ?? 0)) hit.severity = s.severity;
        // Prefer the newest (shorter, cleaner) source wording when the repeat is very close.
        if (s.detail.length < hit.detail.length && similarity(signalKey(hit), key) >= 0.8) {
          hit.detail = s.detail;
          hit.evidence = s.evidence;
          hit.source = s.source;
          hit.year = s.year;
          hit.period = s.period;
          hit.docKind = s.docKind;
        }
      } else {
        groups.push({ ...s, sources: s.sources ?? [s.source] });
      }
    }
  }
  groups.sort((a, b) => {
    const sev = (SEV_RANK[b.severity ?? 'low'] ?? 0) - (SEV_RANK[a.severity ?? 'low'] ?? 0);
    if (sev) return sev;
    const kind = (KIND_RANK[b.kind] ?? 0) - (KIND_RANK[a.kind] ?? 0);
    if (kind) return kind;
    const mention = (b.mentions ?? 1) - (a.mentions ?? 1);
    if (mention) return mention;
    return a.theme.localeCompare(b.theme);
  });
  // Keep a balanced, de-duplicated set: at most 3 per theme.
  const perTheme = new Map<string, number>();
  const picked: SupplySignal[] = [];
  for (const s of groups) {
    const n = perTheme.get(s.theme) ?? 0;
    if (n >= 3) continue;
    perTheme.set(s.theme, n + 1);
    picked.push(s);
    if (picked.length >= max) break;
  }
  // Ensure opportunities / mitigations aren't crowded out by ten risk lines.
  const opp = picked.filter((s) => s.kind === 'opportunity' || s.kind === 'mitigation');
  if (opp.length < 2) {
    for (const s of groups) {
      if (picked.length >= max) break;
      if ((s.kind === 'opportunity' || s.kind === 'mitigation') && !picked.some((p) => p.detail === s.detail)) picked.push(s);
    }
  }
  return picked;
}

// ---------------------------------------------------------------------------
// RPT -> supply-chain helpers
// ---------------------------------------------------------------------------

/** Convert RPT transaction rows into supplier/customer roles for the UI. */
export function rptRowSide(party: RptParty): 'supplier' | 'customer' | null {
  const sides = new Set(party.transactions.map((t) => t.side));
  if (sides.has('revenue') && !sides.has('cost')) return 'customer';
  if (sides.has('cost') && !sides.has('revenue')) return 'supplier';
  const rev = party.transactions.filter((t) => t.side === 'revenue').reduce((s, t) => s + Math.abs(t.amount ?? 0), 0);
  const cost = party.transactions.filter((t) => t.side === 'cost').reduce((s, t) => s + Math.abs(t.amount ?? 0), 0);
  if (rev > 0 || cost > 0) return rev >= cost ? 'customer' : 'supplier';
  return null;
}

export function rptRoleLabel(party: RptParty): string {
  const sides = new Set(party.transactions.map((t) => t.side));
  if (sides.has('revenue') && sides.has('cost')) return 'Customer & supplier';
  if (sides.has('revenue')) return 'Customer';
  if (sides.has('cost')) return 'Supplier';
  if (sides.has('financing')) return 'Financing counterparty';
  return 'Related party';
}
