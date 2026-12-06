# Real-Time Data and Persistence Architecture

> **Status:** proposed (design, not yet implemented). Nothing in this document
> describes a deployed system except where explicitly marked "today".
> **Owner:** platform.
> **Scope:** how TradeAlgo serves quotes/technicals in seconds, stores durable
> research data, isolates service failures, and fits AWS Free Tier (1 GB VM) +
> Vercel Hobby.
> **Reads with:** `docs/devops/ROADMAP.md` (phases), `docs/devops/CONTAINERS.md`
> (images), `docs/devops/DATA-RELEASES.md` (artifact gate),
> `TECHNICAL_DOCUMENTATION.md` §3/§16/§17.

---

## 0. Current reality (verified, 2026-12-06)

The backend is **not deployed**. What exists is a static Vercel app plus 12
serverless relays that each scrape a free upstream, and a Docker Compose stack
that runs only on a developer machine and inside GitHub Actions.

| Claim | Evidence | Consequence for this design |
|---|---|---|
| Production build has **no WebSocket** | `frontend/src/ws.ts:747` — `if (import.meta.env.PROD && !import.meta.env.VITE_WS_URL) return;` | Live mode is unreachable on the current deploy; the app runs `relay` (8 s) or `snapshot`. |
| Every "live" number comes from a Vercel function | `frontend/api/live.ts`, `chart.ts`, `tv.ts`, `techscreen.ts`, `us.ts`, `macro.ts` | Vercel function invocations, not exchange feeds, are the scaling unit. |
| Quotes TTL = 12 s, per instance | `frontend/api/live.ts:528` (`TTL_MS = 12_000`), module-level `cache` | Cold starts and autoscaling **multiply** upstream Yahoo calls; cache hit rate is low. |
| Chart TTL = 20 s | `frontend/api/chart.ts:528` | Same multiplication per symbol × range. |
| Technicals TTL = 60 s | `frontend/api/tv.ts:20`, `techscreen.ts:28`, `us.ts:124` | Cheap: one scanner POST covers 200+ symbols. |
| UI prefers a **3-hour-old file** over the 60 s live endpoint | `frontend/src/lib/screenData.ts:20-51` — CDN ladder first, `/api/techscreen` last | Directly violates "old technical data is unacceptable". Fix in §6.3. |
| Simulated ticks, real quotes every 60 s | `services/market-data/src/index.ts:199` (tick timer), `:212` (`setInterval(refresh, 60_000)`) | Even with a backend, "real-time" is 60 s quotes + a synthetic 3 s index unless changed. |
| API hard-fails if DB or Kafka is down | `services/api/src/index.ts:72-73`; same pattern in all five services | A Kafka hiccup takes the whole site down. Contradicts fault-isolation requirement. |
| 10 pool connections **per process** | `services/shared/src/db.ts:16`, `config.ts:16` | 6 services × 10 = 60; a rolling deploy doubles it. See §3.4. |
| No liveness/readiness/metrics | `services/api/src/routes.ts:36` returns a constant | Uptime monitors cannot distinguish "degraded" from "down". |
| Prod memory limits already exceed 1 GB | `docker-compose.prod.yml` — 384+192+160+128+128+128+128 = **1,120 MB**, Caddy unlimited | The Compose budget in `ROADMAP.md:61` cannot fit Kafka + six services. |
| 12-function cap is load-bearing | exactly 12 files in `frontend/api/`; `funda.ts` is 80 KB generated, `macro.ts` is 89 KB with concalls/peers/deps inlined (`macro.ts:1-4`, `:1677`) | No 13th relay. New server work must go to EC2 or into an existing file. |
| CDN artefact sizes | `frontend/public/`: `signals.json` 29 MB, `analysis.json` 9.5 MB, `concalls.json` 3.3 MB, `news.json` 0.97 MB, `snapshot.json` 74 KB | `signals.json` already exceeds jsDelivr's per-file cap, hence `/sig/*` split (`frontend/scripts/split-signals.mjs`). |
| Snapshot covers 52 names, universe is 5,138 | `snapshot.json` `instruments: 52`, `universe.json` `count: 5138` | "Snapshot mode" is a **sample**, not the product. It must be labelled as such. |

---

## 1. Data classification

Five classes. The class decides the storage tier, the refresh owner, and the
freshness SLI — not the other way round.

| Class | Freshness budget | Owner of refresh | Storage of record | UI contract |
|---|---|---|---|---|
| **R0 — hot tick** | < 1 s, disposable | market-data (in-flight only) | none (Kafka/stream buffer) | never shown raw |
| **R1 — real-time** | ≤ 15 s p95 | market-data poller | `market.quote_latest` + memory | price badge with age |
| **R2 — near-real-time** | ≤ 60 s p95 | market-data / EC2 technicals job | `market.technicals_latest` | "as of HH:MM:SS", stale → hidden |
| **R3 — intraday** | ≤ 15 min | market-data (bars) | `market.candles` (1m/5m/15m/1h) | charts, sparklines |
| **D — daily** | ≤ 26 h | GitHub Actions nightly | `docs.*` + CDN artefact | "close of 05 Dec" |
| **W — weekly** | ≤ 8 d | GitHub Actions weekly | `ref.*` + CDN artefact | "updated weekly" |
| **S — static/archival** | months | Actions on change | `docs.*`/object storage | "filed 12 Aug 2025" |

### 1.1 Dataset → class matrix

