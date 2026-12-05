import { useEffect, useState } from 'react';
import { sanitizeBrief, type CompanyProfile } from '../lib/companyProfile';

const EMPTY: CompanyProfile = { aboutHtml: '', pointsHtml: '', prosHtml: '', consHtml: '' };

export default function CompanyBrief({ symbol, fallback }: { symbol: string; fallback: string | null }) {
  const [profile, setProfile] = useState<CompanyProfile | null>(null);
  const [state, setState] = useState<'loading' | 'ready' | 'miss'>('loading');

  useEffect(() => {
    let live = true;
    setState('loading');
    setProfile(null);
    fetch(`/api/macro?peers=${encodeURIComponent(symbol)}`)
      .then((res) => (res.ok ? res.json() as Promise<{ profile?: Partial<CompanyProfile> }> : null))
      .then((data) => {
        if (!live) return;
        const p = data?.profile ?? {};
        const next: CompanyProfile = {
          aboutHtml: p.aboutHtml?.trim() ?? '',
          pointsHtml: p.pointsHtml?.trim() ?? '',
          prosHtml: p.prosHtml?.trim() ?? '',
          consHtml: p.consHtml?.trim() ?? '',
        };
        if (next.aboutHtml || next.pointsHtml || next.prosHtml || next.consHtml) {
          setProfile(next);
          setState('ready');
        } else setState('miss');
      })
      .catch(() => { if (live) setState('miss'); });
    return () => { live = false; };
  }, [symbol]);

  const about = profile?.aboutHtml ?? EMPTY.aboutHtml;
  const points = profile?.pointsHtml ?? EMPTY.pointsHtml;
  const pros = profile?.prosHtml ?? EMPTY.prosHtml;
  const cons = profile?.consHtml ?? EMPTY.consHtml;

  return (
    <div className="panel brief-panel">
      <div className="panel-title">
        <h3>About</h3>
        <span className="hint">Screener</span>
      </div>
      <div className="brief-scroll">
        {state === 'loading' && !about && <div className="empty">Loading the company note…</div>}
        {about ? (
          <div className="brief-copy" dangerouslySetInnerHTML={{ __html: sanitizeBrief(about) }} />
        ) : state !== 'loading' && fallback ? (
          <div className="brief-copy">{fallback}</div>
        ) : state === 'miss' ? (
          <div className="empty">No company description published for {symbol} yet.</div>
        ) : null}

        <details className="disclosure company-brief-more">
          <summary>Read more: key points, pros and cons</summary>
          <div className="company-brief-more-body">
            <div className="panel-title" style={{ marginTop: 16 }}>
              <h3>Key points</h3>
            </div>
            {points ? (
              <div className="brief-copy brief-points" dangerouslySetInnerHTML={{ __html: sanitizeBrief(points) }} />
            ) : state !== 'loading' ? (
              <div className="empty">No key points published for {symbol} yet.</div>
            ) : null}

            {(pros || cons) && (
              <>
                <div className="panel-title" style={{ marginTop: 16 }}>
                  <h3>Pros &amp; cons</h3>
                  <span className="hint">screen-generated summary</span>
                </div>
                <div className="brief-pc">
                  {pros && (
                    <div className="brief-pc-col">
                      <strong className="brief-pc-pros">Pros</strong>
                      <div className="brief-copy" dangerouslySetInnerHTML={{ __html: sanitizeBrief(pros) }} />
                    </div>
                  )}
                  {cons && (
                    <div className="brief-pc-col">
                      <strong className="brief-pc-cons">Cons</strong>
                      <div className="brief-copy" dangerouslySetInnerHTML={{ __html: sanitizeBrief(cons) }} />
                    </div>
                  )}
                </div>
              </>
            )}

            <p className="hint" style={{ marginTop: 12 }}>
              Company description and highlights sourced from reported company data.
            </p>
          </div>
        </details>
      </div>
    </div>
  );
}
