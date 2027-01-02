import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import StockLink from './StockLink';
import { useLive } from '../ws';
import { fmt, fmtPct } from '../format';
import { formatQuoteSessionStamp } from '../lib/homeMarketSummary';
import { loadGlobalAsset, type GlobalAssetSnapshot } from '../lib/globalAsset';
import { assetPath } from '../lib/globalAssets';

interface IndexDef {
  symbol: string;
  label: string;
  market: 'NSE' | 'BSE' | 'US' | 'DE';
  kind: 'india' | 'global';
  apiSymbol: string;
}

const INDICES: IndexDef[] = [
  { symbol: 'NIFTY', label: 'Nifty 50', market: 'NSE', kind: 'india', apiSymbol: 'NIFTY50' },
  { symbol: 'SENSEX', label: 'Sensex', market: 'BSE', kind: 'india', apiSymbol: 'SENSEX' },
  { symbol: '^DJI', label: 'Dow Jones', market: 'US', kind: 'global', apiSymbol: '^DJI' },
  { symbol: '^IXIC', label: 'Nasdaq', market: 'US', kind: 'global', apiSymbol: '^IXIC' },
  { symbol: '^GSPC', label: 'S&P 500', market: 'US', kind: 'global', apiSymbol: '^GSPC' },
  { symbol: '^GDAXI', label: 'DAX', market: 'DE', kind: 'global', apiSymbol: '^GDAXI' },
];

interface Quote {
  symbol: string;
  name: string;
  price: number;
  changePct: number;
  ts?: number;
}

function istClockParts(now = Date.now()) {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Kolkata',
    weekday: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(new Date(now));
  return (type: string) => parts.find((part) => part.type === type)?.value ?? '';
}

function marketOpen(now = Date.now()): boolean {
  const weekday = istClockParts(now)('weekday');
  if (weekday === 'Sat' || weekday === 'Sun') return false;
  const hour = Number(istClockParts(now)('hour'));
  const minute = Number(istClockParts(now)('minute'));
  const minutes = hour * 60 + minute;
  return minutes >= 9 * 60 + 15 && minutes <= 15 * 60 + 30;
}

function istDayKey(ts: number): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date(ts));
}

export default function MarketIndices() {
  const overview = useLive((state) => state.overview);
  const [quotes, setQuotes] = useState<Record<string, Quote>>({});
  const [globalQuotes, setGlobalQuotes] = useState<Record<string, GlobalAssetSnapshot>>({});
  const [openWindow, setOpenWindow] = useState(() => marketOpen());

  useEffect(() => {
    let live = true;
    const symbols = INDICES.filter((index) => index.kind === 'india')
      .map((index) => index.symbol)
      .join(',');
    const load = () => {
      fetch(`/api/live?symbols=${encodeURIComponent(symbols)}`, {
        headers: { Accept: 'application/json' },
      })
        .then(async (res) => (res.ok ? ((await res.json()) as { quotes?: Quote[] }) : null))
        .then((data) => {
          if (!live || !Array.isArray(data?.quotes)) return;
          const next: Record<string, Quote> = {};
          for (const quote of data.quotes) next[quote.symbol] = quote;
          setQuotes(next);
          setOpenWindow(marketOpen());
        })
        .catch(() => {
          // the last values stay on screen
        });
    };
    load();
    const timer = window.setInterval(load, 30_000);
    return () => {
      live = false;
      window.clearInterval(timer);
    };
  }, []);

  useEffect(() => {
    let live = true;
    const loadGlobal = () => {
      Promise.all(
        INDICES.filter((index) => index.kind === 'global').map(async (index) => {
          const snapshot = await loadGlobalAsset(index.symbol);
          return snapshot ? ([index.symbol, snapshot] as const) : null;
        }),
      )
        .then((results) => {
          if (!live) return;
          const next: Record<string, GlobalAssetSnapshot> = {};
          for (const entry of results) {
            if (entry) next[entry[0]] = entry[1];
          }
          if (Object.keys(next).length) setGlobalQuotes(next);
        })
        .catch(() => {
          // keep last published index levels
        });
    };
    loadGlobal();
    const timer = window.setInterval(loadGlobal, 120_000);
    return () => {
      live = false;
      window.clearInterval(timer);
    };
  }, []);

  const rows = useMemo(
    () =>
      INDICES.map((index) => {
        if (index.kind === 'global') {
          const quote = globalQuotes[index.symbol]?.quote;
          const price = quote?.price ?? null;
          const changePct = quote?.changePct ?? null;
          return {
            ...index,
            price: price != null && Number.isFinite(price) && price > 0 ? price : null,
            changePct: changePct != null && Number.isFinite(changePct) ? changePct : null,
            ts: null as number | null,
          };
        }
        const quote = quotes[index.apiSymbol] ?? (index.symbol === 'NIFTY' ? quotes.NIFTY : undefined);
        const seeded = index.symbol === 'NIFTY' && overview?.index ? overview.index : null;
        const price = quote?.price ?? seeded?.price ?? null;
        const changePct = quote?.changePct ?? seeded?.changePct ?? null;
        const ts = quote?.ts ?? seeded?.timestamp ?? null;
        return {
          ...index,
          price: price != null && Number.isFinite(price) && price > 0 ? price : null,
          changePct: changePct != null && Number.isFinite(changePct) ? changePct : null,
          ts,
        };
      }),
    [quotes, globalQuotes, overview],
  );

  // A weekday clock window alone can read "open" on an NSE holiday; when the
  // quote carries a timestamp, require it to be stamped on today's IST date.
  // Payloads that omit timestamps fall back to the session window.
  const niftyTs = rows[0]?.ts ?? null;
  const quoteStale = niftyTs != null && istDayKey(niftyTs) !== istDayKey(Date.now());
  const open = openWindow && !quoteStale;
  const lastStamp = niftyTs != null ? formatQuoteSessionStamp(niftyTs) : null;

  return (
    <section className="home-indices" aria-label="Major market indices">
      <div className="home-indices-row">
        {rows.map((row) => {
          const label = `${row.label} on ${row.market}${row.price != null ? `, ${fmt(row.price)}` : ''}${
            row.changePct != null ? `, ${fmtPct(row.changePct)}` : ''
          }`;
          const body = (
            <>
              <span className="home-index-head">
                <span className="home-index-name">{row.label}</span>
                <span className={`home-index-market is-${row.market.toLowerCase()}`}>{row.market}</span>
              </span>
              <span className="home-index-quote">
                <b>{row.price == null ? '—' : fmt(row.price)}</b>
                {row.changePct == null ? (
                  <em className="dim">—</em>
                ) : (
                  <em className={row.changePct >= 0 ? 'up' : 'down'}>{fmtPct(row.changePct)}</em>
                )}
              </span>
            </>
          );
          return row.kind === 'global' ? (
            <Link key={row.symbol} className="home-index" to={assetPath(row.symbol)} aria-label={label}>
              {body}
            </Link>
          ) : (
            <StockLink key={row.symbol} className="home-index" symbol={row.apiSymbol} aria-label={label}>
              {body}
            </StockLink>
          );
        })}
      </div>
      <div className="home-indices-foot">
        <span
          className={`home-indices-status${open ? ' is-open' : ''}`}
          title="NSE cash session hours 09:15–15:30 IST"
        >
          {open ? 'Market open' : 'Market closed'}
        </span>
        <span className="home-indices-note">
          {lastStamp ? `Last NSE quote ${lastStamp} IST` : 'NSE cash session 09:15–15:30 IST'}
        </span>
      </div>
    </section>
  );
}
