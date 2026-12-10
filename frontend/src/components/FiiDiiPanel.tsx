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
  type FlowWindowId,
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

function SectorFlowSection({
  flows,
  onOpenSector,
}: {
  flows: SectorFlowsArtifact;
  onOpenSector: (target: SectorDealTarget) => void;
}) {
  const [window, setWindow] = useState<FlowWindowId>('1d');
  const current = flows.windows.find((item) => item.id === window) ?? flows.windows[0];
  if (!current) return null;
  const maxFii = Math.max(1, ...current.sectors.map((sector) => Math.abs(sector.fiiCr)));
  const maxDii = Math.max(1, ...current.sectors.map((sector) => Math.abs(sector.diiCr)));
  const reported = flows.reported;

  return (
    <section className="flow-sectors">
      <div className="flow-where-head">
        <div>
          <h4>Which sectors they bought</h4>
          <p className="hint">
            Exact window below. Sector split is an estimate anchored to the reported market-wide FII/DII net.
          </p>
        </div>
        <div className="flow-tabs" role="tablist" aria-label="Sector flow window">
          {flows.windows.map((item) => (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={current.id === item.id}
              className={current.id === item.id ? 'on' : ''}
              onClick={() => setWindow(item.id)}
            >
              {item.id.toUpperCase()}
            </button>
          ))}
        </div>
      </div>

      <div className="flow-window-strip">
        <span className="flow-window-label">{current.label}</span>
        <b>{windowRange(current)}</b>
        <span className="flow-window-sessions">{current.sessions} {current.sessions === 1 ? 'session' : 'sessions'}</span>
        <span className="flow-badge">Estimated split</span>
      </div>

      <div className="flow-inst-grid">
        {(['fii', 'dii'] as Institution[]).map((institution) => {
          const total = institution === 'fii' ? current.fiiTotalCr : current.diiTotalCr;
          const max = institution === 'fii' ? maxFii : maxDii;
          return (
            <article className="flow-inst-card" key={institution}>
              <header className="flow-inst-head">
                <b>{institution.toUpperCase()}</b>
                <span className={`mono ${signCls(total)}`}>{fmtCr(total)}</span>
              </header>
              <div className="flow-rank-grid">
                <SectorRankList window={current} kind={institution} side="buy" max={max} onOpenSector={onOpenSector} />
                <SectorRankList window={current} kind={institution} side="sell" max={max} onOpenSector={onOpenSector} />
              </div>
            </article>
          );
        })}
      </div>

      {reported ? (
        <div className="flow-reported">
          <div className="flow-reported-head">
            <div>
              <h5>Reported FPI by sector <span className="flow-actual">actual</span></h5>
              <p className="hint">
                NSDL fortnightly sector data · {reported.period.label} · {flowDate(reported.asOf)}
              </p>
            </div>
            <a className="flow-report-link" href={reported.url} target="_blank" rel="noreferrer">
              NSDL report ↗
            </a>
          </div>
          <div className="flow-window-strip">
            <span className="flow-window-label">Fortnight</span>
            <b>{reported.period.label}</b>
            <span className={`mono ${signCls(reported.period.totalCr)}`}>{fmtCr(reported.period.totalCr)}</span>
            <span className="flow-window-sessions">
              Month {reported.month.label} · <b className={signCls(reported.month.totalCr)}>{fmtCr(reported.month.totalCr)}</b>
            </span>
          </div>
          <div className="flow-rank-grid">
            <ReportedList period={reported.period} side="buy" />
            <ReportedList period={reported.period} side="sell" />
          </div>
        </div>
      ) : null}

      <p className="flow-note">
        {flows.note} {flows.method}
      </p>
    </section>
  );
}

