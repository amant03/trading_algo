import { useMemo, useState } from 'react';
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
import { cls } from '../format';

const FILTERS: Array<Level | 'All'> = ['All', 'Beginner', 'Intermediate', 'Advanced'];

function fmtMinutes(minutes: number): string {
  if (minutes < 60) return `${minutes} min`;
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return m ? `${h}h ${m}m` : `${h}h`;
}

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

  const results = useMemo(() => searchChapters(query), [query]);
  const bookmarked = flat.filter((hit) => bookmarks[chapterKey(hit.module.slug, hit.chapter.slug)]);

  return (
    <div className="learn learn-home">
      <header className="learn-home-hero">
        <div className="learn-home-copy">
          <p className="learn-kicker">Learn · {totals.modules} modules · {totals.chapters} chapters</p>
          <h1>
            Learn the market <em>the slow way first.</em>
          </h1>
          <p className="learn-lead">
            Eleven modules from “why a price exists” to spreads, bonds, taxes and backtests — written for Indian
            markets, with worked rupee examples, diagrams and checks you can fail safely. Progress stays in this
            browser.
          </p>
          <div className="learn-hero-stats" aria-label="Course size">
            <span><b>{totals.chapters}</b> chapters</span>
            <span><b>{fmtMinutes(totals.minutes)}</b> of lessons</span>
            <span><b>{totals.questions}</b> checks</span>
            <span><b>{totals.terms}</b> glossary terms</span>
          </div>
        </div>

        <aside className="learn-status" aria-label="Your progress">
          <div className="learn-status-top">
            <span className="learn-status-num">
              <span className="mono">{done}</span>
              <span className="dim"> / {totals.chapters}</span>
            </span>
            <span className="learn-level beginner">Keep going</span>
          </div>
          <div className="learn-meta">chapters passed · {skimmed} skimmed (marked read)</div>
          <LearnBar done={done} total={totals.chapters} label={`${done} of ${totals.chapters} chapters passed`} />
          {continueHit && (
            <Link
              to={`/learn/${continueHit.module.slug}/${continueHit.chapter.slug}`}
              className="btn learn-primary learn-continue"
            >
              {done === 0 ? `Start · ${continueHit.chapter.title}` : `Continue · ${continueHit.chapter.title}`}
            </Link>
          )}
          <Link to="/learn/glossary" className="learn-status-link">
            Browse the glossary →
          </Link>
        </aside>
      </header>

      <div className="learn-search">
        <label htmlFor="learn-search-input">Search chapters and terms</label>
        <input
          id="learn-search-input"
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Try “theta”, “pledge”, “basis”, “index fund”…"
          autoComplete="off"
        />
        {query.trim().length >= 2 && (
          <div className="learn-results" aria-live="polite">
            {results.length ? (
              results.map((hit) => (
                <Link
                  key={chapterKey(hit.module.slug, hit.chapter.slug)}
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
              ))
            ) : (
              <p className="learn-meta">No chapters match “{query}” yet. Try a term from the glossary.</p>
            )}
          </div>
        )}
      </div>

      <section className="learn-paths" aria-labelledby="learn-paths-title">
        <div className="learn-section-head">
          <div>
            <h2 id="learn-paths-title">Pick a path, not a random chapter</h2>
            <p>Each path runs in order. You can still jump anywhere — the order just saves you from meeting options before margin.</p>
          </div>
          {path && (
            <button type="button" className="learn-reset" onClick={() => setPathSlug(null)}>
              Show all modules
            </button>
          )}
        </div>
        <div className="learn-path-grid">
          {LEARNING_PATHS.map((item) => {
            const first = MODULES.find((mod) => mod.slug === item.moduleSlugs[0]);
            const mins = item.moduleSlugs.reduce((sum, slug) => sum + moduleMinutes(MODULES.find((mod) => mod.slug === slug) ?? MODULES[0]), 0);
            const active = pathSlug === item.slug;
            return (
              <article key={item.slug} className={cls('learn-path-card', active && 'on')}>
                <span className="learn-path-audience">{item.audience}</span>
                <h3>{item.title}</h3>
                <p>{item.blurb}</p>
                <div className="learn-path-modules">
                  {item.moduleSlugs.map((slug, i) => {
                    const mod = MODULES.find((entry) => entry.slug === slug);
                    return mod ? (
                      <span key={slug}><Link to={`/learn/${mod.slug}`}>{mod.title}</Link>{i < item.moduleSlugs.length - 1 ? ' → ' : ''}</span>
                    ) : null;
                  })}
                </div>
                <div className="learn-path-foot">
                  <span className="learn-meta">{fmtMinutes(mins)} · {item.moduleSlugs.length} modules</span>
                  <span className="learn-path-actions">
                    <button
                      type="button"
                      className={cls('learn-reset', active && 'on')}
                      aria-pressed={active}
                      onClick={() => setPathSlug(active ? null : item.slug)}
                    >
                      {active ? 'Filtering below' : 'Filter modules'}
                    </button>
                    {first && <Link to={`/learn/${first.slug}`} className="learn-path-start">Start path →</Link>}
                  </span>
                </div>
              </article>
            );
          })}
        </div>
      </section>

      {bookmarked.length > 0 && (
        <section className="learn-bookmarks" aria-labelledby="learn-bookmarks-title">
          <h2 id="learn-bookmarks-title">Bookmarked</h2>
          <div className="learn-bookmark-row">
            {bookmarked.slice(0, 6).map((hit) => (
              <Link key={chapterKey(hit.module.slug, hit.chapter.slug)} to={`/learn/${hit.module.slug}/${hit.chapter.slug}`} className="learn-bookmark-chip">
                {hit.chapter.title}
              </Link>
            ))}
          </div>
        </section>
      )}

      <div className="learn-tools">
        <div className="learn-filters" role="tablist" aria-label="Filter by level">
          {FILTERS.map((level) => (
            <button
              key={level}
              type="button"
              role="tab"
              aria-selected={filter === level}
              className={filter === level ? 'on' : ''}
              onClick={() => setFilter(level)}
            >
              {level}
            </button>
          ))}
        </div>
        <span className="learn-meta">
          {visibleModules.length} of {MODULES.length} modules
          {path ? ` · ${path.title} path` : ''}
        </span>
        {done > 0 && !confirmReset && (
          <button type="button" className="learn-reset" onClick={() => setConfirmReset(true)}>
            Reset progress
          </button>
        )}
        {confirmReset && (
          <span className="learn-reset-confirm">
            Clear progress, answers and bookmarks on this browser?
            <button
              type="button"
              onClick={() => {
                reset();
                setConfirmReset(false);
              }}
            >
              Clear
            </button>
            <button type="button" onClick={() => setConfirmReset(false)}>
              Keep
            </button>
          </span>
        )}
      </div>

      <ol className="learn-module-grid">
        {visibleModules.map((mod) => {
          const n = MODULES.indexOf(mod) + 1;
          const complete = mod.chapters.filter((ch) => isPassed(mod.slug, ch.slug, ch.quiz.map((q) => q.answer))).length;
          const skimmedInModule = mod.chapters.filter((ch) => read[chapterKey(mod.slug, ch.slug)]).length;
          const nextChapter = mod.chapters.find((ch) => !isPassed(mod.slug, ch.slug, ch.quiz.map((q) => q.answer))) ?? mod.chapters[0];
          const questions = mod.chapters.reduce((sum, ch) => sum + ch.quiz.length, 0);
          return (
            <li key={mod.slug}>
              <article className="learn-module-card">
                <div className="learn-module-top">
                  <span className="learn-num">{String(n).padStart(2, '0')}</span>
                  <span className={`learn-level ${mod.level.toLowerCase()}`}>{mod.level}</span>
                </div>
                <h3>
                  <Link to={`/learn/${mod.slug}`}>{mod.title}</Link>
                </h3>
                <p className="learn-module-blurb">{mod.blurb}</p>
                <p className="learn-module-outcome"><b>By the end:</b> {mod.outcome}</p>
                <div className="learn-module-meta">
                  <span>{mod.chapters.length} chapters</span>
                  <span>{fmtMinutes(moduleMinutes(mod))}</span>
                  <span>{questions} checks</span>
                </div>
                <LearnBar done={complete} total={mod.chapters.length} label={`${complete} of ${mod.chapters.length} chapters passed in ${mod.title}`} />
                <div className="learn-module-foot">
                  <span className="learn-meta">{complete}/{mod.chapters.length} passed · {skimmedInModule} read</span>
                  {nextChapter && (
                    <Link to={`/learn/${mod.slug}/${nextChapter.slug}`} className="learn-module-next">
                      {complete === 0 ? 'Start module →' : complete === mod.chapters.length ? 'Review →' : `Next · ${nextChapter.title} →`}
                    </Link>
                  )}
                </div>
              </article>
            </li>
          );
        })}
      </ol>

      {visibleModules.length === 0 && (
        <p className="learn-empty">No modules match those filters. Clear the path or level filter above.</p>
      )}

      <p className="learn-foot">
        Original lessons for this terminal, inspired by how good market schools teach — not affiliated with Zerodha
        Varsity or any broker academy. Education only, not investment advice. Rules, charges and taxes change; verify
        the current circular, contract note or Finance Act before you act.
      </p>
    </div>
  );
}
