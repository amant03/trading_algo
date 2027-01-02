import { useMemo, useState } from 'react';
import { fmt } from '../format';
import Modal from './Modal';
import type { TechnicalRating } from '../lib/ratings';
import type { StockAnalysis } from '../types';
import {
  OVERALL_WEIGHTS,
  grahamNumberFrom,
  overallScoreLabel,
  scoreReadout,
  weightedOverallScore,
} from '../lib/insightScore';
import './OverallScore.css';

export interface ScorePart {
  key: string;
  label: string;
  score: number | null;
  weight: number;
  note: string;
}

export type WhyKind = 'overall' | 'short' | 'long';

export interface ScorePartsInput {
  technicalScore: number | null;
  technicalNote: string;
  fundamentalScore: number | null;
  fundamentalNote: string;
  newsScore: number | null;
  guidanceScore: number | null;
  guidanceNote: string;
  creditScore: number | null;
  creditNote: string;
  sectorScore: number | null;
  sectorNote: string;
}

export function buildScoreParts({
  technicalScore,
  technicalNote,
  fundamentalScore,
  fundamentalNote,
  newsScore,
  guidanceScore,
  guidanceNote,
  creditScore,
  creditNote,
  sectorScore,
  sectorNote,
}: ScorePartsInput): ScorePart[] {
  return [
    { key: 'technical', label: 'Technical', score: technicalScore, weight: OVERALL_WEIGHTS.technical, note: technicalNote },
    { key: 'fundamental', label: 'Fundamental', score: fundamentalScore, weight: OVERALL_WEIGHTS.fundamental, note: fundamentalNote },
    { key: 'credit', label: 'Credit ratings', score: creditScore, weight: OVERALL_WEIGHTS.credit, note: creditNote },
    { key: 'news', label: 'News tone', score: newsScore, weight: OVERALL_WEIGHTS.news, note: 'Company and sector headline tone' },
    { key: 'guidance', label: 'Management guidance', score: guidanceScore, weight: OVERALL_WEIGHTS.guidance, note: guidanceNote },
    { key: 'sector', label: 'Sector trend', score: sectorScore, weight: OVERALL_WEIGHTS.sector, note: sectorNote },
  ];
}

function signalLabel(signal: 'buy' | 'neutral' | 'sell'): string {
  return signal === 'buy' ? 'Buy' : signal === 'sell' ? 'Sell' : 'Neutral';
}

function ShortTermWhy({
  rating,
  trend,
}: {
  rating: TechnicalRating | null | undefined;
  trend: string | null | undefined;
}) {
  if (!rating || rating.label === 'No coverage' || (!rating.oscillators.length && !rating.movingAverages.length)) {
    return <p className="score-why-lead">No price history is available yet, so the short-term score cannot be computed.</p>;
  }
  const total = rating.buy + rating.neutral + rating.sell;
  return (
    <>
      <p className="score-why-lead">
        The short-term score maps the net technical read — buys minus sells out of {total} indicators — onto 0–100.
        Right now {rating.buy} read buy, {rating.neutral} neutral and {rating.sell} sell
        {trend ? `; trend is ${trend.toLowerCase()}` : ''}.
      </p>
      <div className="score-why-grid">
        <section>
          <h4>Oscillators</h4>
          {rating.oscillators.length ? (
            <ul className="score-why-list">
              {rating.oscillators.map((item) => (
                <li key={item.name}>
                  <span>{item.name}</span>
                  <b className="score-why-val">{item.value}</b>
                  <em className={`score-why-sig ${item.signal}`}>{signalLabel(item.signal)}</em>
                </li>
              ))}
            </ul>
          ) : (
            <p className="score-why-note">No oscillator readings yet.</p>
          )}
        </section>
        <section>
          <h4>Moving averages</h4>
          {rating.movingAverages.length ? (
            <ul className="score-why-list">
              {rating.movingAverages.map((item) => (
                <li key={item.name}>
                  <span>{item.name}</span>
                  <b className="score-why-val">{item.value}</b>
                  <em className={`score-why-sig ${item.signal}`}>{signalLabel(item.signal)}</em>
                </li>
              ))}
            </ul>
          ) : (
            <p className="score-why-note">No moving-average readings yet.</p>
          )}
        </section>
      </div>
    </>
  );
}

