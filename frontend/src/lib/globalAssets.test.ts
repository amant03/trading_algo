import {
  assetClassLabel,
  assetPath,
  curatedAsset,
  looksGlobalSymbol,
} from './globalAssets';

function assert(cond: unknown, message: string): asserts cond {
  if (!cond) throw new Error(message);
}

assert(curatedAsset('GC=F')?.className === 'bullion', 'gold futures should be bullion');
assert(curatedAsset('BTC-USD')?.name === 'Bitcoin', 'BTC should resolve to Bitcoin');
assert(curatedAsset('USDINR=X')?.className === 'forex', 'USD/INR should be forex');
assert(assetPath('BTC-USD') === '/asset/BTC-USD', 'asset path should keep the Yahoo symbol');
assert(assetPath('USDINR=X') === '/asset/USDINR%3DX', 'asset path should encode =');
assert(assetClassLabel('crypto') === 'Crypto', 'class label');
assert(looksGlobalSymbol('GC=F'), 'gold futures look global');
assert(looksGlobalSymbol('USDINR=X'), 'USD/INR looks global');
assert(!looksGlobalSymbol('TCS'), 'a plain NSE ticker is not global');

console.log('globalAssets ok');
