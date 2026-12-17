import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { fetchWithTimeout } from '../api';
import type { DepEntry, DepFile, DepRow } from '../types';

const DEPENDENCY_URLS = [
  '/dependencies.json',
  'https://cdn.jsdelivr.net/gh/amant03/trading_algo@automation-data/frontend/public/dependencies.json',
  'https://raw.githubusercontent.com/amant03/trading_algo/automation-data/frontend/public/dependencies.json',
];

const LIVE_KEY = 'tradealgo.dep.live.v1';

let depFile: DepFile | null = null;
let depPromise: Promise<DepFile | null> | null = null;

async function loadDepFile(): Promise<DepFile | null> {
  if (depFile) return depFile;
  if (depPromise) return depPromise;
  const p = (async () => {
    // The bundled copy committed on main lags the automation-data branch
    // (and vice versa right after a data landing). Fetch every source and
    // keep the freshest by generatedAt — never prefer stale bundled data
    // over a newer published map just because it is first in line.
    const results = await Promise.allSettled(DEPENDENCY_URLS.map(async (url) => {
      const res = await fetchWithTimeout(url, { cache: 'no-store' }, url.startsWith('/') ? 8000 : 12000);
      if (!res.ok) throw new Error(url);
      const ct = res.headers.get('content-type') ?? '';
      if (ct.includes('text/html')) throw new Error(url);
      const json = (await res.json()) as DepFile;
      if (!json?.data || Object.keys(json.data).length === 0) throw new Error(url);
      return json;
    }));
    let best: DepFile | null = null;
    let bestAt = -1;
    for (const r of results) {
      if (r.status !== 'fulfilled') continue;
      const t = Date.parse(r.value.generatedAt ?? '');
      const at = Number.isFinite(t) ? t : 0;
      if (!best || at > bestAt) { best = r.value; bestAt = at; }
    }
    depFile = best;
    return best;
  })();
  depPromise = p;
  const result = await p;
  if (!result && depPromise === p) depPromise = null;
  return result;
}

function pickEntry(file: DepFile | null, symbol: string): DepEntry | null {
  const data = file?.data;
  if (!data) return null;
  if (data[symbol]) return data[symbol];
  const key = Object.keys(data).find((k) => k.toUpperCase() === symbol);
  return key ? data[key] : null;
}

function unionRows(a: DepRow[], b: DepRow[]): DepRow[] {
  const out = [...a];
  const seen = new Set(a.map((r) => `${r.side}|${(r.symbol ?? r.name).toLowerCase()}`));
  for (const r of b) {
    const k = `${r.side}|${(r.symbol ?? r.name).toLowerCase()}`;
    if (seen.has(k)) continue;
    seen.add(k);
    out.push(r);
  }
  return out;
}

function mergeEntry(base: DepEntry | null, next: DepEntry): DepEntry {
  if (!base) return next;
  const sources = [...base.sources];
  for (const s of next.sources) {
    if (!sources.some((x) => x.url === s.url)) sources.push(s);
  }
  return {
    suppliers: unionRows(base.suppliers, next.suppliers),
    customers: unionRows(base.customers, next.customers),
    sources,
    checkedAt: next.checkedAt || base.checkedAt,
    note: next.note ?? base.note ?? null,
    engineVersion: next.engineVersion ?? base.engineVersion,
    about: next.about?.text ? next.about : base.about,
    costSplit: next.costSplit?.length ? next.costSplit : base.costSplit,
    revenueGeo: next.revenueGeo?.length ? next.revenueGeo : base.revenueGeo,
    factors: next.factors?.length ? next.factors : base.factors,
    // Coverage: keep whichever read actually mined more docs — a partial
    // on-demand round must not downgrade a complete batch read, and a
    // fuller live read must not be hidden by a stale batch entry.
    coverage: ((next.coverage?.docsRead ?? -1) >= (base.coverage?.docsRead ?? -1)
      ? next.coverage
      : base.coverage) ?? next.coverage ?? base.coverage,
    watchCheckedAt: next.watchCheckedAt ?? base.watchCheckedAt,
    readDocHashes: [...new Set([...(base.readDocHashes ?? []), ...(next.readDocHashes ?? [])])].slice(-80),
  };
}