function SectorLeaders({ activity }: { activity: InstitutionalActivity }) {
  const sectors = useMemo(() => activity.sectors.filter((sector) => sector.stocks > 0), [activity]);
  const [slug, setSlug] = useState(sectors[0]?.slug ?? '');
  const [kind, setKind] = useState<Institution>('fii');
  const current = sectors.find((sector) => sector.slug === slug) ?? sectors[0];
  const sectorSymbols = useMemo(
    () =>
      current
        ? activity.stocks.filter((stock) => stock.sector === current.slug).map((stock) => stock.symbol)
        : [],
    [activity, current],
  );
  if (!current) return null;
  const buys = topSectorStocks(activity, current.slug, kind, 'buy', 5);
  const sells = topSectorStocks(activity, current.slug, kind, 'sell', 5);

  return (
    <section className="flow-leaders">
      <div className="flow-where-head">
        <div>
          <h4>Stocks inside each sector</h4>
          <p className="hint">
            Largest estimated buys and sells for one sector · {activity.from ?? 'prior quarter'} →{' '}
            {activity.asOf ?? 'latest quarter'} · quantities use the reported stake change × shares outstanding.
          </p>
        </div>
        <div className="flow-leader-controls">
          <select
            className="flow-select"
            aria-label="Sector"
            value={current.slug}
            onChange={(event) => setSlug(event.target.value)}
          >
            {sectors.map((sector) => (
              <option key={sector.slug} value={sector.slug}>
                {sector.name}
              </option>
            ))}
          </select>
          <div className="flow-tabs" role="tablist" aria-label="Institution">
            {(['fii', 'dii'] as Institution[]).map((option) => (
              <button
                key={option}
                type="button"
                role="tab"
                aria-selected={kind === option}
                className={kind === option ? 'on' : ''}
                onClick={() => setKind(option)}
              >
                {option.toUpperCase()}
              </button>
            ))}
          </div>
        </div>
      </div>
      <div className="flow-leader-strip">
        <b>{current.name}</b>
        <span>{current.stocks} covered names</span>
        <span>
          FII <b className={signCls(current.fiiValueCr)}>{fmtCr(current.fiiValueCr)}</b> · DII{' '}
          <b className={signCls(current.diiValueCr)}>{fmtCr(current.diiValueCr)}</b>
        </span>
      </div>
      <div className="flow-move-grid">
        <MoveColumn title="Bought" note="top 5 in this sector" stocks={buys} kind={kind} side="buy" showSector={false} />
        <MoveColumn title="Sold" note="top 5 in this sector" stocks={sells} kind={kind} side="sell" showSector={false} />
      </div>
      <NamedDeals
        symbols={sectorSymbols}
        title={`Named FII/DII deals in ${current.name}`}
        limit={8}
        bare
      />
    </section>
  );
}

