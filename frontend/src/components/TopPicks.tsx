import { useNavigate } from 'react-router-dom';
import { cls } from '../format';
import { overallScoreLabel } from '../lib/insightScore';
import type { ScreenData } from '../lib/screenData';

type Pick = ScreenData['combined'][number];

function tone(score: number, rating?: string): 'up' | 'down' | 'amber' {
  if (rating === 'Strong Buy' || rating === 'Buy') return 'up';
  if (rating === 'Strong Sell' || rating === 'Sell') return 'down';
  if (score >= 58) return 'up';
  if (score >= 44) return 'amber';
  return 'down';
}

/**
 * Compact top blended ideas: one slim row per name with its technical score,
 * fundamental score, and their combined score side by side.
 */
export default function TopPicks({ data, limit = 5 }: { data: ScreenData; limit?: number }) {
  const navigate = useNavigate();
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
        <span className="hint">Top {Math.min(limit, combined.length)} by combined score — 50% technical + 50% fundamental. Scores out of 100.</span>
      </div>

      {combined.slice(0, limit).map((p, i) => (
        <button key={p.symbol} type="button" className="pick-row" onClick={() => navigate(`/stock/${p.symbol}`)}>
          <span className="pick-rank mono dim">{i + 1}</span>
          <span className="pick-id">
            <span className="sym">{p.symbol}</span>
            <span className="name-cell" title={p.name}>{p.name}</span>
          </span>
          <span className="pick-scores">
            <span className="pick-score">
              <span className="dim">Technical</span>
              <b className={tone(p.techScore)}>{p.techScore}</b>
            </span>
            <span className="pick-score">
              <span className="dim">Fundamental</span>
              <b className={tone(p.fundaScore, p.rating)}>{p.fundaScore}</b>
            </span>
            <span className="pick-score pick-score-combined">
              <span className="dim">Combined</span>
              <b className={tone(p.combined)}>
                {p.combined}
                <small className={cls('pick-verdict-inline', tone(p.combined))}>{overallScoreLabel(p.combined)}</small>
              </b>
            </span>
          </span>
        </button>
      ))}

      <div className="hint pick-foot">
        Combined = 50% chart (technical) + 50% business (fundamental). {bothCount} name{bothCount === 1 ? '' : 's'} currently
        score well on both. How this is ranked: the chart score comes from the daily technical rating, the business
        score is the quality, growth and value checklist, and we average the two and sort. A high score is a prompt to
        investigate, not a recommendation.
      </div>
    </div>
  );
}