/** Inputs already quoted in the saved factor lines, so they show without another fetch. */
function inputsFromEvidence(text: string, source: string): DepRow[] {
  const rows: DepRow[] = [];
  const seen = new Set<string>();
  const re = /raw materials?\s+(?:such as|like|including)\s+([^.]{5,240})/gi;
  const riskList = /\b(?:risk|uncertain|adverse|laws?|regulations?|acts of|terrorism|pandemics?|tax and accounting|pricing environment|rates or prices|foreign laws|foreign exchange|currency|exchange rate|interest rates?|geopolitical|supply chain disruptions?|changes in)\b/i;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text)) && rows.length < 20) {
    const evidence = m[0].slice(0, 240);
    if (riskList.test(text.slice(Math.max(0, m.index - 140), m.index)) || riskList.test(m[1])) continue;
    for (const raw of m[1].split(/\s*,\s*|\s+and\s+/)) {
      let p = raw.replace(/\s+/g, ' ').replace(/\b(?:amongst|among)\s+others\b/gi, '').replace(/[.;]+$/g, '').replace(/\s+etc\.?$/i, '').trim();
      p = p.split(/\b(?:which|that)\b/i)[0].replace(/^(?:and|or)\s+/i, '').trim();
      if (p.length < 3 || p.length > 40) continue;
      if (p.split(/\s+/).length > 4) continue;
      if (/^(others|etc|other|including)$/i.test(p)) continue;
      if (/\b(declined|increased|decreased|dropped|surges?|prices? (?:of|declined|increased|rose|fell)|acts of|terrorism|pandemics?|tax and accounting|pricing environment|rates or prices|foreign laws|changes in|laws?|regulations?|foreign exchange|currency|interest rates?|geopolitical)\b/i.test(p)) continue;
      if (/\b(?:initiatives?|efficiency|productivity|stewardship|environmental?|environment|operations?|benefits?|requirements?|contractors?|cost-effective)\b/i.test(p)) continue;
      if (/\b(?:cost|labour|labor|efficient|operations?|benefits?|customers?|suppliers?|vendors?|products?|services?|standards?|policies|conditions?|demand|supply|markets?)\b/i.test(p)) continue;
      if (!/[a-z]/i.test(p)) continue;
      const name = p.replace(/[A-Za-z][A-Za-z]*/g, (w, offset: number) => {
        if (offset > 0 && /^(and|or|of|the|its|in)$/i.test(w)) return w.toLowerCase();
        return w.charAt(0).toUpperCase() + w.slice(1).toLowerCase();
      });
      const k = name.toLowerCase();
      if (seen.has(k)) continue;
      seen.add(k);
      rows.push({
        name,
        symbol: null,
        side: 'supplier',
        evidence,
        source,
        basis: 'disclosed-report',
        amount: null,
        share: null,
      });
    }
  }
  return rows;
}

function withStoredInputs(entry: DepEntry): DepEntry {
  const extra = (entry.factors ?? []).flatMap((f) => inputsFromEvidence(f.evidence, f.source));
  if (!extra.length) return entry;
  return { ...entry, suppliers: unionRows(entry.suppliers, extra) };
}

function hasBody(entry: DepEntry | null): boolean {
  if (!entry) return false;
  return Boolean(
    entry.suppliers.length
    || entry.customers.length
    || entry.note
    || entry.about?.text
    || entry.costSplit?.length
    || entry.revenueGeo?.length
    || entry.factors?.length,
  );
}

type MixKind = 'filing' | 'rpt-mix' | 'unquantified';

interface WeightedRow {
  row: DepRow;
  pct: number | null;
  kind: MixKind;
}

