import { useEffect, useState } from 'react';
import Modal from './Modal';
import { sanitizeBrief } from '../lib/companyProfile';
import { loadCompanyFacts, stockAnalysisCompanyUrl, type CompanyFacts } from '../lib/companyFacts';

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
  const [facts, setFacts] = useState<CompanyFacts | null>(null);
  const [state, setState] = useState<'loading' | 'ready' | 'miss'>('loading');
  const [open, setOpen] = useState(false);

  useEffect(() => {
    let live = true;
    setFacts(null);
    loadCompanyFacts(symbol)
      .then((row) => {
        if (live) setFacts(row);
      })
      .catch(() => {
        if (live) setFacts(null);
      });
    return () => {
      live = false;
    };
  }, [symbol]);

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
          <h2 id={`about-${symbol}`}>About {symbol}</h2>
        </div>
        {hasMore && (
          <button type="button" className="brief-readmore" onClick={() => setOpen(true)}>
            Read full profile <span aria-hidden="true"></span>
          </button>
        )}
      </header>

      {facts && (
        <div className="brief-facts">
          <dl className="brief-facts-grid">
            {([
              ['Sector', facts.sector],
              ['Industry', facts.industry],
              ['Founded', facts.founded],
              ['CEO', facts.ceo],
              ['Exchange', facts.exchange],
              ['Fiscal year', facts.fiscalYear],
              ['Reporting currency', facts.reportingCurrency],
              ['ISIN', facts.isin],
            ] as const)
              .filter(([, value]) => Boolean(value))
              .map(([label, value]) => (
                <div key={label} className="brief-fact">
                  <dt>{label}</dt>
                  <dd>{value}</dd>
                </div>
              ))}
            {facts.website && (
              <div className="brief-fact">
                <dt>Website</dt>
                <dd>
                  <a href={facts.website} target="_blank" rel="noopener noreferrer">
                    {facts.website.replace(/^https?:\/\//, '').replace(/\/$/, '')}
                  </a>
                </dd>
              </div>
            )}
            {facts.address && (
              <div className="brief-fact brief-fact-wide">
                <dt>Headquarters</dt>
                <dd>{facts.address}</dd>
              </div>
            )}
          </dl>

          {facts.executives.length > 0 && (
            <div className="brief-exec">
              <h3>Key executives</h3>
              <ul>
                {facts.executives.slice(0, 6).map((person) => (
                  <li key={`${person.name}-${person.position}`}>
                    <span className="brief-exec-name">{person.name}</span>
                    <span className="brief-exec-role">{person.position}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          <p className="brief-facts-source">
            Company facts from{' '}
            <a href={stockAnalysisCompanyUrl(symbol)} target="_blank" rel="noopener noreferrer">
              StockAnalysis
            </a>
            {facts.fetchedAt
              ? ` · updated ${new Date(facts.fetchedAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}`
              : ''}
          </p>
        </div>
      )}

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
          Business overview, financial analysis and company history <span aria-hidden="true"></span>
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
