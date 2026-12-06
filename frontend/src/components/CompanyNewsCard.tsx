import type { NewsArticle } from '../types';
import { classifySentiment, type SentLabel } from '../lib/sentiment';
import { timeAgo } from '../format';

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
  kicker = 'Company news',
}: {
  articles: NewsArticle[];
  onOpenAll?: () => void;
  kicker?: string;
}) {
  const tones = articles.map(toneOf);
  const pos = tones.filter((tone) => tone === 'bullish').length;
  const neg = tones.filter((tone) => tone === 'bearish').length;
  const neu = tones.length - pos - neg;
  const total = Math.max(1, articles.length);
  const verdict: SentLabel = pos > neg ? 'bullish' : neg > pos ? 'bearish' : 'neutral';
  const headlines = articles.slice(0, 4);

  return (
    <section className="panel company-news" aria-labelledby="company-news-title">
      <header className="company-news-head">
        <div>
          <span className="section-kicker">{kicker}</span>
          <h2 id="company-news-title">News meter</h2>
        </div>
        {onOpenAll ? (
          <button type="button" className="peer-snapshot-link" onClick={onOpenAll}>
            All news <span aria-hidden="true">↗</span>
          </button>
        ) : null}
      </header>

      <div className={`news-meter is-${verdict}`}>
        <div className="news-meter-top">
          <span className="news-meter-verdict">{TONE_LABEL[verdict]}</span>
          <span className="news-meter-sample">
            {articles.length ? `${articles.length} recent headline${articles.length === 1 ? '' : 's'}` : 'no fresh headlines'}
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
          <span className="down">−{neg}</span>
        </div>
      </div>

      {headlines.length ? (
        <ul className="company-news-list">
          {headlines.map((article, index) => {
            const tone = tones[index];
            const ts = Date.parse(article.publishedAt);
            return (
              <li key={`${article.url}-${index}`} className={`is-${tone}`}>
                <span className="company-news-dot" aria-hidden="true" />
                <div>
                  <a href={article.url} target="_blank" rel="noopener noreferrer">
                    {article.title}
                  </a>
                  <span className="company-news-meta">
                    {article.source}
                    {Number.isFinite(ts) ? ` · ${timeAgo(ts)}` : ''}
                  </span>
                </div>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="hint company-news-empty">No company headlines in the current feed.</p>
      )}
    </section>
  );
}
