import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  loadCorrectionBreakout,
  type CorrectionBreakoutArtifact,
  type CorrectionRow,
  type CorrectionStage,
} from '../lib/correctionBreakout';
import CapFilter from './CapFilter';
import {
  DEFAULT_CAP_FILTER,
  INDIA_CAP_BUCKETS,
  matchesCapFilter,
  type CapBucket,
  type CapFilterState,
} from '../lib/capFilter';
import { fmtMarketCap } from '../format';
import { formatIstDateTime } from '../lib/agentLeagueDay';
import {
  correctionDefaultDir,
  sortCorrectionRows,
  type CorrectionSortKey,
  type SortDir,
} from '../lib/correctionBreakoutSort';

const STAGE_LABEL: Record<CorrectionStage, string> = {
  breakout: 'Breakout confirmed',
  near_breakout: 'Near breakout',
  basing: 'Base building',
};

type SortHeaderOptions = { num?: boolean; title?: string };

function pct(value: number | null | undefined, digits = 1): string {
  if (value == null || !Number.isFinite(value)) return '—';
  return `${value > 0 ? '+' : ''}${value.toFixed(digits)}%`;
}

function ratingTone(rating: string | null | undefined): 'up' | 'down' | 'amber' {
  if (!rating) return 'amber';
  const value = rating.toLowerCase();
  if (value.includes('buy') && !value.includes('sell')) return 'up';
  if (value.includes('sell')) return 'down';
  return 'amber';
}

function scoreTone(score: number | null | undefined): 'up' | 'down' | 'amber' {
  if (score == null || !Number.isFinite(score)) return 'amber';
  if (score >= 58) return 'up';
  if (score >= 45) return 'amber';
  return 'down';
}

function scoreText(score: number | null | undefined): string {
  return score == null || !Number.isFinite(score) ? '—' : String(Math.round(score));
}

function capBucketOf(row: CorrectionRow): CapBucket {
  const cap = row.cap;
  return cap === 'mega' || cap === 'large' || cap === 'mid' || cap === 'small' ? cap : 'small';
}

