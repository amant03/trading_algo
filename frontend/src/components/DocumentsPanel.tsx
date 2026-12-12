import { useEffect, useMemo, useState } from 'react';
import {
  docDate,
  loadDocuments,
  type ConcallDocument,
  type DocumentItem,
  type DocumentsSnapshot,
} from '../lib/documents';
import Modal from './Modal';

type AnnTab = 'recent' | 'important' | 'search';
type DocModal = 'announcements' | 'annual' | 'credit' | 'concalls';

const ANN_PREVIEW = 2;
const DOC_PREVIEW = 5;

function ReadMore({ count, shown, onClick }: { count: number; shown: number; onClick: () => void }) {
  if (count <= shown) return null;
  return (
    <button type="button" className="doc-more" onClick={onClick}>
      Read more
    </button>
  );
}

function ItemList({ items, empty, detailed = false }: { items: DocumentItem[]; empty: string; detailed?: boolean }) {
  if (!items.length) return <p className="doc-empty">{empty}</p>;
  return (
    <ul className={detailed ? 'doc-list doc-list-full' : 'doc-list'}>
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

function ConcallList({ calls, onOpenConcalls }: { calls: ConcallDocument[]; onOpenConcalls: () => void }) {
  if (!calls.length) return <p className="doc-empty">No concall documents.</p>;
  return (
    <ul className="doc-list doc-concalls">
      {calls.map((call, index) => (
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
  );
}

const IMPORTANT_RE =
  /result|dividend|board meeting|acquisition|merger|order|approval|resignation|appointment|credit rating|bonus|split|buyback|rights issue|delisting|insolvency|default|penalty|scheme|amalgamation|fundrais|qip|preferential/i;

function importantFromRecent(items: DocumentItem[]): DocumentItem[] {
  return items.filter((item) => IMPORTANT_RE.test(`${item.title} ${item.summary ?? ''}`));
}

export default function DocumentsPanel({ symbol, onOpenConcalls }: { symbol: string; onOpenConcalls: () => void }) {
  const [data, setData] = useState<DocumentsSnapshot | null>(null);
  const [state, setState] = useState<'loading' | 'ready' | 'missing'>('loading');
  const [tab, setTab] = useState<AnnTab>('recent');
  const [query, setQuery] = useState('');
  const [modal, setModal] = useState<DocModal | null>(null);

  useEffect(() => {
    let live = true;
    setState('loading');
    setData(null);
    setTab('recent');
    setQuery('');
    setModal(null);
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
      (item) => item.title.toLowerCase().includes(term) || (item.summary ?? '').toLowerCase().includes(term),
    );
  }, [data, tab, query]);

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

  const annual = data.annualReports.slice(0, DOC_PREVIEW);
  const credit = data.creditRatings.slice(0, DOC_PREVIEW);
  const concalls = data.concalls.slice(0, DOC_PREVIEW);
  const annItems = announcements.slice(0, ANN_PREVIEW);
  const modalTitle =
    modal === 'announcements'
      ? `Announcements · ${tab === 'recent' ? 'Recent' : tab === 'important' ? 'Important' : 'Search'}`
      : modal === 'annual'
        ? 'Annual reports'
        : modal === 'credit'
          ? 'Credit ratings'
          : 'Concalls';
  const modalCount =
    modal === 'announcements'
      ? announcements.length
      : modal === 'annual'
        ? data.annualReports.length
        : modal === 'credit'
          ? data.creditRatings.length
          : data.concalls.length;

  return (
    <section className="panel documents-panel" aria-labelledby="documents-title">
      <div className="panel-title">
        <h3 id="documents-title">Documents</h3>
        <span className="hint">filings, reports, ratings and calls</span>
      </div>

      <div className="documents-grid">
        <article className="doc-card doc-card-announcements">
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
          <div className="doc-body">
            <div className="doc-list-wrap">
              <ul className="doc-list">
                {annItems.map((item, index) => (
                  <li key={`${item.url}-${index}`} className="doc-item">
                    <a href={item.url} target="_blank" rel="noopener noreferrer">
                      {item.title}
                    </a>
                    <span className="doc-meta">{docDate(item.date) ?? ''}</span>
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
          <ReadMore count={announcements.length} shown={ANN_PREVIEW} onClick={() => setModal('announcements')} />
        </article>

        <article className="doc-card">
          <header className="doc-card-head">
            <h4>Annual reports</h4>
          </header>
          <div className="doc-body">
            <ItemList items={annual} empty="No annual reports linked." />
          </div>
          <ReadMore count={data.annualReports.length} shown={DOC_PREVIEW} onClick={() => setModal('annual')} />
        </article>

        <article className="doc-card">
          <header className="doc-card-head">
            <h4>Credit ratings</h4>
          </header>
          <div className="doc-body">
            <ItemList items={credit} empty="No credit-rating actions." />
          </div>
          <ReadMore count={data.creditRatings.length} shown={DOC_PREVIEW} onClick={() => setModal('credit')} />
        </article>

        <article className="doc-card doc-card-concalls">
          <header className="doc-card-head">
            <h4>Concalls</h4>
          </header>
          <div className="doc-body">
            <ConcallList calls={concalls} onOpenConcalls={onOpenConcalls} />
          </div>
          <ReadMore count={data.concalls.length} shown={DOC_PREVIEW} onClick={() => setModal('concalls')} />
        </article>
      </div>

      <Modal
        open={modal != null}
        onClose={() => setModal(null)}
        eyebrow={`${symbol} · ${modalCount} items`}
        title={modalTitle}
      >
        <div className="doc-modal">
          {modal === 'announcements' ? (
            <>
              <ItemList
                items={announcements}
                empty={tab === 'search' ? 'No announcements match this search.' : 'No announcements published.'}
                detailed
              />
              {data.allAnnouncementsUrl ? (
                <a className="doc-modal-all" href={data.allAnnouncementsUrl} target="_blank" rel="noopener noreferrer">
                  All announcements
                </a>
              ) : null}
            </>
          ) : null}
          {modal === 'annual' ? (
            <ItemList items={data.annualReports} empty="No annual reports linked." detailed />
          ) : null}
          {modal === 'credit' ? (
            <ItemList items={data.creditRatings} empty="No credit-rating actions." detailed />
          ) : null}
          {modal === 'concalls' ? (
            <ConcallList
              calls={data.concalls}
              onOpenConcalls={() => {
                setModal(null);
                onOpenConcalls();
              }}
            />
          ) : null}
        </div>
      </Modal>
    </section>
  );
}
