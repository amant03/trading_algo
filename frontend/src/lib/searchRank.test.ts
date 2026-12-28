import { rankSearch, type SearchCandidate } from './searchRank';

function assert(cond: unknown, message: string): asserts cond {
  if (!cond) throw new Error(message);
}

const rows: SearchCandidate[] = [
  { symbol: 'TMCV', name: 'Tata Motors Limited', series: 'EQ', mktCap: 100 },
  { symbol: 'TMPV', name: 'Tata Motors Passenger Vehicles Limited', series: 'EQ', mktCap: 80 },
  { symbol: 'TATASTEEL', name: 'Tata Steel Limited', series: 'EQ', mktCap: 200 },
  { symbol: 'SBIN', name: 'State Bank of India', series: 'EQ', mktCap: 500 },
  { symbol: 'SBILIFE', name: 'SBI Life Insurance Company Limited', series: 'EQ', mktCap: 100 },
  { symbol: 'SBIBPB', name: 'SBI Mutual Fund', series: 'B', mktCap: 9_999 },
  { symbol: 'HDFCBANK', name: 'HDFC Bank Limited', series: 'EQ', mktCap: 900 },
  { symbol: 'HDFCLOWVOL', name: 'HDFC Mutual Fund', series: 'B', mktCap: 5_000 },
  { symbol: 'RELIANCE', name: 'Reliance Industries Limited', series: 'EQ', mktCap: 1_000 },
  { symbol: 'BANKBEES', name: 'Reliance Mutual Fund-Permitted', series: 'B', mktCap: 500 },
  { symbol: 'RPOWER', name: 'Reliance Power Limited', series: 'EQ', mktCap: 30 },
  { symbol: 'ITC', name: 'ITC Limited', series: 'EQ', mktCap: 400 },
  { symbol: 'ITCHOTELS', name: 'ITC Hotels Limited', series: 'EQ', mktCap: 40 },
  { symbol: 'NITCO', name: 'Nitco Limited', series: 'EQ', mktCap: 1 },
  { symbol: 'INFY', name: 'Infosys Limited', series: 'EQ', mktCap: 300 },
  { symbol: 'BHARTIARTL', name: 'Bharti Airtel Limited', series: 'EQ', mktCap: 800 },
  { symbol: 'ETERNAL', name: 'ETERNAL LIMITED', series: 'EQ', mktCap: 200 },
  { symbol: 'IDEA', name: 'Vodafone Idea Limited', series: 'EQ', mktCap: 50 },
  { symbol: 'ASIANPAINT', name: 'Asian Paints Limited', series: 'EQ', mktCap: 70 },
  { symbol: 'TATAMOTORS', name: 'Tata Motors Ltd', series: 'EQ', mktCap: 10 },
];

function symbols(query: string): string[] {
  return rankSearch(rows, query).map((r) => r.symbol);
}

const tata = symbols('tata motors');
assert(tata[0] === 'TMCV' && tata[1] === 'TMPV', `tata motors should open the two Tata Motors listings, got ${tata.join(',')}`);
assert(!tata.includes('TATASTEEL'), 'tata motors must not return Tata Steel');
assert(tata.indexOf('TATAMOTORS') > tata.indexOf('TMPV'), 'a spaced name must not exact-match the old concatenated ticker ahead of the live listings');

assert(symbols('state bank')[0] === 'SBIN', 'state bank should open State Bank of India');
assert(symbols('hdfc bank')[0] === 'HDFCBANK', 'hdfc bank should open HDFC Bank');
const hdfc = symbols('hdfc');
assert(hdfc[0] === 'HDFCBANK', 'hdfc should prefer the bank over the mutual fund');
assert(hdfc.indexOf('HDFCBANK') < hdfc.indexOf('HDFCLOWVOL'), 'hdfc mutual fund should not outrank the bank');

const reliance = symbols('reliance');
assert(reliance[0] === 'RELIANCE', 'reliance should open Reliance Industries');
assert(reliance.indexOf('RPOWER') !== -1 && reliance.indexOf('RPOWER') < reliance.indexOf('BANKBEES'), 'reliance operating companies should rank ahead of the ETF');

const itc = symbols('itc');
assert(itc[0] === 'ITC', 'itc should open ITC');
assert(!itc.includes('NITCO'), 'itc must not match tickers that merely contain those letters');

