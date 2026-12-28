import { useEffect, useMemo, useState } from 'react';
import { openStock } from '../lib/stockNav';
import { fetchWithTimeout } from '../api';
import type {
  DepEntry,
  DepFile,
  DepRelatedGroup,
  DepRelatedParty,
  DepRelatedRosterGroup,
  DepRow,
  DepSignal,
  DepSignalKind,
  DepTxn,
} from '../types';

const DEPENDENCY_URLS = [
  '/dependencies.json',
  '/data/dependencies.json',
];

const DEP_CACHE_PREFIX = 'tradealgo.dep.live.v2';

const depFileCache = new Map<string, DepFile | null>();
const depPromiseCache = new Map<string, Promise<DepFile | null>>();

function depFileKey(symbol: string): string {
  return symbol.toUpperCase().replace(/[^A-Z0-9]/g, '_');
}

async function fetchDepFile(url: string): Promise<DepFile | null> {
  try {
    const res = await fetchWithTimeout(url, { cache: 'no-store' }, 8000);
    if (!res.ok) return null;
    const ct = res.headers.get('content-type') ?? '';
    if (ct.includes('text/html')) return null;
    const json = (await res.json()) as DepFile;
    if (!json?.data || Object.keys(json.data).length === 0) return null;
    return json;
  } catch {
    return null;
  }
}

async function loadDepFile(symbol: string): Promise<DepFile | null> {
  const cacheKey = symbol.toUpperCase();
  if (depFileCache.has(cacheKey)) return depFileCache.get(cacheKey) ?? null;
  const pending = depPromiseCache.get(cacheKey);
  if (pending) return pending;
  const p = (async () => {
    // New publication path: one small per-symbol file (served from the
    // automation-data branch via /data/sc/{SYMBOL}.json). Fall back to the
    // monolithic store for local dev or symbols not split yet.
    const key = depFileKey(symbol);
    const perSymbol = await Promise.allSettled([
      fetchDepFile(`/data/sc/${key}.json`),
      fetchDepFile(`/sc/${key}.json`),
    ]);
    const direct = perSymbol
      .map((r) => (r.status === 'fulfilled' ? r.value : null))
      .find((f): f is DepFile => Boolean(f && Object.keys(f.data ?? {}).length > 0));
    if (direct) {
      depFileCache.set(cacheKey, direct);
      return direct;
    }
    // Legacy/fallback: bundled copy lags automation-data right after a data
    // landing; fetch every source and keep the freshest by generatedAt.
    const results = await Promise.allSettled(DEPENDENCY_URLS.map((url) => fetchDepFile(url)));
    let best: DepFile | null = null;
    let bestAt = -1;
    for (const r of results) {
      if (r.status !== 'fulfilled' || !r.value) continue;
      const t = Date.parse(r.value.generatedAt ?? '');
      const at = Number.isFinite(t) ? t : 0;
      if (!best || at > bestAt) { best = r.value; bestAt = at; }
    }
    depFileCache.set(cacheKey, best);
    return best;
  })();
  depPromiseCache.set(cacheKey, p);
  const result = await p;
  if (!result) depPromiseCache.delete(cacheKey);
  return result;
}

function pickEntry(file: DepFile | null, symbol: string): DepEntry | null {
  const data = file?.data;
  if (!data) return null;
  if (data[symbol]) return data[symbol];
  const key = Object.keys(data).find((k) => k.toUpperCase() === symbol);
  return key ? data[key] : null;
}

const normName = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

function unionRows(a: DepRow[], b: DepRow[]): DepRow[] {
  const out = [...a];
  const seen = new Set(a.map((r) => `${r.side}|${(r.symbol ?? normName(r.name)).toLowerCase()}`));
  for (const r of b) {
    const k = `${r.side}|${(r.symbol ?? normName(r.name)).toLowerCase()}`;
    if (seen.has(k)) continue;
    seen.add(k);
    out.push(r);
  }
  return out;
}

function mergeSignals(a: DepSignal[], b: DepSignal[]): DepSignal[] {
  const out = [...a];
  for (const s of b) {
    if (!out.some((x) => x.detail === s.detail && x.kind === s.kind)) out.push(s);
  }
  return out;
}

function mergeRelatedParties(a: DepRelatedParty[], b: DepRelatedParty[]): DepRelatedParty[] {
  const map = new Map<string, DepRelatedParty>();
  for (const p of [...a, ...b]) {
    const k = p.symbol ? `sym:${p.symbol}` : normName(p.name);
    if (!k) continue;
    const cur = map.get(k);
    if (!cur) { map.set(k, p); continue; }
    const txns = [...cur.transactions];
    for (const t of p.transactions ?? []) {
      if (!txns.some((x) => x.kind === t.kind && x.side === t.side && x.amount === t.amount)) txns.push(t);
    }
    map.set(k, {
      ...cur,
      transactions: txns,
      amount: Math.max(cur.amount ?? 0, p.amount ?? 0) || null,
      priorAmount: Math.max(cur.priorAmount ?? 0, p.priorAmount ?? 0) || null,
    });
  }
  return [...map.values()].sort((x, y) => (y.amount ?? 0) - (x.amount ?? 0));
}

