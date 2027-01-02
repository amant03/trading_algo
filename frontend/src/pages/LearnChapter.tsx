import { useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { MODULES, chapterKey, findChapter } from '../learn/curriculum';
import { practiceId, questionId, quizPassed, quizScore, useLearn } from '../learn/progress';
import { Blocks, Missing } from '../learn/view';
import { BookmarkIcon } from '../learn/BookmarkIcon';
import {
  bookmarkLabel,
  checkYourselfInstruction,
  checkYourselfLabel,
  completionNote,
  questionCountLabel,
  quizResultMessage,
  takeawaysHeading,
} from '../learn/presentation';
import { cls } from '../format';
import { isStockPath } from '../lib/stockNav';

/** Every chapter ends with a live next step, even when the author did not set one. */
function defaultRelated(moduleSlug: string): { to: string; label: string }[] {
  switch (moduleSlug) {
    case 'risk':
    case 'systems':
    case 'futures':
    case 'options':
    case 'option-strategies':
      return [{ to: '/paper', label: 'Rehearse in Paper Trades' }];
    case 'charts':
      return [{ to: '/stock/RELIANCE?tab=technical', label: 'Open technical charts' }];
    case 'business':
      return [{ to: '/stock/RELIANCE?tab=fundamentals', label: 'Open stock fundamentals' }];
    default:
      return [{ to: '/insights', label: 'Open Market insights' }];
  }
}

function PracticeList({ chapterId, items }: { chapterId: string; items: string[] }) {
  const practice = useLearn((s) => s.practice);
  const togglePractice = useLearn((s) => s.togglePractice);

  return (
    <section className="learn-practice" aria-label="Practice tasks">
      <h2>Practice</h2>
      <p className="learn-practice-note">Tick each task off as you complete it. Saved on this device; no orders are placed.</p>
      <ul>
        {items.map((item, i) => {
          const pid = practiceId(chapterId, i);
          const on = !!practice[pid];
          return (
            <li key={pid}>
              <label className={cls('learn-practice-item', on && 'done')}>
                <input type="checkbox" checked={on} onChange={() => togglePractice(pid, !on)} />
                <span>{item}</span>
              </label>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

export default function LearnChapterPage() {
  const { moduleSlug, chapterSlug } = useParams();
  const hit = findChapter(moduleSlug, chapterSlug);
  const read = useLearn((s) => s.read);
  const picks = useLearn((s) => s.picks);
  const bookmarks = useLearn((s) => s.bookmarks);
  const markRead = useLearn((s) => s.markRead);
  const pick = useLearn((s) => s.pick);
  const bookmark = useLearn((s) => s.bookmark);
  const touch = useLearn((s) => s.touch);
  const [readPct, setReadPct] = useState(0);
  const [railOpen, setRailOpen] = useState(() => (typeof window === 'undefined' ? true : window.innerWidth > 980));
  const articleRef = useRef<HTMLElement>(null);

  const id = hit ? chapterKey(hit.module.slug, hit.chapter.slug) : '';

  useEffect(() => {
    if (id) touch(id);
  }, [id, touch]);

  useEffect(() => {
    const onScroll = () => {
      const el = articleRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const total = el.offsetHeight - window.innerHeight * 0.4;
      const travelled = Math.min(Math.max(-rect.top, 0), Math.max(total, 1));
      setReadPct(total > 0 ? Math.round((travelled / total) * 100) : 0);
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, [id]);

  const answers = hit ? hit.chapter.quiz.map((q) => q.answer) : [];
  const passed = id ? quizPassed(picks, id, answers) : false;

  if (!hit) return <Missing what="chapter" />;

  const { module: mod, chapter, index, moduleIndex } = hit;
  const correct = quizScore(picks, id, answers);
  const answered = chapter.quiz.filter((_, i) => picks[questionId(id, i)] !== undefined).length;

  const prev = index > 0 ? mod.chapters[index - 1] : undefined;
  const next = index < mod.chapters.length - 1 ? mod.chapters[index + 1] : undefined;
  const nextMod = MODULES[moduleIndex + 1];
  const on = !!read[id];
  const saved = !!bookmarks[id];
  const passedCount = mod.chapters.filter((ch) =>
    quizPassed(picks, chapterKey(mod.slug, ch.slug), ch.quiz.map((q) => q.answer)),
  ).length;

  return (
    <div className="learn learn-read">
      <div className="learn-read-progress" style={{ width: `${readPct}%` }} aria-hidden="true" />

      <div className="learn-rail-wrap">
        <button
          type="button"
          className="learn-rail-toggle"
          aria-expanded={railOpen}
          onClick={() => setRailOpen((value) => !value)}
        >
          <span>Chapters in this module</span>
          <span className="learn-rail-caret" aria-hidden="true">{railOpen ? '−' : '+'}</span>
        </button>
        <nav className={cls('learn-rail', !railOpen && 'collapsed')} aria-label="Chapters in this module">
          <Link to={`/learn/${mod.slug}`} className="learn-rail-mod">
            {mod.title}
          </Link>
          <div className="learn-rail-count">
            {passedCount} of {mod.chapters.length} chapters passed
          </div>
          {mod.chapters.map((ch, i) => {
            const key = chapterKey(mod.slug, ch.slug);
            const current = ch.slug === chapter.slug;
            return (
              <Link
                key={ch.slug}
                to={`/learn/${mod.slug}/${ch.slug}`}
                className={cls(current && 'on')}
                aria-current={current ? 'page' : undefined}
              >
                <span className="learn-tick" aria-hidden="true">{i + 1}</span>
                <span>{ch.title}</span>
              </Link>
            );
          })}
        </nav>
      </div>

      <article className="learn-article" ref={articleRef} key={id}>
        <nav className="learn-kicker" aria-label="Breadcrumb">
          <ol>
            <li><Link to="/learn">Learn</Link></li>
            <li><Link to={`/learn/${mod.slug}`}>{mod.title}</Link></li>
            <li aria-current="page">{chapter.title}</li>
          </ol>
        </nav>

        <h1>{chapter.title}</h1>
        <p className="learn-strap">{chapter.strap}</p>

        <div className="learn-article-meta">
          <span className="learn-meta">
            <span className="learn-level">{mod.level}</span>{' · '}Chapter {index + 1} of {mod.chapters.length} · {chapter.minutes} min
          </span>
          <button
            type="button"
            className={cls('learn-bookmark-btn', saved && 'on')}
            aria-pressed={saved}
            onClick={() => bookmark(id, !saved)}
          >
            <BookmarkIcon filled={saved} size={15} />
            <span>{bookmarkLabel(saved)}</span>
          </button>
        </div>

        {chapter.outcomes.length > 0 && (
          <section className="learn-outcomes" aria-label="Learning outcomes">
            <h2>Learning outcomes</h2>
            <ul>
              {chapter.outcomes.map((outcome) => (
                <li key={outcome}>{outcome}</li>
              ))}
            </ul>
          </section>
        )}

        <Blocks blocks={chapter.blocks} />

        {chapter.takeaways.length > 0 && (
          <section className="learn-takeaways" aria-label="Key takeaways">
            <h2>{takeawaysHeading(chapter.takeaways.length)}</h2>
            <ol>
              {chapter.takeaways.map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ol>
          </section>
        )}

        {(chapter.terms?.length ?? 0) > 0 && (
          <section className="learn-terms" aria-label="Key terms">
            <h2>Key terms</h2>
            <dl>
              {chapter.terms!.map((term) => (
                <div key={term.term}>
                  <dt>{term.term}</dt>
                  <dd>{term.definition}</dd>
                </div>
              ))}
            </dl>
          </section>
        )}

        {(chapter.practice?.length ?? 0) > 0 && <PracticeList chapterId={id} items={chapter.practice!} />}

        <section className="learn-related" aria-label="Related tools">
          <h2>Related tools</h2>
          <div className="learn-related-links">
            {(chapter.related?.length ? chapter.related : defaultRelated(mod.slug)).map((rel) => (
              <Link
                key={`${rel.to}-${rel.label}`}
                to={rel.to}
                className="btn learn-related-btn"
                {...(isStockPath(rel.to) ? { target: '_blank', rel: 'noopener noreferrer' } : {})}
              >
                {rel.label}
              </Link>
            ))}
          </div>
        </section>

        <section className="learn-quiz" aria-label={checkYourselfLabel(chapter.quiz.length)}>
          <div className="learn-quiz-head">
            <h2>{checkYourselfLabel(chapter.quiz.length)}</h2>
            <span className="learn-meta">{questionCountLabel(chapter.quiz.length)} · {correct} correct</span>
          </div>
          <p className="learn-quiz-note">{checkYourselfInstruction(chapter.quiz.length)}</p>
          {chapter.quiz.map((q, qi) => {
            const qid = questionId(id, qi);
            const chosen = picks[qid];
            const revealed = chosen !== undefined;
            const isRight = chosen === q.answer;
            return (
              <fieldset key={qid} className="learn-q">
                <legend>{qi + 1}. {q.prompt}</legend>
                {q.choices.map((choice, ci) => {
                  const isPick = chosen === ci;
                  const isAnswer = q.answer === ci;
                  return (
                    <label
                      key={choice}
                      className={cls(
                        'learn-choice',
                        isPick && 'is-chosen',
                        revealed && isAnswer && 'right',
                        revealed && isPick && !isAnswer && 'wrong',
                      )}
                    >
                      <input
                        type="radio"
                        className="learn-choice-input"
                        name={qid}
                        checked={isPick}
                        onChange={() => pick(qid, ci)}
                      />
                      <span>{choice}</span>
                    </label>
                  );
                })}
                {revealed && (
                  <p className={cls('learn-why', isRight ? 'right' : 'wrong')} role="status">
                    <strong>{isRight ? 'Correct.' : 'Not quite.'}</strong> {q.why}
                  </p>
                )}
              </fieldset>
            );
          })}
          <p className={cls('learn-quiz-result', passed && 'passed')}>
            {quizResultMessage(passed, answered, chapter.quiz.length)}
          </p>
        </section>

        <div className="learn-actions">
          <button type="button" className="btn learn-mark-read" onClick={() => markRead(id, !on)} aria-pressed={on}>
            {on ? 'Marked as read' : 'Mark as read'}
          </button>
          <p className="learn-actions-note">{completionNote(passed)}</p>
        </div>

        {(chapter.sources?.length ?? 0) > 0 && (
          <section className="learn-sources" aria-label="Sources">
            <h2>Sources</h2>
            <ul>
              {chapter.sources!.map((source) => (
                <li key={`${source.to}-${source.label}`}>
                  <a href={source.to} target="_blank" rel="noopener noreferrer">{source.label}</a>
                </li>
              ))}
            </ul>
          </section>
        )}

        <nav className="learn-pager" aria-label="Chapter navigation">
          {prev ? (
            <Link to={`/learn/${mod.slug}/${prev.slug}`} className="learn-page-link">
              <span className="learn-page-k">Previous chapter</span>
              <span className="learn-page-t">{prev.title}</span>
            </Link>
          ) : (
            <span />
          )}
          {next ? (
            <Link to={`/learn/${mod.slug}/${next.slug}`} className="learn-page-link next">
              <span className="learn-page-k">Next chapter</span>
              <span className="learn-page-t">{next.title}</span>
            </Link>
          ) : nextMod && nextMod.chapters[0] ? (
            <Link to={`/learn/${nextMod.slug}/${nextMod.chapters[0].slug}`} className="learn-page-link next">
              <span className="learn-page-k">Next module: {nextMod.title}</span>
              <span className="learn-page-t">{nextMod.chapters[0].title}</span>
            </Link>
          ) : (
            <Link to="/learn" className="learn-page-link next">
              <span className="learn-page-k">End of course</span>
              <span className="learn-page-t">Back to modules</span>
            </Link>
          )}
        </nav>
      </article>
    </div>
  );
}
