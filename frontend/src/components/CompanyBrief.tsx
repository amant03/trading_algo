import { useEffect, useState } from 'react';
import type { CompanyProfile } from '../lib/companyProfile';

export default function CompanyBrief({ symbol, fallback }: { symbol: string; fallback: string | null }) {
  const [profile, setProfile] = useState<CompanyProfile | null>(null);
  const [state, setState] = useState<'loading' | 'ready' | 'miss'>('loading');

  useEffect(() => {
    let live = true;
    setState('loading');
    setProfile(null);
    fetch(`/api/macro?peers=${encodeURIComponent(symbol)}`)
      .then((res) => (res.ok ? res.json() as Promise<{ profile?: CompanyProfile }> : null))
      .then((data) => {
        if (!live) return;
        const about = data?.profile?.aboutHtml?.trim() ?? '';
        const points = data?.profile?.pointsHtml?.trim() ?? '';
        if (about || points) {
          setProfile({ aboutHtml: about, pointsHtml: points });
          setState('ready');
        } else setState('miss');
      })
      .catch(() => { if (live) setState('miss'); });
    return () => { live = false; };
  }, [symbol]);

  const about = profile?.aboutHtml || '';
  const points = profile?.pointsHtml || '';

  return (
    <div className="panel brief-panel">
      <div className="panel-title">
        <h3>About</h3>
        <span className="hint">Screener</span>
      </div>
      <div className="brief-scroll">
        {state === 'loading' && !about && <div className="empty">Loading the company note…</div>}
        {about ? (
          <div className="brief-copy" dangerouslySetInnerHTML={{ __html: about }} />
        ) : state !== 'loading' && fallback ? (
          <div className="brief-copy">{fallback}</div>
        ) : state === 'miss' ? (
          <div className="empty">No company description published for {symbol} yet.</div>
        ) : null}

        <div className="panel-title" style={{ marginTop: 16 }}>
          <h3>Key points</h3>
        </div>
        {points ? (
          <div className="brief-copy brief-points" dangerouslySetInnerHTML={{ __html: points }} />
        ) : state !== 'loading' ? (
          <div className="empty">No key points on the company page yet.</div>
        ) : null}
      </div>
    </div>
  );
}
