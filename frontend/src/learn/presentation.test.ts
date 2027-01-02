import assert from 'node:assert/strict';
import { LEARNING_PATHS, MODULES, flatChapters } from './curriculum.ts';
import {
  activeFilterBannerText,
  audienceLabel,
  bookmarkLabel,
  chapterCountLabel,
  checkYourselfInstruction,
  checkYourselfLabel,
  completionNote,
  continueActionLabel,
  courseLeadText,
  formatDuration,
  formatOutcome,
  moduleCountLabel,
  moduleLiveStatus,
  moduleMetadataText,
  pathMetadataText,
  progressSummaryText,
  questionCountLabel,
  quizResultMessage,
  searchEmptyText,
  searchResultSummary,
  skimNoteText,
  takeawaysHeading,
} from './presentation.ts';

function cleanCopy(text: string): void {
  assert.ok(!text.includes('→'), `no decorative arrow in copy: ${text}`);
  assert.ok(!text.includes('—'), `no em dash in new copy: ${text}`);
  assert.ok(!text.includes('  '), `no double spaces in copy: ${text}`);
  assert.ok(!/Keep going/.test(text), `no gamified keep-going badge copy: ${text}`);
}

// Duration formatting: figures with tabular spacing, no prose bloat.
assert.equal(formatDuration(0), '0 min');
assert.equal(formatDuration(45), '45 min');
assert.equal(formatDuration(60), '1h');
assert.equal(formatDuration(65), '1h 5m');
assert.equal(formatDuration(910), '15h 10m');
assert.equal(formatDuration(80), '1h 20m');
assert.equal(formatDuration(-5), '0 min');

// Count pluralization: exact for 0, 1, 2, 3, 5.
assert.deepEqual([0, 1, 2, 3, 5].map(questionCountLabel), [
  '0 questions',
  '1 question',
  '2 questions',
  '3 questions',
  '5 questions',
]);
assert.deepEqual([0, 1, 2, 3, 5].map(chapterCountLabel), [
  '0 chapters',
  '1 chapter',
  '2 chapters',
  '3 chapters',
  '5 chapters',
]);
assert.deepEqual([0, 1, 2, 3, 5].map(moduleCountLabel), [
  '0 modules',
  '1 module',
  '2 modules',
  '3 modules',
  '5 modules',
]);

// Key takeaways heading is truthful regardless of takeaway count (curriculum has both 3 and 4).
for (const count of [0, 1, 3, 4, 7]) {
  const heading = takeawaysHeading(count);
  assert.equal(heading, 'Key takeaways');
  assert.ok(!/four|three/i.test(heading), `heading must not hardcode a count: ${heading}`);
}
const threeTakeawayChapters = flatChapters().filter((hit) => hit.chapter.takeaways.length === 3);
assert.ok(threeTakeawayChapters.length > 0, 'curriculum really contains 3-takeaway chapters');
for (const hit of threeTakeawayChapters) {
  assert.doesNotMatch(takeawaysHeading(hit.chapter.takeaways.length), /four/i);
}
for (const mod of MODULES) {
  for (const ch of mod.chapters) {
    assert.equal(takeawaysHeading(ch.takeaways.length), 'Key takeaways');
    assert.doesNotMatch(checkYourselfLabel(ch.quiz.length), /exam|score|certification|quiz/i);
  }
}

// Check yourself canonical domain term and truthful instruction for any question count.
for (const count of [0, 1, 2, 3, 5]) {
  assert.equal(checkYourselfLabel(count), 'Check yourself');
  const note = checkYourselfInstruction(count);
  assert.ok(
    note.startsWith('Answer every question correctly to complete this chapter.'),
    `instruction states the completion rule for ${count}: ${note}`,
  );
  assert.doesNotMatch(note, /all three|all four|three questions/i);
  cleanCopy(note);
}

// Completion and quiz result copy matches CONTEXT.md Check yourself semantics.
assert.match(completionNote(false), /skimmed/);
assert.match(completionNote(false), /Check yourself/);
assert.match(completionNote(true), /complete/);
for (const note of [completionNote(false), completionNote(true)]) cleanCopy(note);

assert.equal(quizResultMessage(true, 3, 3), 'Chapter complete. You answered every question correctly.');
assert.match(quizResultMessage(false, 3, 3), /Not yet\./);
assert.match(quizResultMessage(false, 1, 3), /Choose an answer/);
assert.match(quizResultMessage(false, 0, 2), /Choose an answer/);
for (const msg of [
  quizResultMessage(true, 3, 3),
  quizResultMessage(false, 3, 3),
  quizResultMessage(false, 1, 3),
  quizResultMessage(false, 0, 2),
]) {
  assert.doesNotMatch(msg, /Quiz passed|—/);
  cleanCopy(msg);
}

// Audience labels: real LEARNING_PATHS are already sentence case; ALL-CAPS legacy strings normalize cleanly.
const expectedAudiences = ['First 2–3 weeks', 'After the basics', 'Active learners', 'Proceed slowly'];
assert.equal(LEARNING_PATHS.length, expectedAudiences.length);
LEARNING_PATHS.forEach((path, index) => {
  const label = audienceLabel(path.audience);
  assert.equal(label, expectedAudiences[index], `${path.slug} audience label`);
  assert.equal(audienceLabel(label), label, 'audienceLabel is idempotent');
  assert.equal(audienceLabel(path.audience.toUpperCase()), label, `uppercase ${path.audience} normalizes`);
});
assert.equal(audienceLabel('FIRST 2–3 WEEKS'), 'First 2–3 weeks');
assert.equal(audienceLabel('  active   learners '), 'Active learners');
assert.equal(audienceLabel(''), '');

