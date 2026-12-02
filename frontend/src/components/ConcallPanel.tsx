import { useEffect, useState } from 'react';
import type { ConcallBrief, ConcallEntry, ConcallImpact, ConcallSwot, PeerInfo } from '../types';
import { fetchWithTimeout } from '../api';
import { isUsableSummary } from '../lib/concallMine';
import type { AiBrief, CompareResult, CompareSide } from '../lib/concallAi';
import { cachedRead, compareCalls, readCall } from '../lib/concallRead';

const cache = new Map<string, ConcallEntry | null>();
const inflight = new Map<string, Promise<ConcallEntry | null>>();

function urlsFor(symbol: string): string[] {
  const file = `${encodeURIComponent(symbol)}.json`;
  return [
    `https://raw.githubusercontent.com/amant03/trading_algo/automation-data/frontend/public/cc/${file}`,
    `https://raw.githubusercontent.com/amant03/trading_algo/main/frontend/public/cc/${file}`,
    `/cc/${file}`,
  ];
}

function hasRead(entry: ConcallEntry | null): boolean {
  if (!entry) return false;
  return callsOf(entry).some((c) => isUsableSummary(c.summary));
}

async function storedConcall(key: string): Promise<ConcallEntry | null> {
  for (const url of urlsFor(key)) {
    try {
      const res = await fetchWithTimeout(url, { cache: 'no-store' }, 12000);
      if (!res.ok) continue;
      const ct = res.headers.get('content-type') ?? '';
      if (ct.includes('text/html')) continue;
      const json = (await res.json()) as ConcallEntry;
      if (!json || json.symbol !== key) continue;
      return json;
    } catch { /* next source */ }
  }
  return null;
}

async function liveConcall(key: string): Promise<ConcallEntry | null> {
  try {
    const res = await fetchWithTimeout(`/api/macro?concall=${encodeURIComponent(key)}`, { cache: 'no-store' }, 25000);
    if (!res.ok) return null;
    const json = (await res.json()) as ConcallEntry;
    if (!json || json.symbol !== key) return null;
    return json;
  } catch {
    return null;
  }
}

async function loadConcall(symbol: string): Promise<ConcallEntry | null> {
  const key = symbol.trim().toUpperCase();
  if (!key) return null;
  if (cache.has(key)) return cache.get(key) ?? null;
  const pending = inflight.get(key);
  if (pending) return pending;
  const task = (async () => {
    const stored = await storedConcall(key);
    if (hasRead(stored)) {
      cache.set(key, stored);
      return stored;
    }
    const live = await liveConcall(key);
    if (hasRead(live) || (live && callsOf(live).length > 0)) {
      cache.set(key, live);
      return live;
    }
    cache.set(key, stored);
    return stored;
  })().finally(() => inflight.delete(key));
  inflight.set(key, task);
  return task;
}

function pct(n: number | null): string {
  if (n == null || !Number.isFinite(n)) return '—';
  return `${n > 0 ? '+' : ''}${n.toFixed(1)}%`;
}

function toneColor(tone: ConcallBrief['tone']): string {
  if (tone === 'confident') return 'var(--up)';
  if (tone === 'cautious') return 'var(--amber)';
  return 'var(--cyan)';
}

function when(iso: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso.length === 10 ? `${iso}T00:00:00+05:30` : iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
}

const SWOT: { key: keyof ConcallSwot; label: string }[] = [
  { key: 'willDo', label: 'Will do' },
  { key: 'willEndure', label: 'Will endure' },
  { key: 'strengths', label: 'Strengths' },
  { key: 'weaknesses', label: 'Weaknesses' },
  { key: 'opportunities', label: 'Opportunities' },
  { key: 'threats', label: 'Threats' },
];

function callsOf(entry: ConcallEntry): ConcallBrief[] {
  if (entry.calls?.length) return entry.calls.filter((c) => c.url);
  return [entry.latest, entry.prior].filter((c): c is ConcallBrief => Boolean(c?.url));
}

function usable(call: ConcallBrief | undefined): boolean {
  return Boolean(call && isUsableSummary(call.summary));
}

