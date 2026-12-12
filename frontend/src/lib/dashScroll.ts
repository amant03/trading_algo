/**
 * Open the disclosure that owns a dashboard anchor, then scroll to it.
 *
 * Sections on the Insights page are native <details> elements. A deep link
 * (`/insights#flows`) or a rail click must reveal the section before scrolling,
 * otherwise the browser scrolls to a hidden target.
 */
export function openAndScrollToId(id: string, behavior: ScrollBehavior = 'smooth'): void {
  const target = document.getElementById(id);
  if (!target) return;

  const owner = target.closest('details');
  const justOpened = owner != null && !owner.open;
  if (owner && justOpened) owner.open = true;

  // When a deep link lands inside a closed section, scroll to the section
  // header so the user sees what opened. Otherwise honour the exact anchor.
  const scrollTarget = justOpened && owner ? owner : target;
  scrollTarget.scrollIntoView({ behavior, block: 'start' });
}
