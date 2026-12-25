# TradeAlgo — Indian Stock Screener & Analysis

An insights-first website for the Indian market (NSE/BSE): **screen** stocks by technical and fundamental
scores, **open any name** for charts, ratios, peers, supply-chain detail and news tone, **learn** the
craft in eight modules, then **practise** it in the Paper Lab with simulated cash.

Progressive disclosure is the design rule: the verdict and the top ideas come first — the full
formulas, indicator decks and ledgers are one click deeper.

> **Live site**: self-hosted on AWS Lightsail (Caddy + React SPA + Fastify API +
> PostgreSQL + Adminer) at your own domain; nightly GitHub Actions updates data.
> See [`docs/devops/LIGHTSAIL-SETUP.md`](docs/devops/LIGHTSAIL-SETUP.md).
> **Local dev**: frontend on `http://127.0.0.1:5173`, API on `http://127.0.0.1:8080`.

## Product surface

| Where | What |
|---|---|
| **Insights** (`/`) | Market pulse strip, today's top blended ideas, movers, news tone; FII/DII, signals and macro behind one-click disclosure |
| **Screener** (`/screener`) | Score boards (technical / fundamental / blended 50-50) + live TradingView scan with per-row reasons |
| **Stock page** | Verdict-first tabs: Overview → Fundamentals → Technical → News → Earnings calls → Supply chain → AI Analyst (tab in the URL, shareable) |
| **Learn** (`/learn`) | Eight modules, quizzes, progress in-browser |
| **India Paper Lab** (`/paper?tab=paper`) | Published Indian strategy books, day by day |
| **Bot Brain** (`/paper?tab=brain`) | Why strategies are paused, what they learned, and how the paper book is doing |
| **Other routes** | Trading console, Strategy lab, TV paper lab, Vibe desk, and US market remain available by direct URL but are removed from the primary navigation |

Data honesty: the top-bar mode pill (Live / Live delayed / Updating / Delayed data / Offline) and the
footer disclaimer always tell you what you're looking at. Nothing here is investment advice.

## Stack

| Layer | Technology |
|---|---|
| Streaming | Apache Kafka 3.9 (single-node KRaft) — powers the local live mode + CI snapshot |
| Database | PostgreSQL 16 |
| Backend | Node.js 20 + TypeScript microservices (KafkaJS, Fastify, `pg`) |
| Frontend | React 18 + Vite + TypeScript + Zustand + TradingView lightweight-charts |
| CI | GitHub Actions -> JSON snapshots on the utomation-data branch (synced to server /data) |
| Hosting | AWS Lightsail 1 GB: Caddy + React SPA + Fastify API/relays + PostgreSQL 16 + Adminer (Docker Compose) |
| Language | TypeScript (strict, ESM) — run with `tsx` |

**Node 20+ is required** (`.nvmrc` pins 20.19.1; Node 16 breaks the Vite build).

## Quick Start (Windows)

Prerequisites: Node 20+ (use `nvm use`), PostgreSQL 16 running on `127.0.0.1:5432`, Java 21+ for Kafka.

```powershell
# 1. Environment — copy and adjust credentials
Copy-Item .env.example .env

# 2. Create the database role + database, then apply the schema
psql -U postgres -c "CREATE ROLE trading_app LOGIN PASSWORD 'trading_pass';"
psql -U postgres -c "CREATE DATABASE trading_platform OWNER trading_app;"
psql -U trading_app -d trading_platform -f scripts/db/schema.sql

# 3. Start Kafka (KRaft single node)
powershell -ExecutionPolicy Bypass -File scripts/kafka/start-kafka.ps1

# 4. Install workspace dependencies
npm install
npm --prefix frontend install

# 5. Launch all services (market-data, fundamentals, news, algorithm-engine, executor, api, frontend)
powershell -ExecutionPolicy Bypass -File scripts/run-all.ps1

# 6. Open the dashboard
start http://127.0.0.1:5173
```

