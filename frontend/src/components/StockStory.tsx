import { useEffect, useMemo, useState } from 'react';
import {
  buildKeyIssues,
  buildPriceStory,
  fmtStoryPct,
  loadConcallStory,
  storySession,
  type StoryIssue,
} from '../lib/stockStory';
import type { ConcallEntry, HistoryRow, NewsArticle, StockAnalysis } from '../types';
import './StockStory.css';

function MoveList({ rows }: { rows: PriceStoryRow[] }) {
  if (!rows.length) {
    return <p className="story-empty">Not enough daily candles yet to call a notable move.</p>;
  }
  return (
    <ol className="story-move-list">
      {rows.map((move) => (
        <li key={move.date}>
          <span className="story-move-date">{storySession(move.date)}</span>
          <b className={move.changePct >= 0 ? 'up' : 'down'}>{fmtStoryPct(move.changePct)}</b>
          <span className="story-move-close">₹{move.close.toLocaleString('en-IN', { maximumFractionDigits: 2 })}</span>
          {move.volumeRatio != null ? <span className="story-move-vol">{move.volumeRatio.toFixed(1)}× volume</span> : null}
          <small>{move.tag}</small>
        </li>
      ))}
    </ol>
  );
}

type PriceStoryRow = ReturnType<typeof buildPriceStory>['moves'][number];

function IssueList({ issues }: { issues: StoryIssue[] }) {
  if (!issues.length) {
    return <p className="story-empty">No material issue flagged by the model, management scan or latest concall.</p>;
  }
  return (
    <ul className="story-issues-list">
      {issues.map((issue, index) => (
        <li key={`${index}-${issue.text.slice(0, 24)}`}>
          <span className={`story-dot ${issue.severity}`} aria-hidden="true" />
          <div>
            <p>{issue.text}</p>
            <small>{issue.source}</small>
          </div>
        </li>
      ))}
    </ul>
  );
}

export default function StockStory({
  symbol,
  rows,
  headlines,
  analysis,
}: {
  symbol: string;
  rows: HistoryRow[];
  headlines: NewsArticle[];
  analysis?: StockAnalysis;
}) {
  const [concall, setConcall] = useState<ConcallEntry | null>(null);

  useEffect(() => {
    let live = true;
    setConcall(null);
    loadConcallStory(symbol).then((entry) => {
      if (live) setConcall(entry);
    });
    return () => {
      live = false;
    };
  }, [symbol]);

  const price = useMemo(() => buildPriceStory(rows), [rows]);
  const issues = useMemo(() => buildKeyIssues(analysis, concall, headlines), [analysis, concall, headlines]);

  return (
    <section id="stock-story" className="stock-story" aria-label="Notable price movement and key issues">
      <div className="story-grid">
        <article className="story-card story-moves">
          <header className="story-head">
            <div>
              <h3>Notable price movement</h3>
              <p>Largest daily moves in the last 30 sessions, with volume backing.</p>
            </div>
            <span className="story-source">NSE daily closes</span>
          </header>

          <div className="story-stats">
            <div>
              <span>1 week</span>
              <b className={price.weekPct == null ? '' : price.weekPct >= 0 ? 'up' : 'down'}>{fmtStoryPct(price.weekPct)}</b>
            </div>
            <div>
              <span>1 month</span>
              <b className={price.monthPct == null ? '' : price.monthPct >= 0 ? 'up' : 'down'}>{fmtStoryPct(price.monthPct)}</b>
            </div>
            <div>
              <span>From 52w high</span>
              <b className={price.fromHighPct == null ? '' : price.fromHighPct >= 0 ? 'up' : 'down'}>{fmtStoryPct(price.fromHighPct)}</b>
            </div>
            <div>
              <span>52w range</span>
              <b>{price.rangePct == null ? '—' : `${price.rangePct}%`}</b>
            </div>
          </div>

          <MoveList rows={price.moves} />

          <p className="story-foot">
            {price.high52 != null && price.low52 != null
              ? `52-week range ₹${price.low52.toLocaleString('en-IN')} – ₹${price.high52.toLocaleString('en-IN')}. `
              : ''}
            Close on {storySession(price.latestDate)}. Volume is versus the prior 20-session average.
          </p>
        </article>

        <article className="story-card story-issues">
          <header className="story-head">
            <div>
              <h3>Key issues</h3>
              <p>What the latest model, filings and coverage flag for {symbol}.</p>
            </div>
            <span className="story-source">{issues.length ? `${issues.length} flagged` : 'clean'}</span>
          </header>

          <IssueList issues={issues} />

          <p className="story-foot">
            Sources: model risk screens · management and filing scan · BSE earnings calls · recent headlines.
            Informational only, not investment advice.
          </p>
        </article>
      </div>
    </section>
  );
}
