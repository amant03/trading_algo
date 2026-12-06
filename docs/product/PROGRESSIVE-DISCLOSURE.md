# Progressive Disclosure & UI Audit — TradeAlgo

> **Status:** audit + proposal · **Date:** 2026-12-06
> **Scope:** `frontend/src` (working tree, branch `devops/phase-1-2`) and `issues.md` §A/§B.
> **Product rule being tested:** show the most important thing first; reveal detail only when the user goes deeper; serve beginners and professionals with one product. The dashboard analogy: the driver sees speed and fuel, not the engine.
> **Non-goal:** a redesign. This document proposes surgical changes that keep the existing features, routes and visual language.

---

## 0. Executive summary

The product already contains most of the right primitives. The problem is **ordering, defaults and trust labelling**, not missing pages.

1. **The decision brief is built but not the front door.** `StockInsights` (`components/StockInsights.tsx`) is a genuinely good tier-0/tier-1 surface — a plain "The read", four evidence cards, "why it can work", "what can go wrong", and deep links. It sits behind the **Insights** tab. The default `/stock/:symbol` tab is **Overview** (`Stock.tsx:78-82`, `:617-622`). On mobile the Overview chart comes *before* the verdict because `grid-2-1` collapses to one column at 1100px (`index.css:449-453`).
2. **The landing page is insight-first, but four stat cards still precede the ideas.** `Dashboard.tsx` now opens with "Market insights", a jump bar, four `stat-card`s, then `TopPicks`. On a 390px phone the four cards stack and the first idea is roughly a screen and a half down.
3. **The screener is top-level and strong, but methodology precedes results.** `Screener.tsx` → `LensBoard` shows three `ScoreChart`s and a formula paragraph before the ranking table. The `LensModal` is an excellent tier-2 pattern; it should stay.
4. **Paper Lab is honest and feature-rich but front-loads explanation.** `Paper.tsx` puts `MethodGuide` (7 method cards) before the daily P&L, then repeats P&L in `PnLStatement` and a four-card `stat-grid`. The "why?" postmortem is the best progressive-disclosure pattern in the codebase and should be copied, not replaced.
5. **Trust is fragmented rather than absent.** The footer disclaimer, `StatusBanner`, `Ticker` snapshot stamp, `CompanyBrief` source line, `FiiDiiPanel` sources and `ConcallPanel` provenance are all good. But feed status is repeated in four places, per-field provenance is missing, and `Stock.tsx:1085` still says "real Yahoo data" after `issues.md` B3.
6. **One product can serve beginners and professionals with a disclosure layer, not two code paths.** A persisted `Simple` / `Pro` density mode, implemented with a store, `data-mode` attributes and `<details>` defaults, changes how much is open — never the numbers, routes or sources.

**What to protect:** `StockInsights`, the `LensBoard` formula modal, `TripleScreener`, `AttractiveScan`, `ConcallPanel` (read + SWOT), `DependenciesPanel` evidence quotes, `MacroBoard`, `FiiDiiPanel`, `AIAnalyst`, `BotBrain`, `LivePaper`, `WeekDuel`, `CompanyBrief` modal, `CoveragePanel`, the Learn curriculum, the local-first watchlist, `?tab=` deep links, and the honest empty states.

---

## 1. Current-state click-depth map

### 1.1 How depth is counted

- **0 steps** = visible on `/` without opening anything.
- **1 step** = one route change (nav item, search result, pick row, "Open").
- **2 steps** = route change + one tab/segment click.
- **3 steps** = route change + Explore research + section tab.
- Direct URLs (`/stock/X?tab=explore&section=technical`) count as one navigation action and are a strength worth keeping.

Current route graph:

| Route | Entry point | Default state |
|---|---|---|
| `/` | Topbar **Insights**, brand, footer | `Dashboard` |
| `/screener` | Topbar **Screener** | `LensBoard`, `lens='combined'` |
| `/stock/:symbol` | pick row, search, ticker, watchlist, links | `Overview` tab |
| `/stock/:symbol?tab=insights` | Stock tab, `StockInsights` deep links | decision brief |
| `/stock/:symbol?tab=explore&section=…` | Explore research | `fundamentals` section |
| `/paper` | Topbar? no — direct URL | `live` tab |
| `/paper?tab=paper` | Topbar **India Paper Lab** | India books |
| `/paper?tab=brain` | Topbar **Bot Brain** | Bot Brain |
| `/learn` → `/:module` → `/:module/:chapter` | Topbar **Learn** | home / module / chapter |
| `/watchlist` | Topbar **Watchlist** | list (auth-gated in live/polling) |
| `/test`, `/vibe`, `/trading`, `/algorithms`, `/us` | **no nav entry**; `/us` linked from `/test` | Labs |

`Topbar.tsx:10-17` has six items: Insights, Screener, Learn, India Paper Lab, Bot Brain, Watchlist. `Test`, Vibe, Trading, Algorithms and US are reachable by URL only. That is good for focus, bad for discoverability of kept features.

### 1.2 Text screenshots (not actual captures)

These describe what a user sees, in order, at the named viewport. They are meant as review aids, not pixel-accurate mockups.

**Text screenshot A — `/` desktop, ~1440 × 900**

```
┌ TOPBAR ─ TA  TRADE ALGO        Insights  Screener  Learn  India Paper Lab  Bot Brain  Watchlist
│          [Search 5,000+ NSE & BSE stocks…]            Log in  Sign up  14:32 IST  ● LIVE ┐
├ STATUS BANNER (only if polling/snapshot/offline) ─ one long sentence + timestamp ──────────┤
├ TICKER ─ 32 symbols scrolling; SNAPSHOT stamp only in snapshot mode ────────────────────────┤
│ SIDEBAR                 │ H1  Market insights                                             │
│ Sections                │ "Today's top ideas, the movers behind them, and the news tone…"  │
│ • Top insights          │ [Top insights] [Top movers] [News] [FII, DII] [Signals] …        │
│ • Top movers            │ ┌ NIFTY 50 ┐ ┌ Adv/Dec ┐ ┌ Strong on both ┐ ┌ News tone ┐          │
│ • News                  │ │ 24,7xx   │ │ 1,2/9xx │ │ 14 names      │ │ 58%       │          │
│ • FII, DII activity     │ └──────────┘ └─────────┘ └───────────────┘ └───────────┘          │
│ • Algorithmic signals   │ TOP INSIGHTS                                                    │
│ • Commodities           │ 1  RELIANCE  Tech 64  Fund 61  Blend 63  [Buy]                  │
│ • Correlation           │ 2  TCS       Tech 58  Fund 66  Blend 62  [Buy]                  │
│ Watchlist               │ … 5 rows …  [Open full screener →]                              │
│ • (names)               │ TOP MOVERS  Gainers (6) | Losers (6) | Sectors (~10 bars)        │
│                         │ NEWS  tone bars + 8 headlines                                    │
│                         │ ▸ FII, DII activity (collapsed)                                  │
│                         │ ▸ Algorithmic signals (collapsed)                                │
│                         │ CRUDE, METALS, BULLION (always open) + CORRELATION (always open) │
└─────────────────────────┴─────────────────────────────────────────────────────────────────┘
```

**Text screenshot B — `/` mobile, ~390 × 844**

```
TOPBAR: brand + search + account/clock/pill  (wraps)
NAV: horizontal scroll strip: Insights | Screener | Learn | India Paper Lab | Bot Brain | Watchlist
TICKER
H1 Market insights + intro
[Top insights] [Top movers] [News] …   (jump pills)
[NIFTY 50]        (full-width card)
[Advancers/Decliners]
[Strong on both]
[News tone]
TOP INSIGHTS header      ← first idea only around/below the second screen
```

**Text screenshot C — `/stock/RELIANCE` desktop**

```
Breadcrumb: Dashboard / Reliance Industries (RELIANCE)
HEADER: RELIANCE  Reliance Industries      Large cap · Oil & Gas · NSE      ₹2,9xx  +0.8% (+₹23)
QUOTE BAR: Open | High | Low | Prev close | Volume | [Add to watchlist]
TABS: Overview | Insights | Explore research
┌ Price history (chart, range tabs) ───────────────┐ ┌ Ratings & verdict ───────────────────┐
│ 1D 5D 1M 6M 1Y 5Y   candles                     │ │ Technicals gauge   Analyst gauge       │
│                                                  │ │ 4 buy · 3 neutral · 2 sell             │
│                                                  │ │ Model Buy · B · 68/100 · Street target │
│                                                  │ │ Fair low / mid / high bar              │
│                                                  │ │ Technical read | Fundamental read      │
│                                                  │ │ ▸ Why this rating? (collapsed)         │
└──────────────────────────────────────────────────┘ └────────────────────────────────────────┘
Company profile (About, pros/cons, key ratios, "Read full profile")
Peer snapshot
```

