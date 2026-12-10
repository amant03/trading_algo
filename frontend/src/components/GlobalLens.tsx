import { useEffect, useState } from 'react';
import {
  headlineDate,
  loadGlobalContext,
  meterTone,
  type GlobalContext,
} from '../lib/globalContext';
import './GlobalLens.css';

function Horizon({ label, note, text }: { label: string; note: string; text: string }) {
  return (
    <article className="global-horizon-card">
      <span className="global-horizon-k">{label}</span>
      <p>{text}</p>
      <small>{note}</small>
    </article>
  );
}

export default function GlobalLens({
  compact = false,
  shortTerm,
  longTerm,
}: {
  compact?: boolean;
  shortTerm?: string;
  longTerm?: string;
}) {
  const [data, setData] = useState<GlobalContext | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let live = true;
    loadGlobalContext().then((context) => {
      if (!live) return;
      setData(context);
      setLoading(false);
    });
    return () => {
      live = false;
    };
  }, []);

  if (loading) {
    return (
      <section className={`global-lens${compact ? ' is-compact' : ' panel'}`}>
        <div className="global-loading">Reading global markets…</div>
      </section>
    );
  }
  if (!data) return null;

  const tone = meterTone(data.uncertainty.score);
  const headlines = compact ? data.headlines.slice(0, 3) : data.headlines;

  return (
    <section className={`global-lens${compact ? ' is-compact' : ' panel'}`} aria-label="Global lens">
      <header className="global-head">
        <div>
          <span className="global-kicker">Global lens</span>
          <h2>Short term, long term, and what the world is pricing</h2>
          <p>
            Market-based uncertainty, official India forecasts and public global-bank headlines. Updated{' '}
            {new Date(data.generatedAt).toLocaleString('en-IN')} IST.
          </p>
        </div>
        <span className={`global-score ${tone}`}>{data.uncertainty.score}/100</span>
      </header>

      <div className="global-top">
        <article className={`global-meter ${tone}`}>
          <div className="global-meter-head">
            <div>
              <span>Global uncertainty meter</span>
              <b>{data.uncertainty.label}</b>
            </div>
            <small>as of {headlineDate(data.uncertainty.asOf)}</small>
          </div>
          <div className="global-gauge" aria-hidden="true">
            <span className="global-gauge-marker" style={{ left: `${data.uncertainty.score}%` }} />
          </div>
          <div className="global-gauge-scale">
            <span>Calm</span>
            <span>Normal</span>
            <span>Elevated</span>
            <span>High</span>
            <span>Extreme</span>
          </div>
          <div className="global-components">
            {data.uncertainty.components.map((component) => (
              <div key={component.key} className="global-component">
                <span>{component.label}</span>
                <b>
                  {component.value.toLocaleString('en-IN', { maximumFractionDigits: 1 })}
                  {component.unit === '% vol' ? '%' : ''}
                </b>
                <small>{component.percentile}th pct</small>
              </div>
            ))}
          </div>
          <p className="global-note">{data.uncertainty.note}</p>
        </article>

        <div className="global-horizons">
          <Horizon
            label="Short term · days to weeks"
            note="Technicals, flows, rates and the current uncertainty reading."
            text={shortTerm ?? data.market.short}
          />
          <Horizon
            label="Long term · 3 to 5 years"
            note="Earnings, valuation, structural growth and official forecasts."
            text={longTerm ?? data.market.long}
          />
        </div>
      </div>

      {!compact && data.forecasts.length > 0 ? (
        <div className="global-forecasts">
          {data.forecasts.map((forecast) => (
            <a
              key={`${forecast.institution}-${forecast.year}`}
              className="global-forecast"
              href={forecast.url}
              target="_blank"
              rel="noopener noreferrer"
            >
              <span>{forecast.institution}</span>
              <strong>{forecast.value}%</strong>
              <small>
                {forecast.metric} · {forecast.year}
              </small>
            </a>
          ))}
        </div>
      ) : null}

      {headlines.length > 0 ? (
        <div className="global-news">
          <div className="global-news-head">
            <h3>What global banks and media are saying</h3>
            <span>Public publisher headlines</span>
          </div>
          <ul>
            {headlines.map((headline) => (
              <li key={headline.url}>
                <a href={headline.url} target="_blank" rel="noopener noreferrer">
                  <span className={`global-horizon-tag ${headline.horizon}`}>{headline.horizon}</span>
                  <b>{headline.title}</b>
                  <small>
                    {headline.source} · {headlineDate(headline.publishedAt)}
                  </small>
                  {headline.institutions.length ? (
                    <span className="global-institutions">
                      {headline.institutions.map((name) => (
                        <em key={name}>{name}</em>
                      ))}
                    </span>
                  ) : null}
                </a>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      <p className="global-foot">
        {data.note} The uncertainty score is market-based; it is not an official policy-uncertainty index.
      </p>
    </section>
  );
}
