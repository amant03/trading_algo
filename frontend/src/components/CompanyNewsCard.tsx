import { useEffect, useMemo, useState } from 'react';
import type { NewsArticle } from '../types';
import { classifySentiment, type SentLabel } from '../lib/sentiment';
import NewsImage from './NewsImage';
import { loadSectorArticlesForSymbol } from './SectorNews';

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

const SOURCE_HOSTS: Record<string, string> = {
  'business standard': 'business-standard.com',
  'economic times': 'economictimes.indiatimes.com',
  'the economic times': 'economictimes.indiatimes.com',
  moneycontrol: 'moneycontrol.com',
  livemint: 'livemint.com',
  mint: 'livemint.com',
  'business today': 'businesstoday.in',
  'financial express': 'financialexpress.com',
  reuters: 'reuters.com',
  bloomberg: 'bloomberg.com',
  'cnbc tv18': 'cnbctv18.com',
  cnbctv18: 'cnbctv18.com',
  'the hindu': 'thehindu.com',
  'hindu businessline': 'thehindubusinessline.com',
  'the hindu business line': 'thehindubusinessline.com',
  ndtv: 'ndtv.com',
  'ndtv profit': 'ndtvprofit.com',
  'et now': 'etnownews.com',
  'zee business': 'zeebiz.com',
  outlook: 'outlookbusiness.com',
  'yahoo finance': 'finance.yahoo.com',
  'nse india': 'nseindia.com',
  'bse india': 'bseindia.com',
};

function storyAge(ts: number): string {
  const minutes = Math.max(0, Math.floor((Date.now() - ts) / 60_000));
  if (minutes < 1) return 'just now';
  if (minutes < 60) return minutes === 1 ? '1 minute ago' : `${minutes} minutes ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return hours === 1 ? '1 hour ago' : `${hours} hours ago`;
  const days = Math.floor(hours / 24);
  return days === 1 ? '1 day ago' : `${days} days ago`;
}

function publisherHost(article: NewsArticle): string | null {
  const from = (raw: string | undefined): string | null => {
    if (!raw) return null;
    try {
      const host = new URL(raw).hostname.replace(/^www\./, '');
      if (!host || host === 'news.google.com' || host.endsWith('.google.com')) return null;
      return host;
    } catch {
      return null;
    }
  };
  return (
    from(article.sourceUrl) ??
    from(article.url) ??
    SOURCE_HOSTS[article.source.trim().toLowerCase()] ??
    null
  );
}

function publisherMark(host: string | null, size: number): string | null {
  if (!host) return null;
  return `https://www.google.com/s2/favicons?domain=${encodeURIComponent(host)}&sz=${size}`;
}

