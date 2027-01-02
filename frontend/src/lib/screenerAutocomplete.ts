import { rovingIndex } from './menuKeyboard';
import type { Phase } from './screenerQuery';

export type QueryKeyAction =
  | { type: 'none'; preventDefault: false }
  | { type: 'highlight'; index: number; preventDefault: true }
  | { type: 'select'; index: number; preventDefault: true }
  | { type: 'close'; preventDefault: false }
  | { type: 'commit-value'; preventDefault: true }
  | { type: 'backspace-token'; preventDefault: true }
  | { type: 'run'; preventDefault: true };

export interface QueryKeyContext {
  /** True only when the suggestion listbox is visible. */
  open: boolean;
  optionCount: number;
  activeIndex: number;
  phase: Phase;
  fragment: string;
}

/**
 * Pure keyboard decision for the screener query combobox.
 * Tab always returns `none` with `preventDefault: false` so focus moves
 * naturally to the next control (WCAG 2.1.2 No Keyboard Trap). Arrow keys move
 * the highlighted option only while the popup is open; Enter selects an option
 * only while open with options, otherwise commits a value or runs the screen.
 */
export function queryKeyDecision(key: string, context: QueryKeyContext): QueryKeyAction {
  if (key === 'Tab') return { type: 'none', preventDefault: false };

  if (key === 'ArrowDown' || key === 'ArrowUp') {
    if (!context.open || context.optionCount <= 0) return { type: 'none', preventDefault: false };
    const current = Math.min(Math.max(context.activeIndex, 0), context.optionCount - 1);
    const next = rovingIndex(key, current, context.optionCount, 'vertical');
    return { type: 'highlight', index: next ?? 0, preventDefault: true };
  }

  if (key === 'Enter') {
    if (context.open && context.optionCount > 0) {
      const index = Math.min(Math.max(context.activeIndex, 0), context.optionCount - 1);
      return { type: 'select', index, preventDefault: true };
    }
    if (context.phase === 'value' || context.phase === 'value2') {
      return { type: 'commit-value', preventDefault: true };
    }
    return { type: 'run', preventDefault: true };
  }

  if (key === 'Escape') return { type: 'close', preventDefault: false };

  if (key === 'Backspace' && context.fragment === '') {
    return { type: 'backspace-token', preventDefault: true };
  }

  return { type: 'none', preventDefault: false };
}