Service lifecycle: `scripts/restart.ps1 -Name api,frontend`, `scripts/stop-all.ps1`. Logs land in `.infra\logs\`, pids in `.infra\service-pids.json`.

Quality gates: `npm run lint`, `npm run typecheck:all`, `npm test` (15 suites),
`npm run test:coverage`, `npm run validate:artifacts`. CI runs the same commands
on every pull request. The **Daily Agent** (`.github/workflows/daily-agent.yml`,
07:30 IST daily) additionally tests the deployed site end to end with Playwright
— every route, stock tab, flow, published artifact and relay — and emails the
report; see `docs/devops/DAILY-AGENT.md`. Run it locally with `npm run daily:test`.

## Production containers

One multi-arch image serves every Node service:

```
ghcr.io/amant03/trading_algo-svc:<git-sha>
```

`docker-compose.prod.yml` runs it on the AWS Free Tier VM with Kafka, Caddy and
an external RDS Postgres. Images are scanned with Trivy, signed with Cosign and
published with SBOM/provenance by `publish.yml`. See `docs/devops/CONTAINERS.md`
for build, deploy and rollback commands.

## How data flows

```
Local live:   market-data → Kafka → algorithm-engine → executor → PostgreSQL → api → WebSocket → React
Static prod:  GitHub Actions (real Yahoo/Screener/Finology data) → JSON snapshots on automation-data
              → jsDelivr CDN + Vercel relays (live quotes) → React, degrading live → relay → polling → snapshot → offline
```

Key honesty rules baked into the pipeline:

- Snapshot **news** is never fabricated — the feed is real Google News; generated lab news is tagged `SIMULATED`.
- The snapshot **NIFTY index** is the real Yahoo `^NSEI` quote, or `null` — never a pinned synthetic level.
- Snapshot **signals** come from strategies run on real Yahoo daily bars (tagged `yahoo-daily-bars`).
- Company fundamentals come from Screener.in + Finology + Yahoo — the seeded-random generator is not
  part of the shipped product.

## REST API (local backend)

| Endpoint | Description |
|---|---|
| `GET /api/health` | Health + WS status |
| `GET /api/market/overview` | NIFTY index, advancers/decliners, sector performance, gainers/losers |
| `GET /api/instruments` | All instruments |
| `GET /api/instruments/:symbol/candles?timeframe=1m&limit=280` | OHLCV candles (1m/5m/15m/1h/1d) |
| `GET /api/instruments/:symbol/indicators?timeframe=1m&limit=280` | SMA/EMA/RSI/MACD/Bollinger/ATR/Stochastic/SuperTrend |
| `GET /api/instruments/:symbol/fundamentals` | Company profile + investability score |
| `GET /api/instruments/:symbol/relations` | Supplier/vendor/buyer/peer graph |
| `GET /api/instruments/:symbol/signals` · `/news` | Signal & news history for a symbol |
| `GET /api/signals` · `/api/news` | Global feeds (filterable) |
| `GET /api/portfolio` | Account, positions (live marked), equity curve |
| `GET/POST /api/orders`, `GET /api/trades` | Order book, executions; `POST /api/orders` places a paper order |
| `GET /api/algorithms` · `PATCH /api/algorithms/:strategy` | Strategy configs, enable/disable |
| `GET/POST/DELETE /api/watchlist/:symbol` | Watchlist management |

## WebSocket

`/ws` streams `{ type, payload, ts }` events: `ready`, `snapshot` (quotes per tick), `candle`, `signal`, `news`, `order`, `trade`, `equity`.

## Simulation Tuning (`.env`)

- `SIM_SPEED=6` — market-seconds per real second (acceleration factor)
- `CANDLE_INTERVAL_SEC=3` — real seconds between 1m candle closes
- `SIM_SEED` — deterministic data generation seed
- `AUTO_RISK_PCT` / `MAX_POSITIONS` — executor risk controls (`services/executor/src/engine.ts`)

## Repository Layout

```
issues.md                    # live audit + fix tracker (product, domain, technical)
scripts/db/schema.sql        # full PostgreSQL schema
scripts/kafka/               # Kafka KRaft setup + start script
scripts/run-all.ps1          # start all 7 services
scripts/ci/                  # nightly pipeline: fundamentals, signals, paper books, snapshots
services/shared/src/         # config, logger, kafka/db helpers, indicators, instrument data
services/*/src/              # microservices (local live mode + CI snapshot source)
frontend/src/                # React app (pages, components, insights.css design tokens)
frontend/api/                # Vercel serverless relays (live, chart, search, news, funda, import, auth)
TECHNICAL_DOCUMENTATION.md   # deep reference for the streaming architecture
```
