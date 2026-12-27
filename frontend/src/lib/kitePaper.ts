/**
 * Local paper-trading book for the Kite CLI workspace.
 *
 * The public deployment has no live broker connection. Orders are simulated
 * against the live quote store, kept in this browser per device, and clearly
 * labelled as paper orders everywhere they appear.
 */

export type KiteSide = 'BUY' | 'SELL';
export type KiteOrderType = 'MARKET' | 'LIMIT';
export type KiteProduct = 'CNC' | 'MIS';
export type KiteOrderStatus = 'OPEN' | 'COMPLETE' | 'CANCELLED' | 'REJECTED';
export type KiteOrderSource = 'manual' | 'gtt' | 'alert';

export interface KitePaperOrder {
  id: string;
  symbol: string;
  side: KiteSide;
  qty: number;
  orderType: KiteOrderType;
  limitPrice: number | null;
  product: KiteProduct;
  status: KiteOrderStatus;
  source: KiteOrderSource;
  createdAt: number;
  updatedAt: number;
  filledAt: number | null;
  avgPrice: number | null;
  message?: string;
}

export interface KitePaperTrade {
  id: string;
  orderId: string;
  symbol: string;
  side: KiteSide;
  qty: number;
  price: number;
  product: KiteProduct;
  realizedPnl: number;
  ts: number;
}

export interface KiteHolding {
  symbol: string;
  qty: number;
  avgPrice: number;
}

export interface KitePosition {
  symbol: string;
  qty: number;
  avgPrice: number;
  product: 'MIS';
}

export interface KiteGttOrder {
  id: string;
  symbol: string;
  side: KiteSide;
  qty: number;
  triggerPrice: number;
  limitPrice: number | null;
  product: KiteProduct;
  status: 'ACTIVE' | 'TRIGGERED' | 'CANCELLED';
  createdAt: number;
  triggeredAt: number | null;
  orderId: string | null;
}

export interface KitePriceAlert {
  id: string;
  symbol: string;
  condition: 'above' | 'below';
  price: number;
  note: string;
  status: 'ACTIVE' | 'TRIGGERED' | 'CANCELLED';
  createdAt: number;
  triggeredAt: number | null;
  orderSide: KiteSide | null;
  orderQty: number | null;
  orderId: string | null;
}

export interface KiteNote {
  id: string;
  text: string;
  createdAt: number;
}

export interface KiteSip {
  id: string;
  schemeCode: number;
  schemeName: string;
  amount: number;
  day: number;
  startMonth: string;
  createdAt: number;
}

export interface KitePaperState {
  initialCapital: number;
  cash: number;
  realizedPnl: number;
  orders: KitePaperOrder[];
  trades: KitePaperTrade[];
  holdings: Record<string, KiteHolding>;
  positions: Record<string, KitePosition>;
  gtts: KiteGttOrder[];
  alerts: KitePriceAlert[];
  notes: KiteNote[];
  sips: KiteSip[];
  watchlists: Record<string, string[]>;
  activeWatchlist: string;
  theme: string;
  seq: { order: number; trade: number; gtt: number; alert: number; note: number; sip: number };
  updatedAt: number;
}

export interface QuotePrice {
  price: number;
}

export type QuoteMap = Record<string, QuotePrice | undefined>;

export const KITE_PAPER_KEY = 'tradealgo.kitecli.paper.v1';
export const KITE_PAPER_CAPITAL = 1_000_000;

export function defaultKitePaper(): KitePaperState {
  return {
    initialCapital: KITE_PAPER_CAPITAL,
    cash: KITE_PAPER_CAPITAL,
    realizedPnl: 0,
    orders: [],
    trades: [],
    holdings: {},
    positions: {},
    gtts: [],
    alerts: [],
    notes: [],
    sips: [],
    watchlists: {},
    activeWatchlist: 'default',
    theme: 'paper',
    seq: { order: 1, trade: 1, gtt: 1, alert: 1, note: 1, sip: 1 },
    updatedAt: 0,
  };
}

type StorageLike = Pick<Storage, 'getItem' | 'setItem'>;

