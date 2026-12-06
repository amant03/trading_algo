import { useEffect, useState } from 'react';
import Modal from './Modal';
import { sanitizeBrief, type CompanyProfile } from '../lib/companyProfile';
import { fetchScreenerCompany } from '../lib/screenerCompany';

interface FinologyNote {
  symbol: string;
  html: string;
  sourceUrl: string;
  asOf: string;
}

export default function CompanyBrief({ symbol, fallback }: { symbol: string; fallback: string | null }) {
  const [profile, setProfile] = useState<CompanyProfile | null>(null);
  const [state, setState] = useState<'loading' | 'ready' | 'miss'>('loading');
  const [open, setOpen] = useState(false);
  const [finology, setFinology] = useState<FinologyNote | null>(null);
  const [finologyState, setFinologyState] = useState<'idle' | 'loading' | 'miss'>('idle');

  useEffect(() => {
    let live = true;
    setState('loading');
    setProfile(null);
    fetchScreenerCompany(symbol)
      .then((data) => {
        if (!live) return;
        const p = data?.profile;
        const next: CompanyProfile = {
          aboutHtml: p?.aboutHtml?.trim() ?? '',
          pointsHtml: p?.pointsHtml?.trim() ?? '',
          prosHtml: p?.prosHtml?.trim() ?? '',
          consHtml: p?.consHtml?.trim() ?? '',
          ratios: Array.isArray(p?.ratios) ? p.ratios : [],
          noteGated: p?.noteGated ?? false,
        };
        if (next.aboutHtml || next.pointsHtml || next.prosHtml || next.consHtml) {
          setProfile(next);
          setState('ready');
        } else setState('miss');
      })
      .catch(() => { if (live) setState('miss'); });
    return () => { live = false; };
  }, [symbol]);

  useEffect(() => {
    if (!open) return;
    let live = true;
    setFinologyState('loading');
    setFinology(null);
    fetch(`/api/macro?profile=${encodeURIComponent(symbol)}`)
      .then((res) => (res.ok ? (res.json() as Promise<FinologyNote>) : null))
      .then((data) => {
        if (!live) return;
        if (data?.html) {
          setFinology(data);
          setFinologyState('idle');
        } else setFinologyState('miss');
      })
      .catch(() => { if (live) setFinologyState('miss'); });
    return () => { live = false; };
  }, [open, symbol]);

  const about = profile?.aboutHtml ?? '';
  const points = profile?.pointsHtml ?? '';
  const pros = profile?.prosHtml ?? '';
  const cons = profile?.consHtml ?? '';
  const ratios = profile?.ratios ?? [];
  const hasMore = Boolean(points || pros || cons || ratios.length);
  const pointsPlain = points.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();

  return (
    <section className="panel brief-panel" aria-labelledby={`about-${symbol}`}>
      <header className="brief-head">
        <div>
          <span className="section-kicker">Company profile · Screener.in</span>
          <h2 id={`about-${symbol}`}>About {symbol}</h2>
        </div>
        {hasMore && (
          <button type="button" className="brief-readmore" onClick={() => setOpen(true)}>
            Read full profile <span aria-hidden="true">↗</span>
          </button>
        )}
      </header>

      {state === 'loading' && !about && (
        <div className="brief-skeleton" aria-label="Loading company profile">
          <span />
          <span />
          <span />
        </div>
      )}

      {about ? (
        <div className="brief-copy brief-about" dangerouslySetInnerHTML={{ __html: sanitizeBrief(about) }} />
      ) : state !== 'loading' && fallback ? (
        <p className="brief-copy brief-about">{fallback}</p>
      ) : state === 'miss' ? (
        <p className="brief-empty">No company description has been published for {symbol} yet.</p>
      ) : null}

      {(pros || cons) && (
        <div className={`brief-pc${pros && cons ? '' : ' single'}`} aria-label="Pros and cons">
          {pros && (
            <div className="brief-pc-col brief-pc-col-pros">
              <div className="brief-pc-label"><span aria-hidden="true">+</span> Pros</div>
              <div className="brief-copy" dangerouslySetInnerHTML={{ __html: sanitizeBrief(pros) }} />
            </div>
          )}
          {cons && (
            <div className="brief-pc-col brief-pc-col-cons">
              <div className="brief-pc-label"><span aria-hidden="true">−</span> Cons</div>
              <div className="brief-copy" dangerouslySetInnerHTML={{ __html: sanitizeBrief(cons) }} />
            </div>
          )}
        </div>
      )}

      {ratios.length > 0 && (
        <div className="brief-facts">
          <div className="brief-facts-head">
            <span>Key ratios</span>
            <span>Screener.in</span>
          </div>
          <dl className="brief-facts-grid">
            {ratios
              .filter((row) => /market cap|stock p\/e|book value|dividend yield|\broe\b|\broce\b/i.test(row.label))
              .slice(0, 6)
              .map((row) => (
                <div key={row.label}>
                  <dt>{row.label}</dt>
                  <dd>{row.value}</dd>
                </div>
              ))}
          </dl>
        </div>
      )}

      {hasMore && (
        <button type="button" className="brief-more-link" onClick={() => setOpen(true)}>
          Key points, full pros &amp; cons and ratios <span aria-hidden="true">→</span>
        </button>
      )}

      <p className="brief-source">
        Description and highlights are sourced from the company&apos;s Screener.in page. Pros and cons are
        machine generated by Screener and are not investment advice.
      </p>

      <Modal
        open={open}
        onClose={() => setOpen(false)}
        eyebrow={`Screener.in · ${symbol}`}
        title="Company profile"
      >
        <div className="profile-sheet">
          <section>
            <h3>About</h3>
            {about ? (
              <div className="brief-copy" dangerouslySetInnerHTML={{ __html: sanitizeBrief(about) }} />
            ) : (
              <p className="brief-empty">{fallback || 'No description available.'}</p>
            )}
          </section>

          <section>
            <h3>Key points</h3>
            {points ? (
              <div className="brief-copy brief-points" dangerouslySetInnerHTML={{ __html: sanitizeBrief(points) }} />
            ) : (
              <p className="brief-empty">No key points supplied for this company.</p>
            )}
            {profile?.noteGated && (
              <div className="brief-gated">
                <p>
                  Screener gates the complete key-points note behind its premium plan. This modal shows every public
                  field — About, public key points, pros, cons and ratios. A premium Screener session will load the
                  full note automatically.
                </p>
                <div className="brief-gated-links">
                  <a
                    href={`https://www.screener.in/company/${encodeURIComponent(symbol)}/consolidated/`}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    Open on Screener <span aria-hidden="true">↗</span>
                  </a>
                  <a href="https://www.screener.in/premium/" target="_blank" rel="noopener noreferrer">
                    Screener premium <span aria-hidden="true">↗</span>
                  </a>
                </div>
              </div>
            )}
            {!profile?.noteGated && pointsPlain.length > 0 && pointsPlain.length < 160 && (
              <div className="brief-gated">
                <p>
                  Screener serves the complete key-points note only to signed-in visitors. This is the full public
                  excerpt; the deeper note is gated behind their login.
                </p>
                <a
                  href={`https://www.screener.in/company/${encodeURIComponent(symbol)}/consolidated/`}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  Open the company page on Screener <span aria-hidden="true">↗</span>
                </a>
              </div>
            )}
          </section>

          <section>
            <h3>Pros &amp; cons</h3>
            {pros || cons ? (
              <div className={`brief-pc${pros && cons ? '' : ' single'}`}>
                {pros && (
                  <div className="brief-pc-col brief-pc-col-pros">
                    <div className="brief-pc-label"><span aria-hidden="true">+</span> Pros</div>
                    <div className="brief-copy" dangerouslySetInnerHTML={{ __html: sanitizeBrief(pros) }} />
                  </div>
                )}
                {cons && (
                  <div className="brief-pc-col brief-pc-col-cons">
                    <div className="brief-pc-label"><span aria-hidden="true">−</span> Cons</div>
                    <div className="brief-copy" dangerouslySetInnerHTML={{ __html: sanitizeBrief(cons) }} />
                  </div>
                )}
              </div>
            ) : (
              <p className="brief-empty">No pros or cons have been generated for this company.</p>
            )}
          </section>

          <section>
            <h3>Business overview &amp; financial analysis</h3>
            {finologyState === 'loading' && (
              <div className="brief-skeleton" aria-label="Loading Finology company note">
                <span />
                <span />
                <span />
                <span />
              </div>
            )}
            {finology && (
              <>
                <div className="brief-copy brief-long" dangerouslySetInnerHTML={{ __html: sanitizeBrief(finology.html) }} />
                <p className="brief-source">
                  Source: <a href={finology.sourceUrl} target="_blank" rel="noopener noreferrer">Finology Ticker</a>.
                  Fetched anonymously through a reader proxy.
                </p>
              </>
            )}
            {finologyState === 'miss' && (
              <p className="brief-empty">
                Finology has no full business and financial note for {symbol} yet.{' '}
                <a href={`https://ticker.finology.in/company/${encodeURIComponent(symbol)}`} target="_blank" rel="noopener noreferrer">
                  Open on Finology
                </a>
              </p>
            )}
          </section>

          {ratios.length > 0 && (
            <section>
              <h3>Key ratios</h3>
              <dl className="profile-ratios">
                {ratios.map((row) => (
                  <div key={row.label}>
                    <dt>{row.label}</dt>
                    <dd>{row.value}</dd>
                  </div>
                ))}
              </dl>
            </section>
          )}

          <p className="brief-source">
            Source: <a href={`https://www.screener.in/company/${encodeURIComponent(symbol)}/consolidated/`} target="_blank" rel="noopener noreferrer">screener.in/company/{symbol}</a>.
            Figures are as published there and may change.
          </p>
        </div>
      </Modal>
    </section>
  );
}
