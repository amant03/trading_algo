import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import NamedDeals from './NamedDeals';
import SectorDealPopup from './SectorDealPopup';
import {
  cashDays,
  flowScale,
  formatIst,
  loadFiiDii,
  summarizeFlows,
  todayIst,
  type FiiDiiFile,
  type FlowDay,
  type FlowStreak,
} from '../lib/fiiDii';
import {
  fmtCr,
  fmtPp,
  fmtQty,
  loadInstitutionalActivity,
  topSectorStocks,
  topSectors,
  topStocks,
  type Institution,
  type InstitutionalActivity,
  type InstitutionalSector,
  type InstitutionalStock,
  type MoveSide,
} from '../lib/institutionalActivity';
import {
  flowDate,
  loadSectorFlows,
  rankSectors,
  sectorValue,
  topReported,
  windowRange,
  type FlowWindow,
  type ReportedPeriod,
  type SectorFlowsArtifact,
} from '../lib/sectorFlows';
import type { SectorDealTarget } from '../lib/namedDeals';
import './FiiDiiPanel.css';

const cr = (n: number | null | undefined): string =>
  n == null || !Number.isFinite(n)
    ? '—'
    : `${n >= 0 ? '+' : '−'}₹${Math.abs(n).toLocaleString('en-IN', { maximumFractionDigits: 0 })} cr`;

const signCls = (n: number | null | undefined): string => (n == null ? '' : n > 0 ? 'up' : n < 0 ? 'down' : '');

function streakText(streak: FlowStreak): string {
  if (streak.days < 2 || streak.direction === 'flat') return 'No clear run';
  return `${streak.days} ${streak.direction === 'buy' ? 'buying' : 'selling'} sessions`;
}

function streakSentence(who: string, streak: FlowStreak): string {
  if (streak.days < 2 || streak.direction === 'flat') return '';
  return ` ${who} ${streak.direction === 'buy' ? 'has bought' : 'has sold'} for ${streak.days} sessions in a row.`;
}

function FlowChart({ days }: { days: FlowDay[] }) {
  const max = flowScale(days);
  return (
    <div className="flow-chart" role="img" aria-label="FII and DII net cash flow over the last 30 sessions">
      <div className="flow-chart-legend" aria-hidden="true">
        <span>
          <i className="flow-swatch fii" /> FII
        </span>
        <span>
          <i className="flow-swatch dii" /> DII
        </span>
      </div>
      <div className="flow-bars">
        {days.map((day, index) => {
          const fii = day.fiiCash ?? 0;
          const dii = day.diiCash ?? 0;
          const fiiPct = (Math.abs(fii) / max) * 50;
          const diiPct = (Math.abs(dii) / max) * 50;
          const label = index === days.length - 1 || index % 5 === 0;
          return (
            <div className="flow-day" key={day.date}>
              <div className="flow-day-bars">
                <span
                  className="flow-bar fii"
                  style={fii >= 0 ? { bottom: '50%', height: `${fiiPct}%` } : { top: '50%', height: `${fiiPct}%` }}
                  title={`${day.date} · FII ${cr(day.fiiCash)}`}
                />
                <span
                  className="flow-bar dii"
                  style={dii >= 0 ? { bottom: '50%', height: `${diiPct}%` } : { top: '50%', height: `${diiPct}%` }}
                  title={`${day.date} · DII ${cr(day.diiCash)}`}
                />
              </div>
              {label && <span className="flow-day-label">{day.date.slice(5)}</span>}
            </div>
          );
        })}
      </div>
    </div>
  );
}

const MOVE_LIMIT = 20;

function MoveRow({
  stock,
  kind,
  rank,
  showSector = true,
}: {
  stock: InstitutionalStock;
  kind: Institution;
  rank: number;
  showSector?: boolean;
}) {
  const value = kind === 'fii' ? stock.fiiValueCr : stock.diiValueCr;
  const delta = kind === 'fii' ? stock.fiiDeltaPp : stock.diiDeltaPp;
  const qty = kind === 'fii' ? stock.fiiQty : stock.diiQty;
  return (
    <Link className="flow-move" to={`/stock/${stock.symbol}`}>
      <span className="flow-move-rank mono">{rank}</span>
      <span className="flow-move-id">
        <b>{stock.symbol}</b>
        <small>{stock.name}</small>
      </span>
      {showSector ? <span className="flow-move-sector">{stock.sectorName ?? '—'}</span> : null}
      <span className="flow-move-value">
        <b className={signCls(value)}>{fmtCr(value)}</b>
        <small className="mono">{fmtQty(qty)} · {fmtPp(delta)}</small>
        {stock.from && stock.to ? (
          <small className="flow-move-window">
            {stock.from} → {stock.to}
          </small>
        ) : null}
      </span>
    </Link>
  );
}

