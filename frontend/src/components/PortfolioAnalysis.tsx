import { Link } from 'react-router-dom';
import { cls } from '../format';
import type { PortfolioAction } from '../lib/portfolio';
import type {
  PortfolioAnalysis,
  PortfolioHoldingAnalysis,
  PortfolioSuggestion,
} from '../lib/portfolioAnalysis';

const SUGGESTION_LABEL: Record<PortfolioSuggestion['kind'], string> = {
  buy: 'Buy',
  hold: 'Hold',
  sell: 'Sell',
  rebalance: 'Rebalance',
  review: 'Review',
};

function actionTone(action: PortfolioAction): string {
  if (action === 'Buy') return 'up';
  if (action === 'Sell') return 'down';
  return 'amber';
}

function suggestionTone(kind: PortfolioSuggestion['kind']): string {
  if (kind === 'buy') return 'up';
  if (kind === 'sell') return 'down';
  if (kind === 'hold') return 'amber';
  return 'accent';
}

function scoreTone(score: number | null): string {
  if (score == null) return '';
  if (score >= 58) return 'up';
  if (score >= 45) return 'amber';
  return 'down';
}

/** High-level portfolio read and actionable suggestions. */
export function PortfolioAnalysisSummary({ analysis }: { analysis: PortfolioAnalysis }) {
  return (
    <section className="panel portfolio-analyzer" aria-labelledby="portfolio-analyzer-title">
      <div className="portfolio-section-head">
        <h2 id="portfolio-analyzer-title">Portfolio analyzer</h2>
        <p>Model-based read across the holdings · not investment advice</p>
      </div>
      <div className="portfolio-overview">
        {analysis.overview.map((paragraph, index) => (
          <p key={index}>{paragraph}</p>
        ))}
      </div>
      <div className="portfolio-suggestions">
        <div className="portfolio-subhead-row">
          <h3 className="portfolio-subhead">Suggestions</h3>
          <span className="portfolio-subhead-count">
            {analysis.suggestions.length} {analysis.suggestions.length === 1 ? 'action' : 'actions'}
          </span>
        </div>
        {analysis.suggestions.length ? (
          <ul className="portfolio-suggestion-list">
            {analysis.suggestions.map((suggestion) => (
              <li key={suggestion.id} className="portfolio-suggestion">
                <span
                  className={cls('portfolio-suggestion-kind', suggestionTone(suggestion.kind))}
                >
                  {SUGGESTION_LABEL[suggestion.kind]}
                </span>
                <div className="portfolio-suggestion-body">
                  <b>{suggestion.title}</b>
                  <span>{suggestion.detail}</span>
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <p className="portfolio-analysis-missing">
            Add holdings to generate suggestions. Every buy, hold, sell and rebalance call appears here.
          </p>
        )}
      </div>
    </section>
  );
}

function HoldingAnalysisItem({ item }: { item: PortfolioHoldingAnalysis }) {
  const alternative = item.alternative;
  return (
    <article className="portfolio-analysis-item">
      <header className="portfolio-analysis-head">
        <div className="portfolio-analysis-id">
          <Link className="portfolio-symbol" to={`/stock/${item.symbol}`}>
            {item.symbol}
          </Link>
          <span className="portfolio-analysis-name">{item.name}</span>
          <span className="portfolio-analysis-sector">
            {item.sector} · {item.weightPct.toFixed(1)}% of value
          </span>
        </div>
        <div className="portfolio-analysis-verdict">
          <span className={cls('portfolio-action', actionTone(item.action))}>{item.action}</span>
          <span className={cls('portfolio-analysis-score', scoreTone(item.overall))}>
            {item.overall != null ? `${item.overall}/100` : '—'}
          </span>
          <span className="portfolio-analysis-label">{item.overallLabel}</span>
        </div>
      </header>

      <dl className="portfolio-analysis-components">
        {item.components.map((component) => (
          <div key={component.key} className="portfolio-analysis-component">
            <dt>
              {component.label} <small>{component.weight}%</small>
            </dt>
            <dd className={scoreTone(component.score)}>
              {component.score != null ? component.score : '—'}
            </dd>
            <small className="portfolio-analysis-component-note">{component.note}</small>
          </div>
        ))}
      </dl>

      <p className="portfolio-analysis-summary">{item.summary}</p>

      {item.longTermTrend && (
        <div className="portfolio-analysis-trend">
          <div className="portfolio-trend-head">
            <h4>Long-term trend</h4>
            <span className={cls('portfolio-trend-score', scoreTone(item.longTermTrend.score))}>
              {item.longTermTrend.score}/100
            </span>
            <span className="portfolio-trend-label">{item.longTermTrend.label}</span>
          </div>
          <p className="portfolio-trend-meta">
            {[
              item.longTermTrend.ratings
                ? `Quality ${item.longTermTrend.ratings.quality} · Growth ${item.longTermTrend.ratings.growth} · Valuation ${item.longTermTrend.ratings.valuation}`
                : '',
              item.longTermTrend.earningsPotential != null
                ? `Earnings potential ${item.longTermTrend.earningsPotential}/100${item.longTermTrend.earningsRead ? ` · ${item.longTermTrend.earningsRead}` : ''}`
                : '',
              item.longTermTrend.sectorCycleScore != null
                ? `Sector cycle ${item.longTermTrend.sectorCycleScore}/100`
                : '',
              item.longTermTrend.managementScore != null
                ? `Management ${item.longTermTrend.managementScore}/100${item.longTermTrend.managementGrade ? ` (${item.longTermTrend.managementGrade})` : ''}`
                : '',
            ]
              .filter(Boolean)
              .join(' · ')}
          </p>
          {item.longTermTrend.reasons.length > 0 && (
            <ul className="portfolio-trend-list">
              {item.longTermTrend.reasons.map((reason) => (
                <li key={reason}>{reason}</li>
              ))}
            </ul>
          )}
          {item.longTermTrend.risks.length > 0 && (
            <ul className="portfolio-trend-list portfolio-trend-risks">
              {item.longTermTrend.risks.map((risk) => (
                <li key={risk}>{risk}</li>
              ))}
            </ul>
          )}
        </div>
      )}

      {(item.strengths.length > 0 || item.watchouts.length > 0) && (
        <div className="portfolio-analysis-notes">
          {item.strengths.length > 0 && (
            <div>
              <h4>Strengths</h4>
              <ul className="portfolio-point-list">
                {item.strengths.map((point) => (
                  <li key={point}>{point}</li>
                ))}
              </ul>
            </div>
          )}
          {item.watchouts.length > 0 && (
            <div>
              <h4>Watch-outs</h4>
              <ul className="portfolio-point-list">
                {item.watchouts.map((point) => (
                  <li key={point}>{point}</li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}

      <div className="portfolio-analysis-action">
        <h4>What to do</h4>
        <p>{item.actionDetail}</p>
      </div>

      <div className="portfolio-analysis-alt">
        <h4>Better alternative</h4>
        {alternative ? (
          <div className="portfolio-alt">
            <div className="portfolio-alt-main">
              <Link className="portfolio-symbol" to={`/stock/${alternative.symbol}`}>
                {alternative.symbol}
              </Link>
              <span className="portfolio-alt-name">{alternative.name}</span>
              <span className="portfolio-alt-sector">
                {alternative.sector} · {alternative.better ? 'higher overall score' : 'closest covered peer'}
              </span>
            </div>
            <div className="portfolio-alt-score">
              <span className={cls('portfolio-alt-num', scoreTone(alternative.overall))}>
                {alternative.overall}/100
              </span>
              <span className="portfolio-alt-label">
                {alternative.label} · {alternative.action}
              </span>
            </div>
            <p className="portfolio-alt-reason">{alternative.reason}</p>
          </div>
        ) : (
          <p className="portfolio-analysis-alt-note">
            {item.alternativeNote ||
              'No covered alternative is available yet. Check back after the next published data refresh.'}
          </p>
        )}
      </div>
    </article>
  );
}

/** Detailed stock-by-stock explanation and alternatives. */
export function PortfolioAnalysisDetails({ analysis }: { analysis: PortfolioAnalysis }) {
  const holdings = [...analysis.holdings].sort(
    (a, b) => b.weightPct - a.weightPct || a.symbol.localeCompare(b.symbol),
  );
  return (
    <section className="panel portfolio-stock-analysis" aria-labelledby="portfolio-stock-analysis-title">
      <div className="portfolio-section-head">
        <h2 id="portfolio-stock-analysis-title">Stock-by-stock analysis</h2>
        <p>Model explanation, what to do and a better alternative for every holding</p>
      </div>
      <div className="portfolio-analysis-list">
        {holdings.map((item) => (
          <HoldingAnalysisItem key={item.symbol} item={item} />
        ))}
      </div>
      <p className="portfolio-footnote">
        Model check and suggestions use the published technical, fundamental, credit, news, guidance and
        sector inputs. Educational analysis only, not investment advice.
      </p>
    </section>
  );
}
