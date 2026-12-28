import { useEffect, useState } from 'react';
import type { ConcallBrief, ConcallEntry, ConcallImpact, ConcallSection, ConcallSwot, PeerInfo } from '../types';
import { fetchWithTimeout } from '../api';
import { clip, isUsableSummary, sectionsFromMined, type MinedProse } from '../lib/concallMine';
import { genuinePeers, peerLabel } from '../lib/concallPeers';
import type { AiBrief, CompareResult, CompareSide } from '../lib/concallAi';
import { cachedRead, compareCalls, readCall } from '../lib/concallRead';
import { loadDocuments, type DocumentsSnapshot } from '../lib/documents';
import { resolveCallLinks, resolveImpactLink, type ResolvedCallLinks } from '../lib/concallLinks';
import Modal from './Modal';

const cache = new Map<string, ConcallEntry | null>();
const inflight = new Map<string, Promise<ConcallEntry | null>>();

function urlsFor(symbol: string): string[] {
  const file = `${encodeURIComponent(symbol)}.json`;
  return [
    `/data/cc/${file}`,
    `/cc/${file}`,
  ];
}

function hasRead(entry: ConcallEntry | null): boolean {
  if (!entry) return false;
  return orderedUsableCalls(callsOf(entry)).length > 0;
}

/** Richer summary wins for the same quarter: official/Quartr/AI sections with
 *  more points beat an old extractive PDF read. */
function callRichness(call: ConcallBrief): number {
  const origin = call.origin ?? call.source;
  let score = origin === 'stockanalysis' ? 5000 : origin === 'openrouter' || origin === 'ai' ? 4000 : 0;
  const sections = call.sections ?? [];
  score += sections.length * 100;
  score += sections.reduce((sum, section) => sum + (section.points?.length ?? 0), 0) * 10;
  score += Math.min(500, (call.summary ?? '').length);
  return score;
}

function entryRichness(entry: ConcallEntry): number {
  const calls = orderedUsableCalls(callsOf(entry));
  return calls.reduce((sum, call) => sum + callRichness(call), 0) + calls.length * 10;
}

/** Prefer the freshest quarter; for the same quarter prefer the richer read.
 *  `/data/cc` (automation-data) and `/cc` (bundled fallback) can differ while
 *  a data job is still running, and a stale copy must not hide a real summary. */
function preferEntry(a: ConcallEntry, b: ConcallEntry): ConcallEntry {
  const la = orderedUsableCalls(callsOf(a))[0];
  const lb = orderedUsableCalls(callsOf(b))[0];
  if (!la) return lb ? b : a;
  if (!lb) return a;
  const ta = callTime(la);
  const tb = callTime(lb);
  const sameQuarter =
    (la.period && lb.period && la.period.trim().toLowerCase() === lb.period.trim().toLowerCase())
    || (Number.isFinite(ta) && Number.isFinite(tb) && Math.abs(ta - tb) <= 12 * 86_400_000);
  if (!sameQuarter) return (Number.isFinite(tb) ? tb : 0) > (Number.isFinite(ta) ? ta : 0) ? b : a;
  const ra = entryRichness(a);
  const rb = entryRichness(b);
  if (ra !== rb) return rb > ra ? b : a;
  return callsOf(b).length > callsOf(a).length ? b : a;
}

async function fetchStoredConcall(key: string, url: string): Promise<ConcallEntry | null> {
  try {
    const res = await fetchWithTimeout(url, { cache: 'no-store' }, 12000);
    if (!res.ok) return null;
    const ct = res.headers.get('content-type') ?? '';
    if (ct.includes('text/html')) return null;
    const json = (await res.json()) as ConcallEntry;
    if (!json || json.symbol !== key) return null;
    return json;
  } catch {
    return null;
  }
}

async function storedConcall(key: string): Promise<ConcallEntry | null> {
  const urls = [...new Set(urlsFor(key))];
  const rows = await Promise.all(urls.map((url) => fetchStoredConcall(key, url)));
  const valid = rows.filter((row): row is ConcallEntry => Boolean(row));
  if (!valid.length) return null;
  return valid.reduce((best, row) => preferEntry(best, row));
}

async function liveConcall(key: string): Promise<ConcallEntry | null> {
  try {
    const res = await fetchWithTimeout(`/api/macro?concall=${encodeURIComponent(key)}`, { cache: 'no-store' }, 25000);
    if (!res.ok) return null;
    const json = (await res.json()) as ConcallEntry;
    if (!json || json.symbol !== key) return null;
    return json;
  } catch {
    return null;
  }
}

async function loadConcall(symbol: string): Promise<ConcallEntry | null> {
  const key = symbol.trim().toUpperCase();
  if (!key) return null;
  if (cache.has(key)) return cache.get(key) ?? null;
  const pending = inflight.get(key);
  if (pending) return pending;
  const task = (async () => {
    const stored = await storedConcall(key);
    if (hasRead(stored)) {
      cache.set(key, stored);
      return stored;
    }
    const live = await liveConcall(key);
    if (hasRead(live) || (live && callsOf(live).length > 0)) {
      cache.set(key, live);
      return live;
    }
    cache.set(key, stored);
    return stored;
  })().finally(() => inflight.delete(key));
  inflight.set(key, task);
  return task;
}


/** Peer comparison only needs the stored call data; skip the slow live companion refresh. */
async function loadPeerConcall(symbol: string): Promise<ConcallEntry | null> {
  const key = symbol.trim().toUpperCase();
  if (!key) return null;
  const known = cache.get(key);
  if (known && hasRead(known)) return known;
  const stored = await storedConcall(key);
  if (hasRead(stored)) {
    cache.set(key, stored);
    return stored;
  }
  const live = await liveConcall(key);
  if (hasRead(live) || (live && callsOf(live).length > 0)) {
    cache.set(key, live);
    return live;
  }
  cache.set(key, stored);
  return stored;
}

function pct(n: number | null): string {
  if (n == null || !Number.isFinite(n)) return '—';
  return `${n > 0 ? '+' : ''}${n.toFixed(1)}%`;
}

function toneColor(tone: ConcallBrief['tone']): string {
  if (tone === 'confident') return 'var(--up)';
  if (tone === 'cautious') return 'var(--amber)';
  return 'var(--accent)';
}

function when(iso: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso.length === 10 ? `${iso}T00:00:00+05:30` : iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
}

// Screener's "Important" tab follows the exchange's materiality flag, which we
// do not store. BSE titles are routine by default (newspaper cuts, meet
// notices), so this keeps the categories that move numbers instead.
const MATERIAL_ANN = /\b(financial results?|outcome of (?:the )?board|dividend|buy-?back|credit rating|annual report|material|stake|bonus|split|merger|amalgamation|preferential|qip|rights issue|postal ballot|shareholder meeting|insider|sebi order|nclt|penalt|delisting|shareholding pattern|allotment)\b/i;
const ROUTINE_ANN = /\b(newspaper|analyst meet|investor meet|certificate|cable tv|radio|advertisement|press release|transcript|general update)\b/i;

function importantAnnouncement(title: string): boolean {
  return MATERIAL_ANN.test(title) && !ROUTINE_ANN.test(title);
}

const SWOT: { key: keyof ConcallSwot; label: string }[] = [
  { key: 'willDo', label: 'Will do' },
  { key: 'willEndure', label: 'Will endure' },
  { key: 'strengths', label: 'Strengths' },
  { key: 'weaknesses', label: 'Weaknesses' },
  { key: 'opportunities', label: 'Opportunities' },
  { key: 'threats', label: 'Threats' },
];