The plain "What to do with Reliance" brief is **not** on this screen; it is one tab click away under **Insights**.

**Text screenshot D — `/stock/RELIANCE` mobile**

```
Breadcrumb
Header (price/change)
Quote bar (wraps)
Tabs (horizontal)
PRICE HISTORY chart (~330px)      ← verdict panel comes after this
RATINGS & VERDICT panel           ← likely below the first fold
Company profile
Peer snapshot
```

**Text screenshot E — `/screener`**

```
H1 Stock screener + "Rank NSE names by technical, fundamental, or a blend…"
[Score boards] [Live scan]
"Technical 50% · fundamental 50% (Buffett 45 · Lynch 35 · Graham 20). automation · … As of …"
┌ Technical top 10 bars ┐ ┌ Fundamental top 10 bars ┐ ┌ Blended top 10 bars ┐
[Technical table] [Fundamental table] [Blended]      [Search] [Strong on both]
Blended ranking table (8 rows initially; Symbol/Last/Day/Tech/Fund/Blended/Agree/Open)
```

On mobile the three score charts stack, so the ranking table is several screens down.

**Text screenshot F — `/paper?tab=paper`**

```
SIMULATED · INDIA   Paper Lab
"India's published strategy books, day by day"          No real money. No orders sent.
[Live session] [India Paper Lab] [Week replay] [Bot Brain]
METHOD GUIDE (7 cards: MA Cross, RSI Reversal, MACD, Bollinger, Supertrend, Donchian, Stochastic)
DAILY PAPER TRADE — P&L (capital, realised, unrealised, total, equity, trades, win rate)
Daily panel: Day P&L | Equity | Cash | Open positions
Open positions table → Daily trades table → All days table
SWING LAB — P&L → Swing panel → 4 stat cards → Equity curve
Method scorecards (7) | Open positions
Full transaction list
```

### 1.3 Beginner journey

| Goal | Current path | Steps | Friction |
|---|---|---|---|
| See today's top idea | `/` → Top insights row | 0 to see, 1 to open | Row shows `Tech / Fund / Blend` scores and a verdict word, but no one-line reason. "Blend" is not self-explanatory. |
| Understand the verdict | open stock → **Insights** tab | **2** | Default Overview shows a model line and gauges, not the plain "The read". On mobile the chart comes first, so the verdict is below the fold. |
| See the chart | open stock → Overview | 1 | Good. Chart is default and prominent. |
| Check fundamentals | stock → **Explore research** (lands on Fundamentals) | 2 | The default section dumps `KeyRatios` (~20 tiles), `FundamentalsFinancials`, five `OverviewFinance` panels, three screens, peers, reports and management. |
| Read news | stock → Explore → **News & sector** | 3 | `SectorNews` appears above the company news, so the company-specific list is pushed down. |
| Read the concall summary | stock → **Insights** (compact `ConcallPanel` at the bottom) | 2 | Hidden on the default Overview; full transcript/SWOT is 3 steps. |
| See the supply chain | stock → Explore → **Supply chain** | 3 | Internal component name is "Dependencies"; the user-facing label is better, but it is still three steps from the verdict. |
| Try Paper Lab | Topbar **India Paper Lab** → `/paper?tab=paper` | 1 | Lands in the book, but `MethodGuide` and two P&L summaries precede the daily story. |
| Learn a concept | Topbar **Learn** → module → chapter | 3 | Clean, but the chapter rail precedes the article on mobile and only 4 chapters link back to a live stock/screener. |
| Save a stock | Topbar **Watchlist** | 1 | In live/polling mode `RequireAuth` redirects logged-out users to `/login` (`App.tsx:79`), even though the Watchlist page copy and `issues.md` A11 say the list is local-first. |

### 1.4 Professional journey

| Goal | Current path | Steps | Notes |
|---|---|---|---|
| Jump to a symbol | `Ctrl/⌘ K` → type → Enter | 1 action | Search is ranked and fast (`StockSearch.tsx`), but the input has no `aria-label`/combobox semantics. |
| Rank the market | `/screener` → Blended | 1 | Table is 8 rows initially, "Show more" adds 8. Three score charts and a formula line sit above it. |
| Inspect a score formula | screener → click row → `LensModal` | 2 | Excellent: formula, oscillator/MA point tables, fundamental checklist, "Open stock". |
| Use the live TV scan | `/screener` → Live scan | 2 | 9-column table, 50 rows, sector/cap/search filters. Strong for pros. |
| Technical detail | `/stock/X?tab=technical` (direct) or stock → Explore → Technical | 1 URL / 3 clicks | Chart + rating + indicator deck + signal history. Deep link works; plain click path is 3. |
| Full financials | stock → Explore → Fundamentals | 2 | `KeyRatios` + `FundamentalsFinancials` + `OverviewFinance` + screens + peers + reports + management, all expanded. |
| Concall documents | stock → Explore → Earnings calls | 3 | Call / Vs competitors / Documents; transcript read is opt-in (good cost control). |
| Paper ledgers | `/paper?tab=paper` → scroll | 1–2 | Full transaction list and all-days ledger are at the bottom, not behind a disclosure. |
| Compare peers | stock → Overview → Peer snapshot → "Full comparison" | 2 | `PeerSnapshot` is visible; full `CompetitionPanel` scrolls to `#peer-comparison` inside Fundamentals. |

### 1.5 What is overloaded

Approximate always-visible data points, before any user action:

| Surface | Always visible | Approx. count | Above the fold? | Assessment |
|---|---|---|---|---|
| `/` Dashboard | 4 stat cards, 5 picks, 12 mover rows, ~10 sector bars, 8 news items, FII 3 stats + 7 rows, 6 signals, macro cards + 5 correlation rows | 70+ | Picks are after 4 stat cards; on mobile below 1–2 screens | Too much *default* page, but three sections are already collapsed. MacroBoard is the main offender. |
| `/stock/X` Overview | 7 header numbers, 5 quote cells, 2 gauges, 4 rating counts, model line, 3 fair-value labels, 2 dual-verdict cards, chart, profile, peers | ~30 | Chart + verdict side by side on desktop; chart only on mobile | Dense but mostly tier 1. The plain "read" is missing. |
| Fundamentals section | ~20 ratio tiles, 5 finance panels (~10 charts), 3 screens, peer table, reports, management | 50+ | No | Tier-2 content is all expanded. Needs `<details>` grouping. |
| Technical section | Chart, rating gauge, 2 lists (oscillators/MAs), 9 indicator cards, signals | ~45 | No | Indicator deck is grouped (good) but still all open; default `1y` is correct. |
| `/screener` Scores | 3 × top-10 bar charts, 8-row table with 6–8 columns | ~80 | Charts yes, table below on mobile | Results should precede methodology. |
| `/screener` Live scan | 50 rows × 9 columns | 450 in table | Table starts high | Fine for pros; too wide for beginners/mobile. |
| `/paper?tab=paper` | 7 method cards, 2 P&L statements (8 fields each), 8 stat cards, positions, ledgers, 7 scorecards | 60+ | Method guide | Summaries duplicate; explanation precedes results. |
| `/watchlist` | 3 stats, add panel, table | 3 + N | Add panel before list | List should be first once non-empty. |

### 1.6 What is jargon

| Term | Where | Recommendation |
|---|---|---|
| "Blend" / "Blended" | `TopPicks`, `LensBoard`, `TripleScreener` | "Overall" in Simple; "Blended (50/50)" in Pro. |
| "Lens" | `LensBoard` internals, `issues.md` | Not user-visible; keep internal, avoid in copy. |
| "Verdict", "Model", "conviction", "strength %" | `Stock.tsx`, `StockInsights`, `AIAnalyst` | Keep "verdict" as the product word but gloss: "rule-based score, not a probability". Replace "strength 56%" with "model score" or "data confidence". |
| "MoS" / "margin of safety" | `Stock.tsx`, `TripleScreener` | Spell out once; tooltip/glossary link to Learn. |
| "Buffett / Lynch / Graham" | `Stock.tsx`, `TripleScreener`, `LensBoard` | Keep names but pair with plain labels: **Quality (Buffett)**, **Growth (Lynch)**, **Value (Graham)**. |
| "Oscillators", "MAs", "RSI", "MACD", "ATR", "VWAP", "Supertrend" | Technical tab, `StockInsights` | Keep for pros; add one-line `?` or `abbr` and "What is RSI?" Learn link. Simple mode shows grouped bias only until opened. |
| "FII / DII", "FPI eq", "idx fut / idx opt" | `FiiDiiPanel` | "Foreign institutions", "Domestic institutions"; hide derivatives abbreviations behind "Show derivatives detail". |
| "Tape", "prints", "floor", "techno + fundamental" | Older copy; some remains | "Market", "signals", "weakest screen", "technical + fundamental". |
| Bot Brain: "expectancy", "benched", "parole", "bucket", "news fuse" | `BotBrain.tsx` | Keep terms (domain credibility) but add a one-line gloss in parentheses on first use. |
| "Test" | `/test` page title | Rename **TV Lab**; route can stay. |

