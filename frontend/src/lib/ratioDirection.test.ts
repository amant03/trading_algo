import assert from 'node:assert/strict';
import { ratioDirectionOf, withRatioDirection, withTechnicalDirection } from './ratioDirection.ts';
import { techInfoFor } from './techInfo.ts';

assert.equal(ratioDirectionOf('ROE'), 'higher');
assert.equal(ratioDirectionOf('P/E'), 'lower');
assert.equal(ratioDirectionOf('Debt to Equity'), 'lower');
assert.equal(ratioDirectionOf('Market Cap'), 'context');
assert.equal(ratioDirectionOf('Gross NPA'), 'lower');
assert.equal(ratioDirectionOf('Interest Coverage Ratio'), 'higher');
assert.equal(ratioDirectionOf('Net Mar'), 'higher');
assert.equal(ratioDirectionOf('Op Mar'), 'higher');
assert.equal(ratioDirectionOf('Cur Ratio'), 'higher');
assert.equal(ratioDirectionOf('Rev Gth'), 'higher');
assert.equal(ratioDirectionOf('Mkt Cap / Sales'), 'lower');
assert.equal(ratioDirectionOf('Sales & Margin'), 'higher');

const roe = withRatioDirection('Net profit divided by shareholders equity.', 'ROE');
assert.match(roe, /higher is better/i);
const pe = withRatioDirection('Price divided by earnings per share.', 'P/E');
assert.match(pe, /lower is better/i);
const mcap = withRatioDirection('Market price for the whole company.', 'Market Cap');
assert.match(mcap, /neither higher nor lower is automatically better/i);

// Existing explicit direction in a tooltip is not duplicated.
const npa = withRatioDirection('Gross non-performing assets. Lower is better for a bank.', 'Gross NPA');
assert.equal(npa, 'Gross non-performing assets. Lower is better for a bank.');

const rsi = techInfoFor('RSI (14)') ?? '';
assert.match(rsi, /neither higher nor lower is automatically better/i);
const adx = techInfoFor('ADX (14)') ?? '';
assert.match(adx, /higher is better/i);
const atr = withTechnicalDirection('Volatility ruler.', 'ATR');
assert.match(atr, /lower is generally better/i);

console.log('ratio direction: ok');
