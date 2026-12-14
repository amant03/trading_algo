// Regression: the Bot Brain remembered losing exits but forgot what the winners
// had in common, so it could not repeat an edge or avoid a repeat-loss tape.
// These checks pin the entry fingerprint, round-trip pairing and feature maths.
import {
  buildFeatureEdges,
  collectTrips,
  learnedEdge,
  regimeBand,
  rsiBand,
  setupFeatures,
  strengthBand,
  timeBand,
  volumeBand,
  type BrainRuntime,
  type DayFile,
  type FeatureStat,
  type LessonTrip,
  type SetupFeatures,
  type Trade,
} from './paper-agents.ts';

function assert(cond: unknown, message: string): asserts cond {
  if (!cond) throw new Error(message);
}

const feature = (partial: Partial<SetupFeatures> = {}): SetupFeatures => ({
  rsi: 'RSI 45–55',
  trend: 'above SMA20',
  macd: 'MACD positive',
  vwap: 'above VWAP',
  volume: 'volume 0.9–1.5× average',
  time: 'morning 10:00–11:30',
  regime: 'NIFTY up',
  news: 'no fresh news',
  strength: 'medium signal',
  side: 'long',
  horizon: 'intraday',
  ...partial,
});

const buy = (time: string, setup: SetupFeatures): Trade => ({
  time,
  agent: 'agent-01',
  agentNum: 1,
  strategy: 'ma_cross',
  symbol: 'M&M',
  side: 'BUY',
  qty: 2,
  price: 3430,
  pnl: 0,
  retPct: null,
  exitClass: 'entry',
  reason: 'Entry',
  tech: '',
  stopPrice: 3360,
  targetPrice: 3520,
  setup,
  dir: 1,
  horizon: 'intraday',
});

const sell = (time: string, pnl: number, setup: SetupFeatures): Trade => ({
  ...buy(time, setup),
  side: 'SELL',
  price: 3477,
  pnl,
  retPct: 1.31,
  exitClass: 'take-profit',
  reason: 'Banked',
});

const day = (trades: Trade[]): DayFile =>
  ({
    date: '2026-12-11',
    weekday: 'Fri',
    status: 'closed',
    bars: 75,
    totalPnl: 100,
    agents: [
      {
        id: 'agent-01',
        num: 1,
        name: 'Trend Rider',
        strategy: 'ma_cross',
        trades,
      },
    ],
  }) as unknown as DayFile;

// --- pairing ---------------------------------------------------------------
const setup = feature();
const trips = collectTrips([day([buy('09:40', setup), sell('11:10', 86, setup)])]);
assert(trips.length === 1, `expected one paired round trip, got ${trips.length}`);
assert(trips[0].entryTime === '09:40' && trips[0].exitTime === '11:10', 'trip must keep both legs');
assert(trips[0].heldMin === 90, `held minutes should be 90, got ${trips[0].heldMin}`);
assert(trips[0].setup.rsi === 'RSI 45–55', 'entry setup must ride on the round trip');

// An exit without a matching entry is not a round trip and must not invent one.
assert(collectTrips([day([sell('11:10', 86, setup)])]).length === 0, 'orphan exits are ignored');

// Short pairing: SELL entry first, BUY cover later — still one round trip,
// carrying the short entry's tape.
const shortSetup = feature({ side: 'short', horizon: 'swing', trend: 'below SMA20' });
const shortEntry: Trade = { ...buy('10:05', shortSetup), side: 'SELL', dir: -1, horizon: 'swing' };
const shortCover: Trade = {
  ...buy('11:20', shortSetup),
  side: 'BUY',
  dir: -1,
  horizon: 'swing',
  price: 3380,
  pnl: 96,
  retPct: 1.46,
  exitClass: 'take-profit',
  reason: 'Banked',
};
const shortTrips = collectTrips([day([shortEntry, shortCover])]);
assert(shortTrips.length === 1, `expected one short round trip, got ${shortTrips.length}`);
assert(shortTrips[0].dir === -1 && shortTrips[0].horizon === 'swing', 'short trip keeps direction and horizon');
assert(shortTrips[0].setup.side === 'short', 'short trip carries the short entry tape');

// Cross-day pairing is keyed by direction+horizon: a swing entry on day 1
// does NOT pair with an intraday exit on day 2, but does with a swing exit.
const mismatchDay1 = { ...day([{ ...buy('15:10', shortSetup), dir: 1, horizon: 'swing' }]), date: '2026-12-10' } as unknown as DayFile;
const mismatchDay2 = { ...day([sell('10:00', 120, shortSetup)]), date: '2026-12-11' } as unknown as DayFile;
assert(collectTrips([mismatchDay2, mismatchDay1]).length === 0, 'no pairing across mismatched horizons is invented');
// Same direction+horizon across days does pair:
const swingBuy: Trade = { ...buy('15:10', shortSetup), dir: 1, horizon: 'swing' };
const swingSell: Trade = { ...sell('10:00', 120, shortSetup), dir: 1, horizon: 'swing' };
const cd1 = { ...day([swingBuy]), date: '2026-12-10' } as unknown as DayFile;
const cd2 = { ...day([swingSell]), date: '2026-12-11' } as unknown as DayFile;
const crossSwing = collectTrips([cd2, cd1]);
assert(crossSwing.length === 1 && crossSwing[0].heldMin === 18 * 60 + 50, `cross-day swing trip pairs with heldMin 1130, got ${JSON.stringify(crossSwing)}`);

