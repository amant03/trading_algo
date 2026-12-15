/**
 * Scroll to a dashboard section by id.
 *
 * Insights sections are plain sections in one continuous scroll (no
 * collapsible disclosures), so a deep link (`/insights#flows`) or a rail
 * click only needs to scroll to the anchor.
 */
export function openAndScrollToId(id: string, behavior: ScrollBehavior = 'smooth'): void {
  const target = document.getElementById(id);
  if (!target) return;
  target.scrollIntoView({ behavior, block: 'start' });
}
