import { KITE_CLI_BOT_ID, withKiteCliBot } from './kiteCliBot';

function assert(cond: unknown, message: string): asserts cond {
  if (!cond) throw new Error(message);
}

function oldFile() {
  return {
    ts: '2026-12-10T13:52:54.669Z',
    config: {
      capitalPerAgent: 10_000,
      totalCapital: 130_000,
      stopLossPct: 0.02,
      agents: [{ num: 13, id: 'agent-13', name: 'Pattern Confluence', strategy: 'pattern_confluence', family: 'pattern' }],
    },
    today: { date: '2026-12-10', agents: [{ id: 'agent-13', num: 13, dayPnl: 0 }] },
    days: [{ date: '2026-12-10', agents: [{ id: 'agent-13', num: 13, dayPnl: 0 }] }],
    leaderboard: [{ id: 'agent-13', num: 13, name: 'Pattern Confluence' }],
    brain: { agents: { 'agent-13': { weight: 1, status: 'active' } } },
    evolution: { agents: { 'agent-13': { state: 'active' } } },
  };
}

const original = oldFile();
const normalized = withKiteCliBot(original);

assert(normalized.today.agents.length === 2, 'today gets the new bot');
assert(normalized.days[0].agents.length === 2, 'history days get the new bot');
const bot = normalized.today.agents.find((agent) => agent.id === KITE_CLI_BOT_ID);
assert(bot && bot.name === 'Kite CLI' && bot.strategy === 'kite_cli', 'Kite CLI bot definition');
assert((bot as unknown as { cash: number }).cash === 10_000, 'starts flat with the session capital');
assert((bot as unknown as { trades: unknown[] }).trades.length === 0, 'no historical trades invented');
assert(normalized.config.totalCapital === 140_000, 'league total capital includes the new account');
assert(normalized.config.agents.length === 2 && normalized.config.agents[1].id === KITE_CLI_BOT_ID, 'config lists agent-14');
assert(normalized.leaderboard.some((row) => row.id === KITE_CLI_BOT_ID), 'leaderboard includes agent-14');
assert(KITE_CLI_BOT_ID in normalized.brain.agents, 'brain has a neutral row');

// Running again after the automation publishes agent-14 changes nothing.
const again = withKiteCliBot(normalized);
assert(again.config.totalCapital === 140_000, 'idempotent total capital');
assert(again.today.agents.length === 2, 'idempotent today agents');
assert(again.config.agents.length === 2, 'idempotent config agents');

console.log('kiteCliBot tests passed');
