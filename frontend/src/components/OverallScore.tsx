import { useEffect, useMemo, useState } from 'react';
import { loadSectorAnalysis } from '../lib/sectorAnalysis';
import { fetchWithTimeout } from '../api';
import { fmt } from '../format';
import type { TechnicalRating } from '../lib/ratings';
import type { StockAnalysis } from '../types';
import {
  agencyCreditNote,
  agencyCreditScore,
  balanceSheetCredit,
  OVERALL_WEIGHTS,
  overallScoreLabel,
  readRatingsCache,
  weightedOverallScore,
  writeRatingsCache,
  type AgencyCreditItem,
} from '../lib/insightScore';
import './OverallScore.css';

interface Part {
  key: string;
  label: string;
  score: number | null;
  weight: number;
  note: string;
}

type WhyKind = 'short' | 'long';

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
  const rows = [
    { label: 'Business quality', screen: screens?.buffett },
    { label: 'Growth', screen: screens?.lynch },
    { label: 'Valuation', screen: screens?.graham },
  ].filter((row): row is { label: string; screen: NonNullable<StockAnalysis['screens']>['buffett'] } => Boolean(row.screen));

  return (
    <>
      <p className="score-why-lead">
        The long-term score is the fundamental model verdict: Buffett 45% (quality) · Lynch 35% (growth at a fair price)
        · Graham 20% (margin of safety).
      </p>
      <div className="score-why-facts">
        <div>
          <span>Model verdict</span>
          <b>{verdict.rating}</b>
          <small>{verdict.score}/100 · grade {verdict.grade}</small>
        </div>
        <div>
          <span>Fair value</span>
          <b>{verdict.fairValueMid != null ? `₹${fmt(verdict.fairValueMid)}` : '—'}</b>
          <small>
            {verdict.marginOfSafety != null
              ? `${Math.abs(verdict.marginOfSafety).toFixed(1)}% ${verdict.marginOfSafety >= 0 ? 'below' : 'above'} the model value`
              : 'No fair value on file'}
          </small>
        </div>
        <div>
          <span>Street target</span>
          <b>{verdict.targetMean != null ? `₹${fmt(verdict.targetMean)}` : '—'}</b>
          <small>
            {upside != null
              ? `${upside >= 0 ? `${upside.toFixed(1)}% upside to target` : `${Math.abs(upside).toFixed(1)}% downside to target`}${verdict.analysts ? ` · ${verdict.analysts} analysts` : ''}`
              : 'No target on file'}
          </small>
        </div>
      </div>
      {verdict.summary && <p className="score-why-lead">{verdict.summary}</p>}
      <div className="score-why-screens">
        {rows.map(({ label, screen }) => (
          <div key={label} className="score-why-screen">
            <div className="score-why-screen-head">
              <b>{label}</b>
              <span>{screen.score}/100 · grade {screen.grade}</span>
            </div>
            {screen.thesis && <p>{screen.thesis}</p>}
            {screen.flags?.length > 0 && (
              <ul>
                {screen.flags.slice(0, 3).map((flag) => <li key={flag}>{flag}</li>)}
              </ul>
            )}
          </div>
        ))}
      </div>
      {management && (
        <div className="score-why-screen">
          <div className="score-why-screen-head">
            <b>Management scan</b>
            <span>{management.score}/100 · grade {management.grade}</span>
          </div>
          {management.thesis && <p>{management.thesis}</p>}
        </div>
      )}
    </>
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

function readout(score: number | null): { value: string; label: string } {
  if (score == null || !Number.isFinite(score)) return { value: '—', label: 'No read' };
  const rounded = Math.round(score);
  return { value: String(rounded), label: overallScoreLabel(rounded) };
}

export default function OverallScore({
  symbol,
  technicalScore,
  technicalNote,
  fundamentalScore,
  fundamentalNote,
  newsScore,
  guidanceScore,
  guidanceNote,
  debtToEquity,
  currentRatio,
  technicalBreakdown,
  technicalTrend,
  analysis,
}: {
  symbol: string;
  technicalScore: number | null;
  technicalNote: string;
  fundamentalScore: number | null;
  fundamentalNote: string;
  newsScore: number | null;
  guidanceScore: number | null;
  guidanceNote: string;
  debtToEquity: number | null;
  currentRatio: number | null;
  technicalBreakdown?: TechnicalRating | null;
  technicalTrend?: string | null;
  analysis?: StockAnalysis | null;
}) {
  const [open, setOpen] = useState(false);
  const [why, setWhy] = useState<WhyKind | null>(null);
  const [credit, setCredit] = useState<{ score: number | null; note: string }>(() => {
    const cached = readRatingsCache(symbol);
    if (cached) return { score: agencyCreditScore(cached.score), note: agencyCreditNote(cached.items) };
    return balanceSheetCredit(debtToEquity, currentRatio) ?? { score: null, note: 'Loading ratings…' };
  });
  const [sector, setSector] = useState<{ score: number | null; note: string }>({ score: null, note: 'Loading sector…' });

  useEffect(() => {
    let live = true;
    const cached = readRatingsCache(symbol);
    const sheet = balanceSheetCredit(debtToEquity, currentRatio);
    setCredit(
      cached
        ? { score: agencyCreditScore(cached.score), note: agencyCreditNote(cached.items) }
        : (sheet ?? { score: null, note: 'Loading ratings…' }),
    );
    fetchWithTimeout(`/api/macro?ratings=${encodeURIComponent(symbol)}`, { cache: 'no-store' }, 20_000)
      .then((res) => (res.ok ? res.json() : null))
      .then((body) => {
        if (!live) return;
        const items = (body?.items ?? []) as AgencyCreditItem[];
        if (typeof body?.score === 'number' && items.length) {
          writeRatingsCache(symbol, { at: Date.now(), score: body.score, items });
          setCredit({ score: agencyCreditScore(body.score), note: agencyCreditNote(items) });
          return;
        }
        // A failed scrape must not wipe a rating we already showed.
        if (cached?.items.length) return;
        setCredit(sheet ?? { score: null, note: 'No credit rating published' });
      })
      .catch(() => {
        if (!live || cached?.items.length) return;
        setCredit(sheet ?? { score: null, note: 'Ratings unavailable' });
      });
    return () => {
      live = false;
    };
  }, [symbol, debtToEquity, currentRatio]);

  useEffect(() => {
    let live = true;
    loadSectorAnalysis().then((data) => {
      if (!live) return;
      const slug = data?.symbolSectors?.[symbol];
      const row = slug ? data.sectors.find((item) => item.slug === slug) : null;
      if (row) {
        setSector({
          score: Math.round(50 + row.rotationScore / 2),
          note: `${row.name} · ${row.quadrant} · RS ${row.rsScore > 0 ? '+' : ''}${row.rsScore}`,
        });
      } else {
        setSector({ score: null, note: 'Sector basket not covered' });
      }
    });
    return () => {
      live = false;
    };
  }, [symbol]);

  useEffect(() => {
    if (!why) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setWhy(null);
    };
    document.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = prev;
    };
  }, [why]);

  const parts: Part[] = useMemo(
    () => [
      { key: 'technical', label: 'Technical', score: technicalScore, weight: OVERALL_WEIGHTS.technical, note: technicalNote },
      { key: 'fundamental', label: 'Fundamental', score: fundamentalScore, weight: OVERALL_WEIGHTS.fundamental, note: fundamentalNote },
      { key: 'credit', label: 'Credit ratings', score: credit.score, weight: OVERALL_WEIGHTS.credit, note: credit.note },
      { key: 'news', label: 'News tone', score: newsScore, weight: OVERALL_WEIGHTS.news, note: 'Company and sector headline tone' },
      { key: 'guidance', label: 'Management guidance', score: guidanceScore, weight: OVERALL_WEIGHTS.guidance, note: guidanceNote },
      { key: 'sector', label: 'Sector trend', score: sector.score, weight: OVERALL_WEIGHTS.sector, note: sector.note },
    ],
    [technicalScore, technicalNote, fundamentalScore, fundamentalNote, credit, newsScore, guidanceScore, guidanceNote, sector],
  );

  const available = parts.filter((part) => part.score != null);
  const overall = weightedOverallScore(parts).score ?? 0;
  const label = overallScoreLabel(overall);
  const shortTerm = readout(technicalScore);
  const longTerm = readout(fundamentalScore);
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
        <div className="modal-backdrop" role="presentation" onClick={() => setWhy(null)}>
          <div
            className="modal-panel score-why-panel"
            role="dialog"
            aria-modal="true"
            aria-labelledby="score-why-title"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="modal-head">
              <div>
                <h2 id="score-why-title">{why === 'short' ? 'Why the short-term score' : 'Why the long-term score'}</h2>
                <p className="score-why-sub">
                  {why === 'short'
                    ? `${shortTerm.value}/100 · ${shortTerm.label} · ${technicalNote}`
                    : `${longTerm.value}/100 · ${fundamentalNote}`}
                </p>
              </div>
              <button type="button" className="modal-close" aria-label="Close score explanation" onClick={() => setWhy(null)}>×</button>
            </div>
            <div className="modal-body">
              {why === 'short' ? (
                <ShortTermWhy rating={technicalBreakdown} trend={technicalTrend} />
              ) : (
                <LongTermWhy analysis={analysis} />
              )}
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
