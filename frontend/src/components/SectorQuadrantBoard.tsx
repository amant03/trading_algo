import type { SectorAnalysis } from '../lib/sectorAnalysis';
import { REGIMES, cleanSectorName, regimeOf } from '../lib/sectorBoard';

const pct1 = (value: number | null | undefined): string =>
  value == null || !Number.isFinite(value) ? '-' : `${value >= 0 ? '+' : ''}${value.toFixed(1)}%`;

export default function SectorQuadrantBoard({
  data,
  onSelect,
}: {
  data: SectorAnalysis;
  onSelect: (slug: string) => void;
}) {
  return (
    <div className="secv-board">
      {REGIMES.map((meta) => {
        const rows = data.sectors
          .filter((sector) => regimeOf(sector) === meta.id)
          .sort((a, b) => b.rotationScore - a.rotationScore);
        return (
          <section key={meta.id} className={`secv-board-col ${meta.id}`}>
            <header className="secv-board-head">
              <div>
                <h3>
                  <i className={`secv-qdot ${meta.id}`} /> {meta.label}
                </h3>
                <p>{meta.subtitle}</p>
              </div>
              <span className="secv-board-count">{rows.length}</span>
            </header>
            <div className="secv-board-rows">
              {rows.map((sector) => (
                <button
                  key={sector.slug}
                  type="button"
                  className="secv-board-row"
                  onClick={() => onSelect(sector.slug)}
                >
                  <span className="secv-board-name">{cleanSectorName(sector.name)}</span>
                  <span className="secv-board-meta">
                    <span>
                      Score <b>{Math.round(sector.rotationScore)}</b>
                    </span>
                    <span>
                      Mom <b className={sector.momentumScore >= 0 ? 'up' : 'down'}>
                        {sector.momentumScore >= 0 ? '+' : ''}
                        {Math.round(sector.momentumScore)}
                      </b>
                    </span>
                    {sector.topStock && (
                      <span className="secv-board-top">
                        {sector.topStock.symbol}{' '}
                        <b className={(sector.topStock.return ?? 0) >= 0 ? 'up' : 'down'}>
                          {pct1(sector.topStock.return)}
                        </b>
                      </span>
                    )}
                  </span>
                </button>
              ))}
              {rows.length === 0 && <div className="secv-board-empty">No sectors in this quadrant.</div>}
            </div>
          </section>
        );
      })}
    </div>
  );
}
