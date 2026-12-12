import { useEffect, useMemo, useState } from 'react';
import { loadSectorAnalysis } from '../lib/sectorAnalysis';
import { fetchWithTimeout } from '../api';
import {
  agencyCreditNote,
  agencyCreditScore,
  balanceSheetCredit,
  overallScoreLabel,
  readRatingsCache,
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
}) {
  const [open, setOpen] = useState(false);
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

  const parts: Part[] = useMemo(
    () => [
      { key: 'technical', label: 'Technical', score: technicalScore, weight: 20, note: technicalNote },
      { key: 'fundamental', label: 'Fundamental', score: fundamentalScore, weight: 25, note: fundamentalNote },
      { key: 'credit', label: 'Credit ratings', score: credit.score, weight: 10, note: credit.note },
      { key: 'news', label: 'News tone', score: newsScore, weight: 15, note: 'Company and sector headline tone' },
      { key: 'guidance', label: 'Management guidance', score: guidanceScore, weight: 10, note: guidanceNote },
      { key: 'sector', label: 'Sector trend', score: sector.score, weight: 20, note: sector.note },
    ],
    [technicalScore, technicalNote, fundamentalScore, fundamentalNote, credit, newsScore, guidanceScore, guidanceNote, sector],
  );

  const available = parts.filter((part) => part.score != null);
  const weight = available.reduce((sum, part) => sum + part.weight, 0);
  const overall = weight
    ? Math.round(available.reduce((sum, part) => sum + (part.score as number) * part.weight, 0) / weight)
    : 0;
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
          </article>
          <article className="overall-horizon">
            <span className="overall-kicker">Long term</span>
            <div className="overall-score-line">
              <b>{longTerm.value}</b>
              <span>/ 100</span>
            </div>
            <h3>{longTerm.label}</h3>
            <p>{fundamentalNote}</p>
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
    </section>
  );
}
