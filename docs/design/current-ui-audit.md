# TradeAlgo current UI audit — LLM tells, cascade failures and usability

**Scope:** Global shell plus `/`, `/insights`, `/screener`, `/stock/RELIANCE`, `/sectors`, `/paper`, `/learn` (and Learn module/chapter markup in code).
**Code baseline:** worktree branch `audit/human-ui-screens` at `c970f41be8c642573fda0f65ae2c991b40cbb4ea`.
**Visual baseline:** unauthenticated Playwright Chromium against production `https://frontend-amantiwari201608gmailcoms-projects.vercel.app`, captured at **1440×900** and **390×844** with `waitUntil: 'domcontentloaded'` + 6.5s settle. Screenshots and raw metrics live outside the repo in `C:\Users\amant\AppData\Local\Temp\opencode\ui-audit-shots\` (`<slug>-1440.png`, `<slug>-390.png`, `<slug>-1440-full.png`, `stock-1440-scrolled.png`, `stock-390-scrolled.png`, `insights-390-more-open.png`, `metrics.json`). Slugs: `home`, `insights`, `screener`, `stock`, `sectors`, `paper`, `learn`.

---

## 1. Executive diagnosis

The UI does not read as calm and human-designed despite already having `docs/agents/ui-standards.md`, `deslop-ui`, and an `npm run ui:smells` script. The rules are written down, but the runtime cascade and markup patterns defeat them. It reads as a stack of LLM patch passes on top of an older trading-terminal template:

1. **`ui.css` loses its own cascade war — proven in the production bundle.**
   - `frontend/src/main.tsx` imports `App` on **line 4** and `./index.css` / `./design.css` on **lines 6–7**. `App.tsx` (evaluated first) imports `learn.css`, `insights.css`, `home.css`, and `ui.css` on lines 14–17. `main.tsx` re-imports `./ui.css` on line 9, **but ESM module evaluation runs once**: `ui.css` is emitted *before* `index.css` and `design.css`.
   - Verified in production stylesheet `assets/index-DlqDU1Qb.css` rule order: `ui.css`'s `thead th` (`font-family: var(--font-display)`, `text-transform: none`, 11.5px) and `.seg button` (Archivo, `border-radius: 3px`) appear **earlier** in the file than `index.css`'s `thead th` (`IBM Plex Mono`, 10.5px, `text-transform: uppercase`, `letter-spacing: 0.12em`) and `.seg button` (`font: 600 11px var(--font-mono)`, `border-radius: 999px`) and `design.css`'s `.section-kicker` (9.5px mono uppercase).
   - Measured consequences on production:
     - `/insights`, `/paper`: `thead th` computes to **IBM Plex Mono, uppercase, 10.5–11px, letter-spacing 1.26–1.32px**, color `--dim` (contrast **3.72–3.99:1**).
     - `/screener`: `.seg button` computes to **11px IBM Plex Mono, `border-radius: 999px`** — the exact mono pill tab control the standards forbid. At 390px, `"Stock table"` wraps onto two lines inside a blue oval pill and the tab strip extends to `x=477` (`screener-390.png`).
     - Lazy route CSS loads *after* `ui.css`: `Sectors.tsx` imports `sectors.css`; `CustomScreener` imports `custom-screener.css`. `sectors.css:34` re-declares `.section-kicker` as mono uppercase (`ui.css` only wins font via the later `body .section-kicker` rule at line 1196, while losing `display: block` — computed `display: inline-block`). On `/sectors`, table headers compute to **9.5px mono uppercase**.
     - `design.css` / `insights.css` `.paper-tabs button` set `display: grid` and `border-radius: 9px`/`11px` (computed `9px` on `/paper`) over `ui.css` rules.
2. **Sedimentary overrides instead of deletion.** Total CSS weight in `frontend/src/` is over **20,000 lines** for the core sheets alone: `ui.css` **10,846 lines** (1,499 `body ...` selectors, 24 `!important`, 57 media queries, 61 `/* ---------- ... ---------- */` sections), `index.css` **2,986**, `design.css` **2,366**, `insights.css` **2,322**, `learn.css` **1,636**, plus page sheets (`custom-screener.css` 581, `BotBrain.css` 648, `sectors.css` 416). `ui.css` contains multiple generations of the same rule (`.seg button` at lines 730 and later blocks; `.ratio-info` repeatedly at 1693, 3221, 8820; `body .topbar` re-declared at 106 and 1161). When a rule loses, the response has been to append a `body`-scoped block rather than fix source order or delete the legacy rule. Where the append misses one property (`table-layout`, `display`, `overflow-x`), the page inherits a broken hybrid — e.g. `ui.css` changes `.mover-table table` to `table-layout: auto` while `index.css` keeps `.mover-table { overflow-x: hidden }`, **clipping the `CHANGE` column on mobile Insights** (`insights-390-more-open.png`).
3. **Eyebrows were re-skinned, not removed.** `ui.css:40-83` and `1196-1213` deliberately keep `.section-kicker`, `[class*='-kicker']`, `[class*='-eyebrow']`, and `.modal-eyebrow` in the layout (`display: block; margin-bottom: 6px; font-size: 11.5px`). Result: generic category labels still sit above headings that repeat them (`Bots` above `Bots · 31 Dec` in `AgentLeague.tsx:1469-1470`; `Monthly` above `By month` at 926-927; `Weekly` above `By week` at 937-938; `Sector leaderboard` above `Every basket, ranked` in `Sectors.tsx:365-366`; `Learn path` audience kickers `FIRST 2–3 WEEKS` still render **10px mono uppercase in blue** in `LearnHome.tsx:156`, confirmed in `learn-1440.png`).
4. **Fake precision and telemetry theatre replace the actual task.** `/insights` hides its `<h1>` (`sr-only`) and leads with a semicircular speedometer (`MarketToday.tsx` `MoodGauge`) for a count-up `"58 /100 mood score"` and slogan `"Markets are leaning positive"` while its own breadth row shows **65 declining vs 52 advancing** and lede says news is slightly negative. `/stock/RELIANCE` default `Overview` tab leads its right rail with **"Ratings & verdict"** containing 2 rainbow gauges + 3 score cards with **five conflicting buy/sell ratings at once** (`Sell`, `Strong buy`, `Sell`, `Strong Sell`, `Hold`). A global moving marquee (`ticker-scroll 64s` reinstated at `ui.css:338`) runs under the masthead on every page, clipping symbols and prices mid-glyph at both edges (`IBANK`, `-0.1` in every screenshot).
5. **Context leakage and vocabulary collisions are systemic.**
   - `StatusBanner.tsx:17-35` (conditional; not triggered during capture because live mode was active, so `statusBanner: null` in metrics) renders `"Backend reachable over REST — polling every 4s. WebSocket stream unavailable (deployed frontends proxy REST only)."` or `"Index and signal figures in it are simulated..."` as a strip between topbar and ticker on any fallback. `Ticker.tsx:28` adds an uppercase mono `SNAPSHOT · ...` stamp.
   - `Stock.tsx:1304` prints `"1Y - real NSE - IST"` (why "real"?); `Stock.tsx:1413` `"The data relay did not return a rating"`; `Stock.tsx:1548-1549` `"Runs a small automation that fetches real fundamentals... publishes it for everyone... nightly coverage batch"`; `Sectors.tsx:453` empty state tells end users to run `npx tsx scripts/ci/sector-analysis.ts`; `LearnHome.tsx:69` `"Progress stays in this browser."`; `AgentLeague.tsx` / `LearnHome.tsx` expose internal bot numbers (`Agent 10` pill at `paper-1440.png`) and strategy/strategy-count trivia (`"eight strategies"` in `Dashboard.tsx:326` and `Stock.tsx:1503`).
   - The word **"Insights"** means three different things: top-level Market Insights (topbar link `"Insights"`), a Screener tab (`"Insights"` → `InsightBoard`), and the Stock Insights tab (`"Insights"`). `Stock.tsx` also has `"Explore research"` holding six more tabs including `"AI Analyst"`.
   - CONTEXT.md says **Stock Insights** avoids *"Buy/sell recommendation, AI verdict"*, yet `StockInsights.tsx:248` heading is literally **"What to do with {companyName}"**, with a `.insight-call` box titled `"The read"` recommending `"Constructive · buy on dips"`, `"Accumulate gradually"`, `"Reduce / stay away"`, `"Hold · wait for confirmation"` (`StockInsights.tsx:31-93`), and `reasons` printing `"buy zone X to Y, target Z, stop W"` (line 214). This contradicts the domain model and the global footer disclaimer on the same page.
6. **Mobile chrome and floating UI crowd out or cover content.**
   - On 390px non-home pages, `.topbar` wraps into three rows (nav row 1, `Paper Trades More` row 2, search row 3) and stays `position: sticky; top: 0` at **172px tall** (20.4% of an 844px viewport). Below it, a 34px marquee runs.
   - On `/stock/RELIANCE` scrolled at 390px, `.stock-sticky-bar` (`position: fixed`, 85px tall) pins directly below at `top: 172px` → **257px (30.5% of screen height)** of stacked sticky bars, with its section nav clipping `"Compa..."` (`stock-390-scrolled.png`).
   - `.dash-jump` on `/insights` is sticky with hardcoded `top: 62px` / media `top: 118px` (`insights.css`) instead of measured `--topbar-h`, so on mobile it sticks *behind* the 172px topbar (z-index 40 vs 50), and on desktop leaves a 10px peek-through gap under the 52px topbar while using `backdrop-filter: blur(10px)`.
   - Four of seven routes fail horizontal-fit at 390px (`document.documentElement.scrollWidth > innerWidth`): `/insights` (scrollW 458, `CHANGE` column cut off by `overflow-x: hidden`), `/screener` (477, `.seg` tabs cut), `/sectors` (402, `.sec-edge-table` sticks out), `/paper` (604 — 214px overflow, `paper-390.png`).
   - The fixed cobalt `.ask-fab` (55px desktop, 48px mobile) **covers live numbers and buttons**: `SBILIFE` loser return (`insights-1440.png`), HDFCBANK `Market cap` (`screener-1440.png`), `See trades` button (`paper-1440.png`), and footer link `About` (`home-390.png`).

### `npm run ui:smells` summary (319 advisory hits across 336 files)

What matters on actual screens vs. false positives:

- **Actionable UI tells:**
  - Emoji / symbols: `LearnChapter.tsx:169` `★ Bookmarked` / `☆ Bookmark`; `LearnModule.tsx:94` `★` bookmark dot; `Paper.tsx:493, 760, 899` `{label} ↗` link glyphs. (`learn.css:1046` `'☐'` is a checkbox pseudo-element; `concallMine.ts` hits are transcript bullet-parsing regexes — ignore.)
  - Arrow icons in controls/links: `CustomScreener.tsx:633` `'High → low'` / `'Low → high'`; `PatternPlan.tsx:51,77` `'Pattern detail →'`, `'All patterns →'`; `SectorNews.tsx:404`; `WatchlistPeek.tsx:147` `'Open full watchlist →'`; `Sectors.tsx` `arrowFor()` (`lib/sectorAnalysis.ts:205-207` returning `↗`/`→`/`↓`/`↘` rendered beside sector names in `.sec-row-name`, visible in `sectors-1440.png`). Plus code copy strings with `→` (`LearnHome.tsx:98,178,272`, path chains line 163). Ignore `ai.ts` arithmetic derivations (`P/E ... → PEG`) and `learn/modules/business.ts` financial flow equations (`Depreciation → EBIT`), where `→` expresses causal/numeric derivation in prose.
  - Motion: `ui.css:338` reinstates `ticker-scroll 120s linear infinite` (inline `64s` on production); `index.css:335, 657, 725, 1051` marquee and `fade-up` (`.reveal` is applied to Stock chart and panels in `Stock.tsx:1297, 1356` — verify still disabled or remove class). Shimmer/pulse in `design.css` and `index.css` mostly targets skeletons, which is loading state (acceptable), but remove `.reveal` entrance animations on content.
  - Backdrop blur: `design.css:27,766`, `index.css:131` are overridden on `.topbar` by `ui.css`, but `insights.css:2241` `.dash-jump` still uses `backdrop-filter: blur(10px)` on a sticky rail (glass over scrolling text).
  - Uppercase rules (171): mostly overridden by `body` rules in `ui.css` for label classes, but **not** for `thead th` (beaten by `index.css` load order) and `.learn-path-audience` (confirmed 10px mono uppercase on `/learn`). Smallest offenders on audited screens: `rg-title` 9px (`Technicals`, `Analyst rating`), legal badges 9.5px, table headers 8.5–10.5px.
  - Gradients (52): visible ones that survive `ui.css` include rainbow rating gauge arcs (`RatingGauge` red-grey-teal arcs in `stock-1440.png`) and `.GlobalLens.css:104` / `OverallScore.css:206` color ramps (`--down → --amber → --up`).

---

## 2. What already works and must be preserved

1. **Domain vocabulary and structure from `CONTEXT.md` (keep the terms, fix violations of them):**
   - Keep: **Market Insights**, **Stock Insights**, **Overview**, **Analysis detail**, **Peer** (avoid "competitor" unless verified — currently leaked in `Stock.tsx:1548` `"industry competitors"` and `CompetitionPanel` naming), **Strength**, **Watch-out**, **Model check**, **Paper Trades**, **Agent league**, **Backtesting**, **Bots tab** (avoid `Bot Brain` for per-bot P&L — CONTEXT explicitly warns), **Learn course**, **Learning path**, **Module**, **Chapter**, **Check yourself**, **Glossary term**.
   - Keep `Topbar.tsx` `itemActive()` URL conventions and deep links (bookmarked URLs must keep working even when labels are renamed).
2. **Routes and URL state:**
   - `/`, `/insights` (plus section hash anchors `#movers`, `#flows`, `#insights`, `#news`, `#signals`, `#global`, `#macro` — `Dashboard.tsx` restores scroll on Back), `/screener` with `?view=custom|scores|insights|shifts|breakout|live`, `/stock/:symbol` with `?tab=` / tab state and `#overview-*` anchors, `/sectors`, `/sector/:slug`, `/paper?tab=paper|brain|...` (`itemActive` supports `?tab=paper`, `?tab=live`, `?tab=brain`; Paper internal tabs use `trades`, `week`, `today`, `brain`, `bots`, `longterm`, `legacy` — keep backward-compatible aliases), `/learn`, `/learn/glossary`, `/learn/:moduleSlug`, `/learn/:moduleSlug/:chapterSlug`, plus `/watchlist`, `/compare`, `/technical-charts`, `/data-health`, `/asset/:symbol`, `/us`, `/about`, `/login`, `/signup`, `/profile`, `/kite-cli`.
   - Legacy hash URL promotion `/#/stock/...` → real path (`main.tsx:20-30` `promoteHashUrl`) — preserve.
   - Global search handling of `=`, `-`, `^` index/asset symbols (`StockSearch.tsx:191`) and brand aliases (`brandAliasesFor`) — preserve.
