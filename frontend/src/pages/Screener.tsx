import { useRef, type KeyboardEvent } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import LensBoard from '../components/LensBoard';
import InsightBoard from '../components/InsightBoard';
import AttractiveScan from '../components/AttractiveScan';
import CustomScreener from '../components/CustomScreener';
import LongTermShifts from '../components/LongTermShifts';
import CorrectionBreakout from '../components/CorrectionBreakout';
import { openStock } from '../lib/stockNav';
import { rovingIndex } from '../lib/menuKeyboard';

/**
 * The product's front door: one filterable table over technical, fundamental
 * and blended scores, plus the live TradingView scan. Everything here is
 * progressive — a score first, the full formula one click away in the detail
 * modal, the full stock analysis two clicks away.
 */
type ScreenerView = 'scores' | 'insights' | 'shifts' | 'breakout' | 'live' | 'custom';
const VIEWS: { id: ScreenerView; label: string }[] = [
  { id: 'custom', label: 'Stock table' },
  { id: 'scores', label: 'Score boards' },
  { id: 'insights', label: 'Insights' },
  { id: 'shifts', label: 'Long term shifts' },
  { id: 'breakout', label: 'Correction & breakout' },
  { id: 'live', label: 'Live scan' },
];
const VIEW_IDS: ScreenerView[] = VIEWS.map((item) => item.id);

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
  const tabRefs = useRef<(HTMLButtonElement | null)[]>([]);

  const onTabListKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const currentIndex = VIEW_IDS.indexOf(view);
    const nextIndex = rovingIndex(event.key, currentIndex, VIEW_IDS.length, 'horizontal');
    if (nextIndex == null || nextIndex < 0) return;
    event.preventDefault();
    setView(VIEW_IDS[nextIndex]);
    tabRefs.current[nextIndex]?.focus();
  };

  return (
    <div className="screener-page">
      <header className="scr-head">
        <h1>Stock screener</h1>
        <p className="scr-subtitle">Rank NSE companies by ratios and scores.</p>
      </header>

      <div
        className="scr-tabs"
        role="tablist"
        aria-label="Screener view"
        aria-orientation="horizontal"
        onKeyDown={onTabListKeyDown}
      >
        {VIEWS.map((item, index) => {
          const active = view === item.id;
          return (
            <button
              key={item.id}
              ref={(el) => {
                tabRefs.current[index] = el;
              }}
              type="button"
              role="tab"
              id={`screener-tab-${item.id}`}
              aria-selected={active}
              aria-controls="screener-tabpanel"
              tabIndex={active ? 0 : -1}
              className={active ? 'active' : undefined}
              onClick={() => setView(item.id)}
            >
              {item.label}
            </button>
          );
        })}
      </div>

      <div className="scr-tabpanel" role="tabpanel" id="screener-tabpanel" aria-labelledby={`screener-tab-${view}`}>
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
    </div>
  );
}
