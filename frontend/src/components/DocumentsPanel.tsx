import { useEffect, useMemo, useState } from 'react';
import { docDate, loadDocuments, type ConcallDocument, type DocumentItem, type DocumentsSnapshot } from '../lib/documents';

type AnnTab = 'recent' | 'important' | 'search';

function MoreButton({
  open,
  count,
  visible,
  onClick,
}: {
  open: boolean;
  count: number;
  visible: number;
  onClick: () => void;
}) {
  if (count <= visible) return null;
  return (
    <button type="button" className="doc-more" aria-expanded={open} onClick={onClick}>
      {open ? 'Show less' : `Show all ${count}`}
    </button>
  );
}

function ItemList({
  items,
  empty,
}: {
  items: DocumentItem[];
  empty: string;
}) {
  if (!items.length) return <p className="doc-empty">{empty}</p>;
  return (
    <ul className="doc-list">
      {items.map((item, index) => (
        <li key={`${item.url}-${index}`} className="doc-item">
          <a href={item.url} target="_blank" rel="noopener noreferrer">
            {item.title}
          </a>
          <span className="doc-meta">
            {docDate(item.date) ?? item.meta ?? ''}
            {item.date && item.meta ? ` - ${item.meta}` : ''}
          </span>
          {item.summary ? <span className="doc-summary">{item.summary}</span> : null}
        </li>
      ))}
    </ul>
  );
}

const IMPORTANT_RE =
  /result|dividend|board meeting|acquisition|merger|order|approval|resignation|appointment|credit rating|bonus|split|buyback|rights issue|delisting|insolvency|default|penalty|scheme|amalgamation|fundrais|qip|preferential/i;

function importantFromRecent(items: DocumentItem[]): DocumentItem[] {
  return items.filter((item) => IMPORTANT_RE.test(`${item.title} ${item.summary ?? ''}`));
}

