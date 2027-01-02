export type GlobalClass = 'crypto' | 'bullion' | 'forex' | 'commodity' | 'index' | 'stock' | 'etf';

export interface GlobalAsset {
  symbol: string;
  name: string;
  className: GlobalClass;
  exchange: string;
  aliases: string[];
}

export const GLOBAL_CLASS_LABEL: Record<GlobalClass, string> = {
  crypto: 'Crypto',
  bullion: 'Bullion',
  forex: 'Forex',
  commodity: 'Commodity',
  index: 'Index',
  stock: 'Global stock',
  etf: 'ETF',
};

/** Curated majors for instant search. Any other Yahoo-listed instrument still
 *  resolves through the search API and gets the same asset page. */
export const GLOBAL_ASSETS: GlobalAsset[] = [
  { symbol: 'BTC-USD', name: 'Bitcoin', className: 'crypto', exchange: 'Crypto', aliases: ['btc', 'bitcoin', 'xbt'] },
  { symbol: 'ETH-USD', name: 'Ethereum', className: 'crypto', exchange: 'Crypto', aliases: ['eth', 'ether'] },
  { symbol: 'SOL-USD', name: 'Solana', className: 'crypto', exchange: 'Crypto', aliases: ['sol'] },
  { symbol: 'XRP-USD', name: 'XRP', className: 'crypto', exchange: 'Crypto', aliases: ['ripple'] },
  { symbol: 'BNB-USD', name: 'BNB', className: 'crypto', exchange: 'Crypto', aliases: ['binance coin'] },
  { symbol: 'DOGE-USD', name: 'Dogecoin', className: 'crypto', exchange: 'Crypto', aliases: ['doge'] },
  { symbol: 'ADA-USD', name: 'Cardano', className: 'crypto', exchange: 'Crypto', aliases: ['ada'] },
  { symbol: 'AVAX-USD', name: 'Avalanche', className: 'crypto', exchange: 'Crypto', aliases: ['avax'] },
  { symbol: 'LINK-USD', name: 'Chainlink', className: 'crypto', exchange: 'Crypto', aliases: ['link'] },
  { symbol: 'LTC-USD', name: 'Litecoin', className: 'crypto', exchange: 'Crypto', aliases: ['ltc'] },

  { symbol: 'GC=F', name: 'Gold Futures', className: 'bullion', exchange: 'COMEX', aliases: ['gold', 'xau', 'bullion', 'sona'] },
  { symbol: 'SI=F', name: 'Silver Futures', className: 'bullion', exchange: 'COMEX', aliases: ['silver', 'xag', 'chandi'] },
  { symbol: 'PL=F', name: 'Platinum Futures', className: 'bullion', exchange: 'NYMEX', aliases: ['platinum'] },

  { symbol: 'USDINR=X', name: 'USD / INR', className: 'forex', exchange: 'FX', aliases: ['usd inr', 'dollar rupee', 'usdinr', 'dollar'] },
  { symbol: 'EURINR=X', name: 'EUR / INR', className: 'forex', exchange: 'FX', aliases: ['eur inr', 'euro rupee'] },
  { symbol: 'GBPINR=X', name: 'GBP / INR', className: 'forex', exchange: 'FX', aliases: ['gbp inr', 'pound rupee'] },
  { symbol: 'JPYINR=X', name: 'JPY / INR', className: 'forex', exchange: 'FX', aliases: ['jpy inr', 'yen rupee'] },
  { symbol: 'EURUSD=X', name: 'EUR / USD', className: 'forex', exchange: 'FX', aliases: ['eur usd', 'euro dollar'] },
  { symbol: 'GBPUSD=X', name: 'GBP / USD', className: 'forex', exchange: 'FX', aliases: ['gbp usd', 'cable'] },
  { symbol: 'USDJPY=X', name: 'USD / JPY', className: 'forex', exchange: 'FX', aliases: ['usd jpy', 'dollar yen'] },
  { symbol: 'DX-Y.NYB', name: 'US Dollar Index', className: 'forex', exchange: 'ICE', aliases: ['dxy', 'dollar index'] },

  { symbol: 'CL=F', name: 'Crude Oil (WTI)', className: 'commodity', exchange: 'NYMEX', aliases: ['crude', 'oil', 'wti'] },
  { symbol: 'NG=F', name: 'Natural Gas', className: 'commodity', exchange: 'NYMEX', aliases: ['gas', 'natgas'] },
  { symbol: 'HG=F', name: 'Copper Futures', className: 'commodity', exchange: 'COMEX', aliases: ['copper'] },

  { symbol: '^NSEI', name: 'Nifty 50', className: 'index', exchange: 'NSE', aliases: ['nifty', 'nifty50'] },
  { symbol: '^NSEBANK', name: 'Bank Nifty', className: 'index', exchange: 'NSE', aliases: ['banknifty', 'bank nifty'] },
  { symbol: '^BSESN', name: 'BSE Sensex', className: 'index', exchange: 'BSE', aliases: ['sensex'] },
  { symbol: '^GSPC', name: 'S&P 500', className: 'index', exchange: 'US', aliases: ['sp500', 's&p', 'spx'] },
  { symbol: '^IXIC', name: 'Nasdaq Composite', className: 'index', exchange: 'US', aliases: ['nasdaq'] },
  { symbol: '^DJI', name: 'Dow Jones', className: 'index', exchange: 'US', aliases: ['dow'] },
  { symbol: '^GDAXI', name: 'DAX', className: 'index', exchange: 'DE', aliases: ['dax', 'germany'] },

  { symbol: 'AAPL', name: 'Apple', className: 'stock', exchange: 'NASDAQ', aliases: ['apple inc'] },
  { symbol: 'MSFT', name: 'Microsoft', className: 'stock', exchange: 'NASDAQ', aliases: ['microsoft corp'] },
  { symbol: 'NVDA', name: 'NVIDIA', className: 'stock', exchange: 'NASDAQ', aliases: ['nvidia corp'] },
  { symbol: 'TSLA', name: 'Tesla', className: 'stock', exchange: 'NASDAQ', aliases: ['tesla motors'] },
  { symbol: 'AMZN', name: 'Amazon', className: 'stock', exchange: 'NASDAQ', aliases: ['amazon.com'] },
  { symbol: 'GOOGL', name: 'Alphabet', className: 'stock', exchange: 'NASDAQ', aliases: ['google'] },
  { symbol: 'META', name: 'Meta Platforms', className: 'stock', exchange: 'NASDAQ', aliases: ['facebook'] },
  { symbol: 'SPY', name: 'SPDR S&P 500 ETF', className: 'etf', exchange: 'NYSE', aliases: ['spy etf'] },
  { symbol: 'QQQ', name: 'Invesco QQQ', className: 'etf', exchange: 'NASDAQ', aliases: ['qqq etf', 'nasdaq 100 etf'] },
];

export function curatedAsset(symbol: string): GlobalAsset | undefined {
  const key = symbol.trim().toUpperCase();
  return GLOBAL_ASSETS.find((asset) => asset.symbol.toUpperCase() === key);
}

/** URL segment for a global asset. Yahoo symbols contain `=`, `^` and `-`. */
export function assetPath(symbol: string): string {
  return `/asset/${encodeURIComponent(symbol)}`;
}

export function assetClassLabel(className: string | null | undefined): string {
  if (className && className in GLOBAL_CLASS_LABEL) {
    return GLOBAL_CLASS_LABEL[className as GlobalClass];
  }
  return className ?? 'Market';
}

export function looksGlobalSymbol(symbol: string): boolean {
  const key = symbol.trim();
  return curatedAsset(key) !== undefined || /[-=^]/.test(key);
}