function excerptOf(call: ConcallBrief): string {
  const lines = call.swot ? Object.values(call.swot).flat() : [];
  return [call.summary, ...(call.highlights ?? []), ...lines].filter(Boolean).join('\n').slice(0, 7000);
}

function withRead(call: ConcallBrief, ai: AiBrief | undefined): ConcallBrief {
  if (!ai) return call;
  return {
    ...call,
    summary: ai.summary,
    highlights: ai.highlights.length ? ai.highlights : call.highlights,
    swot: ai.swot,
    tone: ai.tone,
  };
}

function sideOf(symbol: string, call: ConcallBrief, ai: AiBrief | undefined): CompareSide {
  const shown = withRead(call, ai);
  const points = [
    ...(shown.highlights ?? []),
    ...(shown.swot?.threats ?? []),
    ...(shown.swot?.weaknesses ?? []),
    ...(shown.swot?.willEndure ?? []),
  ].slice(0, 4);
  return { symbol, period: shown.period, summary: shown.summary, points };
}

function SwotGrid({ swot }: { swot: ConcallSwot }) {
  return (
    <div className="cc-swot">
      {SWOT.map((row) => (
        <div key={row.key} className="cc-card">
          <div className="cc-k">{row.label}</div>
          {swot[row.key]?.length ? swot[row.key].map((line) => (
            <p key={line} className="cc-li">{line}</p>
          )) : <p className="cc-li">Not stated in this call.</p>}
        </div>
      ))}
    </div>
  );
}

