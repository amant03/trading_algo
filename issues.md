# Issues — TradeAlgo simplification & hardening

> Audit date: 2026-12-05 · Scope: whole monorepo (frontend, services, CI, docs)
> Product goal: **insights-driven Indian stock screener + fundamental/technical analysis website**,
> progressive disclosure (verdict first, details on demand), friendly to new users.
> Hard constraints: **keep Bot Brain** and **Paper Lab's India Paper Lab**. Everything else may be simplified.
>
> Status: `[ ]` open · `[x]` fixed · `[~]` mitigated
> Severity: **P0** = derails the product goal or misleads users · **P1** = major friction/risk · **P2** = polish/hygiene
>
> Sources: direct read + 3 parallel audits (UX/IA — 32 findings, backend/infra — 20, domain/finance — 27).
> Domain audit did **not** cover: MacroBoard/FiiDII, BotBrain/vibe math, Paper/executor fills, concall mining,
> `lib/sentiment.ts` → §H "unaudited, treat as unknown".

---

## A. Product & information architecture (the "scattered insights" problem)

### A1 [P0] No single "insights" home — product story is a trading terminal, not a screener
- **Evidence**: `Topbar.tsx:8-17` — Dashboard, Learn, Trading, Algorithms, Paper Lab, Vibe-Trading, Watchlist, **Test**. `README.md:1` "Algorithmic Trading Terminal". Insights scattered across ≥6 places: LensBoard, TripleScreener (3rd-level tab), Test "Most attractive now", Stock verdict, AI Analyst, Bot Brain, MacroBoard, FiiDiiPanel.
- **Fix**: Nav = **Insights (home) · Screener · Learn · Paper Lab · Watchlist**; Trading/Algorithms/Vibe/US/Test → one "Labs" overflow menu (routes kept, nothing deleted). Footer nav aligned with topbar.

### A2 [P0] The actual screener is buried three levels deep — and misnamed
- **Evidence**: `Dashboard.tsx:292-298` LensBoard under "Stocks to watch out" → `LensBoard.tsx:457` TripleScreener only on "Fundamental table" segment; `Test.tsx:463-569` has the best screener ("Most attractive now": live TV scan, IN/US toggle, sector/cap filters, 0–100 score + "Why attractive" reasons). `ScreenerPanel.tsx` is *not* a screener (per-stock Screener.in panel).
- **Fix**: Top-level `/screener` merging Test's attractive scan (technical) + TripleScreener (fundamental) + combined score; rename `ScreenerPanel` → `FundamentalsFinancials` to free the word.

### A3 [P1] Dashboard opens with a marketing GIF; hero metric is a trading stat; insights are section #3
- **Evidence**: `Dashboard.tsx:184` `<FeatureReel />` (autoplaying GIF) above everything every visit; `:186-227` stat grid incl. "**Live Signals**" (wrong in snapshot mode); `:229-298` order Top movers → News → Stocks to watch (fixed by `dashSections.ts:2-10`).
- **Fix**: Insights-first: "Today's insights" strip (top combined picks + one-line macro/flow read) → Stocks to watch → movers/news behind "More market data". FeatureReel → About (already renders there, `About.tsx:14`). Replace "Live Signals" stat with "Strong on both: N names".

