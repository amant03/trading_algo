import { fmt, fmtPct, cls } from '../format';
import CompanyBrief from './CompanyBrief';
import type { NewsArticle, Snapshot, StockAnalysis } from '../types';
import type { TechComputation } from '../ai';

type InsightTab = 'fundamentals' | 'technical' | 'news' | 'concalls' | 'ai';

interface Props {
  symbol: string;
  companyName: string;
  analysis: StockAnalysis | undefined;
  snapshot: Snapshot | undefined;
  tech: TechComputation | null;
  headlines: NewsArticle[];
  onOpenTab: (tab: InsightTab) => void;
}

const SCREEN_COPY = [
  { key: 'buffett', title: 'Business quality', explainer: 'profitability and financial strength' },
  { key: 'lynch', title: 'Growth', explainer: 'earnings growth relative to price' },
  { key: 'graham', title: 'Valuation', explainer: 'price compared with estimated business value' },
] as const;

function readLabel(score: number): string {
  if (score >= 68) return 'Supportive';
  if (score >= 50) return 'Mixed';
  return 'Needs a closer look';
}

function trendCopy(trend: TechComputation['verdict']['trend']): string {
  if (trend === 'UPTREND') return 'Recent daily prices have generally been moving higher.';
  if (trend === 'DOWNTREND') return 'Recent daily prices have generally been moving lower.';
  if (trend === 'SIDEWAYS') return 'Recent daily prices have moved without a clear direction.';
  return 'There are not enough recent daily prices for a clear trend read.';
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
  const screens = analysis?.screens;
  const orderedScreens = screens
    ? SCREEN_COPY
        .map((copy) => ({ ...copy, result: screens[copy.key] }))
        .filter((entry) => Boolean(entry.result))
    : [];
  const best = [...orderedScreens].sort((a, b) => b.result.score - a.result.score)[0];
  const hasRiskChecks = orderedScreens.length > 0 || Boolean(analysis?.management);

  const cautions = [
    ...(analysis?.opinion?.risks ?? []),
    ...(analysis?.management?.checks
      .filter((check) => check.severity === 'warn' || check.severity === 'bad')
      .map((check) => check.label) ?? []),
    ...(orderedScreens
      .filter((entry) => entry.result.score < 50)
      .flatMap((entry) => entry.result.flags.slice(0, 1)) ?? []),
  ].filter((item, index, list) => Boolean(item) && list.indexOf(item) === index).slice(0, 3);

  const latestHeadlines = headlines.slice(0, 3);
  const movement = snapshot?.changePct;

  return (
    <div className="stock-insights">
      <header className="stock-insights-hero">
        <div className="stock-insights-kicker">A CUSTOMER-FRIENDLY READ · {symbol}</div>
        <h2>What matters about {companyName}</h2>
        <p>
          A plain-language summary of the business, its current strengths and the points worth checking.
          This is context for your research, not a recommendation.
        </p>
      </header>

      <CompanyBrief symbol={symbol} fallback={analysis?.description ?? null} />

      <section className="stock-insights-section" aria-labelledby="insights-checks-title">
        <div className="stock-insights-section-head">
          <span className="stock-insights-step">01</span>
          <div>
            <h3 id="insights-checks-title">What the company checks suggest</h3>
            <p>Three simple lenses turn reported company data into a starting point for research.</p>
          </div>
        </div>
        {orderedScreens.length ? (
          <div className="stock-insights-checks">
            {orderedScreens.map((entry) => {
              const status = readLabel(entry.result.score);
              const tone = entry.result.score >= 68 ? 'up' : entry.result.score >= 50 ? 'amber' : 'down';
              return (
                <article key={entry.key} className={`stock-insight-card ${tone}`}>
                  <div className="stock-insight-card-top">
                    <span className="stock-insight-card-title">{entry.title}</span>
                    <span className={`stock-insight-status ${tone}`}>{status}</span>
                  </div>
                  <p className="stock-insight-explainer">{entry.explainer}</p>
                  <p className="stock-insight-copy">{entry.result.thesis}</p>
                </article>
              );
            })}
          </div>
        ) : (
          <div className="stock-insights-empty">
            The company checks are not available yet. We’ll show them when reliable fundamentals are published.
          </div>
        )}
        {best && (
          <div className="stock-insights-takeaway">
            <strong>Strongest current signal</strong>
            <span>{best.title}: {best.result.thesis}</span>
          </div>
        )}
      </section>

      <section className="stock-insights-section" aria-labelledby="insights-watch-title">
        <div className="stock-insights-section-head">
          <span className="stock-insights-step">02</span>
          <div>
            <h3 id="insights-watch-title">What to keep an eye on</h3>
            <p>Risks and recent movement are useful context—not a prediction of what happens next.</p>
          </div>
        </div>
        <div className="stock-insights-watch-grid">
          <article className="stock-insight-card">
            <div className="stock-insight-card-top">
              <span className="stock-insight-card-title">Price movement</span>
              {movement != null && (
                <span className={cls('stock-insight-status', movement >= 0 ? 'up' : 'down')}>
                  {fmtPct(movement)} today
                </span>
              )}
            </div>
            <p className="stock-insight-copy">{tech ? trendCopy(tech.verdict.trend) : 'The recent price trend is not available yet.'}</p>
            <button type="button" className="stock-insights-link" onClick={() => onOpenTab('technical')}>
              See the chart details <span aria-hidden="true">→</span>
            </button>
          </article>
          <article className={`stock-insight-card ${cautions.length ? 'caution' : 'up'}`}>
            <div className="stock-insight-card-top">
              <span className="stock-insight-card-title">Cautions</span>
              <span className={`stock-insight-status ${cautions.length ? 'amber' : hasRiskChecks ? 'up' : ''}`}>
                {cautions.length ? `${cautions.length} to review` : hasRiskChecks ? 'No major flags found' : 'Not available yet'}
              </span>
            </div>
            {cautions.length ? (
              <ul className="stock-insight-cautions">
                {cautions.map((item, i) => <li key={`${i}-${item}`}>{item}</li>)}
              </ul>
            ) : hasRiskChecks ? (
              <p className="stock-insight-copy">Current checks did not raise a major caution. That does not mean the company is risk-free.</p>
            ) : (
              <p className="stock-insight-copy">Risk checks will appear when verified company data is available.</p>
            )}
            <button type="button" className="stock-insights-link" onClick={() => onOpenTab('fundamentals')}>
              Review financial details <span aria-hidden="true">→</span>
            </button>
          </article>
        </div>
      </section>

      <section className="stock-insights-section" aria-labelledby="insights-news-title">
        <div className="stock-insights-section-head">
          <span className="stock-insights-step">03</span>
          <div>
            <h3 id="insights-news-title">Recent company headlines</h3>
            <p>Headlines provide context; read the full article before drawing a conclusion.</p>
          </div>
        </div>
        {latestHeadlines.length ? (
          <div className="stock-insights-headlines">
            {latestHeadlines.map((article, i) => (
              <a className="stock-insight-headline" key={`${article.url}-${i}`} href={article.url} target="_blank" rel="noopener noreferrer">
                <span className="stock-insight-headline-title">{article.title}</span>
                <span className="stock-insight-headline-meta">
                  {article.source} · {new Date(article.publishedAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}
                </span>
              </a>
            ))}
          </div>
        ) : (
          <div className="stock-insights-empty">No recent headlines are available for this company.</div>
        )}
        <button type="button" className="stock-insights-link" onClick={() => onOpenTab('news')}>
          See all news <span aria-hidden="true">→</span>
        </button>
      </section>

      <section className="stock-insights-next" aria-label="Explore the detailed analysis">
        <div>
          <strong>Want the detail behind these points?</strong>
          <span>Financial ratios, chart indicators, earnings calls and the rule-based analyst are still here.</span>
        </div>
        <div className="stock-insights-next-actions">
          <button type="button" onClick={() => onOpenTab('fundamentals')}>Financial details</button>
          <button type="button" onClick={() => onOpenTab('concalls')}>Earnings calls</button>
          <button type="button" onClick={() => onOpenTab('ai')}>Analyst detail</button>
        </div>
      </section>

      <p className="stock-insights-disclaimer">
        Model-generated summaries are based on available data, may be incomplete or wrong, and are not investment advice.
      </p>
    </div>
  );
}
