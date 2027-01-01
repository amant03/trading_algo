import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { Link, useLocation } from 'react-router-dom';
import { askSite, parseInline, safeAskPath, type AskMessage, type AskSegment, type AskSource } from '../lib/askChat';
import { askPanelHeight } from '../lib/askPanelSize';
import { isStockPath } from '../lib/stockNav';

const STORAGE_KEY = 'ask-chat:v1';
const MAX_SAVED = 30;

const FAB_ICON = (
  <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M20 11.5a8 8 0 0 1-8 8H6l-3 2 1-5.2A8 8 0 1 1 20 11.5Z" />
    <path d="M8.5 10.5h.01M12 10.5h.01M15.5 10.5h.01" strokeWidth="2.4" />
  </svg>
);

const MARK_ICON = (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M20 11.5a8 8 0 0 1-8 8H6l-3 2 1-5.2A8 8 0 1 1 20 11.5Z" />
    <path d="M8.5 10.5h.01M12 10.5h.01M15.5 10.5h.01" strokeWidth="2.4" />
  </svg>
);

const SEND_ICON = (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M12 19V5" />
    <path d="m5 12 7-7 7 7" />
  </svg>
);

const CLOSE_ICON = (
  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
    <path d="M6 6l12 12M18 6 6 18" />
  </svg>
);

function loadStored(): AskMessage[] {
  try {
    const raw = sessionStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const rows = JSON.parse(raw) as AskMessage[];
    if (!Array.isArray(rows)) return [];
    return rows
      .filter((m) => (m.role === 'user' || m.role === 'assistant') && typeof m.content === 'string' && m.content.trim())
      .map((m) => {
        const sources: AskSource[] = [];
        if (Array.isArray(m.sources)) {
          for (const source of m.sources) {
            if (!source || typeof source.label !== 'string' || typeof source.path !== 'string') continue;
            const path = safeAskPath(source.path);
            if (path) sources.push({ label: source.label.slice(0, 80), path });
            if (sources.length >= 4) break;
          }
        }
        return {
          role: m.role,
          content: m.content.slice(0, 3200),
          ...(sources.length ? { sources } : {}),
        };
      })
      .slice(-MAX_SAVED);
  } catch {
    return [];
  }
}

function symbolFromPath(pathname: string): string | null {
  const match = pathname.match(/^\/stock\/([^/]+)/);
  if (!match) return null;
  try {
    return decodeURIComponent(match[1]).toUpperCase();
  } catch {
    return match[1].toUpperCase();
  }
}

function Segments({ segments, onNavigate }: { segments: AskSegment[]; onNavigate: () => void }) {
  return (
    <>
      {segments.map((segment, index) => {
        if (segment.link) {
          return (
            <Link
              key={index}
              to={segment.link}
              className="ask-inline-link"
              onClick={onNavigate}
              {...(isStockPath(segment.link) ? { target: '_blank', rel: 'noopener noreferrer' } : {})}
            >
              {segment.text}
            </Link>
          );
        }
        return segment.bold ? <b key={index}>{segment.text}</b> : <span key={index}>{segment.text}</span>;
      })}
    </>
  );
}

function parseTableRow(line: string): string[] {
  return line.trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map((cell) => cell.trim());
}

