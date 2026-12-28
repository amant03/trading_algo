/**
 * `getBoundingClientRect()` returns visual pixels, already multiplied by the
 * CSS `zoom` on <html> (design.css sets 110% on desktop). A fixed element's
 * `top` is laid out in unzoomed CSS pixels and then scaled by that same zoom,
 * so feeding the raw bounding height into `top` double-scales it and leaves a
 * gap below the topbar. Convert back to layout pixels before storing it.
 */
export function topbarCssHeight(visualHeight: number, htmlZoom: number): number {
  const zoom = Number.isFinite(htmlZoom) && htmlZoom > 0 ? htmlZoom : 1;
  return visualHeight / zoom;
}
