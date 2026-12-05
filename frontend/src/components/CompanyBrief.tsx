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

        <div className="panel-title" style={{ marginTop: 16 }}>
          <h3>Key points</h3>
        </div>
        {points ? (
          <div className="brief-copy brief-points" dangerouslySetInnerHTML={{ __html: sanitizeBrief(points) }} />
        ) : state !== 'loading' ? (
          <div className="empty">No key points on the company page yet.</div>
        ) : null}

        {(pros || cons) && (
          <>
            <div className="panel-title" style={{ marginTop: 16 }}>
              <h3>Pros &amp; cons</h3>
              <span className="hint">machine generated on Screener</span>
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

        <div className="brief-more">
          {/* Screener keeps the complete key-insights note behind its Read More
              modal, which needs a Screener login — link out rather than show a
              truncated version as if it were the whole thing. */}
          <a
            href={`https://www.screener.in/company/${encodeURIComponent(symbol)}/`}
            target="_blank"
            rel="noopener noreferrer"
          >
            Full key insights &amp; company page on Screener ↗
          </a>
        </div>
      </div>
    </div>
  );
}
