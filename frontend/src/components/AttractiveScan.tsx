import { useCallback, useEffect, useMemo, useState } from 'react';
import { get } from '../api';
import { fmt } from '../format';

/**
 * Live TradingView scan — "most attractive now": transparent 0–100 score
 * (rating 35 + day 20 + week 10 + RSI 15 + volume 10 + value 10) with the
 * reasons spelled out per row. Shared by the Screener (default landing) and
 * the TV paper lab.
 */

export interface AttractiveRow {
  symbol: string; name: string; price: number | null; changePct: number | null;
  weekPct: number | null; volume: number | null; relVol: number | null;
  marketCap: number | null; marketCapDisplay: string; capBucket: string | null;
  pe: number | null; sector: string; exchange: string; rsi: number | null;
  rating: number | null; score: number; reasons: string[];
}

interface AttractiveResp {
  ts: number; source: string; market: string; currency: string;
  total: number; count: number;
  sectors: { name: string; count: number }[];
  rows: AttractiveRow[];
}

export type RankMarket = 'in' | 'us';

const CAP_OPTS: Record<RankMarket, { id: string; label: string }[]> = {
  in: [
    { id: '', label: 'All caps' },
    { id: 'large', label: 'Large (₹1L cr+)' },
    { id: 'mid', label: 'Mid (₹25k cr+)' },
    { id: 'small', label: 'Small' },
  ],
  us: [
    { id: '', label: 'All caps' },
    { id: 'mega', label: 'Mega ($200B+)' },
    { id: 'large', label: 'Large ($10B+)' },
    { id: 'mid', label: 'Mid ($2B+)' },
    { id: 'small', label: 'Small' },
  ],
};

