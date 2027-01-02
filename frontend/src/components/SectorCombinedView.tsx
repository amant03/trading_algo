import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import type { SectorAnalysis } from '../lib/sectorAnalysis';
import type { QuadrantId, SectorFundamentalsArtifact, SectorPulse } from '../lib/sectorFundamentals';
import {
  QUADRANT_SHORT,
  crSigned,
  flowTone,
  pct1,
  shortIsoDate,
} from '../lib/sectorDisplay';
import { cls } from '../format';
import SectorCycleMap from './SectorCycleMap';
import SectorScatterChart from './SectorScatterChart';
import SectorBarChart from './SectorBarChart';
import SectorQuickNav from './SectorQuickNav';

type SortKey = 'combined' | 'technical' | 'flow' | 'fundamental' | 'demand';

const SORTS: { key: SortKey; label: string }[] = [
  { key: 'combined', label: 'Combined' },
  { key: 'technical', label: 'Trend' },
  { key: 'flow', label: 'Money flow' },
  { key: 'fundamental', label: 'Fundamentals' },
  { key: 'demand', label: 'Demand' },
];

const QUAD_ORDER: QuadrantId[] = ['leading', 'improving', 'weakening', 'lagging'];

function Stat({
  label,
  value,
  sub,
  tone,
}: {
  label: string;
  value: React.ReactNode;
  sub: string;
  tone?: string;
}) {
  return (
    <article className="secv-stat">
      <span className="secv-stat-label">{label}</span>
      <b className={cls('secv-stat-value', tone)}>{value}</b>
      <small className="secv-stat-sub">{sub}</small>
    </article>
  );
}

function sortValue(row: SectorPulse, key: SortKey): number {
  if (key === 'technical') return row.technicalScore;
  if (key === 'flow') return row.flows.net1mCr ?? Number.NEGATIVE_INFINITY;
  if (key === 'fundamental') return row.fundamentalScore;
  if (key === 'demand') return row.demandScore;
  return row.combinedScore;
}