/** Older Screener extracts carry the pieces (summary, highlights, SWOT) but
 *  no section cards. Repackage them with the same miner the nightly batch
 *  uses so every stock with a readable call gets the structured breakdown. */
function withDerivedSections(call: ConcallBrief): ConcallBrief {
  if (call.sections?.length) return call;
  const swot = call.swot ?? {
    willDo: [], willEndure: [], strengths: [], weaknesses: [], opportunities: [], threats: [],
  };
  const mined: MinedProse = {
    eventDate: call.eventDate ?? null,
    summary: isUsableSummary(call.summary) ? call.summary : '',
    highlights: call.highlights ?? [],
    financials: call.financials ?? [],
    outlook: call.outlook ?? [],
    risks: call.risks ?? [],
    swot,
    tone: call.tone,
  };
  const sections = sectionsFromMined(mined);
  return sections.length ? { ...call, sections } : call;
}

function callsOf(entry: ConcallEntry): ConcallBrief[] {
  const calls = entry.calls?.length
    ? entry.calls.filter((c) => c.url)
    : [entry.latest, entry.prior].filter((c): c is ConcallBrief => Boolean(c?.url));
  return calls.map(withDerivedSections);
}

const COVER_LINE = /nariman point|registered office|\btel\.?\s*\d|\bfax\b|e-mail|website\s+www|^acs\s*\d+|^page\s+\d+\s+of\s+\d+|encl:\s*as above|^transcript\b|moderator:|ladies and gentlemen|\bearnings conference call\s+(?:held on\s+)?(?:\d{1,2},?\s+\d{4}|[A-Z][a-z]+\s+\d{1,2},\s+\d{4})|^should you need assistance|^on behalf of|^welcome\b|^good (morning|evening|afternoon)|^operator\b|^please signal/i;

/** Operator framing, cover pages, addresses and filing errors are not management commentary. */
function lineLooksReal(line: string): boolean {
  const t = line.replace(/\s+/g, ' ').trim();
  if (t.length < 25) return false;
  return !COVER_LINE.test(t);
}

/** Strip cover-page and address noise from a stored summary, keeping its real sentences. */
function cleanLeadText(text: string): string {
  const parts = text
    .replace(/Page \d+ of \d+/gi, ' ')
    .replace(/ACS\s*\d+\s*Encl:\s*As above/gi, ' ')
    .split(/(?<=[.!?…])\s+(?=[A-Z0-9])/)
    .map((p) => p.replace(/\s+/g, ' ').trim())
    .map((p) => p.replace(/^(?:[A-Z][a-z]+(?:\s+[A-Z][a-z.]+){0,3}):\s+/, '').trim())
    .filter((p) => p.length >= 25 && !COVER_LINE.test(p));
  return parts.join(' ').trim();
}

function substantiveLines(call: ConcallBrief): string[] {
  return [
    ...(call.financials ?? []),
    ...(call.outlook ?? []),
    ...(call.risks ?? []),
    ...(call.highlights ?? []),
    ...(call.swot ? Object.values(call.swot).flat() : []),
  ].filter(lineLooksReal);
}

/** A call with a real summary, or with enough substantive points to stand in for one. */
function usable(call: ConcallBrief | null | undefined): boolean {
  if (!call) return false;
  if (isUsableSummary(call.summary) && cleanLeadText(call.summary).length >= 25) return true;
  return substantiveLines(call).length > 0;
}

/** The lead sentence shown for a call, falling back to its first real point when the stored summary is a cover page. */
function leadOf(call: ConcallBrief): string {
  const cleaned = cleanLeadText(call.summary);
  if (cleaned.length >= 25) return clip(cleaned, 420);
  const lines = substantiveLines(call).slice(0, 2);
  return lines.length ? clip(lines.join(' '), 420) : call.summary;
}

function periodTime(period: string | null): number {
  if (!period) return 0;
  const m = period.match(/([A-Za-z]{3})[a-z]*\s+(\d{4})/);
  if (!m) return 0;
  const months = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
  const month = months.indexOf(m[1].toLowerCase());
  if (month < 0) return 0;
  return Date.UTC(Number(m[2]), month + 1, 0);
}

function callTime(call: ConcallBrief): number {
  const event = call.eventDate ? Date.parse(call.eventDate) : NaN;
  return Number.isFinite(event) ? event : periodTime(call.period);
}

/**
 * Usable calls newest first, one per quarter. Stored lists can be unsorted,
 * repeat a quarter (transcript plus presentation, or a mislabelled year), and
 * carry blank presentation stubs; those must not push real quarters out of
 * the latest-four window.
 */
function orderedUsableCalls(calls: ConcallBrief[]): ConcallBrief[] {
  const sorted = calls
    .filter((c) => c.url && usable(c))
    .sort((a, b) => callTime(b) - callTime(a));
  const seen = new Set<string>();
  const out: ConcallBrief[] = [];
  for (const call of sorted) {
    const key = (call.period ?? '').trim().toLowerCase() || call.url;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(call);
  }
  return out;
}

function excerptOf(call: ConcallBrief): string {
  const lines = call.swot ? Object.values(call.swot).flat() : [];
  return [call.summary, ...(call.highlights ?? []), ...lines].filter(Boolean).join('\n').slice(0, 7000);
}

function withRead(call: ConcallBrief, ai: AiBrief | undefined): ConcallBrief {
  if (!ai) return call;
  return {
    ...call,
    summary: ai.summary,
    highlights: ai.highlights.length ? ai.highlights : call.highlights,
    swot: ai.swot,
    tone: ai.tone,
  };
}

/** Short chip label: the fiscal quarter when known, otherwise the call month. */
function callLabel(call: ConcallBrief): string {
  return call.quarter?.trim() || call.period || '—';
}

function isStructuredCall(call: ConcallBrief | null | undefined): call is ConcallBrief & { sections: ConcallSection[] } {
  return Boolean(call?.sections?.length);
}

/** Source badge for a concall summary. It never links out to a third-party reader. */
function sourceBadgeOf(call: ConcallBrief): { label: string; href: string | null; kind: 'stockanalysis' | 'ai' | 'other' } | null {
  const origin = call.origin ?? call.source;
  if (origin === 'stockanalysis') {
    return { label: 'Summary', href: null, kind: 'stockanalysis' };
  }
  if (origin === 'openrouter' || origin === 'ai') {
    return { label: 'AI summary', href: null, kind: 'ai' };
  }
  return null;
}

function sideOf(symbol: string, call: ConcallBrief, ai: AiBrief | undefined): CompareSide {
  const shown = withRead(call, ai);
  const points = [
    ...(shown.highlights ?? []),
    ...(shown.swot?.threats ?? []),
    ...(shown.swot?.weaknesses ?? []),
    ...(shown.swot?.willEndure ?? []),
  ].filter(lineLooksReal).slice(0, 4);
  return { symbol, period: shown.period, summary: leadOf(shown), points };
}

/** Categorised lines mined from the call (financials, outlook, risks). */
function BriefSection({ title, hint, lines }: { title: string; hint: string; lines?: string[] }) {
  if (!lines?.length) return null;
  return (
    <>
      <div className="cc-section-head" style={{ marginTop: 14 }}>
        <h4>{title}</h4>
        <span className="hint">{hint}</span>
      </div>
      <ul className="cc-highlights">
        {lines.map((line) => <li key={line} className="cc-li">{line}</li>)}
      </ul>
    </>
  );
}

