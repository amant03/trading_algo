import 'dotenv/config';

/** Well-known development-only signing secret. Never valid in production. */
export const DEV_JWT_SECRET = 'dev-only-insecure-secret-change-me';

export const config = {
  nodeEnv: process.env.NODE_ENV ?? 'development',
  logLevel: process.env.LOG_LEVEL ?? 'info',

  pg: {
    host: process.env.PGHOST ?? '127.0.0.1',
    port: Number(process.env.PGPORT ?? 5432),
    database: process.env.PGDATABASE ?? 'trading_platform',
    user: process.env.PGUSER ?? 'trading_app',
    password: process.env.PGPASSWORD ?? 'trading_pass',
    max: Number(process.env.PG_POOL_SIZE ?? 10),
  },

  kafka: {
    brokers: (process.env.KAFKA_BROKERS ?? '127.0.0.1:9092').split(',').map((s) => s.trim()),
    clientId: process.env.KAFKA_CLIENT_ID ?? 'trading-platform',
    groupIdPrefix: process.env.KAFKA_GROUP_PREFIX ?? 'trading',
    retries: Number(process.env.KAFKA_RETRIES ?? 8),
  },

  api: {
    port: Number(process.env.API_PORT ?? 8080),
  },

  auth: {
    // HS256 signing secret for session JWTs. Override JWT_SECRET in any
    // shared/deployed environment — the default is development-only.
    jwtSecret: process.env.JWT_SECRET ?? DEV_JWT_SECRET,
    tokenTtlSec: Number(process.env.JWT_TTL_SEC ?? 7 * 24 * 3600),
  },

  sim: {
    speed: Number(process.env.SIM_SPEED ?? 6),
    candleIntervalSec: Number(process.env.CANDLE_INTERVAL_SEC ?? 3),
    seed: Number(process.env.SIM_SEED ?? 20240818),
  },
} as const;

export const isDev = config.nodeEnv !== 'production';

/**
 * Fail fast when production would sign session tokens with the well-known dev
 * secret — with it, anyone can forge a token for any user, so a warning at
 * request time is not enough. Called from `registerAuthRoutes` so the API
 * refuses to boot (see services/api/src/auth.ts) instead of running silently.
 */
export function assertJwtSecret(): void {
  if (config.nodeEnv === 'production' && config.auth.jwtSecret === DEV_JWT_SECRET) {
    throw new Error(
      'JWT_SECRET is unset or still the dev default — refusing to start in production. Set JWT_SECRET to a long random value.',
    );
  }
}