export default function SectorCombinedView({
  analysis,
  pulse,
}: {
  analysis: SectorAnalysis;
  pulse: SectorFundamentalsArtifact;
}) {
  const navigate = useNavigate();
  const [sort, setSort] = useState<SortKey>('combined');
  const [query, setQuery] = useState('');
  const market = pulse.market;
  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    return [...pulse.sectors]
      .filter((row) => !q || row.name.toLowerCase().includes(q) || row.slug.toLowerCase().includes(q))
      .sort((a, b) => sortValue(b, sort) - sortValue(a, sort));
  }, [pulse.sectors, query, sort]);

  const combinedLeader = market.combinedLeaders[0] ?? pulse.sectors[0];
  const moneyLeader = market.moneyIn[0];
  const demandLeader = market.demandLeaders[0];
  const fundLeader = market.fundamentalLeaders[0];
  const counts = market.quadrantCounts;
  const totalSectors = QUAD_ORDER.reduce((sum, q) => sum + counts[q], 0) || 1;
  const fundamentalsAhead = pulse.sectors.filter((row) => row.divergence === 'Fundamentals are ahead of price').slice(0, 4);
  const priceAhead = pulse.sectors.filter((row) => row.divergence === 'Price strength is ahead of fundamentals').slice(0, 4);
  const flowsDate = pulse.inputs.sectorFlowsAsOf;
  const priceDate = pulse.asOf ?? analysis.asOf;

  return (
    <div className="secv-view">
      <header className="secv-hero">
        <div>
          <h1>Where money, demand and price line up</h1>
          <p>
            One read of the sector cycle: money flowing in and out, future demand themes, the fundamentals
            underneath, and the price trend on top. Combined opens first; the rotation desk is unchanged
            under the Technical tab.
          </p>
        </div>
        <div className="secv-hero-side">
          <div className="secv-phase">
            <span>Market phase</span>
            <b>{market.stage}</b>
          </div>
          <div className="secv-dates">
            Prices {shortIsoDate(priceDate)} · Flows {shortIsoDate(flowsDate)} · {pulse.sectors.length} sectors
          </div>
        </div>
      </header>

      <SectorQuickNav pulse={pulse} onSelect={(slug) => navigate(`/sector/${slug}`)} />

      {flowsDate && priceDate && flowsDate !== priceDate && (
        <p className="secv-note">
          The flow window is dated {shortIsoDate(flowsDate)} while prices and technicals are dated{' '}
          {shortIsoDate(priceDate)}. Flow weights use the latest published sector FII/DII window.
        </p>
      )}

      <div className="secv-stats">
        <Stat
          label="Combined leader"
          value={combinedLeader ? `${combinedLeader.combinedScore}` : '—'}
          sub={combinedLeader ? `${combinedLeader.name} · ${combinedLeader.combinedLabel}` : 'No sectors'}
          tone="accent"
        />
        <Stat
          label="Largest 1M inflow"
          value={moneyLeader ? crSigned(moneyLeader.net1mCr) : '—'}
          sub={moneyLeader ? `${moneyLeader.name} · FII + DII net` : 'No flow window on file'}
          tone={moneyLeader ? flowTone(moneyLeader.net1mCr) : undefined}
        />
        <Stat
          label="Demand leader"
          value={demandLeader ? `${Math.round(demandLeader.demandScore)}/100` : '—'}
          sub={demandLeader ? `${demandLeader.name}${demandLeader.topTheme ? ` · ${demandLeader.topTheme}` : ''}` : 'No demand data'}
        />
        <Stat
          label="Fundamentals leader"
          value={fundLeader ? `${fundLeader.fundamentalScore}` : '—'}
          sub={
            fundLeader
              ? `${fundLeader.name} · ROE ${fundLeader.roe == null ? '—' : `${fundLeader.roe}%`} · P/E ${fundLeader.pe ?? '—'}`
              : 'No fundamentals'
          }
        />
        <Stat
          label="Price cycle"
          value={market.stage}
          sub={`${counts.leading} leading · ${counts.improving} improving · ${counts.weakening} weakening · ${counts.lagging} lagging`}
        />
      </div>

      <section className="panel secv-panel">
        <header className="secv-head">
          <div>
            <h2>The cycle in one read</h2>
            <p>{market.cycleRead}</p>
          </div>
        </header>

        <div className="secv-cycle-bar" aria-label="Sector count by price quadrant">
          {QUAD_ORDER.map((quadrant) => {
            const count = counts[quadrant];
            if (!count) return null;
            return (
              <span
                key={quadrant}
                className={`secv-cycle-seg ${quadrant}`}
                style={{ flexGrow: count / totalSectors }}
                title={`${QUADRANT_SHORT[quadrant]}: ${count} sectors`}
              />
            );
          })}
        </div>
        <div className="secv-cycle-legend">
          {QUAD_ORDER.map((quadrant) => (
            <span key={quadrant}>
              <i className={`secv-qdot ${quadrant}`} /> {QUADRANT_SHORT[quadrant]} {counts[quadrant]}
            </span>
          ))}
          <span className="secv-legend-note">Price quadrant counts across the covered baskets</span>
        </div>

        {market.technicalLeaders.length > 0 && (
          <div className="secv-tech-line">
            <span>Price trend leaders</span>
            <div className="secv-chips">
              {market.technicalLeaders.map((row) => (
                <button
                  key={row.slug}
                  type="button"
                  className="secv-chip"
                  onClick={() => navigate(`/sector/${row.slug}`)}
                >
                  {row.name} <b>{row.technicalScore}</b>
                  <small>{QUADRANT_SHORT[row.quadrant]}</small>
                </button>
              ))}
            </div>
          </div>
        )}

        <div className="secv-cycle-columns">
          <div className="secv-cycle-col">
            <h3>Money flowing in</h3>
            <p className="secv-sub">
              1M net FII + DII{market.flowsWindow.from ? ` · ${shortIsoDate(market.flowsWindow.from)} to ${shortIsoDate(market.flowsWindow.to)}` : ''}
            </p>
            <div className="secv-list">
              {market.moneyIn.map((row) => (
                <button
                  key={row.slug}
                  type="button"
                  className="secv-list-row"
                  onClick={() => navigate(`/sector/${row.slug}`)}
                >
                  <span className="secv-list-name">{row.name}</span>
                  <span className="secv-list-main">
                    <b className={flowTone(row.net1mCr)}>{crSigned(row.net1mCr)}</b>
                    <small>
                      FII {crSigned(row.fii1mCr)} · DII {crSigned(row.dii1mCr)}
                    </small>
                  </span>
                </button>
              ))}
            </div>
            <div className="secv-total-line">
              <span>FII net 1M <b className={flowTone(market.fii1mCr)}>{crSigned(market.fii1mCr)}</b></span>
              <span>DII net 1M <b className={flowTone(market.dii1mCr)}>{crSigned(market.dii1mCr)}</b></span>
            </div>
            <h4 className="secv-subhead">{market.moneyOutLabel}</h4>
            <div className="secv-list secv-list-compact">
              {market.moneyOut.slice(0, 4).map((row) => (
                <button
                  key={row.slug}
                  type="button"
                  className="secv-list-row"
                  onClick={() => navigate(`/sector/${row.slug}`)}
                >
                  <span className="secv-list-name">{row.name}</span>
                  <span className="secv-list-main">
                    <b className={flowTone(row.net1mCr)}>{crSigned(row.net1mCr)}</b>
                  </span>
                </button>
              ))}
            </div>
          </div>

          <div className="secv-cycle-col">
            <h3>Better future demand</h3>
            <p className="secv-sub">Earnings potential and news themes mapped to each sector</p>
            <div className="secv-list">
              {market.demandLeaders.map((row) => (
                <button
                  key={row.slug}
                  type="button"
                  className="secv-list-row"
                  onClick={() => navigate(`/sector/${row.slug}`)}
                >
                  <span className="secv-list-name">{row.name}</span>
                  <span className="secv-list-main">
                    <b>{Math.round(row.demandScore)}/100</b>
                    <small>
                      {row.topTheme ?? 'No mapped news theme'}
                      {row.earningsPotential != null ? ` · earnings potential ${row.earningsPotential}` : ''}
                    </small>
                  </span>
                </button>
              ))}
            </div>
          </div>

          <div className="secv-cycle-col">
            <h3>Fundamentals underneath</h3>
            <p className="secv-sub">Median quality, growth and valuation across covered constituents</p>
            <div className="secv-list">
              {market.fundamentalLeaders.map((row) => (
                <button
                  key={row.slug}
                  type="button"
                  className="secv-list-row"
                  onClick={() => navigate(`/sector/${row.slug}`)}
                >
                  <span className="secv-list-name">{row.name}</span>
                  <span className="secv-list-main">
                    <b>{row.fundamentalScore}</b>
                    <small>
                      Quality {row.quality} · Growth {row.growth} · Value {row.valuation} · P/E {row.pe ?? '—'}
                    </small>
                  </span>
                </button>
              ))}
            </div>
          </div>
        </div>
      </section>

      <section className="panel secv-panel">
        <header className="secv-head">
          <div>
            <h3>Sector cycle map</h3>
            <p>
              Every sector plotted on the price-cycle quadrants. Dot size is the combined score; hover or
              focus a point for the full read and click to open the sector.
            </p>
          </div>
        </header>
        <SectorCycleMap analysis={analysis} pulse={pulse} mode="combined" onSelect={(slug) => navigate(`/sector/${slug}`)} />
      </section>

      <section className="panel secv-panel">
        <header className="secv-head">
          <div>
            <h3>Money flow and future demand</h3>
            <p>
              Left: the 1M FII + DII net flow window. Right: each sector&apos;s fundamental score against
              its demand score, sized by combined score. Click any row or point to open the sector.
            </p>
          </div>
        </header>
        <div className="secv-chart-grid">
          <div className="secv-chart-card">
            <h4>Money flowing in: largest 1M inflows</h4>
            <SectorBarChart
              rows={market.moneyIn.map((row) => ({
                slug: row.slug,
                name: row.name,
                value: row.net1mCr,
                display: crSigned(row.net1mCr),
                sub: `FII ${crSigned(row.fii1mCr)} ? DII ${crSigned(row.dii1mCr)}`,
                tone: row.net1mCr >= 0 ? 'up' : 'down',
              }))}
              onSelect={(slug) => navigate(`/sector/${slug}`)}
            />
            <h4 className="secv-chart-subhead">{market.moneyOutLabel}</h4>
            <SectorBarChart
              rows={market.moneyOut.map((row) => ({
                slug: row.slug,
                name: row.name,
                value: row.net1mCr,
                display: crSigned(row.net1mCr),
                sub: `FII ${crSigned(row.fii1mCr)} ? DII ${crSigned(row.dii1mCr)}`,
                tone: row.net1mCr >= 0 ? 'up' : 'down',
              }))}
              onSelect={(slug) => navigate(`/sector/${slug}`)}
            />
            <div className="secv-total-line">
              <span>FII net 1M <b className={flowTone(market.fii1mCr)}>{crSigned(market.fii1mCr)}</b></span>
              <span>DII net 1M <b className={flowTone(market.dii1mCr)}>{crSigned(market.dii1mCr)}</b></span>
            </div>
          </div>

          <div className="secv-chart-card">
            <h4>Demand vs fundamentals</h4>
            <SectorScatterChart
              points={pulse.sectors.map((row) => ({
                slug: row.slug,
                name: row.name,
                x: row.fundamentalScore,
                y: row.demandScore,
                size: row.combinedScore,
                quadrant: row.technical.quadrant,
                detail: `Combined ${row.combinedScore} ? 1M flow ${crSigned(row.flows.net1mCr)}`,
              }))}
              xLabel="Fundamental score"
              yLabel="Future demand score"
              hint="Top-right: strong fundamentals and future demand. Bubble size = combined score."
              onSelect={(slug) => navigate(`/sector/${slug}`)}
            />
          </div>
        </div>
      </section>

      {(fundamentalsAhead.length > 0 || priceAhead.length > 0) && (
        <section className="panel secv-panel">
          <header className="secv-head">
            <div>
              <h3>Where price and fundamentals disagree</h3>
              <p>
                Fundamentals ahead of price can mark a turn that has not happened yet. Price ahead of
                fundamentals needs earnings to catch up before the move is durable.
              </p>
            </div>
          </header>
          <div className="secv-split">
            <div>
              <h4 className="secv-subhead">Fundamentals ahead of price</h4>
              <div className="secv-list">
                {fundamentalsAhead.map((row) => (
                  <button
                    key={row.slug}
                    type="button"
                    className="secv-list-row"
                    onClick={() => navigate(`/sector/${row.slug}`)}
                  >
                    <span className="secv-list-name">{row.name}</span>
                    <span className="secv-list-main">
                      <b>Fund {row.fundamentalScore} · Trend {row.technicalScore}</b>
                      <small>
                        {row.demand.demandLabel} · 1M flow {crSigned(row.flows.net1mCr)}
                      </small>
                    </span>
                  </button>
                ))}
                {fundamentalsAhead.length === 0 && <div className="secv-empty">No clear divergences today.</div>}
              </div>
            </div>
            <div>
              <h4 className="secv-subhead">Price ahead of fundamentals</h4>
              <div className="secv-list">
                {priceAhead.map((row) => (
                  <button
                    key={row.slug}
                    type="button"
                    className="secv-list-row"
                    onClick={() => navigate(`/sector/${row.slug}`)}
                  >
                    <span className="secv-list-name">{row.name}</span>
                    <span className="secv-list-main">
                      <b>Trend {row.technicalScore} · Fund {row.fundamentalScore}</b>
                      <small>
                        {row.demand.demandLabel} · 1M flow {crSigned(row.flows.net1mCr)}
                      </small>
                    </span>
                  </button>
                ))}
                {priceAhead.length === 0 && <div className="secv-empty">No clear divergences today.</div>}
              </div>
            </div>
          </div>
        </section>
      )}

      <section className="panel secv-panel">
        <header className="secv-head secv-head-controls">
          <div>
            <h3>Every sector, combined</h3>
            <p>
              Combined score = 0.34 technical + 0.28 fundamentals + 0.20 money flow + 0.18 future demand.
              Click any row for the full basket breakdown.
            </p>
          </div>
          <div className="secv-controls">
            <input
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Filter sectors"
              aria-label="Filter combined sectors"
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
          <table className="secv-table">
            <thead>
              <tr>
                <th>#</th>
                <th>Sector</th>
                <th className="num">Combined</th>
                <th className="num">Price trend</th>
                <th className="num">Money 1M</th>
                <th className="num">Demand</th>
                <th className="num">Fundamentals</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row, index) => (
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
                    <span className="secv-row-note">{row.divergence}</span>
                  </td>
                  <td className="num">
                    <b>{row.combinedScore}</b>
                    <span className="secv-cell-sub">{row.combinedLabel}</span>
                  </td>
                  <td className="num">
                    <span className={`secv-quad ${row.technical.quadrant}`}>
                      <i className={`secv-qdot ${row.technical.quadrant}`} />
                      {QUADRANT_SHORT[row.technical.quadrant]}
                    </span>
                    <span className="secv-cell-sub">
                      Score {row.technicalScore} · 1M {pct1(row.technical.monthlyReturn)}
                    </span>
                  </td>
                  <td className="num">
                    <b className={flowTone(row.flows.net1mCr)}>{crSigned(row.flows.net1mCr)}</b>
                    <span className="secv-cell-sub">
                      FII {crSigned(row.flows.fii1mCr)} · DII {crSigned(row.flows.dii1mCr)}
                    </span>
                  </td>
                  <td className="num">
                    <b>{row.demandScore}</b>
                    <span className="secv-cell-sub">{row.demand.demandLabel}</span>
                  </td>
                  <td className="num">
                    <b>{row.fundamentalScore}</b>
                    <span className="secv-cell-sub">
                      P/E {row.fundamental.metrics.pe ?? '—'} · ROE{' '}
                      {row.fundamental.metrics.roe == null ? '—' : `${row.fundamental.metrics.roe}%`}
                    </span>
                  </td>
                </tr>
              ))}
              {rows.length === 0 && (
                <tr>
                  <td colSpan={7} className="secv-empty">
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
            <h3>Why the leaders lead</h3>
            <p>Each sentence ties the price cycle, money flow, future demand and fundamentals together.</p>
          </div>
        </header>
        <div className="secv-reads">
          {pulse.sectors.slice(0, 6).map((row) => (
            <button
              key={row.slug}
              type="button"
              className="secv-read-row"
              onClick={() => navigate(`/sector/${row.slug}`)}
            >
              <span className="secv-read-rank">{row.rank}</span>
              <span className="secv-read-body">
                <b>
                  {row.name} <em>{row.combinedScore}/100</em>
                </b>
                <small>{row.read}</small>
              </span>
            </button>
          ))}
        </div>
      </section>
    </div>
  );
}
