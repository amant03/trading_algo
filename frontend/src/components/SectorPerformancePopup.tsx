import Modal from './Modal';
import './SectorPerformancePopup.css';
import { cls, fmt, fmtPct } from '../format';
import { shortCompanyName } from '../lib/companyName';
import type { Instrument, Snapshot } from '../types';

export interface SectorPerformanceTarget {
  sector: string;
  pct: number;
  count?: number;
}

interface SectorRow {
  symbol: string;
  name: string;
  price: number | null;
  changePct: number | null;
}

/**
 * Live-tape drill-down for the Dashboard "Sector performance today" bars.
 * The sector average is the equal-weight mean of the tracked stocks' day
 * change, so the popup lists those same quoted constituents (not the
 * quarterly sector-rotation baskets).
 */
export default function SectorPerformancePopup({
  target,
  instruments,
  snapshots,
  onClose,
  onOpenStock,
}: {
  target: SectorPerformanceTarget | null;
  instruments: Instrument[];
  snapshots: Record<string, Snapshot>;
  onClose: () => void;
  onOpenStock: (symbol: string) => void;
}) {
  const rows: SectorRow[] = [];
  if (target) {
    for (const instrument of instruments) {
      if (instrument.sector !== target.sector) continue;
      const snap = snapshots[instrument.symbol];
      if (!snap) continue;
      rows.push({
        symbol: instrument.symbol,
        name: shortCompanyName(instrument.name) || instrument.name || instrument.symbol,
        price: Number.isFinite(snap.price) && snap.price > 0 ? snap.price : null,
        changePct: Number.isFinite(snap.changePct) ? snap.changePct : null,
      });
    }
  }
  rows.sort(
    (a, b) =>
      (b.changePct ?? -Infinity) - (a.changePct ?? -Infinity)
      || a.symbol.localeCompare(b.symbol),
  );

  const advancing = rows.filter((row) => (row.changePct ?? 0) > 0.02).length;
  const declining = rows.filter((row) => (row.changePct ?? 0) < -0.02).length;
  const pct = target?.pct ?? null;

  return (
    <Modal
      open={target != null}
      onClose={onClose}
      eyebrow="Sector performance today"
      title={target ? `${target.sector} sector` : 'Sector'}
      className="sector-pop-modal"
    >
      {target ? (
        <div className="sector-pop">
          <div className="sector-pop-head">
            <div>
              <span className="sector-pop-label">Average change today</span>
              <b className={cls('mono', pct != null && pct >= 0 ? 'up' : 'down')}>{fmtPct(pct)}</b>
            </div>
            <div className="sector-pop-stats">
              <span><b>{rows.length || target.count || 0}</b> stocks</span>
              <span><b className="up">{advancing}</b> advancing</span>
              <span><b className="down">{declining}</b> declining</span>
            </div>
          </div>

          <p className="sector-pop-note">
            Equal-weight average of today&apos;s live quote change across the tracked stocks in this sector.
            Click a stock to open its analysis.
          </p>

          {rows.length ? (
            <div className="table-wrap">
              <table className="sector-pop-table">
                <thead>
                  <tr>
                    <th>Stock</th>
                    <th className="num">Last</th>
                    <th className="num">Day</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((row) => (
                    <tr
                      key={row.symbol}
                      onClick={() => onOpenStock(row.symbol)}
                      tabIndex={0}
                      role="link"
                      aria-label={`Open ${row.symbol}`}
                      onKeyDown={(event) => {
                        if (event.key === 'Enter' || event.key === ' ') {
                          event.preventDefault();
                          onOpenStock(row.symbol);
                        }
                      }}
                    >
                      <td>
                        <div className="sym-cell">{row.symbol}</div>
                        <div className="name-cell" title={row.name}>{row.name}</div>
                      </td>
                      <td className="mono num">{row.price == null ? '—' : fmt(row.price)}</td>
                      <td className={cls('mono num', (row.changePct ?? 0) >= 0 ? 'up' : 'down')}>
                        {row.changePct == null ? '—' : fmtPct(row.changePct)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="empty">Constituent quotes are not loaded for this sector yet.</div>
          )}

          <p className="sector-pop-foot">
            Live tape snapshot · prices can be delayed. Educational research, not investment advice.
          </p>
        </div>
      ) : null}
    </Modal>
  );
}
