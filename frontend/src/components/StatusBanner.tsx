import { useLive } from '../ws';
import { feedNotice } from '../lib/feedStatus';

/** Shown only when quotes are delayed or reconnecting, never for normal states. */
export default function StatusBanner() {
  const mode = useLive((s) => s.mode);
  const overview = useLive((s) => s.overview);
  const snapshotAt = useLive((s) => s.snapshotAt);
  const notice = feedNotice({
    mode,
    updatedAt: overview?.updatedAt ?? null,
    snapshotAt,
  });

  if (!notice) return null;

  return (
    <div className={`status-banner status-${notice.tone}`} role="status">
      <span className="status-banner-text">{notice.text}</span>
      {notice.detail && <span className="status-banner-meta">{notice.detail}</span>}
    </div>
  );
}
