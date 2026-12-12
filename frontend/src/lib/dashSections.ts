/** Dashboard anchors. The left rail and the mobile jump bar both use this list. */
export const DASH_SECTIONS = [
  { id: 'insights', label: 'Top ideas' },
  { id: 'movers', label: 'Movers' },
  { id: 'flows', label: 'Big money' },
  { id: 'news', label: 'News' },
  { id: 'global', label: 'Global' },
  { id: 'signals', label: 'Signals' },
  { id: 'macro', label: 'Commodities' },
] as const;

export type DashSectionId = (typeof DASH_SECTIONS)[number]['id'];