| Dataset | Fields | Class | Today | Target refresh mechanism | Target store |
|---|---|---|---|---|---|
| NSE quotes (tape, ~120 names) | `price, changePct, prevClose, dayHigh/Low, volume, ts` | **R1** | `/api/live`, 12 s TTL, client 8 s/25 s (`ws.ts:471`) | single poller on EC2, 5–10 s, batched spark (20 symbols/call) → `market.quote_latest` + WS `snapshot` | memory + 1 row/symbol table |
| NIFTY 50 index | price, changePct | **R1** | Vercel relay + synthetic index (`market-data/index.ts:88`) | same poller (`^NSEI`) | same |
| Charts / OHLCV | 1m, 5m, 15m, 1h, 1d, 1wk | **R3** | `/api/chart`, 20 s TTL | poller appends bars; client reads from API, not Vercel | `market.candles` |
| Technical ratings (RSI/MACD/SMA/BB, TV score) | `rsi, macd, sma20/50/200, ta{tf}` | **R2** | `/api/tv` 60 s, `techscreen` 60 s | one TradingView scanner POST per 60 s on EC2; fan-out over WS/HTTP | `market.technicals_latest` (materialised, overwritten) |
| Screener rows (5,138 names) | price, RSI, `Recommend.All`, mcap, PE | **R2** (session), **D** (closed) | `/api/techscreen` 60 s but UI prefers stale file | live first, file only as labelled fallback | `market.technicals_latest` + `ref.screen_rows` |
| Macro commodities/FX | Brent, WTI, gold, silver, copper, alu, USDINR | **R2** | `/api/macro` 60 s + `max-age=60` | poller 60 s, publish to `market.macro_latest` | memory + table |
| News headlines | title, source, url, publishedAt | **R2** | `/api/news` RSS live (no cache) + `news.json` 3-hourly | RSS poller 5 min during session; CDN archive as reading list | `docs.news_archive` |
| Signals (live) | strategy, direction, strength, reason, ts | **R2** | WS only (`market.signals`) | algorithm-engine → WS + table | `market.signals` |
| Signals (history) | same, 90 days | **D** | `signals.json` nightly (29 MB) | nightly job writes DB, CDN for cold readers | `market.signals` + `/sig/*.json` |
| Fundamentals / valuation model | 34 columns + screens/verdict/opinion | **D** | `analysis.json` nightly, `/api/funda` 6 h TTL (`funda.ts:1784`) | nightly batch → `docs.fundamentals`; on-demand relay reads DB first | `docs.fundamentals` |
| Company profile / about / key points | HTML-reduced text | **S** | scraped per request (`macro.ts:1277`) | nightly + on-demand write-through | `docs.company_profiles` |
| Concall transcripts/analyses | quotes, SWOT, price reaction | **S** | `concalls.json` + `public/cc/*.json` (206 files), 2-hourly workflow | workflow writes to `docs.concalls` + object storage for PDFs | `docs.concalls` |
| Earnings-call AI briefs | read/compare JSON | **S** | `readCache` 24 h in a Vercel instance (`macro.ts:2032`) | persist on write; cache in memory | `docs.call_analyses` |
| Supply-chain dependencies | suppliers/customers, weight, source | **W** | `dependencies.json` weekly rotation | weekly job → `docs.dependencies` | `docs.dependencies` |
| Coverage / fills audit | gaps per symbol | **W** | `coverage.json`, `fills.json` Sundays | weekly | `ops.coverage` |
| Sector map | symbol → sector/industry | **W** | `sectors.json` | weekly | `ref.sectors` |
| Universe | 5,138 symbols, isin, mcap, cap band | **W** | `universe.json` | weekly | `ref.instruments` |
| Chart events (earnings, dividends) | date, type, value | **D** | `chart-events.json` | daily | `ref.chart_events` |
| TV ranking | buyability rank | **D** | `tv-rank.json` market-hours runs | daily | `market.tv_rank` |
| FII/DII flows | daily cash + F&O | **D** | `fii-dii.json` | daily | `docs.flows` |
| Paper trading state | cash, positions, equity curve | **D** (snapshot of a live sim) | `paper/*.json` on `automation-data` | Actions writes DB; files are read-model | `trade.*` |
| User watchlists, orders, trades | per-user | **R1 write / D read** | `watchlists`, `orders`, `trades` tables (only reachable with `VITE_API_URL`) | API → Postgres | `trade.*` |

### 1.2 Two rules that fall out of the classification

1. **A class never silently downgrades.** If R2 data cannot be refreshed, the
   field renders as `—` with reason, not as the last known value. Rationale: a
   stale technical rating is worse than no rating (it looks actionable).
2. **A class never upgrades on the cheap.** S/D data must never be presented as
   live. Today `snapshot.json` (nightly/simulated) is injected into the same
   store as live quotes (`ws.ts:669-693`) and only the global `mode` distinguishes
   them; per-widget provenance is required (§5.6).

---

## 2. Target architecture

### 2.1 Diagram

```text
                          ┌──────────────────────────────────────────┐
   browser ──HTTPS──►     │ Cloudflare DNS (free)                    │
                          │  app.<domain>   api.<domain>             │
                          └───────┬──────────────────┬───────────────┘
                                  │                  │
        ┌─────────────────────────▼──────┐   ┌───────▼──────────────────────────────┐
        │ Vercel Hobby (edge/CDN)        │   │ AWS EC2 t3.micro, 1 GB, ap-south-1    │
        │  • React SPA (static)          │   │  Caddy :443 (LE, HTTP/2, WS upgrade) │
        │  • 12 serverless relays:       │   │   ├── api        Fastify + WsHub     │
        │    live chart funda news       │   │   ├── market-data  ← sole upstream    │
        │    macro tv us attractive      │   │   │     poller (Yahoo/TV/RSS)         │
        │    techscreen vibe search      │   │   ├── algorithm-engine                │
        │    import  (+ /api/deps alias) │   │   └── executor (paper broker)         │
        │  • /snapshot.json /analysis... │   │  event bus: Kafka KRaft (Oracle) or   │
        │    same-origin stale fallback  │   │            Redis Streams (1 GB)       │
        └───────────┬────────────────────┘   └───────┬──────────────────────────────┘
                    │ proxy (optional, env-gated)    │
                    └──────────────► api.<domain> ◄──┘
                                                    │
                          ┌─────────────────────────▼───────────────────────────┐
                          │ Managed PostgreSQL — ap-south-1                      │
                          │  ref.*   (universe, sectors, events)                  │
                          │  market.*(candles, quote_latest, technicals_latest,   │
                          │           signals)                                    │
                          │  docs.*  (fundamentals, profiles, news archive,       │
                          │           concalls, call analyses, dependencies)      │
                          │  trade.* (users, accounts, orders, trades, equity)    │
                          │  ops.*   (coverage, freshness, artefact manifests)    │
                          └───────────────▲──────────────────────────────────────┘
                                          │ psql / pg
   ┌──────────────────────────────────────┴───────────────────────────────────────┐
   │ GitHub Actions (public repo, unlimited minutes)                              │
   │  nightly 03:00 IST : fundamentals, concalls, deps, signals, paper, snapshot   │
   │  market hours 4×/day: news, sector-news, tech-screen, tv-rank, paper marks    │
   │  2-hourly          : concall batch (30 names)                                 │
   │  weekly Sunday     : coverage audit + gap fill + sectors                      │
   │  writes: Postgres (source of truth) AND automation-data branch (CDN mirror)   │
   └──────────────────────────────────────────────────────────────────────────────┘
```

### 2.2 What runs where, and why

