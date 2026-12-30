import { useNavigate, useSearchParams } from 'react-router-dom';
import LensBoard from '../components/LensBoard';
import InsightBoard from '../components/InsightBoard';
import AttractiveScan from '../components/AttractiveScan';
import CustomScreener from '../components/CustomScreener';
import LongTermShifts from '../components/LongTermShifts';
import CorrectionBreakout from '../components/CorrectionBreakout';
import { openStock } from '../lib/stockNav';

/**
 * The product's front door: one filterable table over technical, fundamental
 * and blended scores, plus the live TradingView scan. Everything here is
 * progressive — a score first, the full formula one click away in the detail
 * modal, the full stock analysis two clicks away.
 */
type ScreenerView = 'scores' | 'insights' | 'shifts' | 'breakout' | 'live' | 'custom';
const VIEW_IDS: ScreenerView[] = ['custom', 'scores', 'insights', 'shifts', 'breakout', 'live'];

export default function Screener() {
  const [searchParams, setSearchParams] = useSearchParams();
  const viewParam = searchParams.get('view');
  const view: ScreenerView = VIEW_IDS.includes(viewParam as ScreenerView) ? (viewParam as ScreenerView) : 'custom';
  const setView = (next: ScreenerView) => {
    if (next === view) return;
    const params = new URLSearchParams(searchParams);
    if (next === 'custom') params.delete('view');
    else params.set('view', next);
    setSearchParams(params);
  };
  const navigate = useNavigate();

  return (
    <div>
      <h1 style={{ marginBottom: 4 }}>Stock screener</h1>
      <p className="muted" style={{ marginBottom: 16, fontSize: 13 }}>
        Rank NSE names by technical, fundamental, a blend of both, or the Insights scores. Sort by any column and
        click any row to open its full stock analysis.
      </p>

      <div className="seg" role="tablist" aria-label="Screener view" style={{ marginBottom: 16 }}>
        <button
          type="button"
          className={view === 'custom' ? 'active' : ''}
          onClick={() => setView('custom')}
        >
          Stock table
        </button>
        <button
          type="button"
          className={view === 'scores' ? 'active' : ''}
          onClick={() => setView('scores')}
        >
          Score boards
        </button>
        <button
          type="button"
          className={view === 'insights' ? 'active' : ''}
          onClick={() => setView('insights')}
        >
          Insights
        </button>
        <button
          type="button"
          className={view === 'shifts' ? 'active' : ''}
          onClick={() => setView('shifts')}
        >
          Long term shifts
        </button>
        <button
          type="button"
          className={view === 'breakout' ? 'active' : ''}
          onClick={() => setView('breakout')}
        >
          Correction &amp; breakout
        </button>
        <button
          type="button"
          className={view === 'live' ? 'active' : ''}
          onClick={() => setView('live')}
        >
          Live scan
        </button>
      </div>

      {view === 'scores' ? (
        <LensBoard />
      ) : view === 'insights' ? (
        <InsightBoard />
      ) : view === 'shifts' ? (
        <LongTermShifts />
      ) : view === 'breakout' ? (
        <CorrectionBreakout />
      ) : view === 'custom' ? (
        <CustomScreener />
      ) : (
        <AttractiveScan
          onPick={(sym, market) => {
            // Only NSE symbols map to a stock page; US tickers go to the US screen.
            if (market === 'in') openStock(sym);
            else navigate('/us');
          }}
        />
      )}
    </div>
  );
}
