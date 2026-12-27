import { fmtCompact, fmtPct, fmtSessionStamp } from '../format';
import { rankSearch } from './searchRank';
import { stockPath } from './stockNav';
import { KITE_THEMES, kiteTheme } from './kiteThemes';
import {
  activeWatchlistSymbols,
  addKiteNote,
  addKiteSip,
  addToLocalWatchlist,
  cancelKiteAlert,
  cancelKiteGtt,
  cancelKiteOrder,
  createKiteAlert,
  createKiteGtt,
  modifyKiteOrder,
  placeKiteOrder,
  portfolioSnapshot,
  removeFromLocalWatchlist,
  removeKiteNote,
  removeKiteSip,
  setActiveWatchlist,
  settleKitePaper,
  type KiteOrderType,
  type KitePaperOrder,
  type KitePaperState,
  type KiteProduct,
  type KiteSide,
  type QuoteMap,
} from './kitePaper';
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

export type KiteWorkspaceId = 'overview' | 'trading' | 'portfolio' | 'optionchain' | 'orders' | 'bids';

export const KITE_WORKSPACES: {
  id: KiteWorkspaceId;
  num: number;
  label: string;
  title: string;
  hint: string;
}[] = [
  { id: 'overview', num: 1, label: 'Overview', title: 'Overview', hint: 'Index, movers, watchlist and chart' },
  { id: 'trading', num: 2, label: 'Trading', title: 'Trading', hint: 'Paper order ticket with review and confirmation' },
  { id: 'portfolio', num: 3, label: 'Portfolio', title: 'Portfolio', hint: 'Holdings, positions, margins, P&L and SIPs' },
  { id: 'optionchain', num: 4, label: 'Option Chain', title: 'Option Chain', hint: 'Live NSE option chain with open interest and IV' },
  { id: 'orders', num: 5, label: 'Orders', title: 'Orders', hint: 'Paper order book, fills, GTT orders, alerts and notes' },
  { id: 'bids', num: 6, label: 'Bids', title: 'Bids', hint: 'Open IPOs, corporate actions and government securities' },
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
  /** Makes the whole line a link. */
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
  options: Record<string, string | boolean>;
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

export interface KiteOptionLeg {
  identifier: string | null;
  ltp: number | null;
  change: number | null;
  changePct: number | null;
  oi: number | null;
  oiChange: number | null;
  oiChangePct: number | null;
  volume: number | null;
  iv: number | null;
  bid: number | null;
  ask: number | null;
  bidQty: number | null;
  askQty: number | null;
  totalBuyQty: number | null;
  totalSellQty: number | null;
}

export interface KiteOptionRow {
  strike: number;
  ce: KiteOptionLeg | null;
  pe: KiteOptionLeg | null;
}

export interface KiteOptionsResponse {
  symbol: string;
  type?: string;
  expiry: string;
  expiries: string[];
  underlyingValue: number | null;
  pcr: number | null;
  totalCeOi?: number;
  totalPeOi?: number;
  fetchedAt?: string;
  source?: string;
  rows: KiteOptionRow[];
}

export interface KiteIpoRow {
  symbol: string;
  name: string;
  startDate: string;
  endDate: string;
  price: string;
  issueSize: string | null;
  issueType?: string;
  segment?: string;
  series?: string;
  status?: string;
}

export interface KiteActionRow {
  symbol: string;
  company: string;
  series: string;
  purpose: string;
  faceValue: string | null;
  exDate: string;
  recordDate: string;
}

export interface KiteBidsResponse {
  fetchedAt?: string;
  source?: string;
  ipos: KiteIpoRow[];
  corporateActions: KiteActionRow[];
  gsec: KiteActionRow[];
  auctions: unknown[];
  errors?: string[];
  links?: { label: string; url: string }[];
}

export interface KiteMfHit {
  schemeCode: number;
  schemeName: string;
}

export interface KiteMfSearchResponse {
  query?: string;
  hits: KiteMfHit[];
  source?: string;
}

export interface KiteMfNavResponse {
  schemeCode: number;
  schemeName: string;
  fundHouse?: string;
  category?: string;
  type?: string;
  nav: number | null;
  navDate?: string;
  changePct?: number | null;
  source?: string;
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
  localProfile?: boolean;
}

export interface KiteCliContext {
  /** Fresh store snapshot; commands call this again after async refresh. */
  state: () => KiteCliState;
  refreshSymbols: (symbols: string[]) => Promise<void>;
  ensureFundamentals: (symbols: string[]) => Promise<void>;
  searchRemote: (query: string) => Promise<KiteRemoteHit[]>;
  fetchChart: (symbol: string, range: string) => Promise<KiteChartResponse>;
  toggleWatch: (symbol: string) => boolean;
  paper: () => KitePaperState;
  setPaper: (state: KitePaperState) => void;
  fetchOptions: (symbol: string, expiry?: string) => Promise<KiteOptionsResponse>;
  fetchBids: () => Promise<KiteBidsResponse>;
  fetchMf: (query: { search?: string; code?: string }) => Promise<KiteMfSearchResponse | KiteMfNavResponse>;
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

const VALUE_OPTIONS = new Set([
  'type',
  'price',
  'trigger',
  'product',
  'expiry',
  'side',
  'qty',
  'amount',
  'day',
  'name',
  'note',
  'id',
  'scheme',
  'theme',
]);
const BOOLEAN_OPTIONS = new Set(['ato', 'all']);

// ---------------------------------------------------------------------------
// Command reference
// ---------------------------------------------------------------------------

export const KITE_COMMAND_GROUPS: { group: string; rows: { usage: string; description: string }[] }[] = [
  {
    group: 'Market',
    rows: [
      { usage: 'kite market ltp <SYMBOL>...', description: 'Latest price and day change for one or more symbols' },
      { usage: 'kite market quote <SYMBOL>', description: 'Open, high, low, previous close and volume' },
      { usage: 'kite market depth <SYMBOL>', description: 'Market range and depth availability' },
      { usage: 'kite market resolve <SYMBOL>', description: 'Resolve NSE:INFY into its TradeAlgo instrument record' },
      { usage: 'kite market search <query>', description: 'Search the covered universe and the live symbol relay' },
      { usage: 'kite market movers [gainers|losers|volume]', description: 'Top movers from the current market overview' },
      { usage: 'kite market history <SYMBOL> [--range 1mo]', description: 'OHLCV history from the chart relay (--json or --csv)' },
      { usage: 'kite market indices', description: 'The headline index and its change' },
      { usage: 'kite market overview', description: 'Index, breadth, movers and sector leaders' },
    ],
  },
  {
    group: 'Option chain',
    rows: [
      { usage: 'kite option chain <SYMBOL> [--expiry YYYY-MM-DD]', description: 'Live NSE option chain with OI, LTP and IV' },
      { usage: 'kite option expiries <SYMBOL>', description: 'List available option expiries' },
    ],
  },
  {
    group: 'Trading (paper)',
    rows: [
      { usage: 'kite order place <BUY|SELL> <SYMBOL> <QTY> [--type MARKET|LIMIT] [--price P] [--product CNC|MIS] [--confirm]', description: 'Preview and place a simulated order' },
      { usage: 'kite order modify <ID> [--qty N] [--price P] [--type MARKET|LIMIT] [--confirm]', description: 'Modify an open paper limit order' },
      { usage: 'kite order cancel <ID> [--confirm]', description: 'Cancel an open paper order' },
      { usage: 'kite orders list', description: 'Show the paper order book' },
      { usage: 'kite trades list', description: 'Show paper fills' },
      { usage: 'kite gtt create <BUY|SELL> <SYMBOL> <QTY> --trigger P [--price P] [--confirm]', description: 'Create a good-till-triggered paper order' },
      { usage: 'kite gtt list | cancel <ID> --confirm', description: 'List or cancel GTT orders' },
      { usage: 'kite alert create <SYMBOL> above|below <PRICE> [--note TEXT] [--ato --side BUY|SELL --qty N] [--confirm]', description: 'Create a price alert or alert-triggered paper order' },
      { usage: 'kite alert list | cancel <ID> --confirm', description: 'List or cancel price alerts' },
    ],
  },
  {
    group: 'Portfolio, funds & SIP',
    rows: [
      { usage: 'kite portfolio summary', description: 'Paper account equity, cash, margins and P&L' },
      { usage: 'kite portfolio holdings', description: 'Delivery holdings with live values' },
      { usage: 'kite portfolio positions', description: 'Intraday MIS positions' },
      { usage: 'kite portfolio margins', description: 'Available paper margin and open order exposure' },
      { usage: 'kite mf search <query>', description: 'Search open-ended mutual fund schemes' },
      { usage: 'kite mf nav <schemeCode>', description: 'Latest NAV for a scheme' },
      { usage: 'kite sip add <schemeCode> <amount> [--day N] [--confirm]', description: 'Add a local SIP plan' },
      { usage: 'kite sip list', description: 'Show SIP plans with the latest NAV' },
      { usage: 'kite sip remove <ID> --confirm', description: 'Remove a SIP plan' },
    ],
  },
  {
    group: 'Bids & corporate actions',
    rows: [
      { usage: 'kite bids ipos', description: 'Open IPOs from NSE' },
      { usage: 'kite bids actions', description: 'Upcoming corporate actions from NSE' },
      { usage: 'kite bids gsec', description: 'Government securities from corporate actions' },
      { usage: 'kite bids auctions', description: 'Auction links and venue information' },
    ],
  },
  {
    group: 'Research, watchlist & preferences',
    rows: [
      { usage: 'kite stock <SYMBOL>', description: 'TradeAlgo stock insight: rating, fair value, ratios and model checks' },
      { usage: 'kite watchlist list', description: 'Symbols in the active watchlist' },
      { usage: 'kite watchlist lists', description: 'All watchlists on this device' },
      { usage: 'kite watchlist create <name>', description: 'Create a new named watchlist' },
      { usage: 'kite watchlist use <name>', description: 'Switch the active watchlist' },
      { usage: 'kite watchlist add <SYMBOL> --confirm', description: 'Add a symbol to the active watchlist' },
      { usage: 'kite watchlist remove <SYMBOL> --confirm', description: 'Remove a symbol from the active watchlist' },
      { usage: 'kite note add <text> | list | remove <ID> | clear', description: 'Keep local trading notes' },
      { usage: 'kite theme list | <name>', description: 'Switch between 22 terminal themes' },
      { usage: 'kite whoami', description: 'Show the signed-in profile or guest session' },
      { usage: 'kite clear', description: 'Clear the command output' },
      { usage: 'kite version', description: 'Version line' },
    ],
  },
];

export const KITE_SHORTCUTS: { keys: string; action: string }[] = [
  { keys: '1 - 6', action: 'Switch workspace' },
  { keys: '0', action: 'Open command output' },
  { keys: '?', action: 'Show shortcuts and commands' },
  { keys: 'Enter', action: 'Run the command' },
  { keys: 'Up / Down', action: 'Walk command history' },
  { keys: 'Tab', action: 'Complete the command' },
  { keys: 'Ctrl+K', action: 'Focus the command prompt' },
  { keys: 'Ctrl+L', action: 'Clear the output' },
  { keys: 'Esc', action: 'Close shortcuts' },
];

const COMPLETION_TEMPLATES: string[] = [
  'kite market ltp ',
  'kite market quote ',
  'kite market depth ',
  'kite market resolve ',
  'kite market search ',
  'kite market movers ',
  'kite market history ',
  'kite market indices',
  'kite market overview',
  'kite option chain ',
  'kite option expiries ',
  'kite order place ',
  'kite order modify ',
  'kite order cancel ',
  'kite orders list',
  'kite trades list',
  'kite gtt create ',
  'kite gtt list',
  'kite gtt cancel ',
  'kite alert create ',
  'kite alert list',
  'kite alert cancel ',
  'kite portfolio summary',
  'kite portfolio holdings',
  'kite portfolio positions',
  'kite portfolio margins',
  'kite mf search ',
  'kite mf nav ',
  'kite sip add ',
  'kite sip list',
  'kite sip remove ',
  'kite bids ipos',
  'kite bids actions',
  'kite bids gsec',
  'kite bids auctions',
  'kite stock ',
  'kite watchlist list',
  'kite watchlist lists',
  'kite watchlist create ',
  'kite watchlist use ',
  'kite watchlist add ',
  'kite watchlist remove ',
  'kite note add ',
  'kite note list',
  'kite note clear',
  'kite theme list',
  'kite theme ',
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

function defaultFlags(): KiteFlags {
  return { json: false, csv: false, confirm: false, help: false, options: {} };
}

export function parseKiteCommand(input: string): KiteParseResult {
  const raw = input.trim();
  const tokens = tokenizeKiteInput(raw);
  if (!tokens.length) return { ok: true, command: { raw, args: [], flags: defaultFlags() } };

  const args: string[] = [];
  const flags = defaultFlags();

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
      if (!range) return { ok: false, error: `--range must be one of: ${KITE_RANGES.join(', ')}.` };
      flags.range = range;
    } else if (lower.startsWith('--')) {
      const eq = token.indexOf('=');
      const key = (eq > 0 ? token.slice(2, eq) : token.slice(2)).toLowerCase();
      if (BOOLEAN_OPTIONS.has(key)) {
        flags.options[key] = true;
        continue;
      }
      if (VALUE_OPTIONS.has(key)) {
        const value = eq > 0 ? token.slice(eq + 1) : tokens[++i];
        if (value == null || value === '' || (eq < 0 && value.startsWith('--'))) {
          return { ok: false, error: `--${key} needs a value.` };
        }
        flags.options[key] = value;
        continue;
      }
      return { ok: false, error: `Unknown option ${token}. Run \`kite help\` for supported flags.` };
    } else {
      args.push(token);
    }
  }

  if (args[0]?.toLowerCase() === 'kite' || args[0]?.toLowerCase() === 'kite-cli') args.shift();
  if (flags.json && flags.csv) return { ok: false, error: 'Use either --json or --csv, not both.' };
  return { ok: true, command: { raw, args, flags } };
}

export function completeKiteCommand(input: string): string | null {
  const value = input.replace(/\s+$/, '');
  if (!value) return null;
  const lower = value.toLowerCase();
  const candidates = COMPLETION_TEMPLATES.filter((tpl) => tpl.toLowerCase().startsWith(lower));
  if (!candidates.length) return null;
  if (candidates.length === 1) {
    const only = candidates[0];
    return only.length > value.length ? only : null;
  }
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
  return { spans: [{ text: key.padEnd(16), tone: 'muted' }, { text: value, tone }] };
}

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

function opt(flags: KiteFlags, key: string): string | undefined {
  const value = flags.options[key];
  return typeof value === 'string' ? value : undefined;
}

function boolOpt(flags: KiteFlags, key: string): boolean {
  return flags.options[key] === true;
}

function numOpt(flags: KiteFlags, key: string): number | null {
  const raw = opt(flags, key);
  if (raw == null) return null;
  const parsed = Number(raw);
  return Number.isFinite(parsed) ? parsed : null;
}

function helpLines(): KiteLine[] {
  const lines: KiteLine[] = [];
  lines.push(line('kite <group> <command> [options]', 'heading'));
  lines.push(line('Browser terminal for NSE quotes, options, paper trading, portfolio, orders, bids and research.', 'muted'));
  lines.push(line('Orders, GTTs, alerts, holdings and SIPs here are simulated on this device; no broker connection.', 'muted'));
  lines.push(line(''));
  for (const group of KITE_COMMAND_GROUPS) {
    lines.push(line(group.group, 'heading'));
    for (const item of group.rows) lines.push(kv(item.usage, item.description));
    lines.push(line(''));
  }
  lines.push(line('Options', 'heading'));
  lines.push(kv('--json', 'Print structured JSON for scripts'));
  lines.push(kv('--csv', 'Print CSV rows (market history only)'));
  lines.push(kv('--limit <n>', 'Cap rows shown (1 to 100)'));
  lines.push(kv('--range <r>', `History range: ${KITE_RANGES.join(', ')}`));
  lines.push(kv('--confirm', 'Apply a change; without it the command previews first'));
  lines.push(kv('--expiry <date>', 'Option expiry date, YYYY-MM-DD'));
  lines.push(kv('--type/--price', 'Order type MARKET|LIMIT and limit price'));
  lines.push(kv('--product', 'CNC (delivery) or MIS (intraday)'));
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

function exchangeDisplay(symbol: string, exchange: string): string {
  return `${exchange}:${symbol}`;
}

function currentPaper(ctx: KiteCliContext): KitePaperState {
  const paper = ctx.paper();
  const settled = settleKitePaper(paper, ctx.state().quotes as QuoteMap);
  if (settled.changed) ctx.setPaper(settled.state);
  return settled.state;
}

function orderStatusTone(status: KitePaperOrder['status']): KiteTone {
  if (status === 'COMPLETE') return 'up';
  if (status === 'OPEN') return 'warn';
  if (status === 'REJECTED') return 'error';
  return 'muted';
}

function printOrderLine(order: KitePaperOrder): KiteLine {
  const detail =
    order.orderType === 'LIMIT' && order.limitPrice != null
      ? `LIMIT @ ${formatKitePrice(order.limitPrice)}`
      : 'MARKET';
  const filled = order.avgPrice != null ? ` @ ${formatKitePrice(order.avgPrice)}` : '';
  return line(
    `${order.id.padEnd(5)} ${order.symbol.padEnd(12)} ${order.side.padEnd(4)} ${String(order.qty).padStart(5)}  ${detail.padEnd(19)} ${order.product.padEnd(4)} ${order.status.padEnd(9)}${filled}`,
    orderStatusTone(order.status),
  );
}

// ---------------------------------------------------------------------------
// Command execution
// ---------------------------------------------------------------------------

export async function executeKiteCommand(input: string, ctx: KiteCliContext): Promise<KiteCliResult> {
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
  if (top === 'clear') return { ok: true, lines: [], clear: true };
  if (top === 'version') {
    const data = { name: 'kite-cli', product: 'TradeAlgo paper terminal', version: '2.0.0' };
    return emit(flags, [line('kite-cli 2.0.0 - TradeAlgo paper terminal')], data);
  }
  if (top === 'market' || top === 'ltp' || top === 'quote' || top === 'resolve') {
    if (top === 'market') return runMarket(rest, flags, ctx);
    return runMarket([top, ...rest], flags, ctx);
  }
  if (top === 'overview') return runMarket(['overview', ...rest], flags, ctx);
  if (top === 'option' || top === 'options') return runOption(rest, flags, ctx);
  if (top === 'stock' || top === 'research') return runStock(rest, flags, ctx);
  if (top === 'order') return runOrder(rest, flags, ctx);
  if (top === 'orders') return runOrdersList(rest, flags, ctx);
  if (top === 'trade' || top === 'trades') return runTradesList(flags, ctx);
  if (top === 'gtt') return runGtt(rest, flags, ctx);
  if (top === 'alert' || top === 'alerts') return runAlert(rest, flags, ctx);
  if (top === 'portfolio') return runPortfolio(rest, flags, ctx);
  if (top === 'sip') return runSip(rest, flags, ctx);
  if (top === 'mf' || top === 'fund' || top === 'funds') return runMf(rest, flags, ctx);
  if (top === 'bids' || top === 'bid' || top === 'ipo' || top === 'ipos') return runBids(rest, flags, ctx);
  if (top === 'watchlist' || top === 'watch') return runWatchlist(rest, flags, ctx);
  if (top === 'note' || top === 'notes') return runNote(rest, flags, ctx);
  if (top === 'theme' || top === 'themes') return runTheme(rest, flags, ctx);
  if (top === 'whoami' || top === 'auth') return runWhoami(top === 'auth' ? rest : [], flags, ctx);

  return errorResult(`Unknown command "${args[0]}". Run \`kite help\` to see supported commands.`);
}

async function runMarket(sub: string[], flags: KiteFlags, ctx: KiteCliContext): Promise<KiteCliResult> {
  const command = sub[0]?.toLowerCase() ?? '';
  const args = sub.slice(1);

  if (!command) return errorResult('Missing market command. Try `kite market ltp NSE:INFY`.');
  if (command === 'ltp') return runLtp(args, flags, ctx);
  if (command === 'quote' || command === 'price') return runQuote(args, flags, ctx);
  if (command === 'depth') return runDepth(args, flags, ctx);
  if (command === 'resolve' || command === 'token') return runResolve(args, flags, ctx);
  if (command === 'search' || command === 'find') return runSearch(args, flags, ctx);
  if (command === 'movers' || command === 'mover') return runMovers(args, flags, ctx);
  if (command === 'indices' || command === 'index') return runIndices(flags, ctx);
  if (command === 'overview' || command === 'summary') return runOverview(flags, ctx);
  if (command === 'history' || command === 'candles' || command === 'ohlc') {
    return runHistory(args, flags, ctx);
  }
  return errorResult(
    `Unknown market command "${sub[0]}". Use ltp, quote, depth, resolve, search, movers, history, indices or overview.`,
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
      // handled below
    }
  }
  const state = ctx.state();
  const rows: {
    symbol: string;
    exchange: string;
    ltp: number;
    change: number;
    changePct: number;
    prevClose: number;
    dayHigh: number;
    dayLow: number;
    volume: number;
    ts: number;
  }[] = [];
  const lines: KiteLine[] = [];

  for (const item of symbols) {
    const quote = state.quotes[item.symbol];
    const info = resolveInstrument(item.symbol, state);
    const exchange = item.exchange || info.exchange;
    const display = exchangeDisplay(item.symbol, exchange);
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
  if (!rows.length) return { ok: false, lines };
  return emit(flags, lines, rows.length === 1 ? rows[0] : rows);
}

async function runQuote(args: string[], flags: KiteFlags, ctx: KiteCliContext): Promise<KiteCliResult> {
  const parsed = ensureSymbolList(args);
  if ('error' in parsed) return errorResult(parsed.error);
  if (parsed.symbols.length > 1) return errorResult('quote accepts one symbol. Use `kite market ltp` for several.');
  const item = parsed.symbols[0];
  if (!ctx.state().quotes[item.symbol]) {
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
  const display = exchangeDisplay(item.symbol, exchange);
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

  return emit(
    flags,
    [
      spanLine([{ text: display.padEnd(14), tone: 'accent' }, { text: info.name }]),
      kv('Last', `${formatKitePrice(quote.price)}  ${fmtPct(quote.changePct)}  ${quote.change >= 0 ? '+' : ''}${formatKitePrice(quote.change)}`, tone),
      kv('Open', formatKitePrice(quote.dayOpen)),
      kv('High', formatKitePrice(quote.dayHigh)),
      kv('Low', formatKitePrice(quote.dayLow)),
      kv('Previous close', formatKitePrice(quote.prevClose)),
      kv('Volume', quote.dayVolume ? quote.dayVolume.toLocaleString('en-IN') : '-'),
      ...(data.sector ? [kv('Sector', data.sector)] : []),
      ...(data.isin ? [kv('ISIN', data.isin)] : []),
      kv('Updated', fmtSessionStamp(quote.ts)),
    ],
    data,
  );
}

async function runDepth(args: string[], flags: KiteFlags, ctx: KiteCliContext): Promise<KiteCliResult> {
  const parsed = ensureSymbolList(args);
  if ('error' in parsed) return errorResult(parsed.error);
  const item = parsed.symbols[0];
  if (!ctx.state().quotes[item.symbol]) {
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
  const display = exchangeDisplay(item.symbol, exchange);
  if (!quote) return errorResult(`No live quote for ${display}.`);
  const data = {
    symbol: item.symbol,
    exchange,
    available: false,
    reason: 'NSE five-level depth is not exposed by the public relay; live quote range shown instead.',
    ltp: quote.price,
    dayLow: quote.dayLow,
    dayHigh: quote.dayHigh,
    prevClose: quote.prevClose,
    volume: quote.dayVolume,
  };
  if (flags.json) return { ok: true, lines: [], json: data };
  return emit(
    flags,
    [
      spanLine([{ text: display.padEnd(14), tone: 'accent' }, { text: info.name }]),
      line('NSE five-level order-book depth is not available from the public data relay.', 'warn'),
      line('Live quote range and volume:', 'muted'),
      kv('Last', formatKitePrice(quote.price)),
      kv('Day range', `${formatKitePrice(quote.dayLow)} to ${formatKitePrice(quote.dayHigh)}`),
      kv('Previous close', formatKitePrice(quote.prevClose)),
      kv('Volume', quote.dayVolume ? quote.dayVolume.toLocaleString('en-IN') : '-'),
    ],
    data,
  );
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
  const display = exchangeDisplay(split.symbol, exchange);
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
    map.set(u.symbol, { symbol: u.symbol, name: u.name, exchange: u.exchange, sector: '', series: u.series, mktCap: u.mktCap, market: 'IN' });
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
    map.set(sym, { symbol: sym, name: a.name || sym, exchange: 'NSE', sector: a.sector || '', mktCap: a.marketCap ?? null, market: 'IN' });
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
    rows.push({ symbol: hit.symbol, name: hit.name, exchange: hit.exchange, sector: hit.sector, price: quote?.price ?? null, changePct: quote?.changePct ?? null, market: 'IN' });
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
        rows.push({ symbol: hit.symbol, name: hit.name, exchange: hit.exchange || (market === 'GLOBAL' ? 'GLOBAL' : 'NSE'), sector: hit.type || '', price: quote?.price ?? null, changePct: quote?.changePct ?? null, market });
        if (rows.length >= limit) break;
      }
    } catch {
      // local results stand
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
  const lines: KiteLine[] = [spanLine([{ text: `${rows.length} match${rows.length === 1 ? '' : 'es'}`, tone: 'muted' }, { text: ` for "${query}"` }])];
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
  const source = category === 'losers' ? overview.losers : category === 'volume' ? overview.topVolume : overview.gainers;
  const limit = flags.limit ?? 10;
  const slices = (source ?? []).slice(0, limit);
  const data = {
    category,
    updatedAt: overview.updatedAt ?? null,
    rows: slices.map((s) => ({ symbol: s.symbol, price: s.price, change: s.change, changePct: s.changePct, volume: s.dayVolume })),
  };
  if (flags.json) return { ok: true, lines: [], json: data };
  if (!slices.length) return errorResult(`No ${category} rows in the current overview.`);
  const lines: KiteLine[] = [line(`Top ${category}${overview.updatedAt ? ` - ${fmtSessionStamp(overview.updatedAt)}` : ''}`, 'heading')];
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
  const data = { index, market, sectors: overview.sectorPerformance?.slice(0, 12) ?? [], updatedAt: overview.updatedAt ?? null };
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
    const seen = new Set<string>();
    for (const s of [...sectors.slice(0, 5), ...sectors.slice(-5).reverse()]) {
      if (seen.has(s.sector)) continue;
      seen.add(s.sector);
      const sectorTone: KiteTone = s.changePct > 0 ? 'up' : s.changePct < 0 ? 'down' : 'muted';
      lines.push(spanLine([
        { text: s.sector.padEnd(24) },
        { text: fmtPct(s.changePct).padStart(9), tone: sectorTone },
        { text: `  (${s.count})`, tone: 'muted' },
      ]));
    }
  }
  for (const [title, rows] of [['Top gainers', (overview.gainers ?? []).slice(0, 3)], ['Top losers', (overview.losers ?? []).slice(0, 3)]] as const) {
    if (!rows.length) continue;
    lines.push(line(''));
    lines.push(line(title, 'heading'));
    for (const s of rows) {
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
  const day = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit' }).format(date);
  if (!includeTime) return day;
  const time = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Kolkata', hour: '2-digit', minute: '2-digit', hour12: false }).format(date);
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
    const csv = ['date,open,high,low,close,volume', ...rows.map((r) => `${istDateLabel(r.t, intraday)},${r.o},${r.h},${r.l},${r.c},${r.v}`)];
    return { ok: true, lines: csv.map((text) => line(text)) };
  }
  const limit = flags.limit ?? 10;
  const shown = rows.slice(-limit);
  const lines: KiteLine[] = [
    spanLine([
      { text: exchangeDisplay(split.symbol, split.exchange || 'NSE'), tone: 'accent' },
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

async function runOption(sub: string[], flags: KiteFlags, ctx: KiteCliContext): Promise<KiteCliResult> {
  const cmd = (sub[0] ?? '').toLowerCase();
  if (!cmd || (cmd !== 'chain' && cmd !== 'expiries')) {
    return errorResult('Use `kite option chain <SYMBOL> [--expiry YYYY-MM-DD]` or `kite option expiries <SYMBOL>`.');
  }
  const rawSymbol = sub[1];
  if (!rawSymbol) return errorResult(`Missing symbol. Example: kite option ${cmd} NIFTY`);
  const split = splitSymbolToken(rawSymbol);
  if ('error' in split) return errorResult(split.error);
  const expiry = opt(flags, 'expiry');
  let payload: KiteOptionsResponse;
  try {
    payload = await ctx.fetchOptions(split.symbol, expiry);
  } catch (error) {
    return errorResult(`Option chain unavailable: ${error instanceof Error ? error.message : 'request failed'}`);
  }
  if (cmd === 'expiries') {
    const data = { symbol: payload.symbol, expiries: payload.expiries };
    if (flags.json) return { ok: true, lines: [], json: data };
    return emit(flags, [
      line(`${payload.symbol} option expiries`, 'heading'),
      ...payload.expiries.map((e, i) => line(`${String(i + 1).padStart(2)}  ${e}`, i === 0 ? 'accent' : undefined)),
    ], data);
  }
  if (flags.json) return { ok: true, lines: [], json: payload };

  const lines: KiteLine[] = [
    spanLine([
      { text: payload.symbol, tone: 'accent' },
      { text: `  underlying ${payload.underlyingValue != null ? formatKitePrice(payload.underlyingValue) : '-'}`, tone: 'muted' },
      { text: `  expiry ${payload.expiry}`, tone: 'accent' },
      { text: `  PCR ${payload.pcr != null ? payload.pcr.toFixed(2) : '-'}`, tone: 'muted' },
    ]),
    line(`Expiries: ${payload.expiries.slice(0, 8).join(', ')}${payload.expiries.length > 8 ? ' ...' : ''}`, 'muted'),
    line(''),
  ];
  const rows = payload.rows;
  const strikeRef = payload.underlyingValue;
  let start = 0;
  let end = rows.length;
  const limit = flags.limit ?? 11;
  if (strikeRef != null && rows.length > limit) {
    let atm = 0;
    let best = Infinity;
    rows.forEach((r, idx) => {
      const diff = Math.abs(r.strike - strikeRef);
      if (diff < best) {
        best = diff;
        atm = idx;
      }
    });
    start = Math.max(0, atm - Math.floor(limit / 2));
    end = Math.min(rows.length, start + limit);
    start = Math.max(0, end - limit);
  }
  const shown = rows.slice(start, end);
  const widths = [11, 10, 8, 11, 10, 8, 11];
  lines.push(row([
    { text: 'CE OI', tone: 'muted' },
    { text: 'CE LTP', tone: 'muted' },
    { text: 'CE IV', tone: 'muted' },
    { text: 'Strike', tone: 'muted' },
    { text: 'PE LTP', tone: 'muted' },
    { text: 'PE IV', tone: 'muted' },
    { text: 'PE OI', tone: 'muted' },
  ], widths));
  for (const r of shown) {
    const isAtm = strikeRef != null && Math.abs(r.strike - strikeRef) === Math.min(...rows.map((x) => Math.abs(x.strike - strikeRef)));
    lines.push(row([
      { text: r.ce?.oi != null ? fmtCompact(r.ce.oi) : '-' },
      { text: r.ce?.ltp != null ? formatKitePrice(r.ce.ltp) : '-', tone: r.ce?.changePct != null ? (r.ce.changePct >= 0 ? 'up' : 'down') : undefined },
      { text: r.ce?.iv != null ? r.ce.iv.toFixed(1) : '-' },
      { text: `${isAtm ? '>' : ' '}${formatKitePrice(r.strike)}`, tone: isAtm ? 'accent' : undefined },
      { text: r.pe?.ltp != null ? formatKitePrice(r.pe.ltp) : '-', tone: r.pe?.changePct != null ? (r.pe.changePct >= 0 ? 'up' : 'down') : undefined },
      { text: r.pe?.iv != null ? r.pe.iv.toFixed(1) : '-' },
      { text: r.pe?.oi != null ? fmtCompact(r.pe.oi) : '-' },
    ], widths));
  }
  if (rows.length > shown.length) {
    lines.push(line(`Showing ${shown.length} of ${rows.length} strikes around the nearest strike. Add --limit 100 to widen.`, 'muted'));
  }
  lines.push(line(`Source: ${payload.source || 'NSE'} - open interest and IV are exchange values.`, 'muted'));
  return emit(flags, lines, payload);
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
  if (!isKnownSymbol(symbol, state)) return errorResult(`No instrument found for ${split.exchange || 'NSE'}:${symbol}.`);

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
  const display = exchangeDisplay(symbol, exchange);

  if (!analysis) {
    const data = { symbol, exchange, name: info.name, price: info.quote?.price ?? null, analysis: null };
    if (flags.json) return { ok: true, lines: [], json: data };
    return emit(flags, [
      spanLine([{ text: display.padEnd(14), tone: 'accent' }, { text: info.name }]),
      line('No research model is published for this symbol yet.', 'warn'),
      ...(info.quote ? [kv('Last', `${formatKitePrice(info.quote.price)}  ${fmtPct(info.quote.changePct)}`, info.quote.changePct >= 0 ? 'up' : 'down')] : []),
      line('Open full analysis', 'accent', stockPath(symbol)),
    ], data);
  }

  const verdict = analysis.verdict;
  const metrics = analysis.metrics;
  const screens = analysis.screens;
  const ratingTone: KiteTone = verdict.rating === 'Strong Buy' || verdict.rating === 'Buy' ? 'up' : verdict.rating === 'Strong Sell' || verdict.rating === 'Sell' ? 'down' : 'warn';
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
  const fairText = fairMid != null ? `${formatInr(fairMid, 2)}${fairLow != null && fairHigh != null ? ` (range ${formatInr(fairLow, 0)} to ${formatInr(fairHigh, 0)})` : ''}` : '-';
  const mos = verdict.marginOfSafety;
  return emit(
    flags,
    [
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
      ...(screens ? [kv('Model checks', `Business quality ${screens.buffett.score}  Growth ${screens.lynch.score}  Valuation ${screens.graham.score}`)] : []),
      line(''),
      kv('Summary', verdict.summary || '-'),
      line(''),
      line('Open full analysis', 'accent', stockPath(symbol)),
    ],
    data,
  );
}

// ---------------------------------------------------------------------------
// Trading commands
// ---------------------------------------------------------------------------

function parseSide(raw: string | undefined): KiteSide | null {
  const v = (raw ?? '').toUpperCase();
  return v === 'BUY' || v === 'SELL' ? v : null;
}

function parseOrderType(raw: string | undefined): KiteOrderType | null {
  if (!raw) return 'MARKET';
  const v = raw.toUpperCase();
  return v === 'MARKET' || v === 'LIMIT' ? v : null;
}

function parseProduct(raw: string | undefined): KiteProduct | null {
  if (!raw) return 'CNC';
  const v = raw.toUpperCase();
  return v === 'CNC' || v === 'MIS' ? v : null;
}

async function runOrder(args: string[], flags: KiteFlags, ctx: KiteCliContext): Promise<KiteCliResult> {
  const cmd = (args[0] ?? '').toLowerCase();
  const rest = args.slice(1);

  if (cmd === 'place' || cmd === 'buy' || cmd === 'sell') {
    const side = cmd === 'buy' ? 'BUY' : cmd === 'sell' ? 'SELL' : parseSide(rest[0]);
    const symbolToken = cmd === 'buy' || cmd === 'sell' ? rest[0] : rest[1];
    const qtyToken = cmd === 'buy' || cmd === 'sell' ? rest[1] : rest[2];
    if (!side) return errorResult('Side must be BUY or SELL.');
    if (!symbolToken) return errorResult('Missing symbol. Example: kite order place BUY NSE:INFY 10 --confirm');
    const split = splitSymbolToken(symbolToken);
    if ('error' in split) return errorResult(split.error);
    const qty = Number(qtyToken);
    if (!Number.isFinite(qty) || qty <= 0) return errorResult('Quantity must be a positive whole number.');
    const orderType = parseOrderType(opt(flags, 'type'));
    if (!orderType) return errorResult('--type must be MARKET or LIMIT.');
    const product = parseProduct(opt(flags, 'product'));
    if (!product) return errorResult('--product must be CNC or MIS.');
    const limitPrice = numOpt(flags, 'price');
    if (orderType === 'LIMIT' && (limitPrice == null || limitPrice <= 0)) {
      return errorResult('Limit orders need --price above zero.');
    }
    if (!ctx.state().quotes[split.symbol]) {
      try {
        await ctx.refreshSymbols([split.symbol]);
      } catch {
        // handled below
      }
    }
    const state = ctx.state();
    const info = resolveInstrument(split.symbol, state);
    const quotePrice = state.quotes[split.symbol]?.price ?? null;
    const display = exchangeDisplay(split.symbol, split.exchange || info.exchange);
    const previewData = {
      preview: true,
      symbol: split.symbol,
      exchange: split.exchange || info.exchange,
      side,
      qty: Math.floor(qty),
      orderType,
      limitPrice: orderType === 'LIMIT' ? limitPrice : null,
      product,
      livePrice: quotePrice,
    };
    if (!flags.confirm) {
      return emit(
        flags,
        [
          line('Paper order preview', 'heading'),
          kv('Symbol', `${display}  ${info.name}`),
          kv('Side', side, side === 'BUY' ? 'up' : 'down'),
          kv('Quantity', String(Math.floor(qty))),
          kv('Type', orderType === 'LIMIT' ? `LIMIT @ ${formatKitePrice(limitPrice)}` : 'MARKET'),
          kv('Product', product === 'CNC' ? 'CNC (delivery)' : 'MIS (intraday)'),
          kv('Live price', quotePrice != null ? formatKitePrice(quotePrice) : 'unavailable'),
          kv('Estimate', formatInr((orderType === 'LIMIT' ? limitPrice ?? 0 : quotePrice ?? 0) * Math.floor(qty))),
          line('This is a simulated paper order. Run again with --confirm to place it.', 'muted'),
        ],
        previewData,
      );
    }
    const paper = currentPaper(ctx);
    const result = placeKiteOrder(
      paper,
      { symbol: split.symbol, side, qty: Math.floor(qty), orderType, limitPrice, product, source: 'manual' },
      quotePrice,
    );
    ctx.setPaper(result.state);
    if (result.error) {
      return { ok: false, lines: [line(result.error, 'error'), line(`Order ${result.order.id} is ${result.order.status}.`, 'muted')] };
    }
    const lines: KiteLine[] = [printOrderLine(result.order)];
    if (result.order.status === 'COMPLETE') {
      lines.push(line(`Filled at ${formatKitePrice(result.order.avgPrice)} - trade ${result.trade?.id ?? '-'} recorded.`, 'success'));
    } else {
      lines.push(line('Limit order rests OPEN until a live quote crosses it.', 'muted'));
    }
    return emit(flags, lines, { order: result.order, trade: result.trade });
  }

  if (cmd === 'modify') {
    const id = (rest[0] ?? '').toUpperCase();
    if (!id) return errorResult('Missing order id. Example: kite order modify O1 --price 1050 --confirm');
    const patch: { qty?: number; limitPrice?: number; orderType?: KiteOrderType } = {};
    const qty = numOpt(flags, 'qty');
    const price = numOpt(flags, 'price');
    const type = opt(flags, 'type') ? parseOrderType(opt(flags, 'type')) : undefined;
    if (opt(flags, 'type') && !type) return errorResult('--type must be MARKET or LIMIT.');
    if (qty != null) patch.qty = Math.floor(qty);
    if (price != null) patch.limitPrice = price;
    if (type) patch.orderType = type;
    if (!patch.qty && !patch.limitPrice && !patch.orderType) return errorResult('Pass --qty, --price or --type to modify an order.');
    const paper = currentPaper(ctx);
    const order = paper.orders.find((o) => o.id === id);
    if (!order) return errorResult(`Order ${id} not found.`);
    if (!flags.confirm) {
      return emit(flags, [
        line('Modify order preview', 'heading'),
        printOrderLine(order),
        kv('New qty', patch.qty != null ? String(patch.qty) : 'unchanged'),
        kv('New type', patch.orderType ?? 'unchanged'),
        kv('New price', patch.limitPrice != null ? formatKitePrice(patch.limitPrice) : 'unchanged'),
        line('Run again with --confirm to apply.', 'muted'),
      ], { preview: true, orderId: id, patch });
    }
    const quotePrice = ctx.state().quotes[order.symbol]?.price ?? null;
    const result = modifyKiteOrder(paper, id, patch, quotePrice);
    if (!('state' in result)) return errorResult(result.error);
    ctx.setPaper(result.state);
    if (result.error) return { ok: false, lines: [line(result.error, 'error'), printOrderLine(result.order)] };
    return emit(flags, [printOrderLine(result.order), line(`Order ${result.order.id} is ${result.order.status}.`, orderStatusTone(result.order.status))], { order: result.order, trade: result.trade });
  }

  if (cmd === 'cancel') {
    const id = (rest[0] ?? '').toUpperCase();
    if (!id) return errorResult('Missing order id. Example: kite order cancel O1 --confirm');
    const paper = currentPaper(ctx);
    const order = paper.orders.find((o) => o.id === id);
    if (!order) return errorResult(`Order ${id} not found.`);
    if (!flags.confirm) {
      return emit(flags, [line('Cancel order preview', 'heading'), printOrderLine(order), line('Run again with --confirm to cancel.', 'muted')], { preview: true, orderId: id });
    }
    const result = cancelKiteOrder(paper, id);
    if (result.error) return errorResult(result.error);
    ctx.setPaper(result.state);
    return emit(flags, [line(`Order ${id} cancelled.`, 'success'), printOrderLine(result.state.orders.find((o) => o.id === id)!)], { order: result.state.orders.find((o) => o.id === id) });
  }

  return runOrdersList(args, flags, ctx);
}

async function runOrdersList(_args: string[], flags: KiteFlags, ctx: KiteCliContext): Promise<KiteCliResult> {
  const paper = currentPaper(ctx);
  const limit = flags.limit ?? 15;
  const orders = paper.orders.slice(0, limit);
  const data = { orders, open: orders.filter((o) => o.status === 'OPEN').length };
  if (flags.json) return { ok: true, lines: [], json: data };
  const lines: KiteLine[] = [line(`Paper order book - ${orders.length} shown`, 'heading')];
  if (!orders.length) lines.push(line('No paper orders yet. Try `kite order place BUY NSE:INFY 1 --confirm`.', 'muted'));
  for (const o of orders) lines.push(printOrderLine(o));
  return emit(flags, lines, data);
}

async function runTradesList(flags: KiteFlags, ctx: KiteCliContext): Promise<KiteCliResult> {
  const paper = currentPaper(ctx);
  const limit = flags.limit ?? 15;
  const trades = paper.trades.slice(0, limit);
  const data = { trades };
  if (flags.json) return { ok: true, lines: [], json: data };
  const lines: KiteLine[] = [line(`Paper fills - ${trades.length} shown`, 'heading')];
  if (!trades.length) lines.push(line('No paper fills yet.', 'muted'));
  const widths = [6, 5, 12, 5, 7, 11, 11, 11];
  if (trades.length) {
    lines.push(row([
      { text: 'Trade', tone: 'muted' },
      { text: 'Order', tone: 'muted' },
      { text: 'Symbol', tone: 'muted' },
      { text: 'Side', tone: 'muted' },
      { text: 'Qty', tone: 'muted' },
      { text: 'Price', tone: 'muted' },
      { text: 'Product', tone: 'muted' },
      { text: 'Realised', tone: 'muted' },
    ], widths));
  }
  for (const t of trades) {
    lines.push(row([
      { text: t.id },
      { text: t.orderId },
      { text: t.symbol, tone: 'accent' },
      { text: t.side, tone: t.side === 'BUY' ? 'up' : 'down' },
      { text: String(t.qty) },
      { text: formatKitePrice(t.price) },
      { text: t.product },
      { text: t.realizedPnl !== 0 ? formatInr(t.realizedPnl, 2, true) : '-', tone: t.realizedPnl > 0 ? 'up' : t.realizedPnl < 0 ? 'down' : 'muted' },
    ], widths));
  }
  return emit(flags, lines, data);
}

async function runGtt(args: string[], flags: KiteFlags, ctx: KiteCliContext): Promise<KiteCliResult> {
  const cmd = (args[0] ?? 'list').toLowerCase();
  const rest = args.slice(1);
  if (cmd === 'create' || cmd === 'add') {
    const side = parseSide(rest[0]);
    if (!side) return errorResult('Side must be BUY or SELL.');
    if (!rest[1]) return errorResult('Missing symbol. Example: kite gtt create BUY NSE:INFY 1 --trigger 1000 --confirm');
    const split = splitSymbolToken(rest[1]);
    if ('error' in split) return errorResult(split.error);
    const qty = Number(rest[2]);
    if (!Number.isFinite(qty) || qty <= 0) return errorResult('Quantity must be a positive whole number.');
    const trigger = numOpt(flags, 'trigger');
    if (trigger == null || trigger <= 0) return errorResult('GTT needs --trigger above zero.');
    const limitPrice = numOpt(flags, 'price');
    const product = parseProduct(opt(flags, 'product'));
    if (!product) return errorResult('--product must be CNC or MIS.');
    const display = exchangeDisplay(split.symbol, split.exchange || 'NSE');
    const preview = { preview: true, symbol: split.symbol, side, qty: Math.floor(qty), triggerPrice: trigger, limitPrice, product };
    if (!flags.confirm) {
      return emit(flags, [
        line('GTT preview', 'heading'),
        kv('Symbol', display),
        kv('Side', side, side === 'BUY' ? 'up' : 'down'),
        kv('Quantity', String(Math.floor(qty))),
        kv('Trigger', formatKitePrice(trigger)),
        kv('Order type', limitPrice != null ? `LIMIT @ ${formatKitePrice(limitPrice)}` : 'MARKET'),
        line(`Triggers when live price is ${side === 'BUY' ? 'at or below' : 'at or above'} ${formatKitePrice(trigger)}.`, 'muted'),
        line('Run again with --confirm to create the GTT.', 'muted'),
      ], preview);
    }
    const paper = currentPaper(ctx);
    const result = createKiteGtt(paper, { symbol: split.symbol, side, qty: Math.floor(qty), triggerPrice: trigger, limitPrice, product });
    if (result.error || !result.gtt) return errorResult(result.error ?? 'Could not create GTT.');
    ctx.setPaper(result.state);
    return emit(flags, [
      line(`GTT ${result.gtt.id} ACTIVE - ${side} ${result.gtt.qty} ${display}`, 'success'),
      kv('Trigger', formatKitePrice(result.gtt.triggerPrice)),
      kv('Order', result.gtt.limitPrice != null ? `LIMIT @ ${formatKitePrice(result.gtt.limitPrice)}` : 'MARKET'),
    ], { gtt: result.gtt });
  }
  if (cmd === 'cancel') {
    const id = (rest[0] ?? '').toUpperCase();
    if (!id) return errorResult('Missing GTT id. Example: kite gtt cancel G1 --confirm');
    const paper = currentPaper(ctx);
    const gtt = paper.gtts.find((g) => g.id === id);
    if (!gtt) return errorResult(`GTT ${id} not found.`);
    if (!flags.confirm) {
      return emit(flags, [line(`Would cancel GTT ${id}: ${gtt.side} ${gtt.qty} ${gtt.symbol} @ ${formatKitePrice(gtt.triggerPrice)}`, 'muted'), line('Run again with --confirm to cancel.', 'muted')], { preview: true, gttId: id });
    }
    const result = cancelKiteGtt(paper, id);
    if (result.error) return errorResult(result.error);
    ctx.setPaper(result.state);
    return emit(flags, [line(`GTT ${id} cancelled.`, 'success')], { gttId: id, status: 'CANCELLED' });
  }
  if (cmd !== 'list') return errorResult('Use `kite gtt create|list|cancel`.');
  const paper = currentPaper(ctx);
  const gtts = paper.gtts.slice(0, flags.limit ?? 20);
  const data = { gtts };
  if (flags.json) return { ok: true, lines: [], json: data };
  const lines: KiteLine[] = [line(`GTT orders - ${gtts.length} shown`, 'heading')];
  if (!gtts.length) lines.push(line('No GTT orders yet. Try `kite gtt create BUY INFY 1 --trigger 1000 --confirm`.', 'muted'));
  const widths = [5, 12, 5, 6, 11, 11, 11, 10];
  if (gtts.length) {
    lines.push(row([
      { text: 'ID', tone: 'muted' },
      { text: 'Symbol', tone: 'muted' },
      { text: 'Side', tone: 'muted' },
      { text: 'Qty', tone: 'muted' },
      { text: 'Trigger', tone: 'muted' },
      { text: 'Limit', tone: 'muted' },
      { text: 'Status', tone: 'muted' },
      { text: 'Order', tone: 'muted' },
    ], widths));
  }
  for (const g of gtts) {
    lines.push(row([
      { text: g.id },
      { text: g.symbol, tone: 'accent' },
      { text: g.side, tone: g.side === 'BUY' ? 'up' : 'down' },
      { text: String(g.qty) },
      { text: formatKitePrice(g.triggerPrice) },
      { text: g.limitPrice != null ? formatKitePrice(g.limitPrice) : '-' },
      { text: g.status, tone: g.status === 'ACTIVE' ? 'warn' : g.status === 'TRIGGERED' ? 'up' : 'muted' },
      { text: g.orderId ?? '-' },
    ], widths));
  }
  return emit(flags, lines, data);
}

async function runAlert(args: string[], flags: KiteFlags, ctx: KiteCliContext): Promise<KiteCliResult> {
  const cmd = (args[0] ?? 'list').toLowerCase();
  const rest = args.slice(1);
  if (cmd === 'create' || cmd === 'add') {
    if (rest.length < 3) return errorResult('Example: kite alert create NSE:INFY above 1200 --confirm');
    const split = splitSymbolToken(rest[0]);
    if ('error' in split) return errorResult(split.error);
    const condition = rest[1].toLowerCase() === 'above' || rest[1].toLowerCase() === 'below' ? (rest[1].toLowerCase() as 'above' | 'below') : null;
    if (!condition) return errorResult('Condition must be above or below.');
    const price = Number(rest[2]);
    if (!Number.isFinite(price) || price <= 0) return errorResult('Alert price must be above zero.');
    const note = opt(flags, 'note') ?? '';
    let orderSide: KiteSide | null = null;
    let orderQty: number | null = null;
    if (boolOpt(flags, 'ato')) {
      orderSide = parseSide(opt(flags, 'side'));
      orderQty = numOpt(flags, 'qty');
      if (!orderSide) return errorResult('--ato needs --side BUY or SELL.');
      if (orderQty == null || orderQty <= 0) return errorResult('--ato needs --qty above zero.');
    }
    const display = exchangeDisplay(split.symbol, split.exchange || 'NSE');
    const previewData = { preview: true, symbol: split.symbol, condition, price, note, orderSide, orderQty };
    if (!flags.confirm) {
      return emit(flags, [
        line('Price alert preview', 'heading'),
        kv('Symbol', display),
        kv('Condition', `price ${condition} ${formatKitePrice(price)}`),
        ...(note ? [kv('Note', note)] : []),
        ...(orderSide ? [kv('ATO order', `${orderSide} ${orderQty} at market when triggered`)] : []),
        line('Run again with --confirm to create the alert.', 'muted'),
      ], previewData);
    }
    const paper = currentPaper(ctx);
    const result = createKiteAlert(paper, { symbol: split.symbol, condition, price, note, orderSide, orderQty });
    if (result.error || !result.alert) return errorResult(result.error ?? 'Could not create alert.');
    ctx.setPaper(result.state);
    return emit(flags, [
      line(`Alert ${result.alert.id} ACTIVE - ${display} ${condition} ${formatKitePrice(price)}`, 'success'),
      ...(orderSide ? [line(`Alert Triggers Order: ${orderSide} ${orderQty} at market.`, 'muted')] : []),
    ], { alert: result.alert });
  }
  if (cmd === 'cancel') {
    const id = (rest[0] ?? '').toUpperCase();
    if (!id) return errorResult('Missing alert id. Example: kite alert cancel A1 --confirm');
    const paper = currentPaper(ctx);
    const alert = paper.alerts.find((a) => a.id === id);
    if (!alert) return errorResult(`Alert ${id} not found.`);
    if (!flags.confirm) {
      return emit(flags, [line(`Would cancel alert ${id}: ${alert.symbol} ${alert.condition} ${formatKitePrice(alert.price)}`, 'muted'), line('Run again with --confirm to cancel.', 'muted')], { preview: true, alertId: id });
    }
    const result = cancelKiteAlert(paper, id);
    if (result.error) return errorResult(result.error);
    ctx.setPaper(result.state);
    return emit(flags, [line(`Alert ${id} cancelled.`, 'success')], { alertId: id, status: 'CANCELLED' });
  }
  if (cmd !== 'list') return errorResult('Use `kite alert create|list|cancel`.');
  const paper = currentPaper(ctx);
  const alerts = paper.alerts.slice(0, flags.limit ?? 20);
  const data = { alerts };
  if (flags.json) return { ok: true, lines: [], json: data };
  const lines: KiteLine[] = [line(`Price alerts - ${alerts.length} shown`, 'heading')];
  if (!alerts.length) lines.push(line('No price alerts yet. Try `kite alert create NSE:INFY above 1200 --confirm`.', 'muted'));
  const widths = [5, 12, 8, 11, 10, 12, 7];
  if (alerts.length) {
    lines.push(row([
      { text: 'ID', tone: 'muted' },
      { text: 'Symbol', tone: 'muted' },
      { text: 'When', tone: 'muted' },
      { text: 'Price', tone: 'muted' },
      { text: 'Status', tone: 'muted' },
      { text: 'ATO', tone: 'muted' },
      { text: 'Order', tone: 'muted' },
    ], widths));
  }
  for (const a of alerts) {
    lines.push(row([
      { text: a.id },
      { text: a.symbol, tone: 'accent' },
      { text: a.condition },
      { text: formatKitePrice(a.price) },
      { text: a.status, tone: a.status === 'ACTIVE' ? 'warn' : a.status === 'TRIGGERED' ? 'up' : 'muted' },
      { text: a.orderSide ? `${a.orderSide} ${a.orderQty}` : '-' },
      { text: a.orderId ?? '-' },
    ], widths));
  }
  return emit(flags, lines, data);
}

// ---------------------------------------------------------------------------
// Portfolio, funds & SIP commands
// ---------------------------------------------------------------------------

async function runPortfolio(args: string[], flags: KiteFlags, ctx: KiteCliContext): Promise<KiteCliResult> {
  const sub = (args[0] ?? 'summary').toLowerCase();
  if (!['summary', 'holdings', 'positions', 'margins'].includes(sub)) {
    return errorResult('Use `kite portfolio summary|holdings|positions|margins`.');
  }
  const before = currentPaper(ctx);
  const symbols = [...new Set([...Object.keys(before.holdings), ...Object.keys(before.positions)])];
  const missing = symbols.filter((s) => !ctx.state().quotes[s]);
  if (missing.length) {
    try {
      await ctx.refreshSymbols(missing);
    } catch {
      // snapshot uses whatever quotes exist
    }
  }
  const paper = currentPaper(ctx);
  const snap = portfolioSnapshot(paper, ctx.state().quotes as QuoteMap);

  if (sub === 'summary') {
    if (flags.json) return { ok: true, lines: [], json: snap };
    const tone = (n: number) => (n >= 0 ? 'up' : 'down') as KiteTone;
    return emit(
      flags,
      [
        line('Paper trading account', 'heading'),
        line('Simulated account on this device - no broker connection and no real orders.', 'muted'),
        kv('Initial capital', formatInr(snap.initialCapital, 0)),
        kv('Equity', formatInr(snap.equity, 2)),
        kv('Cash', formatInr(snap.cash, 2)),
        kv('Margins available', formatInr(snap.marginsAvailable, 2)),
        kv('Invested', formatInr(snap.invested, 2)),
        kv('Holdings value', formatInr(snap.holdingsValue, 2)),
        kv('Positions value', formatInr(snap.positionsValue, 2)),
        kv('Unrealised P&L', formatInr(snap.unrealizedPnl, 2, true), tone(snap.unrealizedPnl)),
        kv('Realised P&L', formatInr(snap.realizedPnl, 2, true), tone(snap.realizedPnl)),
        kv('Total P&L', `${formatInr(snap.totalPnl, 2, true)} (${snap.totalReturnPct >= 0 ? '+' : ''}${snap.totalReturnPct.toFixed(2)}%)`, tone(snap.totalPnl)),
        kv('Open orders', `${snap.openOrders}   GTTs ${snap.activeGtts}   Alerts ${snap.activeAlerts}`),
      ],
      snap,
    );
  }
  if (sub === 'holdings') {
    const data = { holdings: snap.holdings, invested: snap.invested, holdingsValue: snap.holdingsValue, unrealizedPnl: snap.unrealizedPnl };
    if (flags.json) return { ok: true, lines: [], json: data };
    const lines: KiteLine[] = [line('Paper holdings (CNC)', 'heading')];
    if (!snap.holdings.length) lines.push(line('No holdings yet. Place a paper buy with `kite order place BUY INFY 1 --confirm`.', 'muted'));
    const widths = [12, 7, 11, 11, 12, 12, 8];
    if (snap.holdings.length) {
      lines.push(row([
        { text: 'Symbol', tone: 'muted' },
        { text: 'Qty', tone: 'muted' },
        { text: 'Avg', tone: 'muted' },
        { text: 'Last', tone: 'muted' },
        { text: 'Value', tone: 'muted' },
        { text: 'P&L', tone: 'muted' },
        { text: 'P&L %', tone: 'muted' },
      ], widths));
    }
    for (const h of snap.holdings) {
      const tone: KiteTone = (h.pnl ?? 0) >= 0 ? 'up' : 'down';
      lines.push({
        ...row([
          { text: h.symbol, tone: 'accent' },
          { text: String(h.qty) },
          { text: formatKitePrice(h.avgPrice) },
          { text: h.lastPrice != null ? formatKitePrice(h.lastPrice) : '-' },
          { text: h.value != null ? formatInr(h.value, 0) : '-' },
          { text: h.pnl != null ? formatInr(h.pnl, 2, true) : '-', tone },
          { text: h.pnlPct != null ? `${h.pnlPct >= 0 ? '+' : ''}${h.pnlPct.toFixed(1)}%` : '-', tone },
        ], widths),
        href: stockPath(h.symbol),
      });
    }
    return emit(flags, lines, data);
  }
  if (sub === 'positions') {
    const data = { positions: snap.positions, positionsValue: snap.positionsValue, unrealizedPnl: snap.unrealizedPnl };
    if (flags.json) return { ok: true, lines: [], json: data };
    const lines: KiteLine[] = [line('Paper positions (MIS)', 'heading')];
    if (!snap.positions.length) lines.push(line('No open intraday positions.', 'muted'));
    const widths = [12, 7, 11, 11, 12, 12, 8];
    if (snap.positions.length) {
      lines.push(row([
        { text: 'Symbol', tone: 'muted' },
        { text: 'Qty', tone: 'muted' },
        { text: 'Avg', tone: 'muted' },
        { text: 'Last', tone: 'muted' },
        { text: 'Value', tone: 'muted' },
        { text: 'P&L', tone: 'muted' },
        { text: 'P&L %', tone: 'muted' },
      ], widths));
    }
    for (const p of snap.positions) {
      const tone: KiteTone = (p.pnl ?? 0) >= 0 ? 'up' : 'down';
      lines.push({
        ...row([
          { text: p.symbol, tone: 'accent' },
          { text: String(p.qty) },
          { text: formatKitePrice(p.avgPrice) },
          { text: p.lastPrice != null ? formatKitePrice(p.lastPrice) : '-' },
          { text: p.value != null ? formatInr(p.value, 0) : '-' },
          { text: p.pnl != null ? formatInr(p.pnl, 2, true) : '-', tone },
          { text: p.pnlPct != null ? `${p.pnlPct >= 0 ? '+' : ''}${p.pnlPct.toFixed(1)}%` : '-' },
        ], widths),
        href: stockPath(p.symbol),
      });
    }
    return emit(flags, lines, data);
  }
  const openBuyExposure = paper.orders
    .filter((o) => o.status === 'OPEN' && o.side === 'BUY')
    .reduce((sum, o) => sum + o.qty * (o.limitPrice ?? 0), 0);
  const data = { cash: snap.cash, marginsAvailable: snap.marginsAvailable, openOrders: snap.openOrders, openBuyExposure };
  if (flags.json) return { ok: true, lines: [], json: data };
  return emit(flags, [
    line('Paper margins', 'heading'),
    kv('Cash', formatInr(snap.cash, 2)),
    kv('Open buy exposure', formatInr(openBuyExposure, 2)),
    kv('Margins available', formatInr(snap.marginsAvailable, 2)),
    kv('Open orders', String(snap.openOrders)),
  ], data);
}

async function runSip(args: string[], flags: KiteFlags, ctx: KiteCliContext): Promise<KiteCliResult> {
  const cmd = (args[0] ?? 'list').toLowerCase();
  const rest = args.slice(1);
  if (cmd === 'add' || cmd === 'create') {
    if (rest.length < 2) return errorResult('Example: kite sip add 118989 5000 --day 5 --confirm');
    const code = Number(rest[0]);
    const amount = Number(rest[1]);
    const day = numOpt(flags, 'day') ?? 5;
    if (!Number.isFinite(code) || code <= 0) return errorResult('Scheme code must be a number.');
    if (!Number.isFinite(amount) || amount <= 0) return errorResult('SIP amount must be above zero.');
    if (!Number.isFinite(day) || day < 1 || day > 28) return errorResult('--day must be between 1 and 28.');
    let nav: KiteMfNavResponse;
    try {
      nav = (await ctx.fetchMf({ code: String(Math.floor(code)) })) as KiteMfNavResponse;
    } catch (error) {
      return errorResult(`Could not load scheme: ${error instanceof Error ? error.message : 'request failed'}`);
    }
    if (!flags.confirm) {
      return emit(flags, [
        line('SIP preview', 'heading'),
        kv('Scheme', `${nav.schemeName} (${nav.schemeCode})`),
        kv('Monthly amount', formatInr(amount, 0)),
        kv('Debit day', String(day)),
        kv('Latest NAV', nav.nav != null ? `${formatKitePrice(nav.nav)} (${nav.navDate || '-'})` : '-'),
        line('SIP plans are local paper records. Run again with --confirm to save.', 'muted'),
      ], { preview: true, schemeCode: nav.schemeCode, schemeName: nav.schemeName, amount, day });
    }
    const paper = currentPaper(ctx);
    const result = addKiteSip(paper, { schemeCode: nav.schemeCode, schemeName: nav.schemeName, amount, day });
    if (result.error || !result.sip) return errorResult(result.error ?? 'Could not save SIP.');
    ctx.setPaper(result.state);
    return emit(flags, [
      line(`SIP ${result.sip.id} saved - ${result.sip.schemeName}`, 'success'),
      kv('Monthly amount', formatInr(result.sip.amount, 0)),
      kv('Debit day', String(result.sip.day)),
    ], { sip: result.sip });
  }
  if (cmd === 'remove' || cmd === 'cancel') {
    const id = (rest[0] ?? '').toUpperCase();
    if (!id) return errorResult('Missing SIP id. Example: kite sip remove S1 --confirm');
    const paper = currentPaper(ctx);
    const sip = paper.sips.find((s) => s.id.toUpperCase() === id);
    if (!sip) return errorResult(`SIP ${id} not found.`);
    if (!flags.confirm) {
      return emit(flags, [line(`Would remove SIP ${id}: ${sip.schemeName} ${formatInr(sip.amount, 0)}/month`, 'muted'), line('Run again with --confirm to remove.', 'muted')], { preview: true, sipId: id });
    }
    const result = removeKiteSip(paper, id);
    if (result.error) return errorResult(result.error);
    ctx.setPaper(result.state);
    return emit(flags, [line(`SIP ${id} removed.`, 'success')], { sipId: id, status: 'REMOVED' });
  }
  if (cmd !== 'list') return errorResult('Use `kite sip add|list|remove`.');
  const paper = currentPaper(ctx);
  const rows = await Promise.all(
    paper.sips.map(async (sip) => {
      try {
        const nav = (await ctx.fetchMf({ code: String(sip.schemeCode) })) as KiteMfNavResponse;
        return { ...sip, schemeName: nav.schemeName || sip.schemeName, nav: nav.nav, navDate: nav.navDate ?? '' };
      } catch {
        return { ...sip, nav: null as number | null, navDate: '' };
      }
    }),
  );
  const data = { sips: rows };
  if (flags.json) return { ok: true, lines: [], json: data };
  const lines: KiteLine[] = [line(`SIP plans - ${rows.length} shown`, 'heading')];
  if (!rows.length) lines.push(line('No SIP plans yet. Try `kite sip add 118989 5000 --day 5 --confirm`.', 'muted'));
  for (const s of rows) {
    lines.push(spanLine([
      { text: `${s.id.padEnd(4)} `, tone: 'accent' },
      { text: `${formatInr(s.amount, 0).padEnd(12)}  day ${String(s.day).padStart(2)}  ` },
      { text: `${s.schemeCode}  ${s.schemeName}` },
      ...(s.nav != null ? [{ text: `  NAV ${formatKitePrice(s.nav)}`, tone: 'muted' as KiteTone }] : []),
    ]));
  }
  return emit(flags, lines, data);
}

async function runMf(args: string[], flags: KiteFlags, ctx: KiteCliContext): Promise<KiteCliResult> {
  const cmd = (args[0] ?? '').toLowerCase();
  const rest = args.slice(1);
  if (cmd === 'search' || cmd === 'find') {
    const query = rest.join(' ').trim();
    if (!query) return errorResult('Missing fund query. Example: kite mf search index');
    let res: KiteMfSearchResponse;
    try {
      res = (await ctx.fetchMf({ search: query })) as KiteMfSearchResponse;
    } catch (error) {
      return errorResult(`Fund search failed: ${error instanceof Error ? error.message : 'request failed'}`);
    }
    if (flags.json) return { ok: true, lines: [], json: res };
    const lines: KiteLine[] = [line(`Fund matches for "${query}"`, 'heading')];
    for (const hit of res.hits.slice(0, flags.limit ?? 15)) {
      lines.push(spanLine([{ text: String(hit.schemeCode).padStart(7), tone: 'accent' }, { text: `  ${hit.schemeName}` }]));
    }
    if (!res.hits.length) lines.push(line('No matching schemes.', 'muted'));
    return emit(flags, lines, res);
  }
  if (cmd === 'nav' || cmd === 'quote') {
    const code = rest[0];
    if (!code) return errorResult('Missing scheme code. Example: kite mf nav 118989');
    let res: KiteMfNavResponse;
    try {
      res = (await ctx.fetchMf({ code })) as KiteMfNavResponse;
    } catch (error) {
      return errorResult(`Fund NAV failed: ${error instanceof Error ? error.message : 'request failed'}`);
    }
    if (flags.json) return { ok: true, lines: [], json: res };
    return emit(flags, [
      line(res.schemeName, 'heading'),
      kv('Scheme code', String(res.schemeCode)),
      kv('Fund house', res.fundHouse || '-'),
      kv('Category', res.category || '-'),
      kv('NAV', res.nav != null ? formatKitePrice(res.nav) : '-'),
      kv('NAV date', res.navDate || '-'),
      kv('1-day change', res.changePct != null ? fmtPct(res.changePct) : '-', res.changePct != null ? (res.changePct >= 0 ? 'up' : 'down') : undefined),
    ], res);
  }
  return errorResult('Use `kite mf search <query>` or `kite mf nav <schemeCode>`.');
}

// ---------------------------------------------------------------------------
// Bids & corporate actions
// ---------------------------------------------------------------------------

async function runBids(args: string[], flags: KiteFlags, ctx: KiteCliContext): Promise<KiteCliResult> {
  const category = (args[0] ?? 'ipos').toLowerCase();
  const allowed = ['ipos', 'ipo', 'actions', 'corporate', 'gsec', 'auctions'];
  if (!allowed.includes(category)) return errorResult('Use `kite bids ipos|actions|gsec|auctions`.');
  let data: KiteBidsResponse;
  try {
    data = await ctx.fetchBids();
  } catch (error) {
    return errorResult(`Bids data unavailable: ${error instanceof Error ? error.message : 'request failed'}`);
  }
  const norm = category === 'ipo' ? 'ipos' : category === 'corporate' ? 'actions' : category;
  if (norm === 'ipos') {
    if (flags.json) return { ok: true, lines: [], json: { fetchedAt: data.fetchedAt, ipos: data.ipos, errors: data.errors ?? [] } };
    const lines: KiteLine[] = [line('Open IPOs', 'heading')];
    if (!data.ipos.length) lines.push(line('No open IPOs in the current NSE feed.', 'muted'));
    for (const ipo of data.ipos.slice(0, flags.limit ?? 20)) {
      lines.push(spanLine([
        { text: ipo.symbol.padEnd(12), tone: 'accent' },
        { text: `${ipo.price.padEnd(18)} ${ipo.startDate} to ${ipo.endDate}  ${ipo.name}` },
      ]));
    }
    lines.push(line(''));
    lines.push(line('Open NSE IPO page', 'accent', 'https://www.nseindia.in/ipo/current-issues'));
    return emit(flags, lines, { fetchedAt: data.fetchedAt, ipos: data.ipos });
  }
  if (norm === 'actions' || norm === 'gsec') {
    const rows = norm === 'gsec' ? data.gsec : data.corporateActions;
    if (flags.json) return { ok: true, lines: [], json: { fetchedAt: data.fetchedAt, [norm]: rows } };
    const lines: KiteLine[] = [line(norm === 'gsec' ? 'Government securities actions' : 'Upcoming corporate actions', 'heading')];
    if (!rows.length) lines.push(line('No rows in the next 45 days from the NSE feed.', 'muted'));
    const widths = [11, 12, 4, 44];
    if (rows.length) {
      lines.push(row([
        { text: 'Ex date', tone: 'muted' },
        { text: 'Symbol', tone: 'muted' },
        { text: 'Series', tone: 'muted' },
        { text: 'Purpose', tone: 'muted' },
      ], widths));
    }
    for (const a of rows.slice(0, flags.limit ?? 30)) {
      lines.push(row([
        { text: a.exDate },
        { text: a.symbol, tone: 'accent' },
        { text: a.series || '-' },
        { text: a.purpose },
      ], widths));
    }
    return emit(flags, lines, { fetchedAt: data.fetchedAt, [norm]: rows });
  }
  // auctions
  if (flags.json) return { ok: true, lines: [], json: { fetchedAt: data.fetchedAt, auctions: data.auctions, links: data.links ?? [] } };
  const lines: KiteLine[] = [
    line('Auctions and government securities', 'heading'),
    line('Live auction listings are published on the NSE debt market pages; use the links below to browse them.', 'muted'),
  ];
  for (const link of data.links ?? []) lines.push(line(link.label, 'accent', link.url));
  return emit(flags, lines, { fetchedAt: data.fetchedAt, auctions: data.auctions, links: data.links ?? [] });
}

// ---------------------------------------------------------------------------
// Watchlist, notes, themes, profile
// ---------------------------------------------------------------------------

async function runWatchlist(args: string[], flags: KiteFlags, ctx: KiteCliContext): Promise<KiteCliResult> {
  const sub = (args[0] || 'list').toLowerCase();
  const rest = args.slice(1);

  if (sub === 'lists') {
    const paper = ctx.paper();
    const names = ['default', ...Object.keys(paper.watchlists).sort()];
    const data = { active: paper.activeWatchlist, lists: names.map((name) => ({ name, active: name === paper.activeWatchlist, symbols: name === 'default' ? ctx.state().watchlist.length : (paper.watchlists[name] ?? []).length })) };
    if (flags.json) return { ok: true, lines: [], json: data };
    return emit(flags, [
      line('Watchlists on this device', 'heading'),
      ...data.lists.map((l) => spanLine([
        { text: l.active ? '* ' : '  ', tone: 'accent' },
        { text: l.name.padEnd(16), tone: l.active ? 'accent' : undefined },
        { text: `${l.symbols} symbol${l.symbols === 1 ? '' : 's'}`, tone: 'muted' },
      ])),
      line('* active watchlist', 'muted'),
    ], data);
  }
  if (sub === 'create' || sub === 'new') {
    const name = rest.join(' ').trim();
    if (!name) return errorResult('Missing watchlist name. Example: kite watchlist create swings');
    const paper = ctx.paper();
    if (name === 'default' || paper.watchlists[name]) return errorResult(`Watchlist "${name}" already exists.`);
    const switched = setActiveWatchlist(paper, name);
    if (switched.error) return errorResult(switched.error);
    const back = setActiveWatchlist(switched.state, paper.activeWatchlist);
    ctx.setPaper(back.state);
    return emit(flags, [line(`Watchlist "${name}" created. Use \`kite watchlist use ${name}\` to switch.`, 'success')], { created: name, active: paper.activeWatchlist });
  }
  if (sub === 'use' || sub === 'switch') {
    const name = rest.join(' ').trim();
    if (!name) return errorResult('Missing watchlist name. Example: kite watchlist use default');
    const paper = ctx.paper();
    if (name !== 'default' && !paper.watchlists[name]) return errorResult(`No watchlist named "${name}".`);
    const switched = setActiveWatchlist(paper, name);
    if (switched.error) return errorResult(switched.error);
    ctx.setPaper(switched.state);
    return emit(flags, [line(`Active watchlist is now "${name}".`, 'success')], { active: name });
  }
  if (sub === 'list' || sub === 'show') return runWatchlistList(flags, ctx);
  if (sub === 'add' || sub === 'remove') {
    if (!rest.length) return errorResult(`Missing symbol. Example: kite watchlist ${sub} NSE:TCS --confirm`);
    const split = splitSymbolToken(rest[0]);
    if ('error' in split) return errorResult(split.error);
    const { symbol } = split;
    const paper = ctx.paper();
    const active = paper.activeWatchlist;
    const state = ctx.state();
    const exchange = split.exchange || resolveInstrument(symbol, state).exchange;
    const display = exchangeDisplay(symbol, exchange);
    const activeSymbols = activeWatchlistSymbols(paper, state.watchlist);
    const present = activeSymbols.includes(symbol);
    const action = sub === 'add' ? 'add' : 'remove';
    if (!flags.confirm) {
      const data = { action, symbol, exchange, status: 'preview', watchlisted: present, watchlist: active };
      if (flags.json) return { ok: true, lines: [], json: data };
      return emit(flags, [
        line(`Would ${action} ${display} ${action === 'add' ? 'to' : 'from'} watchlist "${active}".`),
        line('Run the command again with --confirm to apply.', 'muted'),
      ], data);
    }
    if (action === 'add') {
      if (present) return emit(flags, [line(`${display} is already in "${active}".`, 'muted')], { action, symbol, exchange, status: 'present', watchlisted: true, watchlist: active });
      if (active === 'default') {
        try {
          void ctx.refreshSymbols([symbol]);
        } catch {
          // best-effort
        }
        const added = ctx.toggleWatch(symbol);
        return emit(flags, [line(`Added ${display} to "default".`, 'success')], { action, symbol, exchange, status: added ? 'added' : 'present', watchlisted: true, watchlist: active });
      }
      const res = addToLocalWatchlist(paper, active, symbol);
      if (res.error) return errorResult(res.error);
      ctx.setPaper(res.state);
      return emit(flags, [line(`Added ${display} to "${active}".`, 'success')], { action, symbol, exchange, status: 'added', watchlisted: true, watchlist: active });
    }
    if (!present) return errorResult(`${display} is not in "${active}".`);
    if (active === 'default') {
      ctx.toggleWatch(symbol);
    } else {
      const res = removeFromLocalWatchlist(paper, active, symbol);
      if (res.error) return errorResult(res.error);
      ctx.setPaper(res.state);
    }
    return emit(flags, [line(`Removed ${display} from "${active}".`, 'success')], { action, symbol, exchange, status: 'removed', watchlisted: false, watchlist: active });
  }
  return errorResult('Use `kite watchlist list|lists|create|use|add|remove`.');
}

async function runWatchlistList(flags: KiteFlags, ctx: KiteCliContext): Promise<KiteCliResult> {
  const paper = ctx.paper();
  const active = paper.activeWatchlist;
  const stateBefore = ctx.state();
  const symbols = activeWatchlistSymbols(paper, stateBefore.watchlist);
  const missing = symbols.filter((s) => !stateBefore.quotes[s]);
  if (missing.length) {
    try {
      await ctx.refreshSymbols(missing);
    } catch {
      // rows still show without quotes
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
  const data = { watchlist: active, symbols: rows };
  if (flags.json) return { ok: true, lines: [], json: data };
  if (!rows.length) {
    return emit(flags, [
      line(`Watchlist "${active}" is empty.`, 'muted'),
      line('Add a symbol with `kite watchlist add NSE:TCS --confirm`.', 'muted'),
    ], data);
  }
  const lines: KiteLine[] = [line(`Watchlist "${active}" - ${rows.length} saved symbol${rows.length === 1 ? '' : 's'}`, 'heading')];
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
  return emit(flags, lines, data);
}

function runNote(args: string[], flags: KiteFlags, ctx: KiteCliContext): Promise<KiteCliResult> | KiteCliResult {
  const cmd = (args[0] ?? 'list').toLowerCase();
  const rest = args.slice(1);
  if (cmd === 'add' || cmd === 'new') {
    const text = rest.join(' ').trim();
    if (!text) return errorResult('Note text is empty. Example: kite note add Watch results after budget');
    const result = addKiteNote(ctx.paper(), text);
    if (result.error || !result.note) return errorResult(result.error ?? 'Could not save note.');
    ctx.setPaper(result.state);
    return emit(flags, [line(`Note ${result.note.id} saved.`, 'success'), line(result.note.text)], { note: result.note });
  }
  if (cmd === 'remove' || cmd === 'delete') {
    const id = rest[0];
    if (!id) return errorResult('Missing note id. Example: kite note remove N1');
    const result = removeKiteNote(ctx.paper(), id);
    if (result.error) return errorResult(result.error);
    ctx.setPaper(result.state);
    return emit(flags, [line(`Note ${id.toUpperCase()} removed.`, 'success')], { id });
  }
  if (cmd === 'clear') {
    const paper = ctx.paper();
    ctx.setPaper({ ...paper, notes: [], updatedAt: Date.now() });
    return emit(flags, [line('Notes cleared.', 'success')], { notes: [] });
  }
  if (cmd !== 'list') return errorResult('Use `kite note add|list|remove|clear`.');
  const notes = ctx.paper().notes;
  const data = { notes };
  if (flags.json) return { ok: true, lines: [], json: data };
  const lines: KiteLine[] = [line(`Local notes - ${notes.length} saved`, 'heading')];
  if (!notes.length) lines.push(line('No notes yet. Try `kite note add Watch HDFCBANK breakout`.', 'muted'));
  for (const n of notes) {
    lines.push(spanLine([
      { text: `${n.id.padEnd(4)} `, tone: 'accent' },
      { text: `${fmtSessionStamp(n.createdAt)}  `, tone: 'muted' },
      { text: n.text },
    ]));
  }
  return emit(flags, lines, data);
}

function runTheme(args: string[], flags: KiteFlags, ctx: KiteCliContext): Promise<KiteCliResult> | KiteCliResult {
  const paper = ctx.paper();
  const current = kiteTheme(paper.theme);
  const cmd = (args[0] ?? 'list').toLowerCase();
  if (cmd === 'list' || !args[0]) {
    const data = { active: current.id, themes: KITE_THEMES.map((t) => ({ id: t.id, label: t.label })) };
    if (flags.json) return { ok: true, lines: [], json: data };
    const lines: KiteLine[] = [line(`${KITE_THEMES.length} built-in terminal themes - active: ${current.label}`, 'heading')];
    for (const t of KITE_THEMES) {
      lines.push(line(`${t.id === current.id ? '* ' : '  '}${t.id.padEnd(16)} ${t.label}`, t.id === current.id ? 'accent' : undefined));
    }
    return emit(flags, lines, data);
  }
  const name = cmd === 'set' ? (args[1] ?? '').toLowerCase() : (args[0] ?? '').toLowerCase();
  const found = KITE_THEMES.find((t) => t.id === name || t.label.toLowerCase() === args.join(' ').toLowerCase());
  if (!found) return errorResult(`Unknown theme "${args.join(' ')}". Run \`kite theme list\`.`);
  ctx.setPaper({ ...paper, theme: found.id, updatedAt: Date.now() });
  return emit(flags, [line(`Terminal theme set to ${found.label}.`, 'success')], { theme: found.id });
}

function runWhoami(args: string[], flags: KiteFlags, ctx: KiteCliContext): Promise<KiteCliResult> | KiteCliResult {
  const sub = (args[0] || 'status').toLowerCase();
  if (!['status', 'whoami', 'me'].includes(sub)) {
    if (sub === 'login') {
      return emit(flags, [line('Sign in from the profile menu or the login page.', 'muted'), line('Open login', 'accent', '/login')], { signedIn: false, login: '/login' });
    }
    return errorResult('Use `kite whoami` or `kite auth status`.');
  }
  const state = ctx.state();
  const user = state.user;
  const data = user
    ? { signedIn: true, id: user.id, displayName: user.displayName, email: user.email, authProvider: user.authProvider, localProfile: Boolean(state.localProfile) }
    : { signedIn: false };
  if (flags.json) return { ok: true, lines: [], json: data };
  if (!user) {
    return emit(flags, [
      line('Not signed in. You are using a guest profile on this device.', 'muted'),
      line('Log in from the profile menu to keep a named profile.', 'muted'),
    ], data);
  }
  return emit(flags, [
    kv('Signed in as', user.displayName),
    kv('Email', user.email),
    kv('Mode', state.localProfile ? 'Device profile on this browser' : 'Synced profile'),
  ], data);
}