function PublisherMark({ host, source, large }: { host: string | null; source: string; large?: boolean }) {
  const [failed, setFailed] = useState(false);
  const initials = source.replace(/[^A-Za-z0-9]/g, '').slice(0, 2).toUpperCase() || 'N';
  const src = publisherMark(host, large ? 128 : 64);
  if (!src || failed) {
    return <span className={`company-news-mark-fallback${large ? ' is-large' : ''}`} aria-hidden="true">{initials}</span>;
  }
  return (
    <img
      src={src}
      alt=""
      onError={() => setFailed(true)}
    />
  );
}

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
  symbol,
  onOpenAll,
  openLabel = 'All news',
  kicker = 'Company news',
}: {
  articles: NewsArticle[];
  /** When set, a Company/Sector toggle appears at the top-right; the meter
   *  and headline list recompute from the active feed. */
  symbol?: string;
  onOpenAll?: () => void;
  openLabel?: string;
  kicker?: string;
}) {
  const [page, setPage] = useState(1);
  const [rangeId, setRangeId] = useState<RangeId>('1m');
  const [sentFilter, setSentFilter] = useState<'all' | SentLabel>('all');
  const [feed, setFeed] = useState<'company' | 'sector'>('company');
  const [sectorItems, setSectorItems] = useState<NewsArticle[] | null>(null);
  const [sectorName, setSectorName] = useState('');
  const [sectorLoading, setSectorLoading] = useState(false);

  // New stock: back to company news, drop the previous symbol's sector feed.
  useEffect(() => {
    setFeed('company');
    setSectorItems(null);
    setSectorName('');
    setSectorLoading(false);
    setSentFilter('all');
  }, [symbol]);

  const showSector = () => {
    setFeed('sector');
    setSentFilter('all');
    setPage(1);
    if (sectorItems == null && symbol && !sectorLoading) {
      setSectorLoading(true);
      void loadSectorArticlesForSymbol(symbol)
        .then((r) => {
          setSectorItems(r.articles);
          setSectorName(r.sectors.join(' + '));
        })
        .catch(() => setSectorItems([]))
        .finally(() => setSectorLoading(false));
    }
  };

  const sourceArticles = feed === 'sector' ? (sectorItems ?? []) : articles;
  const feedNoun = feed === 'sector' ? 'sector' : 'company';

  const ordered = useMemo(
    () =>
      [...sourceArticles].sort(
        (a, b) => (Date.parse(b.publishedAt) || 0) - (Date.parse(a.publishedAt) || 0),
      ),
    [sourceArticles],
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
  }, [firstUrl, inRange.length, rangeId, sentFilter, feed]);

  return (
    <section className="panel company-news" aria-labelledby="company-news-title">
      <header className="company-news-head">
        <div className="company-news-head-top">
          <span className="section-kicker">
            {feed === 'sector' ? (sectorName ? `Sector news — ${sectorName}` : 'Sector news') : kicker}
          </span>
          {symbol ? (
            <div className="company-news-ranges" role="group" aria-label="News feed">
              <button
                type="button"
                className={`company-news-range${feed === 'company' ? ' on' : ''}`}
                aria-pressed={feed === 'company'}
                onClick={() => {
                  setFeed('company');
                  setSentFilter('all');
                  setPage(1);
                }}
              >
                Company news
              </button>
              <button
                type="button"
                className={`company-news-range${feed === 'sector' ? ' on' : ''}`}
                aria-pressed={feed === 'sector'}
                onClick={showSector}
              >
                Sector news
              </button>
            </div>
          ) : onOpenAll ? (
            <button type="button" className="peer-snapshot-link" onClick={onOpenAll}>
              {openLabel} <ExternalArrow />
            </button>
          ) : null}
        </div>
        <div className="company-news-head-main">
          <h2 id="company-news-title">News meter</h2>
          <div className="company-news-ranges" role="group" aria-label={`${feedNoun === 'sector' ? 'Sector' : 'Company'} news window`}>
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
        <div className="news-meter-counts" role="group" aria-label={`Filter ${feedNoun} news by sentiment`}>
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
          <ul className="company-news-stories">
            {pageArticles.map((article, index) => {
              const ts = Date.parse(article.publishedAt);
              const host = publisherHost(article);
              return (
                <li key={`${article.url}-${start + index}`}>
                  <a className="company-news-story" href={article.url} target="_blank" rel="noopener noreferrer">
                    <span className="company-news-story-copy">
                      <span className="company-news-story-title">{article.title}</span>
                      <span className="company-news-story-meta">
                        <span className="company-news-story-mark">
                          <PublisherMark host={host} source={article.source} />
                        </span>
                        <span className="company-news-story-source">{article.source}</span>
                        {Number.isFinite(ts) ? (
                          <>
                            <span aria-hidden="true">-+</span>
                            <span>{storyAge(ts)}</span>
                          </>
                        ) : null}
                      </span>
                    </span>
                    <span className="company-news-story-thumb">
                      {/* X posts link out to the article for its thumbnail;
                          the headline still opens the X post itself. */}
                      <NewsImage url={article.sourceUrl || article.url} source={article.source} />
                    </span>
                  </a>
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
                aria-label={`Previous ${feedNoun} news page`}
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
                aria-label={`Next ${feedNoun} news page`}
              >
                <Chevron direction="right" />
              </button>
            </div>
          )}
        </>
      ) : (
        <p className="hint company-news-empty">
          {feed === 'sector' && sectorLoading && sectorItems == null
            ? 'Loading sector headlines…'
            : feed === 'sector' && sectorItems != null && sectorItems.length === 0 && !sectorName
              ? `No sector basket is mapped for ${symbol} yet, so there are no sector headlines to show.`
              : sentFilter === 'all'
                ? `No ${feedNoun} headlines in the last ${span.label}.`
                : `No ${TONE_LABEL[sentFilter].toLowerCase()} ${feedNoun} headlines in the last ${span.label}.`}
        </p>
      )}
    </section>
  );
}
