# Buy / Hold / Sell scoring — architecture, features, validation, rollout

**Status:** design proposal · **Audience:** product owner, scoring/CI owners, frontend · **Repo:** TradeAlgo (`D:\opencode_projects\backend`)

**What this document decides:** one transparent 0–100 composite per symbol, per horizon profile, whose every point is attributable to a named input with a source, an as-of date and a confidence. Two profiles (trading, investing). Missing inputs shrink the score towards neutral and are named, never silently replaced by 50. The stance is a *model check*, not a forecast.

**What this document refuses to do:**

1. Present the composite as a probability, an expected return, or advice.
2. Score an input the repo does not actually have. Today that excludes promoter buying/selling, pledging, and stock-level FII/DII flows (§2.2).
3. Re-use the current fair-value band as if it were a valuation. Its median high–low spread is **1.33× the midpoint** (§2.3), so it is not yet a band.

**Companion documents (do not duplicate them):**

| Document | Relationship to this one |
|---|---|
| `docs/product/DATA-ACCURACY.md` | **Upstream dependency.** Defines the T1–T9 source tiers, per-field `provenance`, the `confidence` formula (§3.4), `blocksAdvice` and the `data-quality.json` quarantine sidecar (§3.5). This document *consumes* those; it does not redefine them. |
| `CONTEXT.md` | Vocabulary. **Model check**, **Strength**, **Watch-out** are the user-facing words. "Buy/sell recommendation" and "AI verdict" are explicitly avoided. §8 maps the internal stance enum onto that vocabulary. |
| `issues.md` | Defect register. Item IDs (C1…C16, B1…B5) are cited where this design is a direct consequence of a known defect. |

---

## 1. Executive summary

1. **One score, one owner.** The repo currently ships **twelve** independent, partly contradictory scoring systems (§2.1). `scoring/` becomes the only producer of a composite stance; the existing ones either become pillar inputs or become views over the composite.
2. **Additive by construction.** `S = Σ vᵢ·pᵢ / Σ vᵢ`, so each pillar's contribution to `S − 50` is exactly `vᵢ·(pᵢ − 50) / Σ vᵢ` and the contributions sum to the score. No SHAP, no approximation — the explanation *is* the arithmetic.
3. **Confidence is multiplicative, not cosmetic.** Each pillar enters with weight `wᵢ` and confidence `κᵢ ∈ [0,1]` from provenance. Low confidence shrinks the score toward 50 and, below a floor, suppresses the stance entirely. A name with no ownership feed is not "neutral on ownership"; it is *less known*.
4. **Valuation is currently self-blocking.** Because fair-value dispersion is passed through a dispersion penalty, the valuation pillar contributes ≈0 for a typical name today. That is the intended behaviour: the score declines to act on a band it cannot trust, and says so.
5. **Thresholds are policy, then calibration.** Fixed a-priori weights (no fitting), eight pillars with fixed sub-weights, sign constraints declared before any data is seen. Thresholds ship as `unvalidated` until the walk-forward gates in §6.7 pass; only then may the UI attach a historical hit rate.
6. **Nothing needs a new vendor to start.** Phases 1–2 (§7.6) run on data already in `frontend/public/`. The two hard blockers are ownership data and point-in-time fundamentals (§7.7).

---

## 2. What exists today (audit, not assumption)

### 2.1 The twelve competing scores

Every one of these is live in the shipped build. They disagree because they answer different questions with different inputs and no shared confidence model.

| # | System | File | Inputs | Output | Problem for a single score |
|---|---|---|---|---|---|
| 1 | `technicalRating()` | `frontend/src/lib/ratings.ts:71` | up to 6 oscillators + 6 MA comparisons | label from buy/sell **counts**, `score ∈ [−1,1]` | Counts, not magnitudes; a flat market and a violent one score alike |
| 2 | `analystRating()` | `ratings.ts:194` | `verdict.rating` + target upside | label + `score` | Mostly re-labels #4; adds Street target |
| 3 | `computeTech().verdict` | `frontend/src/ai.ts:79` | 8 pattern signals + trend gate | `BUY/HOLD/SELL` + "conviction" `45 + 8·(up−down)` | "Conviction" is a linear count — explicitly uncalibrated (C15) |
| 4 | `computeVerdict()` | `frontend/src/lib/funda.ts:1422` | Buffett .45 / Lynch .35 / Graham .20 | 0–100 → `Strong Buy…Strong Sell` | Three hand-tuned screens; sector-blind spots remain (C8) |
| 5 | `buildOpinion()` | `funda.ts:1515` | #4 score + margin of safety | `BUY/HOLD/SELL` + "conviction %" | **Disagrees with #4 on 11.7% of names** (§2.3) |
| 6 | `lenses.combineScores()` | `frontend/src/lib/lenses.ts:163` | TradingView `Recommend.All` + #4 | 50/50 → 0–100 | Both required; no confidence; equal blend by fiat |
| 7 | `techBuy()` / `fundaBuy()` | `lenses.ts:168` | #6 halves | boolean | Hard-coded 55 / 58 thresholds, unexplained |
| 8 | `attractive.ts:scoreRow()` | `frontend/api/attractive.ts:116` | TV rating 35, day 20, week 10, RSI 15, relVol 10, P/E 10 | 0–100 + 3 reasons | Momentum + one crude value term; no fundamentals, no risk |
| 9 | `screenData` picks | `frontend/src/lib/screenData.ts:54` | #6 | sorted picks | Same as #6 |
| 10 | `StockInsights.actionOf()` | `frontend/src/components/StockInsights.tsx` (top) | `t·0.45 + a·0.55` | 5 prose labels | A *fourth* blend of #1 and #2 |
| 11 | paper learning weights | `scripts/ci/paper-daily.ts:428` | own round-trip P&L | capital weight, pause | Intraday only; samples of 1–7 trips (§2.4) |
| 12 | `investabilityScore` | `services/fundamentals/src/generate.ts:61` | **seeded RNG** | A+/A/B/C | Synthetic. Must never enter a score (B3) |

**Decision:** `scoring/` owns the composite and the stance. #1, #3, #8 become feature families inside it. #4 becomes the *valuation* pillar's fair-value estimator (not a verdict). #5 is retired as a stance producer; its text moves to the explanation layer. #2, #6, #7, #9, #10 become views over the composite. #11 stays a paper-trading control loop. #12 is deleted from the path (DATA-ACCURACY §3.5 already makes synthetic provenance a hard CI failure).

### 2.2 Input trust ledger

Measured from the shipped artifacts on 2026-12-06. **Verdicts:** REAL = trustworthy for scoring today; PARTIAL = usable with a confidence penalty; MISSING = not in the repo; SYNTHETIC = fabricated; STALE = present but past its useful age.

| Input | Where it actually comes from | Verdict | Evidence (measured) |
|---|---|---|---|
| Price / daily OHLCV | Yahoo chart (`api/chart.ts`, `computeTech`) | **REAL** | Per-symbol daily bars; `analysis.json` sparklines are only 52 symbols × 40 points, so scoring must read `/api/chart`, not sparklines |
| Technicals (RSI, MACD, Supertrend, ADX, MAs) | `frontend/src/indicators.ts` on Yahoo daily bars; `tech-screen.json` for screening | **REAL (per symbol)** / **PARTIAL (bulk)** | `tech-screen.json`: 219 rows, asOf 2026-12-05T07:41Z, source `in.tradingview.com` — covers 19% of 1,138 analysed names |
| Volume, rel. volume | Yahoo bars / TV `average_volume_30d_calc` | **REAL** | Present in both paths |
| Fundamentals (P&L/BS/CF, ROE, ROCE, D/E) | Screener.in HTML via `funda.ts` | **PARTIAL** | `financials` present for **432 / 1,138**; `metrics.roce` for **444 / 1,138** |
| Quality screens | Screener + Yahoo derived | **PARTIAL** | Same coverage; Yahoo growth is quarterly YoY while Screener growth is annual (C8) |
| Fair value / margin of safety | 3 estimators averaged in `computeVerdict` | **PARTIAL — do not use raw** | Band present for 1,138/1,138 but median `(high−low)/mid = 1.33`, p90 = 2.19 → the "band" spans more than its own midpoint (C5) |
| Analyst targets | Yahoo `targetMeanPrice` | **PARTIAL** | `verdict.targetMean` non-null **854 / 1,138**; `metrics.targetMean` **0 / 1,138** (contract inconsistency — two fields, one populated) |
| Management / governance | `scripts/ci/management.ts` (news litigation scan) | **PARTIAL** | Present **400 / 1,138**; score is a penalty table over headline matches |
| Concall tone + SWOT | `frontend/src/lib/concallMine.ts` keyword ranking + optional LLM | **PARTIAL** | 199 names with a latest read of 5,139 universe (3.9%); **132** from a transcript, **67** from an investor PPT; tone: 111 confident / 78 mixed / 10 cautious |
| Concall price reaction | `concalls.json.impacts` (1d/5d excess vs market) | **REAL** | Event study already computed per call, e.g. INFY Oct-2026: `return1d 0.04`, `excess5d −1.69` |
| Per-stock news | Google News RSS (`scripts/ci/news.ts`) | **PARTIAL** | **150** symbols, 1,800 items, 7-day window = 13% of analysed names |
| News sentiment | `frontend/src/lib/sentiment.ts` lexicon | **PARTIAL — noisy** | "bonus", "split", "record", "dividend", "buyback" count as bullish, so a *record date* notice reads bullish; counts are unbounded; no dedupe of syndicated copies |
| Sector news | `scripts/ci/sector-news.ts` | **REAL (as feed)** | 90-day window, 60/sector; sentiment still lexicon-based |
| Sector mapping | `sectors.json` / TV taxonomy | **PARTIAL** | Present, but Screener and TV taxonomies differ; needs a pinned mapping version |
| Promoter holding | Yahoo `heldPercentInsiders` | **BROKEN** | TCS `promoterHolding: 1`, HDFCBANK `0`; median across 1,135 names is **1%**, p90 = **1%**. Real promoter figures are 50–75%. DATA-ACCURACY §2 already says Yahoo insiders is *not* promoter |
| FII holding | Yahoo `heldPercentInstitutions` | **BROKEN** | 1,072 of 1,135 values are `0`; the rest are `1`. Also lumps FII + DII, contradicts the field name |
| DII holding | parsed then discarded in `scripts/ci/coverage-fill.ts:190` | **MISSING** | Parser returns `diiHolding`, writer drops it |
| Promoter buying/selling (bulk/block/insider) | — | **MISSING** | No feed, no table, no field |
| Pledging | — | **MISSING** | Only appears as prose in `learn/modules/business.ts:85` |
| FII/DII flows | `scripts/ci/fii-dii.ts` (NSDL + Moneycontrol) | **REAL but market-level** | 30 sessions, latest 2026-12-04 (FII −₹456 cr, DII +₹743 cr, FPI equity +₹448 cr). **No per-stock attribution** |
| Signal emissions | `scripts/ci/signals.ts` → `signals.json` + `/sig/{SYM}.json` | **REAL** | 1,158 symbols, **67,046** signals, 200 daily bars, 8 strategies, generated 2026-12-06T02:42Z |
| Signal **outcomes** (hit rate, expectancy) | — | **MISSING** | No forward-return labeller exists; `paper/learning.json` measures only the 7 intraday paper methods, with `windowDays: 10` and per-strategy `n` of 0–7 (one method was benched on "3 straight losses over 1 trips") |
| Synthetic fundamentals | `services/fundamentals/src/generate.ts` | **SYNTHETIC** | `rng.range(tpl.promoter…)`, `rng.range(tpl.fii…)`, seeded `investabilityScore` (B3) |
| Synthetic news sentiment/impact | `services/news/src/generator.ts` | **SYNTHETIC** | Template headlines with `impacts: ['HIGH','MEDIUM']` literals |
| TV rank / TV map | `tv-rank.json`, `tv-map.json` | **STALE** | Both 2026-09-13, ~12 weeks old |
| Coverage sidecar | `coverage.json` | **STALE** | 2026-12-02 |

