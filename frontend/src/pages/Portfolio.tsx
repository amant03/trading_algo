import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { useLive, refreshSymbols, savePortfolioHoldings, loadAnalysis, loadNews } from '../ws';
import { useAuth } from '../auth';
import LivePrice from '../components/LivePrice';
import {
  PortfolioAnalysisModal,
  PortfolioAnalysisSummary,
} from '../components/PortfolioAnalysis';
import { useToast } from '../components/Toasts';
import { fmt, fmtPct, cls } from '../format';
import {
  MAX_PORTFOLIO_NOTES,
  PORTFOLIO_COMPONENTS,
  buildPortfolioView,
  normalizePortfolioSymbol,
  removeHolding,
  upsertHolding,
  validateHoldingInput,
  type PortfolioField,
  type PortfolioHoldingView,
} from '../lib/portfolio';
import { buildPortfolioAnalysis } from '../lib/portfolioAnalysis';
import { buildOverallRanking } from '../lib/overallRanking';
import { SAMPLE_PORTFOLIOS } from '../lib/samplePortfolios';
import { loadTech, peekTechRows } from '../lib/screenData';
import { loadSectorAnalysis, peekSectorAnalysis, type SectorAnalysis } from '../lib/sectorAnalysis';
import { loadCreditRatings, peekCreditRatings, type CreditRatingsFile } from '../lib/creditRatings';
import { loadLongTermShifts, type LongTermShiftStock } from '../lib/longTermShifts';
import type { TechRow } from '../lib/lenses';
import type { Instrument } from '../types';

const MY_PORTFOLIO_ID = 'mine';
const EMPTY_FORM = { symbol: '', quantity: '', avgBuyPrice: '', buyDate: '', notes: '' };

type FormState = typeof EMPTY_FORM;

function money(value: number | null | undefined, digits = 0): string {
  if (value == null || !Number.isFinite(value)) return '—';
  return `₹${fmt(value, digits)}`;
}

function signedMoney(value: number | null | undefined, digits = 0): string {
  if (value == null || !Number.isFinite(value)) return '—';
  const sign = value > 0 ? '+' : value < 0 ? '−' : '';
  return `${sign}₹${fmt(Math.abs(value), digits)}`;
}

function directionClass(value: number | null | undefined): string {
  if (value == null || !Number.isFinite(value) || value === 0) return '';
  return value > 0 ? 'up' : 'down';
}

function scoreTone(score: number | null): string {
  if (score == null) return '';
  if (score >= 58) return 'up';
  if (score >= 45) return 'amber';
  return 'down';
}

function scoreText(score: number | null): string {
  return score == null ? '—' : String(Math.round(score));
}

function formatBuyDate(value: string): string {
  const date = new Date(`${value}T00:00:00`);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
}

