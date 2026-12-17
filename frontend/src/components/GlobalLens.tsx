import { useEffect, useState } from 'react';
import Modal from './Modal';
import {
  headlineDate,
  loadGlobalContext,
  meterTone,
  type GlobalContext,
  type GlobalHeadline,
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

function horizonLabel(horizon: GlobalHeadline['horizon']): string {
  if (horizon === 'short') return 'Short term';
  if (horizon === 'long') return 'Long term';
  return 'Both horizons';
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
  const [open, setOpen] = useState(false);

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
  const toneClass = `gl-tone-${tone}`;
  const headlines = compact ? data.headlines.slice(0, 3) : data.headlines;
  const short = shortTerm ?? data.market.short;
  const long = longTerm ?? data.market.long;

  // The stock page keeps its compact inline read.
  if (compact) {
    return (
      <section className="global-lens is-compact" aria-label="Global lens">
        <header className="global-head">
          <div>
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
              text={short}
            />
            <Horizon
              label="Long term · 3 to 5 years"
              note="Earnings, valuation, structural growth and official forecasts."
              text={long}
            />
          </div>
        </div>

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

  const clampedScore = Math.min(100, Math.max(0, data.uncertainty.score));

  return (
    <>
      <section className={`panel gl-summary ${toneClass}`} aria-label="Global backdrop">
        <div className="gl-summary-head">
          <div>
            <span className="gl-k">Global uncertainty</span>
            <div className="gl-score-line">
              <b>{data.uncertainty.label}</b>
              <span className="mono">{data.uncertainty.score}/100</span>
              <small>as of {headlineDate(data.uncertainty.asOf)}</small>
            </div>
          </div>
          <div className="gl-action">
            <button type="button" className="btn slim" onClick={() => setOpen(true)} aria-haspopup="dialog">
              Read more
            </button>
            <small>
              {data.forecasts.length} forecast{data.forecasts.length === 1 ? '' : 's'} · {data.headlines.length}{' '}
              headline{data.headlines.length === 1 ? '' : 's'}
            </small>
          </div>
        </div>

        <div className="gl-meter" aria-hidden="true">
          <span className="gl-meter-fill" style={{ width: `${clampedScore}%` }} />
          <i style={{ left: `${clampedScore}%` }} />
        </div>
        <div className="gl-scale" aria-hidden="true">
          <span>Calm</span>
          <span>Elevated</span>
          <span>Extreme</span>
        </div>

        <div className="gl-horizons-summary">
          <div>
            <span className="gl-k">Short term · days to weeks</span>
            <p>{short}</p>
          </div>
          <div>
            <span className="gl-k">Long term · 3 to 5 years</span>
            <p>{long}</p>
          </div>
        </div>
      </section>

      <Modal open={open} onClose={() => setOpen(false)} title="Global backdrop" className={`gl-modal ${toneClass}`}>
        <section className="gl-modal-block">
          <div className="gl-modal-meter-head">
            <div>
              <span className="gl-k">Global uncertainty meter</span>
              <b>{data.uncertainty.label}</b>
            </div>
            <span className="gl-modal-score mono">{data.uncertainty.score}/100</span>
          </div>
          <div className="gl-meter" aria-hidden="true">
            <span className="gl-meter-fill" style={{ width: `${clampedScore}%` }} />
            <i style={{ left: `${clampedScore}%` }} />
          </div>
          <div className="gl-scale gl-scale-wide" aria-hidden="true">
            <span>Calm</span>
            <span>Normal</span>
            <span>Elevated</span>
            <span>High</span>
            <span>Extreme</span>
          </div>
          <p className="gl-note">{data.uncertainty.note}</p>
          <div className="gl-components">
            {data.uncertainty.components.map((component) => (
              <div key={component.key} className="gl-component">
                <span>{component.label}</span>
                <b>
                  {component.value.toLocaleString('en-IN', { maximumFractionDigits: 1 })}
                  {component.unit === '% vol' ? '%' : ''}
                </b>
                <small>
                  {component.percentile}th percentile · {component.source}
                </small>
              </div>
            ))}
          </div>
        </section>

        <section className="gl-modal-block">
          <h3>Short term and long term</h3>
          <div className="gl-horizons-modal">
            <div className="gl-horizon">
              <span className="gl-k">Short term · days to weeks</span>
              <p>{short}</p>
              <small>Technicals, flows, rates and the current uncertainty reading.</small>
            </div>
            <div className="gl-horizon">
              <span className="gl-k">Long term · 3 to 5 years</span>
              <p>{long}</p>
              <small>Earnings, valuation, structural growth and official forecasts.</small>
            </div>
          </div>
        </section>

        {data.forecasts.length > 0 ? (
          <section className="gl-modal-block">
            <h3>Official India forecasts</h3>
            <div className="gl-forecasts">
              {data.forecasts.map((forecast) => (
                <a
                  key={`${forecast.institution}-${forecast.year}`}
                  className="gl-forecast"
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
          </section>
        ) : null}

        {data.headlines.length > 0 ? (
          <section className="gl-modal-block">
            <div className="gl-news-head">
              <h3>What global banks and media are saying</h3>
              <span>Public publisher headlines</span>
            </div>
            <ul className="gl-news-list">
              {data.headlines.map((headline) => (
                <li key={headline.url}>
                  <a href={headline.url} target="_blank" rel="noopener noreferrer">
                    <span className="gl-news-line">
                      <span className="gl-news-tag">{horizonLabel(headline.horizon)}</span>
                      <b>{headline.title}</b>
                    </span>
                    <small>
                      {headline.source} · {headlineDate(headline.publishedAt)}
                    </small>
                    {headline.institutions.length ? (
                      <span className="gl-news-inst">{headline.institutions.join(' · ')}</span>
                    ) : null}
                  </a>
                </li>
              ))}
            </ul>
          </section>
        ) : null}

        <p className="gl-foot">{data.note}</p>
      </Modal>
    </>
  );
}
