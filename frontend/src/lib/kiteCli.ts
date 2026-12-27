import { fmtPct, fmtSessionStamp } from '../format';
import { rankSearch } from './searchRank';
import { stockPath } from './stockNav';
import type {
  AuthUser,
  Instrument,
  MarketOverview,
  Snapshot,
  StockAnalysis,
  UniverseStock,
} from '../types';

// ---------------------------------------------------------------------------
// Shared types
// ---------------------------------------------------------------------------

export type KiteWorkspaceId =
  | 'overview'
  | 'markets'
  | 'research'
  | 'portfolio'
  | 'orders'
  | 'watchlist';

export const KITE_WORKSPACES: {
  id: KiteWorkspaceId;
  num: number;
  label: string;
  title: string;
  hint: string;
}[] = [
  { id: 'overview', num: 1, label: 'Overview', title: 'Market overview', hint: 'Index, breadth, movers and sectors' },
  { id: 'markets', num: 2, label: 'Markets', title: 'Markets', hint: 'Live quotes across the covered universe' },
  { id: 'research', num: 3, label: 'Research', title: 'Research', hint: 'TradeAlgo stock insights and model checks' },
  { id: 'portfolio', num: 4, label: 'Portfolio', title: 'Paper league portfolio', hint: 'Published paper book equity and open positions' },
  { id: 'orders', num: 5, label: 'Orders', title: 'Paper orders', hint: 'Recent simulated fills and today’s ledger' },
  { id: 'watchlist', num: 6, label: 'Watchlist', title: 'Watchlist', hint: 'The stocks saved to this profile' },
];

export type KiteTone =
  | 'default'
  | 'muted'
  | 'accent'
  | 'up'
  | 'down'
  | 'warn'
  | 'error'
  | 'success'
  | 'heading';

export interface KiteSpan {
  text: string;
  tone?: KiteTone;
}

export interface KiteLine {
  spans: KiteSpan[];
  /** Makes the whole line a link to a TradeAlgo page. */
  href?: string;
}

export interface KiteCliResult {
  ok: boolean;
  lines: KiteLine[];
  /** Present when --json was passed. */
  json?: unknown;
  /** The page clears the console transcript instead of appending a line. */
  clear?: boolean;
}

export interface KiteFlags {
  json: boolean;
  csv: boolean;
  confirm: boolean;
  help: boolean;
  limit?: number;
  range?: string;
}

export interface ParsedKiteCommand {
  raw: string;
  args: string[];
  flags: KiteFlags;
}

export type KiteParseResult =
  | { ok: true; command: ParsedKiteCommand }
  | { ok: false; error: string };

export interface KiteRemoteHit {
  symbol: string;
  name: string;
  exchange?: string;
  type?: string;
  market?: 'IN' | 'GLOBAL';
}

export interface KiteChartRow {
  t: number;
  o: number;
  h: number;
  l: number;
  c: number;
  v: number;
}

export interface KiteChartResponse {
  symbol: string;
  range: string;
  interval?: string;
  actualRange?: string;
  currency?: string | null;
  source?: string;
  rows: KiteChartRow[];
}

export interface KitePaperPosition {
  strategy: string;
  label?: string;
  symbol: string;
  qty: number;
  entryPrice: number;
  lastPrice: number;
  unrealized: number;
  unrealizedPct: number;
  heldDays: number;
}

export interface KitePaperTransaction {
  day: string;
  time?: string;
  strategy: string;
  symbol: string;
  side: 'BUY' | 'SELL';
  qty: number;
  price: number;
  pnl?: number;
  retPct?: number | null;
  reason?: string;
  entryPrice?: number;
  exitClass?: string;
}

export interface KitePaperLatest {
  ts?: string;
  account?: string;
  asOf?: string;
  initialCapital?: number;
  cash?: number;
  equity?: number;
  invested?: number;
  realizedPnl?: number;
  unrealizedPnl?: number;
  dayPnl?: number;
  totalReturnPct?: number;
  tradingDays?: number;
  strategies?: { id: string; label: string }[];
  openPositions?: KitePaperPosition[];
  transactions?: KitePaperTransaction[];
}

export interface KitePaperDaily {
  ts?: string;
  today?: {
    date?: string;
    status?: string;
    capital?: number;
    equity?: number;
    dayPnl?: number;
    realizedPnl?: number;
    trades?: KitePaperTransaction[];
    open?: { strategy: string; symbol: string; qty: number; entryPrice: number; lastPrice: number }[];
    updatedAt?: string;
  } | null;
  days?: { date: string; equity?: number; dayPnl?: number; trades?: number }[];
}

export interface KitePaperData {
  latest: KitePaperLatest | null;
  daily: KitePaperDaily | null;
}

export interface KiteCliState {
  mode: string;
  quotes: Record<string, Snapshot>;
  overview: MarketOverview | null;
  instruments: Instrument[];
  universe: UniverseStock[];
  fundamentals: Record<string, StockAnalysis>;
  watchlist: string[];
  user: AuthUser | null;
  /** True when the auth session is a device-local profile. */
  localProfile?: boolean;
}

export interface KiteCliContext {
  /** Fresh store snapshot; commands call this again after async refresh. */
  state: () => KiteCliState;
  refreshSymbols: (symbols: string[]) => Promise<void>;
  ensureFundamentals: (symbols: string[]) => Promise<void>;
  searchRemote: (query: string) => Promise<KiteRemoteHit[]>;
  fetchChart: (symbol: string, range: string) => Promise<KiteChartResponse>;
  loadPaper: () => Promise<KitePaperData>;
  toggleWatch: (symbol: string) => boolean;
}

export const KITE_RANGES = ['1d', '5d', '1mo', '6mo', '1y', '5y', '10y', 'max'] as const;

const RANGE_ALIASES: Record<string, string> = {
  '1m': '1mo',
  '3m': '6mo',
  '6m': '6mo',
  '1d': '1d',
  '5d': '5d',
  '1mo': '1mo',
  '6mo': '6mo',
  '1y': '1y',
  '5y': '5y',
  '10y': '10y',
  max: 'max',
};

// ---------------------------------------------------------------------------
// Command reference (shared by `kite help` and the shortcuts panel)
// ---------------------------------------------------------------------------

export const KITE_COMMAND_GROUPS: { group: string; rows: { usage: string; description: string }[] }[] = [
  {
    group: 'Market',
    rows: [
      { usage: 'kite market ltp <SYMBOL>...', description: 'Latest price and day change for one or more symbols' },
      { usage: 'kite market quote <SYMBOL>', description: 'Open, high, low, previous close and volume' },
      { usage: 'kite market resolve <SYMBOL>', description: 'Resolve NSE:INFY into its TradeAlgo instrument record' },
      { usage: 'kite market search <query>', description: 'Search the covered universe and the live symbol relay' },
      { usage: 'kite market movers [gainers|losers|volume]', description: 'Top movers from the current market overview' },
      { usage: 'kite market history <SYMBOL> [--range 1mo]', description: 'OHLCV history from the chart relay (--json or --csv)' },
      { usage: 'kite market indices', description: 'The headline index and its change' },
      { usage: 'kite market overview', description: 'Index, breadth, movers and sector leaders' },
    ],
  },
  {
    group: 'Research',
    rows: [
      { usage: 'kite stock <SYMBOL>', description: 'TradeAlgo stock insight: rating, fair value, ratios and model checks' },
    ],
  },
  {
    group: 'Portfolio & orders',
    rows: [
      { usage: 'kite portfolio summary', description: 'Paper league capital, equity and profit or loss' },
      { usage: 'kite portfolio holdings', description: 'Open positions in the published paper book' },
      { usage: 'kite orders list', description: 'Recent simulated fills from the paper book' },
      { usage: 'kite orders today', description: 'Today’s paper ledger, if the session has been published' },
    ],
  },
  {
    group: 'Watchlist & profile',
    rows: [
      { usage: 'kite watchlist list', description: 'Saved symbols with live quotes' },
      { usage: 'kite watchlist add <SYMBOL> --confirm', description: 'Add a symbol to this profile’s watchlist' },
      { usage: 'kite watchlist remove <SYMBOL> --confirm', description: 'Remove a symbol from this profile’s watchlist' },
      { usage: 'kite whoami', description: 'Show the signed-in profile or guest session' },
      { usage: 'kite clear', description: 'Clear the command output' },
      { usage: 'kite version', description: 'Version line' },
    ],
  },
];

