# Data Accuracy Program (Indian Market Data)

**Status:** design proposal + first implementation - **Audience:** product owner, data/CI owners - **Repo:** TradeAlgo (`D:\opencode_projects\backend`)

> **Implemented:** `scripts/ci/shareholding.ts` reads promoter/FII/DII/public/shareholding from Screener.in and promoter pledge from Finology (unauthenticated, no cookies). It writes `frontend/public/shareholding.json`; the stock page renders it in `OwnershipPanel`. Screener.in is the conflict authority. `scripts/ci/institutional-activity.ts` derives the quarterly stock/sector FII-DII stake changes into `institutional-activity.json` for the dashboard — directional and quarterly, **not** daily cash-flow attribution.
>
> **Verified:** TCS 71.77% promoter / 9.01% FII / 13.57% DII / 0.00% pledge; RELIANCE 50.44 / 16.67 / 21.62 / 0.00; HDFCBANK and ICICIBANK have no promoter. TCS now reconciles to Screener: P/E 16.9, ROE 51.8%, ROCE 63.0%, book value 329.
>
> **Known limitation:** Screener.in returns 403 to GitHub-hosted runners (datacenter IP), so the nightly CI batch logs `updated=0 failed=N`. Run the collector from the AWS VM or locally and publish the artifact; the UI reads `automation-data` first. The 5 verified symbols are committed and remain correct.

**The ask:** "data accuracy is paramount; 100% correct; Screener.in is the reference for fundamentals."

**The honest answer up front:** software can guarantee that *no unverified number is presented as verified*, that every displayed field carries a source + as-of date + confidence, and that disagreements are detected and quarantined. Software cannot guarantee that a provider's number is the *true* number. Screener.in is itself a derived, manually-normalised view of filings and has basis choices (consolidated vs standalone, TTM window, average vs closing equity) that are not machine-readable from the page. In the sample audit below, the three sources disagree by 5-13% on two of three symbols. Therefore the measurable goal is **zero synthetic fields, 100% provenance, and 99.9% field agreement on an audited sample**, not "100% correct" (see section 5).

---

## 1. Current state -- sources, fields, and where synthetic data still leaks

### 1.1 Sources actually in use (verified in code)

| Source | Entry point | Fields supplied | Trust tier | Notes |
|---|---|---|---|---|
| NSE archives (bhavcopy, EQUITY_L) | `scripts/ci/universe.ts:7`, proposed verifier | official EOD OHLCV, volume, delivery %, listing master | **T1** | Only official close. Used today for universe only, *not* for price verification. |
| BSE API (scrip list) | `scripts/ci/universe.ts:9` | listing master (symbol, ISIN, name) | **T1** | Universe/identity only. |
| Screener.in HTML | `frontend/src/lib/funda.ts:990-1037` (`fetchScreenerFundamentals`), `:371-393` (peers), `scripts/ci/coverage-fill.ts:190` (SHP), `frontend/src/lib/companyProfile.ts`, `scripts/ci/dependencies.ts:920,977` | P&L, balance sheet, cash flow, ratios (ROE/ROCE/margins/D/E/current ratio/debtor days), top-strip (price, mcap, P/E, book value, div yield, 52w), shareholding %, sector, peers, concall/AR links, about text | **T2** | Primary fundamentals. HTML row-label scraping, no schema. |
| Yahoo Finance (quoteSummary + chart) | `frontend/src/lib/funda.ts:162-324`, `frontend/api/live.ts`, `frontend/api/chart.ts`, `scripts/ci/signals.ts:97-118`, `scripts/ci/coverage.ts:93-108` | price, OHLCV daily/intraday, market cap, trailing P/E, P/B, EPS, book value, ROE/ROA, margins, growth, D/E (percent->ratio), dividend yield, beta, 52w, analyst targets, insiders/institutions, sector/industry, split & dividend events | **T3** | Undocumented API + crumb; no SLA; methodology undisclosed; values are trailing and silently restated. |
| TradingView scanner (unofficial) | `frontend/api/tv.ts:18`, `scripts/ci/coverage-fill.ts:233`, `scripts/ci/tv-map.ts`, `scripts/ci/sectors.ts` | price, volume, market cap, P/E TTM, P/B, ROE, dividend yield; symbol->TV ticker; sector taxonomy | **T4** | Unofficial endpoint; batch scan; sector taxonomy differs from Screener's. |
| Finology (`ticker.finology.in`) | `frontend/src/lib/funda.ts:1166-1184` | ROE/ROCE/ROA, book value, P/B, D/E, net margin, bank NPAs | **T5** | Code comment says Cloudflare 403 since 2026-09 (`coverage-fill.ts:8`); used only to fill gaps. |
| NSDL FPI + Moneycontrol | `scripts/ci/fii-dii.ts` | daily FII/DII cash + F&O flows | **T2/T3** | NSE's own API is bot-blocked (comment, verified 2026-09). |
| Google News RSS | `scripts/ci/news.ts:62`, `scripts/ci/sector-news.ts:52`, `scripts/ci/management.ts` | headlines, links, publisher, litigation signals | **T3** | Real, but relevance/sentiment is heuristic. |
| LLM providers | `frontend/api/macro.ts:2005-2028` (OpenAI/OpenRouter/Gemini/Pollinations) | concall summaries, extracted guidance | **T6 (unverified)** | No citation-to-number check; must never feed scores. |
| `services/fundamentals` seeded RNG | `services/fundamentals/src/generate.ts:34-90` | **fabricates** P/E, P/B, ROE, ROCE, D/E, margins, revenue, growth, EPS, book value, beta, 52w high/low, avg volume, promoter/FII, descriptions, supply-chain graph | **T9 synthetic** | Still starts in `automation.yml:203-209` and `docker-compose.yml:117-128`. |
| `services/market-data` simulator | `services/market-data/src/index.ts:22,147-152`, `simulator.ts` | 1m GBM candles, `TARGET_INDEX = 24700` | **T9 synthetic** | `report.ts` now replaces the index with Yahoo `^NSEI` (`report.ts:21-23,186-190`) and badges simulated signals -- but the simulator still drives paper trading. |
| `services/news` templates | `services/news/src/generator.ts:22-143` | template headlines | **T9 synthetic** | Comment says they must never be attributed to a real outlet; snapshot no longer ships `news` (`report.ts:175-179`). |

