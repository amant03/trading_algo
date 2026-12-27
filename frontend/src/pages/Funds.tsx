import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  cleanSchemeQuery,
  fundPageHref,
  loadFundDetails,
  matchesAmc,
  mutualFundHolders,
  type FundSchemeDetails,
} from '../lib/funds';
import {
  fmtPp,
  loadInstitutionalActivity,
  stockActivity,
  type InstitutionalStock,
} from '../lib/institutionalActivity';
import {
  formatPct,
  loadOwnership,
  loadShareholding,
  type OwnershipInvestor,
  type OwnershipSnapshot,
  type ShareholdingRow,
} from '../lib/shareholding';

function estValueCr(pct: number | null, marketCapCr: number | null): number | null {
  if (pct === null || marketCapCr === null) return null;
  return (pct / 100) * marketCapCr;
}

function fmtEstimate(value: number | null): string {
  if (value === null) return '—';
  if (value >= 1000) return `≈ ₹${value.toLocaleString('en-IN', { maximumFractionDigits: 0 })} cr`;
  return `≈ ₹${value.toLocaleString('en-IN', { maximumFractionDigits: 1 })} cr`;
}

function holderStatus(holder: OwnershipInvestor): { label: string; tone: 'up' | 'down' | 'flat' } {
  if (holder.deltaPp !== null && holder.deltaPp > 0.005) return { label: 'Bought', tone: 'up' };
  if (holder.deltaPp !== null && holder.deltaPp < -0.005) return { label: 'Sold', tone: 'down' };
  if (holder.deltaPp !== null) return { label: 'Unchanged', tone: 'flat' };
  if (holder.latest === null && holder.previous !== null) return { label: 'Below 1% now', tone: 'flat' };
  return { label: 'Disclosed', tone: 'flat' };
}

function SchemeRow({
  holder,
  selected,
  latestLabel,
  marketCapCr,
  onSelect,
}: {
  holder: OwnershipInvestor;
  selected: boolean;
  latestLabel: string;
  marketCapCr: number | null;
  onSelect: () => void;
}) {
  const status = holderStatus(holder);
  const estimate = estValueCr(holder.latest, marketCapCr);
  return (
    <tr className={selected ? 'on' : undefined}>
      <td>
        <button type="button" className="mf-scheme-btn" onClick={onSelect} aria-pressed={selected}>
          <span>{holder.name}</span>
          <small>
            {latestLabel} holder · {status.label}
          </small>
        </button>
      </td>
      <td className="num mono">{holder.latest !== null ? formatPct(holder.latest) : '—'}</td>
      <td className={`num mono ${status.tone === 'up' ? 'up' : status.tone === 'down' ? 'down' : ''}`}>
        {holder.deltaPp !== null ? fmtPp(holder.deltaPp) : holder.previous !== null ? 'Exited' : '—'}
      </td>
      <td className="num mono">{fmtEstimate(estimate)}</td>
    </tr>
  );
}

