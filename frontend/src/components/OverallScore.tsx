import { useEffect, useMemo, useRef, useState } from 'react';
import { fmt } from '../format';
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
  const target = verdict.targetMean ?? verdict.fairValueMid;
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
          The long-term score is the fundamental model verdict: Buffett 45% (quality) · Lynch 35% (growth at a fair price)
          · Graham 20% (margin of safety).
        </p>
        <div className="score-why-facts lt-facts">
          <div>
            <span>Model verdict</span>
            <b className="lt-fact-val lt-rating-strong">{verdict.rating}</b>
            <small><b>{verdict.score}</b>/100 · grade <b>{verdict.grade}</b></small>
          </div>
          <div>
            <span>Fair value</span>
            <b className="lt-fact-val">{verdict.fairValueMid != null ? `₹${fmt(verdict.fairValueMid)}` : '—'}</b>
            <small>
              {verdict.marginOfSafety != null
                ? `${Math.abs(verdict.marginOfSafety).toFixed(1)}% ${verdict.marginOfSafety >= 0 ? 'below' : 'above'} the model value`
                : 'No fair value on file'}
            </small>
          </div>
          <div>
            <span>Street target</span>
            <b className="lt-fact-val">{verdict.targetMean != null ? `₹${fmt(verdict.targetMean)}` : '—'}</b>
            <small>
              {upside != null
                ? `${upside >= 0 ? `${upside.toFixed(1)}% upside to target` : `${Math.abs(upside).toFixed(1)}% downside to target`}${verdict.analysts ? ` · ${verdict.analysts} analysts` : ''}`
                : 'No target on file'}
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

function OverallWhy({ parts }: { parts: ScorePart[] }) {
  return (
    <>
      <p className="score-why-lead">
        The overall score blends six inputs with fixed weights. Inputs with no data are left out and the remaining
        weights are redistributed.
      </p>
      <div className="overall-parts score-why-parts">
        {parts.map((part) => (
          <div className={`overall-part ${part.score == null ? 'missing' : ''}`} key={part.key}>
            <div className="overall-part-top">
              <span>{part.label}</span>
              <b>{part.score == null ? '—' : `${Math.round(part.score)}/100`}</b>
            </div>
            <div className="overall-bar" aria-hidden="true">
              <span style={{ width: `${part.score == null ? 0 : Math.max(0, Math.min(100, part.score))}%` }} />
            </div>
            <small>{part.score == null ? 'No data — weight redistributed' : part.note}</small>
            <em>{part.weight}% weight</em>
          </div>
        ))}
      </div>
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
  overall: number;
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
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCloseRef.current();
    };
    document.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = prev;
    };
  }, []);

  const title =
    kind === 'overall'
      ? 'Why the overall score'
      : kind === 'short'
        ? 'Why the short-term score'
        : 'Why the long-term score';
  const sub =
    kind === 'overall'
      ? `${overall}/100 · ${overallLabel}`
      : kind === 'short'
        ? `${shortTerm.value}/100 · ${shortTerm.label} · ${technicalNote}`
        : `${longTerm.value}/100 · ${fundamentalNote}`;

  return (
    <div className="modal-backdrop" role="presentation" onClick={onClose}>
      <div
        className="modal-panel score-why-panel"
        role="dialog"
        aria-modal="true"
        aria-labelledby="score-why-title"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="modal-head">
          <div>
            <h2 id="score-why-title">{title}</h2>
            <p className="score-why-sub">{sub}</p>
          </div>
          <button type="button" className="modal-close" aria-label="Close score explanation" onClick={onClose}>
            ×
          </button>
        </div>
        <div className="modal-body">
          {kind === 'overall' ? (
            <OverallWhy parts={parts} />
          ) : kind === 'short' ? (
            <ShortTermWhy rating={technicalBreakdown} trend={technicalTrend} />
          ) : (
            <LongTermWhy analysis={analysis} />
          )}
        </div>
      </div>
    </div>
  );
}

function angleFor(score: number): number {
  return 180 - (Math.max(0, Math.min(100, score)) / 100) * 180;
}

function polar(cx: number, cy: number, radius: number, degrees: number): [number, number] {
  const radians = (degrees * Math.PI) / 180;
  return [cx + radius * Math.cos(radians), cy - radius * Math.sin(radians)];
}