function mergeGroups(a: DepRelatedGroup[], b: DepRelatedGroup[]): DepRelatedGroup[] {
  const map = new Map<string, DepRelatedGroup>();
  for (const g of [...a, ...b]) {
    const k = `${g.label}|${g.relation}`;
    const cur = map.get(k);
    if (!cur) { map.set(k, g); continue; }
    const txns = [...cur.transactions];
    for (const t of g.transactions ?? []) {
      if (!txns.some((x) => x.kind === t.kind && x.amount === t.amount)) txns.push(t);
    }
    map.set(k, { ...cur, transactions: txns, amount: Math.max(cur.amount ?? 0, g.amount ?? 0) || null });
  }
  return [...map.values()].sort((x, y) => (y.amount ?? 0) - (x.amount ?? 0));
}

function mergeEntry(base: DepEntry | null, next: DepEntry): DepEntry {
  if (!base) return next;
  const sources = [...base.sources];
  for (const s of next.sources ?? []) {
    if (!sources.some((x) => x.url === s.url)) sources.push(s);
  }
  const roster = new Map<string, { category: DepRelatedRosterGroup['category']; relation: string; names: Set<string> }>();
  const addRoster = (groups: DepRelatedRosterGroup[] | null | undefined) => {
    for (const g of groups ?? []) {
      const k = `${g.category}|${g.relation}`;
      const cur = roster.get(k) ?? { category: g.category, relation: g.relation, names: new Set<string>() };
      for (const n of g.names) cur.names.add(n);
      roster.set(k, cur);
    }
  };
  addRoster(base.relatedPartyGroups);
  addRoster(next.relatedPartyGroups);
  return {
    suppliers: unionRows(base.suppliers ?? [], next.suppliers ?? []),
    customers: unionRows(base.customers ?? [], next.customers ?? []),
    sources,
    checkedAt: next.checkedAt || base.checkedAt,
    note: next.note ?? base.note ?? null,
    engineVersion: Math.max(next.engineVersion ?? 0, base.engineVersion ?? 0),
    about: next.about?.text ? next.about : base.about,
    costSplit: next.costSplit?.length ? next.costSplit : base.costSplit,
    revenueGeo: next.revenueGeo?.length ? next.revenueGeo : base.revenueGeo,
    factors: next.factors?.length ? next.factors : base.factors,
    signals: mergeSignals(base.signals ?? [], next.signals ?? []),
    relatedParties: mergeRelatedParties(base.relatedParties ?? [], next.relatedParties ?? []),
    relatedGroups: mergeGroups(base.relatedGroups ?? [], next.relatedGroups ?? []),
    relatedPartyGroups: [...roster.values()].map((g) => ({
      category: g.category,
      relation: g.relation,
      count: g.names.size,
      names: [...g.names].sort((a, b) => a.localeCompare(b)),
    })).sort((a, b) => b.count - a.count),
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

function hasBody(entry: DepEntry | null): boolean {
  if (!entry) return false;
  return Boolean(
    (entry.suppliers?.length ?? 0)
    || (entry.customers?.length ?? 0)
    || (entry.signals?.length ?? 0)
    || (entry.relatedParties?.length ?? 0)
    || (entry.relatedPartyGroups?.length ?? 0)
    || entry.note
    || entry.about?.text
    || entry.costSplit?.length
    || entry.revenueGeo?.length,
  );
}

function sourceUrl(entry: DepEntry | null, label: string | null | undefined): string | null {
  if (!entry || !label) return null;
  const exact = entry.sources?.find((s) => s.label === label);
  if (exact) return exact.url;
  const base = label.replace(/^[A-Z0-9&-]+\s·\s/, '').replace(/^.*?Annual Report/, 'Annual Report');
  return entry.sources?.find((s) => s.label === base)?.url ?? null;
}

function SourceLink({ entry, label }: { entry: DepEntry | null; label: string | null | undefined }) {
  if (!label) return null;
  const url = sourceUrl(entry, label);
  if (!url) return <span>{label}</span>;
  return <a href={url} target="_blank" rel="noopener noreferrer">{label}</a>;
}

function fmtNum(n: number): string {
  if (Math.abs(n) >= 1000) return Math.round(n).toLocaleString('en-IN');
  if (Math.abs(n) >= 10) return (Math.round(n * 10) / 10).toLocaleString('en-IN');
  return (Math.round(n * 100) / 100).toLocaleString('en-IN');
}

function fmtCrore(n: number | null | undefined): string {
  if (n == null || !Number.isFinite(n)) return '—';
  return `₹${fmtNum(n)} cr`;
}

function trimWords(s: string, max: number): string {
  const t = s.replace(/\s+/g, ' ').trim();
  if (t.length <= max) return t;
  const cut = t.slice(0, max);
  const sp = cut.lastIndexOf(' ');
  return `${(sp > max * 0.55 ? cut.slice(0, sp) : cut).trim()}…`;
}

function isDirectRow(r: DepRow): boolean {
  return r.basis === 'disclosed-report' || r.basis === 'disclosed-rpt';
}

function isRptRow(r: DepRow): boolean {
  return r.basis === 'disclosed-rpt' && Boolean(r.relation || r.relationCategory || (r.transactions && r.transactions.length));
}

function rowScore(r: DepRow): number {
  if (r.share != null && r.share > 0) return 100000 + r.share * 100;
  if (r.amount != null && r.amount > 0) {
    const basisBoost = isRptRow(r) ? 2000 : isDirectRow(r) ? 800 : 0;
    return basisBoost + Math.min(90000, Math.log10(r.amount + 1) * 9000);
  }
  if (isDirectRow(r)) return (r.mentions ?? 1) * 10;
  return (r.mentions ?? 1);
}

function txnText(t: DepTxn): string {
  const cur = t.amount != null ? fmtCrore(t.amount) : 'not quantified';
  if (t.priorAmount != null && t.priorAmount !== t.amount) return `${t.kind} · ${cur} (prior ${fmtCrore(t.priorAmount)})`;
  return `${t.kind} · ${cur}`;
}

function basisLabel(r: DepRow): string {
  if (r.basis === 'inferred-reverse') return 'Inferred from counterparty';
  if (r.basis === 'disclosed-rpt') return 'Related-party note';
  return 'Direct disclosure';
}

function rowWhy(self: string, r: DepRow): string {
  const who = r.symbol ? `${r.name} (${r.symbol})` : r.name;
  if (isRptRow(r)) {
    return `${self} named ${who} in its Ind AS 24 related-party note${r.relation ? ` as ${r.relation.toLowerCase()}` : ''}. The amounts are the largest current-year transaction${r.unit ? `, converted to ₹ crore from ${r.unit}` : ''}; related-party amounts are not automatically a share of total purchases or revenue.`;
  }
  if (r.basis === 'inferred-reverse' && r.via) {
    const via = r.via.symbol ? `${r.via.name} (${r.via.symbol})` : r.via.name;
    if (r.side === 'supplier') {
      return `${via} named ${self} as a customer in its ${r.source.replace(/^.*·\s*/, '')}. That puts ${who} on ${self}'s cost / input side, but the filing did not quantify the share of ${self}'s purchases.`;
    }
    return `${via} named ${self} as a supplier in its ${r.source.replace(/^.*·\s*/, '')}. That puts ${who} on ${self}'s revenue / offtake side, but the filing did not quantify the share of ${self}'s sales.`;
  }
  if (r.share != null) {
    return `${self} disclosed that ${who} accounts for ${r.share}% of its ${r.side === 'customer' ? 'revenue / sales' : 'purchases / input cost'} in ${r.source}. That is a disclosed concentration, not an estimate.`;
  }
  if (r.amount != null) {
    return `${self} disclosed a ${r.side === 'customer' ? 'sale / revenue' : 'purchase / cost'} relationship with ${who} in ${r.source}. The filing does not state the share of the whole book.`;
  }
  return `${self} named ${who} as a ${r.side === 'customer' ? 'customer / offtaker' : 'supplier / input counterparty'} in ${r.source}. The filing does not quantify the share of the whole ${r.side === 'customer' ? 'revenue' : 'purchase'} book.`;
}

function PartyRow({ self, r, entry }: { self: string; r: DepRow; entry: DepEntry | null }) {
  const ev = (r.evidence ?? '').replace(/\s+/g, ' ').trim();
  const related = isRptRow(r)
    ? entry?.relatedParties?.find((p) => (r.symbol && p.symbol === r.symbol) || normName(p.name) === normName(r.name))
    : null;
  const txns = r.transactions?.length ? r.transactions : (related?.transactions ?? []);
  const clickable = Boolean(r.symbol);
  const showEv = !isRptRow(r) && ev.length >= 30;
  const shareText = r.share != null ? `${fmtNum(r.share)}%` : null;
  const amountText = r.amount != null ? fmtCrore(r.amount) : null;
  const primary = shareText ?? amountText;
  const primaryCaption = shareText
    ? (r.side === 'customer' ? 'of revenue' : 'of purchases')
    : amountText ? (isRptRow(r) ? 'largest related-party transaction' : 'disclosed amount') : '';
  return (
    <article className={`sc-party ${r.side}`}>
      <div className="sc-party-head">
        <div className="sc-party-title">
          {clickable ? (
            <button type="button" className="sc-symbol" onClick={() => openStock(r.symbol!)} title={`Open ${r.symbol}`}>
              {r.symbol}
            </button>
          ) : null}
          <span className={clickable ? 'sc-name-sub' : 'sc-name'}>{r.name}</span>
        </div>
        <div className="sc-party-figure">
          {primary ? <b>{primary}</b> : <b className="none">—</b>}
          <span>{primary ? primaryCaption : 'not quantified'}</span>
        </div>
      </div>
      <div className="sc-tags">
        <span className={`sc-tag ${isDirectRow(r) ? 'direct' : 'inferred'}`}>{basisLabel(r)}</span>
        {r.role ? <span className="sc-tag">{r.role}</span> : r.relation ? <span className="sc-tag">{r.relation}</span> : null}
        <span className="sc-meta">
          <SourceLink entry={entry} label={r.source} />
          {(r.mentions ?? 0) > 1 ? ` · ${r.mentions} filings` : ''}
        </span>
      </div>
      {txns.length > 0 && (
        <ul className="sc-txns">
          {txns.slice(0, 2).map((t, i) => <li key={`${t.kind}-${i}`}>{txnText(t)}</li>)}
        </ul>
      )}
      {txns.length > 2 && (
        <details className="sc-more">
          <summary>All {txns.length} transaction lines</summary>
          <ul className="sc-txns full">
            {txns.map((t, i) => <li key={`${t.kind}-${i}`}>{txnText(t)}</li>)}
          </ul>
        </details>
      )}
      {showEv && <p className="sc-quote">“{trimWords(ev, 260)}”</p>}
      <details className="sc-more">
        <summary>Why this matters</summary>
        <p>{rowWhy(self, r)}</p>
      </details>
    </article>
  );
}

type RowFilter = 'direct' | 'inferred' | 'all';

function PartyColumn({
  title,
  kicker,
  self,
  entry,
  rows,
  empty,
}: {
  title: string;
  kicker: string;
  self: string;
  entry: DepEntry | null;
  rows: DepRow[];
  empty: string;
}) {
  const directN = rows.filter(isDirectRow).length;
  const inferredN = rows.length - directN;
  const [filter, setFilter] = useState<RowFilter>(directN > 0 ? 'direct' : 'all');
  const [shown, setShown] = useState(8);
  const effective = filter === 'direct' && directN === 0 ? 'all' : filter;
  const sorted = useMemo(() => {
    const rank = (r: DepRow) => (r.basis === 'inferred-reverse' ? 1 : 0);
    return [...rows].sort((a, b) => {
      const da = rank(a); const db = rank(b);
      if (da !== db) return da - db;
      const sa = rowScore(a); const sb = rowScore(b);
      if (sb !== sa) return sb - sa;
      return a.name.localeCompare(b.name);
    });
  }, [rows]);
  const visible = sorted.filter((r) => (effective === 'direct' ? isDirectRow(r) : effective === 'inferred' ? !isDirectRow(r) : true));
  const top = visible.find((r) => isDirectRow(r) && (r.share != null || r.amount != null));
  useEffect(() => { setShown(8); }, [self, effective]);
  return (
    <section className="sc-col">
      <header className="sc-col-head">
        <div>
          <h3>{title}</h3>
          <p>{kicker}</p>
        </div>
        <b>{rows.length}</b>
      </header>
      {rows.length > 0 && (
        <div className="sc-filters" role="tablist" aria-label={`${title} filter`}>
          {directN > 0 && (
            <button type="button" role="tab" aria-selected={effective === 'direct'} className={effective === 'direct' ? 'on' : ''} onClick={() => setFilter('direct')}>
              Direct {directN}
            </button>
          )}
          {inferredN > 0 && (
            <button type="button" role="tab" aria-selected={effective === 'inferred'} className={effective === 'inferred' ? 'on' : ''} onClick={() => setFilter('inferred')}>
              Inferred {inferredN}
            </button>
          )}
          <button type="button" role="tab" aria-selected={effective === 'all'} className={effective === 'all' ? 'on' : ''} onClick={() => setFilter('all')}>
            All {rows.length}
          </button>
        </div>
      )}
      {top && effective === 'direct' && (
        <p className="sc-lead">
          Largest direct name: <b>{top.symbol ?? top.name}</b>
          {top.share != null ? ` at ${fmtNum(top.share)}% of ${top.side === 'customer' ? 'revenue' : 'purchases'}` : top.amount != null ? ` at ${fmtCrore(top.amount)}` : ''}.
        </p>
      )}
      {visible.length ? (
        <>
          <div className="sc-list">
            {visible.slice(0, shown).map((r, i) => (
              <PartyRow key={`${r.side}-${r.symbol ?? r.name}-${i}`} self={self} r={r} entry={entry} />
            ))}
          </div>
          {visible.length > shown && (
            <button type="button" className="sc-more-btn" onClick={() => setShown((n) => n + 10)}>
              Show {Math.min(10, visible.length - shown)} more · {visible.length - shown} hidden
            </button>
          )}
        </>
      ) : (
        <div className="sc-empty">{effective === 'all' ? empty : effective === 'direct' ? 'No directly disclosed counterparty on this side.' : 'No inferred counterparty on this side.'}</div>
      )}
    </section>
  );
}

const KIND_ORDER: Record<DepSignalKind, number> = { risk: 0, challenge: 1, opportunity: 2, mitigation: 3 };
const SEV_ORDER: Record<string, number> = { high: 0, medium: 1, low: 2 };

function signalLabel(kind: DepSignalKind): string {
  if (kind === 'risk') return 'Risk';
  if (kind === 'challenge') return 'Challenge';
  if (kind === 'opportunity') return 'Opportunity';
  return 'Management action';
}

function SignalColumn({
  title,
  hint,
  self,
  entry,
  signals,
  empty,
}: {
  title: string;
  hint: string;
  self: string;
  entry: DepEntry | null;
  signals: DepSignal[];
  empty: string;
}) {
  const [shown, setShown] = useState(4);
  useEffect(() => { setShown(4); }, [self]);
  const sorted = useMemo(() => [...signals].sort((a, b) => {
    const sa = SEV_ORDER[a.severity ?? 'low'] ?? 2;
    const sb = SEV_ORDER[b.severity ?? 'low'] ?? 2;
    if (sa !== sb) return sa - sb;
    const ma = a.mentions ?? 1;
    const mb = b.mentions ?? 1;
    if (mb !== ma) return mb - ma;
    if (a.theme !== b.theme) return a.theme.localeCompare(b.theme);
    return KIND_ORDER[a.kind] - KIND_ORDER[b.kind];
  }), [signals]);
  if (!sorted.length) return (
    <section className="sc-signal-col">
      <header className="sc-col-head"><div><h3>{title}</h3><p>{hint}</p></div><b>0</b></header>
      <div className="sc-empty">{empty}</div>
    </section>
  );
  return (
    <section className="sc-signal-col">
      <header className="sc-col-head">
        <div><h3>{title}</h3><p>{hint}</p></div>
        <b>{sorted.length}</b>
      </header>
      <div className="sc-signal-list">
        {sorted.slice(0, shown).map((s, i) => (
          <article className="sc-signal" key={`${s.kind}-${s.theme}-${i}`}>
            <div className="sc-signal-top">
              <span className={`sc-kind ${s.kind}`}>{signalLabel(s.kind)}</span>
              <span className={`sc-sev ${s.severity ?? 'low'}`}>{s.severity ?? 'low'}</span>
              <span className="sc-theme">{s.label || s.theme}</span>
            </div>
            <p className="sc-signal-detail">{s.detail}</p>
            <div className="sc-signal-src">
              <SourceLink entry={entry} label={s.source} />
              {s.year ? ` · ${s.year}` : s.period ? ` · ${s.period}` : ''}
              {(s.mentions ?? 0) > 1 ? ` · repeated in ${s.mentions} filings` : ''}
            </div>
          </article>
        ))}
      </div>
      {sorted.length > shown && (
        <button type="button" className="sc-more-btn" onClick={() => setShown((n) => n + 4)}>
          Show {Math.min(4, sorted.length - shown)} more · {sorted.length - shown} hidden
        </button>
      )}
    </section>
  );
}

function SignalsSection({ self, entry }: { self: string; entry: DepEntry }) {
  const signals = entry.signals ?? [];
  if (!signals.length) {
    const c = entry.coverage;
    return (
      <section className="sc-section">
        <div className="sc-sec-head"><h2>Supply-chain risks, challenges and opportunities</h2></div>
        <div className="sc-empty">
          No supply-chain risk, challenge or opportunity sentences have been captured yet for {self}.
          {c ? ` Filings read so far: ${c.annualReportsRead}/${c.annualReportsAvailable} annual reports · ${c.quartersRead}/${c.quartersAvailable} quarterly results.` : ''}
        </div>
      </section>
    );
  }
  const risks = signals.filter((s) => s.kind === 'risk' || s.kind === 'challenge');
  const opps = signals.filter((s) => s.kind === 'opportunity');
  const actions = signals.filter((s) => s.kind === 'mitigation');
  return (
    <section className="sc-section">
      <div className="sc-sec-head">
        <h2>Supply-chain risks, challenges and opportunities</h2>
        <p>What the company and management said in annual reports, quarterly calls, presentations and rating notes.</p>
      </div>
      <div className="sc-signal-grid">
        <SignalColumn title="Risks & challenges" hint="Concentration, input costs, trade, logistics, disruption" self={self} entry={entry} signals={risks} empty="No risk or challenge sentences captured yet." />
        <SignalColumn title="Opportunities" hint="Localisation, partnerships, capacity, efficiency" self={self} entry={entry} signals={opps} empty="No opportunity sentences captured yet." />
        <SignalColumn title="Management actions" hint="Sourcing diversification, hedging, supplier development" self={self} entry={entry} signals={actions} empty="No management-action sentences captured yet." />
      </div>
    </section>
  );
}

function RelatedPartyRow({ p, entry }: { p: DepRelatedParty; entry: DepEntry | null }) {
  const txns = p.transactions ?? [];
  return (
    <article className="sc-related-row">
      <div className="sc-party-head">
        <div className="sc-party-title">
          {p.symbol ? (
            <button type="button" className="sc-symbol" onClick={() => openStock(p.symbol!)} title={`Open ${p.symbol}`}>{p.symbol}</button>
          ) : null}
          <span className={p.symbol ? 'sc-name-sub' : 'sc-name'}>{p.name}</span>
        </div>
        <div className="sc-party-figure">
          {p.amount != null ? <b>{fmtCrore(p.amount)}</b> : <b className="none">—</b>}
          <span>{p.amount != null ? (txns.length > 1 ? 'largest transaction' : 'disclosed amount') : 'not quantified'}</span>
        </div>
      </div>
      <div className="sc-tags">
        <span className="sc-tag direct">{p.relation}</span>
        {p.priorAmount != null && <span className="sc-tag">prior-year {fmtCrore(p.priorAmount)}</span>}
        {p.source && <span className="sc-meta"><SourceLink entry={entry} label={p.source} /></span>}
      </div>
      {txns.length > 0 && (
        <>
          <ul className="sc-txns">
            {txns.slice(0, 2).map((t, i) => <li key={`${t.kind}-${i}`}>{txnText(t)}</li>)}
          </ul>
          {txns.length > 2 && (
            <details className="sc-more">
              <summary>All {txns.length} transaction lines</summary>
              <ul className="sc-txns full">
                {txns.map((t, i) => <li key={`${t.kind}-${i}`}>{txnText(t)}</li>)}
              </ul>
            </details>
          )}
        </>
      )}
    </article>
  );
}

function RelatedSection({ self, entry }: { self: string; entry: DepEntry }) {
  const parties = useMemo(() => entry.relatedParties ?? [], [entry.relatedParties]);
  const groups = entry.relatedGroups ?? [];
  const roster = entry.relatedPartyGroups ?? [];
  const [query, setQuery] = useState('');
  const [shown, setShown] = useState(8);
  useEffect(() => { setQuery(''); setShown(8); }, [self]);
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = q ? parties.filter((p) => `${p.name} ${p.relation}`.toLowerCase().includes(q)) : parties;
    return list;
  }, [parties, query]);
  return (
    <section className="sc-section">
      <div className="sc-sec-head">
        <h2>Related parties</h2>
        <p>
          Every name disclosed in the Ind AS 24 related-party notes — suppliers, customers, group companies, associates, joint ventures, promoters, directors, KMP and trusts — with transactions where the filing gives them.
        </p>
      </div>
      {roster.length > 0 && (
        <div className="sc-roster">
          <div className="sc-roster-summary">
            {roster.map((g) => (
              <span key={`${g.category}-${g.relation}`} className="sc-roster-chip">{g.relation} <b>{g.count}</b></span>
            ))}
          </div>
          <div className="sc-roster-groups">
            {roster.map((g) => (
              <details key={`${g.category}-${g.relation}`} className="sc-roster-group">
                <summary>{g.relation} · {g.count} {g.count === 1 ? 'name' : 'names'}</summary>
                <p>{g.names.join(' · ')}</p>
              </details>
            ))}
          </div>
        </div>
      )}
      {parties.length > 0 ? (
        <>
          <div className="sc-related-tools">
            <input
              type="search"
              value={query}
              onChange={(e) => { setQuery(e.target.value); setShown(8); }}
              placeholder="Filter related parties by name or relationship"
              aria-label="Filter related parties"
            />
            <span>{filtered.length} with named transactions</span>
          </div>
          <div className="sc-related-list">
            {filtered.slice(0, shown).map((p, i) => <RelatedPartyRow key={`${p.symbol ?? p.name}-${i}`} p={p} entry={entry} />)}
          </div>
          {filtered.length > shown && (
            <button type="button" className="sc-more-btn" onClick={() => setShown((n) => n + 12)}>
              Show {Math.min(12, filtered.length - shown)} more · {filtered.length - shown} hidden
            </button>
          )}
          {!filtered.length && <div className="sc-empty">No related party with named transactions matches “{query}”.</div>}
        </>
      ) : (
        <div className="sc-empty">
          No named related-party transaction rows were parsed for {self} yet.
          {roster.length > 0 ? ' The relationship roster above is still from the latest annual report read.' : ''}
        </div>
      )}
      {groups.length > 0 && (
        <details className="sc-more sc-agg">
          <summary>Aggregate related-party rows by relationship ({groups.length})</summary>
          <div className="sc-agg-list">
            {groups.map((g) => (
              <div key={`${g.label}-${g.relation}`} className="sc-agg-row">
                <b>{g.label}</b>
                <span>{g.relation}</span>
                <p>{g.transactions.slice(0, 3).map(txnText).join(' · ')}</p>
              </div>
            ))}
          </div>
        </details>
      )}
    </section>
  );
}