function FundDetail({
  holder,
  details,
  state,
  latestLabel,
  previousLabel,
  marketCapCr,
  companySymbol,
}: {
  holder: OwnershipInvestor | null;
  details: FundSchemeDetails | null;
  state: 'idle' | 'loading' | 'ready' | 'missing';
  latestLabel: string;
  previousLabel: string | null;
  marketCapCr: number | null;
  companySymbol: string;
}) {
  if (!holder) {
    return <p className="hint mf-empty">Pick a scheme to see its AUM, portfolio holdings and other details.</p>;
  }
  const status = holderStatus(holder);
  const estimate = estValueCr(holder.latest, marketCapCr);
  return (
    <div className="mf-detail-body">
      <div className="mf-detail-holding">
        <div>
          <span className="mf-k">Holding in {companySymbol}</span>
          <b className="mf-holding-value">{holder.latest !== null ? formatPct(holder.latest) : '—'}</b>
        </div>
        <div className="mf-holding-meta">
          <span>
            {previousLabel ?? 'Prior quarter'} to {latestLabel}
          </span>
          <b className={status.tone === 'up' ? 'up' : status.tone === 'down' ? 'down' : 'muted'}>
            {holder.deltaPp !== null ? `${status.label} · ${fmtPp(holder.deltaPp)}` : status.label}
          </b>
          <span>Estimated stake value {fmtEstimate(estimate)}</span>
        </div>
      </div>

      {state === 'loading' ? (
        <p className="hint mf-empty">Loading AMFI scheme details…</p>
      ) : state === 'missing' || !details ? (
        <p className="hint mf-empty">
          Could not match “{cleanSchemeQuery(holder.name)}” in the AMFI scheme feed right now. The quarterly holding
          above still comes from the company filing.
        </p>
      ) : (
        <>
          <dl className="mf-kpis">
            <div>
              <dt>Fund AUM</dt>
              <dd>
                {details.aumCr !== null
                  ? `₹${details.aumCr.toLocaleString('en-IN', { maximumFractionDigits: 1 })} cr`
                  : '—'}
              </dd>
              {details.aumDate ? <small>AMFI · {details.aumDate}</small> : null}
            </div>
            <div>
              <dt>Expense ratio</dt>
              <dd>
                {details.expenseRegular !== null || details.expenseDirect !== null
                  ? `${details.expenseRegular !== null ? `${details.expenseRegular.toFixed(2)}% regular` : ''}${
                      details.expenseRegular !== null && details.expenseDirect !== null ? ' · ' : ''
                    }${details.expenseDirect !== null ? `${details.expenseDirect.toFixed(2)}% direct` : ''}`
                  : '—'}
              </dd>
              {details.terDate ? <small>TER date · {details.terDate}</small> : null}
            </div>
            <div>
              <dt>Category</dt>
              <dd>{details.category ?? details.categoryGroup ?? '—'}</dd>
              {details.plan ? <small>{details.plan} plan</small> : null}
            </div>
            <div>
              <dt>Riskometer</dt>
              <dd>{details.riskometer ?? '—'}</dd>
              {details.benchmark ? <small>Benchmark · {details.benchmark}</small> : null}
            </div>
          </dl>

          <div className="mf-detail-meta">
            <span>
              <b>AMC:</b> {details.amc ?? '—'}
            </span>
            <span>
              <b>Scheme:</b> {details.schemeName}
            </span>
            <span>
              <b>Inception:</b> {details.allotmentDate ?? '—'}
            </span>
            <span>
              <b>Code:</b> {details.schemeCode}
            </span>
          </div>

          {details.managers.length ? (
            <div className="mf-managers">
              <span className="mf-k">Fund managers</span>
              <ul>
                {details.managers.map((manager) => (
                  <li key={`${manager.name}-${manager.since ?? ''}`}>
                    <b>{manager.name}</b>
                    {manager.role ? ` · ${manager.role}` : ''}
                    {manager.since ? ` · since ${manager.since}` : ''}
                  </li>
                ))}
              </ul>
            </div>
          ) : null}

          <div className="mf-portfolio">
            <div className="mf-portfolio-head">
              <span className="mf-k">Portfolio holdings</span>
              <small>
                {details.holdings.length
                  ? `Top ${details.holdings.length} equity holdings · ${details.holdingsMonth ?? 'latest month'}`
                  : 'Not available for this scheme in our monthly holdings feed'}
              </small>
            </div>
            {details.holdings.length ? (
              <div className="mf-holdings-wrap">
                <table className="mf-holdings-table">
                  <thead>
                    <tr>
                      <th>Stock</th>
                      <th className="num">Weight</th>
                      <th className="num">Value</th>
                    </tr>
                  </thead>
                  <tbody>
                    {details.holdings.map((holding) => (
                      <tr key={`${holding.symbol ?? holding.name}-${holding.pct}`}>
                        <td>
                          {holding.symbol ? (
                            <Link to={`/stock/${holding.symbol}`}>{holding.symbol}</Link>
                          ) : (
                            holding.symbol
                          )}
                          <small>{holding.name}</small>
                        </td>
                        <td className={`num mono${holding.symbol === companySymbol ? ' on' : ''}`}>
                          {holding.pct.toFixed(2)}%
                        </td>
                        <td className="num mono">
                          {holding.valueCr !== null
                            ? `₹${holding.valueCr.toLocaleString('en-IN', { maximumFractionDigits: 1 })} cr`
                            : '—'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : null}
          </div>

          <p className="mf-source">
            {details.source} · fetched {details.fetchedAt.slice(0, 10)}. AUM is fund-level across plans; expense ratios
            are plan-level. Holdings are the scheme’s disclosed portfolio, estimated values are stake × market cap.
          </p>
        </>
      )}
    </div>
  );
}

export default function Funds() {
  const [params] = useSearchParams();
  const symbol = (params.get('symbol') ?? '').trim().toUpperCase();
  const fundParam = (params.get('fund') ?? '').trim();
  const amcParam = (params.get('amc') ?? '').trim();

  const [ownership, setOwnership] = useState<OwnershipSnapshot | null>(null);
  const [stock, setStock] = useState<InstitutionalStock | null>(null);
  const [shareRow, setShareRow] = useState<ShareholdingRow | null>(null);
  const [state, setState] = useState<'idle' | 'loading' | 'ready' | 'missing'>('idle');
  const [selectedName, setSelectedName] = useState('');
  const [details, setDetails] = useState<FundSchemeDetails | null>(null);
  const [detailState, setDetailState] = useState<'idle' | 'loading' | 'ready' | 'missing'>('idle');

  useEffect(() => {
    if (!symbol) {
      setOwnership(null);
      setState('idle');
      return;
    }
    let live = true;
    setState('loading');
    setOwnership(null);
    setStock(null);
    setShareRow(null);
    loadOwnership(symbol)
      .then((result) => {
        if (!live) return;
        setOwnership(result);
        setState(result ? 'ready' : 'missing');
      })
      .catch(() => {
        if (live) setState('missing');
      });
    loadInstitutionalActivity()
      .then((artifact) => {
        if (live) setStock(stockActivity(artifact, symbol));
      })
      .catch(() => {
        if (live) setStock(null);
      });
    loadShareholding(symbol)
      .then((row) => {
        if (live) setShareRow(row);
      })
      .catch(() => {
        if (live) setShareRow(null);
      });
    return () => {
      live = false;
    };
  }, [symbol]);

  const allFunds = useMemo(() => mutualFundHolders(ownership), [ownership]);
  const funds = useMemo(() => allFunds.filter((holder) => matchesAmc(holder.name, amcParam)), [allFunds, amcParam]);

  useEffect(() => {
    setSelectedName((current) => {
      if (current && funds.some((holder) => holder.name === current)) return current;
      if (fundParam) {
        const wanted = fundParam.toLowerCase();
        const exact = funds.find((holder) => holder.name.toLowerCase() === wanted);
        if (exact) return exact.name;
        const partial = funds.find(
          (holder) =>
            holder.name.toLowerCase().includes(wanted) || wanted.includes(holder.name.toLowerCase()),
        );
        if (partial) return partial.name;
      }
      return funds[0]?.name ?? '';
    });
  }, [funds, fundParam]);

  useEffect(() => {
    if (!selectedName) {
      setDetails(null);
      setDetailState('idle');
      return;
    }
    let live = true;
    setDetails(null);
    setDetailState('loading');
    loadFundDetails(selectedName)
      .then((result) => {
        if (!live) return;
        setDetails(result);
        setDetailState(result ? 'ready' : 'missing');
      })
      .catch(() => {
        if (!live) return;
        setDetails(null);
        setDetailState('missing');
      });
    return () => {
      live = false;
    };
  }, [selectedName]);

  const activeHolder = funds.find((holder) => holder.name === selectedName) ?? null;
  const latestLabel = ownership?.quarters[ownership.quarters.length - 1]?.label ?? ownership?.asOf ?? 'latest filing';
  const previousLabel =
    ownership && ownership.quarters.length >= 2 ? ownership.quarters[ownership.quarters.length - 2]?.label ?? null : null;
  const marketCapCr = stock?.marketCapCr ?? shareRow?.ratios?.marketCapCr ?? null;
  const combinedHolding = funds.reduce((sum, holder) => sum + (holder.latest ?? 0), 0);
  const combinedDelta = funds.reduce((sum, holder) => sum + (holder.deltaPp ?? 0), 0);

  if (!symbol) {
    return (
      <div className="mf-page">
        <header className="mf-head">
          <div>
            <h1>Mutual funds</h1>
            <p>
              Open this page from a stock’s shareholding section or from an FII/DII named deal to see the mutual funds
              invested in that company.
            </p>
          </div>
        </header>
        <section className="mf-panel">
          <p className="hint mf-empty">No company selected.</p>
        </section>
      </div>
    );
  }

  return (
    <div className="mf-page">
      <header className="mf-head">
        <div>
          <span className="mf-kicker">Institutional holdings</span>
          <h1>
            Mutual funds holding {symbol}
            <small>{latestLabel} quarterly filing</small>
          </h1>
          <p>
            Mutual-fund schemes and ETFs disclosed as DII holders (≥1% of the company), with scheme AUM, portfolio
            holdings and fund details. Use the stock page for the full FII/DII ownership trend.
          </p>
        </div>
        <div className="mf-head-links">
          <Link to={`/stock/${symbol}`}>Open {symbol} stock page</Link>
          {amcParam ? (
            <a href={fundPageHref({ symbol, fund: selectedName })}>
              Fund house filter: {amcParam} · clear
            </a>
          ) : null}
        </div>
      </header>

      {state === 'loading' ? (
        <section className="mf-panel">
          <p className="hint mf-empty">Loading institutional holders for {symbol}…</p>
        </section>
      ) : state === 'missing' || !ownership ? (
        <section className="mf-panel">
          <p className="hint mf-empty">Shareholding and mutual-fund holder data is not available for {symbol} yet.</p>
        </section>
      ) : (
        <>
          <section className="mf-summary">
            <div>
              <span className="mf-k">Disclosed mutual funds</span>
              <b>{funds.length}</b>
            </div>
            <div>
              <span className="mf-k">Combined stake in {symbol}</span>
              <b>{formatPct(combinedHolding)}</b>
            </div>
            <div>
              <span className="mf-k">Quarter change</span>
              <b className={combinedDelta > 0.005 ? 'up' : combinedDelta < -0.005 ? 'down' : ''}>
                {fmtPp(combinedDelta)}
              </b>
            </div>
            <div>
              <span className="mf-k">Market cap base</span>
              <b>{marketCapCr !== null ? `₹${marketCapCr.toLocaleString('en-IN', { maximumFractionDigits: 0 })} cr` : '—'}</b>
            </div>
          </section>

          <div className="mf-layout">
            <section className="mf-panel mf-list-panel">
              <div className="mf-panel-head">
                <h2>Schemes holding {symbol}</h2>
                <span>
                  {funds.length} of {allFunds.length} disclosed fund holders
                </span>
              </div>
              {funds.length === 0 ? (
                <p className="hint mf-empty">
                  {amcParam
                    ? `No mutual-fund scheme from ${amcParam} disclosed a ≥1% holding in ${symbol} in ${latestLabel}. Named NSE deals can still exist without crossing the filing threshold.`
                    : `No mutual-fund scheme disclosed a ≥1% holding in ${symbol} in ${latestLabel}.`}
                </p>
              ) : (
                <div className="mf-table-wrap">
                  <table className="mf-table">
                    <thead>
                      <tr>
                        <th>Scheme</th>
                        <th className="num">{latestLabel}</th>
                        <th className="num">QoQ</th>
                        <th className="num">Stake value</th>
                      </tr>
                    </thead>
                    <tbody>
                      {funds.map((holder) => (
                        <SchemeRow
                          key={holder.name}
                          holder={holder}
                          selected={holder.name === selectedName}
                          latestLabel={latestLabel}
                          marketCapCr={marketCapCr}
                          onSelect={() => setSelectedName(holder.name)}
                        />
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
              <p className="mf-note">
                Source: quarterly shareholding disclosures via Screener.in. Only holders at or above 1% are named;
                small or newly exited positions can be absent. Stake value is an estimate at the current market cap.
              </p>
            </section>

            <section className="mf-panel mf-detail-panel">
              <div className="mf-panel-head">
                <h2>Scheme details</h2>
                {activeHolder?.url ? (
                  <a href={activeHolder.url} target="_blank" rel="noopener noreferrer">
                    Holder history
                  </a>
                ) : null}
              </div>
              <h3 className="mf-scheme-title">{activeHolder?.name ?? 'No scheme selected'}</h3>
              <FundDetail
                holder={activeHolder}
                details={details}
                state={detailState}
                latestLabel={latestLabel}
                previousLabel={previousLabel}
                marketCapCr={marketCapCr}
                companySymbol={symbol}
              />
            </section>
          </div>
        </>
      )}
    </div>
  );
}