function MoveColumn({
  title,
  note,
  stocks,
  kind,
  side,
  showSector = true,
}: {
  title: string;
  note: string;
  stocks: InstitutionalStock[];
  kind: Institution;
  side: MoveSide;
  showSector?: boolean;
}) {
  return (
    <div className={`flow-move-column ${side}`}>
      <div className="flow-move-head">
        <span>{title}</span>
        <small>{note}</small>
      </div>
      {stocks.map((stock, index) => (
        <MoveRow key={stock.symbol} stock={stock} kind={kind} rank={index + 1} showSector={showSector} />
      ))}
      {stocks.length === 0 && <p className="hint flow-move-empty">No covered names on this side yet.</p>}
    </div>
  );
}

function SectorRow({
  sector,
  kind,
  side,
  context,
  onOpen,
}: {
  sector: InstitutionalSector;
  kind: Institution;
  side: 'buy' | 'sell';
  context: string;
  onOpen: (target: SectorDealTarget) => void;
}) {
  const value = kind === 'fii' ? sector.fiiValueCr : sector.diiValueCr;
  const delta = kind === 'fii' ? sector.fiiDeltaPp : sector.diiDeltaPp;
  const max = Math.max(1, Math.abs(value));
  return (
    <button
      type="button"
      className="flow-sector-row"
      title={`Open named ${kind.toUpperCase()} ${side === 'buy' ? 'buy' : 'sell'} deals`}
      onClick={() => onOpen({ sectorSlug: sector.slug, kind, side, context })}
    >
      <span className="flow-sector-name">{sector.name}</span>
      <span className={`flow-sector-value mono ${signCls(value)}`}>{fmtCr(value)}</span>
      <span className="flow-sector-bar" aria-hidden="true">
        <span className={value >= 0 ? 'up' : 'down'} style={{ width: `${(Math.abs(value) / max) * 100}%` }} />
      </span>
      <span className="flow-sector-delta mono">{fmtPp(delta)}</span>
    </button>
  );
}

function SectorRankList({
  window,
  kind,
  side,
  max,
  onOpenSector,
}: {
  window: FlowWindow;
  kind: Institution;
  side: 'buy' | 'sell';
  max: number;
  onOpenSector: (target: SectorDealTarget) => void;
}) {
  const { rows, label } = rankSectors(window, kind, side, 4);
  return (
    <div className={`flow-rank ${side}`}>
      <div className="flow-rank-head">{label}</div>
      {rows.map((sector) => {
        const value = sectorValue(sector, kind);
        return (
          <button
            type="button"
            className="flow-rank-row"
            key={sector.slug}
            title={`Open named ${kind.toUpperCase()} ${side === 'buy' ? 'buy' : 'sell'} deals in ${sector.name}`}
            onClick={() =>
              onOpenSector({
                sectorSlug: sector.slug,
                kind,
                side,
                context: `${window.label} · ${windowRange(window)}`,
              })
            }
          >
            <span className="flow-rank-name" title={sector.name}>
              {sector.name}
              {sector.changePct != null ? (
                <small className={signCls(sector.changePct)}>{sector.changePct > 0 ? '+' : ''}{sector.changePct.toFixed(1)}%</small>
              ) : null}
            </span>
            <span className={`flow-rank-value mono ${signCls(value)}`}>{fmtCr(value)}</span>
            <span className="flow-rank-bar" aria-hidden="true">
              <span className={value >= 0 ? 'up' : 'down'} style={{ width: `${Math.min(100, (Math.abs(value) / max) * 100)}%` }} />
            </span>
          </button>
        );
      })}
      {rows.length === 0 && <p className="hint flow-move-empty">No sector on this side.</p>}
    </div>
  );
}

