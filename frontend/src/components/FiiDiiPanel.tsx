import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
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
  loadInstitutionalActivity,
  topSectors,
  topStocks,
  type Institution,
  type InstitutionalActivity,
  type InstitutionalSector,
  type InstitutionalStock,
  type MoveSide,
} from '../lib/institutionalActivity';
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

function MoveRow({ stock, kind }: { stock: InstitutionalStock; kind: Institution }) {
  const value = kind === 'fii' ? stock.fiiValueCr : stock.diiValueCr;
  const delta = kind === 'fii' ? stock.fiiDeltaPp : stock.diiDeltaPp;
  return (
    <Link className="flow-move" to={`/stock/${stock.symbol}`}>
      <span className="flow-move-id">
        <b>{stock.symbol}</b>
        <small>{stock.name}</small>
      </span>
      <span className="flow-move-sector">{stock.sectorName ?? '—'}</span>
      <span className="flow-move-value">
        <b className={signCls(value)}>{fmtCr(value)}</b>
        <small className="mono">{fmtPp(delta)}</small>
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
}: {
  title: string;
  note: string;
  stocks: InstitutionalStock[];
  kind: Institution;
  side: MoveSide;
}) {
  return (
    <div className={`flow-move-column ${side}`}>
      <div className="flow-move-head">
        <span>{title}</span>
        <small>{note}</small>
      </div>
      {stocks.map((stock) => (
        <MoveRow key={stock.symbol} stock={stock} kind={kind} />
      ))}
      {stocks.length === 0 && <p className="hint flow-move-empty">No covered names on this side yet.</p>}
    </div>
  );
}

function SectorRow({ sector, kind }: { sector: InstitutionalSector; kind: Institution }) {
  const value = kind === 'fii' ? sector.fiiValueCr : sector.diiValueCr;
  const delta = kind === 'fii' ? sector.fiiDeltaPp : sector.diiDeltaPp;
  const max = Math.max(1, Math.abs(value));
  return (
    <Link className="flow-sector-row" to="/sectors">
      <span className="flow-sector-name">{sector.name}</span>
      <span className={`flow-sector-value mono ${signCls(value)}`}>{fmtCr(value)}</span>
      <span className="flow-sector-bar" aria-hidden="true">
        <span className={value >= 0 ? 'up' : 'down'} style={{ width: `${(Math.abs(value) / max) * 100}%` }} />
      </span>
      <span className="flow-sector-delta mono">{fmtPp(delta)}</span>
    </Link>
  );
}

export default function FiiDiiPanel() {
  const [file, setFile] = useState<FiiDiiFile | null>(null);
  const [activity, setActivity] = useState<InstitutionalActivity | null>(null);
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
    return () => {
      live = false;
    };
  }, []);

  const summary = useMemo(() => (file ? summarizeFlows(file) : null), [file]);
  const days = useMemo(() => (file ? cashDays(file.days).slice(-30) : []), [file]);
  const buys = useMemo(() => (activity ? topStocks(activity, kind, 'buy', 5) : []), [activity, kind]);
  const sells = useMemo(() => (activity ? topStocks(activity, kind, 'sell', 5) : []), [activity, kind]);
  const sectorBuys = useMemo(() => (activity ? topSectors(activity, kind, 'buy', 4) : []), [activity, kind]);
  const sectorSells = useMemo(() => (activity ? topSectors(activity, kind, 'sell', 4) : []), [activity, kind]);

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
              <MoveColumn title="Adding" note="largest estimated buys" stocks={buys} kind={kind} side="buy" />
              <MoveColumn title="Reducing" note="largest estimated sells" stocks={sells} kind={kind} side="sell" />
            </div>

            <div className="flow-sector-grid">
              <div className="flow-move-column buy">
                <div className="flow-move-head">
                  <span>Sector inflows</span>
                  <small>{kind.toUpperCase()} · by estimated ₹ value</small>
                </div>
                {sectorBuys.map((sector) => (
                  <SectorRow key={sector.slug} sector={sector} kind={kind} />
                ))}
                {sectorBuys.length === 0 && <p className="hint flow-move-empty">No sector inflows covered yet.</p>}
              </div>
              <div className="flow-move-column sell">
                <div className="flow-move-head">
                  <span>Sector outflows</span>
                  <small>{kind.toUpperCase()} · by estimated ₹ value</small>
                </div>
                {sectorSells.map((sector) => (
                  <SectorRow key={sector.slug} sector={sector} kind={kind} />
                ))}
                {sectorSells.length === 0 && <p className="hint flow-move-empty">No sector outflows covered yet.</p>}
              </div>
            </div>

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
        {activity ? ' · quarterly shareholding from Screener.in' : ''} · updated{' '}
        {new Date(file.generatedAt).toLocaleString('en-IN')}
      </div>
    </div>
  );
}
