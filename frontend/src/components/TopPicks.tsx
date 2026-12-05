import { useNavigate } from 'react-router-dom';
import { cls } from '../format';
import type { ScreenData } from '../lib/screenData';

function tone(score: number, rating?: string): 'up' | 'down' | 'amber' {
  if (rating === 'Strong Buy' || rating === 'Buy') return 'up';
  if (rating === 'Strong Sell' || rating === 'Sell') return 'down';
  if (score >= 58) return 'up';
  if (score >= 44) return 'amber';
  return 'down';
}

function verdictWord(combined: number): string {
  if (combined >= 72) return 'Strong';
  if (combined >= 58) return 'Buy';
  if (combined >= 44) return 'Hold';
  return 'Weak';
}

/**
 * Progressive-disclosure preview: the top blended ideas, one line each.
 * Detail lives one click away (stock page) or one hop away (full screener).
 * Takes shared screen data so the page can also show the "strong on both"
 * stat without a second fetch.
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
      {combined.slice(0, limit).map((p, i) => (
        <button key={p.symbol} type="button" className="pick-row" onClick={() => navigate(`/stock/${p.symbol}`)}>
          <span className="pick-rank mono dim">{i + 1}</span>
          <span className="pick-id">
            <span className="sym">{p.symbol}</span>
            <span className="name-cell" title={p.name}>{p.name}</span>
          </span>
          <span className="pick-scores">
            <span className="pick-score">
              <span className="dim">Tech</span>
              <b className={tone(p.techScore)}>{p.techScore}</b>
            </span>
            <span className="pick-score">
              <span className="dim">Fund</span>
              <b className={tone(p.fundaScore, p.rating)}>{p.fundaScore}</b>
            </span>
            <span className="pick-score">
              <span className="dim">Blend</span>
              <b className={tone(p.combined)}>{p.combined}</b>
            </span>
          </span>
          <span className={cls('pick-verdict', tone(p.combined))}>{verdictWord(p.combined)}</span>
        </button>
      ))}
      <div className="hint" style={{ padding: '8px 2px 0', lineHeight: 1.55 }}>
        Ranked by the blended score — 50% technical + 50% fundamental.
        {' '}{bothCount} name{bothCount === 1 ? '' : 's'} currently score Buy on both.
      </div>
    </div>
  );
}
