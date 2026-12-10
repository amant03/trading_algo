import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import LensBoard from '../components/LensBoard';
import AttractiveScan from '../components/AttractiveScan';
import CustomScreener from '../components/CustomScreener';

/**
 * The product's front door: one filterable table over technical, fundamental
 * and blended scores, plus the live TradingView scan. Everything here is
 * progressive — a score first, the full formula one click away in the detail
 * modal, the full stock analysis two clicks away.
 */
export default function Screener() {
  const [view, setView] = useState<'scores' | 'live' | 'custom'>('scores');
  const navigate = useNavigate();

  return (
    <div>
      <h1 style={{ marginBottom: 4 }}>Stock screener</h1>
      <p className="muted" style={{ marginBottom: 16, fontSize: 13 }}>
        Rank NSE names by technical, fundamental, or a blend of both. Click any row for the score breakdown —
        click <b>Open</b> for the full stock analysis.
      </p>

      <div className="seg" role="tablist" aria-label="Screener view" style={{ marginBottom: 16 }}>
        <button
          type="button"
          className={view === 'scores' ? 'active' : ''}
          onClick={() => setView('scores')}
        >
          Score boards
        </button>
        <button
          type="button"
          className={view === 'live' ? 'active' : ''}
          onClick={() => setView('live')}
        >
          Live scan
        </button>
        <button
          type="button"
          className={view === 'custom' ? 'active' : ''}
          onClick={() => setView('custom')}
        >
          Custom screener
        </button>
      </div>

      {view === 'scores' ? (
        <LensBoard />
      ) : view === 'custom' ? (
        <CustomScreener />
      ) : (
        <AttractiveScan
          onPick={(sym, market) => {
            // Only NSE symbols map to a stock page; US tickers go to the US screen.
            navigate(market === 'in' ? `/stock/${sym}` : '/us');
          }}
        />
      )}
    </div>
  );
}
