import { useEffect, useMemo, useState } from 'react';
import type { NewsArticle } from '../types';
import { classifySentiment, type SentLabel } from '../lib/sentiment';
import { timeAgo } from '../format';

const PAGE_SIZE = 4;

function toneOf(article: NewsArticle): SentLabel {
  return classifySentiment(article.title);
}

const TONE_LABEL: Record<SentLabel, string> = {
  bullish: 'Positive',
  bearish: 'Negative',
  neutral: 'Neutral',
};

export default function CompanyNewsCard({
  articles,
  onOpenAll,
  openLabel = 'All news',
  kicker = 'Company news',
}: {
  articles: NewsArticle[];
  onOpenAll?: () => void;
  openLabel?: string;
  kicker?: string;
}) {
  const [page, setPage] = useState(1);
  const ordered = useMemo(
    () =>
      [...articles].sort(
        (a, b) => (Date.parse(b.publishedAt) || 0) - (Date.parse(a.publishedAt) || 0),
      ),
    [articles],
  );
  const tones = ordered.map(toneOf);
  const pos = tones.filter((tone) => tone === 'bullish').length;
  const neg = tones.filter((tone) => tone === 'bearish').length;
  const neu = tones.length - pos - neg;
  const total = Math.max(1, ordered.length);
  const verdict: SentLabel = pos > neg ? 'bullish' : neg > pos ? 'bearish' : 'neutral';
  const pageCount = Math.max(1, Math.ceil(ordered.length / PAGE_SIZE));
  const current = Math.min(page, pageCount);
  const start = (current - 1) * PAGE_SIZE;
  const pageArticles = ordered.slice(start, start + PAGE_SIZE);

  // Reset when the symbol or the feed changes, not on every parent render.
  const firstUrl = ordered[0]?.url ?? '';
  useEffect(() => {
    setPage(1);
  }, [firstUrl, ordered.length]);

  return (
    <section className="panel company-news" aria-labelledby="company-news-title">
      <header className="company-news-head">
        <div>
          <span className="section-kicker">{kicker}</span>
          <h2 id="company-news-title">News meter</h2>
        </div>
        {onOpenAll ? (
          <button type="button" className="peer-snapshot-link" onClick={onOpenAll}>
            {openLabel} <span aria-hidden="true"></span>
          </button>
        ) : null}
      </header>

      <div className={`news-meter is-${verdict}`}>
        <div className="news-meter-top">
          <span className="news-meter-verdict">{TONE_LABEL[verdict]}</span>
          <span className="news-meter-sample">
            {ordered.length ? `${ordered.length} recent headline${ordered.length === 1 ? '' : 's'}` : 'no fresh headlines'}
          </span>
        </div>
        <div
          className="news-meter-bar"
          role="img"
          aria-label={`${pos} positive, ${neu} neutral and ${neg} negative headlines`}
        >
          <span className="is-pos" style={{ width: `${(pos / total) * 100}%` }} />
          <span className="is-neu" style={{ width: `${(neu / total) * 100}%` }} />
          <span className="is-neg" style={{ width: `${(neg / total) * 100}%` }} />
        </div>
        <div className="news-meter-counts">
          <span className="up">+{pos}</span>
          <span className="muted">{neu} neutral</span>
          <span className="down">-{neg}</span>
        </div>
      </div>

      {pageArticles.length ? (
        <>
          <ul className="company-news-list">
            {pageArticles.map((article, index) => {
              const tone = tones[start + index];
              const ts = Date.parse(article.publishedAt);
              return (
                <li key={`${article.url}-${start + index}`} className={`is-${tone}`}>
                  <span className="company-news-dot" aria-hidden="true" />
                  <div>
                    <a href={article.url} target="_blank" rel="noopener noreferrer">
                      {article.title}
                    </a>
                    <span className="company-news-meta">
                      {article.source}
                      {Number.isFinite(ts) ? ` - ${timeAgo(ts)}` : ''}
                    </span>
                  </div>
                </li>
              );
            })}
          </ul>
          {pageCount > 1 && (
            <div className="news-pager company-news-pager">
              <button
                type="button"
                className="news-pager-btn"
                disabled={current <= 1}
                onClick={() => setPage(current - 1)}
                aria-label="Previous company news page"
              >
                
              </button>
              <span className="news-pager-count mono">
                {current} / {pageCount}
              </span>
              <button
                type="button"
                className="news-pager-btn"
                disabled={current >= pageCount}
                onClick={() => setPage(current + 1)}
                aria-label="Next company news page"
              >
                
              </button>
            </div>
          )}
        </>
      ) : (
        <p className="hint company-news-empty">No company headlines in the current feed.</p>
      )}
    </section>
  );
}

