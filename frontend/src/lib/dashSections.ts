/** Dashboard anchors. The left rail and the mobile jump bar both use this list. */
export const DASH_SECTIONS = [
  { id: 'insights', label: 'Ideas' },
  { id: 'movers', label: 'Movers' },
  { id: 'news', label: 'News' },
  { id: 'flows', label: 'Big money' },
  { id: 'signals', label: 'Signals' },
  { id: 'commodities', label: 'Commodities' },
  { id: 'correlation', label: 'What connects' },
] as const;

export type DashSectionId = (typeof DASH_SECTIONS)[number]['id'];