export const KITE_SHORTCUTS: { keys: string; action: string }[] = [
  { keys: '1 – 6', action: 'Switch workspace' },
  { keys: '0', action: 'Open command output' },
  { keys: '?', action: 'Show shortcuts and commands' },
  { keys: 'Enter', action: 'Run the command' },
  { keys: '↑ / ↓', action: 'Walk command history' },
  { keys: 'Tab', action: 'Complete the command' },
  { keys: 'Ctrl+L', action: 'Clear the output' },
  { keys: 'Esc', action: 'Close shortcuts' },
];

const COMPLETION_TEMPLATES: string[] = [
  'kite market ltp ',
  'kite market quote ',
  'kite market resolve ',
  'kite market search ',
  'kite market movers ',
  'kite market history ',
  'kite market indices',
  'kite market overview',
  'kite stock ',
  'kite portfolio summary',
  'kite portfolio holdings',
  'kite orders list',
  'kite orders today',
  'kite watchlist list',
  'kite watchlist add ',
  'kite watchlist remove ',
  'kite whoami',
  'kite help',
  'kite clear',
  'kite version',
];

// ---------------------------------------------------------------------------
// Parsing and formatting helpers
// ---------------------------------------------------------------------------

export function tokenizeKiteInput(input: string): string[] {
  const out: string[] = [];
  let current = '';
  let quote: '"' | "'" | null = null;
  for (let i = 0; i < input.length; i += 1) {
    const ch = input[i];
    if (quote) {
      if (ch === quote) quote = null;
      else if (ch === '\\' && i + 1 < input.length) {
        current += input[i + 1];
        i += 1;
      } else current += ch;
    } else if (ch === '"' || ch === "'") {
      quote = ch;
    } else if (/\s/.test(ch)) {
      if (current) {
        out.push(current);
        current = '';
      }
    } else {
      current += ch;
    }
  }
  if (current) out.push(current);
  return out;
}

function normalizeRange(value: string): string | null {
  return RANGE_ALIASES[value.trim().toLowerCase()] ?? null;
}

export function parseKiteCommand(input: string): KiteParseResult {
  const raw = input.trim();
  const tokens = tokenizeKiteInput(raw);
  if (!tokens.length) return { ok: true, command: { raw, args: [], flags: { json: false, csv: false, confirm: false, help: false } } };

  const args: string[] = [];
  const flags: KiteFlags = { json: false, csv: false, confirm: false, help: false };

  for (let i = 0; i < tokens.length; i += 1) {
    const token = tokens[i];
    const lower = token.toLowerCase();
    if (lower === '--json') flags.json = true;
    else if (lower === '--csv') flags.csv = true;
    else if (lower === '--confirm') flags.confirm = true;
    else if (lower === '--help' || lower === '-h') flags.help = true;
    else if (lower === '--limit' || lower.startsWith('--limit=')) {
      const value = lower.includes('=') ? token.slice(token.indexOf('=') + 1) : tokens[++i];
      const parsed = Number(value);
      if (!value || !Number.isFinite(parsed) || parsed < 1 || parsed > 100) {
        return { ok: false, error: '--limit needs a whole number between 1 and 100.' };
      }
      flags.limit = Math.floor(parsed);
    } else if (lower === '--range' || lower.startsWith('--range=')) {
      const value = lower.includes('=') ? token.slice(token.indexOf('=') + 1) : tokens[++i];
      const range = value ? normalizeRange(value) : null;
      if (!range) {
        return { ok: false, error: `--range must be one of: ${KITE_RANGES.join(', ')}.` };
      }
      flags.range = range;
    } else if (lower.startsWith('--')) {
      return { ok: false, error: `Unknown option ${token}. Run \`kite help\` for supported flags.` };
    } else {
      args.push(token);
    }
  }

  // Both `kite market ltp ...` and the bare `market ltp ...` are accepted.
  if (args[0]?.toLowerCase() === 'kite' || args[0]?.toLowerCase() === 'kite-cli') args.shift();
  if (flags.json && flags.csv) {
    return { ok: false, error: 'Use either --json or --csv, not both.' };
  }
  return { ok: true, command: { raw, args, flags } };
}

/** Next completion for Tab, or null when there is no unambiguous extension. */
export function completeKiteCommand(input: string): string | null {
  const value = input.replace(/\s+$/, '');
  if (!value) return null;
  const lower = value.toLowerCase();
  const candidates = COMPLETION_TEMPLATES.filter((tpl) => {
    const tplLower = tpl.trimEnd().toLowerCase();
    // A complete template with no trailing argument matches as itself too.
    return tplLower.startsWith(lower) || tpl.toLowerCase().startsWith(lower);
  });
  if (!candidates.length) return null;
  if (candidates.length === 1) {
    const only = candidates[0];
    // If the cursor is already past a command and only one template extends
    // it, return the extension; otherwise return the template.
    return only.length > value.length ? only : null;
  }
  // Multiple matches: extend to the longest shared prefix.
  let prefix = candidates[0];
  for (const c of candidates.slice(1)) {
    let i = 0;
    while (i < prefix.length && i < c.length && prefix[i].toLowerCase() === c[i].toLowerCase()) i += 1;
    prefix = prefix.slice(0, i);
  }
  if (prefix.length > value.length) return prefix;
  return null;
}

export function splitSymbolToken(raw: string): { symbol: string; exchange: string } | { error: string } {
  const trimmed = raw.trim();
  if (!trimmed) return { error: 'Missing symbol. Example: NSE:INFY' };
  let exchange = '';
  let symbol = trimmed;
  const colon = trimmed.lastIndexOf(':');
  if (colon > 0) {
    exchange = trimmed.slice(0, colon).trim().toUpperCase();
    symbol = trimmed.slice(colon + 1);
  }
  symbol = symbol.trim().toUpperCase();
  if (!/^[A-Z0-9][A-Z0-9&-]{0,19}$/.test(symbol)) {
    return { error: `Invalid symbol "${raw}". Use NSE:INFY or INFY.` };
  }
  if (exchange && exchange !== 'NSE' && exchange !== 'BSE') {
    return { error: `Unsupported exchange "${exchange}". Use NSE or BSE.` };
  }
  return { symbol, exchange };
}