function LongTermWhy({
  analysis,
}: {
  analysis: StockAnalysis | null | undefined;
}) {
  if (!analysis) {
    return <p className="score-why-lead">No fundamental model is on file for this stock yet.</p>;
  }
  const { verdict, screens, management, price } = analysis;
  const target = verdict.targetMean;
  const upside = target != null && price > 0 ? (target / price - 1) * 100 : null;
  const graham = grahamNumberFrom(analysis.metrics);
  const grahamGap = graham != null && price > 0 ? (price / graham - 1) * 100 : null;
  const rows = [
    { label: 'Business quality', screen: screens?.buffett },
    { label: 'Growth', screen: screens?.lynch },
    { label: 'Valuation', screen: screens?.graham },
  ].filter((row): row is { label: string; screen: NonNullable<StockAnalysis['screens']>['buffett'] } => Boolean(row.screen));

  return (
    <div className="lt-why-grid">
      <div className="lt-why-left">
        <p className="score-why-lead lt-lead">
          The long-term model check combines Buffett 45% (quality), Lynch 35% (growth at a fair price)
          and Graham 20% (margin of safety).
        </p>
        <div className="score-why-facts lt-facts">
          <div>
            <span>Fundamental model</span>
            <b className="lt-fact-val lt-rating-strong">{verdict.rating}</b>
            <small><b>{verdict.score}</b>/100 · grade <b>{verdict.grade}</b></small>
          </div>
          <div>
            <span>Model fair value</span>
            <b className="lt-fact-val">{verdict.fairValueMid != null ? `₹${fmt(verdict.fairValueMid)}` : '—'}</b>
            <small>
              {verdict.marginOfSafety != null
                ? `${Math.abs(verdict.marginOfSafety).toFixed(1)}% margin of safety vs model value`
                : 'No fair value on file'}
            </small>
          </div>
          <div>
            <span>Broker mean target</span>
            <b className="lt-fact-val">{verdict.targetMean != null ? `₹${fmt(verdict.targetMean)}` : '—'}</b>
            <small>
              {upside != null
                ? `${upside >= 0 ? `${upside.toFixed(1)}% above` : `${Math.abs(upside).toFixed(1)}% below`} last price${verdict.analysts ? ` · ${verdict.analysts} analysts` : ''}`
                : 'No broker target on file'}
            </small>
          </div>
          <div>
            <span>Graham number</span>
            <b className="lt-fact-val">{graham != null ? `₹${fmt(graham, 0)}` : '—'}</b>
            <small>
              {graham == null
                ? 'EPS or book value missing'
                : grahamGap != null
                  ? `${Math.abs(grahamGap).toFixed(1)}% ${grahamGap > 0 ? 'above' : 'below'} the Graham number`
                  : 'No price on file'}
            </small>
          </div>
        </div>
        {verdict.summary && <p className="score-why-lead lt-summary">{verdict.summary}</p>}
        {management && (
          <div className="score-why-screen lt-mgmt">
            <div className="score-why-screen-head">
              <b>Management scan</b>
              <span><b>{management.score}</b>/100 · grade <b>{management.grade}</b></span>
            </div>
            {management.thesis && <p>{management.thesis}</p>}
          </div>
        )}
      </div>
      <div className="lt-why-right">
        <div className="lt-screens-head">Screen ratings</div>
        <div className="score-why-screens lt-screens">
          {rows.map(({ label, screen }) => (
            <div key={label} className="score-why-screen">
              <div className="score-why-screen-head">
                <b>{label}</b>
                <span><b>{screen.score}</b>/100 · grade <b>{screen.grade}</b></span>
              </div>
              {screen.thesis && <p>{screen.thesis}</p>}
              {screen.flags?.length > 0 && (
                <ul>
                  {screen.flags.map((flag) => <li key={flag}>{flag}</li>)}
                </ul>
              )}
            </div>
          ))}
          {!rows.length && <p className="score-why-note">Screen breakdown is not available for this stock.</p>}
        </div>
      </div>
    </div>
  );
}

function ScorePartsList({ parts }: { parts: ScorePart[] }) {
  return (
    <dl className="score-parts-list">
      {parts.map((part) => (
        <div className={`score-part-row${part.score == null ? ' is-missing' : ''}`} key={part.key}>
          <dt>
            <span className="score-part-name">{part.label}</span>
            <small className="score-part-weight">{part.weight}% weight</small>
          </dt>
          <dd>
            <b className="score-part-val">{part.score == null ? '—' : `${Math.round(part.score)}/100`}</b>
            <span className="score-part-note">{part.score == null ? 'No data — weight redistributed' : part.note}</span>
          </dd>
        </div>
      ))}
    </dl>
  );
}

function OverallWhy({ parts }: { parts: ScorePart[] }) {
  return (
    <>
      <p className="score-why-lead">
        The overall model check blends six inputs with fixed weights. Inputs with no data are left out and the remaining
        weights are redistributed.
      </p>
      <ScorePartsList parts={parts} />
    </>
  );
}