export default function Portfolio() {
  const toast = useToast();
  const holdings = useLive((s) => s.portfolio);
  const snapshots = useLive((s) => s.snapshots);
  const fundamentals = useLive((s) => s.fundamentals);
  const instruments = useLive((s) => s.instruments);
  const universe = useLive((s) => s.universe);
  const newsBySymbol = useLive((s) => s.newsBySymbol);
  const user = useAuth((s) => s.user);

  const [techRows, setTechRows] = useState<TechRow[]>(() => peekTechRows() ?? []);
  const [sectorAnalysis, setSectorAnalysis] = useState<SectorAnalysis | null>(() => peekSectorAnalysis());
  const [creditRatings, setCreditRatings] = useState<CreditRatingsFile | null>(() => peekCreditRatings());
  const [scoreReady, setScoreReady] = useState(
    () => peekTechRows() !== null && peekSectorAnalysis() !== null,
  );
  const [longTermBySymbol, setLongTermBySymbol] = useState<Record<string, LongTermShiftStock>>({});

  useEffect(() => {
    let live = true;
    void loadLongTermShifts().then((data) => {
      if (!live || !data) return;
      const map: Record<string, LongTermShiftStock> = {};
      for (const sector of data.sectors ?? []) {
        for (const stock of sector.stocks ?? []) {
          if (stock?.symbol) map[stock.symbol.trim().toUpperCase()] = stock;
        }
      }
      setLongTermBySymbol(map);
    });
    return () => {
      live = false;
    };
  }, []);

  useEffect(() => {
    let live = true;
    void Promise.allSettled([
      loadTech().then((data) => {
        if (live) setTechRows(data.rows ?? []);
      }),
      loadSectorAnalysis().then((data) => {
        if (live) setSectorAnalysis(data);
      }),
      loadCreditRatings().then((data) => {
        if (live) setCreditRatings(data);
      }),
      loadAnalysis(),
      loadNews(),
    ]).then(() => {
      if (live) setScoreReady(true);
    });
    return () => {
      live = false;
    };
  }, []);

  const [form, setForm] = useState<FormState>(EMPTY_FORM);
  const [errors, setErrors] = useState<Partial<Record<PortfolioField, string>>>({});
  const [editing, setEditing] = useState<string | null>(null);
  const [selectedPortfolio, setSelectedPortfolio] = useState<string>(
    () => SAMPLE_PORTFOLIOS[0]?.id ?? MY_PORTFOLIO_ID,
  );
  const [analysisSymbol, setAnalysisSymbol] = useState<string | null>(null);
  const formRef = useRef<HTMLElement>(null);

  const sample = SAMPLE_PORTFOLIOS.find((item) => item.id === selectedPortfolio) ?? null;
  const showingSample = sample != null;
  const activeHoldings = sample ? sample.holdings : holdings;

  const view = useMemo(
    () =>
      buildPortfolioView(activeHoldings, {
        fundamentals,
        techRows,
        sectorAnalysis,
        newsBySymbol,
        creditRatings: creditRatings?.ratings ?? null,
        snapshots,
        instruments,
      }),
    [
      activeHoldings,
      fundamentals,
      techRows,
      sectorAnalysis,
      newsBySymbol,
      creditRatings,
      snapshots,
      instruments,
    ],
  );

  const rows = useMemo(
    () =>
      [...view.holdings].sort(
        (a, b) => b.currentValue - a.currentValue || a.symbol.localeCompare(b.symbol),
      ),
    [view.holdings],
  );

  const hasAnyHoldings = activeHoldings.length > 0;
  const ranking = useMemo(() => {
    if (!scoreReady || !hasAnyHoldings) return [];
    const marketCapBySymbol: Record<string, number> = {};
    for (const item of universe) {
      if (typeof item.mktCap === 'number' && Number.isFinite(item.mktCap)) {
        marketCapBySymbol[item.symbol.toUpperCase()] = item.mktCap;
      }
    }
    for (const item of instruments) {
      if (typeof item.marketCap === 'number' && Number.isFinite(item.marketCap)) {
        marketCapBySymbol[item.symbol.toUpperCase()] = item.marketCap;
      }
    }
    return buildOverallRanking({
      fundamentals,
      techRows: [...techRows],
      sectorAnalysis,
      newsBySymbol,
      creditRatings: creditRatings?.ratings ?? null,
      marketCapBySymbol,
    });
  }, [
    scoreReady,
    hasAnyHoldings,
    fundamentals,
    techRows,
    sectorAnalysis,
    newsBySymbol,
    creditRatings,
    instruments,
    universe,
  ]);

  const analysis = useMemo(
    () =>
      hasAnyHoldings && scoreReady
        ? buildPortfolioAnalysis(view, {
            fundamentals,
            techRows,
            sectorAnalysis,
            newsBySymbol,
            creditRatings: creditRatings?.ratings ?? null,
            instruments,
            universe,
            longTermShifts: longTermBySymbol,
            ranking,
          })
        : null,
    [
      hasAnyHoldings,
      scoreReady,
      view,
      fundamentals,
      techRows,
      sectorAnalysis,
      newsBySymbol,
      creditRatings,
      instruments,
      universe,
      longTermBySymbol,
      ranking,
    ],
  );

  // Union every locally known name for the symbol picker.
  const symbolOptions = useMemo(() => {
    const map = new Map<string, string>();
    for (const item of instruments) map.set(item.symbol, item.name || item.symbol);
    for (const item of universe) map.set(item.symbol, item.name || item.symbol);
    for (const [sym, analysis] of Object.entries(fundamentals)) {
      if (!map.has(sym)) map.set(sym, analysis.name || sym);
    }
    for (const sym of Object.keys(snapshots)) {
      if (!map.has(sym)) map.set(sym, sym);
    }
    const query = form.symbol.trim().toUpperCase();
    return [...map.entries()]
      .filter(([sym, name]) => !query || sym.startsWith(query) || name.toUpperCase().includes(query))
      .slice(0, 40);
  }, [instruments, universe, fundamentals, snapshots, form.symbol]);

  const resetForm = () => {
    setForm(EMPTY_FORM);
    setErrors({});
    setEditing(null);
  };

  const setField = (field: keyof FormState, value: string) => {
    setForm((current) => ({ ...current, [field]: value }));
    if (field in errors) {
      setErrors((current) => {
        const next = { ...current };
        delete next[field as PortfolioField];
        return next;
      });
    }
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const normalized = normalizePortfolioSymbol(form.symbol);
    const previous = holdings.find((item) => item.symbol === (editing ?? normalized));
    const result = validateHoldingInput(
      {
        symbol: form.symbol,
        quantity: form.quantity,
        avgBuyPrice: form.avgBuyPrice,
        buyDate: form.buyDate || null,
        notes: form.notes || null,
      },
      { previous },
    );
    if (!result.ok || !result.holding) {
      setErrors(result.errors);
      return;
    }
    const symbol = result.holding.symbol;
    const base = editing ? removeHolding(holdings, editing) : holdings;
    const existed = base.some((item) => item.symbol === symbol);
    savePortfolioHoldings(upsertHolding(base, result.holding));
    void refreshSymbols([symbol]);
    toast(editing || existed ? `Updated ${symbol}` : `Added ${symbol}`, 'ok');
    resetForm();
  };

  const startEdit = (row: PortfolioHoldingView) => {
    setEditing(row.symbol);
    setErrors({});
    setForm({
      symbol: row.symbol,
      quantity: String(row.holding.quantity),
      avgBuyPrice: String(row.holding.avgBuyPrice),
      buyDate: row.holding.buyDate ?? '',
      notes: row.holding.notes ?? '',
    });
    formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const remove = (symbol: string) => {
    savePortfolioHoldings(removeHolding(holdings, symbol));
    if (editing === symbol) resetForm();
    toast(`Removed ${symbol}`, 'ok');
  };

  const fieldError = (field: PortfolioField) =>
    errors[field] ? (
      <span className="portfolio-field-error" id={`portfolio-${field}-error`}>
        {errors[field]}
      </span>
    ) : null;

  const selectPortfolio = (id: string) => {
    setSelectedPortfolio(id);
    setAnalysisSymbol(null);
    setErrors({});
    if (id !== MY_PORTFOLIO_ID) setEditing(null);
  };

  const analysisItem = analysis && analysisSymbol
    ? analysis.holdings.find((item) => item.symbol === analysisSymbol) ?? null
    : null;

  const hasHoldings = activeHoldings.length > 0;
  const pricedAtCost = rows.filter((row) => row.pricedAtCost).length;
  const pnlTone = directionClass(view.pnl);

  return (
    <div className="portfolio-page">
      <header className="portfolio-head">
        <div>
          <h1>Portfolio</h1>
          <p>
            Record the stocks you already own and see their value, profit or loss, model check and
            detailed analyzer in one place.
          </p>
        </div>
      </header>

      <div className="portfolio-tabs" role="tablist" aria-label="Portfolio selector">
        <button
          type="button"
          role="tab"
          aria-selected={!showingSample}
          className={cls('portfolio-tab', !showingSample && 'active')}
          onClick={() => selectPortfolio(MY_PORTFOLIO_ID)}
        >
          My portfolio <span>{holdings.length}</span>
        </button>
        {SAMPLE_PORTFOLIOS.map((item) => (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={selectedPortfolio === item.id}
            className={cls('portfolio-tab', selectedPortfolio === item.id && 'active')}
            onClick={() => selectPortfolio(item.id)}
          >
            {item.name} <span>{item.holdings.length}</span>
          </button>
        ))}
      </div>
      {sample && (
        <p className="portfolio-sample-note">
          {sample.description}{' '}
          <button type="button" className="linklike" onClick={() => selectPortfolio(MY_PORTFOLIO_ID)}>
            Add or edit your own holdings
          </button>
        </p>
      )}

      {hasHoldings && (
        <section className="panel portfolio-summary" aria-label="Portfolio summary">
          <div className="portfolio-stats">
            <div className="portfolio-stat">
              <span className="portfolio-stat-k">Invested</span>
              <strong className="portfolio-stat-v">{money(view.invested)}</strong>
              <small>
                {rows.length} {rows.length === 1 ? 'holding' : 'holdings'}
              </small>
            </div>
            <div className="portfolio-stat">
              <span className="portfolio-stat-k">Current value</span>
              <strong className="portfolio-stat-v">{money(view.currentValue)}</strong>
              {pricedAtCost > 0 ? (
                <small>
                  {pricedAtCost} valued at cost
                </small>
              ) : (
                <small>At market price</small>
              )}
            </div>
            <div className="portfolio-stat">
              <span className="portfolio-stat-k">Unrealised P&L</span>
              <strong className={cls('portfolio-stat-v', pnlTone)}>{signedMoney(view.pnl)}</strong>
              <small className={pnlTone}>{fmtPct(view.pnlPct)}</small>
            </div>
            <div className="portfolio-stat">
              <span className="portfolio-stat-k">Today</span>
              <strong className={cls('portfolio-stat-v', directionClass(view.dayChange))}>
                {signedMoney(view.dayChange)}
              </strong>
              <small className={directionClass(view.dayChange)}>
                {view.dayChangePct == null ? '—' : fmtPct(view.dayChangePct)}
              </small>
            </div>
          </div>
        </section>
      )}

      {hasHoldings && (
        <section className="panel portfolio-scores" aria-labelledby="portfolio-scores-title">
          <div className="portfolio-section-head">
            <h2 id="portfolio-scores-title">Portfolio model check</h2>
            <p>Value-weighted across holdings with a score</p>
          </div>
          {!scoreReady ? (
            <p className="portfolio-loading">Loading scores…</p>
          ) : (
            <>
              <div className="portfolio-score-main">
                {[
                  {
                    key: 'overall',
                    label: 'Overall',
                    score: view.overall,
                    readout: view.overallLabel,
                  },
                  {
                    key: 'short',
                    label: 'Short term',
                    score: view.shortTerm,
                    readout: view.shortTermLabel,
                  },
                  {
                    key: 'long',
                    label: 'Long term',
                    score: view.longTerm,
                    readout: view.longTermLabel,
                  },
                ].map((item) => (
                  <div key={item.key} className="portfolio-score-block">
                    <span className="portfolio-score-k">{item.label}</span>
                    <span className={cls('portfolio-score-v', scoreTone(item.score))}>
                      {scoreText(item.score)}
                      {item.score != null && <small>/100</small>}
                    </span>
                    <span className="portfolio-score-r">{item.readout}</span>
                  </div>
                ))}
              </div>
              <div className="portfolio-components">
                {PORTFOLIO_COMPONENTS.map((component) => {
                  const score = view.components[component.key];
                  return (
                    <div key={component.key} className="portfolio-component">
                      <span className="portfolio-component-k">
                        {component.label} <small>{component.weight}%</small>
                      </span>
                      <span className={cls('portfolio-component-v', scoreTone(score))}>
                        {scoreText(score)}
                        <small>
                          {view.componentCoverage[component.key]}/{rows.length}
                        </small>
                      </span>
                    </div>
                  );
                })}
              </div>
              {view.scoredHoldings === 0 && (
                <p className="portfolio-score-note">
                  No scored holdings yet. Scores appear once published technical, fundamental and
                  sector data covers your stocks.
                </p>
              )}
              <div className="portfolio-score-foot">
                <span className="portfolio-action-summary">
                  Model check across holdings:
                  <b className="up"> Buy {view.actionCounts.buy}</b>
                  <b className="amber"> Hold {view.actionCounts.hold}</b>
                  <b className="down"> Sell {view.actionCounts.sell}</b>
                </span>
                <p>
                  Model check only, not investment advice. Each holding uses the same score inputs as
                  Stock Insights and the Screener; holdings without a score are read as Hold.
                </p>
              </div>
            </>
          )}
        </section>
      )}

      {analysis && <PortfolioAnalysisSummary analysis={analysis} />}

      {!showingSample && (
      <section className="panel portfolio-form-panel" ref={formRef} aria-labelledby="portfolio-form-title">
        <div className="portfolio-section-head">
          <h2 id="portfolio-form-title">{editing ? `Edit ${editing}` : 'Add a holding'}</h2>
          <p>Quantity and average buy price are required; buy date and notes are optional.</p>
        </div>
        <form className="portfolio-form" onSubmit={submit} noValidate>
          <div className="portfolio-field portfolio-field-symbol">
            <label htmlFor="portfolio-symbol">Symbol</label>
            <input
              id="portfolio-symbol"
              className="input"
              list="portfolio-symbols"
              value={form.symbol}
              placeholder="e.g. RELIANCE"
              autoComplete="off"
              aria-invalid={Boolean(errors.symbol)}
              aria-describedby={errors.symbol ? 'portfolio-symbol-error' : undefined}
              onChange={(event) => setField('symbol', event.target.value.toUpperCase())}
            />
            <datalist id="portfolio-symbols">
              {symbolOptions.map(([sym, name]) => (
                <option key={sym} value={sym}>
                  {name}
                </option>
              ))}
            </datalist>
            {fieldError('symbol')}
          </div>
          <div className="portfolio-field">
            <label htmlFor="portfolio-quantity">Quantity</label>
            <input
              id="portfolio-quantity"
              className="input"
              type="text"
              inputMode="numeric"
              value={form.quantity}
              placeholder="10"
              aria-invalid={Boolean(errors.quantity)}
              aria-describedby={errors.quantity ? 'portfolio-quantity-error' : undefined}
              onChange={(event) => setField('quantity', event.target.value)}
            />
            {fieldError('quantity')}
          </div>
          <div className="portfolio-field">
            <label htmlFor="portfolio-avg">Avg buy price (₹)</label>
            <input
              id="portfolio-avg"
              className="input"
              type="text"
              inputMode="decimal"
              value={form.avgBuyPrice}
              placeholder="1200.50"
              aria-invalid={Boolean(errors.avgBuyPrice)}
              aria-describedby={errors.avgBuyPrice ? 'portfolio-avgBuyPrice-error' : undefined}
              onChange={(event) => setField('avgBuyPrice', event.target.value)}
            />
            {fieldError('avgBuyPrice')}
          </div>
          <div className="portfolio-field">
            <label htmlFor="portfolio-date">
              Buy date <span className="portfolio-optional">optional</span>
            </label>
            <input
              id="portfolio-date"
              className="input"
              type="date"
              value={form.buyDate}
              aria-invalid={Boolean(errors.buyDate)}
              aria-describedby={errors.buyDate ? 'portfolio-buyDate-error' : undefined}
              onChange={(event) => setField('buyDate', event.target.value)}
            />
            {fieldError('buyDate')}
          </div>
          <div className="portfolio-field portfolio-field-notes">
            <label htmlFor="portfolio-notes">
              Notes <span className="portfolio-optional">optional</span>
            </label>
            <input
              id="portfolio-notes"
              className="input"
              type="text"
              value={form.notes}
              maxLength={MAX_PORTFOLIO_NOTES}
              placeholder="Why you own it, target, or a reminder"
              aria-invalid={Boolean(errors.notes)}
              aria-describedby={errors.notes ? 'portfolio-notes-error' : undefined}
              onChange={(event) => setField('notes', event.target.value)}
            />
            {fieldError('notes')}
          </div>
          <div className="portfolio-form-actions">
            <button className="btn primary" type="submit">
              {editing ? 'Save changes' : 'Add holding'}
            </button>
            {editing && (
              <button className="btn" type="button" onClick={resetForm}>
                Cancel
              </button>
            )}
          </div>
        </form>
      </section>
      )}

      {hasHoldings ? (
        <>
          <section className="panel portfolio-holdings" aria-labelledby="portfolio-holdings-title">
            <div className="portfolio-section-head">
              <h2 id="portfolio-holdings-title">Holdings</h2>
              <p>
                {rows.length} {rows.length === 1 ? 'stock' : 'stocks'} · sorted by current value
              </p>
            </div>
            <div className="table-wrap">
              <table className="portfolio-table">
                <thead>
                  <tr>
                    <th>Company</th>
                    <th className="num">Quantity</th>
                    <th className="num">Avg buy</th>
                    <th className="num">Last price</th>
                    <th className="num">Value</th>
                    <th className="num">P&amp;L</th>
                    <th className="num">Short</th>
                    <th className="num">Long</th>
                    <th className="num">Overall</th>
                    <th>Model check</th>
                    <th className="num">
                      <span className="sr-only">Actions</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((row) => {
                    const rowPnlTone = directionClass(row.pnl);
                    return (
                      <tr key={row.symbol}>
                        <td>
                          <div className="portfolio-company">
                            <Link className="portfolio-symbol" to={`/stock/${row.symbol}`}>
                              {row.symbol}
                            </Link>
                            <span className="portfolio-name">{row.name}</span>
                            <span className="portfolio-meta">
                              {[row.sector, row.holding.buyDate ? `Bought ${formatBuyDate(row.holding.buyDate)}` : '']
                                .filter(Boolean)
                                .join(' · ')}
                            </span>
                            {row.holding.notes ? (
                              <span className="portfolio-meta portfolio-note">{row.holding.notes}</span>
                            ) : null}
                          </div>
                        </td>
                        <td className="num">{row.holding.quantity.toLocaleString('en-IN')}</td>
                        <td className="num">{money(row.holding.avgBuyPrice, 2)}</td>
                        <td className="num">
                          {row.price != null ? (
                            <LivePrice
                              quoteKey={row.symbol}
                              price={row.price}
                              live={row.priceIsLive}
                              prefix="₹"
                              digits={2}
                            />
                          ) : (
                            '—'
                          )}
                          {row.pricedAtCost && <span className="portfolio-cell-note">valued at cost</span>}
                        </td>
                        <td className="num">{money(row.currentValue)}</td>
                        <td className="num">
                          <span className={rowPnlTone}>{signedMoney(row.pnl)}</span>
                          <span className={cls('portfolio-cell-note', rowPnlTone)}>
                            {fmtPct(row.pnlPct)}
                          </span>
                        </td>
                        <td className="num">
                          {scoreReady ? (
                            <span className={cls('portfolio-score-num', scoreTone(row.shortTerm))}>
                              {scoreText(row.shortTerm)}
                            </span>
                          ) : (
                            '…'
                          )}
                        </td>
                        <td className="num">
                          {scoreReady ? (
                            <span className={cls('portfolio-score-num', scoreTone(row.longTerm))}>
                              {scoreText(row.longTerm)}
                            </span>
                          ) : (
                            '…'
                          )}
                        </td>
                        <td className="num">
                          {scoreReady ? (
                            <>
                              <span className={cls('portfolio-score-num', scoreTone(row.overall))}>
                                {scoreText(row.overall)}
                              </span>
                              <span className="portfolio-cell-note">{row.overallLabel}</span>
                            </>
                          ) : (
                            '…'
                          )}
                        </td>
                        <td>
                          {scoreReady ? (
                            <>
                              <span
                                className={cls(
                                  'portfolio-action',
                                  row.action === 'Buy'
                                    ? 'up'
                                    : row.action === 'Sell'
                                      ? 'down'
                                      : 'amber',
                                )}
                              >
                                {row.action}
                              </span>
                              <span className="portfolio-reason">{row.actionReason}</span>
                            </>
                          ) : (
                            <span className="portfolio-cell-note">Loading…</span>
                          )}
                        </td>
                        <td className="portfolio-row-actions">
                          <button
                            type="button"
                            className="portfolio-link-btn"
                            onClick={() => setAnalysisSymbol(row.symbol)}
                            disabled={!analysis}
                            aria-label={`Analysis for ${row.symbol}`}
                            aria-haspopup="dialog"
                          >
                            Analysis
                          </button>
                          {!showingSample && (
                            <>
                              <button
                                type="button"
                                className="portfolio-link-btn"
                                onClick={() => startEdit(row)}
                                aria-label={`Edit ${row.symbol} holding`}
                              >
                                Edit
                              </button>
                              <button
                                type="button"
                                className="portfolio-link-btn danger"
                                onClick={() => remove(row.symbol)}
                                aria-label={`Remove ${row.symbol} from portfolio`}
                              >
                                Remove
                              </button>
                            </>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <p className="portfolio-footnote">
              {showingSample
                ? 'Permanent sample portfolio 1 — read-only and visible to every profile. Prices and scores update when market data is available. Switch to My portfolio to track your own holdings.'
                : user
                  ? `Prices update when market data is available. Holdings are saved to ${user.displayName}'s profile in this browser.`
                  : 'Prices update when market data is available. Holdings are saved on this device. Create a profile to keep a separate portfolio for each person.'}
            </p>
          </section>

          <section className="panel portfolio-alloc" aria-labelledby="portfolio-alloc-title">
            <div className="portfolio-section-head">
              <h2 id="portfolio-alloc-title">Sector allocation</h2>
              <p>Share of current value</p>
            </div>
            <ul className="portfolio-alloc-list">
              {view.sectors.map((sector) => (
                <li key={sector.sector} className="portfolio-alloc-row">
                  <span className="portfolio-alloc-name">{sector.sector}</span>
                  <span className="portfolio-alloc-track" aria-hidden="true">
                    <span
                      className="portfolio-alloc-fill"
                      style={{ width: `${Math.max(1.5, sector.weightPct)}%` }}
                    />
                  </span>
                  <span className="portfolio-alloc-pct">{sector.weightPct.toFixed(1)}%</span>
                  <span className="portfolio-alloc-val">{money(sector.value)}</span>
                </li>
              ))}
            </ul>
          </section>
        </>
      ) : (
        <section className="panel portfolio-empty" aria-labelledby="portfolio-empty-title">
          <h2 id="portfolio-empty-title">No holdings yet</h2>
          <p>Add a holding above to track its value, P&amp;L and model check.</p>
        </section>
      )}

      <PortfolioAnalysisModal
        open={analysisItem != null}
        onClose={() => setAnalysisSymbol(null)}
        item={analysisItem}
      />
    </div>
  );
}
