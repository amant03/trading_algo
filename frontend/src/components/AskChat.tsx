import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { askSite, parseInline, safeAskPath, type AskMessage, type AskSegment, type AskSource } from '../lib/askChat';
import { isStockPath } from '../lib/stockNav';

const STORAGE_KEY = 'ask-chat:v1';
const MAX_SAVED = 30;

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

function AnswerBody({ content, onNavigate }: { content: string; onNavigate: () => void }) {
  const lines = content.split('\n');
  const blocks: React.ReactNode[] = [];
  let bullets: string[] = [];
  let numbered: string[] = [];

  const flush = () => {
    if (bullets.length) {
      const items = bullets;
      bullets = [];
      blocks.push(
        <ul key={`ul-${blocks.length}`} className="ask-list">
          {items.map((line, index) => (
            <li key={index}>
              <Segments segments={parseInline(line)} onNavigate={onNavigate} />
            </li>
          ))}
        </ul>,
      );
    }
    if (numbered.length) {
      const items = numbered;
      numbered = [];
      blocks.push(
        <ol key={`ol-${blocks.length}`} className="ask-list">
          {items.map((line, index) => (
            <li key={index}>
              <Segments segments={parseInline(line)} onNavigate={onNavigate} />
            </li>
          ))}
        </ol>,
      );
    }
  };

  for (const raw of lines) {
    const line = raw.trim();
    const bullet = line.match(/^[-*•]\s+(.*)$/);
    if (bullet) {
      bullets.push(bullet[1]);
      continue;
    }
    const numberedMatch = line.match(/^\d+[.)]\s+(.*)$/);
    if (numberedMatch) {
      numbered.push(numberedMatch[1]);
      continue;
    }
    flush();
    if (!line) continue;
    blocks.push(
      <p key={`p-${blocks.length}`} className="ask-para">
        <Segments segments={parseInline(line.replace(/^#{1,6}\s+/, ''))} onNavigate={onNavigate} />
      </p>,
    );
  }
  flush();
  return <div className="ask-body">{blocks}</div>;
}

export default function AskChat() {
  const location = useLocation();
  const symbol = symbolFromPath(location.pathname);
  const [open, setOpen] = useState(false);
  const [msgs, setMsgs] = useState<AskMessage[]>(loadStored);
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLTextAreaElement | null>(null);
  const fabRef = useRef<HTMLButtonElement | null>(null);
  const requestRef = useRef(0);

  const close = useCallback((restoreFocus = false) => {
    setOpen(false);
    if (restoreFocus) window.setTimeout(() => fabRef.current?.focus(), 0);
  }, []);

  useEffect(() => {
    try {
      sessionStorage.setItem(STORAGE_KEY, JSON.stringify(msgs.slice(-MAX_SAVED)));
    } catch { /* private mode or storage full */ }
  }, [msgs]);

  useEffect(() => {
    const el = scrollRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [msgs, busy, open]);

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
        `Summarise the latest concall for ${symbol}`,
        `What is the site view on ${symbol}?`,
        `Who are the closest peers of ${symbol}?`,
        `What are the risks and strengths for ${symbol}?`,
      ]
    : [
        "What is today's market mood?",
        'What is a concall?',
        'Explain RSI simply',
        'How do I read a cash flow statement?',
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

  if (!open) {
    return (
      <button
        ref={fabRef}
        type="button"
        className="ask-fab"
        aria-haspopup="dialog"
        aria-expanded={false}
        aria-label="Open Ask TradeAlgo"
        onClick={() => setOpen(true)}
      >
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
          <path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z" />
        </svg>
        Ask
      </button>
    );
  }

  return (
    <div className="ask-panel" role="dialog" aria-labelledby="ask-title">
      <div className="ask-head">
        <div>
          <b id="ask-title">Ask TradeAlgo</b>
          <div className="hint">Grounded in this site's data, concalls and Learn chapters</div>
        </div>
        <div className="ask-head-actions">
          {msgs.length > 0 && (
            <button type="button" className="btn slim" onClick={clearConversation} aria-label="Clear conversation">
              Clear
            </button>
          )}
          <button type="button" className="btn slim" onClick={() => close(true)} aria-label="Close assistant">
            Close
          </button>
        </div>
      </div>

      <div className="ask-msgs" ref={scrollRef} role="log" aria-live="polite" aria-busy={busy}>
        {msgs.length === 0 && (
          <div>
            <p className="ask-para">
              Ask about any stock, ratio, concall, market read or concept. Every answer uses this site's own data and links to the section it came from.
            </p>
            <div className="ask-suggest">
              {suggestions.map((suggestion) => (
                <button key={suggestion} type="button" className="cc-chip" onClick={() => send(suggestion)} disabled={busy}>
                  {suggestion}
                </button>
              ))}
            </div>
          </div>
        )}
        {msgs.map((message, index) => (
          <div key={index} className={message.role === 'user' ? 'ask-msg ask-user-msg' : 'ask-msg'}>
            <div className="ask-role">{message.role === 'user' ? 'You' : 'Ask'}</div>
            {message.role === 'user'
              ? <p className="ask-para ask-user-text">{message.content}</p>
              : <AnswerBody content={message.content} onNavigate={() => close()} />}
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
        ))}
        {busy && (
          <div className="ask-msg" role="status">
            <div className="ask-role">Ask</div>
            <p className="ask-para">Reading the site...</p>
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
        />
        <button type="submit" className="btn slim primary" disabled={busy || !input.trim()}>
          Ask
        </button>
      </form>
    </div>
  );
}
