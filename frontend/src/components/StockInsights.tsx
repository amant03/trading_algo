import { useEffect, useMemo, useState } from 'react';
import { fetchWithTimeout } from '../api';
import { fmt, fmtPct } from '../format';
import { classifySentiment } from '../lib/sentiment';
import { analystRating, technicalRating } from '../lib/ratings';
import CreditRatingGauge from './CreditRatingGauge';
import OverallScore from './OverallScore';
import { useInsightScores } from '../lib/useInsightScores';
import { useBasis } from '../lib/basisContext';
import { analysisForView } from '../lib/consolidation';
import { useSymbolPatterns, pickBestMatch } from '../lib/chartPatterns';
import {
  STOCK_INSIGHTS_FRAMING,
  evidenceStanceOf,
  patternLevelObservation,
} from '../lib/stockInsightCopy';
import { formatSignedPct, impliedMove } from '../lib/overviewChecks';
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

export default function StockInsights({
  symbol,
  companyName,
  analysis: rawAnalysis,
  snapshot,
  tech,
  headlines,
  onOpenTab,
}: Props) {
  const basis = useBasis();
  const basisView =
    basis.resolution.available.length > 0
      ? basis.view
      : (rawAnalysis?.financials?.defaultView ?? 'consolidated');
  const analysis = useMemo(
    () => (rawAnalysis ? analysisForView(rawAnalysis, basisView) ?? rawAnalysis : rawAnalysis),
    [rawAnalysis, basisView],
  );
  const fallbackTech = useMemo(() => {
    if (!tech) return null;
    const local = technicalRating(tech);
    if (local.buy + local.neutral + local.sell <= 0) return null;
    return Math.round(((local.score + 1) / 2) * 100);
  }, [tech]);
  const { ready: inputsReady, techRating, breakdown } = useInsightScores(
    symbol,
    analysis,
    headlines,
    fallbackTech,
  );
  const techTrend = tech?.verdict.trend ?? null;
  const anRating = useMemo(() => analystRating(analysis ?? null), [analysis]);
  // Preserve the established threshold mapping (0.45 technical / 0.55 fundamental
  // weights, ±0.4 / ±0.2 / ±0.45 cutoffs) while framing the output as observations.
  const stance = useMemo(
    () =>
      evidenceStanceOf({
        technical: techRating.label === 'No coverage' ? null : techRating.score,
        fundamental: anRating.covered ? anRating.score : null,
        companyName,
      }),
    [techRating, anRating, companyName],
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
    ...(Array.isArray(analysis?.management?.checks)
      ? analysis.management.checks
          .filter((check) => check.severity === 'warn' || check.severity === 'bad')
          .map((check) => check.label)
      : []),
    ...(screens
      ? [screens.buffett, screens.lynch, screens.graham]
          .filter((result) => result.score < 50)
          .flatMap((result) => result.flags.slice(0, 1))
      : []),
  ]
    .filter((item, index, list) => Boolean(item) && list.indexOf(item) === index)
    .filter((item) => !/^(no|none|not)\b|no material|no major/i.test(item))
    .slice(0, 3);

  const newsTones = headlines.map((article) => classifySentiment(article.title));
  const positive = newsTones.filter((tone) => tone === 'bullish').length;
  const negative = newsTones.filter((tone) => tone === 'bearish').length;
  const positivePct = headlines.length ? Math.round((positive / headlines.length) * 100) : null;
  const keyword = analysis?.sector || analysis?.industry || 'Sector';
  const relatedCount = (deps?.relatedPartyGroups ?? []).reduce((s, g) => s + g.count, 0);
  const supply = depsState === 'ready' && deps
    ? ((deps.suppliers?.length ?? 0) + (deps.customers?.length ?? 0) > 0 || relatedCount > 0
        ? {
            text: `${deps.suppliers?.length ?? 0} suppliers · ${deps.customers?.length ?? 0} customers · ${relatedCount} related parties`,
            detail: deps.customers?.find((row) => row.share != null)?.share != null
              ? `${deps.customers.find((row) => row.share != null)?.name} is ${deps.customers.find((row) => row.share != null)?.share}% of revenue`
              : deps.signals?.length
                ? `${deps.signals.length} supply-chain signals with filing evidence`
                : 'Disclosed counterparty links from filings',
          }
        : {
            text: 'No supplier or customer links disclosed',
            detail: deps.costSplit?.length
              ? `${deps.costSplit[0].label} is ${deps.costSplit[0].pct}% of cost`
              : 'No filing-backed supply map yet',
          })
    : depsState === 'loading'
      ? { text: 'Reading filings…', detail: 'Supplier and customer disclosures' }
      : { text: 'No public supply map yet', detail: 'Check disclosed filings in Supply chain' };

  const newsReason = positivePct != null && positivePct >= 50
    ? `News tone: ${positivePct}% of ${headlines.length} recent headlines read positive.`
    : null;

  const patternNote = bestPattern && bestPattern.confidence >= 60
    ? patternLevelObservation({
        pattern: bestPattern.pattern,
        direction: bestPattern.direction,
        confidence: bestPattern.confidence,
        trigger: bestPattern.trigger,
        target: bestPattern.target,
        stop: bestPattern.stop,
      })
    : null;
  const techTotal = techRating.buy + techRating.neutral + techRating.sell;
  const modelFair = analysis?.verdict?.fairValueMid ?? null;
  const mos = analysis?.verdict?.marginOfSafety;

  const strengths = [
    bestScreen ? `${bestScreen.title} model check scores ${bestScreen.result.score}/100 (grade ${bestScreen.result.grade}).` : null,
    techRating.label !== 'No coverage' && techTotal > 0
      ? `Price trend model check reads ${techRating.label.toLowerCase()} (${techRating.buy} positive, ${techRating.neutral} neutral and ${techRating.sell} negative indicator signals).`
      : null,
    bestPattern && patternNote && bestPattern.direction === 'bullish' ? patternNote : null,
    newsReason,
    mos != null && mos >= 10 ? `Price is ${mos}% below the model fair value (margin of safety check).` : null,
    analysis?.metrics?.roe != null && analysis.metrics.roe > 0
      ? `Reported return on equity is ${analysis.metrics.roe}% on the selected account basis.`
      : null,
  ].filter((item): item is string => Boolean(item)).filter((item, index, list) => list.indexOf(item) === index).slice(0, 4);

  const watch = [
    ...cautions,
    bestPattern && patternNote && bestPattern.direction !== 'bullish' ? patternNote : null,
    negative > 0 ? `${negative} recent headline${negative === 1 ? '' : 's'} read negative.` : null,
    positivePct != null && positivePct < 50 && negative === 0
      ? `Only ${positivePct}% of recent headlines read positive.`
      : null,
    mos != null && mos < 0
      ? `Price trades above the model fair value (margin of safety ${mos}%).`
      : null,
  ].filter((item): item is string => Boolean(item)).filter((item, index, list) => list.indexOf(item) === index).slice(0, 4);

  const streetTarget =
    typeof analysis?.verdict?.targetMean === 'number' && analysis.verdict.targetMean > 0
      ? analysis.verdict.targetMean
      : null;
  const targetMove = impliedMove(streetTarget, snapshot?.price ?? analysis?.price);
  const movement = snapshot?.changePct;

  if (!inputsReady) {
    return (
      <section className="panel stock-insights-loading">
        <p role="status">Loading Stock insights…</p>
      </section>
    );
  }

  return (
    <div className="stock-insights">
      <section className="stock-insights-hero" aria-labelledby="stock-insights-hero-title">
        <div className="insight-hero-head">
          <h2 id="stock-insights-hero-title">Strengths and watch-outs</h2>
          <p className="insight-hero-sub">{STOCK_INSIGHTS_FRAMING}</p>
        </div>
        <div className={`insight-stance-block is-${stance.tone}`}>
          <p className="insight-stance-label">{stance.label}</p>
          <p className="insight-stance-why">{stance.why}</p>
        </div>
        <dl className="insight-facts">
          {analysis && (
            <div className="insight-fact">
              <dt>Fundamental model</dt>
              <dd>
                <strong className="insight-fact-text">{analysis.verdict.rating}</strong>
                <span className="insight-fact-sub">{analysis.verdict.score}/100 · grade {analysis.verdict.grade}</span>
              </dd>
            </div>
          )}
          {modelFair != null && (
            <div className="insight-fact">
              <dt>Model fair value</dt>
              <dd>
                <b className="insight-fact-num">₹{fmt(modelFair, 0)}</b>
                {mos != null && <span className="insight-fact-sub">{mos >= 0 ? '+' : ''}{mos}% margin of safety</span>}
              </dd>
            </div>
          )}
          {streetTarget != null && (
            <div className="insight-fact">
              <dt>Broker mean target</dt>
              <dd>
                <b className="insight-fact-num">₹{fmt(streetTarget, 0)}</b>
                {targetMove != null && (
                  <span className={`insight-fact-sub ${targetMove >= 0 ? 'up' : 'down'}`}>
                    {formatSignedPct(targetMove)} vs last price
                  </span>
                )}
              </dd>
            </div>
          )}
          {movement != null && (
            <div className="insight-fact">
              <dt>Today&apos;s move</dt>
              <dd>
                <b className={`insight-fact-num ${movement >= 0 ? 'up' : 'down'}`}>{fmtPct(movement)}</b>
                <span className="insight-fact-sub">Last session</span>
              </dd>
            </div>
          )}
        </dl>
      </section>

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
          <div>
            <h3 id="insights-metrics-title">Checks at a glance</h3>
            <p>Price indicators, fundamental screens, news tone and disclosed supply-chain links.</p>
          </div>
        </div>
        <dl className="insight-evidence-list">
          <div className="insight-evidence-row">
            <dt>
              <span className="insight-ev-label">Technical indicators</span>
              <small>Price trend model check</small>
            </dt>
            <dd>
              <strong className="insight-ev-status">{techRating.label}</strong>
              <span>{techTotal > 0 ? `${techRating.buy} buy · ${techRating.neutral} neutral · ${techRating.sell} sell indicator signals` : 'Waiting for enough price candles'}</span>
            </dd>
          </div>
          <div className="insight-evidence-row">
            <dt>
              <span className="insight-ev-label">Fundamental model</span>
              <small>Quality, growth and valuation screens</small>
            </dt>
            <dd>
              <strong className="insight-ev-status">{analysis ? `${analysis.verdict.rating} · ${analysis.verdict.score}/100` : 'Loading'}</strong>
              <span>
                {analysis
                  ? `Grade ${analysis.verdict.grade}${bestScreen ? ` · Strongest check: ${bestScreen.title} (${bestScreen.result.grade})` : ''}`
                  : 'Published company data is still loading'}
              </span>
            </dd>
          </div>
          <div className="insight-evidence-row">
            <dt>
              <span className="insight-ev-label">News tone</span>
              <small>Recent company headlines</small>
            </dt>
            <dd>
              <strong className="insight-ev-status">{positivePct != null ? `${positivePct}% positive` : 'No headlines'}</strong>
              <span>{headlines.length ? `${positive} positive · ${negative} negative across ${headlines.length} headlines` : 'No recent company headlines on file'}</span>
              {headlines[0] && <small className="insight-source-line" title={headlines[0].title}>{headlines[0].title}</small>}
            </dd>
          </div>
          <div className="insight-evidence-row">
            <dt>
              <span className="insight-ev-label">Sector and supply chain</span>
              <small>{keyword}</small>
            </dt>
            <dd>
              <strong className="insight-ev-status insight-ev-text">{supply.text}</strong>
              <span>{supply.detail}</span>
            </dd>
          </div>
        </dl>
      </section>

      <CreditRatingGauge symbol={symbol} />

      <section className="stock-insights-section stock-insights-sw" aria-label="Strengths and watch-outs in detail">
        <div className="insight-sw-col">
          <div className="insight-sw-head">
            <h3>Strengths</h3>
            <span>{strengths.length} supporting observation{strengths.length === 1 ? '' : 's'}</span>
          </div>
          {strengths.length ? (
            <ul className="insight-point-list">
              {strengths.map((item, i) => <li key={`${i}-${item}`}>{item}</li>)}
            </ul>
          ) : (
            <p className="insight-empty-note">Current checks have not surfaced a clear favourable observation yet.</p>
          )}
        </div>
        <div className="insight-sw-col">
          <div className="insight-sw-head">
            <h3>Watch-outs</h3>
            <span>{watch.length ? `${watch.length} item${watch.length === 1 ? '' : 's'} to review` : 'No major flags'}</span>
          </div>
          {watch.length ? (
            <ul className="insight-point-list">
              {watch.map((item, i) => <li key={`${i}-${item}`}>{item}</li>)}
            </ul>
          ) : (
            <p className="insight-empty-note">Current checks did not raise a major caution. That does not mean the company is risk-free.</p>
          )}
        </div>
      </section>

      <section className="stock-insights-next" aria-labelledby="insights-evidence-links-h">
        <h3 id="insights-evidence-links-h">Inspect the evidence</h3>
        <p>Underlying ratios, price indicators, filings and headlines behind these observations.</p>
        <div className="stock-insights-next-actions">
          <button type="button" onClick={() => onOpenTab('technical')}>Technical indicators</button>
          <button type="button" onClick={() => onOpenTab('fundamentals')}>Financials and valuation</button>
          <button type="button" onClick={() => onOpenTab('news')}>Company news</button>
          <button type="button" onClick={() => onOpenTab('dependencies')}>Supply chain</button>
          <button type="button" onClick={() => onOpenTab('concalls')}>Earnings calls</button>
          <button type="button" onClick={() => onOpenTab('ai')}>Ask a question</button>
        </div>
      </section>

      <p className="stock-insights-disclaimer">
        Rule-based model checks and public data summarised for education. They are not investment advice or a recommendation to buy or sell.
      </p>
    </div>
  );
}
