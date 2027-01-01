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
import type { AnalystRating, TechnicalRating } from '../lib/ratings';
import { useBasis } from '../lib/basisContext';
import { analysisForView } from '../lib/consolidation';
import { analystRating } from '../lib/ratings';

interface Props {
  symbol: string;
  analysis: StockAnalysis;
  headlines: NewsArticle[];
  technicalTrend: string | null;
  price: number | null;
  techVotes?: TechnicalRating;
  analystVotes?: AnalystRating;
}

function toneOf(score: number | null): 'up' | 'down' | 'amber' {
  if (score == null) return 'amber';
  if (score >= 58) return 'up';
  if (score >= 45) return 'amber';
  return 'down';
}

export default function OverviewScores({
  symbol,
  analysis: rawAnalysis,
  headlines,
  technicalTrend,
  price,
  techVotes,
  analystVotes,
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
  const scopedAnalyst = useMemo(() => analystRating(analysis), [analysis]);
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
    return <div className="empty" style={{ padding: '14px 0', fontSize: 12 }}>Loading scores…</div>;
  }

  const overall = weightedOverallScore(parts).score ?? breakdown.overall ?? 0;
  const overallLabel = overallScoreLabel(overall);
  const shortTerm = scoreReadout(breakdown.technical);
  const longTerm = scoreReadout(breakdown.fundamental);
  const graham = grahamNumberFrom(analysis.metrics);
  const financialView = analysis.financials?.views?.[basisView] ?? analysis.financials?.views?.[analysis.financials.defaultView];
  const rawNetMargin =
    typeof analysis.metrics?.netMargin === 'number' && Number.isFinite(analysis.metrics.netMargin)
      ? analysis.metrics.netMargin
      : financialView?.derived?.netMargin;
  const netMargin =
    typeof rawNetMargin === 'number' && Number.isFinite(rawNetMargin) ? rawNetMargin : null;
  const currentPrice = price != null && price > 0 ? price : analysis.price;
  const grahamNote =
    graham == null
      ? 'EPS or book value missing'
      : currentPrice > 0
        ? `${Math.abs((currentPrice / graham - 1) * 100).toFixed(1)}% ${currentPrice > graham ? 'above' : 'below'} it`
        : 'Price not on file';

  const cards: { kind: WhyKind; label: string; score: number | null; value: string; rating: string }[] = [
    { kind: 'overall', label: 'Overall score', score: overall, value: String(overall), rating: overallLabel },
    { kind: 'short', label: 'Short term', score: breakdown.technical, value: shortTerm.value, rating: shortTerm.label },
    { kind: 'long', label: 'Long term', score: breakdown.fundamental, value: longTerm.value, rating: longTerm.label },
  ];

  return (
    <div className="overview-scores">
      <div className="overview-score-grid">
        {cards.map((card) => (
          <div key={card.kind} className={`overview-score-card ${toneOf(card.score)}`}>
            <button
              type="button"
              className="overview-score-main"
              onClick={() => setWhy(card.kind)}
              aria-label={`Why this ${card.label.toLowerCase()} score`}
            >
              <span className="overview-score-k">{card.label}</span>
              <span className="overview-score-v">
                {card.value}
                {card.value !== '—' && <small>/100</small>}
              </span>
              <span className="overview-score-r">{card.rating}</span>
              <span className="overview-score-why">Why this score</span>
            </button>
            <Link
              className="overview-score-compare"
              to={insightComparisonUrl(card.kind)}
              target="_blank"
              rel="noopener noreferrer"
            >
              Compare with others
            </Link>
          </div>
        ))}
      </div>
      <div className="overview-graham">
        <span className="overview-graham-k">Graham number</span>
        <b>{graham != null ? `₹${fmt(graham, 0)}` : '—'}</b>
        <small>{grahamNote}</small>
      </div>
      <div className="overview-votes-row">
        {techVotes && analystVotes && (
          <div className="rating-counts overview-votes">
            <span><b className="buy">{techVotes.buy}</b> buy</span>
            <span><b>{techVotes.neutral}</b> neutral</span>
            <span><b className="sell">{techVotes.sell}</b> sell</span>
            <span>{scopedAnalyst.covered ? `Analyst ${scopedAnalyst.rating}` : 'No analyst coverage'}</span>
          </div>
        )}
        <div className="overview-net-margin" title="Net profit margin (latest reported)">
          <span>Net profit margin</span>
          <b>{netMargin != null ? `${netMargin.toFixed(1)}%` : '—'}</b>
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
    </div>
  );
}
