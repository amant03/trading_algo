import { withTechnicalDirection } from './ratioDirection';

/**
 * Plain-language explanations for technical indicators, shown by the small
 * "i" button next to each labelled value (InfoTip). Keys are matched from
 * the label text sites already render ("RSI (14)", "MACD (12,26,9)",
 * "Price vs SMA50", "EMA (10)", …), so every surface stays in sync with
 * one dictionary instead of copying strings per component.
 */

const RSI =
  'Momentum speedometer on a 0–100 scale, based on the last 14 days. Above 70: buyers have pushed hard and a pullback is more likely. Below 30: sellers have pushed hard and a bounce is possible. Between 30 and 70 is the normal middle zone.';
const STOCH_RSI =
  'RSI run through RSI again, so it reacts faster and exaggerates extremes. Near 0 or 100 the move is stretched. It whipsaws more than plain RSI, so confirm with the price direction before acting on it.';
const STOCHASTIC =
  'Where today’s price sits inside its recent high–low range, on a 0–100 scale. Above 80 is stretched high, below 20 is stretched low. The %D line is a smoothed copy of %K: %K crossing above %D leans buy, crossing below leans sell.';
const MACD =
  'The gap between a fast (12-day) and a slow (26-day) smoothed price line. MACD above its signal line means short-term momentum is up; crossing below means momentum has turned down. A bigger gap means a stronger move.';
const BOLLINGER =
  'Where the price sits between its lower and upper Bollinger bands — a 20-day average plus or minus two typical swings. 50% is mid-band. Above 100% the price is riding above the top band (stretched), below 0% it has fallen under the bottom band (stretched low).';
const CCI =
  'How far the price has stretched from its 20-day average, measured in typical swings. Above +100 is stretched up, below −100 is stretched down. The usual signal is price crossing back in from an extreme.';
const ADX =
  'Trend strength on a 0–100 scale. It says how strong the trend is, not which way it points. Above 25 means a real trend; below 20 means choppy sideways trading where trend signals mislead. +DI above −DI means buyers lead, the other way means sellers lead.';
const AWESOME =
  'The difference between two smoothed price averages (5 bars vs 34 bars). Above zero: short-term momentum is up. Below zero: it is down. Watch for flips across zero.';
const MOMENTUM =
  'How much the price changed over the last few bars, shown as a percentage. Positive and rising means momentum is building; negative means sellers are in control. It measures speed, not whether the move will last.';
const WILLIAMS =
  'Where the price sits in its 14-day high–low range, scaled from 0 (at the top) to −100 (at the bottom). Above −20 is stretched high; below −80 is stretched low.';
const BULL_BEAR =
  'The gap between the price and a 13-day exponential average. Positive: buyers are paying up. Negative: sellers are in charge. A wider gap means more pressure.';
const ULTIMATE =
  'Blends buying pressure over 7, 14 and 28 bars into one 0–100 score, so it is less jumpy than RSI. Above 70 is stretched high, below 30 is stretched low, and the middle is neutral.';
const ATR_TEXT =
  'Average size of a day’s high–low swing over 14 days — a volatility ruler in rupees, not a buy or sell signal. Bigger ATR means wilder swings: use smaller positions and wider stops. Compare ATR with the price to judge risk.';
const SUPERTREND =
  'A trend line that trails the price by a volatility-scaled distance. Price above it: uptrend mode. Price below it: downtrend mode. It flips only after a close through the line.';
const VWAP =
  'Average price paid per share over the chosen range, weighted by volume — roughly what the average buyer in this window paid. Price above VWAP: buyers are winning this window. Below it: sellers are.';
const VWMA =
  'A moving average that weights days with more volume more heavily, so busy days move the line most. Price above it leans bullish; below it leans bearish.';
const SMA =
  'Simple moving average: the average closing price over the last N days, drawn as one smooth line. Price above it means the recent trend is up. Longer windows (50, 200 days) describe bigger trends.';
const EMA =
  'Exponential moving average: like a simple average, but recent days count more, so it reacts faster to new prices. Price above the EMA leans bullish, below it leans bearish. Faster than SMA, but noisier too.';
const SMA_CROSS =
  'Compares a short-window average with a longer one. Short above long: the recent trend is stronger than the older trend (bullish). Short below long: the recent trend has turned down (bearish).';
const SMA_TREND =
  'SMA50 is the 50-day average price and SMA200 the 200-day. Price above both means a long-term uptrend. SMA50 above SMA200 means buyers are in control; the reverse order means a downtrend.';
const ICHIMOKU =
  'A five-line trend system drawn on one chart. Price above the cloud leans bullish, below it leans bearish, and the cloud edge acts as support or resistance. The value here is the 52-bar baseline used for its signal.';
const HULL =
  'A smoothed moving average built to follow trends with very little lag. Price above the Hull line leans bullish; below it leans bearish. It turns faster than a plain average.';
const VOLUME =
  'Shares traded in the latest bar compared with the average bar. Around 1× is normal. 1.5× or more on an up day confirms buyers showed up; heavy volume on a down day confirms sellers. Under 0.6× means thin, easily reversed trading.';

/** Ordered rules — first match wins, so specific labels come first. */
const RULES: [RegExp, string][] = [
  [/^stochastic rsi\b/, STOCH_RSI],
  [/^rsi\b/, RSI],
  [/^stochastic\b/, STOCHASTIC],
  [/^macd\b/, MACD],
  [/^bollinger\b|^bands\b/, BOLLINGER],
  [/^cci\b/, CCI],
  [/^adx\b/, ADX],
  [/^awesome oscillator\b/, AWESOME],
  [/^williams/, WILLIAMS],
  [/^bull bear power\b/, BULL_BEAR],
  [/^ultimate oscillator\b/, ULTIMATE],
  [/^momentum\b/, MOMENTUM],
  [/^atr\b/, ATR_TEXT],
  [/^supertrend\b/, SUPERTREND],
  [/^anchored vwap\b|^vwap\b/, VWAP],
  [/^vwma\b/, VWMA],
  [/^ichimoku\b/, ICHIMOKU],
  [/^hull\b/, HULL],
  [/^trend\b/, SMA_TREND],
  [/sma\d+ vs sma\d+/, SMA_CROSS],
  [/^volume\b/, VOLUME],
  [/ema/, EMA],
  [/sma/, SMA],
];

export function techInfoFor(label: string): string | undefined {
  const key = label.toLowerCase().replace(/\s+/g, ' ').trim();
  for (const [pattern, text] of RULES) {
    if (pattern.test(key)) return withTechnicalDirection(text, label);
  }
  return undefined;
}
