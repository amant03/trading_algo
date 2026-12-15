/** Dashboard anchors in page order. The jump bar below the mood panel uses this list. */
export const DASH_SECTIONS = [
  { id: 'movers', label: 'Movers' },
  { id: 'flows', label: 'Big money' },
  { id: 'insights', label: 'Top ideas' },
  { id: 'news', label: 'News' },
  { id: 'signals', label: 'Signals' },
  { id: 'global', label: 'Global' },
  { id: 'macro', label: 'Commodities' },
] as const;

export type DashSectionId = (typeof DASH_SECTIONS)[number]['id'];
