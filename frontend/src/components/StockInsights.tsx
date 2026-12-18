import { useEffect, useMemo, useState } from 'react';
import { fetchWithTimeout } from '../api';
import { fmt, fmtPct } from '../format';
import { classifySentiment } from '../lib/sentiment';
import { analystRating, technicalRatingFromRow, type TechnicalRating, type AnalystRating } from '../lib/ratings';
import GlobalLens from './GlobalLens';
import { PatternStrip } from './PatternPlan';
import { pickBestMatch, useSymbolPatterns } from '../lib/chartPatterns';
import CreditRatingGauge from './CreditRatingGauge';
import OverallScore from './OverallScore';
import { peekTechRows, loadTech } from '../lib/screenData';
import type { TechRow } from '../lib/lenses';
import { loadSectorAnalysis, peekSectorAnalysis, type SectorAnalysis } from '../lib/sectorAnalysis';
import { buildOverallBreakdown } from '../lib/overallRanking';
import type { DepEntry, NewsArticle, Snapshot, StockAnalysis } from '../types';
import type { TechComputation } from '../ai';

type InsightTab = 'fundamentals' | 'technical' | 'news' | 'concalls' | 'dependencies' | 'ai';

interface Props {
  symbol: string;
  companyName: string;
  analysis: StockAnalysis | undefined;
  snapshot: Snapshot | undefined;
  tech: TechComputation | null;
  headlines: NewsArticle[];
  onOpenTab: (tab: InsightTab) => void;
}

type ActionTone = 'buy' | 'hold' | 'sell' | 'neutral';

function actionOf(tech: TechnicalRating, analyst: AnalystRating, analysis: StockAnalysis | undefined): { label: string; tone: ActionTone; why: string } {
  const t = tech.label === 'No coverage' ? null : tech.score;
  const a = analyst.covered ? analyst.score : null;
  const name = analysis?.name ?? 'this stock';

  if (t == null && a == null) {
    return {
      label: 'Not enough data',
      tone: 'neutral',
      why: `There is not enough price history or verified company data to make a call on ${name} yet.`,
    };
  }

  if (t != null && a != null) {
    const combined = t * 0.45 + a * 0.55;
    if (combined >= 0.4) {
      return {
        label: 'Constructive · buy on dips',
        tone: 'buy',
        why: `Technical and fundamental reads both lean positive. Use pullbacks rather than chasing the current price.`,
      };
    }
    if (combined <= -0.4) {
      return {
        label: 'Cautious · avoid fresh entry',
        tone: 'sell',
        why: `Both the chart and the business checks lean weak. Wait for the trend or the earnings picture to improve.`,
      };
    }
    if (t >= 0.2 && a >= 0.2) {
      return {
        label: 'Accumulate gradually',
        tone: 'buy',
        why: `The setup is positive, but not strong enough to chase. Build only if the price and valuation stay supportive.`,
      };
    }
    if (t <= -0.2 && a <= -0.2) {
      return {
        label: 'Reduce / stay away',
        tone: 'sell',
        why: `The chart and the business checks are both below neutral. Preserve capital until the data turns.`,
      };
    }
    return {
      label: 'Hold · wait for confirmation',
      tone: 'hold',
      why: `The chart and the business disagree. There is no clear edge right now, so waiting is the actionable choice.`,
    };
  }

  if (t != null) {
    if (t >= 0.45) return { label: 'Constructive on the chart', tone: 'buy', why: 'The technical setup is positive, but there is no verified fundamental read yet.' };
    if (t <= -0.45) return { label: 'Weak chart · wait', tone: 'sell', why: 'The technical setup is negative. Wait for a trend repair before acting.' };
    return { label: 'Neutral chart', tone: 'hold', why: 'The chart is mixed. Wait for a clearer break before acting.' };
  }

  if (a != null) {
    if (a >= 0.45) return { label: 'Constructive on fundamentals', tone: 'buy', why: 'The business and valuation read is positive, but the chart has no usable history yet.' };
    if (a <= -0.45) return { label: 'Weak fundamentals · wait', tone: 'sell', why: 'The business and valuation read is negative. Wait for a better margin of safety.' };
    return { label: 'Neutral fundamentals', tone: 'hold', why: 'The business read is mixed. Wait for a clearer valuation or growth signal.' };
  }

  return { label: 'Not enough data', tone: 'neutral', why: 'The data needed for a call is not available yet.' };
}