**Rule that follows:** an input may enter the composite only at the confidence its provenance supports. Broken inputs are not "0"; they are absent, and their weight is redistributed while being named in the Watch-outs.

### 2.3 Three concrete contradictions the composite must end

| Observation | Measurement | Consequence |
|---|---|---|
| Model rating vs model stance disagree | 133 / 1,138 names (**11.7%**) are `Buy/Strong Buy` with stance `SELL` (or vice-versa) — e.g. ADANIPORTS, ASIANPAINT, BRITANNIA | The rating and the stance are computed from different formulas. One owner is required. |
| Rating distribution vs stance distribution | 480 names rated Buy-or-better; **554** names with stance `SELL` | Two labels on one screen can tell opposite stories; users cannot reconcile them |
| Fair-value band is not a band | median high–low = 133% of midpoint | A 27% "margin of safety" can sit inside estimator noise. `C5` is not fixed, it is caveated |

---

## 3. Score architecture

### 3.1 Pillars

Eight pillars; each returns `p ∈ [0,100]`, `κ ∈ [0,1]` (confidence, from provenance) and a contribution.

| Pillar | Question it answers | Primary inputs |
|---|---|---|
| `P_TREND` | Is the price structure rising, and with participation? | Daily OHLCV, RSI/MACD/Supertrend/ADX, volume, S/R |
| `P_ENTRY` | Is *this* a sensible price to initiate? | Valuation band + MoS, sector-relative multiples, entry zone, R:R, chase penalty |
| `P_QUALITY` | Is the business good? | ROE, ROCE/ROA, margins, leverage/coverage, cash conversion, 5y stability |
| `P_GROWTH` | Is it getting bigger, durably? | Revenue/EPS CAGR, growth stability, quantified guidance |
| `P_NEWS` | What is being said, now? | Per-stock + sector headlines with decay and event weights |
| `P_MGMT` | Does management sound credible? | Concall tone/SWOT/guidance + governance scan |
| `P_OWN` | Are owners aligned and committed? | Promoter level/Δ, pledge level/Δ, FII Δ, DII Δ |
| `P_SIGNAL` | Do our own strategies actually work on this name? | Signal history → shrunk expectancy, win rate, t-stat |

`P_GROWTH` is intentionally absent from the trading profile (0 weight): a 10-day trade does not care about 3-year revenue CAGR, and giving it weight creates false authority.

### 3.2 Profiles and weights

Weights are **priors, not fitted values**. They are versioned constants; changing one requires the changelog and re-validation in §6.

| Pillar | Trading (2–10 sessions) | Investing (12–36 months) | Rationale |
|---|---:|---:|---|
| `P_TREND` | 35 | 10 | Structure dominates short horizons; for investors it is entry timing only |
| `P_ENTRY` | 15 | 20 | Same question, different mix (see §4.3) |
| `P_QUALITY` | 8 | 25 | A trading score needs a solvency floor, not a moat essay |
| `P_GROWTH` | 0 | 15 | Not measurable over 10 sessions |
| `P_NEWS` | 15 | 5 | Decays in days; 3-day half-life kills it for a 3-year view |
| `P_MGMT` | 5 | 10 | Governance flags matter at any horizon; tone matters mostly around events |
| `P_OWN` | 2 | 10 | Quarterly data; nearly irrelevant intra-week, material over years |
| `P_SIGNAL` | 20 | 5 | Our backtested edge is short-horizon by construction |
| **Total** | **100** | **100** | |

**Why these numbers.** They encode three claims that the backtest must confirm or refute: (a) technicals predict 5-day relative returns better than fundamentals; (b) fundamentals predict 60-day+ relative returns better than technicals; (c) our published strategies carry real but small edge, so `P_SIGNAL` is 20 for trading and 5 for investing. If §6 shows (a) is false, the fix is a documented weight revision with the IC evidence attached — not a silent retune.

**Profile selection.** Persisted user intent (`trading` | `investing` | `unsure`). `unsure` renders **both** cards side by side with the horizon spelled out (the page already has a dual-verdict card, so this is a presentation change, not a new concept). Default for anonymous users: `investing`, because it is the profile whose inputs are most complete today.

### 3.3 Composition math

For pillar `i` with score `pᵢ`, prior weight `wᵢ`, confidence `κᵢ`:

```
vᵢ = wᵢ · κᵢ                          effective weight (0 when the input is absent)
E  = Σvᵢ / Σwᵢ                        evidence strength, 0..1   ("how much of the model is present")
S  = Σ(vᵢ · pᵢ) / Σvᵢ                 raw composite, 0..100      (undefined if Σvᵢ = 0)

λ  = clamp(E / E_full, 0, 1)          E_full = 0.75
S' = 50 + (S − 50) · λ                shrunk composite, 0..100

cᵢ = λ · vᵢ · (pᵢ − 50) / Σvⱼ         contribution in score points, Σcᵢ = S' − 50  (exact)
```

Properties that make this explainable:

- **Additivity is exact.** The displayed contributions sum to `S' − 50` to floating-point precision; a test asserts it (§7.5).
- **Missing ≠ neutral.** If `P_OWN` is absent, its weight is redistributed across the remaining pillars and `E` drops. The score is then a *narrower* claim, and the UI says which part of the model is missing.
- **Shrinkage is monotone and bounded.** `E = 0.75` or better → no shrinkage. `E = 0.375` → half the distance from neutral.
- **No double counting of confidence.** `κ` comes from provenance (`DATA-ACCURACY.md` §3.4): `conf = trust × agreement × freshness × derivation`. `freshness` already uses per-field half-lives (price 0.5d, ratios 45d, holdings 100d), so stale holdings fade automatically instead of needing a second staleness penalty.

`κ` mapping (explicit, so engineers do not invent one):

| Situation | κ |
|---|---:|
| Primary source, fresh, agreement ≥ 2 groups | 1.00 |
| Single primary source, fresh | 0.85 |
| Secondary/aggregator only (T3/T4) | 0.60 |
| Proxy semantics (e.g. Yahoo "institutions" for FII) | 0.35 |
| Present but past its half-life window | × `exp(−age/halfLife)` |
| Known-broken feed (see §2.2) | 0 |
| Missing | 0 |

### 3.4 Stance

Internal enum stays `BUY | HOLD | SELL` (the domain needs a direction). Display labels follow `CONTEXT.md` (§8).

| Internal | Trading profile | Investing profile | Minimum evidence | Display label |
|---|---|---:|---:|---|
| `BUY` (strong) | `S' ≥ 72` | `S' ≥ 70` | `E ≥ 0.65` / `0.70` | **Constructive** |
| `BUY` | `S' ≥ 60` | `S' ≥ 58` | `E ≥ 0.55` / `0.60` | **Constructive** |
| `HOLD` | `42 < S' < 60` | `43 < S' < 58` | `E ≥ 0.45` / `0.50` | **Neutral** |
| `SELL` | `S' ≤ 42` | `S' ≤ 43` | `E ≥ 0.55` / `0.60` | **Cautious** |
| `SELL` (strong) | `S' ≤ 28` | `S' ≤ 30` | `E ≥ 0.65` / `0.70` | **Cautious** |
| — | `E < 0.45` | `E < 0.50` | — | **Not enough data** |

