import { useId } from 'react';

/** Small “i” affordance used by key ratios and fundamental chart tabs.
 *  `above` opens the explanation over the button (technical labels) instead
 *  of under it; `above="right"` anchors the window by its right edge for
 *  placements near the right side of the screen. */
export default function InfoTip({ text, label = 'What this means', above = false }: { text: string; label?: string; above?: boolean | 'right' }) {
  const id = useId();
  return (
    <span className={`ratio-info${above ? ' ratio-info--above' : ''}${above === 'right' ? ' ratio-info--above-right' : ''}`}>
      <button type="button" className="ratio-info-btn" aria-label={label} aria-describedby={id}>
        i
      </button>
      <span className="ratio-info-pop" role="tooltip" id={id}>
        {text}
      </span>
    </span>
  );
}