### 1.2 Where non-real data still reaches users

| Leak | File / evidence | Severity |
|---|---|---|
| Seeded fundamentals service still boots in the nightly "full" run and compose | `automation.yml:203-209`, `docker-compose.yml:117-128` | **P0** -- any consumer of the `fundamentals` table (SQL, future features) gets fabricated values. `scripts/ci/fundamentals.ts:80-97` deliberately nulls them out, which is a patch, not a fix. |
| Synthetic index level still produced by market-data and only patched at snapshot time | `market-data/src/index.ts:22`, `report.ts:186-190` | P1 -- the live API (`/api/overview`) can still serve 24,700 when the real fetch fails. |
| Simulated signals fallback in snapshot | `report.ts:132` ("badged") | P1 -- badged but still shown. |
| `fills.json` (weekly gap fill) is a *second* un-reconciled fundamentals store | `frontend/public/fills.json`, `scripts/ci/coverage-fill.ts` | **P0** -- see the concrete corruptions in section 1.3. |
| UI label "real Yahoo data" on a panel fed by Screener + Finology + Yahoo | `frontend/src/pages/Stock.tsx:1085` | P1 -- provenance claim is false. |
| No corporate-action flag on stored candles | `services/market-data/src/backfill.ts:115-118` (plain upsert, no adjusted column) | P1 -- split-adjusted Yahoo bars and unadjusted live quotes can be mixed. |
| LLM concall numbers with no citation check | `frontend/api/macro.ts:2005+` | P2 -- do not let these enter any score. |

### 1.3 Evidence from the shipped artifact (not hypothetical)

Sampled from `frontend/public/fills.json` (generated 2026-11-29):

| Symbol | Defect | Consequence |
|---|---|---|
| `ACCEL` | `price 1118`, `weekHigh52 17`, `weekLow52 8.85`; identical row duplicated as `ACCELYA` | 52w range does not bracket price -> impossible row; symbol collision (Screener redirect/alias) |
| `MANAS` | Screener `price 26.2` vs TradingView quote `390` (14.9x) | two "real" sources, no reconciliation |
| `VALLEY` | Screener `price 452`, `marketCapCr 6638`; TV quote `13.12` | implies wildly different share counts; one is the wrong security |
| `SHAHCON` | `bookValue -6055` with `price 60.7`, `pb null` | negative net worth presented without a flag |
| `WINROC` / `ZHINDHSG` | `bookValue 27930` / `28343` with prices 244 / 38.7 | P/B ~ 0.009 -- arithmetically possible, operationally a red flag |
| `TTLEL` | `roe 100`, `roce 300` | bounds violation, no gate |
| `08DPD`, `ABSL10BANK`, `MHLSRG` ... | ETF / mutual-fund segregated portfolios inside the "stock" universe | not companies; fundamentals are meaningless |

There is currently **no field-level provenance anywhere** in `analysis.json`: `AnalysisEntry` (`frontend/src/lib/funda.ts:111-127`) stores numbers only. `validate-fundamentals.ts` checks internal consistency (PEG vs PE/growth, bounds) but cannot tell a real value from a stale or wrong-symbol value.

---

## 2. Source-of-truth matrix

Ranking used throughout: **NSE/BSE filings > Screener.in > Yahoo > TradingView > Finology > derived > synthetic (never)**.

| Field | Canonical source (T1) | Acceptable T2 | Fallback T3/T4 | Tolerance (reconciled value) | Basis that must be pinned |
|---|---|---|---|---|---|
| Identity (symbol, ISIN, name, exchange, series) | NSE EQUITY_L + BSE scrip master | Screener company page | -- | exact | ISIN is the join key; symbol is not |
| Last price / close (EOD) | NSE bhavcopy `CLOSE_PRICE` | -- | Yahoo chart meta, TV `close` | `max(0.05%, Rs 0.05)` | trade date (IST), series `EQ` |
| Intraday OHLCV (1m-1h) | -- (paid feed) | -- | Yahoo chart | 0.1% vs last EOD close | interval, session, unadjusted |
| Daily OHLCV history | NSE bhavcopy (rebuild) | -- | Yahoo chart | 0.05% close; 0.1% O/H/L; 5% volume | **split-adjusted**; `adjclose` present |
| Volume / delivery % | NSE bhavcopy | -- | Yahoo (no delivery) | 5% | NSE-only vs consolidated |
| Shares outstanding | BSE/NSE filing (share capital) | Screener balance sheet | Yahoo `sharesOutstanding` | 0.5% | face value, ESOP dilution |
| Market cap | derived `price x shares` | Screener strip | Yahoo, TV | 0.5% | same price timestamp |
| EPS (TTM) | filings: sum of 4 reported quarters | Screener quarterly table | Yahoo `trailingEps` | 1% | consolidated, TTM window |
| P/E | derived `price / EPS_ttm` | Screener "Stock P/E" | Yahoo `trailingPE`, TV | 2% | consolidated TTM; never standalone for a consolidated company |
| Book value / share | filings: (equity capital + reserves) / shares | Screener strip | Yahoo `bookValue` | 1% | consolidated, latest balance sheet |
| P/B | derived `price / BVPS` | Screener strip | Yahoo `priceToBook`, TV | 2% | same BV date |
| ROE | filings: NP / avg equity | Screener strip or derived | Yahoo, TV, Finology | `max(2% rel, 0.5pp)` | consolidated, average equity |
| ROCE | filings: EBIT / (equity + debt - cash) | Screener strip or derived | Finology | `max(2% rel, 0.5pp)` | **not meaningful for banks/NBFC** -- must be null |
| D/E | filings: total debt / equity | Screener derived | Yahoo (/100), Finology | `max(2% rel, 0.01 abs)` | gross vs net debt |
| Gross / operating / net margin | filings P&L | Screener derived | Yahoo, Finology | `max(2% rel, 0.5pp)` | TTM vs latest FY |
| Revenue, net profit | filings | Screener P&L | Yahoo | 1% | consolidated; segment note |
| Revenue / earnings growth | derived from filings | Screener derived | Yahoo (quarterly YoY -- **different basis**) | `max(2% rel, 0.5pp)` | annual vs quarterly; flag which |
| Dividend yield | derived `DPS_ttm / price` | Screener strip | Yahoo, TV | 2% | trailing 12m cash dividends |
| Beta | -- | -- | Yahoo, TV | 5% | window/index must be disclosed or field omitted |
| 52w high / low | derived from official closes | Screener strip | Yahoo, TV | 0.5% | as-of date; adjusted series |
| Promoter holding | **NSE/BSE shareholding XBRL** | Screener SHP table | Yahoo `heldPercentInsiders` (proxy, **not** promoter) | **0.10pp**, same quarter | promoter vs promoter group |
| FII / DII holding | NSE/BSE shareholding XBRL | Screener SHP table | -- (Yahoo lumps both) | 0.10pp, same quarter | FPI vs FII definition |
| Pledged shares | NSE/BSE SHP XBRL | Screener SHP | -- | 0.10pp, same quarter | % of promoter holding vs total |
| Shareholding quarter | filing date | Screener column header | -- | exact | quarter label + filing date |
| Sector / industry | curated internal taxonomy | Screener / TV mapping | Yahoo | exact after mapping | taxonomy version |
| Peers | Screener peer table | same-industry bucket | Yahoo ESG peers (**known garbage**) | Jaccard >= 0.6 vs last approved set | human-approved overrides |
| Analyst targets | -- | -- | Yahoo `targetMeanPrice` | n/a (single source) | count of analysts, never in verdict |
| Corporate actions (split/bonus/div) | NSE/BSE announcements | Screener | Yahoo `events=div,split` | exact date, exact ratio | ex-date |
| Index level (NIFTY 50) | NSE `^NSEI` official | -- | Yahoo | 0.1% | never a constant |
| FII/DII flows | NSDL FPI monitor | Moneycontrol (NSE-compiled) | -- | 1% | crore vs USD, cash vs F&O |
| Concall / annual-report facts | the PDF itself (quote + page) | -- | LLM extraction **with citation** | exact quote match | never scored without quote |