export function formatKitePrice(value: number | null | undefined): string {
  if (value == null || !Number.isFinite(value)) return '-';
  return value.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function formatInr(value: number | null | undefined, digits = 2, signed = false): string {
  if (value == null || !Number.isFinite(value)) return '-';
  const formatted = Math.abs(value).toLocaleString('en-IN', {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });
  const sign = value < 0 ? '-' : signed && value > 0 ? '+' : '';
  return `${sign}Rs ${formatted}`;
}

function formatCr(value: number | null | undefined, digits = 2): string {
  if (value == null || !Number.isFinite(value) || value <= 0) return '-';
  return `Rs ${(value / 1e7).toLocaleString('en-IN', { maximumFractionDigits: digits })} Cr`;
}

function formatMetric(value: number | null | undefined, suffix = ''): string {
  if (value == null || !Number.isFinite(value)) return '-';
  return `${Number(value.toFixed(2))}${suffix}`;
}

function line(text: string, tone?: KiteTone, href?: string): KiteLine {
  return { spans: [{ text, tone }], ...(href ? { href } : {}) };
}

function spanLine(spans: KiteSpan[], href?: string): KiteLine {
  return { spans, ...(href ? { href } : {}) };
}

function kv(key: string, value: string, tone?: KiteTone): KiteLine {
  return {
    spans: [
      { text: key.padEnd(14), tone: 'muted' },
      { text: value, tone },
    ],
  };
}

/** Aligned plain-text row; tones colour individual cells. */
function row(cells: { text: string; tone?: KiteTone }[], widths: number[]): KiteLine {
  const spans: KiteSpan[] = [];
  cells.forEach((cell, index) => {
    const width = widths[index] ?? cell.text.length;
    const padded = index === 0 ? cell.text.padEnd(width) : cell.text.padStart(width);
    spans.push({ text: index === 0 ? padded : `  ${padded}`, tone: cell.tone });
  });
  return { spans };
}

function errorResult(message: string): KiteCliResult {
  return { ok: false, lines: [line(message, 'error')] };
}

function emit(flags: KiteFlags, lines: KiteLine[], data: unknown): KiteCliResult {
  if (flags.json) return { ok: true, lines, json: data };
  return { ok: true, lines };
}

function helpLines(): KiteLine[] {
  const lines: KiteLine[] = [];
  lines.push(line('kite <group> <command> [options]', 'heading'));
  lines.push(line('TradeAlgo web terminal for NSE market data, stock research and the paper book.', 'muted'));
  lines.push(line('It does not connect to a broker or place live orders.', 'muted'));
  lines.push(line(''));
  for (const group of KITE_COMMAND_GROUPS) {
    lines.push(line(group.group, 'heading'));
    for (const item of group.rows) {
      lines.push(kv(item.usage, item.description));
    }
    lines.push(line(''));
  }
  lines.push(line('Options', 'heading'));
  lines.push(kv('--json', 'Print structured JSON for scripts'));
  lines.push(kv('--csv', 'Print CSV rows (market history only)'));
  lines.push(kv('--limit <n>', 'Cap rows shown (1 to 100)'));
  lines.push(kv('--range <r>', `History range: ${KITE_RANGES.join(', ')}`));
  lines.push(kv('--confirm', 'Apply a watchlist change; without it the command only previews'));
  lines.push(line(''));
  lines.push(line('Keys', 'heading'));
  for (const shortcut of KITE_SHORTCUTS) lines.push(kv(shortcut.keys, shortcut.action));
  return lines;
}

function isKnownSymbol(symbol: string, state: KiteCliState): boolean {
  return Boolean(
    state.quotes[symbol] ||
      state.instruments.some((i) => i.symbol.toUpperCase() === symbol) ||
      state.universe.some((u) => u.symbol.toUpperCase() === symbol) ||
      state.fundamentals[symbol],
  );
}

function resolveInstrument(symbol: string, state: KiteCliState) {
  const instrument = state.instruments.find((i) => i.symbol.toUpperCase() === symbol);
  const universe = state.universe.find((u) => u.symbol.toUpperCase() === symbol);
  const analysis = state.fundamentals[symbol];
  const quote = state.quotes[symbol];
  const name = instrument?.name || universe?.name || analysis?.name || symbol;
  const exchange = (instrument?.exchange || universe?.exchange || 'NSE').toUpperCase() === 'BSE' ? 'BSE' : 'NSE';
  return { instrument, universe, analysis, quote, name, exchange };
}

// ---------------------------------------------------------------------------
// Command execution
// ---------------------------------------------------------------------------

export async function executeKiteCommand(
  input: string,
  ctx: KiteCliContext,
): Promise<KiteCliResult> {
  const parsed = parseKiteCommand(input);
  if (!parsed.ok) return errorResult(parsed.error);
  const { args, flags } = parsed.command;
  if (!args.length) return emit(flags, helpLines(), { commands: KITE_COMMAND_GROUPS, shortcuts: KITE_SHORTCUTS });
  if (flags.help) return emit(flags, helpLines(), { commands: KITE_COMMAND_GROUPS, shortcuts: KITE_SHORTCUTS });

  const top = args[0].toLowerCase();
  const rest = args.slice(1);

  if (top === 'help' || top === '?') {
    return emit(flags, helpLines(), { commands: KITE_COMMAND_GROUPS, shortcuts: KITE_SHORTCUTS });
  }
  if (top === 'clear') {
    return { ok: true, lines: [], clear: true };
  }
  if (top === 'version') {
    const data = { name: 'kite-cli', product: 'TradeAlgo web terminal', version: '1.0.0' };
    if (flags.json) return { ok: true, lines: [], json: data };
    return { ok: true, lines: [line('kite-cli 1.0.0 - TradeAlgo web terminal')] };
  }
  if (top === 'market' || top === 'ltp' || top === 'quote' || top === 'resolve') {
    if (top !== 'market') return runMarket([top, ...rest], flags, ctx);
    return runMarket(rest, flags, ctx);
  }
  if (top === 'stock' || top === 'research') return runStock(rest, flags, ctx);
  if (top === 'portfolio') return runPortfolio(rest, flags, ctx);
  if (top === 'orders') return runOrders(rest, flags, ctx);
  if (top === 'watchlist' || top === 'watch') return runWatchlist(rest, flags, ctx);
  if (top === 'whoami' || top === 'auth') return runWhoami(top === 'auth' ? rest : [], flags, ctx);
  if (top === 'overview') return runMarket(['overview', ...rest], flags, ctx);

  return errorResult(`Unknown command "${args[0]}". Run \`kite help\` to see supported commands.`);
}

async function runMarket(sub: string[], flags: KiteFlags, ctx: KiteCliContext): Promise<KiteCliResult> {
  const command = sub[0]?.toLowerCase() ?? '';
  const args = sub.slice(1);

  if (command === 'ltp' || !command) {
    if (command !== 'ltp') return errorResult('Missing market command. Try `kite market ltp NSE:INFY`.');
    return runLtp(args, flags, ctx);
  }
  if (command === 'quote' || command === 'price') return runQuote(args, flags, ctx);
  if (command === 'resolve' || command === 'token') return runResolve(args, flags, ctx);
  if (command === 'search' || command === 'find') return runSearch(args, flags, ctx);
  if (command === 'movers' || command === 'mover') return runMovers(args, flags, ctx);
  if (command === 'indices' || command === 'index') return runIndices(flags, ctx);
  if (command === 'overview' || command === 'summary') return runOverview(flags, ctx);
  if (command === 'history' || command === 'candles' || command === 'ohlc') {
    return runHistory(args, flags, ctx);
  }
  return errorResult(
    `Unknown market command "${sub[0]}". Use ltp, quote, resolve, search, movers, history, indices or overview.`,
  );
}

function ensureSymbolList(args: string[]): { symbols: { symbol: string; exchange: string }[] } | { error: string } {
  if (!args.length) return { error: 'Missing symbol. Example: kite market ltp NSE:INFY' };
  const symbols: { symbol: string; exchange: string }[] = [];
  for (const arg of args) {
    const split = splitSymbolToken(arg);
    if ('error' in split) return { error: split.error };
    if (!symbols.some((s) => s.symbol === split.symbol)) symbols.push(split);
  }
  return { symbols };
}

async function runLtp(args: string[], flags: KiteFlags, ctx: KiteCliContext): Promise<KiteCliResult> {
  const parsed = ensureSymbolList(args);
  if ('error' in parsed) return errorResult(parsed.error);
  const { symbols } = parsed;

  const initialState = ctx.state();
  const missing = symbols.filter((s) => !initialState.quotes[s.symbol]).map((s) => s.symbol);
  if (missing.length) {
    try {
      await ctx.refreshSymbols(missing);
    } catch {
      // Fall through to the missing-quote message below.
    }
  }
  const state = ctx.state();
  const rows: { symbol: string; exchange: string; ltp: number; change: number; changePct: number; prevClose: number; dayHigh: number; dayLow: number; volume: number; ts: number }[] = [];
  const lines: KiteLine[] = [];

  for (const item of symbols) {
    const quote = state.quotes[item.symbol];
    const info = resolveInstrument(item.symbol, state);
    const exchange = item.exchange || info.exchange;
    const display = `${exchange}:${item.symbol}`;
    if (!quote) {
      lines.push(line(`${display.padEnd(14)} no live quote. Try \`kite market resolve ${display}\`.`, 'warn'));
      continue;
    }
    rows.push({
      symbol: item.symbol,
      exchange,
      ltp: quote.price,
      change: quote.change,
      changePct: quote.changePct,
      prevClose: quote.prevClose,
      dayHigh: quote.dayHigh,
      dayLow: quote.dayLow,
      volume: quote.dayVolume,
      ts: quote.ts,
    });
    const tone: KiteTone = quote.changePct > 0 ? 'up' : quote.changePct < 0 ? 'down' : 'muted';
    lines.push(
      spanLine([
        { text: display.padEnd(14), tone: 'accent' },
        { text: formatKitePrice(quote.price).padStart(12) },
        { text: `  ${fmtPct(quote.changePct).padStart(9)}`, tone },
        { text: `  ${quote.change >= 0 ? '+' : ''}${formatKitePrice(quote.change)}`, tone },
        { text: `  ${fmtSessionStamp(quote.ts)}`, tone: 'muted' },
      ]),
    );
  }

  if (!rows.length) {
    if (lines.length === 1) return { ok: false, lines };
    return { ok: false, lines };
  }
  const data = rows.length === 1 ? rows[0] : rows;
  return emit(flags, lines, data);
}

async function runQuote(args: string[], flags: KiteFlags, ctx: KiteCliContext): Promise<KiteCliResult> {
  const parsed = ensureSymbolList(args);
  if ('error' in parsed) return errorResult(parsed.error);
  if (parsed.symbols.length > 1) {
    return errorResult('quote accepts one symbol. Use `kite market ltp` for several.');
  }
  const item = parsed.symbols[0];
  const stateBefore = ctx.state();
  if (!stateBefore.quotes[item.symbol]) {
    try {
      await ctx.refreshSymbols([item.symbol]);
    } catch {
      // handled below
    }
  }
  const state = ctx.state();
  const quote = state.quotes[item.symbol];
  const info = resolveInstrument(item.symbol, state);
  const exchange = item.exchange || info.exchange;
  const display = `${exchange}:${item.symbol}`;
  if (!quote) return errorResult(`No live quote for ${display}. Try \`kite market resolve ${display}\`.`);

  const tone: KiteTone = quote.changePct > 0 ? 'up' : quote.changePct < 0 ? 'down' : 'muted';
  const data = {
    symbol: item.symbol,
    exchange,
    name: info.name,
    ltp: quote.price,
    change: quote.change,
    changePct: quote.changePct,
    prevClose: quote.prevClose,
    dayOpen: quote.dayOpen,
    dayHigh: quote.dayHigh,
    dayLow: quote.dayLow,
    volume: quote.dayVolume,
    sector: info.instrument?.sector || info.analysis?.sector || '',
    isin: info.instrument?.isin || '',
    ts: quote.ts,
  };
  if (flags.json) return { ok: true, lines: [], json: data };

  const lines: KiteLine[] = [
    spanLine([
      { text: display.padEnd(14), tone: 'accent' },
      { text: info.name },
    ]),
    kv('Last', `${formatKitePrice(quote.price)}  ${fmtPct(quote.changePct)}  ${quote.change >= 0 ? '+' : ''}${formatKitePrice(quote.change)}`, tone),
    kv('Open', formatKitePrice(quote.dayOpen)),
    kv('High', formatKitePrice(quote.dayHigh)),
    kv('Low', formatKitePrice(quote.dayLow)),
    kv('Previous close', formatKitePrice(quote.prevClose)),
    kv('Volume', quote.dayVolume ? quote.dayVolume.toLocaleString('en-IN') : '-'),
    ...(data.sector ? [kv('Sector', data.sector)] : []),
    ...(data.isin ? [kv('ISIN', data.isin)] : []),
    kv('Updated', fmtSessionStamp(quote.ts)),
  ];
  return emit(flags, lines, data);
}

function runResolve(args: string[], flags: KiteFlags, ctx: KiteCliContext): Promise<KiteCliResult> | KiteCliResult {
  if (!args.length) return errorResult('Missing symbol. Example: kite market resolve NSE:INFY');
  const split = splitSymbolToken(args[0]);
  if ('error' in split) return errorResult(split.error);
  const state = ctx.state();
  const info = resolveInstrument(split.symbol, state);
  if (!isKnownSymbol(split.symbol, state)) {
    return errorResult(`No instrument found for ${split.exchange || 'NSE'}:${split.symbol}.`);
  }
  const exchange = split.exchange || info.exchange;
  const display = `${exchange}:${split.symbol}`;
  const marketCap = info.instrument?.marketCap || info.analysis?.marketCap || info.universe?.mktCap || null;
  const sector = info.instrument?.sector || info.analysis?.sector || '';
  const industry = info.analysis?.industry || '';
  const isin = info.instrument?.isin || info.universe?.isin || '';
  const instrumentId = info.instrument?.id && info.instrument.id > 0 ? info.instrument.id : null;
  const data = {
    symbol: split.symbol,
    exchange,
    name: info.name,
    sector,
    industry,
    isin,
    marketCap,
    instrumentId,
    watchlisted: state.watchlist.includes(split.symbol),
    identifier: 'TradeAlgo resolves instruments by ticker; no exchange token is stored',
  };
  if (flags.json) return { ok: true, lines: [], json: data };
  return emit(
    flags,
    [
      spanLine([{ text: display.padEnd(14), tone: 'accent' }, { text: info.name }]),
      kv('Symbol', split.symbol),
      kv('Exchange', exchange),
      kv('Name', info.name),
      kv('Sector', sector || '-'),
      ...(industry ? [kv('Industry', industry)] : []),
      kv('ISIN', isin || '-'),
      kv('Market cap', formatCr(marketCap)),
      kv('Instrument ID', instrumentId != null ? String(instrumentId) : 'not assigned'),
      kv('Watchlisted', state.watchlist.includes(split.symbol) ? 'yes' : 'no'),
      line('Identifier: ticker symbol (no exchange token in TradeAlgo).', 'muted'),
    ],
    data,
  );
}

interface SearchRow {
  symbol: string;
  name: string;
  exchange: string;
  sector: string;
  series?: string;
  mktCap?: number | null;
  market: 'IN' | 'GLOBAL';
}

function localSearchRows(state: KiteCliState): SearchRow[] {
  const map = new Map<string, SearchRow>();
  for (const u of state.universe) {
    map.set(u.symbol, {
      symbol: u.symbol,
      name: u.name,
      exchange: u.exchange,
      sector: '',
      series: u.series,
      mktCap: u.mktCap,
      market: 'IN',
    });
  }
  for (const i of state.instruments) {
    const existing = map.get(i.symbol);
    map.set(i.symbol, {
      symbol: i.symbol,
      name: i.name || existing?.name || i.symbol,
      exchange: i.exchange || existing?.exchange || 'NSE',
      sector: i.sector || existing?.sector || '',
      series: existing?.series,
      mktCap: i.marketCap || existing?.mktCap || null,
      market: 'IN',
    });
  }
  for (const sym of Object.keys(state.fundamentals)) {
    if (map.has(sym)) continue;
    const a = state.fundamentals[sym];
    map.set(sym, {
      symbol: sym,
      name: a.name || sym,
      exchange: 'NSE',
      sector: a.sector || '',
      mktCap: a.marketCap ?? null,
      market: 'IN',
    });
  }
  return [...map.values()];
}

async function runSearch(args: string[], flags: KiteFlags, ctx: KiteCliContext): Promise<KiteCliResult> {
  const query = args.join(' ').trim();
  if (!query) return errorResult('Missing search query. Example: kite market search infosys');
  if (query.length < 2) return errorResult('Type at least two characters to search.');
  const limit = flags.limit ?? 10;
  const state = ctx.state();
  const local = rankSearch(localSearchRows(state), query, limit);
  const rows: {
    symbol: string;
    name: string;
    exchange: string;
    sector: string;
    price: number | null;
    changePct: number | null;
    market: 'IN' | 'GLOBAL';
  }[] = [];
  const seen = new Set<string>();
  for (const hit of local) {
    const quote = state.quotes[hit.symbol];
    rows.push({
      symbol: hit.symbol,
      name: hit.name,
      exchange: hit.exchange,
      sector: hit.sector,
      price: quote?.price ?? null,
      changePct: quote?.changePct ?? null,
      market: 'IN',
    });
    seen.add(`IN:${hit.symbol}`);
  }
  if (rows.length < limit) {
    try {
      const remote = await ctx.searchRemote(query);
      for (const hit of remote) {
        const market = hit.market ?? 'IN';
        const key = `${market}:${hit.symbol}`;
        if (seen.has(key)) continue;
        seen.add(key);
        const quote = state.quotes[hit.symbol];
        rows.push({
          symbol: hit.symbol,
          name: hit.name,
          exchange: hit.exchange || (market === 'GLOBAL' ? 'GLOBAL' : 'NSE'),
          sector: hit.type || '',
          price: quote?.price ?? null,
          changePct: quote?.changePct ?? null,
          market,
        });
        if (rows.length >= limit) break;
      }
    } catch {
      // local results are still useful when the relay is unavailable
    }
  }
  if (!rows.length) return errorResult(`No matches for "${query}".`);
  if (flags.json) {
    return {
      ok: true,
      lines: [],
      json: rows.slice(0, limit).map((r) => ({
        ...r,
        path: r.market === 'GLOBAL' ? `/asset/${encodeURIComponent(r.symbol)}` : stockPath(r.symbol),
      })),
    };
  }
  const lines: KiteLine[] = [
    spanLine([{ text: `${rows.length} match${rows.length === 1 ? '' : 'es'}`, tone: 'muted' }, { text: ` for "${query}"` }]),
  ];
  const widths = [12, 10, 11, 9, 28];
  lines.push(row([
    { text: 'Symbol', tone: 'muted' },
    { text: 'Exchange', tone: 'muted' },
    { text: 'Last', tone: 'muted' },
    { text: 'Change', tone: 'muted' },
    { text: 'Name', tone: 'muted' },
  ], widths));
  for (const r of rows.slice(0, limit)) {
    const tone: KiteTone | undefined = r.changePct == null ? undefined : r.changePct > 0 ? 'up' : r.changePct < 0 ? 'down' : 'muted';
    const href = r.market === 'GLOBAL' ? `/asset/${encodeURIComponent(r.symbol)}` : stockPath(r.symbol);
    lines.push({
      ...row([
        { text: r.symbol, tone: 'accent' },
        { text: r.exchange },
        { text: r.price != null ? formatKitePrice(r.price) : '-' },
        { text: r.changePct != null ? fmtPct(r.changePct) : '-', tone },
        { text: r.name },
      ], widths),
      href,
    });
  }
  return emit(flags, lines, rows.slice(0, limit));
}

async function runMovers(args: string[], flags: KiteFlags, ctx: KiteCliContext): Promise<KiteCliResult> {
  const category = (args[0] || 'gainers').toLowerCase();
  if (!['gainers', 'losers', 'volume'].includes(category)) {
    return errorResult('Use `kite market movers gainers|losers|volume`.');
  }
  const state = ctx.state();
  const overview = state.overview;
  if (!overview) return errorResult('Market overview is not loaded yet. Wait for the feed or open Market Insights.');
  const source =
    category === 'losers' ? overview.losers : category === 'volume' ? overview.topVolume : overview.gainers;
  const limit = flags.limit ?? 10;
  const slices = (source ?? []).slice(0, limit);
  const data = {
    category,
    updatedAt: overview.updatedAt ?? null,
    rows: slices.map((s) => ({
      symbol: s.symbol,
      price: s.price,
      change: s.change,
      changePct: s.changePct,
      volume: s.dayVolume,
    })),
  };
  if (flags.json) return { ok: true, lines: [], json: data };
  if (!slices.length) return errorResult(`No ${category} rows in the current overview.`);
  const lines: KiteLine[] = [
    line(`Top ${category}${overview.updatedAt ? ` - ${fmtSessionStamp(overview.updatedAt)}` : ''}`, 'heading'),
  ];
  const widths = [12, 12, 10, 12];
  lines.push(row([
    { text: 'Symbol', tone: 'muted' },
    { text: 'Last', tone: 'muted' },
    { text: 'Change', tone: 'muted' },
    { text: 'Volume', tone: 'muted' },
  ], widths));
  for (const s of slices) {
    const tone: KiteTone = s.changePct > 0 ? 'up' : s.changePct < 0 ? 'down' : 'muted';
    lines.push({
      ...row([
        { text: s.symbol, tone: 'accent' },
        { text: formatKitePrice(s.price) },
        { text: fmtPct(s.changePct), tone },
        { text: s.dayVolume ? s.dayVolume.toLocaleString('en-IN') : '-' },
      ], widths),
      href: stockPath(s.symbol),
    });
  }
  return emit(flags, lines, data);
}

function runIndices(flags: KiteFlags, ctx: KiteCliContext): KiteCliResult {
  const overview = ctx.state().overview;
  if (!overview?.index) return errorResult('Market overview is not loaded yet. Wait for the feed.');
  const index = overview.index;
  const data = { ...index };
  if (flags.json) return { ok: true, lines: [], json: data };
  const tone: KiteTone = index.changePct > 0 ? 'up' : index.changePct < 0 ? 'down' : 'muted';
  return emit(
    flags,
    [
      spanLine([{ text: index.symbol.padEnd(14), tone: 'accent' }, { text: 'Index' }]),
      kv('Last', formatKitePrice(index.price)),
      kv('Change', fmtPct(index.changePct), tone),
      kv('Updated', fmtSessionStamp(index.timestamp)),
    ],
    data,
  );
}

function runOverview(flags: KiteFlags, ctx: KiteCliContext): KiteCliResult {
  const overview = ctx.state().overview;
  if (!overview) return errorResult('Market overview is not loaded yet. Wait for the feed or open Market Insights.');
  const index = overview.index;
  const market = overview.market;
  const data = {
    index,
    market,
    sectors: overview.sectorPerformance?.slice(0, 12) ?? [],
    updatedAt: overview.updatedAt ?? null,
  };
  if (flags.json) return { ok: true, lines: [], json: data };
  const tone: KiteTone = index.changePct > 0 ? 'up' : index.changePct < 0 ? 'down' : 'muted';
  const lines: KiteLine[] = [
    spanLine([
      { text: (index.symbol || 'NIFTY 50').padEnd(14), tone: 'accent' },
      { text: formatKitePrice(index.price).padStart(12) },
      { text: `  ${fmtPct(index.changePct)}`, tone },
      { text: `  ${fmtSessionStamp(index.timestamp)}`, tone: 'muted' },
    ]),
    kv('Advancers', String(market.advancers), 'up'),
    kv('Decliners', String(market.decliners), 'down'),
    kv('Unchanged', String(market.unchanged), 'muted'),
  ];
  const sectors = overview.sectorPerformance ?? [];
  if (sectors.length) {
    lines.push(line(''));
    lines.push(line('Sector performance', 'heading'));
    const top = sectors.slice(0, 5);
    const bottom = [...sectors].reverse().slice(0, 5);
    const seen = new Set<string>();
    for (const s of [...top, ...bottom]) {
      if (seen.has(s.sector)) continue;
      seen.add(s.sector);
      const sectorTone: KiteTone = s.changePct > 0 ? 'up' : s.changePct < 0 ? 'down' : 'muted';
      lines.push(
        spanLine([
          { text: s.sector.padEnd(24) },
          { text: fmtPct(s.changePct).padStart(9), tone: sectorTone },
          { text: `  (${s.count})`, tone: 'muted' },
        ]),
      );
    }
  }
  const leaders = (overview.gainers ?? []).slice(0, 3);
  const laggards = (overview.losers ?? []).slice(0, 3);
  if (leaders.length) {
    lines.push(line(''));
    lines.push(line('Top gainers', 'heading'));
    for (const s of leaders) {
      lines.push(spanLine([
        { text: s.symbol.padEnd(14), tone: 'accent' },
        { text: formatKitePrice(s.price).padStart(12) },
        { text: `  ${fmtPct(s.changePct)}`, tone: s.changePct >= 0 ? 'up' : 'down' },
      ]));
    }
  }
  if (laggards.length) {
    lines.push(line(''));
    lines.push(line('Top losers', 'heading'));
    for (const s of laggards) {
      lines.push(spanLine([
        { text: s.symbol.padEnd(14), tone: 'accent' },
        { text: formatKitePrice(s.price).padStart(12) },
        { text: `  ${fmtPct(s.changePct)}`, tone: s.changePct >= 0 ? 'up' : 'down' },
      ]));
    }
  }
  return emit(flags, lines, data);
}

function istDateLabel(epochSec: number, includeTime: boolean): string {
  const date = new Date(epochSec * 1000);
  if (!Number.isFinite(date.getTime())) return '-';
  const day = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date);
  if (!includeTime) return day;
  const time = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Kolkata',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(date);
  return `${day} ${time}`;
}