Rules that override the table:

1. **Quarantine gate.** Any critical verdict input with `blocksAdvice: true` (DATA-ACCURACY §3.5) → no stance, regardless of `S'`.
2. **Asymmetry.** A missing *risk* input (pledge, governance, liquidity) does not merely lower `E`; it also caps the upside: cannot be `Constructive` while pledge is unknown for a name with known promoter concentration.
3. **Horizon honesty.** Trade profile states a 2–10 session horizon; investing states 12–36 months. The *validated* horizon will initially be 5 and 60 sessions (§6.2), and the UI must not claim the longer one until the data exists.
4. **Thresholds are not constants of nature.** They are percentile cuts on the score distribution, fixed at 60/42 for trading and 58/43 for investing so that roughly 30% / 40% / 30% of the covered universe lands in each bucket. Re-derivation requires §6.7.

### 3.5 Caps and vetoes (evaluated before the stance is emitted)

| Rule | Trigger | Effect |
|---|---|---|
| `PLEDGE_SEVERE` | pledge ≥ 40% of promoter holding, or promoter pledging rising > 10pp y/y | cap stance at `SELL`; `p_OWN ≤ 25` |
| `PLEDGE_ELEVATED` | pledge ≥ 20% | `p_OWN ≤ 55`; cannot be strong `BUY` |
| `GOVERNANCE` | ≥ 1 criminal-kind case in `management.cases` | cap stance at `HOLD`; add counterargument |
| `NEGATIVE_EQUITY` | `debtToEquity < 0` | `p_QUALITY ≤ 20`; no `BUY` |
| `ILLIQUID` | 20-day ADTV < ₹5 cr | cap stance at `HOLD`; risk band High |
| `EVENT_RISK` | earnings within 3 sessions | cannot be strong `BUY`; risk band ≥ Medium |
| `CONFLICT` | `abs(p_TREND − p_QUALITY) ≥ 35` | stance allowed, but a **Watch-out: the chart and the business disagree** is mandatory |
| `STALE_HOLDINGS` | holdings as-of > 2 quarters old | `κ_OWN ≤ 0.5`; Watch-out names the quarter |
| `DATA_QUALITY` | symbol under review in `data-quality.json` | no stance, ever |

Vetoes are shown, not hidden: "the score would be 71, but the pledge rule caps the stance at Neutral."

### 3.6 Risk band (independent of score)

Risk is a property of the name, not of the thesis. Compute separately so a good score on a wild stock cannot read as safe.

```
atrPct   = ATR14 / price
dd52     = 1 − price / high52
adtvCr   = avgVolume20 · price / 1e7
eventIn  = sessions until next earnings (chart-events.json)

riskPts  = 2·(atrPct ≥ 0.040) + 1·(atrPct ≥ 0.025)
         + 2·(beta ≥ 1.5) + 1·(beta ≥ 1.2)
         + 2·(dd52 ≥ 0.40) + 1·(dd52 ≥ 0.25)
         + 2·(adtvCr < 5) + 1·(adtvCr < 20)
         + 2·(eventIn ≤ 3)
         + 2·(pledge ≥ 0.20)

Low: < 2 · Medium: 2–4 · High: ≥ 5
```

| Stance × risk | What the pair may say |
|---|---|
| Constructive · Low | "Model checks lean positive; the recent trading range is narrow." |
| Constructive · High | "Model checks lean positive, **but** the name swings widely and/or trades thinly — the score says nothing about how much to risk." |
| Cautious · Low | "Model checks lean negative; the calm tape does not make that safer." |
| Neutral · High | "No edge identified, and the name is volatile. That is a double reason to wait." |

Never: "low risk buy". Risk never modifies the score; it modifies what the user is told to look at.

---

## 4. Feature definitions

### 4.1 Normalization toolkit

Every continuous feature goes through the same four steps. Sector-relative by default because Indian sectors have wildly different norms (a 3× D/E is normal for a bank, alarming for an IT services firm).

```
1. WINSORIZE   x' = clip(x, q01, q99)      quantiles from the peer set (n ≥ 15) else the universe
2. ROBUST Z    z  = σ_dir · (x' − medianₛ) / (1.4826·MADₛ + ε)
                  σ_dir = +1 if higher is better, −1 if lower is better
3. SQUASH      u  = tanh(z / 2)            bounded, monotone, no hard cliffs
4. MAP         s  = 50 + 50·u              0..100, 50 = sector median
```

`tanh(z/2)` anchors: `z = 0.5 → 62`, `z = 1 → 73`, `z = 2 → 88`, `z = −1 → 27`. Two sigma is strong but not a 100; nothing in a noisy cross-section deserves 100.

**Small-n fallback.** When `n < 15` peers, use the absolute anchor table for that feature (interpolated piecewise-linear). Example for `ROE` (non-lender):

| ROE % | <0 | 0–5 | 5–8 | 8–12 | 12–15 | 15–20 | 20–25 | 25–35 | >35 |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| `s` | 10 | 22 | 34 | 48 | 60 | 72 | 82 | 90 | 95 |

**Lender branch.** For `sectorKind ∈ {bank, nbfc, insurance}`, `ROCE` and `D/E` are not meaningful: substitute `ROA` and asset-quality (Gross/Net NPA where `financials.bank` exists). Mirrors `buffettScreen`/`grahamScreen`, which already branch (C8).

**Winsorization is per-date and per-sector.** Recomputing it daily keeps the score comparable across time; recomputing it per-sector keeps it comparable across names. Both must be recorded in the artifact so a score can be reproduced.

### 4.2 `P_TREND` — trend, momentum, RSI/MACD/Supertrend, volume, S/R

Timeframe contract: **completed daily bars only.** The live price is displayed separately and never mutates a daily indicator (this is the class of bug behind C10/C11, where 1-minute and 60-minute bars were fed daily thresholds).

Sub-weights — trading profile:

| Feature | Weight | Definition |
|---|---:|---|
| `trend_structure` | 0.28 | State machine on closes: `P>SMA50>SMA200` → 85; `P>SMA50`, `SMA50<SMA200` → 62; `P<SMA50`, `SMA50>SMA200` → 38; `P<SMA50<SMA200` → 15; undefined (insufficient bars) → κ 0 |
| `momentum` | 0.18 | `s = 50 + 50·tanh(r₂₀ / 0.08)`, plus 0.3 weight on `r₅` with the same mapping |
| `rsi_shape` | 0.12 | Piecewise, regime-conditioned (below) |
| `macd_state` | 0.08 | hist>0 & rising 85; hist>0 & falling 62; hist<0 & rising 42; hist<0 & falling 18; ±10 for a cross within 3 bars |
| `supertrend` | 0.06 | UP & flipped ≥3 bars ago 80; UP & <3 bars 65; DOWN & <3 bars 25; DOWN & ≥3 bars 20 |
| `volume_pressure` | 0.12 | `t = tanh(0.7·(volRatio−1)·sign(r₅))`; `s = 50 + 50·t`; damped 50% toward 50 when `volRatio < 0.6` |
| `sr_position` | 0.16 | `pos52 = (P−L52)/(H52−L52)`; `s = 50 + 50·tanh((pos52−0.60)/0.35)`; +10 if a 60-day high broke on `volRatio ≥ 1.5`; `s_sr = 0.6·s_pos + 0.4·s_room` where `s_room = 50 + 50·tanh((dR − dS)/2)` and `dR, dS` are distances to nearest resistance/support in ATR units |

`rsi_shape` (this is the "right time in a trend", not the textbook overbought/oversold flip):

| RSI(14) | 30–40 | 40–50 | 50–60 | 60–68 | 68–75 | >75 |
|---|---:|---:|---:|---:|---:|---:|
| uptrend | 78 | 84 | 88 | 74 | 52 | 35 |
| downtrend | 30 | 25 | 18 | 12 | 10 | 8 |
| sideways | 62 | 58 | 52 | 45 | 34 | 22 |

Rationale: in an uptrend, buying a 50–60 reset beats buying a 75 blow-off. The current `technicalRating` treats RSI 55+ as a buy and 70+ as a sell with no regime, which is why it flips labels on the same chart (C12).

Missing-input behaviour: `P_TREND` requires ≥ 60 daily bars. With 60–199 bars, `SMA200` is absent → `trend_structure` uses the `SMA20/SMA50` variant and `κ_TREND × 0.8`.

### 4.3 `P_ENTRY` — the "right price to buy"

One pillar, two compositions, because "is this a good price" means different things at different horizons.

| Sub-feature | Trading | Investing | Definition |
|---|---:|---:|---|
| `moS` (margin of safety) | 0.10 | 0.45 | Below |
| `valuation_rel` (sector-relative) | 0.00 | 0.25 | Below |
| `entry_zone` (technical location) | 0.70 | 0.15 | Below |
| `risk_reward` | 0.20 | 0.15 | Below |

**`moS` — margin of safety, with a dispersion penalty.**

```
V    = verdict.fairValueMid
disp = (fairValueHigh − fairValueLow) / V
MoS  = (V − P) / V
s_raw = 50 + 50·tanh(MoS / 0.25)          +25% MoS → 88; −25% → 12
g     = clamp(1 − disp / 1.5, 0, 1)       disp = 0 → 1; disp = 1.33 (today's median) → 0.11
s_moS = 50 + (s_raw − 50)·g
κ_moS = 1 if disp ≤ 0.6, 0.5 if disp ≤ 1.0, 0.25 otherwise        and 0 if `modelUnreliable`
```