3. **Keyboard shortcuts and working keyboard logic:**
   - `Ctrl+K` / `Cmd+K` focuses and selects search from anywhere (`StockSearch.tsx:156-166`, verified working on production: `ctrlKFocus` → `INPUT.search-input`).
   - Search ArrowUp/ArrowDown wrap-around highlight, Enter navigation, Escape clear+blur (`StockSearch.tsx:178-201`) — logic works; only ARIA attributes are missing.
   - `CustomScreener` `QueryField` (`CustomScreener.tsx:207-288`) already has **proper combobox semantics** (`role="combobox"`, `aria-autocomplete="list"`, `aria-expanded`, `aria-controls`, `aria-activedescendant`, `aria-label`, options with `id` and `aria-selected`), arrow-key wrap, Backspace token deletion, and paste-to-parse of `"Market cap > 1000 AND ROE > 15"`. This is the model to copy into `StockSearch` — just remove the Tab-key hijack.
4. **Interaction/a11y foundations that are right:**
   - Global skip link (`App.tsx:75` `<a className="skip-link" href="#main">`) and `<main id="main">`.
   - `StockStickyBar.tsx:37-54` measures `.topbar` height with `ResizeObserver` into `--topbar-h` and computes `--stock-sticky-h` — the correct mechanism that `.dash-jump` should also use.
   - `Modal.tsx` sets `role="dialog"`, `aria-modal="true"`, `aria-labelledby`, focuses panel on open, closes on Escape and backdrop mousedown, and locks body scroll. (Needs focus trap and focus restore added.)
   - `AskChat.tsx` sets `role="dialog"` + `aria-labelledby`, focuses input on open, restores focus to FAB on Escape (`close(true)`), uses `role="log" aria-live="polite"` for messages and `role="alert"` for errors. Keep these.
   - `InfoTip.tsx` supports `:focus-within` as well as `:hover` (`design.css:1665-1666`), so keyboard focus can reveal tooltips. Keep focus support; fix target size and touch behavior.
   - Reduced-motion baseline: `ui.css:344` disables ticker animation under `prefers-reduced-motion` and `ui.css:1220` sets `animation-duration: 0.01ms !important` globally; `MarketToday.tsx:60` also checks `matchMedia('(prefers-reduced-motion: reduce)')` before counting up.
   - Keyboard toggles already using `aria-pressed`: Learn path filter buttons, bookmark button, mark-as-read button, Paper `Recent/All dates` and `This day/Overall P&L` groups (`role="group" aria-label=...` — good pattern).
   - Visual foundation that reads human: the 5-column hairline index band idea on Sectors (`ui.css:764-778` flattened `sec-stats` with top/bottom rules instead of 5 cards — once the rainbow count colors are fixed), the hairline row-separated section headers on Insights (`DashSection` `h2` + single note, `ui.css` `.dash-jump` text links rather than pill chips), the flat cobalt primary button (`ui.css:418-420` — remove gradient at `index.css:154` / `design.css:40` that comes later), and the single cobalt accent (`--accent` contrast 6.13:1 on `--bg` / 6.69:1 on `--panel`, passes AA).

---

## 3. Prioritized findings

Contrast ratios below were computed from live computed `rgb()` values (WCAG relative luminance). Key tokens: `--text` 16.63:1 on `--bg`, `--muted` 6.81–7.43:1, **`--dim` (`rgb(120,128,140)`) 3.66:1 on `--bg` and 3.99:1 on `--panel` (fails 4.5:1 AA)**, `--accent` 6.13–6.69:1, `--up` 4.70:1 on `--bg` (5.13:1 on `--panel`), `--down` 5.47:1 on `--bg`.

