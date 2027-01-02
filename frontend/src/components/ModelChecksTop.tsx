import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import type { NewsArticle, StockAnalysis } from '../types';
import type { TechnicalRating } from '../lib/ratings';
import { useBasis } from '../lib/basisContext';
import { analysisForView } from '../lib/consolidation';
import { useInsightScores } from '../lib/useInsightScores';
import {
  insightComparisonUrl,
  overallScoreLabel,
  scoreReadout,
  weightedOverallScore,
} from '../lib/insightScore';
import {
  OVERALL_BLEND_NOTE,
  buildModelCheckRows,
} from '../lib/overviewChecks';
import { indicatorVoteSummary } from '../lib/stockInsightCopy';
import { buildScoreParts, ScoreWhyModal, type WhyKind } from './OverallScore';
import InfoTip from './InfoTip';
import ScoreGauge, { scoreTone } from './ScoreGauge';
import { cls } from '../format';

interface Props {
  symbol: string;
  analysis?: StockAnalysis;
  headlines: NewsArticle[];
  technicalTrend: string | null;
  techVotes?: TechnicalRating;
  onOpenTab?: (tab: 'technical' | 'fundamentals') => void;
  modelAttempted?: boolean;
  modelBusy?: boolean;
  modelRetryFailed?: boolean;
  onRetry?: () => void;
}

/**
 * Full-width Model checks card shown at the top of every stock Overview:
 * speedometer gauge for the overall score, compact horizon cards and the
 * existing "Why this score" dialogs.
 */
