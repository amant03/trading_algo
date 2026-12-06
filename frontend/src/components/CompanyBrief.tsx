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
  const asOf = note ? new Date(note.asOf).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : null;

  return (
    <section className="panel brief-panel" aria-labelledby={`about-${symbol}`}>
      <header className="brief-head">
        <div>
          <span className="section-kicker">Company profile · Finology Ticker</span>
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
        <p className="brief-empty">
          Finology has no company profile for {symbol} yet.{' '}
          <a href={`https://ticker.finology.in/company/${encodeURIComponent(symbol)}`} target="_blank" rel="noopener noreferrer">
            Open on Finology
          </a>
        </p>
      ) : null}

      {hasMore && (
        <button type="button" className="brief-more-link" onClick={() => setOpen(true)}>
          Business overview, financial analysis and company history <span aria-hidden="true">→</span>
        </button>
      )}

      {note && (
        <p className="brief-source">
          Source: <a href={note.sourceUrl} target="_blank" rel="noopener noreferrer">Finology Ticker</a>.
          Read anonymously{asOf ? ` on ${asOf}` : ''}. Not investment advice.
        </p>
      )}

      <Modal
        open={open}
        onClose={() => setOpen(false)}
        eyebrow={`Finology Ticker · ${symbol}`}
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
              <p className="brief-empty">Finology has no full company note for {symbol}.</p>
            )}
          </section>

          <p className="brief-source">
            Source: <a href={note?.sourceUrl ?? `https://ticker.finology.in/company/${encodeURIComponent(symbol)}`} target="_blank" rel="noopener noreferrer">Finology Ticker</a>.
            Read anonymously through a reader proxy. Figures are as published there and may change.
          </p>
        </div>
      </Modal>
    </section>
  );
}