// --- feature leaderboard ------------------------------------------------------
const winners = Array.from({ length: 3 }, () => ({ ...trips[0], pnl: 60 }));
const loser = { ...trips[0], pnl: -40 };
const edgeTrips: LessonTrip[] = [...winners, loser];
const edges = buildFeatureEdges(edgeTrips);
const rsiEdge = edges.find((e) => e.feature === 'RSI band' && e.value === 'RSI 45–55');
assert(rsiEdge, 'RSI edge must be recorded');
assert(rsiEdge.n === 4 && rsiEdge.wins === 3, `RSI edge should be 3/4, got ${rsiEdge.wins}/${rsiEdge.n}`);
assert(rsiEdge.winRate === 75, `RSI win rate should be 75, got ${rsiEdge.winRate}`);
assert(Math.abs(rsiEdge.avgPnl - 35) < 0.01, `RSI average should be 35, got ${rsiEdge.avgPnl}`);

// --- edge multiplier ---------------------------------------------------------
const stat = (value: string, n: number, winRate: number, avgPnl: number): FeatureStat => ({
  feature: 'RSI band',
  value,
  n,
  wins: Math.round((winRate / 100) * n),
  losses: n - Math.round((winRate / 100) * n),
  winRate,
  totalPnl: Math.round(avgPnl * n),
  avgPnl,
  lastDate: '2026-12-11',
});
const rt = (rows: FeatureStat[]): BrainRuntime =>
  ({ edges: new Map(rows.map((r) => [`${r.feature}|${r.value}`, r])) }) as unknown as BrainRuntime;

const strong = learnedEdge(rt([stat('RSI 45–55', 12, 75, 55)]), feature());
assert(strong.multiplier > 1, `a winning bucket must lift the score, got ${strong.multiplier}`);
assert(!strong.skip, 'a winning bucket is never skipped');

const weakRows = [
  { ...stat('RSI 55–70', 14, 20, -60), feature: 'RSI band' },
  { ...stat('below VWAP', 14, 18, -50), feature: 'VWAP' },
];
const weak = learnedEdge(rt(weakRows), feature({ rsi: 'RSI 55–70', vwap: 'below VWAP' }));
assert(weak.skip, 'two well-sampled losing buckets must skip the entry');
assert(weak.multiplier < 1, 'a losing tape must lower the score');

const thin = learnedEdge(rt([stat('RSI 45–55', 3, 100, 80)]), feature());
assert(thin.multiplier === 1 && !thin.skip, 'three trips is not enough evidence to move the score');

// A bot's own record wins over the league average: the same RSI band can be an
// edge for one agent and a repeat-loss tape for another.
const perAgent = {
  edges: new Map([['RSI band|RSI 45–55', stat('RSI 45–55', 12, 75, 55)]]),
  agentEdges: new Map([['agent-02', new Map([['RSI band|RSI 45–55', stat('RSI 45–55', 7, 14, -80)]])]]),
} as unknown as BrainRuntime;
const own = learnedEdge(perAgent, feature(), 'agent-02');
assert(own.multiplier < 1, `the agent's own losing record must outweigh the league edge, got ${own.multiplier}`);

// --- labels -----------------------------------------------------------------
assert(rsiBand(28) === 'RSI ≤ 30 (oversold)', 'oversold band');
assert(rsiBand(42) === 'RSI 30–45', 'RSI 42 should be the 30–45 band');
assert(rsiBand(62) === 'RSI 55–70', 'RSI 62 should be the 55–70 band');
assert(timeBand(9 * 60 + 40).startsWith('opening drive'), '9:40 is the opening drive');
assert(timeBand(12 * 60).startsWith('midday'), 'noon is midday');
assert(volumeBand(1.8).startsWith('volume ≥ 1.5'), 'heavy volume band');
assert(volumeBand(0.4).startsWith('thin volume'), 'thin volume band');
assert(regimeBand(-0.8) === 'NIFTY down', 'negative index drift');
assert(strengthBand(0.7) === 'strong signal', 'score 0.7 is strong');

const labels = setupFeatures(
  { rsi: 42, macdHist: 0.4, aboveSma: true, vwap: 100, close: 101, volRatio: 0.4, regime: -0.8, minutes: 9 * 60 + 40 },
  0.7,
  false,
);
assert(labels.rsi === 'RSI 30–45', 'setupFeatures must label the RSI band');
assert(labels.trend === 'above SMA20', 'setupFeatures must label the trend');
assert(labels.macd === 'MACD positive', 'setupFeatures must label MACD');
assert(labels.vwap === 'above VWAP', 'setupFeatures must label VWAP');
assert(labels.volume.startsWith('thin volume'), 'setupFeatures must label volume');
assert(labels.regime === 'NIFTY down', 'setupFeatures must label the index regime');
assert(labels.strength === 'strong signal', 'setupFeatures must label signal strength');

console.log('paper-agents learning: ok');