export function ScoreWhyModal({
  kind,
  overall,
  overallLabel,
  shortTerm,
  longTerm,
  parts,
  technicalNote,
  fundamentalNote,
  technicalBreakdown,
  technicalTrend,
  analysis,
  onClose,
}: {
  kind: WhyKind;
  overall: number | null;
  overallLabel: string;
  shortTerm: { value: string; label: string };
  longTerm: { value: string; label: string };
  parts: ScorePart[];
  technicalNote: string;
  fundamentalNote: string;
  technicalBreakdown?: TechnicalRating | null;
  technicalTrend?: string | null;
  analysis?: StockAnalysis | null;
  onClose: () => void;
}) {
  const title =
    kind === 'overall'
      ? 'Why the overall score'
      : kind === 'short'
        ? 'Why the short-term score'
        : 'Why the long-term score';
  const sub =
    kind === 'overall'
      ? `${overall ?? '—'}/100 · ${overallLabel}`
      : kind === 'short'
        ? `${shortTerm.value}/100 · ${shortTerm.label} · ${technicalNote}`
        : `${longTerm.value}/100 · ${fundamentalNote}`;

  return (
    <Modal open onClose={onClose} title={title} eyebrow={sub} className="score-why-panel">
      {kind === 'overall' ? (
        <OverallWhy parts={parts} />
      ) : kind === 'short' ? (
        <ShortTermWhy rating={technicalBreakdown} trend={technicalTrend} />
      ) : (
        <LongTermWhy analysis={analysis} />
      )}
    </Modal>
  );
}

export default function OverallScore({
  technicalScore,
  technicalNote,
  fundamentalScore,
  fundamentalNote,
  newsScore,
  guidanceScore,
  guidanceNote,
  creditScore,
  creditNote,
  sectorScore,
  sectorNote,
  technicalBreakdown,
  technicalTrend,
  analysis,
}: {
  technicalScore: number | null;
  technicalNote: string;
  fundamentalScore: number | null;
  fundamentalNote: string;
  newsScore: number | null;
  guidanceScore: number | null;
  guidanceNote: string;
  creditScore: number | null;
  creditNote: string;
  sectorScore: number | null;
  sectorNote: string;
  technicalBreakdown?: TechnicalRating | null;
  technicalTrend?: string | null;
  analysis?: StockAnalysis | null;
}) {
  const [why, setWhy] = useState<WhyKind | null>(null);

  const parts: ScorePart[] = useMemo(
    () => buildScoreParts({
      technicalScore,
      technicalNote,
      fundamentalScore,
      fundamentalNote,
      newsScore,
      guidanceScore,
      guidanceNote,
      creditScore,
      creditNote,
      sectorScore,
      sectorNote,
    }),
    [
      technicalScore, technicalNote, fundamentalScore, fundamentalNote,
      creditScore, creditNote, newsScore, guidanceScore, guidanceNote, sectorScore, sectorNote,
    ],
  );

  const overallScore = weightedOverallScore(parts).score;
  const label = overallScore != null ? overallScoreLabel(overallScore) : 'No read';
  const shortTerm = scoreReadout(technicalScore);
  const longTerm = scoreReadout(fundamentalScore);
  const horizons = [
    { kind: 'overall' as WhyKind, label: 'Overall model check', lens: 'Six weighted inputs combined', value: overallScore != null ? String(overallScore) : '—', rating: label },
    { kind: 'short' as WhyKind, label: 'Short term', lens: 'Price and technical indicators', value: shortTerm.value, rating: shortTerm.label },
    { kind: 'long' as WhyKind, label: 'Long term', lens: 'Quality, growth and valuation screens', value: longTerm.value, rating: longTerm.label },
  ];

  return (
    <section className="model-check-summary" aria-labelledby="model-check-summary-title">
      <div className="mc-summary-head">
        <h2 id="model-check-summary-title">Model check summary</h2>
        <p>Short term reflects price indicators; long term reflects the fundamental screens. Scores are heuristics on a 0–100 scale.</p>
      </div>
      <ul className="mc-summary-rows">
        {horizons.map((row) => (
          <li key={row.kind} className="mc-summary-row">
            <div className="mc-summary-copy">
              <strong>{row.label}</strong>
              <span>{row.lens}</span>
            </div>
            <div className="mc-summary-score">
              <b>{row.value}</b>
              {row.value !== '—' && <small>/100</small>}
            </div>
            <span className="mc-summary-rating">{row.rating}</span>
            <button
              type="button"
              className="ov-why-link"
              aria-label={`Why this score: ${row.label}`}
              onClick={() => setWhy(row.kind)}
            >
              Why this score
            </button>
          </li>
        ))}
      </ul>
      <details className="mc-inputs-details">
        <summary>Component inputs and weights</summary>
        <ScorePartsList parts={parts} />
      </details>

      {why && (
        <ScoreWhyModal
          kind={why}
          overall={overallScore}
          overallLabel={label}
          shortTerm={shortTerm}
          longTerm={longTerm}
          parts={parts}
          technicalNote={technicalNote}
          fundamentalNote={fundamentalNote}
          technicalBreakdown={technicalBreakdown}
          technicalTrend={technicalTrend}
          analysis={analysis}
          onClose={() => setWhy(null)}
        />
      )}
    </section>
  );
}