Today this yields `κ ≈ 0.25` and a contribution near zero for a typical name. **That is the design working.** A band whose endpoints disagree by 133% of its midpoint cannot move a score; it can only produce a Watch-out: *"fair-value estimators disagree by more than the price gap — treated as no evidence."*

The proper fix is upstream: pick **one** estimator per business type (Street consensus when `analysts ≥ 5`, else earnings-power with floored growth, else Graham number), publish that as the band, and keep the alternatives as a dispersion *diagnostic* rather than averaging them into a midpoint. Until then the pillar leans on `valuation_rel`.

**`valuation_rel` — sector-relative multiples.**

```
for each of PE, PB, PS (skip when null or ≤ 0):
   pctᵢ = percentile rank within sector peers        lower multiple = higher rank
s_val = mean over available multiples of (100·(1 − pctᵢ))
PEG substitute (replaces the PE leg when growth > 0):
   s_peg = 50 + 50·tanh((1.2 − PEG) / 0.8)            PEG 1.0 → 63, 2.0 → 24
```

**`entry_zone` — where to buy, in ATR units.**

```
ATR    = ATR14 at the last completed bar
R      = nearest resistance = min(high60, high52)   (whichever is above price)
zoneLo = max(SMA50, P_ref − 1.0·ATR)
zoneHi = min(P_ref, R − 0.5·ATR)
inZone = price ∈ [zoneLo·0.99, zoneHi·1.01]
chase  = (P − SMA20)/ATR > 2   OR   RSI > 75   OR   %B > 100

s_zone = 85  if inZone and not chase
         62  if price ≥ zoneLo and price ≤ zoneLo + 0.5·ATR and trend_structure ≥ 62
         35  if chase
         45  if price > R (extended through resistance, no retest)
         50  otherwise
```

**`risk_reward` — is the trade worth the stop?**

```
stop   = min(low10, P − 1.5·ATR)
target = R  (or P + 3·ATR when no resistance exists)
RR     = (target − P) / max(P − stop, 0.01)
s_RR   = 50 + 50·tanh((RR − 1.5) / 1.2)             RR 1.5 → 50; 3.0 → 88
```

`P_ENTRY` fails closed: if price is missing, or `ATR` is null (fewer than 15 bars), the pillar is absent (`κ = 0`), not neutral.

### 4.4 `P_QUALITY`

| Sub-feature | Weight | Definition | Source |
|---|---:|---|---|
| `roe` | 0.22 | 5-year mean of `byYear[].roe`, falling back to TTM `metrics.roe` | Screener (`financials`), else Yahoo |
| `roce` | 0.18 | 5y mean of `byYear[].roce`; **null for banks/NBFC** → replaced by `roa` | Screener |
| `margin` | 0.18 | 5y mean net margin, plus a 0.3 term for operating-margin stability (sd) | Screener |
| `leverage` | 0.20 | `s = f(D/E)` for non-lenders, `f(interestCoverage)` when available; lenders → `f(ROA)` and NPA | Screener |
| `cash_conversion` | 0.12 | `ΣCFO / ΣNP` over 3 years (1.0 → 70, 0.7 → 45); `null` when the CF table is absent | Screener CF |
| `stability` | 0.10 | `R²` of `log(netProfit)` on year index over 5y, mapped `50+50·tanh((R²−0.7)/0.25)` | Screener |

The 5-year mean is deliberate: a single year can be a cyclical peak or a one-off gain, and `issues.md C1` is exactly the story of a one-off swing driving a 95% conviction. Using the mean costs responsiveness and buys robustness.

`D/E` anchors (non-lender): `<0 → 0` (negative net worth), `0–0.2 → 90`, `0.2–0.5 → 80`, `0.5–1 → 65`, `1–1.5 → 50`, `1.5–2 → 38`, `2–3 → 25`, `>3 → 12`.

When `financials` is absent (`metrics` only), the pillar runs on TTM values at `κ = 0.6` and the UI says *"5-year history unavailable — quality read is single-year."*

### 4.5 `P_GROWTH`

| Sub-feature | Weight | Definition |
|---|---:|---|
| `rev_cagr` | 0.35 | `(Sₜ/Sₜ₋₃)^(1/3) − 1` from `byYear`; `s = 50+50·tanh((g−0.10)/0.18)` (10% → 50, 25% → 84, 0% → 25) |
| `eps_cagr` | 0.35 | same, on `byYear[].eps`; skip when any year's EPS ≤ 0 (loss-making → fall back to revenue only) |
| `durability` | 0.15 | `R²` of `log(sales)` over 5y |
| `guidance` | 0.15 | from `concalls.json`: count of `swot.willDo` lines containing a number or a named project; 0 → 40, 1 → 50, 2 → 62, ≥3 → 72; `κ = 0` when the read is PPT-only |

Growth is floored and capped at the *feature* level too: `g` clipped to `[−0.2, 0.4]` before mapping, so a base-effect triple-digit year cannot dominate (the same guard `computeVerdict` already applies to valuation growth).

### 4.6 `P_NEWS` — company and sector sentiment, with impact

Four fixes to `sentiment.ts` are mandatory before this pillar can carry weight:

1. **Neutral corporate actions.** `BULL_WORDS` contains `bonus`, `split`, `record`, `dividend`, `buyback`. A "record date" or "bonus issue" headline is an administrative event, not bullishness. Add an event classifier that forces tone to 0 for `corporate_action`.
2. **Dedupe.** Google News repeats the same story across publishers. Dedupe on `normalise(title)` (the code exists in `news.ts:98`) and down-weight repeats to 0.6.
3. **Bounded aggregate.** `headlineScore` is an unbounded integer; a long headline with three bull words scores 3. Map per headline with `tanh(score/2)`.
4. **Decay and source.** A 6-day-old order win is not today's news.

```
tone_d  = tanh(headlineScore(title_d) / 2) · event_sign(e_d)      ∈ [−1,1]
w_d     = source_w(e_d) · 0.5^(age_days_d / 3) · novelty_d
N       = Σ w_d·tone_d / max(Σ w_d, 1)                            weighted mean tone
s_news  = 50 + 50·N
κ_news  = 1 if Σw_d ≥ 1.0 · 0.5 if 0 < Σw_d < 1.0 · 0 if no headlines

s_sector = same computation over `sector-news.json` items             weight 0.35
s_news_total = 0.65·s_news + 0.35·s_sector
```

Event table (the `event_sign` also scales magnitude):

| Event class | Detect on title | `event_sign` | `source_w` |
|---|---|---:|---:|
| `corporate_action` | record date, bonus, split, ex-dividend, buyback | 0 | 0.5 |
| `earnings` | results, Q[1-4], net profit, revenue | 1.0 | 1.0 |
| `order_win` | order, contract, bags, wins, MoU | 1.0 | 1.0 |
| `regulatory` | SEBI, RBI, IRDAI, probe, notice, penalty | 1.2 | 1.0 |
| `litigation` | fraud, raid, CBI, ED, court, tribunal | 1.5 | 1.0 |
| `analyst` | upgrade, downgrade, target | 0.6 | 0.8 |
| `management` | CEO, CFO, resign, appoint | 0.8 | 0.9 |
| `other` | — | 0.8 | 0.6 |

Magnitude asymmetry is intentional: bad news is priced faster and more reliably than good news, so the negative multiplier is larger. This is an assumption to be tested (§6.5, `news_asymmetry`).

### 4.7 `P_MGMT` — earnings-call confidence

The repo has a real event study (`concalls.json.impacts`) and a weak tone extractor (`toneOf` counts 7 words in the top 40 sentences). Use the event study to *validate* the tone, never as an input (it is future information relative to the call).

```
tone_s     = 75 if confident · 50 if mixed · 30 if cautious
swot_bal   = (Σ strength-like items − Σ weakness/threat items) / 9      ∈ [−1,1]
guidance   = 0.0..1.0 from §4.5
tone_delta = +1 if latest tone better than prior, −1 if worse, 0 if unknown

m_conf     = 50 + 25·((tone_s − 50)/25) + 12·swot_bal + 8·(guidance − 0.5)·2 + 5·tone_delta
p_MGMT     = 0.55·clamp(m_conf, 0, 100) + 0.45·management.score

κ_MGMT     = 1.0 if latest.kind === 'transcript' and readAt fresh (≤ 120d) and management present
             0.5 if PPT-only or governance-only
             0.0 if neither
```

Guardrails:

- **Tone is a word count, not an inference.** `toneOf` returns `mixed` when both buckets have ≥2 hits, and does so on 78 of 199 calls. Treat confident/cautious as ±25 points and require `swot_bal` to agree before a large move.
- **Never score an LLM summary without a citation.** DATA-ACCURACY §5 already drew this line (`LLM` tier weight 0). If the brief came from the free-model path (`/api/macro?concallAi=`) with no quote back to the PDF, `κ = 0`.
- **Coverage is 3.9%.** For the other 96% of the universe this pillar is simply absent; the score must not imply a management view exists.

Validation (this is what makes the pillar defensible): bucket the 199 calls by tone, compute the mean `excess5d` from `impacts`, and report whether confident calls actually beat cautious ones. If the spread is inside noise, drop the tone term and keep only governance. The data to do this already exists.

### 4.8 `P_OWN` — promoter, pledge, FII/DII

**Status: the largest data gap in the product.** Nothing here can ship until the feed is rebuilt (Phase 0, §7.7). The formula is specified now so the contract and the tests exist before the data.