function ImpactTable({ rows }: { rows: ConcallImpact[] }) {
  if (!rows.length) return <div className="empty">No price window yet — the next daily run fills this once the filing date is known.</div>;
  return (
    <div className="cc-table-wrap">
      <table className="cc-table">
        <thead>
          <tr>
            <th>Filing</th>
            <th>When</th>
            <th>1-day</th>
            <th>5 sessions</th>
            <th>vs Nifty, 5 sessions</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={`${r.kind}-${r.url}`}>
              <td>
                <a href={r.url} target="_blank" rel="noopener noreferrer">{r.label}</a>
                <div className="dim" style={{ fontSize: 10.5, marginTop: 2 }}>{r.kind.replace('-', ' ')}</div>
              </td>
              <td className="mono">{when(r.date)}</td>
              <td className={r.return1d != null && r.return1d >= 0 ? 'up' : 'down'}>{pct(r.return1d)}</td>
              <td className={r.return5d != null && r.return5d >= 0 ? 'up' : 'down'}>{pct(r.return5d)}</td>
              <td className={r.excess5d != null && r.excess5d >= 0 ? 'up' : 'down'}>{pct(r.excess5d)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function CallSelect({ label, value, onChange, calls }: {
  label: string;
  value: number;
  onChange: (n: number) => void;
  calls: ConcallBrief[];
}) {
  return (
    <label className="cc-field">
      <span>{label}</span>
      <select className="ts-select" value={value} onChange={(e) => onChange(Number(e.target.value))}>
        {calls.map((c, i) => (
          <option key={`${c.url}-${i}`} value={i}>{c.period ?? `Call ${i + 1}`}</option>
        ))}
      </select>
    </label>
  );
}

function Versus({
  symbol,
  calls,
  peers,
  reads,
}: {
  symbol: string;
  calls: ConcallBrief[];
  peers: PeerInfo[];
  reads: Record<string, AiBrief>;
}) {
  const ready = calls.filter((c) => usable(c));
  const options = peers.filter((p) => p.symbol && p.symbol !== symbol).slice(0, 12);
  const [a, setA] = useState(0);
  const [b, setB] = useState(ready.length > 1 ? 1 : 0);
  const [p1, setP1] = useState(options[0]?.symbol ?? '');
  const [p2, setP2] = useState(options[1]?.symbol ?? '');
  const [e1, setE1] = useState<ConcallEntry | null | undefined>(undefined);
  const [e2, setE2] = useState<ConcallEntry | null | undefined>(undefined);
  const [q1, setQ1] = useState(0);
  const [q2, setQ2] = useState(0);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<CompareResult | null>(null);
  const [note, setNote] = useState('');

  useEffect(() => {
    let live = true;
    setQ1(0);
    if (!p1) { setE1(null); return; }
    setE1(undefined);
    loadConcall(p1).then((row) => { if (live) setE1(row); });
    return () => { live = false; };
  }, [p1]);

  useEffect(() => {
    let live = true;
    setQ2(0);
    if (!p2) { setE2(null); return; }
    setE2(undefined);
    loadConcall(p2).then((row) => { if (live) setE2(row); });
    return () => { live = false; };
  }, [p2]);

  useEffect(() => {
    setResult(null);
    setNote('');
  }, [a, b, p1, p2, q1, q2]);

  const c1 = e1 ? callsOf(e1).filter((c) => usable(c)) : [];
  const c2 = e2 ? callsOf(e2).filter((c) => usable(c)) : [];
  const left = ready[a];
  const right = ready[b];
  const peerA = c1[Math.min(q1, Math.max(0, c1.length - 1))];
  const peerB = c2[Math.min(q2, Math.max(0, c2.length - 1))];
  const loadingPeers = e1 === undefined || e2 === undefined;
  const can = Boolean(left && right && a !== b && p1 && p2 && p1 !== p2 && peerA && peerB && !busy);

  async function run() {
    if (!left || !right || !peerA || !peerB) return;
    setBusy(true);
    setNote('');
    setResult(null);
    const out = await compareCalls(
      [
        sideOf(symbol, left, reads[left.url] ?? cachedRead(left.url) ?? undefined),
        sideOf(symbol, right, reads[right.url] ?? cachedRead(right.url) ?? undefined),
      ],
      [
        sideOf(p1, peerA, cachedRead(peerA.url) ?? undefined),
        sideOf(p2, peerB, cachedRead(peerB.url) ?? undefined),
      ],
    );
    setBusy(false);
    if (out.ok) setResult(out.value);
    else if (out.reason === 'cool') setNote(`Free AI is cooling down. Try again in about ${out.retrySec ?? 45}s.`);
    else setNote('The comparison did not come back. The four reads above are still the source.');
  }

  if (ready.length < 2) {
    return <div className="panel"><div className="empty">Two concalls with a read are needed before they can be set against competitors.</div></div>;
  }
  if (options.length < 2) {
    return <div className="panel"><div className="empty">Two competitors are not on file for {symbol} yet.</div></div>;
  }

  const cards = [
    { who: symbol, call: left },
    { who: symbol, call: right },
    { who: p1, call: peerA },
    { who: p2, call: peerB },
  ];

  return (
    <div className="panel">
      <div className="panel-title">
        <h3>Vs competitors</h3>
        <span className="hint">two of ours, two of theirs</span>
      </div>
      <div className="cc-selects">
        <CallSelect label={`${symbol} call`} value={a} onChange={setA} calls={ready} />
        <CallSelect label={`${symbol} call`} value={b} onChange={setB} calls={ready} />
        <label className="cc-field">
          <span>Competitor</span>
          <select className="ts-select" value={p1} onChange={(e) => setP1(e.target.value)}>
            {options.map((p) => <option key={p.symbol} value={p.symbol}>{p.symbol}</option>)}
          </select>
        </label>
        <label className="cc-field">
          <span>Their call</span>
          <select className="ts-select" value={c1.length ? Math.min(q1, c1.length - 1) : 0} onChange={(e) => setQ1(Number(e.target.value))} disabled={!c1.length}>
            {c1.length ? c1.map((c, i) => <option key={c.url} value={i}>{c.period ?? `Call ${i + 1}`}</option>) : <option value={0}>{loadingPeers ? 'Loading…' : 'No read yet'}</option>}
          </select>
        </label>
        <label className="cc-field">
          <span>Competitor</span>
          <select className="ts-select" value={p2} onChange={(e) => setP2(e.target.value)}>
            {options.map((p) => <option key={p.symbol} value={p.symbol}>{p.symbol}</option>)}
          </select>
        </label>
        <label className="cc-field">
          <span>Their call</span>
          <select className="ts-select" value={c2.length ? Math.min(q2, c2.length - 1) : 0} onChange={(e) => setQ2(Number(e.target.value))} disabled={!c2.length}>
            {c2.length ? c2.map((c, i) => <option key={c.url} value={i}>{c.period ?? `Call ${i + 1}`}</option>) : <option value={0}>{loadingPeers ? 'Loading…' : 'No read yet'}</option>}
          </select>
        </label>
      </div>
      <div className="cc-grid-2">
        {cards.map((row) => (
          <div key={`${row.who}-${row.call?.url ?? 'x'}`} className="cc-mini">
            <b>{row.who} · {row.call?.period ?? '—'}</b>
            <p className="cc-li">{row.call ? withRead(row.call, reads[row.call.url] ?? cachedRead(row.call.url) ?? undefined).summary : (loadingPeers ? 'Loading the concall…' : 'No read on file for this name yet.')}</p>
          </div>
        ))}
      </div>
      <div className="cc-actions">
        <button className="btn slim primary" type="button" disabled={!can} onClick={() => { void run(); }}>
          {busy ? 'Comparing…' : 'Find industry issues'}
        </button>
        {a === b && <span className="cc-status">Pick two different quarters.</span>}
        {p1 === p2 && <span className="cc-status">Pick two different competitors.</span>}
        {note && <span className="cc-status">{note}</span>}
      </div>
      {result && (
        <>
          {result.read && <p className="cc-lead">{result.read}</p>}
          <div className="cc-issues">
            <div className="cc-card">
              <div className="cc-k">Industry issues</div>
              {result.industryIssues.length ? result.industryIssues.map((line) => <p key={line} className="cc-li">{line}</p>) : <p className="cc-li">Nothing in these four reads showed up on both sides.</p>}
            </div>
            <div className="cc-card">
              <div className="cc-k">Only {symbol}</div>
              {result.companyOnly.length ? result.companyOnly.map((line) => <p key={line} className="cc-li">{line}</p>) : <p className="cc-li">No company-only point.</p>}
            </div>
            <div className="cc-card">
              <div className="cc-k">Only competitors</div>
              {result.competitorOnly.length ? result.competitorOnly.map((line) => <p key={line} className="cc-li">{line}</p>) : <p className="cc-li">No competitor-only point.</p>}
            </div>
          </div>
        </>
      )}
    </div>
  );
}

export default function ConcallPanel({
  symbol,
  compact = false,
  peers = [],
  onOpen,
}: {
  symbol: string;
  compact?: boolean;
  peers?: PeerInfo[];
  onOpen?: () => void;
}) {
  const [entry, setEntry] = useState<ConcallEntry | null | undefined>(undefined);
  const [pick, setPick] = useState(0);
  const [view, setView] = useState<'call' | 'versus' | 'filings'>('call');
  const [swotOpen, setSwotOpen] = useState(false);
  const [reads, setReads] = useState<Record<string, AiBrief>>({});
  const [phase, setPhase] = useState<Record<string, 'reading' | 'ready' | 'filing' | 'cool'>>({});

  useEffect(() => {
    let live = true;
    setEntry(undefined);
    setPick(0);
    setView('call');
    setSwotOpen(false);
    loadConcall(symbol).then((row) => {
      if (live) setEntry(row);
    });
    return () => { live = false; };
  }, [symbol]);

  const calls = entry ? callsOf(entry) : [];
  const safePick = calls.length ? Math.min(pick, calls.length - 1) : 0;
  const call = calls[safePick] ?? null;
  const ai = call?.url ? reads[call.url] ?? cachedRead(call.url) ?? undefined : undefined;
  const shown = call ? withRead(call, ai) : null;
  const phaseNow = call?.url ? phase[call.url] : undefined;

  useEffect(() => {
    setSwotOpen(false);
  }, [safePick, symbol]);

  useEffect(() => {
    if (compact || !call?.url) return;
    const url = call.url;
    const known = cachedRead(url);
    if (known) {
      setReads((prev) => (prev[url] ? prev : { ...prev, [url]: known }));
      setPhase((prev) => ({ ...prev, [url]: 'ready' }));
      return;
    }
    let live = true;
    setPhase((prev) => ({ ...prev, [url]: 'reading' }));
    const excerpt = excerptOf(call);
    readCall(url, excerpt).then((out) => {
      if (!live) return;
      if (out.ok) {
        setReads((prev) => ({ ...prev, [url]: out.brief }));
        setPhase((prev) => ({ ...prev, [url]: 'ready' }));
      } else {
        setPhase((prev) => ({ ...prev, [url]: out.reason === 'cool' ? 'cool' : 'filing' }));
      }
    });
    return () => { live = false; };
  }, [compact, call]);

  if (entry === undefined) {
    if (compact) return null;
    return <div className="panel"><div className="empty">Loading the concall read…</div></div>;
  }

  if (!entry || !call || !shown) {
    if (compact) return null;
    return (
      <div className="panel">
        <div className="panel-title"><h3>Concalls</h3></div>
        <div className="empty">
          {entry?.checkedAt
            ? `Checked ${when(entry.checkedAt)}. No concall is on file for ${symbol} yet.`
            : `No concall is on file for ${symbol} yet. The scheduled read fills this section company by company.`}
        </div>
        {entry?.announcements?.length ? entry.announcements.slice(0, 4).map((a) => (
          <div key={a.url} className="news-art">
            <a href={a.url} target="_blank" rel="noopener noreferrer">{a.title}</a>
            <div className="news-meta"><span>{when(a.date)}</span></div>
          </div>
        )) : null}
      </div>
    );
  }

  if (compact) {
    if (!isUsableSummary(shown.summary) && !isUsableSummary(call.summary)) return null;
    const lead = isUsableSummary(shown.summary) ? shown.summary : call.summary;
    return (
      <div className="panel reveal" style={{ marginBottom: 16 }}>
        <div className="panel-title">
          <h3>Concall · {shown.period ?? 'latest'}</h3>
          <span className="cc-tone" style={{ color: toneColor(shown.tone) }}>{shown.tone}</span>
        </div>
        <p className="cc-lead">{lead}</p>
        {onOpen && <button className="btn slim" type="button" onClick={onOpen}>Open concalls</button>}
      </div>
    );
  }

  const status = phaseNow === 'reading'
    ? 'Reading the transcript with free AI…'
    : phaseNow === 'cool'
      ? 'Free AI is cooling down. The filing extract stays on screen.'
      : phaseNow === 'filing'
        ? 'Free AI did not answer. This is the filing extract.'
        : ai?.from === 'transcript'
          ? 'Free AI read of the transcript.'
          : ai?.from === 'extract'
            ? 'Free AI read of the filing extract. The transcript file did not open.'
            : '';

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <div className="cc-views">
        <button type="button" className={view === 'call' ? 'on' : ''} onClick={() => setView('call')}>Concall</button>
        <button type="button" className={view === 'versus' ? 'on' : ''} onClick={() => setView('versus')}>Vs competitors</button>
        <button type="button" className={view === 'filings' ? 'on' : ''} onClick={() => setView('filings')}>Price & filings</button>
      </div>

      {view === 'call' && (
        <div className="panel">
          <div className="cc-quarters">
            {calls.map((c, i) => (
              <button key={`${c.url}-${i}`} type="button" className={i === safePick ? 'on' : ''} onClick={() => setPick(i)}>
                {c.period ?? `Call ${i + 1}`}
              </button>
            ))}
          </div>
          <div className="panel-title">
            <h3>Concall · {shown.period ?? symbol}</h3>
            {isUsableSummary(shown.summary) ? <span className="cc-tone" style={{ color: toneColor(shown.tone) }}>{shown.tone}</span> : null}
          </div>
          {isUsableSummary(shown.summary) ? <p className="cc-lead">{shown.summary}</p> : (
            <div className="empty">{phaseNow === 'reading' ? 'Reading the transcript…' : 'This call is listed. The transcript has not been read yet.'}</div>
          )}
          {shown.eventDate ? <div className="hint" style={{ marginBottom: 8 }}>Call {when(shown.eventDate)}</div> : null}
          {shown.kind === 'presentation' ? <div className="hint" style={{ marginBottom: 8 }}>The transcript is not published as a file. This is read from the investor presentation.</div> : null}
          {status && <div className="cc-status" style={{ marginBottom: 10 }}>{status}</div>}
          {shown.highlights.length > 0 && isUsableSummary(shown.summary) && (
            <ul style={{ margin: '0 0 8px', paddingLeft: 18 }}>
              {shown.highlights.map((h) => <li key={h} className="cc-li">{h}</li>)}
            </ul>
          )}
          <div className="cc-actions">
            <button className="btn slim" type="button" onClick={() => setSwotOpen((open) => !open)} disabled={!shown.swot}>
              {swotOpen ? 'Hide SWOT' : 'Show SWOT'}
            </button>
            <a className="btn slim" href={shown.url} target="_blank" rel="noopener noreferrer">
              {shown.kind === 'presentation' ? 'Presentation' : 'Transcript'}
            </a>
          </div>
          {swotOpen && shown.swot && <SwotGrid swot={shown.swot} />}
        </div>
      )}

      {view === 'versus' && (
        <Versus symbol={symbol} calls={calls} peers={peers} reads={reads} />
      )}

      {view === 'filings' && (
        <>
          <div className="panel">
            <div className="panel-title">
              <h3>How the filing moved the price</h3>
              <span className="hint">close vs prior close · excess is versus Nifty</span>
            </div>
            <ImpactTable rows={entry.impacts ?? []} />
          </div>
          <div className="panel">
            <div className="panel-title">
              <h3>News that lines up</h3>
              <span className="hint">same themes as the call</span>
            </div>
            {entry.newsMatches?.length ? entry.newsMatches.map((n) => (
              <div key={n.url} className="news-art">
                <a href={n.url} target="_blank" rel="noopener noreferrer">{n.title}</a>
                <div className="news-meta">
                  <span>{n.source}</span>
                  <span>{n.aroundFiling ? 'around the filing' : 'later headline'}</span>
                  {n.overlap && <span>overlap {n.overlap}</span>}
                </div>
              </div>
            )) : <div className="empty">No stored headline shares a distinctive phrase with this call.</div>}
          </div>
          <div className="report-grid">
            <div className="report-card">
              <div className="report-head">Annual report {entry.annual?.year ?? ''}</div>
              {entry.annual ? (
                <>
                  <p className="cc-li">{entry.annual.summary || entry.annual.label}</p>
                  <a className="report-link" href={entry.annual.url} target="_blank" rel="noopener noreferrer">
                    <span className="rep-dot" />{entry.annual.label}
                  </a>
                </>
              ) : <div className="dim" style={{ fontSize: 12 }}>No annual report on file yet.</div>}
            </div>
            <div className="report-card">
              <div className="report-head">Credit rating</div>
              {entry.rating ? (
                <>
                  <p className="cc-li">
                    <b style={{ color: entry.rating.action === 'downgraded' ? 'var(--down)' : entry.rating.action === 'upgraded' ? 'var(--up)' : 'inherit' }}>
                      {entry.rating.action}
                    </b>
                    {entry.rating.date ? ` · ${when(entry.rating.date)}` : ''}
                    {entry.rating.summary ? ` — ${entry.rating.summary}` : ''}
                  </p>
                  <a className="report-link" href={entry.rating.url} target="_blank" rel="noopener noreferrer">
                    <span className="rep-dot" />{entry.rating.label}
                  </a>
                </>
              ) : <div className="dim" style={{ fontSize: 12 }}>No credit rating on file.</div>}
            </div>
          </div>
          <div className="panel">
            <div className="panel-title">
              <h3>Announcements</h3>
              <span className="hint">recent filings</span>
            </div>
            {entry.announcements?.length ? entry.announcements.map((a) => (
              <div key={a.url} className="news-art">
                <a href={a.url} target="_blank" rel="noopener noreferrer">{a.title}</a>
                <div className="news-meta"><span>{when(a.date)}</span></div>
                {a.summary && a.summary !== a.title && <p className="cc-li" style={{ marginTop: 4 }}>{a.summary}</p>}
              </div>
            )) : <div className="empty">No recent announcements listed.</div>}
          </div>
        </>
      )}
    </div>
  );
}
