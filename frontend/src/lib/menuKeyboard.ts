/**
 * Pure roving-focus index calculation shared by menus, listboxes and tab bars.
 * Returns null when the key is not a navigation key for the orientation, leaving
 * native behaviour (such as Tab) untouched. Empty collections return -1.
 */
export function rovingIndex(
  key: string,
  current: number,
  count: number,
  orientation: 'vertical' | 'horizontal' = 'vertical',
): number | null {
  if (count <= 0) return -1;
  const previousKey = orientation === 'vertical' ? 'ArrowUp' : 'ArrowLeft';
  const nextKey = orientation === 'vertical' ? 'ArrowDown' : 'ArrowRight';
  if (key === nextKey) return current < 0 ? 0 : (current + 1) % count;
  if (key === previousKey) return current < 0 ? count - 1 : (current - 1 + count) % count;
  if (key === 'Home') return 0;
  if (key === 'End') return count - 1;
  return null;
}
