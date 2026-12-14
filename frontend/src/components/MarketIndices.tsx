import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useLive } from '../ws';
import { fmt, fmtPct } from '../format';

interface IndexTile {
  symbol: string;
  label: string;
  market: 'NSE' | 'BSE';
  /** The live API normalises NIFTY to NIFTY50. */
  apiSymbol: string;
}

const INDICES: IndexTile[] = [
  { symbol: 'NIFTY', label: 'NIFTY 50', market: 'NSE', apiSymbol: 'NIFTY50' },
  { symbol: 'SENSEX', label: 'SENSEX', market: 'BSE', apiSymbol: 'SENSEX' },
  { symbol: 'BANKNIFTY', label: 'BANK NIFTY', market: 'NSE', apiSymbol: 'BANKNIFTY' },
  { symbol: 'NIFTYIT', label: 'NIFTY IT', market: 'NSE', apiSymbol: 'NIFTYIT' },
  { symbol: 'NIFTYMIDCAP', label: 'MIDCAP 50', market: 'NSE', apiSymbol: 'NIFTYMIDCAP' },
];

interface Quote {
  symbol: string;
  name: string;
  price: number;
  changePct: number;
  ts?: number;
}

function marketOpen(now = Date.now()): boolean {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Kolkata',
    weekday: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(new Date(now));
  const weekday = parts.find((part) => part.type === 'weekday')?.value ?? '';
  if (weekday === 'Sat' || weekday === 'Sun') return false;
  const hour = Number(parts.find((part) => part.type === 'hour')?.value ?? 0);
  const minute = Number(parts.find((part) => part.type === 'minute')?.value ?? 0);
  const minutes = hour * 60 + minute;
  return minutes >= 9 * 60 + 15 && minutes <= 15 * 60 + 30;
}

export default function MarketIndices() {
  const overview = useLive((state) => state.overview);
  const [quotes, setQuotes] = useState<Record<string, Quote>>({});
  const [open, setOpen] = useState(() => marketOpen());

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
          setOpen(marketOpen());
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
        return {
          ...index,
          price: quote?.price ?? seeded?.price ?? null,
          changePct: quote?.changePct ?? seeded?.changePct ?? null,
        };
      }),
    [quotes, overview],
  );

  return (
    <section className="home-indices" aria-label="Live NSE and BSE indices">
      {rows.map((row) => (
        <Link key={row.symbol} className="home-index" to={`/stock/${row.apiSymbol}`}>
          <span className="home-index-head">
            <span className={`home-index-market is-${row.market.toLowerCase()}`}>{row.market}</span>
            <span className="home-index-name">{row.label}</span>
          </span>
          <b className="mono">{row.price == null ? '—' : fmt(row.price)}</b>
          {row.changePct == null ? (
            <em className="dim">waiting for tape</em>
          ) : (
            <em className={row.changePct >= 0 ? 'up' : 'down'}>{fmtPct(row.changePct)}</em>
          )}
        </Link>
      ))}
      <span className={`home-indices-status${open ? ' is-open' : ''}`} title="NSE cash session, IST">
        <span aria-hidden="true" />
        {open ? 'Market open' : 'Market closed'}
      </span>
    </section>
  );
}
