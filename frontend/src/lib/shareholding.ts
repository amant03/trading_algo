export interface ScreenerRatios {
  marketCapCr: number | null;
  pe: number | null;
  bookValue: number | null;
  dividendYield: number | null;
  roce: number | null;
  roe: number | null;
  high: number | null;
  low: number | null;
}

export interface ShareholdingRow {
  symbol: string;
  asOf: string;
  asOfDate: string | null;
  promoter: number | null;
  fii: number | null;
  dii: number | null;
  government: number | null;
  public: number | null;
  shareholders: number | null;
  pledge: number | null;
  pledgeAsOf: string | null;
  ratios?: ScreenerRatios | null;
  fiiSeries?: OwnershipSeriesPoint[];
  diiSeries?: OwnershipSeriesPoint[];
  fetchedAt: string;
  sources: { shareholding: string; pledge: string };
}

export type OwnershipRowKey = 'promoter' | 'fii' | 'dii' | 'government' | 'public' | 'shareholders';

export interface OwnershipQuarter {
  date: string;
  label: string;
}

export interface OwnershipRow {
  key: OwnershipRowKey;
  label: string;
  values: (number | null)[];
}

export interface PledgePoint {
  label: string;
  promoter: number | null;
  pledge: number | null;
}

export interface OwnershipSeriesPoint {
  date?: string;
  label: string;
  value: number | null;
}

export interface OwnershipInvestor {
  name: string;
  kind: 'fii' | 'dii';
  latest: number | null;
  previous: number | null;
  deltaPp: number | null;
  lastLabel: string | null;
  lastValue: number | null;
  series: { label: string; value: number }[];
  url: string | null;
}

export interface OwnershipSnapshot {
  symbol: string;
  asOf: string | null;
  quarters: OwnershipQuarter[];
  rows: OwnershipRow[];
  pledge: { value: number | null; asOf: string | null; series: PledgePoint[] };
  fetchedAt: string;
  source?: string | null;
  /** Named FII/DII holders from the live Screener investor disclosure. */
  investors?: OwnershipInvestor[];
  /** Optional series stored on the shareholding artifact (fallback view). */
  fiiSeries?: OwnershipSeriesPoint[];
  diiSeries?: OwnershipSeriesPoint[];
}

export interface OwnershipCategoryMove {
  key: OwnershipRowKey;
  label: string;
  fromPct: number;
  toPct: number;
  deltaPp: number;
}

export interface OwnershipQuarterChange {
  from: string;
  to: string;
  fii: OwnershipCategoryMove | null;
  dii: OwnershipCategoryMove | null;
  moves: OwnershipCategoryMove[];
}

function roundPp(value: number): number {
  const rounded = Math.round(value * 100) / 100;
  return Math.abs(rounded) < 0.005 ? 0 : rounded;
}

function categoryMove(
  key: OwnershipRowKey,
  label: string,
  fromPct: number | null,
  toPct: number | null,
): OwnershipCategoryMove | null {
  if (fromPct == null || toPct == null) return null;
  return { key, label, fromPct, toPct, deltaPp: roundPp(toPct - fromPct) };
}

function seriesMove(
  series: OwnershipSeriesPoint[] | undefined,
  key: 'fii' | 'dii',
): OwnershipCategoryMove | null {
  if (!series || series.length < 2) return null;
  const to = series[series.length - 1];
  const from = series[series.length - 2];
  return categoryMove(key, key === 'fii' ? 'FIIs' : 'DIIs', from.value, to.value);
}

/**
 * Quarter-over-quarter ownership category changes from the latest two
 * quarters. Live snapshots carry full rows; the offline artifact fallback
 * carries FII/DII series even when it only holds one scalar quarter.
 */
export function ownershipChange(snapshot: OwnershipSnapshot): OwnershipQuarterChange | null {
  const quarters = snapshot.quarters ?? [];
  const useRows = quarters.length >= 2;
  const fiiSeriesMove = seriesMove(snapshot.fiiSeries, 'fii');
  const diiSeriesMove = seriesMove(snapshot.diiSeries, 'dii');

  const fromLabel =
    (useRows ? quarters[quarters.length - 2]?.label : null) ??
    snapshot.fiiSeries?.[Math.max(0, (snapshot.fiiSeries?.length ?? 0) - 2)]?.label ??
    snapshot.diiSeries?.[Math.max(0, (snapshot.diiSeries?.length ?? 0) - 2)]?.label ??
    null;
  const toLabel =
    (useRows ? quarters[quarters.length - 1]?.label : null) ??
    snapshot.fiiSeries?.[snapshot.fiiSeries.length - 1]?.label ??
    snapshot.diiSeries?.[snapshot.diiSeries.length - 1]?.label ??
    snapshot.asOf ??
    null;
  if (!fromLabel || !toLabel || fromLabel === toLabel) return null;

  const moves: OwnershipCategoryMove[] = [];
  const seen = new Set<OwnershipRowKey>();
  for (const row of snapshot.rows) {
    if (row.key === 'shareholders' || seen.has(row.key)) continue;
    if (row.values.length < 2) continue;
    const from = row.values[row.values.length - 2];
    const to = row.values[row.values.length - 1];
    const move = categoryMove(row.key, row.label, from, to);
    if (!move) continue;
    moves.push(move);
    seen.add(row.key);
  }
  if (!seen.has('fii') && fiiSeriesMove) {
    moves.push(fiiSeriesMove);
    seen.add('fii');
  }
  if (!seen.has('dii') && diiSeriesMove) {
    moves.push(diiSeriesMove);
    seen.add('dii');
  }
  if (!moves.length) return null;

  return {
    from: fromLabel,
    to: toLabel,
    fii: moves.find((move) => move.key === 'fii') ?? null,
    dii: moves.find((move) => move.key === 'dii') ?? null,
    moves,
  };
}