async function runHistory(args: string[], flags: KiteFlags, ctx: KiteCliContext): Promise<KiteCliResult> {
  if (!args.length) return errorResult('Missing symbol. Example: kite market history NSE:INFY --range 1mo');
  const split = splitSymbolToken(args[0]);
  if ('error' in split) return errorResult(split.error);
  let range = flags.range ?? '1mo';
  const positionalRange = args[1] ? normalizeRange(args[1]) : null;
  if (!flags.range && positionalRange) range = positionalRange;
  let chart: KiteChartResponse;
  try {
    chart = await ctx.fetchChart(split.symbol, range);
  } catch (error) {
    return errorResult(`Chart request failed: ${error instanceof Error ? error.message : 'unknown error'}`);
  }
  const rows = Array.isArray(chart.rows) ? chart.rows : [];
  if (!rows.length) return errorResult(`No candles returned for ${split.symbol} (${range}).`);
  const interval = chart.interval || '';
  const intraday = interval.includes('m') || interval.includes('h');
  const data = {
    symbol: split.symbol,
    exchange: split.exchange || 'NSE',
    range,
    actualRange: chart.actualRange ?? range,
    interval,
    source: chart.source ?? 'chart relay',
    currency: chart.currency ?? 'INR',
    rows,
  };
  if (flags.json) return { ok: true, lines: [], json: data };
  if (flags.csv) {
    const csv = [
      'date,open,high,low,close,volume',
      ...rows.map((r) => `${istDateLabel(r.t, intraday)},${r.o},${r.h},${r.l},${r.c},${r.v}`),
    ];
    return {
      ok: true,
      lines: csv.map((text) => line(text)),
      json: undefined,
    };
  }
  const limit = flags.limit ?? 10;
  const shown = rows.slice(-limit);
  const lines: KiteLine[] = [
    spanLine([
      { text: `${split.exchange || 'NSE'}:${split.symbol}`, tone: 'accent' },
      { text: `  ${range}  ${interval || 'daily'}  ${chart.source || 'relay'}  ${rows.length} rows`, tone: 'muted' },
    ]),
  ];
  const widths = [17, 11, 11, 11, 11, 13];
  lines.push(row([
    { text: 'Date', tone: 'muted' },
    { text: 'Open', tone: 'muted' },
    { text: 'High', tone: 'muted' },
    { text: 'Low', tone: 'muted' },
    { text: 'Close', tone: 'muted' },
    { text: 'Volume', tone: 'muted' },
  ], widths));
  for (const r of shown) {
    lines.push(row([
      { text: istDateLabel(r.t, intraday) },
      { text: formatKitePrice(r.o) },
      { text: formatKitePrice(r.h) },
      { text: formatKitePrice(r.l) },
      { text: formatKitePrice(r.c) },
      { text: r.v ? Math.round(r.v).toLocaleString('en-IN') : '-' },
    ], widths));
  }
  if (rows.length > shown.length) {
    lines.push(line(`Showing the last ${shown.length} of ${rows.length} rows. Add --limit 50, --csv or --json for the full series.`, 'muted'));
  }
  return emit(flags, lines, data);
}

