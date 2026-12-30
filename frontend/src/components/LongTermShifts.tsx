import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { loadLongTermShifts, type ImpactLabel, type LongTermShiftsArtifact } from '../lib/longTermShifts';

function fmtDate(value: string | null | undefined): string {
  if (!value) return '';
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return '';
  return date.toLocaleDateString('en-IN', { day: '2-digit', month: 'short' });
}

function pct(value: number | null): string {
  if (value == null || !Number.isFinite(value)) return '—';
  return `${value >= 0 ? '+' : '−'}${Math.abs(value).toFixed(1)}%`;
}

function impactClass(impact: ImpactLabel): string {
  return impact === 'positive' ? 'up' : impact === 'negative' ? 'down' : 'muted';
}

function cycleTone(cycle: string): string {
  if (cycle === 'leading') return 'up';
  if (cycle === 'improving') return 'amber';
  if (cycle === 'weakening') return 'amber';
  return 'down';
}

export default function LongTermShifts() {
  const [data, setData] = useState<LongTermShiftsArtifact | null>(null);
  const [loading, setLoading] = useState(true);
  const [selectedSlug, setSelectedSlug] = useState('');

  useEffect(() => {
    let live = true;
    setLoading(true);
    loadLongTermShifts()
      .then((result) => {
        if (!live) return;
        setData(result);
        setSelectedSlug(result?.sectors[0]?.slug ?? '');
      })
      .catch(() => {
        if (live) setData(null);
      })
      .finally(() => {
        if (live) setLoading(false);
      });
    return () => {
      live = false;
    };
  }, []);

  const selected = useMemo(() => {
    if (!data?.sectors.length) return null;
    return data.sectors.find((sector) => sector.slug === selectedSlug) ?? data.sectors[0];
  }, [data, selectedSlug]);

  if (loading) {
    return (
      <section className="panel lts-panel">
        <div className="empty">Loading long-term shifts…</div>
      </section>
    );
  }
  if (!data) {
    return (
      <section className="panel lts-panel">
        <div className="empty">
          The long-term shifts feed is built nightly from global and Indian news, sector cycles and the analyst model.
        </div>
      </section>
    );
  }

  return (
    <div className="lts-page">
      <section className="panel lts-overview" aria-label="Long term shifts overview">
        <div className="panel-title">
          <div>
            <h3>Long term shifts</h3>
            <span className="hint">
              Global news + Indian news · sector cycles · individual stocks · management issues lower the score
            </span>
          </div>
          <span className="hint">
            updated {new Date(data.generatedAt).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })}
            {' · '}
            {data.headlineCounts.global} global / {data.headlineCounts.india.toLocaleString('en-IN')} India headlines
          </span>
        </div>
        <div className="lts-market-grid">
          <div>
            <span className="lts-k">Global uncertainty</span>
            <b>{data.market.uncertaintyScore != null ? `${data.market.uncertaintyScore}/100` : '—'}</b>
            <small>{data.market.uncertaintyLabel ?? '—'}</small>
          </div>
          <div className="lts-market-read">
            <span className="lts-k">Long-term market read</span>
            <p>{data.market.long ?? data.market.short ?? 'Global read is not on file.'}</p>
          </div>
          <div className="lts-forecasts">
            <span className="lts-k">India forecasts</span>
            {data.market.forecasts.slice(0, 2).map((forecast) => (
              <div key={`${forecast.institution}-${forecast.metric}`} className="lts-forecast-row">
                <b>{forecast.institution}</b>
                <span>
                  {forecast.metric}: {forecast.value != null ? `${forecast.value}%` : '—'}
                  {forecast.year ? ` (${forecast.year})` : ''}
                </span>
              </div>
            ))}
          </div>
        </div>
        <p className="lts-method">{data.method}</p>
      </section>

      <section className="panel lts-themes" aria-label="News shifts by theme">
        <div className="panel-title">
          <h3>Global and Indian news shifts</h3>
          <span className="hint">Headline tone mapped to the sectors each theme affects</span>
        </div>
        <div className="lts-theme-list">
          {data.themes.map((theme) => (
            <article key={theme.id} className="lts-theme-row">
              <div className="lts-theme-head">
                <b>{theme.name}</b>
                <span className={`lts-impact ${impactClass(theme.impact)}`}>{theme.impact}</span>
                <span className="mono lts-theme-score">{theme.score}</span>
                <small>
                  {theme.headlineCount} headlines · {theme.positiveCount} positive / {theme.negativeCount} negative
                </small>
              </div>
              <p className="lts-theme-desc">{theme.description}</p>
              <div className="lts-theme-news">
                {theme.globalHeadlines.map((headline) => (
                  <a key={headline.url} href={headline.url} target="_blank" rel="noopener noreferrer">
                    <span className="lts-scope">Global</span>
                    <span className={`lts-news-impact ${impactClass(headline.impact)}`}>{headline.impact}</span>
                    <span className="lts-news-title">{headline.title}</span>
                    <small>{headline.source}{headline.publishedAt ? ` · ${fmtDate(headline.publishedAt)}` : ''}</small>
                  </a>
                ))}
                {theme.indiaHeadlines.map((headline) => (
                  <a key={headline.url} href={headline.url} target="_blank" rel="noopener noreferrer">
                    <span className="lts-scope">India</span>
                    <span className={`lts-news-impact ${impactClass(headline.impact)}`}>{headline.impact}</span>
                    <span className="lts-news-title">{headline.title}</span>
                    <small>{headline.source}{headline.publishedAt ? ` · ${fmtDate(headline.publishedAt)}` : ''}</small>
                  </a>
                ))}
                {!theme.globalHeadlines.length && !theme.indiaHeadlines.length && (
                  <span className="lts-no-news">No matching headlines in the current window.</span>
                )}
              </div>
            </article>
          ))}
        </div>
      </section>

      <section className="panel lts-sectors" aria-label="Sector cycles and stocks">
        <div className="panel-title">
          <h3>Sector cycles and stocks</h3>
          <span className="hint">Ranked by earnings potential, sector cycle and news tailwinds; management issues subtract points</span>
        </div>
        <div className="lts-split">
          <div className="lts-sector-list" role="listbox" aria-label="Sectors">
            {data.sectors.map((sector, index) => (
              <button
                key={sector.slug}
                type="button"
                role="option"
                aria-selected={selected?.slug === sector.slug}
                className={`lts-sector-row${selected?.slug === sector.slug ? ' on' : ''}`}
                onClick={() => setSelectedSlug(sector.slug)}
              >
                <span className="lts-rank mono">{index + 1}</span>
                <span className="lts-sector-name">
                  <b>{sector.name}</b>
                  <small>
                    {sector.cycleLabel} · RS {sector.rsScore} · 1Y {pct(sector.yearReturn)}
                  </small>
                </span>
                <span className={`lts-impact ${cycleTone(sector.cycle)}`}>{sector.cycleLabel}</span>
                <span className="lts-sector-stats">
                  <b className="mono">{sector.score}</b>
                  <small>earn {sector.earningsPotential} · news {sector.newsImpactScore}</small>
                </span>
              </button>
            ))}
          </div>

          <div className="lts-sector-detail">
            {selected ? (
              <>
                <div className="lts-detail-head">
                  <div>
                    <h4>{selected.name}</h4>
                    <p>{selected.cycleRead} · 3M {pct(selected.threeMonthReturn)} · breadth {selected.breadth != null ? `${Math.round(selected.breadth)}%` : '—'}</p>
                  </div>
                  <div className="lts-detail-score">
                    <span>Shift score</span>
                    <b className="mono">{selected.score}</b>
                  </div>
                </div>
                <div className="lts-detail-metrics">
                  <div><span>Earnings potential</span><b>{selected.earningsPotential}/100</b></div>
                  <div><span>Sector cycle</span><b>{selected.cycleScore}/100</b></div>
                  <div><span>News impact</span><b>{selected.newsImpactScore}/100</b></div>
                  <div><span>Rotation score</span><b>{selected.rotationScore}/100</b></div>
                </div>
                {selected.themes.length > 0 ? (
                  <div className="lts-sector-themes">
                    {selected.themes.map((theme) => (
                      <div key={theme.id} className={`lts-sector-theme ${impactClass(theme.impact)}`}>
                        <b>{theme.name}</b>
                        <span>{theme.impact}</span>
                        <small>{theme.reason}</small>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="lts-note">No global/India news theme currently maps strongly to this sector.</p>
                )}

                {selected.stocks.length ? (
                  <div className="lts-table-wrap">
                    <table className="lts-stock-table">
                      <thead>
                        <tr>
                          <th>Stock</th>
                          <th className="num">Long-term score</th>
                          <th className="num">Earnings potential</th>
                          <th>Ratings (Q/G/V)</th>
                          <th>Management</th>
                          <th>Why / risks</th>
                        </tr>
                      </thead>
                      <tbody>
                        {selected.stocks.map((stock) => (
                          <tr key={stock.symbol}>
                            <td>
                              <Link
                                to={`/stock/${encodeURIComponent(stock.symbol)}`}
                                className="lts-stock-link"
                                target="_blank"
                                rel="noopener noreferrer"
                              >
                                {stock.symbol}
                              </Link>
                              <small>{stock.name}</small>
                            </td>
                            <td className="num">
                              <b className="mono lts-big-score">{stock.longTermShiftScore}</b>
                            </td>
                            <td className="num">
                              <b className="mono">{stock.earningPotential}</b>
                              <small>{stock.earningsRead}</small>
                            </td>
                            <td className="mono lts-ratings">
                              {stock.ratings.quality}/{stock.ratings.growth}/{stock.ratings.valuation}
                            </td>
                            <td>
                              {stock.managementScore != null ? (
                                <>
                                  <b>{stock.managementGrade ?? ''} {stock.managementScore}/100</b>
                                  {stock.managementPenalty > 0 ? (
                                    <small className="down">−{stock.managementPenalty} points</small>
                                  ) : (
                                    <small>no penalty</small>
                                  )}
                                  {stock.managementIssues.slice(0, 2).map((issue) => (
                                    <small key={issue} className="lts-issue">· {issue}</small>
                                  ))}
                                </>
                              ) : (
                                <small>not on file</small>
                              )}
                            </td>
                            <td className="lts-why">
                              {stock.reasons.slice(0, 3).map((reason) => (
                                <small key={reason}>{reason}</small>
                              ))}
                              {stock.risks.slice(0, 2).map((risk) => (
                                <small key={risk} className="down">Risk: {risk}</small>
                              ))}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <p className="lts-note">No analyst-covered stocks in this sector yet.</p>
                )}
              </>
            ) : (
              <p className="lts-note">Select a sector to inspect its cycle and stocks.</p>
            )}
          </div>
        </div>
      </section>
    </div>
  );
}