export default function CorrectionBreakout() {
  const [data, setData] = useState<CorrectionBreakoutArtifact | null>(null);
  const [loading, setLoading] = useState(true);
  const [capFilter, setCapFilter] = useState<CapFilterState>(DEFAULT_CAP_FILTER);
  const [stage, setStage] = useState<'all' | CorrectionStage>('all');
  const [q, setQ] = useState('');
  const [sortKey, setSortKey] = useState<CorrectionSortKey | null>(null);
  const [sortDir, setSortDir] = useState<SortDir>('desc');
  const effectiveSortKey: CorrectionSortKey = sortKey ?? 'confidence';
  const effectiveSortDir: SortDir = sortKey ? sortDir : 'desc';
  const handleSort = (key: CorrectionSortKey) => {
    if (effectiveSortKey === key) {
      setSortKey(key);
      setSortDir(effectiveSortDir === 'asc' ? 'desc' : 'asc');
    } else {
      setSortKey(key);
      setSortDir(correctionDefaultDir(key));
    }
  };

  useEffect(() => {
    let alive = true;
    setLoading(true);
    loadCorrectionBreakout()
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
    const filtered = data.rows.filter((row) => {
      if (!matchesCapFilter(capBucketOf(row), capFilter)) return false;
      if (stage !== 'all' && row.stage !== stage) return false;
      if (needle && !`${row.symbol} ${row.name} ${row.sector}`.toLowerCase().includes(needle)) return false;
      return true;
    });
    return sortKey ? sortCorrectionRows(filtered, sortKey, sortDir) : filtered;
  }, [data, capFilter, stage, q, sortKey, sortDir]);

  if (loading) {
    return (
      <section className="panel cb-panel">
        <div className="empty">Loading time &amp; price correction screen…</div>
      </section>
    );
  }
  if (!data) {
    return (
      <section className="panel cb-panel">
        <div className="empty">
          The correction breakout feed is built nightly from daily price history, momentum turn, base tightness and
          published technical/fundamental scores.
        </div>
      </section>
    );
  }

  const sortHeader = (key: CorrectionSortKey, label: string, options: SortHeaderOptions = {}) => {
    const isActive = effectiveSortKey === key;
    const ariaSort = isActive ? (effectiveSortDir === 'asc' ? 'ascending' : 'descending') : 'none';
    return (
      <th key={key} className={options.num ? 'num' : undefined} aria-sort={ariaSort}>
        <button
          type="button"
          className={`cb-sort${isActive ? ' is-active' : ''}`}
          onClick={() => handleSort(key)}
          title={options.title ?? `Sort by ${label}`}
        >
          {label}
          {isActive && (
            <span className="cb-sort-arrow" aria-hidden="true">
              {effectiveSortDir === 'asc' ? '↑' : '↓'}
            </span>
          )}
        </button>
      </th>
    );
  };

  return (
    <div className="cb-page">
      <section className="panel cb-overview" aria-label="Correction breakout overview">
        <div className="panel-title">
          <div>
            <h3>Time &amp; price correction breakout</h3>
            <span className="hint">
              Stocks that corrected in price, spent time basing, and are tightening up near a breakout — ranked by
              confidence
            </span>
          </div>
          <span className="hint">
            updated {formatIstDateTime(data.generatedAt)} IST ·{' '}
            <Link to="/profile/verify-breakouts" className="hint">
              Verify past predictions
            </Link>
          </span>
        </div>
        <div className="cb-summary">
          <div>
            <span className="cb-k">Scanned</span>
            <b>{data.withHistory.toLocaleString('en-IN')}</b>
            <small>of {data.universeScanned.toLocaleString('en-IN')} names with history</small>
          </div>
          <div>
            <span className="cb-k">Qualifying setups</span>
            <b>{data.count}</b>
            <small>ranked by confidence</small>
          </div>
          <div>
            <span className="cb-k">Breakout confirmed</span>
            <b className="up">{data.summary.breakout}</b>
            <small>above 20-day resistance on volume</small>
          </div>
          <div>
            <span className="cb-k">Near breakout</span>
            <b>{data.summary.nearBreakout}</b>
            <small>within 4% of resistance</small>
          </div>
          <div>
            <span className="cb-k">Median confidence</span>
            <b>{data.summary.medianConfidence}/100</b>
            <small>rule-based model check</small>
          </div>
        </div>
        <p className="cb-method">{data.method}</p>
      </section>

      <section className="panel cb-table-panel" aria-label="Correction breakout candidates">
        <div className="cb-controls">
          <CapFilter value={capFilter} onChange={setCapFilter} buckets={INDIA_CAP_BUCKETS} />
          <select
            className="input"
            value={stage}
            onChange={(event) => setStage(event.target.value as 'all' | CorrectionStage)}
            aria-label="Filter by stage"
          >
            <option value="all">All stages</option>
            <option value="breakout">Breakout confirmed</option>
            <option value="near_breakout">Near breakout</option>
            <option value="basing">Base building</option>
          </select>
          <input
            className="input"
            style={{ maxWidth: 220 }}
            value={q}
            onChange={(event) => setQ(event.target.value)}
            placeholder="Search stock or sector…"
            aria-label="Search candidates"
          />
          <span className="hint cb-count">{rows.length} of {data.count} shown</span>
        </div>

        {rows.length === 0 ? (
          <div className="empty">No candidates match those filters — loosen the cap or stage filter.</div>
        ) : (
          <div className="cb-table-wrap">
            <table className="cb-table">
              <thead>
                <tr>
                  <th title="Rank in the current sort order">#</th>
                  {sortHeader('symbol', 'Stock')}
                  {sortHeader('confidence', 'Confidence', { num: true })}
                  {sortHeader('stage', 'Stage', { title: 'Sort by stage (breakout first)' })}
                  {sortHeader('price', 'Price', { num: true })}
                  {sortHeader('marketCap', 'Mkt Cap', { num: true })}
                  {sortHeader('timeCorrection', 'Time correction', { num: true })}
                  {sortHeader('priceCorrection', 'Price correction', { num: true, title: 'Sort by price correction depth' })}
                  {sortHeader('baseRange', 'Base range', { num: true, title: 'Sort by base tightness (tightest first)' })}
                  {sortHeader('toBreakout', 'To breakout', { num: true, title: 'Sort by distance to breakout (closest / above first)' })}
                  {sortHeader('volumeRatio', 'Vol x', { num: true })}
                  {sortHeader('rsi', 'RSI', { num: true })}
                  {sortHeader('overall', 'Overall', { num: true })}
                  {sortHeader('shortTerm', 'Short term', { num: true })}
                  {sortHeader('longTerm', 'Long term', { num: true })}
                  {sortHeader('technical', 'Technical', { num: true })}
                  {sortHeader('analyst', 'Analyst', { num: true })}
                  {sortHeader('risks', 'Why / risks', { title: 'Sort by number of risks flagged' })}
                </tr>
              </thead>
              <tbody>
                {rows.map((row, index) => (
                  <tr key={row.symbol}>
                    <td className="num cb-rank">{index + 1}</td>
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
                    <td className="num">
                      <b className={`cb-conf ${scoreTone(row.confidence)}`}>{row.confidence}</b>
                      <small>/100</small>
                    </td>
                    <td>
                      <span className={`cb-stage cb-stage-${row.stage}`}>{STAGE_LABEL[row.stage]}</span>
                    </td>
                    <td className="num mono">{row.price.toLocaleString('en-IN', { maximumFractionDigits: 2 })}</td>
                    <td className="num mono">
                      {row.marketCap != null ? fmtMarketCap(row.marketCap) : '—'}
                    </td>
                    <td className="num">
                      {row.correctionWeeks.toFixed(0)}w
                      <small>{row.baseWeeks.toFixed(0)}w base</small>
                    </td>
                    <td className="num">
                      {pct(-row.drawdownPct, 1)}
                      <small>from {row.peak.toLocaleString('en-IN', { maximumFractionDigits: 2 })}</small>
                    </td>
                    <td className="num">
                      {row.baseRangePct.toFixed(1)}%
                      <small>{row.baseRangePct <= 12 ? 'tight' : row.baseRangePct <= 20 ? 'building' : 'wide'}</small>
                    </td>
                    <td className="num">
                      {row.breakoutDistancePct >= 0 ? `${row.breakoutDistancePct.toFixed(1)}%` : `+${Math.abs(row.breakoutDistancePct).toFixed(1)}%`}
                      <small>{row.breakoutDistancePct >= 0 ? 'below' : 'above'} {row.breakoutLevel.toLocaleString('en-IN', { maximumFractionDigits: 2 })}</small>
                    </td>
                    <td className="num mono">{row.volumeRatio.toFixed(2)}x</td>
                    <td className="num mono">
                      {row.rsi14.toFixed(0)}
                      <small className={row.rsiChange5d >= 0 ? 'up' : 'down'}>
                        {row.rsiChange5d >= 0 ? '+' : ''}
                        {row.rsiChange5d.toFixed(1)} 5d
                      </small>
                    </td>
                    <td className="num">
                      <b className={scoreTone(row.overallScore)}>{scoreText(row.overallScore)}</b>
                      <small>{row.overallLabel ?? ''}</small>
                    </td>
                    <td className="num">
                      <b className={scoreTone(row.shortTermScore)}>{scoreText(row.shortTermScore)}</b>
                    </td>
                    <td className="num">
                      <b className={scoreTone(row.longTermScore)}>{scoreText(row.longTermScore)}</b>
                    </td>
                    <td className="num">
                      <span className={`cb-rating ${ratingTone(row.technicalRating)}`}>
                        {row.technicalRating ?? '—'}
                      </span>
                      {row.technicalScore != null && <small>{Math.round(row.technicalScore)}/100</small>}
                    </td>
                    <td className="num">
                      <span className={`cb-rating ${ratingTone(row.analystRating)}`}>
                        {row.analystRating ?? '—'}
                      </span>
                      {row.analystScore != null && <small>{Math.round(row.analystScore)}/100</small>}
                    </td>
                    <td className="cb-why">
                      {row.reasons.slice(0, 2).map((reason) => (
                        <small key={reason}>{reason}</small>
                      ))}
                      {row.risks.slice(0, 1).map((risk) => (
                        <small key={risk} className="down">
                          Risk: {risk}
                        </small>
                      ))}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <p className="cb-disclaimer">
          Educational model check only — a time/price correction setup is not a guarantee of a breakout, and confidence
          is a rule-based ranking score, not a probability forecast.
        </p>
      </section>
    </div>
  );
}