Required contract (additive, optional — extends `StockAnalysis.metrics`):

```ts
ownership?: {
  asOf: string;                  // '2026-09-30' — the SHP quarter, always displayed
  source: 'nse-shp' | 'bse-shp' | 'screener-shp';
  promoterPct: number | null;    // promoter + promoter group
  promoterPctPrev: number | null;
  promoterPctYearAgo: number | null;
  pledgePct: number | null;      // % of promoter holding pledged
  pledgePctPrev: number | null;
  fiiPct: number | null;         // FPI, not "institutions"
  fiiPctPrev: number | null;
  diiPct: number | null;
  diiPctPrev: number | null;
  publicPct: number | null;
}
```

```
s_own = 50
      + 3.0·clamp(Δprom_4q, −10, +10)          promoter buying is the strongest signal we can source
      − 1.2·max(0, pledge − 5)                 pledge above 5% is a risk, not a style
      − 0.8·max(0, pledge − 5)·1{pledge rising}
      + 1.5·clamp(Δfii_4q, −10, +10)
      + 0.8·clamp(Δdii_4q, −10, +10)           DII is steadier: lower coefficient than FII
      + 0.15·(promoterPct − 40)                level matters less than direction
s_own = clamp(s_own, 0, 95)
```

`Δ` is in percentage points over 4 quarters. Caps: `pledge ≥ 20` → `s_own ≤ 55`; `pledge ≥ 40` → `s_own ≤ 25` and the stance is capped at `SELL` (§3.5).

Coverage: deltas present → 1.0; levels only → 0.5; absent → 0.

**Absolute rule:** a level without a quarter label is not published. "Promoter 72%" is ambiguous between "72% now" and "72% in Mar 2024", and the second is what the repo would show if the Screener parser were wired up naively today.

FII/DII *flows* (`fii-dii.json`) are market-level, so they cannot score a single stock. Use them as a **regime conditioner** on the trading profile instead:

```
flow5 = Σ(last 5 sessions fiiCash + diiCash)  in ₹ cr
s_regime = 50 + 50·tanh(flow5 / 8000)          ±₹8,000 cr ≈ ±1 sigma
p_TREND_trading' = 0.9·p_TREND + 0.1·s_regime
```

That is a market beta shift, not stock selection, and it must be labelled as such.

### 4.9 `P_SIGNAL` — signal-history expectancy

`signals.json` holds 67,046 emissions with no outcome labels. The evaluator does not exist; it is a Phase-2 deliverable.

Labelling, per signal `(symbol, strategy, direction, t)`:

```
bench   = NIFTY 50 closes (^NSEI via the Yahoo chart proxy)
r_h     = close_{t+h}/close_t − 1
x_h     = r_h − bench_h                                  excess return, h ∈ {5, 20, 60}
signed  = x_h · (+1 for BUY, −1 for SELL)                "did the call pay"
```

Aggregate per `(strategy, horizon)` and per `(strategy, symbol, horizon)` when `n ≥ 30`:

```
n, wins, Σret, Σret²
Ē  = Σret/n
σ  = sqrt(max(0, Σret²/n − Ē²))
t  = Ē / (σ/√n)

E  = (n·Ē + k·E₀) / (n + k)          shrinkage, k = 25, E₀ = 0   (prior: no edge)
p̂  = (wins + a) / (n + a + b)        Beta posterior, a = b = 5   (prior: 50%)
s_sig   = 50 + 50·tanh(E / 0.60)     E in % per trade; 0.6% → 88, −0.6% → 12
κ_sig   = clamp(n/60, 0, 1) · (t ≥ 1.5 ? 1 : 0.6)
```

Why shrinkage with `k = 25`: the shipped `paper/learning.json` benches a strategy on "3 straight losses over **1** trip". That is noise being treated as evidence. Shrinkage makes a 3-trade record move the score by ~11% of its raw value, and `κ = clamp(3/60,0,1)·0.6 = 0.03` suppresses it further.

Why `E₀ = 0` and not the universe mean: assuming no edge by default is the conservative prior, and it means a strategy must *earn* its weight rather than inherit the market's drift.

Direction handling for a long-only product: `SELL` signals contribute to `P_SIGNAL` only as *exit/hold-against* evidence. A user who does not hold cannot act on them, and mixing them into a "buy" score is how a bearish strategy ends up recommending a long.

Initial honest state: with `h = 5` and 200 bars, the full history yields ~40 non-overlapping windows per symbol. Universe-level aggregates reach `n > 1,000`, so universe-level expectancy is usable on day one; per-symbol is not, and `κ` must keep it out until `n ≥ 30`.

### 4.10 Sector neutrality

Every cross-sectional feature is computed inside the sector peer set from `sectors.json`, with a pinned taxonomy version. Two consequences worth stating:

- A bank is never compared to an IT firm on D/E or ROCE (the existing screens already special-case lenders, C8).
- Sector-level sentiment enters `P_NEWS` at 0.35, not as a separate pillar, so a sector-wide rally cannot masquerade as stock-specific strength.

Fallback ladder: sector peers (n ≥ 15) → industry peers (n ≥ 8) → universe. The ladder used is recorded per feature in the artifact.

---

## 5. Explainability

### 5.1 Three layers, one source of truth

| Layer | Content | Audience | Where |
|---|---|---|---|
| **L1 — headline** | Stance + score + evidence strength + 3 reasons + up to 2 counterarguments + one "what this is not" line + as-of stamps | Beginner | Card on Stock Insights / Overview |
| **L2 — pillars** | 5 grouped bars (Trend, Price, Business, News & people, Ownership & evidence) with ± points per group; each expands to its features | Intermediate | Expand from the card |
| **L3 — evidence** | Full feature table: raw, winsorized, z, sub-score, contribution, source, as-of, age, confidence, method note, weight, version hash; plus sensitivity and the veto log | Professional | "Full workings" panel |

All three read the same `ScoreArtifact` (§7.4). There is no second computation for the pretty view — that is how the current contradictions happened.

### 5.2 Contribution display

Because the composite is a weighted mean, contribution is not an estimate:

```
cᵢ (points) = λ · vᵢ · (pᵢ − 50) / Σvⱼ        and Σcᵢ = S' − 50 exactly
```

Render as a diverging bar chart centred on 50, sorted by `|cᵢ|`, with the label "X pts". Sum-check displayed on hover: *"sum of contributions = +10.4 → score 60.4"*.

### 5.3 Top reasons and counterarguments

Selection is deterministic, not narrative:

```
reasons  = pillars with κ ≥ 0.6, sorted by |cᵢ| desc, top 3, |cᵢ| ≥ 1.5 pts
counter  = pillars whose cᵢ opposes sign(S'−50), top 2
must_show = every triggered cap/veto + the largest missing input by weight
```

Each reason carries: the pillar, the points, one sentence with the actual number, the source, and the as-of date. No adjectives without a number.

Example (real shape, illustrative values):

> **+7.0 pts · Business quality** — ROE 45.6% and ROCE 35.3% are both above the IT-services median; net margin 18.2%, D/E 0.07. *Screener, FY2026 annual; as of 5 Dec 2026.*
>
> **−1.8 pts · Price** — fair-value estimators disagree by 133% of the midpoint, so the margin of safety is treated as no evidence. *Screener + Yahoo; as of 5 Dec 2026.*
>
> **Missing · Ownership** — promoter, pledge and FII/DII changes are not available from a trustworthy feed. This part of the model is absent, not neutral.

### 5.4 Provenance per input

Every feature row in L3 shows: `source tier` (T1–T9, DATA-ACCURACY §1.1), `as-of`, `age`, `confidence κ`, and a status (`resolved` / `single-source` / `conflict` / `proxy` / `missing`). Freshness is rendered in **plain language**, not a traffic light alone: *"shareholding as of Sep 2026"*, *"prices as of 5 Dec close"*. The existing `B1` complaint — a "feed mode" pill that speaks engineer — is the cautionary tale.

### 5.5 Sensitivity — "what would change this"

For each feature, the delta needed to cross the nearest stance boundary:

```
ΔS_needed = boundary − S'
Δpᵢ       = ΔS_needed · Σvⱼ / vᵢ
Δraw      ≈ Δpᵢ / (ds/dx at the current point)      from the normalization table
```

Render as: *"Needs +4.2pp ROE, or roughly +0.9σ, to move from Neutral to Constructive."* Where the inverse is non-linear, say *"needs about +0.9 sigma"* rather than inventing a precise raw number.

Also list **event-driven** changes: *"next shareholding filing (Jan 2027) adds promoter Δ and pledge — that is the input most likely to move this score."*

### 5.6 Conflict and absence states

| State | Trigger | What the UI says |
|---|---|---|
| `conflict` | `abs(p_TREND − p_QUALITY) ≥ 35` | "The chart and the business disagree. Both reads are shown; the score is an average, not a resolution." |
| `insufficient` | `E < floor` | "Not enough verified inputs to form a view (4 of 8 groups present)." + what is missing |
| `quarantined` | `blocksAdvice` | "Under data review — values shown, no stance." (DATA-ACCURACY §3.5) |
| `stale` | any pillar `age > halfLife` | "Based on shareholding from Jun 2026 (2 quarters old)." |

---

## 6. Backtesting and evaluation

The score is a heuristic until this section is executed. Until then it ships with `status: "unvalidated"` in the artifact and the UI says so.

### 6.1 Panel construction