function AnswerBody({ content, onNavigate }: { content: string; onNavigate: () => void }) {
  const lines = content.replace(/\r\n/g, '\n').split('\n');
  const blocks: ReactNode[] = [];
  let bullets: string[] = [];
  let numbered: string[] = [];
  let tableLines: string[] = [];

  const inline = (text: string) => <Segments segments={parseInline(text)} onNavigate={onNavigate} />;

  const flushTable = () => {
    if (!tableLines.length) return;
    const rows = tableLines.map(parseTableRow);
    const filtered = rows.filter((row, index) => !(index === 1 && row.every((cell) => /^:?-{2,}:?$/.test(cell))));
    tableLines = [];
    if (!filtered.length) return;
    const [head, ...body] = filtered;
    blocks.push(
      <div key={`table-${blocks.length}`} className="ask-table-wrap">
        <table className="ask-table">
          <thead>
            <tr>{head.map((cell, i) => <th key={i}>{inline(cell)}</th>)}</tr>
          </thead>
          {body.length > 0 && (
            <tbody>
              {body.map((row, rowIndex) => (
                <tr key={rowIndex}>
                  {row.map((cell, i) => <td key={i}>{inline(cell)}</td>)}
                </tr>
              ))}
            </tbody>
          )}
        </table>
      </div>,
    );
  };

  const flushLists = () => {
    if (bullets.length) {
      const items = bullets;
      bullets = [];
      blocks.push(
        <ul key={`ul-${blocks.length}`} className="ask-list">
          {items.map((line, index) => <li key={index}>{inline(line)}</li>)}
        </ul>,
      );
    }
    if (numbered.length) {
      const items = numbered;
      numbered = [];
      blocks.push(
        <ol key={`ol-${blocks.length}`} className="ask-list">
          {items.map((line, index) => <li key={index}>{inline(line)}</li>)}
        </ol>,
      );
    }
  };

  const flush = () => {
    flushTable();
    flushLists();
  };

  for (const raw of lines) {
    const line = raw.trim();
    if (line.startsWith('|') && line.includes('|')) {
      flushLists();
      tableLines.push(line);
      continue;
    }
    if (tableLines.length) {
      flushTable();
    }
    const heading = line.match(/^#{1,6}\s+(.*)$/);
    if (heading) {
      flush();
      blocks.push(<h4 key={`h-${blocks.length}`} className="ask-h">{inline(heading[1])}</h4>);
      continue;
    }
    const soloBold = line.match(/^\*\*([^*]+)\*\*:?$/);
    if (soloBold) {
      flush();
      blocks.push(<h4 key={`h-${blocks.length}`} className="ask-h">{soloBold[1]}</h4>);
      continue;
    }
    if (/^-{3,}$/.test(line)) {
      flush();
      continue;
    }
    const bullet = line.match(/^[-*•]\s+(.*)$/);
    if (bullet) {
      numbered = [];
      bullets.push(bullet[1]);
      continue;
    }
    const numberedMatch = line.match(/^\d+[.)]\s+(.*)$/);
    if (numberedMatch) {
      bullets = [];
      numbered.push(numberedMatch[1]);
      continue;
    }
    flush();
    if (!line) continue;
    if (/^Disclaimer:/i.test(line)) {
      blocks.push(<p key={`d-${blocks.length}`} className="ask-disclaimer">{inline(line)}</p>);
      continue;
    }
    const sourceLine = /^(?:Source|Chapter|Related|Sections?):/i.test(line);
    blocks.push(
      <p key={`p-${blocks.length}`} className={sourceLine ? 'ask-para ask-source-line' : 'ask-para'}>
        {inline(line)}
      </p>,
    );
  }
  flush();
  return <div className="ask-body">{blocks}</div>;
}

function Suggestions({ suggestions, busy, onPick }: { suggestions: string[]; busy: boolean; onPick: (text: string) => void }) {
  return (
    <div className="ask-suggest">
      {suggestions.map((suggestion) => (
        <button key={suggestion} type="button" className="ask-suggestion" onClick={() => onPick(suggestion)} disabled={busy}>
          {suggestion}
        </button>
      ))}
    </div>
  );
}

