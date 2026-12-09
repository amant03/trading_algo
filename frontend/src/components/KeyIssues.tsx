import { useEffect, useMemo, useState } from 'react';
import { loadPerplexity, sourceHost, type PerplexitySnapshot } from '../lib/perplexity';
import { buildKeyIssues } from '../lib/stockStory';
import type { NewsArticle, StockAnalysis } from '../types';

export default function KeyIssues({
  symbol,
  analysis,
  headlines = [],
}: {
  symbol: string;
  analysis?: StockAnalysis;
  headlines?: NewsArticle[];
}) {
  const [data, setData] = useState<PerplexitySnapshot | null>(null);
  const [state, setState] = useState<'loading' | 'ready' | 'empty'>('loading');

  useEffect(() => {
    let live = true;
    setState('loading');
    setData(null);
    loadPerplexity(symbol)
      .then((result) => {
        if (!live) return;
        setData(result);
        setState(result?.keyIssues.length ? 'ready' : 'empty');
      })
      .catch(() => {
        if (live) setState('empty');
      });
    return () => {
      live = false;
    };
  }, [symbol]);

  // Perplexity has no "both sides" note for every small cap. Fall back to the
  // model's risk screens, management scan and recent headlines so the section
  // is present for every listed stock.
  const fallback = useMemo(() => buildKeyIssues(analysis, null, headlines), [analysis, headlines]);
  const usingFallback = state === 'empty' && fallback.length > 0;

  if (state === 'empty' && !fallback.length) return null;

  return (
    <section className="panel pp-panel" aria-labelledby="key-issues-title">
      <div className="panel-title">
        <h3 id="key-issues-title">Key Issues</h3>
        <span className="hint">
          {usingFallback ? 'model, management and coverage' : 'both sides - Perplexity Finance'}
        </span>
      </div>

      {state === 'loading' || (!data && !usingFallback) ? (
        <div className="pp-skeleton-list" aria-label="Loading key issues">
          {[0, 1].map((index) => (
            <div key={index} className="pp-skeleton-row tall" />
          ))}
        </div>
      ) : usingFallback ? (
        <div className="issue-list">
          {fallback.map((issue, index) => (
            <article key={`${issue.text.slice(0, 28)}-${index}`} className="issue-card">
              <h4 className="issue-title">{issue.text}</h4>
              <p className="issue-side is-neg">
                <span className="issue-label">
                  {issue.severity === 'high' ? 'High' : issue.severity === 'medium' ? 'Watch' : 'Note'}
                </span>
                {issue.source}
              </p>
            </article>
          ))}
        </div>
      ) : (
        <div className="issue-list">
          {data?.keyIssues.map((issue, index) => (
            <article key={`${issue.issue}-${index}`} className="issue-card">
              <h4 className="issue-title">{issue.issue}</h4>
              {issue.positive ? (
                <p className="issue-side is-pos">
                  <span className="issue-label">Positive</span>
                  {issue.positive}
                </p>
              ) : null}
              {issue.negative ? (
                <p className="issue-side is-neg">
                  <span className="issue-label">Risk</span>
                  {issue.negative}
                </p>
              ) : null}
              {issue.sources.length ? (
                <div className="movement-sources">
                  {issue.sources.slice(0, 3).map((source) => (
                    <a
                      key={source.url}
                      className="source-chip"
                      href={source.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      title={source.title}
                    >
                      <img
                        src={`https://www.google.com/s2/favicons?sz=32&domain=${sourceHost(source.url)}`}
                        alt=""
                        loading="lazy"
                      />
                      {sourceHost(source.url)}
                    </a>
                  ))}
                </div>
              ) : null}
            </article>
          ))}
        </div>
      )}
    </section>
  );
}