**Rule:** Screener is the reference *where it reflects a filing*. A Screener number that violates an accounting identity (see section 3.2) is not authoritative even though it is tier 2.

---

## 3. Reconciliation algorithm

### 3.1 Pipeline

```
fetch (per source, per symbol)  ->  raw snapshot (immutable, hashed)
        |
normalize (units, basis tags, IST dates, symbol->ISIN)
        |
contract checks (section 3.2 identities + bounds)      --> reject/clip, never "fix" silently
        |
field reconciliation (section 3.3 tolerance + weighted quorum)
        |
confidence + provenance (section 3.4)
        |
quarantine / publish (section 6.4)
```

Two rules make this tractable:

1. **Reconcile against the symbol's ISIN, not the ticker.** `ACCEL` vs `ACCELYA` and `MANAS` prove the ticker is not a key.
2. **Raw snapshots are immutable evidence.** Every run writes `data/raw/YYYY-MM-DD/<SYMBOL>.json` with the provider payload, fetch timestamp, HTTP status and SHA-256. Reconciliation reads only snapshots, so a published number can always be re-derived and diffed.

### 3.2 Identity and invariant checks (the real arbiter)

These are the checks that catch stale, mis-mapped and basis-mismatched values *without* needing a human. Run before quorum.

| ID | Invariant | Tolerance | Action on failure |
|---|---|---|---|
| I1 | `pe == price / eps_ttm` | 2% | mark `pe` suspect; recompute from EPS |
| I2 | `pb == price / book_value` | 2% | recompute P/B |
| I3 | `market_cap == price x shares` | 1% | recompute mcap; if shares changed vs yesterday, require corporate action |
| I4 | `sum(promoter, fii, dii, govt, public) == 100` | 0.5pp | reject SHP row for that quarter |
| I5 | `52w_low <= price <= 52w_high` | hard | drop the 52w pair |
| I6 | `net_margin == net_profit / revenue` | 0.5pp | recompute margin |
| I7 | `roe == net_profit / avg_equity` | 1pp | recompute ROE |
| I8 | `roce == ebit / (equity + debt - cash)` | 1pp | recompute or null (banks) |
| I9 | `low <= open,close <= high`; `volume >= 0` | hard | drop the bar |
| I10 | `abs(close_t / close_{t-1} - 1) <= 20%` unless corporate action or filing | hard | flag, do not auto-adjust |
| I11 | split continuity: `close_before x ratio ~ close_after` | 1% | re-derive adjusted series |
| I12 | `dividend_yield == dps_ttm / price` | 2% | recompute |
| I13 | EPS TTM == sum of last 4 reported quarterly EPS | 1% | mark `eps`/`pe` stale |
| I14 | units guard: ROCE/ROE in `[-100, 100]` (except holding cos), margins in `[-100, 100]`, P/E `> 0 or null`, P/B `> 0` | hard | null + warn |