function ContextSection({ entry }: { entry: DepEntry }) {
  const axes = [
    ...(entry.costSplit ?? []).map((c) => ({ label: `Cost · ${c.label}`, pct: c.pct, side: 'supplier' })),
    ...(entry.revenueGeo ?? []).map((g) => ({ label: `Revenue · ${g.label}`, pct: g.pct, side: 'customer' })),
  ];
  if (!entry.about?.text && !axes.length) return null;
  return (
    <section className="sc-section sc-context">
      {entry.about?.text && (
        <div>
          <h2>What the business is</h2>
          <p className="sc-about">{entry.about.text}</p>
          {entry.about.highlights?.length > 0 && (
            <ul className="sc-bullets">
              {entry.about.highlights.map((h, i) => <li key={i}>{h}</li>)}
            </ul>
          )}
        </div>
      )}
      {axes.length > 0 && (
        <div>
          <h2>Where the money goes and comes from</h2>
          <div className="sc-mix">
            {axes.map((a, i) => (
              <div className="sc-mix-row" key={i}>
                <span>{a.label}</span>
                <div className="sc-mix-track"><i className={a.side} style={{ width: `${Math.max(0, Math.min(100, a.pct))}%` }} /></div>
                <b>{a.pct}%</b>
              </div>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}

function coverageLine(entry: DepEntry | null): string | null {
  const c = entry?.coverage;
  if (!c) return null;
  if (!c.pageFound) {
    return (entry?.suppliers?.length || entry?.customers?.length)
      ? 'This company’s own filings could not be read at the last check — rows below come only from counterparty filings. The pass retries monthly.'
      : 'No company page was found for this symbol at the last check — there are no filings to read yet. The weekly pass retries monthly.';
  }
  const range = c.quartersFrom && c.quartersTo && c.quartersFrom !== c.quartersTo
    ? ` (${c.quartersTo} – ${c.quartersFrom})`
    : c.quartersFrom ? ` (${c.quartersFrom})` : '';
  const years = c.annualYears?.length ? ` (${c.annualYears.join(', ')})` : '';
  const verdict = c.complete
    ? 'Full target read complete for this name.'
    : 'The nightly pass is still reading the remaining filings for this name.';
  return `Filings read: ${c.annualReportsRead} of ${c.annualReportsAvailable} annual reports${years} · ${c.quartersRead} of ${c.quartersAvailable} quarterly results${range} · ${c.ratingsRead} rating rationale${c.ratingsRead === 1 ? '' : 's'}. ${verdict}`;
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
    <div className="sc-loader">
      <button className="btn primary" type="button" disabled={busy} onClick={onLoad}>
        {busy
          ? (round > 0 ? `Reading filings — round ${round}…` : 'Reading filings…')
          : looked && !complete
            ? 'Continue reading filings'
            : looked ? 'Load again' : `Load supply-chain data for ${symbol}`}
      </button>
      <div className="hint">
        {looked && !complete
          ? 'Coverage is partial — each round reads more of the last 8 quarterly results and 4 annual reports and keeps what it read. Press again to continue.'
          : looked
            ? 'Full target read complete: the last 8 quarterly results and 4 annual reports for this name were read.'
            : 'Reads up to 8 quarterly results, 4 annual reports and rating notes live, in rounds inside the server time budget.'}
      </div>
      {error && <div className="sc-loader-err">{error}</div>}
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
  const initialFile = depFileCache.get(symbol.toUpperCase()) ?? null;
  const [file, setFile] = useState<DepFile | null>(initialFile);
  const [entry, setEntry] = useState<DepEntry | null>(() => pickEntry(initialFile, symbol));
  const [live, setLive] = useState<DepEntry | null>(() => {
    try {
      const raw = sessionStorage.getItem(`${DEP_CACHE_PREFIX}:${symbol}`);
      return raw ? JSON.parse(raw) as DepEntry : null;
    } catch {
      return null;
    }
  });
  const [ready, setReady] = useState(Boolean(initialFile));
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
      const raw = sessionStorage.getItem(`${DEP_CACHE_PREFIX}:${symbol}`);
      if (raw) setLive(JSON.parse(raw) as DepEntry);
    } catch { /* ignore a bad cache */ }
  }, [symbol]);

  useEffect(() => {
    let alive = true;
    setReady(false);
    loadDepFile(symbol).then((f) => {
      if (!alive) return;
      setFile(f);
      setEntry(pickEntry(f, symbol));
      setReady(true);
    });
    return () => { alive = false; };
  }, [symbol]);

  const merged = entry && live ? mergeEntry(entry, live) : (live ?? entry);
  const shown = merged;
  const suppliers = shown?.suppliers ?? [];
  const customers = shown?.customers ?? [];
  const hasRows = Boolean(suppliers.length || customers.length);
  const hasSignals = Boolean(shown?.signals?.length);
  const hasRelated = Boolean(shown?.relatedParties?.length || shown?.relatedPartyGroups?.length);
  const fullyRead = Boolean(shown?.coverage?.complete);
  const checked = shown?.checkedAt
    ? new Date(shown.checkedAt).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })
    : null;
  const topN = file?.topN ?? 500;
  const rosterCount = (shown?.relatedPartyGroups ?? []).reduce((s, g) => s + g.count, 0);
  const txnPartyCount = shown?.relatedParties?.length ?? 0;

  const supplierEmpty = fullyRead
    ? 'Read in full — the filings name no cost-side supplier or input counterparty.'
    : 'No directly disclosed input counterparties yet — the nightly pass is still reading this name.';
  const customerEmpty = fullyRead
    ? 'The customer book is disclosed as diversified — or the filings name no customer / offtaker.'
    : 'No directly disclosed offtake counterparties yet — the nightly pass is still reading this name.';

  const requestDeps = async () => {
    if (loadState === 'busy') return;
    setLoadState('busy');
    setLoadError(null);
    setLoadRound(0);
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
        try { sessionStorage.setItem(`${DEP_CACHE_PREFIX}:${symbol}`, JSON.stringify(current)); } catch { /* private mode */ }
        if (j.deep?.complete || j.entry.coverage?.complete) break;
        if (have.size <= before) break;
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
    <div className="panel reveal dep-panel dep-page sc-page">
      <header className="sc-head">
        <div>
          <div className="panel-title">
            <h3>Supply chain · {symbol}</h3>
            <span className="hint">annual reports · quarterly calls · related parties</span>
          </div>
          <p className="sc-sub">
            Who <b>{self}</b> buys from, sells to, and is related to — plus the supply-chain risks, challenges and opportunities disclosed in its own filings and counterparty filings.
          </p>
        </div>
      </header>

      {shown && shown.coverage?.pageFound && (
        <div className="sc-stats" aria-label="Supply-chain coverage summary">
          <div><span>Annual reports</span><b>{shown.coverage.annualReportsRead}<small>/{shown.coverage.annualReportsAvailable}</small></b></div>
          <div><span>Quarterly results</span><b>{shown.coverage.quartersRead}<small>/{shown.coverage.quartersAvailable}</small></b></div>
          <div><span>Related-party names</span><b>{rosterCount}</b></div>
          <div><span>Named transactions</span><b>{txnPartyCount}</b></div>
        </div>
      )}

      {coverageLine(shown) && <p className="sc-coverage">{coverageLine(shown)}</p>}

      {!ready && !shown ? (
        <div className="empty">Loading supply-chain data…</div>
      ) : shown && hasBody(shown) ? (
        <>
          <SignalsSection self={self} entry={shown} />

          <section className="sc-section">
            <div className="sc-sec-head">
              <h2>Buyers, suppliers and dependants</h2>
              <p>Directly disclosed counterparties are shown first. Inferred links come from another listed company naming this one, and stay on a separate tab.</p>
            </div>
            {shown.note && <div className="sc-note">{shown.note}</div>}
            <div className="sc-split">
              <PartyColumn
                title="Suppliers, vendors & inputs"
                kicker="Cost side · who it buys from"
                self={self}
                entry={shown}
                rows={suppliers}
                empty={supplierEmpty}
              />
              <PartyColumn
                title="Customers, buyers & offtake"
                kicker="Revenue side · who it sells to"
                self={self}
                entry={shown}
                rows={customers}
                empty={customerEmpty}
              />
            </div>
          </section>

          <RelatedSection self={self} entry={shown} />
          <ContextSection entry={shown} />

          {(!hasRows || !fullyRead || !hasSignals || !hasRelated) && loader}

          <details className="sc-method">
            <summary>How this supply-chain map is built</summary>
            <p>
              Related parties come from the Ind AS 24 note in up to 4 annual reports and preserve the disclosed relationship and transaction amounts, converted to ₹ crore. Risks, challenges, opportunities and management actions are verbatim sentences mined from up to 4 annual reports, 8 quarterly results and presentations, and rating rationales; every item carries its filing source.
            </p>
            <p>
              Counterparty rows named in narrative disclosures are listed directly only when a filing states the relationship. Inferred links are the reverse view of another listed company’s disclosure and are never counted as direct disclosures. A blank or unquantified item means the filing did not state it — it is not estimated.
            </p>
          </details>
          <div className="sc-foot">
            {checked && <>Filings last read {checked}. </>}
            {file ? <>{file.coverage}/{file.universe} names with rows{file.deepCoverage != null ? ` · ${file.deepCoverage} fully read` : ''}. New filings are picked up by the daily watch pass on the top {topN} names. </> : null}
            {shown.sources?.length ? (
              <>
                Sources:{' '}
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
            ? `${self} has no company page to read filings from (checked ${checked ?? 'recently'}). The pass retries monthly and on demand below.`
            : `${self} has no saved supply-chain map yet. The nightly pass works largest-first across ${topN} names, reading up to 8 quarterly results and 4 annual reports each.`}
          {loader}
        </div>
      )}
    </div>
  );
}