### 1.7 What is duplicated

1. **Feed status** — `Topbar` live pill (`MODE_LABEL`), `StatusBanner`, `Ticker` snapshot stamp, chart hint ("real NSE · IST"), Paper/About notes. Four surfaces say the same thing.
2. **Verdict** — `TopPicks` verdict word, Overview model line + two gauges + dual verdict, `StockInsights` "The read", Fundamentals gauge/summary, `AIAnalyst` "Our view". Five surfaces, five vocabularies (`Buy`, `Constructive`, `BUY`, `strength`, `stance`).
3. **News tone** — Dashboard `News tone` stat, `NewsSentimentSummary` 24H/30D bars, `StockInsights` news card, `NewsFeed` badges.
4. **Ratios** — `KeyRatios`, `OverviewFinance`, `FundamentalsFinancials`, `CompanyBrief` "Key ratios".
5. **Strategy explanations** — `MethodGuide`, `STRAT_EXPLANATIONS` links inside scorecards/open positions, `Algorithms` `META`, Paper postmortem text.
6. **Simulation/cost disclosures** — Footer, About, Paper hero, two "Simulated fills" hints, `WeekDuel`, `Test`.
7. **"Why" screens** — `WhyScreen` (Overview disclosure), `ScreenBox` (Fundamentals), `TripleScreener` marks.
8. **Capital/method counts** — three paper books with ₹10L/₹1L/₹10L-per-day; the UI no longer contradicts itself in the header, but there is no single explainer.

### 1.8 What is buried

- The plain-language decision (`StockInsights`) behind the **Insights** tab.
- The concall lead summary on the default Overview.
- The supply-chain summary beyond three clicks.
- `CoveragePanel` (data coverage/trust) only on About.
- `Learn` "See it live" links in only four chapters (`business/ratios`, `charts/rsi`, `market/*`, `systems/*`).
- Paper's best feature — the "why did this trade lose?" postmortem — behind a small `why?` button.
- Full peer comparison behind "Full comparison".
- Data provenance per section (only some panels show source/as-of).

### 1.9 Mobile and accessibility

| Area | Current behaviour | Risk |
|---|---|---|
| Topbar | At ≤1400px nav wraps to a full-width horizontal scroll strip (`index.css:455-459`); no hamburger. Six items still overflow on a 390px phone. | Discoverability; nav consumes vertical space on 1366px laptops too. |
| Root zoom | `html { zoom: 1.1 }` at ≥820px (`design.css:14-16`). | Non-standard layout effects; test at 1024/1280/1366. |
| Stock mobile | `grid-2-1` collapses to 1 column at 1100px; chart precedes verdict. | Verdict below fold — violates tier-0 rule. |
| Screener mobile | `grid-3` collapses to 1 column; three score charts stack before the table. | Table several screens down. |
| Paper mobile | 4 tabs become 2×2 (`insights.css:684-686`); MethodGuide still first. | Explanation before result. |
| Watchlist mobile | Table has `min-width: 720px` (`insights.css:404-406`). | Horizontal scroll; actions off-screen. |
| Ticker | 32 `<Link>`s, doubled for the marquee, no `aria-hidden`, no label. | Keyboard/screen-reader users tab through 64 links before main content (skip link helps but is optional). |
| Clickable rows | `TripleScreener` `<tr onClick>` has no `tabIndex`/role; `AttractiveScan` rows likewise; Paper ledger rows/sort headers are `div`/`span` with `onClick`. | Mouse-only paths. `Dashboard` `MoverTable`, `LensBoard` `RankTable`, `Watchlist` rows are already keyboard-accessible — copy those patterns. |
| Tabs | `Stock` `.tabs` and `.explore-tabs` are buttons in a `<div>` with no `role="tablist"`/`aria-selected`; `LensBoard`/`TripleScreener` segs have `role="tablist"` on the container but plain buttons inside. | Inconsistent screen-reader semantics. |
| Modal | `Modal.tsx` focuses the panel and closes on Escape, but no focus trap and no focus return. `LensBoard` modal has Escape + scroll lock but no focus trap/return either. | Keyboard users can tab behind the dialog. |
| Contrast/micro-text | `--dim: #727c89` on `--panel: #12161b` is ~4.3:1; `.hint`/`.stat-label` are 9–10.5px. | Fails 4.5:1 for normal text at those sizes. |
| Motion | Global `prefers-reduced-motion` override at `index.css:2740-2752` now covers ticker/pulse/reveal. | Fixed; keep. |
| Charts | `Sparkline` has `role="img"` + aria-label; `AdvChart` has no role/summary; `RatingGauge` has `role="img"`. | Chart values unavailable non-visually; add a caption or data table link. |
| Search | `role="listbox"` + `role="option"` but input lacks `role="combobox"`, `aria-expanded`, `aria-controls`, `aria-activedescendant`, and an accessible name. | Screen-reader users do not hear the result count/active option. |

---

## 2. Progressive-disclosure principles for this product

### 2.1 The three tiers

| Tier | Question answered | What belongs here | Default | Current examples |
|---|---|---|---|---|
| **Tier 0 — Verdict / one line** | "What is the point, and should I care?" | Price + day change; one action/read sentence; one reason; model verdict + score; data confidence; as-of/source; primary CTA. | Always visible, above the fold, both modes. | `StockInsights` hero; `TopPicks` row (needs a reason); Dashboard "Strong on both"; Paper tab headline. |
| **Tier 1 — Key evidence** | "Why should I believe it?" | 3–5 supporting bullets; the four evidence cards (technical, fundamental, news, sector/supply); chart; 6 core ratios; latest 3 headlines; concall lead; peer summary; "what can go wrong". | Visible or one short scroll; grouped, not dumped. | `StockInsights` four cards + reasons/cautions; Overview chart + gauges; `KeyRatios` core tiles; `ConcallPanel compact`. |
| **Tier 2 — Full calculations / records** | "Show me the working." | Indicator deck; full financial statements and ratios; screen formulas and flags; every counterparty; full concall/SWOT/transcripts; management/legal cases; peer table; reports; AI chat transcript; paper ledgers, all days, transactions; Bot Brain history. | Collapsed `<details>`, tab, or modal; labelled with what is inside. | `LensModal`; `DependenciesPanel` "Show 12 more"; Paper "why?" postmortem; `CompanyBrief` modal; `FundamentalsFinancials` `<details>`. |

### 2.2 Rules

1. **One screen, one decision.** A tier-0 surface must answer one question. Do not put market breadth, four stat cards and twelve movers on the same first screen.
2. **Verdict before evidence, evidence before method.** Show *what* before *why* before *how calculated*.
3. **The summary must stand alone.** A tier-0 sentence should be useful without opening anything. "Blend 63" is not; "Looks strong on both chart and business; valuation is the main risk" is.
4. **Disclose, don't hide.** Every collapsed section gets a label, a count and a reason to open: "9 indicators · momentum, trend, volatility, volume"; "Full transaction list · 42 fills"; "Why this rating? Quality · growth · value".
5. **Never collapse trust.** Source, age, data mode, simulation status and "not investment advice" stay visible at the page level.
6. **Preserve deep links.** `?tab=explore&section=technical` and `?tab=insights` are shareable. Any tab/default change must keep old URLs working (`Stock.tsx:616-628` already maps old detail URLs).
7. **Reuse existing patterns.** `QuietSection`, `.disclosure`, `LensModal`, "Show more", "why?", `CompanyBrief` modal. Do not add a second disclosure design.
8. **Progressive disclosure is not a license for bad copy.** If a tier-0 label needs a tooltip to be understood, rewrite the label.

### 2.3 Disclosure patterns already in the codebase

- `<details className="dash-quiet">` / `QuietSection` — Dashboard FII/signals.
- `<details className="disclosure">` — "Why this rating?" in Stock Overview.
- `.ts-more` / "Show N more" — LensBoard, TripleScreener, DependenciesPanel, Paper swing table.
- "why? ▸" postmortem — Paper daily ledger (the best pattern: it explains a loss in WHY/HOW/WHAT NEXT).
- `lens-modal` — formula + point tables + "Open stock".
- `Modal` — full company profile.
- `CompanyBrief` "Read full profile" — summary with a modal for the full note.
- `<details className="fundamentals-more">` — full statements.

---

## 3. Page-by-page recommendations

