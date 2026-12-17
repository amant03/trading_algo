import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import SectorDealPopup from './SectorDealPopup';
import {
  cashDays,
  formatIst,
  loadFiiDii,
  summarizeFlows,
  type FiiDiiFile,
  type FlowDay,
  type FlowStreak,
} from '../lib/fiiDii';
import {
  fmtCr,
  fmtPp,
  fmtQty,
  loadInstitutionalActivity,
  topStocks,
  type Institution,
  type InstitutionalActivity,
  type InstitutionalStock,
  type MoveSide,
} from '../lib/institutionalActivity';
import {
  flowDate,
  loadSectorFlows,
  rankSectors,
  sectorValue,
  shortDate,
  windowRange,
  type FlowWindow,
  type FlowWindowId,
  type SectorFlowsArtifact,
} from '../lib/sectorFlows';
import type { SectorDealTarget } from '../lib/namedDeals';

const MOVE_LIMIT = 5;

const cr = (n: number | null | undefined): string =>
  n == null || !Number.isFinite(n)
    ? '—'
    : `${n >= 0 ? '+' : '−'}₹${Math.abs(n).toLocaleString('en-IN', { maximumFractionDigits: 0 })} cr`;

const signCls = (n: number | null | undefined): string => (n == null ? '' : n > 0 ? 'up' : n < 0 ? 'down' : '');

function streakText(streak: FlowStreak): string {
  if (streak.days < 2 || streak.direction === 'flat') return 'No clear run';
  return `${streak.days} ${streak.direction === 'buy' ? 'buying' : 'selling'} sessions`;
}

function dayRange(days: FlowDay[]): string {
  if (!days.length) return '—';
  const first = days[0].date;
  const last = days[days.length - 1].date;
  return first === last ? flowDate(last) : `${shortDate(first)} → ${flowDate(last)}`;
}

function MoveRow({ stock, kind, rank }: { stock: InstitutionalStock; kind: Institution; rank: number }) {
  const value = kind === 'fii' ? stock.fiiValueCr : stock.diiValueCr;
  const delta = kind === 'fii' ? stock.fiiDeltaPp : stock.diiDeltaPp;
  const qty = kind === 'fii' ? stock.fiiQty : stock.diiQty;
  return (
    <Link className="bm-move" to={`/stock/${stock.symbol}`}>
      <span className="bm-move-rank mono">{rank}</span>
      <span className="bm-move-id">
        <b>{stock.symbol}</b>
        <small>{stock.name}</small>
      </span>
      <span className="bm-move-value">
        <b className={signCls(value)}>{fmtCr(value)}</b>
        <small className="mono">{fmtQty(qty)} · {fmtPp(delta)}</small>
        {stock.from && stock.to ? (
          <small className="bm-move-window">
            {stock.from} → {stock.to}
          </small>
        ) : null}
      </span>
    </Link>
  );
}

function MoveColumn({
  title,
  stocks,
  kind,
  side,
}: {
  title: string;
  stocks: InstitutionalStock[];
  kind: Institution;
  side: MoveSide;
}) {
  return (
    <div className={`bm-col ${side}`}>
      <div className="bm-col-head">
        <span>{title}</span>
        <small>Top {MOVE_LIMIT}</small>
      </div>
      {stocks.map((stock, index) => (
        <MoveRow key={stock.symbol} stock={stock} kind={kind} rank={index + 1} />
      ))}
      {stocks.length === 0 && <p className="hint bm-empty">No covered names on this side yet.</p>}
    </div>
  );
}

function SectorRankList({
  window,
  kind,
  side,
  onOpenSector,
}: {
  window: FlowWindow;
  kind: Institution;
  side: 'buy' | 'sell';
  onOpenSector: (target: SectorDealTarget) => void;
}) {
  const { rows, label } = rankSectors(window, kind, side, 4);
  return (
    <div className={`bm-rank ${side}`}>
      <div className="bm-rank-head">{label}</div>
      {rows.map((sector) => {
        const value = sectorValue(sector, kind);
        return (
          <button
            type="button"
            className="bm-rank-row"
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
            <span className="bm-rank-name" title={sector.name}>
              {sector.name}
              {sector.changePct != null ? (
                <small className={signCls(sector.changePct)}>
                  {sector.changePct > 0 ? '+' : ''}
                  {sector.changePct.toFixed(1)}%
                </small>
              ) : null}
            </span>
            <span className={`bm-rank-value mono ${signCls(value)}`}>{fmtCr(value)}</span>
          </button>
        );
      })}
      {rows.length === 0 && <p className="hint bm-empty">No sector on this side.</p>}
    </div>
  );
}

