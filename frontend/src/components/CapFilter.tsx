import { useId } from 'react';
import {
  CAP_BUCKET_LABEL,
  INDIA_CAP_BUCKETS,
  describeCapFilter,
  toggleCapBucket,
  type CapBucket,
  type CapFilterState,
} from '../lib/capFilter';

/**
 * Shared market-cap filter: choose Include or Exclude, then toggle any mix of
 * cap buckets. No bucket selected means "All caps". Multi-select is deliberate
 * so a user can, for example, include large + mid or exclude small.
 */
export default function CapFilter({
  value,
  onChange,
  buckets = INDIA_CAP_BUCKETS,
  label = 'Market cap',
}: {
  value: CapFilterState;
  onChange: (next: CapFilterState) => void;
  buckets?: CapBucket[];
  label?: string;
}) {
  const labelId = useId();
  const none = value.buckets.length === 0;

  return (
    <div className="cap-filter" role="group" aria-labelledby={labelId} title={describeCapFilter(value)}>
      <span className="cap-filter-label" id={labelId}>{label}</span>
      <div className="seg" role="group" aria-label={`${label} filter mode`}>
        <button
          type="button"
          className={value.mode === 'include' ? 'active' : ''}
          aria-pressed={value.mode === 'include'}
          onClick={() => onChange({ ...value, mode: 'include' })}
          title="Show only the selected market-cap buckets"
        >
          Include
        </button>
        <button
          type="button"
          className={value.mode === 'exclude' ? 'active' : ''}
          aria-pressed={value.mode === 'exclude'}
          onClick={() => onChange({ ...value, mode: 'exclude' })}
          title="Hide the selected market-cap buckets"
        >
          Exclude
        </button>
      </div>
      <div className="cap-filter-buckets" role="group" aria-label={`${label} buckets`}>
        <button
          type="button"
          className={`cap-filter-chip${none ? ' on' : ''}`}
          aria-pressed={none}
          onClick={() => onChange({ ...value, buckets: [] })}
          title="Show every market-cap bucket"
        >
          All
        </button>
        {buckets.map((bucket) => {
          const active = value.buckets.includes(bucket);
          return (
            <button
              key={bucket}
              type="button"
              className={`cap-filter-chip${active ? ' on' : ''}`}
              aria-pressed={active}
              onClick={() => onChange(toggleCapBucket(value, bucket))}
              title={`${value.mode === 'include' ? 'Include' : 'Exclude'} ${CAP_BUCKET_LABEL[bucket]} cap`}
            >
              {CAP_BUCKET_LABEL[bucket]}
            </button>
          );
        })}
      </div>
    </div>
  );
}
