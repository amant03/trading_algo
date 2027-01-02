import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { fmt } from '../format';
import type { NewsArticle, StockAnalysis } from '../types';
import { buildScoreParts, ScoreWhyModal, type WhyKind } from './OverallScore';
import { useInsightScores } from '../lib/useInsightScores';
import {
  grahamNumberFrom,
  insightComparisonUrl,
  overallScoreLabel,
  scoreReadout,
  weightedOverallScore,
} from '../lib/insightScore';
import {
  OVERALL_BLEND_NOTE,
  buildModelCheckRows,
  formatSignedPct,
  grahamGapLabel,
  impliedMove,
} from '../lib/overviewChecks';
import { indicatorVoteSummary } from '../lib/stockInsightCopy';
import type { TechnicalRating } from '../lib/ratings';
import { useBasis } from '../lib/basisContext';
import { analysisForView } from '../lib/consolidation';
import InfoTip from './InfoTip';

interface Props {
  symbol: string;
  analysis: StockAnalysis;
  headlines: NewsArticle[];
  technicalTrend: string | null;
  price: number | null;
  techVotes?: TechnicalRating;
  onOpenTab?: (tab: 'technical' | 'fundamentals') => void;
  /** When false the rail only renders Analyst view and Reference metrics; the
   *  Model checks card lives at the top of the Overview. */
  showModelChecks?: boolean;
}