export default function AskChat() {
  const location = useLocation();
  const symbol = symbolFromPath(location.pathname);
  const titleId = useId();
  const [open, setOpen] = useState(false);
  const [launcherSlot, setLauncherSlot] = useState<HTMLElement | null>(null);
  const [msgs, setMsgs] = useState<AskMessage[]>(loadStored);
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const panelRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLTextAreaElement | null>(null);
  const fabRef = useRef<HTMLButtonElement | null>(null);
  const requestRef = useRef(0);

  const close = useCallback((restoreFocus = false) => {
    setOpen(false);
    if (restoreFocus) window.setTimeout(() => fabRef.current?.focus(), 0);
  }, []);

  // Fit the fixed panel in unzoomed layout pixels. The site scales desktop by
  // 110% on <html>, so a raw 100dvh height can push the header off-screen.
  useLayoutEffect(() => {
    if (!open) return;
    const panel = panelRef.current;
    if (!panel) return;
    const fit = () => {
      const zoom = Number.parseFloat(getComputedStyle(document.documentElement).zoom) || 1;
      const bar = document.querySelector<HTMLElement>('.topbar');
      const bottom = Number.parseFloat(getComputedStyle(panel).bottom) || 82;
      const height = askPanelHeight({
        viewportHeight: window.innerHeight,
        zoom,
        bottom,
        topbarBottom: bar ? Math.max(0, bar.getBoundingClientRect().bottom) : 0,
      });
      panel.style.height = `${height}px`;
    };
    fit();
    window.addEventListener('resize', fit);
    const bar = document.querySelector<HTMLElement>('.topbar');
    let observer: ResizeObserver | null = null;
    if (bar && typeof ResizeObserver !== 'undefined') {
      observer = new ResizeObserver(fit);
      observer.observe(bar);
    }
    return () => {
      window.removeEventListener('resize', fit);
      observer?.disconnect();
    };
  }, [open]);

  useEffect(() => {
    try {
      sessionStorage.setItem(STORAGE_KEY, JSON.stringify(msgs.slice(-MAX_SAVED)));
    } catch { /* private mode or storage full */ }
  }, [msgs]);

  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const last = msgs[msgs.length - 1];
    if (last?.role === 'assistant') {
      const rows = el.querySelectorAll<HTMLElement>('.ask-row');
      const row = rows[rows.length - 1];
      if (row) {
        const listTop = el.getBoundingClientRect().top;
        const top = row.getBoundingClientRect().top - listTop + el.scrollTop - 12;
        el.scrollTop = Math.max(0, top);
        return;
      }
    }
    el.scrollTop = el.scrollHeight;
  }, [msgs, busy, open]);

  useEffect(() => {
    setLauncherSlot(document.querySelector<HTMLElement>('.topbar-ask-slot'));
  }, []);

  useEffect(() => {
    if (open) inputRef.current?.focus();
  }, [open]);

  useEffect(() => {
    const el = inputRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 112)}px`;
  }, [input, open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') close(true);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, close]);

  const suggestions = symbol
    ? [
        `What is the net profit of ${symbol}?`,
        `What is the ROE and PE of ${symbol}?`,
        `Summarise the latest concall for ${symbol}`,
        `Who are the closest peers of ${symbol}?`,
      ]
    : [
        "What is today's market mood?",
        'Which stock is at the top on Insights?',
        'Which is the best banking stock?',
        'What is the net profit of Bank of Maharashtra?',
      ];

  async function ask(history: AskMessage[]) {
    const requestId = requestRef.current + 1;
    requestRef.current = requestId;
    setBusy(true);
    setError('');
    try {
      const reply = await askSite(history, { symbol, path: location.pathname + location.search });
      if (requestRef.current !== requestId) return;
      setMsgs((prev) => [...prev, { role: 'assistant', content: reply.answer, sources: reply.sources }]);
    } catch (err) {
      if (requestRef.current !== requestId) return;
      setError(err instanceof Error ? err.message : 'The assistant did not answer. Try again.');
    } finally {
      if (requestRef.current === requestId) setBusy(false);
    }
  }

  function send(raw: string) {
    const question = raw.trim();
    if (!question || busy) return;
    setInput('');
    setError('');
    const next = [...msgs, { role: 'user' as const, content: question }];
    setMsgs(next);
    void ask(next);
  }

  function clearConversation() {
    requestRef.current += 1;
    setBusy(false);
    setError('');
    setMsgs([]);
    setInput('');
  }

  const launcher = (
    <button
      ref={fabRef}
      type="button"
      className="ask-fab"
      aria-haspopup="dialog"
      aria-expanded={open}
      aria-label={open ? 'Close Ask TradeAlgo' : 'Open Ask TradeAlgo'}
      title="Ask TradeAlgo"
      onClick={() => (open ? close(true) : setOpen(true))}
    >
      {open ? CLOSE_ICON : FAB_ICON}
      <span>Ask</span>
    </button>
  );

  return (
    <>
      {launcherSlot ? createPortal(launcher, launcherSlot) : launcher}
      {open &&
        createPortal(
          <div className="ask-panel" ref={panelRef} role="dialog" aria-labelledby={titleId}>
            <header className="ask-head">
              <div className="ask-head-id">
                <span className="ask-mark" aria-hidden="true">{MARK_ICON}</span>
                <div className="ask-head-copy">
                  <b id={titleId} className="ask-title">Ask TradeAlgo</b>
                  <div className="ask-sub">Stock, market and Learn data</div>
                </div>
              </div>
              <div className="ask-head-actions">
                {msgs.length > 0 && (
                  <button type="button" className="ask-clear" onClick={clearConversation}>
                    Clear chat
                  </button>
                )}
                <button type="button" className="ask-icon-btn" onClick={() => close(true)} aria-label="Close assistant">
                  {CLOSE_ICON}
                </button>
              </div>
            </header>

            <div className="ask-msgs" ref={scrollRef} role="log" aria-live="polite" aria-busy={busy}>
              {msgs.length === 0 && (
                <div className="ask-empty">
                  <h3>Ask about any stock, market read or concept</h3>
                  <p>Answers use TradeAlgo's own company, market and Learn data.</p>
                  <Suggestions suggestions={suggestions} busy={busy} onPick={send} />
                </div>
              )}

              {msgs.map((message, index) => {
                if (message.role === 'user') {
                  return (
                    <div key={index} className="ask-row ask-row-user">
                      <div className="ask-bubble-user">{message.content}</div>
                    </div>
                  );
                }
                return (
                  <div key={index} className="ask-row ask-row-assistant">
                    <div className="ask-msg-card">
                      <div className="ask-role">TradeAlgo</div>
                      <AnswerBody content={message.content} onNavigate={() => close()} />
                      {message.sources && message.sources.length > 0 && (
                        <div className="ask-sources" aria-label="Sources">
                          <span className="ask-sources-label">Sources</span>
                          {message.sources.map((source) => (
                            <Link
                              key={source.path}
                              to={source.path}
                              className="ask-src"
                              onClick={() => close()}
                              {...(isStockPath(source.path) ? { target: '_blank', rel: 'noopener noreferrer' } : {})}
                            >
                              {source.label}
                            </Link>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}

              {busy && (
                <div className="ask-row ask-row-assistant" role="status" aria-live="polite">
                  <div className="ask-msg-card">
                    <div className="ask-role">TradeAlgo</div>
                    <div className="ask-thinking">
                      <span className="ask-dots" aria-hidden="true"><i /><i /><i /></span>
                      <span>Reading site data...</span>
                    </div>
                  </div>
                </div>
              )}
            </div>

            {error && (
              <div className="ask-error" role="alert">
                <span>{error}</span>
                <button type="button" className="btn slim" onClick={() => { void ask(msgs); }} disabled={busy}>
                  Try again
                </button>
              </div>
            )}

            <div className="ask-composer">
              <form
                className="ask-inputrow"
                onSubmit={(event) => {
                  event.preventDefault();
                  send(input);
                }}
              >
                <textarea
                  ref={inputRef}
                  className="ask-input"
                  rows={1}
                  value={input}
                  onChange={(event) => setInput(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
                      event.preventDefault();
                      send(input);
                    }
                  }}
                  placeholder={symbol ? `Ask about ${symbol} or anything else...` : 'Ask about a stock, market read or concept...'}
                  aria-label="Your question"
                  maxLength={2000}
                  enterKeyHint="send"
                  autoComplete="off"
                />
                <button type="submit" className="ask-send" disabled={busy || !input.trim()} aria-label="Send question" title="Send">
                  {SEND_ICON}
                </button>
              </form>
              <div className="ask-composer-hint">
                <span>Enter to send · Shift + Enter for a new line</span>
                <span>Not investment advice</span>
              </div>
            </div>
          </div>,
          document.body,
        )}
    </>
  );
}