`I13` is the highest-value rule in this repo: it resolves the P/E conflicts in section 7 automatically (Screener's own quarterly EPS table contradicts its top-strip P/E for TCS, while it agrees for RELIANCE and HDFCBANK).

### 3.3 Field tolerance + weighted quorum

Tolerances are the "same value" test; the table is in section 2. Grouping differs by field class:

| Class | Tolerance | Example |
|---|---|---|
| Price / index | `max(0.05% rel, Rs 0.05 abs)` | 1341.60 vs 1342 (Screener rounds to rupee) -> pass |
| Market cap / shares | 0.5% | 18.15516e12 vs 18.14713e12 -> pass (-0.04%) |
| Ratios (P/E, P/B, D/E) | 2% rel | 16.60 vs 18.84 -> fail (+13.4%) |
| Percentage ratios (ROE, ROCE, margins, growth) | `max(2% rel, 0.5pp abs)` | 8.759 vs 9.015 (0.26pp) -> pass |
| Per-share values (EPS, BVPS) | 1% rel | 697.92 vs 698 -> pass |
| Holdings / pledge | 0.10pp **and same quarter** | 50.44 vs 51.86 -> fail (+1.42pp) but *also* semantics mismatch -> not comparable |
| Dates, quarter labels, taxonomy | exact | `Sep 2026` vs `Jun 2026` -> fail |
| Peers | Jaccard >= 0.6 | -- |

**Weighted quorum, not raw 2-of-3.** Yahoo and TradingView are both aggregators with undisclosed methodology; their agreement is correlated evidence, not two independent witnesses. Use weights and require a tier-1/2 bloc:

```ts
// scripts/ci/lib/contracts.ts
export const SOURCES = {
  nse:         { tier: 1, weight: 2.0, group: 'exchange' },
  bse:         { tier: 1, weight: 2.0, group: 'exchange' },  // same group: not additive
  screener:    { tier: 2, weight: 1.5, group: 'screener' },
  filings:     { tier: 1, weight: 2.0, group: 'exchange' },  // XBRL SHP / results
  derived:     { tier: 2, weight: 1.0, group: 'internal' },
  yahoo:       { tier: 3, weight: 1.0, group: 'aggregator' },
  tradingview: { tier: 4, weight: 0.8, group: 'aggregator' },
  finology:    { tier: 5, weight: 0.5, group: 'finology' },
  llm:         { tier: 6, weight: 0.0, group: 'unverified' },
  synthetic:   { tier: 9, weight: 0.0, group: 'none' },
} as const;

export const QUORUM_MIN_WEIGHT = 2.0;   // and must include a tier <= 2 source
```

Resolution order for a field:

1. **Identity check decides.** If I1-I13 can adjudicate, use the value consistent with the identity, regardless of vote count. Record the other value as `dissent`.
2. **Weighted quorum.** Sum weights of observations that agree within tolerance, counting each `group` at most once (so Yahoo + TV = 1.0, not 1.8). If the largest bloc >= 2.0 and contains tier <= 2 -> resolved; pick the highest-tier member's value.
3. **Unresolved.** If no bloc reaches quorum -> `status: 'conflict'`, keep the highest-tier value for display but mark `confidence <= 0.5`, add to the human queue, and set `blocks_advice: true` if the field is a verdict input.

Conflict resolution is therefore: **identity > tier > quorum > majority > newest** -- never "last write wins", which is what `applyScreener`/`applyYahoo` effectively do today (`funda.ts:1204-1265` overwrites in call order).

### 3.4 Confidence and provenance

```jsonc
// analysis.json v2 entry (additive; `metrics` unchanged for compatibility)
{
  "symbol": "TCS",
  "metrics": { "pe": 17.85, "roe": 45.8, "...": "..." },
  "provenance": {
    "pe": {
      "value": 17.85, "unit": "x", "source": "derived",
      "inputs": ["yahoo:trailingEps", "screener:quarterly_eps"],
      "asOf": "2026-12-04", "basis": "consolidated-ttm", "fetchedAt": "2026-12-06T09:40:00+05:30",
      "confidence": 0.93, "status": "resolved_by_identity",
      "agree": ["yahoo", "tradingview"], "dissent": ["screener"],
      "snapshot": "data/raw/2026-12-06/TCS.json#sha256:..."
    },
    "roe": { "value": 45.8, "source": "yahoo", "confidence": 0.62,
             "status": "conflict", "dissent": ["screener"], "blocksAdvice": true }
  },
  "quality": { "score": 0.86, "fieldsChecked": 24, "resolved": 22, "conflicts": 1, "unverified": 1 }
}
```

Confidence:

```
conf = trust(source) * agreement * freshness * derivation
trust      : T1 1.00, T2 0.90, T3 0.75, T4 0.60, T5 0.50, derived 0.85, LLM 0.20, synthetic 0
agreement  : 1.00 if >=2 independent groups agree; 0.80 if resolved by identity;
             0.60 if single source; 0.45 if quorum resolved against a dissent;
             0.30 if unresolved conflict
freshness  : exp(-age / halfLife); halfLife: price 0.5d, ratios 45d,
             holdings 100d, annual statements 400d
derivation : 1.0 direct; 0.95 computed from same-provider inputs; 0.85 cross-provider
```

Store per-field, not per-symbol. `quality.score` = weighted median of field confidences with critical fields (price, mcap, EPS, P/E, ROE, D/E) at weight 3 and the rest at 1. A symbol-level score alone hides the one field that matters.

### 3.5 Quarantine rules

| Trigger | Scope | Effect |
|---|---|---|
| Identity (ISIN/name/exchange) conflict, or no T1/T2 identity | whole symbol | hidden from screener rankings; stock page shows "under review" + raw provider values, no verdict |
| Price conflict > 0.5% or no official close for > 2 sessions | whole symbol | price badge "unverified"; verdict/fair value suppressed |
| Any critical verdict input unresolved (`pe`, `eps`, `bookValue`, `growth`, `roe`, `debtToEquity`) | field + symbol | `blocksAdvice: true`; verdict suppressed, fundamentals still shown with source labels |
| Non-critical ratio conflict | field only | value shown with amber dot + both values in tooltip |
| Corporate action detected but series not re-based | symbol | charts show `adjusted: false`; signals/candles regenerated before ranking |
| `synthetic` provenance anywhere | build | **hard CI failure** |
| Field missing provenance | build | **hard CI failure** |

Quarantine is published as a small sidecar `frontend/public/data-quality.json` (few KB), so the UI does not need to download `analysis.json` to know a symbol is under review.

---

## 4. Verification methods (fintech / data-engineering standard)

| Method | Implementation here | Catches |
|---|---|---|
| **Contract tests** | `scripts/ci/lib/contracts.ts` + tests: every field has type, unit, range, tolerance, required sources. Parser fixtures (saved Screener HTML like `tmp/lodha-*.html`) must parse to fixed expected values. | schema drift, HTML changes, unit regressions (the 0.16-vs-16 ROCE class of bug) |
| **Golden datasets** | `data/golden/{symbol}.json` with values hand-verified against filings; CI asserts parsers reproduce them. | silent parser/refactor regressions |
| **Official-close backtest** | `verify-against-nse.ts`: download bhavcopy for T-1, compare every stored daily close and every live quote to `CLOSE_PRICE`. Fail > 0.05% (top 1000) or > 0.1% (tail). | bad ticks, stale cache, wrong exchange suffix, split discontinuities |
| **Snapshot checksums + diffs** | `data/raw/<date>/` SHA-256 per file; `diff-snapshot.ts` compares field values day-over-day and fails on unexpected jumps. | provider restatements, silent overwrites, "carry-forward forever" staleness (`heal-analysis.ts` exists because of exactly this) |
| **Anomaly detection** | z-score of each field vs its own 90-day history; percent-change bands; cross-sectional rank change > 50 places. | one-off swings misread as sustainable growth (issues.md C1: +2972% margin of safety on IDEA) |
| **Corporate-action checks** | consume Yahoo `events=split,div` **and** NSE announcements; assert continuity (I11); forbid comparing adjusted and unadjusted series. | split/bonus breaking charts, signals and "52-week" ranges |
| **Cross-provider comparison** | the reconciliation report itself: per-field agreement rate by provider pair. | which provider is systematically wrong (this is how you build the trust weights empirically) |
| **Manual audit sampling** | `audit-sample.ts` + weekly human review of a stratified sample; AQL math in section 5.2. | definitional errors, wrong-company mappings, classification changes -- the things no invariant can see |
| **Statistical drift monitoring** | weekly PSI/KS of field distributions per provider and per sector; alert on distribution shift without a filing. | provider methodology changes, scraper silently returning a different table |
| **Canary set** | 12 hand-picked symbols (large-cap, bank, loss-maker, holding co, recent IPO, post-split, ETF, SME, dual-listed) run through the full pipeline on every commit that touches ingestion. | broad regressions before they reach 5,000 symbols |

---

## 5. Automation vs human review, and measurable targets

### 5.1 Division of labour

| Fully automatable | Needs a human |
|---|---|
| fetching, retries, snapshotting, hashing | deciding whether a company is an operating company or a fund/ETF/REIT (the `08DPD` class) |
| identity/ISIN joins, ticker-alias detection | approving a new sector/industry taxonomy mapping |
| invariants I1-I14, bounds, units | resolving a conflict that survives identity + quorum (e.g. TCS ROE) |
| weighted quorum, confidence, provenance | peer-set curation and overrides |
| bhavcopy price verification, split continuity | adjudicating a provider restatement vs a real corporate event |
| anomaly bands, drift stats, quarantine | sign-off on any change to tolerance/trust tables (requires re-baselining the audit) |
| synthetic/leak gates, provenance coverage | the 20-symbol weekly audit, and the monthly "did our definition change?" review |

### 5.2 Why 100% cannot be guaranteed -- and what to promise instead

Sources of residual error that no amount of software removes:

- **Provider error.** Screener is a derived view of filings; Yahoo/TV are aggregators. In section 7, TCS's P/E differs 5.3% and HDFCBANK's 13.4% between two "real" providers.
- **Definitional choice.** Consolidated vs standalone, TTM vs FY, average vs closing equity, gross vs net debt, promoter vs promoter-group. Both numbers can be "correct" under different definitions.
- **Restatements.** Prior-period figures change after the fact; a snapshot diff sees the change but not which version is right.
- **Mapping.** Ticker->company is ambiguous (`ACCEL`/`ACCELYA`, `MANAS`).
- **Scrape fragility.** A DOM change can silently yield a plausible wrong number; only fixtures + golden data + drift monitoring catch it.

**What we can guarantee (and should promise):** every displayed value has a source, an as-of date, a basis tag and a confidence; synthetic data is impossible to publish; disagreements are detected, visible and quarantined; advice is suppressed when its inputs are contested.

**Targets**

| # | Target | Measurement |
|---|---|---|
| T1 | 0 synthetic fields in user-facing artifacts | `check-synthetic.ts` scans every published JSON for provenance `synthetic`, seeded-service fingerprints, `TARGET_INDEX` constant, template-news markers |
| T2 | 100% of required fields carry provenance + `asOf` | `check-provenance.ts` over `frontend/public/*.json` |
| T3 | Price: 100% of top 1,000 within `max(0.05%, Rs 0.05)` of NSE bhavcopy; >= 99.9% of the full universe | `verify-against-nse.ts` report |
| T4 | **99.9% field agreement on the audited sample** (6-week rolling, 3,000 field checks, zero observed defects) | `audit-sample.ts` + human sign-off |
| T5 | Unresolved critical conflicts < 0.5% of symbols; median resolution <= 3 business days | `data-quality.json` history |
| T6 | Median confidence >= 0.95 for top 500; no top-200 symbol below 0.80 | `analysis.json` `quality` |
| T7 | Freshness: EOD prices <= 18h old at 09:00 IST; ratios <= 45 days; annual statements <= 400 days | `check-freshness.ts` |
| T8 | Coverage: 100% of top 1,000 have >= 2 independent sources per critical field | reconciliation report |

**Sampling math (why 3,000):** to assert >=99.9% agreement with 95% confidence when *zero* defects are found, the rule of three gives `n ~ 3 / 0.001 = 3,000` field checks. At ~25 fields per symbol that is **120 symbol audits per cycle**. A 20-symbol weekly audit (500 checks) closes a full cycle in 6 weeks at ~3.5 human-hours/week. One defect observed means you cannot claim 99.9% that cycle -- you report the defect rate and the fix, which is the honest outcome.

---

## 6. Implementation plan for this repo

### 6.1 New modules (pure, no network -- unit-testable)

| File | Responsibility |
|---|---|
| `scripts/ci/lib/contracts.ts` | `FieldContract[]`: name, unit, type, range, tolerance, required sources, freshness half-life, criticality, `blocksAdvice`. Also `SOURCES` weights/groups. Single source of truth for section 2. |
| `scripts/ci/lib/reconcile.ts` | `normalize()`, `checkInvariants()`, `reconcileField(observations, contract) -> {value, status, confidence, agree, dissent}`, `reconcileEntry()`. Pure. |
| `scripts/ci/lib/provenance.ts` | build provenance records, compute confidence, aggregate `quality`. |
| `scripts/ci/lib/anomaly.ts` | z-score vs history, percent bands, cross-sectional rank deltas, drift (PSI). |
| `scripts/ci/lib/sources/*.ts` | adapters returning `Observation { field, value, unit, basis, asOf, source, rawPath }`: `nse.ts` (bhavcopy + EQUITY_L + SHP XBRL), `screener.ts`, `yahoo.ts`, `tv.ts`, `finology.ts`, `filings.ts`. |
| `scripts/ci/lib/snapshot.ts` | write/read `data/raw/<date>/<SYMBOL>.json`, SHA-256, retention (90 days). |

Reuse the parsers that already exist (`frontend/src/lib/funda.ts` `parseScreenerViewFromHtml`, `deriveScreener`, `fetchRealFundamentals`) instead of duplicating: move the *pure* parsers into the lib and keep `funda.ts` re-exporting them. Do **not** move reconciliation into `frontend/api/funda.ts` -- that relay is a generated inline bundle (`regen-api-funda.mjs`, cannot import relative modules); it should call the reconciliation logic at build time or serve pre-reconciled artifacts.

### 6.2 New scripts

| Script | Purpose | CI |
|---|---|---|
| `scripts/ci/fetch-snapshot.ts` | fetch all sources for a symbol set; write immutable raw snapshots + hashes | nightly, top 1,000 |
| `scripts/ci/reconcile-fundamentals.ts` | build `analysis.json` v2 with `provenance` + `quality`; write `data-quality.json` | nightly, after `fundamentals.ts` |
| `scripts/ci/verify-against-nse.ts` | bhavcopy vs stored closes/live quotes; split continuity | nightly + weekly full universe |
| `scripts/ci/diff-snapshot.ts` | day-over-day diffs with jump thresholds | nightly |
| `scripts/ci/check-synthetic.ts` | fail on any synthetic/seed fingerprint in published artifacts | every publish |
| `scripts/ci/check-provenance.ts` | fail on missing provenance/as-of or confidence below floor | every publish |
| `scripts/ci/check-freshness.ts` | fail on stale artifacts (> T7) | every publish |
| `scripts/ci/audit-sample.ts` | seeded stratified sample; emit audit sheet (Markdown + JSON) for humans | weekly |
| `scripts/ci/drift-report.ts` | PSI/KS per provider/sector; write `reports/data-accuracy/drift-<date>.json` | weekly |
| `scripts/ci/quarantine.ts` | apply/clear quarantine entries with reason, owner, expiry | on conflict |

Extend rather than duplicate: `validate-artifacts.ts` gains `validateProvenance()`; `validate-fundamentals.ts` delegates bounds to `contracts.ts`; `coverage-fill.ts` must stop writing straight to `fills.json` (it should emit observations, and reconciliation decides).

### 6.3 CI jobs

| Workflow | Change |
|---|---|
| `.github/workflows/automation.yml` | before "Validate artifacts before publish": `reconcile-fundamentals.ts` -> `check-provenance.ts` -> `check-synthetic.ts`. Remove `fundamentals` from the service boot loop (line ~203). |
| `.github/workflows/data-validate.yml` | after checkout of `automation-data`: run `check-provenance`, `verify-against-nse`, `diff-snapshot`; upload `reports/data-accuracy/*`. |
| `.github/workflows/coverage.yml` | `coverage-fill.ts` emits observations only; add `check-synthetic`; filter non-company instruments (ETF/fund/REIT) out of the *fundamentals* gap-fill path. |
| **new** `.github/workflows/data-accuracy.yml` | weekly Sun 03:00 IST: `verify-against-nse --all`, `drift-report`, `audit-sample --n=20`, open an issue with the audit sheet when a defect or unresolved conflict is found. |

Gates fail closed: a missing provenance block or a synthetic marker must block publish, not warn (today a *missing* `coverage.json` / `fills.json` is only a warning in `validate-artifacts.ts`).

### 6.4 Storage

Artifacts stay file-based (the frontend is static on Vercel):

```
data/
  raw/<YYYY-MM-DD>/<SYMBOL>.json        # immutable provider payloads + sha256 (gitignored, 90d retention)
  golden/<SYMBOL>.json                  # hand-verified values
  contracts.json                        # exported copy of contracts.ts for tooling
frontend/public/
  analysis.json                         # v2: metrics + provenance + quality
  data-quality.json                     # quarantine + per-symbol quality summary (small)
  fills.json                            # DEPRECATED: observations only, no user-facing numbers
reports/data-accuracy/<date>.json|.md
```

If a queryable store is wanted later, add one table (`field_observations`) keyed by `(isin, field, asof, source)` -- not a replacement for snapshots.

### 6.5 UI disclosure

| Where | Change |
|---|---|
| `frontend/src/components/DataProvenance.tsx` (new) | per-field "i" popover: source, as-of, basis, confidence, dissent values |
| `frontend/src/components/ConfidenceDot.tsx` (new) | green >=0.9 / amber 0.6-0.9 / red <0.6 / grey unverified |
| `frontend/src/pages/Stock.tsx:1085` | replace "real Yahoo data" with "Screener + Yahoo - as of {date} - N sources" and the confidence dot |
| Fundamentals panel | footer: "Fundamentals: Screener.in (consolidated TTM) - prices: NSE close 04 Dec 2026" |
| `frontend/src/components/Ticker.tsx` / `StatusBanner.tsx` | stale/delayed marker with age (issues.md B1) |
| Screener page | optional "verified only" filter and a confidence column |
| Quarantined symbol | banner "Data under review -- sources disagree on {field}. No rating shown." with raw values still available and labelled |

### 6.6 Phasing

| Phase | Duration | Deliverable | Exit criterion |
|---|---|---|---|
| 0 -- stop the bleeding | 1 wk | remove `services/fundamentals` from boot/compose; delete `TARGET_INDEX` fallback; `check-synthetic.ts`; correct the "real Yahoo data" label; quarantine the 6 known-bad `fills.json` symbols | T1 green, zero synthetic markers in published JSON |
| 1 -- provenance | 2 wk | `contracts.ts`, `reconcile.ts`, `provenance.ts`, `fetch-snapshot.ts`, `reconcile-fundamentals.ts` for **top 200 only** | T2 green on top 200; `analysis.json` v2 |
| 2 -- verification | 2 wk | `verify-against-nse.ts`, `diff-snapshot.ts`, `anomaly.ts`, `check-freshness.ts` | T3 reported; price verification in both workflows |
| 3 -- scale + UI | 2 wk | reconcile all 1,000+; `data-quality.json`; UI components; quarantine flow | T8 on top 1,000; quarantined symbols visibly disclosed |
| 4 -- audit loop | ongoing | `audit-sample.ts` + weekly human audit + `drift-report.ts` | first complete 3,000-check cycle (6 weeks) |

---

## 7. Verification report format + sample audit

### 7.1 Report format

Machine-readable `reports/data-accuracy/<date>.json`:

```jsonc
{
  "generatedAt": "2026-12-06T09:40:00+05:30",
  "commit": "48777e4",
  "artifacts": { "analysis.json": { "sha256": "...", "bytes": 9876543, "generatedAt": "..." } },
  "summary": {
    "symbols": 1003, "fieldsChecked": 24072, "resolved": 23110, "conflicts": 812,
    "quarantined": 37, "synthetic": 0,
    "priceVsNse": { "checked": 987, "withinTolerance": 987, "maxRelDiff": 0.0004 }
  },
  "byField": { "pe": { "checked": 980, "conflicts": 41, "medianConfidence": 0.91 } },
  "failures": [
    { "symbol": "TCS", "field": "roe", "sources": { "screener": 51.8, "yahoo": 45.57, "tradingview": 45.79 },
      "tolerance": "max(2%, 0.5pp)", "status": "conflict", "action": "human_review", "since": "2026-12-06" }
  ],
  "auditSample": { "seed": "2026-W49", "symbols": ["..."] }
}
```

Human-readable summary `reports/data-accuracy/<date>.md`: pass/fail per target T1-T8, count of new conflicts, count cleared, list of quarantines with age, and the audit sheet.

### 7.2 Sample audit -- 3 symbols, fetched live

**What was actually fetched (2026-12-06, market closed -- Sunday):** NSE bhavcopy `sec_bhavdata_full_04122026.csv` (last trading day Fri 04-Dec-2026); Screener.in consolidated company pages (`/company/<SYM>/consolidated/`); Yahoo `quoteSummary` (crumb-authenticated) and `chart?events=div,split`; TradingView `scanner.tradingview.com/india/scan`. Values are as displayed/returned at fetch time; Screener's "Stock P/E" basis is not machine-readable (that is the point of the exercise).

**Prices -- all three agree exactly with the official close**

| Symbol | NSE close (T1) | Screener | Yahoo | TradingView | Max diff | Verdict |
|---|---|---|---|---|---|---|
| RELIANCE | 1341.60 | 1342 | 1341.60 | 1341.60 | 0.03% (rounding) | PASS |
| TCS | 2546.00 | 2546 | 2546.00 | 2546.00 | 0.00% | PASS |
| HDFCBANK | 862.10 | 862 | 862.10 | 862.10 | 0.00% | PASS |

**Ratios -- two of three symbols conflict**

| Field | Symbol | Screener | Yahoo | TradingView | delta vs quorum | Status |
|---|---|---|---|---|---|---|
| P/E | RELIANCE | 22.1 | 22.109 | 22.111 | 0.05% | PASS (conf 0.98) |
| P/E | TCS | **16.9** | 17.847 | 17.849 | **-5.3%** | CONFLICT -> resolved by I13 (below) |
| P/E | HDFCBANK | 16.6 | **18.844** | 16.617 | **+13.4%** (Yahoo) | CONFLICT -> resolved by I13 |
| ROE % | RELIANCE | 8.91 | 8.759 | 9.015 | 0.26pp / 2.8% | PASS (abs band) |
| ROE % | TCS | **51.8** | 45.573 | 45.792 | **+6.2pp / +13.7%** | **CONFLICT -- human** |
| ROE % | HDFCBANK | 13.6 | **11.005** | 13.908 | **-20.9%** (Yahoo) | conflict; Yahoo also stale on EPS -> conf 0.80 |
| Book value | RELIANCE | 698 | 697.916 | -- (implied 697.8 from P/B 1.9225) | 0.03% | PASS |
| Book value | TCS | 329 | 328.864 | -- (implied 328.9) | 0.04% | PASS |
| Book value | HDFCBANK | 391 | 394.839 | -- (implied 394.7) | 0.98% | PASS |
| Market cap (Rs cr) | RELIANCE | 18,15,525 | 18,15,516 | 18,14,713 | 0.044% | PASS |
| Market cap (Rs cr) | TCS | 9,21,165 | 9,21,165 | 9,21,165 | 0.00% | PASS |
| Market cap (Rs cr) | HDFCBANK | 13,30,653 | 13,30,643 | 13,31,337 | 0.052% | PASS |
| Promoter % | RELIANCE | 50.44 | 51.863 (insiders proxy) | -- | +1.42pp | NOT COMPARABLE (Yahoo != promoter) |
| Promoter % | TCS | 71.77 | 71.795 (insiders proxy) | -- | 0.03pp | PASS (for TCS the proxy coincides) |
| Promoter % | HDFCBANK | 0.00 | 0.31 (insiders proxy) | -- | -- | PASS (treat 0.31 as "no promoter") |
| FII / DII % | all three | 16.67/21.62, 9.01/13.57, 39.39/43.44 (Sep-2026) | -- | -- | single source | conf 0.85; add NSE SHP XBRL as second source |

**The identity check that resolves the P/E conflicts (I1 + I13):**

| Symbol | Screener quarterly EPS, last 4 | TTM EPS | `price / TTM` | Screener "Stock P/E" | Conclusion |
|---|---|---|---|---|---|
| RELIANCE | 13.78 + 12.54 + 15.48 + 18.88 | 60.68 | **22.11** | 22.1 | consistent |
| TCS | 29.45 + 37.92 + 36.90 + 38.37 | 142.64 | **17.85** | 16.9 | top-strip P/E inconsistent with its own quarterly table -> use 17.85 |
| HDFCBANK | 12.87 + 13.22 + 12.50 + 13.43 | 52.02 | **16.57** | 16.6 | consistent -> Yahoo's 18.84 (EPS 45.75) is the outlier |

So for both conflicts, the correct engineering outcome is: **display 17.85 / 16.6, record `dissent`, lower confidence, no human needed.** The remaining human item is **ROE for TCS** (Screener 51.8 vs 45.6-45.8): the identity requires average equity, which is not comparable across providers without the balance-sheet figures, so it goes to the queue with `blocksAdvice: true` for any verdict that consumes ROE.

**Corporate actions detected in the same fetch**

| Symbol | Event | Date | Audit consequence |
|---|---|---|---|
| HDFCBANK | 2:1 split | 2025-08-26 | any price series spanning this date must be re-based; verify I11 and tag `adjusted: true` |
| TCS | 4 cash dividends in trailing 12m (Rs 57, 31, 12, 12) | 2026-01-16 -> 2026-10-14 | dividend-yield recompute path must be exercised; Screener shows 2.51% (~ Rs 64) while Yahoo's four events sum to Rs 112 -- ordinary vs special dividend basis must be pinned before the field is published |
| RELIANCE | 2 cash dividends (Rs 5.5, 6) | 2025-08-14, 2026-06-05 | same |

**Headline audit result: 18 field checks across 3 symbols (3 prices, 12 valuation/ratio, 3 holdings).** 2 conflicts resolved by the EPS identity (no human), 1 unresolved -> human review (TCS ROE), 1 semantically non-comparable pair correctly excluded (RELIANCE promoter vs Yahoo insiders), 0 synthetic, 0 price errors. One extra item surfaced (TCS dividend-yield basis) which the contract for `dividend_yield` must resolve by storing `special` vs `ordinary` components. This is exactly the shape a real audit should have -- not 100% agreement, but 100% *accounted for*.

### 7.3 Re-running the sample

```bash
# one-off, top-N symbols, writes raw snapshots + report
node node_modules/tsx/dist/cli.mjs scripts/ci/audit-sample.ts --symbols=RELIANCE,TCS,HDFCBANK --live

# offline replay from today's snapshots (no network)
node node_modules/tsx/dist/cli.mjs scripts/ci/reconcile-fundamentals.ts --date=2026-12-06 --only=RELIANCE,TCS,HDFCBANK
```

If the network is unavailable, the procedure is unchanged: replay `data/raw/<date>/` snapshots, then fill the human columns of the audit sheet from the company's filing PDF. The audit sheet must never be filled from the same provider being audited -- that is circular.

---

## 8. Risks and the uncomfortable recommendation

| Risk | Mitigation |
|---|---|
| **Scraping ToS.** Screener.in and the TradingView scanner are unofficial/robots-restricted sources. A product that promises accuracy cannot also depend on endpoints that may be blocked or changed without notice (`fii-dii.ts` already records NSE's API being bot-blocked in 2026-09; `coverage-fill.ts` records Finology 403). | Budget a licensed data path for the top 1,000: NSE/BSE datafeed (DotEx/TrueData/Global Datafeeds) for prices + corporate actions, and a licensed fundamentals vendor (CMIE Prowess / Capitaline / Tijori / Screener's commercial offering) for statements and shareholding. Keep scraping only as an explicitly-labelled fallback. Consult legal before any redistribution claim. |
| Provider methodology changes silently | drift monitoring + fixtures + canary set |
| Cost/latency of multi-source fetch for 5,000 symbols | reconcile top 1,000 nightly; tail weekly; long tail gets price-only verification and a "single source" badge |
| "100% correct" expectation from the owner | this document's section 5.2 is the contract: 0 synthetic, 100% provenance, 99.9% audited agreement. Present that as the standard; never let a slide say "100% accurate". |
| Human audit becomes a bottleneck | 20 symbols/week is 3.5h; automate every check that can be automated, and let the human only adjudicate definitional conflicts (estimated 2-5/week at steady state) |
| Quarantine erodes perceived coverage | field-level (not symbol-level) quarantine wherever possible; disclose the value with its dissent instead of hiding it |

---

## Appendix A -- `contracts.ts` shape

```ts
export interface FieldContract {
  field: string;
  unit: 'INR' | 'pct' | 'x' | 'shares' | 'date' | 'text';
  type: 'number' | 'string' | 'quarter';
  range?: [number | null, number | null];   // hard bounds, null = unbounded
  tolerance: { rel?: number; abs?: number }; // "same value" test
  sources: SourceId[];                       // ordered by trust
  minGroups: number;                         // independent groups required
  freshDays: number;                         // staleness limit
  critical: boolean;                         // blocksAdvice when unresolved
  basis?: string;                            // e.g. 'consolidated-ttm'
}

export const PE: FieldContract = {
  field: 'pe', unit: 'x', type: 'number', range: [-1e4, 1e4],
  tolerance: { rel: 0.02 }, sources: ['derived', 'screener', 'yahoo', 'tradingview'],
  minGroups: 1, freshDays: 45, critical: true, basis: 'consolidated-ttm',
};
```

## Appendix B -- provenance audit checklist (per symbol, 10 minutes)

1. ISIN matches NSE master; name matches filing; not an ETF/fund/REIT.
2. Price equals NSE bhavcopy close for the trade date (<= Rs 0.05).
3. P/E x TTM EPS ~ price; EPS equals sum of 4 reported quarters.
4. P/B x BVPS ~ price; BVPS from latest consolidated balance sheet.
5. ROE = NP / average equity (recompute from the filing, not from a provider).
6. D/E recomputed from total debt / equity; banks: ROCE null.
7. Shareholding adds to 100 +/- 0.5pp; quarter label matches the filing; promoter definition unchanged.
8. 52w range brackets price; any corporate action in the window is reflected.
9. Sector/industry and peer set still defensible after the latest filing.
10. Any conflict in steps 2-8 has an owner, a reason and an expiry in `data-quality.json`.
