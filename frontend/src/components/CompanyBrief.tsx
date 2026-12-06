import { useEffect, useState } from 'react';
import Modal from './Modal';
import { sanitizeBrief } from '../lib/companyProfile';

interface FinologyNote {
  symbol: string;
  html: string;
  summaryHtml: string;
  briefHtml: string;
  sourceUrl: string;
  asOf: string;
}

export default function CompanyBrief({ symbol }: { symbol: string }) {
  const [note, setNote] = useState<FinologyNote | null>(null);
  const [state, setState] = useState<'loading' | 'ready' | 'miss'>('loading');
  const [open, setOpen] = useState(false);

  useEffect(() => {
    let live = true;
    setState('loading');
    setNote(null);
    fetch(`/api/macro?profile=${encodeURIComponent(symbol)}`)
      .then((res) => (res.ok ? (res.json() as Promise<FinologyNote>) : null))
      .then((data) => {
        if (!live) return;
        if (data?.html) {
          setNote(data);
          setState('ready');
        } else setState('miss');
      })
      .catch(() => { if (live) setState('miss'); });
    return () => { live = false; };
  }, [symbol]);

  const summary = note?.summaryHtml?.trim() ?? '';
  const hasMore = Boolean(note?.briefHtml?.trim() || note?.html?.trim());

  return (
    <section className="panel brief-panel" aria-labelledby={`about-${symbol}`}>
      <header className="brief-head">
        <div>
          <span className="section-kicker">Company profile</span>
          <h2 id={`about-${symbol}`}>About {symbol}</h2>
        </div>
        {hasMore && (
          <button type="button" className="brief-readmore" onClick={() => setOpen(true)}>
            Read full profile <span aria-hidden="true">↗</span>
          </button>
        )}
      </header>

      {state === 'loading' && !summary && (
        <div className="brief-skeleton" aria-label="Loading company profile">
          <span />
          <span />
          <span />
        </div>
      )}

      {summary ? (
        <div className="brief-copy brief-about" dangerouslySetInnerHTML={{ __html: sanitizeBrief(summary) }} />
      ) : state === 'miss' ? (
        <p className="brief-empty">No company profile is available for {symbol} yet.</p>
      ) : null}

      {hasMore && (
        <button type="button" className="brief-more-link" onClick={() => setOpen(true)}>
          Business overview, financial analysis and company history <span aria-hidden="true">→</span>
        </button>
      )}

      <Modal
        open={open}
        onClose={() => setOpen(false)}
        eyebrow="Company profile"
        title="Company profile"
      >
        <div className="profile-sheet">
          <section>
            <h3>About</h3>
            {summary ? (
              <div className="brief-copy" dangerouslySetInnerHTML={{ __html: sanitizeBrief(summary) }} />
            ) : (
              <p className="brief-empty">No summary available.</p>
            )}
          </section>

          {note?.briefHtml?.trim() && (
            <section>
              <h3>Company history &amp; milestones</h3>
              <div className="brief-copy brief-long" dangerouslySetInnerHTML={{ __html: sanitizeBrief(note.briefHtml) }} />
            </section>
          )}

          <section>
            <h3>Business overview &amp; financial analysis</h3>
            {note?.html ? (
              <div className="brief-copy brief-long" dangerouslySetInnerHTML={{ __html: sanitizeBrief(note.html) }} />
            ) : (
              <p className="brief-empty">No full company note is available for {symbol}.</p>
            )}
          </section>

          <p className="brief-source">Educational research, not investment advice.</p>
        </div>
      </Modal>
    </section>
  );
}
