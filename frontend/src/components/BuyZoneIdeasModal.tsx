import { useEffect, useMemo, useState } from 'react';
import { CAP_LABEL, useLive } from '../ws';
import { cls, fmt, fmtPct } from '../format';
import Modal from './Modal';
import { loadTech } from '../lib/screenData';
import type { TechRow } from '../lib/lenses';
import { loadChartPatterns, type PatternMatch } from '../lib/chartPatterns';
import { BUY_ZONE_CRITERIA, findBuyZoneIdeas, type BuyZoneSignalKind } from '../lib/buyZoneIdeas';
import { openStock as openStockTab } from '../lib/stockNav';

type Filter = 'all' | BuyZoneSignalKind;
type CapBucket = 'large' | 'mid' | 'small';
type CapFilter = 'all' | CapBucket;

const PAGE = 25;

const CAP_OPTIONS: readonly (readonly [CapFilter, string])[] = [
  ['all', 'All caps'],
  ['large', 'Large'],
  ['mid', 'Mid'],
  ['small', 'Small'],
];

const capBucketFor = (symbol: string, caps: Map<string, CapBucket>): CapBucket =>
  caps.get(symbol.toUpperCase()) ?? 'small';

export default function BuyZoneIdeasModal({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const fundamentals = useLive((s) => s.fundamentals);
  const universe = useLive((s) => s.universe);
  const [techRows, setTechRows] = useState<TechRow[]>([]);
  const [patterns, setPatterns] = useState<PatternMatch[]>([]);
  const [loading, setLoading] = useState(false);
  const [filter, setFilter] = useState<Filter>('all');
  const [cap, setCap] = useState<CapFilter>('all');
  const [q, setQ] = useState('');
  const [limit, setLimit] = useState(PAGE);

  const capsBySymbol = useMemo(() => {
    const map = new Map<string, CapBucket>();
    for (const stock of universe) {
      if (stock.cap === 'large' || stock.cap === 'mid' || stock.cap === 'small') {
        map.set(stock.symbol.toUpperCase(), stock.cap);
      }
    }
    return map;
  }, [universe]);

  useEffect(() => {
    if (!open) return;
    let live = true;
    setLoading(true);
    Promise.all([
      loadTech().catch(() => ({ rows: [] as TechRow[] })),
      loadChartPatterns().catch(() => null),
    ]).then(([tech, patternFile]) => {
      if (!live) return;
      setTechRows(tech.rows ?? []);
      setPatterns(patternFile?.matches ?? []);
      setLoading(false);
    });
    return () => {
      live = false;
    };
  }, [open]);

  const ideas = useMemo(
    () => findBuyZoneIdeas({ fundamentals, techRows, patterns }),
    [fundamentals, techRows, patterns],
  );

  const counts = useMemo(() => {
    const out: Record<Filter, number> = { all: ideas.length, pattern: 0, valuation: 0, rsi: 0 };
    for (const idea of ideas) {
      for (const signal of idea.signals) out[signal.kind] += 1;
    }
    return out;
  }, [ideas]);

  const needle = q.trim().toLowerCase();
  const matching = useMemo(() => {
    return ideas.filter((idea) => {
      if (filter !== 'all' && !idea.signals.some((signal) => signal.kind === filter)) return false;
      if (needle && !`${idea.symbol} ${idea.name} ${idea.sector}`.toLowerCase().includes(needle)) return false;
      return true;
    });
  }, [ideas, filter, needle]);

  const capCounts = useMemo(() => {
    const out: Record<CapFilter, number> = { all: matching.length, large: 0, mid: 0, small: 0 };
    for (const idea of matching) out[capBucketFor(idea.symbol, capsBySymbol)] += 1;
    return out;
  }, [matching, capsBySymbol]);

  const shown = useMemo(
    () => (cap === 'all' ? matching : matching.filter((idea) => capBucketFor(idea.symbol, capsBySymbol) === cap)),
    [matching, cap, capsBySymbol],
  );

  useEffect(() => {
    setLimit(PAGE);
  }, [filter, cap, needle, open]);

  const openStock = (symbol: string) => {
    onClose();
    openStockTab(symbol, 'tab=insights');
  };

  const waiting = loading || Object.keys(fundamentals).length === 0;

  return (
    <Modal open={open} onClose={onClose} title="Great stocks in buy or dip zone" className="bzi-modal">
      <p className="bzi-criteria">
        Fundamental model says Buy or Strong Buy with a score of {BUY_ZONE_CRITERIA.minFundamentalScore}+, and at least one
        zone is active: a bullish chart pattern in its buy zone now, price at least {BUY_ZONE_CRITERIA.minMarginOfSafetyPct}%
        below the model fair value, or RSI(14) at or below {BUY_ZONE_CRITERIA.oversoldRsi}.
      </p>

      <div className="bzi-toolbar">
        <div className="bzi-filters" role="tablist" aria-label="Zone trigger">
          {([
            ['all', 'All'],
            ['pattern', 'Pattern buy zone'],
            ['valuation', 'Below fair value'],
            ['rsi', 'Oversold dip'],
          ] as const).map(([id, label]) => (
            <button
              key={id}
              type="button"
              className={cls('bzi-chip', filter === id && 'on')}
              onClick={() => setFilter(id)}
            >
              {label} ({counts[id]})
            </button>
          ))}
        </div>
        <div className="bzi-filters" role="tablist" aria-label="Market cap">
          {CAP_OPTIONS.map(([id, label]) => (
            <button
              key={id}
              type="button"
              className={cls('bzi-chip', cap === id && 'on')}
              onClick={() => setCap(id)}
            >
              {label} ({capCounts[id]})
            </button>
          ))}
        </div>
        <input
          className="ts-search"
          value={q}
          onChange={(event) => setQ(event.target.value)}
          placeholder="Filter symbol, name or sector…"
          aria-label="Filter buy-zone ideas"
          style={{ maxWidth: 220 }}
        />
      </div>

      {shown.length ? (
        <>
          <div className="table-wrap">
            <table className="bzi-table">
              <thead>
                <tr>
                  <th>Symbol</th>
                  <th>Price</th>
                  <th>Day</th>
                  <th>Fundamental</th>
                  <th>Why in zone</th>
                </tr>
              </thead>
              <tbody>
                {shown.slice(0, limit).map((idea) => (
                  <tr
                    key={idea.symbol}
                    onClick={() => openStock(idea.symbol)}
                    onKeyDown={(event) => {
                      if (event.key === 'Enter' || event.key === ' ') {
                        event.preventDefault();
                        openStock(idea.symbol);
                      }
                    }}
                    tabIndex={0}
                    role="link"
                    aria-label={`Open ${idea.symbol} insights`}
                  >
                    <td>
                      <div className="sym-cell">{idea.symbol}</div>
                      <div className="name-cell">
                        {idea.name}{idea.sector ? ` · ${idea.sector}` : ''} ·{' '}
                        {CAP_LABEL[capBucketFor(idea.symbol, capsBySymbol)]}
                      </div>
                    </td>
                    <td className="mono">{idea.price == null ? '—' : fmt(idea.price)}</td>
                    <td className={cls('mono', (idea.changePct ?? 0) >= 0 ? 'up' : 'down')}>
                      {idea.changePct == null ? '—' : fmtPct(idea.changePct)}
                    </td>
                    <td>
                      <div className="bzi-fund">
                        <b className={idea.fundamentalRating === 'Strong Buy' || idea.fundamentalRating === 'Buy' ? 'up' : ''}>
                          {idea.fundamentalScore}/100
                        </b>
                        <span>{idea.fundamentalRating} · {idea.fundamentalGrade}</span>
                      </div>
                    </td>
                    <td>
                      <div className="bzi-signals">
                        {idea.signals.map((signal) => (
                          <div key={signal.kind} className="bzi-signal">
                            <span className="bzi-tag">{signal.label}</span>
                            <small>{signal.detail}</small>
                          </div>
                        ))}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {limit < shown.length && (
            <button type="button" className="ts-more" onClick={() => setLimit((value) => value + PAGE)}>
              Show {Math.min(PAGE, shown.length - limit)} more
            </button>
          )}
        </>
      ) : (
        <div className="empty">
          {waiting
            ? 'Scanning fundamentals, chart patterns and technicals…'
            : filter === 'all' && cap === 'all' && !needle
              ? 'No fundamentally strong stock is in a buy or dip zone right now.'
              : 'No stock matches these filters. Try All caps, All triggers, or clear the search.'}
        </div>
      )}
    </Modal>
  );
}
