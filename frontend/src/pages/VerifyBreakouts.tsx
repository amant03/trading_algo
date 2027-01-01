import { Fragment, useEffect, useMemo, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import {
  loadCorrectionBreakoutHistory,
  type BreakoutPrediction,
  type CorrectionBreakoutHistory,
  type PredictionOutcomeStatus,
} from '../lib/correctionBreakoutHistory';
import type { CorrectionStage } from '../lib/correctionBreakout';
import { fmtMarketCap } from '../format';
import { formatIstDateTime } from '../lib/agentLeagueDay';

const STAGE_LABEL: Record<CorrectionStage, string> = {
  breakout: 'Breakout confirmed',
  near_breakout: 'Near breakout',
  basing: 'Base building',
};

const STATUS_LABEL: Record<PredictionOutcomeStatus, string> = {
  breakout: 'Breakout confirmed',
  no_breakout: 'No breakout',
  failed: 'Failed (broke base)',
  pending: 'Pending',
};

type StatusFilter = 'all' | PredictionOutcomeStatus;
type SortKey = 'newest' | 'oldest' | 'confidence' | 'return';

function dayLabel(value: string | null | undefined): string {
  if (!value) return '—';
  const date = new Date(`${value.slice(0, 10)}T00:00:00Z`);
  if (!Number.isFinite(date.getTime())) return value;
  return date.toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  });
}

function num(value: number | null | undefined, digits = 2): string {
  if (value == null || !Number.isFinite(value)) return '—';
  return value.toLocaleString('en-IN', { maximumFractionDigits: digits });
}

function pct(value: number | null | undefined, digits = 1): string {
  if (value == null || !Number.isFinite(value)) return '—';
  return `${value > 0 ? '+' : ''}${value.toFixed(digits)}%`;
}

function pctTone(value: number | null | undefined): string {
  if (value == null || !Number.isFinite(value)) return '';
  if (value > 0.05) return 'up';
  if (value < -0.05) return 'down';
  return '';
}

function scoreTone(score: number | null | undefined): 'up' | 'down' | 'amber' {
  if (score == null || !Number.isFinite(score)) return 'amber';
  if (score >= 58) return 'up';
  if (score >= 45) return 'amber';
  return 'down';
}

function KV({ label, value }: { label: string; value: ReactNode }) {
  return (
    <>
      <dt>{label}</dt>
      <dd>{value}</dd>
    </>
  );
}