export default function FiiDiiPanel() {
  const [file, setFile] = useState<FiiDiiFile | null>(null);
  const [activity, setActivity] = useState<InstitutionalActivity | null>(null);
  const [flows, setFlows] = useState<SectorFlowsArtifact | null>(null);
  const [dealTarget, setDealTarget] = useState<SectorDealTarget | null>(null);
  const [windowId, setWindowId] = useState<FlowWindowId>('1w');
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
  const days = useMemo(() => (file ? cashDays(file.days) : []), [file]);

  if (!file || !summary) {
    return (
      <div className="panel bm-panel">
        <div className="dim">{failed ? 'FII / DII flows are not available.' : 'Loading FII / DII cash flows…'}</div>
      </div>
    );
  }

  const latest = summary.latest;
  if (!latest) {
    return (
      <div className="panel bm-panel">
        <div className="dim">The FII / DII file has no sessions yet.</div>
      </div>
    );
  }

  const last5 = days.slice(-5);
  const last20 = days.slice(-20);
  const windows = flows?.windows ?? [];
  const activeWindow = windows.find((item) => item.id === windowId) ?? windows[0] ?? null;
  const quarterLabel = activity
    ? `${activity.from ?? 'Prior quarter'} → ${activity.asOf ?? 'latest quarter'}`
    : 'Latest quarterly filings';

  return (
    <div className="panel bm-panel">
      <section className="bm-block bm-block-first" aria-labelledby="bm-cash-title">
        <div className="bm-block-head">
          <div>
            <h4 id="bm-cash-title">Cash market</h4>
            <p className="bm-sub">Latest session · {latest.fDate}. Net ₹ crore.</p>
          </div>
          <span className="bm-stamp">Updated {formatIst(file.generatedAt)} IST</span>
        </div>
        <div className="bm-cash-grid">
          <div className="bm-cash-cell">
            <span>FII net · {latest.fDate}</span>
            <b className={`mono ${signCls(latest.fiiCash)}`}>{cr(latest.fiiCash)}</b>
            <small>{streakText(summary.fiiStreak)}</small>
          </div>
          <div className="bm-cash-cell">
            <span>DII net · {latest.fDate}</span>
            <b className={`mono ${signCls(latest.diiCash)}`}>{cr(latest.diiCash)}</b>
            <small>{streakText(summary.diiStreak)}</small>
          </div>
          <div className="bm-cash-cell">
            <span>Last 5 sessions · {dayRange(last5)}</span>
            <b className="mono">
              <span className={signCls(summary.fii5d)}>FII {cr(summary.fii5d)}</span>
              {' · '}
              <span className={signCls(summary.dii5d)}>DII {cr(summary.dii5d)}</span>
            </b>
          </div>
          <div className="bm-cash-cell">
            <span>Last 20 sessions · {dayRange(last20)}</span>
            <b className="mono">
              <span className={signCls(summary.fii20d)}>FII {cr(summary.fii20d)}</span>
              {' · '}
              <span className={signCls(summary.dii20d)}>DII {cr(summary.dii20d)}</span>
            </b>
          </div>
        </div>
      </section>

      <section className="bm-block" aria-labelledby="bm-sectors-title">
        <div className="bm-block-head">
          <div>
            <h4 id="bm-sectors-title">Buying and selling by sector</h4>
            <p className="bm-sub">
              Estimated split anchored to the reported market-wide net. Click a sector to see named NSE bulk and
              block deals with date, client, quantity and price.
            </p>
          </div>
          {windows.length ? (
            <div className="bm-window-tabs" role="tablist" aria-label="Sector flow window">
              {windows.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  role="tab"
                  aria-selected={activeWindow?.id === item.id}
                  className={activeWindow?.id === item.id ? 'on' : ''}
                  onClick={() => setWindowId(item.id)}
                >
                  {item.label}
                </button>
              ))}
            </div>
          ) : null}
        </div>

        {activeWindow ? (
          <>
            <div className="bm-window-line">
              <b>{windowRange(activeWindow)}</b>
              <span>
                {activeWindow.sessions} {activeWindow.sessions === 1 ? 'session' : 'sessions'}
              </span>
              <span className="bm-est">Estimated split</span>
              <span className="bm-window-totals">
                FII <b className={signCls(activeWindow.fiiTotalCr)}>{fmtCr(activeWindow.fiiTotalCr)}</b> · DII{' '}
                <b className={signCls(activeWindow.diiTotalCr)}>{fmtCr(activeWindow.diiTotalCr)}</b>
              </span>
            </div>
            <div className="bm-inst-grid">
              {(['fii', 'dii'] as const).map((institution) => {
                const total = institution === 'fii' ? activeWindow.fiiTotalCr : activeWindow.diiTotalCr;
                return (
                  <article className="bm-inst" key={institution}>
                    <header className="bm-inst-head">
                      <b>{institution.toUpperCase()}</b>
                      <span className={`mono ${signCls(total)}`}>{fmtCr(total)}</span>
                    </header>
                    <div className="bm-rank-grid">
                      <SectorRankList window={activeWindow} kind={institution} side="buy" onOpenSector={setDealTarget} />
                      <SectorRankList window={activeWindow} kind={institution} side="sell" onOpenSector={setDealTarget} />
                    </div>
                  </article>
                );
              })}
            </div>
            <p className="bm-note">
              {flows?.note} {flows?.method}
            </p>
          </>
        ) : (
          <p className="hint bm-empty">Sector flow detail is not available right now.</p>
        )}
      </section>

      <section className="bm-block" aria-labelledby="bm-stocks-title">
        <div className="bm-block-head">
          <div>
            <h4 id="bm-stocks-title">Top 5 stocks bought and sold</h4>
            <p className="bm-sub">
              {activity
                ? `Quarterly shareholding change · ${quarterLabel} · ${activity.coverage} covered names · compiled ${formatIst(activity.generatedAt)} IST. Each row compares that company’s two latest filings.`
                : 'Quarterly ownership detail is still building for the liquid universe.'}
            </p>
          </div>
        </div>

        {activity ? (
          <>
            <div className="bm-stock-groups">
              {(['fii', 'dii'] as const).map((institution) => (
                <div className="bm-stock-group" key={institution}>
                  <div className="bm-inst-title">
                    <b>{institution.toUpperCase()}</b>
                    <span className="hint">{quarterLabel}</span>
                  </div>
                  <div className="bm-move-grid">
                    <MoveColumn
                      title="Bought"
                      stocks={topStocks(activity, institution, 'buy', MOVE_LIMIT)}
                      kind={institution}
                      side="buy"
                    />
                    <MoveColumn
                      title="Sold"
                      stocks={topStocks(activity, institution, 'sell', MOVE_LIMIT)}
                      kind={institution}
                      side="sell"
                    />
                  </div>
                </div>
              ))}
            </div>
            <p className="bm-note">{activity.basis}</p>
          </>
        ) : (
          <p className="hint bm-empty">
            The quarterly stock view grows as the nightly Screener.in batch fills the liquid universe. Daily cash flows
            above are unaffected.
          </p>
        )}
      </section>

      <div className="bm-sources">
        Sources: {file.sources.nsdl} · {file.sources.moneycontrol}
        {activity ? ' · quarterly shareholding from Screener.in' : ''}
        {flows?.source.reported ? ' · NSDL sector-wise FPI' : ''} · NSE large deals · updated{' '}
        {formatIst(file.generatedAt)} IST
      </div>

      {activity ? (
        <SectorDealPopup activity={activity} target={dealTarget} onClose={() => setDealTarget(null)} />
      ) : null}
    </div>
  );
}