function disclosedPct(r: DepRow): number | null {
  const ev = (r.evidence ?? '').toLowerCase();
  if (/yoy|holdings? %|% of holdings|net sales at|crossed/.test(ev)) return null;
  const fromText = ev.match(
    /(\d{1,2}(?:\.\d+)?)\s*%\s+of\s+(?:the\s+)?(?:group'?s?\s+)?(?:consolidated\s+)?(?:revenue|sales|turnover|purchases|cost|raw materials?)/,
  );
  if (fromText) {
    const n = Number(fromText[1]);
    if (n > 0 && n <= 100) return n;
  }
  if (r.share && r.share > 0 && r.share <= 100) {
    if (/% of (revenue|sales|turnover|income|purchases|cost|raw material)|accounts for|contributes/.test(ev)) return r.share;
  }
  return null;
}

function weightRows(rows: DepRow[]): WeightedRow[] {
  const filing = new Map<DepRow, number>();
  for (const r of rows) {
    const p = disclosedPct(r);
    if (p != null) filing.set(r, p);
  }
  const amtTotal = rows.reduce((s, r) => s + (r.amount && r.amount > 0 ? r.amount : 0), 0);
  return rows.map((row) => {
    const filed = filing.get(row);
    if (filed != null) return { row, pct: filed, kind: 'filing' as const };
    if (row.amount && row.amount > 0 && amtTotal > 0) {
      return { row, pct: (row.amount / amtTotal) * 100, kind: 'rpt-mix' as const };
    }
    return { row, pct: null, kind: 'unquantified' as const };
  });
}

function pctLabel(w: WeightedRow, side: 'supplier' | 'customer'): string {
  if (w.pct == null) return 'Share not quantified';
  const n = w.pct >= 10 ? w.pct.toFixed(0) : w.pct.toFixed(1);
  if (w.kind === 'filing') {
    return side === 'customer' ? `${n}% of revenue` : `${n}% of purchases`;
  }
  return side === 'customer'
    ? `${n}% of disclosed sales to named counterparties`
    : `${n}% of disclosed purchases from named counterparties`;
}

/** True when an evidence string is bare table exhaust rather than a readable
 *  sentence — digit-dense, token-less, or absurdly long unbroken runs. */
function isQuoteSoup(ev: string): boolean {
  const t = ev.trim();
  if (t.length < 40) return true;
  const digits = (t.match(/[\d().,%]/g) ?? []).length;
  if (digits / Math.max(1, t.length) > 0.45) return true;
  if (/\S{40,}/.test(t)) return true;
  const words = t.split(/\s+/).filter((w) => /[a-zA-Z]{3,}/.test(w));
  if (words.length < 4) return true;
  return false;
}

function originLabel(r: DepRow): string {
  if (r.basis === 'inferred-reverse' && r.via?.symbol) return `Inferred from ${r.via.symbol} filings`;
  if (r.basis === 'disclosed-rpt') return 'Related-party note in the annual report';
  if (r.basis === 'disclosed-report') return r.source;
  return r.source;
}

/** One honest line about how many filings were actually read for this name. */
function coverageLine(entry: DepEntry | null): string | null {
  const c = entry?.coverage;
  if (!c) return null;
  if (!c.pageFound) {
    return (entry?.suppliers.length || entry?.customers.length)
      ? 'This company’s own filings could not be read (no Screener page found at the last check) — names below are inferred only from counterparties that named it. The pass retries monthly.'
      : 'No Screener company page was found for this symbol at the last check — there are no filings to read yet. The weekly pass retries monthly.';
  }
  const range = c.quartersFrom && c.quartersTo && c.quartersFrom !== c.quartersTo
    ? ` (${c.quartersTo} – ${c.quartersFrom})`
    : c.quartersFrom ? ` (${c.quartersFrom})` : '';
  const years = c.annualYears?.length ? ` (${c.annualYears.join(', ')})` : '';
  const verdict = c.complete
    ? 'Full read complete for this name.'
    : 'The weekly pass is still reading the remaining filings for this name.';
  return `Filings read: ${c.quartersRead} of ${c.quartersAvailable} quarterly results${range} · ${c.annualReportsRead} of ${c.annualReportsAvailable} annual reports${years} · ${c.ratingsRead} rating rationale${c.ratingsRead === 1 ? '' : 's'}. ${verdict}`;
}

function explainRow(self: string, w: WeightedRow): string {
  const r = w.row;
  const who = r.symbol ? `${r.name} (${r.symbol})` : r.name;
  const src = r.source;

  if (r.side === 'supplier' && !r.symbol && /raw material/i.test(r.evidence)) {
    return `${self} disclosed ${who} as an input it depends on, in ${src}. The filing names the commodity; it does not state what share of purchases that input is.`;
  }

  if (r.basis === 'inferred-reverse' && r.via) {
    const via = `${r.via.name} (${r.via.symbol})`;
    if (r.side === 'supplier') {
      return `${via} named ${self} as a customer in its ${src.replace(/^.*·\s*/, '')}. That means ${self} buys from ${who} — this name sits on the cost / input side of ${self}. ${via} did not state what percentage of its own sales (or of ${self}'s purchases) this flow represents, so the weight is unquantified until a filing puts a number on it.`;
    }
    return `${via} named ${self} as a supplier in its ${src.replace(/^.*·\s*/, '')}. That means ${self} sells to ${who} — this name sits on the revenue / offtake side of ${self}. The counterparty filing did not quantify the share of ${self}'s sales that this offtake represents.`;
  }

  if (r.side === 'supplier') {
    if (w.kind === 'filing' && w.pct != null) {
      return `${self} disclosed that ${who} accounts for ${w.pct.toFixed(1)}% of its purchases / input cost, per ${src}. A large percentage here is a cost-side concentration: disruption at this supplier would hit ${self}'s input bill and margins more than a diversified vendor book would.`;
    }
    if (w.kind === 'rpt-mix' && w.pct != null) {
      return `${self} recorded purchase / service transactions with ${who} in its related-party note (${src}). Among the named counterparties on the cost side in that filing, this name is ${w.pct.toFixed(1)}% of the disclosed rupee amounts. That is a share of disclosed related-party purchases — not automatically of total raw-material cost — but it is the best size the company itself put on the relationship.`;
    }
    return `${self} named ${who} as a supplier / input counterparty in ${src}, without putting a percentage of total purchases on the relationship. The filing confirms the dependency; the weight of the cost book is not stated.`;
  }

  if (w.kind === 'filing' && w.pct != null) {
    return `${self} disclosed that ${who} accounts for ${w.pct.toFixed(1)}% of its revenue / sales, per ${src}. That is a revenue-side concentration: this offtaker takes a material slice of what ${self} sells, so a lost contract or slower offtake here would show up in the top line.`;
  }
  if (w.kind === 'rpt-mix' && w.pct != null) {
    return `${self} recorded sale / service income from ${who} in its related-party note (${src}). Among the named counterparties on the revenue side in that filing, this name is ${w.pct.toFixed(1)}% of the disclosed rupee amounts. That is a share of disclosed related-party sales — not automatically of total turnover — but it is the size the company attached to this offtake.`;
  }
  return `${self} named ${who} as a customer / offtaker in ${src}, without stating what percentage of total sales this offtake is. The relationship is disclosed; the share of the revenue book is not.`;
}

function DepCard({ self, w }: { self: string; w: WeightedRow }) {
  const navigate = useNavigate();
  const r = w.row;
  const clickable = Boolean(r.symbol);
  const bar = Math.max(0, Math.min(100, w.pct ?? 0));
  // Scraped table slices sometimes come out as bare number-soup ("49.66(1.76)
  // 285.00(285.00)…") — a source link is shown instead of a junk quote.
  const ev = (r.evidence ?? '').trim();
  const showQuote = ev.length >= 40 && !isQuoteSoup(ev);
  return (
    <article
      className={`dep-card ${r.side}${clickable ? ' go' : ''}`}
      onClick={() => r.symbol && navigate(`/stock/${r.symbol}`)}
      role={clickable ? 'link' : undefined}
    >
      <div className="dep-card-top">
        <div>
          <div className="dep-id">{r.symbol ?? r.name}</div>
          {r.symbol && <div className="dep-name">{r.name}</div>}
        </div>
        <div className={`dep-pct ${w.kind}`}>
          <span className="dep-pct-n">{w.pct != null ? `${w.pct >= 10 ? w.pct.toFixed(0) : w.pct.toFixed(1)}%` : '—'}</span>
          <span className="dep-pct-k">{pctLabel(w, r.side)}</span>
        </div>
      </div>
      <div className="dep-mix">
        <span style={{ width: `${bar}%` }} />
      </div>
      <p className="dep-copy">{explainRow(self, w)}</p>
      {showQuote && (
        <blockquote className="dep-quote">“{ev}”</blockquote>
      )}
      <div className="dep-origin">{originLabel(r)}{(r.mentions ?? 0) > 1 ? ` · named in ${r.mentions} filings` : ''}{clickable ? ' · click to open this stock' : ''}</div>
    </article>
  );
}

function DepColumn({
  title,
  kicker,
  self,
  rows,
  empty,
}: {
  title: string;
  kicker: string;
  self: string;
  rows: DepRow[];
  empty: string;
}) {
  const weighted = useMemo(() => weightRows(rows), [rows]);
  const known = weighted.filter((w) => w.pct != null);
  const top = known[0];
  // Progressive disclosure: the headline count and the largest name are always
  // visible; the full counterparty list opens on demand (issues.md A18).
  const [shown, setShown] = useState(8);
  return (
    <section className="dep-col">
      <div className="dep-side-h">
        <span>{title}</span>
        <span>{kicker}</span>
      </div>
      {top && (
        <p className="dep-lead">
          {rows.length} named counterpart{rows.length === 1 ? 'y' : 'ies'}.
          The largest quantified name is <b>{top.row.symbol ?? top.row.name}</b> at {pctLabel(top, top.row.side)}.
        </p>
      )}
      {weighted.length ? (
        <>
          <div className="dep-list">
            {weighted.slice(0, shown).map((w, i) => (
              <DepCard key={`${w.row.side}-${w.row.symbol ?? w.row.name}-${i}`} self={self} w={w} />
            ))}
          </div>
          {weighted.length > shown && (
            <button type="button" className="btn" style={{ marginTop: 10 }} onClick={() => setShown((n) => n + 12)}>
              Show {Math.min(12, weighted.length - shown)} more · {weighted.length - shown} hidden
            </button>
          )}
        </>
      ) : (
        <div className="dep-empty">{empty}</div>
      )}
    </section>
  );
}

function DepSummary({ entry }: { entry: DepEntry }) {
  const rows = [
    ...entry.suppliers.map((r) => ({ r, side: 'supplier' as const })),
    ...entry.customers.map((r) => ({ r, side: 'customer' as const })),
  ];
  const mcapAxes = [
    ...entry.costSplit?.map((c) => `${c.label}: ${c.pct}%`) ?? [],
    ...entry.revenueGeo?.map((g) => `${g.label}: ${g.pct}%`) ?? [],
  ];
  return (
    <div className="dep-block">
      {entry.about?.text && (
        <section className="dep-summary-sec">
          <div className="dep-sec-h"><span>What the business is</span></div>
          <p className="dep-about">{entry.about.text}</p>
          {entry.about.highlights.length > 0 && (
            <ul className="dep-hl">
              {entry.about.highlights.map((h, i) => (
                <li key={i}>{h}</li>
              ))}
            </ul>
          )}
        </section>
      )}
      {(entry.costSplit || entry.revenueGeo) && mcapAxes.length > 0 && (
        <section className="dep-summary-sec">
          <div className="dep-sec-h"><span>Where the money goes & comes from</span></div>
          <ul className="dep-geo">
            {mcapAxes.map((m, i) => (
              <li key={i}>{m}</li>
            ))}
          </ul>
        </section>
      )}
      {entry.factors && entry.factors.length > 0 && (
        <section className="dep-summary-sec">
          <div className="dep-sec-h"><span>What can move the stock</span></div>
          <ul className="dep-factors">
            {entry.factors.map((f, i) => (
              <li key={i} className="dep-factor">
                <span className="dep-factor-label">{f.label}</span>
                {f.evidence && <span className="dep-factor-ev">“{f.evidence.trim()}”</span>}
                {f.source && <span className="dep-factor-src">— {f.source}</span>}
              </li>
            ))}
          </ul>
        </section>
      )}
      {rows.length > 0 && (
        <section className="dep-summary-sec">
          <div className="dep-sec-h"><span>Counterparty map</span></div>
          <p className="dep-about">
            {rows.length} named counterpart{rows.length === 1 ? 'y' : 'ies'}:{' '}
            {rows.map(({ r }) => r.symbol ?? r.name).join(', ')}.
          </p>
        </section>
      )}
    </div>
  );
}

function LoadDeps({
  symbol,
  busy,
  looked,
  round,
  complete,
  error,
  onLoad,
}: {
  symbol: string;
  busy: boolean;
  looked: boolean;
  round: number;
  complete: boolean;
  error: string | null;
  onLoad: () => void;
}) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8, padding: '8px 0 16px' }}>
      <button className="btn primary" type="button" disabled={busy} onClick={onLoad}>
        {busy
          ? (round > 0 ? `Reading filings — round ${round}…` : 'Reading filings…')
          : looked && !complete
            ? 'Continue reading filings'
            : looked ? 'Load again' : `Load dependencies for ${symbol}`}
      </button>
      <div className="hint">
        {looked && !complete
          ? 'Coverage is still partial — each round reads more of the last 8 quarterly results and 3 annual reports and keeps what it read. Press again to continue.'
          : looked
            ? 'Full read complete: every targeted quarterly result and annual report for this name has been read.'
            : 'Reads up to 8 quarterly results, 3 annual reports and the rating notes live, in rounds inside the server time budget. Usually under a minute.'}
      </div>
      {error && (
        <div className="dim" style={{ color: 'var(--down)', fontSize: 11.5 }}>{error}</div>
      )}
    </div>
  );
}

