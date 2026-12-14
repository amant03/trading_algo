import { Link, useParams } from 'react-router-dom';
import { chapterKey, findModule, moduleMinutes } from '../learn/curriculum';
import { quizPassed, useLearn } from '../learn/progress';
import { LearnBar, Missing } from '../learn/view';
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
  const skimmedCount = mod.chapters.filter((ch) => isSkimmed(ch.slug)).length;
  const next = mod.chapters.find((ch) => !isPassed(ch.slug)) ?? mod.chapters[0];
  const prereqMods = mod.prereqs.map((slug) => findModule(slug)).filter((entry): entry is NonNullable<typeof entry> => !!entry);
  const questions = mod.chapters.reduce((sum, ch) => sum + ch.quiz.length, 0);

  return (
    <div className="learn">
      <p className="learn-kicker">
        <Link to="/learn">Learn</Link>
        <span> / {mod.title}</span>
      </p>

      <header className="learn-module-head">
        <div>
          <span className={`learn-level ${mod.level.toLowerCase()}`}>{mod.level}</span>
          <h1>{mod.title}</h1>
          <p className="learn-lead">{mod.blurb}</p>
          <p className="learn-module-outcome-main"><b>By the end you can:</b> {mod.outcome}</p>
          {prereqMods.length > 0 && (
            <p className="learn-prereqs">
              Easier after{' '}
              {prereqMods.map((entry, i) => (
                <span key={entry.slug}>
                  <Link to={`/learn/${entry.slug}`}>{entry.title}</Link>
                  {i < prereqMods.length - 1 ? ', ' : ''}
                </span>
              ))}
              .
            </p>
          )}
        </div>
        <div className="learn-status compact">
          <div className="learn-meta">
            {mod.chapters.length} chapters · {moduleMinutes(mod)} min · {questions} checks
          </div>
          <LearnBar done={passedCount} total={mod.chapters.length} label={`${passedCount} of ${mod.chapters.length} chapters passed`} />
          <div className="learn-status-count">{passedCount}/{mod.chapters.length} passed · {skimmedCount} read</div>
          {next && (
            <Link to={`/learn/${mod.slug}/${next.slug}`} className="btn learn-primary learn-continue">
              {passedCount === 0 ? 'Start module' : passedCount === mod.chapters.length ? 'Review from the start' : `Continue · ${next.title}`}
            </Link>
          )}
        </div>
      </header>

      <section className="learn-project" aria-label="Module project">
        <div>
          <span className="learn-project-k">Module project</span>
          <h2>{mod.project.title}</h2>
          <p>{mod.project.description}</p>
        </div>
        {mod.project.href && (
          <Link to={mod.project.href} className="btn">
            Open it
          </Link>
        )}
      </section>

      <ol className="learn-chapter-list">
        {mod.chapters.map((ch, i) => {
          const id = chapterKey(mod.slug, ch.slug);
          const passed = isPassed(ch.slug);
          const skimmed = isSkimmed(ch.slug);
          const bookmarked = !!bookmarks[id];
          return (
            <li key={ch.slug}>
              <Link to={`/learn/${mod.slug}/${ch.slug}`} className={cls('learn-chapter-row', passed && 'done', passed && 'passed')}>
                <span className={cls('learn-tick', passed && 'done')} aria-hidden="true">
                  {passed ? '✓' : skimmed ? '•' : String(i + 1).padStart(2, '0')}
                </span>
                <span className="learn-ch-main">
                  <span className="learn-ch-title">{ch.title}</span>
                  <span className="learn-ch-strap">{ch.strap}</span>
                </span>
                <span className="learn-ch-meta">
                  {bookmarked && <span className="learn-bookmark-dot" aria-label="Bookmarked">★</span>}
                  <span className="learn-meta">{ch.minutes} min · {ch.quiz.length} checks</span>
                  <span className={cls('learn-state', passed ? 'passed' : skimmed ? 'read' : '')}>
                    {passed ? 'Quiz passed' : skimmed ? 'Read' : 'Not started'}
                  </span>
                </span>
              </Link>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
