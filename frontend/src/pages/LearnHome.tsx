import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  LEARNING_PATHS,
  MODULES,
  chapterKey,
  curriculumTotals,
  findChapter,
  flatChapters,
  moduleMinutes,
  searchChapters,
} from '../learn/curriculum';
import { quizPassed, useLearn } from '../learn/progress';
import type { Level } from '../learn/types';
import { LearnBar } from '../learn/view';
import {
  activeFilterBannerText,
  chapterCountLabel,
  continueActionLabel,
  courseLeadText,
  formatDuration,
  moduleLiveStatus,
  pathMetadataText,
  progressSummaryText,
  searchEmptyText,
  searchResultSummary,
  skimNoteText,
} from '../learn/presentation';
import { cls } from '../format';

const FILTERS: Array<Level | 'All'> = ['All', 'Beginner', 'Intermediate', 'Advanced'];

export default function LearnHome() {
  const read = useLearn((s) => s.read);
  const picks = useLearn((s) => s.picks);
  const bookmarks = useLearn((s) => s.bookmarks);
  const last = useLearn((s) => s.last);
  const reset = useLearn((s) => s.reset);
  const [filter, setFilter] = useState<Level | 'All'>('All');
  const [pathSlug, setPathSlug] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [confirmReset, setConfirmReset] = useState(false);
  const [liveText, setLiveText] = useState('');

  const moduleHeadingRef = useRef<HTMLHeadingElement>(null);
  const totals = useMemo(() => curriculumTotals(), []);
  const flat = useMemo(() => flatChapters(), []);

  const isPassed = (moduleSlug: string, chapterSlug: string, answers: number[]) =>
    quizPassed(picks, chapterKey(moduleSlug, chapterSlug), answers);

  const done = flat.filter((hit) => isPassed(hit.module.slug, hit.chapter.slug, hit.chapter.quiz.map((q) => q.answer))).length;
  const skimmed = flat.filter((hit) => read[chapterKey(hit.module.slug, hit.chapter.slug)]).length;
  const lastHit = last ? findChapter(last.split('/')[0], last.split('/')[1]) : undefined;
  const continueHit =
    (lastHit && !isPassed(lastHit.module.slug, lastHit.chapter.slug, lastHit.chapter.quiz.map((q) => q.answer)) ? lastHit : undefined) ??
    flat.find((hit) => !isPassed(hit.module.slug, hit.chapter.slug, hit.chapter.quiz.map((q) => q.answer))) ??
    flat[0];

  const path = LEARNING_PATHS.find((item) => item.slug === pathSlug) ?? null;
  const visibleModules = MODULES.filter((mod) => {
    if (filter !== 'All' && mod.level !== filter) return false;
    if (path && !path.moduleSlugs.includes(mod.slug)) return false;
    return true;
  });

  const trimmedQuery = query.trim();
  const results = useMemo(() => searchChapters(query), [query]);
  const bookmarked = flat.filter((hit) => bookmarks[chapterKey(hit.module.slug, hit.chapter.slug)]);
  const hasActiveFilter = !!path || filter !== 'All';
  const filterCount = visibleModules.length;

  useEffect(() => {
    setLiveText(moduleLiveStatus(filterCount, MODULES.length, path?.title ?? null));
  }, [filterCount, path?.title]);

  const focusModuleHeading = (scroll: boolean) => {
    requestAnimationFrame(() => {
      const heading = moduleHeadingRef.current;
      if (!heading) return;
      heading.focus({ preventScroll: true });
      if (scroll) heading.scrollIntoView({ block: 'start', behavior: 'auto' });
    });
  };

  const togglePathFilter = (slug: string) => {
    setPathSlug(pathSlug === slug ? null : slug);
    focusModuleHeading(true);
  };

  const clearFilters = () => {
    setPathSlug(null);
    setFilter('All');
    focusModuleHeading(false);
  };

  return (
    <div className="learn learn-home">
      <header className="learn-home-hero">
        <div className="learn-home-copy">
          <h1>Learn</h1>
          <p className="learn-lead">
            {courseLeadText(totals.modules, totals.chapters, totals.questions)}
          </p>
        </div>

        <section className="learn-progress" aria-label="Course progress">
          <p className="learn-progress-summary">{progressSummaryText(done, totals.chapters)}</p>
          <LearnBar done={done} total={totals.chapters} label={`${done} of ${totals.chapters} chapters passed`} />
          {skimmed > 0 && <p className="learn-progress-skim">{skimNoteText(skimmed)}</p>}
          <div className="learn-progress-actions">
            {continueHit && (
              <Link
                to={`/learn/${continueHit.module.slug}/${continueHit.chapter.slug}`}
                className="btn learn-primary learn-continue"
              >
                {continueActionLabel(done, continueHit.chapter.title)}
              </Link>
            )}
            <Link to="/learn/glossary" className="learn-text-link">
              Browse glossary
            </Link>
          </div>
        </section>
      </header>

      <section className="learn-search" aria-label="Search chapters and terms">
        <label htmlFor="learn-search-input">Search chapters and terms</label>
        <input
          id="learn-search-input"
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder='Try "theta", "pledge" or "basis"'
          autoComplete="off"
        />
        {trimmedQuery.length === 1 && (
          <p className="learn-search-note">Type at least 2 letters to search chapters and terms.</p>
        )}
        {trimmedQuery.length >= 2 && (
          <div className="learn-search-results">
            <p className="learn-search-count" aria-live="polite">
              {searchResultSummary(results.length)}
            </p>
            {results.length > 0 ? (
              <ul className="learn-results">
                {results.map((hit) => (
                  <li key={chapterKey(hit.module.slug, hit.chapter.slug)}>
                    <Link
                      to={`/learn/${hit.module.slug}/${hit.chapter.slug}`}
                      className="learn-result"
                    >
                      <span className="learn-result-main">
                        <b>{hit.chapter.title}</b>
                        <small>{hit.module.title}</small>
                      </span>
                      <span className="learn-result-snippet">{hit.snippet}</span>
                      <span className="learn-meta">{hit.chapter.minutes} min</span>
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="learn-empty">
                {searchEmptyText(query)}{' '}
                <Link to="/learn/glossary" className="learn-inline-link">Browse the glossary</Link>
              </p>
            )}
          </div>
        )}
      </section>

      <section className="learn-paths" aria-labelledby="learn-paths-title">
        <div className="learn-section-head">
          <h2 id="learn-paths-title">Learning paths</h2>
          <p>A learning path orders modules from foundation to application. You can open any module directly.</p>
        </div>
        <ul className="learn-path-list">
          {LEARNING_PATHS.map((item) => {
            const first = MODULES.find((mod) => mod.slug === item.moduleSlugs[0]);
            const mins = item.moduleSlugs.reduce(
              (sum, slug) => sum + moduleMinutes(MODULES.find((mod) => mod.slug === slug) ?? MODULES[0]),
              0,
            );
            const active = pathSlug === item.slug;
            return (
              <li key={item.slug} className={cls('learn-path-item', active && 'is-active')}>
                <div className="learn-path-main">
                  <h3>{item.title}</h3>
                  <p className="learn-path-blurb">{item.blurb}</p>
                  <ol className="learn-path-steps" aria-label={`Module sequence for ${item.title}`}>
                    {item.moduleSlugs.map((slug) => {
                      const mod = MODULES.find((entry) => entry.slug === slug);
                      return mod ? (
                        <li key={slug}>
                          <Link to={`/learn/${mod.slug}`}>{mod.title}</Link>
                        </li>
                      ) : null;
                    })}
                  </ol>
                </div>
                <div className="learn-path-side">
                  <p className="learn-path-meta">
                    {pathMetadataText(item.audience, item.moduleSlugs.length, mins)}
                  </p>
                  <div className="learn-path-actions">
                    {first && (
                      <Link to={`/learn/${first.slug}`} className="btn learn-primary learn-path-start">
                        Start first module
                      </Link>
                    )}
                    <button
                      type="button"
                      className={cls('learn-filter-btn', active && 'on')}
                      aria-pressed={active}
                      onClick={() => togglePathFilter(item.slug)}
                    >
                      Filter modules
                    </button>
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      </section>

      {bookmarked.length > 0 && (
        <section className="learn-bookmarks" aria-labelledby="learn-bookmarks-title">
          <h2 id="learn-bookmarks-title">Bookmarked chapters</h2>
          <ul className="learn-bookmark-list">
            {bookmarked.map((hit) => (
              <li key={chapterKey(hit.module.slug, hit.chapter.slug)}>
                <Link to={`/learn/${hit.module.slug}/${hit.chapter.slug}`}>{hit.chapter.title}</Link>
                <span className="learn-meta">{hit.module.title}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="learn-modules-section" aria-labelledby="learn-modules-title">
        <div className="learn-section-head">
          <h2 id="learn-modules-title" tabIndex={-1} ref={moduleHeadingRef}>Modules</h2>
          <p>The Learn course in dependency order, from price formation to risk and systems. Open any module directly.</p>
        </div>

        {hasActiveFilter && (
          <div className="learn-active-filter">
            <span className="learn-active-filter-text">
              {activeFilterBannerText(visibleModules.length, path?.title ?? null, filter)}
            </span>
            <button type="button" className="learn-show-all-btn" onClick={clearFilters}>
              Show all modules
            </button>
          </div>
        )}

        <div className="learn-tools">
          <div className="learn-filters" role="group" aria-label="Filter modules by level">
            {FILTERS.map((level) => (
              <button
                key={level}
                type="button"
                aria-pressed={filter === level}
                className={filter === level ? 'on' : ''}
                onClick={() => setFilter(level)}
              >
                {level}
              </button>
            ))}
          </div>
          <span className="learn-meta">
            {visibleModules.length} of {MODULES.length} modules
          </span>
          {done > 0 && !confirmReset && (
            <button type="button" className="learn-reset" onClick={() => setConfirmReset(true)}>
              Reset progress
            </button>
          )}
          {confirmReset && (
            <span className="learn-reset-confirm">
              Clear progress, answers and bookmarks on this device?
              <button
                type="button"
                onClick={() => {
                  reset();
                  setConfirmReset(false);
                }}
              >
                Clear progress
              </button>
              <button type="button" onClick={() => setConfirmReset(false)}>
                Cancel
              </button>
            </span>
          )}
        </div>

        <p className="sr-only" role="status" aria-live="polite">{liveText}</p>

        {visibleModules.length > 0 ? (
          <ol className="learn-module-list">
            {visibleModules.map((mod) => {
              const n = MODULES.indexOf(mod) + 1;
              const complete = mod.chapters.filter((ch) => isPassed(mod.slug, ch.slug, ch.quiz.map((q) => q.answer))).length;
              const nextChapter =
                mod.chapters.find((ch) => !isPassed(mod.slug, ch.slug, ch.quiz.map((q) => q.answer))) ?? mod.chapters[0];
              const actionLabel =
                complete === 0 ? 'Start module' : complete === mod.chapters.length ? 'Review module' : 'Continue module';
              return (
                <li key={mod.slug} className="learn-module-row">
                  <span className="learn-num" aria-hidden="true">{n}</span>
                  <div className="learn-module-body">
                    <h3 className="learn-row-title">
                      <Link to={`/learn/${mod.slug}`}>{mod.title}</Link>
                    </h3>
                    <p className="learn-module-blurb">{mod.blurb}</p>
                    <p className="learn-module-meta">
                      <span className="learn-level">{mod.level}</span>
                      {' · '}{chapterCountLabel(mod.chapters.length)}
                      {' · '}{formatDuration(moduleMinutes(mod))}
                      {complete > 0 ? ` · ${complete} of ${mod.chapters.length} passed` : ''}
                    </p>
                    {complete > 0 && (
                      <LearnBar
                        done={complete}
                        total={mod.chapters.length}
                        label={`${complete} of ${mod.chapters.length} chapters passed in ${mod.title}`}
                      />
                    )}
                  </div>
                  {nextChapter && (
                    <div className="learn-module-action">
                      <Link to={`/learn/${mod.slug}/${nextChapter.slug}`} className="learn-module-next">
                        {actionLabel}
                        <span className="sr-only">: {mod.title}</span>
                      </Link>
                    </div>
                  )}
                </li>
              );
            })}
          </ol>
        ) : (
          <p className="learn-empty">
            No modules match these filters.{' '}
            <button type="button" className="learn-inline-btn" onClick={clearFilters}>Show all modules</button>
          </p>
        )}
      </section>

      <p className="learn-foot">
        For education only, not investment advice. Rules, charges and taxes change, so verify current exchange circulars
        and tax law before acting.
      </p>
    </div>
  );
}
