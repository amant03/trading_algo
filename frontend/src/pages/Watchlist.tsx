import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useLive, refreshSymbols } from '../ws';
import { useAuth } from '../auth';
import LivePrice from '../components/LivePrice';
import { fmtPct, fmtCompact, fmtSessionStamp, cls } from '../format';
import { useToast } from '../components/Toasts';
import type { Instrument } from '../types';

const STARTER_SYMBOLS = ['RELIANCE', 'TCS', 'HDFCBANK', 'INFY'];

export default function Watchlist() {
  const navigate = useNavigate();
  const toast = useToast();
  const snapshots = useLive((s) => s.snapshots);
  const instruments = useLive((s) => s.instruments);
  const universe = useLive((s) => s.universe);
  const fundamentals = useLive((s) => s.fundamentals);
  const watchlist = useLive((s) => s.watchlist);
  const toggleWatch = useLive((s) => s.toggleWatch);
  const user = useAuth((s) => s.user);
  const [addSymbol, setAddSymbol] = useState('');

  // Union every locally known name so the picker works before the live feed lands.
  const all = useMemo(() => {
    const map = new Map<string, Instrument>();
    for (const u of universe) {
      map.set(u.symbol, {
        id: 0,
        symbol: u.symbol,
        name: u.name,
        sector: `${u.exchange} · ${u.cap}`,
        isin: u.isin,
        exchange: u.exchange,
        marketCap: u.mktCap ?? 0,
        basePrice: 0,
      });
    }
    for (const i of instruments) map.set(i.symbol, i);
    for (const sym of Object.keys(fundamentals)) {
      const f = fundamentals[sym];
      if (!map.has(sym)) {
        map.set(sym, {
          id: 0,
          symbol: sym,
          name: f.name ?? sym,
          sector: f.sector ?? '',
          isin: '',
          exchange: 'NSE',
          marketCap: f.marketCap ?? 0,
          basePrice: f.price,
        });
      }
    }
    for (const sym of Object.keys(snapshots)) {
      if (!map.has(sym)) {
        const s = snapshots[sym];
        map.set(sym, { id: 0, symbol: sym, name: sym, sector: '', isin: '', exchange: 'NSE', marketCap: 0, basePrice: s.price });
      }
    }
    return [...map.values()].sort((a, b) => a.symbol.localeCompare(b.symbol));
  }, [instruments, universe, fundamentals, snapshots]);

  const add = (value = addSymbol) => {
    const sym = value.trim().toUpperCase();
    if (!sym) return;
    if (!/^[A-Z0-9][A-Z0-9&-]{0,19}$/.test(sym)) {
      toast(`"${sym}" is not a valid ticker`, 'err');
      return;
    }
    void refreshSymbols([sym]);
    if (toggleWatch(sym)) toast(`Added ${sym} to watchlist`, 'ok');
    else toast(`${sym} was already in the watchlist`, 'ok');
    setAddSymbol('');
  };

  const remove = (sym: string) => {
    toggleWatch(sym);
    toast(`Removed ${sym}`, 'ok');
  };

  const items = watchlist
    .map((sym) => {
      const i = all.find((x) => x.symbol === sym);
      const s = snapshots[sym];
      return {
        symbol: sym,
        name: i?.name ?? sym,
        sector: i?.sector ?? (fundamentals[sym]?.sector ?? '—'),
        price: s?.price ?? i?.basePrice ?? 0,
        changePct: s?.changePct ?? 0,
        volume: s?.dayVolume ?? 0,
        ts: s?.ts ?? null,
      };
    })
    .sort((a, b) => a.symbol.localeCompare(b.symbol));

  const filtered = all
    .filter((i) => !watchlist.includes(i.symbol))
    .filter((i) => !addSymbol || i.symbol.startsWith(addSymbol.toUpperCase()) || i.name.toUpperCase().includes(addSymbol.toUpperCase()))
    .slice(0, 40);
  const gainers = items.filter((item) => item.changePct > 0).length;
  const losers = items.filter((item) => item.changePct < 0).length;

  return (
    <div className="watchlist-page">
      <header className="watchlist-hero">
        <div className="watchlist-heading">
          <div className="watchlist-eyebrow">YOUR MARKET SHORTLIST</div>
          <h1>Watchlist</h1>
          <p>Keep the stocks you care about together. Open any name for its chart, business quality and recent news.</p>
        </div>
        <div className="watchlist-stats" aria-label="Watchlist summary">
          <div className="watchlist-stat">
            <span className="watchlist-stat-label">Following</span>
            <strong>{items.length}</strong>
            <small>stocks</small>
          </div>
          <div className="watchlist-stat">
            <span className="watchlist-stat-label">Up today</span>
            <strong className="up">{gainers}</strong>
            <small>stocks</small>
          </div>
          <div className="watchlist-stat">
            <span className="watchlist-stat-label">Down today</span>
            <strong className="down">{losers}</strong>
            <small>stocks</small>
          </div>
        </div>
      </header>

      <section className="watchlist-add panel" aria-labelledby="watchlist-add-title">
        <div className="watchlist-add-copy">
          <span className="watchlist-step">01 / BUILD YOUR LIST</span>
          <h2 id="watchlist-add-title">Add a stock</h2>
          <p>Search by symbol or company name. Your list is saved to your profile on this device.</p>
        </div>
        <div className="watchlist-add-controls">
          <label className="sr-only" htmlFor="watchlist-symbol">Stock symbol or company</label>
          <input
            id="watchlist-symbol"
            className="input"
            list="all-instruments"
            value={addSymbol}
            placeholder="Try RELIANCE or Tata Consultancy…"
            onChange={(e) => setAddSymbol(e.target.value.toUpperCase())}
            onKeyDown={(e) => e.key === 'Enter' && add()}
          />
          <datalist id="all-instruments">
            {filtered.map((i) => <option key={i.symbol} value={i.symbol}>{i.name}</option>)}
          </datalist>
          <button className="btn primary" onClick={() => add()} disabled={!addSymbol.trim()}>
            Add to watchlist
          </button>
        </div>
      </section>

      {items.length ? (
        <section className="watchlist-list panel" aria-labelledby="watchlist-list-title">
          <div className="watchlist-list-head">
            <div>
              <span className="watchlist-step">02 / YOUR SHORTLIST</span>
              <h2 id="watchlist-list-title">Stocks you’re following</h2>
            </div>
            <span className="watchlist-count">{items.length} {items.length === 1 ? 'stock' : 'stocks'}</span>
          </div>
          <div className="table-wrap">
            <table className="watchlist-table">
              <thead>
                <tr><th>Company</th><th>Sector</th><th>Last price</th><th>Today</th><th>Volume</th><th><span className="sr-only">Actions</span></th></tr>
              </thead>
              <tbody>
                {items.map((w) => (
                  <tr
                    key={w.symbol}
                    className="watchlist-row"
                    onClick={() => navigate(`/stock/${w.symbol}`)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') navigate(`/stock/${w.symbol}`);
                    }}
                    tabIndex={0}
                    aria-label={`Open ${w.name} (${w.symbol})`}
                  >
                    <td>
                      <div className="watchlist-company">
                        <span className="watchlist-symbol">{w.symbol}</span>
                        <span className="watchlist-name">{w.name}</span>
                      </div>
                    </td>
                    <td className="watchlist-sector">{w.sector || '—'}</td>
                    <td className="mono watchlist-price">
                      {w.price > 0 ? (
                        <LivePrice quoteKey={w.symbol} price={w.price} showMove prefix="₹" className="watchlist-px" />
                      ) : '—'}
                      {w.ts ? <span className="stock-updated">NSE: {fmtSessionStamp(w.ts)}</span> : null}
                    </td>
                    <td>
                      <span className={cls('watchlist-change', w.changePct >= 0 ? 'up' : 'down')}>
                        {w.price > 0 ? fmtPct(w.changePct) : '—'}
                      </span>
                    </td>
                    <td className="mono muted">{w.volume > 0 ? fmtCompact(w.volume) : '—'}</td>
                    <td className="watchlist-actions">
                      <button
                        className="watchlist-open"
                        type="button"
                        onClick={(e) => { e.stopPropagation(); navigate(`/stock/${w.symbol}`); }}
                      >
                        View analysis <span aria-hidden="true">→</span>
                      </button>
                      <button
                        className="watchlist-remove"
                        type="button"
                        aria-label={`Remove ${w.symbol} from watchlist`}
                        onClick={(e) => { e.stopPropagation(); remove(w.symbol); }}
                      >
                        Remove
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="watchlist-footnote">
            {user
              ? `Quotes update when market data is available. This list is saved to ${user.displayName}'s profile in this browser.`
              : 'Quotes update when market data is available. This list is saved on this device. Create a profile to keep a separate list for each person.'}
          </p>
        </section>
      ) : (
        <section className="watchlist-empty panel" aria-labelledby="watchlist-empty-title">
          <div className="watchlist-empty-mark" aria-hidden="true">☆</div>
          <div className="watchlist-empty-copy">
            <span className="watchlist-step">02 / YOUR SHORTLIST</span>
            <h2 id="watchlist-empty-title">Start with a few names</h2>
            <p>Your shortlist is empty. Add a company above, or start with one of these popular NSE stocks.</p>
            <div className="watchlist-starters">
              {STARTER_SYMBOLS.filter((symbol) => !watchlist.includes(symbol)).map((symbol) => (
                <button key={symbol} type="button" className="watchlist-starter" onClick={() => add(symbol)}>
                  <span>{symbol}</span><span aria-hidden="true">+</span>
                </button>
              ))}
            </div>
          </div>
        </section>
      )}
    </div>
  );
}
