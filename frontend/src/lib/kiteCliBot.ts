/**
 * Client-side fallback for the Kite CLI paper bot (agent-14).
 *
 * The scheduled automation publishes the real 14-agent file once it runs.
 * Before that first publish, the page injects a flat, no-trade card so the new
 * bot is visible immediately instead of waiting for the next market session.
 * Once agent-14 is present in the published file this function is a no-op.
 */

export const KITE_CLI_BOT_ID = 'agent-14';

export const KITE_CLI_BOT_CFG = {
  num: 14,
  id: KITE_CLI_BOT_ID,
  name: 'Kite CLI',
  strategy: 'kite_cli',
  family: 'trend',
  tagline: 'Runs the terminal checklist before every entry.',
  logic:
    'The Kite CLI bot checks trend, momentum, RSI and VWAP together: SMA7 above SMA21, MACD histogram positive and rising, RSI(14) between 45 and 68, and a green close above the rolling VWAP on real volume. Mirrors the checklist for shorts.',
  rules: [
    'SMA7 > SMA21 and price above both',
    'MACD histogram positive and rising',
    'RSI(14) between 45 and 68',
    'Close above VWAP on volume',
    '2% hard stop',
  ],
  params: { vwapWindow: 30, volWindow: 10, rsiLow: 45, rsiHigh: 68 },
} as const;

interface AgentRecord {
  id?: string;
  [key: string]: unknown;
}

interface DayRecord {
  agents?: AgentRecord[];
  [key: string]: unknown;
}

interface AgentsFileRecord {
  config?: {
    capitalPerAgent?: number;
    totalCapital?: number;
    stopLossPct?: number;
    agents?: AgentRecord[];
    [key: string]: unknown;
  };
  today?: DayRecord | null;
  days?: DayRecord[];
  leaderboard?: AgentRecord[];
  brain?: {
    agents?: Record<string, unknown>;
    [key: string]: unknown;
  };
  evolution?: {
    agents?: Record<string, unknown>;
    [key: string]: unknown;
  };
  [key: string]: unknown;
}

function flatDayAgent(capital: number, stopLossPct: number): AgentRecord {
  return {
    ...KITE_CLI_BOT_CFG,
    rules: [...KITE_CLI_BOT_CFG.rules],
    params: { ...KITE_CLI_BOT_CFG.params },
    startCapital: capital,
    cash: capital,
    equity: capital,
    realizedPnl: 0,
    dayPnl: 0,
    dayPnlPct: 0,
    wins: 0,
    losses: 0,
    roundTrips: 0,
    winRate: null,
    biggestWin: 0,
    biggestLoss: 0,
    stopLossPct,
    maxLossCap: capital * stopLossPct,
    trades: [],
    open: [],
  };
}

export function withKiteCliBot<T>(input: T): T {
  if (!input || typeof input !== 'object') return input;
  const data = input as unknown as AgentsFileRecord;
  const cfg = data.config;
  const capital = Number(cfg?.capitalPerAgent ?? 10_000);
  const stopLossPct = Number(cfg?.stopLossPct ?? 0.02);

  const hasDayAgent = (day: DayRecord | null | undefined): boolean =>
    Array.isArray(day?.agents) && day.agents.some((agent) => agent?.id === KITE_CLI_BOT_ID);

  const ensureDay = (day: DayRecord): DayRecord => {
    if (hasDayAgent(day)) return day;
    const agents = Array.isArray(day.agents) ? day.agents : [];
    return { ...day, agents: [...agents, flatDayAgent(capital, stopLossPct)] };
  };

  const days = Array.isArray(data.days) ? data.days.map(ensureDay) : data.days;
  const today = data.today ? ensureDay(data.today) : data.today;

  const hasConfigAgent = Array.isArray(cfg?.agents)
    ? cfg.agents.some((agent) => agent?.id === KITE_CLI_BOT_ID)
    : hasDayAgent(data.today) || (data.days ?? []).some(hasDayAgent);
  const addCapital = Boolean(cfg) && !hasConfigAgent;

  const config = cfg
    ? {
        ...cfg,
        ...(Array.isArray(cfg.agents) && !hasConfigAgent
          ? { agents: [...cfg.agents, { ...KITE_CLI_BOT_CFG, rules: [...KITE_CLI_BOT_CFG.rules], params: { ...KITE_CLI_BOT_CFG.params } }] }
          : {}),
        totalCapital: Number(cfg.totalCapital ?? capital * 13) + (addCapital ? capital : 0),
      }
    : cfg;

  const hasLeaderboard = Array.isArray(data.leaderboard)
    ? data.leaderboard.some((row) => row?.id === KITE_CLI_BOT_ID)
    : true;
  const leaderboard =
    Array.isArray(data.leaderboard) && !hasLeaderboard
      ? [
          ...data.leaderboard,
          {
            id: KITE_CLI_BOT_ID,
            num: 14,
            name: KITE_CLI_BOT_CFG.name,
            strategy: KITE_CLI_BOT_CFG.strategy,
            family: KITE_CLI_BOT_CFG.family,
            totalPnl: 0,
            totalRetPct: 0,
            dayWins: 0,
            dayLosses: 0,
            trades: 0,
            wins: 0,
            losses: 0,
            winRate: null,
            bestDay: 0,
            worstDay: 0,
            stoppedOut: 0,
            avgPnl: 0,
            spark: [],
          },
        ]
      : data.leaderboard;

  const brain =
    data.brain && typeof data.brain === 'object' && data.brain.agents && !(KITE_CLI_BOT_ID in data.brain.agents)
      ? {
          ...data.brain,
          agents: {
            ...data.brain.agents,
            [KITE_CLI_BOT_ID]: {
              weight: 1,
              status: 'active',
              confidence: 50,
              reason: 'new bot - neutral weight until it trades',
              n: 0,
              winRate: null,
              expectancy: 0,
            },
          },
        }
      : data.brain;

  const evolution =
    data.evolution &&
    typeof data.evolution === 'object' &&
    data.evolution.agents &&
    !(KITE_CLI_BOT_ID in data.evolution.agents)
      ? {
          ...data.evolution,
          agents: {
            ...data.evolution.agents,
            [KITE_CLI_BOT_ID]: {
              strikes: 0,
              losingRuns: 0,
              winningRuns: 0,
              lastPnl: 0,
              lastWinRate: null,
              lastSeen: '',
              state: 'active',
            },
          },
        }
      : data.evolution;

  return { ...data, config, today, days, leaderboard, brain, evolution } as T;
}