function PredictionDetail({ row }: { row: BreakoutPrediction }) {
  const o = row.outcome;
  return (
    <div className="vb-detail">
      <div className="vb-detail-grid">
        <section>
          <h4>Prediction values</h4>
          <dl className="vb-kv">
            <KV label="Confidence" value={`${row.confidence}/100`} />
            <KV label="Stage" value={STAGE_LABEL[row.stage]} />
            <KV label="Price at prediction" value={num(row.price)} />
            <KV label="Breakout level" value={num(row.breakoutLevel)} />
            <KV label="Distance to level" value={`${row.breakoutDistancePct.toFixed(1)}%`} />
            <KV label="Peak / drawdown" value={`${num(row.peak)} on ${dayLabel(row.peakDate)} · -${row.drawdownPct.toFixed(1)}%`} />
            <KV label="Time correction" value={`${row.correctionWeeks.toFixed(0)}w since peak · ${row.baseWeeks.toFixed(0)}w base`} />
            <KV
              label="Base range"
              value={`${row.baseRangePct.toFixed(1)}%${row.baseLow != null && row.baseHigh != null ? ` (${num(row.baseLow)} to ${num(row.baseHigh)})` : ''}`}
            />
            <KV label="Off correction low" value={`+${row.offLowPct.toFixed(1)}%`} />
            <KV
              label="Volume"
              value={`${row.volumeRatio.toFixed(2)}x 5d/20d${row.lastVolRatio != null ? ` · last bar ${row.lastVolRatio.toFixed(2)}x` : ''}`}
            />
            <KV label="RSI 14" value={`${row.rsi14.toFixed(1)} (${row.rsiChange5d >= 0 ? '+' : ''}${row.rsiChange5d.toFixed(1)} over 5d)`} />
            <KV label="MACD histogram" value={row.macdHist.toFixed(3)} />
            <KV label="Moving averages" value={`SMA20 ${row.aboveSma20 ? 'above' : 'below'} · SMA50 ${row.aboveSma50 ? 'above' : 'below'} · SMA200 ${row.aboveSma200 ? 'above' : 'below'}`} />
            <KV label="ATR" value={`${row.atrPct.toFixed(1)}% of price`} />
            <KV label="Market cap" value={row.marketCap != null ? fmtMarketCap(row.marketCap) : '—'} />
            <KV label="Overall score" value={row.overallScore != null ? `${Math.round(row.overallScore)}${row.overallLabel ? ` (${row.overallLabel})` : ''}` : '—'} />
            <KV label="Short / long term" value={`${row.shortTermScore != null ? Math.round(row.shortTermScore) : '—'} / ${row.longTermScore != null ? Math.round(row.longTermScore) : '—'}`} />
            <KV label="Technical rating" value={row.technicalRating ?? '—'} />
            <KV label="Analyst rating" value={row.analystRating ?? '—'} />
          </dl>
        </section>
        <section>
          <h4>What happened next</h4>
          <dl className="vb-kv">
            <KV label="Outcome" value={STATUS_LABEL[o.status]} />
            <KV label="Sessions tracked" value={`${o.sessionsTracked} of ${o.horizonSessions}`} />
            <KV label="Entry price" value={num(o.entryPrice)} />
            <KV label="Latest close" value={`${num(o.lastClose)}${o.lastDate ? ` on ${dayLabel(o.lastDate)}` : ''}`} />
            <KV label="Return since prediction" value={<span className={pctTone(o.returnPct)}>{pct(o.returnPct)}</span>} />
            <KV label="Max high / drawdown" value={`${pct(o.maxHighPct)} / ${pct(o.maxDrawdownPct)}`} />
            <KV label="Breakout date" value={o.breakoutDate ? dayLabel(o.breakoutDate) : '—'} />
            <KV label="Breakout close" value={o.breakoutClose != null ? num(o.breakoutClose) : '—'} />
            <KV label="Breakout volume" value={o.breakoutVolumeRatio != null ? `${o.breakoutVolumeRatio.toFixed(2)}x` : '—'} />
            <KV label="Breakout gap" value={o.breakoutGapPct != null ? pct(o.breakoutGapPct) : '—'} />
            <KV label="Days to breakout" value={o.daysToBreakout != null ? String(o.daysToBreakout) : '—'} />
            <KV label="Close above level, no volume" value={o.levelBrokenDate ? `${dayLabel(o.levelBrokenDate)} (${o.levelBrokenVolumeRatio != null ? `${o.levelBrokenVolumeRatio.toFixed(2)}x` : 'volume n/a'})` : '—'} />
            <KV label="Held above level at check" value={o.heldAboveLevel == null ? '—' : o.heldAboveLevel ? 'Yes' : 'No'} />
            <KV label="Peak / average volume" value={`${o.maxVolumeRatio != null ? `${o.maxVolumeRatio.toFixed(2)}x` : '—'} / ${o.avgVolumeRatio != null ? `${o.avgVolumeRatio.toFixed(2)}x` : '—'}`} />
            <KV label="RSI (prediction to resolution)" value={o.rsiAtResolution != null ? `${o.rsiAtPrediction.toFixed(1)} to ${o.rsiAtResolution.toFixed(1)}` : o.rsiAtPrediction.toFixed(1)} />
            <KV label="MACD histogram (prediction to resolution)" value={o.macdAtResolution != null ? `${o.macdAtPrediction.toFixed(3)} to ${o.macdAtResolution.toFixed(3)}` : o.macdAtPrediction.toFixed(3)} />
            <KV label="Nifty 50 over same window" value={o.marketReturnPct != null ? pct(o.marketReturnPct) : '—'} />
          </dl>
        </section>
      </div>

      <section>
        <h4>Why</h4>
        <p className="vb-verdict-line">{o.verdict}</p>
        <ul className="vb-why">
          {o.why.map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ul>
        {o.news.length > 0 && (
          <div className="vb-news">
            <h4>Headlines in the window</h4>
            <ul>
              {o.news.map((item) => (
                <li key={item.url}>
                  <a href={item.url} target="_blank" rel="noopener noreferrer">
                    {item.title}
                  </a>
                  <small>
                    {item.source || 'News'}
                    {item.publishedAt ? ` · ${dayLabel(item.publishedAt.slice(0, 10))}` : ''}
                  </small>
                </li>
              ))}
            </ul>
          </div>
        )}
      </section>

      <div className="vb-detail-grid">
        <section>
          <h4>Reasons recorded at prediction</h4>
          <ul className="vb-why">
            {row.reasons.map((reason) => (
              <li key={reason}>{reason}</li>
            ))}
          </ul>
          {row.risks.length > 0 && (
            <>
              <h4>Risks recorded at prediction</h4>
              <ul className="vb-why vb-risks">
                {row.risks.map((risk) => (
                  <li key={risk}>{risk}</li>
                ))}
              </ul>
            </>
          )}
        </section>
        <section>
          <h4>Score inputs at prediction</h4>
          <dl className="vb-kv">
            <KV label="Price score" value={String(row.scores.price)} />
            <KV label="Time score" value={String(row.scores.time)} />
            <KV label="Base score" value={String(row.scores.base)} />
            <KV label="Momentum score" value={String(row.scores.momentum)} />
            <KV label="Proximity score" value={String(row.scores.proximity)} />
            <KV label="First seen / last seen" value={`${dayLabel(row.firstSeenDate)} / ${dayLabel(row.lastSeenDate)} (${row.seenCount} day${row.seenCount === 1 ? '' : 's'} in feed)`} />
            <KV label="Prediction source" value={row.source === 'backfill' ? 'Replayed from daily bars (backfill)' : 'Nightly live run'} />
            <KV label="Exchange / cap" value={`${row.exchange} · ${row.cap}`} />
          </dl>
        </section>
      </div>
    </div>
  );
}

export default function VerifyBreakouts() {
  const [data, setData] = useState<CorrectionBreakoutHistory | null>(null);
  const [loading, setLoading] = useState(true);
  const [status, setStatus] = useState<StatusFilter>('all');
  const [stage, setStage] = useState<'all' | CorrectionStage>('all');
  const [sort, setSort] = useState<SortKey>('newest');
  const [q, setQ] = useState('');
  const [expanded, setExpanded] = useState<string | null>(null);
  const [visible, setVisible] = useState(50);

  useEffect(() => {
    let alive = true;
    setLoading(true);
    loadCorrectionBreakoutHistory()
      .then((result) => {
        if (alive) setData(result);
      })
      .catch(() => {
        if (alive) setData(null);
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, []);

  const rows = useMemo(() => {
    if (!data) return [];
    const needle = q.trim().toLowerCase();
    const list = data.predictions.filter((row) => {
      if (status !== 'all' && row.outcome.status !== status) return false;
      if (stage !== 'all' && row.stage !== stage) return false;
      if (
        needle &&
        !`${row.symbol} ${row.name} ${row.sector} ${row.outcome.verdict} ${row.outcome.why.join(' ')}`
          .toLowerCase()
          .includes(needle)
      ) {
        return false;
      }
      return true;
    });
    const byDate = (row: BreakoutPrediction) => `${row.predictedDate} ${row.predictedAt}`;
    list.sort((a, b) => {
      if (sort === 'confidence') return b.confidence - a.confidence || (byDate(a) < byDate(b) ? 1 : -1);
      if (sort === 'return') {
        const av = a.outcome.returnPct ?? -Infinity;
        const bv = b.outcome.returnPct ?? -Infinity;
        return bv - av || (byDate(a) < byDate(b) ? 1 : -1);
      }
      if (sort === 'oldest') return byDate(a) < byDate(b) ? -1 : 1;
      return byDate(a) < byDate(b) ? 1 : -1;
    });
    return list;
  }, [data, status, stage, sort, q]);

  if (loading) {
    return (
      <div className="cb-page">
        <section className="panel">
          <div className="empty">Loading stored breakout predictions…</div>
        </section>
      </div>
    );
  }
  if (!data) {
    return (
      <div className="cb-page">
        <section className="panel">
          <div className="panel-title">
            <h3>Verify breakouts</h3>
            <Link className="hint" to="/screener?view=breakout">
              Open Correction &amp; breakout
            </Link>
          </div>
          <div className="empty">
            No stored breakout predictions yet. The nightly Correction &amp; breakout run records each qualifying setup
            with its values and checks later daily bars to confirm whether it broke out.
          </div>
        </section>
      </div>
    );
  }

  const { stats } = data;
  const liveCount = data.predictions.filter((p) => p.source === 'live').length;
  const backfillCount = data.predictions.length - liveCount;
  const shown = rows.slice(0, visible);

  return (
    <div className="cb-page vb-page">
      <section className="panel cb-overview" aria-label="Breakout verification overview">
        <div className="panel-title">
          <div>
            <h1 style={{ margin: 0, fontSize: 26 }}>Verify breakouts</h1>
            <span className="hint">
              Stored predictions from the Correction &amp; breakout screen, re-checked against later daily bars
            </span>
          </div>
          <span className="hint">updated {formatIstDateTime(data.generatedAt)} IST</span>
        </div>
        <div className="cb-summary vb-summary">
          <div>
            <span className="cb-k">Stored predictions</span>
            <b>{stats.total.toLocaleString('en-IN')}</b>
            <small>
              {liveCount.toLocaleString('en-IN')} live · {backfillCount.toLocaleString('en-IN')} backfilled
            </small>
          </div>
          <div>
            <span className="cb-k">Checked</span>
            <b>{stats.resolved.toLocaleString('en-IN')}</b>
            <small>{stats.pending.toLocaleString('en-IN')} still pending</small>
          </div>
          <div>
            <span className="cb-k">Breakouts confirmed</span>
            <b className="up">{stats.breakouts.toLocaleString('en-IN')}</b>
            <small>
              {stats.hitRatePct != null
                ? `${stats.hitRatePct.toFixed(1)}% of resolved pre-breakout setups`
                : 'no resolved pre-breakout setups yet'}
            </small>
          </div>
          <div>
            <span className="cb-k">No breakout</span>
            <b>{stats.noBreakout.toLocaleString('en-IN')}</b>
            <small>horizon {data.horizonSessions} sessions without confirmation</small>
          </div>
          <div>
            <span className="cb-k">Failed setups</span>
            <b className="down">{stats.failed.toLocaleString('en-IN')}</b>
            <small>closed below the stored base low</small>
          </div>
          <div>
            <span className="cb-k">Median return</span>
            <b className={pctTone(stats.medianReturnPct)}>{pct(stats.medianReturnPct)}</b>
            <small>avg {pct(stats.avgReturnPct)} across checked predictions</small>
          </div>
        </div>
        <p className="cb-method">{data.method}</p>
      </section>

      <section className="panel cb-table-panel" aria-label="Stored breakout predictions">
        <div className="cb-controls">
          <select
            className="input"
            value={status}
            onChange={(event) => setStatus(event.target.value as StatusFilter)}
            aria-label="Filter by outcome"
          >
            <option value="all">All outcomes</option>
            <option value="breakout">Breakout confirmed</option>
            <option value="no_breakout">No breakout</option>
            <option value="failed">Failed (broke base)</option>
            <option value="pending">Pending</option>
          </select>
          <select
            className="input"
            value={stage}
            onChange={(event) => setStage(event.target.value as 'all' | CorrectionStage)}
            aria-label="Filter by prediction stage"
          >
            <option value="all">All stages</option>
            <option value="breakout">Breakout confirmed at prediction</option>
            <option value="near_breakout">Near breakout</option>
            <option value="basing">Base building</option>
          </select>
          <select
            className="input"
            value={sort}
            onChange={(event) => setSort(event.target.value as SortKey)}
            aria-label="Sort predictions"
          >
            <option value="newest">Newest first</option>
            <option value="oldest">Oldest first</option>
            <option value="confidence">Highest confidence</option>
            <option value="return">Best return</option>
          </select>
          <input
            className="input"
            style={{ maxWidth: 240 }}
            value={q}
            onChange={(event) => setQ(event.target.value)}
            placeholder="Search stock, sector or reason…"
            aria-label="Search predictions"
          />
          <span className="hint cb-count">
            {rows.length} of {data.predictions.length} shown
          </span>
        </div>

        {rows.length === 0 ? (
          <div className="empty">No predictions match those filters — loosen the outcome, stage or search filter.</div>
        ) : (
          <div className="cb-table-wrap">
            <table className="cb-table vb-table">
              <thead>
                <tr>
                  <th>Predicted</th>
                  <th>Stock</th>
                  <th>Stage</th>
                  <th className="num">Conf</th>
                  <th className="num">Price / level</th>
                  <th>Outcome</th>
                  <th className="num">Return</th>
                  <th className="num">Max high</th>
                  <th className="num">Days</th>
                  <th>What happened</th>
                </tr>
              </thead>
              <tbody>
                {shown.map((row) => {
                  const o = row.outcome;
                  const open = expanded === row.id;
                  return (
                    <Fragment key={row.id}>
                      <tr className={open ? 'vb-row-open' : ''}>
                        <td>
                          <span className="mono">{dayLabel(row.predictedDate)}</span>
                          <small>
                            {row.source === 'backfill'
                              ? 'backfilled from bars'
                              : `${formatIstDateTime(row.predictedAt)} IST`}
                          </small>
                          {row.seenCount > 1 && <small>in feed {row.seenCount} days</small>}
                        </td>
                        <td className="cb-stock">
                          <Link
                            to={`/stock/${encodeURIComponent(row.symbol)}`}
                            className="cb-symbol"
                            target="_blank"
                            rel="noopener noreferrer"
                          >
                            {row.symbol}
                          </Link>
                          <small>{row.name}</small>
                          <small>{row.sector}</small>
                        </td>
                        <td>
                          <span className={`cb-stage cb-stage-${row.stage}`}>{STAGE_LABEL[row.stage]}</span>
                        </td>
                        <td className="num">
                          <b className={`cb-conf ${scoreTone(row.confidence)}`}>{row.confidence}</b>
                          <small>/100</small>
                        </td>
                        <td className="num mono">
                          {num(row.price)}
                          <small>level {num(row.breakoutLevel)}</small>
                        </td>
                        <td>
                          <span className={`vb-status vb-status-${o.status}`}>{STATUS_LABEL[o.status]}</span>
                          <small>
                            {o.resolvedDate
                              ? dayLabel(o.resolvedDate)
                              : `${o.sessionsTracked}/${o.horizonSessions} sessions`}
                          </small>
                        </td>
                        <td className={`num mono ${pctTone(o.returnPct)}`}>
                          {pct(o.returnPct)}
                          <small>{o.sessionsTracked} sessions</small>
                        </td>
                        <td className="num mono">
                          {pct(o.maxHighPct)}
                          <small>dd {pct(o.maxDrawdownPct)}</small>
                        </td>
                        <td className="num mono">
                          {o.daysToBreakout != null ? o.daysToBreakout : '—'}
                          <small>{o.breakoutDate ? dayLabel(o.breakoutDate) : ''}</small>
                        </td>
                        <td className="vb-verdict">
                          <span>{o.verdict}</span>
                          <button
                            type="button"
                            className="vb-toggle"
                            aria-expanded={open}
                            onClick={() => setExpanded(open ? null : row.id)}
                          >
                            {open ? 'Hide details' : 'Details'}
                          </button>
                        </td>
                      </tr>
                      {open && (
                        <tr className="vb-detail-row">
                          <td colSpan={10}>
                            <PredictionDetail row={row} />
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {rows.length > shown.length && (
          <div className="vb-more">
            <button type="button" className="btn" onClick={() => setVisible((n) => n + 50)}>
              Show 50 more
            </button>
            <span className="hint">
              showing {shown.length} of {rows.length}
            </span>
          </div>
        )}

        <p className="cb-disclaimer">
          Evidence is descriptive, not causal proof. Backfilled rows replay the deterministic model on past daily bars;
          fundamental and analyst scores are only recorded on live nightly runs.
        </p>
      </section>
    </div>
  );
}