async function runStock(args: string[], flags: KiteFlags, ctx: KiteCliContext): Promise<KiteCliResult> {
  if (!args.length) return errorResult('Missing symbol. Example: kite stock INFY');
  const split = splitSymbolToken(args[0]);
  if ('error' in split) return errorResult(split.error);
  const { symbol } = split;

  let state = ctx.state();
  if (!isKnownSymbol(symbol, state)) {
    try {
      await ctx.refreshSymbols([symbol]);
    } catch {
      // handled below
    }
    state = ctx.state();
  }
  if (!isKnownSymbol(symbol, state)) {
    return errorResult(`No instrument found for ${split.exchange || 'NSE'}:${symbol}.`);
  }

  let analysis = state.fundamentals[symbol];
  if (!analysis) {
    try {
      await ctx.ensureFundamentals([symbol]);
    } catch {
      // handled below
    }
    state = ctx.state();
    analysis = state.fundamentals[symbol];
  }
  const info = resolveInstrument(symbol, state);
  const exchange = split.exchange || info.exchange;
  const display = `${exchange}:${symbol}`;

  if (!analysis) {
    const data = {
      symbol,
      exchange,
      name: info.name,
      price: info.quote?.price ?? null,
      analysis: null,
    };
    if (flags.json) return { ok: true, lines: [], json: data };
    return emit(
      flags,
      [
        spanLine([{ text: display.padEnd(14), tone: 'accent' }, { text: info.name }]),
        line('No research model is published for this symbol yet.', 'warn'),
        ...(info.quote
          ? [kv('Last', `${formatKitePrice(info.quote.price)}  ${fmtPct(info.quote.changePct)}`, info.quote.changePct >= 0 ? 'up' : 'down')]
          : []),
        line('Open full analysis', 'accent', stockPath(symbol)),
      ],
      data,
    );
  }

  const verdict = analysis.verdict;
  const metrics = analysis.metrics;
  const screens = analysis.screens;
  const ratingTone: KiteTone =
    verdict.rating === 'Strong Buy' || verdict.rating === 'Buy'
      ? 'up'
      : verdict.rating === 'Strong Sell' || verdict.rating === 'Sell'
        ? 'down'
        : 'warn';
  const data = {
    symbol,
    exchange,
    name: analysis.name || info.name,
    sector: analysis.sector ?? '',
    industry: analysis.industry ?? '',
    price: info.quote?.price ?? analysis.price,
    marketCap: analysis.marketCap ?? info.instrument?.marketCap ?? null,
    verdict,
    metrics: {
      pe: metrics.pe,
      pb: metrics.pb,
      ps: metrics.ps,
      peg: metrics.peg,
      roe: metrics.roe,
      roce: metrics.roce,
      debtToEquity: metrics.debtToEquity,
      dividendYield: metrics.dividendYield,
      eps: metrics.eps,
      beta: metrics.beta,
    },
    screens,
    summary: verdict.summary,
    opinion: analysis.opinion,
  };
  if (flags.json) return { ok: true, lines: [], json: data };

  const price = info.quote?.price ?? analysis.price;
  const priceChange = info.quote ? `  ${fmtPct(info.quote.changePct)}` : '';
  const fairMid = verdict.fairValueMid;
  const fairLow = verdict.fairValueLow;
  const fairHigh = verdict.fairValueHigh;
  const fairText =
    fairMid != null
      ? `${formatInr(fairMid, 2)}${fairLow != null && fairHigh != null ? ` (range ${formatInr(fairLow, 0)} to ${formatInr(fairHigh, 0)})` : ''}`
      : '-';
  const mos = verdict.marginOfSafety;
  const lines: KiteLine[] = [
    spanLine([{ text: display.padEnd(14), tone: 'accent' }, { text: analysis.name || info.name }]),
    kv('Rating', `${verdict.rating} (${verdict.score}/100)`, ratingTone),
    kv('Fair value', fairText),
    kv('Margin of safety', mos != null ? `${mos >= 0 ? '+' : ''}${mos.toFixed(1)}%` : '-', mos == null ? undefined : mos >= 0 ? 'up' : 'down'),
    kv('Last', `${formatKitePrice(price)}${priceChange}`, info.quote ? (info.quote.changePct >= 0 ? 'up' : 'down') : undefined),
    kv('Market cap', formatCr(analysis.marketCap ?? info.instrument?.marketCap)),
    kv('Sector', [analysis.sector, analysis.industry].filter(Boolean).join(' / ') || '-'),
    kv('P/E', formatMetric(metrics.pe)),
    kv('P/B', formatMetric(metrics.pb)),
    kv('ROE', formatMetric(metrics.roe, '%')),
    kv('ROCE', formatMetric(metrics.roce, '%')),
    kv('Debt / equity', formatMetric(metrics.debtToEquity)),
    kv('Dividend yield', formatMetric(metrics.dividendYield, '%')),
    ...(screens
      ? [
          kv(
            'Model checks',
            `Business quality ${screens.buffett.score}  Growth ${screens.lynch.score}  Valuation ${screens.graham.score}`,
          ),
        ]
      : []),
    line(''),
    kv('Summary', verdict.summary || '-'),
    line(''),
    line('Open full analysis', 'accent', stockPath(symbol)),
  ];
  return emit(flags, lines, data);
}

