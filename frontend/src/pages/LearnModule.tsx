import { Link, useParams } from 'react-router-dom';
import { chapterKey, findModule, moduleMinutes } from '../learn/curriculum';
import { quizPassed, useLearn } from '../learn/progress';
import { LearnBar, Missing } from '../learn/view';
import { BookmarkIcon } from '../learn/BookmarkIcon';
import {
  chapterCountLabel,
  formatDuration,
  formatOutcome,
  progressSummaryText,
  questionCountLabel,
  skimNoteText,
} from '../learn/presentation';
import { cls } from '../format';

export default function LearnModulePage() {
  const { moduleSlug } = useParams();
  const mod = findModule(moduleSlug);
  const read = useLearn((s) => s.read);
  const picks = useLearn((s) => s.picks);
  const bookmarks = useLearn((s) => s.bookmarks);
  if (!mod) return <Missing what="module" />;

  const answersOf = (chapterSlug: string) => mod.chapters.find((ch) => ch.slug === chapterSlug)?.quiz.map((q) => q.answer) ?? [];
  const isPassed = (chapterSlug: string) => quizPassed(picks, chapterKey(mod.slug, chapterSlug), answersOf(chapterSlug));
  const isSkimmed = (chapterSlug: string) => !!read[chapterKey(mod.slug, chapterSlug)];
  const passedCount = mod.chapters.filter((ch) => isPassed(ch.slug)).length;
  const skimmedCount = mod.chapters.filter((ch) => isSkimmed(ch.slug) && !isPassed(ch.slug)).length;
  const next = mod.chapters.find((ch) => !isPassed(ch.slug)) ?? mod.chapters[0];
  const prereqMods = mod.prereqs.map((slug) => findModule(slug)).filter((entry): entry is NonNullable<typeof entry> => !!entry);
  const questions = mod.chapters.reduce((sum, ch) => sum + ch.quiz.length, 0);

  return (
    <div className="learn learn-module-page">
      <nav className="learn-kicker" aria-label="Breadcrumb">
        <ol>
          <li><Link to="/learn">Learn</Link></li>
          <li aria-current="page">{mod.title}</li>
        </ol>
      </nav>

      <header className="learn-module-head">
        <div className="learn-module-intro">
          <h1>{mod.title}</h1>
          <p className="learn-lead">{mod.blurb}</p>
          <p className="learn-module-head-meta">
            <span className="learn-level">{mod.level}</span>
            {' · '}{chapterCountLabel(mod.chapters.length)}
            {' · '}{formatDuration(moduleMinutes(mod))}
            {' · '}{questionCountLabel(questions)}
          </p>
          <p className="learn-module-outcome-main">By the end, you can {formatOutcome(mod.outcome)}</p>
          {prereqMods.length > 0 && (
            <p className="learn-prereqs">
              Prerequisites:{' '}
              {prereqMods.map((entry, i) => (
                <span key={entry.slug}>
                  <Link to={`/learn/${entry.slug}`}>{entry.title}</Link>
                  {i < prereqMods.length - 1 ? ', ' : ''}
                </span>
              ))}
            </p>
          )}
        </div>

        <section className="learn-progress" aria-label="Module progress">
          <p className="learn-progress-summary">{progressSummaryText(passedCount, mod.chapters.length)}</p>
          <LearnBar done={passedCount} total={mod.chapters.length} label={`${passedCount} of ${mod.chapters.length} chapters passed`} />
          {skimmedCount > 0 && <p className="learn-progress-skim">{skimNoteText(skimmedCount)}</p>}
          {next && (
            <div className="learn-progress-actions">
              <Link to={`/learn/${mod.slug}/${next.slug}`} className="btn learn-primary learn-continue">
                {passedCount === 0
                  ? 'Start module'
                  : passedCount === mod.chapters.length
                    ? 'Review module'
                    : `Continue: ${next.title}`}
              </Link>
            </div>
          )}
        </section>
      </header>

      <section className="learn-project" aria-labelledby="learn-project-title">
        <div className="learn-project-copy">
          <h2 id="learn-project-title">Module project: {mod.project.title}</h2>
          <p>{mod.project.description}</p>
        </div>
        {mod.project.href && (
          mod.project.href.startsWith('/') ? (
            <Link to={mod.project.href} className="btn learn-project-btn">
              Open project
            </Link>
          ) : (
            <a href={mod.project.href} className="btn learn-project-btn" target="_blank" rel="noopener noreferrer">
              Open project
            </a>
          )
        )}
      </section>

      <section className="learn-module-chapters" aria-labelledby="learn-chapters-title">
        <div className="learn-section-head">
          <h2 id="learn-chapters-title">Chapters</h2>
        </div>
        <ol className="learn-chapter-list">
          {mod.chapters.map((ch, i) => {
            const id = chapterKey(mod.slug, ch.slug);
            const passed = isPassed(ch.slug);
            const skimmed = isSkimmed(ch.slug);
            const bookmarked = !!bookmarks[id];
            return (
              <li key={ch.slug}>
                <Link to={`/learn/${mod.slug}/${ch.slug}`} className={cls('learn-chapter-row', passed && 'done')}>
                  <span className="learn-tick" aria-hidden="true">{i + 1}</span>
                  <span className="learn-ch-main">
                    <span className="learn-ch-title">{ch.title}</span>
                    <span className="learn-ch-strap">{ch.strap}</span>
                  </span>
                  <span className="learn-ch-meta">
                    <span className="learn-meta">
                      {bookmarked && (
                        <span className="learn-bookmark-dot">
                          <BookmarkIcon filled size={14} />
                          <span className="sr-only">Bookmarked, </span>
                        </span>
                      )}
                      {ch.minutes} min · {questionCountLabel(ch.quiz.length)}
                    </span>
                    <span className={cls('learn-state', passed ? 'passed' : skimmed ? 'read' : '')}>
                      {passed ? 'Completed' : skimmed ? 'Marked read' : 'Not started'}
                    </span>
                  </span>
                </Link>
              </li>
            );
          })}
        </ol>
      </section>
    </div>
  );
}