function storageOrNull(storage?: StorageLike | null): StorageLike | null {
  if (storage) return storage;
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
}

export function loadKitePaper(storage?: StorageLike | null, key = KITE_PAPER_KEY): KitePaperState {
  const store = storageOrNull(storage);
  const base = defaultKitePaper();
  if (!store) return base;
  try {
    const raw = store.getItem(key);
    if (!raw) return base;
    const parsed = JSON.parse(raw) as Partial<KitePaperState> | null;
    if (!parsed || typeof parsed !== 'object') return base;
    return {
      ...base,
      ...parsed,
      orders: Array.isArray(parsed.orders) ? parsed.orders : [],
      trades: Array.isArray(parsed.trades) ? parsed.trades : [],
      holdings: parsed.holdings && typeof parsed.holdings === 'object' ? parsed.holdings : {},
      positions: parsed.positions && typeof parsed.positions === 'object' ? parsed.positions : {},
      gtts: Array.isArray(parsed.gtts) ? parsed.gtts : [],
      alerts: Array.isArray(parsed.alerts) ? parsed.alerts : [],
      notes: Array.isArray(parsed.notes) ? parsed.notes : [],
      sips: Array.isArray(parsed.sips) ? parsed.sips : [],
      watchlists: parsed.watchlists && typeof parsed.watchlists === 'object' ? parsed.watchlists : {},
      seq: { ...base.seq, ...(parsed.seq ?? {}) },
    };
  } catch {
    return base;
  }
}

export function saveKitePaper(state: KitePaperState, storage?: StorageLike | null, key = KITE_PAPER_KEY): void {
  const store = storageOrNull(storage);
  if (!store) return;
  try {
    store.setItem(key, JSON.stringify(state));
  } catch {
    // storage unavailable; state still lives in memory for this session
  }
}

