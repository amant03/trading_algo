import { useEffect, useId, useState } from 'react';
import {
  formatRatio,
  loadRatios,
  ratioUnitLabel,
  type RatioCard,
  type RatiosSnapshot,
} from '../lib/ratios';
import type { StockAnalysis } from '../types';
import { withRatioDirection } from '../lib/ratioDirection';
import { useBasis } from '../lib/basisContext';
import { analysisForView } from '../lib/consolidation';

interface Props {
  symbol: string;
  analysis?: StockAnalysis | null;
}

const GROWTH_KEYS = new Set(['sales growth', 'profit growth', 'income growth']);

/** Client-side TTM fallback when the ratios endpoint had no live Screener read. */
function fallbackTtm(
  card: RatioCard,
  analysis: StockAnalysis | null | undefined,
  basisView: 'consolidated' | 'standalone',
): number | null {
  if (!analysis) return null;
  const fin = analysis.financials;
  const view = fin?.views?.[basisView];
  if (!view) return null;
  const m = analysis.metrics;
  if (card.key === 'roe') return m?.roe ?? view.snapshot?.roe ?? null;
  if (card.key === 'roce') return m?.roce ?? view.snapshot?.roce ?? null;
  const ranges = view.ranges ?? [];
  if (card.key === 'sales growth') return ranges.find((range) => /sales growth/i.test(range.label))?.ttm ?? null;
  if (card.key === 'profit growth') return ranges.find((range) => /profit growth/i.test(range.label))?.ttm ?? null;
  return null;
}

function InfoTip({ text }: { text: string }) {
  const id = useId();
  return (
    <span className="ratio-info">
      <button type="button" className="ratio-info-btn" aria-label="What this ratio means" aria-describedby={id}>
        i
      </button>
      <span className="ratio-info-pop" role="tooltip" id={id}>
        {text}
      </span>
    </span>
  );
}

function Sparkline({ card }: { card: RatioCard }) {
  const [active, setActive] = useState<number | null>(null);
  const points = card.series;
  if (points.length < 2) return null;

  const width = 240;
  const height = 64;
  const pad = 7;
  const values = points.map((point) => point.value);
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min || Math.abs(max) || 1;
  const x = (index: number) => pad + (index * (width - pad * 2)) / (points.length - 1);
  const y = (value: number) => height - pad - ((value - min) / span) * (height - pad * 2);
  const line = points
    .map((point, index) => `${index === 0 ? 'M' : 'L'}${x(index).toFixed(1)},${y(point.value).toFixed(1)}`)
    .join(' ');
  const area = `${line} L${x(points.length - 1).toFixed(1)},${height - pad} L${x(0).toFixed(1)},${height - pad} Z`;
  const shown = points[active ?? points.length - 1];
  const gradient = `ratio-grad-${card.key.replace(/[^a-z0-9]+/g, '-')}`;

  return (
    <div className="ratio-spark">
      <div className="ratio-spark-read" aria-live="polite">
        <span>{shown.label}</span>
        <b>{formatRatio(shown.value, card.chartUnit)}</b>
      </div>
      <svg viewBox={`0 0 ${width} ${height}`} role="img" aria-label={`${card.label} five-year trend`}>
        <defs>
          <linearGradient id={gradient} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="var(--accent)" stopOpacity="0.22" />
            <stop offset="100%" stopColor="var(--accent)" stopOpacity="0.02" />
          </linearGradient>
        </defs>
        <path d={area} fill={`url(#${gradient})`} />
        <path
          d={line}
          fill="none"
          stroke="var(--accent)"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        {points.map((point, index) => (
          <circle
            key={`${point.label}-${index}`}
            className={`ratio-dot${index === (active ?? points.length - 1) ? ' is-active' : ''}`}
            cx={x(index)}
            cy={y(point.value)}
            r={index === (active ?? points.length - 1) ? 3.4 : 2.1}
            tabIndex={0}
            aria-label={`${point.label}: ${formatRatio(point.value, card.chartUnit)}`}
            onMouseEnter={() => setActive(index)}
            onFocus={() => setActive(index)}
            onMouseLeave={() => setActive(null)}
            onBlur={() => setActive(null)}
          >
            <title>{`${point.label}: ${formatRatio(point.value, card.chartUnit)}`}</title>
          </circle>
        ))}
      </svg>
    </div>
  );
}

