import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import StockLink from './StockLink';
import type { SectorFundamentalsArtifact, SectorPulse } from '../lib/sectorFundamentals';
import { crSigned, flowTone, numOrDash, pct1, pctRaw, shortIsoDate } from '../lib/sectorDisplay';
import { cls } from '../format';
import SectorScatterChart from './SectorScatterChart';
import SectorBarChart from './SectorBarChart';
import SectorQuickNav from './SectorQuickNav';

type SortKey = 'fundamental' | 'quality' | 'growth' | 'valuation' | 'demand' | 'pe';

const SORTS: { key: SortKey; label: string }[] = [
  { key: 'fundamental', label: 'Fund. score' },
  { key: 'quality', label: 'Quality' },
  { key: 'growth', label: 'Growth' },
  { key: 'valuation', label: 'Valuation' },
  { key: 'demand', label: 'Demand' },
  { key: 'pe', label: 'P/E' },
];

function Stat({ label, value, sub }: { label: string; value: React.ReactNode; sub: string }) {
  return (
    <article className="secv-stat">
      <span className="secv-stat-label">{label}</span>
      <b className="secv-stat-value">{value}</b>
      <small className="secv-stat-sub">{sub}</small>
    </article>
  );
}

function sortSectors(rows: SectorPulse[], key: SortKey): SectorPulse[] {
  return [...rows].sort((a, b) => {
    if (key === 'pe') return (a.fundamental.metrics.pe ?? Number.POSITIVE_INFINITY) - (b.fundamental.metrics.pe ?? Number.POSITIVE_INFINITY);
    if (key === 'quality') return b.fundamental.scores.quality - a.fundamental.scores.quality;
    if (key === 'growth') return b.fundamental.scores.growth - a.fundamental.scores.growth;
    if (key === 'valuation') return b.fundamental.scores.valuation - a.fundamental.scores.valuation;
    if (key === 'demand') return b.demandScore - a.demandScore;
    return b.fundamentalScore - a.fundamentalScore;
  });
}