export default function DocumentsPanel({
  symbol,
  onOpenConcalls,
}: {
  symbol: string;
  onOpenConcalls: () => void;
}) {
  const [data, setData] = useState<DocumentsSnapshot | null>(null);
  const [state, setState] = useState<'loading' | 'ready' | 'missing'>('loading');
  const [tab, setTab] = useState<AnnTab>('recent');
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState<Record<string, boolean>>({});

  useEffect(() => {
    let live = true;
    setState('loading');
    setData(null);
    setTab('recent');
    setQuery('');
    setOpen({});
    loadDocuments(symbol)
      .then((result) => {
        if (!live) return;
        setData(result);
        setState(result ? 'ready' : 'missing');
      })
      .catch(() => {
        if (live) setState('missing');
      });
    return () => {
      live = false;
    };
  }, [symbol]);

  const announcements = useMemo(() => {
    if (!data) return [];
    if (tab === 'important') {
      return data.announcements.important.length
        ? data.announcements.important
        : importantFromRecent(data.announcements.recent);
    }
    const list = data.announcements.recent;
    if (tab !== 'search' || !query.trim()) return list;
    const term = query.trim().toLowerCase();
    return list.filter(
      (item) =>
        item.title.toLowerCase().includes(term) ||
        (item.summary ?? '').toLowerCase().includes(term),
    );
  }, [data, tab, query]);

  const toggle = (key: string) => setOpen((prev) => ({ ...prev, [key]: !prev[key] }));
  const cap = (key: string, items: unknown[], visible = 4) => (open[key] ? items.length : visible);

  if (state === 'loading') {
    return (
      <section className="panel documents-panel" aria-label="Loading documents">
        <div className="panel-title">
          <h3>Documents</h3>
          <span className="hint">loading filings</span>
        </div>
        <div className="documents-grid">
          {[0, 1, 2, 3].map((index) => (
            <div key={index} className="doc-card doc-card-skeleton" />
          ))}
        </div>
      </section>
    );
  }

  if (state === 'missing' || !data) return null;

  const annual = data.annualReports.slice(0, cap('annual', data.annualReports, 3));
  const credit = data.creditRatings.slice(0, cap('credit', data.creditRatings, 3));
  const concalls = data.concalls.slice(0, open.concalls ? data.concalls.length : 4);
  const annItems = announcements.slice(0, open.announcements ? announcements.length : 2);

  return (
    <section className="panel documents-panel" aria-labelledby="documents-title">
      <div className="panel-title">
        <h3 id="documents-title">Documents</h3>
        <span className="hint">filings, reports, ratings and calls</span>
      </div>

      <div className="documents-grid">
        <article className={`doc-card doc-card-announcements${open.announcements ? ' is-open' : ''}`}>
          <header className="doc-card-head">
            <h4>Announcements</h4>
          </header>
          <div className="doc-tabs" role="tablist" aria-label="Announcement views">
            {(['recent', 'important', 'search'] as AnnTab[]).map((value) => (
              <button
                key={value}
                type="button"
                role="tab"
                aria-selected={tab === value}
                className={`doc-tab${tab === value ? ' active' : ''}`}
                onClick={() => setTab(value)}
              >
                {value === 'recent' ? 'Recent' : value === 'important' ? 'Important' : 'Search'}
              </button>
            ))}
            {data.allAnnouncementsUrl ? (
              <a
                className="doc-tab doc-tab-link"
                href={data.allAnnouncementsUrl}
                target="_blank"
                rel="noopener noreferrer"
              >
                All <span aria-hidden="true"></span>
              </a>
            ) : null}
          </div>
          {tab === 'search' ? (
            <input
              className="doc-search"
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search announcements"
              aria-label="Search announcements"
            />
          ) : null}
          <div className={`doc-body${announcements.length > 2 ? ' has-more' : ''}`}>
            <div className="doc-list-wrap">
              <ul className="doc-list">
                {annItems.map((item, index) => (
                  <li key={`${item.url}-${index}`} className="doc-item">
                    <a href={item.url} target="_blank" rel="noopener noreferrer">
                      {item.title}
                    </a>
                    <span className="doc-meta">{docDate(item.date) ?? ''}</span>
                    {item.summary ? <span className="doc-summary">{item.summary}</span> : null}
                  </li>
                ))}
              </ul>
              {!annItems.length ? (
                <p className="doc-empty">
                  {tab === 'search' ? 'No announcements match this search.' : 'No announcements published.'}
                </p>
              ) : null}
            </div>
          </div>
          <MoreButton
            open={Boolean(open.announcements)}
            count={announcements.length}
            visible={2}
            onClick={() => toggle('announcements')}
          />
        </article>

        <article className={`doc-card${open.annual ? ' is-open' : ''}`}>
          <header className="doc-card-head">
            <h4>Annual reports</h4>
          </header>
          <div className={`doc-body${data.annualReports.length > 3 ? ' has-more' : ''}`}>
            <ItemList items={annual} empty="No annual reports linked." />
          </div>
          <MoreButton
            open={Boolean(open.annual)}
            count={data.annualReports.length}
            visible={3}
            onClick={() => toggle('annual')}
          />
        </article>

        <article className={`doc-card${open.credit ? ' is-open' : ''}`}>
          <header className="doc-card-head">
            <h4>Credit ratings</h4>
          </header>
          <div className={`doc-body${data.creditRatings.length > 3 ? ' has-more' : ''}`}>
            <ItemList items={credit} empty="No credit-rating actions." />
          </div>
          <MoreButton
            open={Boolean(open.credit)}
            count={data.creditRatings.length}
            visible={3}
            onClick={() => toggle('credit')}
          />
        </article>

        <article className={`doc-card doc-card-concalls${open.concalls ? ' is-open' : ''}`}>
          <header className="doc-card-head">
            <h4>Concalls</h4>
          </header>
          <div className={`doc-body${data.concalls.length > 4 ? ' has-more' : ''}`}>
            {concalls.length ? (
              <ul className="doc-list doc-concalls">
                {concalls.map((call: ConcallDocument, index) => (
                  <li key={`${call.period}-${index}`} className="doc-concall">
                    <span className="doc-period">{call.period}</span>
                    <span className="doc-chips">
                      {call.transcript ? (
                        <a className="doc-chip" href={call.transcript} target="_blank" rel="noopener noreferrer">
                          Transcript
                        </a>
                      ) : null}
                      <button type="button" className="doc-chip doc-chip-ai" onClick={onOpenConcalls}>
                        AI Summary
                      </button>
                      {call.ppt ? (
                        <a className="doc-chip" href={call.ppt} target="_blank" rel="noopener noreferrer">
                          PPT
                        </a>
                      ) : null}
                      {call.rec ? (
                        <a className="doc-chip" href={call.rec} target="_blank" rel="noopener noreferrer">
                          REC
                        </a>
                      ) : null}
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="doc-empty">No concall documents.</p>
            )}
          </div>
          <MoreButton
            open={Boolean(open.concalls)}
            count={data.concalls.length}
            visible={4}
            onClick={() => toggle('concalls')}
          />
        </article>
      </div>
    </section>
  );
}