function RatioTile({
  card,
  analysis,
  basisView,
}: {
  card: RatioCard;
  analysis?: StockAnalysis | null;
  basisView: 'consolidated' | 'standalone';
}) {
  const hasChart = card.series.length > 1;
  const ttm = card.noTtm ? null : (card.ttm ?? fallbackTtm(card, analysis, basisView));
  const showTtm = !card.noTtm && (ttm != null || GROWTH_KEYS.has(card.key));
  const missing =
    card.na ||
    (card.value == null &&
      ttm == null &&
      card.y1 == null &&
      card.y3 == null &&
      card.y5 == null &&
      !card.series.length);
  const averages: { label: string; value: number | null; isTtm?: boolean }[] = [
    ...(showTtm ? [{ label: 'TTM', value: ttm, isTtm: true }] : []),
    { label: '1 Year', value: card.y1 },
    { label: '3 Year', value: card.y3 },
    { label: '5 Year', value: card.y5 },
  ].filter((entry) => entry.isTtm || entry.value != null);

  return (
    <article className="ratio-card">
      <header>
        <h4>
          {card.label}
          {card.unit === 'cr' && !hasChart ? <span className="ratio-unit"> {ratioUnitLabel(card.unit)}</span> : null}
          {card.info ? <InfoTip text={withRatioDirection(card.info, card.label)} /> : null}
        </h4>
      </header>

      {hasChart ? (
        <>
          <Sparkline card={card} />
          {averages.length ? (
            <div className="ratio-averages">
              {averages.map((entry) => (
                <div key={entry.label} className={`ratio-avg${entry.isTtm ? ' is-ttm' : ''}`}>
                  <span>{entry.label}</span>
                  <b>{formatRatio(entry.value, card.unit)}</b>
                </div>
              ))}
            </div>
          ) : null}
        </>
      ) : (
        <div className="ratio-single">
          <b>{missing ? 'NA' : formatRatio(ttm ?? card.value, card.unit)}</b>
          <span>{missing ? 'not reported' : ttm != null ? 'TTM' : 'latest'}</span>
        </div>
      )}
    </article>
  );
}

export default function RatioCharts({ symbol, analysis }: Props) {
  const basis = useBasis();
  const basisView: 'consolidated' | 'standalone' =
    basis.resolution.available.length > 0
      ? basis.view
      : (analysis?.financials?.defaultView ?? 'consolidated');
  const scoped = analysisForView(analysis, basisView) ?? analysis ?? null;
  const [data, setData] = useState<RatiosSnapshot | null>(null);
  const [state, setState] = useState<'loading' | 'ready' | 'missing'>('loading');

  useEffect(() => {
    let alive = true;
    setState('loading');
    loadRatios(symbol, basisView)
      .then((result) => {
        if (!alive) return;
        const matches = !result?.view || result.view === basisView;
        setData(matches ? result : null);
        setState(result && matches ? 'ready' : 'missing');
      })
      .catch(() => {
        if (alive) setState('missing');
      });
    return () => {
      alive = false;
    };
  }, [symbol, basisView]);

  if (state === 'loading') {
    return (
      <section className="panel ratios-panel">
        <div className="panel-title">
          <h3>Financial ratios</h3>
          <span className="hint">loading trends</span>
        </div>
        <div className="ratio-grid ratio-grid-loading" aria-hidden="true">
          {[0, 1, 2, 3].map((index) => (
            <div key={index} className="ratio-card ratio-card-skeleton" />
          ))}
        </div>
      </section>
    );
  }

  if (state === 'missing' || !data || !data.cards.length) return null;

  return (
    <section className="panel ratios-panel">
      <div className="panel-title">
        <h3>Financial ratios</h3>
        <span className="hint">{data.asOf ? `5-year trend - ${data.asOf}` : '5-year trend'} - {basisView}</span>
      </div>
      <div className="ratio-grid">
        {data.cards.map((card) => (
          <RatioTile key={card.key} card={card} analysis={scoped} basisView={basisView} />
        ))}
      </div>
    </section>
  );
}