function SwotGrid({ swot }: { swot: ConcallSwot }) {
  return (
    <div className="cc-swot">
      {SWOT.map((row) => (
        <div key={row.key} className="cc-card">
          <div className="cc-k">{row.label}</div>
          {swot[row.key]?.length ? swot[row.key].map((line) => (
            <p key={line} className="cc-li">{line}</p>
          )) : <p className="cc-li">Not stated in this call.</p>}
        </div>
      ))}
    </div>
  );
}

function SectionCard({ section, full = false }: { section: ConcallSection; full?: boolean }) {
  const [expanded, setExpanded] = useState(false);
  const LIMIT = 4;
  const points = full || expanded ? section.points : section.points.slice(0, LIMIT);
  const hidden = full ? 0 : section.points.length - points.length;
  return (
    <article className="cc-sec">
      <h4 className="cc-sec-h">{section.heading}</h4>
      <ul className="cc-sec-list">
        {points.map((p) => <li key={p}>{p}</li>)}
      </ul>
      {hidden > 0 && (
        <button type="button" className="cc-sec-more" onClick={() => setExpanded(true)}>
          Show {hidden} more
        </button>
      )}
    </article>
  );
}

/** Structured summary blocks (StockAnalysis/Quartr or OpenRouter fallback). */
function StructuredSections({ sections, full = false }: { sections: ConcallSection[]; full?: boolean }) {
  const exec = sections.filter((s) => /executive\s+summary/i.test(s.heading));
  const rest = sections.filter((s) => !/executive\s+summary/i.test(s.heading));
  return (
    <div className="cc-sec-wrap">
      {exec.map((s) => (
        <ul key={s.heading} className="cc-highlights cc-exec-list">
          {s.points.map((p) => <li key={p} className="cc-li">{p}</li>)}
        </ul>
      ))}
      {rest.length > 0 && (
        <div className="cc-sec-grid">
          {rest.map((s) => <SectionCard key={s.heading} section={s} full={full} />)}
        </div>
      )}
    </div>
  );
}

/** In-app modal for the StockAnalysis / Quartr call summary. */
function SummaryModal({
  call,
  symbol,
  links,
  onClose,
}: {
  call: ConcallBrief | null;
  symbol: string;
  links: ResolvedCallLinks | null;
  onClose: () => void;
}) {
  if (!call) return null;
  const badge = sourceBadgeOf(call);
  const structured = isStructuredCall(call);
  const usable = isUsableSummary(call.summary);
  const origin = call.origin ?? call.source;
  const isAiRead = origin === 'stockanalysis' || origin === 'openrouter' || origin === 'ai';
  const sourceUrl = links?.transcript ?? links?.report ?? links?.slides ?? null;
  return (
    <Modal
      open
      onClose={onClose}
      title={`${symbol} · ${callLabel(call)} concall summary`}
      eyebrow="Concall summary"
      className="cc-summary-modal"
    >
      <div className="cc-summary-meta">
        <div className="cc-meta">
          {call.eventDate && <span>Call {when(call.eventDate)}</span>}
          {call.quarter && call.period && <span>{call.period}</span>}
          {badge && (
            <span
              className={`cc-badge ${badge.kind}`}
              title="AI-generated summary from the earnings call transcript"
            >
              {badge.label}
            </span>
          )}
        </div>
        {sourceUrl && (
          <a className="cc-summary-source" href={sourceUrl} target="_blank" rel="noopener noreferrer">
            {links?.transcript ? 'Open transcript' : 'Open official document'}
          </a>
        )}
      </div>
      {usable ? <p className="cc-lead">{call.summary}</p> : null}
      {structured && usable ? (
        <StructuredSections sections={call.sections!} full />
      ) : (
        <>
          {call.highlights?.length ? (
            <ul className="cc-highlights">
              {call.highlights.map((h) => (
                <li key={h} className="cc-li">{h}</li>
              ))}
            </ul>
          ) : null}
          <BriefSection title="Financial highlights" hint="from the call" lines={call.financials} />
          <BriefSection title="Outlook and guidance" hint="from the call" lines={call.outlook} />
          <BriefSection title="Risks and watch-outs" hint="from the call" lines={call.risks} />
        </>
      )}
      <p className="hint cc-summary-note">
        {isAiRead
          ? 'AI-generated summary from the earnings call transcript. Verify against the transcript before acting.'
          : 'Extractive summary from the filed earnings-call transcript. Verify against the transcript before acting.'}
      </p>
    </Modal>
  );
}