export default function StockInsights({
  symbol,
  companyName,
  analysis,
  snapshot,
  tech,
  headlines,
  onOpenTab,
}: Props) {
  const [techRows, setTechRows] = useState<TechRow[]>(() => peekTechRows() ?? []);
  const [sectorAnalysis, setSectorAnalysis] = useState<SectorAnalysis | null>(() => peekSectorAnalysis());
  const [inputsReady, setInputsReady] = useState(
    () => peekTechRows() !== null && peekSectorAnalysis() !== null,
  );
  useEffect(() => {
    let live = true;
    Promise.allSettled([
      loadTech().then((data) => {
        if (live) setTechRows(data.rows ?? []);
      }),
      loadSectorAnalysis().then((data) => {
        if (live) setSectorAnalysis(data);
      }),
    ]).then(() => {
      // Render only once both published inputs have settled (or cached rows
      // exist), so the gauge cannot show a partial score and then change.
      if (live) setInputsReady(true);
    });
    return () => {
      live = false;
    };
  }, []);

  const marketTech = useMemo(() => {
    const key = symbol.trim().toUpperCase();
    return techRows.find((row) => row.symbol.trim().toUpperCase() === key) ?? null;
  }, [techRows, symbol]);
  const techRating = useMemo(() => technicalRatingFromRow(marketTech), [marketTech]);
  const techTrend = tech?.verdict.trend ?? null;
  const anRating = useMemo(() => analystRating(analysis ?? null), [analysis]);
  const action = useMemo(() => actionOf(techRating, anRating, analysis), [techRating, anRating, analysis]);
  const breakdown = useMemo(
    () => buildOverallBreakdown({ symbol, analysis, techRow: marketTech, sectorAnalysis, newsArticles: headlines }),
    [symbol, analysis, marketTech, sectorAnalysis, headlines],
  );
  const { matches: patternMatches } = useSymbolPatterns(symbol);
  const bestPattern = pickBestMatch(patternMatches);

  const [deps, setDeps] = useState<DepEntry | null>(null);
  const [depsState, setDepsState] = useState<'loading' | 'ready' | 'miss'>('loading');

  useEffect(() => {
    let live = true;
    setDepsState('loading');
    setDeps(null);
    fetchWithTimeout(`/api/macro?deps=${encodeURIComponent(symbol)}`, { cache: 'no-store' }, 12_000)
      .then((res) => (res.ok ? (res.json() as Promise<{ entry?: DepEntry }>) : null))
      .then((data) => {
        if (!live) return;
        if (data?.entry) {
          setDeps(data.entry);
          setDepsState('ready');
        } else setDepsState('miss');
      })
      .catch(() => { if (live) setDepsState('miss'); });
    return () => { live = false; };
  }, [symbol]);

  const screens = analysis?.screens;
  const bestScreen = screens
    ? [
        { title: 'Business quality', result: screens.buffett },
        { title: 'Growth', result: screens.lynch },
        { title: 'Valuation', result: screens.graham },
      ].sort((a, b) => b.result.score - a.result.score)[0]
    : null;

  const cautions = [
    ...(analysis?.opinion?.risks ?? []),
    ...(analysis?.management?.checks
      .filter((check) => check.severity === 'warn' || check.severity === 'bad')
      .map((check) => check.label) ?? []),
    ...(screens
      ? [screens.buffett, screens.lynch, screens.graham]
          .filter((result) => result.score < 50)
          .flatMap((result) => result.flags.slice(0, 1))
      : []),
  ]
    .filter((item, index, list) => Boolean(item) && list.indexOf(item) === index)
    .filter((item) => !/^(no|none|not)\b|no material|no major/i.test(item))
    .slice(0, 4);

  const newsTones = headlines.map((article) => classifySentiment(article.title));
  const positive = newsTones.filter((tone) => tone === 'bullish').length;
  const negative = newsTones.filter((tone) => tone === 'bearish').length;
  const positivePct = headlines.length ? Math.round((positive / headlines.length) * 100) : null;
  const keyword = analysis?.sector || analysis?.industry || 'Sector';
  const supply = depsState === 'ready' && deps
    ? (deps.suppliers.length + deps.customers.length > 0
        ? {
            text: `${deps.suppliers.length} suppliers · ${deps.customers.length} customers mapped`,
            detail: deps.customers.find((row) => row.share != null)?.share != null
              ? `${deps.customers.find((row) => row.share != null)?.name} is ${deps.customers.find((row) => row.share != null)?.share}% of revenue`
              : 'Read the disclosures for concentration',
          }
        : {
            text: 'No supplier/customer links disclosed',
            detail: deps.costSplit?.length
              ? `${deps.costSplit[0].label} is ${deps.costSplit[0].pct}% of cost`
              : 'No filing-backed map yet',
          })
    : depsState === 'loading'
      ? { text: 'Reading filings…', detail: 'Supplier and customer map' }
      : { text: 'No public map yet', detail: 'Check the disclosure detail' };

  const newsReason = positivePct != null && positivePct >= 50
    ? `News tone: ${positivePct}% of ${headlines.length} recent headlines read positive.`
    : null;

  const reasons = [
    analysis?.verdict?.summary,
    techRating.label !== 'No coverage'
      ? `Technicals: ${techRating.label.toLowerCase()} (${techRating.buy} buy / ${techRating.neutral} neutral / ${techRating.sell} sell).`
      : null,
    bestPattern && bestPattern.direction === 'bullish' && bestPattern.confidence >= 60
      ? `Chart pattern: ${bestPattern.pattern} (${bestPattern.confidence}% bullish) - buy zone ${fmt(bestPattern.trigger)} to ${fmt(bestPattern.trigger * 1.06)}, target ${fmt(bestPattern.target)}, stop ${fmt(bestPattern.stop)}.`
      : null,
    newsReason,
    bestScreen ? `${bestScreen.title}: ${bestScreen.result.thesis}` : null,
  ].filter((item): item is string => Boolean(item)).filter((item, index, list) => list.indexOf(item) === index).slice(0, 4);

  const watch = [
    ...cautions,
    negative > 0 ? `${negative} recent headline${negative === 1 ? '' : 's'} read negative.` : null,
    positivePct != null && positivePct < 50 && negative === 0
      ? `Only ${positivePct}% of recent headlines read positive.`
      : null,
    analysis?.verdict?.marginOfSafety != null && analysis.verdict.marginOfSafety < 0
      ? `Price is ${Math.abs(analysis.verdict.marginOfSafety)}% above the model fair value.`
      : null,
  ].filter((item): item is string => Boolean(item)).filter((item, index, list) => list.indexOf(item) === index).slice(0, 3);

  const modelFair = analysis?.verdict?.fairValueMid;
  const target = anRating.target;
  const movement = snapshot?.changePct;

  if (!inputsReady) {
    return (
      <section className="panel">
        <div className="empty">Loading the Insights brief…</div>
      </section>
    );
  }

  return (
    <div className="stock-insights">
      <header className="stock-insights-hero insight-brief">
        <div className="insight-brief-top">
          <div>
            <h2>What to do with {companyName}</h2>
            <p>One read across technicals, fundamentals, news, sector and supply chain. Open the details only when you need them.</p>
          </div>
          <div className={`insight-call ${action.tone}`}>
            <span>The read</span>
            <strong>{action.label}</strong>
            <em>{movement != null ? `${fmtPct(movement)} today` : 'No live move'}</em>
          </div>
        </div>
        <p className="insight-call-why">{action.why}</p>
        <div className="insight-call-meta">
          <span>Model <b>{analysis?.verdict?.rating ?? 'pending'}</b></span>
          {analysis?.verdict?.score != null && <span><b>{analysis.verdict.score}/100</b> score</span>}
          {modelFair != null && (
            <span>Fair value <b>{fmt(modelFair)}</b>
              {analysis?.verdict?.marginOfSafety != null && (
                <em className={analysis.verdict.marginOfSafety >= 0 ? 'up' : 'down'}>
                  ({analysis.verdict.marginOfSafety >= 0 ? '+' : ''}{analysis.verdict.marginOfSafety}%)
                </em>
              )}
            </span>
          )}
          {target != null && <span>Street target <b>{fmt(target)}</b>{anRating.upside != null && <em className={anRating.upside >= 0 ? 'up' : 'down'}>({anRating.upside >= 0 ? '+' : ''}{anRating.upside.toFixed(1)}%)</em>}</span>}
        </div>
        <PatternStrip symbol={symbol} livePrice={snapshot?.price ?? analysis?.price} />
      </header>

      <OverallScore
        key={symbol}
        technicalScore={breakdown.technical}
        technicalNote={techRating.label}
        fundamentalScore={breakdown.fundamental}
        fundamentalNote={analysis ? `${analysis.verdict.rating} · ${analysis.verdict.grade}` : 'No fundamental model'}
        newsScore={breakdown.news}
        guidanceScore={breakdown.guidance}
        guidanceNote={breakdown.guidanceNote}
        creditScore={breakdown.credit}
        creditNote={breakdown.creditNote}
        sectorScore={breakdown.sectorScore}
        sectorNote={breakdown.sectorNote}
        technicalBreakdown={techRating}
        technicalTrend={techTrend}
        analysis={analysis ?? null}
      />

      <section className="stock-insights-section" aria-labelledby="insights-metrics-title">
        <div className="stock-insights-section-head">
          <span className="stock-insights-step">01</span>
          <div>
            <h3 id="insights-metrics-title">The four things that matter</h3>
            <p>Technical, fundamental, news and operating context — summarised for a decision.</p>
          </div>
        </div>
        <div className="stock-insights-checks insight-metrics">
          <article className={`stock-insight-card ${techRating.label.includes('buy') ? 'up' : techRating.label.includes('sell') ? 'down' : 'amber'}`}>
            <div className="stock-insight-card-top">
              <span className="stock-insight-card-title">Technical</span>
              <span className={`stock-insight-status ${techRating.label.includes('buy') ? 'up' : techRating.label.includes('sell') ? 'down' : 'amber'}`}>{techRating.label}</span>
            </div>
            <p className="stock-insight-copy">{techRating.buy} buy · {techRating.neutral} neutral · {techRating.sell} sell. {techTrend === 'UPTREND' ? 'Trend is up.' : techTrend === 'DOWNTREND' ? 'Trend is down.' : 'Trend is mixed.'}</p>
          </article>

          <article className={`stock-insight-card ${anRating.label.includes('buy') ? 'up' : anRating.label.includes('sell') ? 'down' : 'amber'}`}>
            <div className="stock-insight-card-top">
              <span className="stock-insight-card-title">Fundamental</span>
              <span className={`stock-insight-status ${anRating.label.includes('buy') ? 'up' : anRating.label.includes('sell') ? 'down' : 'amber'}`}>{anRating.label}</span>
            </div>
            <p className="stock-insight-copy">
              {analysis ? `${analysis.verdict.rating} · ${analysis.verdict.score}/100. ${bestScreen ? `${bestScreen.title}: ${bestScreen.result.grade}.` : ''}` : 'Verified company data is still loading.'}
            </p>
          </article>

          <article className={`stock-insight-card ${positivePct != null && positivePct >= 50 ? 'up' : negative > positive ? 'down' : 'amber'}`}>
            <div className="stock-insight-card-top">
              <span className="stock-insight-card-title">News tone</span>
              <span className="stock-insight-status">{positivePct != null ? `${positivePct}% positive` : 'no headlines'}</span>
            </div>
            <p className="stock-insight-copy">
              {headlines.length ? `${positive} positive · ${negative} negative across ${headlines.length} headlines.` : 'No recent company headlines.'}
            </p>
            {headlines[0] && <p className="insight-source-line" title={headlines[0].title}>{headlines[0].title}</p>}
          </article>

          <article className={`stock-insight-card ${depsState === 'ready' && deps && deps.suppliers.length + deps.customers.length > 0 ? 'up' : 'amber'}`}>
            <div className="stock-insight-card-top">
              <span className="stock-insight-card-title">Sector &amp; supply</span>
              <span className="stock-insight-status" title={keyword}>{keyword}</span>
            </div>
            <p className="stock-insight-copy">{supply.text}. {supply.detail}.</p>
          </article>
        </div>
      </section>

      <CreditRatingGauge symbol={symbol} />

      <div className="stock-insights-watch-grid">
        <article className="stock-insight-card up">
          <div className="stock-insight-card-top">
            <span className="stock-insight-card-title">Why it can work</span>
            <span className="stock-insight-status up">{reasons.length || 0} reasons</span>
          </div>
          {reasons.length ? (
            <ul className="stock-insight-cautions insight-positive-list">
              {reasons.map((item, i) => <li key={`${i}-${item}`}>{item}</li>)}
            </ul>
          ) : (
            <p className="stock-insight-copy">No positive read yet — open the detail to inspect the raw data.</p>
          )}
        </article>

        <article className={`stock-insight-card ${watch.length ? 'caution' : 'up'}`}>
          <div className="stock-insight-card-top">
            <span className="stock-insight-card-title">What can go wrong</span>
            <span className={`stock-insight-status ${watch.length ? 'amber' : 'up'}`}>{watch.length ? `${watch.length} to check` : 'No major flags'}</span>
          </div>
          {watch.length ? (
            <ul className="stock-insight-cautions">
              {watch.map((item, i) => <li key={`${i}-${item}`}>{item}</li>)}
            </ul>
          ) : (
            <p className="stock-insight-copy">Current checks did not raise a major caution. That does not mean the stock is risk-free.</p>
          )}
        </article>
      </div>

      <section className="stock-insights-next" aria-label="Explore the detailed research">
        <div>
          <strong>Only open what you need</strong>
          <span>These are the underlying datasets behind the brief. Nothing is hidden — it is just one click deeper.</span>
        </div>
        <div className="stock-insights-next-actions">
          <button type="button" onClick={() => onOpenTab('technical')}>Technical setup</button>
          <button type="button" onClick={() => onOpenTab('fundamentals')}>Financials &amp; valuation</button>
          <button type="button" onClick={() => onOpenTab('news')}>Sector news</button>
          <button type="button" onClick={() => onOpenTab('dependencies')}>Supply chain</button>
          <button type="button" onClick={() => onOpenTab('concalls')}>Earnings calls</button>
          <button type="button" onClick={() => onOpenTab('ai')}>Ask the analyst</button>
        </div>
      </section>

      <GlobalLens
        compact
        shortTerm={`${techRating.label} technicals. Trend: ${
          techTrend ? techTrend.toLowerCase() : 'pending'
        }. ${headlines.length ? `${positive} positive / ${negative} negative headlines.` : 'No recent headlines.'}`}
        longTerm={
          analysis
            ? `${analysis.verdict.rating} · ${analysis.verdict.score}/100. ${
                bestScreen ? `${bestScreen.title}: ${bestScreen.result.grade}.` : ''
              } ${
                analysis.verdict.fairValueMid != null
                  ? `Fair value ${fmt(analysis.verdict.fairValueMid)}; price is ${Math.abs(
                      analysis.verdict.marginOfSafety,
                    )}% ${analysis.verdict.marginOfSafety >= 0 ? 'below' : 'above'} it.`
                  : ''
              }`.trim()
            : 'Fundamental read is still loading.'
        }
      />

      <p className="stock-insights-disclaimer">
        This is a data summary, not investment advice. Technical, fundamental and news signals can be wrong or stale.
      </p>
    </div>
  );
}
