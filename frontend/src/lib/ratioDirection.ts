/** Direction-of-better guidance for ratio info popovers. Every "i" tooltip on
 *  a stock ratio should tell the reader whether a higher or lower reading is
 *  better, instead of leaving the number open to misinterpretation. */

export type RatioDirection = 'higher' | 'lower' | 'context';

function normalize(label: string): string {
  return label
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/%/g, ' ')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

/** Classify a ratio label into higher-is-better, lower-is-better or context. */
export function ratioDirectionOf(label: string): RatioDirection {
  const k = normalize(label);
  if (!k) return 'context';

  // Explicit context / no universal better direction.
  if (/^(market cap|mkt cap|market capitali[sz]ation|enterprise value|ev|face value|no of shares|number of shares|shares outstanding|cash|cash equivalents|debt|borrowings|advances|deposits|fii holding|fii|dii holding|dii|government holding|public holding|shareholders|graham number|price)$/.test(k)) {
    return 'context';
  }
  if (/\b(rsi|stochastic|bollinger|cci|williams|ultimate oscillator|promoter pledge|pledge)\b/.test(k)) {
    return /pledge/.test(k) ? 'lower' : 'context';
  }

  // Valuation and leverage: lower is generally better (cheaper / safer).
  if (/(^| )(p e|pe|price to earning|price earnings|p b|pb|price to book|p s|ps|price to sales|peg|price earnings growth|ev ebitda|ev to ebitda|enterprise value to ebitda|price to cash flow|mcap sales|market cap to sales|market cap sales|mkt cap sales|mkt cap to sales|debt to equity|debt equity|d e|debt ebitda|net debt|interest cost|beta|gross npa|net npa|npa|nnpa|gnpa|receivable days|inventory days|debtor days|creditor days|payable days|working capital days|cash conversion cycle|sla)( |$)/.test(` ${k} `)) {
    return 'lower';
  }
  if (/^(debt|borrowings|total debt|long term debt|short term debt)$/.test(k)) return 'lower';

  // Profitability, growth, liquidity and returns: higher is generally better.
  if (/(^| )(roe|roce|roa|ronw|return on equity|return on capital employed|return on assets|return on net worth|net margin|net mar|operating margin|operating mar|op mar|opm|gross margin|gross mar|ebitda margin|pat margin|profit margin|profit mar|margins?|sales growth|revenue growth|rev gth|profit growth|earnings growth|eps growth|growth|eps|earnings per share|book value|bv|bv sh|bvps|current ratio|cur ratio|quick ratio|qk ratio|acid test|interest cover|interest coverage|interest coverage ratio|icr|cfo pat|cfo to pat|operating cash flow|cash conversion|dividend yield|div yield|div yld|dividend payout|payout ratio|casa|net interest margin|nim|capital adequacy|car|promoter holding|promoter|graham number)( |$)/.test(` ${k} `)) {
    return 'higher';
  }
  return 'context';
}

export function ratioDirectionSentence(label: string): string {
  const k = normalize(label);
  if (/(^| )(rsi|rsi 14|14 day rsi)( |$)/.test(k)) {
    return 'Direction: neither higher nor lower is automatically better — above 70 is overbought and below 30 is oversold.';
  }
  if (/\bbeta\b/.test(k)) {
    return 'Direction: lower is generally better for stability; higher means bigger swings versus the market.';
  }
  if (/dividend yield|div yield|div yld/.test(k)) {
    return 'Direction: higher is better for income, though a very high yield can signal payout risk.';
  }
  if (/promoter holding/.test(k) || /(?:^| )promoter$/.test(k)) {
    return 'Direction: higher is generally better here — more promoter skin in the game aligns insiders with shareholders.';
  }
  if (/^graham number$/.test(k)) {
    return 'Direction: a higher Graham number is better only when the share price trades below it; the gap to price matters most.';
  }
  if (/^(market cap|mkt cap|enterprise value|face value|no of shares|number of shares|cash|cash equivalents)$/.test(k)) {
    return 'Direction: neither higher nor lower is automatically better — compare it with the business size, earnings and history.';
  }
  const dir = ratioDirectionOf(label);
  if (dir === 'higher') return 'Direction: higher is better for this ratio (all else equal).';
  if (dir === 'lower') return 'Direction: lower is better for this ratio (all else equal).';
  return 'Direction: neither higher nor lower is automatically better — judge it against the business and its peers.';
}

/** Append the direction sentence unless the text already states one. */
export function withRatioDirection(text: string, label: string): string {
  const body = text.trim();
  if (!body) return body;
  if (/\b(higher|lower) is (?:generally )?better\b|neither higher nor lower is automatically better/i.test(body)) {
    return body;
  }
  return `${body} ${ratioDirectionSentence(label)}`;
}

/** Direction suffix for technical-indicator InfoTips. Technical readings are
 *  mostly relative (price vs line, stretched vs neutral), not simply "higher". */
export function withTechnicalDirection(text: string, label: string): string {
  const body = text.trim();
  if (!body) return body;
  if (/\b(higher|lower) is (?:generally )?better\b|neither higher nor lower is automatically better/i.test(body)) {
    return body;
  }
  const key = normalize(label);
  if (/^(adx)\b/.test(key)) {
    return `${body} Direction: higher is better for trend strength (above 25); lower means a choppy, directionless market.`;
  }
  if (/^(atr)\b/.test(key)) {
    return `${body} Direction: lower is generally better for stability; higher means more volatility and risk.`;
  }
  if (/^(volume)\b/.test(key)) {
    return `${body} Direction: higher volume is better when it confirms a move; very low volume is weaker.`;
  }
  if (/^(rsi|stochastic|stochastic rsi|bollinger|cci|williams|ultimate oscillator)\b/.test(key)) {
    return `${body} Direction: neither higher nor lower is automatically better — extreme high readings are overbought and extreme low readings oversold.`;
  }
  if (/^(macd|awesome oscillator|momentum|bull bear power)\b/.test(key)) {
    return `${body} Direction: a higher (positive/rising) reading is better for buyers; a lower (negative/falling) reading is weaker.`;
  }
  if (/(sma|ema|vwap|vwma|ichimoku|hull|supertrend|trend)/.test(key)) {
    return `${body} Direction: price above the line (a higher price relative to it) is better/bullish; price below is weaker/bearish.`;
  }
  return `${body} Direction: neither higher nor lower is automatically better; read it with trend and price context.`;
}
