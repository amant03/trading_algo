import {
  auditFundamentals,
  auditKeyRatios,
  auditOwnership,
  isEmptyCard,
  isFinancialCompany,
  type Issue,
} from './audit-data-quality';

function assert(cond: unknown, message: string): asserts cond {
  if (!cond) throw new Error(message);
}

function essential(key: string, label: string, value: string) {
  return { key, label, value };
}

function card(key: string, label: string, value: number | null) {
  return { key, label, value, y1: value, y3: null, y5: null, series: value == null ? [] : [{ label: '2026', value }] };
}

// Banks/NBFCs replace Enterprise Value / Cash / Debt with sector fields, so
// those three must not be reported missing for them.
assert(isFinancialCompany({ name: 'Bajaj Finance Ltd', sector: 'Financials' }), 'Bajaj Finance is a financial');
assert(!isFinancialCompany({ name: 'Tata Consultancy Services', sector: 'IT' }), 'TCS is not a financial');

const bank: Issue[] = [];
auditKeyRatios(
  { symbol: 'BAJFINANCE', name: 'Bajaj Finance Ltd', sector: 'Financials', industry: 'NBFC' },
  {
    essentials: [
      essential('market cap', 'Market Cap', '₹ 689067 Cr.'),
      essential('advances', 'Advances', '₹ 367225 Cr.'),
      essential('no of shares', 'No. of Shares', '634.5 Cr.'),
      essential('p e', 'P/E', '33.94'),
      essential('p b', 'P/B', '5.62'),
      essential('face value', 'Face Value', '₹ 1'),
      essential('div yield', 'Div. Yield', '0.55 %'),
      essential('book value ttm', 'Book Value (TTM)', '₹ 193.24'),
      essential('operating revenue', 'Operating Revenue', '₹ 69850 Cr.'),
      essential('net profit', 'Net Profit', '₹ 17803 Cr.'),
      essential('promoter holding', 'Promoter Holding', '54.67 %'),
      essential('eps ttm', 'EPS (TTM)', '₹ 32'),
      essential('sales growth', 'Sales Growth', '19.36'),
      essential('roe', 'ROE', '18.84 %'),
      essential('roce', 'ROCE', '11.49 %'),
      essential('profit growth', 'Profit Growth', '6.86 %'),
    ],
    cards: [card('roe', 'ROE', 18.84)],
  },
  bank,
);
assert(!bank.some((issue) => /Enterprise Value|Cash|Debt/.test(issue.field)), 'bank must not be asked for generic fields');
assert(!bank.some((issue) => issue.severity === 'error'), 'complete bank essentials have no errors');

const generic: Issue[] = [];
auditKeyRatios(
  { symbol: 'TCS', name: 'Tata Consultancy Services', sector: 'IT' },
  {
    essentials: [essential('market cap', 'Market Cap', '₹ 962411 Cr.'), essential('p e', 'P/E', '18.34')],
    cards: [],
  },
  generic,
);
assert(generic.some((issue) => issue.field === 'Enterprise Value'), 'non-bank missing EV is reported');
assert(generic.some((issue) => issue.field === 'Cash'), 'non-bank missing Cash is reported');
assert(generic.some((issue) => issue.field === 'Debt'), 'non-bank missing Debt is reported');
assert(generic.some((issue) => issue.problem === 'block is empty' && issue.field === 'Ratio cards'), 'empty cards reported');
assert(
  generic.some((issue) => issue.problem.includes('only 2 fields')),
  'short essentials block reported',
);

const empty: Issue[] = [];
auditKeyRatios(
  { symbol: 'X', name: 'X Ltd', sector: 'IT' },
  { essentials: [essential('market cap', 'Market Cap', '—')], cards: [card('roe', 'ROE', null)] },
  empty,
);
assert(empty.some((issue) => issue.field === 'Market Cap' && issue.problem === 'empty value'), 'blank essential reported');
assert(empty.some((issue) => issue.field === 'Card: ROE' && issue.severity === 'error'), 'empty card reported');
assert(isEmptyCard({ value: null, y1: null, y3: null, y5: null, series: [] }), 'empty card predicate');

const fundamentals: Issue[] = [];
auditFundamentals(
  {
    symbol: 'X',
    name: 'X Ltd',
    price: 0,
    verdict: { rating: 'Buy' },
    screens: { buffett: {}, lynch: {} },
    description: '',
    peers: [],
    metrics: { pe: null, pb: 2, eps: null, bookValue: 10, roe: null, roce: 12, promoterHolding: null },
  },
  { essentials: [essential('p e', 'P/E', '18'), essential('roe', 'ROE', '12%')] },
  fundamentals,
);
assert(fundamentals.some((issue) => issue.field === 'Price' && issue.severity === 'error'), 'zero price is an error');
assert(fundamentals.some((issue) => issue.field === 'Rating screens'), 'missing screen is an error');
assert(fundamentals.some((issue) => issue.field === 'About'), 'empty description is a warning');
assert(fundamentals.some((issue) => issue.field === 'Peers'), 'empty peers is a warning');
assert(!fundamentals.some((issue) => issue.field === 'P/E'), 'Finology P/E covers a null analyst P/E');
assert(!fundamentals.some((issue) => issue.field === 'ROE'), 'Finology ROE covers a null analyst ROE');
assert(fundamentals.some((issue) => issue.field === 'EPS (TTM)'), 'EPS missing everywhere is reported');
assert(fundamentals.some((issue) => issue.field === 'Promoter Holding'), 'promoter missing everywhere is reported');

const ownership: Issue[] = [];
auditOwnership(
  { symbol: 'X', name: 'X Ltd' },
  { asOf: 'Sep 2026', promoter: 54.67, fii: null, dii: 12 },
  ownership,
);
assert(ownership.length === 1 && ownership[0].field === 'FII holding', 'only the empty ownership field is reported');

console.log('data-quality audit ok');
