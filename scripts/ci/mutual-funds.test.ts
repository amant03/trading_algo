import assert from 'node:assert/strict';
import { buildHoldingsArtifact, parseCsv } from './mutual-funds.ts';

const csv = [
  'fund_code,fund_name,fund_category,month_end,isin,security_name,nse_symbol,market_value_lakh,quantity,pct_of_fund,asset_group,asset_subgroup,mapping_category,mapping_reason,isin_as_filed,instrument_name_as_filed,amfi_ssd_fund_id,isin_type',
  'FUNDA,HDFC Flexi Cap Fund,flexicap,2026-10-31,INE1,OLD NAME,OLD,100,10,1.5,Equity,Listed shares,,,INE1,Old Ltd,1,ISIN',
  'FUNDA,HDFC Flexi Cap Fund,flexicap,2026-11-30,INE2,ETERNAL LIMITED EQ,ETERNAL,58372.67,22098304,4.4817,Equity,Listed shares,,,INE2,Eternal Limited,1,ISIN',
  'FUNDA,HDFC Flexi Cap Fund,flexicap,2026-11-30,SYNTREP,TREPS,,1000,0,99,Cash,Repo,,,SYNTREP,TREPS,1,Group',
  'FUNDB,SBI Large Cap Fund,largecap,2026-11-30,INE3,"INFOSYS LIMITED, EQ",INFY,10000,100,2.5,Equity,Listed shares,,,INE3,"Infosys, Limited",2,ISIN',
].join('\n');

assert.equal(parseCsv('a,"b,c",d\n1,2,3')[0][1], 'b,c');
const artifact = buildHoldingsArtifact(csv, '2026-12-27T00:00:00.000Z');
assert.equal(artifact.monthEnd, '2026-11-30');
assert.deepEqual(Object.keys(artifact.funds), ['HDFC Flexi Cap Fund', 'SBI Large Cap Fund']);
assert.equal(artifact.funds['HDFC Flexi Cap Fund'].holdings.length, 1, 'old month and non-equity rows are excluded');
assert.equal(artifact.funds['HDFC Flexi Cap Fund'].holdings[0].symbol, 'ETERNAL');
assert.equal(artifact.funds['HDFC Flexi Cap Fund'].holdings[0].pct, 4.48);
assert.equal(artifact.funds['SBI Large Cap Fund'].holdings[0].name, 'Infosys, Limited');

console.log('mutual-funds: ok');
