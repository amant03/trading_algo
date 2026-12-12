import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { cls } from '../format';
import type { ScreenData } from '../lib/screenData';

type Pick = ScreenData['combined'][number];

function tone(score: number, rating?: string): 'up' | 'down' | 'amber' {
  if (rating === 'Strong Buy' || rating === 'Buy') return 'up';
  if (rating === 'Strong Sell' || rating === 'Sell') return 'down';
  if (score >= 58) return 'up';
  if (score >= 44) return 'amber';
  return 'down';
}

function verdictWord(combined: number): string {
  if (combined >= 72) return 'Strong';
  if (combined >= 58) return 'Good';
  if (combined >= 44) return 'Mixed';
  return 'Weak';
}

/** A plain sentence a new investor can use without knowing the score maths. */
function plainReason(p: Pick): string {
  const chartStrong = p.techScore >= 58;
  const businessStrong = p.fundaScore >= 58 || p.rating === 'Buy' || p.rating === 'Strong Buy';
  if (chartStrong && businessStrong) return 'Chart and business both score well';
  if (chartStrong) return 'Chart is stronger than the business score';
  if (businessStrong) return 'Business is stronger than the chart score';
  return 'Mixed signals — neither side is strong';
}

/**
 * Progressive-disclosure preview: the top blended ideas, one line each.
 * The default row answers "what is it and why" in plain words. Component
 * scores and the exact blend are one toggle away; the full working is on the
 * stock page or the screener.
 */
export default function TopPicks({ data, limit = 5 }: { data: ScreenData; limit?: number }) {
  const navigate = useNavigate();
  const [showScores, setShowScores] = useState(false);
  const { loading, err, combined, bothCount } = data;

  if (loading && !combined.length) {
    return <div className="dim" style={{ fontSize: 12, padding: '4px 2px' }}>Loading today's screen…</div>;
  }
  if (err && !combined.length) {
    return <div className="empty">{err}</div>;
  }
  if (!combined.length) {
    return (
      <div className="empty">
        No names have both a technical and a fundamental score yet — the nightly automation fills these in.
      </div>
    );
  }

  return (
    <div className="pick-list">
      <div className="pick-toolbar">
        <span className="hint">Top {Math.min(limit, combined.length)} by overall score</span>
        <button
          type="button"
          className="pick-detail-toggle"
          aria-pressed={showScores}
          onClick={() => setShowScores((value) => !value)}
        >
          {showScores ? 'Hide score details' : 'Show score details'}
        </button>
      </div>

      {combined.slice(0, limit).map((p, i) => (
        <button key={p.symbol} type="button" className="pick-row" onClick={() => navigate(`/stock/${p.symbol}`)}>
          <span className="pick-rank mono dim">{i + 1}</span>
          <span className="pick-id">
            <span className="sym">{p.symbol}</span>
            <span className="name-cell" title={p.name}>{p.name}</span>
            <span className="pick-why">{plainReason(p)}</span>
          </span>
          {showScores ? (
            <span className="pick-scores">
              <span className="pick-score">
                <span className="dim">Chart</span>
                <b className={tone(p.techScore)}>{p.techScore}</b>
              </span>
              <span className="pick-score">
                <span className="dim">Business</span>
                <b className={tone(p.fundaScore, p.rating)}>{p.fundaScore}</b>
              </span>
            </span>
          ) : null}
          <span className="pick-overall">
            <span className="dim">Overall</span>
            <b className={tone(p.combined)}>{p.combined}</b>
          </span>
          <span className={cls('pick-verdict', tone(p.combined))}>{verdictWord(p.combined)}</span>
        </button>
      ))}

      <div className="hint pick-foot">
        Overall = 50% chart + 50% business. {bothCount} name{bothCount === 1 ? '' : 's'} currently score well on both.
        <details className="disclosure pick-method" data-ux-disclosure data-tier="2">
          <summary>How this is ranked</summary>
          <p>
            The chart score comes from the daily technical rating. The business score is the quality, growth and value
            checklist. We average the two and sort. A high score is a prompt to investigate, not a recommendation.
          </p>
        </details>
      </div>
    </div>
  );
}
