/**
 * Size the Ask panel in unzoomed layout pixels so it always fits between the
 * sticky top bar and the floating button. `100dvh` is not scaled by the root
 * CSS zoom (design.css sets html { zoom: 1.1 } on desktop), while fixed offsets
 * and the panel's own height are, so a raw `calc(100dvh - ...)` can push the
 * panel header above the viewport on shorter/zoomed windows.
 */
export interface AskPanelMetrics {
  viewportHeight: number;
  zoom: number;
  /** Computed `bottom` of the fixed panel, in layout CSS pixels. */
  bottom: number;
  /** Visual bottom edge of the top bar, from getBoundingClientRect(). */
  topbarBottom: number;
  min?: number;
  max?: number;
  gap?: number;
}

export function askPanelHeight(metrics: AskPanelMetrics): number {
  const zoom = Number.isFinite(metrics.zoom) && metrics.zoom > 0 ? metrics.zoom : 1;
  const min = metrics.min ?? 260;
  const max = metrics.max ?? 640;
  const gap = metrics.gap ?? 12;
  const viewportLayout = metrics.viewportHeight / zoom;
  const topbarLayout = Math.max(0, metrics.topbarBottom) / zoom;
  const topReserve = Math.max(gap, topbarLayout + gap);
  const available = viewportLayout - metrics.bottom - topReserve;
  return Math.round(Math.max(min, Math.min(max, available)));
}
