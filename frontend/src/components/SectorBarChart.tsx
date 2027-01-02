export interface SectorBarRow {
  slug: string;
  name: string;
  value: number;
  display: string;
  sub?: string;
  tone?: 'up' | 'down' | 'accent' | '';
}

export default function SectorBarChart({
  rows,
  onSelect,
  emptyText = 'No data for this chart.',
}: {
  rows: SectorBarRow[];
  onSelect: (slug: string) => void;
  emptyText?: string;
}) {
  if (!rows.length) return <p className="secv-chart-hint">{emptyText}</p>;
  const max = Math.max(...rows.map((row) => Math.abs(row.value)), 1);
  return (
    <div className="secv-bar-chart">
      {rows.map((row) => {
        const width = Math.max(3, (Math.abs(row.value) / max) * 100);
        return (
          <button
            key={row.slug}
            type="button"
            className="secv-bar-row"
            onClick={() => onSelect(row.slug)}
          >
            <span className="secv-bar-name">
              <b>{row.name}</b>
              {row.sub && <small>{row.sub}</small>}
            </span>
            <span className="secv-bar-track" aria-hidden="true">
              <i className={row.tone ?? 'accent'} style={{ width: `${width}%` }} />
            </span>
            <span className={`secv-bar-value ${row.tone ?? ''}`}>{row.display}</span>
          </button>
        );
      })}
    </div>
  );
}
