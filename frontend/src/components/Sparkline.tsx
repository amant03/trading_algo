export function Sparkline({ points, width = 112, height = 32, up = true, fluid = false }: { points: number[]; width?: number; height?: number; up?: boolean; fluid?: boolean }) {
  if (points.length < 2) return <span className="dim">—</span>;
  const min = Math.min(...points);
  const max = Math.max(...points);
  const range = max - min || 1;
  const stepX = width / (points.length - 1);
  const yOf = (p: number) => height - 4 - ((p - min) / range) * (height - 8);
  const line = points
    .map((p, i) => `${i === 0 ? 'M' : 'L'}${(i * stepX).toFixed(1)},${yOf(p).toFixed(1)}`)
    .join(' ');
  const area = `${line} L${width.toFixed(1)},${(height - 1).toFixed(1)} L0,${(height - 1).toFixed(1)} Z`;
  const color = up ? 'var(--up)' : 'var(--down)';
  const first = points[0];
  const last = points[points.length - 1];
  return (
    <svg
      className="spark"
      viewBox={`0 0 ${width} ${height}`}
      width={fluid ? '100%' : width}
      height={height}
      preserveAspectRatio="none"
      role="img"
      aria-label={`Daily close from ${first} to ${last}`}
      style={{ display: 'block' }}
    >
      <path d={area} style={{ fill: color, opacity: 0.16 }} />
      <path d={line} fill="none" strokeWidth={1.6} strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" style={{ stroke: color }} />
    </svg>
  );
}
