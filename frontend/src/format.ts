export const fmt = (n: number | null | undefined, digits = 2): string =>
  n == null || Number.isNaN(n) ? '-' : n.toLocaleString('en-IN', { minimumFractionDigits: digits, maximumFractionDigits: digits });

export const fmtPct = (n: number | null | undefined): string =>
  n == null || Number.isNaN(n) ? '-' : `${n >= 0 ? '+' : ''}${n.toFixed(2)}%`;

const NAMED_ENTITIES: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
  rsquo: '\u2019',
  lsquo: '\u2018',
  ldquo: '\u201c',
  rdquo: '\u201d',
  ndash: '\u2013',
  mdash: '\u2014',
  hellip: '\u2026',
  middot: '\u00b7',
  bull: '\u2022',
  copy: '\u00a9',
  reg: '\u00ae',
  trade: '\u2122',
  euro: '\u20ac',
  pound: '\u00a3',
  yen: '\u00a5',
  times: '\u00d7',
  divide: '\u00f7',
  deg: '\u00b0',
};

/** Turn entity-encoded names/sectors from the scraper feeds back into text. */
export const decodeEntities = (value: string): string =>
  value.replace(/&(#x?[0-9a-f]+|[a-z]+);/gi, (match, code: string) => {
    const key = code.toLowerCase();
    if (key in NAMED_ENTITIES) return NAMED_ENTITIES[key];
    const point = key.startsWith('#x')
      ? Number.parseInt(key.slice(2), 16)
      : key.startsWith('#')
        ? Number.parseInt(key.slice(1), 10)
        : Number.NaN;
    return Number.isFinite(point) ? String.fromCodePoint(point) : match;
  });

/** Market cap arrives in rupees; rank and display it in Indian crore/lakh-crore. */
export const fmtMarketCap = (n: number | null | undefined): string => {
  if (n == null || !Number.isFinite(n)) return '—';
  const cr = n / 1e7;
  const abs = Math.abs(cr);
  if (abs >= 1e5) return `₹${(cr / 1e5).toFixed(1)}L cr`;
  if (abs >= 1e3) return `₹${Math.round(cr).toLocaleString('en-IN')} cr`;
  return `₹${cr.toLocaleString('en-IN', { maximumFractionDigits: 1 })} cr`;
};

export const fmtCompact = (n: number | null | undefined): string => {
  if (n == null || Number.isNaN(n)) return '-';
  const abs = Math.abs(n);
  if (abs >= 1e9) return `${(n / 1e9).toFixed(2)}B`;
  if (abs >= 1e7) return `${(n / 1e7).toFixed(2)}Cr`;
  if (abs >= 1e5) return `${(n / 1e5).toFixed(2)}L`;
  if (abs >= 1e3) return `${(n / 1e3).toFixed(1)}K`;
  return n.toFixed(0);
};

export const fmtTime = (ts: number | string): string => {
  const d = new Date(ts);
  return d.toLocaleTimeString('en-IN', { hour12: false, hour: '2-digit', minute: '2-digit', second: '2-digit', timeZone: 'Asia/Kolkata' });
};

/** "Today, 10:42" in the quote's market timezone — the label under a price. */
export const fmtSessionStamp = (
  ts: number | string | null | undefined,
  timeZone = 'Asia/Kolkata',
): string => {
  if (ts == null) return '—';
  const d = new Date(ts);
  if (Number.isNaN(d.getTime())) return '—';
  const dayKey = (value: Date): string =>
    new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(value);
  const day =
    dayKey(d) === dayKey(new Date())
      ? 'Today'
      : new Intl.DateTimeFormat('en-IN', { timeZone, day: 'numeric', month: 'short' }).format(d);
  const time = new Intl.DateTimeFormat('en-GB', {
    timeZone,
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(d);
  return `${day}, ${time}`;
};

export const fmtDate = (ts: number | string): string => {
  const d = new Date(ts);
  return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short' });
};

export const fmtMoney = (n: number | null | undefined): string =>
  n == null || Number.isNaN(n) ? '-' : `Rs ${n.toLocaleString('en-IN', { minimumFractionDigits: 0, maximumFractionDigits: 0 })}`;

export const timeAgo = (ts: number): string => {
  const s = Math.floor((Date.now() - ts) / 1000);
  if (s < 5) return 'just now';
  if (s < 60) return `${s}s ago`;
  const m = Math.floor(s / 60);
  if (m < 60) return `${m}m ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ago`;
  return `${Math.floor(h / 24)}d ago`;
};

export const cls = (...parts: (string | false | null | undefined)[]): string =>
  parts.filter(Boolean).join(' ');