export default function AttractiveScan({
  onPick,
  defaultMarket = 'in',
}: {
  /** Row click. Market tells the caller whether this is an NSE symbol or a US ticker. */
  onPick?: (symbol: string, market: RankMarket) => void;
  defaultMarket?: RankMarket;
}) {
  const [rankRows, setRankRows] = useState<AttractiveRow[]>([]);
  const [rankSectors, setRankSectors] = useState<{ name: string; count: number }[]>([]);
  const [rankAsOf, setRankAsOf] = useState<number | null>(null);
  const [rankMarket, setRankMarket] = useState<RankMarket>(defaultMarket);
  const [rankSector, setRankSector] = useState('');
  const [rankCap, setRankCap] = useState('');
  const [rankFilter, setRankFilter] = useState('');
  const [rankShown, setRankShown] = useState(50);
  const [rankLoading, setRankLoading] = useState(false);
  const [rankError, setRankError] = useState<string | null>(null);

  const loadRank = useCallback(async (market: RankMarket, sector: string, cap: string) => {
    setRankLoading(true);
    setRankError(null);
    try {
      const qs = new URLSearchParams({ market, limit: '60' });
      if (sector) qs.set('sector', sector);
      if (cap) qs.set('cap', cap);
      const r = await get<AttractiveResp>(`/api/attractive?${qs.toString()}`);
      setRankRows(r.rows ?? []);
      setRankSectors(r.sectors ?? []);
      setRankAsOf(r.ts ?? Date.now());
    } catch (e) {
      setRankError(e instanceof Error ? e.message : 'Attractive scan failed.');
    } finally {
      setRankLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadRank(rankMarket, rankSector, rankCap);
    const t = setInterval(() => loadRank(rankMarket, rankSector, rankCap), 60_000);
    return () => clearInterval(t);
  }, [loadRank, rankMarket, rankSector, rankCap]);

  const rankPool = useMemo(() => {
    const term = rankFilter.trim().toUpperCase();
    if (!term) return rankRows;
    return rankRows.filter((r) => r.symbol.includes(term) || r.name.toUpperCase().includes(term));
  }, [rankRows, rankFilter]);

  return (
    <div className="panel reveal reveal-2" style={{ marginBottom: 16 }}>
      <div className="panel-title">
        <h3>Most attractive now</h3>
        <span className="hint">
          {rankAsOf ? `live TV scan ${new Date(rankAsOf).toLocaleTimeString('en-IN', { timeZone: 'Asia/Kolkata' })}` : 'scanning…'}
          {' '}· score 0–100 = rating 35 + day 20 + week 10 + RSI 15 + volume 10 + value 10
        </span>
      </div>
      <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap', marginBottom: 10 }}>
        <button className={`btn ${rankMarket === 'in' ? 'primary' : ''}`} onClick={() => { setRankMarket('in'); setRankSector(''); setRankCap(''); setRankShown(50); }}>
          India
        </button>
        <button className={`btn ${rankMarket === 'us' ? 'primary' : ''}`} onClick={() => { setRankMarket('us'); setRankSector(''); setRankCap(''); setRankShown(50); }}>
          USA
        </button>
        <select
          className="input"
          style={{ maxWidth: 220 }}
          value={rankSector}
          onChange={(e) => { setRankSector(e.target.value); setRankShown(50); }}
          title="Filter by sector"
        >
          <option value="">All sectors</option>
          {rankSectors.map((s) => (
            <option key={s.name} value={s.name}>{s.name} ({s.count})</option>
          ))}
        </select>
        <select
          className="input"
          style={{ maxWidth: 180 }}
          value={rankCap}
          onChange={(e) => { setRankCap(e.target.value); setRankShown(50); }}
          title="Filter by market capitalisation"
        >
          {CAP_OPTS[rankMarket].map((c) => (
            <option key={c.id} value={c.id}>{c.label}</option>
          ))}
        </select>
        <input
          className="input"
          style={{ maxWidth: 200 }}
          value={rankFilter}
          onChange={(e) => { setRankFilter(e.target.value); setRankShown(50); }}
          placeholder={`Search ${rankPool.length} stocks…`}
        />
        <button className="btn" onClick={() => loadRank(rankMarket, rankSector, rankCap)} disabled={rankLoading}>
          {rankLoading ? 'Scanning…' : 'Refresh'}
        </button>
      </div>
      {rankError ? (
        <div className="empty">{rankError} <button className="btn" style={{ marginLeft: 8 }} onClick={() => loadRank(rankMarket, rankSector, rankCap)}>Retry</button></div>
      ) : rankPool.length === 0 ? (
        <div className="empty">
          {rankLoading ? 'Scanning TradingView…' : 'No stocks match those filters — loosen the sector or cap filter.'}
        </div>
      ) : (
        <>
          <div className="table-wrap">
            <table className="s-table">
              <thead>
                <tr><th>#</th><th>Symbol</th><th>Price</th><th>Day</th><th>Score</th><th>RSI</th><th>Sector</th><th>Mkt Cap</th><th>Why attractive</th></tr>
              </thead>
              <tbody>
                {rankPool.slice(0, rankShown).map((r, i) => {
                  const cur = rankMarket === 'in' ? '₹' : '$';
                  return (
                    <tr
                      key={`${r.exchange}:${r.symbol}`}
                      style={{ cursor: onPick ? 'pointer' : 'default' }}
                      title={onPick ? `Open ${r.symbol}` : undefined}
                      onClick={() => onPick?.(rankMarket === 'in' ? r.symbol : `${r.exchange}:${r.symbol}`, rankMarket)}
                    >
                      <td>{i + 1}</td>
                      <td><b>{r.symbol}</b> <span className="muted">{r.name.length > 24 ? `${r.name.slice(0, 24)}…` : r.name}</span></td>
                      <td>{cur}{fmt(r.price)}</td>
                      <td className={r.changePct != null && r.changePct < 0 ? 'down' : 'up'}>
                        {r.changePct != null ? `${r.changePct >= 0 ? '+' : ''}${r.changePct.toFixed(1)}%` : '—'}
                      </td>
                      <td>
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                          <span style={{ display: 'inline-block', width: 56, height: 6, borderRadius: 3, background: 'rgba(148,163,184,0.15)', overflow: 'hidden' }}>
                            <span style={{ display: 'block', height: '100%', width: `${Math.max(0, Math.min(100, r.score))}%`, background: r.score >= 60 ? 'var(--up)' : r.score >= 40 ? 'var(--amber, #ffb020)' : 'var(--down)', borderRadius: 3 }} />
                          </span>
                          <b>{r.score.toFixed(0)}</b>
                        </span>
                      </td>
                      <td>{r.rsi != null ? r.rsi.toFixed(0) : '—'}</td>
                      <td className="muted">{r.sector || '—'}</td>
                      <td className="muted">{r.marketCapDisplay}</td>
                      <td className="muted" style={{ fontSize: 12 }}>{r.reasons.join(' · ')}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          {rankShown < rankPool.length && (
            <button className="btn" style={{ marginTop: 10 }} onClick={() => setRankShown((n) => n + 50)}>
              Show more ({rankPool.length - rankShown} left)
            </button>
          )}
        </>
      )}
    </div>
  );
}