export default function OverviewScores({
  symbol,
  analysis: rawAnalysis,
  headlines,
  technicalTrend,
  price,
  techVotes,
  onOpenTab,
  showModelChecks = true,
}: Props) {
  const basis = useBasis();
  const basisView =
    basis.resolution.available.length > 0
      ? basis.view
      : (rawAnalysis?.financials?.defaultView ?? 'consolidated');
  const analysis = useMemo(
    () => analysisForView(rawAnalysis, basisView) ?? rawAnalysis,
    [rawAnalysis, basisView],
  );
  const fallbackTech =
    techVotes && techVotes.buy + techVotes.neutral + techVotes.sell > 0
      ? Math.round(((techVotes.score + 1) / 2) * 100)
      : null;
  const { ready, techRating, breakdown } = useInsightScores(symbol, analysis, headlines, fallbackTech);
  const [why, setWhy] = useState<WhyKind | null>(null);

  const fundamentalNote = `${analysis.verdict.rating} · ${analysis.verdict.grade}`;
  const parts = useMemo(
    () => buildScoreParts({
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

  if (!ready) {
    return <p className="ov-checks-loading" role="status">Loading model checks…</p>;
  }

  const overall = weightedOverallScore(parts).score ?? breakdown.overall ?? null;
  const overallLabel = overall != null ? overallScoreLabel(overall) : 'No read';
  const shortTerm = scoreReadout(breakdown.technical);
  const longTerm = scoreReadout(breakdown.fundamental);
  const modelRows = buildModelCheckRows({
    overall,
    shortTermScore: breakdown.technical,
    longTermScore: breakdown.fundamental,
  });

  const graham = grahamNumberFrom(analysis.metrics);
  const financialView = analysis.financials?.views?.[basisView] ?? analysis.financials?.views?.[analysis.financials.defaultView];
  const rawNetMargin =
    typeof analysis.metrics?.netMargin === 'number' && Number.isFinite(analysis.metrics.netMargin)
      ? analysis.metrics.netMargin
      : financialView?.derived?.netMargin;
  const netMargin =
    typeof rawNetMargin === 'number' && Number.isFinite(rawNetMargin) ? rawNetMargin : null;
  const currentPrice = price != null && price > 0 ? price : analysis.price;
  const grahamNote = grahamGapLabel(currentPrice, graham);

  // True broker target & coverage come from verdict.targetMean / verdict.analysts
  // (Yahoo targetMeanPrice / numberOfAnalystOpinions). analystRating().target falls
  // back to model fair value and its label is a heuristic, so never mix them here.
  const targetMean =
    typeof analysis.verdict?.targetMean === 'number' && Number.isFinite(analysis.verdict.targetMean) && analysis.verdict.targetMean > 0
      ? analysis.verdict.targetMean
      : null;
  const analysts =
    typeof analysis.verdict?.analysts === 'number' && analysis.verdict.analysts > 0
      ? analysis.verdict.analysts
      : null;
  const targetMove = impliedMove(targetMean, currentPrice);

  const voteSource =
    techVotes && techVotes.buy + techVotes.neutral + techVotes.sell > 0
      ? techVotes
      : techRating.buy + techRating.neutral + techRating.sell > 0
        ? techRating
        : null;

  return (
    <div className="overview-scores">
      <section className="ov-checks-group" aria-labelledby={showModelChecks ? 'ov-analyst-view-h' : undefined}>
        {showModelChecks && (
          <>
            <div className="ov-checks-group-head">
              <h3 id="ov-analyst-view-h">Analyst view</h3>
              <InfoTip
                above="right"
                text="Mean 12-month target price and analyst count from published broker forecasts (Yahoo Finance). Implied move compares that mean target with the last price."
                label="About analyst target data"
              />
            </div>
            <p className="ov-group-note">Broker consensus target and coverage</p>
          </>
        )}
        {targetMean != null ? (
          <div className="ov-target-summary">
            <div className="ov-target-top">
              <span className="ov-target-label">Mean 1-year target</span>
              <span className="ov-target-fig">
                <b>₹{fmt(targetMean, 0)}</b>
                {targetMove != null && (
                  <em className={targetMove >= 0 ? 'up' : 'down'}>{formatSignedPct(targetMove)}</em>
                )}
              </span>
            </div>
            <p className="ov-target-caption">
              {analysts != null
                ? `${analysts} analyst${analysts === 1 ? '' : 's'} · implied move vs last price`
                : 'Implied move vs last price'}
            </p>
          </div>
        ) : (
          <p className="ov-target-missing">No broker mean target is published for this company.</p>
        )}
        {onOpenTab && (
          <div className="ov-group-actions">
            <button type="button" className="ov-text-btn" onClick={() => onOpenTab('fundamentals')}>
              See forecast and valuation
            </button>
          </div>
        )}
      </section>

      {showModelChecks && (
      <section className="ov-checks-group" aria-labelledby="ov-model-checks-h">
        <div className="ov-checks-group-head">
          <h3 id="ov-model-checks-h">Model checks</h3>
          <InfoTip
            above="right"
            text="Rule-based screens on price, fundamentals, credit, news, guidance and sector trend. They are heuristics for research, not probabilities or investment recommendations."
            label="About model checks"
          />
        </div>
        <p className="ov-group-note">Rule-based screens, not broker forecasts</p>
        <ul className="ov-model-rows">
          {modelRows.map((row) => (
            <li key={row.kind} className="ov-model-row">
              <div className="ov-model-copy">
                <span className="ov-model-label">{row.label}</span>
                <span className="ov-model-lens">{row.lens}</span>
              </div>
              <div className="ov-model-read">
                <span className="ov-model-fig">
                  <b>{row.value}</b>
                  {row.value !== '—' && <small>/100</small>}
                </span>
                <span className="ov-model-rating">{row.rating}</span>
              </div>
              <button
                type="button"
                className="ov-why-link"
                aria-label={`Why this score: ${row.label}`}
                onClick={() => setWhy(row.kind)}
              >
                Why
              </button>
            </li>
          ))}
          {voteSource && (
            <li className="ov-model-row">
              <div className="ov-model-copy">
                <span className="ov-model-label">Technical indicator votes</span>
                <span className="ov-model-lens">{indicatorVoteSummary(voteSource)}</span>
              </div>
              <div className="ov-model-read">
                <span className="ov-model-rating ov-vote-label">{voteSource.label}</span>
              </div>
              {onOpenTab ? (
                <button
                  type="button"
                  className="ov-why-link"
                  aria-label="Open technical indicator detail"
                  onClick={() => onOpenTab('technical')}
                >
                  Open
                </button>
              ) : <span />}
            </li>
          )}
        </ul>
        <p className="ov-model-note">{OVERALL_BLEND_NOTE}</p>
        <div className="ov-group-footer">
          <Link to={insightComparisonUrl('overall')} className="ov-text-link">
            Compare with others
          </Link>
          {onOpenTab && (
            <button type="button" className="ov-text-btn" onClick={() => onOpenTab('technical')}>
              More technicals
            </button>
          )}
        </div>
      </section>
      )}

      <section className="ov-checks-group ov-ref-group" aria-label="Reference metrics">
        <dl className="ov-ref-list">
          <div className="ov-ref-row">
            <dt>Graham number</dt>
            <dd>
              <b className="ov-ref-val">{graham != null ? `₹${fmt(graham, 0)}` : '—'}</b>
              <small className="ov-ref-note">{grahamNote}</small>
            </dd>
          </div>
          <div className="ov-ref-row">
            <dt>Net profit margin</dt>
            <dd>
              <b className="ov-ref-val">{netMargin != null ? `${netMargin.toFixed(1)}%` : '—'}</b>
              <small className="ov-ref-note">{basisView === 'consolidated' ? 'Consolidated' : 'Standalone'} basis</small>
            </dd>
          </div>
        </dl>
      </section>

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
    </div>
  );
}