async function runPortfolio(args: string[], flags: KiteFlags, ctx: KiteCliContext): Promise<KiteCliResult> {
  const sub = (args[0] || 'summary').toLowerCase();
  if (!['summary', 'holdings', 'positions'].includes(sub)) {
    return errorResult('Use `kite portfolio summary` or `kite portfolio holdings`.');
  }
  let paper: KitePaperData;
  try {
    paper = await ctx.loadPaper();
  } catch (error) {
    return errorResult(`Paper book data is unavailable: ${error instanceof Error ? error.message : 'request failed'}`);
  }
  const latest = paper.latest;
  if (!latest) return errorResult('Paper book data is unavailable right now. Open Paper Trades to retry.');
  const account = latest.account || 'Paper league';
  const asOf = latest.asOf || '-';

  if (sub === 'summary') {
    const data = {
      account,
      asOf,
      initialCapital: latest.initialCapital ?? null,
      cash: latest.cash ?? null,
      equity: latest.equity ?? null,
      invested: latest.invested ?? null,
      realizedPnl: latest.realizedPnl ?? null,
      unrealizedPnl: latest.unrealizedPnl ?? null,
      dayPnl: latest.dayPnl ?? null,
      totalReturnPct: latest.totalReturnPct ?? null,
      tradingDays: latest.tradingDays ?? null,
      openPositions: latest.openPositions?.length ?? 0,
    };
    if (flags.json) return { ok: true, lines: [], json: data };
    const pnlTone = (n: number | null | undefined): KiteTone => (n == null ? 'muted' : n >= 0 ? 'up' : 'down');
    const lines: KiteLine[] = [
      line(account, 'heading'),
      kv('As of', asOf),
      kv('Capital', formatInr(latest.initialCapital, 0)),
      kv('Equity', formatInr(latest.equity, 2)),
      kv('Cash', formatInr(latest.cash, 2)),
      kv('Invested', formatInr(latest.invested, 2)),
      kv('Realised P&L', formatInr(latest.realizedPnl, 2, true), pnlTone(latest.realizedPnl)),
      kv('Unrealised P&L', formatInr(latest.unrealizedPnl, 2, true), pnlTone(latest.unrealizedPnl)),
      kv('Day P&L', formatInr(latest.dayPnl, 2, true), pnlTone(latest.dayPnl)),
      kv(
        'Total return',
        latest.totalReturnPct != null ? `${latest.totalReturnPct >= 0 ? '+' : ''}${latest.totalReturnPct.toFixed(2)}%` : '-',
        pnlTone(latest.totalReturnPct),
      ),
      kv('Trading days', latest.tradingDays != null ? String(latest.tradingDays) : '-'),
      kv('Open positions', String(latest.openPositions?.length ?? 0)),
      line(''),
      line('Open Paper Trades', 'accent', '/paper'),
    ];
    return emit(flags, lines, data);
  }

  const positions = latest.openPositions ?? [];
  const data = { account, asOf, openPositions: positions };
  if (flags.json) return { ok: true, lines: [], json: data };
  const lines: KiteLine[] = [line(`${account} - holdings (${asOf})`, 'heading')];
  if (!positions.length) {
    lines.push(line('No open positions in the published paper book.', 'muted'));
  } else {
    const widths = [12, 10, 6, 11, 11, 13, 8, 5];
    lines.push(row([
      { text: 'Strategy', tone: 'muted' },
      { text: 'Symbol', tone: 'muted' },
      { text: 'Qty', tone: 'muted' },
      { text: 'Entry', tone: 'muted' },
      { text: 'Last', tone: 'muted' },
      { text: 'P&L', tone: 'muted' },
      { text: 'P&L %', tone: 'muted' },
      { text: 'Days', tone: 'muted' },
    ], widths));
    for (const pos of positions) {
      const tone: KiteTone = pos.unrealized >= 0 ? 'up' : 'down';
      lines.push({
        ...row([
          { text: pos.label || pos.strategy },
          { text: pos.symbol, tone: 'accent' },
          { text: String(pos.qty) },
          { text: formatKitePrice(pos.entryPrice) },
          { text: formatKitePrice(pos.lastPrice) },
          { text: formatInr(pos.unrealized, 2, true), tone },
          { text: `${pos.unrealizedPct >= 0 ? '+' : ''}${pos.unrealizedPct.toFixed(1)}%`, tone },
          { text: String(pos.heldDays) },
        ], widths),
        href: stockPath(pos.symbol),
      });
    }
  }
  lines.push(line(''));
  lines.push(line('Open Paper Trades', 'accent', '/paper'));
  return emit(flags, lines, data);
}