### A4 [P1] Stock Overview dumps ~10 panels at once (progressive-disclosure violation)
- **Evidence**: `Stock.tsx:702-799` — ConcallPanel, chart, verdict + all 3 WhyScreens expanded (`:773-777`), Signal history, CompanyBrief, OverviewFinance (**5 always-expanded panels, ~10 SVG charts**, `OverviewFinance.tsx:269-376`), CompetitionPanel, ReportsPanel.
- **Fix**: Overview = verdict hero + chart + 3 insight bullets + concall lead + headlines. OverviewFinance → "Financials at a glance" with per-section `<details>` disclosure (or move to Fundamentals). WhyScreens behind "why?" toggles (Paper's postmortem pattern already exists).

### A5 [P1] Heavy duplication between/inside Stock tabs
- **Evidence**: verdict gauge + VerdictBar in Overview (`:748-777`) and Fundamentals (`:812-882`); WhyScreen vs ScreenBox same theses (`:774-776` vs `:877-881`); Signal history in Overview (`:787-790`) **and News tab** (`:966-971`); `KeyRatios.tsx:79-85` and `ScreenerPanel.tsx:153-178` render the same finology ratio tiles.
- **Fix**: One canonical verdict component (summary in Overview, gauge+breakdown in Fundamentals); signals once (Technical/Overview); finology ratios once (KeyRatios), ScreenerPanel keeps annual matrix + sector rows.

### A6 [P1] Seven cryptic stock tabs: glyphs, no deep links, Concalls 2nd, signals under News
- **Evidence**: `Stock.tsx:62-70` ◈ ☎ ◉ ⇄ 〄 ✦ ✉; `:476` tab = local useState, `:533` resets to Overview on symbol change — no `?tab=` in URL (unshareable).
- **Fix**: Order Overview · Fundamentals · Technical · News · Earnings calls · Supply chain (rename Dependencies) · AI Analyst; plain labels; persist tab in URL (`useSearchParams`).

### A7 [P1] "Test" page in main nav is a dev-leftover name for a real feature
- **Evidence**: `Topbar.tsx:16`; `Test.tsx:8-13` — TV paper lab + attractive screener.
- **Fix**: Out of main nav; attractive ranking → Screener; TV wallet → Labs as "TV Lab" (route kept).

### A8 [P1] Jargon wall for new users
- **Evidence**: "tape" (`Dashboard.tsx:127,174,232,303`, `Stock.tsx:360,404`, `MacroBoard.tsx:97`, `api/chart.ts:1`), "prints" (`Dashboard.tsx:311`), "Techno + fundamental"/"lens" (`LensBoard.tsx:334,440,497`), "Floor" (`TripleScreener.tsx:161,222`), "Golden/Death setup" (`Stock.tsx:384`), "idx fut / idx opt" (`FiiDiiPanel.tsx:94-99`), infra terms to users: "L2 via relay"/"CI data" (`AIAnalyst.tsx:122,171`), BotBrain terms "expectancy/benched/news fuse/bucket/parole" unglossed (`BotBrain.tsx:138-184`).
- **Fix**: Copy pass ("tape"→"market", "prints"→"signals", "Floor"→"Weakest score"); gloss BotBrain terms with one-liners (keep the terms — they showcase domain knowledge); expand F&O abbreviations or hide behind "Show derivatives detail".

### A9 [P2] Three brand names contradict the pivot
- **Evidence**: "Kite Aurora" (`README.md:1`, `TECHNICAL_DOCUMENTATION.md:1`, `index.css:2`); "TRADE ALGO — Algorithmic Trading Terminal" (`Topbar.tsx:54-57`); "TradeAlgo — NSE & BSE Paper Trading Terminal" (`seo.ts:38,42`, `index.html:6,18,40`); `About.tsx:11`.
- **Fix**: Unify on **TradeAlgo** + tagline "Indian stock insights & analysis" everywhere (SEO sells screener, not terminal).

### A10 [P2] Sidebar "Sections" renders on unrelated pages
- **Evidence**: `App.tsx:41` shows Sidebar on everything except `/learn` + `/stock/*` — Login/About/Paper/Vibe users see "Top movers / News / FII activity" nav that scrolls a page they're not on (`Sidebar.tsx:41-51`).
- **Fix**: Render sidebar only on `/` (and optionally /watchlist). *(Sidebar vs dash-jump is NOT a duplicate — CSS swaps at 1100px, `index.css:447-451`.)*

### A11 [P2] Watchlist gating inconsistent with the (real) auth model
- **Evidence**: `Topbar.tsx:61` + `Sidebar.tsx:69` hide Watchlist when logged out; `RequireAuth.tsx:16-18` lets anonymous users in anyway (relay/snapshot); list is local-first (`ws.ts:66-102`). Auth is real backend auth (scrypt+JWT), not fake.
- **Fix**: Show Watchlist to everyone; login reserved for cross-device sync + trading account — say so on the page.

### A12 [P1→fixed] Trading/Algorithms clash with the story and half-work on the static deploy
- **Evidence**: `Algorithms.tsx:61` Kafka/executor copy; `:42` falls back to `FALLBACK_CONFIGS` but `:45-53` toggles still PATCH `/api/algorithms` (fails with toast) while cards show "LIVE/PAUSED"; `Trading.tsx:98-117` POSTs orders to a quotes-only relay in relay mode; `RequireAuth` passes anonymous users through → consoles that can't actually trade.
- **Fix**: Reposition as "Strategy Lab (simulation)" under Labs/Paper Lab; read-only + "runs on the live backend" note in relay/snapshot mode; strip infra jargon.

### A13 [P1→fixed] Learn is a separate world — zero links to the screener/stock pages
- **Evidence**: 4 `related` links in whole curriculum, all to `/paper`+`/algorithms` (`learn/modules/systems.ts:26,68,200`, `market.ts:241`); order-book/futures/options-centric; no fundamentals/valuation module.
- **Fix**: Add "See it live" links from chapters to real stock pages/screener presets (reuse `related` hook, `LearnChapter.tsx:63-71`); one contextual Learn link on Stock page ("What is P/E?" next to KeyRatios).

### A14 [P1] Vibe-Trading's 12-section research toy dilutes the product story
- **Evidence**: `VibeTrading.tsx:47-60` Research/Backtest/Portfolio/Shadow/Swarm/Skills/Alpha/Data/Brokers/Lab/Memory/Tutorial; `vibe/catalog.ts:47-60` alpha zoos "Not scored", broker catalog with no integration; requires typing symbols before rendering.
- **Fix**: Demote to Labs/Experimental; keep code; cut ungrounded catalogs from default UI.

### A15 [P2→fixed] Paper Lab header contradicts itself (capital + method count); BotBrain is a hidden 4th tab
- **Evidence**: `Paper.tsx:580` "virtual ₹1,00,000 · 5 methods" (static, every tab) vs `:639` "fresh ₹10,00,000 · 7 adaptive methods" vs `:769` Swing "₹1,00,000 · 5 buckets"; `STRAT_EXPLANATIONS` lists 7 (`:120-156`); tabs Live / India Paper Lab / Week Backtest / Bot Brain (`:591-604`).
- **Fix** (keep everything): header reflects active tab's book; unify method count from data; one-line plain-English purpose under each tab; surface BotBrain's headline stat on the Paper landing strip so its value shows without a tab click.

### A16 [P2→fixed] Broken cross-promise: US paper trading advertised but never rendered
- **Evidence**: `Test.tsx:453-456` points to "Paper Lab → Live/Week Backtest ($1,000 fresh daily…)"; `LivePaper.tsx:258-260` + `WeekDuel.tsx:157-160` render only `store.in`; `us` legs exist in interfaces (`LivePaper.tsx:50`, `WeekDuel.tsx:45`) but never display.
- **Fix**: Render the US leg when present, or correct the copy.

### A17 [P2→fixed] Three overlapping paper wallets ("where is my portfolio?")
- **Evidence**: account portfolio (`Trading.tsx:82-86`), localStorage Test wallet (`Test.tsx:46-47,573-619`), CI Paper Lab books (`Paper.tsx:78-108`) — three starting capitals (₹1L/₹1L/₹10L).
- **Fix**: Paper Lab books = showcase; label Test wallet "scratch sandbox — separate from your account" and cross-link the wallets.

### A18 [P2] Always-expanded dense blocks that should disclose on demand
- **Evidence**: F&O card at full density (`FiiDiiPanel.tsx:93-100`); every commodity card at once (`MacroBoard.tsx:71-91`); every counterparty listed, "none are trimmed" (`DependenciesPanel.tsx:309-314,515`); all 9 indicator cards at once (`Stock.tsx:415-424`).
- **Fix**: Headline numbers visible; details behind "Show more" (pattern exists: `ts-more`, `showTrades`, `swotOpen`). Group indicator deck: Momentum/Trend/Volatility/Volume + summary bias line.

### A19 [P2→fixed] Data-coverage trust signal buried on Test page
- **Evidence**: `CoveragePanel.tsx:54-84` ("N stocks audited", coverage bars, auto-fill) renders only at `Test.tsx:571`.
- **Fix**: Move to About + collapsed "Data coverage" strip on Dashboard/Screener — coverage honesty is a selling point for an insights product.

---

## B. Trust & data honesty

### B1 [P0] Feed-mode pill speaks engineer; snapshot data labelled "Live"
- **Evidence**: `Topbar.tsx:19-25` "LAST CI SNAPSHOT"/"REST POLLING"; `StatusBanner.tsx:25` "GitHub Actions pipeline"; `Dashboard.tsx:212` "**Live Signals**" even in snapshot mode; `Ticker.tsx:18-29` stale prices with no delay marker; `Dashboard.tsx:39-55` SnapshotMeta duplicates StatusBanner's message.
- **Fix**: Human labels: LIVE / LIVE (delayed quotes) / **DELAYED — updated {timeAgo}** / OFFLINE (tooltip keeps tech detail); as-of timestamp on ticker + movers in snapshot mode; delete SnapshotMeta (one banner, not two); never label snapshot data "Live". Persistent footer disclaimer: educational insights, not investment advice.

### B2 [P0] Snapshot mode ships fabricated data presented as real — verified in shipped artifacts
- **Evidence**: (a) `services/news/src/generator.ts:22-80` template headlines attributed to real outlets — verified `frontend/public/snapshot.json`: *"Tech Mahindra Ltd bags new order worth Rs 2920 crore" · source "Reuters India"*; every 12s (`news/src/index.ts:82-93`), into snapshot via `scripts/ci/report.ts:59,68`. (b) `market-data/src/index.ts:22` `TARGET_INDEX = 24700` — synthetic NIFTY pinned to 24,700; verified `overview.index.price 24732.93, prevClose 24700`; published even with `REAL_DATA=1`. (c) Snapshot signals on simulated GBM 1m bars (`market-data/src/index.ts:148-161`, `simulator.ts:92-103`), no disclosure — verified inconsistency (ITC signal 301.2 vs supertrend 251.3).
- **Mitigant (verified)**: static news = real Google News RSS (`ws.ts:501-546`); `loadCiSnapshot` ignores `data.news` (`ws.ts:667-690`); per-symbol signal history = real Yahoo daily bars (`scripts/ci/signals.ts:97-100`).
- **Fix**: Strip `news` + synthetic index from `report.ts` (use real Yahoo `^NSEI`); source snapshot signals from daily-bar engine or badge them; disclose simulation in StatusBanner/About.

### B3 [P0→fixed] Seeded-random fundamentals silently backfill "real data" gaps; UI claims "real Yahoo data"
- **Evidence**: `services/fundamentals/src/generate.ts:35-149` — `SeededRng` fabricates pe, pb, peg, roe, roce, D/E, margins, revenue, growth, EPS, book value, beta, **52-wk high/low = price×(1±random)**, avgVolume, **promoter/FII holdings**, descriptions, whole supply-chain graph. `scripts/ci/fundamentals.ts:80-113` seeds Metrics from this row; `applyYahoo`/`applyScreener` only overwrite existing fields. Verified: TATAMOTORS `promoter 65, fii 15` (template randoms, actual ≈46%) while RELIANCE shows `1, 0` — both failure modes coexist. UI claim: `Stock.tsx:815` "real Yahoo data". No per-field provenance.
- **Fix**: Null synthetic values out of user-facing metrics; per-field provenance (yahoo/screener/synthetic); badge synthetic as demo; remove `services/fundamentals` from CI (`automation.yml:206`, `docker-compose.yml:117-128`).

### B4 [P1] Two sentiment engines disagree on the same screen — stat card reads "0% positive"
- **Evidence**: `Dashboard.tsx:221` counts `n.sentiment === 'BULLISH'`; but `ws.ts:559` hardcodes `sentiment: 'NEUTRAL'` for every article-derived item (the only source in relay/snapshot mode), while `NewsFeed.tsx:16` + `NewsSentimentSummary.tsx:6` re-classify with `classifySentiment` (`lib/sentiment.ts:24-36`).
- **Fix**: Compute the stat card with `classifySentiment` over headlines (or drop the card; keep NewsSentimentSummary as single source).

### B5 [P2] Footer frames the whole product as a simulated paper-trading platform
- **Evidence**: `Footer.tsx:3-4` disclaimer + `BUILD_TAG = 'paper-intraday-10L-20261003'` hand-maintained (`:8`, ~2 months stale); nav (`:14-22`) differs from topbar (includes US, omits Trading/Test/Vibe).
- **Fix**: Site-wide "Data & analysis for education, not investment advice" + "paper trading is simulated" only on trading surfaces; build tag via Vite define or drop; align footer nav with topbar.

---

## C. Domain / financial-logic (worst user-facing math first)

### C1 [P0→fixed] Shipped "fair value" → +2972% margin of safety / BUY / 95% conviction on Vodafone Idea
- **Evidence**: `funda.ts:1379` `m.eps * Math.max(m.growth, 5) * 1.0` (uncapped PEG=1 price); `:1382-1386` fairMid = mean. Shipped `analysis.json` IDEA: `growth 226.2, fair [12.1, 366.84, 721.58], price 11.94, mos 2972, stance BUY, conv 95`. Root: one-off loss-narrowing swing (`g()` `:832-833` divides by `Math.abs(prv)`) treated as sustainable; `netMargin 77`, `debtToEquity -5.38` unflagged. `buildOpinion:1422` BUY at `mos >= 20`.
- **Fix**: Cap growth in valuation (min(g, 25–30)), multi-year normalized growth, flag negative net worth/one-off margins, no single estimator dominating the mean. Hard rail: |MoS| > ~100% ⇒ suppress verdict → "model inputs unreliable".

### C2 [P0→fixed] Promoter/FII holdings: fraction→percent bug + wrong semantics — shipped "Promoter 1% · FII 0%"
- **Evidence**: `funda.ts:290-291` `pctRaw` (`:247`) doesn't ×100; Yahoo returns fractions (0.50); `buildEntry:1541-1542` rounds → 0/1. Shipped: RELIANCE `1, 0`; TCS `1, 0`. Fires "Promoter holding only 1%" risk (`:1447`), `ai.ts:203` signal, `Stock.tsx:861` display. Semantics: Yahoo *insiders* ≠ promoter group; *institutions* includes DIIs — "FII" wrong even after ×100. `peerRatios.ts:252-258` hides zeros (symptom patch).
- **Fix**: ×100; source real promoter/FII/DII from Screener shareholding table (already scraped) or NSE filings; until then "—" not 0–1%.

### C3 [P0→fixed] PEG in AI pattern scan is 100× too small — every growing stock flagged "underpriced vs growth"
- **Evidence**: `ai.ts:196` `m.pe / (m.growth * 100)` — growth already percent (RELIANCE 17.8 verified; `funda.ts:278-279`, `:833`). Same page shows Lynch PEG 1.24 (`funda.ts:388`).
- **Fix**: `m.pe / m.growth` (guard > 0), reuse `pegFromPeAndGrowth`.

### C4 [P1→fixed] "Margin of safety" = upside (wrong denominator) — drives BUY/SELL thresholds
- **Evidence**: `funda.ts:1385`, `:1337` `mos = (fairMid − price)/price`; true MoS = (V−P)/V. ₹50→₹100 shows "100%" vs correct 50%. Fed into `buildOpinion:1420-1424`, `lenses.ts:285-287`, `Stock.tsx:849`.
- **Fix**: (V−P)/V, or rename to "Upside to fair value".

### C5 [P1→fixed] Fair-value band = min/mean/max of 3 incompatible estimators, no caveat; fallback price=fair by construction
- **Evidence**: `funda.ts:1377-1384` — [Street target, EPS×growth, Graham √(22.5·EPS·BV)]; none ⇒ `fairMid = price` → MoS 0 "fairly valued" with zero information. `VerdictBar` (`Stock.tsx:105-127`) red→green with no disclaimer.
- **Fix**: Show each estimator with basis; scenario range; persistent "model estimate — not investment advice"; "insufficient data" instead of price=fair.

### C6 [P1→fixed] Rating and stance contradict on same screen (TCS "Strong Buy" + SELL); deep-value fallback overrides quality failure
- **Evidence**: rating from quality blend `funda.ts:1375`, stance from MoS `:1419-1424`. Shipped: TCS Strong Buy + SELL (mos −27); INFY Buy + SELL (mos −37). Side by side `Stock.tsx:752,767-768`. `:1422` BUY at `mos ≥ 20` even when `bad` (score < 44).
- **Fix**: Stance from score AND MoS jointly (min quality for BUY); never show contradictory headlines unreconciled.

### C7 [P1→fixed] Yahoo debtToEquity percent-scaled but treated as ratio when Screener unavailable
- **Evidence**: `funda.ts:275` — Yahoo 45.2 means 0.45×; no `/100` anywhere in repo. Fallback → "D/E 45.20 — high leverage" (buffett −8 `:1262`, risk `:1442`, `lenses.ts:267,276`).
- **Fix**: ÷100 in `applyYahoo`; plausibility guard (D/E > 20 non-financials ⇒ suspect).

### C8 [P1→fixed] Screens sector-blind (banks penalized); growth mixes quarterly YoY with annual
- **Evidence**: `funda.ts:1259-1262,1334-1335` D/E + currentRatio bands for all sectors; HDFCBANK `D/E 7.54` (normal for bank) penalized; `sectorKind` exists (`:923-931`) but never passed to `computeVerdict`. Yahoo `revenueGrowth` = quarterly YoY (`:278-279`) vs Screener annual (`:855-856`) fed to PEG/Lynch/fair-value as annual. Lynch cyclical check (`:1292`) rarely fires (broad sector labels `:1171`).
- **Fix**: Pass `sectorKind` into screens; bank metrics (ROA/NIM/GNPA already scraped `:933-947`); normalize + label growth basis.

### C9 [P1→fixed] Indicator implementations diverge frontend vs shared
- **Evidence**: MACD hist fabricated in warmup — `frontend/indicators.ts:87` `sigValues[j] ?? 0` (hist = line for first 8 bars) vs shared NaN (`shared:85`); Stochastic frontend fills 50 (`:132-145`), shared maps NaN→0 + double-shift = permanently 2 bars late (`shared:160-168`); SuperTrend (14,3) vs (10,3) + different ratchet (`frontend:163-164` vs `shared:200-201`) → UI and algorithm-engine flip on different bars.
- **Fix**: Single shared implementation; NaN through warmup; no offset; aligned parameters.

### C10 [P1→fixed] AI Analyst runs on undisclosed 60-minute bars; Gap/ATR claims wrong for that timeframe
- **Evidence**: `AIAnalyst.tsx:31` `range=1mo` → `api/chart.ts:232` `60m`; `ai.ts:146` "Opening X%…Gap" from last-hour bars; `:309` hourly ATR as "typical intraday wiggle"; `:126` SMA50/200 = hours; none disclose interval.
- **Fix**: Daily bars for the verdict (or stamp every signal with timeframe); gap only from session opens.

### C11 [P1→fixed] Technical tab defaults to 1-minute bars with daily-calibrated language/thresholds
- **Evidence**: `Stock.tsx:248` default `'1d'` → `chart.ts:230` interval `1m`; `:384` "Golden/Death setup" on 50/200 **minutes**; `:359` ATR `price*0.04` daily threshold on 14-min ATR; `:418` hint reads "real 1D candles".
- **Fix**: Label interval explicitly; scale ATR threshold by timeframe; rename golden/death for intraday MAs.

### C12 [P1→fixed] Volume card bias inverted; 52-wk-zone marks any >2% drawdown bullish; tick direction = "hidden signal"
- **Evidence**: `Stock.tsx:403` `ratio>2 → bearish`, `<0.6 → bullish` while `:404` says low volume = "thin tape, low conviction"; `ai.ts:205-207` `dist<=2 ? neutral : bullish` (80% below high = "room to run"); `:219` intraday tick → bullish/bearish.
- **Fix**: Volume = neutral confirmation keyed to price direction; 52-wk zone only bullish above SMA200 / informational; drop tick-direction signal.

### C13 [P1→fixed] Headline sentiment by substring, no negation (two implementations)
- **Evidence**: `ai.ts:223-224` bullish on 'profit'/'growth'/'wins' — "Profit warning" bullish, "twins"∋"wins", "loss narrowed" bearish; feeds News bias + `patternAnswer` tone (`:387-389`).
- **Fix**: Word-boundary + negation, or one shared classifier; label as "keyword count".

### C14 [P1→fixed] WS hub broadcasts arrays; frontend expects single objects (live feeds corrupted)
- **Evidence**: `services/api/src/index.ts:101-124` broadcasts `batch` (array); `ws.ts:776-787` `addSignal(msg.payload as Signal)` → whole array unshifted as one signal, `direction/symbol` undefined. `snapshot`/`candle` correctly expect arrays.
- **Fix**: Broadcast per-item or spread arrays client-side.

### C15 [P2→fixed] Indicator & scoring polish (each verified)
- RSI = 100 on flat series (both copies, `frontend/indicators.ts:58,63`) → 50 when avgGain = avgLoss = 0.
- "VWAP" = close×volume over whole range sold as "intraday lean" even on 5y weekly; zero-volume → ₹0.00 + "bullish" (`indicators.ts:176-180`, `Stock.tsx:390-393`). Use (h+l+c)/3, label "Anchored VWAP (range)", null on zero volume.
- `round2` on every output + MACD line rounded before signal seeding (`indicators.ts:15,76-80`) — material for ₹1–10 stocks; copies diverge. Round at display only.
- "Conviction %" uncalibrated linear shown as probability (`ai.ts:172`, `funda.ts:1426`); `ai.ts:255` substitutes quality score for conviction. Rename "signal strength (heuristic)".
- "AI Analyst" branding: synchronous rules engine with fake 320ms thinking delay (`AIAnalyst.tsx:65-74`); disclosures exist (`:151,171`) — remove latency, surface "rules-based, not an LLM" in tab header.
- Two different A+/A/B/C scales (`generate.ts:85` vs `funda.ts:130-139`).
- `peerRatios.ts:57,345` unit inference by magnitude guessing (1e7× risk) — carry `RatioUnit`.
- `funda.ts:1462` date concat can render "Invalid Date" — parse defensively.
- **Verified correct, keep**: Wilder RSI/ATR, SMA-seeded EMA, Bollinger population SD, TV-faithful `lenses.ts`, VerdictBar/ScreenBox explainability.

---

## D. Security

### D1 [P1→fixed] Unauthenticated endpoint triggers GitHub Actions with workflow-scope PAT
- **Evidence**: `frontend/api/import.ts:23-53` — any visitor `GET /api/import?symbol=X` dispatches `import-symbol.yml` via `REPO_PAT` (classic, `workflow` scope `:10-11`); no auth/rate limit/dedupe; GET with side effects (crawlers can trigger).
- **Fix**: Shared secret + per-IP cooldown + in-flight dedupe + POST; fine-grained PAT scoped to this repo's Actions dispatch only.

### D2 [P1→partial] Auth broken on static Vercel deploy (no serverless auth relay)
- **Evidence**: `frontend/src/auth.ts:64,78` POST `/auth/signup|login`; `frontend/api/` had **no auth function**; `frontend/vercel.json` catch-all returns HTML 200 → `res.json()` throws; `VITE_API_URL` unset by default (`deploy.yml:42-46`). Login/Signup/Watchlist-sync/Trading dead in production.
- **Shipped**: relay (`frontend/api/auth.ts` — forwards to `VITE_API_URL`, fails closed 503) + friendly client fallback incl. 404 mapping. **Then parked**: it was the 13th serverless function and Vercel Hobby caps deployments at 12 (first deploy failed on exactly this) — file moved to `frontend/serverless/auth.ts` with reactivation notes. Client degradation ("accounts unavailable — watchlist saved locally") covers today's deploy; reactivate after a plan upgrade or by merging two `api/*` functions.

### D3 [P1→fixed] JWT dev-default secret only warns in production; no auth rate limiting
- **Evidence**: `services/shared/src/config.ts` `jwtSecret ?? 'dev-only-insecure-secret-change-me'`; `services/api/src/auth.ts:63-69` warns but continues; signup/login (`:238-249`) unthrottled.
- **Fix**: Fail fast at boot if production + default; per-IP rate limits on `/auth/*`.

### D4 [P2→fixed] Workflow script-injection pattern
- **Evidence**: `.github/workflows/import-symbol.yml:58` — `${{ github.event.inputs.symbol }}` interpolated into shell (correct `env:` pattern at `:46-47`).
- **Fix**: Pass via `env:` + `"$SYMBOL"`.

### D5 [P2→partial] CORS fully open + unbounded serverless caches
- **Evidence**: `services/api/src/index.ts:72` `cors({ origin: true })`; relays send `ACAO: *`; `readCache`/`pageCache` Maps unbounded (`macro.ts:1932,1891`). **Not** open proxies/SSRF — fixed hosts, URL allowlist, symbol regexes, payload caps (verified).
- **Fix**: Restrict CORS to known origins; LRU caps.

### D6 [P2→fixed] `CompanyBrief` injects relay HTML without client-side sanitization
- **Evidence**: `CompanyBrief.tsx:48,59,74,80` `dangerouslySetInnerHTML`; sanitization only server-side (`lib/companyProfile.ts:15-35`).
- **Fix**: Run `sanitizeBrief` (already exported) client-side before injection.

### D7 [P2→fixed] `.scratch/` committed: 86 debug files incl. binaries, logs, credential scripts, expired SAS URL
- **Evidence**: `infy-cc.pdf` 3.7MB, `auto-log2.txt` 3.0MB, `gn.html` 6MB, Actions logs, `gh-headers.txt` (expired Azure SAS), `fetch-auth-log.py` (PAT extraction), `scookies.txt` (screener.in csrftoken). Repo-wide grep: **no live secrets**; `.env` untracked.
- **Fix**: `[x]` `.scratch/` gitignored. `[ ]` `git rm -r --cached .scratch` (deferred — needs user OK).

---

## E. Reliability / runtime

### E1 [P1→fixed] No shared concurrency between automation and import-symbol; both force-push `automation-data`
- **Evidence**: `automation.yml:18-20` concurrency + `:484` force-push; `import-symbol.yml` has **none** + `:59` force-push → orphaned imports. `automation.yml:486` pushes artifacts to **main** nightly (bypasses review + triggers daily redeploy).
- **Fix**: Same concurrency group (or rebase-retry like `concalls.yml:86-96`); stop pushing artifacts to main (UI reads `automation-data` via jsDelivr).

### E2 [P2→fixed] WS fan-out no backpressure; reconnect races; stale quotes get fresh timestamps
- **Evidence**: `hub.ts:19-27` no `bufferedAmount`; `ws.ts:804` `onerror` closes module-level socket (may be newer connection); `ws.ts:189,208` snapshot quotes stamped `Date.now()` even if hours old. **Good**: `MarketStore` bounded, capped backoff, idempotent `connectLive`, in-flight guards, 30s retry.
- **Fix**: bufferedAmount threshold; capture socket in `onerror`; carry source `ts`.

### E3 [P2→fixed] Repeated multi-MB JSON refetches
- **Evidence**: `ws.ts:722-726` refetches `analysis.json` (9.8MB) + `news.json` (~1MB) every 10 min/client `cache:'no-store'`. **Good**: `lib/funda.ts` not in browser bundle; `lightweight-charts` sole heavy dep.
- **Fix**: ETag/`max-age` or per-symbol split; longer refresh outside market hours.

### E4 [P2→fixed] Dashboard fires up to 12 six-month chart requests on first paint
- **Evidence**: `Dashboard.tsx:70-95` MoverTable fetches `/api/chart?symbol=…&range=6mo` per missing mover (6+6) on mount, atop the boot chain.
- **Fix**: Ship sparkline closes in CI snapshot (store already has `sparklines`, `ws.ts:129-133`); fetch full series on demand.

---

## F. Repo weight & hygiene

### F1 [P1] 21.4MB signals.json + ~10MB analysis.json committed to git daily; `.git` already 102MB
- **Evidence**: `signals.json` 21,371,403 B tracked, `analysis.json` 9.79MB, `concalls.json` 3.38MB — public/ = 63.4MB; `automation.yml:461-476` adds each run, `:486` promotes to main nightly → ~35MB new blobs/day permanent.
- **Already fixed**: `split-signals.mjs` → 1136 files/18.42MB (largest 18.1KB); `Stock.tsx:75-103` per-symbol `/sig/` + cache/dedupe; `vercel.json` rewrites; `public/sig/` gitignored. **No frontend code fetches the monolith.**
- **Fix**: Stop committing monolith to main (artifact branch only, or just `sig/*.json`).

### F2 [P2] Agent skills committed three times (300 files): `.agents/skills` + `agent/skills` + `.claude/skills` (identical 37-skill sets).
- **Fix**: Keep `.agents/skills/` (per AGENTS.md); drop `agent/` duplicate.

### F3 [P2] Dual lockfiles + `scripts/` never typechecked + duplicated `pdf-parse`
- **Evidence**: root lock includes frontend **and** standalone `frontend/package-lock.json` (`deploy.yml:34,38`) — drift risk. Root `tsconfig.json:19` covers only `services/**` — `scripts/ci/*` (65KB `paper-daily.ts`, `dependencies.ts`, tests) checked by nothing.
- **Fix**: One lockfile source; `tsconfig.scripts.json` in CI; dedupe `pdf-parse`.

### F4 [P2] Node toolchain: local Node 16 violates engines (vite crashes `crypto.getRandomValues`); CI Node 20 (automation) vs 22 (deploy).
- **Fix**: `[x]` `.nvmrc` 20.18.1 + README note. `[ ]` `engine-strict=true`; align workflow Node.

### F5 [P2→fixed] Dead code & unused exports (grep-verified, no importers)
- `components/charts/CandleChart.tsx` (130 lines), `components/charts/Panel.tsx` (118 lines) — **not imported anywhere**; `Stock.tsx` `flipped` computed unused (`:368`); `VibeTrading.tsx:17` imports `Workflow` never rendered; `Trading.tsx:9-10` `LineData`/`Position` unused; `AdvChart.tsx:54` exports `ADV_RANGES` nobody imports (`Stock.tsx:733` hardcodes same list). **Not dead**: `lib/funda.ts` (shared CI/relay engine, inlined by `scripts/ci/regen-api-funda.mjs`).
- **Fix**: Delete unused files/symbols; import `ADV_RANGES` in Stock.

### F6 [P2→fixed] User-visible mojibake
- **Evidence**: `SignalFeed.tsx:36` "Waiting for the algorithm engine to fire **signalsâ€¦**" (double-encoded ellipsis; only such artifact in src).
- **Fix**: Replace with `signals…`.

---

## G. Technical / build / UX polish

### G1 [P0→fixed] Workspace deps not installed + Node 16 → ~130 type errors — `[x]` `npm install` + Node 20.18.1: **tsc + build pass**.

### G2 [P1→fixed] Single 833 KB JS bundle — `[x]` `React.lazy` + `Suspense` per route; `manualChunks` (react, lightweight-charts). Verify sizes.

### G3 [P2→fixed] Dead `ScreenInline` in Stock.tsx — `[x]` deleted.

### G4 [P1→fixed] Global search styled with undefined CSS variables (broken borders, no focus state)
- **Evidence**: `index.css:1246-1256` `.search-input` uses `var(--border)`/`var(--fg)`; `:1278-1280` focus `var(--accent)`; `:1288-1304` `.search-results/.search-item` — **none defined anywhere** (grep-verified; `:root` defines `--line/--text/--cyan`). Borders fall back to currentColor, focus invisible — on the product's front door.
- **Fix**: Use defined tokens (`--line2`, `--text`, `--cyan`) + real focus ring.

### G5 [P1→partial] Accessibility: failing contrast on micro-text, removed focus outlines, mouse-only rows, motion not reduced
- **Evidence**: `index.css:15` `--dim:#7e7464` on `--panel:#1c1914` ≈ 3.8–4.2:1 at 9–10.5px (`.ratio .sub` = **9px**); `outline:none` ×5 (`:587,1254,1364,1458,1779`) vs one `:focus-visible` (`:2702`); clickable rows with no keyboard path (`Dashboard.tsx:114`, `LensBoard.tsx:571`, `USMarket.tsx:216-223` span onClick sort, `WeekDuel.tsx:203-214`, `Paper.tsx:716-721`); `prefers-reduced-motion` (`:2737-2739`) only covers the GIF — ticker scroll (`:277`), pulse (`:233`), reveal/fade keep animating.
- **Fix**: Lighten `--dim` to ≥4.5:1, raise 9–10px text to ≥11px; global `:focus-visible` outline; sortable headers → `<button>`, rows keyboard-activatable; extend reduced-motion to ticker/pulse/reveal.

### G6 [P2→fixed] Theme tokens lie: `--cyan` is amber; cool-cyan literals clash
- **Evidence**: `index.css:22` `--cyan:#e2b15a` (= `--amber` `:20`); hardcoded true cyans at `Topbar.tsx:31`, `Stock.tsx:118`, `index.css:1752,1887`.
- **Fix**: Rename token `--accent`; replace hardcoded cyans with tokens (or define a real secondary accent).

### G7 [P2] Mirror-fallback fetch logic duplicated ~10×
- **Evidence**: near-identical URL-ladder + content-type-guard loops in `LensBoard:122-154`, `FiiDiiPanel:25-61`, `WeekDuel:48-141`, `BotBrain:15-68`, `LivePaper:53-238`, `FillFundaStrip:26-60`, `SectorNews:19-136`, `DependenciesPanel:6-40`, `Test:55-108`, `ws.ts:488-521`; `VibeTrading:112-113` same-origin only → breaks differently on stale deploys.
- **Fix**: One `loadPublishedJson(urls, validate)` helper (`ws.ts` already has `loadJson` `:507-521`); route all panels through it.

### G8 [P2→fixed] Topbar clock: browser timezone (not IST) + re-renders whole topbar every second
- **Evidence**: `Topbar.tsx:40-45` 1s interval; `format.ts:17-20` `fmtTime` uses locale TZ (app is IST-careful elsewhere, `ws.ts:418-432`).
- **Fix**: `timeZone:'Asia/Kolkata'` + "IST" label; isolate clock component.

### G9 [P2] Mobile: 8-item nav = scroll-only strip, no menu; wide ledgers force horizontal scroll
- **Evidence**: `index.css:453-457` nav overflow-x strip on phones; `WeekDuel.tsx:196` `minWidth:1180`, `:293`/`LivePaper.tsx:170` `minWidth:980`, `.table.paper-ledger` fixed 9-col (`index.css:1756`). *(≤1100px sidebar→jump-pills is well done.)*
- **Fix**: ~5-item nav (A1) makes the strip usable; card/list collapse for ledgers < 720px.

---

## H. Unaudited — treat as unknown (domain audit ran out of scope)
- `MacroBoard.tsx` / `FiiDiiPanel.tsx` / `lib/macroRead.ts` / `api/macro.ts` / `scripts/ci/fii-dii.ts` — crude/metals/FII-DII provenance + correlation math.
- `BotBrain.tsx` / `vibe/*` — signal aggregation, performance claims, 3% risk math. **(Keep — audit before touching.)**
- `Paper.tsx` / `LivePaper.tsx` / `services/executor` / `scripts/ci/paper*.ts` — slippage, fills, equity curve, India specifics. **(Keep — audit before touching.)**
- `lib/concallMine.ts` / `ConcallPanel.tsx` — guidance extraction heuristics.
- `lib/sentiment.ts` — keyword/negation handling (though `ai.ts` has its own worse copy — C13).

---

## H. Unaudited → AUDITED 2026-12-05 (kept features) — findings & fixes

The read-only H audit of the mandated-kept features found 15 issues (1 P0, 6 P1). All are being fixed in place — no feature removed:

### H1 [P0→fixed] Swing Lab "Unrealised P&L" wrong by ~₹96k (formula subtracts cash instead of initial capital)
- `scripts/ci/paper.ts:567` — identity must be `equity − INITIAL_CAPITAL − realized` (shipped `latest.json`: 96531.94 shown vs 328.55 correct); UI then printed "+₹50,538 (−45.67%)". Fix: formula + patch shipped `latest.json`.
### H2 [P1→fixed] Swing win rate computed over fill legs (18% shown, 36% true)
- `paper.ts:462` counts `trades` on BUY as well as SELL (900 vs 449 trips); `winRate` at `:535` inherits it. Fix: count trips on SELL only; `winRate = wins/(wins+losses)`.
### H3 [P1→fixed] Paper Lab never discloses the unmodelled India cost stack
- Only 0.05% slippage/side is charged; STT/stamp/brokerage/impact/circuit limits absent; `Paper.tsx:293` implied costs *were* included. Fix: one-line disclosure on daily/swing/week panels + honest postmortem wording.
### H4 [P1→fixed] Bot Brain scorecards use a different window than the brain (cards contradict their own reason text)
- `BotBrain.tsx:72` slices last N sessions *including empty*; brain's `windowStats` (`paper-daily.ts:423-425`) filters `p.n > 0` first → "0 trips" cards above "benched over 2 trips" reasons. Fix: same filter before slice.
### H5 [P1→fixed] Executor's "~3% of equity per signal" cap defeated by `Math.max(1, …)` floor
- `services/executor/src/engine.ts:132-134` — one share when floor=0 → up to ~100% of account in one name. Fix: reject when floor is 0.
### H6 [P1→fixed] Two headline classifiers disagreed (substring matches, no negation)
- `lib/sentiment.ts` matched ≤4-char words as substrings ("wins"⊂"twins", "cut"⊂"executive", "fell"⊂"fellow") with no negation, while `ai.ts` had boundaries+negation — opposite labels on one page; the paper-daily fuse shared the broken lists. Fix: ONE shared engine (`lib/sentiment.ts`: word boundaries + `NEGATED_BULL`/`NARROWING_LOSS`), rewired into `ai.ts` and the fuse.
### H7 [P2→fixed] Bot Brain jargon wall — glosses added (terms kept): expectancy, benched, news fuse, bucket, parole, weight, capital share.
### H8 [P2→fixed] Bot Brain honesty labels: "Since tracking began" → "last 30 sessions of memory"; `+0.00%/trade` → `—` when n=0; source file named.
### H9 [P2→fixed] Swing copy "₹20,000 envelope each" vs compounding buckets (one holds ₹51k) → "starting envelope".
### H10 [P2→fixed] Day P&L shows "+0%" in red beside a negative P&L; "(live)" label after close → derive % from dayPnl/startCapital; label by status.
### H11 [P2→fixed] Week backtest undisclosed survivorship (universe = today's large-cap list) + dead US fields → disclosure line; unused fields removed.
### H12 [P2→fixed] Intraday stop fills assume fill-at-stop even when the bar opened below it → fill at open (`min(stop, open)`), as the swing book already does.
### H13 [P2→fixed] Executor: market orders can fill at price 0; `equity` written as cash; limit fills can exceed the limit → guards on all three.
### H14 [P2→fixed] Concall tone = bare keyword count; "Will do" swallowed negative guidance; compact card hid AI provenance → rule order fixed, heuristic labelled, provenance shown.
### H15 [P2→fixed] Bot Brain hints made causal claims the data can't support → mechanism wording ("watch whether the rate follows").

**H-audit strengths (verified, kept)**: every BotBrain figure computed from real replayed logs (window 80%/₹5,483 + all-time 59%/₹15,898 reproduced from `learning.json`, capital shares sum to 100%); daily P&L statement math correct; postmortems honest; concall extraction is extractive (every SWOT line a filing sentence) with labelled AI reads and truthful 429 handling; vibe desk the most honest surface (discloses fees, fill model, what's *not* applied).

## I. What's good — keep (from audits)
**Product**: BotBrain (loss-first learning, logged decisions) · Paper Lab India books (postmortems, method guide, expandable rows — *the* disclosure template) · LensBoard modal disclosure · TripleScreener presets · Test "Most attractive now" reasons column · ConcallPanel opt-in AI + SWOT toggle · DependenciesPanel filings-grounded supply chain · CompetitionPanel column editor · SectorNews filters · AIAnalyst honesty · StockSearch Ctrl+K · AdvChart event marks · real auth with graceful degradation · honesty about simulation throughout.
**Engineering**: `fetchWithTimeout` everywhere · per-symbol signals · idempotent `connectLive` · degradation ladder (live→relay→polling→snapshot→offline) · bounded `MarketStore` · `lib/funda.ts` shared verbatim CI/relay · real Screener/Finology/Yahoo fundamentals pipeline · CI artifact resilience (pre-stage curls, union merge) · relay safety (fixed hosts, allowlists, caps) · `.env` untracked, no live secrets.
**Domain**: Wilder RSI/ATR, SMA-seeded EMA, Bollinger SD · TradingView-faithful `lenses.ts` · VerdictBar/ScreenBox explainability · NSE session awareness · peerRatios "never invented" policy.

---

## J. Fix plan (execution order) — status

> **DEPLOYED 2026-12-05**: commits `2bd8647` + `01b42e1` on `main` → GitHub Actions
> "Deploy Frontend" run 47525137726 **success** → live at
> **https://frontend-six-lake-dx9yz4dm05.vercel.app** (production alias).
> Verified live: new title/bundle/CSS 200, deep links (`/screener`, `/stock/X?tab=`)
> serve the app, `tech-screen.json` (screener data) 200. First deploy failed on
> Vercel Hobby's 12-function cap (auth relay was #13) — fixed in `01b42e1`.
> Test suite at deploy time: typecheck ✓ · scripts tsc ✓ · 14/14 unit tests ✓ ·
> workflow YAML ✓ · browser pass over all routes ✓.

### Follow-up UI request — 2026-12-06
- **Company page**: removed the “Full key insights & company page on Screener ↗” external CTA. About stays visible; key points and pros/cons now expand in-page under **Read more: key points, pros and cons**. Annual/sector tables stay in their own **Read more** disclosure, with source attribution kept inside the page. Screener-company links are filtered from report cards; users can jump to the financial tables already rendered on this stock page.
- **Primary navigation**: removed the Labs menu; added direct **India Paper Lab** and **Bot Brain** links that deep-link to the correct Paper Lab tab. Only the matching tab highlights. Experimental routes remain intact but are no longer advertised in the main nav or About tour.
- **Verification**: stock company Read more opens in place; no external Screener CTA remains; `/paper?tab=brain` and `/paper?tab=paper` open and highlight the matching tab; Vercel Hobby function count remains 12.

### Follow-up visual bug report — Watchlist / Paper Lab — 2026-12-06
- **Root cause**: `App.tsx` omitted the sidebar on non-home routes but still applied `.main`'s two-column `238px 1fr` grid. As a result Watchlist and Paper were placed in the empty 238px sidebar track, leaving almost the whole viewport blank.
- **Fix**: Added `.main-no-sidebar { grid-template-columns: minmax(0, 1fr) }` and apply it on every no-sidebar, non-stock route. Watchlist and Paper Lab now fill the available content width.
- **Watchlist redesign**: full-width heading + following/up/down summary; clear add-stock panel; helpful one-click starter stocks when empty; readable responsive table when populated; distinct View analysis / Remove actions.
- **Paper Lab redesign**: clear simulated/India hero with no-real-money notice; four large, explanatory section cards; Bot Brain and India Paper Lab retained as main-nav direct links.
- **Verification**: 14/14 tests, full build/typecheck pass; browser measured `/watchlist` and `/paper` content at the full 991px viewport width (no horizontal overflow); tested empty and populated watchlist plus Live/India Paper Lab/Bot Brain tabs.
- **Stock-source follow-up**: moved company key points/pros/cons into an in-page disclosure; removed Screener company links from the company panel and report cards; annual/sector tables remain in-page under Read more.
- **Navigation follow-up**: removed Labs menu and About-tour links to experimental destinations; main nav is Insights, Screener, Learn, India Paper Lab, Bot Brain, Watchlist. Paper links open and highlight the matching tab.

### Follow-up stock research request — 2026-12-06
- Added a stock-level **Insights** tab as the default destination, separate from the existing Overview and raw detail tabs.
- Insights presents company profile, business-quality/growth/valuation checks, watch-outs, daily price context, recent headlines and an earnings-call summary in customer language. Missing inputs are identified as missing; model checks are explicitly not recommendations.
- Overview retains chart and compact verdict, then shows similar-company peer cards immediately below. Full comparison remains available under Fundamentals and the peer-card action switches tabs and scrolls directly to it.
- **Validation**: frontend and full build/typecheck pass; 14/14 tests pass; browser verified default Insights, profile-first reading order, four peer cards, and the full-comparison jump landing at the peer comparison panel.

### Chart default — 2026-12-06
- Line is now the default style across ranges; the style switch is ordered **Line · Candle**. User-selected chart style remains saved across visits.

1. **G1/G2/G3/F4** build health ✅ — workspace install, `.nvmrc` 20.18.1, lazy routes + vendor chunks (initial JS 833KB/258KB gzip → **334KB/112KB gzip**, per-route chunks), dead `ScreenInline` deleted, README Node note
2. **A1/A2/A7** IA ✅ — nav = Insights · Screener · Learn · Paper Lab · Watchlist + **Labs** overflow (Trading/Strategy lab/TV lab/Vibe/US, routes kept); new `/screener` page hosting LensBoard + extracted `AttractiveScan` (Test's "Most attractive now"); footer aligned; `ScreenerPanel` → `FundamentalsFinancials`
3. **A3-A6, A10, A18(partial), A11** ✅ — insights-first Dashboard (TopPicks hero, "Strong on both" stat, fixed news-tone stat, FeatureReel → About, SnapshotMeta removed, quiet `<details>` sections for flows/signals); Stock Overview slimmed (signals moved to Technical, WhyScreens collapsed, OverviewFinance/Competition/Reports → Fundamentals, finology ratios deduped); tabs reordered plain + `?tab=` URL persistence; sidebar scoped to home; watchlist visible to all
4. **C1-C8** fair-value/holdings/PEG math rails — 🔄 domain agent running (C1 MoS rails, C2 promoter ×100, C3 PEG 100×, C4-C8)
5. **B1-B5** trust ✅ — human mode labels + as-of tooltip, ticker SNAPSHOT stamp, footer disclaimer split, news-tone stat fixed; **B2** (agent): fake-outlet news → `SIMULATED` + stripped from snapshot, synthetic NIFTY → real Yahoo `^NSEI` (verified live 25,698.90) or null, snapshot signals sourced from real daily-bar `signals.json` (tagged `yahoo-daily-bars`), StatusBanner disclosure
6. **C9-C15** indicator divergence + AI/timeframe/volume/sentiment — 🔄 domain agent (C9/C13/C15-math) + ✅ mine (C11 daily default + bar labels, C12 volume-as-confirmation, VWAP label, C15 AI branding: fake320ms delay removed, "rules-based, not an LLM", infra jargon gone)
7. **A8/A9/A15** language + brand + Paper Lab copy ✅ — TradeAlgo unified (Topbar/README/index.html/seo/About/index.css/TECHNICAL_DOCUMENTATION), jargon passes (tape/prints/idx fut/golden-death/dashboard), Paper Lab per-tab purpose header + equity only on its own tab
8. **D1-D7, E1-E4** security + reliability — ✅ **D1-D6** (agent: import key gate + rate limits + dedupe, JWT fail-fast + auth rate limit, auth relay `api/auth.ts` + friendly "accounts unavailable" UX, CORS allowlist, workflow injection closed, CompanyBrief sanitized — all runtime-smoked); ✅ my follow-up: Import button passes `VITE_IMPORT_KEY` when embedded + honest 403/503 messaging; ✅ **E1** import-symbol shares `backend-automation` concurrency group; ✅ **E2** hub drops >4MB-buffered clients, ws onerror captures its own connection, snapshot quotes carry `generatedAt`; ✅ **C14** WS handlers accept batch-or-single payloads; ✅ **E3** heavy JSON refresh 10min in session / 30min off; ✅ **E4** movers skip chart fetch when store sparkline suffices; ⬜ F1 main-push design (deferred — needs deploy.yml read), D5-cache half
9. **F1-F6, G4-G9** repo weight, hygiene, a11y, polish — ✅ so far: G4 search-input tokens + focus ring, G5 contrast (`--dim` 3.6→~5:1, 9px→11px, global focus-visible, reduced-motion blanket, keyboard-activatable mover/screener rows), G6 theme tokens (`--cyan`→`--accent` rename across 62 refs + honest `--accent2` for cool highlights, canvas literals kept with sync comment), G8 IST clock isolated, F5 dead files (CandleChart/Panel, flipped, Workflow, LineData/Position, ADV_RANGES reuse), F6 mojibake, F7 `.scratch` gitignored; ⬜ F1/F2/F3, G7, G9 mobile ledgers, remaining mouse-only rows
10. **H** audit kept features (Bot Brain, Paper Lab) before touching · **A13/A19/A12** ✅ (Learn "See it live" links with `?tab=` deep links, CoveragePanel → About, Trading/Algorithms read-only + plain copy) · ⬜ A14-catalog cut, A17, A18-rest

### Remaining (ordered)
1. 🔄 Domain agent land → verify C1-C10/C15 math fixes (their files already typecheck; `frontend/api/funda.ts` regenerated)
2. 🔄 **H audit** of kept features (BotBrain / Paper Lab / executor / concall / sentiment) running — read-only
3. ⬜ **B3 done** — `scripts/ci/fundamentals.ts` no longer seeds metrics from the synthetic DB row (identity + price only; values stay null until Yahoo/Screener fill them). Note: pre-existing `analysis.json` entries keep legacy mixed values until the refresh batch re-covers them.
4. ⬜ **F1 (deferred with design)** — stop committing the JSON monoliths to `main`. *Design*: `automation.yml:486` promotes everything nightly; but `frontend/public/signals.json` is a **build input** (`prebuild` → `split-signals.mjs` → `/sig/*.json`), so it must stay fresh on main. Proposal: promote only `signals.json` + `reports/` to main (branch dance: `git fetch origin main && git switch -c promote origin/main && git checkout $AUTO_SHA -- frontend/public/signals.json reports/ && commit && push promote:main`), leaving `analysis.json`/`concalls.json`/`news.json` etc. on `automation-data` only (UI already reads them jsDelivr-first; same-origin copies become stale fallbacks). Saves ~25MB/day of git history. Needs a dry-run on a branch before merging — not safe to change blind.
5. ⬜ **F2/F3 (need user decision)** — F2: drop duplicate skill trees (`agent/` + `.claude/skills`, keep `.agents/skills` per AGENTS.md) = `git rm` of 200 tracked files; F3: unify lockfiles (root vs `frontend/package-lock.json`, `deploy.yml` uses the latter) + add `tsconfig.scripts.json` (would surface new errors in never-typechecked `scripts/ci/*`). Both rewrite tracked state — confirm before executing.
6. ⬜ **G7** mirror-fetch dedupe (10 copies of the URL-ladder helper) — touches BotBrain/LivePaper fetch plumbing (keep-features); defer to a dedicated pass with runtime verification.
7. ⬜ **G9** card-collapse for Paper Lab ledgers under 720px (nav + generic table CSS already fixed); **A14** cut Vibe's ungrounded alpha-zoo/broker catalogs from default view (page already demoted to Labs); **A8** BotBrain jargon glosses (awaiting H audit wording).
8. ⬜ **E2 trustProxy** note (only matters behind an LB) · **D5-cache half** (LRU caps in `frontend/api/macro.ts`) — security agent's file set excluded it.