assert(symbols('infosys')[0] === 'INFY', 'infosys should open Infosys');
assert(symbols('bharti airtel')[0] === 'BHARTIARTL', 'bharti airtel should open Bharti Airtel');
assert(symbols('asian paint')[0] === 'ASIANPAINT', 'a spaced ticker should still match the symbol');
assert(symbols('zomato')[0] === 'ETERNAL', 'zomato should open the renamed Eternal listing');
assert(symbols('vodafone')[0] === 'IDEA', 'vodafone should open Vodafone Idea');
assert(symbols('sbi')[0] === 'SBIN', 'sbi should open State Bank of India ahead of the SBI mutual fund');
assert(symbols('a').length === 0, 'a single letter is not a search');
assert(symbols('   ').length === 0, 'blank search returns nothing');

const brandRows: SearchCandidate[] = [
  { symbol: 'JUBLFOOD', name: 'Jubilant Foodworks Limited', series: 'EQ', mktCap: 35_000, aliases: ["Domino's Pizza", "Dunkin'", 'Popeyes'] },
  { symbol: 'HINDUNILVR', name: 'Hindustan Unilever Limited', series: 'EQ', mktCap: 550_000, aliases: ['Surf Excel', 'Lux', 'Lifebuoy', 'Horlicks'] },
  { symbol: 'TATACONSUM', name: 'Tata Consumer Products Limited', series: 'EQ', mktCap: 110_000, aliases: ['Tata Salt', 'Tata Tea', 'Tetley'] },
  { symbol: 'BRITANNIA', name: 'Britannia Industries Limited', series: 'EQ', mktCap: 120_000, aliases: ['Good Day', 'Marie Gold', 'Bourbon'] },
  { symbol: 'TATAMOTORS', name: 'Tata Motors Limited', series: 'EQ', mktCap: 10 },
];
const brandRank = (query: string) => rankSearch(brandRows, query);
const domino = brandRank("domino's pizza");
assert(domino[0]?.symbol === 'JUBLFOOD', `brand query should open the parent company, got ${domino.map((r) => r.symbol).join(',')}`);
assert(domino[0]?.match?.kind === 'alias' && domino[0].match.alias === "Domino's Pizza", 'brand result should expose the matched brand alias');
const dominoTypo = brandRank("domnio's pizza");
assert(dominoTypo[0]?.symbol === 'JUBLFOOD', `typo brand query should still find the parent, got ${dominoTypo.map((r) => r.symbol).join(',')}`);
assert(brandRank('surf excel')[0]?.symbol === 'HINDUNILVR', 'product name should open Hindustan Unilever');
assert(brandRank('tata salt')[0]?.symbol === 'TATACONSUM', 'Tata Salt should open Tata Consumer');
assert(brandRank('good day')[0]?.symbol === 'BRITANNIA', 'Good Day should open Britannia');
assert(brandRank('tata steel').every((r) => r.symbol !== 'TATAMOTORS'), 'brand matching must not replace normal company-name search');

const globalRows: SearchCandidate[] = [
  { symbol: 'GOLD', name: 'Gold.com, Inc.', series: 'EQ', mktCap: 100 },
  { symbol: 'GC=F', name: 'Gold Futures', aliases: ['gold', 'xau'], priority: 1 },
  { symbol: 'BTC-USD', name: 'Bitcoin', aliases: ['btc', 'bitcoin'], priority: 1 },
  { symbol: 'BCH-USD', name: 'Bitcoin Cash', aliases: ['bch'], priority: 1 },
  { symbol: 'USDINR=X', name: 'USD / INR', aliases: ['usd inr', 'dollar rupee'], priority: 1 },
  { symbol: 'INR=X', name: 'USD/INR', aliases: [], priority: 0 },
];
const rank = (query: string) => rankSearch(globalRows, query).map((row) => row.symbol);
assert(rank('gold')[0] === 'GC=F', `gold should open the curated futures, got ${rank('gold').join(',')}`);
assert(rank('bitcoin')[0] === 'BTC-USD', `bitcoin should open Bitcoin, got ${rank('bitcoin').join(',')}`);
assert(rank('usd inr')[0] === 'USDINR=X', `usd inr should open the curated pair, got ${rank('usd inr').join(',')}`);

console.log('searchRank ok');
