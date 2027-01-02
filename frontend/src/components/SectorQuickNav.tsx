import type { SectorFundamentalsArtifact } from '../lib/sectorFundamentals';

export default function SectorQuickNav({
  pulse,
  onSelect,
}: {
  pulse: SectorFundamentalsArtifact;
  onSelect: (slug: string) => void;
}) {
  return (
    <nav className="secv-sector-nav" aria-label="Sector quick navigation">
      <span className="secv-sector-nav-label">Jump to sector</span>
      <div className="secv-sector-nav-list">
        {pulse.sectors.map((row) => (
          <button
            key={row.slug}
            type="button"
            className="secv-sector-nav-btn"
            onClick={() => onSelect(row.slug)}
          >
            {row.name}
            <small>{Math.round(row.combinedScore)}</small>
          </button>
        ))}
      </div>
    </nav>
  );
}