export default function FiiDiiPanel() {
  const [file, setFile] = useState<FiiDiiFile | null>(null);
  const [activity, setActivity] = useState<InstitutionalActivity | null>(null);
  const [flows, setFlows] = useState<SectorFlowsArtifact | null>(null);
  const [dealTarget, setDealTarget] = useState<SectorDealTarget | null>(null);
  const [failed, setFailed] = useState(false);
  const [kind, setKind] = useState<Institution>('fii');
  const [showFno, setShowFno] = useState(false);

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
  const buys = useMemo(() => (activity ? topStocks(activity, kind, 'buy', MOVE_LIMIT) : []), [activity, kind]);
  const sells = useMemo(() => (activity ? topStocks(activity, kind, 'sell', MOVE_LIMIT) : []), [activity, kind]);
  const sectorBuys = useMemo(() => (activity ? topSectors(activity, kind, 'buy', 4) : []), [activity, kind]);
  const sectorSells = useMemo(() => (activity ? topSectors(activity, kind, 'sell', 4) : []), [activity, kind]);
  const quarterContext = activity
    ? `${activity.from ?? 'Prior quarter'} → ${activity.asOf ?? 'latest quarter'}`
    : 'Latest quarterly filings';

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

  return (
    <div className="panel flow-panel">
      <header className="flow-head">
        <div>
          <h3>{latest.date === todayIst() ? 'Today’s flows' : 'Latest session'}</h3>
          <p className="hint">Cash-market and F&amp;O for this session. Adding and reducing use each company’s latest shareholding filings.</p>
        </div>
        <div className="flow-stamp">
          <span className="flow-date">{latest.fDate}</span>
          <span className="flow-updated">Updated {formatIst(file.generatedAt)} IST</span>
        </div>
      </header>

      <div className="flow-cards">
        <article className="flow-card">
          <span className="flow-card-k">FII cash · net</span>
          <strong className={signCls(latest.fiiCash)}>{cr(latest.fiiCash)}</strong>
          <span className="flow-card-sub">
            5 sessions <b className={signCls(summary.fii5d)}>{cr(summary.fii5d)}</b>
          </span>
          <span className={`flow-tag ${summary.fiiStreak.direction}`}>{streakText(summary.fiiStreak)}</span>
        </article>
        <article className="flow-card">
          <span className="flow-card-k">DII cash · net</span>
          <strong className={signCls(latest.diiCash)}>{cr(latest.diiCash)}</strong>
          <span className="flow-card-sub">
            5 sessions <b className={signCls(summary.dii5d)}>{cr(summary.dii5d)}</b>
          </span>
          <span className={`flow-tag ${summary.diiStreak.direction}`}>{streakText(summary.diiStreak)}</span>
        </article>
        <article className="flow-card">
          <span className="flow-card-k">FII F&amp;O · net</span>
          <strong className={signCls(summary.fno)}>{cr(summary.fno)}</strong>
          <span className="flow-card-sub">
            index fut <b className={signCls(latest.fiiIdxFut)}>{cr(latest.fiiIdxFut)}</b>
          </span>
          <span className="flow-card-sub">
            stock fut <b className={signCls(latest.fiiStkFut)}>{cr(latest.fiiStkFut)}</b>
          </span>
        </article>
        <article className="flow-card">
          <span className="flow-card-k">
            FPI equity · NSDL{fpi && fpi.date !== latest.date ? ` · ${fpi.fDate}` : ''}
          </span>
          <strong className={signCls(fpi?.fpiEquityNet)}>{cr(fpi?.fpiEquityNet)}</strong>
          <span className="flow-card-sub">
            bought <b>{cr(fpi?.fpiEquityBuy)}</b>
          </span>
          <span className="flow-card-sub">
            sold <b>{cr(fpi?.fpiEquitySell)}</b>
          </span>
        </article>
      </div>

      <div className="flow-context">
        <span>
          <b className={signCls(summary.fii20d)}>{cr(summary.fii20d)}</b> FII over 20 sessions
        </span>
        <span>
          <b className={signCls(summary.dii20d)}>{cr(summary.dii20d)}</b> DII over 20 sessions
        </span>
        <span className="dim">
          They moved in opposite directions on {summary.divergenceDays} of the last 20 sessions.
        </span>
      </div>

      <div className="flow-chart-card">
        <div className="flow-chart-head">
          <h4>Daily net cash flow</h4>
          <span className="hint">Last {days.length} sessions · ₹ crore</span>
        </div>
        <FlowChart days={days} />
      </div>

      <button type="button" className="flow-fno-toggle" onClick={() => setShowFno((value) => !value)}>
        {showFno ? 'Hide F&O positioning' : 'Show F&O positioning'}
        <span aria-hidden="true">{showFno ? '▴' : '▾'}</span>
      </button>
      {showFno && (
        <div className="flow-fno-grid">
          <div>
            <span>Index futures</span>
            <b className={signCls(latest.fiiIdxFut)}>{cr(latest.fiiIdxFut)}</b>
          </div>
          <div>
            <span>Index options</span>
            <b className={signCls(latest.fiiIdxOpt)}>{cr(latest.fiiIdxOpt)}</b>
          </div>
          <div>
            <span>Stock futures</span>
            <b className={signCls(latest.fiiStkFut)}>{cr(latest.fiiStkFut)}</b>
          </div>
          <div>
            <span>Stock options</span>
            <b className={signCls(latest.fiiStkOpt)}>{cr(latest.fiiStkOpt)}</b>
          </div>
        </div>
      )}

      {flows ? <SectorFlowSection flows={flows} onOpenSector={setDealTarget} /> : null}

      <section className="flow-where">
        <div className="flow-where-head">
          <div>
            <h4>Where they moved</h4>
            <p className="hint">
              {activity
                ? `${activity.from ?? 'Prior quarter'} → ${activity.asOf ?? 'latest quarter'} for most names · ${activity.coverage} covered · compiled ${formatIst(activity.generatedAt)} IST. Each row is that company’s own two latest filings.`
                : 'Quarterly ownership detail is still building for the liquid universe.'}
            </p>
          </div>
          <div className="flow-tabs" role="tablist" aria-label="Institution">
            {(['fii', 'dii'] as Institution[]).map((option) => (
              <button
                key={option}
                type="button"
                role="tab"
                aria-selected={kind === option}
                className={kind === option ? 'on' : ''}
                onClick={() => setKind(option)}
              >
                {option.toUpperCase()}
              </button>
            ))}
          </div>
        </div>

        {activity ? (
          <>
            <div className="flow-move-grid">
              <MoveColumn title="Adding" note={`top ${MOVE_LIMIT} estimated buys`} stocks={buys} kind={kind} side="buy" />
              <MoveColumn title="Reducing" note={`top ${MOVE_LIMIT} estimated sells`} stocks={sells} kind={kind} side="sell" />
            </div>

            <div className="flow-sector-grid">
              <div className="flow-move-column buy">
                <div className="flow-move-head">
                  <span>Sector inflows</span>
                  <small>{kind.toUpperCase()} · by estimated ₹ value</small>
                </div>
                {sectorBuys.map((sector) => (
                  <SectorRow
                    key={sector.slug}
                    sector={sector}
                    kind={kind}
                    side="buy"
                    context={quarterContext}
                    onOpen={setDealTarget}
                  />
                ))}
                {sectorBuys.length === 0 && <p className="hint flow-move-empty">No sector inflows covered yet.</p>}
              </div>
              <div className="flow-move-column sell">
                <div className="flow-move-head">
                  <span>Sector outflows</span>
                  <small>{kind.toUpperCase()} · by estimated ₹ value</small>
                </div>
                {sectorSells.map((sector) => (
                  <SectorRow
                    key={sector.slug}
                    sector={sector}
                    kind={kind}
                    side="sell"
                    context={quarterContext}
                    onOpen={setDealTarget}
                  />
                ))}
                {sectorSells.length === 0 && <p className="hint flow-move-empty">No sector outflows covered yet.</p>}
              </div>
            </div>

            <SectorLeaders activity={activity} />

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