function ReportedList({ period, side }: { period: ReportedPeriod; side: 'buy' | 'sell' }) {
  const { rows, label } = topReported(period, side, 4);
  const max = Math.max(1, ...period.sectors.map((sector) => Math.abs(sector.netCr)));
  return (
    <div className={`flow-rank ${side}`}>
      <div className="flow-rank-head">{label}</div>
      {rows.map((sector) => (
        <div className="flow-rank-row" key={sector.name}>
          <span className="flow-rank-name" title={sector.name}>{sector.name}</span>
          <span className={`flow-rank-value mono ${signCls(sector.netCr)}`}>{fmtCr(sector.netCr)}</span>
          <span className="flow-rank-bar" aria-hidden="true">
            <span className={sector.netCr >= 0 ? 'up' : 'down'} style={{ width: `${Math.min(100, (Math.abs(sector.netCr) / max) * 100)}%` }} />
          </span>
        </div>
      ))}
      {rows.length === 0 && <p className="hint flow-move-empty">No sector on this side.</p>}
    </div>
  );
}

/** Every estimated-split window, stacked in scroll order with its FII and DII cards. */
function SectorFlowWindows({
  flows,
  onOpenSector,
}: {
  flows: SectorFlowsArtifact;
  onOpenSector: (target: SectorDealTarget) => void;
}) {
  return (
    <>
      {flows.windows.map((item) => {
        const maxFii = Math.max(1, ...item.sectors.map((sector) => Math.abs(sector.fiiCr)));
        const maxDii = Math.max(1, ...item.sectors.map((sector) => Math.abs(sector.diiCr)));
        return (
          <div className="flow-window-block" key={item.id}>
            <div className="flow-window-strip">
              <span className="flow-window-label">{item.label}</span>
              <b>{windowRange(item)}</b>
              <span className="flow-window-sessions">
                {item.sessions} {item.sessions === 1 ? 'session' : 'sessions'}
              </span>
              <span className="flow-badge">Estimated split</span>
            </div>
            <div className="flow-inst-grid">
              {(['fii', 'dii'] as Institution[]).map((institution) => {
                const total = institution === 'fii' ? item.fiiTotalCr : item.diiTotalCr;
                const max = institution === 'fii' ? maxFii : maxDii;
                return (
                  <article className="flow-inst-card" key={institution}>
                    <header className="flow-inst-head">
                      <b>{institution.toUpperCase()}</b>
                      <span className={`mono ${signCls(total)}`}>{fmtCr(total)}</span>
                    </header>
                    <div className="flow-rank-grid">
                      <SectorRankList window={item} kind={institution} side="buy" max={max} onOpenSector={onOpenSector} />
                      <SectorRankList window={item} kind={institution} side="sell" max={max} onOpenSector={onOpenSector} />
                    </div>
                  </article>
                );
              })}
            </div>
          </div>
        );
      })}
    </>
  );
}

/** Static drill-down for the three sectors with the largest combined FII+DII move. */
function TopSectorDrillDown({ activity }: { activity: InstitutionalActivity }) {
  const sectors = useMemo(
    () =>
      activity.sectors
        .filter((sector) => sector.stocks > 0)
        .sort(
          (a, b) =>
            Math.abs(b.fiiValueCr ?? 0) + Math.abs(b.diiValueCr ?? 0) - (Math.abs(a.fiiValueCr ?? 0) + Math.abs(a.diiValueCr ?? 0)),
        )
        .slice(0, 3),
    [activity],
  );
  if (!sectors.length) return null;
  return (
    <div className="flow-drill">
      <div className="flow-h">
        <h4>Inside the three biggest sectors</h4>
        <span className="flow-hint">largest combined FII + DII change · top 5 stocks per side</span>
      </div>
      {sectors.map((sector) => {
        const sectorSymbols = activity.stocks.filter((stock) => stock.sector === sector.slug).map((stock) => stock.symbol);
        return (
          <div className="flow-leader-block" key={sector.slug}>
            <div className="flow-leader-strip">
              <b>{sector.name}</b>
              <span>{sector.stocks} covered names</span>
              <span>
                FII <b className={signCls(sector.fiiValueCr)}>{fmtCr(sector.fiiValueCr)}</b> · DII{' '}
                <b className={signCls(sector.diiValueCr)}>{fmtCr(sector.diiValueCr)}</b>
              </span>
            </div>
            <div className="flow-move-grid">
              <MoveColumn title="FII bought" note="top 5 in this sector" stocks={topSectorStocks(activity, sector.slug, 'fii', 'buy', 5)} kind="fii" side="buy" showSector={false} />
              <MoveColumn title="FII sold" note="top 5 in this sector" stocks={topSectorStocks(activity, sector.slug, 'fii', 'sell', 5)} kind="fii" side="sell" showSector={false} />
              <MoveColumn title="DII bought" note="top 5 in this sector" stocks={topSectorStocks(activity, sector.slug, 'dii', 'buy', 5)} kind="dii" side="buy" showSector={false} />
              <MoveColumn title="DII sold" note="top 5 in this sector" stocks={topSectorStocks(activity, sector.slug, 'dii', 'sell', 5)} kind="dii" side="sell" showSector={false} />
            </div>
            <NamedDeals symbols={sectorSymbols} title={`Named FII/DII deals in ${sector.name}`} limit={5} bare />
          </div>
        );
      })}
    </div>
  );
}

