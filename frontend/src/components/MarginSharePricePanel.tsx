import { useEffect, useMemo, useState } from 'react';
import MarginReactionChart from './MarginReactionChart';
import InfoTip from './InfoTip';
import { buildMarginReaction, marginHistory, type MarginReactionPoint } from '../lib/costStory';
import { loadMarketHistory } from '../lib/marketHistory';
import { useBasis } from '../lib/basisContext';
import type { StockAnalysis } from '../types';

/**
 * Operating margin vs share price for every stock. Independent of commodity
 * linkage so companies without a linked commodity still show the history.
 */
export default function MarginSharePricePanel({
  symbol,
  analysis,
}: {
  symbol: string;
  analysis: StockAnalysis | null | undefined;
}) {
  const basis = useBasis();
  const basisView = basis.resolution.available.length > 0 ? basis.view : (analysis?.financials?.defaultView ?? 'consolidated');
  const series = useMemo(() => marginHistory(analysis, basisView), [analysis, basisView]);
  const [points, setPoints] = useState<MarginReactionPoint[]>([]);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let live = true;
    setPoints([]);
    setFailed(false);
    if (series.length < 1) {
      setLoading(false);
      return () => {
        live = false;
      };
    }
    setLoading(true);
    loadMarketHistory(symbol, '10y')
      .then((rows) => {
        if (!live) return;
        setPoints(buildMarginReaction(series, rows));
        setLoading(false);
      })
      .catch(() => {
        if (!live) return;
        setFailed(true);
        setLoading(false);
      });
    return () => {
      live = false;
    };
  }, [symbol, series]);

  const latest = series[series.length - 1];
  const span = series.length >= 2 ? `${series[0].label} – ${latest.label}` : '';

  return (
    <section className="panel cm-panel margin-share-panel" aria-label="Operating margin vs share price">
      <div className="panel-title cm-head">
        <div className="cm-title">
          <h3>Operating margin vs share price</h3>
          <InfoTip
            above
            text="Reported annual operating margin (from the income statement) plotted beside the share price at each fiscal year end, indexed to 100 at the first year. History only, not a forecast or proof of cause."
            label="About operating margin vs share price"
          />
        </div>
        <span className="hint">{span || 'annual history'}</span>
      </div>

      {loading ? (
        <p className="cm-empty" role="status">Loading share price history…</p>
      ) : points.length >= 1 ? (
        <>
          <p className="cm-sub">
            Reported operating margin and the share price at each fiscal year end
            {points.length > 1 ? ', indexed to 100 at the first matched year' : ''}. Read them together to see how the
            stock behaved through past margin cycles.
          </p>
          <MarginReactionChart points={points} symbol={symbol} />
          <p className="cm-hint">
            {points.length === 1
              ? 'Only one fiscal year matches the available share price history so far; more points appear as the price history grows. '
              : ''}
            Higher margin usually supports profit and the share price, but price also moves on growth, debt and overall
            market mood.
          </p>
        </>
      ) : (
        <p className="cm-empty">
          {failed
            ? 'Share price history could not be loaded right now.'
            : series.length < 1
              ? 'At least one reported year with an operating margin is needed to plot this history.'
              : 'No share price history matched these fiscal year ends yet.'}
        </p>
      )}
    </section>
  );
}
