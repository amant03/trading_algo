import { useEffect, useMemo, useState } from 'react';
import StockLink from './StockLink';
import { useLive } from '../ws';
import { fmt, fmtPct } from '../format';
import { formatQuoteSessionStamp } from '../lib/homeMarketSummary';

interface IndexTile {
  symbol: string;
  label: string;
  market: 'NSE' | 'BSE';
  /** The live API normalises NIFTY to NIFTY50. */
  apiSymbol: string;
}

const INDICES: IndexTile[] = [
  { symbol: 'NIFTY', label: 'Nifty 50', market: 'NSE', apiSymbol: 'NIFTY50' },
  { symbol: 'SENSEX', label: 'Sensex', market: 'BSE', apiSymbol: 'SENSEX' },
  { symbol: 'BANKNIFTY', label: 'Bank Nifty', market: 'NSE', apiSymbol: 'BANKNIFTY' },
  { symbol: 'NIFTYIT', label: 'Nifty IT', market: 'NSE', apiSymbol: 'NIFTYIT' },
  { symbol: 'NIFTYMIDCAP', label: 'Midcap 50', market: 'NSE', apiSymbol: 'NIFTYMIDCAP' },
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
  const [openWindow, setOpenWindow] = useState(() => marketOpen());

  useEffect(() => {
    let live = true;
    const symbols = INDICES.map((index) => index.symbol).join(',');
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

  const rows = useMemo(
    () =>
      INDICES.map((index) => {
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
    [quotes, overview],
  );

  // A weekday clock window alone can read "open" on an NSE holiday; when the
  // quote carries a timestamp, require it to be stamped on today's IST date.
  // Payloads that omit timestamps fall back to the session window.
  const niftyTs = rows[0]?.ts ?? null;
  const quoteStale = niftyTs != null && istDayKey(niftyTs) !== istDayKey(Date.now());
  const open = openWindow && !quoteStale;
  const lastStamp = niftyTs != null ? formatQuoteSessionStamp(niftyTs) : null;

  return (
    <section className="home-indices" aria-label="NSE and BSE market indices">
      <div className="home-indices-row">
        {rows.map((row) => (
          <StockLink
            key={row.symbol}
            className="home-index"
            symbol={row.apiSymbol}
            aria-label={`${row.label} on ${row.market}${row.price != null ? `, ${fmt(row.price)}` : ''}${row.changePct != null ? `, ${fmtPct(row.changePct)}` : ''}`}
          >
            <span className="home-index-head">
              <span className="home-index-name">{row.label}</span>
              <span className={`home-index-market is-${row.market.toLowerCase()}`}>{row.market}</span>
            </span>
            <span className="home-index-quote">
              <b className="mono">{row.price == null ? '—' : fmt(row.price)}</b>
              {row.changePct == null ? (
                <em className="dim">—</em>
              ) : (
                <em className={row.changePct >= 0 ? 'up' : 'down'}>{fmtPct(row.changePct)}</em>
              )}
            </span>
          </StockLink>
        ))}
      </div>
      <div className="home-indices-foot">
        <span className={`home-indices-status${open ? ' is-open' : ''}`} title="NSE cash session hours 09:15–15:30 IST">
          {open ? 'Market open' : 'Market closed'}
        </span>
        <span className="home-indices-note">
          {lastStamp ? `Last quote ${lastStamp} IST` : 'NSE cash session 09:15–15:30 IST'}
        </span>
      </div>
    </section>
  );
}