```
unit        : (symbol, date) on daily bars, last completed session
label       : x_h = r_h − bench_h,   h ∈ {5, 20, 60, 120}
bench       : NIFTY 50 (^NSEI) for h ≤ 20; sector index when available for longer h
features    : computed from data with as-of ≤ t  (see 6.4 for the look-ahead trap)
universe    : every symbol with ≥ 250 bars and a resolvable sector
min obs     : 500 (symbol, date) rows per reported bucket, else report "not measurable"
```

### 6.2 Metrics (pre-registered, one primary per profile)

| Metric | Formula | Primary? | Gate |
|---|---|---|---|
| Rank IC | `mean_t Spearman(S_t, x_{t→t+h})` | **trading h=5, investing h=60** | ≥ 0.03, t ≥ 2 (Newey-West lag h) |
| IC decay | IC at h = 1, 5, 20, 60, 120 | supporting | must be positive and decaying |
| Hit rate | `P(x_h > 0 given stance=BUY)` with Wilson CI | supporting | ≥ 0.53 at n ≥ 300 |
| Decile spread | `mean x_h(top decile) − mean x_h(bottom)` | supporting | ≥ +0.8% (5d) / +2.0% (60d) after 25 bps |
| Monotonicity | `Spearman(decile index, mean x_h)` | supporting | ≥ 0.8 |
| Calibration | per 10-point score bucket: `abs(hit rate − modelled)` | supporting | ≤ 0.05 (max deviation) |
| Stability | IC in rolling 12-month windows | supporting | positive in ≥ 60% of windows |
| Turnover | stance changes per symbol-year | cost input | < 12/yr (trading), < 4/yr (investing) |

Cost model: 25 bps round trip (brokerage + STT + slippage). The repo's paper trader uses 5 bps per side, which is optimistic for anything beyond large caps.

### 6.3 Walk-forward

```
train: 24 months (expanding)   →   purge 20 sessions   →   test: 3 months   →   roll
```

Only two things are estimated: the **thresholds** (percentile cuts) and the **calibration table**. Weights are frozen priors and are never fitted (§6.4). Report out-of-sample only; in-sample numbers go in an appendix labelled as such.

### 6.4 Look-ahead and point-in-time — the honest blocker

| Trap | Status in this repo | Mitigation |
|---|---|---|
| Fundamentals as-of | **None.** Screener is latest-only; `analysis.json` is overwritten nightly | **Start an append-only archive of `analysis.json` today** (`data/analysis/YYYY-MM-DD.json`, a few MB/day). Fundamental pillars cannot be backtested before ~4 months of archive exists. Until then, backtest technical + news + signal pillars only and say so. |
| News headlines | `news.json` keeps 7 days and is overwritten | Archive daily; the 7-day window is enough to *replay*, not to backtest |
| Concalls | `concalls.json` has `impacts` (event study) but `latest`/`prior` only | Event study is already point-in-time; usable |
| Corporate actions | No adjustment flag on stored candles (DATA-ACCURACY §1.2) | Use Yahoo `adjclose`; refuse to mix adjusted and unadjusted series |
| Survivorship | Universe = today's 1,138 covered names; delisted names absent | Cross-sectional IC is robust to *level* bias but not to delisting returns. **No absolute-return claims until a per-date universe exists.** |
| Restatements | Provider values are silently restated | Archive + immutable raw snapshots (DATA-ACCURACY §4) |

This is the section where most implementations quietly lie. The gate is explicit: **a fundamental pillar may not be reported as validated while its inputs are latest-vintage.**

### 6.5 Assumptions to test alongside the score

| Assumption | Test | If it fails |
|---|---|---|
| Technicals beat fundamentals at 5d | IC(technicals only) vs IC(fundamentals only), h=5 | Revise weights, publish the IC table |
| Valuation beats technicals at 60d | same, h=60 | Revise weights |
| Bad news has larger magnitude than good | compare `abs(x_5)` after negative vs positive `N` deciles | Set symmetry = 1.0 |
| Concall tone predicts 5d excess | tone buckets vs `impacts.excess5d` | Drop the tone term, keep governance |
| Shrunk signal expectancy predicts | `E` at t vs `x` at t+h for the next signal | Set `w_SIGNAL = 0` |
| Sector-relative beats absolute | IC with sector-normalized vs raw features | Switch normalization |

### 6.6 Overfitting guardrails

1. **No weight fitting.** Weights are priors; only thresholds and calibration are estimated. This alone removes most of the overfitting surface.
2. **Sign constraints a priori.** Every feature's direction is stated before the data is seen (§4). A sign flip in backtest means the feature is dropped, not reversed.
3. **One free parameter per pillar.** Where a scale is unavoidable, pre-register it (e.g. `0.60` in `s_sig`) and report sensitivity to ±50%.
4. **Trial accounting.** Count every configuration tried (profile × horizon × threshold set × cost model). Feed it into the deflated Sharpe ratio:
   `DSR = Φ( ((SR − SR₀)·√(n−1)) / √(1 − γ₃·SR + ((γ₄−1)/4)·SR²) )`, `SR₀ = sqrt(2·ln(N_trials)/n)`.
   If `DSR < 0.95`, the result is not a result.
5. **Permutation null.** Shuffle the score within each date 200×; the observed IC must exceed the 95th percentile of the null.
6. **Freeze periods.** A shipped weight/threshold set is frozen for 6 months. No daily re-optimisation, no "the score felt wrong yesterday".
7. **Report the losers.** Any feature that was tried and dropped stays in the changelog with its IC. Otherwise the next engineer re-adds it.
8. **Separate the two profiles' trials.** Trading and investing are two hypotheses; testing both doubles the trial count.

### 6.7 Acceptance gates

| Gate | Requirement |
|---|---|
| G1 | Primary IC ≥ 0.03 with t ≥ 2 OOS, for the profile's primary horizon |
| G2 | Decile monotonicity Spearman ≥ 0.8 |
| G3 | BUY−SELL spread ≥ +0.8% (5d) / +2.0% (60d) after costs |
| G4 | Calibration max deviation ≤ 0.05 |
| G5 | IC positive in ≥ 60% of rolling 12-month windows |
| G6 | Deflated Sharpe ≥ 0.95 |

Pass all six → the artifact may carry `status: "validated"` plus the hit-rate table. Pass fewer → `status: "unvalidated"`, and the UI never shows a number that implies predictive accuracy. A score can be a useful *organising* device without passing these gates; it cannot be sold as edge without them.

---

## 7. Implementation plan for this repo

### 7.1 Module boundaries

Follow the existing convention: pure functions under `frontend/src/lib/`, executables under `scripts/ci/`, tests as `*.test.ts` next to the code (the runner `scripts/test/run.mjs` picks them up from `frontend/src`, `scripts/ci`, `services`).

```
frontend/src/lib/scoring/
  types.ts            ScoreInput, PillarScore, FeatureScore, Provenance, ScoreArtifact
  normalize.ts        winsorize(), robustZ(), tanhMap(), sectorRank(), anchors()
  features/
    technical.ts      trendStructure, rsiShape, macdState, supertrendState, volumePressure, srPosition
    entry.ts          fairValueMoS, valuationRelative, entryZone, riskReward
    quality.ts        roe5y, roce5y, margin5y, leverage, cashConversion, stability
    growth.ts         cagr(), durability(), guidanceCount()
    news.ts           eventClass(), toneOf(), decay(), aggregate()
    management.ts     concallConfidence(), governanceBlend()
    ownership.ts      delta(), sOwn()
    signals.ts        windowStats(), shrink(), sSignal()
  profiles.ts         WEIGHTS, THRESHOLDS, CAPS, VERSION
  compose.ts          composeScore(), applyCaps(), stanceOf()
  explain.ts          contributions(), topReasons(), counterarguments(), sensitivity()
  index.ts            public API only
```

`scoring/*` imports nothing from React and does no I/O. Input is a plain `ScoreInput`; output is a plain `ScoreArtifact`. That is what makes it testable and reusable from a CI script and from the page.

### 7.2 Public API

```ts
// frontend/src/lib/scoring/index.ts
export function scoreStock(input: ScoreInput, profile: Profile): ScoreArtifact;
export function contributions(a: ScoreArtifact): Contribution[];   // Σ = a.composite − 50
export function explain(a: ScoreArtifact): Explanation;            // reasons, counters, missing
```

```ts
interface ScoreInput {
  symbol: string;
  profile: Profile;
  asOf: string;                       // last completed session
  price: number;
  tech: TechComputation | null;       // ai.ts, daily bars
  analysis: StockAnalysis | null;     // funda.ts output + financials
  ownership: Ownership | null;        // §4.8 contract; null today
  news: NewsArticle[];
  sectorNews: NewsArticle[];
  concall: ConcallEntry | null;
  signals: Signal[];                  // per-symbol history
  signalStats: SignalStats | null;     // from the Phase-2 labeller
  flows: FlowDay[];                   // fii-dii.json (market-level)
  sectorPeers: StockAnalysis[];       // for cross-sectional normalization
  provenance: FieldProvenance;        // DATA-ACCURACY §3.4
}
```

### 7.3 Composition pseudocode

```ts
const parts = PILLARS.map((p) => {
  const f = p.build(input);                    // { score, confidence, features }
  const v = WEIGHTS[profile][p.id] * f.confidence;
  return { id: p.id, score: f.score, conf: f.confidence, v, features: f.features };
});

const sumW = sum(PILLARS.map((p) => WEIGHTS[profile][p.id]));
const sumV = sum(parts.map((p) => p.v));
if (sumV === 0) return insufficient();

const E = sumV / sumW;
const raw = sum(parts.map((p) => p.v * p.score)) / sumV;
const lambda = clamp(E / 0.75, 0, 1);
const composite = 50 + (raw - 50) * lambda;

const contrib = parts.map((p) => ({
  id: p.id,
  points: lambda * p.v * (p.score - 50) / sumV,
}));

const capped = applyCaps(composite, E, input, parts);   // §3.5
return { composite, evidence: E, stance: stanceOf(capped, profile, E), pillars: parts, contributions: contrib };
```