| Component | Runs on | Why there | What breaks if it moves |
|---|---|---|---|
| React SPA | Vercel CDN | Free, global edge, instant rollback by SHA | Nothing; it is static files. |
| 12 relays (`frontend/api/*.ts`) | Vercel functions | Already written, per-instance cache absorbs bursts, keeps the site alive when EC2 is dead | Moving them to EC2 makes EC2 a single point of failure for the **whole** site. |
| `api` + `WsHub` | EC2 | WebSockets need a long-lived socket; Vercel Hobby cannot host them | Without EC2 the app is relay-only (today's state). |
| `market-data` poller | EC2 | **One** owner of upstream calls. Caching in 12 Vercel instances multiplies Yahoo/TV load; one poller makes rate-limit math tractable | Back to per-instance polling → 429 storms. |
| `algorithm-engine` | EC2 | Consumes the same in-memory stream, sub-second signal latency | Signals become nightly-only (`signals.json`), i.e. not live. |
| `executor` (paper) | EC2 | Needs the tick stream and DB writes; stateful per account | Paper trading unavailable; pages must hide, not error. |
| Kafka KRaft | EC2 (Oracle profile) | 3 topics × 3 partitions is plenty; managed Kafka free tiers do not exist | On 1 GB it does not fit → Redis Streams behind the same interface (§7.3). |
| Postgres | Managed (RDS/Supabase/Neon) | 1 GB VM cannot host Kafka + PG + six Node processes; managed gives backups + failover story | Self-hosting PG on the same box means a full-disk or OOM kills market data too. |
| Batch jobs | GitHub Actions | Free, ephemeral, already the source of 20 artefacts; no RAM cost on the VM | Running them on the VM needs ~700 MB more and blocks on long scrapes. |
| CDN snapshot (`automation-data`) | jsDelivr + GitHub raw + same-origin | Zero-infra read model; survives EC2 **and** API outages | If removed, a dead API means an empty site. Keep it as the last rung. |

### 2.3 Request paths (what the browser actually does)

1. **Quotes (hot):** WS `snapshot` frames from `api` (≤ 2 s) → `/api/live` relay
   (8 s) → `/api/live` proxy to EC2 → CDN `snapshot.json` (labelled, hours old).
2. **Chart (warm):** `/api/chart` Vercel relay (20 s) → EC2 `/api/v1/candles`
   (authoritative, includes the just-closed bar) → stale Vercel cache.
3. **Technicals (warm, must be fresh):** `/api/techscreen` or `/api/tv` (60 s) →
   **only then** `tech-screen.json`, and only if `asOf` ≤ 15 min, otherwise render
   unavailable.
4. **Research (cold):** `/api/funda` → DB `docs.fundamentals` → on-demand scrape
   → `analysis.json` (labelled with `generatedAt`).
5. **Account/trading:** `VITE_API_URL` → `api.<domain>` only. Never faked from
   static files (today `RequireAuth.tsx:17` already gates this correctly).

---

## 3. Managed Postgres choice

### 3.1 Comparison for *this* workload

Workload shape: ~54 hot symbols × ~483 bars/day ≈ **26 k rows/day**; 5,138 symbols
for daily bars/screens; ~25 MB of archival JSON (49 MB of published artefacts
minus the 29 MB `signals.json` time-series history); 6 services; one small VM;
India-first users.

| Dimension | **AWS RDS** `db.t3.micro` | **Supabase** Free | **Neon** Free |
|---|---|---|---|
| Storage included | **20 GB** gp2/gp3 | **0.5 GB** | **0.5 GB** (per project) |
| Compute | 1 vCPU burst, 1 GB RAM, always on | shared, always on until paused | 0.25 CU, autosuspend after ~5 min idle |
| Max connections | ~**112** (`LEAST(mem/9.5MB, 5000)`) | 60 direct / ~200 pooled (Supavisor) | 100 direct / thousands via PgBouncer pooler |
| Pooler | none built in → self-host PgBouncer | Supavisor (transaction mode) | PgBouncer (transaction mode) |
| Branching | **no** | no (paid feature) | **yes** — copy-on-write, per-PR DB |
| Region (India) | **ap-south-1 Mumbai** | **ap-south-1 Mumbai** | **no India region** (nearest `ap-southeast-1`) |
| Latency from EC2 | < 1 ms same-AZ | 1–5 ms same-region | 35–60 ms cross-region |
| Backups | automated, 0–35 d, 20 GB free | daily, 7 d (free) | PITR 24 h–7 d (plan-dependent); branching is the real safety net |
| Auto-pause | no | after ~7 days idle | after ~5 min idle (cold start ~500 ms) |
| Free-tier duration | **12 months only** | indefinite | indefinite |
| Vendor lock-in | low (plain PG, VPC) | medium if you use Auth/Storage/RLS | low (plain PG + branches) |
| Fits 26 k rows/day for 2 y | **yes** (~1.6 GB) | only with retention (~320 MB) | only with retention (~320 MB) |
| Fits 5,138-symbol daily history 10 y | yes (~1.5 GB) | no | no |

### 3.2 Recommendation

- **Production: AWS RDS PostgreSQL `db.t3.micro`, `ap-south-1`, single-AZ, 20 GB
  gp3, 7-day automated backups, private subnet.**
  Reasons: same-region sub-millisecond latency for an API that writes bars every
  few seconds; 20 GB removes the retention argument from day one; automated
  backups + VPC + IAM is the only option here that survives a "we lost the VM"
  story without a human; it is already the documented plan
  (`docker-compose.prod.yml:8`, `ROADMAP.md:27`).
  Accepted cost: the free tier expires at month 12 (≈ $15–25/mo afterwards) and
  mirroring to Oracle later means a `pg_dump`/restore, not a flip.

- **Staging: Neon Free.** Branch-per-PR maps exactly onto the existing PR preview
  flow; scale-to-zero means a staging DB costs nothing between demos; no
  12-month cliff. Cross-region latency is irrelevant for staging. 0.5 GB is
  enough because staging gets fixtures, not 5,138 symbols.

- **Later (month 6+, optional): Supabase Free for the `docs` schema only.**
  The durable, rarely-changing data the owner described — concalls, profiles,
  fundamentals, news archive, call analyses — is **~15 MB** of JSON today
  (`analysis` 9.5 MB + `concalls` 3.3 MB + `cc/` 3.2 MB + `news` 1 MB +
  `dependencies` 0.8 MB; the 49 MB of published artefacts also include the
  29 MB `signals.json`, which is time-series and does not belong here).
  That fits 0.5 GB with room for years. Keep it a separate logical database so a
  Supabase pause can never stop quotes. Do **not** use Supabase Auth/Storage/RLS:
  that is where the lock-in lives; plain tables + `pg_dump` is the exit.

- **Explicitly not recommended now:** Supabase as the *primary* production DB.
  0.5 GB forces a retention policy on day one, the free project pauses after a
  week of inactivity (a quiet weekend + a demo is a bad combination), and mixing
  its auth/storage features into a trading app is the highest lock-in path.

### 3.3 Schema split (matches §1 classes)

```sql
-- ref: slowly changing reference data (weekly)
ref.instruments(symbol PK, name, isin, exchange, sector, industry, mcap, cap_band, status)
ref.sectors(symbol PK, sector, industry, updated_at)
ref.chart_events(symbol, event_date, kind, value, PK(symbol, event_date, kind))

-- market: time-series + last-known values (seconds → years)
market.candles(instrument_id, timeframe, ts, o,h,l,c,v, PK(instrument_id,timeframe,ts))
market.quote_latest(symbol PK, price, prev_close, change_pct, day_high, day_low, volume, source_ts, ingested_at)
market.technicals_latest(symbol PK, rsi, macd, sma20, sma50, sma200, tv_score, ta jsonb, as_of)
market.signals(id, instrument_id, strategy, direction, price, strength, reason, indicators jsonb, ts)
market.tv_rank(as_of, symbol, score, rank)

-- docs: durable research (archival, the Supabase candidate)
docs.fundamentals(instrument_id PK, ...34 cols..., model jsonb, as_of)
docs.company_profiles(symbol PK, about_html, key_points, peers jsonb, as_of)
docs.news_archive(id, symbol, title, source, url, published_at, fetched_at)
docs.concalls(symbol, quarter_end, transcript_url, summary, swot jsonb, price_reaction jsonb, PK(symbol,quarter_end))
docs.call_analyses(id, symbol, kind, brief jsonb, model, created_at)
docs.dependencies(symbol, counterparty, relation, weight, source, checked_at)

-- trade: user state (must be transactional)
trade.users, trade.accounts, trade.positions, trade.orders, trade.trades, trade.equity_curve, trade.watchlists

-- ops: observability + release bookkeeping
ops.freshness(dataset PK, last_ok_at, last_error, error_count)
ops.artefact_manifest(name PK, git_sha, generated_at, sha256, rows)
ops.coverage(run_at, symbol, missing text[])
```

Retention (enforced by a nightly `DELETE` in Actions, not by a cron on the VM):

| Table | Keep | Steady-state rows (54 symbols) |
|---|---|---|
| `market.candles` timeframe `1m` | 30 d | ~607 k |
| `5m` | 180 d | ~729 k |
| `15m` | 2 y | ~675 k |
| `1h` | 5 y | ~473 k |
| `1d` | forever | ~135 k (10 y) |
| `market.signals` | 90 d | ~50 k |
| `docs.*` | forever | < 100 k |

≈ **2.6 M rows / ~320 MB** at steady state → fits even a 500 MB free Postgres, but
the 5,138-symbol daily history (~1.5 GB) does not. That is the whole reason the
primary stays on 20 GB RDS.

### 3.4 Connection pooling — why 6 × 10 is unsafe

Current code:

- `services/shared/src/db.ts:7-17` creates one `pg.Pool` per process with
  `max: config.pg.max` (default **10**, `config.ts:16`).
- `pool` is constructed at **module import**, so even `scripts/db/apply-schema.ts`
  and test harnesses open connections.
- Six long-lived services → 6 × 10 = **60** steady connections.

Against `db.t3.micro` (~112 max connections, ~5 reserved for superuser):

| Scenario | Connections | Result |
|---|---|---|
| Normal steady state | 60 | 54% used; fine |
| Rolling deploy (`docker compose up -d` starts new before stopping old) | **120** | `FATAL: sorry, too many clients already` — the new service crash-loops, the old one is then stopped → **API down** |
| Nightly Actions run (`apply-schema` + 6 services + psql) | 60 + 70 | same failure, at 03:00, on the job that publishes the snapshot |
| One leaky path (e.g. `withTransaction` without `release`) | +N | exhausted in minutes, no alarm |

This is a **site-down** failure caused by a config default, not by load. Fix:

1. **PgBouncer in transaction mode** on the VM (or the provider pooler) is the
   only connection the DB sees. `max_client_conn = 400`,
   `default_pool_size = 25`, `reserve_pool_size = 5`.
2. Set `PG_POOL_SIZE=4` per service (API 6, batch jobs 2) → **≤ 26** direct
   connections even during overlap.
3. Add `statement_timeout=5000`, `idle_in_transaction_session_timeout=10000`,
   `connectionTimeoutMillis=3000` (`db.ts:15` already has 5 s; tighten).
4. Health check asserts `pool.totalCount < 80% of max` and exposes
   `db_pool_waiting` — a pool-exhaustion alarm beats a 500.
5. Transaction-mode pooling forbids session state: no `LISTEN/NOTIFY`, no
   `SET`-per-session, no advisory locks held across statements. The current
   queries are all single-statement or explicit `BEGIN/COMMIT`
   (`db.ts:33-46`), so this is compatible today. `pg` does not use named
   prepared statements by default — keep it that way.
6. If Supabase/Neon is used, point at the **pooled** port (6543 on Supabase,
   `-pooler` host on Neon) and keep the direct host only for migrations.

---

## 4. Real-time strategy

### 4.1 Option comparison

| Option | Freshness | Cost | Rate-limit risk | Verdict |
|---|---|---|---|---|
| Yahoo `v8/finance/chart` (today) | 0–60 s, unofficial, sometimes 15 min delayed | free | high; shared Vercel egress IPs, 429s common | **fallback only**, owned by one poller |
| Yahoo `v8/finance/spark` batch (today) | same | free | lower: 20 symbols/call (`live.ts:403-405`) | **primary free path** |
| TradingView scanner (`tv.ts`, `techscreen.ts`, `us.ts`) | ~15 s on their side | free, unofficial | low: **1 POST = 200–1500 symbols** | **primary technical source** |
| NSE/BSE licensed feed (TrueData, GDFL, NSE Data) | true tick | ₹1,000–3,000/mo retail | contract | the honest upgrade when the product earns |
| Broker WebSocket (Zerodha Kite, Upstox) | true tick | free with an account, needs daily login token | ToS-restricted for redistribution | possible later, not in scope |
| Own WebSocket from EC2 | as good as the upstream | free | — | **the delivery mechanism**, not a source |

**Key asymmetry:** quote polling is per-symbol and expensive; technical scanning is
per-market and cheap. That is why technicals can be genuinely 60 s fresh for free,
while quotes are the constraint.

### 4.2 Rate-limit arithmetic (why the current relay does not scale)

`frontend/api/live.ts` fetches the 120-name tape in 6 spark calls per bundle
(`:480-487`), TTL 12 s (`:528`), and the client polls every 8 s in session
(`ws.ts:471`).

| Scenario | Upstream calls/hour |
|---|---|
| 1 warm instance, 8 s client poll | 7.5 bundles/min × 6 = **2,700/h** |
| 5 Vercel instances (autoscale + cold starts) | **13,500/h** across shared egress IPs |
| Target: EC2 single poller, 10 s, 120 names | 360 bundles/h × 6 = **2,160/h**, one source IP, measurable |

The fix is not a bigger cache — it is **fewer callers**. One poller also makes
`Retry-After` handling, backoff, and per-host budgets possible; per-instance
caches cannot coordinate.

### 4.3 Caching layers (and what each is for)

| Layer | Where | TTL | Serves | Invalidation |
|---|---|---|---|---|
| **L0** in-process snapshot map | EC2 `api` (`MarketStore`) | 1–3 s (stream-driven) | WS + REST reads, zero upstream calls | Kafka/stream event |
| **L1** poller cache | EC2 `market-data` | 5–10 s | L0 and the relays | timer |
| **L2** relay memory cache | Vercel function instance | 12 s / 20 s (as today) | users hitting the same warm instance | TTL only |
| **L3** edge cache | Vercel/CDN | `s-maxage=5` for quotes, `s-maxage=45` for technicals | burst traffic, anonymous readers | `stale-while-revalidate` |
| **L4** durable last-known | `market.quote_latest` / `technicals_latest` | overwritten, `as_of` kept | cold start, EC2 down | — |
| **L5** artefact snapshot | `automation-data` + same-origin | hours | total-outage fallback | repo push |

**Stale-while-revalidate contract** (implement in `live.ts` and the new
`/api/v1/quotes`):

```
Cache-Control: public, max-age=0, s-maxage=5, stale-while-revalidate=25, stale-if-error=300
X-Data-Age: 7            # seconds since upstream ts
X-Data-Source: yahoo|ec2|stale
```

Rules: serve stale up to 5 min on upstream failure, but **always** emit
`X-Data-Age`; never serve stale past 15 min for R1/R2 — return `503` with
`{"error":"stale","asOf":...}` so the UI can be honest.

### 4.4 What "real-time" realistically means on free infrastructure

| Claim | Reality | How to say it in the UI |
|---|---|---|
| Quotes | 5–15 s from our cache; upstream delay unknown, often 0–60 s, off-exchange-hours frozen | "≈10 s delayed" with age counter |
| NIFTY index | derived; in `REAL_DATA=1` the index snapshot is synthetic (`market-data/index.ts:88`, `:184`) | Mark as "computed". Do not ship a synthetic index labelled live (issues.md B2). |
| Technicals | 60 s, computed by TradingView, one POST per minute | "as of 12:04:31" |
| Charts (1m) | last closed bar + live partial bar | fine |
| Signals | strategy output on 1m bars; nightly `signals.json` is **history**, not live | live only when WS mode; otherwise "last session" |
| News | 5 min poll; RSS itself is minutes behind | "fetched 2 min ago" |
| Fundamentals/concalls | days to months | filed date |

Anything stronger requires a licensed feed. Say so on the pricing/status page
rather than letting the banner imply tick data.

### 4.5 Freshness SLIs and display rules

| SLI | Definition (measured server-side) | Target in session | Target closed | Alert |
|---|---|---|---|---|
| `quote_age_p95` | `now − max(quote.source_ts)` at the poller | **≤ 15 s** | ≤ 5 min | > 30 s for 2 min |
| `quote_coverage` | symbols with a quote < 60 s old / tape size | ≥ 98% | ≥ 95% | < 90% |
| `technical_age_p95` | `now − technicals_latest.as_of` | **≤ 60 s** | ≤ 60 min | > 5 min |
| `chart_lag_p95` | `now − last 1m bar close` | ≤ 90 s | n/a | > 5 min |
| `ws_lag_p95` | client `now − frame.ts` | ≤ 2 s | ≤ 10 s | > 5 s |
| `signal_age` | `now − max(signals.ts)` | ≤ 5 min (if engine on) | n/a | > 15 min |
| `snapshot_age` | `now − snapshot.generatedAt` | ≤ 4 h (3-hourly runs) | ≤ 26 h | > 8 h / 30 h |
| `news_age` | `now − max(published_at)` | ≤ 15 min | ≤ 2 h | > 60 min |
| `batch_ok` | last Actions run conclusion per workflow | green | green | 1 red |

**Display rules (implement once, in a small `DataBadge` component):**

| Condition | Render |
|---|---|
| WS open, `lastEventAt < 10 s`, market open | green dot + "Live" |
| `mode ∈ {live, relay}`, market open, age 10–60 s | amber dot + "Delayed 34 s" |
| `mode = polling` (REST only) | grey + "Polling · 4 s" + banner (`StatusBanner.tsx:17`) |
| `mode = snapshot` | amber + "Last published snapshot · 3 h old" + **"quotes not live"** |
| `mode = offline` | red + "No data" + retry button; never an empty 200 |
| technical `asOf` > 15 min | value replaced by `—`, tooltip "technical data stale (>15 min)" |
| market closed | "Market closed · last session 05 Dec" instead of any live claim |
| `source = 'stale'` | keep the number, add the age; suppress green styling |

Rule of thumb: **green requires three facts** (transport live, age under budget,
market open). Two of three is amber.

---

## 5. Fault isolation

### 5.1 Health model

Three endpoints per service, all free of side effects:

| Endpoint | Answers | Used by | Must not do |
|---|---|---|---|
| `GET /health/live` | process is running and the event loop turns | Docker healthcheck, restart policy | touch DB/Kafka |
| `GET /health/ready` | can serve traffic: DB ping ≤ 1 s, stream consumer assigned, upstream circuit closed | Caddy/Compose `depends_on`, deploy gate | write |
| `GET /api/status` (public) | matrix of dependency states, `200` even when degraded | UptimeRobot, status page, frontend banner | leak secrets/hostnames |

`/api/status` shape:

```json
{
  "ok": true,
  "degraded": ["technicals"],
  "version": "3f2a1c9",
  "generatedAt": "2026-12-06T09:31:02Z",
  "checks": [
    { "name": "web",        "state": "ok",       "latencyMs": 42 },
    { "name": "api",        "state": "ok",       "latencyMs": 8 },
    { "name": "db",         "state": "ok",       "latencyMs": 3 },
    { "name": "stream",     "state": "ok",       "lag": 12 },
    { "name": "quotes",     "state": "degraded", "ageSec": 47, "detail": "yahoo 429, serving cache" },
    { "name": "technicals", "state": "down",     "detail": "scanner blocked" },
    { "name": "batch",      "state": "ok",       "lastRun": "2026-12-06T03:12Z" }
  ]
}
```

Why `200` on degraded: a monitor that only looks at HTTP status cannot tell
"one panel is stale" from "the API is gone". The status page reads `degraded[]`
and `checks[].state`; only `web=down` or `api=down` is a site-down page.

### 5.2 Circuit breakers and bulkheads

| Dependency | Breaker | Open after | Half-open probe | Fallback |
|---|---|---|---|---|
| Yahoo chart/spark | per host (`query1`, `query2`) | 5 failures / 30 s | 1 request / 30 s | cached quote, then `503 stale` |
| TradingView scanner | per market (`india`, `global`) | 4 failures / 60 s | 1 / 60 s | `technicals=null` (never old file) |
| Screener.in / Finology | global | 5 failures / 2 min | 1 / 2 min | DB copy with `as_of`, labelled |
| Google News RSS | global | 3 failures / 60 s | 1 / 60 s | cached headlines ≤ 2 h |
| Postgres | one breaker for reads, one for writes | 5 failures / 10 s | 1 query | read → CDN artefact; write → `503` |
| Kafka/stream | producer | 5 failures / 15 s | metadata fetch | buffer in memory (bounded 1 MB), then drop-oldest |

Bulkheads (separate resource pools so one slow path cannot starve the rest):

- **DB:** `read` pool (6) vs `trade` pool (4) vs `batch` pool (2).
- **Upstream:** one concurrency limiter per host (`p-limit`): yahoo 8, TV 2,
  screener 2, RSS 2. Today `market-data/src/real-data.ts:142` uses 8 workers and
  `live.ts:453` uses 6 — those numbers belong in config, not literals.
- **WS fan-out:** cap broadcast to symbols a client subscribed to. Today
  `WsHub.broadcast` (`hub.ts:21`) sends every frame to every client; 100 clients ×
  54 snapshots / 3 s ≈ 1,800 frames/s on a t3.micro for no benefit.
- **CPU:** the 4 s/8 s client timers (`ws.ts:273`, `:471`) are already
  guarded against overlap (`inFlight` flags) — keep that pattern in any new poller.

### 5.3 Timeouts (all explicit, none infinite)

| Hop | Timeout | Where |
|---|---|---|
| browser → API | 20 s | `frontend/src/api.ts:32` (already) |
| browser → relay | 8–28 s per feature | `fetchWithTimeout(..., 12_000/25_000/28_000)` in components |
| Vercel function → upstream | 5–9 s | `live.ts:293` 7 s, `tv.ts:82` 9 s, `news.ts:67` 8 s |
| API → DB connect | 3 s (tighten from 5 s, `db.ts:15`) | `pg.Pool` |
| API → DB statement | 5 s | `statement_timeout` |
| service → Kafka | 10 s produce, 30 s session | `kafka.ts:81` |
| Vercel function total | 15–30 s | `frontend/vercel.json` |

### 5.4 Degradation ladder (exists today, needs repair)

`frontend/src/ws.ts:19` defines `FeedMode = 'live' | 'relay' | 'polling' |
'snapshot' | 'offline'` and the transitions are:

```
ws.open      → live      (stops polling)                         ws.ts:764
ws.close     → offline → startPolling() + backoff reconnect      ws.ts:809
poll.ok      → polling   (4 s cadence)                           ws.ts:249/273
relay.ok     → relay     (8 s session / 25 s closed)             ws.ts:460/471
relay.fail   → snapshot  (if snapshots exist)                    ws.ts:465
```

Defects to fix while implementing this design:

| # | Defect | File:line | Fix |
|---|---|---|---|
| D1 | A relay failure sets `snapshot` even when nothing was ever loaded, so the banner claims "last published snapshot" with empty data | `ws.ts:465` | check `Object.keys(snapshots).length` **and** `snapshotAt != null`; otherwise stay `offline` |
| D2 | `onclose` sets `offline` then starts polling **and** the relay loop keeps running → two schedulers, double traffic, flickering mode | `ws.ts:809-817`, `startRelay` | one scheduler with a priority ladder; relay is skipped while `mode==='polling'` |
| D3 | `relay` renders **no banner** — the user cannot tell 8 s Yahoo polling from a true WS stream | `StatusBanner.tsx:9` | show "≈8 s delayed" for relay with market open |
| D4 | Reconnect backoff is capped at 15 s but never jittered; every client retries in lockstep after an outage | `ws.ts:815` | full jitter: `random() * min(2^retry * 1s, 30s)` |
| D5 | Snapshot is loaded *once* then only retried while `mode==='offline'` — once a quote exists it never refreshes the CDN copy | `ws.ts:697-707` | refresh snapshot on a 30–60 min timer, independent of mode |
| D6 | `snapshot.json` instruments overwrite live quotes on load (same key space) | `ws.ts:681-684` | tag each snapshot with `source`/`asOf`; never let an older `asOf` overwrite a newer one |
| D7 | No per-widget provenance; one global `mode` for the whole app | store shape | add `provenance: Record<symbol, {source, asOf}>` |

### 5.5 Status model — "one service degraded" vs "site down"

Three independent planes. A failure is scoped to a plane, and each plane has its
own user-facing surface.

| Plane | Components | User-facing surface | Site-down? |
|---|---|---|---|
| **Delivery** | Vercel, DNS/CDN, static bundle | whole page | **yes** if down |
| **Live** | EC2 api/WS, poller, stream | ticker, charts, status banner | no |
| **Research** | Postgres, Actions, CDN artefacts | badges + "as of" on panels | no |
| **Account** | EC2 api + Postgres `trade.*` | Trading/Algorithms nav item | no |

The frontend should compute a `siteHealth` value from those planes and render:

| `siteHealth` | Condition | UI |
|---|---|---|
| `live` | delivery ok, feed ok, age in budget | normal; no banner |
| `delayed` | delivery ok, feed ok, age over budget | amber banner with age; numbers still shown |
| `degraded` | delivery ok, ≥1 plane down (feed/research/account) | grey banner naming the plane; affected panels collapsed with reason; **rest of app fully usable** |
| `offline` | delivery ok, all data planes down | read-only snapshot view + retry |
| `down` | delivery down | separate static status page (not on Vercel) |

`RequireAuth.tsx:17` (`backendLive = mode === 'live' || 'polling'`) is already the
right pattern: gate a feature on its own plane, not on a global flag.

### 5.6 Failure-mode table

| Failure | User impact | Detection | Automatic fallback | Must not happen |
|---|---|---|---|---|
| EC2 VM down (whole box) | no WS, no account/trading, no live signals; **quotes/charts/news/technicals still served by the 12 Vercel relays** | UptimeRobot → `api.<domain>/health/live` 2× fail | frontend already in `relay`; `RequireAuth` hides trading; banner "Trading unavailable" | the whole site showing an error page |
| `api` process crash, Caddy alive | `/api/*` 502; relays unaffected | healthcheck 30 s, Docker restart | restart policy + relay ladder | 502 storm on static assets (Caddy serves only /api and /ws) |
| Kafka/stream down | WS goes silent; poller publish fails; executor stops | consumer lag + `lastEventAt` age | API keeps `MarketStore`; `/api/instruments` still answers; client polls relay | API `process.exit(1)` — **remove the `kafkaReady()` hard fail at `api/src/index.ts:73`** |
| Postgres down | portfolio/orders/news-history/signals 500; quotes/charts fine (in-memory) | `/health/ready` db check; `db_pool_waiting` | market routes keep serving; research routes fall back to CDN with `asOf`; trading disabled | every route 500 because boot required DB (`:72`) |
| DB connection exhaustion | authenticated routes 500/timeout | pool metric; `pg_stat_activity` | PgBouncer queue + `statement_timeout` | silent hangs (needs 3 s connect timeout) |
| Yahoo 429/blocked | quote age grows | `quote_fetch_total{outcome="429"}` | L1 cache → L4 last-known → `503 stale` after 15 min | showing old prices as live |
| TradingView blocked | technical ratings unavailable | breaker open + `technical_age` | render `—`; **no** silent 3-hour-old `tech-screen.json` | stale rating presented as current |
| Screener.in blocked | no new fundamentals | breaker + `fundamentals.as_of` age | DB copy, labelled "as of <date>" | empty panel / 500 |
| jsDelivr or GitHub raw down | CDN snapshot ladder fails | synthetic check in `data-validate.yml` | next rung (raw → same-origin `/snapshot.json`) | offline gate stuck (already retries 30 s, `ws.ts:697`) |
| GitHub Actions failed/skipped | snapshot/analysis age grows | workflow conclusion + `snapshot_age` | previous artefact stays live (pre-stage design) | publishing a partial force-push (pre-stage + validate already prevent) |
| **Vercel down** | **entire site down** | external monitor on `app.<domain>` | Cloudflare Worker (free 100k req/day) serving a static "status + links" page from a different host | pretending this is recoverable in-app |
| Corporate proxy blocks WS | no live stream | `onclose` | `polling` → `relay` (exists) | infinite reconnect loop at full rate (jitter + cap) |
| Client tab throttled (background) | timers coalesce; age spikes | `lastEventAt` | `document.visibilitychange` → refresh on focus | freeze / render storm (already guarded by `fetchWithTimeout`) |

---

## 6. Implementation plan for this repo

Ordered so every phase leaves a working site. Nothing here requires a 13th
Vercel function.

### 6.1 Phase 0 — correctness before new infra (1–2 days, no new services)

1. **Fix the technical-data ladder** (`frontend/src/lib/screenData.ts:20-51`):
   try `/api/techscreen` **first**, then the CDN files with `asOf` enforcement
   (reject `> 15 min` during session), then throw a typed `StaleTechnicalError`.
   Render `—` + reason. Also fix `pages/Test.tsx`/`AttractiveScan.tsx` if they
   read the file directly.
2. **Per-widget provenance** in `frontend/src/ws.ts`: add
   `provenance: Record<string, { source: 'ws'|'relay'|'poll'|'snapshot'; asOf: number }>`
   and the "never overwrite newer with older" rule (D6).
3. **Repair the ladder** (D1–D5 above) and add a `DataBadge` used by `Ticker`,
   `Dashboard`, `Stock`, `Test`.
4. **Stop the relay from being invisible** (D3) and add `market closed`
   handling to `StatusBanner.tsx`.
5. **Prove the fallbacks with a test harness**: `scripts/test/` suites that mount
   the store and feed it (a) WS frames, (b) relay failure, (c) snapshot with old
   `generatedAt`. This is the regression net for every later phase.

### 6.2 Phase 1 — EC2 hot path with real WS (3–5 days)

| Work | File(s) | Detail |
|---|---|---|
| Health endpoints | `services/api/src/routes.ts`, new `services/shared/src/health.ts` | `/health/live` (no deps), `/health/ready` (db+stream), keep `/api/health` as a redirect for old monitors |
| Soft dependency boot | `services/api/src/index.ts:72-73`, all `services/*/src/index.ts` | boot degraded; retry DB/stream in background; log `degraded=true`; only `/health/ready` fails |
| Public status | `services/api/src/routes.ts` | `/api/status` per §5.1, cached 5 s, `no-store` for the rest |
| Quote poller | `services/market-data/src/real-data.ts` | 8–10 s cadence, spark batching (20/call), per-host limiter, 429 backoff, `X-Data-Age` source ts |
| Technicals poller | new `services/market-data/src/technicals.ts` | one scanner POST/60 s (india) + macro; publish to stream topic `market.technicals`; upsert `market.technicals_latest` |
| WS subscription filter | `services/api/src/hub.ts` | `subscribe(symbols)` message; broadcast only matching symbols + always the index |
| Relay proxy | `frontend/api/live.ts`, `chart.ts`, `tv.ts`, `techscreen.ts` | if `process.env.API_ORIGIN` is set: fetch EC2 first (3 s timeout), fall back to today's Yahoo/TV path; pass through `X-Data-Age`; **keeps 12 functions** |
| Deploy | new `.github/workflows/deploy-backend.yml` | OIDC → AWS, `TAG=<sha>`, `docker compose -f docker-compose.prod.yml up -d --wait`, smoke `/health/ready`, rollback tag on failure |
| Frontend env | `deploy.yml:46` | add `--build-env VITE_WS_URL=wss://api.<domain>/ws` (without it `ws.ts:747` never connects) |

Acceptance: `curl -sI https://app/api/live | grep X-Data-Age` < 15; WS `ready`
frame received; kill Kafka → site still serves quotes; kill DB → quote routes
still 200.

### 6.3 Phase 2 — Postgres as source of truth for cold data (1 week)

1. **Migrations**: replace "apply schema at API boot" (`docker-compose.prod.yml:95`)
   with `scripts/db/migrations/00X_*.sql` + a one-shot job in the deploy
   workflow. `001_auth_accounts.sql` already sets the pattern; add
   `002_schemas.sql` (ref/market/docs/trade/ops), `003_timeseries.sql`,
   `004_docs.sql`, `005_ops.sql`.
2. **Split the writes**: keep `services/fundamentals`, `services/news` as they are
   for the simulator, but make the **Actions jobs** the writers of `docs.*`
   (`scripts/ci/fundamentals.ts`, `news.ts`, `concalls.ts`, `dependencies.ts`):
   `INSERT ... ON CONFLICT` keyed by `(symbol, as_of)`. Dual-write: DB first,
   then the JSON artefact, so the CDN mirror stays a read model.
3. **Read-through in the API**: `GET /api/v1/fundamentals?symbols=` returns DB
   rows + `as_of`; only if absent, call the on-demand scrape (today's
   `frontend/api/funda.ts` logic) and persist. Same for profiles/concalls.
4. **Move the CDN artefacts to `ops.artefact_manifest`** with `sha256` and row
   counts; extend `scripts/ci/validate-artifacts.ts` to write the manifest.
5. **Freshness table + job**: a small Actions step writes `ops.freshness` after
   each run; `/api/status` reads it (so batch health is visible without scraping
   GitHub).

### 6.4 Phase 3 — metrics, alarms, and the status page (3–4 days)

| Metric | Type | Labels | Alarm |
|---|---|---|---|
| `quote_fetch_total` | counter | `source, outcome` | 429 rate > 10% for 5 min |
| `quote_age_seconds` | histogram | `symbol_tier` (tape/watch) | p95 > 30 s |
| `technicals_age_seconds` | gauge | `market` | > 300 s in session |
| `ws_clients` / `ws_dropped_total` | gauge/counter | — | drop rate > 1% |
| `stream_consumer_lag` | gauge | `topic, group` | > 500 for 2 min |
| `db_pool_{total,idle,waiting}` | gauge | `pool` | waiting > 0 for 1 min |
| `http_request_duration_seconds` | histogram | `route, status` | p95 > 1 s |
| `feed_mode_total` | counter (client beacon) | `mode` | `snapshot` share > 20% |

Ship with `prom-client` via Grafana Alloy (`ROADMAP.md:25`) — 10 CloudWatch custom
metrics is not enough, and CloudWatch is kept for EC2/RDS alarms only.
Add a client beacon `POST /api/beacon` (fold into an existing function) that
reports `{mode, wsLagMs, ageSec}` every 60 s; without it the server cannot know
what users actually experience.

Status page: static HTML on GitHub Pages (never on Vercel), reading
`https://api.<domain>/api/status` client-side; UptimeRobot monitors
`app.<domain>`, `api.<domain>/health/live`, and one CDN artefact URL.

### 6.5 Phase 4 — licensed-feed seam (when revenue justifies it)

Keep the poller behind an interface:

```ts
// services/market-data/src/sources/types.ts
export interface QuoteSource {
  readonly name: string;
  quotes(symbols: string[]): Promise<LiveQuote[]>;
  bars(symbol: string, tf: Timeframe, limit: number): Promise<OHLCV[]>;
}
```

`yahoo.ts` (today) and `licensed.ts` (later) implement it; `market-data` picks by
env. Nothing above the poller changes. This is the whole reason to keep the
poller as a separate module rather than inside the Vercel relay.

### 6.6 Migration path off the static/CDN design

| Step | Read path | Write path | Rollback |
|---|---|---|---|
| 0 (today) | CDN artefacts + 12 relays | Actions → git branch | revert branch |
| 1 | relays proxy EC2 when reachable | Actions → git (unchanged) | unset `API_ORIGIN` |
| 2 | API → DB, relays → API, CDN as L5 | Actions → DB, then git mirror | point reads back at CDN |
| 3 | as step 2 + WS preferred | same | disable WS via `VITE_WS_URL` |
| 4 | delete the branch-ref CDN from the *fresh* ladder (keep as explicit "archive" view) | — | — |

Do not remove the CDN rung until `/api/status` has shown 30 days of
`delivery=ok, feed=ok` and `snapshot_age` alarms are quiet.

---

## 7. Cost and limits

### 7.1 Free-tier ledger

| Service | Free allowance | Our expected use | Breaks at | Mitigation |
|---|---|---|---|---|
| EC2 `t3.micro` | 750 h/mo, **12 months**, 1 GB RAM, 30 GB EBS | 730 h always-on | month 13 (≈ $8–10/mo) or when RSS > 1 GB | Oracle A1 (4 OCPU/24 GB) or Lightsail $5 |
| RDS `db.t3.micro` | 750 h, **20 GB**, 20 GB backup, 12 months | ~320 MB steady, < 5 GB/yr | month 13 (≈ $15–25/mo); 112 connections | Neon/Supabase + retention, or PG on Oracle |
| S3 | 5 GB, 20 k GET, 2 k PUT | nightly `pg_dump` ~30–80 MB gz × 7 | > 5 GB or > 20 k GET | lifecycle → delete after 30 d |
| CloudWatch | 10 custom metrics, 10 alarms, 5 GB logs | infra alarms only | 11th metric | metrics → Grafana Cloud |
| Vercel Hobby | **12 functions (hard)**, 100 GB bandwidth, function-duration cap, **non-commercial** | 12 relays, ~2–5 GB/mo | 13th function; commercial use is a ToS risk | consolidate into an existing file; Pro $20/mo when it earns |
| GitHub Actions | public repo: unlimited (fair use), 20 concurrent | full 40 min ×1 + news 4×10 min + concalls 12×≤90 min + weekly 60 min | goes private (2,000 min/mo) — concalls alone can exceed that in a day | keep repo public or cut `CONCALL_PER_RUN`/cadence |
| jsDelivr | free, no SLA, **~20 MB per file**, long branch-ref TTL | `signals.json` 29 MB → split `/sig/*` | larger files; stale edge copies | never put R1/R2 data behind it |
| Grafana Cloud | 10 k series, 50 GB logs, 14 d | 1 VM + 6 services | series/log volume | drop noisy labels |
| UptimeRobot | 50 monitors, 5 min | 3 monitors | — | — |
| Sentry | 5 k errors/mo | 1 project | noisy loops | sampling + ignore list |
| NSE licensed feed | not free | ₹1–3 k/mo | n/a | Phase 4 seam |

### 7.2 1 GB RAM budget

`docker-compose.prod.yml` as written: 384 (Kafka) + 192 (api) + 160 (market-data)
+ 128 (executor) + 128 (fundamentals) + 128 (algorithm-engine) + 128 (news) =
**1,120 MB**, plus Caddy (no `mem_limit`) and the OS. This cannot run; the box
will OOM and the OOM killer will pick Kafka or the API.

**Profile A — AWS 1 GB (recommended for launch):**

| Process | Limit | Note |
|---|---|---|
| Caddy | 40 MB | set `mem_limit` (missing today) |
| api (Fastify + WS) | 180 MB | 54 symbols in memory is ~2 MB of JSON |
| market-data (poller) | 120 MB | no simulator in prod |
| algorithm-engine | 110 MB | 300 bars × 54 symbols warmup |
| executor | 100 MB | one paper account |
| Redis Streams (`redis:7-alpine`) | 48 MB | replaces Kafka — see §7.3 |
| Alloy (metrics/logs) | 60 MB | |
| **Total** | **658 MB** | +~150 MB OS/Caddy buffers, 512 MB–1 GB swap |
| `news`, `fundamentals` | **not on the VM** | they already run in Actions (`automation.yml:202-210`); keep them there |

**Profile B — Oracle Always Free (later):** all six services + Kafka KRaft
(`-Xmx256m`, ~384 MB) + Alloy + Caddy ≈ 1.1 GB of 24 GB — comfortable, and the
Compose file works unchanged.

Also required on 1 GB regardless of profile: 1–2 GB swap file, `max-size: 10m`
log rotation (present), and a disk alarm (a full EBS volume takes Postgres and
the JSON logs down together).

### 7.3 Kafka on 1 GB — the honest trade-off

Kafka is the right bus for Profile B and the wrong one for 1 GB. Keep the
**interface**, swap the implementation:

- `services/shared/src/kafka.ts` already exposes `publish`, `publishBatch`,
  `consumeTopic`, `ensureTopics`. Every service imports only those.
- Add `services/shared/src/bus.ts` selecting `kafka` or `streams` by
  `EVENT_BUS=kafka|redis`, with the same signatures and the same topic names
  (`topics.ts`).
- Redis Streams give per-topic consumer groups, `XACK`, and bounded `MAXLEN`
  (~48 h ≈ 1 MB at our volume). No 384 MB broker.
- Cost of the swap: no replay beyond `MAXLEN`, no partitions (one shard), no
  exactly-once. For 54 symbols and a paper broker, none of those matter.
- Do **not** silently drop to an in-process `EventEmitter`: the API must be able
  to restart independently of the poller, which is the whole point of the bus.

### 7.4 What breaks first (in order)

1. **Month 13**: EC2 + RDS free tier expires → ~$25–35/mo, or a weekend of
   migration to Oracle. Decide by month 10.
2. **RAM**: any new always-on container on the 1 GB box. Guard with `mem_limit`
   on **every** service (Caddy is missing one today) and a Grafana alert on
   `container_memory_working_set_bytes > 90%`.
3. **Yahoo rate limits**: a traffic spike multiplies relay calls. Fixed by one
   poller; measure `quote_fetch_total{outcome="429"}` from day one.
4. **Disk**: EBS 30 GB with Postgres gone but Kafka logs + `docker` images +
   JSON artefacts can fill it. 72 h retention + weekly `docker system prune`.
5. **Vercel Hobby ToS**: it is a non-commercial plan; a public product with ads
   or payments needs Pro. Budget it before launch, not after.
6. **jsDelivr TTL**: branch-ref caching means "published 2 min ago" can still be
   the old file at the edge. Never use it for R1/R2; for daily artefacts add a
   cache-busting `?v=<generatedAt>` read from a small `/api/version` payload.

---

## 8. Open questions / verify before building

| # | Question | Why it matters | How to settle |
|---|---|---|---|
| 1 | Current jsDelivr branch-ref TTL | decides whether the CDN rung is minutes or hours stale | `curl -sI https://cdn.jsdelivr.net/gh/...@automation-data/frontend/public/snapshot.json` and compare `Age`/`Expires` across two publishes |
| 2 | Yahoo tolerance from one IP at 2,160 calls/h | the whole quote design rests on it | run the poller for a session, log `outcome`, tune cadence |
| 3 | TradingView scanner ToS for a public product | `tv.ts` is unofficial | read their terms; have a fallback plan (compute RSI/MACD from bars we already store) |
| 4 | Whether RDS free tier still includes 20 GB in 2026 | sizing | check the RDS free-tier page at provisioning time |
| 5 | Vercel Hobby function-duration cap for 30 s relays | `vercel.json` asks for 30 s on 9 functions | confirm in dashboard; lower to 15 s if needed |
| 6 | Does the product need sub-second quotes at all? | a licensed feed is the only way | ask the owner; if "no", the free design is final |
| 7 | Is a public status page acceptable? | it discloses incidents | owner decision; default to a minimal one (plane-level only) |

---

## 9. Decision log (this document)

| Date | Decision | Reason |
|---|---|---|
| 2026-12-06 | Quotes/technicals served by **one** EC2 poller, not 12 Vercel relays | per-instance caches multiply upstream calls and cannot coordinate 429 backoff |
| 2026-12-06 | Vercel relays stay, and become the **fault-isolation layer** when EC2 dies | they are the only reason an EC2 outage is not a site outage |
| 2026-12-06 | Production DB = **RDS `db.t3.micro` 20 GB**, staging = **Neon Free** | 20 GB absorbs candles without retention; branching maps to PR previews with no 12-month cliff |
| 2026-12-06 | Supabase reserved for the `docs` schema later, plain tables only | 0.5 GB fits ~15 MB of research JSON; auth/storage would be lock-in |
| 2026-12-06 | PgBouncer + `PG_POOL_SIZE=4` mandatory | 6 × 10 connections turns a rolling deploy into an outage |
| 2026-12-06 | Stale technicals render as `—`, never as the last value | "old technical data is unacceptable" is a product rule, not a cache setting |
| 2026-12-06 | Kafka on Oracle profile; Redis Streams behind the same interface on 1 GB | Kafka does not fit in 1 GB next to six services |
| 2026-12-06 | `/api/status` returns 200 while degraded | monitors and users must distinguish one-plane failure from site-down |
