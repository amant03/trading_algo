import type { ConsolidationView } from '../types';
import { useBasis } from '../lib/basisContext';

const LABEL: Record<ConsolidationView, string> = {
  consolidated: 'Consolidated',
  standalone: 'Standalone',
};

export default function BasisToggle() {
  const { resolution, view, isOverride, fallbackUsed, setView, resetToSectorDefault } = useBasis();
  const { available, preferred, policy } = resolution;

  if (!available.length) return null;

  const hasBoth = available.length > 1;
  const defaultLabel = LABEL[preferred];

  return (
    <div className="basis-bar" role="group" aria-label="Financial statements basis">
      <div className="basis-bar-row">
        <span className="basis-bar-label">Accounts basis</span>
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
          <span className="basis-bar-only">{LABEL[view]} only</span>
        )}
        <span className="basis-bar-note">
          Sector default: <b>{defaultLabel}</b>
          {isOverride ? ' (overridden)' : ''}
        </span>
        {isOverride && (
          <button type="button" className="btn slim basis-reset" onClick={resetToSectorDefault}>
            Use sector default
          </button>
        )}
      </div>
      {isOverride ? (
        <p className="basis-notice basis-notice-warn" role="status">
          You are viewing <b>{LABEL[view]}</b> accounts. According to our analysis, {policy.group.toLowerCase()} stocks
          are read on <b>{defaultLabel}</b> accounts: {policy.reason}
        </p>
      ) : fallbackUsed ? (
        <p className="basis-notice" role="status">
          {defaultLabel} accounts are not published for this stock, so we are showing <b>{LABEL[view]}</b> accounts.
        </p>
      ) : hasBoth ? (
        <p className="basis-notice" role="status">
          Our analysis reads {policy.group.toLowerCase()} stocks on <b>{defaultLabel}</b> accounts: {policy.reason}
        </p>
      ) : (
        <p className="basis-notice" role="status">
          Only {LABEL[view].toLowerCase()} accounts are published for this stock.
        </p>
      )}
    </div>
  );
}