function arc(cx: number, cy: number, radius: number, from: number, to: number): string {
  const [x1, y1] = polar(cx, cy, radius, from);
  const [x2, y2] = polar(cx, cy, radius, to);
  return `M ${x1.toFixed(2)} ${y1.toFixed(2)} A ${radius} ${radius} 0 0 1 ${x2.toFixed(2)} ${y2.toFixed(2)}`;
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
  const [open, setOpen] = useState(false);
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

  const available = parts.filter((part) => part.score != null);
  const overall = weightedOverallScore(parts).score ?? 0;
  const label = overallScoreLabel(overall);
  const shortTerm = scoreReadout(technicalScore);
  const longTerm = scoreReadout(fundamentalScore);
  const tone = overall >= 58 ? 'positive' : overall >= 45 ? 'neutral' : 'negative';
  const needle = angleFor(overall);
  const [nx, ny] = polar(100, 98, 68, needle);

  return (
    <section className={`overall-score panel ${tone}`} aria-label="Overall stock score">
      <div className="overall-top">
        <div className="overall-lead">
          <div className="overall-copy">
            <span className="overall-kicker">Overall score</span>
            <div className="overall-score-line">
              <b>{overall}</b>
              <span>/ 100</span>
            </div>
            <h2>{label}</h2>
          </div>
          <div className="overall-gauge-wrap">
            <svg viewBox="0 0 200 112" className="overall-gauge" role="img" aria-label={`Overall score ${overall} out of 100, ${label}`}>
              <path d={arc(100, 98, 74, 180, 120)} className="overall-zone negative" strokeWidth="12" fill="none" />
              <path d={arc(100, 98, 74, 120, 60)} className="overall-zone neutral" strokeWidth="12" fill="none" />
              <path d={arc(100, 98, 74, 60, 0)} className="overall-zone positive" strokeWidth="12" fill="none" />
              <line x1="100" y1="98" x2={nx} y2={ny} className="overall-needle" strokeWidth="3.5" strokeLinecap="round" />
              <circle cx="100" cy="98" r="5.5" className="overall-hub" />
            </svg>
            <div className="overall-scale"><span>Sell</span><span>Hold</span><span>Buy</span></div>
          </div>
        </div>

        <div className="overall-horizons">
          <article className="overall-horizon">
            <span className="overall-kicker">Short term</span>
            <div className="overall-score-line">
              <b>{shortTerm.value}</b>
              <span>/ 100</span>
            </div>
            <h3>{shortTerm.label}</h3>
            <p>{technicalNote}</p>
            <button type="button" className="overall-why-btn" onClick={() => setWhy('short')}>Why this score</button>
          </article>
          <article className="overall-horizon">
            <span className="overall-kicker">Long term</span>
            <div className="overall-score-line">
              <b>{longTerm.value}</b>
              <span>/ 100</span>
            </div>
            <h3>{longTerm.label}</h3>
            <p>{fundamentalNote}</p>
            <button type="button" className="overall-why-btn" onClick={() => setWhy('long')}>Why this score</button>
          </article>
        </div>
      </div>

      <p className="overall-blurb">
        One read across technicals, fundamentals, credit ratings, news tone, management guidance and sector trend.
        Short term is the chart. Long term is the business and valuation.
        {available.length < parts.length ? ' Missing inputs are reweighted.' : ''}
      </p>
      <button type="button" className="overall-toggle" onClick={() => setOpen((value) => !value)}>
        {open ? 'Hide the component scores' : 'See what makes this score'}
        <span aria-hidden="true">{open ? '▴' : '▾'}</span>
      </button>

      {open ? (
        <div className="overall-parts">
          {parts.map((part) => (
            <div className={`overall-part ${part.score == null ? 'missing' : ''}`} key={part.key}>
              <div className="overall-part-top">
                <span>{part.label}</span>
                <b>{part.score == null ? '—' : `${Math.round(part.score)}/100`}</b>
              </div>
              <div className="overall-bar" aria-hidden="true">
                <span style={{ width: `${part.score == null ? 0 : Math.max(0, Math.min(100, part.score))}%` }} />
              </div>
              <small>{part.score == null ? 'No data — weight redistributed' : part.note}</small>
              <em>{part.weight}% weight</em>
            </div>
          ))}
        </div>
      ) : null}

      {why && (
        <ScoreWhyModal
          kind={why}
          overall={overall}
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