| Priority | Screen | Component / selector | Observed evidence (screenshot viewport + code line/class) | User harm | Concrete fix (remove / rewrite / restructure) |
| --- | --- | --- | --- | --- | --- |
| **P0** | Global (all) | CSS load order: `main.tsx:4,6-9` vs `App.tsx:14-17` | Production `index-DlqDU1Qb.css` emits `ui.css` *before* `index.css`/`design.css`. `thead th` computes IBM Plex Mono uppercase 10.5px ls 1.26px on `/insights` (`insights-1440.png` `COMPANY LAST CHANGE`), 11px ls 1.32px on `/paper`, 9.5px mono uppercase on `/sectors`. `.seg button` computes mono 11px `border-radius: 999px` on `/screener`. | The documented design system is not what renders. Every new `ui.css` rule of equal specificity silently loses; devs add more `!important`/`body` patches. | Move all global CSS imports out of `App.tsx` into `main.tsx` **above** `import App from './App'` in order `fonts-face.css` → `index.css` → `design.css` → page global sheets → `ui.css` **last**. Remove `ui.css` from `App.tsx` and the duplicate at `main.tsx:9`. Longer term: stop importing `index.css`/`design.css` globally once rules are migrated/deleted. |
| **P0** | `/stock/:symbol` (Stock Insights tab) | `StockInsights.tsx` `actionOf()` (31-93), `.insight-call` (248-269), `reasons` (214) | `<h2>What to do with {companyName}</h2>` with `"The read"` badge + verdicts `"Constructive · buy on dips"`, `"Accumulate gradually"`, `"Reduce / stay away"`, and copy `"buy zone X to Y, target Z, stop W"`, `"Use pullbacks rather than chasing the current price."` | Direct buy/sell/entry-timing advice on a page whose `CONTEXT.md` explicitly says **Stock Insights Avoid: Buy/sell recommendation, AI verdict**, while footer says "not investment advice". Regulatory and trust risk. | Rewrite heading to company name or `Stock insights` (CONTEXT term); delete `.insight-call` "The read" call box and `actionOf()` advice strings. Render CONTEXT sections: what the company does, **Strengths** (evidence-backed), **Watch-outs**, recent context, and links to **Analysis detail**. Remove `"buy zone/target/stop"` imperative phrasing (show levels factually as "recent range / moving averages" if kept). |
| **P0** | Mobile shell (all non-home) | `.topbar` (`ui.css:233-265`), `StockStickyBar.tsx`, `.dash-jump` | At 390px `.topbar` is `position: sticky` at **172px height** (nav wraps onto 2 rows via `.nav { flex-wrap: wrap }` + `overflow: visible` from `body .topbar .nav` line 263 + search row 3). On Stock scrolled (`stock-390-scrolled.png`) `.stock-sticky-bar` (85px) sits at `top: 172px` → **257px of sticky bars**. `Ctrl K` badge still visible on touch (`paper-390.png`, `learn-390.png`). `.dash-jump` sticks at hardcoded `top: 62px`/`118px` behind topbar. | 20–30% of phone screen permanently gone to chrome; sticky section nav hidden behind topbar on Insights; content compressed and covered. | On `<768px`: do **not** make the multi-row topbar sticky — make only a compact 48px masthead row sticky (`position: sticky` on a slim bar containing menu button + wordmark + search icon), let nav links sit in a single horizontally scrollable non-wrapping row (`flex-wrap: nowrap; overflow-x: auto`) or inside the More/menu sheet, and hide `.search-kbd` on coarse pointers (`@media (pointer: coarse)` or `max-width: 768px`, not just `max-width: 720px` on hero). Hide ticker on scroll or remove entirely. Bind all sticky offsets to `--topbar-h`. |
| **P0** | Global (all) | `Ticker.tsx` + `ui.css:308-363` `.ticker-track` | Marquee animates `ticker-scroll 64s` (measured `anim: ticker-scroll 64s`, height 37px desktop / 34px mobile) on every page. Left/right items cut mid-symbol/mid-price (`IBANK`, `-0.1` in all screenshots). `Ticker.tsx:12-18` duplicates sequence. | Perpetual motion in peripheral vision on every screen — primary vestibular distraction, forbidden by deslop skill ("No marquees"). | Remove `Ticker` from `App.tsx` (or replace with a **static, non-scrolling** compact Nifty/Sensex strip on Home/Insights only with `as of` timestamp). Delete `.ticker-track` animation and `.ticker-stamp`. Index quotes already exist in `MarketIndices` and `MarketToday` — deleting ticker removes 3x duplication. |
| **P0** | `/screener` | `.seg` tabs + `.cs-builder` + `.cs-presets` above `.cs-results` | `screener-1440.png`: results table starts at y≈575 — only **2.5 rows** visible in 900px. `screener-390.png`: `.seg` extends to x=477 with `"Stock table"` blue oval wrapping 2 lines and `"Correction & breako"` clipped; results rows start **below 844px** (only `"1593 matches"` header at y≈815). | Users come to see and scan stocks; they see a query DSL manual, 7 preset pills, save form, and 2 rows (0 on mobile). | Keep `<h1>` + tabs (as sentence-case underline tabs, fix `.seg` or use `.tabs`), collapse builder into a **single-row inline filter bar** (query input ~48px tall + `Save` icon/text button on right, presets as 3–4 plain text links or a `<select>`/menu, advanced query help behind `?` InfoTip). Remove instruction paragraph `.cs-query-hint` (or show contextually on focus only), remove `.cs-summary` `"No conditions"` and duplicate right-side `"1593 stocks"` hint. Show ≥12 table rows above the fold at 1440×900 and ≥5 on 390×844. |
| **P0** | Mobile horizontal fit | `/insights`, `/screener`, `/sectors`, `/paper` | Measured at 390px: `/insights` `scrollWidth` **458** vs 390 (`CHANGE` column cut by `.mover-table { overflow-x: hidden }` — `insights-390-more-open.png`); `/screener` **477** (`.seg` right=477, `.cs-table` right=666); `/sectors` **402** (`.sec-edge-table` right=402); `/paper` **604** (tabs to x=612, `Overall P&L` clipped in `paper-390.png`). | Users must pan sideways to read basic columns or hit controls; clipped numbers cannot be read at all on Insights. | Add `overflow-x: auto` on `.mover-table` (remove `overflow-x: hidden`), make `.seg`/`.tabs` horizontally scrollable single-row (`flex-wrap: nowrap; overflow-x: auto; max-width: 100%`, buttons `white-space: nowrap`) instead of wrapping or overflowing page, wrap `.sec-edge-table` in `.table-wrap` with `overflow-x: auto`, give `.content`, `.main`, `main` `min-width: 0` so flex/grid children cannot expand page width. |
| **P0** | Global floating chat | `AskChat.tsx` `.ask-fab` (`role="dialog"` panel) | 55px fixed circle at bottom-right (48px on mobile). Visually overlaps `SBILIFE` return (`insights-1440.png`), HDFCBANK market cap (`screener-1440.png`), `See trades` button (`paper-1440.png`), and footer `About` (`home-390.png`). | Blocks reading exact figures and clicking buttons/links — especially last table column. | Make Ask an explicit **topbar button** (`Ask` text link next to `More`, opens docked side panel or modal) rather than a persistent floating bubble over data. If FAB is kept short-term, add bottom/right safe-area padding to tables and footer and auto-hide FAB when `.ask-panel` is open or footer is intersecting (IntersectionObserver). Remove `See all trades · 30` dot-count CTA styling overlap. |
| **P1** | `/stock/RELIANCE` (default Overview) | `.stock-header`, `.stock-tags`, `.basis-notice`, `.tabs`, right `.panel` `"Ratings & verdict"`, `RatingGauge` + `OverviewScores` | `stock-1440.png`: 4 outlined tag chips (`RELIANCE`, `Large cap`, `Energy`, `NSE`) + watchlist button; 2-line accounting lecture banner repeating `"Consolidated accounts: Consolidated accounts are..."` (`BasisNotice`); 16 tiny chart toolbar buttons (10px font); right rail has 2 rainbow gauges with **9px mono uppercase** `rg-title` (`TECHNICALS`, `ANALYST RATING`), showing **Sell** vs **Strong buy**, plus 3 bordered `overview-score-card`s (**Sell 40**, **Strong Sell 23**, **Hold 45**), `Graham number` box, and `1 buy 3 neutral 8 sell` pills — **109 boxed elements, 42 nested pairs, max depth 3, 367 text nodes <11px**. | Five contradictory buy/sell verdicts and 3+ dials before telling user what the company does. Violates CONTEXT ("Overview... not every detailed ratio", avoid buy/sell verdict framing) and looks like an LLM quant-scorecard template. | Put watchlist as a plain button next to company title; render `Large cap · Energy · NSE` as one plain muted sentence (no chips). Collapse `BasisNotice` into an InfoTip next to the `Consolidated` segmented control (fix duplicated `"Consolidated accounts:"` colon string). Default stock landing tab should lead with **Overview**: price history (wide, ~66%) + concise company brief & key ratios beside/below; move `"Ratings & verdict"` panel off Overview top (or reduce to one muted model-check summary row under Analysis detail). Remove rainbow gauge fills, `rg-title` 9px mono labels, and `/100` score boxes (or keep one clear model-check list in Analysis detail). |
| **P1** | `/insights` | `Dashboard.tsx:240` `h1.sr-only`, `MarketToday.tsx` `.mks`, `.dash-jump`, `.movers-panel` | `insights-1440.png`: visible heading is `h2` slogan `"Markets are leaning positive"` (h1 sr-only); giant 240px-wide speedometer gauge with 900ms count-up score (`58 /100 mood score`); 6 clickable `mks-brief-item` cells jump to the **exact same anchors** as the 7-button `.dash-jump` bar right below (`DASH_SECTIONS`); `"Market today · Fri, 01 Jan · as of Today, 15:30 IST"` redundant stamp; `"6 good · 13 bad"` news; `SJS` symbol colored green (`MarketToday.tsx:390` `.up` on symbol/score); note `"Top five gainers and losers plus 18 tracked sectors from the live tape."` On 390 (`insights-390.png`) only gauge + 3 indices visible in 844px — **zero stocks above fold**, and score jumped to `60` on reload while lede said `58 of 123` vs `58 + 3 + 65` breadth. | Page leads with pseudo-scientific mood dial instead of market leaders/laggards; two redundant nav bars; contradictory numbers without explanation. | Make `<h1>Market Insights</h1>` **visible** (26–28px) with one factual timestamped subtitle (`NSE close · 31 Dec 2026, 15:30 IST` from data timestamp, not browser date). Replace `MoodGauge` speedometer with a compact top summary strip: Nifty/Sensex/BankNifty figures + breadth bar (`adv`/`flat`/`dec` counts) + one factual breadth sentence. **Delete** count-up `useMoodScore`, dial, and 6 `mks-brief` buttons (their jump targets duplicate `.dash-jump`). Keep single `.dash-jump` as non-sticky or properly sticky text links bound to `--topbar-h`. Make Movers tables lead above fold (≥10 rows visible desktop, 4+ mobile) with `table-layout: fixed` and `overflow-x: auto`. Remove `.up` on `topPick.symbol`, `"Big money"` → `FII / DII flows`, `"What big investors did"` → `Institutional flows`, `"Open one for the full story"` → plain link `"Open screener"`. |
| **P1** | `/sectors` | `Sectors.tsx` `.sec-hero`, `.sec-stat` band, `QuadrantBoard` `.sec-board`/`.sec-col`, `RrgChart`, `EdgePanel`, `Leaderboard` | `sectors-1440.png`: slogan h1 `"See where the market is moving"` + blurb claiming you can `"see a sector turn before the headline does"`; NIFTY box repeats price; 5-stat band colors counts rainbow green/blue/amber/red (`--up`, `--accent`, `--amber`, `--down`) — note `.sec-stat-value.info` blue and `.warn` amber; **same 4 quadrants have three different names**: stat band `Leading/Improving/Weakening/Lagging`, column cards `Money flowing in / Building strength / Losing momentum / Underperforming`, RRG legend short names; 4-column kanban `.sec-col` cards containing nested `.sec-row` boxes with `↗`/`↑`/`↓`/`↘` arrows and mono 10.5px `Score 96 Mom +89` lines (`sec-row-meta` mono); **343 text elements <11px**; RRG dots are hover-only `<circle><title>` with no click or keyboard handler (`Sectors.tsx:190-213`); `Leaderboard` `<tr role="button" tabIndex={0}>` with kicker `"Sector leaderboard"` above `Every basket, ranked`, 12 columns. | Repetitive representations of the same ~38 sectors in 6 stacked layouts; inconsistent terminology makes user relearn labels between adjacent sections; kanban pushes sortable table below y≈3000. | Rewrite h1 to `Sector rotation` (or `Sectors`) + one sentence stating universe, equal-weight basis and close date. Use one canonical label per quadrant everywhere (`Leading`, `Improving`, `Weakening`, `Lagging`). Color quadrant counts with `--text` (only % changes get `--up`/`--down`). Remove arrows from sector names (`arrowFor` in buttons) and change `.sec-row-meta` labels to Archivo (`tabular-nums` on numbers). Replace 4 kanban card columns with **one sortable sector table above the fold** (groupable by quadrant) + RRG as an optional toggle/view beside or directly below; make RRG points focusable `<g tabIndex={0} role="button">` with visible tooltip/click navigation to `/sector/:slug`. Drop or fold `EdgePanel` `"Bot Brain ledger"` into Paper/Backtesting link; delete `section-kicker` spans and `"How the score is built"` 4-card panel (move formula into a `<details>` Method note). Remove raw hex `#d97706` (`Sectors.tsx:103`) and tinted quadrant `<rect>` washes. Delete CLI command in missing-data empty state (`Sectors.tsx:453` → `"Sector analysis has not been published yet. Please try again later."`). |
| **P1** | `/paper` | `Paper.tsx` `.paper-hero`, `.paper-tabs`, `TAB_PURPOSE`; `AgentLeague.tsx` `.pt-sessions`, `.pt-summary`, `.pt-bots` | `paper-1440.png`: big white bordered hero box containing h1 + verbose tab-purpose sentence and green pill `"No real money. No orders sent to an exchange."` (also repeated in default `TAB_PURPOSE` and footer `DISCLAIMER` = 3x). Tabs: page `Paper Trades` has tab 1 `Paper Trades`, plus `Today's trades` and `Bots` (three overlapping per-bot P&L views). Then `Session` label + 2 segmented pill groups + date cards with blue `Thu` weekday labels and red/green P&L. `.pt-summary` kicker `"Selected session · closed"` (or lowercase `'live'` at `AgentLeague.tsx:1411`), dot-soup line wrapping with orphan trailing `·` (`6W / 9L ·` / `published 187m ago` at 9.5px), nested `pt-summary-chart` box. 4 KPI cells color the **bot name** green/red (`<b className={cls(best?.dayPnl)}>{best.name}</b>` line 1446/1451) while P&L is tiny gray below. Bot rows show blue `"Agent 10"` pill (`9px` font!) and repeat strategy name in subtitle. Kicker `Bots` above `Bots · 31 Dec`. FAB covers `See trades` button. | Unclear tab IA; disclaimer noise; inverted hierarchy (labels colored, data tiny); internal agent numbering and jargon (`cap -₹200 · inside the 2% rule`, `8 red · 3 flat`). | Replace bordered `.paper-hero` panel with flat header: `<h1>Paper Trades</h1>` (Archivo, not `.sym` mono class) + one line `"Simulated NSE sessions. Virtual capital, no exchange orders."` Delete `.paper-safety` pill and shorten `TAB_PURPOSE` to ≤8-word factual labels or remove when tab label is self-explanatory. Consolidate tabs to CONTEXT set: **Agent league** (default, `?tab=paper` alias for history), **Backtesting** (`week`), **Bots** (`bots` per-bot multi-session comparison; fold `today` into Agent league's session selector or keep alias), **Learnings** (rename `Bot Brain` tab label to `"Learnings"` while keeping `?tab=brain` route param), **Long term** (only if retained — clarify scope). Convert `.pt-session-list` from `role="tablist"` of 30+ tabbable multi-stat buttons into a single `<select>` date picker or `role="listbox"` with roving tabindex. Remove `Bots` kicker and `"Agent 10"` pill (`AgentLeague` rows ranked 1..14 already have `#`). Apply `up`/`down` color to the **P&L number** (large), keep bot/strategy name `--text` (dark, 13–14px). Split dot-soup into 3 clean meta items with no trailing separators; remove `pt-summary-chart` inner border box. |
| **P1** | `/learn` | `LearnHome.tsx` hero `.learn-status`, `.learn-hero-stats`, `.learn-search`, `.learn-path-card`, `.learn-module-card` | `learn-1440.png` and `learn-390.png`: `"Progress stays in this browser."` in lead; 4 pill chips for course stats (`89 chapters`, `15h 10m of lessons`, `267 checks`, `350 glossary terms` — wrap leaving orphan on mobile); `0 /89` huge `0` + green `"Keep going"` badge (`learn-level beginner`) when user has done **nothing**; mono text `chapters passed · 0 skimmed (marked read)`; blue primary button with **underlined white text** (`Start · Why prices move`); bordered `.learn-search` panel wrapping a bordered input (`div.learn-search > input` nested boxes); prescriptive h2 `"Pick a path, not a random chapter"`; path cards have **10px mono uppercase blue eyebrows** (`FIRST 2–3 WEEKS`, `.learn-path-audience`) + module chains joined by `' → '` arrows wrapping in bold paragraphs + `Filter modules` button that filters module cards >1200px below without scrolling or `aria-live` announcement; 11 identical `.learn-module-card` cards below each with number, level pill, blurb, outcome, 3 meta counts, progress bar, passed/skimmed counts and arrow link. | Course looks like a SaaS marketing page + badge gamification rather than a calm curriculum; "Keep going" at 0 progress is fake state; filter action appears broken because result list is off-screen. | Make hero two-column typographic header (no outer card): left `<h1>Learn</h1>` (or `Learn the market`) + one plain sentence (`An Indian equities course from price formation to risk and backtests.`), Continue/Start button as primary action (remove text underline on `.btn` — set `text-decoration: none` on `a.btn`, fix `.learn-primary`). Remove `Keep going` badge and course-count pills (or show course size once as plain muted text `11 modules · 89 chapters`). For returning users only (`done > 0` or `skimmed > 0`), show compact progress text + bar + Continue button inline (not a boxed sidebar card). Put chapter search in hero directly under lead without wrapper panel border. Replace `"Pick a path..."` h2 with `"Learning paths"`; delete `.learn-path-audience` eyebrows and `→` module chains (list 3–4 module links as clean comma list or simple ordered mini-list); rename `"Filter modules"` to `"Show in course list"` and scroll/focus the module heading (`scrollIntoView` respecting reduced motion) or filter inline, with `aria-live="polite"` count. Replace 11-card grid with a **ruled course list table** (one row per module: index, title + outcome snippet, level text, chapters/min, progress bar + link) — denser, scannable, zero cards. |
| **P1** | Global search | `StockSearch.tsx:204-245` `.search-input`, `.search-kbd`, `.search-results` | Production probe after Ctrl+K and typing `REL`: `role="listbox"` with 12 `role="option"` items renders, while input has `role: null`, `aria-expanded: null`, `aria-controls: null`, `aria-activedescendant: null`, `aria-label: null` (`inputsNoLabel` on every page). Visually `placeholder="Search stocks, brands, crypto, gold, USD/INR…"` is clipped/collides with `Ctrl K` badge (`USD` touches box — every desktop screenshot). Search icon SVG invisible/overlapped in bar variant. `Ctrl K` shown on mobile touch screens. | Screen reader users get no combobox announcement and no active-option feedback; sighted users see overlapping placeholder text and irrelevant crypto mention on NSE equities terminal. | Add `role="combobox"`, `aria-autocomplete="list"`, `aria-expanded={open && q.trim().length > 0}`, `aria-controls` (id on `.search-results`), `aria-activedescendant` (id on highlighted option), and `aria-label="Search stocks and companies"`. Give options stable `id`s. Reserve right padding on input (`padding-right: 64px` desktop, `16px` when kbd hidden) and shorten bar placeholder to `"Search company or ticker…"` (drop crypto/gold/USD clutter). Hide `.search-kbd` below 1024px and on `(pointer: coarse)`; use platform-aware label (`⌘K` on Mac). |
| **P1** | Global menus & Modal | `Topbar.tsx` `ProfileMenu` (133) and `MoreMenu` (247-248), `Modal.tsx`, `BuyZoneIdeasModal` / `AgentLeague` modals using `eyebrow` | Production keyboard probe: More menu opened with Enter → `ArrowDown` leaves focus on `"More"` trigger (no menu item focused); Profile menu `role="menu"` similarly has no arrow navigation or initial focus. `MoreMenu` renders `<span className="nav-more-kicker">More tools</span>` inside `role="menu"`. `Modal.tsx` has `eyebrow?: string` prop (`AgentLeague.tsx:604,710` passes `"All bots · ..."`, `"Agent 10 · MACD"`), focuses panel on open, **no Tab focus trap, no focus restore to opener** on close. `Modal.tsx` `onClose` in effect deps (line 32) re-runs focus effect whenever parent inline closure re-renders. | `role="menu"` promises arrow-key menu behavior that does not exist (screen readers switch to forms/application mode and arrow keys do nothing). Modal Tab escapes behind backdrop; closing modal drops focus to `<body>`; inline `onClose` can steal focus back. | Simplest compliant fix for navigation menus: drop `role="menu"` / `role="menuitem"` and `aria-haspopup="menu"` — use `aria-haspopup="true"` (or `aria-expanded` disclosure button) with a plain `<div>` list of normal links/buttons, remove `"More tools"` kicker, and focus first item on open + return focus to trigger on Escape (native Tab order then works). If keeping `role="menu"`, implement roving `tabIndex`, ArrowUp/Down, Home/End, typeahead, initial focus on first item, and focus trigger on Escape. For `Modal`: implement Tab/Shift+Tab focus trap cycling focusable elements inside `panel.current`, store `document.activeElement` on open and restore `.focus()` on close, keep `onClose` in a `useRef` so effect only depends on `[open]`, and delete `eyebrow` prop (render context in title or subtitle). |
| **P1** | Tables across Insights, Screener, Sectors, Stock | `<tr onClick tabIndex={0} role="link">` / `role="button"` in `Dashboard.tsx:46-58`, `CustomScreener.tsx:663-674`, `Sectors.tsx:406-407` | Every visible row is a tab stop with `role="link"` or `role="button"` on a `<tr>` element. On CustomScreener default limit (25 rows), a keyboard user must press **Tab up to 25 times** to get past the table body. `role="link"`/`role="button"` overrides native `row` role, breaking table grid navigation in screen readers. Also CustomScreener `<th>` sort buttons lack `aria-sort` on `<th>`. | Destroys table semantics and creates 25+ tab-stop slog per table; Space on `role="link"` is non-standard. | Remove `role` and `tabIndex` and `onKeyDown` from `<tr>`. Put a real `<Link to={stockPath(symbol)}>` (or button for sector popup) inside the symbol/company `<td>` wrapping symbol + name. Keep row `onClick` for mouse convenience (ignoring clicks on links/buttons), styled cursor pointer. Add `aria-sort="ascending" | "descending"` to the active sort `<th>` in CustomScreener and InsightBoard. |
| **P1** | `CustomScreener` keyboard trap | `CustomScreener.tsx:267-271` and hint at 354-356 | `if ((event.key === 'Enter' || event.key === 'Tab') && showList && options[activeIndex]) { event.preventDefault(); pick(...); }` — **Tab is intercepted to select an option** whenever suggestions are open. | Keyboard users cannot Tab out of the query input while suggestions are open — violates WCAG 2.1.2 No Keyboard Trap; hint text even trains users into this non-standard behavior. | Remove `event.key === 'Tab'` branch (let Tab close the list and move focus naturally to the next control). Delete `"Tab or Enter selects. Keep picking from the list that pops in."` from `.cs-query-hint`; put brief `"Pick a ratio, operator and value"` label on input. Also fix `<tr>` tab stops and redundant sort button `"High → low"` (rename to `"Descending"`/`"Ascending"` or icon with `aria-label="Sort direction: descending"`). |
| **P1** | Contrast & tiny text | `--dim` token; `thead th`; `.panel-title .hint`; `.hint`; `rg-title`; `.sec-row-meta`; `legal-badge`; table heads on Stock | `--dim` = `rgb(120,128,140)` → **3.66:1 on `--bg`, 3.99:1 on `--panel`** (AA needs 4.5:1). Table heads, `.hint` (10–10.5px mono, 3.99:1 on Screener), `thead th` (3.72:1 on panel2 at 10.5px) all use `--dim`. Measured visible text nodes <11px: **367 on Stock desktop / 368 mobile**, **343 on Sectors**, **114 on Insights**, **102 on Paper** (e.g. `agent-feed-age` 9.5px, `.pt-bot-num` 9px, `rg-title` 9px, Stock table headers 8.5px, `home-index-market` **8px** NSE/BSE badges on Home). | Low-contrast microtext is hard to read even for normal-vision users on laptops/phones, fails WCAG AA, and recreates "terminal micro-label" aesthetic. | Darken `--dim` to at least `#5f6875` (verify ≥4.5:1 on both `--bg` `#f4f5f7` and `--panel` `#ffffff`; `--muted` is already 6.81:1 — consider using `--muted` for text and reserving `--dim` only for non-text borders/decoration). Enforce 11.5px minimum for table heads/captions and 12–13px for body/meta in **one** final stylesheet; delete per-component 8.5–10.5px font-size overrides instead of patching with `body`. Table heads sentence case Archivo 11.5px weight 600 `--muted`. |
| **P1** | `/learn` module & chapter pages (code) | `LearnModule.tsx:26-29,66,94-97`, `LearnChapter.tsx:120-170,188,214,236,272-285`, `learn.css:1046` | `LearnModule`: `<p className="learn-kicker">` breadcrumb; `.learn-project-k` `"Module project"` label above `h2`; `★` bookmark glyph; status text `"Quiz passed"` (CONTEXT: **Check yourself**, Avoid exam/score/certification framing). `LearnChapter`: kicker repeats `"Chapter {index+1} of {n}"` also repeated at line 162 in `.learn-article-meta`; `☆ Bookmark` / `★ Bookmarked` star glyphs; hardcoded `<h2>Remember these four lines</h2>` (line 188) and `"Answer all three correctly..."` (line 236) — **verified curriculum data contains chapters with 3 takeaways and quizzes with 1 or 2 questions** (89 quiz blocks checked: counts include 1, 2, 3; takeaways include 3, 4). Quiz choices are `<button aria-pressed>` toggle buttons instead of radio semantics. Footer note `"Read = skimmed. Passed = ..."` legend explaining buttons. | Factually wrong instructions on real chapters ("Answer all three" when 2 questions); gamified badge/quiz language contradicts CONTEXT; button labels need a decoder sentence. | Use real `<nav aria-label="Breadcrumb">` with `aria-current="page"` instead of `.learn-kicker`. Remove duplicate `"Chapter X of Y"` meta (keep once). Replace star glyphs with text `"Bookmark"` / `"Bookmarked"` (keep `aria-pressed`). Replace hardcoded headings/strings with `{chapter.takeaways.length}`-aware text (`"Key takeaways"` and `` `Answer all ${chapter.quiz.length} questions correctly to complete this chapter.` `` — or compute `"one question"`/`"both questions"`). Replace `"Quiz passed"` → `"Checks complete"` / `"Completed"`. Convert quiz choices to `<fieldset>` + `<input type="radio">` + `<label>` (native keyboard arrow support in group) or `role="radiogroup"` + `role="radio" aria-checked`. Replace bottom legend sentence with clear button labels (`"Mark as read (skimmed)"` → `"Read — undo"`). |
| **P2** | Global brand & wordmark | `Topbar.tsx:276-280`, `index.css:158-163`, `design.css:45` | `TA` mono 10px box (28px) next to `TRADE ALGO` in all-caps with blue `<em>ALGO</em>` (`brand-name em` color `--accent`), letter-spacing rules from `design.css` (`0.08em`, 13.5px) overriding `ui.css` `.brand-name` because `design.css` loads later. | All-caps two-tone startup wordmark + monogram box looks templated; header height computes 52px instead of `ui.css`'s 46px target. | Use simple sentence/title-case wordmark `TradeAlgo` (or `Trade Algo` single color `--text`, weight 700, 15px, no `em` blue span, no tracking). Drop boxed `TA` or keep 24px simple monogram. Lock topbar height explicitly after fixing CSS order and verify `--topbar-h` matches. |
| **P2** | Touch targets & pointer ergonomics | `.nav a` (39px desktop / 36px mobile), `.profile-button` (37px desktop / 34px mobile), `.search-input` bar (33px desktop / 31px mobile), `.home-chip` (31px), `ratio-info-btn` (**15×15px**), `.cs-saved-chip` `×`, `.pt-scroll` `‹ ›`, Stock chart toolbar buttons (10px font, <28px tall) | Measured: 20–38 interactive elements <40px height in above-fold sampling on every page (`under24` up to 20 on Stock — 15px InfoTips, footer 17–18px links, tiny toolbar buttons). `design.css` `.ratio-info-btn` is `width: 15px; height: 15px` italic mono `i`. Footer links 17–19px tall with narrow spacing. | Fails WCAG 2.5.8 (24px minimum target) on InfoTips (15px) and fails 40–44px touch comfort on nav, search, profile, chips, and mobile toolbar controls. | Set `ratio-info-btn` hit area to **32×32px** visual hit box (can draw 16px circle inside via pseudo-element or border with background-clip) so it never measures 15px; minimum 24px per WCAG 2.5.8 everywhere. Make nav links `min-height: 40px` (44px on mobile), search bar input `height: 38–40px`, profile button `40×40px`, chips `min-height: 32px` desktop / `40px` touch. Increase chart range controls (`1D 5D ...`) to ≥28px height with 11.5px Archivo labels and move `Reset`/`fullscreen` into icon buttons with `aria-label`. |
| **P2** | Home content & composition | `Home.tsx`, `MarketIndices.tsx`, `home.css` `.home-indices`, `.home-hero`, `.stock-search-hero`, `.home-chip` | `home-1440.png`: search-first front door is below a marquee AND a 5-index rounded bordered box (`border-radius: 12px`, `background: rgba(255,255,255,0.72)`) with **8px** `NSE` blue / `BSE` amber badges (amber used decoratively for exchange — violates amber=caution rule), 9.5px mono `"Market closed"` status with green glow dot (`box-shadow: 0 0 0 3px var(--up-soft)` — `marketOpen()` only checks Mon–Fri 9:15–15:30, so **says "Market open" on NSE public holidays**), hero `h1` 42px slogan `"Search any Indian stock."`, Google-style 62px **999px pill search with drop shadow and inset white highlight** (`home.css:59-69` — shadow on closed input, not floating results), 6 mono pill chips (wrap to orphan `ITC` on 390). From y≈470 to y≈900 is **completely empty gray space**. On 390 index strip cuts 3rd card cleanly at rounded border (`62,8...`) with no scroll affordance. | Reads like a consumer AI-search landing template + stock ticker bolted on; amber/green status theater; holiday-false "Market open"; half the screen is void. | Simplify `Home` into a purposeful research front door: flat hairline index band (remove rounded outer box, remove 8px NSE/BSE exchange badges or render plain muted `NSE` text without fill, fix `Market closed` copy to `"Closed · last close 31 Dec"` or use NSE holiday calendar, no glow dot, `tabular-nums` figures at 15–16px and % at 12.5px). Left-align hero in a content grid: h1 `"Search a company"` (28px, not 42px slogan with period), 52px search input with **4–6px radius** (`border-radius: var(--radius)`), shadow only on `.search-results` dropdown (`ui-standards` rule). Replace 6 mono pills with plain text quick links separated by hairlines or a short `"Popular searches:"` text row (no pill borders). Fill the void below the fold with useful real content: today's top 5 gainers/losers two-column table or a shortlist (reusing existing `useLive` data, no new card grids). |
| **P2** | Copy & label hygiene across screens | `Dashboard.tsx:120,299,313,326,337,345`, `MarketToday.tsx:368,405`, `Stock.tsx:97,1358,1503`, `LearnHome.tsx:69,87,98,140,287`, `Paper.tsx:647-652` | Examples: `"Open the sector rotation desk"` (terminal cosplay), `"Top ideas"` / `"Open one for the full story"`, `"What big investors did"` / `"Big money"`, `"6 good · 13 bad"` news labels, `"from eight strategies"` counts, tab `"AI Analyst"` (`Stock.tsx:97`) vs CONTEXT avoid AI verdict/prediction framing, `"Explore research"` containing `"Sector news"` tab label vs `CompanyNewsCard` openLabel `"Sector news"` even for company news (`Stock.tsx:1349`), `"industry competitors"` (`Stock.tsx:1548` vs CONTEXT `Peer`), footer `Footer.tsx:3-4` disclaimer + `"Paper trading is simulated..."` repeated everywhere, `LearnHome.tsx:287` 3-sentence disclaimer naming `"Zerodha Varsity"` and `"this terminal"`. | Jargon, hype and internal-count copy make UI feel generated and untrustworthy; repeated disclaimers and overlapping labels increase cognitive load. | Apply CONTEXT vocabulary strictly: rename nav `Insights` → `Market Insights` (fits if More moved to menu or secondary links consolidated), Stock tab `Insights` → `Stock insights`, screener tab `Insights` → `Insight scores` (or fold into `Score boards`), `Explore research` → `Analysis detail`, `AI Analyst` tab → `Model notes` / fold into `Analysis detail` (`AI Analyst` label avoided). Replace button explanations with verb labels (`"View sector breakdown"` or plain link `"All sectors"`). Use `"positive"`/`"negative"` instead of `"good"`/`"bad"`. Keep footer disclaimer to one short sentence (drop Zerodha Varsity competitor mention on Learn page and move rules caveat to relevant chapter sources). |
| **P2** | Focus-visible contrast & focus styles | `ui.css:894-900`, `home.css:71-81`, `ui.css` custom focus blocks | Global `a:focus-visible, button:focus-visible...` sets `outline: 2px solid var(--accent); outline-offset: 2px` (good: 6.13:1 on bg). However `.stock-search-hero` adds `box-shadow: 0 0 0 4px rgba(37,99,235,0.12)` glow, and some selectors override outline (e.g. `ui.css:4108 body .ask-panel .ask-input:focus-visible` — verify border/outline contrast). On cobalt primary buttons, a cobalt outline with 2px offset over white is fine, but adjacent cobalt backgrounds (active `.seg` buttons) reduce separation. | Focus indicator can vanish against same-color surfaces or tinted backgrounds in overridden components. | Standardize on a two-layer ring for all interactive elements: `outline: 2px solid var(--accent); outline-offset: 2px` (with `box-shadow: 0 0 0 4px var(--panel)` if placed on cobalt/dark surfaces), remove decorative glow rings, and audit overrides with `body ...` specificity. |

---

## 4. Remove first — before writing any new CSS

Following `deslop-ui` step 3 ("Removal is the work. Restyling comes second"), delete these from **markup/copy** first (do not merely hide with `display: none` in a new `ui.css` layer):

1. **Marquee & perpetual motion**
   - `<Ticker />` from `App.tsx` (and `Ticker.tsx`, `.ticker-track` `ticker-scroll` rule in `ui.css:335-353`, `.ticker-stamp`). Keep `prefers-reduced-motion` global rules.
   - `.reveal` / `reveal-1` classes on `Stock.tsx` panels/charts (`index.css:1051` `fade-up` entrance animations) and any fade-up on `news-item` for static content.
2. **Eyebrows, kickers and label prefixes above headings**
   - `ui.css:78-83` rule that keeps `[class*='-kicker']` / `[class*='-eyebrow']` displayed, and `Modal.tsx` `eyebrow` prop (delete callers in `AgentLeague.tsx:604,710`).
   - `AgentLeague.tsx` `<span className="section-kicker">` at lines 910, 926 (`Monthly`), 937 (`Weekly`), 952 (`Bots`), 1410 (`Selected session · closed` — move closed date info into timestamp line without label), 1469 (`Bots` directly above `Bots · ...`), 1590 (`Learning` above `What the bots learned`). Also `OverallBook` equivalents (lines ~910–953).
   - `Sectors.tsx:310` `"Bot Brain ledger"`, line 365 `"Sector leaderboard"` (above `Every basket, ranked`), and `section-kicker` above `EdgePanel`.
   - `StockInsights.tsx` `<span>The read</span>` inside `.insight-call`, and `.section-kicker` `"Key ratios"` / `"Company news"` where they duplicate the adjacent `h2`/`h3`.
   - `Topbar.tsx:248` `<span className="nav-more-kicker">More tools</span>` inside the More dropdown.
   - `LearnHome.tsx:156` `<span className="learn-path-audience">` eyebrows; `LearnModule.tsx:66` `"Module project"` span if redundant with project title (fold into `"Module project: {title}"` single `h2`).
3. **Fake badges, status pills and perpetual-state indicators**
   - `LearnHome.tsx:85` `<span className="learn-level beginner">Keep going</span>` (shown even at 0 progress).
   - `MarketIndices.tsx` `home-index-market` 8px NSE/BSE colored boxes (lines 97) and glowing green `home-indices-status` dot + halo (lines 108-111, `home.css:264-278`); replace with plain text session state if needed and holiday-aware logic.
   - `Stock.tsx:1188-1191` `.stock-tag` chips for `RELIANCE`, `Large cap`, `Energy`, `NSE` → plain muted text line.
   - `AgentLeague` `.pt-bot-num` blue `"Agent 10"` pills (9px).
   - `.seg` solid cobalt pill active style (`index.css:934` + `999px` radius) — convert to hairline underline tabs like `ui-standards` specifies.
4. **Context-leak sentences and internal build/data-source copy**
   - `StatusBanner.tsx:19` `"Backend reachable over REST — polling every 4s. WebSocket stream unavailable (deployed frontends proxy REST only)."` — replace with short non-technical state only when data is stale: `"Quotes delayed — showing last updated prices from {time}."` (Remove `ⓘ` symbol at line 16.)
   - `StatusBanner.tsx:27` `"Index and signal figures in it are simulated unless from real daily data"` — never show simulated index figures silently in production; label snapshot timestamp once (`Prices as of {date time} IST`) instead of explaining architecture.
   - `Ticker.tsx:28` `SNAPSHOT · ...` uppercase stamp (gone with ticker removal).
   - `Sectors.tsx:453` `Run npx tsx scripts/ci/sector-analysis.ts`.
   - `Stock.tsx:1304` `- real NSE - IST` → `"NSE · {range}"` (no "real"); `Stock.tsx:1413` `"The data relay did not return a rating..."` → `"Rating unavailable right now."`; `Stock.tsx:1547-1553` `"Runs a small automation... publishes it for everyone... nightly coverage batch"` → plain `"Request coverage for {symbol}. We will fetch public filings and fundamentals; this can take a few minutes."` (no automation/batch/relay vocabulary).
   - `Dashboard.tsx:259` `"from the live tape"`, `Dashboard.tsx:326` `"from eight strategies"`, `Stock.tsx:1503` `"eight strategies - latest first"`, `MarketToday.tsx:303-305` `"Market today · ... · as of Today..."` (use single `As of {dd Mmm, HH:mm} IST`).
   - `LearnHome.tsx:69` `"Progress stays in this browser."` → drop (or in privacy/about page say progress is saved on this device).
5. **Marketing slogans, cutesy headings, instructional blurbs and button explainers**
   - `Sectors.tsx:467` `"See where the market is moving"` + line 469-471 `"Capital moves in cycles... see a sector turn before the headline does."`; line 495 `"Four states, one cycle"`; line 506 `"The picture behind the table"` → use literal `"Relative rotation graph"`; line 524 `"No black box: ..."`.
   - `Dashboard.tsx` `MarketToday` `"Markets are leaning positive"` as page slogan, `/100 mood score` dial and `useMoodScore` count-up; `"What big investors did"` → `"Institutional flows"`; `"Top ideas"` → `"Screen leaders"` or `"Top rated companies"` with neutral note; line 299 `"Open one for the full story."`; line 120 `"Open the sector rotation desk"` → `"All sectors"`.
   - `MarketToday` all six `.mks-brief-item` jump buttons (`Movers`, `Sectors`, `Big money`, `Top ideas`, `News`, `Signals`) — redundant with `.dash-jump` immediately below.
   - `CustomScreener` `.cs-query-hint` instruction paragraph (`Type a ratio. ↑ ↓ move, Tab or Enter selects...`), `.cs-summary` `"No conditions"`, duplicate `<span className="hint">{rows.length} stocks</span>` next to `{results.length} matches` (`CustomScreener.tsx:607`).
   - `LearnHome` `"Pick a path, not a random chapter"` and path module chains with `' → '` separators (lines 160-165); `"skimmed (marked read)"` jargon parenthetical (line 87); bottom 3-line disclaimer naming `"Zerodha Varsity"` and `"this terminal"` (lines 286-290 — fold single sentence into global footer).
   - `LearnChapter.tsx:281-285` `"Read = skimmed. Passed = ..."` decoder sentence and `"Remember these four lines"` / `"Answer all three"` hardcoded counts.
   - `AgentLeague` hint `"Sorted by this session's P&L. Open a bot to see every trade it made."` (`AgentLeague.tsx:1471`) — keep sort in header `aria-sort`, drop click instructions.
   - `Stock.tsx` `BasisNotice` long paragraph under header (`basis-notice`) — move to InfoTip on `Consolidated` toggle and fix duplicated phrase `"Consolidated accounts: Consolidated accounts are..."`.
6. **Decorative arrows, stars and Unicode icons**
   - `LearnChapter.tsx:169` `☆`/`★` (keep plain text `"Bookmark"`/`"Saved"` or an SVG bookmark icon with `aria-hidden`), `LearnModule.tsx:94` `★`.
   - `Paper.tsx:493, 760, 899` `{...} ↗`; `LearnHome.tsx:98` `"Browse the glossary →"`, `:178` `"Start path →"`, `:272` `"Start module →"`/`"Review →"`/`Next · ... →`; `PatternPlan.tsx` arrows; `WatchlistPeek.tsx:147` arrow.
   - `CustomScreener.tsx:633` `"High → low"`/`"Low → high"` (use `"Descending"`/`"Ascending"`), `sectorAnalysis.ts` `arrowFor` glyphs next to sector names in `Sectors.tsx:67` (`↗`/`→`/`↓`/`↘`).
   - Keep legitimate arrows in prose derivations (`P/E → PEG`, `Depreciation → EBIT`), sort `↑`/`↓` indicators when paired with `aria-sort`, and RRG chart axis arrows.
7. **Nested card wrappers & duplicate containers**
   - Remove `.panel` border/background around pure tables where `.table-wrap` already draws border (`CustomScreener.tsx:599` `.panel.cs-results` wrapping `.table-wrap.cs-table-wrap`; `Sectors.tsx:362` `.panel.sec-leaderboard` wrapping `.table-wrap`; `Dashboard.tsx:301` `.panel` wrapping `TopPicks` table). One hairline container per table max — or no outer container, just row rules per `ui-standards` Tables spec.
   - Remove `.panel` outer wrapper on `Paper` `.paper-hero` (turn into flat `<header>` without box border), `Stock` `.chart-box` containing `QuickRatios` boxed grid (`div.chart-box > dl.quick-ratios-grid` — separate with one `1px` top rule, not boxed cells), `Stock` `.panel` → `.rating-gauge` / `.overview-score-card` nested boxes, `Sectors` `.sec-col` card → `.sec-row` boxed buttons, `Learn` `.learn-search` panel wrapping input border and `AgentLeague` `.pt-summary` → `.pt-summary-chart` bordered box.
   - Remove `Insights` `.dash-jump` glass blur (`insights.css` `backdrop-filter: blur(10px)`) and hardcoded sticky offsets.

---

## 5. Recommended above-the-fold composition (7 screens)

Shared chrome for **all** screens (replaces current 52px topbar + 37px marquee = 89px desktop and 172px topbar + 34px ticker = 206px mobile):

- **Desktop (1440×900):** Single masthead **48px** tall (`position: sticky; top: 0`, flat `--panel`, 1px bottom hairline, no blur):
  - Left (x=24..130): `TradeAlgo` wordmark (single color, 15px/700) linking to `/`.
  - Center-left nav on hairline with 2px active underline (40px tall links, 20px gap): `Market Insights` (`/insights`), `Screener`, `Sectors`, `Paper Trades` (`?tab=paper`), `Learn`. `More` disclosure holds secondary destinations (`Compare`, `Watchlist`, `Technical Charts`, `Backtesting` alias if desired, `Data health`, `About`). (Consolidates `Bot Brain` out of global nav — it lives as a Paper tab.)
  - Right: `Search stocks…` input (260px wide, 36px tall, `Ctrl K` hint hidden below 1180px width) + `Ask` text button + account icon button (36×36px) + static IST time (`12px mono`, hidden below 1280px).
  - **No ticker marquee, no StatusBanner in normal state.** StatusBanner only mounts for genuinely abnormal states (`offline` / stale snapshot older than last trading session), using human copy and 36px max height.
  - Content starts at **y = 72px** (`48px` masthead + `24px` top padding), max content width `1320px` centered with `24px` gutters (full `1440px` available for dense data tables).
- **Mobile (390×844):**
  - Single sticky row **52px** (`top: 0`): compact `TradeAlgo` wordmark + menu disclosure button (opens nav sheet, `aria-expanded`) + search icon button (expands full-width search overlay with autofocus, combobox ARIA) + Ask button.
  - Non-sticky secondary horizontal scroll strip (36px tall, `overflow-x: auto`, `flex-wrap: nowrap`) for the 5 primary links only if needed — or omit entirely and rely on the menu sheet. Total non-scrolling sticky chrome = **52px (6% of viewport)** instead of 172px (20%).
  - Page content starts at **y = 68px** (non-sticky strip) / `y = 64px` (no strip), giving ≥776px for real content on a 390×844 phone.

Below are the seven screen compositions inside that shared chrome (all proportions apply to the viewport's available height below the 48px desktop / 52px mobile masthead; no card grids, one accent, figures in mono).

### 5.1 Home (`/`)

Goal: search a company in 2 seconds, or immediately scan today's market leaders. No marketing void.

- **Zone A — Market tape summary (top ~16% desktop, ~13% mobile):** Full-width hairline-bounded band (`border-top`/`border-bottom`, no rounded outer box, no cards):
  - Five inline index items (`NIFTY 50`, `SENSEX`, `BANK NIFTY`, `NIFTY IT`, `MIDCAP 50`) in one 5-column grid on desktop (`repeat(5, 1fr)`, divided by vertical hairlines): row 1 name 12px `--muted` Archivo, row 2 price `16px mono 600 tabular` + `% change 12.5px mono` inline. Left status caption above band or far right cell: plain text `"Closed · 31 Dec 15:30 IST"` (no dot glow, no exchange chips, holiday-aware).
  - Mobile: 2-column or horizontal scroll with visible 40px peek of next item + thin scrollbar — better: show **NIFTY 50 and SENSEX only** side by side (`2` columns) and put sector indices on Market Insights; fits without clipping.
- **Zone B — Search & quick entry (~20% desktop, ~22% mobile):** Left-aligned two-column row on desktop (search column ~58%, right ~42% short orientation):
  - Left: `<h1>Search a company</h1>` (28px, not 42px), below it the **hero search input** (`height: 52px`, `border-radius: var(--radius)` 6px, 1px `--line2`, no box-shadow; `font-size: 16px`; placeholder `"Name, ticker or brand (e.g. Reliance, HDFC Bank)"`; dropdown results are the floating layer with shadow). Directly under input: plain text quick links `"Reliance · HDFC Bank · TCS · Infosys · SBI"` (text links with dot separators, **not pill borders**, `min-height: 36px` tap padding). Brand-alias search already works — leverage it.
  - Right (desktop only, muted small text): `"Or browse by sector, score, or paper strategies"` with 3 plain links to `/sectors`, `/screener`, `/paper`. On mobile omit Zone B right side.
- **Zone C — Today's market leaders (~64% remaining desktop height; starts around y=430 on mobile so top of table is visible in first screen):** A ruled section header `<h2>What moved today</h2>` + right-aligned text link `"Open Market Insights"`, then **two side-by-side tables on desktop (1fr 1fr split by a vertical hairline, one shared hairline top rule — not two boxed panels)**: `Top gainers` and `Top losers` (5 rows each, `Company / Last / Change` columns, sentence-case headers, `tabular-nums` mono figures, rows `36px` tall so all 5 rows fit above y=880). On mobile: a single 3-column table with a small segmented text toggle `Gainers | Losers` (not pills, simple underline tabs) showing 5 rows (~220px tall) above the footer.

### 5.2 Market Insights (`/insights`)

Goal: answer "what is the market doing and what moved?" with real companies above the fold. Drop mood gauge and duplicate brief buttons.

- **Zone A — Page header + index/breadth strip (~20% desktop, ~24% mobile):**
  - `<h1>Market Insights</h1>` (26–28px visible `h1`, no slogan) + right-aligned timestamp `"NSE · as of 31 Dec 2026, 15:30 IST"` (`12px mono --muted`, from quote timestamp).
  - One horizontal hairline band (`border-top`/`bottom`, `padding: 12px 0`): Nifty 50 (`price` + `%`), Sensex, Bank Nifty as 3 inline figures (no third panel box), then a single breadth bar (height 6px, full width of remaining column or full-width row below) labelled in one clean line: `58 advancing · 3 unchanged · 65 declining` (drop "of 123" from separate lede so numbers reconcile at a glance).
  - One factual sentence max below: e.g. `"Nifty 50 rose 0.78% while more stocks declined than advanced — index gains came from large caps."` (Compute divergence condition explicitly rather than `"Markets are leaning positive"` slogan when breadth and index disagree — or omit sentence if no simple rule.)
- **Zone B — Sticky/local jump bar + Movers & sectors (~80% of first screen):**
  - Plain text anchor links on one hairline (`Movers`, `Institutional flows`, `Screen leaders`, `News`, `Model checks`, `Global`, `Commodities`), `height: 40px`, non-sticky or sticky at `top: var(--topbar-h)` with opaque `--bg` background and `z-index` below topbar (no blur). **Delete the 6 `mks-brief` jump buttons.**
  - `<h2>Movers & sectors</h2>` immediately follows (no right-floating restatement note).
  - Above fold at 1440×900 (content from y≈230 to y≈880 = **650px**): **three-column asymmetric split (`4fr 4fr 4fr` or `1fr 1fr` + sector strip below)**:
    - Left two columns (`~66%` width): `Gainers` and `Losers` tables side by side, showing **8 rows each** at 36px row height (headers 32px + subhead 32px + 8×36 = 352px). Company name as link, `Last` and `Change` mono right-aligned. Rows clickable via symbol link (not `<tr role="link">`).
    - Right column (`~33%` width): **Sector performance** compact horizontal bar list (top 5 up + top 5 down sectors or all sectors in a single scrollable list with 32px rows — sector name left Archivo, `+x.xx%` mono right, thin bar track below or behind text tint, no box around each row). Clicking sector name opens `SectorPerformancePopup` (existing) — keep `Modal` fixes.
  - At 390×844 (content width from y≈240): `Gainers | Losers` underline tab pair (40px tall) above a **3-column table (`Company`, `Last`, `Change`)** with `table-layout: fixed`, widths `46% / 27% / 27%`, `overflow-x: auto` fallback, showing **6 rows** (`36px` each) fully above y≈720. Sector bars follow below.

### 5.3 Screener (`/screener`)

Goal: filter and scan the stock table immediately. Query builder is one compact strip, not a hero form.

- **Zone A — Title + view tabs (~10% desktop, ~12% mobile):**
  - `<h1>Stock screener</h1>` (26px) and one short muted line `"Rank NSE companies by financial ratios and scores."` (remove `"click any row..."` mouse instruction and mention of `"Insights scores"` until tab label clarified).
  - View tabs as `.tabs` hairline underline links/buttons (`role="tablist"` with proper `role="tab"`, `aria-selected`, roving tabindex, ArrowLeft/Right keys, OR plain links with `aria-current` since `?view=` changes URL and content — **links with `aria-current="page"` are simplest and most robust here**): `Stock table`, `Score boards`, `Insight scores`, `Long-term shifts`, `Corrections & breakouts`, `Live scan` (label `"Live scan"` only if actually streaming; else `"TradingView scan"` / `"Market scan"`). Single row `overflow-x: auto`, `flex-wrap: nowrap`, `white-space: nowrap` on mobile — never wrapping into blue ovals.
- **Zone B — Compact filter bar (~11% desktop, ~20% mobile):**
  - One bordered query input bar (`height: 44px`, `--radius-sm`, combobox ARIA from `QueryField` minus Tab trap) spanning ~60% width, with inline `Run` primary button (`height: 44px` — though live filtering on commit already exists, keep `Apply`/`Run` if explicit run needed) and `Reset` text button. Placeholder `"Filter e.g. ROE > 15 and market cap > 1000"` (clean, not cramped placeholder inside 76px box).
  - Second line inside same open area (no enclosing `.panel` box): `"Samples:"` muted text + 3–4 inline text-button presets (`Quality compounders`, `Value stocks`, `Momentum leaders`, `All presets ▾` disclosure for remaining 3) — remove pill borders around all 7. Move `"Name this screen"` + `Save screen` behind a `"Save screen"` button that reveals inline input (or icon button) so saved-screen form isn't permanently taking 60px when empty.
- **Zone C — Results table (rest of viewport; desktop rows start at **y≈265** → **16 rows visible** above y=900; mobile rows start at **y≈360** → **8 rows visible** above y=844):**
  - Single summary + toolbar row on one hairline: left `<h2 class="results-count">{results.length} companies</h2>` (sentence case, 14px) + active query tokens summary inline (`ROE ≥ 15` — `.cs-summary` at 12px Archivo, omit `"No conditions"` when blank); right toolbar controls compact (`height: 34px` desktop, horizontally scrollable toolbar on mobile): `Filter symbol` input (200px), `Sector` `<select>`, sort `<select>` with native order (`Sort: Market cap (high to low)`) + `Download CSV` plain button. Remove duplicate `"1593 stocks"` hint.
  - **Unboxed table** (no `.table-wrap` border inside `.panel` — remove outer `.panel` border, keep 1px row hairlines and sticky table header at `top: var(--topbar-h)` if desired): columns `Company` (ticker + short name stacked or inline), `Sector`, `Last`, `Day %`, then chosen metric columns (`tabular-nums` mono, right aligned). Last price and Day % from **same quote timestamp** (fix `row.a.price` fundamentals cache vs `snapshots` changePct mismatch at `CustomScreener.tsx:661,682` — if using snapshot price, use `snapshots[row.a.symbol]?.price ?? row.a.price` so Last and Day% reconcile).
  - Mobile table: show essential columns only (`Company`, `Last`, `Day %` + 1 primary metric) with `table-layout: fixed` and `overflow-x: auto` on container (no `overflow-x: hidden` clipping).

### 5.4 Stock / RELIANCE (`/stock/RELIANCE`)

Goal: identify company and price instantly, see price history and business profile above fold, keep detailed ratios and model checks clearly subordinated. Default tab = **Overview**.

- **Sticky chrome:** Slim masthead `48px` sticky (`--topbar-h` = 48px). `.stock-sticky-bar` uses `top: var(--topbar-h)` (measured via existing ResizeObserver) and becomes visible only after `stock-header` scrolls out. On mobile keep sticky bar to **one 44px row** (ticker + price + change; move section jump links out of sticky bar on mobile or into a single non-sticky horizontal chip-less link row) so mobile sticky stack is `48 + 44 = 92px` max (not 257px).
- **Zone A — Breadcrumb & identity/price header (~15% desktop, ~18% mobile):**
  - Breadcrumb single line `Insights` → change label to `Market Insights` (or keep `Markets` / `Sectors` context) at 12px muted links (without `BasisToggle` inside breadcrumb `nav` — move `Accounts: Consolidated / Standalone` to the right of tab bar or next to financial section header where accounts basis matters). Put `BasisNotice` text into `InfoTip` beside basis toggle.
  - One flex row: left `<h1>Reliance Industries Limited</h1>` (24–26px) with `RELIANCE` mono 12px muted above or inline (`RELIANCE · NSE` small mono text — not bordered chips) and second line plain muted text `"Large cap · Energy"` (`12.5px`, no `.stock-tag` boxes). Beside h1 a plain `Add to watchlist` button (`height: 32px`, outline `--line2`).
  - Right-aligned price block: price `28px mono 700 tabular` (`1,230.70`), change `13px mono` (`-0.30 (-0.02%)`), timestamp `12px` muted (`NSE · 31 Dec 15:39 IST`, remove leading colon space).
- **Zone B — Primary view tabs (`Overview` | `Stock insights` | `Analysis detail`) (~5% desktop, ~5% mobile):**
  - Underline tabs (40px tall), real `<button role="tab" aria-selected aria-controls>` with tabpanel IDs and ArrowLeft/Right support (or URL links `?tab=overview|insights|explore` with `aria-current`). `Overview` is default (unchanged). Rename `Insights` → `Stock insights` (matches CONTEXT), `Explore research` → `Analysis detail`. Inside `Analysis detail`, sub-nav becomes plain vertical or horizontal text links for `Fundamentals`, `Technical`, `Supply chain`, `Earnings calls`, `News` — **remove `AI Analyst` as a top-level research tab** (fold into Analysis detail as "Model notes" or Ask panel context).
- **Zone C — Overview content (~80% desktop above fold):**
  - Two-column asymmetric grid: **left 8fr (~65%)** / **right 4fr (~35%)** separated by a 24px gutter (no enclosing outer boxes around both):
    - Left: **Price history** section (`h2` or clean header `"Price"` 15px + range selector compact right-aligned: `1D 5D 1M 6M 1Y 3Y 5Y` text buttons `28px` tall with 2px underline active — not 16 crammed 10px controls). Chart `height: 300px` on desktop. Below chart on the same hairline surface (separated by a rule, **not boxed cells**): 4–6 key figures inline (`Market cap`, `P/E`, `ROE`, `Dividend yield`) as a simple 4-column definition list with hairline dividers, full-width ratio table below fold. Keep `QuickRatios` below fold or collapsed into one strip of 4 figures (CONTEXT: Overview is not the page for every ratio — move heavy ratio grids to `Analysis detail` or lower fold).
    - Right: **About the business** (`CompanyBrief` condensed to 3–4 lines + `"Read more"` disclosure, plain prose `13.5px` Archivo, not inside nested `.panel` boxes) + **Top strengths / watch-outs summary** (2–3 bullet lines each from existing data, labelled literally `"Strengths"` and `"Watch-outs"` — these are CONTEXT terms and far more useful than 5 conflicting Sell/Buy gauges). Link `"Full Stock insights"` jumps to `Stock insights` tab. Move `"Ratings & verdict"` and `RatingGauge` rainbow dials **below fold or into `Analysis detail`**, and remove `OverallScore` 3-card `/100` grid from the top right rail.
  - Below fold on Overview (keep existing components, flatten wrappers): `Financial statements` (preview table), `Peers` (`PeerSnapshot` — use label `Peers`, not `competitors`), `Ownership` (`OwnershipPanel`), `Company news` (`CompanyNewsCard`), and move `Financial ratios`, `Valuation` chart grids, `NamedDeals`, `DocumentsPanel` either into `Analysis detail` or collapsible `<details>` sections so Overview is not a 15,000px scroll (on mobile `Peer comparison` h2 is at **y=13,852** — over 16 phone screens deep!). Also **update `OVERVIEW_SECTIONS` (10 items)** to match the reduced section set so sticky/section jump links don't point to hidden anchors.
  - On mobile (390×844): price + chart (240px tall) + 4 inline key ratios visible in first screen; `About` paragraph starts by y≈680.

### 5.5 Sectors (`/sectors`)

Goal: rank sectors by rotation score and returns, with relative-strength context — table first, not kanban + RRG + stats + evidence card pile.

- **Zone A — Header & canonical quadrant summary band (~22% desktop, ~25% mobile):**
  - `<h1>Sector rotation</h1>` (28px) + one factual sentence `"Equal-weight NSE sector baskets ranked by relative strength (60%) and momentum (40%). Close 31 Dec 2026."` Right-aligned NIFTY benchmark figure inline (plain text, no bordered `.sec-bench` box).
  - Keep the hairline-bounded 5-column summary band (this already works visually from `ui.css:764`): labels `Leading`, `Improving`, `Weakening`, `Lagging`, `Breadth >50d`. **All counts in `--text` (dark)** — no green/blue/amber/red rainbow counts; sub-caption in plain muted text (`Strong, rising` etc. in sentence case — use one set of quadrant names everywhere). Clicking a band item filters/highlights the table below (make them buttons with `aria-pressed` if clickable, otherwise static text).
- **Zone B — Controls + main sector table (~78% desktop above fold):**
  - Single section header row: `<h2>Sector ranking</h2>` on left (no `"Sector leaderboard"` kicker above, no `Every basket, ranked` slogan); on right compact controls: `Filter sectors` search input (`height: 34px`, `width: 180px`), sort links `Score | 1W | 1M` as plain segmented buttons with `aria-pressed`, and a view toggle `Table | Rotation chart` (`aria-pressed` buttons).
  - **Table first (default view)** — unboxed, hairline rows, sticky `thead` (sentence-case Archivo 11.5px `--muted`), columns sized for desktop: `Sector` (link to `/sector/:slug`), `Quadrant` (plain sentence-case text: `Leading`, no colored dot needed or small 6px neutral marker), `Score`, `RS`, `Mom` (drop ambiguous `Mom` abbreviation → `Momentum` if space or keep `Momentum` at 12 cols total by dropping `3M` or `RSI` — show max 9 columns above fold: `Sector, Quadrant, Score, Momentum, 1W, 1M, 3M, Breadth, Top stock`), and `1D` return if desired. Show **12 rows** at `34px` row height above y=880.
  - Quadrant is visible in the `Quadrant` column — no need for 4 separate vertical kanban columns. (Optionally provide `Group by quadrant` checkbox that groups rows under full-width hairline group headers `Leading (11)` inside the same table — preserves scanning without card columns.)
  - When user switches to `Rotation chart` (`RrgChart`): render RRG in a flat hairline panel with plain sentence-case quadrant corner labels (`Leading` etc., not `IMPROVING` all caps), token colors only, keyboard-focusable sector points (`<circle>` inside `<g tabIndex={0} role="button" aria-label="...">` with `onKeyDown` Enter/Space → `navigate('/sector/'+slug)` and `onClick` → navigate, visible tooltip on focus), no rainbow legend chips (plain legend list). On mobile RRG SVG scales to `width: 100%` with horizontal scroll fallback `min-width: 560px` inside `overflow-x: auto` wrapper — and never widen page.
- **Below fold:** Backtest/method details in a `<details>` disclosure (`"How rotation scores are calculated"` containing `data.method` text + formula; link `"See paper backtesting"` to `/paper?tab=week`), plus FII/DII-style Edge stats (`EdgePanel`) reduced to a clean unboxed table (`Quadrant, Avg 21d, Hit rate, Vs NIFTY, Samples`) inside `overflow-x: auto` `.table-wrap` so `sec-edge-table` never overflows 390px. Delete `"Bot Brain ledger"` kicker section (link to Paper Learnings instead).

### 5.6 Paper Trades (`/paper`)

Goal: default screen compares the 14 independent agent accounts for a selected session — table is the hero, disclaimers are quiet facts.

- **Zone A — Header + compact tabs (~15% desktop, ~16% mobile):**
  - Flat header (no `.paper-hero` bordered box): `<h1>Paper Trades</h1>` in Archivo (remove `.sym` class font override) + one muted line `"Fourteen simulated NSE accounts, ₹10,000 each per session, 2% max loss per trade. Virtual money only."` (merges strategy facts + simulated disclaimer into one factual sentence; delete `.paper-safety` green pill and footer duplication on this page if global footer kept concise).
  - Tabs on single hairline underline (`40px` tall, horizontally scrollable on mobile inside `overflow-x: auto` so page never widens): `Agent league` (`?tab=paper`, default — rename label from `Paper Trades` to avoid repeating page title), `Backtesting` (`?tab=week`), `Bots` (`?tab=bots`), `Learnings` (`?tab=brain` — label not `"Bot Brain"`), `Long term` (`?tab=longterm`). Consolidate `Today's trades` into Agent league via session selector (defaulting to current/latest session when `scope="today"` URL hits keep working). Proper `role="tablist"`/`role="tab"`/`aria-selected` + `role="tabpanel"` + arrow keys (currently only partial).
- **Zone B — Session selector strip (~10% desktop, ~14% mobile):**
  - One line of controls on hairline: label `"Session"` + **compact date `<select>`** (or horizontally scrollable date strip where each item is a simple button `31 Dec` with `aria-current="date"` — not a multi-stat card with weekday colored blue and red/green P&L inside). Right-aligned view toggle plain text links `This day | Overall P&L` (`aria-pressed`). Remove `Recent` / `All dates` extra group — put all dates in the `<select>` natively scrollable. Remove `‹`/`›` mini buttons (native select/scroll handles this).
- **Zone C — Session summary + agent league table (~75% desktop above fold):**
  - Summary strip (unboxed, separated by top/bottom hairlines — no outer `.pt-summary.panel` box):
    - Left: total session P&L as the **hero figure** (`-₹154` in `28px mono 700` with `--down`, `%` `-0.22%` `13px mono` beside) and above/below one plain caption `"31 Dec 2026 · closed"` (`12.5px` muted, no `section-kicker`).
    - Right of P&L on same baseline row: 4 inline stats in Archivo label / mono figure pairs: `Accounts in profit 3 of 14`, `Trades 15 round trips (6W / 9L)` (or `Win rate 40%` — avoid `6W / 9L` trading slang + `8 red` color slang; write `"6 winners · 8 losers · 3 flat"` max), `Published 3h 7m ago` (`11.5px --muted`, not 9.5px mono, no orphan `·` wrapping — use flex `gap` so separators only render *between* items).
    - Remove the nested bordered `League path` chart box from summary (move small sparkline to a full-width section header row below or drop — cumulative equity across only 6 days labelled `"last 6 sessions"` is ambiguous anyway).
  - `<h2>Accounts` / `Bots` heading simplified to `<h2>Session leaderboard</h2>` (or `"Accounts"`), right-aligned plain button `"All trades (30)"` (solid cobalt 4px radius, no blue underline issues; ensure right edge has ≥80px clearance from Ask if FAB retained — with Ask in topbar this collision disappears).
  - **Single real `<table>` (replace CSS-grid `div.pt-bot-list` fake table with sticky `.pt-tr.head` that isn't semantic `<table>`)** with columns: `Rank` (`#`), `Strategy` (plain dark text `13px` weight 600 + small muted subtitle only when distinct from strategy name — don't repeat `"Bot Brain ensemble"` under `"Bot Brain Ensemble"`), `Session P&L` (`13px mono 600` with `up`/`down` color **on the P&L figure**, `%` muted below or beside), `All sessions P&L` (same styling rule), `Path` (small unboxed 120×28 sparkline), and row action via making `Strategy` a `<button>`/link (`Open` chevron SVG optional, no `"See trades · 4"` bordered button per row repeating 14 times — cleaner right edge, no FAB collision).
  - Idle accounts grouped under one full-width hairline row `"No trades this session (3)"` with muted reason in last column (`"Waiting for setup"`), not a separate styled box. All rows ≥38px desktop, ≥44px mobile tap height.

### 5.7 Learn (`/learn`)

Goal: resume/start the next chapter in one click and browse modules in a calm curriculum list — feels like a textbook contents page, not a gamified SaaS catalog.

- **Zone A — Course title + primary action (~20% desktop, ~26% mobile):**
  - Two-column header on desktop (`8fr` left / `4fr` right) with **no `.learn-status` card border** (right block separated by a left hairline or simple whitespace):
    - Left: `<h1>Learn</h1>` (28px) + one lead sentence (`"An Indian market course from price formation to risk and backtesting, with worked rupee examples and end-of-chapter checks."` — delete `"Progress stays in this browser"`, delete 4 course-count stat pills, or show course size once in muted text `"11 modules · 89 chapters"`). Directly below lead: **inline chapter search input** (`height: 40px`, `width: 100%` max 480px, label above or visible placeholder + `aria-label`, no wrapping panel border) with live results dropdown (existing `.learn-results`, give it `role="listbox"`/combobox attributes or keep `aria-live` link list).
    - Right (`Your progress` block — plain heading 13px muted, no card box):
      - If `done === 0 && skimmed === 0`: no giant `0/89` number and **no `"Keep going"` badge**. Just `<h2 class="sr-only">Start course</h2>` + one primary button `Start: {first chapter title}` (white text **not underlined**, `text-decoration: none` on `a.btn`) and a quiet text link `"Learning paths below"` (anchor scroll).
      - If `done > 0 || skimmed > 0`: plain line `{done} of {totals.chapters} chapters completed` (`13px`, `--text`, numbers mono), thin 4px progress bar (`LearnBar` unboxed), primary button `Continue: {chapter title}` (verb label clear, no underline) and plain link `"Glossary"` (no `→`).
- **Zone B — Learning paths (compact horizontal strip or concise list, ~24% desktop; collapsible on mobile) (~y=230..450 desktop):**
  - `<h2>Learning paths</h2>` + one short muted sentence `"Suggested module sequences. Every module is open in any order."` (replaces scolding `"Pick a path, not a random chapter"`).
  - Render 4 paths as **4 ruled rows in a 2×2 text layout without cards** — better: **one 4-row hairline list** (or 4 columns separated by vertical hairlines on wide screens, stacking to 4 compact rows on mobile) where each item has:
    - Title link (`<Link>` styled `15px` weight 650 `--text`, e.g. `Start here`, `Become an investor`) — clickable directly to start module (make title itself `"Start path"` behavior — removes duplicate `Start path →` link!).
    - Audience/context as plain muted sentence (`"For first weeks · 5h 28m"` — no uppercase mono eyebrow).
    - Module names in one plain muted line separated by commas (`", "`, **not `' → '`**), each a text link.
    - One action link `"Filter module list"` (`aria-pressed`) that filters the module list below **and smooth-scrolls (unless reduced motion) / focuses** `<h2 id="modules-heading" tabIndex={-1}>Course modules</h2>` (which is adjacent below paths, not hidden under bookmarks), plus `aria-live="polite"` confirmation (`"Showing 4 modules in Start here path"`). Remove `"Filter modules"` ambiguity.
- **Zone C — Module list (visible from y≈470 desktop — 6–8 module rows above the fold!):**
  - Section header row: `<h2 id="modules-heading">Modules</h2>` + level filter as simple text buttons `All · Beginner · Intermediate · Advanced` (use `aria-pressed` toggle buttons — **not `role="tablist"`/`role="tab"`** since they filter a list, not switch tabpanels). Right-aligned `Reset progress` plain text link only when `done > 0` (with inline confirm — keep existing logic).
  - **Unboxed hairline `<ol>` list** (keep `<ol>` semantics, remove `.learn-module-card` card borders/padding boxes): each `<li>` is a grid row (~88px desktop, auto on mobile) with columns:
    - `01` (mono 12px `--dim`/`--muted` — wider contrast token) + title link `15px` weight 650 + level plain muted text (`Beginner` — not colored pill; remove colored level badge hues).
    - Middle column: one-line outcome or blurb (`12.5px` muted, truncate/clamp to 2 lines max — merge blurb and `"By the end:"` into **one** concise description rather than two paragraphs per card).
    - Right column: meta `"7 chapters · 55 min"` (`12px` muted, numbers tabular — drop `{questions} checks` internal count), compact progress text (`3/7 done` or `—` if 0), and a plain link `"Continue"` / `"Start"` pointing to `nextChapter` (`14px` cobalt text link — no `→` arrow, or minimal chevron SVG if desired; keep full chapter row title as `<Link>` to module page so two clear destinations: module title → module overview page; `Continue` → next chapter).
  - Below fold: Bookmarked modules as plain links list (only if bookmarks exist) and one short education-only line (merge disclaimer into footer).

*(Note: although `/learn/:moduleSlug` and `/learn/:moduleSlug/:chapterSlug` were not in the 7 Playwright routes, their markup fixes are detailed in the findings table — same unboxed typography, breadcrumb nav instead of kicker, native radio checks, no star glyphs or hardcoded counts.)*

---

## 6. Accessibility and interaction checklist (specific components to fix)

Each item lists the exact component and the acceptance criterion for a fix PR.

1. **`StockSearch.tsx` — combobox pattern (P1)**
   - Input gets `role="combobox"`, `aria-autocomplete="list"`, `aria-expanded`, `aria-controls={listboxId}`, `aria-activedescendant` pointing to active option id, and accessible name (`aria-label` or `<label>` — placeholder is not a label). Options get deterministic `id`s and `aria-selected`.
   - Keep working Ctrl+K / Cmd+K, ArrowUp/Down, Enter, Escape (also make Escape close list *first* if open and clear query on second press, instead of blurring immediately — standard combobox expectation; current `reset()` + `blur()` is acceptable if `aria-expanded` updates).
   - `.search-kbd` `aria-hidden="true"` (decorative shortcut hint, don't have screen reader read "Ctrl K" into every input focus or advertise non-existent key on touch); hide visually on `(pointer: coarse)` and `<1024px`.
   - Fix placeholder overlap (`padding-right` reserved for kbd; shorten placeholder).
2. **`Topbar.tsx` `MoreMenu` and `ProfileMenu` — menu semantics vs disclosure (P1)**
   - Either (preferred for site nav) remove `role="menu"`/`role="menuitem"`/`aria-haspopup="menu"`, use disclosure button (`aria-expanded`, `aria-controls`), normal links inside `<nav>`/`<div>`, remove `.nav-more-kicker`, move focus to first link on open, close on Escape and **return focus to trigger button** (`triggerRef.current?.focus()`), close on outside click (already implemented).
   - Or implement full ARIA menu button pattern: focus first `menuitem` on open (ArrowDown) or last (ArrowUp), ArrowUp/ArrowDown/Home/End wrap navigation, Escape closes + focuses trigger, Tab closes menu and moves focus naturally.
   - Remove Buy-zone promotional subtitle `"Great stocks in a buy or dip zone"` (`Topbar.tsx:198`) inside menu item or make menu item label concise `"Buy-zone ideas"` (also check marketing tone of `"Great stocks"`).
   - Profile button measured 37px (34px mobile) → make 40×40px minimum (44px touch).
3. **`Modal.tsx` — focus trap, restore, and eyebrow removal (P1)**
   - Add Tab / Shift+Tab cycling among focusable descendants inside `panel.current` (wrap first↔last).
   - Store `previouslyFocused = document.activeElement` in a ref when `open` transitions false→true; call `previouslyFocused?.focus?.()` in cleanup (only if element still connected and modal closed, not when switching modals).
   - Stabilize effect: store `onClose` in `onCloseRef.current` updated each render; run effect only on `[open]` so inline parent callbacks (`onClose={() => setAgentOpen(null)}`) don't re-run focus/scroll-lock and re-focus dialog on every keystroke or live quote tick (live price updates re-render parents frequently!).
   - Remove `eyebrow` prop and `Modal` callers passing it.
   - Also audit `SectorPerformancePopup.tsx`, `BuyZoneIdeasModal.tsx`, `AgentLeague` modals, `OverallScore` `ScoreWhyModal` — confirm they all go through `Modal` (or replicate identical trap/restore if custom).
4. **`Screener.tsx` `.seg` tabs, `Stock.tsx` `.tabs` and `.explore-tabs`, `Paper.tsx` `.paper-tabs` (P1)**
   - Currently `Screener.tsx:40` has `role="tablist"` with plain `<button>` children (`roleTabCount: 0`, `roleTabListCount: 1` in probe — invalid ARIA). `Stock.tsx:1239` `.tabs` has no ARIA roles or `aria-selected` at all. `Paper.tsx:623` has `role="tab"` + `aria-selected` but lacks `aria-controls`, `id`, associated `role="tabpanel"`, and arrow-key handling (`roleTabCount: 11` on Paper includes date strip tabs).
   - Standardize via one shared `Tabs` primitive:
     - Roving `tabIndex` (selected tab `0`, others `-1`).
     - `ArrowLeft`/`ArrowRight` (and Home/End) move focus and select (or manual activation with Enter/Space consistently — document choice; automatic activation is fine when panels render synchronously).
     - `aria-selected`, `aria-controls={panelId}`, `id={tabId}` on tabs; `<div role="tabpanel" id={panelId} aria-labelledby={tabId} tabIndex={0}>` on panel container.
   - For URL-backed views (`?view=` in Screener, `?tab=` in Paper/Stock), using real `<a>` / `<Link>` styled as underline tabs with `aria-current="page"` is also fully accessible and preserves open-in-new-tab; if chosen, drop `role="tablist"`/`role="tab"` so semantics match navigation.
   - `LearnHome.tsx:201` level filter: remove `role="tablist"`/`role="tab"`/`aria-selected`, use `aria-pressed` buttons (filtering, not tab switching).
   - `AgentLeague.tsx:1360` `.pt-session-list`: 30+ `role="tab"` date buttons with no `tabpanel` association and all tabbable — convert to `<select>` or implement roving tabindex + `aria-controls` pointing to the session summary panel.
5. **Table rows as interactive `role="link"`/`role="button"` (P1)**
   - `Dashboard.tsx` `MoverTable` (`<tr role="link" tabIndex={0}>`), `CustomScreener.tsx` (`<tr role="link">`), `Sectors.tsx` `Leaderboard` (`<tr role="button">`): remove role/tabIndex/keydown from `<tr>`, render `<Link>` (for navigation) or `<button>` (for opening sector modal — sector row opens `SectorPerformancePopup` modal so `button` is correct, not link) inside first cell. Keep `aria-label` meaningful from link text itself (e.g. `"RELIANCE Reliance Industries"` rather than overriding with `"Open RELIANCE"` — let company name be read).
   - Add `aria-sort` to sortable `<th>` (`CustomScreener.tsx:650`, `InsightBoard`, `Sectors` leaderboard if headers sort).
6. **`CustomScreener.tsx` `QueryField` — Tab trap & option roles (P0/P1)**
   - Remove `Tab` from selection shortcut (`event.key === 'Tab'`) at line 267 — never `preventDefault()` Tab. Keep `Enter` to select.
   - Suggestion headers inside `role="listbox"` (`cs-suggest-head` `"8 matching"` / group names) should have `role="presentation"` or wrap groups in `role="group" aria-label=...` — plain `<div>` children of `listbox` without role confuse listbox child counting; options are `<button role="option">` (prefer non-button `div role="option"` per ARIA combobox pattern or ensure `tabIndex={-1}` on option buttons so Tab doesn't land on a pop-up option — **note: option buttons inside `.cs-suggest` are `<button>` with default tabIndex 0 (`CustomScreener.tsx:329`)**, so pressing Tab when `showList` is false? Options only render when open; still set `tabIndex={-1}` on options so focus stays on combobox input during arrow navigation).
   - Announce result count politely (`aria-live="polite"` visually hidden status `"12 matches for ROE"` — `.cs-suggest-head` `"8 matching"` is not live).
7. **`InfoTip.tsx` — touch & keyboard tooltip access (P2)**
   - Currently 15×15px button (`design.css` `.ratio-info-btn`) — fails WCAG 2.5.8 (24px minimum). Make hit target ≥32×32px (visual circle can remain ~16px via inner span/pseudo-element).
   - Already opens on `:focus-within` (`design.css:1665`) — good; add Escape handling (small keydown listener on wrapper button that blurs or sets `data-open` closed state so keyboard user can dismiss tooltip without tabbing to next focusable, per WCAG 1.4.13 Content on Hover or Focus dismissible requirement).
   - `aria-describedby={id}` points to a `display: none` span when hidden — most screen readers won't read `display: none` description until visible, or may read stale state; acceptable pattern is `aria-label` on button including topic (e.g. `aria-label="About ROE"`) rather than relying only on tooltip text; ensure tooltip text is readable and does not get clipped by `overflow: hidden` ancestors (`.table-wrap` / `card` overflow clips absolute `.ratio-info-pop` — verify on Stock ratio tables where `.ratio-info` sits inside scrollable tables).
8. **`AskChat.tsx` — floating button, dialog focus and touch (P1)**
   - Move launcher into topbar (preferred, removes overlap of all table numbers/footer links). If kept fixed, set bottom/right offsets so it never intersects scrollable table last column (or reserve `padding-bottom: 84px` on main + auto-hide when footer visible via IntersectionObserver).
   - Keep focus-to-input on open and `close(true)` focus return to launcher. When clicking an internal `<Link>` inside assistant message (line 88 `onClick={onNavigate}` calls `close()` without restoring focus), after route change focus drops to `body`; either let `RouteScroll`/route-focus manager move focus to page `<h1>` (see item 9) or restore focus intentionally.
   - `AskChat.tsx:463` `.ask-dots` 3 bouncing dots for `"Reading site data..."` — loading indicator is genuine work in flight (allowed), ensure `prefers-reduced-motion` stops bounce (global rule covers animation duration).
9. **Route changes & focus management (`RouteScroll.tsx` / `App.tsx`)**
   - `<RouteFallback>` in `App.tsx:52` uses `fontFamily: 'var(--font-mono)'` `"loading…"` lowercase mono — make plain Archivo `"Loading…"` with `role="status"`.
   - SPA route navigations (especially mobile search selection and Learn pager links) should move keyboard focus to the new page `<h1>` (`tabIndex={-1}`) or announce page title via polite live region — verify `RouteScroll.tsx` currently only scrolls window (`read` it before implementing; audit scope found it mounted in `App.tsx:77`). Keep scroll restoration for back/forward (`Dashboard` hash scroll restore already carefully implemented — preserve).
10. **`LearnChapter.tsx` / `LearnHome.tsx` / `AgentLeague` quiz and choice controls (P1)**
    - Replace `<button aria-pressed>` quiz choices (`LearnChapter.tsx:250-263`) with native radio group (`<fieldset><legend>` already present — good — put `<input type="radio" name={qid}>` inside `<label className="learn-choice">` so Arrow keys move between options and screen reader announces `"1 of 4"`). Preserve instant explanation feedback via `aria-live="polite"` on `.learn-why` when revealed (currently `.learn-why` is plain `<p>` without `aria-live` — add `role="status"` or keep result line live).
    - Keep `aria-pressed` on Bookmark and Mark-as-read buttons (correct toggle semantics) — remove star characters and `"tap to undo"` touch-specific copy (use `"Undo"` or `"Mark unread"`).
    - `LearnHome.tsx` `"Filter modules"` toggle: focus/scroll target heading when activated so change is perceivable without sighted hunting (currently button text becomes `"Filtering below"` at y≈650 while list updates at y≈1500+).
11. **Reduced motion & non-color cues (P2)**
    - Preserve global `prefers-reduced-motion` blocks in `ui.css`. Also audit **JS smooth scrolling** that bypasses CSS animation-duration overrides: `AgentLeague.tsx:1356, 1387` `scrollBy({ left: ..., behavior: 'smooth' })` and `dashScroll.ts` / `openAndScrollToId` — wrap behavior with `window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth'`.
    - Market direction uses `--up`/`--down` green/red plus `+`/`−` sign — good (signs carry direction non-visually). Where color alone encodes quadrant (`Sectors` `.sec-qdot` 6px dot + 4 gauge arc colors), always pair with text label (`Quadrant` column text — present in Leaderboard, missing on RRG hover-only points).
12. **Contrast and focus ring (P1)**
    - `--dim` text usage fails AA (3.66–3.99:1): darken `--dim` to ≥4.5:1 on `--bg` and `--panel` (e.g. `#5d6673`, verify computed ratio) or swap all text selectors (`thead th`, `.hint`, `.cs-summary`, `.sec-row-meta`) to `--muted` (6.8:1).
    - Focus ring: `ui.css:894-900` 2px `--accent` outline is good (6.13:1 on bg); remove legacy `outline: none` without replacement — verify in code/styles: check any `outline: 0` or `outline: none` in `index.css`/`design.css`/`insights.css` (earlier `home.css` kept 2px focus-visible). Keep `:focus-visible` (not `:focus`) so mouse click doesn't draw rings, but ensure inputs show clear border-color change to `--accent` on `:focus` too.

---

## 7. Suggested Playwright visual regression and smoke checks

These can run against a preview deployment (`BASE_URL` env) in CI without auth. Use Chromium desktop `1440×900` and mobile `390×844` (`isMobile: true, hasTouch: true` context for mobile so media queries/coarse pointer behavior is realistic). Run with reduced motion emulation (`reducedMotion: 'reduce'`) for deterministic screenshots, plus one non-reduced check that marquee/pulse animations are absent.

### 7.1 Cascade & LLM-smell smoke checks (DOM / computed style assertions — fast, no screenshot flakiness)

```ts
import { test, expect } from '@playwright/test';

const BASE = process.env.BASE_URL ?? 'http://localhost:5173';
const ROUTES = ['/', '/insights', '/screener', '/stock/RELIANCE', '/sectors', '/paper', '/learn'];

// 1. Cascade order guard: ui.css rules must beat legacy mono-uppercase defaults
for (const route of ROUTES) {
  test(`${route}: table heads and tabs are sentence-case Archivo, not mono uppercase`, async ({ page }) => {
    await page.goto(BASE + route, { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('main h1', { timeout: 15000 });
    const badHeads = await page.evaluate(() => {
      const out: string[] = [];
      for (const th of document.querySelectorAll('main thead th')) {
        const r = th.getBoundingClientRect();
        if (r.width === 0 || r.height === 0) continue;
        const cs = getComputedStyle(th);
        if (cs.textTransform === 'uppercase' || cs.fontFamily.toLowerCase().includes('mono')) {
          out.push(`${th.textContent?.trim()} -> ${cs.fontFamily} ${cs.textTransform}`);
        }
      }
      return out;
    });
    expect(badHeads).toEqual([]);

    // Segmented/tab controls must not be 999px pills with mono font
    const badSeg = await page.evaluate(() => {
      return [...document.querySelectorAll('.seg button, .paper-tabs button')].some((b) => {
        const cs = getComputedStyle(b);
        return cs.fontFamily.toLowerCase().includes('mono') || parseFloat(cs.borderTopLeftRadius) > 8;
      });
    });
    expect(badSeg).toBe(false);
  });
}

// 2. No perpetual marquee or pulse animations running (even outside reduced motion)
test('no decorative marquee / perpetual animations on shell', async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: 'no-preference' });
  const page = await context.newPage();
  await page.goto(BASE + '/', { waitUntil: 'domcontentloaded' });
  const infiniteAnims = await page.evaluate(() =>
    document.getAnimations()
      .filter((a) => a.effect && (a.effect as KeyframeEffect).getTiming().iterations === Infinity)
      .map((a) => (a.effect?.target as HTMLElement)?.className?.toString() ?? a.animationName)
  );
  expect(infiniteAnims).toEqual([]);
});
```

### 7.2 Mobile fit, sticky-chrome budget, and FAB overlap checks

```ts
for (const route of ROUTES) {
  test(`${route}: 390px fit, compact sticky chrome, no covered interactive targets`, async ({ browser }) => {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
    const page = await ctx.newPage();
    await page.goto(BASE + route, { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(3000);

    // No horizontal document overflow
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow).toBeLessThanOrEqual(1);

    // Sticky chrome at top must occupy <= 110px of the 844px viewport (13%)
    const stickySum = await page.evaluate(() => {
      let maxBottom = 0;
      for (const el of document.querySelectorAll('header.topbar, .stock-sticky-bar.show')) {
        const cs = getComputedStyle(el);
        const r = el.getBoundingClientRect();
        if ((cs.position === 'sticky' || cs.position === 'fixed') && r.top >= 0 && r.height > 0) {
          maxBottom = Math.max(maxBottom, r.bottom);
        }
      }
      return maxBottom;
    });
    expect(stickySum).toBeLessThanOrEqual(110);

    // Element at center of every visible button/link near bottom-right must be itself (not covered by FAB)
    const covered = await page.evaluate(() => {
      const hits: string[] = [];
      for (const el of document.querySelectorAll('main a, main button, footer a')) {
        const r = el.getBoundingClientRect();
        if (r.bottom < 0 || r.top > innerHeight || r.width < 10 || r.height < 10) continue;
        const cx = Math.min(innerWidth - 2, Math.max(2, r.left + r.width / 2));
        const cy = Math.min(innerHeight - 2, Math.max(2, r.top + r.height / 2));
        const topEl = document.elementFromPoint(cx, cy);
        if (topEl && !el.contains(topEl) && !topEl.closest('.ask-panel, [role="dialog"], [role="tooltip"]')) {
          // ignore overlap by fixed chat launcher specifically
          if (topEl.closest('.ask-fab')) hits.push((el.textContent || '').trim().slice(0, 30));
        }
      }
      return hits;
    });
    expect(covered).toEqual([]);
    await ctx.close();
  });
}

// Critical interactive control touch size >= 24px (WCAG 2.5.8 AA floor), nav/search >= 40px on touch
test('touch targets meet minimum sizes on mobile', async ({ browser }) => {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  const page = await ctx.newPage();
  await page.goto(BASE + '/stock/RELIANCE', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(3000);
  const tinyTargets = await page.evaluate(() => {
    const out: string[] = [];
    for (const el of document.querySelectorAll('button, a[href], input, select')) {
      const r = el.getBoundingClientRect();
      if (r.width === 0 || r.height === 0 || r.top > innerHeight * 2) continue;
      if (el.closest('[aria-hidden="true"]')) continue;
      if (r.height < 24 || r.width < 24) out.push(`${el.tagName}.${(el as HTMLElement).className} ${Math.round(r.width)}x${Math.round(r.height)}`);
    }
    return out;
  });
  expect(tinyTargets).toEqual([]); // catches 15x15 .ratio-info-btn
});
```

### 7.3 Keyboard & ARIA smoke tests (no axe dependency required, or pair with `@axe-core/playwright` WCAG 2.1 AA scan)

```ts
test('global search exposes combobox semantics and keyboard selection works', async ({ page }) => {
  await page.goto(BASE + '/screener', { waitUntil: 'domcontentloaded' });
  await page.keyboard.press('Control+k');
  const input = page.locator('.topbar .search-input');
  await expect(input).toBeFocused();
  await expect(input).toHaveAttribute('role', 'combobox');
  await expect(input).toHaveAttribute('aria-expanded', 'true');
  await page.keyboard.type('RELIANCE');
  await expect(input).toHaveAttribute('aria-activedescendant', /.+:option:/); // any non-empty id matching option
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/\/stock\/RELIANCE/);
});

test('More disclosure & Modal trap + focus restore', async ({ page }) => {
  await page.goto(BASE + '/paper', { waitUntil: 'domcontentloaded' });
  const moreBtn = page.locator('.nav-more-wrap > button');
  await moreBtn.focus();
  await page.keyboard.press('Enter');
  await expect(moreBtn).toHaveAttribute('aria-expanded', 'true');
  // First actionable item receives focus or ArrowDown moves into menu
  await page.keyboard.press('ArrowDown');
  const activeInsideMenu = await page.evaluate(() => !!document.activeElement?.closest('.nav-more-menu, [role="menu"]'));
  expect(activeInsideMenu).toBe(true);
  await page.keyboard.press('Escape');
  await expect(moreBtn).toBeFocused();

  // Open a bot trade modal from Paper league, Tab 30 times, focus must stay in dialog
  await page.locator('.pt-bot-list button, .pt-bots table button').first().click();
  const dialog = page.locator('[role="dialog"][aria-modal="true"]').first();
  await expect(dialog).toBeVisible();
  for (let i = 0; i < 30; i++) await page.keyboard.press('Tab');
  expect(await page.evaluate(() => !!document.activeElement?.closest('[role="dialog"]'))).toBe(true);
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  // Focus returned to opener (or a sensible trigger), not <body>
  expect(await page.evaluate(() => document.activeElement !== document.body)).toBe(true);
});

test('CustomScreener query Tab does not trap focus', async ({ page }) => {
  await page.goto(BASE + '/screener', { waitUntil: 'domcontentloaded' });
  const q = page.locator('.cs-q-input');
  await q.focus();
  await page.keyboard.type('roe');
  // Suggestion list should be open with combobox aria
  await expect(q).toHaveAttribute('aria-expanded', 'true');
  await page.keyboard.press('Tab');
  // Focus must leave the query input (never trapped inside suggestion list)
  expect(await page.evaluate(() => document.activeElement?.classList.contains('cs-q-input'))).toBe(false);
});

test('table rows are not role=link/button and contain a real link or button', async ({ page }) => {
  for (const route of ['/insights', '/screener', '/sectors']) {
    await page.goto(BASE + route, { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(2000);
    expect(await page.locator('main tr[role="link"], main tr[role="button"]').count()).toBe(0);
  }
});
```

### 7.4 Content/vocabulary and visual regression baselines

- **CONTEXT vocabulary contract test** (DOM text scan on default states):
  - `/stock/RELIANCE` (Overview and `?tab=insights` Stock insights views): assert page text does **not** contain `"What to do with"`, `"Accumulate gradually"`, `"avoid fresh entry"`, `"Reduce / stay away"`, `"buy on dips"`, `"buy zone"`, and Overview top does not render three `.overview-score-card` `/100` verdicts above fold.
  - `/learn`: assert no `"Keep going"` badge when `localStorage`/progress store is empty; no `"Progress stays in this browser"`.
  - Global: assert `document.body.innerText` does not match `/client-side|WebSocket|Backend reachable over REST|real NSE|sector-analysis\.ts|npx tsx/i` (run normal live mode where StatusBanner is hidden AND mock `mode='polling'`/`snapshot` in a component/unit test for StatusBanner copy).
  - Learn chapter with 2 questions (pick a real module/chapter slug with `quiz.length === 2` from `curriculum` in test setup): assert page text contains `"Answer all 2"` or `"both"`, and never `"Answer all three"`; chapter with 3 takeaways never shows `"Remember these four lines"`.
- **Screenshot diff baselines** (store in repo `e2e/__screenshots__/` via Playwright `toHaveScreenshot`, `maxDiffPixelRatio: 0.02`, with animations disabled and network data mocked/frozen via `page.route` fixtures so prices and counts don't change between runs):
  - Live prices change every poll (4s–30s), so **unmocked visual diffs will always fail**. Intercept `**/api/live**`, `**/api/overview**`, `**/api/snapshot**` (and sector analysis JSON URL) with deterministic fixture JSON captured once, then assert:
    - `home-1440.png`, `home-390.png`
    - `insights-1440.png`, `insights-390.png` (with `mks` gauge gone, movers visible above fold: assert bounding box of first mover row `< 700` on desktop and `< 760` on mobile).
    - `screener-1440.png`, `screener-390.png` (assert ≥12 result rows in viewport on desktop and ≥4 on mobile).
    - `stock-1440.png`, `stock-390.png` and `stock-1440-scrolled.png` at `window.scrollTo(0, 1200)` (assert sticky bar bottom ≤ `topbar.bottom + stockStickyHeight` and ≤108px total on mobile).
    - `sectors-1440.png`, `sectors-1440-chart.png` (after clicking `Rotation chart`), `sectors-390.png`.
    - `paper-1440.png`, `paper-390.png` (default `?tab=paper` Agent league).
    - `learn-1440.png`, `learn-390.png` (clean storage → no `"Keep going"` badge; then seeded `done=5` storage → Continue button visible).
  - Pair with `@axe-core/playwright` `new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).analyze()` on all 7 routes at both viewports; baseline must be **0 critical/serious violations** (this catches missing form labels on search, invalid ARIA on `.seg` tablist without `tab` children, `aria-allowed-attr` issues, and `--dim` color-contrast failures automatically).

---

## Appendix: Baseline screenshot index (left in Temp)

All paths under `C:\Users\amant\AppData\Local\Temp\opencode\ui-audit-shots\`:

| Screen | Desktop 1440×900 above fold | Mobile 390×844 above fold | Extra diagnostic captures |
| --- | --- | --- | --- |
| `/` (Home) | `home-1440.png` | `home-390.png` | `home-1440-full.png` |
| `/insights` | `insights-1440.png` | `insights-390.png` | `insights-390-more-open.png` (open More menu + clipped `CHANGE` column) |
| `/screener` | `screener-1440.png` | `screener-390.png` (oval `Stock table` tab + overflow) | `screener-1440-full.png` |
| `/stock/RELIANCE` | `stock-1440.png` | *(top-of-page)* | `stock-1440-scrolled.png`, `stock-390-scrolled.png` (257px sticky stack + clipped ratios) |
| `/sectors` | `sectors-1440.png` | `sectors-390.png` | `sectors-1440-full.png` (kanban, RRG, EdgePanel, Leaderboard) |
| `/paper` | `paper-1440.png` | `paper-390.png` (clipped tabs/summary) | `paper-1440-full.png` |
| `/learn` | `learn-1440.png` | `learn-390.png` | `learn-1440-full.png` (11-card module grid) |

Machine-readable measurements (computed contrast ratios, token values, tiny-text samples, small tap-target samples, nested-box examples, keyboard probe results, console errors) are saved in `metrics.json` in the same directory.