// Metadata labels: plain sentence-case text with middot separators, never arrows or double spaces.
assert.equal(moduleMetadataText('Beginner', 9, 80), 'Beginner · 9 chapters · 1h 20m');
assert.equal(moduleMetadataText('Beginner', 1, 45), 'Beginner · 1 chapter · 45 min');
assert.equal(moduleMetadataText('Intermediate', 0, 0), 'Intermediate · 0 chapters · 0 min');
cleanCopy(moduleMetadataText('Advanced', 8, 97));
assert.equal(pathMetadataText('First 2–3 weeks', 4, 328), 'First 2–3 weeks · 4 modules · 5h 28m');
assert.equal(pathMetadataText('FIRST 2–3 WEEKS', 1, 80), 'First 2–3 weeks · 1 module · 1h 20m');
cleanCopy(pathMetadataText('FIRST 2–3 WEEKS', 4, 328));

// Progress summary strip: human sentence at 0, plain count when >0, skim note only when >0.
assert.equal(progressSummaryText(0, 89), '0 chapters passed. You can read in any order.');
assert.equal(progressSummaryText(5, 89), '5 of 89 chapters passed.');
assert.equal(progressSummaryText(1, 1), '1 of 1 chapter passed.');
assert.ok(!progressSummaryText(0, 89).includes('skimmed'), 'no skim jargon at zero skimmed');
assert.equal(skimNoteText(0), '');
assert.equal(skimNoteText(1), '1 chapter marked as read so far.');
assert.equal(skimNoteText(3), '3 chapters marked as read so far.');
cleanCopy(progressSummaryText(0, 89));
cleanCopy(progressSummaryText(12, 89));
cleanCopy(skimNoteText(2));

// Primary progress action: Start course at 0, Continue: <chapter> when returning.
assert.equal(continueActionLabel(0, 'Why prices move'), 'Start course');
assert.equal(continueActionLabel(7, 'Why prices move'), 'Continue: Why prices move');
cleanCopy(continueActionLabel(0, 'Why prices move'));
cleanCopy(continueActionLabel(7, 'Why prices move'));

// Course lead prose: folds catalogue totals into one sentence, device rather than browser framing.
const lead = courseLeadText(11, 89, 267);
assert.equal(
  lead,
  '11 modules, 89 chapters and 267 practice checks for Indian markets, from price formation to risk and backtesting. Your progress is saved on this device.',
);
assert.ok(!/browser|Varsity|terminal/i.test(lead));
cleanCopy(lead);

// Path/module filter summaries and live-region announcements.
assert.equal(activeFilterBannerText(4, 'Start here', 'All'), 'Showing 4 modules from Start here');
assert.equal(activeFilterBannerText(1, 'Start here', 'All'), 'Showing 1 module from Start here');
assert.equal(activeFilterBannerText(5, null, 'Beginner'), 'Showing 5 modules at Beginner level');
assert.equal(activeFilterBannerText(1, null, 'Advanced'), 'Showing 1 module at Advanced level');
assert.equal(moduleLiveStatus(4, 11, 'Start here'), 'Showing 4 of 11 modules from Start here');
assert.equal(moduleLiveStatus(11, 11), 'Showing 11 of 11 modules');
assert.equal(moduleLiveStatus(1, 11), 'Showing 1 of 11 modules');
for (const text of [
  activeFilterBannerText(4, 'Start here', 'All'),
  activeFilterBannerText(5, null, 'Beginner'),
  moduleLiveStatus(4, 11, 'Start here'),
  moduleLiveStatus(11, 11),
]) {
  cleanCopy(text);
}

// Search summary and empty state: plain counts, helpful one-sentence empty state.
assert.equal(searchResultSummary(6), '6 chapters found');
assert.equal(searchResultSummary(1), '1 chapter found');
assert.equal(searchResultSummary(0), '0 chapters found');
assert.equal(searchEmptyText('xyz'), 'No chapters match "xyz". Try a broader term.');
assert.equal(searchEmptyText('  theta  '), 'No chapters match "theta". Try a broader term.');
cleanCopy(searchEmptyText('xyz'));

// Bookmark toggle labels pair with the single-weight SVG icon.
assert.equal(bookmarkLabel(false), 'Bookmark');
assert.equal(bookmarkLabel(true), 'Bookmarked');

// Module outcomes compose after "By the end, you can" for both imperative and "You can ..." source strings.
assert.equal(formatOutcome('Trace one order from click to settlement.'), 'trace one order from click to settlement.');
assert.equal(formatOutcome("You can open a company's filings."), "open a company's filings.");
assert.equal(formatOutcome('NSE margin rules apply.'), 'NSE margin rules apply.');
for (const mod of MODULES) {
  const phrase = formatOutcome(mod.outcome);
  assert.ok(!/^you can\b/i.test(phrase), `strips leading "You can" for ${mod.slug}`);
  assert.doesNotMatch(phrase, /^You can\b/, `lowercases verb for ${mod.slug}`);
}