export default function SectorFundamentalView({ pulse }: { pulse: SectorFundamentalsArtifact }) {
  const navigate = useNavigate();
  const [sort, setSort] = useState<SortKey>('fundamental');
  const [query, setQuery] = useState('');

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    const filtered = pulse.sectors.filter(
      (row) => !q || row.name.toLowerCase().includes(q) || row.slug.toLowerCase().includes(q),
    );
    return sortSectors(filtered, sort);
  }, [pulse.sectors, query, sort]);

  const bestFund = pulse.market.fundamentalLeaders[0];
  const fastestGrowth = [...pulse.sectors].sort(
    (a, b) => b.fundamental.scores.growth - a.fundamental.scores.growth,
  )[0];
  const bestValue = [...pulse.sectors]
    .filter((row) => row.fundamental.metrics.pe != null && row.fundamental.metrics.pe > 0)
    .sort((a, b) => b.fundamental.scores.valuation - a.fundamental.scores.valuation)[0];
  const highestRoe = [...pulse.sectors]
    .filter((row) => row.fundamental.metrics.roe != null)
    .sort((a, b) => (b.fundamental.metrics.roe ?? 0) - (a.fundamental.metrics.roe ?? 0))[0];
  const topDemand = pulse.market.demandLeaders[0];

  const demandRows = useMemo(
    () => [...pulse.sectors].sort((a, b) => b.demandScore - a.demandScore).slice(0, 12),
    [pulse.sectors],
  );

  const topStocks = useMemo(() => {
    return pulse.sectors
      .flatMap((sector) =>
        sector.fundamental.topStocks.map((stock) => ({
          ...stock,
          sectorSlug: sector.slug,
          sectorName: sector.name,
        })),
      )
      .sort(
        (a, b) =>
          b.fundamentalScore - a.fundamentalScore ||
          (b.marketCapCr ?? 0) - (a.marketCapCr ?? 0),
      )
      .slice(0, 12);
  }, [pulse.sectors]);

  return (
    <div className="secv-view">
      <header className="secv-hero">
        <div>
          <h1>Sector fundamentals and future demand</h1>
          <p>
            Median quality, growth, valuation and balance-sheet metrics across every covered stock in
            each sector basket, alongside earnings potential and the demand themes mapped from news.
          </p>
        </div>
        <div className="secv-hero-side">
          <div className="secv-phase">
            <span>Data close</span>
            <b>{shortIsoDate(pulse.asOf)}</b>
          </div>
          <div className="secv-dates">
            Fundamentals generated {shortIsoDate(pulse.generatedAt)} · {pulse.sectors.length} sectors
          </div>
        </div>
      </header>

      <SectorQuickNav pulse={pulse} onSelect={(slug) => navigate(`/sector/${slug}`)} />

      <div className="secv-stats">
        <Stat
          label="Best fundamental sector"
          value={bestFund ? `${bestFund.fundamentalScore}` : '—'}
          sub={
            bestFund
              ? `${bestFund.name} · ROE ${bestFund.roe == null ? '—' : `${bestFund.roe}%`} · P/E ${bestFund.pe ?? '—'}`
              : 'No fundamentals'
          }
        />
        <Stat
          label="Fastest growth"
          value={fastestGrowth ? `${fastestGrowth.fundamental.scores.growth}` : '—'}
          sub={
            fastestGrowth
              ? `${fastestGrowth.name} · revenue ${pctRaw(fastestGrowth.fundamental.metrics.revenueGrowth)} · earnings ${pctRaw(fastestGrowth.fundamental.metrics.earningsGrowth)}`
              : 'No growth data'
          }
        />
        <Stat
          label="Best valuation"
          value={bestValue ? `${bestValue.fundamental.scores.valuation}` : '—'}
          sub={bestValue ? `${bestValue.name} · P/E ${bestValue.fundamental.metrics.pe ?? '—'} · P/B ${bestValue.fundamental.metrics.pb ?? '—'}` : 'No valuation data'}
        />
        <Stat
          label="Highest ROE"
          value={highestRoe ? pctRaw(highestRoe.fundamental.metrics.roe) : '—'}
          sub={highestRoe ? `${highestRoe.name} · net margin ${pctRaw(highestRoe.fundamental.metrics.netMargin)}` : 'No ROE data'}
        />
        <Stat
          label="Strongest future demand"
          value={topDemand ? `${Math.round(topDemand.demandScore)}/100` : '—'}
          sub={topDemand ? `${topDemand.name}${topDemand.topTheme ? ` · ${topDemand.topTheme}` : ''}` : 'No demand data'}
        />
      </div>

      <section className="panel secv-panel">
        <header className="secv-head">
          <div>
            <h3>Growth, valuation and score maps</h3>
            <p>
              Left: growth score against valuation score, with higher and further right being better.
              Right: the sectors with the strongest fundamental scores. Click any chart mark to open a sector.
            </p>
          </div>
        </header>
        <div className="secv-chart-grid">
          <div className="secv-chart-card">
            <h4>Growth vs valuation</h4>
            <SectorScatterChart
              points={pulse.sectors.map((row) => ({
                slug: row.slug,
                name: row.name,
                x: row.fundamental.scores.valuation,
                y: row.fundamental.scores.growth,
                size: row.fundamentalScore,
                quadrant: row.technical.quadrant,
                detail: `Quality ${row.fundamental.scores.quality} ? P/E ${row.fundamental.metrics.pe ?? '-'}`,
              }))}
              xLabel="Valuation score (higher = cheaper)"
              yLabel="Growth score"
              hint="Top-right: growth with reasonable valuation. Bubble size = fundamental score."
              onSelect={(slug) => navigate(`/sector/${slug}`)}
            />
          </div>
          <div className="secv-chart-card">
            <h4>Fundamental score leaders</h4>
            <SectorBarChart
              rows={[...pulse.sectors]
                .sort((a, b) => b.fundamentalScore - a.fundamentalScore)
                .slice(0, 12)
                .map((row) => ({
                  slug: row.slug,
                  name: row.name,
                  value: row.fundamentalScore,
                  display: `${row.fundamentalScore}`,
                  sub: `Quality ${row.fundamental.scores.quality} ? Growth ${row.fundamental.scores.growth} ? Value ${row.fundamental.scores.valuation}`,
                  tone: 'accent' as const,
                }))}
              onSelect={(slug) => navigate(`/sector/${slug}`)}
            />
          </div>
        </div>
      </section>

      <section className="panel secv-panel">
        <header className="secv-head secv-head-controls">
          <div>
            <h3>Fundamental score by sector</h3>
            <p>
              Fundamental = 0.30 quality + 0.30 growth + 0.22 valuation + 0.10 balance sheet + 0.08
              management. Metrics are the median across the covered constituents of each basket.
            </p>
          </div>
          <div className="secv-controls">
            <input
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Filter sectors"
              aria-label="Filter fundamental sectors"
            />
            <div className="secv-sort">
              {SORTS.map((item) => (
                <button
                  key={item.key}
                  type="button"
                  className={sort === item.key ? 'active' : ''}
                  onClick={() => setSort(item.key)}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>
        </header>
        <div className="table-wrap">
          <table className="secv-table secv-table-wide">
            <thead>
              <tr>
                <th>#</th>
                <th>Sector</th>
                <th className="num">Fund. score</th>
                <th className="num">Quality</th>
                <th className="num">Growth</th>
                <th className="num">Valuation</th>
                <th className="num">Demand</th>
                <th className="num">P/E</th>
                <th className="num">P/B</th>
                <th className="num">ROE</th>
                <th className="num">Revenue growth</th>
                <th className="num">Earnings growth</th>
                <th className="num">Net margin</th>
                <th className="num">D/E</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row, index) => {
                const metrics = row.fundamental.metrics;
                return (
                  <tr
                    key={row.slug}
                    onClick={() => navigate(`/sector/${row.slug}`)}
                    tabIndex={0}
                    role="button"
                    onKeyDown={(event) => {
                      if (event.key === 'Enter' || event.key === ' ') {
                        event.preventDefault();
                        navigate(`/sector/${row.slug}`);
                      }
                    }}
                  >
                    <td className="dim">{index + 1}</td>
                    <td>
                      <b>{row.name}</b>
                      <span className="secv-row-note">
                        {row.fundamental.stocksCovered} stocks · {row.fundamental.labels.valuation} valuation ·{' '}
                        {row.fundamental.labels.growth} growth
                      </span>
                    </td>
                    <td className="num">
                      <b>{row.fundamentalScore}</b>
                      <span className="secv-cell-sub">{row.fundamental.labels.quality} quality</span>
                    </td>
                    <td className="num">{row.fundamental.scores.quality}</td>
                    <td className="num">{row.fundamental.scores.growth}</td>
                    <td className="num">{row.fundamental.scores.valuation}</td>
                    <td className="num">
                      {row.demandScore}
                      <span className="secv-cell-sub">{row.demand.demandLabel}</span>
                    </td>
                    <td className="num">{numOrDash(metrics.pe)}</td>
                    <td className="num">{numOrDash(metrics.pb, 2)}</td>
                    <td className="num">{pctRaw(metrics.roe)}</td>
                    <td className={cls('num', flowTone(metrics.revenueGrowth))}>{pct1(metrics.revenueGrowth)}</td>
                    <td className={cls('num', flowTone(metrics.earningsGrowth))}>{pct1(metrics.earningsGrowth)}</td>
                    <td className="num">{pctRaw(metrics.netMargin)}</td>
                    <td className="num">{numOrDash(metrics.debtToEquity, 2)}</td>
                  </tr>
                );
              })}
              {rows.length === 0 && (
                <tr>
                  <td colSpan={14} className="secv-empty">
                    No sector matches that filter.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      <section className="panel secv-panel">
        <header className="secv-head">
          <div>
            <h3>Future demand by sector</h3>
            <p>
              Demand score = 0.65 earnings potential + 0.35 news impact, from the long-term shifts feed.
              Top 12 sectors are shown; every sector&apos;s demand score is in the table above.
            </p>
          </div>
        </header>
        <div className="secv-demand-list">
          {demandRows.map((row) => {
            const positiveTheme = row.demand.themes.find((theme) => theme.impact === 'positive') ?? row.demand.themes[0];
            return (
              <button
                key={row.slug}
                type="button"
                className="secv-demand-row"
                onClick={() => navigate(`/sector/${row.slug}`)}
              >
                <span className="secv-demand-head">
                  <b>{row.name}</b>
                  <span className={`secv-demand-label ${row.demand.demandLabel.toLowerCase().split(' ')[0]}`}>
                    {row.demand.demandLabel}
                  </span>
                  <em>{row.demandScore}/100</em>
                </span>
                <span className="secv-demand-meta">
                  Earnings potential {row.demand.earningsPotential ?? '—'} · News impact{' '}
                  {row.demand.newsImpactScore ?? '—'} · 1M flow {crSigned(row.flows.net1mCr)}
                </span>
                {row.demand.themes.length > 0 && (
                  <span className="secv-demand-themes">
                    {row.demand.themes.slice(0, 3).map((theme) => (
                      <span key={theme.id} className={`secv-theme ${theme.impact}`}>
                        {theme.name} · {theme.impact}
                      </span>
                    ))}
                  </span>
                )}
                {positiveTheme?.reason && <small className="secv-demand-reason">{positiveTheme.reason}</small>}
              </button>
            );
          })}
        </div>
      </section>

      <section className="panel secv-panel">
        <header className="secv-head">
          <div>
            <h3>Leader stocks by fundamental score</h3>
            <p>
              The highest-scoring covered companies inside these baskets, using Screener quality, growth
              and valuation screens with the analyst verdict.
            </p>
          </div>
        </header>
        <div className="table-wrap">
          <table className="secv-table">
            <thead>
              <tr>
                <th>#</th>
                <th>Stock</th>
                <th>Sector</th>
                <th className="num">Score</th>
                <th>Verdict</th>
                <th className="num">P/E</th>
                <th className="num">ROE</th>
                <th className="num">Revenue growth</th>
                <th className="num">Earnings growth</th>
                <th className="num">D/E</th>
              </tr>
            </thead>
            <tbody>
              {topStocks.map((stock, index) => (
                <tr key={`${stock.sectorSlug}-${stock.symbol}`}>
                  <td className="dim">{index + 1}</td>
                  <td>
                    <StockLink symbol={stock.symbol} className="secv-stock-link">
                      {stock.symbol}
                    </StockLink>
                    <span className="secv-row-note">{stock.name}</span>
                  </td>
                  <td>
                    <button
                      type="button"
                      className="secv-sector-link"
                      onClick={() => navigate(`/sector/${stock.sectorSlug}`)}
                    >
                      {stock.sectorName}
                    </button>
                  </td>
                  <td className="num">
                    <b>{stock.fundamentalScore}</b>
                  </td>
                  <td>
                    {stock.verdictRating ?? '—'}
                    {stock.verdictScore != null && <span className="secv-cell-sub"> {stock.verdictScore}/100</span>}
                  </td>
                  <td className="num">{numOrDash(stock.pe)}</td>
                  <td className="num">{pctRaw(stock.roe)}</td>
                  <td className={cls('num', flowTone(stock.revenueGrowth))}>{pct1(stock.revenueGrowth)}</td>
                  <td className={cls('num', flowTone(stock.earningsGrowth))}>{pct1(stock.earningsGrowth)}</td>
                  <td className="num">{numOrDash(stock.debtToEquity, 2)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="panel sec-method secv-method">
        <header className="secv-head">
          <div>
            <h3>How the sector fundamental score is built</h3>
            <p>Every number is reproducible from the published stock fundamentals and sector baskets.</p>
          </div>
        </header>
        <div className="sec-method-grid">
          <div>
            <b>Quality (30%)</b>
            <p>Median ROE and net margin across the sector&apos;s covered constituents.</p>
          </div>
          <div>
            <b>Growth (30%)</b>
            <p>Revenue growth (40%) and earnings growth (60%), scored around a 50 midpoint.</p>
          </div>
          <div>
            <b>Valuation (22%)</b>
            <p>Median P/E, P/B and PEG scored against absolute thresholds; cheaper scores higher.</p>
          </div>
          <div>
            <b>Balance sheet &amp; management (18%)</b>
            <p>Debt-to-equity and the management scan score; missing scans default to a neutral 55.</p>
          </div>
        </div>
        <p className="sec-source">
          {pulse.method} Generated {new Date(pulse.generatedAt).toLocaleString('en-IN')}. Educational
          research, not investment advice.
        </p>
      </section>
    </div>
  );
}
