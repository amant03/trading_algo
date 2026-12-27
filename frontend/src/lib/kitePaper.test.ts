import {
  addKiteNote,
  addToLocalWatchlist,
  cancelKiteAlert,
  cancelKiteGtt,
  cancelKiteOrder,
  createKiteAlert,
  createKiteGtt,
  defaultKitePaper,
  loadKitePaper,
  modifyKiteOrder,
  placeKiteOrder,
  portfolioSnapshot,
  saveKitePaper,
  settleKitePaper,
} from './kitePaper';

function assert(cond: unknown, message: string): asserts cond {
  if (!cond) throw new Error(message);
}

async function main(): Promise<void> {
  // Storage round-trip
  const rows = new Map<string, string>();
  const storage = {
    getItem: (key: string) => rows.get(key) ?? null,
    setItem: (key: string, value: string) => {
      rows.set(key, value);
    },
  };
  const fresh = defaultKitePaper();
  assert(fresh.cash === 1_000_000, 'starts with paper capital');
  const saved = { ...fresh, cash: 950_000, theme: 'midnight' };
  saveKitePaper(saved, storage);
  const loaded = loadKitePaper(storage);
  assert(loaded.cash === 950_000 && loaded.theme === 'midnight', 'stores and reloads paper state');
  assert(loadKitePaper({ getItem: () => '{bad', setItem: () => {} }).cash === 1_000_000, 'corrupt storage falls back');

  // Market buy fills at the live quote and records a holding
  const buy = placeKiteOrder(fresh, { symbol: 'INFY', side: 'BUY', qty: 10, orderType: 'MARKET', product: 'CNC' }, 1500, 1000);
  assert(!buy.error && buy.order.status === 'COMPLETE' && buy.trade?.price === 1500, 'market buy fills');
  assert(buy.state.cash === 985_000 && buy.state.holdings.INFY?.qty === 10, 'buy updates cash and holding');

  // Insufficient funds rejects and records a rejected order
  const huge = placeKiteOrder(fresh, { symbol: 'INFY', side: 'BUY', qty: 1000, orderType: 'MARKET', product: 'CNC' }, 1500, 1001);
  assert(Boolean(huge.error) && huge.order.status === 'REJECTED' && huge.state.cash === 1_000_000, 'insufficient cash rejects');

  // CNC sell cannot exceed holdings; a valid sell realises P&L
  const badSell = placeKiteOrder(buy.state, { symbol: 'INFY', side: 'SELL', qty: 11, orderType: 'MARKET', product: 'CNC' }, 1600, 1002);
  assert(Boolean(badSell.error) && badSell.order.status === 'REJECTED', 'delivery sell checks holdings');
  const sell = placeKiteOrder(buy.state, { symbol: 'INFY', side: 'SELL', qty: 4, orderType: 'MARKET', product: 'CNC' }, 1600, 1003);
  assert(!sell.error && sell.state.holdings.INFY?.qty === 6 && sell.state.realizedPnl === 400, 'sell realises P&L');

  // Limit order open -> modify -> cancel -> settle fill
  const limit = placeKiteOrder(fresh, { symbol: 'TCS', side: 'BUY', qty: 2, orderType: 'LIMIT', limitPrice: 3800, product: 'CNC' }, 3900, 1004);
  assert(limit.order.status === 'OPEN', 'unmarketable limit stays open');
  const limitId = limit.order.id;
  const modified = modifyKiteOrder(limit.state, limitId, { limitPrice: 3920 }, 3900, 1005);
  assert(!('error' in modified) && modified.order.status === 'COMPLETE' && modified.trade?.price === 3900, 'modify to marketable fills');
  const limit2 = placeKiteOrder(fresh, { symbol: 'TCS', side: 'BUY', qty: 1, orderType: 'LIMIT', limitPrice: 3500, product: 'CNC' }, 3900, 1006);
  const cancelled = cancelKiteOrder(limit2.state, limit2.order.id, 1007);
  assert(!cancelled.error && cancelled.state.orders[0].status === 'CANCELLED', 'cancel open order');
  const settled = settleKitePaper(limit2.state, { TCS: { price: 3490 } }, 1008);
  assert(settled.changed && settled.state.orders.find((o) => o.id === limit2.order.id)?.status === 'COMPLETE', 'settle fills resting limit');
  const snapshot = portfolioSnapshot(settled.state, { TCS: { price: 3550 } });
  assert(snapshot.holdings.length === 1 && snapshot.holdings[0].pnl === 60, 'portfolio marks holdings to market');
  assert(snapshot.marginsAvailable <= snapshot.cash, 'margins never exceed cash');

  // MIS short position
  const short = placeKiteOrder(fresh, { symbol: 'INFY', side: 'SELL', qty: 5, orderType: 'MARKET', product: 'MIS' }, 1500, 1100);
  assert(!short.error && short.state.positions.INFY?.qty === -5, 'MIS allows short');
  const cover = placeKiteOrder(short.state, { symbol: 'INFY', side: 'BUY', qty: 5, orderType: 'MARKET', product: 'MIS' }, 1450, 1101);
  assert(!cover.error && !cover.state.positions.INFY && cover.state.realizedPnl === 250, 'MIS cover realises P&L');

  // GTT triggers into a paper order
  const gtt = createKiteGtt(fresh, { symbol: 'INFY', side: 'BUY', qty: 1, triggerPrice: 1400, limitPrice: null, product: 'CNC' }, 1200);
  assert(gtt.gtt && gtt.state.gtts[0].status === 'ACTIVE', 'creates GTT');
  const gttSettled = settleKitePaper(gtt.state, { INFY: { price: 1395 } }, 1201);
  assert(gttSettled.changed && gttSettled.state.gtts[0].status === 'TRIGGERED', 'GTT triggers');
  assert(gttSettled.state.orders[0].source === 'gtt' && gttSettled.state.orders[0].status === 'COMPLETE', 'GTT places an order');
  const cancelGttRes = cancelKiteGtt(createKiteGtt(fresh, { symbol: 'INFY', side: 'SELL', qty: 1, triggerPrice: 1600 }).state, 'G1', 1202);
  assert(!cancelGttRes.error && cancelGttRes.state.gtts[0].status === 'CANCELLED', 'cancel GTT');

  // Price alert and ATO
  const alert = createKiteAlert(fresh, { symbol: 'INFY', condition: 'above', price: 1600, note: 'breakout' }, 1300);
  assert(alert.alert && alert.state.alerts[0].status === 'ACTIVE', 'creates alert');
  const alertSettled = settleKitePaper(alert.state, { INFY: { price: 1605 } }, 1301);
  assert(alertSettled.changed && alertSettled.state.alerts[0].status === 'TRIGGERED', 'alert triggers');
  const ato = createKiteAlert(fresh, { symbol: 'INFY', condition: 'below', price: 1400, orderSide: 'BUY', orderQty: 1 }, 1310);
  const atoSettled = settleKitePaper(ato.state, { INFY: { price: 1395 } }, 1311);
  assert(atoSettled.changed && atoSettled.state.orders.length === 1 && atoSettled.state.alerts[0].orderId === atoSettled.state.orders[0].id, 'alert triggers order');
  const cancelAlertRes = cancelKiteAlert(createKiteAlert(fresh, { symbol: 'INFY', condition: 'above', price: 1700 }).state, 'A1', 1312);
  assert(!cancelAlertRes.error && cancelAlertRes.state.alerts[0].status === 'CANCELLED', 'cancel alert');

  // Notes and local watchlists
  const note = addKiteNote(fresh, 'watch results', 1400);
  assert(note.note?.text === 'watch results' && note.state.notes.length === 1, 'adds note');
  const wl = addToLocalWatchlist(note.state, 'swings', 'TCS', 1401);
  assert(wl.added && wl.state.watchlists.swings?.includes('TCS'), 'adds local watchlist symbol');

  console.log('kitePaper tests passed');
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