function ImpactTable({
  rows,
  docs,
  calls,
}: {
  rows: ConcallImpact[];
  docs?: DocumentsSnapshot | null;
  calls?: ConcallBrief[];
}) {
  if (!rows.length) return <div className="empty">No price window yet — the next daily run fills this once the filing date is known.</div>;
  return (
    <div className="cc-table-wrap">
      <table className="cc-table">
        <thead>
          <tr>
            <th>Filing</th>
            <th>When</th>
            <th>1-day</th>
            <th>5 sessions</th>
            <th>vs Nifty, 5 sessions</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => {
            const href = resolveImpactLink(r.url, r.date, docs, calls);
            return (
            <tr key={`${r.kind}-${r.url}`}>
              <td>
                {href ? <a href={href} target="_blank" rel="noopener noreferrer">{r.label}</a> : <span>{r.label}</span>}
                <div className="dim" style={{ fontSize: 10.5, marginTop: 2 }}>{r.kind.replace('-', ' ')}</div>
              </td>
              <td className="mono">{when(r.date)}</td>
              <td className={r.return1d != null && r.return1d >= 0 ? 'up' : 'down'}>{pct(r.return1d)}</td>
              <td className={r.return5d != null && r.return5d >= 0 ? 'up' : 'down'}>{pct(r.return5d)}</td>
              <td className={r.excess5d != null && r.excess5d >= 0 ? 'up' : 'down'}>{pct(r.excess5d)}</td>
            </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

interface CompanyView {
  symbol: string;
  label: string;
  detail: string;
  latest: ConcallBrief | null;
  prior4: ConcallBrief[];
  loading: boolean;
  links: ResolvedCallLinks | null;
}

function usableCallsOf(entry: ConcallEntry | null | undefined): ConcallBrief[] {
  return entry ? orderedUsableCalls(callsOf(entry)) : [];
}

function readOf(call: ConcallBrief, reads: Record<string, AiBrief>): ConcallBrief {
  return withRead(call, reads[call.url] ?? cachedRead(call.url) ?? undefined);
}

function trendSideOf(symbol: string, prior4: ConcallBrief[], reads: Record<string, AiBrief>): CompareSide {
  const rows = prior4.map((call) => ({ call, shown: readOf(call, reads) }));
  const summary = rows
    .map(({ call, shown }) => `${call.period ?? 'Quarter'}: ${leadOf(shown)}`)
    .filter(Boolean)
    .join(' ')
    .slice(0, 640);
  const points = rows.flatMap(({ shown }) => [
    ...(shown.swot?.willDo ?? []),
    ...(shown.swot?.threats ?? []),
    ...(shown.highlights ?? []).filter(lineLooksReal).slice(0, 1),
  ]).filter(lineLooksReal).slice(0, 4);
  return { symbol, period: 'Last 4 quarters', summary, points };
}

/** One side per competitor carrying its latest call and the four quarters before it. */
function competitorSideOf(view: CompanyView, reads: Record<string, AiBrief>): CompareSide | null {
  if (!view.latest) return null;
  const latestShown = readOf(view.latest, reads);
  const priors = view.prior4.map((call) => ({ call, shown: readOf(call, reads) }))
    .filter(({ shown }) => leadOf(shown).trim().length >= 20);
  const summary = [
    leadOf(latestShown),
    ...priors.map(({ call, shown }) => `${call.period ?? 'Earlier'}: ${leadOf(shown)}`),
  ].join(' ').slice(0, 640);
  const points = [
    ...(latestShown.highlights ?? []),
    ...priors.flatMap(({ shown }) => (shown.highlights ?? []).slice(0, 1)),
  ].filter(lineLooksReal).slice(0, 4);
  const period = priors.length
    ? `${view.latest.period ?? 'Latest'} + last ${priors.length} quarter${priors.length === 1 ? '' : 's'}`
    : (view.latest.period ?? 'Latest');
  return { symbol: view.symbol, period, summary, points };
}

function Versus({
  symbol,
  name,
  calls,
  peers,
  reads,
  industry,
  sector,
  docs,
  announcements,
}: {
  symbol: string;
  name?: string | null;
  calls: ConcallBrief[];
  peers: PeerInfo[];
  reads: Record<string, AiBrief>;
  industry?: string | null;
  sector?: string | null;
  docs?: DocumentsSnapshot | null;
  announcements?: { title: string; url: string; date: string | null }[];
}) {
  const candidates = genuinePeers(peers, symbol, industry, sector);
  const candidateKey = candidates.map((c) => c.symbol).join(',');
  const [selected, setSelected] = useState<string[]>([]);
  const [entries, setEntries] = useState<Record<string, ConcallEntry | null | undefined>>({});
  const [docsByPeer, setDocsByPeer] = useState<Record<string, DocumentsSnapshot | null | undefined>>({});
  const [coverage, setCoverage] = useState<Record<string, number>>({});
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<CompareResult | null>(null);
  const [note, setNote] = useState('');

  // Default to the two genuine peers with the most quarters on file (stored
  // reads only, so this stays quick). If none has a read, leave the picker
  // empty and let the person choose a peer to try loading instead of silently
  // comparing against a company with no call.
  useEffect(() => {
    setSelected([]);
    setEntries({});
    setCoverage({});
    setResult(null);
    setNote('');
    if (!candidates.length) return;
    let live = true;
    void (async () => {
      const counts: Record<string, number> = {};
      await Promise.all(candidates.map(async (c) => {
        const row = await storedConcall(c.symbol);
        counts[c.symbol] = usableCallsOf(row).length;
      }));
      if (!live) return;
      setCoverage(counts);
      const withReads = candidates
        .filter((c) => (counts[c.symbol] ?? 0) > 0)
        .sort((a, b) =>
          (counts[b.symbol] ?? 0) - (counts[a.symbol] ?? 0)
          || a.tier - b.tier
          || a.symbol.localeCompare(b.symbol))
        .map((c) => c.symbol);
      setSelected((prev) => (prev.length ? prev : withReads.slice(0, 2)));
    })();
    return () => { live = false; };
    // candidateKey captures the candidate list; `candidates` itself is rebuilt per render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [symbol, candidateKey]);

  // Load full reads (with the live fallback) only for companies picked for comparison.
  // No per-effect cancellation flag: one company resolving must not discard
  // another company's result (loadConcall dedupes and caches, so re-asking
  // for a still-loading symbol is free).
  useEffect(() => {
    for (const sym of selected) {
      if (entries[sym] !== undefined) continue;
      void loadPeerConcall(sym).then((row) => {
        setEntries((prev) => (prev[sym] === undefined ? { ...prev, [sym]: row } : prev));
      });
    }
  }, [selected, entries]);

  useEffect(() => {
    for (const sym of selected) {
      if (docsByPeer[sym] !== undefined) continue;
      void loadDocuments(sym).then((row) => {
        setDocsByPeer((prev) => (prev[sym] === undefined ? { ...prev, [sym]: row } : prev));
      });
    }
  }, [selected, docsByPeer]);

  const ready = orderedUsableCalls(calls);
  const ownDetail = industry || sector || '';
  const views: CompanyView[] = [
    {
      symbol,
      label: name ?? symbol,
      detail: ownDetail,
      latest: ready[0] ?? null,
      prior4: ready.slice(1, 5),
      loading: false,
      links: ready[0] ? resolveCallLinks(ready[0], docs, announcements) : null,
    },
    ...selected.map((sym) => {
      const peer = candidates.find((c) => c.symbol === sym);
      const entry = entries[sym];
      const usableCalls = usableCallsOf(entry ?? null);
      const latest = usableCalls[0] ?? null;
      return {
        symbol: sym,
        label: peer?.name ?? sym,
        detail: peer ? peerLabel(peer) : '',
        latest,
        prior4: usableCalls.slice(1, 5),
        loading: entry === undefined,
        links: latest ? resolveCallLinks(latest, docsByPeer[sym], undefined) : null,
      };
    }),
  ];

  function toggle(sym: string) {
    setResult(null);
    setNote('');
    setSelected((prev) => (prev.includes(sym) ? prev.filter((s) => s !== sym) : prev.length >= 2 ? prev : [...prev, sym]));
  }

  const canAi = Boolean(views[0].latest && views.slice(1).some((v) => v.latest) && !busy);

  async function run() {
    const own = views[0];
    const competitors = views.slice(1).filter((v) => v.latest);
    if (!own.latest || !competitors.length) return;
    setBusy(true);
    setNote('');
    setResult(null);
    const ownLatest = readOf(own.latest, reads);
    const companySides: CompareSide[] = [
      sideOf(symbol, own.latest, reads[own.latest.url] ?? cachedRead(own.latest.url) ?? undefined),
      ...(own.prior4.length ? [trendSideOf(symbol, own.prior4, reads)] : []),
    ];
    const competitorSides = competitors
      .map((v) => competitorSideOf(v, reads))
      .filter((s): s is CompareSide => Boolean(s));
    if (!ownLatest || !competitorSides.length) {
      setBusy(false);
      return;
    }
    const out = await compareCalls(companySides, competitorSides);
    setBusy(false);
    if (out.ok) setResult(out.value);
    else if (out.reason === 'cool') setNote(`Free AI is cooling down. Try again in about ${out.retrySec ?? 45}s.`);
    else setNote('The AI comparison did not come back. The reads below are still the source.');
  }

  if (!candidates.length) {
    return (
      <div className="panel">
        <div className="panel-title"><h3>Vs competitors</h3></div>
        <div className="empty">
          No same-industry peer is on file for {symbol} yet
          {ownDetail ? ` (${ownDetail})` : ''}. Peers appear with the nightly fundamentals read.
        </div>
      </div>
    );
  }

  const industryLabel = industry || (sector ? `Sector: ${sector}` : 'Same segment');
  // Peers with quarters on file come first; peers without one stay pickable
  // (selecting one tries the live read) but are labelled as empty.
  const orderedCandidates = [...candidates].sort((a, b) => {
    const ca = coverage[a.symbol];
    const cb = coverage[b.symbol];
    const ra = ca === undefined ? 1 : ca > 0 ? 2 : 0;
    const rb = cb === undefined ? 1 : cb > 0 ? 2 : 0;
    return rb - ra || a.tier - b.tier || a.symbol.localeCompare(b.symbol);
  });

  return (
    <div className="panel">
      <div className="panel-title">
        <h3>Vs competitors</h3>
        <span className="hint">{industryLabel} · latest quarter, last 4 quarters, SWOT</span>
      </div>

      <div className="cc-field" style={{ marginBottom: 6 }}>Compare with — pick up to two</div>
      <div className="cc-picker" role="group" aria-label="Same-industry competitors">
        {orderedCandidates.map((c) => {
          const on = selected.includes(c.symbol);
          const count = coverage[c.symbol];
          return (
            <button
              key={c.symbol}
              type="button"
              className={on ? 'cc-chip on' : count === 0 ? 'cc-chip muted' : 'cc-chip'}
              aria-pressed={on}
              disabled={!on && selected.length >= 2}
              onClick={() => toggle(c.symbol)}
            >
              <b>{c.symbol}</b>
              <small>
                {peerLabel(c)}
                {count === undefined ? '' : count > 0 ? ` · ${count} quarter${count === 1 ? '' : 's'} on file` : ' · no call on file'}
              </small>
            </button>
          );
        })}
      </div>
      {!industry && sector && (
        <div className="hint" style={{ marginBottom: 4 }}>Industry is not on file for {symbol}; these are same-sector peers, each labelled with its industry.</div>
      )}
      {views[0].latest && !selected.length && (
        <div className="hint" style={{ marginBottom: 4 }}>
          No same-industry competitor has a stored call yet. Pick a name above to try loading its latest call.
        </div>
      )}

      <div className="cc-section-head" style={{ marginTop: 16 }}>
        <h4>Latest quarter</h4>
        <span className="hint">each company’s most recent earnings call</span>
      </div>
      <div className="cc-vs-grid">
        {views.map((v) => {
          const shown = v.latest ? readOf(v.latest, reads) : null;
          const lead = shown ? leadOf(shown) : '';
          const points = shown
            ? (shown.highlights ?? []).filter((line) => lineLooksReal(line) && !lead.includes(line)).slice(0, 3)
            : [];
          return (
            <div key={v.symbol} className="cc-company">
              <div className="cc-company-head">
                <b>{v.symbol}</b>
                <span className="hint">{v.latest?.period ?? ''}</span>
              </div>
              <div className="hint" style={{ marginBottom: 6 }}>{v.label}{v.detail && v.detail !== v.label ? ` · ${v.detail}` : ''}</div>
              {v.loading ? (
                <p className="cc-li">Loading the concall…</p>
              ) : v.latest && shown ? (
                <>
                  <span className="cc-tone" style={{ color: toneColor(v.latest.tone) }}>Tone: {shown.tone}</span>
                  <p className="cc-vs-lead">{lead}</p>
                  {points.length > 0 && (
                    <ul className="cc-vs-points">
                      {points.map((line) => <li key={line}>{line}</li>)}
                    </ul>
                  )}
                  <div className="cc-actions" style={{ marginBottom: 0 }}>
                    {v.links?.transcript && (
                      <a className="btn slim" href={v.links.transcript} target="_blank" rel="noopener noreferrer">
                        Full transcript
                      </a>
                    )}
                    {v.links?.report && (
                      <a className="btn slim" href={v.links.report} target="_blank" rel="noopener noreferrer">Quarterly report</a>
                    )}
                    {v.links?.slides && v.links.slides !== v.links.report && (
                      <a className="btn slim" href={v.links.slides} target="_blank" rel="noopener noreferrer">Slides</a>
                    )}
                  </div>
                </>
              ) : (
                <p className="cc-li">No concall read on file for {v.symbol} yet. The scheduled read fills this company by company.</p>
              )}
            </div>
          );
        })}
      </div>

      <div className="cc-section-head" style={{ marginTop: 18 }}>
        <h4>Quarter by quarter</h4>
        <span className="hint">latest quarter and the last four on file</span>
      </div>
      <div className="cc-vs-table-wrap">
        <table className="cc-vs-table">
          <thead>
            <tr>
              <th scope="col">Quarter</th>
              {views.map((v) => <th key={v.symbol} scope="col">{v.symbol}</th>)}
            </tr>
          </thead>
          <tbody>
            {[0, 1, 2, 3, 4].map((idx) => (
              <tr key={idx}>
                <th scope="row">{idx === 0 ? 'Latest' : idx === 1 ? '1 quarter back' : `${idx} quarters back`}</th>
                {views.map((v) => {
                  const c = idx === 0 ? v.latest : v.prior4[idx - 1];
                  if (!c) {
                    return (
                      <td key={v.symbol} className="cc-vs-empty">
                        {v.loading && idx === 0 ? 'Loading…' : idx === 0 ? 'No call on file' : 'Not on file'}
                      </td>
                    );
                  }
                  const shown = readOf(c, reads);
                  return (
                    <td key={v.symbol}>
                      <div className="cc-vs-cell-meta">
                        <span className="mono">{c.period ?? '—'}</span>
                        <span className="cc-tone" style={{ color: toneColor(shown.tone) }}>{shown.tone}</span>
                      </div>
                      <div className="cc-vs-cell-lead">{clip(leadOf(shown), 140)}</div>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="cc-section-head" style={{ marginTop: 18 }}>
        <h4>SWOT — latest quarter</h4>
        <span className="hint">only the points each company actually stated</span>
      </div>
      <div className="cc-vs-swot">
        {views.map((v) => {
          const shown = v.latest ? readOf(v.latest, reads) : null;
          const swot = shown?.swot;
          const rows = swot ? SWOT.filter((row) => swot[row.key]?.length) : [];
          return (
            <div key={`${v.symbol}-swot`} className="cc-vs-swot-col">
              <div className="cc-company-head">
                <b>{v.symbol}</b>
                <span className="hint">{v.latest?.period ?? ''}</span>
              </div>
              {v.loading ? (
                <p className="cc-li">Loading the concall…</p>
              ) : !shown || !swot ? (
                <p className="cc-li">No SWOT points on file for {v.symbol} yet.</p>
              ) : rows.length ? (
                rows.map((row) => (
                  <div key={row.key} className="cc-vs-swot-row">
                    <div className="cc-vs-swot-k">{row.label}</div>
                    <ul>
                      {swot[row.key].map((line) => <li key={line}>{line}</li>)}
                    </ul>
                  </div>
                ))
              ) : (
                <p className="cc-li">No SWOT points were stated in this call.</p>
              )}
            </div>
          );
        })}
      </div>

      <div className="cc-actions" style={{ marginTop: 14 }}>
        <button className="btn slim primary" type="button" disabled={!canAi} onClick={() => { void run(); }}>
          {busy ? 'Comparing…' : 'Difference of opinion with AI'}
        </button>
        {!views[0].latest && <span className="cc-status">Needs a concall read for {symbol} first — see the Concall tab.</span>}
        {views[0].latest && !views.slice(1).some((v) => v.latest) && !views.slice(1).some((v) => v.loading) && (
          <span className="cc-status">Pick a competitor with a read on file.</span>
        )}
        {note && <span className="cc-status">{note}</span>}
      </div>
      {result && (
        <>
          <div className="cc-section-head">
            <h4>Difference of opinion</h4>
            <span className="hint">latest calls and the four quarters before them</span>
          </div>
          {result.read && <p className="cc-lead">{result.read}</p>}
          <div className="cc-issues">
            <div className="cc-card">
              <div className="cc-k">Industry-wide — {industryLabel}</div>
              {result.industryIssues.length ? result.industryIssues.map((line) => <p key={line} className="cc-li">{line}</p>) : <p className="cc-li">Nothing here showed up on both sides.</p>}
            </div>
            <div className="cc-card">
              <div className="cc-k">Only {symbol}</div>
              {result.companyOnly.length ? result.companyOnly.map((line) => <p key={line} className="cc-li">{line}</p>) : <p className="cc-li">No company-only point.</p>}
            </div>
            <div className="cc-card">
              <div className="cc-k">Only competitors</div>
              {result.competitorOnly.length ? result.competitorOnly.map((line) => <p key={line} className="cc-li">{line}</p>) : <p className="cc-li">No competitor-only point.</p>}
            </div>
          </div>
        </>
      )}
    </div>
  );
}

export default function ConcallPanel({
  symbol,
  compact = false,
  peers = [],
  industry = null,
  sector = null,
  onOpen,
}: {
  symbol: string;
  compact?: boolean;
  peers?: PeerInfo[];
  industry?: string | null;
  sector?: string | null;
  onOpen?: () => void;
}) {
  const [entry, setEntry] = useState<ConcallEntry | null | undefined>(undefined);
  const [docs, setDocs] = useState<DocumentsSnapshot | null | undefined>(undefined);
  const [pick, setPick] = useState(0);
  const [view, setView] = useState<'call' | 'versus' | 'docs'>('call');
  const [swotOpen, setSwotOpen] = useState(false);
  const [summaryCall, setSummaryCall] = useState<ConcallBrief | null>(null);
  const [reads, setReads] = useState<Record<string, AiBrief>>({});
  const [phase, setPhase] = useState<Record<string, 'reading' | 'ready' | 'filing' | 'cool'>>({});
  const [annTab, setAnnTab] = useState<'recent' | 'important' | 'search' | 'all'>('recent');
  const [annQuery, setAnnQuery] = useState('');

  useEffect(() => {
    let live = true;
    setEntry(undefined);
    setPick(0);
    setView('call');
    setSwotOpen(false);
    setSummaryCall(null);
    setAnnTab('recent');
    setAnnQuery('');
    setDocs(undefined);
    loadDocuments(symbol)
      .then((row) => { if (live) setDocs(row); })
      .catch(() => { if (live) setDocs(null); });
    loadConcall(symbol).then((row) => {
      if (!live) return;
      setEntry(row);
      const rowCalls = row ? callsOf(row) : [];
      // A freshly listed quarter can be an empty presentation/transcript row
      // ahead of a readable quarter. Open the latest readable call instead of
      // an empty placeholder, while keeping every chip selectable.
      const firstReadable = rowCalls.findIndex((item) => usable(item));
      if (firstReadable > 0) setPick(firstReadable);
      // No call rows means the Concall and Versus tabs have nothing to show;
      // land on Documents, which still carries the filings.
      if (row && !rowCalls.length) setView('docs');
    });
    return () => { live = false; };
  }, [symbol]);

  const calls = entry ? callsOf(entry) : [];
  const safePick = calls.length ? Math.min(pick, calls.length - 1) : 0;
  const call = calls[safePick] ?? null;
  const ai = call?.url ? reads[call.url] ?? cachedRead(call.url) ?? undefined : undefined;
  const shown = call ? withRead(call, ai) : null;
  const phaseNow = call?.url ? phase[call.url] : undefined;
  const structured = isStructuredCall(shown);
  const sourceBadge = shown ? sourceBadgeOf(shown) : null;
  const callLinks = call ? resolveCallLinks(call, docs, entry?.announcements) : null;
  const shownOrigin = shown?.origin ?? shown?.source;
  const structuredIsAi = shownOrigin === 'stockanalysis' || shownOrigin === 'openrouter' || shownOrigin === 'ai';
  // Where the tone chip's value came from: the stored nightly keyword score,
  // a stored summary, or a free-AI read made this session.
  const toneSource = ai ? 'AI read' : structured ? (structuredIsAi ? 'AI summary' : 'filing extract') : 'keyword heuristic';

  // Reading is opt-in. Firing this on render burned the free provider's quota
  // before anyone had asked for a summary, and left a cooldown notice on
  // screen for the next visitor. Cached reads are still hydrated here, so a
  // transcript read earlier in the session shows without a second request.
  // Takes a raw url so the Documents tab can read an annual report the same
  // way it reads a transcript.
  const runRead = (url: string, excerpt: string): void => {
    if (!url || phase[url] === 'reading') return;
    setPhase((prev) => ({ ...prev, [url]: 'reading' }));
    readCall(url, excerpt).then((out) => {
      if (out.ok) {
        setReads((prev) => ({ ...prev, [url]: out.brief }));
        setPhase((prev) => ({ ...prev, [url]: 'ready' }));
      } else {
        setPhase((prev) => ({ ...prev, [url]: out.reason === 'cool' ? 'cool' : 'filing' }));
      }
    });
  };

  useEffect(() => {
    if (!call?.url) return;
    const known = cachedRead(call.url);
    if (!known) return;
    setReads((prev) => (prev[call.url] ? prev : { ...prev, [call.url]: known }));
    setPhase((prev) => (prev[call.url] ? prev : { ...prev, [call.url]: 'ready' }));
  }, [call]);

  useEffect(() => {
    setSwotOpen(false);
    setSummaryCall(null);
  }, [safePick, symbol]);

  if (entry === undefined) {
    if (compact) return null;
    return <div className="panel"><div className="empty">Loading the concall read…</div></div>;
  }

  if (!entry) {
    if (compact) return null;
    return (
      <div className="panel">
        <div className="panel-title"><h3>Concalls</h3></div>
        <div className="empty">
          No concall is on file for {symbol} yet. The scheduled read fills this section company by company.
        </div>
      </div>
    );
  }

  // Provenance of what is on screen: which source produced the summary shown
  // below (AI read, filing extract, or a read that is still running).
  const status = phaseNow === 'reading'
    ? 'Reading the transcript with free AI…'
    : phaseNow === 'cool'
      ? 'Free AI is cooling down. The filing extract stays on screen.'
      : phaseNow === 'filing'
        ? 'Free AI did not answer. This is the filing extract.'
        : ai?.from === 'transcript'
          ? 'Free AI read of the transcript.'
          : ai?.from === 'extract'
            ? 'Free AI read of the filing extract. The transcript file did not open.'
            : '';

  if (compact) {
    if (!call || !shown) return null;
    const lead = isUsableSummary(shown.summary) ? shown.summary : call.summary;
    if (!isUsableSummary(lead) && phaseNow !== 'reading') {
      return (
        <div className="panel reveal" style={{ marginBottom: 16 }}>
          <div className="panel-title">
            <h3>Concall · {callLabel(shown)}</h3>
          </div>
          <div className="empty cc-empty-fetch">
            <div>This call is listed. The transcript has not been read yet.</div>
            <button className="btn primary" type="button" onClick={() => runRead(call.url, excerptOf(call))}>
              Fetch transcript
            </button>
          </div>
          {onOpen && <button className="btn slim" type="button" onClick={onOpen}>Open concalls</button>}
        </div>
      );
    }
    if (!isUsableSummary(lead)) return null;
    return (
      <div className="panel reveal" style={{ marginBottom: 16 }}>
        <div className="panel-title">
          <h3>Concall · {callLabel(shown)}</h3>
          <span className="cc-tone" style={{ color: toneColor(shown.tone) }} title={structured ? 'Tone of the structured summary.' : ai ? 'Classified by the free AI read of this call.' : 'Classified from keywords in the call text, not by AI.'}>tone ({toneSource}): {shown.tone}</span>
        </div>
        {sourceBadge && <div className="hint cc-meta"><span className={`cc-badge ${sourceBadge.kind}`} title="AI-generated summary from the earnings call transcript">{sourceBadge.label}</span></div>}
        <p className="cc-lead">{lead}</p>
        {status && <div className="cc-status" style={{ marginTop: -4, marginBottom: 8 }}>{status}</div>}
        {onOpen && <button className="btn slim" type="button" onClick={onOpen}>Open concalls</button>}
      </div>
    );
  }

  // Documents tab inputs: filings newest-first, then filtered per sub-tab.
  const anns = [...(entry.announcements ?? [])].sort((a, b) => (b.date ?? '').localeCompare(a.date ?? ''));
  const annList = annTab === 'important'
    ? anns.filter((a) => importantAnnouncement(a.title))
    : annTab === 'search'
      ? anns.filter((a) => `${a.title} ${a.summary ?? ''}`.toLowerCase().includes(annQuery.trim().toLowerCase()))
      : annTab === 'recent' ? anns.slice(0, 6) : anns;

  // Annual report: the nightly read's summary when it has one, otherwise a
  // click-to-read through the same free AI path as a transcript.
  const annual = entry.annual;
  const annualBrief = annual ? reads[annual.url] ?? cachedRead(annual.url) ?? undefined : undefined;
  const annualStored = annual && isUsableSummary(annual.summary) ? annual : null;
  const annualSummary = annualStored?.summary || annualBrief?.summary || '';
  const annualHighlights = annualStored?.highlights?.length ? annualStored.highlights : annualBrief?.highlights ?? [];
  const annualPhase = annual ? phase[annual.url] : undefined;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <div className="cc-views">
        <button type="button" className={view === 'call' ? 'on' : ''} onClick={() => setView('call')}>Concall</button>
        <button type="button" className={view === 'versus' ? 'on' : ''} onClick={() => setView('versus')}>Vs competitors</button>
        <button type="button" className={view === 'docs' ? 'on' : ''} onClick={() => setView('docs')}>Documents</button>
      </div>

      {view === 'call' && (call && shown ? (
        <div className="panel">
          <div className="cc-quarters">
            {calls.map((c, i) => (
              <button
                key={`${c.url}-${i}`}
                type="button"
                className={i === safePick ? 'on' : ''}
                title={c.eventDate ? when(c.eventDate) : c.period ?? undefined}
                onClick={() => setPick(i)}
              >
                {callLabel(c)}
              </button>
            ))}
          </div>
          <div className="panel-title">
            <h3>Concall · {callLabel(shown)}</h3>
            {isUsableSummary(shown.summary) ? <span className="cc-tone" style={{ color: toneColor(shown.tone) }} title={structured ? 'Tone of the structured summary.' : ai ? 'Classified by the free AI read of this call.' : 'Classified from keywords in the call text, not by AI.'}>tone ({toneSource}): {shown.tone}</span> : null}
          </div>
          <div className="hint cc-meta">
            {shown.eventDate && <span>Call {when(shown.eventDate)}</span>}
            {shown.quarter && shown.period && <span>{shown.period}</span>}
            {sourceBadge && (
              <span className={`cc-badge ${sourceBadge.kind}`} title="AI-generated summary from the earnings call transcript">{sourceBadge.label}</span>
            )}
            {shown.kind === 'presentation' && <span>Read from the investor presentation — transcript not filed</span>}
            {entry.readAt && <span>Updated {when(entry.readAt)}</span>}
          </div>
          {isUsableSummary(shown.summary) ? <p className="cc-lead">{shown.summary}</p> : (
            <div className="empty cc-empty-fetch">
              <div>{phaseNow === 'reading' ? 'Reading the transcript…' : 'This call is listed. The transcript has not been read yet.'}</div>
              {phaseNow !== 'reading' && (
                <button className="btn primary" type="button" onClick={() => runRead(call.url, excerptOf(call))}>
                  Fetch transcript
                </button>
              )}
            </div>
          )}
          {status && <div className="cc-status" style={{ marginBottom: 10 }}>{status}</div>}
          {structured && isUsableSummary(shown.summary) ? (
            <StructuredSections sections={shown.sections} />
          ) : (
            <>
              {shown.highlights.length > 0 && isUsableSummary(shown.summary) && (
                <ul style={{ margin: '0 0 8px', paddingLeft: 18 }}>
                  {shown.highlights.map((h) => <li key={h} className="cc-li">{h}</li>)}
                </ul>
              )}
              {isUsableSummary(shown.summary) && (
                <>
                  <BriefSection title="Financial highlights" hint="from the call" lines={shown.financials} />
                  <BriefSection title="Outlook and guidance" hint="from the call" lines={shown.outlook} />
                  <BriefSection title="Risks and watch-outs" hint="from the call" lines={shown.risks} />
                </>
              )}
            </>
          )}
          <div className="cc-actions">
            {!structured && (
              <button className="btn slim" type="button" onClick={() => setSwotOpen((open) => !open)} disabled={!shown.swot}>
                {swotOpen ? 'Hide SWOT' : 'Show SWOT'}
              </button>
            )}
            {!structured && isUsableSummary(shown.summary) && !ai && phaseNow !== 'reading' && (
              <button className="btn slim" type="button" onClick={() => runRead(call.url, excerptOf(call))}>AI Summary</button>
            )}
            {structured && isUsableSummary(shown.summary) && (
              <button className="btn slim" type="button" onClick={() => setSummaryCall(shown)}>
                Summary
              </button>
            )}
            {callLinks?.slides && (
              <a className="btn slim" href={callLinks.slides} target="_blank" rel="noopener noreferrer">Slides</a>
            )}
            {callLinks?.report && (
              <a className="btn slim" href={callLinks.report} target="_blank" rel="noopener noreferrer">Quarterly report</a>
            )}
            {callLinks?.transcript && (
              <a className="btn slim" href={callLinks.transcript} target="_blank" rel="noopener noreferrer">Full transcript</a>
            )}
            {callLinks?.rec && (
              <a className="btn slim" href={callLinks.rec} target="_blank" rel="noopener noreferrer">Recording</a>
            )}
          </div>
          {!structured && swotOpen && shown.swot && <SwotGrid swot={shown.swot} />}
        </div>
      ) : (
        <div className="panel">
          <div className="panel-title"><h3>Concalls</h3></div>
          <div className="empty">
            {entry.checkedAt
              ? `Checked ${when(entry.checkedAt)}. No concall is on file for ${symbol} yet.`
              : `No concall is on file for ${symbol} yet. The scheduled read fills this section company by company.`}
          </div>
        </div>
      ))}

      {view === 'versus' && (
        <Versus symbol={symbol} name={entry.name} calls={calls} peers={peers} reads={reads} industry={industry} sector={sector} docs={docs} announcements={entry.announcements} />
      )}

      {view === 'docs' && (
        <>
          <div className="panel">
            <div className="panel-title">
              <h3>Announcements</h3>
              <span className="hint">as filed with the exchange</span>
            </div>
            <div className="cc-quarters">
              {(['recent', 'important', 'search', 'all'] as const).map((t) => (
                <button key={t} type="button" className={annTab === t ? 'on' : ''} onClick={() => setAnnTab(t)}>
                  {t === 'recent' ? 'Recent' : t === 'important' ? 'Important' : t === 'search' ? 'Search' : 'All'}
                </button>
              ))}
            </div>
            {annTab === 'search' && (
              <input
                className="ts-search"
                type="search"
                value={annQuery}
                onChange={(e) => setAnnQuery(e.target.value)}
                placeholder="Filter announcements…"
                style={{ margin: '10px 0 4px', maxWidth: 320 }}
              />
            )}
            {annList.length ? annList.map((a) => (
              <div key={a.url} className="news-art">
                <a href={a.url} target="_blank" rel="noopener noreferrer">{a.title}</a>
                <div className="news-meta"><span>{when(a.date)}</span></div>
                {a.summary && a.summary !== a.title && <p className="cc-li" style={{ marginTop: 4 }}>{a.summary}</p>}
              </div>
            )) : (
              <div className="empty">
                {annTab === 'important'
                  ? 'No material announcement in the stored window.'
                  : annTab === 'search'
                    ? 'No announcement matches that text.'
                    : 'No recent announcements listed.'}
              </div>
            )}
          </div>

          <div className="report-grid">
            <div className="report-card">
              <div className="report-head">Annual report {annual?.year ?? ''}</div>
              {annual ? (
                <>
                  <a className="report-link" href={annual.url} target="_blank" rel="noopener noreferrer">
                    <span className="rep-dot" />{annual.label}
                  </a>
                  {annualSummary ? (
                    <>
                      <p className="cc-li" style={{ marginTop: 8 }}>{annualSummary}</p>
                      {annualHighlights.length > 0 && (
                        <ul style={{ margin: '6px 0 0', paddingLeft: 18 }}>
                          {annualHighlights.map((h) => <li key={h} className="cc-li">{h}</li>)}
                        </ul>
                      )}
                    </>
                  ) : (
                    <div className="cc-actions" style={{ marginTop: 8 }}>
                      <button
                        className="btn slim"
                        type="button"
                        disabled={annualPhase === 'reading'}
                        onClick={() => runRead(annual.url, [annual.summary, ...annual.highlights].filter(Boolean).join('\n'))}
                      >
                        {annualPhase === 'reading' ? 'Reading…' : 'AI Summary'}
                      </button>
                      {annualPhase === 'cool' && <span className="cc-status">Free AI is cooling down. Try again shortly.</span>}
                      {annualPhase === 'filing' && <span className="cc-status">No summary came back for this file.</span>}
                    </div>
                  )}
                </>
              ) : <div className="dim" style={{ fontSize: 12 }}>No annual report on file yet.</div>}
            </div>
            <div className="report-card">
              <div className="report-head">Credit rating</div>
              {entry.rating ? (
                <>
                  <p className="cc-li">
                    <b style={{ color: entry.rating.action === 'downgraded' ? 'var(--down)' : entry.rating.action === 'upgraded' ? 'var(--up)' : 'inherit' }}>
                      {entry.rating.action}
                    </b>
                    {entry.rating.date ? ` · ${when(entry.rating.date)}` : ''}
                    {entry.rating.summary ? ` — ${entry.rating.summary}` : ''}
                  </p>
                  <a className="report-link" href={entry.rating.url} target="_blank" rel="noopener noreferrer">
                    <span className="rep-dot" />{entry.rating.label}
                  </a>
                </>
              ) : <div className="dim" style={{ fontSize: 12 }}>No credit rating on file.</div>}
            </div>
          </div>

          <div className="panel">
            <div className="panel-title">
              <h3>Concall</h3>
              <span className="hint">transcript · AI summary · deck · recording</span>
            </div>
            {calls.length ? (
              <div className="cc-table-wrap">
                <table className="cc-table">
                  <thead>
                    <tr>
                      <th>Call</th>
                      <th>When</th>
                      <th>Files</th>
                      <th>Summary</th>
                    </tr>
                  </thead>
                  <tbody>
                    {calls.map((c, i) => {
                      const brief = reads[c.url] ?? cachedRead(c.url) ?? undefined;
                      const done = isUsableSummary(c.summary) || Boolean(brief);
                      const reading = phase[c.url] === 'reading';
                      const structuredCall =
                        isStructuredCall(c) ||
                        ((c.source === 'stockanalysis' || c.origin === 'stockanalysis') && isUsableSummary(c.summary));
                      const rowLinks = resolveCallLinks(c, docs, entry.announcements);
                      const files: { href: string; label: string }[] = [];
                      if (rowLinks.transcript) files.push({ href: rowLinks.transcript, label: 'Transcript' });
                      if (rowLinks.slides) files.push({ href: rowLinks.slides, label: 'PPT' });
                      if (rowLinks.report && rowLinks.report !== rowLinks.slides) files.push({ href: rowLinks.report, label: 'Report' });
                      if (rowLinks.rec) files.push({ href: rowLinks.rec, label: 'REC' });
                      return (
                        <tr key={`${c.url}-${i}`}>
                          <td>{callLabel(c)}</td>
                          <td className="mono">{when(c.eventDate)}</td>
                          <td>
                            {files.map((f, idx) => (
                              <span key={`${f.label}-${f.href}`}>
                                {idx > 0 && ' · '}
                                <a href={f.href} target="_blank" rel="noopener noreferrer">{f.label}</a>
                              </span>
                            ))}
                            {structuredCall && (
                              <>
                                {files.length > 0 && ' · '}
                                <button
                                  type="button"
                                  className="cc-link-btn"
                                  onClick={() => setSummaryCall(withRead(c, brief))}
                                >
                                  Summary
                                </button>
                              </>
                            )}
                            {!files.length && !structuredCall && <span className="dim">No official link on file</span>}
                          </td>
                          <td>
                            <button
                              className="btn slim"
                              type="button"
                              disabled={reading}
                              onClick={() => {
                                setPick(i);
                                setView('call');
                                if (!done) runRead(c.url, excerptOf(c));
                              }}
                            >
                              {reading ? 'Reading…' : done ? 'View summary' : 'AI Summary'}
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="empty">No concall row is on file for {symbol} yet.</div>
            )}
          </div>

          <div className="panel">
            <div className="panel-title">
              <h3>How the filing moved the price</h3>
              <span className="hint">close vs prior close · excess is versus Nifty</span>
            </div>
            <ImpactTable rows={entry.impacts ?? []} docs={docs} calls={calls} />
          </div>
          <div className="panel">
            <div className="panel-title">
              <h3>News that lines up</h3>
              <span className="hint">same themes as the call</span>
            </div>
            {entry.newsMatches?.length ? entry.newsMatches.map((n) => (
              <div key={n.url} className="news-art">
                <a href={n.url} target="_blank" rel="noopener noreferrer">{n.title}</a>
                <div className="news-meta">
                  <span>{n.aroundFiling ? 'around the filing' : 'later headline'}</span>
                  {n.overlap && <span>overlap {n.overlap}</span>}
                </div>
              </div>
            )) : <div className="empty">No stored headline shares a distinctive phrase with this call.</div>}
          </div>
        </>
      )}
      <SummaryModal
        call={summaryCall}
        symbol={symbol}
        links={summaryCall ? resolveCallLinks(summaryCall, docs, entry?.announcements) : null}
        onClose={() => setSummaryCall(null)}
      />
    </div>
  );
}