export default function DependenciesPanel({
  symbol,
  name,
}: {
  symbol: string;
  name?: string | null;
  marketCap: number | null;
}) {
  const [file, setFile] = useState<DepFile | null>(depFile);
  const [entry, setEntry] = useState<DepEntry | null>(() => pickEntry(depFile, symbol));
  const [live, setLive] = useState<DepEntry | null>(() => {
    try {
      const raw = sessionStorage.getItem(`${LIVE_KEY}:${symbol}`);
      return raw ? JSON.parse(raw) as DepEntry : null;
    } catch {
      return null;
    }
  });
  const [ready, setReady] = useState(Boolean(depFile));
  const [loadState, setLoadState] = useState<'idle' | 'busy'>('idle');
  const [loadRound, setLoadRound] = useState(0);
  const [looked, setLooked] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const self = name?.trim() || symbol;

  useEffect(() => {
    setLive(null);
    setLooked(false);
    setLoadError(null);
    setLoadState('idle');
    try {
      const raw = sessionStorage.getItem(`${LIVE_KEY}:${symbol}`);
      if (raw) setLive(JSON.parse(raw) as DepEntry);
    } catch { /* ignore a bad cache */ }
  }, [symbol]);

  useEffect(() => {
    let liveFlag = true;
    loadDepFile().then((f) => {
      if (!liveFlag) return;
      setFile(f);
      setEntry(pickEntry(f, symbol));
      setReady(true);
    });
    return () => { liveFlag = false; };
  }, [symbol]);

  const merged = entry && live ? mergeEntry(entry, live) : (live ?? entry);
  const shown = merged ? withStoredInputs(merged) : null;
  const hasRows = Boolean(shown && (shown.suppliers.length || shown.customers.length));
  const onlyFact = Boolean(shown?.note) && !hasRows;
  const checked = shown?.checkedAt
    ? new Date(shown.checkedAt).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })
    : null;
  const topN = file?.topN ?? 500;
  const fullyRead = Boolean(shown?.coverage?.complete);
  const supplierEmpty = onlyFact
    ? 'No concentrated suppliers were disclosed. The cost book is not concentrated on a named vendor in the latest filings.'
    : fullyRead
      ? 'Read in full — the filings name no input counterparty.'
      : 'No disclosed input counterparties yet — the weekly pass is still reading this name.';
  const customerEmpty = onlyFact
    ? 'The customer book is disclosed as diversified — no single offtaker is named as material.'
    : fullyRead
      ? 'Read in full — the filings name no customer / offtaker.'
      : 'No disclosed offtake counterparties yet — the weekly pass is still reading this name.';

  const requestDeps = async () => {
    if (loadState === 'busy') return;
    setLoadState('busy');
    setLoadError(null);
    setLoadRound(0);
    // Deep read in rounds: each server round mines what fits its time
    // budget and returns doc hashes; the next round resumes from there
    // (hashes are the batch engine's, so a batch-read name continues
    // exactly where the weekly pass left off).
    let current: DepEntry | null = live ?? entry;
    const have = new Set<string>([
      ...(entry?.readDocHashes ?? []),
      ...(live?.readDocHashes ?? []),
    ]);
    try {
      for (let round = 1; round <= 6; round++) {
        setLoadRound(round);
        const haveQs = [...have].join(',');
        const url = `/api/macro?deps=${encodeURIComponent(symbol)}&deep=1&budget=45000${haveQs ? `&have=${encodeURIComponent(haveQs)}` : ''}`;
        const res = await fetchWithTimeout(url, { cache: 'no-store' }, 58000);
        const j = (await res.json().catch(() => null)) as {
          entry?: DepEntry;
          deep?: { pending: number; complete: boolean };
          error?: string;
        } | null;
        if (!res.ok || !j?.entry) {
          setLoadError(j?.error ?? 'Could not read the filings. Try again in a moment.');
          break;
        }
        const before = have.size;
        for (const h of j.entry.readDocHashes ?? []) have.add(h);
        current = current ? mergeEntry(current, j.entry) : j.entry;
        current = { ...current, readDocHashes: [...have].slice(-80) };
        setLive({ ...current });
        setLooked(true);
        try { sessionStorage.setItem(`${LIVE_KEY}:${symbol}`, JSON.stringify(current)); } catch { /* private mode */ }
        if (j.deep?.complete || j.entry.coverage?.complete) break;
        if (have.size <= before) break; // no progress this round (docs failing)
      }
      if (!current) setLoadError('Could not read the filings. Try again in a moment.');
    } catch {
      setLoadError('The lookup timed out. Filings already read are kept — press again to continue.');
    }
    setLoadState('idle');
    setLoadRound(0);
  };

  const loader = (
    <LoadDeps
      symbol={symbol}
      busy={loadState === 'busy'}
      looked={looked}
      round={loadRound}
      complete={fullyRead}
      error={loadError}
      onLoad={() => { void requestDeps(); }}
    />
  );

  return (
    <div className="panel reveal dep-panel dep-page">
      <div className="panel-title">
        <h3>Dependencies — {symbol}</h3>
        <span className="hint">top {topN} by market cap · every disclosed name</span>
      </div>

      <p className="dep-intro">
        This page maps who <b>{self}</b> depends on for <b>inputs (cost / suppliers)</b> and who it depends on
        for <b>output (revenue / customers)</b>. Names are taken only from what the company (or a listed
        counterparty) disclosed across up to <b>8 quarterly results</b> (concall transcripts and investor
        presentations) and <b>3 annual reports</b>, plus credit-rating rationales — nothing is estimated
        from sector folklore. The line under the heading states how many filings were actually read
        for this name. Where the filing states a percentage of revenue or
        purchases, that figure is shown as a share of the whole book. Where only related-party rupee
        amounts exist, the percentage is that name’s share of the <i>disclosed named counterparties</i> on
        that side, not of total turnover or total COGS. Every disclosed name is listed — none are trimmed.
      </p>

      {coverageLine(shown) && (
        <p className="dep-note">{coverageLine(shown)}</p>
      )}

      {!ready && !shown ? (
        <div className="empty">Loading supply-chain map…</div>
      ) : shown && hasBody(shown) ? (
        <>
          {(shown.about || shown.costSplit?.length || shown.revenueGeo?.length || shown.factors?.length) && (
            <DepSummary entry={shown} />
          )}
          {shown.note && <div className="dep-note">{shown.note}</div>}
          <div className="dep-split">
            <DepColumn
              title="Cost — suppliers & inputs"
              kicker="who it buys from"
              self={self}
              rows={shown.suppliers}
              empty={supplierEmpty}
            />
            <DepColumn
              title="Revenue — customers & offtake"
              kicker="who it sells to"
              self={self}
              rows={shown.customers}
              empty={customerEmpty}
            />
          </div>
          {(!hasRows || !shown?.coverage?.complete) && loader}
          <div className="dep-foot">
            {checked && <>Filings last read on {checked}. </>}
            {file ? <>Published map covers {file.coverage}/{file.universe} names{file.deepCoverage != null ? `, ${file.deepCoverage} fully read (8 quarters + 3 annual reports where listed)` : ''}. New quarterly results and annual reports are picked up by a daily watch pass. </> : null}
            Percentages labelled “of disclosed purchases/sales” are the mix among named related-party counterparties in the annual report; they are not claimed as a share of total COGS or total revenue unless the filing itself says so.
            {shown.sources?.length ? (
              <>
                {' '}Sources:{' '}
                {shown.sources.map((s, i) => (
                  <span key={s.url}>
                    {i > 0 && ' · '}
                    <a href={s.url} target="_blank" rel="noopener noreferrer">{s.label}</a>
                  </span>
                ))}
              </>
            ) : null}
          </div>
        </>
      ) : (
        <div className="empty">
          {shown?.coverage && !shown.coverage.pageFound
            ? `${self} has no Screener company page to read filings from (checked ${checked ?? 'recently'}). The pass retries monthly and on demand below.`
            : `${self} has no saved dependency map yet. The pass works largest-first across ${topN} names, reading up to 8 quarterly results and 3 annual reports each.`}
          {loader}
        </div>
      )}
    </div>
  );
}
