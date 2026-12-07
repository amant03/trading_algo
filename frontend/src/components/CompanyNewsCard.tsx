import { useEffect, useMemo, useState } from 'react';
import type { NewsArticle } from '../types';
import { classifySentiment, type SentLabel } from '../lib/sentiment';
import { timeAgo } from '../format';

const PAGE_SIZE = 4;

const RANGES = [
  { id: '1d', label: '1 day', ms: 86_400_000 },
  { id: '1w', label: '1 week', ms: 7 * 86_400_000 },
  { id: '1m', label: '1 month', ms: 30 * 86_400_000 },
] as const;

type RangeId = (typeof RANGES)[number]['id'];

function toneOf(article: NewsArticle): SentLabel {
  return classifySentiment(article.title);
}

const TONE_LABEL: Record<SentLabel, string> = {
  bullish: 'Positive',
  bearish: 'Negative',
  neutral: 'Neutral',
};

function Chevron({ direction }: { direction: 'left' | 'right' }) {
  return (
    <svg
      viewBox="0 0 24 24"
      width="14"
      height="14"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={direction === 'left' ? 'M15 18l-6-6 6-6' : 'M9 18l6-6-6-6'} />
    </svg>
  );
}

function ExternalArrow() {
  return (
    <svg
      viewBox="0 0 24 24"
      width="12"
      height="12"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M7 17L17 7M9 7h8v8" />
    </svg>
  );
}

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
  const [rangeId, setRangeId] = useState<RangeId>('1m');
  const [sentFilter, setSentFilter] = useState<'all' | SentLabel>('all');

  const ordered = useMemo(
    () =>
      [...articles].sort(
        (a, b) => (Date.parse(b.publishedAt) || 0) - (Date.parse(a.publishedAt) || 0),
      ),
    [articles],
  );

  const span = RANGES.find((range) => range.id === rangeId) ?? RANGES[2];
  const inRange = useMemo(() => {
    const cutoff = Date.now() - span.ms;
    return ordered.filter((article) => {
      const ts = Date.parse(article.publishedAt);
      return Number.isFinite(ts) && ts >= cutoff;
    });
  }, [ordered, span.ms]);

  const tones = inRange.map(toneOf);
  const pos = tones.filter((tone) => tone === 'bullish').length;
  const neg = tones.filter((tone) => tone === 'bearish').length;
  const neu = tones.length - pos - neg;
  const total = Math.max(1, inRange.length);
  const verdict: SentLabel = pos > neg ? 'bullish' : neg > pos ? 'bearish' : 'neutral';
  const filtered =
    sentFilter === 'all' ? inRange : inRange.filter((article) => toneOf(article) === sentFilter);
  const pageCount = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const current = Math.min(page, pageCount);
  const start = (current - 1) * PAGE_SIZE;
  const pageArticles = filtered.slice(start, start + PAGE_SIZE);

  // Reset when the symbol, feed, selected window or sentiment changes.
  const firstUrl = inRange[0]?.url ?? '';
  useEffect(() => {
    setPage(1);
  }, [firstUrl, inRange.length, rangeId, sentFilter]);

  return (
    <section className="panel company-news" aria-labelledby="company-news-title">
      <header className="company-news-head">
        <div className="company-news-head-top">
          <span className="section-kicker">{kicker}</span>
          {onOpenAll ? (
            <button type="button" className="peer-snapshot-link" onClick={onOpenAll}>
              {openLabel} <ExternalArrow />
            </button>
          ) : null}
        </div>
        <div className="company-news-head-main">
          <h2 id="company-news-title">News meter</h2>
          <div className="company-news-ranges" role="group" aria-label="Company news window">
            {RANGES.map((range) => (
              <button
                key={range.id}
                type="button"
                className={`company-news-range${rangeId === range.id ? ' on' : ''}`}
                aria-pressed={rangeId === range.id}
                title={`Past ${range.label}`}
                onClick={() => {
                  setRangeId(range.id);
                  setPage(1);
                }}
              >
                {range.label}
              </button>
            ))}
          </div>
        </div>
      </header>

      <div className={`news-meter is-${verdict}`}>
        <div className="news-meter-top">
          <span className="news-meter-verdict">{TONE_LABEL[verdict]}</span>
          <span className="news-meter-sample">
            {inRange.length
              ? `${inRange.length} headline${inRange.length === 1 ? '' : 's'} - last ${span.label}`
              : `no headlines - last ${span.label}`}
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
        <div className="news-meter-counts" role="group" aria-label="Filter company news by sentiment">
          <button
            type="button"
            className={`news-tone pos${sentFilter === 'bullish' ? ' on' : ''}`}
            aria-pressed={sentFilter === 'bullish'}
            onClick={() => setSentFilter(sentFilter === 'bullish' ? 'all' : 'bullish')}
          >
            <span className="news-tone-name">
              <span className="news-tone-dot" aria-hidden="true" />
              Positive
            </span>
            <b>({pos})</b>
          </button>
          <button
            type="button"
            className={`news-tone neu${sentFilter === 'neutral' ? ' on' : ''}`}
            aria-pressed={sentFilter === 'neutral'}
            onClick={() => setSentFilter(sentFilter === 'neutral' ? 'all' : 'neutral')}
          >
            <span className="news-tone-name">
              <span className="news-tone-dot" aria-hidden="true" />
              Neutral
            </span>
            <b>({neu})</b>
          </button>
          <button
            type="button"
            className={`news-tone neg${sentFilter === 'bearish' ? ' on' : ''}`}
            aria-pressed={sentFilter === 'bearish'}
            onClick={() => setSentFilter(sentFilter === 'bearish' ? 'all' : 'bearish')}
          >
            <span className="news-tone-name">
              <span className="news-tone-dot" aria-hidden="true" />
              Negative
            </span>
            <b>({neg})</b>
          </button>
        </div>
      </div>

      {pageArticles.length ? (
        <>
          <ul className="company-news-list">
            {pageArticles.map((article, index) => {
              const tone = toneOf(article);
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
                <Chevron direction="left" />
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
                <Chevron direction="right" />
              </button>
            </div>
          )}
        </>
      ) : (
        <p className="hint company-news-empty">
          {sentFilter === 'all'
            ? `No company headlines in the last ${span.label}.`
            : `No ${TONE_LABEL[sentFilter].toLowerCase()} company headlines in the last ${span.label}.`}
        </p>
      )}
    </section>
  );
}
