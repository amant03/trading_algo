import type { ConsolidationView } from '../types';
import { useBasis } from '../lib/basisContext';

const LABEL: Record<ConsolidationView, string> = {
  consolidated: 'Consolidated',
  standalone: 'Standalone',
};

export function BasisNotice() {
  const { resolution, view, isOverride, fallbackUsed } = useBasis();
  const { available, preferred, policy } = resolution;
  if (!available.length) return null;
  const hasBoth = available.length > 1;
  const defaultLabel = LABEL[preferred];
  return (
    <div className="basis-notice-row">
      {isOverride ? (
        <p className="basis-notice basis-notice-warn" role="status">
          You are viewing <b>{LABEL[view]}</b> accounts. According to our analysis, {policy.group}{' '}
          are read on <b>{defaultLabel}</b> accounts: {policy.reason}
        </p>
      ) : fallbackUsed ? (
        <p className="basis-notice" role="status">
          {defaultLabel} accounts are not published for this stock, so we are showing <b>{LABEL[view]}</b> accounts.
        </p>
      ) : hasBoth ? (
        <p className="basis-notice" role="status">
          Our analysis reads {policy.group} on <b>{defaultLabel}</b> accounts: {policy.reason}
        </p>
      ) : (
        <p className="basis-notice" role="status">
          Only {LABEL[view].toLowerCase()} accounts are published for this stock.
        </p>
      )}
    </div>
  );
}

export default function BasisToggle() {
  const { resolution, view, isOverride, setView, resetToSectorDefault } = useBasis();
  const { available, preferred, policy } = resolution;

  if (!available.length) return null;

  const hasBoth = available.length > 1;
  const defaultLabel = LABEL[preferred];
  const title = `Sector default: ${defaultLabel} accounts. ${policy.reason}`;

  return (
    <div className="basis-inline" role="group" aria-label="Financial statements basis" title={title}>
      <span className="basis-inline-label">Accounts</span>
      {hasBoth ? (
        <div className="seg basis-seg" role="tablist" aria-label="Consolidated or standalone">
          {(['consolidated', 'standalone'] as ConsolidationView[])
            .filter((item) => available.includes(item))
            .map((item) => (
              <button
                key={item}
                type="button"
                role="tab"
                aria-selected={item === view}
                className={item === view ? 'active' : ''}
                onClick={() => setView(item)}
              >
                {LABEL[item]}
              </button>
            ))}
        </div>
      ) : (
        <span className="basis-inline-only">{LABEL[view]} only</span>
      )}
      {isOverride && (
        <button type="button" className="btn slim basis-reset-inline" onClick={resetToSectorDefault}>
          Use sector default
        </button>
      )}
    </div>
  );
}