function strategyLabelMap(latest: KitePaperLatest | null): Map<string, string> {
  const map = new Map<string, string>();
  for (const s of latest?.strategies ?? []) map.set(s.id, s.label);
  return map;
}

async function runOrders(args: string[], flags: KiteFlags, ctx: KiteCliContext): Promise<KiteCliResult> {
  const sub = (args[0] || 'list').toLowerCase();
  if (!['list', 'today', 'fills'].includes(sub)) {
    return errorResult('Use `kite orders list` or `kite orders today`.');
  }
  let paper: KitePaperData;
  try {
    paper = await ctx.loadPaper();
  } catch (error) {
    return errorResult(`Paper book data is unavailable: ${error instanceof Error ? error.message : 'request failed'}`);
  }
  const latest = paper.latest;
  const labels = strategyLabelMap(latest);

  if (sub === 'today') {
    const today = paper.daily?.today ?? null;
    if (!today) return errorResult('Today’s paper ledger has not been published yet.');
    const data = today;
    if (flags.json) return { ok: true, lines: [], json: data };
    const lines: KiteLine[] = [
      line(`Paper ledger - ${today.date || 'today'}`, 'heading'),
      kv('Status', today.status || '-'),
      kv('Day P&L', formatInr(today.dayPnl, 2, true), today.dayPnl != null ? (today.dayPnl >= 0 ? 'up' : 'down') : undefined),
      kv('Equity', formatInr(today.equity, 2)),
    ];
    const trades = today.trades ?? [];
    lines.push(line(''));
    if (!trades.length) {
      lines.push(line('No fills in today’s paper ledger yet.', 'muted'));
    } else {
      const widths = [6, 13, 5, 10, 6, 11, 9];
      lines.push(row([
        { text: 'Time', tone: 'muted' },
        { text: 'Strategy', tone: 'muted' },
        { text: 'Side', tone: 'muted' },
        { text: 'Symbol', tone: 'muted' },
        { text: 'Qty', tone: 'muted' },
        { text: 'Price', tone: 'muted' },
        { text: 'P&L', tone: 'muted' },
      ], widths));
      for (const t of trades) {
        const sideTone: KiteTone = t.side === 'BUY' ? 'up' : 'down';
        const pnlTone: KiteTone = (t.pnl ?? 0) >= 0 ? 'up' : 'down';
        lines.push({
          ...row([
            { text: t.time || '-' },
            { text: labels.get(t.strategy) || t.strategy },
            { text: t.side, tone: sideTone },
            { text: t.symbol, tone: 'accent' },
            { text: String(t.qty) },
            { text: formatKitePrice(t.price) },
            { text: t.pnl != null ? formatInr(t.pnl, 0, true) : '-', tone: pnlTone },
          ], widths),
          href: stockPath(t.symbol),
        });
      }
    }
    lines.push(line(''));
    lines.push(line('Open Paper Trades', 'accent', '/paper'));
    return emit(flags, lines, data);
  }

  if (!latest) return errorResult('Paper book data is unavailable right now. Open Paper Trades to retry.');
  const limit = flags.limit ?? 10;
  const transactions = (latest.transactions ?? []).slice(0, limit);
  const account = latest.account || 'Paper league';
  const data = {
    account,
    asOf: latest.asOf || '-',
    orders: transactions.map((t) => ({ ...t, strategyLabel: labels.get(t.strategy) || t.strategy })),
  };
  if (flags.json) return { ok: true, lines: [], json: data };
  const lines: KiteLine[] = [line(`${account} - recent paper fills`, 'heading')];
  const widths = [10, 13, 5, 10, 6, 11, 12];
  lines.push(row([
    { text: 'Day', tone: 'muted' },
    { text: 'Strategy', tone: 'muted' },
    { text: 'Side', tone: 'muted' },
    { text: 'Symbol', tone: 'muted' },
    { text: 'Qty', tone: 'muted' },
    { text: 'Price', tone: 'muted' },
    { text: 'P&L', tone: 'muted' },
  ], widths));
  for (const t of transactions) {
    const sideTone: KiteTone = t.side === 'BUY' ? 'up' : 'down';
    const pnl = t.pnl ?? 0;
    const pnlTone: KiteTone = pnl > 0.005 ? 'up' : pnl < -0.005 ? 'down' : 'muted';
    lines.push({
      ...row([
        { text: t.day || '-' },
        { text: labels.get(t.strategy) || t.strategy },
        { text: t.side, tone: sideTone },
        { text: t.symbol, tone: 'accent' },
        { text: String(t.qty) },
        { text: formatKitePrice(t.price) },
        { text: t.side === 'SELL' ? formatInr(pnl, 2, true) : '-', tone: pnlTone },
      ], widths),
      href: stockPath(t.symbol),
    });
  }
  if (!transactions.length) lines.push(line('No paper transactions published yet.', 'muted'));
  lines.push(line(''));
  lines.push(line('Open Paper Trades', 'accent', '/paper'));
  return emit(flags, lines, data);
}