### 3.1 Dashboard (`/`, `pages/Dashboard.tsx`)

**Target first screen**

1. H1 "Market insights" + one-line read: "14 names score Buy on both today; Nifty +0.4%; breadth 62%."
2. **Top insights** (3–5 rows), each with symbol, name, plain verdict, one reason, and a single overall score. "See all in Screener →".
3. A compact 3-up market strip: Nifty, Advancers/Decliners, Strong on both. Drop the fourth "News tone" card (duplicated by `NewsSentimentSummary`).
4. Movers: segmented Gainers / Losers / Sectors, 5 rows each, "See all".
5. News: 3 headlines + the 24H/30D tone bars, "More headlines".
6. **Market context** as one `<details>`: FII/DII, signals, commodities, correlation.

**Move**

- `stat-grid` below `Top insights`, or convert it to a 3-up strip inside the header on desktop. On mobile, put `Top insights` before the stat cards.
- `MacroBoard` (commodities + correlation) behind one `QuietSection` titled "Commodities & correlation", with `macroSummary` in the summary line. It is currently always expanded (`Dashboard.tsx:350`).
- "News tone" card logic into `NewsSentimentSummary`; one sentiment source (`lib/sentiment.ts`) for both.
- A "Data coverage" link/strip from About to Dashboard? Keep the full `CoveragePanel` on About, add a one-line "Coverage: 4,8xx names · 92% fundamentals" link.

**Merge**

- `TopPicks` rows and the "Strong on both" stat share the same `useScreenData`; add the one-line reason to the rows from `funda.verdict.summary` or the strongest `screens.*.thesis`.
- Gainers/Losers into one tabbed panel; sectors stay inside.
- The `dash-jump` pills and `Sidebar` are already mutually exclusive by breakpoint; keep, but make labels match `DASH_SECTIONS`.

**Hide**

- The four-card stat grid on mobile (or collapse to two hero numbers).
- `MacroBoard` detail rows until opened.
- FII derivatives abbreviations behind "Show derivatives detail" (inside `FiiDiiPanel`).

**Rename**

- "Algorithmic signals" → "Strategy signals".
- "Top movers" → "Movers".
- "Blend" → "Overall" in `TopPicks` (keep "50/50" in the hint).
- Dashboard breadcrumb on Stock: "Dashboard" → "Market Insights" (`Stock.tsx:853`).

**Keep**

- `QuietSection` for FII/signals; the jump bar; the live mode pill; ticker; sector bars; news tone bars; the existing stat cards' visual language.

### 3.2 Screener (`/screener`, `Screener.tsx`, `LensBoard.tsx`, `TripleScreener.tsx`, `AttractiveScan.tsx`)

**Target first screen**

