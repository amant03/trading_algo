// Indian equity cost model for the paper books.
//
// Paper P&L is only meaningful if it pays the same statutory and broker charges
// a real retail order does. These are the standard discount-broker rates for
// NSE equity (Zerodha/Angel One/Upstox-like tariff sheet, checked Dec 2026):
//
//   Intraday (MIS)
//     brokerage : min(₹20, 0.03% of turnover) per executed order
//     STT       : 0.025% on the SELL turnover
//     stamp     : 0.003% on the BUY turnover
//     exchange  : 0.00297% of turnover (both sides)
//     SEBI      : 0.0001% of turnover (both sides)
//     GST       : 18% on (brokerage + exchange + SEBI)
//
//   Delivery (CNC, used by the swing/trend books)
//     brokerage : ₹0 (discount broker)
//     STT       : 0.1% on both BUY and SELL turnover
//     stamp     : 0.015% on the BUY turnover
//     exchange / SEBI / GST: same as intraday
//     DP charge : ₹15.34 per scrip on delivery SELL (per day)
//
// Market impact, bid-ask spread and freeze/circuit limits are modelled
// separately via slippage in the trading engine. Rates are env-overridable so
// the model can follow a broker's published tariff sheet without code edits.

const num = (v: string | undefined, fallback: number): number => {
  const n = Number(v);
  return Number.isFinite(n) && n >= 0 ? n : fallback;
};

const RATES = {
  intradayBrokerageRate: num(process.env.IND_COST_INTRADAY_BROKERAGE_RATE, 0.0003),
  intradayBrokerageCap: num(process.env.IND_COST_INTRADAY_BROKERAGE_CAP, 20),
  deliveryBrokerageRate: num(process.env.IND_COST_DELIVERY_BROKERAGE_RATE, 0),
  deliveryBrokerageCap: num(process.env.IND_COST_DELIVERY_BROKERAGE_CAP, 20),
  sttIntradaySell: num(process.env.IND_COST_STT_INTRADAY_SELL, 0.00025),
  sttDelivery: num(process.env.IND_COST_STT_DELIVERY, 0.001),
  stampIntradayBuy: num(process.env.IND_COST_STAMP_INTRADAY_BUY, 0.00003),
  stampDeliveryBuy: num(process.env.IND_COST_STAMP_DELIVERY_BUY, 0.00015),
  exchangeTxn: num(process.env.IND_COST_EXCHANGE_TXN, 0.0000297),
  sebi: num(process.env.IND_COST_SEBI, 0.000001),
  gst: num(process.env.IND_COST_GST, 0.18),
  dp: num(process.env.IND_COST_DP, 15.34),
};

export type ProductType = 'intraday' | 'delivery';
export type Side = 'BUY' | 'SELL';

export interface ChargeBreakdown {
  brokerage: number;
  stt: number;
  stamp: number;
  exchange: number;
  sebi: number;
  gst: number;
  dp: number;
  total: number;
}

const r2 = (n: number): number => Math.round(n * 100) / 100;

/** Charges for one executed leg (one order). */
export function legCharges(o: { side: Side; price: number; qty: number; product: ProductType }): ChargeBreakdown {
  const turnover = Math.max(0, o.price * Math.max(0, o.qty));
  if (!(turnover > 0)) {
    return { brokerage: 0, stt: 0, stamp: 0, exchange: 0, sebi: 0, gst: 0, dp: 0, total: 0 };
  }
  const intraday = o.product === 'intraday';
  const brokerage = intraday
    ? Math.min(RATES.intradayBrokerageCap, turnover * RATES.intradayBrokerageRate)
    : Math.min(RATES.deliveryBrokerageCap, turnover * RATES.deliveryBrokerageRate);
  const stt = intraday
    ? o.side === 'SELL'
      ? turnover * RATES.sttIntradaySell
      : 0
    : turnover * RATES.sttDelivery;
  const stamp = o.side === 'BUY' ? turnover * (intraday ? RATES.stampIntradayBuy : RATES.stampDeliveryBuy) : 0;
  const exchange = turnover * RATES.exchangeTxn;
  const sebi = turnover * RATES.sebi;
  const gst = (brokerage + exchange + sebi) * RATES.gst;
  const dp = !intraday && o.side === 'SELL' ? RATES.dp : 0;
  const total = r2(brokerage + stt + stamp + exchange + sebi + gst + dp);
  return {
    brokerage: r2(brokerage),
    stt: r2(stt),
    stamp: r2(stamp),
    exchange: r2(exchange),
    sebi: r2(sebi),
    gst: r2(gst),
    dp: r2(dp),
    total,
  };
}

/** Total charges for a full round trip (entry leg + exit leg). */
export function roundTripCharges(o: {
  entryPrice: number;
  exitPrice: number;
  qty: number;
  dir: 1 | -1;
  product: ProductType;
}): number {
  const entrySide: Side = o.dir > 0 ? 'BUY' : 'SELL';
  const exitSide: Side = o.dir > 0 ? 'SELL' : 'BUY';
  const entry = legCharges({ side: entrySide, price: o.entryPrice, qty: o.qty, product: o.product });
  const exit = legCharges({ side: exitSide, price: o.exitPrice, qty: o.qty, product: o.product });
  return r2(entry.total + exit.total);
}

export const PRODUCT_COST_NOTE =
  'Simulated fills include 0.05% slippage/side plus Indian equity charges: intraday brokerage min(0.03%, ₹20)/leg, STT 0.025% sell; delivery STT 0.1% both sides and ₹15.34 DP on sell; stamp duty, NSE exchange fee, SEBI fee and 18% GST. Market impact, freeze quantity and circuit limits are not modelled.';

export { RATES as INDIAN_COST_RATES };
