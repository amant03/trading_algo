// Official-link resolution for earnings-call actions.
//
// Stored calls merged from third-party summary feeds can carry stockanalysis.com
// links for the transcript / slides / quarterly report buttons. The documents
// panel on the Overview tab already reads Screener's official filings table,
// which points straight at the exchange/company PDFs. This module maps a call
// to those official links and never returns a stockanalysis.com URL.

export interface OfficialConcallDocLike {
  period?: string | null;
  transcript?: string | null;
  ppt?: string | null;
  rec?: string | null;
  url?: string | null;
  pptUrl?: string | null;
  recUrl?: string | null;
}

export interface AnnouncementLinkLike {
  title?: string | null;
  url?: string | null;
  date?: string | null;
}

export interface OfficialDocsLike {
  concalls?: OfficialConcallDocLike[];
  announcements?:
    | { recent?: AnnouncementLinkLike[]; important?: AnnouncementLinkLike[] }
    | AnnouncementLinkLike[];
}

export interface CallLinkFields {
  url?: string | null;
  officialUrl?: string | null;
  period?: string | null;
  eventDate?: string | null;
  quarter?: string | null;
  pptUrl?: string | null;
  recUrl?: string | null;
  slidesUrl?: string | null;
  reportUrl?: string | null;
  kind?: string | null;
  origin?: string | null;
  source?: string | null;
}

export interface ResolvedCallLinks {
  transcript: string | null;
  slides: string | null;
  report: string | null;
  rec: string | null;
}

const BLOCKED_HOSTS = /(^|\/\/)(?:www\.)?stockanalysis\.com(?:\/|$)/i;

/** True for third-party reader URLs that must never be used as an outbound link. */
export function isThirdPartyConcallUrl(url: string | null | undefined): boolean {
  return Boolean(url && BLOCKED_HOSTS.test(url.trim()));
}

/** Return the URL only when it is a real external official link. */
export function officialLink(url: string | null | undefined): string | null {
  const value = (url ?? '').trim();
  if (!value || isThirdPartyConcallUrl(value)) return null;
  return /^https?:\/\//i.test(value) ? value : null;
}

const MONTHS: Record<string, string> = {
  jan: '01', january: '01',
  feb: '02', february: '02',
  mar: '03', march: '03',
  apr: '04', april: '04',
  may: '05',
  jun: '06', june: '06',
  jul: '07', july: '07',
  aug: '08', august: '08',
  sep: '09', sept: '09', september: '09',
  oct: '10', october: '10',
  nov: '11', november: '11',
  dec: '12', december: '12',
};

/** Normalise "Oct 2026", "October 2026" and ISO dates to a YYYY-MM key. */
export function concallPeriodKey(value: string | null | undefined): string | null {
  const text = (value ?? '').trim();
  if (!text) return null;
  const iso = text.match(/\b((?:19|20)\d{2})-(\d{2})(?:-\d{2})?\b/);
  if (iso) return `${iso[1]}-${iso[2]}`;
  const m = text.match(/\b([A-Za-z]{3,9})\.?\s*[\s,-]\s*((?:19|20)\d{2})\b/);
  if (!m) return null;
  const month = MONTHS[m[1].toLowerCase()];
  return month ? `${m[2]}-${month}` : null;
}

function matchingDoc(
  call: CallLinkFields,
  docs: OfficialDocsLike | null | undefined,
): OfficialConcallDocLike | null {
  const rows = docs?.concalls ?? [];
  if (!rows.length) return null;
  const key = concallPeriodKey(call.period) ?? concallPeriodKey(call.eventDate);
  if (!key) return null;
  return rows.find((doc) => concallPeriodKey(doc.period) === key) ?? null;
}

function flattenAnnouncements(docs: OfficialDocsLike | null | undefined, extra?: AnnouncementLinkLike[]): AnnouncementLinkLike[] {
  const ann = docs?.announcements;
  const fromDocs = Array.isArray(ann)
    ? ann
    : [...(ann?.recent ?? []), ...(ann?.important ?? [])];
  const out: AnnouncementLinkLike[] = [];
  const seen = new Set<string>();
  for (const item of [...fromDocs, ...(extra ?? [])]) {
    const url = officialLink(item?.url);
    if (!url || seen.has(url)) continue;
    seen.add(url);
    out.push({ ...item, url });
  }
  return out;
}

