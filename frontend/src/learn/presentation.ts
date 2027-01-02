/**
 * Pure presentation and copy helpers for the Learn catalogue and lesson pages.
 * Keeping these pure makes headings, counts and filter announcements testable
 * without a DOM, and guarantees copy matches CONTEXT.md domain vocabulary.
 */

function nonNegativeInt(value: number): number {
  if (!Number.isFinite(value) || value < 0) return 0;
  return Math.round(value);
}

export function formatDuration(minutes: number): string {
  const total = nonNegativeInt(minutes);
  if (total < 60) return `${total} min`;
  const hours = Math.floor(total / 60);
  const rest = total % 60;
  return rest ? `${hours}h ${rest}m` : `${hours}h`;
}

export function chapterCountLabel(count: number): string {
  const n = nonNegativeInt(count);
  return n === 1 ? '1 chapter' : `${n} chapters`;
}

export function moduleCountLabel(count: number): string {
  const n = nonNegativeInt(count);
  return n === 1 ? '1 module' : `${n} modules`;
}

export function questionCountLabel(count: number): string {
  const n = nonNegativeInt(count);
  return n === 1 ? '1 question' : `${n} questions`;
}

/** Timeless editorial heading: never claims "four" for a 3-takeaway chapter. */
export function takeawaysHeading(_count: number): string {
  return 'Key takeaways';
}

/** Canonical CONTEXT.md term for end-of-chapter scenario questions. */
export function checkYourselfLabel(_questionCount: number): string {
  return 'Check yourself';
}

export function checkYourselfInstruction(_questionCount: number): string {
  return 'Answer every question correctly to complete this chapter. Each answer includes an explanation.';
}

export function completionNote(passed: boolean): string {
  return passed
    ? 'You answered every question correctly, so this chapter is complete.'
    : 'Marking read only records that you skimmed the chapter. Answer every Check yourself question correctly to complete it.';
}

export function quizResultMessage(passed: boolean, answered: number, total: number): string {
  if (passed) return 'Chapter complete. You answered every question correctly.';
  if (total > 0 && answered >= total) {
    return 'Not yet. Read the explanations above and try the questions you missed again.';
  }
  return 'Choose an answer for each question to see the explanation.';
}

/**
 * Normalizes legacy ALL-CAPS audience strings to sentence case while leaving
 * already mixed-case strings (and any proper nouns in them) untouched.
 */
export function audienceLabel(audience: string): string {
  const clean = (audience ?? '').trim().replace(/\s+/g, ' ');
  if (!clean) return '';
  const letters = clean.replace(/[^A-Za-z]/g, '');
  if (letters.length > 0 && letters === letters.toUpperCase()) {
    const lower = clean.toLowerCase();
    return lower.charAt(0).toUpperCase() + lower.slice(1);
  }
  return clean.charAt(0).toUpperCase() + clean.slice(1);
}

export function moduleMetadataText(level: string, chapterCount: number, minutes: number): string {
  return [level.trim(), chapterCountLabel(chapterCount), formatDuration(minutes)].filter(Boolean).join(' · ');
}

export function pathMetadataText(audience: string, moduleCount: number, minutes: number): string {
  return [audienceLabel(audience), moduleCountLabel(moduleCount), formatDuration(minutes)]
    .filter(Boolean)
    .join(' · ');
}

export function progressSummaryText(done: number, total: number): string {
  const passed = nonNegativeInt(done);
  const chaptersTotal = nonNegativeInt(total);
  if (passed === 0) return '0 chapters passed. You can read in any order.';
  const unit = chaptersTotal === 1 ? 'chapter' : 'chapters';
  return `${passed} of ${chaptersTotal} ${unit} passed.`;
}

export function skimNoteText(skimmed: number): string {
  const n = nonNegativeInt(skimmed);
  if (n === 0) return '';
  return n === 1 ? '1 chapter marked as read so far.' : `${n} chapters marked as read so far.`;
}

export function continueActionLabel(done: number, chapterTitle?: string): string {
  const title = (chapterTitle ?? '').trim();
  if (nonNegativeInt(done) === 0 || !title) return 'Start course';
  return `Continue: ${title}`;
}

export function courseLeadText(modules: number, chapters: number, questions: number): string {
  return `${nonNegativeInt(modules)} modules, ${nonNegativeInt(chapters)} chapters and ${nonNegativeInt(questions)} practice checks for Indian markets, from price formation to risk and backtesting. Your progress is saved on this device.`;
}

export function activeFilterBannerText(
  count: number,
  pathTitle: string | null = null,
  level: string = 'All',
): string {
  const modules = moduleCountLabel(count);
  if (pathTitle) return `Showing ${modules} from ${pathTitle}`;
  if (level && level !== 'All') return `Showing ${modules} at ${level} level`;
  return `Showing ${modules}`;
}

export function moduleLiveStatus(count: number, total: number, pathTitle: string | null = null): string {
  const base = `Showing ${nonNegativeInt(count)} of ${nonNegativeInt(total)} modules`;
  return pathTitle ? `${base} from ${pathTitle}` : base;
}

export function searchResultSummary(count: number): string {
  const n = nonNegativeInt(count);
  return n === 1 ? '1 chapter found' : `${n} chapters found`;
}

export function searchEmptyText(query: string): string {
  const trimmed = (query ?? '').trim();
  if (!trimmed) return 'No chapters match your search. Try a broader term.';
  return `No chapters match "${trimmed}". Try a broader term.`;
}

export function bookmarkLabel(saved: boolean): string {
  return saved ? 'Bookmarked' : 'Bookmark';
}

/** Normalizes module outcome strings so they read naturally after "By the end, you can". */
export function formatOutcome(outcome: string): string {
  const stripped = (outcome ?? '').trim().replace(/^you can\s+/i, '');
  if (/^[A-Z][a-z]/.test(stripped)) return stripped.charAt(0).toLowerCase() + stripped.slice(1);
  return stripped;
}