function clonePaper(state: KitePaperState): KitePaperState {
  return JSON.parse(JSON.stringify(state)) as KitePaperState;
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function quotePriceOf(quotes: QuoteMap, symbol: string): number | null {
  const quote = quotes[symbol];
  if (!quote || typeof quote.price !== 'number' || !Number.isFinite(quote.price) || quote.price <= 0) {
    return null;
  }
  return quote.price;
}

function isMarketable(order: KitePaperOrder, lastPrice: number): boolean {
  if (order.orderType === 'MARKET') return true;
  if (order.limitPrice == null) return false;
  return order.side === 'BUY' ? order.limitPrice >= lastPrice : order.limitPrice <= lastPrice;
}

function fillOrder(
  draft: KitePaperState,
  order: KitePaperOrder,
  price: number,
  now: number,
): { trade: KitePaperTrade | null; error?: string } {
  const symbol = order.symbol;
  const qty = order.qty;
  const notional = qty * price;

  if (order.side === 'BUY' && notional > draft.cash + 0.01) {
    order.status = 'REJECTED';
    order.message = 'Insufficient paper cash';
    order.updatedAt = now;
    return { trade: null, error: 'Insufficient paper cash for this order.' };
  }
  if (order.side === 'SELL' && order.product === 'CNC') {
    const held = draft.holdings[symbol]?.qty ?? 0;
    if (held < qty) {
      order.status = 'REJECTED';
      order.message = 'Insufficient holdings for delivery sell';
      order.updatedAt = now;
      return { trade: null, error: `Only ${held} ${symbol} held in the paper account.` };
    }
  }

  let realized = 0;
  if (order.product === 'CNC') {
    if (order.side === 'BUY') {
      const prev = draft.holdings[symbol] ?? { symbol, qty: 0, avgPrice: 0 };
      const newQty = prev.qty + qty;
      const avgPrice = newQty > 0 ? (prev.qty * prev.avgPrice + notional) / newQty : price;
      draft.holdings[symbol] = { symbol, qty: newQty, avgPrice: round2(avgPrice * 10000) / 10000 };
      draft.cash = round2(draft.cash - notional);
    } else {
      const prev = draft.holdings[symbol];
      if (prev) {
        realized = round2((price - prev.avgPrice) * qty);
        const remaining = prev.qty - qty;
        if (remaining > 0) draft.holdings[symbol] = { ...prev, qty: remaining };
        else delete draft.holdings[symbol];
      }
      draft.cash = round2(draft.cash + notional);
    }
  } else {
    // MIS net position, long or short.
    const prev = draft.positions[symbol] ?? { symbol, qty: 0, avgPrice: 0, product: 'MIS' as const };
    const delta = order.side === 'BUY' ? qty : -qty;
    if (prev.qty === 0 || Math.sign(prev.qty) === Math.sign(delta)) {
      const newQty = prev.qty + delta;
      const avgPrice = (Math.abs(prev.qty) * prev.avgPrice + Math.abs(delta) * price) / Math.abs(newQty);
      draft.positions[symbol] = { symbol, qty: newQty, avgPrice, product: 'MIS' };
    } else {
      const closeQty = Math.min(Math.abs(prev.qty), Math.abs(delta));
      const pnl = prev.qty > 0 ? price - prev.avgPrice : prev.avgPrice - price;
      realized = round2(pnl * closeQty);
      const remaining = prev.qty + delta;
      if (remaining === 0) delete draft.positions[symbol];
      else if (Math.sign(remaining) === Math.sign(prev.qty)) draft.positions[symbol] = { ...prev, qty: remaining };
      else draft.positions[symbol] = { symbol, qty: remaining, avgPrice: price, product: 'MIS' };
    }
    draft.cash = round2(order.side === 'BUY' ? draft.cash - notional : draft.cash + notional);
  }

  draft.realizedPnl = round2(draft.realizedPnl + realized);
  const tradeId = `T${draft.seq.trade}`;
  draft.seq.trade += 1;
  const trade: KitePaperTrade = {
    id: tradeId,
    orderId: order.id,
    symbol,
    side: order.side,
    qty,
    price,
    product: order.product,
    realizedPnl: realized,
    ts: now,
  };
  draft.trades.unshift(trade);
  if (draft.trades.length > 200) draft.trades.length = 200;
  order.status = 'COMPLETE';
  order.avgPrice = price;
  order.filledAt = now;
  order.updatedAt = now;
  delete order.message;
  draft.updatedAt = now;
  return { trade };
}

export interface PlaceOrderRequest {
  symbol: string;
  side: KiteSide;
  qty: number;
  orderType?: KiteOrderType;
  limitPrice?: number | null;
  product?: KiteProduct;
  source?: KiteOrderSource;
}

export interface OrderResult {
  state: KitePaperState;
  order: KitePaperOrder;
  trade: KitePaperTrade | null;
  error?: string;
}

export function placeKiteOrder(
  state: KitePaperState,
  request: PlaceOrderRequest,
  quotePrice: number | null,
  now = Date.now(),
): OrderResult {
  const draft = clonePaper(state);
  const symbol = request.symbol.trim().toUpperCase();
  const orderType: KiteOrderType = request.orderType ?? 'MARKET';
  const product: KiteProduct = request.product ?? 'CNC';
  const limitPrice = orderType === 'LIMIT' ? Number(request.limitPrice) : null;
  const id = `O${draft.seq.order}`;
  draft.seq.order += 1;
  const order: KitePaperOrder = {
    id,
    symbol,
    side: request.side,
    qty: Math.floor(Number(request.qty)),
    orderType,
    limitPrice: limitPrice != null && Number.isFinite(limitPrice) ? limitPrice : null,
    product,
    status: 'OPEN',
    source: request.source ?? 'manual',
    createdAt: now,
    updatedAt: now,
    filledAt: null,
    avgPrice: null,
  };
  draft.orders.unshift(order);
  if (draft.orders.length > 200) draft.orders.length = 200;

  if (!symbol || !/^[A-Z0-9][A-Z0-9&-]{0,19}$/.test(symbol)) {
    order.status = 'REJECTED';
    order.message = 'Invalid symbol';
    draft.updatedAt = now;
    return { state: draft, order, trade: null, error: 'Invalid symbol.' };
  }
  if (!Number.isFinite(order.qty) || order.qty <= 0) {
    order.status = 'REJECTED';
    order.message = 'Quantity must be a positive whole number';
    draft.updatedAt = now;
    return { state: draft, order, trade: null, error: 'Quantity must be a positive whole number.' };
  }
  if (orderType === 'LIMIT' && (order.limitPrice == null || order.limitPrice <= 0)) {
    order.status = 'REJECTED';
    order.message = 'Limit price must be above zero';
    draft.updatedAt = now;
    return { state: draft, order, trade: null, error: 'Limit price must be above zero.' };
  }

  const price = quotePriceOf(quotePrice != null ? { [symbol]: { price: quotePrice } } : {}, symbol);
  if (orderType === 'MARKET') {
    if (price == null) {
      order.status = 'REJECTED';
      order.message = 'No live quote available';
      draft.updatedAt = now;
      return { state: draft, order, trade: null, error: `No live quote available for ${symbol}.` };
    }
    const fill = fillOrder(draft, order, price, now);
    draft.updatedAt = now;
    return { state: draft, order, trade: fill.trade, ...(fill.error ? { error: fill.error } : {}) };
  }

  if (price != null && isMarketable(order, price)) {
    const fill = fillOrder(draft, order, price, now);
    draft.updatedAt = now;
    return { state: draft, order, trade: fill.trade, ...(fill.error ? { error: fill.error } : {}) };
  }
  draft.updatedAt = now;
  return { state: draft, order, trade: null };
}

export interface ModifyOrderPatch {
  qty?: number;
  limitPrice?: number;
  orderType?: KiteOrderType;
}

export function modifyKiteOrder(
  state: KitePaperState,
  orderId: string,
  patch: ModifyOrderPatch,
  quotePrice: number | null,
  now = Date.now(),
): OrderResult | { error: string } {
  const draft = clonePaper(state);
  const order = draft.orders.find((o) => o.id === orderId);
  if (!order) return { error: `Order ${orderId} not found.` };
  if (order.status !== 'OPEN') return { error: `Order ${orderId} is ${order.status}, only OPEN orders can be modified.` };
  if (patch.qty != null) {
    if (!Number.isFinite(patch.qty) || patch.qty <= 0) return { error: 'Quantity must be a positive whole number.' };
    order.qty = Math.floor(patch.qty);
  }
  if (patch.orderType) order.orderType = patch.orderType;
  if (patch.limitPrice != null) {
    if (!Number.isFinite(patch.limitPrice) || patch.limitPrice <= 0) return { error: 'Limit price must be above zero.' };
    order.limitPrice = patch.limitPrice;
  }
  order.updatedAt = now;
  if (order.orderType === 'MARKET') order.limitPrice = null;
  if (order.orderType === 'LIMIT' && order.limitPrice == null) return { error: 'Limit orders need a price.' };
  if (quotePrice != null && isMarketable(order, quotePrice)) {
    const fill = fillOrder(draft, order, quotePrice, now);
    draft.updatedAt = now;
    return { state: draft, order, trade: fill.trade, ...(fill.error ? { error: fill.error } : {}) };
  }
  draft.updatedAt = now;
  return { state: draft, order, trade: null };
}

export function cancelKiteOrder(state: KitePaperState, orderId: string, now = Date.now()): { state: KitePaperState; error?: string } {
  const draft = clonePaper(state);
  const order = draft.orders.find((o) => o.id === orderId);
  if (!order) return { state, error: `Order ${orderId} not found.` };
  if (order.status !== 'OPEN') return { state, error: `Order ${orderId} is ${order.status}; only OPEN orders can be cancelled.` };
  order.status = 'CANCELLED';
  order.updatedAt = now;
  draft.updatedAt = now;
  return { state: draft };
}

export interface CreateGttRequest {
  symbol: string;
  side: KiteSide;
  qty: number;
  triggerPrice: number;
  limitPrice?: number | null;
  product?: KiteProduct;
}

export function createKiteGtt(state: KitePaperState, request: CreateGttRequest, now = Date.now()): { state: KitePaperState; gtt?: KiteGttOrder; error?: string } {
  const symbol = request.symbol.trim().toUpperCase();
  if (!/^[A-Z0-9][A-Z0-9&-]{0,19}$/.test(symbol)) return { state, error: 'Invalid symbol.' };
  const qty = Math.floor(Number(request.qty));
  if (!Number.isFinite(qty) || qty <= 0) return { state, error: 'Quantity must be a positive whole number.' };
  if (!Number.isFinite(request.triggerPrice) || request.triggerPrice <= 0) return { state, error: 'Trigger price must be above zero.' };
  if (request.limitPrice != null && (!Number.isFinite(request.limitPrice) || request.limitPrice <= 0)) {
    return { state, error: 'Limit price must be above zero.' };
  }
  const draft = clonePaper(state);
  const gtt: KiteGttOrder = {
    id: `G${draft.seq.gtt}`,
    symbol,
    side: request.side,
    qty,
    triggerPrice: request.triggerPrice,
    limitPrice: request.limitPrice ?? null,
    product: request.product ?? 'CNC',
    status: 'ACTIVE',
    createdAt: now,
    triggeredAt: null,
    orderId: null,
  };
  draft.seq.gtt += 1;
  draft.gtts.unshift(gtt);
  draft.updatedAt = now;
  return { state: draft, gtt };
}

export function cancelKiteGtt(state: KitePaperState, id: string, now = Date.now()): { state: KitePaperState; error?: string } {
  const draft = clonePaper(state);
  const gtt = draft.gtts.find((g) => g.id === id);
  if (!gtt) return { state, error: `GTT ${id} not found.` };
  if (gtt.status !== 'ACTIVE') return { state, error: `GTT ${id} is ${gtt.status}.` };
  gtt.status = 'CANCELLED';
  draft.updatedAt = now;
  return { state: draft };
}

export interface CreateAlertRequest {
  symbol: string;
  condition: 'above' | 'below';
  price: number;
  note?: string;
  orderSide?: KiteSide | null;
  orderQty?: number | null;
}

export function createKiteAlert(state: KitePaperState, request: CreateAlertRequest, now = Date.now()): { state: KitePaperState; alert?: KitePriceAlert; error?: string } {
  const symbol = request.symbol.trim().toUpperCase();
  if (!/^[A-Z0-9][A-Z0-9&-]{0,19}$/.test(symbol)) return { state, error: 'Invalid symbol.' };
  if (!Number.isFinite(request.price) || request.price <= 0) return { state, error: 'Alert price must be above zero.' };
  const orderSide = request.orderSide ?? null;
  let orderQty = request.orderQty ?? null;
  if (orderSide) {
    orderQty = Math.floor(Number(orderQty));
    if (!Number.isFinite(orderQty) || orderQty <= 0) return { state, error: 'Alert order quantity must be a positive whole number.' };
  }
  const draft = clonePaper(state);
  const alert: KitePriceAlert = {
    id: `A${draft.seq.alert}`,
    symbol,
    condition: request.condition,
    price: request.price,
    note: request.note ?? '',
    status: 'ACTIVE',
    createdAt: now,
    triggeredAt: null,
    orderSide,
    orderQty,
    orderId: null,
  };
  draft.seq.alert += 1;
  draft.alerts.unshift(alert);
  draft.updatedAt = now;
  return { state: draft, alert };
}

export function cancelKiteAlert(state: KitePaperState, id: string, now = Date.now()): { state: KitePaperState; error?: string } {
  const draft = clonePaper(state);
  const alert = draft.alerts.find((a) => a.id === id);
  if (!alert) return { state, error: `Alert ${id} not found.` };
  if (alert.status !== 'ACTIVE') return { state, error: `Alert ${id} is ${alert.status}.` };
  alert.status = 'CANCELLED';
  draft.updatedAt = now;
  return { state: draft };
}

/**
 * Check resting limit orders, GTT orders and price alerts against the latest
 * quote store. Safe to call whenever quotes update.
 */
export function settleKitePaper(
  state: KitePaperState,
  quotes: QuoteMap,
  now = Date.now(),
): { state: KitePaperState; changed: boolean } {
  let draft: KitePaperState | null = null;
  const ensure = (): KitePaperState => {
    if (!draft) draft = clonePaper(state);
    return draft;
  };
  let changed = false;

  // Limit orders that became marketable.
  for (const order of state.orders) {
    if (order.status !== 'OPEN') continue;
    const price = quotePriceOf(quotes, order.symbol);
    if (price == null || !isMarketable(order, price)) continue;
    const target = ensure();
    const live = target.orders.find((o) => o.id === order.id);
    if (!live) continue;
    fillOrder(target, live, price, now);
    changed = true;
  }

  // GTT orders trigger on the trigger price, then place a market/limit order.
  for (const gtt of state.gtts) {
    if (gtt.status !== 'ACTIVE') continue;
    const price = quotePriceOf(quotes, gtt.symbol);
    if (price == null) continue;
    const hit = gtt.side === 'BUY' ? price <= gtt.triggerPrice : price >= gtt.triggerPrice;
    if (!hit) continue;
    const target = ensure();
    const live = target.gtts.find((g) => g.id === gtt.id);
    if (!live) continue;
    const placed = placeKiteOrder(
      target,
      {
        symbol: live.symbol,
        side: live.side,
        qty: live.qty,
        orderType: live.limitPrice != null ? 'LIMIT' : 'MARKET',
        limitPrice: live.limitPrice,
        product: live.product,
        source: 'gtt',
      },
      price,
      now,
    );
    // Replace the cloned state contents with the order result.
    Object.assign(target, placed.state);
    const triggered = target.gtts.find((g) => g.id === gtt.id);
    if (triggered) {
      triggered.status = 'TRIGGERED';
      triggered.triggeredAt = now;
      triggered.orderId = placed.order.id;
    }
    changed = true;
  }

  // Price alerts (and Alert Triggers Order when configured).
  for (const alert of state.alerts) {
    if (alert.status !== 'ACTIVE') continue;
    const price = quotePriceOf(quotes, alert.symbol);
    if (price == null) continue;
    const hit = alert.condition === 'above' ? price >= alert.price : price <= alert.price;
    if (!hit) continue;
    const target = ensure();
    const live = target.alerts.find((a) => a.id === alert.id);
    if (!live) continue;
    live.status = 'TRIGGERED';
    live.triggeredAt = now;
    if (live.orderSide && live.orderQty) {
      const placed = placeKiteOrder(
        target,
        {
          symbol: live.symbol,
          side: live.orderSide,
          qty: live.orderQty,
          orderType: 'MARKET',
          product: 'CNC',
          source: 'alert',
        },
        price,
        now,
      );
      Object.assign(target, placed.state);
      const liveAgain = target.alerts.find((a) => a.id === alert.id);
      if (liveAgain) liveAgain.orderId = placed.order.id;
    }
    changed = true;
  }

  if (!changed) return { state, changed: false };
  const result = draft ?? clonePaper(state);
  result.updatedAt = now;
  return { state: result, changed: true };
}

export function addKiteNote(state: KitePaperState, text: string, now = Date.now()): { state: KitePaperState; note?: KiteNote; error?: string } {
  const clean = text.trim().slice(0, 500);
  if (!clean) return { state, error: 'Note text cannot be empty.' };
  const draft = clonePaper(state);
  const note: KiteNote = { id: `N${draft.seq.note}`, text: clean, createdAt: now };
  draft.seq.note += 1;
  draft.notes.unshift(note);
  if (draft.notes.length > 100) draft.notes.length = 100;
  draft.updatedAt = now;
  return { state: draft, note };
}

export function removeKiteNote(state: KitePaperState, id: string, now = Date.now()): { state: KitePaperState; error?: string } {
  const draft = clonePaper(state);
  const target = id.trim().replace(/^N/i, '').toUpperCase();
  const index = draft.notes.findIndex((n) => n.id.toUpperCase() === `N${target}` || n.id.toUpperCase() === id.toUpperCase());
  if (index < 0) return { state, error: `Note ${id} not found.` };
  draft.notes.splice(index, 1);
  draft.updatedAt = now;
  return { state: draft };
}

export function addKiteSip(
  state: KitePaperState,
  input: { schemeCode: number; schemeName: string; amount: number; day: number },
  now = Date.now(),
): { state: KitePaperState; sip?: KiteSip; error?: string } {
  if (!Number.isFinite(input.schemeCode) || input.schemeCode <= 0) return { state, error: 'Invalid scheme code.' };
  const amount = Number(input.amount);
  if (!Number.isFinite(amount) || amount <= 0) return { state, error: 'SIP amount must be above zero.' };
  const day = Math.floor(Number(input.day));
  if (!Number.isFinite(day) || day < 1 || day > 28) return { state, error: 'SIP day must be between 1 and 28.' };
  const draft = clonePaper(state);
  const nowDate = new Date(now);
  const startMonth = `${nowDate.getUTCFullYear()}-${String(nowDate.getUTCMonth() + 1).padStart(2, '0')}`;
  const sip: KiteSip = {
    id: `S${draft.seq.sip}`,
    schemeCode: Math.floor(input.schemeCode),
    schemeName: input.schemeName,
    amount: round2(amount),
    day,
    startMonth,
    createdAt: now,
  };
  draft.seq.sip += 1;
  draft.sips.unshift(sip);
  draft.updatedAt = now;
  return { state: draft, sip };
}

export function removeKiteSip(state: KitePaperState, id: string, now = Date.now()): { state: KitePaperState; error?: string } {
  const draft = clonePaper(state);
  const target = id.trim().replace(/^S/i, '').toUpperCase();
  const index = draft.sips.findIndex((s) => s.id.toUpperCase() === `S${target}` || s.id.toUpperCase() === id.toUpperCase());
  if (index < 0) return { state, error: `SIP ${id} not found.` };
  draft.sips.splice(index, 1);
  draft.updatedAt = now;
  return { state: draft };
}

export function activeWatchlistSymbols(state: KitePaperState, siteWatchlist: string[]): string[] {
  if (state.activeWatchlist === 'default') return siteWatchlist;
  return state.watchlists[state.activeWatchlist] ?? [];
}

export function setActiveWatchlist(
  state: KitePaperState,
  name: string,
  now = Date.now(),
): { state: KitePaperState; error?: string } {
  const clean = name.trim();
  if (clean !== 'default' && !/^[a-zA-Z0-9][a-zA-Z0-9 _-]{0,23}$/.test(clean)) {
    return { state, error: 'Watchlist name must be 1 to 24 letters, numbers, spaces, - or _.' };
  }
  const draft = clonePaper(state);
  if (clean !== 'default' && !draft.watchlists[clean]) draft.watchlists[clean] = [];
  draft.activeWatchlist = clean;
  draft.updatedAt = now;
  return { state: draft };
}

export function addToLocalWatchlist(
  state: KitePaperState,
  name: string,
  symbol: string,
  now = Date.now(),
): { state: KitePaperState; added: boolean; error?: string } {
  const sym = symbol.trim().toUpperCase();
  if (!/^[A-Z0-9][A-Z0-9&-]{0,19}$/.test(sym)) return { state, added: false, error: 'Invalid symbol.' };
  const draft = clonePaper(state);
  const list = draft.watchlists[name] ?? [];
  if (list.includes(sym)) return { state, added: false };
  draft.watchlists[name] = [...list, sym];
  draft.updatedAt = now;
  return { state: draft, added: true };
}

export function removeFromLocalWatchlist(
  state: KitePaperState,
  name: string,
  symbol: string,
  now = Date.now(),
): { state: KitePaperState; removed: boolean; error?: string } {
  const sym = symbol.trim().toUpperCase();
  const draft = clonePaper(state);
  const list = draft.watchlists[name] ?? [];
  if (!list.includes(sym)) return { state, removed: false };
  draft.watchlists[name] = list.filter((s) => s !== sym);
  draft.updatedAt = now;
  return { state: draft, removed: true };
}

export interface KitePortfolioRow {
  symbol: string;
  qty: number;
  avgPrice: number;
  lastPrice: number | null;
  value: number | null;
  pnl: number | null;
  pnlPct: number | null;
}

export interface KitePortfolioSnapshot {
  initialCapital: number;
  cash: number;
  marginsAvailable: number;
  holdingsValue: number;
  positionsValue: number;
  invested: number;
  unrealizedPnl: number;
  realizedPnl: number;
  totalPnl: number;
  totalReturnPct: number;
  equity: number;
  holdings: KitePortfolioRow[];
  positions: KitePortfolioRow[];
  openOrders: number;
  activeGtts: number;
  activeAlerts: number;
}

export function portfolioSnapshot(state: KitePaperState, quotes: QuoteMap): KitePortfolioSnapshot {
  const holdings = Object.values(state.holdings)
    .filter((h) => h.qty > 0)
    .map((h) => {
      const last = quotePriceOf(quotes, h.symbol);
      const value = last != null ? h.qty * last : null;
      const pnl = last != null ? (last - h.avgPrice) * h.qty : null;
      return {
        symbol: h.symbol,
        qty: h.qty,
        avgPrice: h.avgPrice,
        lastPrice: last,
        value,
        pnl,
        pnlPct: pnl != null && h.avgPrice > 0 ? (pnl / (h.avgPrice * h.qty)) * 100 : null,
      };
    })
    .sort((a, b) => (b.value ?? 0) - (a.value ?? 0));

  const positions = Object.values(state.positions)
    .filter((p) => p.qty !== 0)
    .map((p) => {
      const last = quotePriceOf(quotes, p.symbol);
      const pnl = last != null ? (last - p.avgPrice) * p.qty : null;
      return {
        symbol: p.symbol,
        qty: p.qty,
        avgPrice: p.avgPrice,
        lastPrice: last,
        value: last != null ? p.qty * last : null,
        pnl,
        pnlPct: pnl != null ? (pnl / Math.abs(p.avgPrice * p.qty)) * 100 : null,
      };
    })
    .sort((a, b) => Math.abs(b.value ?? 0) - Math.abs(a.value ?? 0));

  const holdingsValue = holdings.reduce((sum, row) => sum + (row.value ?? 0), 0);
  const positionsValue = positions.reduce((sum, row) => sum + (row.value ?? 0), 0);
  const invested = holdings.reduce((sum, row) => sum + row.avgPrice * row.qty, 0);
  const unrealizedPnl = holdings.reduce((sum, row) => sum + (row.pnl ?? 0), 0) + positions.reduce((sum, row) => sum + (row.pnl ?? 0), 0);
  const openBuyValue = state.orders
    .filter((o) => o.status === 'OPEN' && o.side === 'BUY')
    .reduce((sum, o) => sum + o.qty * (o.limitPrice ?? 0), 0);
  const marginsAvailable = Math.max(0, state.cash - openBuyValue);
  const totalPnl = state.realizedPnl + unrealizedPnl;
  const totalReturnPct = state.initialCapital > 0 ? (totalPnl / state.initialCapital) * 100 : 0;

  return {
    initialCapital: state.initialCapital,
    cash: round2(state.cash),
    marginsAvailable: round2(marginsAvailable),
    holdingsValue: round2(holdingsValue),
    positionsValue: round2(positionsValue),
    invested: round2(invested),
    unrealizedPnl: round2(unrealizedPnl),
    realizedPnl: round2(state.realizedPnl),
    totalPnl: round2(totalPnl),
    totalReturnPct,
    equity: round2(state.cash + holdingsValue + positionsValue),
    holdings,
    positions,
    openOrders: state.orders.filter((o) => o.status === 'OPEN').length,
    activeGtts: state.gtts.filter((g) => g.status === 'ACTIVE').length,
    activeAlerts: state.alerts.filter((a) => a.status === 'ACTIVE').length,
  };
}