### 7.4 Artifact and storage

Do **not** grow `analysis.json` (9.5 MB, and F1 is already complaining about 21 MB of committed JSON). Publish per-symbol files, matching the `/sig/{SYM}.json` pattern that already exists:

```
frontend/public/score/{SYMBOL}.json      one per symbol, ~4–8 KB
frontend/public/score/index.json         symbol → {composite, stance, evidence, profile} for screener sorting
frontend/public/score/meta.json          version, weights, thresholds, generatedAt, coverage
```

Per-symbol payload:

```jsonc
{
  "version": "score/1.0.0",
  "symbol": "TCS", "profile": "investing",
  "asOf": "2026-12-05", "generatedAt": "2026-12-06T03:10:00+05:30",
  "price": 2546.0,
  "composite": 60.4, "evidence": 0.71,
  "stance": "HOLD", "stanceLabel": "Neutral",
  "status": "unvalidated",
  "risk": { "band": "Medium", "atrPct": 0.021, "beta": 0.07, "dd52": 0.24, "adtvCr": 108.4, "eventIn": 21 },
  "pillars": [{ "id": "P_QUALITY", "score": 78, "weight": 25, "conf": 0.85, "points": 7.0 }],
  "features": [{ "id": "roe", "raw": 45.6, "z": 1.4, "sub": 88, "points": 2.1, "source": "screener", "asOf": "2026-03-31", "ageDays": 249, "conf": 0.85, "status": "resolved" }],
  "reasons": [], "counters": [], "caps": [], "missing": ["ownership", "signalStats"],
  "caveats": ["fair-value estimators disagree by 133% of midpoint"]
}
```

`index.json` keeps the screener fast; the page loads one file. Cache-bust with `meta.json.generatedAt`.

### 7.5 Tests (executable `*.test.ts`, repo convention)

| Test | Assertion |
|---|---|
| `compose.test.ts` — additivity | `Σ points === composite − 50` within `1e-9`, 200 random fixtures |
| — determinism | same input twice → byte-identical artifact |
| — monotonicity | raising any feature with `σ_dir=+1` never lowers its pillar |
| — coverage | dropping `ownership` redistributes weight, `E` falls, stance is not silently unchanged |
| — shrinkage | `E = 0.375` → `S' = 50 + (S−50)/2` exactly |
| — veto | pledge 45% → stance `SELL` and `points_OWN ≤ 0`, regardless of other pillars |
| — quarantine | `blocksAdvice` input → `stance === null`, no exception thrown |
| `normalize.test.ts` — bounds | all `s ∈ [0,100]` for ±∞, NaN, null inputs |
| — winsorization | known 1,000-point fixture clips at q01/q99, sector-scoped |
| — fallback | `n < 15` peers uses anchors, not a broken percentile |
| `features/entry.test.ts` | `disp = 1.33` → `κ_moS ≤ 0.25`; `disp = 0.2` → near-full weight |
| — chase | price 3×ATR above SMA20 → `s_zone = 35` |
| `features/signals.test.ts` | `n = 3` → shrunk `E` moves ≤ 15% of raw; `κ < 0.3` |
| `explain.test.ts` | reasons sorted by `abs(points)`; ≤ 3; every reason has a source and an as-of |
| — sensitivity | reported delta actually crosses the boundary when applied |
| `backtest.test.ts` — look-ahead | feature at `t` is unchanged when bars `> t` are deleted |
| `score.golden.test.ts` | 12 canary symbols (large cap, bank, loss-maker, post-split, low-liquidity, ETF-like) reproduce committed artifacts |

### 7.6 Phasing

| Phase | Scope | Ships | Depends on |
|---|---|---|---|
| **0** | Fix the ownership feed and the target contract | `ownership` block with quarter labels; `metrics.targetMean` populated or removed | §7.7 |
| **1** | Pure scoring core + technical/news/entry pillars + explanation + tests | `scoreStock()` behind a flag; artifact generated for the 219 tech-screen names | nothing new |
| **2** | Signal labeller (`signal-lab.ts`) + `P_SIGNAL`; concall confidence; risk band | Full trading-profile score | 200 daily bars per symbol (exists) |
| **3** | Fundamental pillars with point-in-time archive; valuation estimator fix | Full investing-profile score | 4+ months of `analysis.json` archive |
| **4** | Walk-forward harness + gates; publish IC/calibration | `status: "validated"` where earned | Phase 1–3 artifacts |
| **5** | Retire the twelve competing scores into views | one stance on every screen | Phase 1–4 |

Phase 1 is deliberately independent of every broken feed: it can ship a defensible technical + entry + news score for 219 names this week, with `E ≈ 0.55` and an explicit "ownership missing" Watch-out.

### 7.7 What must be fixed first (ordered by blocking severity)

| # | Blocker | Why it blocks | Fix |
|---|---|---|---|
| 1 | **Promoter holding is wrong for essentially every name** | `P_OWN` is 10% of the investing score and a stated product requirement | Replace Yahoo `heldPercentInsiders` with NSE/BSE SHP XBRL (DATA-ACCURACY §2). The Screener SHP scraper already exists at `coverage-fill.ts:190` — extend it to promoter + pledge and keep 8 quarters |
| 2 | **Pledge and promoter transactions do not exist** | two of the four "ownership" questions cannot be answered | Pledge from SHP XBRL; insider/bulk/block from NSE announcements. Until then, `P_OWN` runs on FII/DII deltas only and says so |
| 3 | **DII is parsed and thrown away**; FII lumps FII+DII | wrong label, no delta | one-line writer fix + a `fiiPct`/`diiPct` split with `asOf` |
| 4 | **No point-in-time fundamentals** | fundamental pillars cannot be validated honestly | nightly append-only archive of `analysis.json` (start now, costs nothing) |
| 5 | **Fair-value band mixes three estimators** (median spread 133%) | `P_ENTRY` is inert and the existing MoS numbers mislead | choose one estimator per business type; publish the others as a dispersion diagnostic |
| 6 | **No signal outcome labeller** | `P_SIGNAL` is 20% of the trading score and has no data | `signal-lab.ts` over the 200-bar history already fetched by `signals.ts` |
| 7 | **News lexicon mislabels corporate actions**; no dedupe; no decay | `P_NEWS` is 15% of trading | event classifier + dedupe + decay (§4.6) |
| 8 | **`metrics.targetMean` empty for all 1,138** while `verdict.targetMean` has 854 | contract inconsistency; `analystRating` reads the populated one, everyone else reads the empty one | populate `metrics.targetMean` from the same source or delete the field |
| 9 | **Taxonomy drift** (Screener vs TV sector) | cross-sectional normalization breaks silently | pin a `taxonomyVersion` in the artifact; fail the build on an unmapped symbol |
| 10 | **`services/fundamentals` synthetic generator still boots** | a synthetic `investabilityScore` could be mistaken for a score | remove from automation/compose (DATA-ACCURACY §1.2 already says P0) |

---

## 8. UI/UX

### 8.1 Vocabulary mapping

`CONTEXT.md` forbids "buy/sell recommendation" and "AI verdict". The internal enum stays, the display does not use it.

| Internal | Display | Never display |
|---|---|---|
| `BUY` | **Constructive** — "model checks lean positive" | "Buy", "recommended", "strong buy" |
| `HOLD` | **Neutral** — "no clear edge right now" | "Hold" as advice to a holder |
| `SELL` | **Cautious** — "checks lean negative" | "Sell", "avoid" |
| score | "Model score 60/100" | "confidence 60%", "60% chance" |
| evidence `E` | "6 of 8 groups have verified data" | "coverage 71%" (reads like accuracy) |
| `κ` per input | "as of Sep 2026 · single source" | a bare green dot |

The existing "conviction %" (`buildOpinion`, `computeTech`) is the anti-pattern: an uncalibrated linear blend rendered as a percentage, which users read as probability (C15). It must not survive into the new card.

### 8.2 What beginners see first

```
┌────────────────────────────────────────────────────────────┐
│  Neutral                                     60 / 100      │
│  Model score, not a forecast. 7 of 8 groups verified.      │
│                                                            │
│  Why:                                                      │
│   • Business quality is the strongest positive —           │
│     ROE 45.6%, ROCE 35.3%, D/E 0.07.                       │
│     (Screener, FY2026 annual)                              │
│   • Trend structure is positive — price above SMA50,       │
│     SMA50 above SMA200.                                    │
│     (prices, 5 Dec close)                                  │
│                                                            │
│  Against:                                                  │
│   • Price: fair-value estimates disagree by more than      │
│     the gap to price — treated as no evidence.             │
│                                                            │
│  Missing: promoter, pledge and FII/DII changes. This       │
│  part of the model is absent, not neutral.                 │
│                                                            │
│  Risk: Medium · daily range ~2.1% · 24% below 52w high     │
│                                                            │
│  [See the 5 groups]   [Full workings]                      │
└────────────────────────────────────────────────────────────┘
```

Three rules for L1:

