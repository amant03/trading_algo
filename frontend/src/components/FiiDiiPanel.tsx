import { useEffect, useMemo, useState } from 'react';
import StockLink from './StockLink';
import SectorDealPopup from './SectorDealPopup';
import {
  cashDays,
  formatIst,
  loadFiiDii,
  summarizeFlows,
  type FiiDiiFile,
  type FlowDay,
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
import {
  dealDate,
  fmtQty as fmtDealQty,
  fmtValue as fmtDealValue,
  loadNamedDeals,
  type NamedDealsArtifact,
  type SectorDealTarget,
} from '../lib/namedDeals';
import { pageDeals, selectNamedDeals } from '../lib/institutionalDeals';
import { fundPageHref, isMutualFundName } from '../lib/funds';

const MOVE_LIMIT = 5;
const SECTOR_LIMIT = 3;
const DEAL_PAGE_SIZE = 8;

const signCls = (n: number | null | undefined): string => (n == null ? '' : n > 0 ? 'up' : n < 0 ? 'down' : '');

/** Page numbers for the pager: first, last and current±1, gaps as '…'. */
function pageList(current: number, total: number): (number | '…')[] {
  const wanted = [...new Set([1, total, current - 1, current, current + 1])]
    .filter((page) => page >= 1 && page <= total)
    .sort((a, b) => a - b);
  const out: (number | '…')[] = [];
  let prev = 0;
  for (const page of wanted) {
    if (page - prev > 1) out.push('…');
    out.push(page);
    prev = page;
  }
  return out;
}

function dayRange(days: FlowDay[], short = false): string {
  if (!days.length) return '—';
  const first = days[0].date;
  const last = days[days.length - 1].date;
  if (first === last) return short ? shortDate(last) : flowDate(last);
  return short ? `${shortDate(first)} to ${shortDate(last)}` : `${shortDate(first)} to ${flowDate(last)}`;
}

function CashRow({ label, fii, dii }: { label: string; fii: number | null; dii: number | null }) {
  return (
    <div className="bm-cash-row">
      <span>{label}</span>
      <div className="bm-cash-values">
        <b className={`mono ${signCls(fii)}`}>FII {fmtCr(fii)}</b>
        <b className={`mono ${signCls(dii)}`}>DII {fmtCr(dii)}</b>
      </div>
    </div>
  );
}

function MoveRow({ stock, kind, rank }: { stock: InstitutionalStock; kind: Institution; rank: number }) {
  const value = kind === 'fii' ? stock.fiiValueCr : stock.diiValueCr;
  const delta = kind === 'fii' ? stock.fiiDeltaPp : stock.diiDeltaPp;
  const qty = kind === 'fii' ? stock.fiiQty : stock.diiQty;
  return (
    <StockLink className="bm-move" symbol={stock.symbol}>
      <span className="bm-move-rank mono">{rank}</span>
      <span className="bm-move-id">
        <b>{stock.symbol}</b>
        <small>{stock.name}</small>
      </span>
      <span className="bm-move-value">
        <b className={signCls(value)}>{fmtCr(value)}</b>
        <small className="mono">{fmtQty(qty)} · {fmtPp(delta)}</small>
      </span>
    </StockLink>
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
  limit,
  onOpenSector,
}: {
  window: FlowWindow;
  kind: Institution;
  side: 'buy' | 'sell';
  limit: number;
  onOpenSector: (target: SectorDealTarget) => void;
}) {
  const { rows, label, side: effectiveSide } = rankSectors(window, kind, side, limit);
  return (
    <div className={`bm-rank ${effectiveSide}`}>
      <div className="bm-rank-head">{label}</div>
      {rows.map((sector) => {
        const value = sectorValue(sector, kind);
        return (
          <button
            type="button"
            className="bm-rank-row"
            key={sector.slug}
            title={`Open named ${kind.toUpperCase()} ${effectiveSide === 'buy' ? 'buy' : 'sell'} deals in ${sector.name}`}
            onClick={() =>
              onOpenSector({
                sectorSlug: sector.slug,
                kind,
                side: effectiveSide,
                context: `${window.label} · ${windowRange(window)}`,
              })
            }
          >
            <span className="bm-rank-name" title={sector.name}>
              {sector.name}
              {sector.changePct != null ? (
                <small className={signCls(sector.changePct)} title="Price change over the window">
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
  const [deals, setDeals] = useState<NamedDealsArtifact | null>(null);
  const [dealsLoaded, setDealsLoaded] = useState(false);
  const [dealTarget, setDealTarget] = useState<SectorDealTarget | null>(null);
  const [windowId, setWindowId] = useState<FlowWindowId>('1w');
  const [stockView, setStockView] = useState<'daily' | 'quarterly'>('daily');
  const [inst, setInst] = useState<Institution>('fii');
  const [dealSide, setDealSide] = useState<MoveSide>('buy');
  const [dealPage, setDealPage] = useState(1);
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
    loadNamedDeals()
      .then((data) => {
        if (!live) return;
        setDeals(data);
        setDealsLoaded(true);
      })
      .catch(() => {
        if (live) setDealsLoaded(true);
      });
    return () => {
      live = false;
    };
  }, []);

  const summary = useMemo(() => (file ? summarizeFlows(file) : null), [file]);
  const days = useMemo(() => (file ? cashDays(file.days) : []), [file]);
  const dealSelection = useMemo(
    () => selectNamedDeals(deals, inst, dealSide, 5),
    [deals, inst, dealSide],
  );
  const pagedDeals = useMemo(
    () => pageDeals(dealSelection.deals, dealPage, DEAL_PAGE_SIZE),
    [dealSelection.deals, dealPage],
  );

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
    ? `${activity.from ?? 'Prior quarter'} to ${activity.asOf ?? 'latest quarter'}`
    : 'Latest quarterly filings';
  const sideLabel = dealSide === 'buy' ? 'Bought' : 'Sold';
  const dealWindow = (() => {
    const { from, to } = dealSelection.window;
    if (!from || !to) return 'Latest sessions';
    return from === to ? shortDate(to) : `${shortDate(from)} to ${shortDate(to)}`;
  })();

  return (
    <div className="panel bm-panel">
      <section className="bm-block bm-block-first" aria-labelledby="bm-cash-title">
        <div className="bm-block-head">
          <div>
            <h4 id="bm-cash-title">Cash market</h4>
          </div>
          <span className="bm-stamp">
            Net ₹ crore · {latest.fDate} · updated {formatIst(file.generatedAt)} IST
          </span>
        </div>
        <div className="bm-cash-list">
          <CashRow label={`Latest session · ${latest.fDate}`} fii={latest.fiiCash} dii={latest.diiCash} />
          <CashRow label={`Last 5 sessions · ${dayRange(last5, true)}`} fii={summary.fii5d} dii={summary.dii5d} />
          <CashRow label={`Last 20 sessions · ${dayRange(last20, true)}`} fii={summary.fii20d} dii={summary.dii20d} />
        </div>
      </section>

      <section className="bm-block" aria-labelledby="bm-sectors-title">
        <div className="bm-block-head">
          <div>
            <h4 id="bm-sectors-title">By sector</h4>
            <p className="bm-sub">
              Model split of the cash net. Percentages show price change over the window, not flow. Click a sector
              for named NSE deals.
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
                      <SectorRankList
                        window={activeWindow}
                        kind={institution}
                        side="buy"
                        limit={SECTOR_LIMIT}
                        onOpenSector={setDealTarget}
                      />
                      <SectorRankList
                        window={activeWindow}
                        kind={institution}
                        side="sell"
                        limit={SECTOR_LIMIT}
                        onOpenSector={setDealTarget}
                      />
                    </div>
                  </article>
                );
              })}
            </div>
          </>
        ) : (
          <p className="hint bm-empty">Sector flow detail is not available right now.</p>
        )}
      </section>

      <section className="bm-block" aria-labelledby="bm-stocks-title">
        <div className="bm-block-head">
          <div>
            <h4 id="bm-stocks-title">Stocks bought and sold</h4>
            <p className="bm-sub">Daily named NSE large deals. Quarterly FII/DII holding changes after filings.</p>
          </div>
          <div className="bm-window-tabs" role="tablist" aria-label="Stock view">
            <button
              type="button"
              role="tab"
              aria-selected={stockView === 'daily'}
              className={stockView === 'daily' ? 'on' : ''}
              onClick={() => {
                setStockView('daily');
                setDealPage(1);
              }}
            >
              Daily deals
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={stockView === 'quarterly'}
              className={stockView === 'quarterly' ? 'on' : ''}
              onClick={() => {
                setStockView('quarterly');
                setDealPage(1);
              }}
            >
              Quarterly holdings
            </button>
          </div>
        </div>

        <div className="bm-stock-controls">
          <div className="bm-window-tabs" role="tablist" aria-label="Institution">
            {(['fii', 'dii'] as const).map((option) => (
              <button
                key={option}
                type="button"
                role="tab"
                aria-selected={inst === option}
                className={inst === option ? 'on' : ''}
                onClick={() => {
                  setInst(option);
                  setDealPage(1);
                }}
              >
                {option.toUpperCase()}
              </button>
            ))}
          </div>
          {stockView === 'daily' ? (
            <div className="bm-window-tabs" role="tablist" aria-label="Deal side">
              {(['buy', 'sell'] as const).map((option) => (
                <button
                  key={option}
                  type="button"
                  role="tab"
                  aria-selected={dealSide === option}
                  className={dealSide === option ? 'on' : ''}
                  onClick={() => {
                    setDealSide(option);
                    setDealPage(1);
                  }}
                >
                  {option === 'buy' ? 'Bought' : 'Sold'}
                </button>
              ))}
            </div>
          ) : null}
          <span className="bm-stock-meta">
            {stockView === 'daily' ? dealWindow : quarterLabel}
          </span>
        </div>

        {stockView === 'daily' ? (
          !dealsLoaded ? (
            <p className="hint bm-empty">Loading named NSE deals…</p>
          ) : !deals ? (
            <p className="hint bm-empty">Named NSE deals are not available right now.</p>
          ) : dealSelection.deals.length === 0 ? (
            <p className="hint bm-empty">
              No {inst.toUpperCase()} {sideLabel.toLowerCase()} bulk or block deal in {dealWindow}.
            </p>
          ) : (
            <>
              <p className="bm-deals-line">
                <span>
                  <b>
                    {inst.toUpperCase()} {sideLabel.toLowerCase()}
                  </b>{' '}
                  · {dealSelection.totalCount} {dealSelection.totalCount === 1 ? 'deal' : 'deals'} ·{' '}
                  {fmtDealValue(dealSelection.totalValueCr)}
                </span>
                <span>
                  Showing {pagedDeals.from}–{pagedDeals.to} of {dealSelection.totalCount} · newest first
                </span>
              </p>
              <div className="bm-deals-wrap">
                <table className="bm-deals-table">
                  <thead>
                    <tr>
                      <th>Date</th>
                      <th>Stock</th>
                      <th>Client</th>
                      <th className="num">Qty</th>
                      <th className="num">Price</th>
                      <th className="num">Value</th>
                    </tr>
                  </thead>
                  <tbody>
                    {pagedDeals.rows.map((deal, index) => (
                      <tr key={`${deal.symbol}-${deal.date}-${deal.client}-${deal.side}-${index}`}>
                        <td className="mono">{dealDate(deal.date)}</td>
                        <td>
                          <StockLink symbol={deal.symbol}>{deal.symbol}</StockLink>
                        </td>
                        <td className="client" title={deal.client}>
                          {deal.category === 'DII' && isMutualFundName(deal.client) ? (
                            <a
                              href={fundPageHref({ symbol: deal.symbol, amc: deal.client })}
                              target="_blank"
                              rel="noopener noreferrer"
                              title="Open mutual fund details in a new tab"
                            >
                              {deal.client}
                            </a>
                          ) : (
                            deal.client
                          )}
                        </td>
                        <td className="num mono">{fmtDealQty(deal.qty)}</td>
                        <td className="num mono">
                          ₹{deal.price.toLocaleString('en-IN', { maximumFractionDigits: 2 })}
                        </td>
                        <td className="num mono">{fmtDealValue(deal.valueCr)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {pagedDeals.pageCount > 1 ? (
                <nav className="bm-deals-pager" aria-label="Deal pages">
                  <span className="bm-deals-pager-info">
                    Page {pagedDeals.page} of {pagedDeals.pageCount}
                  </span>
                  <button
                    type="button"
                    className="bm-pager-btn"
                    disabled={pagedDeals.page <= 1}
                    onClick={() => setDealPage(pagedDeals.page - 1)}
                  >
                    Previous
                  </button>
                  {pageList(pagedDeals.page, pagedDeals.pageCount).map((page, index) =>
                    page === '…' ? (
                      <span key={`gap-${index}`} className="bm-pager-gap" aria-hidden="true">
                        …
                      </span>
                    ) : (
                      <button
                        key={page}
                        type="button"
                        className={`bm-pager-btn${page === pagedDeals.page ? ' on' : ''}`}
                        aria-current={page === pagedDeals.page ? 'page' : undefined}
                        aria-label={`Page ${page}`}
                        onClick={() => setDealPage(page)}
                      >
                        {page}
                      </button>
                    ),
                  )}
                  <button
                    type="button"
                    className="bm-pager-btn"
                    disabled={pagedDeals.page >= pagedDeals.pageCount}
                    onClick={() => setDealPage(pagedDeals.page + 1)}
                  >
                    Next
                  </button>
                </nav>
              ) : null}
              <p className="bm-note">
                NSE bulk/block deals only, after the close; FII/DII label inferred from client name. Not full daily
                holdings.
              </p>
            </>
          )
        ) : activity ? (
          <>
            <div className="bm-move-grid">
              <MoveColumn
                title="Bought"
                stocks={topStocks(activity, inst, 'buy', MOVE_LIMIT)}
                kind={inst}
                side="buy"
              />
              <MoveColumn
                title="Sold"
                stocks={topStocks(activity, inst, 'sell', MOVE_LIMIT)}
                kind={inst}
                side="sell"
              />
            </div>
            <p className="bm-note">
              Quarterly filings · {activity.coverage} stocks · compiled {formatIst(activity.generatedAt)} IST. Full
              change per stock is on its stock page.
            </p>
          </>
        ) : (
          <p className="hint bm-empty">Quarterly ownership detail is still building.</p>
        )}
      </section>

      <details className="bm-method">
        <summary>Method and sources</summary>
        <div className="bm-method-body">
          {flows ? (
            <p>
              {flows.note} {flows.method}
            </p>
          ) : null}
          <p>
            Sources: {file.sources.nsdl} · {file.sources.moneycontrol} · NSE bulk/block deals
            {activity ? ' · Screener quarterly shareholding' : ''}
            {flows?.source.reported ? ' · NSDL fortnightly sector FPI' : ''}. Updated{' '}
            {formatIst(file.generatedAt)} IST.
          </p>
        </div>
      </details>

      {activity ? (
        <SectorDealPopup activity={activity} target={dealTarget} onClose={() => setDealTarget(null)} />
      ) : null}
    </div>
  );
}