const RESULTS_TITLE =
  /\b(financial results?|results? for (?:the )?(?:quarter|year|half|period)|audited financial|unaudited financial|outcome of (?:the )?board meeting)\b/i;
const NON_RESULTS_TITLE = /\b(transcript|presentation|investor|concall|conference call|audio|recording)\b/i;

function announcementTime(call: CallLinkFields): number {
  const event = call.eventDate ? Date.parse(call.eventDate) : NaN;
  if (Number.isFinite(event)) return event;
  const key = concallPeriodKey(call.period);
  if (!key) return NaN;
  return Date.UTC(Number(key.slice(0, 4)), Number(key.slice(5, 7)) - 1, 28);
}

/** Best official financial-results filing near this call, when Screener has it. */
export function findResultsFiling(
  call: CallLinkFields,
  docs: OfficialDocsLike | null | undefined,
  extra?: AnnouncementLinkLike[],
): string | null {
  const rows = flattenAnnouncements(docs, extra).filter(
    (item) => RESULTS_TITLE.test(item.title ?? '') && !NON_RESULTS_TITLE.test(item.title ?? ''),
  );
  if (!rows.length) return null;
  const target = announcementTime(call);
  if (!Number.isFinite(target)) return rows[0]?.url ?? null;
  let best: { url: string; dist: number } | null = null;
  for (const row of rows) {
    const ts = row.date ? Date.parse(row.date) : NaN;
    if (!Number.isFinite(ts)) continue;
    const dist = Math.abs(ts - target);
    // Results are filed before/around the call; accept up to 75 days either side.
    if (dist > 75 * 86_400_000) continue;
    if (!best || dist < best.dist) best = { url: row.url!, dist };
  }
  return best?.url ?? null;
}

/**
 * Official transcript / slides / quarterly report / recording for one call.
 * Never returns a stockanalysis.com link; unavailable links are null so the
 * UI hides the button rather than sending the reader to a third party.
 */
export function resolveCallLinks(
  call: CallLinkFields,
  docs: OfficialDocsLike | null | undefined,
  extraAnnouncements?: AnnouncementLinkLike[],
): ResolvedCallLinks {
  const doc = matchingDoc(call, docs);
  const direct = officialLink(call.url);
  const presentation = call.kind === 'presentation';
  const transcript = presentation ? null : (direct ?? officialLink(call.officialUrl) ?? officialLink(doc?.transcript));
  const transcriptFinal = transcript ?? officialLink(doc?.transcript);
  const slides =
    officialLink(call.slidesUrl) ??
    officialLink(call.pptUrl) ??
    officialLink(doc?.ppt) ??
    (presentation ? direct : null);
  const report = officialLink(call.reportUrl) ?? findResultsFiling(call, docs, extraAnnouncements) ?? slides;
  const rec = officialLink(call.recUrl) ?? officialLink(doc?.rec);
  return {
    transcript: transcriptFinal,
    slides,
    report,
    rec,
  };
}

/** Resolve an impact-table link (which may carry a stored third-party URL). */
export function resolveImpactLink(
  url: string,
  date: string | null | undefined,
  docs: OfficialDocsLike | null | undefined,
  calls?: CallLinkFields[],
): string | null {
  const direct = officialLink(url);
  if (direct) return direct;
  const match = calls?.find((call) => call.url === url);
  if (match) {
    const links = resolveCallLinks(match, docs);
    if (links.transcript) return links.transcript;
    if (links.report) return links.report;
    if (links.slides) return links.slides;
  }
  const key = concallPeriodKey(date);
  if (key) {
    const doc = docs?.concalls?.find((row) => concallPeriodKey(row.period) === key);
    const official = officialLink(doc?.transcript) ?? officialLink(doc?.ppt);
    if (official) return official;
  }
  return null;
}