function runWatchlist(args: string[], flags: KiteFlags, ctx: KiteCliContext): Promise<KiteCliResult> | KiteCliResult {
  const sub = (args[0] || 'list').toLowerCase();
  const rest = args.slice(1);
  if (sub === 'list' || sub === 'show') return runWatchlistList(flags, ctx);
  if (sub === 'add' || sub === 'remove') {
    if (!rest.length) return errorResult(`Missing symbol. Example: kite watchlist ${sub} NSE:TCS --confirm`);
    const split = splitSymbolToken(rest[0]);
    if ('error' in split) return errorResult(split.error);
    const { symbol } = split;
    const state = ctx.state();
    const exchange = split.exchange || resolveInstrument(symbol, state).exchange;
    const display = `${exchange}:${symbol}`;
    const present = state.watchlist.includes(symbol);
    const action = sub === 'add' ? 'add' : 'remove';
    if (!flags.confirm) {
      const data = { action, symbol, exchange, status: 'preview', watchlisted: present };
      if (flags.json) return { ok: true, lines: [], json: data };
      const lines: KiteLine[] = [
        line(`Would ${action} ${display} ${action === 'add' ? 'to' : 'from'} your watchlist.`),
        line('Run the command again with --confirm to apply.', 'muted'),
      ];
      return emit(flags, lines, data);
    }
    if (action === 'add') {
      if (present) {
        const data = { action, symbol, exchange, status: 'present', watchlisted: true };
        return emit(flags, [line(`${display} is already in your watchlist.`, 'muted')], data);
      }
      try {
        void ctx.refreshSymbols([symbol]);
      } catch {
        // refresh is best-effort; the watch handle still records the symbol
      }
      const added = ctx.toggleWatch(symbol);
      const data = { action, symbol, exchange, status: added ? 'added' : 'present', watchlisted: true };
      return emit(flags, [line(`Added ${display} to your watchlist.`, 'success')], data);
    }
    if (!present) return errorResult(`${display} is not in your watchlist.`);
    ctx.toggleWatch(symbol);
    const data = { action, symbol, exchange, status: 'removed', watchlisted: false };
    return emit(flags, [line(`Removed ${display} from your watchlist.`, 'success')], data);
  }
  return errorResult('Use `kite watchlist list`, `kite watchlist add <SYMBOL> --confirm` or `kite watchlist remove <SYMBOL> --confirm`.');
}

async function runWatchlistList(flags: KiteFlags, ctx: KiteCliContext): Promise<KiteCliResult> {
  const stateBefore = ctx.state();
  const symbols = [...stateBefore.watchlist];
  const missing = symbols.filter((s) => !stateBefore.quotes[s]);
  if (missing.length) {
    try {
      await ctx.refreshSymbols(missing);
    } catch {
      // show rows without quotes if the relay is unavailable
    }
  }
  const state = ctx.state();
  const rows = symbols
    .map((symbol) => {
      const info = resolveInstrument(symbol, state);
      return {
        symbol,
        name: info.name,
        exchange: info.exchange,
        sector: info.instrument?.sector || info.analysis?.sector || '',
        price: info.quote?.price ?? null,
        changePct: info.quote?.changePct ?? null,
        volume: info.quote?.dayVolume ?? null,
      };
    })
    .sort((a, b) => a.symbol.localeCompare(b.symbol));
  if (flags.json) return { ok: true, lines: [], json: rows };
  if (!rows.length) {
    return emit(
      flags,
      [
        line('Your watchlist is empty.', 'muted'),
        line('Add a symbol with `kite watchlist add NSE:TCS --confirm`.', 'muted'),
      ],
      rows,
    );
  }
  const lines: KiteLine[] = [line(`${rows.length} saved symbol${rows.length === 1 ? '' : 's'}`, 'heading')];
  const widths = [12, 11, 9, 26];
  lines.push(row([
    { text: 'Symbol', tone: 'muted' },
    { text: 'Last', tone: 'muted' },
    { text: 'Change', tone: 'muted' },
    { text: 'Name', tone: 'muted' },
  ], widths));
  for (const r of rows) {
    const tone: KiteTone | undefined = r.changePct == null ? undefined : r.changePct > 0 ? 'up' : r.changePct < 0 ? 'down' : 'muted';
    lines.push({
      ...row([
        { text: r.symbol, tone: 'accent' },
        { text: r.price != null ? formatKitePrice(r.price) : '-' },
        { text: r.changePct != null ? fmtPct(r.changePct) : '-', tone },
        { text: r.name },
      ], widths),
      href: stockPath(r.symbol),
    });
  }
  return emit(flags, lines, rows);
}

function runWhoami(args: string[], flags: KiteFlags, ctx: KiteCliContext): Promise<KiteCliResult> | KiteCliResult {
  const sub = (args[0] || 'status').toLowerCase();
  if (!['status', 'whoami', 'me'].includes(sub)) {
    if (sub === 'login') {
      return emit(
        flags,
        [
          line('Sign in from the profile menu or the login page.', 'muted'),
          line('Open login', 'accent', '/login'),
        ],
        { signedIn: false, login: '/login' },
      );
    }
    return errorResult('Use `kite whoami` or `kite auth status`.');
  }
  const state = ctx.state();
  const user = state.user;
  const data = user
    ? {
        signedIn: true,
        id: user.id,
        displayName: user.displayName,
        email: user.email,
        authProvider: user.authProvider,
        localProfile: Boolean(state.localProfile),
      }
    : { signedIn: false };
  if (flags.json) return { ok: true, lines: [], json: data };
  if (!user) {
    return emit(
      flags,
      [
        line('Not signed in. You are using a guest profile on this device.', 'muted'),
        line('Log in from the profile menu to keep a named profile.', 'muted'),
      ],
      data,
    );
  }
  return emit(
    flags,
    [
      kv('Signed in as', user.displayName),
      kv('Email', user.email),
      kv('Mode', state.localProfile ? 'Device profile on this browser' : 'Synced profile'),
    ],
    data,
  );
}