export default function FiiDiiPanel() {
  const [file, setFile] = useState<FiiDiiFile | null>(null);
  const [activity, setActivity] = useState<InstitutionalActivity | null>(null);
  const [flows, setFlows] = useState<SectorFlowsArtifact | null>(null);
  const [dealTarget, setDealTarget] = useState<SectorDealTarget | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let live = true;
    loadFiiDii().then((data) => {
      if (!live) return;
      if (data) setFile(data);
      else setFailed(true);
    });
    loadInstitutionalActivity().then((data) => {
      if (live && data) setActivity(data);
    });
    loadSectorFlows().then((data) => {
      if (live && data) setFlows(data);
    });
    return () => {
      live = false;
    };
  }, []);

  const summary = useMemo(() => (file ? summarizeFlows(file) : null), [file]);
  const days = useMemo(() => (file ? cashDays(file.days).slice(-30) : []), [file]);

  if (!file || !summary) {
    return (
      <div className="panel">
        <div className="dim">{failed ? 'FII / DII flows are not available.' : 'Loading FII / DII cash flows…'}</div>
      </div>
    );
  }

  const latest = summary.latest;
  const fpi = summary.fpi ?? latest;
  if (!latest) {
    return (
      <div className="panel">
        <div className="dim">The FII / DII file has no sessions yet.</div>
      </div>
    );
  }

  const fnoRows: { label: string; value: number | null }[] = [
    { label: 'Index futures', value: latest.fiiIdxFut },
    { label: 'Index options', value: latest.fiiIdxOpt },
    { label: 'Stock futures', value: latest.fiiStkFut },
    { label: 'Stock options', value: latest.fiiStkOpt },
  ];
  const quarterContext = activity
    ? `${activity.from ?? 'Prior quarter'} → ${activity.asOf ?? 'latest quarter'}`
    : 'Latest quarterly filings';

  return (
    <div className="panel flow-panel">
      <header className="flow-head">
        <div>
          <h3>{latest.date === todayIst() ? 'Today’s flows' : 'Latest session'}</h3>
          <p className="hint">Cash-market and F&amp;O for this session. Adding and reducing below use each company’s latest shareholding filings.</p>
        </div>
        <div className="flow-stamp">
          <span className="flow-date">{latest.fDate}</span>
          <span className="flow-updated">Updated {formatIst(file.generatedAt)} IST</span>
        </div>
      </header>

      <p className="flow-takeaway">
        Latest session: FII cash <b className={signCls(latest.fiiCash)}>{cr(latest.fiiCash)}</b>, DII cash{' '}
        <b className={signCls(latest.diiCash)}>{cr(latest.diiCash)}</b>.
        {streakSentence('FII', summary.fiiStreak)}
        {streakSentence('DII', summary.diiStreak)}
      </p>

      <section className="flow-block">
        <div className="flow-h">
          <h4>Latest session in full</h4>
          <span className="flow-hint">net ₹ crore</span>
        </div>
        <div className="flow-table-wrap">
        <table className="flow-table">
          <thead>
            <tr>
              <th>Flow</th>
              <th>Latest</th>
              <th>Last 5 sessions</th>
              <th>Last 20 sessions</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td className="flow-td-label">
                FII cash, net
                <small>{streakText(summary.fiiStreak)}</small>
              </td>
              <td className={`mono ${signCls(latest.fiiCash)}`}>{cr(latest.fiiCash)}</td>
              <td className={`mono ${signCls(summary.fii5d)}`}>{cr(summary.fii5d)}</td>
              <td className={`mono ${signCls(summary.fii20d)}`}>{cr(summary.fii20d)}</td>
            </tr>
            <tr>
              <td className="flow-td-label">
                DII cash, net
                <small>{streakText(summary.diiStreak)}</small>
              </td>
              <td className={`mono ${signCls(latest.diiCash)}`}>{cr(latest.diiCash)}</td>
              <td className={`mono ${signCls(summary.dii5d)}`}>{cr(summary.dii5d)}</td>
              <td className={`mono ${signCls(summary.dii20d)}`}>{cr(summary.dii20d)}</td>
            </tr>
            <tr className="flow-td-group">
              <td colSpan={4}>
                FPI equity — NSDL{fpi && fpi.date !== latest.date ? ` · ${fpi.fDate}` : ''}
              </td>
            </tr>
            <tr>
              <td className="flow-td-label flow-td-sub">Net</td>
              <td className={`mono ${signCls(fpi?.fpiEquityNet)}`}>{cr(fpi?.fpiEquityNet)}</td>
              <td className="dim">—</td>
              <td className="dim">—</td>
            </tr>
            <tr>
              <td className="flow-td-label flow-td-sub">Bought</td>
              <td className="mono">{cr(fpi?.fpiEquityBuy)}</td>
              <td className="dim">—</td>
              <td className="dim">—</td>
            </tr>
            <tr>
              <td className="flow-td-label flow-td-sub">Sold</td>
              <td className="mono">{cr(fpi?.fpiEquitySell)}</td>
              <td className="dim">—</td>
              <td className="dim">—</td>
            </tr>
            <tr className="flow-td-group">
              <td colSpan={4}>FII derivatives (F&amp;O), net</td>
            </tr>
            <tr>
              <td className="flow-td-label flow-td-sub">Total</td>
              <td className={`mono ${signCls(summary.fno)}`}>{cr(summary.fno)}</td>
              <td className="dim">—</td>
              <td className="dim">—</td>
            </tr>
            {fnoRows.map((row) => (
              <tr key={row.label}>
                <td className="flow-td-label flow-td-sub">{row.label}</td>
                <td className={`mono ${signCls(row.value)}`}>{cr(row.value)}</td>
                <td className="dim">—</td>
                <td className="dim">—</td>
              </tr>
            ))}
          </tbody>
        </table>
        </div>
        <p className="flow-note">
          FII and DII moved in opposite directions on {summary.divergenceDays} of the last 20 sessions.
        </p>
      </section>

      <section className="flow-block">
        <div className="flow-h">
          <h4>Daily net cash flow</h4>
          <span className="flow-hint">last {days.length} sessions · ₹ crore</span>
        </div>
        <FlowChart days={days} />
      </section>

      {flows ? (
        <section className="flow-block">
          <div className="flow-h">
            <h4>Which sectors they bought or sold</h4>
            <span className="flow-hint">estimated split · anchored to the reported market-wide net</span>
          </div>
          <p className="hint flow-sec-note">
            Each window below shows its exact dates. The sector split is an estimate anchored to the reported
            market-wide FII/DII net; the NSDL block after the windows is the reported actual.
          </p>
          <SectorFlowWindows flows={flows} onOpenSector={setDealTarget} />

          {flows.reported ? (
            <div className="flow-reported">
              <div className="flow-reported-head">
                <div>
                  <h5>
                    Reported FPI by sector <span className="flow-actual">actual</span>
                  </h5>
                  <p className="hint">
                    NSDL fortnightly sector data · {flows.reported.period.label} · {flowDate(flows.reported.asOf)}
                  </p>
                </div>
                <a className="flow-report-link" href={flows.reported.url} target="_blank" rel="noreferrer">
                  NSDL report
                </a>
              </div>
              <div className="flow-window-strip">
                <span className="flow-window-label">Fortnight</span>
                <b>{flows.reported.period.label}</b>
                <span className={`mono ${signCls(flows.reported.period.totalCr)}`}>{fmtCr(flows.reported.period.totalCr)}</span>
                <span className="flow-window-sessions">
                  Month {flows.reported.month.label} ·{' '}
                  <b className={signCls(flows.reported.month.totalCr)}>{fmtCr(flows.reported.month.totalCr)}</b>
                </span>
              </div>
              <div className="flow-rank-grid">
                <ReportedList period={flows.reported.period} side="buy" />
                <ReportedList period={flows.reported.period} side="sell" />
              </div>
            </div>
          ) : null}

          <p className="flow-note">
            {flows.note} {flows.method}
          </p>
        </section>
      ) : null}

      <section className="flow-block">
        <div className="flow-h">
          <h4>Where they added or reduced holdings</h4>
          <span className="flow-hint">{quarterContext}</span>
        </div>
        <p className="hint flow-sec-note">
          {activity
            ? `${activity.from ?? 'Prior quarter'} → ${activity.asOf ?? 'latest quarter'} for most names · ${activity.coverage} covered · compiled ${formatIst(activity.generatedAt)} IST. Each row compares that company’s two latest filings.`
            : 'Quarterly ownership detail is still building for the liquid universe.'}
        </p>

        {activity ? (
          <>
            {(['fii', 'dii'] as Institution[]).map((institution) => (
              <div className="flow-inst-block" key={institution}>
                <div className="flow-inst-title">
                  <b>{institution.toUpperCase()}</b>
                  <span className="hint">largest estimated changes in holding value</span>
                </div>
                <div className="flow-move-grid">
                  <MoveColumn title="Adding" note={`top ${MOVE_LIMIT} buys`} stocks={topStocks(activity, institution, 'buy', MOVE_LIMIT)} kind={institution} side="buy" />
                  <MoveColumn title="Reducing" note={`top ${MOVE_LIMIT} sells`} stocks={topStocks(activity, institution, 'sell', MOVE_LIMIT)} kind={institution} side="sell" />
                </div>
                <div className="flow-sector-grid">
                  <div className="flow-move-column buy">
                    <div className="flow-move-head">
                      <span>Sector inflows</span>
                      <small>{institution.toUpperCase()} · by estimated value</small>
                    </div>
                    {topSectors(activity, institution, 'buy', 4).map((sector) => (
                      <SectorRow key={sector.slug} sector={sector} kind={institution} side="buy" context={quarterContext} onOpen={setDealTarget} />
                    ))}
                    {topSectors(activity, institution, 'buy', 4).length === 0 && <p className="hint flow-move-empty">No sector inflows covered yet.</p>}
                  </div>
                  <div className="flow-move-column sell">
                    <div className="flow-move-head">
                      <span>Sector outflows</span>
                      <small>{institution.toUpperCase()} · by estimated value</small>
                    </div>
                    {topSectors(activity, institution, 'sell', 4).map((sector) => (
                      <SectorRow key={sector.slug} sector={sector} kind={institution} side="sell" context={quarterContext} onOpen={setDealTarget} />
                    ))}
                    {topSectors(activity, institution, 'sell', 4).length === 0 && <p className="hint flow-move-empty">No sector outflows covered yet.</p>}
                  </div>
                </div>
              </div>
            ))}

            <TopSectorDrillDown activity={activity} />

            <p className="flow-note">{activity.basis}</p>
          </>
        ) : (
          <p className="hint flow-move-empty">
            The quarterly stock-and-sector view grows as the nightly Screener.in batch fills the liquid universe. Daily
            cash flows above are unaffected.
          </p>
        )}
      </section>

      <div className="flow-sources">
        Sources: {file.sources.nsdl} · {file.sources.moneycontrol}
        {activity ? ' · quarterly shareholding from Screener.in' : ''}
        {flows?.source.reported ? ' · NSDL sector-wise FPI (fortnightly)' : ''} · NSE large deals · updated{' '}
        {new Date(file.generatedAt).toLocaleString('en-IN')}
      </div>

      {activity ? (
        <SectorDealPopup activity={activity} target={dealTarget} onClose={() => setDealTarget(null)} />
      ) : null}
    </div>
  );
}