interface Artifact {
  generatedAt: string;
  data?: Record<string, ShareholdingRow>;
}

const SNAPSHOT_TTL = 30 * 60 * 1000;
const REMOTE_ARTIFACT =
  '/data/shareholding.json';
const snapshots = new Map<string, { at: number; data: OwnershipSnapshot | null }>();
const inflight = new Map<string, Promise<OwnershipSnapshot | null>>();
let artifact: Promise<Record<string, ShareholdingRow>> | null = null;

async function fetchArtifactData(url: string): Promise<Record<string, ShareholdingRow> | null> {
  try {
    const res = await fetch(url, { cache: 'no-store', signal: AbortSignal.timeout(8000) });
    if (!res.ok) return null;
    const json = (await res.json()) as Artifact;
    return json.data ?? null;
  } catch {
    return null;
  }
}

function loadArtifact(): Promise<Record<string, ShareholdingRow>> {
  if (!artifact) {
    // The data branch is the freshest copy; same-origin is the offline fallback.
    artifact = (async () =>
      (await fetchArtifactData(REMOTE_ARTIFACT)) ?? (await fetchArtifactData('/shareholding.json')) ?? {})();
  }
  return artifact;
}

function fromArtifact(row: ShareholdingRow | null): OwnershipSnapshot | null {
  if (!row) return null;
  const values: { key: OwnershipRowKey; label: string; value: number | null }[] = [
    { key: 'promoter', label: 'Promoters', value: row.promoter },
    { key: 'fii', label: 'FIIs', value: row.fii },
    { key: 'dii', label: 'DIIs', value: row.dii },
    { key: 'government', label: 'Government', value: row.government },
    { key: 'public', label: 'Public', value: row.public },
    { key: 'shareholders', label: 'No. of Shareholders', value: row.shareholders },
  ];
  const rows: OwnershipRow[] = values
    .filter((entry) => entry.value !== null)
    .map((entry) => ({ key: entry.key, label: entry.label, values: [entry.value] }));
  if (!rows.length) return null;
  return {
    symbol: row.symbol,
    asOf: row.asOf || null,
    quarters: [{ date: row.asOfDate ?? '', label: row.asOf || 'Latest' }],
    rows,
    pledge: {
      value: row.pledge,
      asOf: row.pledgeAsOf,
      series: row.pledge == null ? [] : [{ label: row.pledgeAsOf ?? row.asOf, promoter: row.promoter, pledge: row.pledge }],
    },
    fetchedAt: row.fetchedAt,
    source: row.sources?.shareholding ?? null,
    investors: [],
    fiiSeries: row.fiiSeries,
    diiSeries: row.diiSeries,
  };
}

function isSnapshot(data: unknown): data is OwnershipSnapshot {
  if (!data || typeof data !== 'object') return false;
  const body = data as Partial<OwnershipSnapshot>;
  return (
    Array.isArray(body.quarters) &&
    body.quarters.length > 0 &&
    Array.isArray(body.rows) &&
    body.rows.length > 0 &&
    body.rows.every((row) => Array.isArray(row?.values))
  );
}

/** Live quarterly shareholding pattern for any symbol. The API scrapes the
 *  company page anonymously and caches for six hours; the generated artifact
 *  is a fallback when the live lookup is unavailable. */
export function loadOwnership(symbol: string): Promise<OwnershipSnapshot | null> {
  const key = symbol.trim().toUpperCase();
  if (!key) return Promise.resolve(null);

  const hit = snapshots.get(key);
  if (hit && Date.now() - hit.at < SNAPSHOT_TTL) return Promise.resolve(hit.data);

  const pending = inflight.get(key);
  if (pending) return pending;

  const task = fetch(`/api/macro?ownership=${encodeURIComponent(key)}`, {
    headers: { Accept: 'application/json' },
  })
    .then(async (res) => (res.ok ? ((await res.json()) as unknown) : null))
    .catch(() => null)
    .then(async (data) => {
      if (isSnapshot(data)) {
        snapshots.set(key, { at: Date.now(), data });
        return data;
      }
      const rows = await loadArtifact();
      const fallback = fromArtifact(rows[key] ?? null);
      snapshots.set(key, { at: Date.now(), data: fallback });
      return fallback;
    })
    .finally(() => {
      inflight.delete(key);
    });

  inflight.set(key, task);
  return task;
}

/** The whole artifact map (one cached fetch per session). Peer comparison
 *  uses it to overlay pattern promoter/FII figures on quote-feed proxies. */
export function loadShareholdingMap(): Promise<Record<string, ShareholdingRow>> {
  return loadArtifact();
}

/** Load the ownership artifact once per session. Missing entries are normal:
 *  the nightly batch fills the universe incrementally. */
export async function loadShareholding(symbol: string): Promise<ShareholdingRow | null> {
  const key = symbol.trim().toUpperCase();
  if (!key) return null;
  const data = await loadArtifact();
  return data[key] ?? null;
}

export function formatPct(value: number | null, empty = '—'): string {
  return value == null ? empty : `${value.toFixed(2)}%`;
}

export function formatCount(value: number | null): string {
  return value == null ? '—' : value.toLocaleString('en-IN');
}