- H1 + one line.
- A single segmented control: **Overall · Technical · Fundamental · Live scan** (replace the current two-level "Score boards / Live scan" + inner three tables).
- The ranking table first: 10 rows, columns **Company · Overall · Verdict · Why (one line) · Price · Day · Open**. On desktop, optional Tech/Fund columns behind "Show component scores".
- Formula and source in a `<details>` "How the overall score works".
- Score distribution charts behind "Score distribution" (or show only the active lens's chart, collapsed by default).

**Move**

- `ScoreChart` trio (`LensBoard.tsx:288-292`) below the table or into a disclosure. They are decorative summaries of the same data in the table.
- The methodology paragraph (`LensBoard.tsx:278-283`) into the "How it works" disclosure; keep only "50% chart + 50% business · as of …".
- `TripleScreener` behind the **Fundamental** segment (already there); its preset labels and columns stay.
- `AttractiveScan` filters: sector/cap behind a "Filters" button on Simple/mobile; keep search + market toggle visible.

**Merge**

- "Blended" table and "Live scan" into one mental model: both rank names; one uses published technical + fundamental files, the other a live TV scan. Label the source and the freshness in the table header.
- `RankTable` and `AttractiveScan` row rendering: one keyboard-accessible row component. Currently `RankTable` has `tabIndex`/role, `AttractiveScan` does not.
- "Strong on both" filter as a chip on the Overall table, not a separate button with its own state.

**Hide**

- Tech/Fund score columns in Simple.
- RSI, Market Cap and Sector columns in `AttractiveScan` on mobile/Simple (keep "Why" and Score).
- The `LensModal` formula from the default table; keep it one click away.

**Rename**

- "Score boards" → "Scores" (or remove the outer segment entirely).
- "Live scan" → "Live momentum scan" (clearer than "Live scan").
- "Most attractive now" → "Top-scoring now" (less advice-adjacent).
- "Elite / High / Solid" presets → "Strong ≥72 / High ≥56 / Solid ≥48" or keep labels with the number visible (already visible).
- "Blend" → "Overall"; "Buffett/Lynch/Graham" → "Quality / Growth / Value" with the names as sub-labels.
- "Floor" / "Weakest" → "Weakest screen" (already user-facing, keep).

**Keep**

- `LensModal` (formula, oscillator/MA point tables, fundamental checklist, Open stock).
- `TripleScreener` live prices, cap/sector filters, "same score as the stock page" promise.
- `AttractiveScan` "Why attractive" reasons string; it is the best one-line explanation in the product.
- The `?` deep links from Learn (`/screener`, `/stock/RELIANCE?tab=fundamentals`).

**Add**

- Page-level `DataStatus` line: source, as-of, coverage, "not investment advice".
- Empty-state reasons: "No names have both scores yet — the nightly automation fills these in" (already in `TopPicks`/`LensBoard`; reuse).
- Keyboard activation for `TripleScreener` and `AttractiveScan` rows.

### 3.3 Stock (`/stock/:symbol`, `pages/Stock.tsx`)

**Target hierarchy**

```
Header: identity, price/change, tags, watch, data status
TIER 0 STRIP (always, above the chart on mobile):
  "The read"  |  one sentence why  |  model score + confidence  |  fair value / street target
  [See the full brief]  [See the chart]
TIER 1:
  Four evidence cards (Technical / Fundamental / News tone / Sector & supply)
  Chart (Overview) + 2 compact gauges
  Key ratios (6 core + 6 sector, not 20)
  Latest 3 headlines
  Concall lead
  Peer summary
TIER 2:
  ▸ Technical deck (9 indicators, grouped)
  ▸ Full financial statements / financial trends
  ▸ Screen breakdown (quality, growth, value)
  ▸ Full peer comparison
  ▸ Reports / documents
  ▸ Management & legal risk
  ▸ Supply chain (full counterparties)
  ▸ AI Analyst chat
  ▸ All earnings calls + SWOT + transcript
```

**Concrete changes**

1. **Extract the `StockInsights` hero into a shared `StockVerdict` component** (compact + full variants) and render the compact strip at the top of **Overview**, above `.stock-overview-top`. This gives every visitor the "read" without changing the default route or breaking `?tab=` links. The full `StockInsights` page keeps the four cards, reasons/cautions and deep links.
2. **On mobile, verdict first.** Because the strip is rendered before the chart in the DOM, no CSS `order` hack is needed. If the team keeps the current structure, add `order` at `max-width:1100px` to put the verdict panel before `.chart-box`.
3. **Collapse the evidence panel.** In "Ratings & verdict", keep the two gauges + model line visible; move `VerdictBar` into `<details>` "How the fair-value range is built" and label it "Model estimate, not a price target". Combine the two `dv-card`s into one "Technical vs fundamental" row with a one-line conclusion.
4. **Fundamentals section:** `KeyRatios` shows core 6 + sector 6 first ("Show all ratios" for the rest); `OverviewFinance` becomes `<details>` "Financial trends"; `FundamentalsFinancials` stays a `<details>` "Full statements" (already partly); `Screen breakdown` becomes `<details>` "Why this score"; `ReportsPanel` and `ManagementPanel` collapse; `CompetitionPanel` keeps a 3-row summary with "All peers".
5. **Remove duplicate verdict surfaces:** decide one canonical summary (`StockVerdict`) and one canonical detailed gauge (`RatingGauge` + `VerdictBar`). `WhyScreen` and `ScreenBox` should render the same component with different density.
6. **Quote bar:** add "as of 14:32 IST · NSE via relay" (or "snapshot") next to Volume; currently the chart hint says "real NSE · IST" but the quote bar has no age (`Stock.tsx:877-886`).
7. **Breadcrumb:** "Market Insights / Reliance Industries (RELIANCE)" not "Dashboard / …" (`Stock.tsx:852-856`).
8. **Trust copy:** remove "real Yahoo data" (`Stock.tsx:1085`) until per-field provenance exists; replace with the actual source + as-of. Keep the honest "Fair-value range unavailable" state (`VerdictBar`, `Stock.tsx:120-128`).
9. **Learn links:** add "What is P/E?" next to `KeyRatios`, "What is RSI?" next to the technical rating, "What is a concall?" next to `ConcallPanel`. These are one-line links, not new pages.
10. **Tab order:** keep `Overview · Insights · Explore research` for compatibility, but consider renaming **Overview → "Chart & profile"** and **Insights → "Decision brief"** so the labels describe the content. Do not make two routes for the same content.
11. **Mobile:** quote bar wraps; chart height 330px; consider a "compact chart" (180px) in Simple mode with "Expand chart".

**Rename**

- "Explore research" → "Research" (with a subtitle "Technical, financials, news, calls, supply chain, AI").
- "Supply chain" is already good; keep the component name `DependenciesPanel` internal.
- "AI Analyst" tab vs "Ask the analyst" panel: pick one, preferably **Ask the analyst**.
- "Strength 56%" → "Model score 56/100" or "Data confidence: Medium"; never imply probability.
- "MoS" → "Margin of safety" with a one-line explanation.

**Keep**

- `StockInsights` structure and disclaimer.
- `?tab=` persistence and old `?tab=technical` mapping.
- `CompanyBrief` modal and source line.
- `PeerSnapshot` + full `CompetitionPanel`.
- `ConcallPanel` opt-in AI read and provenance status.
- `DependenciesPanel` evidence quotes and "Show more".
- Honest empty states and import/coverage actions.

### 3.4 Paper Lab (`/paper`, `pages/Paper.tsx`, `LivePaper`, `WeekDuel`, `BotBrain`)

**Target first screen**

- Hero: active book name, one-line purpose, headline P&L, as-of, "SIMULATED" badge.
- Four tabs, each with a headline metric in the tab itself:
  - Live session — today's P&L.
  - India Paper Lab — total return.
  - Week replay — week P&L.
  - Bot Brain — accuracy over N sessions / latest lesson.
- Under the active tab: one summary strip (merged `PnLStatement` + the four stat cards), then open positions, then a collapsed "Today's trades", then a collapsed "All days".

**Move**

- `MethodGuide` below the first result, or replace it with a small `?` on each method name. The same explanations already exist in `STRAT_EXPLANATIONS` links inside scorecards and open positions.
- "All days" and "Full transaction list" behind `<details>` (keep "Today's trades" visible).
- `BotBrain` scorecard history behind "History"; keep the headline accuracy and latest lesson.
- `WeekDuel` day cards: show a week summary first; expand days individually.

**Merge**

- `PnLStatement` and the following `stat-grid` duplicate the same capital/realised/unrealised/equity/win-rate numbers. Use one `BookSummary` component.
- The three book capitals into one explainer strip: **Daily ₹10L (intraday, flat by 15:15) · Swing ₹1L (multi-day, 5 buckets) · Week replay ₹10L/day (five sessions)**. This resolves the "where is my portfolio?" confusion (A17) without deleting any book.
- The cost/slippage notes into one `PaperCostNote` used once per book, not repeated under every panel.

**Hide**

- `MethodGuide` in Simple mode.
- Full ledgers and all-days history in Simple mode.
- Bot Brain history/lessons until "Show the learning log".

**Rename**

- "India Paper Lab" nav label → **Paper Lab** (the tab can keep "India Paper Lab").
- "Week replay" vs "Week Backtest" — pick one; the tab already says "Week replay".
- "Method scorecards" → "Strategy scorecards" (plain).
- Bot Brain terms: gloss "expectancy", "benched", "parole", "bucket", "news fuse" on first use.

**Keep**

- The safety strip ("No real money. No orders sent.").
- The "why?" postmortem (WHY / HOW / WHAT NEXT) — it is the model for tier-2 explanation across the product.
- The per-tab purpose line (`TAB_PURPOSE`).
- The opt-in transcript AI read and its provenance status.

### 3.5 Learn (`/learn`, `pages/LearnHome`, `LearnModule`, `LearnChapter`)

**Keep**

- Three-level structure, progress bar, continue CTA, level filter, chapter rail, quiz, "Mark as read", pager, honest disclaimer.

**Improve**

- Add a **"Start here"** beginner path (3 chapters: why prices move → how a candle is built → what you own) and a **"I know the basics"** link to the intermediate modules. The level filter is good but requires a decision.
- On mobile, collapse the chapter rail into `<details>` "Chapters in this module" so the article starts first. Currently `.learn-read` becomes one column at 800px and the rail renders before the article (`learn.css:544-548`).
- Extend "See it live" `related` links beyond the four chapters: every ratios/valuation/technical chapter should link to a real stock with the right `?tab=` section, and every risk/system chapter to Paper Lab.
- Add a small **Glossary** link in the Learn header and contextual glossary links on Stock terms. This is the cheapest way to serve beginners without dumbing down the terminal.
- Add `aria-live="polite"` to the quiz score so screen readers hear "2/3 right" after a choice.

### 3.6 Watchlist (`/watchlist`, `pages/Watchlist.tsx`)

**Target first screen**

- If the list is non-empty: the list first, with a compact "Add a stock" input in the header.
- If empty: hero + starter chips + add panel (current empty state is good).

**Changes**

1. **Remove the `RequireAuth` wrapper for `/watchlist`** (`App.tsx:79`). The list is local-first (`ws.ts`), the Watchlist page copy says "saved on this device", and `issues.md` A11 says show it to everyone. Keep login as an optional "Sync across devices" CTA. Then update About's sentence that saving a watchlist requires an account, so the two pages tell the same story.
2. **List first when non-empty.** Move `.watchlist-add` below the list (or make it a compact header input). Keep the `01 / BUILD YOUR LIST` steps only in the empty state.
3. **Add a "Read" column**: `Overall` score + verdict from `fundamentals[symbol].verdict` when available; fall back to "—" with "Open for the read". This turns the watchlist from a price list into an insight surface. Simple: Company, Price, Day, Read. Pro: add Sector, Market cap, Overall score.
4. **Mobile cards**: replace `min-width: 720px` with a card/list layout below 720px; keep the table for desktop.
5. **Add from Screener**: a small "Add from Screener" link so the two surfaces connect.
6. **Copy:** align "saved on this device" with the actual auth behaviour and About copy.

### 3.7 Labs (`/test`, `/vibe`, `/trading`, `/algorithms`, `/us`)

These routes are kept but orphaned. Either make them discoverable or intentionally hide them.

- Add a quiet **Labs** overflow item in the topbar (or a "Labs" column in the footer) containing:
  - **TV Lab** (`/test`, rename from "Test")
  - **Vibe review** (`/vibe`)
  - **Account simulator** (`/trading`)
  - **Strategy lab** (`/algorithms`)
  - **US screen** (`/us`)
- Put a one-line banner on each: "Experimental lab — outside the core insights path", with a back link to `/` or `/paper`.
- Keep `Test`'s attractive ranking in Screener (already there); the page itself becomes the TV wallet sandbox.
- Do not add these to the six primary nav items; the car dashboard does not put the diagnostic port on the steering wheel.

---

## 4. Beginner vs professional modes

### 4.1 One product, one component tree

Do **not** build two apps, two route sets, or two data pipelines. Add a single persisted **density mode**:

```ts
// frontend/src/lib/uiMode.ts (proposal)
type UiMode = 'simple' | 'pro';
// persisted in localStorage as 'tradealgo.uiMode.v1'
// optional URL override: ?mode=pro (shareable, not a separate route)
```

Render the same components; the mode controls **defaults and visibility of secondary content**, never the numbers.

```tsx
<details open={mode === 'pro'} data-tier="2">…</details>
```

```css
.app[data-mode='simple'] .pro-only { display: none; }
.app[data-mode='pro'] .simple-only { display: none; }
```

Use one React store/hook (`useUiMode`) rather than prop-drilling. Set `data-mode` on the app shell. Components that need different *default open* state read the hook; components that only need show/hide use CSS.

### 4.2 What changes

| Surface | Simple (default) | Pro |
|---|---|---|
| Stock landing | Compact `StockVerdict` + 4 evidence cards + chart + 6 ratios + 3 headlines. Advanced panels closed. | Same, plus gauges, indicator deck, full financials, all peers, reports, management, AI, all calls. Tables default open. |
| Stock tabs | Decision brief first; "Research" labelled by sections. | Same routes; defaults to the chart/detail section; formulas visible. |
| Screener | Overall table only; Tech/Fund columns hidden; "Why" visible; filters collapsed. | Tech/Fund columns, score distribution, full TripleScreener, all live-scan columns. |
| Dashboard | Top picks first; 3 market stats; movers tabbed; market context collapsed. | Same, plus macro/correlation open, FII derivatives, signal feed. |
| Paper | Headline P&L + open positions + today's trades. Method guide and full ledgers closed. | Same, plus method guide, all days, full transactions, Bot Brain history. |
| Learn | "Start here" path; glossary links; chapter rail collapsed on mobile. | Full module list, chapter rail, no change to content. |
| Trust | Same source/age/confidence/disclaimer. | Same. Never optional. |

### 4.3 What never changes

- Verdict math, scores, rankings and thresholds.
- Routes and `?tab=` deep links.
- Source, as-of, confidence, simulation and disclaimer labels.
- The availability of every kept feature. Simple hides; it does not delete.
- Pro does not add claims, targets or confidence that Simple does not have. Pro only shows more of the same evidence.

### 4.4 How to avoid two products to maintain

1. **One copy deck.** Labels ("Overall", "The read", "Quality") live in one module; both modes import it. No mode-specific marketing copy.
2. **One verdict component.** `StockVerdict` compact/full variants share the same `actionOf`/`ratings` logic. Do not fork `StockInsights` for Simple.
3. **One table component.** Screener rows, watchlist rows and mover rows use the same keyboard-accessible row primitive; columns are configuration, not separate implementations.
4. **One disclosure primitive.** `<details>` + `.disclosure`/`.dash-quiet`; mode changes `open`, not markup.
5. **One analytics contract.** Every disclosure has `data-ux-disclosure` and `data-tier`; analytics does not care which mode rendered it.
6. **Guardrail tests.** A Playwright/Testing Library test asserts that every tier-0 element is visible in both modes, every tier-2 label exists in Simple, and no source/disclaimer is hidden in either.

### 4.5 Onboarding and adaptive behaviour

- First visit: a dismissible inline note near the page title: **"Simple mode: the read first. Pro shows every calculation. Switch anytime."** No modal.
- Toggle location: `Topbar` right side, next to the live pill, as a small segmented `Simple | Pro` control. Keyboard accessible, `aria-pressed`.
- Adaptive hint, not auto-switch: if a user opens 3+ tier-2 disclosures in one session, show **"You're going deep — switch to Pro to keep tables open?"** with a one-click action. Do not silently change the mode.
- Persist explicit choice per browser; `?mode=pro` overrides for a shared link but does not overwrite the stored preference unless the user toggles.

---

## 5. Trust and data honesty UX

### 5.1 Data status model

One vocabulary, used everywhere:

| Badge | Meaning | Colour/treatment | Where |
|---|---|---|---|
| **LIVE** | WebSocket stream connected | green dot | Topbar global pill |
| **DELAYED** | Live NSE quotes with a short delay | amber | Topbar global pill |
| **SNAPSHOT** | Last published snapshot, not live | blue/grey + age | Topbar pill, ticker (one place), page header |
| **UPDATING** | REST polling every 4s | amber | Topbar pill |
| **OFFLINE** | No backend/snapshot | red | Topbar pill + banner |
| **DEMO / SYNTHETIC** | Fabricated or seeded values | hatched/red outline | Section/card only |
| **MODEL** | TradeAlgo rule-based score | outline | Next to score/verdict |
| **AI READ** | Free-AI read of a transcript/filing | outline | `ConcallPanel` status |
| **ESTIMATE** | Fair-value range / derived figure | outline | Next to number |

### 5.2 Placement rules (show without clutter)

1. **Global status once.** Keep the `Topbar` pill. Make `StatusBanner` an expandable "Data status" line, not a second paragraph. Remove the `Ticker` snapshot stamp or turn it into a dot on the pill. Delete duplicate chart hints ("real NSE · IST") or turn them into the section source line.
2. **Page-level status once.** On Stock, Screener and Paper, put one `DataStatus` line under the H1: `Source · as of · confidence · disclaimer link`. This is the only place that needs all four.
3. **Section-level source only when it differs.** Concalls, supply chain, macro and news have different sources/ages; give them a small source line. Do not put a timestamp on every ratio tile.
4. **Card-level badge only for non-default provenance.** `MODEL`, `DEMO`, `AI READ`, `ESTIMATE`. Default "reported" data does not need a badge.
5. **Absolute + relative age.** Use `<time dateTime>` and show "12 Dec, 18:05 IST (2h ago)" in a tooltip or a source line; do not show only "2h ago" for financial statements.
6. **Disclaimer once per page + footer.** The footer `DISCLAIMER` is always there. Add one contextual line at the decision point (Stock brief, Screener header, Paper hero), not on every card.

### 5.3 Source/age matrix

| Data | Source label | Age to show | Confidence signal |
|---|---|---|---|
| Quote | `NSE via relay` / `Snapshot` | `as of 14:32 IST` | Feed pill |
| Chart | `NSE daily bars` / `1-minute` | `as of 12 Dec close` | `BAR_LABEL` + range |
| Fundamentals | `Screener.in` / `Yahoo` / `Model` | `FY25 · updated 12 Dec` | Coverage chip; provenance per field |
| Technical score | `TradingView India` / `computed in browser` | `as of 12 Dec` | `LensBoard` source line |
| News | `Google News RSS` | `latest 2h ago` | Headline count |
| Concall | `Transcript · AI read` / `Filing extract` | `14 Nov call` | `ConcallPanel` status |
| Supply chain | `Company filings` | `checked 12 Dec` | Evidence quote + source |
| Paper | `Simulated` | `session 12 Dec` | Safety strip + cost note |
| Model verdict | `TradeAlgo model` | `as of 12 Dec` | "heuristic, not a probability" |

### 5.4 Confidence without fake precision

Replace "strength 56%" / "conviction" with a three-level **Data confidence** derived from coverage:

- **High** — quote + chart + verified fundamentals + recent news.
- **Medium** — quote + chart, but no verified fundamentals or stale fundamentals.
- **Low** — quote only, snapshot, or missing key inputs.

Show `Data confidence: Medium` with a tooltip: "No verified fundamentals for this name; the read leans on the chart and news." This is honest and actionable. If the model produces a numeric score, label it `Model score 56/100 (heuristic)` and keep the score separate from confidence.

### 5.5 Synthetic / demo data

`issues.md` B3 documents seeded fundamentals; the UI still claims "real Yahoo data" in `Stock.tsx:1085`. Until backend provenance lands:

- Add a **`DEMO` / `SYNTHETIC`** badge to any section that can contain seeded values, and a page-level banner: "Some figures on this page are demo data, not reported financials."
- Do not show a synthetic value as if it were reported. If provenance is unknown, show "—" and "Not verified" rather than a fabricated number.
- `StatusBanner` already says snapshot index/signals are simulated "unless from real daily data"; shorten it and link to "What is simulated?" on About.
- Keep the honest empty states ("Fair-value range unavailable — no usable estimator") and the `ConcallPanel` provenance ("Free AI read of the transcript" vs "filing extract").

### 5.6 Current wins to keep

- Footer `DISCLAIMER` (`Footer.tsx:3-4`).
- `StockInsights` contextual disclaimer.
- `StatusBanner` snapshot wording, including "nothing here is investment advice".
- `Ticker` snapshot stamp and `Topbar` human mode labels.
- `CompanyBrief` "machine generated by Screener and are not investment advice" + source link.
- `FiiDiiPanel` sources + generatedAt; `AttractiveScan` live scan time.
- `MacroBoard` "direct desk reads, not a fitted model".
- Paper safety strip and cost-model disclosure.
- `CoveragePanel` on About.

---

## 6. Measurable UX metrics and event taxonomy

### 6.1 Metrics

Set a two-week baseline before targets. All metrics are per route and per mode (`simple`/`pro`).

| Metric | Definition | Target | Instrumentation |
|---|---|---|---|
| **Time to first insight (TTFI)** | Navigation start → first tier-0 verdict/idea visible for ≥1s (IntersectionObserver) | p75 < 2.5s on 4G; < 1.5s desktop | `performance.now()`, `data-ux="verdict"` |
| **Clicks to verdict (CTV)** | Steps from `/` (or search) to a stock's tier-0 read visible | median ≤ 2; p90 ≤ 3; top-pick path 1 | `ux.verdict.view` + route/session state |
| **Verdict visibility rate** | Stock sessions where verdict becomes visible within 5s | ≥ 70% overall; ≥ 60% mobile | IntersectionObserver |
| **Disclosure expansion rate** | Tier-1 disclosures opened / eligible pageviews; same for tier-2 | Tier-1 20–40%; tier-2 5–15% | `ux.disclosure.toggle` |
| **Disclosure abandonment** | Opened a disclosure then left the page within 5s | < 20% | Session + timestamp |
| **Screener row → stock CTR** | Rows opened / table views | ≥ 25% | `ux.row.open` |
| **Screener modal → Open CTR** | "Open stock" clicks / modal opens | ≥ 40% | `ux.cta.click` |
| **Search success** | Queries with a result click / all queries; zero-result rate | ≥ 70%; zero-result < 10% | `ux.search.query` |
| **Landing bounce** | Single-page sessions < 10s on `/` | < 35% | `ux.page.view` + engagement |
| **Dead-end rate** | Sessions with no stock opened and no screener row clicked | < 40% | `ux.row.open` |
| **Mobile horizontal-scroll rate** | Pages where `scrollWidth > clientWidth` on stock/screener/watchlist | < 10% | Layout observer (sampled) |
| **Keyboard task success** | 5 core tasks completed with keyboard only | 100% | Manual/Playwright |
| **Accessibility violations** | axe-core critical/serious per route | 0 critical; < 5 serious | CI axe |
| **Contrast** | Body/micro-text contrast | ≥ 4.5:1 normal; ≥ 3:1 large | Design tokens + axe |
| **Core Web Vitals** | LCP / INP / CLS | LCP < 2.5s; INP < 200ms; CLS < 0.1 | RUM or Lighthouse |
| **Paper "why?" open rate** | Postmortem opens / losing-trade rows viewed | 10–25% (diagnostic, not a target to maximise) | `ux.paper.why_open` |

### 6.2 Lightweight event taxonomy

Use one wrapper: `frontend/src/lib/ux.ts` (proposal), no-op unless `VITE_UX_ENDPOINT` is set. Batch with `navigator.sendBeacon`; never block rendering. Do not send raw search text, emails, or free-text AI prompts.

| Event | Trigger | Required props | Purpose |
|---|---|---|---|
| `ux.page.view` | Route change | `route` (normalised, e.g. `/stock/:symbol`), `mode`, `feed_mode`, `authed`, `viewport` | Funnel base |
| `ux.verdict.view` | Tier-0 verdict ≥1s visible | `symbol`, `surface` (`dashboard_pick`, `stock_overview`, `stock_brief`, `paper_tab`), `mode`, `ms_since_nav`, `clicks_from_home` | TTFI, CTV, visibility |
| `ux.disclosure.toggle` | `<details>`/expander open/close | `id`, `tier`, `open`, `page`, `mode` | Expansion rate, abandonment |
| `ux.tab.select` | Stock/Paper/Screener tab | `page`, `tab`, `mode` | Which detail is actually used |
| `ux.row.open` | Pick/screener/watchlist/mover row | `page`, `row_type`, `symbol`, `rank` | CTR, dead ends |
| `ux.cta.click` | Primary CTA | `id`, `page`, `destination`, `mode` | Intent |
| `ux.mode.change` | Simple/Pro toggle | `from`, `to`, `source` (`toggle`, `url`, `hint`) | Adoption; no auto-switch |
| `ux.search.query` | Debounced query executed | `term_len`, `results_count`, `zero`, `opened` | Search quality (no raw text) |
| `ux.filter.apply` | Screener/live scan filter | `page`, `filter`, `value`, `result_count` | Filter usefulness |
| `ux.data_notice.view` | Status/source/confidence badge seen | `kind` (`live`, `delayed`, `snapshot`, `demo`, `model`, `estimate`), `section`, `page` | Trust exposure |
| `ux.error.view` | Empty/error state | `page`, `code`, `component` | Reliability friction |
| `ux.learn.link` | "See it live" / glossary link | `from_page`, `symbol`, `chapter`, `destination` | Learn ↔ product connection |
| `ux.paper.why_open` | Postmortem opened | `strategy`, `exit_class`, `page` | Diagnostic depth |

**Implementation rules**

- Add `data-ux` attributes at the source of truth: `data-ux="verdict"`, `data-ux-disclosure="why-rating"`, `data-tier="2"`. Analytics and tests select the same hooks.
- Normalise routes before sending (`/stock/:symbol`, not the ticker; ticker goes in `symbol`).
- Sample at 100% initially; if volume is high, sample disclosure events at 25% but keep page/verdict events at 100%.
- Respect Do Not Track / consent if the deployment requires it; the wrapper should be a no-op without an endpoint.
- Add a debug mode (`?ux_debug=1`) that logs events to the console for QA.

### 6.3 Experiment plan

1. **Weeks 1–2:** baseline only. No UI experiments. Instrument tier-0 visibility, CTV, disclosure rates, search, mobile scroll.
2. **Weeks 3–4:** ship the P0 items behind a flag (`?mode=simple` default vs current). Measure CTV, verdict visibility, bounce; guardrail on screener row CTR and paper tab switches.
3. **Weeks 5–6:** test the Dashboard order (picks before stats) and the Screener table-first layout. One change per cohort.
4. **Ongoing:** review disclosure expansion monthly. If a tier-2 disclosure is opened >40% of the time, it is actually tier 1 — promote it. If a tier-1 card is opened <5%, it may be noise — merge or remove.

---

## 7. Prioritised backlog

Effort: **S** ≤ 0.5 day, **M** 1–2 days, **L** 3–5 days (rough, for one frontend engineer familiar with the code). Impact is expected product/trust impact, not a promised conversion lift.

### P0 — do first (ordering, trust, accessibility)

| ID | Change | Files / components | Effort | Impact | Success signal |
|---|---|---|---|---|---|
| P0-1 | Add compact `StockVerdict` strip to the top of Overview (above chart); keep full brief on Insights. Mobile shows verdict first. | `Stock.tsx`, new `StockVerdict` extracted from `StockInsights.tsx` | M | High — fixes the core tier-0 violation | CTV 2 → 1; mobile verdict visibility ↑ |
| P0-2 | Add `Simple` / `Pro` density mode (store + `data-mode` + `details open` defaults) and a Topbar toggle. Default Simple. | `lib/uiMode.ts`, `App.tsx`, `Topbar.tsx`, CSS | M | High — one product serves both audiences | Mode adoption; CTV; disclosure rates |
| P0-3 | Add `DataStatus` + `SourceLine` components; fix feed-status duplication; remove "real Yahoo data" claim; label model/estimate/demo. | `Topbar`, `StatusBanner`, `Ticker`, `Stock.tsx`, `KeyRatios`, `OverviewFinance` | M | High — trust and honesty | `ux.data_notice.view`; support questions ↓ |
| P0-4 | Screener table-first: collapse the three score charts and formula hint; add a one-line "Why"; plain "Overall" label. | `LensBoard.tsx`, `Screener.tsx` | S | High — results before method | Table row CTR; time to first row |
| P0-5 | Accessibility pass: keyboard rows (`TripleScreener`, `AttractiveScan`, Paper ledgers), tab semantics, modal focus trap/return, ticker `aria-hidden`, search combobox, contrast for micro-text. | `TripleScreener`, `AttractiveScan`, `Paper`, `Stock`, `Ticker`, `StockSearch`, `index.css` tokens | M | High — baseline usability | axe critical 0; keyboard task success 100% |
| P0-6 | Watchlist: remove `RequireAuth`; list first when non-empty; mobile cards; align copy with local-first. | `App.tsx`, `Watchlist.tsx`, `insights.css` | S | Medium–High — removes a broken promise | Watchlist open rate; login redirects ↓ |

### P1 — next (reduce overload, connect surfaces)

| ID | Change | Files / components | Effort | Impact | Success signal |
|---|---|---|---|---|---|
| P1-1 | Dashboard reorder: top picks before stat cards; 3-up market strip; collapse `MacroBoard`; one-line pick reasons; one sentiment source. | `Dashboard.tsx`, `TopPicks.tsx`, `MacroBoard.tsx` | S–M | Medium–High | TTFI; pick-row CTR |
| P1-2 | Paper Lab: merged `BookSummary`, headline metric in each tab, move `MethodGuide` behind "How methods work", collapse all-days/full transactions, one books explainer. | `Paper.tsx`, `LivePaper`, `WeekDuel`, `BotBrain` | M | Medium | Tab switch rate; "why?" open rate; bounce |
| P1-3 | Stock fundamentals: collapse `OverviewFinance` / full statements / screen breakdown; show 6+6 ratios first; dedupe verdict/WhyScreen/ScreenBox. | `Stock.tsx`, `KeyRatios.tsx`, `OverviewFinance.tsx`, `FundamentalsFinancials.tsx` | M | Medium | Disclosure rate; scroll depth |
| P1-4 | Watchlist insight column: add Overall/verdict/"Read" when available; "Add from Screener". | `Watchlist.tsx`, `useScreenData` | S–M | Medium | Watchlist → stock CTR |
| P1-5 | Learn: mobile chapter rail `<details>`, "Start here" path, extend "See it live" links, glossary links. | `LearnHome`, `LearnChapter`, `learn.css`, `learn/modules/*` | S–M | Medium | Learn chapter completion; Learn → stock CTR |
| P1-6 | Labs discoverability: quiet Labs menu (TV Lab/Vibe/Account/Strategy/US), rename Test, experimental banner. | `Topbar` or `Footer`, `Test.tsx`, lab pages | S | Medium | Lab route discovery; no orphan routes |
| P1-7 | Coverage strip on Dashboard/Screener (one line + link to About). | `CoveragePanel`, `Dashboard`, `Screener` | S | Medium — coverage is a selling point | `ux.data_notice.view` |

### P2 — polish and measurement

| ID | Change | Effort | Impact |
|---|---|---|---|
| P2-1 | Analytics implementation (`lib/ux.ts`, `data-ux` attributes, dashboards). | M | Medium — makes the rest measurable |
| P2-2 | Copy/jargon pass: Overall, Quality/Growth/Value, Data confidence, Model score, glossary/`abbr`. | S–M | Medium |
| P2-3 | Empty/offline/data-gap polish: "last checked", next action, retry, import CTA. | S | Low–Medium |
| P2-4 | Chart accessibility: `AdvChart` role/summary or "View as table"; `RatingGauge`/Sparkline captions. | S | Low–Medium |
| P2-5 | Performance: lazy-load heavy panels, prefetch stock routes, measure LCP/INP on 4G. | M | Low–Medium |
| P2-6 | Print/export of the decision brief and paper ledger (if users ask). | M | Low |

### Suggested sequencing

**Wave 1 (P0):** P0-1, P0-2, P0-3, P0-4, P0-5, P0-6. These are independent enough to run in parallel, but P0-1 and P0-2 share the `StockVerdict`/mode plumbing — do them together.

**Wave 2 (P1):** P1-1, P1-3, P1-2, P1-4. Start with Dashboard and Stock because they carry the tier-0 rule; Paper and Watchlist next.

**Wave 3 (P1/P2):** P1-5, P1-6, P1-7, P2-1, P2-2. Instrument before/while polishing so the effect is visible.

---

## Appendix A — current inventory (quick reference)

- **Primary nav:** 6 items (`Topbar.tsx:10-17`). Two point to `/paper` with different `?tab=`.
- **Stock tabs:** 3 top-level (`Overview`, `Insights`, `Explore research`) + 6 research sections (`fundamentals`, `technical`, `news`, `dependencies`, `concalls`, `ai`).
- **Paper tabs:** 4 (`live`, `paper`, `week`, `brain`); `/paper` defaults to `live`.
- **Learn:** 8 modules; `flatChapters()` count is computed; 3-level routes.
- **Screener:** 2 views (score boards, live scan); inside score boards 3 lenses (technical, fundamental, combined).
- **Dashboard sections:** 7 anchors (`insights`, `movers`, `news`, `flows`, `signals`, `commodities`, `correlation`); `flows`/`signals` collapsed, `commodities`/`correlation` always open.
- **Disclosure primitives:** `QuietSection`, `.disclosure`, `.ts-more`, "why?", `LensModal`, `Modal`, `CompanyBrief`.
- **Orphan routes:** `/test`, `/vibe`, `/trading`, `/algorithms`, `/us` (no primary nav entry).

## Appendix B — reconciliation with `issues.md` §A/§B

| Issue | Current state | Note |
|---|---|---|
| A1 no insights home / 8-item nav | **Mostly fixed** | Nav is 6 items; Dashboard is insights-first. Labs routes are orphaned instead of in an overflow menu. |
| A2 screener buried/misnamed | **Fixed** | `/screener` is top-level; `AttractiveScan` is the Live scan; `TripleScreener` is the Fundamental table. |
| A3 Dashboard GIF/hero/trading stat | **Mostly fixed** | FeatureReel moved to About; no "Live Signals" card; four market stat cards still precede picks. |
| A4 Stock Overview dumps ~10 panels | **Mostly fixed** | Overview is chart + verdict + profile + peers; the verdict panel is still dense. |
| A5 duplication | **Partially fixed** | Verdict/ratios/news tone still appear in multiple places. |
| A6 cryptic tabs/deep links | **Fixed** | Plain labels; `?tab=` persisted; old `?tab=technical` maps to Explore. |
| A7 "Test" in nav | **Fixed for nav; page still named Test** | Route orphaned; rename to TV Lab. |
| A8 jargon wall | **Open** | Many terms still unglossed. |
| A9 brand names | **Mostly fixed** | TradeAlgo + "Indian stock insights"; SEO aligned. |
| A10 Sidebar on unrelated pages | **Fixed** | Sidebar only on `/` (`App.tsx:58-67`). |
| A11 Watchlist gating | **Open** | `/watchlist` still wrapped in `RequireAuth` (`App.tsx:79`). |
| A12 Trading/Algorithms clash | **Partially fixed** | Demoted from nav; read-only in relay/snapshot. |
| A13 Learn separate world | **Partially fixed** | Deep links exist in some chapters; add more. |
| A14 Vibe dilutes story | **Fixed for nav** | Orphaned; keep as Lab. |
| A15 Paper header contradiction | **Fixed** | Header reflects active tab purpose; books still need one explainer. |
| A17 three paper wallets | **Partially fixed** | Still three books; add the one-strip explainer. |
| A18 always-expanded blocks | **Partially fixed** | Indicator deck grouped; Dependencies paged; FII/Macro still dense. |
| A19 coverage buried | **Partially fixed** | Coverage only on About; add a one-line strip. |
| B1 engineer feed pill | **Mostly fixed** | Human labels; still four status surfaces. |
| B2 snapshot synthetic data | **Mitigated** | Banner discloses; per-section labelling still needed. |
| B3 seeded fundamentals / "real Yahoo" | **UI claim remains** | Remove "real Yahoo data" until provenance lands. |
| B4 two sentiment engines | **Fixed on Dashboard** | Dashboard uses `classifySentiment`; keep one source. |
| B5 footer frames product as paper trading | **Fixed** | Footer disclaimer is insights-first. |

## Appendix C — file/line evidence index

Line numbers are from the working tree at audit time; they will drift.

- `frontend/src/App.tsx:41-96` — routes, sidebar only on `/`, `RequireAuth` on `/watchlist`.
- `frontend/src/components/Topbar.tsx:10-17` — six nav items; `:19-41` mode labels/hints.
- `frontend/src/components/StatusBanner.tsx:9-36` — mode banner copy.
- `frontend/src/components/Ticker.tsx:20-39` — snapshot stamp, 32 duplicated links.
- `frontend/src/pages/Dashboard.tsx:208-351` — order: stat grid → top insights → movers → news → quiet flows/signals → MacroBoard.
- `frontend/src/components/TopPicks.tsx:44-74` — pick rows (scores + verdict word; no reason).
- `frontend/src/pages/Screener.tsx:12-51` — two-level view.
- `frontend/src/components/LensBoard.tsx:276-292` — methodology + three score charts; `:294-395` modal; `:421-495` tables.
- `frontend/src/components/AttractiveScan.tsx:94-198` — 9-column live scan.
- `frontend/src/pages/Stock.tsx:57-82` — tabs/order; `:617-634` URL mapping; `:850-894` header/tabs; `:929-1046` Overview; `:1048-1211` Explore sections.
- `frontend/src/components/StockInsights.tsx:196-324` — decision brief, four cards, reasons/cautions, deep links, disclaimer.
- `frontend/src/components/RatingGauge.tsx` — gauge semantics.
- `frontend/src/components/KeyRatios.tsx:63-106` — core + sector tiles.
- `frontend/src/components/OverviewFinance.tsx:257-377` — five finance panels.
- `frontend/src/components/FundamentalsFinancials.tsx:115-251` — statements + `<details>`.
- `frontend/src/pages/Paper.tsx:585-928` — header, tabs, MethodGuide, daily/swing/ledgers.
- `frontend/src/components/LivePaper.tsx:96-150` — 4 stat cards + positions.
- `frontend/src/components/BotBrain.tsx:103-120` — learning file and chart.
- `frontend/src/pages/LearnHome.tsx:23-126` — hero, progress, module list.
- `frontend/src/pages/LearnChapter.tsx:32-149` — rail, article, quiz, pager.
- `frontend/src/pages/Watchlist.tsx:100-234` — hero, add panel, list.
- `frontend/src/index.css:449-459` — sidebar collapse; `:462-467` table scroll; `:2740-2758` reduced motion + focus-visible.
- `frontend/src/design.css:14-16` — root zoom; `:219-350` stock header/quote/tabs/overview; `:1257-1280` insights/technical breakpoints.
- `frontend/src/insights.css:94-97` — pick rows mobile; `:404-406` watchlist min-width; `:673-737` watchlist/paper mobile; `:1181-1214` stock insights mobile.
- `frontend/src/components/Modal.tsx` — focus/Escape (no trap/return).
- `frontend/src/components/StockSearch.tsx:148-174` — listbox/option; no combobox semantics.
