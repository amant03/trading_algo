import { useId } from 'react';

/** Small “i” affordance used by key ratios and fundamental chart tabs. */
export default function InfoTip({ text, label = 'What this means' }: { text: string; label?: string }) {
  const id = useId();
  return (
    <span className="ratio-info">
      <button type="button" className="ratio-info-btn" aria-label={label} aria-describedby={id}>
        i
      </button>
      <span className="ratio-info-pop" role="tooltip" id={id}>
        {text}
      </span>
    </span>
  );
}