1. **Score is never alone.** Evidence strength sits next to it, always. A 60 with 5/8 groups is a weaker statement than a 60 with 8/8.
2. **One "not a forecast" line.** Plain, first screen, not a footer.
3. **Reasons carry numbers and dates.** "Strong fundamentals" is banned; "ROE 45.6%, as of FY2026" is the unit of explanation.

### 8.3 What professionals can expand

L2 (five groups, contribution bars, ± points) and L3 (feature table) as specified in §5.1. L3 additionally shows:

- weights and version hash, so a score is reproducible;
- the winsorization bounds used that day;
- the veto log with the score it overrode ("would be 71; pledge rule caps at Neutral");
- a link to the backtest report for this profile's horizon, including the IC and the number of trials.

### 8.4 States and edge cases

| State | UI |
|---|---|
| Loading | skeleton with the as-of date, no spinner-only |
| No coverage (`E` below floor) | "Not enough verified inputs", list what is missing, show whatever raw values exist |
| Quarantined | data-review banner, raw values, no stance, no score |
| Conflict | both pillar reads side by side, mandatory Watch-out |
| Stale | age in words, amber only as a secondary cue |
| Both profiles requested | two cards, horizon in the title, never one blended number |

### 8.5 Anti-patterns to avoid (each of these exists in the current build)

| Anti-pattern | Where it is today | Why it must not survive |
|---|---|---|
| A percentage that reads as probability | "strength 49%", "conviction 78%" | Users hear "78% chance" (C15) |
| Two labels for one thing | rating `Strong Buy` + stance `SELL` on 11.7% of names | Destroys trust faster than a wrong call |
| A precise number from noisy inputs | fair value to the paisa with a 133% band | False precision |
| Colour as the only signal | buy/sell pills | Accessibility; also colour-blind users in a trading context |
| Aggregate that hides the disagreement | 50/50 blends | Hides exactly the information a user needs |
| Advice-shaped copy | "buy on dips", "avoid fresh entry" (`StockInsights.actionOf`) | Product is research, not advisory. `CONTEXT.md` already bans it |
| Score without a timestamp | live price next to daily indicators | Users assume the score already knows today's move |

### 8.6 Screener integration

`index.json` gives the screener a sortable column. Ranking by score alone recreates the "most attractive" problem (#8) with better maths. Required additions:

- a **minimum evidence filter** (default `E ≥ 0.6`) so the top of the list is not the least-known names;
- the profile toggle on the screener, not only on the stock page;
- the reason chip inline (largest positive contribution), because a ranked list without reasons is a recommendation engine;
- the count of names excluded by evidence, stated ("ranked 412 of 1,138; 726 have too little verified data").

---

## 9. Assumptions and open decisions

Every item below is an assumption, not a measurement, unless marked otherwise.

| # | Assumption / decision | Consequence if wrong | How it gets settled |
|---|---|---|---|
| A1 | Weights are reasonable priors | Score ranks the wrong names | §6.2 IC per pillar; revise with published evidence |
| A2 | 5 sessions / 60 sessions are the right validation horizons | Validated claim does not match the promised horizon | §6.2 horizon sweep; state the validated one in the UI |
| A3 | 60/42 and 58/43 thresholds give ~30/40/30 buckets | Too many or too few signals | Measure the distribution; move by percentile, not by feel |
| A4 | Shrinkage `E_full = 0.75` | Over- or under-penalises partial coverage | Sensitivity test on `E_full ∈ {0.6, 0.75, 0.9}` |
| A5 | 5-year means are the right robustness/latency trade-off | Regime breaks are noticed a year late | Compare 3y/5y/TTM IC |
| A6 | Sector peers are a valid comparison set | A conglomerate is compared to the wrong cohort | Manual audit of sector mapping on 50 names |
| A7 | Negative news has a larger magnitude than positive | Systematic bullish skew | `news_asymmetry` test (§6.5) |
| A8 | Concall tone adds information beyond governance | Noise with authority | tone-bucket vs `excess5d` on the existing 199 calls |
| A9 | `P_SIGNAL` edge persists out-of-sample | 20% weight on a dead strategy | Rolling OOS expectancy; set weight to 0 if dead |
| A10 | 25 bps round-trip cost | Spreads look better than achievable | Compare with actual paper fill slippage (5 bps/side currently) |
| A11 | Market-level FII/DII flows condition the trading score | Adds beta exposure dressed as edge | Compare trading IC with and without the regime term |
| A12 | A long-only product should treat SELL signals as exit-only | Half the signal history discarded | Quantify: does the short side add IC for a long-only book? |
| A13 | Users understand "model score, not a forecast" | Still read as advice | Copy testing; keep the disclaimer adjacent to the number, not in a footer |
| A14 | `E ≥ 0.6` is the right default screener filter | List looks arbitrary/empty | Distribution of `E` over the universe once Phase 2 ships |
| A15 | Two profiles suffice | Users want a third (e.g. swing 1–3 months) | Watch which card they open |

**Open product decisions (need the owner, not an engineer):**

1. Is the composite **shown at all** while `status: "unvalidated"`? Recommendation: yes, but with the evidence line and no historical hit-rate claim — it is a research organiser, and hiding it leaves the twelve competing scores in place.
2. Does the score apply to **ETFs, REITs, InvITs**? Recommendation: no. `08DPD`-class instruments already break the fundamentals pipeline (DATA-ACCURACY §1.3).
3. Does a **hold** stance mean "no new position" or "keep what you have"? They are different claims. Recommendation: neutral means "no edge identified", explicitly not "keep holding".
4. Who owns the **weight changelog**? Recommendation: a single owner, one file, one version per release, with the IC table attached.

---

## Appendix A — worked example (arithmetic, not data)

Investing profile, all eight pillars present. `E = 1.0`, so `λ = 1`.

| Pillar | `w` | `p` | `p − 50` | `w·(p−50)/100` |
|---|---:|---:|---:|---:|
| `P_TREND` | 10 | 72 | +22 | +2.20 |
| `P_ENTRY` | 20 | 41 | −9 | −1.80 |
| `P_QUALITY` | 25 | 78 | +28 | +7.00 |
| `P_GROWTH` | 15 | 64 | +14 | +2.10 |
| `P_NEWS` | 5 | 55 | +5 | +0.25 |
| `P_MGMT` | 10 | 68 | +18 | +1.80 |
| `P_OWN` | 10 | 38 | −12 | −1.20 |
| `P_SIGNAL` | 5 | 52 | +2 | +0.10 |
| **Total** | **100** | | | **+10.45** |

`S = 60.45 → 60`. Contributions sum to +10.45. Stance: `58 ≤ S < 70` and `E ≥ 0.60` → **Constructive** (not strong, which needs 70).

Reasons: `P_QUALITY +7.0`, `P_TREND +2.2`, `P_GROWTH +2.1`. Counters: `P_ENTRY −1.8`, `P_OWN −1.2`.

Now drop `P_OWN` and `P_MGMT` (the two feeds most likely to be absent):

```
Σw_used = 10 + 20 + 25 + 15 + 5 + 5 = 80 → E = 0.80 → λ = 1.0   (no shrinkage)
S = (10·72 + 20·41 + 25·78 + 15·64 + 5·55 + 5·52) / 80
  = (720 + 820 + 1950 + 960 + 275 + 260) / 80
  = 4985 / 80 = 62.31
```

The score *rose* from 60.5 to 62.3 because the two absent pillars were negative. This is correct and must be explained, not hidden: the UI shows `6 of 8 groups verified`, names the two missing groups, and the L3 table shows the redistribution. A user who reads only "62" without the evidence line has been misled, which is why §8.2 rule 1 exists.

Now the deepest realistic case today — no ownership, no signal stats, no management, and no Screener financials (68% of the universe), so no growth either:

```
Σw_used = 10 + 20 + 25 + 5 = 60 → E = 0.60 → λ = clamp(0.60/0.75) = 0.80
S_raw   = (10·72 + 20·41 + 25·78 + 5·55) / 60 = (720 + 820 + 1950 + 275) / 60 = 62.75
S'      = 50 + 12.75·0.80 = 60.20
stance  = S' ≥ 58 and E ≥ 0.60 → Constructive, but strong needs E ≥ 0.70 → not strong
```

Two things moved: removing two *negative* pillars pushed the raw score up (60.5 → 62.8), then shrinkage pulled it back down (62.8 → 60.2) because half the model is absent. A single number cannot express both. Pairing the score with `E` is not a nice-to-have; it is the difference between a claim and a guess.

## Appendix B — data contracts added by this document

```ts
// additive, optional — never a breaking change to StockAnalysis
interface ScoreInputs {
  ownership?: Ownership;            // §4.8 — null until Phase 0 ships
  signalStats?: SignalStats;        // §4.9 — null until Phase 2 ships
  flows?: FlowDay[];                // exists (fii-dii.json), market-level
}

interface SignalStats {
  generatedAt: string;
  horizon: 5 | 20 | 60;
  byStrategy: Record<string, { n: number; wins: number; mean: number; sd: number; t: number }>;
  bySymbol?: Record<string, { n: number; wins: number; mean: number; sd: number; t: number }>;
  bench: 'NIFTY50' | 'SECTOR';
}
```

Validation: `scripts/ci/validate-artifacts.ts` must assert (a) every `ownership` value carries `asOf` and `source`; (b) no `ownership.promoterPct` outside `[0, 100]`; (c) `pledgePct ≤ promoterPct` where both exist; (d) `score/*.json` contribution sums match `composite − 50`; (e) `meta.json.version` matches the installed `scoring` version. Any violation is a CI failure, not a warning — the same posture DATA-ACCURACY §3.5 takes for provenance.