export default function ModelChecksTop({
  symbol,
  analysis: rawAnalysis,
  headlines,
  technicalTrend,
  techVotes,
  onOpenTab,
  modelAttempted = true,
  modelBusy = false,
  modelRetryFailed = false,
  onRetry,
}: Props) {
  const basis = useBasis();
  const basisView =
    basis.resolution.available.length > 0
      ? basis.view
      : (rawAnalysis?.financials?.defaultView ?? 'consolidated');
  const analysis = useMemo(
    () => (rawAnalysis ? analysisForView(rawAnalysis, basisView) ?? rawAnalysis : undefined),
    [rawAnalysis, basisView],
  );
  const fallbackTech =
    techVotes && techVotes.buy + techVotes.neutral + techVotes.sell > 0
      ? Math.round(((techVotes.score + 1) / 2) * 100)
      : null;
  const { ready, techRating, breakdown } = useInsightScores(symbol, analysis, headlines, fallbackTech);
  const [why, setWhy] = useState<WhyKind | null>(null);

  const verdict = analysis?.verdict;
  const fundamentalNote = verdict
    ? `${verdict.rating} · ${verdict.grade}`
    : 'No fundamental model';

  const parts = useMemo(
    () =>
      buildScoreParts({
        technicalScore: breakdown.technical,
        technicalNote: techRating.label,
        fundamentalScore: breakdown.fundamental,
        fundamentalNote,
        newsScore: breakdown.news,
        guidanceScore: breakdown.guidance,
        guidanceNote: breakdown.guidanceNote,
        creditScore: breakdown.credit,
        creditNote: breakdown.creditNote,
        sectorScore: breakdown.sectorScore,
        sectorNote: breakdown.sectorNote,
      }),
    [breakdown, techRating.label, fundamentalNote],
  );

  const overall = weightedOverallScore(parts).score ?? breakdown.overall ?? null;
  const overallLabel = overall != null ? overallScoreLabel(overall) : 'No read';
  const shortTerm = scoreReadout(breakdown.technical);
  const longTerm = scoreReadout(breakdown.fundamental);
  const rows = buildModelCheckRows({
    overall,
    shortTermScore: breakdown.technical,
    longTermScore: breakdown.fundamental,
  });
  const horizonRows = rows.filter((row) => row.kind !== 'overall');

  const voteSource =
    techVotes && techVotes.buy + techVotes.neutral + techVotes.sell > 0
      ? techVotes
      : techRating.buy + techRating.neutral + techRating.sell > 0
        ? techRating
        : null;

  const head = (
    <div className="model-top-head">
      <div>
        <h2 id="stock-model-top-title">Model checks</h2>
        <p>Weighted checks on price, fundamentals, news, guidance and sector trend. Research only, not a recommendation.</p>
      </div>
      <InfoTip
        above="right"
        text="Six weighted inputs: technical 20%, fundamental 25%, credit 10%, news 15%, guidance 10% and sector trend 20%. Missing inputs are reweighted. Heuristics for research, not probabilities or recommendations."
        label="About model checks"
      />
    </div>
  );

  if (!analysis) {
    return (
      <section className="panel stock-model-top stock-model-top-pending" aria-labelledby="stock-model-top-title">
        {head}
        <div className="model-top-grid">
          <div className="model-top-gauge-col">
            <ScoreGauge score={null} label={modelAttempted ? 'Unavailable' : 'Loading'} caption="Model checks" />
          </div>
          <div className={`model-top-pending-copy${modelRetryFailed ? ' is-failed' : ''}`} role="status" aria-live="polite">
            <strong>{modelAttempted ? 'Model checks unavailable' : 'Loading model checks…'}</strong>
            <p>
              {modelAttempted
                ? 'Published fundamental scores are not available for this stock right now.'
                : 'Fetching the latest model scores and reference values.'}
            </p>
            {modelRetryFailed && <span className="model-retry-error">Still unavailable. Try again in a moment.</span>}
            {modelAttempted && onRetry && (
              <button type="button" className="btn slim" onClick={onRetry} disabled={modelBusy}>
                {modelBusy ? 'Reloading…' : 'Retry'}
              </button>
            )}
          </div>
        </div>
      </section>
    );
  }

  if (!ready) {
    return (
      <section className="panel stock-model-top stock-model-top-pending" aria-labelledby="stock-model-top-title">
        {head}
        <div className="model-top-grid">
          <div className="model-top-gauge-col">
            <ScoreGauge score={null} label="Loading" caption="Model checks" />
          </div>
          <div className="model-top-pending-copy" role="status" aria-live="polite">
            <strong>Loading model checks…</strong>
            <p>Reading the published score inputs.</p>
          </div>
        </div>
      </section>
    );
  }

  return (
    <section className="panel stock-model-top" aria-labelledby="stock-model-top-title">
      {head}
      <div className="model-top-grid">
        <div className="model-top-gauge-col">
          <ScoreGauge score={overall} label={overallLabel} caption="Overall model check" />
          <button
            type="button"
            className="ov-why-link model-top-why model-top-why-overall"
            aria-label="Why this score: Overall model check"
            onClick={() => setWhy('overall')}
          >
            Why this score
          </button>
          <Link to={insightComparisonUrl('overall')} className="ov-text-link model-top-compare">
            Compare with others
          </Link>
          {voteSource && (
            <p className="model-top-votes">
              {indicatorVoteSummary(voteSource)} · <strong>{voteSource.label}</strong>
            </p>
          )}
        </div>

        <div className="model-top-body">
          <ul className="model-top-horizons">
            {horizonRows.map((row) => (
              <li key={row.kind} className={cls('model-top-horizon', `tone-${scoreTone(row.score)}`)}>
                <div className="model-top-h-head">
                  <span className="model-top-h-label">{row.label}</span>
                  <span className={`model-top-h-pill tone-${scoreTone(row.score)}`}>{row.rating}</span>
                </div>
                <div className="model-top-h-figure">
                  <b>{row.value}</b>
                  {row.value !== '—' && <small>/100</small>}
                </div>
                <span className="model-top-h-lens">{row.lens}</span>
                <button
                  type="button"
                  className="ov-why-link model-top-why"
                  aria-label={`Why this score: ${row.label}`}
                  onClick={() => setWhy(row.kind)}
                >
                  Why this score
                </button>
                <Link
                  to={insightComparisonUrl(row.kind === 'long' ? 'long' : 'short')}
                  className="ov-text-link model-top-compare"
                >
                  Compare with others
                </Link>
              </li>
            ))}
          </ul>

          <div className="model-top-foot">
            <p className="model-top-note">{OVERALL_BLEND_NOTE}</p>
            <div className="model-top-actions">
              {onOpenTab && (
                <button type="button" className="ov-text-btn" onClick={() => onOpenTab('technical')}>
                  Technical detail
                </button>
              )}
              {onOpenTab && (
                <button type="button" className="ov-text-btn" onClick={() => onOpenTab('fundamentals')}>
                  Fundamentals &amp; valuation
                </button>
              )}
            </div>
          </div>
        </div>
      </div>

      {why && (
        <ScoreWhyModal
          kind={why}
          overall={overall}
          overallLabel={overallLabel}
          shortTerm={shortTerm}
          longTerm={longTerm}
          parts={parts}
          technicalNote={techRating.label}
          fundamentalNote={fundamentalNote}
          technicalBreakdown={techRating}
          technicalTrend={technicalTrend}
          analysis={analysis}
          onClose={() => setWhy(null)}
        />
      )}
    </section>
  );
}
