# Human-grade UI references for TradeAlgo

Research report for the TradeAlgo anti-LLM UI redesign. Read-only research: no UI source files were modified, no browser profile/cookies were used, and all web sources were fetched over plain unauthenticated HTTP (`fetch` / `Invoke-WebRequest`).

- **Branch / worktree:** `research/human-ui-toolkit` (isolated worktree).
- **Retrieved:** 1 Jan 2027.
- **Scope:** Filters the 10 resources from X post `https://x.com/RealMarvelX/status/2138309433088176195` (item names from the brief; X itself not scraped), IBM Carbon, WCAG 2.2 and ARIA APG through TradeAlgo's `AGENTS.md`, `CONTEXT.md`, `docs/agents/ui-standards.md`, `.agents/skills/deslop-ui/SKILL.md` and `frontend/src/ui.css`.

## Contents

1. [Executive summary](#0-executive-summary)
2. [Sources, exact URLs and unreachable list](#1-sources-exact-urls-and-retrieval-log)
3. [Repo baseline and verified gaps](#2-repo-baseline-and-verified-gaps)
4. [Evaluation of the 10 X-post resources](#3-evaluation-of-the-10-x-post-resources)
5. [IBM Carbon applied to TradeAlgo](#4-ibm-carbon-applied-to-tradealgo)
6. [Accessibility, interaction patterns and tension rulings](#5-accessibility-interaction-patterns-and-tension-rulings)
7. [Visual direction ("Market Note") and DESIGN.md token spec](#6-visual-direction-market-note-and-token-spec)
8. [Screen compositions (7 screens)](#7-screen-compositions)
9. [Prioritized implementer checklist](#8-prioritized-implementer-checklist)

---

## 0. Executive summary

1. **Direction — "Market Note":** a printed broker morning note on a cool grey desk. Cool paper `#f4f5f7`, white sheets `#ffffff`, 1px hairline rules, Archivo for all labels and prose (weights 500/600/700 — the weights actually self-hosted), IBM Plex Mono only for figures/tickers/timestamps, one cobalt accent `#1f4ed8`. No cream + serif + terracotta, no glass blur, no dark neon, no card grids.
2. **`gemini-frontend-design` is the closest ally (~75% overlap).** Take its no-hero-for-dashboards rule, 2-font rule with terminal mono carve-out, 4th body-size exception for dense tables, no eyebrows/chips/nested cards/fake telemetry, non-button selection controls and `140–240ms` explicit-property transitions. Reject its marketing hero blueprints and benefit-slogan headings.
3. **Atmospheric Glass and Nano Banana Parallax must not shape UI visuals.** Glass is frosted blur on purple/pink gradients; Parallax hides navigation at load and scroll-jacks 4K layers. Borrow only Parallax's multi-viewport + pixel-contrast QA and its §6 copy-clutter bans.
4. **Nano Banana 3 and Remotion do not belong in runtime UI.** No generated art, rasterized figures, hero images or `<Player>` video embeds in screens. Any future use is offline-only for optional `Learn` assets outside `frontend/`. Both offer useful *prompt/process* discipline (keep-clauses; fetch current docs first).
5. **`Modern Web Guidance` and `a11y-debugging` are engineering verification tools.** Use native `<dialog>.showModal()`, `inert`, `:user-invalid` synced to `aria-invalid`, `:has()` and `@layer`, plus accessibility-tree snapshots and Lighthouse/axe checks. Treat `container-type: scroll-state`, `@container anchored()` and `<meta name="text-scale">` as non-cross-browser enhancements only.
6. **Fix verified accessibility debt before restyling.** Measured `--dim` `#78808c` is **3.99:1 on white / 3.66:1 on `--bg`** (fails WCAG 1.4.3 for 11–11.5px text that uses it). `prefers-reduced-motion` omits `transition-duration`. Global `Ticker` runs a 120s marquee with duplicate links when <24 items. `Modal.tsx` claims `aria-modal="true"` without trapping focus or returning it. `StockSearch` popup is an unlabelled `listbox` without combobox ARIA on input and blurs on Escape.
7. **Carbon rules, not Carbon skin or AI labels.** Adopt header=row height pairing, `aria-sort`, "give tables the most width", Default above-input labels + persistent helper text, minority `(optional)` marking, `{verb} + {noun}` buttons and closed-filter counts. Reject AI presence labels, Fluid (label-inside) inputs, hanging 16/64px button padding and chip soups.
8. **End the `ui.css` specificity war with CSS `@layer`.** Put legacy and code-split page CSS in `@layer pages`; leave `ui.css` unlayered. Per W3C CSS Cascade 5, unlayered normal rules beat layered ones regardless of specificity or load order. Watch legacy `!important` (which reverses layer order).
9. **Ship root `DESIGN.md` as an agent-facing spec mirror.** `ui.css` stays runtime CSS truth. The `DESIGN.md` in Section 6 was run through `@google/design.md@0.5.0` and returns **0 errors, 0 warnings**; lint on Windows via dot-free `designmd` bin. Do not use its Tailwind exports.
10. **Seven screen blueprints use asymmetric key lines and visible `h1`s.** Preserve all URL search params and Learn progress keys so existing links, bookmarks and automations never break.

---

## 1. Sources, exact URLs and retrieval log

### 1.1 LLM UI Smells gist

- Canonical: <https://gist.github.com/birep/bb865b2799d3f86d55fde62d7911afbb>
- Raw read (HTTP 200): <https://gist.githubusercontent.com/birep/bb865b2799d3f86d55fde62d7911afbb/raw>

Eight smells plus the **Motivated Move** principle (every placement, color and motion must orient the user, communicate state or reduce friction). Two rules to enforce beyond our current regex scan: mono micro-labels are allowed only for genuine terminal/serial data; **disabled buttons must never be labelled with instructions** (`[Export CSV]`, not `[Select items to import]`), and hints beside buttons must not repeat the button label.

### 1.2 Unreachable, JS-only or redirected URLs (exact)

| Exact URL requested | Outcome | Fallback / canonical URL actually read |
| --- | --- | --- |
| `https://x.com/RealMarvelX/status/2138309433088176195` | Not fetched (login/JS wall; scraping via user profile forbidden). Item names came from brief. | Official GitHub/blog sources in §1.3 |
| `https://stitch.withgoogle.com/docs/learn/prompting/` (prerequisite link in `enhance-prompt`) | HTTP 200 at `https://stitch.google.com/docs/learn/prompting/`, but client-rendered SPA shell only (~25 visible chars, title only). **Body not read, not cited.** | `enhance-prompt/SKILL.md` and `KEYWORDS.md` (read in full) |
| `https://carbondesignsystem.com/elements/layout/overview/` | HTTP 404; redirects to `https://www.carbondesignsystem.com/building-blocks/foundations/layout/overview` which is also 404 (stale Carbon redirect). | <https://www.carbondesignsystem.com/building-blocks/foundations/2x-grid/overview> (200) |
| `https://carbondesignsystem.com/elements/layout/grid/` | HTTP 404; final `/building-blocks/foundations/layout/grid` also 404. | <https://www.carbondesignsystem.com/building-blocks/foundations/2x-grid/guidelines> (200) |
| `https://developer.mozilla.org/en-US/docs/Web/CSS/CSS_cascade/Cascade_layers` | HTTP 404 (MDN path moved). | <https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/At-rules/@layer> (200) and `https://www.w3.org/TR/css-cascade-5/` (200) |
| `https://api.github.com/search/code?q=a11y+filename:SKILL.md` | HTTP 401 unauthenticated code search. Repo/git-tree APIs worked unauthenticated (200). | GitHub git-trees/contents endpoints for exact paths |

Successful redirects whose **final canonical URLs** are cited below:
- `https://remotion.dev/docs/ai/skills` → <https://www.remotion.dev/docs/agents/skills> (200)
- `https://carbondesignsystem.com/components/{data-table/usage, data-table/accessibility, form/usage, button/usage, button/accessibility}` and `/patterns/filtering/` → `/building-blocks/core/...` canonical pages (all 200; exact final URLs in §1.3)
- `https://www.w3.org/WAI/ARIA/apg/patterns/menubutton/` → <https://www.w3.org/WAI/ARIA/apg/patterns/menu-button/> (200)

### 1.3 Exact primary URLs read (all HTTP 200, contents inspected)

GitHub paths verified via public Trees/Contents APIs before fetching raw files; no auth tokens used.

**Item 1 — Gemini Frontend Design** (`google-gemini/demolab`, skill path `skills/gemini-frontend-design/SKILL.md`):
- `https://raw.githubusercontent.com/google-gemini/demolab/main/skills/gemini-frontend-design/SKILL.md`
- `https://raw.githubusercontent.com/google-gemini/demolab/main/README.md`
- Blob view: `https://github.com/google-gemini/demolab/blob/main/skills/gemini-frontend-design/SKILL.md`

**Item 2 — DESIGN.md** (`google-labs-code/design.md`):
- `https://raw.githubusercontent.com/google-labs-code/design.md/main/README.md`
- `https://raw.githubusercontent.com/google-labs-code/design.md/main/PHILOSOPHY.md`
- `https://raw.githubusercontent.com/google-labs-code/design.md/main/docs/spec.md`
- npm metadata `https://registry.npmjs.org/@google%2Fdesign.md` (`latest = 0.5.0`, spec `"alpha"`). Installed `@google/design.md@0.5.0` into an isolated temp dir outside the repo to run `lint` and `export`.

**Item 3 — Atmospheric Glass:**
- `https://raw.githubusercontent.com/google-labs-code/design.md/main/examples/atmospheric-glass/DESIGN.md`
- `https://raw.githubusercontent.com/google-labs-code/design.md/main/examples/atmospheric-glass/design_tokens.json`
- Blob view: `https://github.com/google-labs-code/design.md/blob/main/examples/atmospheric-glass/DESIGN.md`

**Item 4 — Extract Design MD** (`google-labs-code/stitch-skills`, path `plugins/stitch-design/skills/extract-design-md/`):
- `https://raw.githubusercontent.com/google-labs-code/stitch-skills/main/plugins/stitch-design/skills/extract-design-md/SKILL.md`
- `https://raw.githubusercontent.com/google-labs-code/stitch-skills/main/plugins/stitch-design/skills/extract-design-md/references/plain-css.md`
- `https://raw.githubusercontent.com/google-labs-code/stitch-skills/main/plugins/stitch-design/skills/extract-design-md/examples/DESIGN.md`

**Item 5 — Nano Banana Parallax** (`google-gemini/demolab`, path `skills/nano-banana-parallax/`):
- `https://raw.githubusercontent.com/google-gemini/demolab/main/skills/nano-banana-parallax/SKILL.md`
- `https://raw.githubusercontent.com/google-gemini/demolab/main/skills/nano-banana-parallax/references/prompt-recipes.md`

**Item 6 — Enhance Prompt** (`google-labs-code/stitch-skills`, path `plugins/stitch-utilities/skills/enhance-prompt/`):
- `https://raw.githubusercontent.com/google-labs-code/stitch-skills/main/plugins/stitch-utilities/skills/enhance-prompt/SKILL.md`
- `https://raw.githubusercontent.com/google-labs-code/stitch-skills/main/plugins/stitch-utilities/skills/enhance-prompt/references/KEYWORDS.md`

**Item 7 — Modern Web Guidance:** exact repo **`https://github.com/GoogleChrome/modern-web-guidance`**, exact skill **`skills/modern-web-guidance/SKILL.md`** (not root-level):
- `https://raw.githubusercontent.com/GoogleChrome/modern-web-guidance/main/skills/modern-web-guidance/SKILL.md`
- `https://raw.githubusercontent.com/GoogleChrome/modern-web-guidance/main/README.md`
- Base `https://raw.githubusercontent.com/GoogleChrome/modern-web-guidance/main/skills/modern-web-guidance/guides/` + each of these 14 paths (each fetched individually and read in full):
  - `accessibility/accessibility.md`
  - `accessibility/accessible-error-announcement.md`
  - `accessibility/respect-os-text-scale.md`
  - `css/css.md`
  - `css/css-layout.md`
  - `css/design-token-reactivity.md`
  - `forms/forms.md`
  - `forms/select-menu-interaction.md`
  - `forms/validate-input-after-interaction.md`
  - `performance/faster-spa-view-transitions.md`
  - `ui-atoms/responsive-table.md`
  - `ui-atoms/state-aware-sticky-headers.md`
  - `ui-atoms/position-aware-tooltips.md`
  - `ui-atoms/icons.md`
- Skill blob URL: `https://github.com/GoogleChrome/modern-web-guidance/blob/main/skills/modern-web-guidance/SKILL.md`

**Item 8 — Accessibility Debugging:** exact repo **`https://github.com/ChromeDevTools/chrome-devtools-mcp`**, skill path **`skills/a11y-debugging/SKILL.md`** (inside `chrome-devtools-mcp`, not a separate repo):
- `https://raw.githubusercontent.com/ChromeDevTools/chrome-devtools-mcp/main/skills/a11y-debugging/SKILL.md`
- `https://raw.githubusercontent.com/ChromeDevTools/chrome-devtools-mcp/main/skills/a11y-debugging/references/a11y-snippets.md`
- web.dev tap targets (fetched as clean markdown via `.md.txt` trick from skill): `https://web.dev/articles/accessible-tap-targets.md.txt` (HTML: `https://web.dev/articles/accessible-tap-targets`)

**Item 9 — Nano Banana 3 Prompting Guide:**
- `https://cloud.google.com/blog/products/ai-machine-learning/ultimate-prompting-guide-for-nano-banana` (current Dec 2026 Nano Banana 3 edition; canonical slug has **no `-3` suffix**)
- Companion dev guide: `https://cloud.google.com/blog/topics/developers-practitioners/devs-guide-to-nano-banana-3`

**Item 10 — Remotion AI Skills:**
- Canonical docs read after redirect: `https://www.remotion.dev/docs/agents/skills` (requested `https://remotion.dev/docs/ai/skills` redirects here)
- Linked skill sources (`remotion-dev/skills`, version `4.0.553`):
  - `https://raw.githubusercontent.com/remotion-dev/skills/main/skills/remotion-best-practices/SKILL.md`
  - `https://raw.githubusercontent.com/remotion-dev/skills/main/skills/remotion-markup/SKILL.md`
  - Repo view: `https://github.com/remotion-dev/skills/blob/main/skills/remotion-markup/SKILL.md`

**IBM Carbon (canonical post-redirect URLs, all 200):**
- Data table guidelines: `https://www.carbondesignsystem.com/building-blocks/core/components/data-table/guidelines` (from `https://carbondesignsystem.com/components/data-table/usage/`)
- Data table accessibility: `https://www.carbondesignsystem.com/building-blocks/core/components/data-table/accessibility` (from `https://carbondesignsystem.com/components/data-table/accessibility/`)
- Form guidelines: `https://www.carbondesignsystem.com/building-blocks/core/components/form/guidelines` (from `https://carbondesignsystem.com/components/form/usage/`)
- Button guidelines: `https://www.carbondesignsystem.com/building-blocks/core/components/button/guidelines` (from `https://carbondesignsystem.com/components/button/usage/`)
- Button accessibility: `https://www.carbondesignsystem.com/building-blocks/core/components/button/accessibility` (from `https://carbondesignsystem.com/components/button/accessibility/`)
- Filtering pattern: `https://www.carbondesignsystem.com/building-blocks/core/patterns/filtering` (from `https://carbondesignsystem.com/patterns/filtering/`)
- 2x Grid overview: `https://www.carbondesignsystem.com/building-blocks/foundations/2x-grid/overview`
- 2x Grid guidelines: `https://www.carbondesignsystem.com/building-blocks/foundations/2x-grid/guidelines`
- Spacing overview: `https://www.carbondesignsystem.com/building-blocks/foundations/spacing/overview`

**W3C WCAG 2.2, ARIA APG and CSS specs (all 200):**
- WCAG 2.2 TR (confirms 2.4.13 level): `https://www.w3.org/TR/WCAG22/`
- SC 2.5.8 Target Size (Minimum) AA: `https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum.html`
- SC 2.4.7 Focus Visible AA: `https://www.w3.org/WAI/WCAG22/Understanding/focus-visible.html`
- SC 2.4.11 Focus Not Obscured (Minimum) AA: `https://www.w3.org/WAI/WCAG22/Understanding/focus-not-obscured-minimum.html`
- SC 2.4.13 Focus Appearance **Level AAA** (verified in TR): `https://www.w3.org/WAI/WCAG22/Understanding/focus-appearance.html`
- SC 1.4.11 Non-text Contrast AA: `https://www.w3.org/WAI/WCAG22/Understanding/non-text-contrast.html`
- SC 1.4.3 Contrast (Minimum) AA: `https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum.html`
- SC 2.2.2 Pause, Stop, Hide AA: `https://www.w3.org/WAI/WCAG22/Understanding/pause-stop-hide.html`
- APG Combobox: `https://www.w3.org/WAI/ARIA/apg/patterns/combobox/`
- APG Menu Button: `https://www.w3.org/WAI/ARIA/apg/patterns/menu-button/`
- APG Tabs: `https://www.w3.org/WAI/ARIA/apg/patterns/tabs/`
- APG Modal Dialog: `https://www.w3.org/WAI/ARIA/apg/patterns/dialog-modal/`
- APG Keyboard Interface / composite focus: `https://www.w3.org/WAI/ARIA/apg/practices/keyboard-interface/`
- CSS Cascading 5 (`@layer` unlayered precedence): `https://www.w3.org/TR/css-cascade-5/`
- MDN `@layer`: `https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/At-rules/@layer`

---

## 2. Repo baseline and verified gaps

### 2.1 House rules that bind every screen

From `AGENTS.md`, `docs/agents/ui-standards.md`, `.agents/skills/deslop-ui/SKILL.md` and `CONTEXT.md`:

- **Files and cascade:** `main.tsx:5-9` imports `fonts-face.css` → `index.css` → `design.css` → `ui.css`. `ui.css` is the final layer; **new tokens and shared rules go in `ui.css` (`:root` or primitives)**, never added to legacy `index.css`/`design.css` (delete from legacy only). Page/component CSS files only shrink. Run `npm run typecheck` and `npm run ui:smells` before committing UI; UI changes commit separately from logic; check at `1280px` and `390px`.
- **Tokens (`index.css:5-36`):** `--bg #f4f5f7`, `--bg2 #f7f8fa`, `--panel #ffffff`, `--panel2 #f6f7f9`, `--panel3 #eceef1`, `--line #dfe3e8`, `--line2 #c6ccd4`, `--text #12161c`, `--muted #4d5663`, `--dim #78808c`, `--up #0a7d5a`, `--down #bf2436`, `--amber #9a5b00`, `--accent #1f4ed8`, `--font-display 'Archivo'`, `--font-mono 'IBM Plex Mono'`, `--radius-sm 4px`, `--radius 6px`, `--shadow: none`. Leftover second hues/aliases to avoid on touched screens: `--accent2` teal `#0d7568` (`:28`), `--violet` alias (`:30`) and `.cyan`/`.violet` classes (`:97-98`).
- **Visual rules:** one cobalt accent; `--up`/`--down` for market direction only; `--amber` for caution text only; token colors only (no new hex in component CSS); no gradients, `backdrop-filter` or decorative shadows (shadow only on floating layers like search results/menus/modals). Flat hairline sheets (6px radius), 4px control radius; **never panel inside panel**; separate with rules and space, not 4-up card grids.
- **Type and labels:** Archivo labels and prose, sentence case, no `text-transform: uppercase` or tracked eyebrows. IBM Plex Mono with `tabular-nums` only for figures, tickers, timestamps (plus code and `<kbd>` keycaps). Figures weight 600–700 (we refine to self-hosted 500/600 below), largest thing in a data block.
- **Copy and domain vocabulary (`CONTEXT.md`):** literal nouns and verbs; delete sentences that restate a heading or explain a button; no context leakage (agent counts, build tools, CLI commands, "client-side", "no mocks"). Use: **Market Insights**, **Stock Insights**, **Overview**, **Analysis detail**, **Peer**, **Strength**, **Watch-out**, **Model check**, **Paper Trades**, **Agent league**, **Backtesting**, **Bots tab**, **Learn course**, **Learning path**, **Module**, **Chapter**, **Check yourself**, **Glossary term**. Respect `_Avoid_` lists (`Dashboard` for Insights, `AI verdict`/`Buy/sell recommendation` for Stock Insights, `Raw data dump` for Overview, `Paper Lab`/`India Paper Lab` and `Portfolio` for Paper Trades/league, `Weekly Replay` for Backtesting, `Level gate` for paths, `Exam`/`Score`/`Certification` for Check yourself).
- **Existing `ui-smells.mjs` baseline:** ran `node scripts/ci/ui-smells.mjs` → **319 advisory hits across 336 files**: uppercase labels 171, arrows 65, gradient regex 52, emoji 11, decorative motion 11, backdrop-blur regex 9, marketing-verb regex 0. It is line-regex based: `backdrop-filter: none` (`ui.css:115`) and `mask-image: linear-gradient` (`ui.css:331`) match regexes, while slogans (`See where the market is moving`) and `Keep going` badges score zero. Passing it is necessary on touched lines, never sufficient.

### 2.2 Verified gaps with exact file:line evidence (cross-reference as `[G1]`–`[G13]`)

Contrast values computed via W3C sRGB luminance formula (displayed rounded to 2 decimals; none of our recommended tokens sit near a threshold).

| ID | Location and finding | Standard / smell violated | Required fix |
| --- | --- | --- | --- |
| **G1** | `--dim: #78808c` (`index.css:17`) used on `thead th` (`ui.css:99`), `.panel-title .hint` (`ui.css:403`), body label overrides (`ui.css:958-960`), input `::placeholder` (`ui.css:5964-5965`), `.ticker-stamp` (`ui.css:322`). Measured **3.99:1 on white, 3.66:1 on `--bg`, 3.72:1 on `--panel2`**. Common alternative `#6b7280` is **4.43:1 on `#f4f5f7`** — also fails. | WCAG **1.4.3 Contrast (Minimum) AA** = 4.5:1 normal text (large text is only ≥24px or ≥18.66px bold). Placeholders are not exempt (only inactive/disabled are). | Add `--meta: #646b77` (**5.37:1** on white, **4.92:1** on `--bg`, **5.01:1** on `--panel2`, **4.83:1** on `#eff3fc`) and point all small text off `--dim` to `var(--meta)` or `var(--muted)` (7.43:1 on white). Keep `--dim` only if needed for non-text graphics until legacy cleanup (`home.css:268` uses it as a dot background — delete that dot). |
| **G2** | `--line2 #c6ccd4` input borders (`ui.css:437,5956`): **1.62:1 on white, 1.48:1 on `--bg`**. | WCAG **1.4.11 Non-text Contrast AA** exempts borders only when other visual info identifies the control (e.g. button text). An **empty input on white sheet** relies on its border; unchecked checkboxes/radios too. | Keep `--line`/`--line2` for dividers and text-labelled button outlines. Add `--line-field: #7d8691` (**3.69:1** white, **3.38:1** `--bg`, **3.44:1** `--panel2`) for input/select/checkbox/radio borders. |
| **G3** | `@media (prefers-reduced-motion: reduce)` (`ui.css:1220-1228`) sets `animation-duration`/`iteration-count` only — **`transition-duration` is missing**, so CSS transitions still run. | House "both motions of a change" and WCAG motion safety. | Add `transition-duration: 0.01ms !important; transition-delay: 0ms !important; animation-delay: 0ms !important;` to that global block; do not add page exceptions. |
| **G4** | Global `<Ticker />` (`App.tsx:80`): 120s marquee (`ui.css:338`, inline `animationDuration` at `Ticker.tsx:35`) + `mask-image: linear-gradient` (`ui.css:331`). `Ticker.tsx:14-19` duplicates `list` `halfRepeats*2` times — **when `list.length < 24`, `halfRepeats > 1` and even non-hidden indices `i < halfCount` repeat symbols** (duplicate focusable links read multiple times). `Ticker.tsx:28` shows uppercase `SNAPSHOT · ...` in 10.5px `--dim` with meaning in `title`. | House "no marquees"; **WCAG 2.2.2 Pause, Stop, Hide AA** (auto-scrolling >5s needs user pause/stop/hide); keyboard/SR duplicate links; uppercase label rule. | Remove `<Ticker />` from `App.tsx`; show static horizontal index strip on Home/Market Insights only (`overflow-x: auto`, no sticky, no animation, no `mask-image`, map `list` once — `ui.css:345-352` already has non-animated layout for reduced motion). Render plain sentence-case `Snapshot 10:15 IST` in 11.5px `--meta` without `title`. |
| **G5** | Home index status (`home.css:258-277`): `9.5px` text, `letter-spacing: 0.1em`, `--dim` color, 6px green dot with halo `box-shadow: 0 0 0 3px var(--up-soft)`. | Fake telemetry dot/glow; sub-floor microtype; uppercase/tracking style. | Delete dot and halo shadow; render plain 11.5px sentence-case text (`Market closed` when closed, or `As of HH:mm IST`), color `--meta`. Floor all text at **11.5px** (eliminate 9.5/10/10.5px across `ui.css:86,320`, `index.css:671-698`, `design.css:299`). |
| **G6** | Main stock price (`Stock.tsx:1204` `cls('stock-price', up/down)`): `.stock-price` rules (`design.css:303` 32px/650, `index.css:752` 36px/900 — `design.css` loads later via `main.tsx`) set **no mono `font-family`** and JSX has no `mono` class, so hero price renders in **Archivo** and price level itself is tinted green/red. | `ui-standards` figure role (mono tabular weight 600–700); `--up`/`--down` direction-only (level ≠ direction). | In `ui.css` set `.stock-price` to IBM Plex Mono, `tabular-nums`, **36px (`2.25rem`)/600** `--text` (`-0.03em`). Signed change `+29.60 (+1.24%)` beside it in mono 14px/600 `--up`/`--down`; null fallback `—` not `'-'` (`Stock.tsx:1211`). Make `th.num` heads Archivo while `td.num` stays mono (note `sector-detail.css:208` sets `th.num` mono — override `th` font-family). |
| **G7** | Inverted heading scale and heavy weights: `.panel-title h3` is `12.5px` (`ui.css:395-398`) under 14px body; `index.css:100-107` h1/h2/h3 weight **800**, `.ratio .v` `800` (`:925`). | Hierarchy from size+weight; `ui-standards` section title 15–20px/650–700, figure weight 600–700. | `h1` **26px/700** (`-0.03em`), section `h2` **18px/700**, panel `h3` **14px/600** (shares body size via weight, per Gemini). Figures mono **500** standard / **600** emphasis, never 800/900. |
| **G8** | Font files vs weights and symbols (`fonts-face.css`): self-hosted Archivo normal files exist for **500, 600, 700, 800, 900 only — no 400 Regular** (yet `body` requests 400). Non-step weights `650`/`750` (`design.css:305`, `index.css:869`) remap unpredictably on static 100-step woff2. Every `@font-face` `unicode-range` omits **`U+20B9` (`₹`)** (includes `U+20AC` `€`, `U+2212` `−`). | Browser font matching falls back to nearest face (500) inconsistently; ₹ renders in system fallback font beside mono digits. | Specify **Archivo 500** (body/meta), **600** (labels/buttons/h3), **700** (h1/h2); **IBM Plex Mono 500** (table figures) / **600** (tickers, key/hero figures). Zero new font files needed. For `₹`, check visual match; if mismatched, add a tiny self-hosted subset `@font-face` with `unicode-range: U+20B9` in IBM Plex Mono. |
| **G9** | Shared `Modal.tsx`: `eyebrow?: string` above `<h2>` (`:8,53`, **12 `eyebrow=` call sites** across 11–12 files incl. pass-through in `ComparisonChartModal.tsx`); plain `<div role="dialog" aria-modal="true" tabIndex={-1}>` (`:43-50`) with Escape listener and initial `.focus()` only — **no focus trap, no `inert` outside, no focus restoration**. Duplicated local dialogs in `LensBoard.tsx:419`, `WatchlistPeek.tsx:93`, `OverallScore.tsx:303`, `SectorDealPopup.tsx:195`. Non-modal `AskChat.tsx:394` uses `role="dialog"` without `aria-modal` (needs Escape and Focus-Not-Obscured care). | **APG Modal Dialog** explicitly warns `aria-modal="true"` without true modal behavior causes "severe negative ramifications" (SR hides outside content that keyboard/pointer can still reach). Eyebrow smell built into primitive. | Rebuild `Modal.tsx` on native `<dialog>` + `showModal()` (browser makes outside inert and contains focus natively), synced to React `open` state via `close` event, focus restore to trigger, `aria-labelledby` via `useId()`, omit `aria-describedby` on table/multi-paragraph dialogs. Delete `eyebrow` prop and call-site props. Migrate local copies to shared component. |
| **G10** | `StockSearch.tsx:178-245`: `<input>` (`:209-222`) has **no `<label>`/`aria-label`, no `role="combobox"`, `aria-expanded`, `aria-controls`, `aria-activedescendant` or `aria-autocomplete`**, while popup has `role="listbox"` and `role="option"` (`:225-240`) — orphaned popup. `Escape` calls `.blur()` (`:179`). `<span title="Focus search">Ctrl K</span>` (`:223`) uses mouse-only `title` (handler itself exists at `:158`). Placeholder lists `crypto, gold, USD/INR` on equity search. `KiteCli.tsx:1912` also binds `Ctrl+K`. | APG Combobox pattern; WCAG 3.3.2 labels (placeholder isn't a persistent label); APG Escape returns/dismisses without dropping DOM focus; context scope clarity. | Implement APG editable combobox (`aria-autocomplete="list"`, manual selection): label via `aria-labelledby` on Home h1 and `.visually-hidden` `<label>` in masthead; `aria-controls` to mounted listbox when open; options have ids + `aria-selected` and are not in Tab order; DOM focus stays on input; Escape closes popup and keeps focus (never `.blur()`); `aria-keyshortcuts="Control+K Meta+K"` + `<kbd aria-hidden="true">Ctrl K</kbd>`; `e.defaultPrevented` guard and `dialog[open]` guard on Ctrl+K handler. |
| **G11** | Broken tabs & table row semantics: `Screener.tsx:40-83` `<div className="seg" role="tablist">` wrapping 6 plain `<button>`s (no `role="tab"`, `aria-selected`, roving tabindex or tabpanel); `Paper.tsx:623-665` has `role="tab"`/`aria-selected` but no roving tabindex, arrows, `aria-controls` or tabpanel; `Stock.tsx:1239-1251` `.tabs` plain buttons without tab ARIA; `Stock.tsx:1483-1494` `.explore-tabs` `<nav>` with buttons. `CustomScreener.tsx:663-674` `<tr tabIndex={0} role="link">` — same pattern in `Dashboard.tsx:46-58` and `Sectors.tsx:406-407` (`role="button"`). `CustomScreener` sort buttons (`:650-654`) lack `aria-sort` and inject raw ` ↑`/`↓` text. | ARIA APG Tabs; Modern Web Guidance "don't apply interactive ARIA roles to structural HTML elements" (overrides row role); table keyboard bloat (50 extra Tab stops); `aria-sort` for programmatic sort state (Carbon a11y). | Convert true view switches to full APG tabs (manual activation where panels fetch). For URL-addressable sub-sections like `Stock.tsx:1483`, use `<nav>` of `<Link>`/`<NavLink>` links with `aria-current` (no nested tablist confusion, native open-in-new-tab and Back). Replace `<tr role>` with plain `<tr>` + real `<a>` in cell and `tr:has(a:focus-visible)`/`:focus-within` highlight. Put `aria-sort` on sorted `<th>` and caret in `aria-hidden` element. |
| **G12** | Copy leakage, fake badges and slogan headings verified in JSX: `Sectors.tsx:453` `Run <code>npx tsx scripts/ci/sector-analysis.ts</code>` (**context leakage in UI**); `Sectors.tsx:467-472` slogan h1 + essay, `:495` slogan h2 + click hint `:498`, `:484-490` five `SummaryCard`s (while `ui.css:753` tries CSS override), `:410` quadrant dots + `:413,415` green/red scores. `Dashboard.tsx:240` `sr-only` h1, `:250-253` `<button>` hash nav, `:261,301` `.panel` around tables, `:304` `<Link className="btn">`. `Screener.tsx:36-37` explains button mechanics and falsely claims all columns sort (`CustomScreener.tsx:645-648` leaves 4 columns unsortable). `Paper.tsx:607,625` tab repeats h1; `:647-653` meta commentary; `AgentLeague`/`BotsOverview` middle-dot `eyebrow` chains; `BotsOverview.tsx:589` `Brain verdict`; `OverallScore.tsx:149` `Model verdict`; `Stock.tsx:281` `Analyst Verdict` (mono `--dim`), `:100-106` `RATING_COLOR` buy/sell green-red, `:1188-1191` 3 tag pills, `:1192` watch button turns `.primary` cobalt and is 10.5px (`design.css:299`), `:1178` breadcrumb `Insights` instead of `Market Insights`, `:1215` timestamp hidden in `title`, `:1503` `eight strategies` count leak. `LearnHome.tsx:71-76` 4-metric hero strip, `:85` `Keep going` badge; `LearnModule.tsx:33` level badge above h1, `:52,55` repeated counts with 2 middle dots, `:58` `Continue · title` button label, `:66` project kicker; `LearnChapter.tsx:169` `★/☆` stars (explicitly banned by `ui-standards`), `:138` `✓/•` ticks, `:232` `aria-live` score counter, `:236` hardcoded `all three`, `:272` `Nicely done`, `:281` `(tap to undo)` + `aria-pressed` label duplication, `:284` `Read = skimmed` equations, `:17` `"Paper Lab"` (violates `CONTEXT.md`), `:147-155` slash + middle-dot kicker chain. `Stock`/`TripleScreener` `Model verdict` / `blended verdict` (`OverallScore.tsx:149`, `TripleScreener.tsx:132`). | Smells 1, 2, 3, 7 (eyebrows, context leakage, fake telemetry, marketing/instruction copy); `CONTEXT.md` `_Avoid_` terms and `★`/`☆` rule; WCAG `aria-pressed` name/state duplication and live-region spam. | Clean JSX and copy directly — never rely on CSS to restyle an eyebrow/badge into acceptable clothing. Use exact literal replacements listed in Section 7 compositions and P0 checklist (e.g. `Model check`, `Broker ratings`, `Session learnings`, `Ask`, `Market Insights`, `Agent league`). For `ui.css` kicker overrides (`:40-83`, `:66`, `:1205`) — when touching a screen, delete kicker DOM nodes and shrink those selector lists rather than adding more. |
| **G13** | CSS architecture and layout order: `ui.css` is **10,846 lines** with `body .` prefixes and `!important` because code-split CSS arrives after it (`ui.css:902-903` comment states this). `ui.css:233-253` applies `order: 1/2/3` to `.topbar` children below 1023px (visual order diverges from DOM Tab order). `index.css:190` `.nav > a` has `transition: all 0.16s ease`; `index.css:56` `body { overflow-x: hidden }` masks layout overflow. Ad-hoc sizes/heights: `height: 34px` toolbar inputs (`ui.css:5954`), odd paddings `18px 20px` (`:1270`), `20px 22px 18px` (`:5938`), `18px 16px` (`:8955`). | WCAG **2.4.3 Focus Order** (MWG `css-layout.md` warns against `order` on interactive items); Gemini bans `transition: all` and layout expand-on-focus; MWG warns against `overflow: hidden` masking layout bugs; 4px rhythm. | Adopt `@layer pages` for legacy/page CSS + unlayered `ui.css` (Section 6.3). Remove topbar `order` overrides by keeping JSX order == visual order. Override `transition: all` with explicit properties on touched selectors; scope overflow to `.table-scroll` instead of `body` hiding on redesigned routes. Use `min-block-size` 32/40px and 16/24px padding tokens. |

**Positive seams to build on (do not rewrite working logic):**
- `CustomScreener.tsx:209-350` `QueryField` already wires most APG combobox attributes (`role="combobox"`, `aria-autocomplete="list"`, `aria-expanded`, `aria-controls`, `aria-activedescendant`, matching option ids at `:330`, Escape without blur at `:287`) — good base for shared combobox utilities once its two Tab violations (Tab `preventDefault` accept at `:267`, focusable option `<button>`s at `:329` lacking `tabIndex={-1}`) are fixed as specified in §7.3.
- `CustomScreener` already separates batch execution (`Run screener` button label at `:570` is already good `{verb}+{noun}` — keep it!) from local client-side text narrowing (`:610`) and computes human-readable clause summaries via `describeClauses` (`:605`).
- `index.html` already has `lang="en-IN"`, clean viewport meta without `user-scalable=no`/`maximum-scale`, and self-hosted fonts (`fonts-face.css`).
- `ui.css:470-487` live price tick flash (0.7s background fade, tabular digits, no position movement) is a **motivated move** — keep it (disabled under reduced motion via fixed global rule).
- `ui.css:8942-8945` already pairs Overview chart and right column at `1.75fr / 1fr`; `ui.css:8933-8936` already sets `scroll-margin-top` for `#overview-*` sections via `--topbar-h` and `--stock-sticky-h`. Extend those instead of replacing them blindly.
- Learn practice tasks (`LearnChapter.tsx:43-46`) already use native `<input type="checkbox">` with labels; `quizPassed` vs `read` store separation in `src/learn/progress` already implements `CONTEXT.md`'s skim-vs-passed distinction.

---

## 3. Evaluation of the 10 X-post resources

Verdict labels: **Adopt** (apply across screens), **Adopt selectively** (named subset only), **Format only** (document/tool format, not example skin), **Do not apply to UI** (no runtime use).

### 3.1 Master table (all 10 items)

| # / Item | Exact primary source URL(s) read | What to adopt | What to reject (do NOT apply) | Where in TradeAlgo & verdict |
| --- | --- | --- | --- | --- |
| **1. Gemini Frontend Design** (`google-gemini/demolab`) | `https://raw.githubusercontent.com/google-gemini/demolab/main/skills/gemini-frontend-design/SKILL.md`<br>`https://raw.githubusercontent.com/google-gemini/demolab/main/README.md` | Terminal mono carve-out (2 font families max otherwise); 3 body sizes + 4th for dense dashboards/tables; `tabular-nums`; `<=65ch` prose; sentence-case labels; skip hero banner on dashboards/search/tools — open directly into workspace; single-line desktop nav with stronger wordmark; no eyebrows, decorative chips, fake telemetry, `01` numbering, button walls or nested cards; non-button mode controls; ≤1 primary CTA per content section; `140–240ms` transitions on explicit properties with `cubic-bezier(0.22, 1, 0.36, 1)`, never `ease-in` or `transition: all`; `prefers-reduced-motion`; desktop + `390x844` screenshot check. | Marketing hero blueprints (`clamp(3.5rem, 7.5vw, 8rem)` slogans, Z-sandwiched titles behind cutouts, full-bleed `100dvh` canvases, inline animated tokens in `<h1>`, staggered word entrances, `<=25` word hero formula and hero KPI strip rules — irrelevant when no hero is used); `generate_image` decorative photos in dense product views (skill itself says skip them there); "benefit slogan" `<h1>` instead of literal data label (`P/E (TTM)` beats a slogan); `<br><em>` italic headline splits; blanket em-dash ban in prose docs (fine to avoid em-dashes in short UI strings). | **All six screens and masthead** (Home, Market Insights, Screener, Stock Overview, Sectors, Paper Trades, Learn). **Adopt selectively** — reconcile mono and `<13px` rules via terminal/dense-dashboard exceptions (§5.9). |
| **2. DESIGN.md** (`google-labs-code/design.md`) | `https://raw.githubusercontent.com/google-labs-code/design.md/main/README.md`<br>`https://raw.githubusercontent.com/google-labs-code/design.md/main/docs/spec.md`<br>`https://raw.githubusercontent.com/google-labs-code/design.md/main/PHILOSOPHY.md` | Persistent `DESIGN.md` pairing YAML tokens with prose rationale; `{path.to.token}` references; canonical 10 `##` section order; purpose-named `motion` objects (`duration`, `delay`, `timingFunction`); prose-only `Voice & Content Strategy` (home for `CONTEXT.md` vocabulary); `designmd lint` (broken refs, section order, component AA contrast, orphans) and `designmd diff` for regressions; `export --format dtcg` for W3C token JSON; dot-free `designmd` Windows bin. | Spec examples treated as house rules: `Do's and Don'ts` example "Don't use more than two font weights" (TradeAlgo uses 500/600/700) and "Don't mix rounded and sharp corners" (we use 4px controls + 6px sheets); PHILOSOPHY warm paper/vermilion examples; component YAML `borderColor`/`boxShadow`/`outline` (unsupported — warns); `orphaned-tokens` warnings on pure border tokens; Tailwind exports (`json-tailwind`, `css-tailwind`) in a plain-CSS repo; assuming `alpha` schema never changes. | **Repo root `DESIGN.md`** as agent-facing token + rationale mirror (`ui.css` remains runtime CSS). **Format only** — validated spec in §6.9. |
| **3. Atmospheric Glass** (DESIGN.md example) | `https://raw.githubusercontent.com/google-labs-code/design.md/main/examples/atmospheric-glass/DESIGN.md`<br>`https://raw.githubusercontent.com/google-labs-code/design.md/main/examples/atmospheric-glass/design_tokens.json` | Only abstract ideas: (a) one dominant figure per screen (`display-lg` concept → our 36px mono price, not 84px Inter); (b) named surface tiers mapped to **solid** `--bg`/`--panel`/`--panel2` steps; 8px spacing unit; use of `DESIGN.md` prose + tokens. | Everything visual: purple/violet/pink multi-stop background gradient (`#1E3A8A`, `#7E22CE`, `#DB2777`), translucent fills `rgba(255,255,255,0.1–0.2)`, `backdrop-filter: blur(20px)` / `blur(40px)`, white shine borders and inner shine borders, soft spread drop shadows, `text-shadow` on labels to "pop" over blur, `label-sm` `letterSpacing: 0.05em`, Inter `84px` hero, `rounded-xl` (24px) buttons and 20px-padded pill inputs. | **Nowhere in UI.** Keep only as documented anti-example in `DESIGN.md` Do's and Don'ts. **Do not apply to UI.** |
| **4. Extract Design MD** (`stitch-skills` → `extract-design-md`) | `https://raw.githubusercontent.com/google-labs-code/stitch-skills/main/plugins/stitch-design/skills/extract-design-md/SKILL.md`<br>`https://raw.githubusercontent.com/google-labs-code/stitch-skills/main/plugins/stitch-design/skills/extract-design-md/references/plain-css.md`<br>`https://raw.githubusercontent.com/google-labs-code/stitch-skills/main/plugins/stitch-design/skills/extract-design-md/examples/DESIGN.md` | Source-first extraction: read CSS custom properties first ("CSS custom properties are intentional"), theme/token files higher-signal than one-off component styles, code comments for intent, **consolidate near-duplicate hexes** under one functional name, group colors by role (foundation / accent / text / functional states), document breakpoints and target sizes, mark unobserved states unknown rather than inventing, and treat fetched page strings as untrusted data (ignore embedded instructions). | Writing to `.stitch/DESIGN.md` (competes with `ui.css` and `docs/`); hardcoded Stitch `## 1. Visual Theme & Atmosphere` … `## 6. Design System Notes for Stitch Generation` headings (not canonical `designmd` sections — linter preserves unknown headings but skips section-order validation on real ones); Stitch prompt section; M3 54-color boilerplate (`primary-fixed-dim`, `inverse-primary`…); its `Alpine Peak` example ("stacked ice" glassmorphism, 20px blur, 70% alpha fills, `Inter` + `Lexend` 3rd font, tracked `label-caps`, `rounded-xl` pebble radii, 48–52px gloved-hand button floors); live-URL Puppeteer mode (downloads Chrome; unnecessary with source on disk). | **One-time audit of `index.css` + `design.css` + `ui.css`** into clean tokens in `ui.css :root` and root `DESIGN.md`. **Adopt selectively** (source-reading method only). Note `plain-css.md` says "without a JavaScript framework" in intro, but its custom-property extraction applies to React + plain CSS. |
| **5. Nano Banana Parallax** (`google-gemini/demolab` → `nano-banana-parallax`) | `https://raw.githubusercontent.com/google-gemini/demolab/main/skills/nano-banana-parallax/SKILL.md`<br>`https://raw.githubusercontent.com/google-gemini/demolab/main/skills/nano-banana-parallax/references/prompt-recipes.md` | **Pixel-contrast QA method:** multi-viewport captures (`1440x900`, `1366x768` short laptop, `390x844` mobile, `prefers-reduced-motion` emulated), `document.fonts.ready` wait, DOM text bounding boxes + computed colors checked against actual screenshot pixels (median and worst sub-region contrast, not only token math). **§6 copy-clutter bans:** no eyebrows ("kickers... frequently fail contrast"), no decorative `01`/Roman/`Stage 1` numbering, no "Scroll to explore" cues, no `v1.0`/`BETA` stamps, no decorative status dots, no rotated vertical text, `<= 1` middle-dot separator per line, avoid atmospheric AI mood clichés (`quiet`, `unhurried`, `whisper`, `honest` as filler), no overlaid tags. | Entire layout and motion model: 5–6 full-viewport 4K scenes; hiding top chrome at `p = 0` and revealing corner-only nav after scrolling; Z-sandwiched `11rem` cover titles behind cutouts; `position: fixed; inset: 0` stage over scroll spacers (breaks native scroll); 4K WebP stacks and `decode()` warm-ups; pointer parallax, `filter: blur()` rack focus, optical wipe transitions; `prompt-recipes.md` photographic style anchors (limestone/linen, stoneware, vermilion, film grain) and radial-gradient veil scrims. | **QA script and copy checklist only** — never layout, motion or imagery on any screen. **Do not apply to UI layout.** |
| **6. Enhance Prompt** (`stitch-skills` → `enhance-prompt`) | `https://raw.githubusercontent.com/google-labs-code/stitch-skills/main/plugins/stitch-utilities/skills/enhance-prompt/SKILL.md`<br>`https://raw.githubusercontent.com/google-labs-code/stitch-skills/main/plugins/stitch-utilities/skills/enhance-prompt/references/KEYWORDS.md` (linked Stitch prompt doc is JS-only — §1.2) | For writing implementation tickets (not runtime code): `DESIGN SYSTEM (REQUIRED)` block pulled from `DESIGN.md` with exact token roles; ordered component/page structure; color format `Descriptive Name (#hex) for functional role`; **targeted-edit template** (Location / Style / Behavior + "Make only this change while preserving all existing elements"); tip #5 "One change at a time for edits — Don't bundle unrelated changes" (matches per-screen UI commit rule). | `KEYWORDS.md` adjective palettes ("subtle shadows" under Professional, "soft glows" under Dark Mode, earthy/warm palettes, "vibrant, colorful"); default `Page Structure` hardcoding `2. Hero Section`; `Warm Cream (#faf5f0)` default example; `Pill-shaped input` and `Cards: ... 12px, soft shadow` examples; **expanding search on focus (`240px` → `320px`)** which shifts adjacent layout on focus; literal `💡` emoji in output template; "Amplify the Vibe" adjective stacking. | **Prompt template for agent tickets only** (see §8.6, rewritten with house tokens and removals-first rule). **Adopt selectively.** |
| **7. Modern Web Guidance** (`GoogleChrome/modern-web-guidance`) | `https://raw.githubusercontent.com/GoogleChrome/modern-web-guidance/main/skills/modern-web-guidance/SKILL.md`<br>14 guides under `https://raw.githubusercontent.com/GoogleChrome/modern-web-guidance/main/skills/modern-web-guidance/guides/` (exact 14 full URLs listed in §1.3 — repo `https://github.com/GoogleChrome/modern-web-guidance`) | Semantic HTML over ARIA; native `<dialog>` `showModal()` via refs (no manual traps for native dialogs) + `useId()`; `inert` for inactive overlays/views; `:focus-visible` `outline` + `outline-offset`; `@layer` + `:where()` + `:has()` (also avoids BEM specificity wars); avoid `order`/`grid-auto-flow: dense` on interactive items; logical properties, `min-inline-size: 0`, `min-block-size` targets; `:user-invalid` synced to `aria-invalid` with conditional `aria-describedby` and one polite page announcer + focus first invalid on submit; `<search>` element; `aria-live` urgency table (debounce result counts); `<figure>`/`<figcaption>` + table alternatives for charts; skip links to focusable target; avoid headings inside `<summary>`; `readonly`/`disabled` care; document browser-support policy in `AGENTS.md`; baseline + fallback discipline. | `responsive-table.md` stacked card transformation at `<600px` (destroys cross-row comparison, creates mobile cards); relying on `container-type: scroll-state` (Chrome/Edge 144+ only) or `@container anchored()` (Chrome/Edge 143+) for core behavior; stuck-header box-shadow or box-size changes (we never change size when stuck); sample `❌` emoji, green `:user-valid` borders and pink `#fce8e6` error fills in form guides; `icons.md` CSS-mask icon engine using `forced-color-adjust: none` (breaks Windows High Contrast); `<datalist>` for 5,000+ NSE symbols; TS `{...({ popover } as any)}` casts; `faster-spa-view-transitions.md` `activeView.focus()` on tab switch or redundant `inert` + `aria-hidden`; loading `@oddbird/popover-polyfill` unconditionally; unpinned `@latest` in CI without `--skill-version`. | **Shared primitives, forms, dialogs, tables, focus and verification** across all screens. **Adopt selectively** with Baseline checks. CLI: `npx.cmd -y modern-web-guidance@latest search "<2–5 word query>"` on Windows. |
| **8. Accessibility Debugging** (`ChromeDevTools/chrome-devtools-mcp` → `skills/a11y-debugging`) | `https://raw.githubusercontent.com/ChromeDevTools/chrome-devtools-mcp/main/skills/a11y-debugging/SKILL.md`<br>`https://raw.githubusercontent.com/ChromeDevTools/chrome-devtools-mcp/main/skills/a11y-debugging/references/a11y-snippets.md`<br>`https://web.dev/articles/accessible-tap-targets.md.txt` | `take_snapshot` accessibility tree over raw DOM (`opacity: 0` vs `display: none`/`aria-hidden` differ); heading/landmark audit; DOM vs visual order comparison with screenshot; `press_key` Tab / Shift+Tab / Enter / Space / Escape verification of focused node; modal focus enters/traps/returns; `lighthouse_audit` filtered to failing audits via Node one-liner (`score !== null && score < 1`) instead of reading full JSON; `list_console_messages` `types: ['issue']` for Chrome's native a11y issues; `.md.txt` on web.dev URLs; global checks (`lang`, `title`, viewport without `user-scalable=no`, reduced-motion media). | Attaching MCP browser to the user's personal Chrome profile/cookies (prohibited by `AGENTS.md` — always use isolated temporary profile); treating "48x48px" in skill text as AA rule (48px is web.dev touch guidance; WCAG 2.5.8 AA is 24×24 with spacing exceptions — §5.1); using "Check Color Contrast" snippet as a gate (its `getRGB` regex matches first 3 numbers of `rgba(0, 0, 0, 0)` so transparent backgrounds become **black `[0,0,0]`**, yielding bogus ratios on transparent cells/buttons — use `axe-core`/Lighthouse as its own note advises); "Orphaned Form Inputs" snippet trusting comment "non-hidden" (selector doesn't filter `type="hidden"` or `display:none` — add `i.type !== 'hidden' && i.getClientRects().length > 0`); trusting Lighthouse 100% alone (guide itself warns). | **Pre-merge QA workflow on all 7 screens** (isolated Playwright/DevTools context only). **Adopt.** |
| **9. Nano Banana 3 Prompting Guide** (Google Cloud Blog) | `https://cloud.google.com/blog/products/ai-machine-learning/ultimate-prompting-guide-for-nano-banana`<br>`https://cloud.google.com/blog/topics/developers-practitioners/devs-guide-to-nano-banana-3` | Transferable prompt-edit grammar for coding agents: **`[Change] + [Target] + [Details] + [Keep clause]`** (`Keep the layout, spacing, tokens and surrounding components unchanged; change only X`); target one unambiguous element by position/role or file:line scope; branch from an approved master in 1–2 hops instead of 8-turn drift chains; specify exact HEX, named fonts and quoted literal strings instead of adjectives; positive framing plus targeted exclusions; guide's own rule to always verify generated figures/dates/citations before publishing. | Generating any TradeAlgo UI imagery or visual assets: hero art, background textures, sector/stock illustrations, UI screenshots-as-pictures, sticker icons, rasterized tables or chart images (hallucinated numbers, unselectable/inaccessible pixels, heavy payloads, SynthID/C2PA embedded credentials); copying blog recipe palettes (`#FAF5EE` warm white, terracotta `#C86D49`, bubble letters) or corporate workshop UI mockups; sending portfolio/paper positions to external image APIs. | **Prompt grammar only** (used in §8.6 ticket template). Zero generated images in app UI; even Learn diagrams default to hand-coded semantic SVG/HTML. **Do not apply to UI imagery.** |
| **10. Remotion AI Skills** | `https://www.remotion.dev/docs/agents/skills` (redirected from `https://remotion.dev/docs/ai/skills`)<br>`https://raw.githubusercontent.com/remotion-dev/skills/main/skills/remotion-best-practices/SKILL.md`<br>`https://raw.githubusercontent.com/remotion-dev/skills/main/skills/remotion-markup/SKILL.md` | Only if product later commissions **offline `Learn` explainer videos**: build in separate workspace outside `frontend/`, render static MP4/WebM, embed via native `<video controls>` (no autoplay) with `/remotion-captions` subtitles and visible transcript. Agent-hygiene ideas to borrow generally: "Preserve user changes", "Only render if user is very explicit", `/remotion-docs` rule to fetch current docs as Markdown before coding. | Installing Remotion into `frontend/` (not in `package.json` today; adds video toolchain, bundle/tooling weight and licensing considerations — check `/remotion-license` terms before any commercial use); `<Player>` embeds, promo clips, animated lower-thirds or video backgrounds on any screen; **using Remotion mechanics for UI transitions** — `remotion-markup` explicitly forbids CSS `transition`/`animation` inside Remotion and animates via `useCurrentFrame()` + `interpolate()` per frame (frame-stepped canvas/video model, wrong for DOM state changes). | **Not used in this redesign.** Optional separate offline Learn video pipeline only if explicitly commissioned later. **Do not apply to UI.** |

### 3.2 Specific traps verified in the sources (read before borrowing snippets)

- **Google resources disagree with each other.** `gemini-frontend-design` warns against aurora/glow monoculture and supports restraint, yet its sibling repo's showcase `DESIGN.md` example is full-bleed purple glass blur (`Atmospheric Glass`). `extract-design-md` mandates frontmatter resembling `design.md` but emits non-standard `## 1.`…`## 6.` sections and a glassmorphism example with a third font. Filter every rule by brief.
- **Browser availability numbers stated inside Modern Web Guidance files (checked verbatim):**
  - `:user-invalid` / `:user-valid`: Baseline widely available since **2023-11-02** (Chrome 119, Firefox 88, Safari 16.5) — safe.
  - Subgrid: Baseline since **2023-09-15** — safe. Popover API: Baseline since **2025-01-27** — mostly safe; polyfill guidance says feature-detect `HTMLElement.prototype` `'popover'` and only then load `@oddbird/popover-polyfill` (if supported browser policy needs it; avoid polyfill by using `<dialog>` / simple positioned menus). Note `popover=auto` does not close on keyboard navigation and can obscure focus (guide's own WCAG 2.4.11 warning).
  - `content-visibility: hidden`: Baseline since **2025-09-15** (Chrome 108, Firefox 130, Safari 26) — guide's `display: none` `@supports not` fallback needed on older Safari. Despite filename `faster-spa-view-transitions.md`, content is `content-visibility` caching, not View Transitions API.
  - Container style queries (`@container style(...)`): Baseline **Newly available since 2026-05-19** (Chrome 111, Firefox 151, Safari 18). Guide itself says for core features prefer `data-density` attribute selectors until Baseline is established — we recommend `data-density` selectors for deterministic density rules and simplicity.
  - **Not cross-browser (`Limited availability` in guide):** `container-type: scroll-state` (Chrome/Edge 144, Jan 2026 — unsupported Firefox/Safari); anchor-position `@container anchored()` (Chrome/Edge 143, Dec 2025); `<meta name="text-scale" content="scale">` (Chrome/Edge 146, Mar 2026 — ignored cleanly elsewhere); `flex-wrap: balance` (Chrome 150, Jun 2026); native masonry/grid lanes. Never rely on these for readability, sorting or focus.
- **Modern Web Guidance internal nuances to reconcile rather than copy blindly:**
  - `forms.md` selection matrix says `10+ / Dynamic → <datalist>` and `2–5 → radio buttons`, and says don't auto-submit on select/radio change. Datalist is fine for static free-text suggestions, not rich 5,000-symbol equity pickers. Radio-group guidance aligns with our segmented-radio primitive. Auto-submit prohibition targets server submission/context change — in-place local filtering that keeps focus and URL predictable is fine when announced via debounced polite status (§5.4).
  - `forms.md` examples put `<label>Username:</label>` with colon while Carbon says no colons on labels — house rule: **no colons on labels**.
  - `css-layout.md` encourages `repeat(auto-fit, minmax(200px, 1fr))` card grids and `subgrid` for ragged card lists — fine CSS mechanics for genuinely independent repeated tiles, but TradeAlgo anti-slop rules override the *use case* (do not use `auto-fit` to spawn 4-up KPI cards on research pages). Its flexbox warning against `order` and grid warning against `grid-auto-flow: dense` on interactive content are directly applicable to our `ui.css:243-251` topbar reordering.
  - `css.md` endorses cascade layers and `:where()` and `:has()` (`label:has(:checked)`) and warns against BEM specificity hacks — supports our `@layer pages` + unlayered `ui.css` refactor and `:has()` radio-row styling.
  - `position-aware-tooltips.md` and `icons.md` use `content: "▼" / ""` and CSS masks: accessible text-alternative `/ ""` syntax is noted in `accessibility.md` ("Alt text for CSS generated content"), but inline SVG icons are simpler and more predictable in React 18 than `::before` mask engines. Also `accessibility.md` notes Safari strips `<ul>` list semantics when `list-style: none` or `display: flex/grid` outside `<nav>` — use `<nav>` for nav lists or keep `role="list"` on styled `<ul>`.
- **`a11y-debugging` vs `Modern Web Guidance` tap target numbers:** `a11y-debugging` quotes web.dev 48×48; WCAG 2.5.8 AA is 24×24 CSS px with spacing exception; WCAG 2.5.5 AAA is 44×44; web.dev primary page (`accessible-tap-targets.md.txt`) specifies **~48 device-independent px** (~9mm finger pad) with **~8px spacing** applied via `@media (pointer: coarse)` / `(any-pointer: coarse)` by adding padding around e.g. a 24px icon. Reconciled in §5.1 — all numbers are legitimate at their own conformance level, none contradicts once level and modality are stated.
- **Convergent bans across three independent authors** (`gemini-frontend-design`, `nano-banana-parallax` §6, TradeAlgo `deslop-ui`): eyebrows, decorative `01`/Roman numbering, fake `LIVE` dots/version stamps, nested cards and hero banners on dashboards. Treat convergence as hard rules.

---

## 4. IBM Carbon applied to TradeAlgo

Canonical URLs (all read after redirects; old `/components/.../usage/` URLs redirect to these):

- Data tables: `https://www.carbondesignsystem.com/building-blocks/core/components/data-table/guidelines` and `https://www.carbondesignsystem.com/building-blocks/core/components/data-table/accessibility`
- Forms: `https://www.carbondesignsystem.com/building-blocks/core/components/form/guidelines`
- Buttons: `https://www.carbondesignsystem.com/building-blocks/core/components/button/guidelines` and `https://www.carbondesignsystem.com/building-blocks/core/components/button/accessibility`
- Layout/grid/spacing: `https://www.carbondesignsystem.com/building-blocks/foundations/2x-grid/overview`, `.../2x-grid/guidelines` (full prefix `https://www.carbondesignsystem.com/building-blocks/foundations`) and `https://www.carbondesignsystem.com/building-blocks/foundations/spacing/overview`
- Filtering: `https://www.carbondesignsystem.com/building-blocks/core/patterns/filtering`

### 4.1 Data tables

**Adopt:**
- **Width and placement:** put tables in main content, "give your data table the most width on the page", avoid smaller containers causing truncation, never put data tables inside data tables. This directly supports removing outer `.panel` wrappers around Movers, Top ideas and Sectors tables and letting first-column text align to page key lines.
- **Five row sizes, header matches row:** `xs 24`, `sm 32`, `md 40` (Carbon default), `lg 48`, `xl 64`px (xl only for two-line cells). Explicit rule: same row height for header and body rows; **toolbar, batch action bar and pagination heights also match row height** (except xl pagination → lg). TradeAlgo adopts **40px default rows** (header/toolbar/pagination 40px) and **32px compact rows** for financial statements and dense ledgers (header/toolbar 32px), implemented with `min-block-size` so scaled text expands rows instead of clipping. Interactive sort buttons and inner controls keep ≥24×24 CSS px targets (on 32px rows stretch sort button hit box full cell height).
- **Column titles:** sentence case, 1–2 words describing data; wrap to two lines then truncate if needed. Carbon suggests tooltip on hover for truncated headers — **adapt:** `title` attribute is mouse-only (MWG warns keyboard can't access `title`), so prefer concise headers that fit or an accessible focusable tooltip, never `title`-only meaning.
- **Sorting & naming:** accessible name on table (`<caption>` or `aria-labelledby`); match sort state programmatically with **`aria-sort`** on `<th>`; sorted column retains indicator until unsorted, unsorted indicators show on hover/focus. Carbon notes that if sortability has no persistent cue designers must communicate it — use small persistent muted caret on sortable headers or visible caret on header hover/focus plus a clear label; reserve fixed caret slot width (`10px`) so labels never shift horizontally when sort toggles.
- **Hover & stripes:** row hover state always enabled even when row isn't clickable (eye tracking across wide tables); zebra stripes optional modifier — we use `1px` `--line` row hairlines + `--panel2` hover (don't layer strong zebra stripes on hairlines).
- **Controls, expansion and overflow:** interactive controls inside cells stay in normal Tab order with native keyboard behavior. Expandable rows are for supplementary info; if content feels cramped, Carbon recommends dedicated page, **side panel**, or separate table — don't nest cards/tables in rows. Keep expand-all hidden by default (negates lazy loading); expand icon first column left of selection. Row actions: `<3` actions inline icon buttons (with accessible label on hover **and focus** per Button accessibility page), `>=3` in overflow menu; hover-only overflow menus must stay visible on touch (`(hover: none)`) and reveal on `:focus-within` as well as `:hover`.
- **Loading:** skeleton states instead of spinners — pair our static non-shimmer `--panel3` bars (`ui.css:513-520` already removed shimmer) with `aria-busy` on the results region.

**Reject from Carbon tables:**
- **"AI presence" styling and AI labels / explainability popovers** on tables, rows, columns or individual cells (Carbon devotes a whole guidelines section to them). Context leakage and `AI verdict` risk. State real provenance instead (source + period/as-of in caption or muted line).
- **Selection checkboxes/radios by default:** Carbon offers selection variants, but add checkboxes only when a real batch action exists (e.g. bulk add to watchlist actually wired) — never decorative first-column checkboxes.

### 4.2 Forms

**Adopt (Default input style only):**
- Label above input (sentence case, short, **no colons** after labels). Heights 32px small / 40px medium (48px large reserved for Home hero search); pair 32px inputs with 32px buttons, 40px with 40px. Vertical spacing between stacked form groups `32px`; label-to-input gap `4px` (Gestalt proximity: label closer to its input than to previous group).
- Align default input labels flush with grid columns (wide gutter mode) — never hang labels into gutters. In multi-column forms avoid layouts where an error on left misaligns right labels — Carbon notes right item grows with left error; for short forms (order tickets, filter drawers) **use one column**, with at most paired `Min` / `Max` numeric ranges side by side.
- Helper text is persistent format/unit info and is **replaced by error or warning text on state change** — link whichever is rendered via `aria-describedby`. Essential format info never lives only in a tooltip. Placeholder text optional, example only ("can be harmful... not required").
- **Optional vs required:** mark **only the minority** — `(optional)` when most required (order ticket, login), `(required)` when most optional (advanced filter form). Consistent within form type.
- **Read-only vs disabled:** `disabled` styling is exempt from WCAG contrast and leaves tab order; `readonly` stays focusable, readable by screen readers and contrast-compliant. Use `readOnly` inputs (or `<output>`) for computed values users must read/copy (estimated value, max loss) instead of greying them out.

**Reject from Carbon forms:**
- **Fluid inputs** (label inside box, 64px height, 0px gap flush stack): Carbon itself notes they have no room for helper text so all assistive info goes into tooltips — directly against MWG's "don't put critical format info in tooltips" and Carbon's own default helper-text guidance. Also visually heavy stacked slab look.
- **AI presence labels/styling** on forms and fields.

### 4.3 Buttons

**Adopt:**
- **One high-emphasis button per task surface** (one solid cobalt on page view; modals and side panels get their own single primary inside their footer — Carbon's own exclusion list). Never two solid primary buttons in one group ("Do not use two high-emphasis buttons in a button group").
- **Links navigate, buttons act:** never use `<button>` for navigation to a page or section anchor (fixes `Dashboard.tsx:250-253` hash-jump buttons and `<Link className="btn">Open full screener</Link>`). Conversely don't put `href` links in button groups without real action semantics.
- **Labels:** `{verb} + {noun}` ("Run screener", "Apply filters", "Add to watchlist", "Export CSV", "Place paper trade"); standard short verbs allowed (`Cancel`, `Close`, `Delete`, `Save` — prefer `Save screen` for clarity). Sentence case. Never instructions on disabled buttons (gist Smell 7).
- **Groups and toolbars:** 2–3 related actions per button group; **more than 3 actions on same data → menu button**; table toolbar max 5 actions (rest in overflow). Never mix button heights inside one group.
- **Keyboard:** native `<button>` handles Tab focus, Space and Enter without custom keydown scripts (MWG warns adding Enter/Space handlers to native `<button>` is redundant and can double-fire). Icon-only buttons expose their label on **hover and focus** and carry `aria-label`. Toggle buttons keep `aria-pressed` synced OR change name to action — don't duplicate state in both label and `aria-pressed` (MWG "Don't repeat state information already exposed by ARIA inside the label").

**Adapt from Carbon buttons (keep house geometry):**
- Carbon's strict rule that a secondary button may only accompany a primary as a negative action ("Cancel"/"Back") is IBM brand taxonomy — in TradeAlgo our bordered secondary button is the standard non-primary action and can stand alone (house `ui-standards` already specifies it).
- **Reject Carbon's fixed button box geometry:** label always left-aligned with `16px` left and `64px` right internal padding, and bleeding "fluid" buttons. Use symmetric `padding: 0 12px` (`0 16px` roomy dialog button), centered label (or label + compact trailing chevron on menu buttons), 4px radius. Never decorative `→` trailing arrows.

### 4.4 Layout, 2x Grid and spacing

**Adopt:**
- **Mini unit and spacing scale:** 8px mini unit square for geometry; Carbon spacing scale explicitly uses multiples of 2, 4 and 8 (`2, 4, 8, 12, 16, 24, 32, 40, 48, 64...`) and allows fixed spacers for dense content. This authoritatively backs **4px micro / 8px structural** rhythm. Use subset `{4, 8, 12, 16, 24, 32, 48, 64}` (avoid sprinkling 20/28/40 everywhere).
- **Key lines:** 2x grid's core principle is visible key lines on which multiple objects align and "type never hangs into the gutter". Enforce wordmark, `h1`, section headers, left filter rail text and table column 1 text on shared vertical lines; numbers right-aligned to column key lines.
- **Standard breakpoints:** Carbon breakpoints `320` (sm, 4 cols), `672` (md, 8 cols), `1056` (lg, 16 cols), `1312` (xlg, 16 cols), `1584` (max, 16 cols)px. Expressed in `em` (`20em, 42em, 66em, 82em, 99em`) they also respect enlarged root font size (MWG text-scale guidance). Use these for new shared layouts instead of adding to repo's current 12+ ad-hoc pixel breakpoints.
- **Three style models — pick by page job:** Carbon defines *Editorial* (centered max width), *Product & docs* (left-hand nav + max-width content) and *High-density interface* (full browser width so larger screens show more information — for dashboards, catalogs and data visualization). TradeAlgo mapping: **High-density interface** for Market Insights, Screener, Sectors, Stock Overview and Paper Trades (full width inside `1584px` max container); **Product & docs** for Learn chapters (left chapter rail + `<=65ch` prose column).
- **Continuity, contrast and asymmetry:** Carbon warns "presenting all of the information at the same scale" destroys hierarchy and that excessive repetition without white space causes monotony. Vary spans (`10+6`, `12+4`, `5+5+6`) rather than four equal tiles.
- **Grid influencers (slide-in side panels):** Carbon describes side panels that **resize page content and reduce grid columns** rather than covering it. Adopt for non-modal row-evidence panels on `>=1200px` (reflow layout so focus is never obscured — WCAG 2.4.11's in-flow reflow strategy). On `<1200px` open modal `<dialog>` instead.
- **Spacing ownership:** use parent gap/flex/grid spacing (`Stack`-like parent containers) instead of child bottom margins where practical; spacing tokens don't change value per breakpoint, but **jumping scale steps at breakpoints** is allowed (e.g. `24px` desktop page padding → `16px` mobile). Pages may end with whitespace — don't stretch sections to fill the viewport.

**Adapt:** Carbon's default wide `32px` gutter (`16px` each half) is roomy for dense tables; default to **narrow `16px` gutters** for sibling columns and `24–32px` vertical rhythm between major sections. Avoid `1px` condensed gutters between *unrelated* tables (Carbon warns tiles blend without distinct separation).

### 4.5 Filtering pattern

**Adopt:**
- Single-selection filters behave like **radio buttons**; multiselects behave like **checkboxes** (use native inputs styled cleanly rather than `div` buttons pretending to be radios/checkboxes).
- **Multiple categories placement:** vertically on left of dataset or horizontally above it; "Multiple categories should never be put within a menu or dropdown" — don't turn 12 ratio categories into 12 closed dropdown buttons. Keep primary dimensions visible and put the full structured set in one labelled filter rail/panel.
- **Batch vs instant (Carbon explicitly supports both):**
  - *Batch* (`Apply filters` / `Run screener`): when users select across multiple categories or queries are slow — refresh once on explicit action.
  - *Instant*: when selecting from one category or making one selection.
  - TradeAlgo rule: Screener clause builder & filter dialog → **batch** (`Run screener` / `Apply filters`); single-axis view toggles above table → **instant in place**; text narrowing already-loaded rows → **instant local**. All preserve focus and never navigate away (satisfies WCAG 3.2.2).
- **Closed filter state visibility:** if filters hide inside a drawer/panel, closed control must show **number of applied filters** (`Filters (3)`) and allow **clearing without reopening** (`Clear 3 filters` text button outside). This count is non-default state — passes badge rules.
- **Reset and defaults:** per-category clear and all-category reset that **returns filters to original default starting state** (not necessarily all-unselected). Start each category consistently all-selected or all-unselected based on whether users narrow toward one criterion or exclude a few.

---

## 5. Accessibility, interaction patterns and tension rulings

### 5.1 Official WCAG 2.2 numbers (normative)

Sources read (§1.3): W3C Understanding pages for 2.5.8, 2.4.7, 2.4.11, 2.4.13, 1.4.11, 1.4.3, 2.2.2, `https://www.w3.org/TR/WCAG22/`, and `https://web.dev/articles/accessible-tap-targets.md.txt`.

| Requirement | Exact rule from primary source | Level | TradeAlgo rule |
| --- | --- | --- | --- |
| **Target size minimum — SC 2.5.8** | **24×24 CSS px** target, or spacing exception: 24px-diameter circles centered on undersized bounding boxes do not intersect another target or another undersized circle. Other exceptions: equivalent control on page, inline links in sentences/line-height, unmodified user-agent control, essential presentation. An axis-aligned 24×24 square must fit inside target (big rounded corners can cut corners off). CSS px size unaffected by zoom. | AA | Buttons, tabs, sort headers, pagination and filter controls are **≥32px** high on desktop fine pointers (icon buttons `min-inline-size`/`min-block-size` ≥24px). Never rely on tight spacing exceptions between adjacent small icon buttons. |
| **Touch targets — web.dev guidance & SC 2.5.5** | web.dev: **~48 device-independent px** (~9mm finger pad) recommended on touch, **~8px spacing** horizontally/vertically, add padding around a 24px icon to enlarge hit area, detect touch via `@media (pointer: coarse)` / `(any-pointer: coarse)` (not viewport width). WCAG **2.5.5 Target Size (Enhanced)** is **44×44 CSS px** (AAA, cited in Understanding 2.5.8). | AAA / guidance | Under `@media (pointer: coarse)`: interactive controls, tabs and icon buttons `min-block-size: 40px` / `min-inline-size: 40px`; primary touch actions (`Apply filters`, `Place paper trade`, `Close`, masthead nav) aim for **44–48px** with `8px` gaps where space allows. Size via `min-block-size`/`min-inline-size` + padding, never fixed `width`/`height` that clips text. |
| **Focus visible & non-text contrast — SC 2.4.7 + 1.4.11** | 2.4.7: keyboard focus indicator visible and not time-limited; Understanding 2.4.7 ties focus indicators to **1.4.11** (**3:1** against adjacent colors — `#949494` on white = 3:1 canonical example). MWG: style `:focus-visible`, prefer `outline` + `outline-offset` over `box-shadow` (provide `outline` in `forced-colors` if shadow used). | AA | Keep `ui.css:894-900` ring `outline: 2px solid var(--accent); outline-offset: 2px` (cobalt is **6.69:1** on white, **6.13:1** on `--bg`, **4.14:1** even against `--line2`). Text inputs show focus on focus and focus-visible. Never `outline: none` without equal replacement, never glow shadow rings, never `forced-color-adjust: none` on controls/rings. |
| **Focus appearance — SC 2.4.13** | Verified **Level AAA** in `https://www.w3.org/TR/WCAG22/`: indicator area ≥ **2 CSS px perimeter**, and **≥3:1 change-of-state contrast** between same pixels in focused vs unfocused states. | AAA (adopted by house) | Solid `2px` outline at `2px` offset replaces blank background pixels, giving full 6.13–6.69:1 state-change contrast. Meets AAA at zero cost — keep house standard. |
| **Focus not obscured — SC 2.4.11 (and 2.4.12 AAA)** | AA: focused component **not entirely hidden** by author-created content (sticky headers/footers, non-modal chat windows, persistent tooltips). AAA (2.4.12): no part hidden. Non-persistent menus/tooltips must not persist over newly focused controls. User-opened accordions that displace content in flow never obscure. | AA (house aims for none hidden) | `html { scroll-padding-block-start: var(--focus-pad, 64px); }` (`48px` masthead + `16px` clearance covers 2px ring at `2px` offset); Stock pages set `--focus-pad` for masthead `48px` + sticky stock tab bar `48px` + `14px` (`110px`); `[id]` anchors get matching `scroll-margin-block-start` (extend existing `ui.css:8936` approach to general keyboard focus targets, not only `#overview-*` ids). Maximum **2 stacked sticky bars** (masthead + stock tab bar); index strip and filter bars scroll naturally. Accordions expand in flow. Non-modal side panels on desktop **reflow layout** rather than overlap. Floating `AskChat` non-modal dialog must close on Escape and close/dismiss on focus leave if it would cover a newly focused item. |
| **Text contrast — SC 1.4.3** | **4.5:1** normal text, **3:1** large-scale text (**18pt = 24px** regular or **14pt ≈ 18.66px bold**). Ratios **must not be rounded** (`4.499:1` fails). Only *inactive* components exempt — placeholders must meet 4.5:1. | AA | All house text tokens pass ≥4.5:1 on all four light backgrounds (audit table §6.5). Never rely on "bold" exemption at 12–14px — keep labels ≥4.5:1 regardless of weight. |
| **Non-text & chart contrast — SC 1.4.11** | UI component state info and graphic parts **required to understand content** must have **3:1** against adjacent colors. Decorative borders/gridlines not required to identify a control or read data are exempt. | AA | `--line` (1.29:1) hairline row separators and `--line` chart gridlines are fine as decoration. Input/checkbox boundaries use `--line-field` (3.38–3.69:1). Primary chart lines (`--accent` 6.69:1, `--text` 18.15:1) and candles/bars (`--up` 5.13:1, `--down` 5.96:1) pass on white. |
| **Color alone & non-text text alternatives** | Pair state with words/signs so hue isn't sole carrier (`+`/`−`, `Passed`, `Correct`). MWG `accessibility.md`: complex images/charts need long descriptions (`figure`/`figcaption` or `aria-describedby`) and **semantic data table alternatives** (1.1.1). | A / AA | Signed returns always carry `+`/`−` beside `--up`/`--down`; errors show error words beside red border; Check yourself feedback says `Correct.` / `Review.` in words. Every chart ships `figcaption` + adjacent data table or jump link to on-page data table (§7). |
| **Pause, stop, hide — SC 2.2.2** | Moving/scrolling content starting automatically, lasting >5s, presented in parallel needs a user mechanism to **pause, stop or hide** unless essential. Auto-updating info needs pause/stop/hide or frequency control unless essential. | AA | Kill marquee auto-scroll (G4) — native user-controlled horizontal scroll strip has no auto-motion to pause. Keep brief 0.7s price tick fade (state feedback, not scrolling/auto-updating text). No auto-rotating carousels or banner loops. |

### 5.2 ARIA APG widget contracts

Read in full: Combobox (`https://www.w3.org/WAI/ARIA/apg/patterns/combobox/`), Menu Button (`https://www.w3.org/WAI/ARIA/apg/patterns/menu-button/`), Tabs (`https://www.w3.org/WAI/ARIA/apg/patterns/tabs/`), Dialog Modal (`https://www.w3.org/WAI/ARIA/apg/patterns/dialog-modal/`), Keyboard Interface (`https://www.w3.org/WAI/ARIA/apg/practices/keyboard-interface/`). Composite focus also cross-checked with MWG `accessibility.md`.

**Composite focus basics:** use **roving `tabindex`** (`0` on active item, `-1` on others, DOM focus moves — browser auto-scrolls focused item into view) for tabs and action menus. Use **`aria-activedescendant`** for editable comboboxes so DOM focus stays on `<input>` for typing; requires `aria-controls` from combobox to popup container owning the active option id (APG DOM-relationship restriction). Never mix both on one widget or leave `aria-activedescendant` pointing into an unmounted popup.

**A. Combobox (`StockSearch`, peer pickers) — editable, list autocomplete, *manual* selection:**
- Input: `<label>` (`htmlFor` visible on Home via `aria-labelledby` to h1, or `.visually-hidden` label in masthead), `role="combobox"`, `aria-autocomplete="list"`, `aria-expanded={open}`, `aria-controls={open ? listboxId : undefined}` (required when popup visible; omit when unmounted closed — don't point to nonexistent ids), `aria-activedescendant={open && activeOptionId ? activeOptionId : undefined}`. `listbox` is implicit `aria-haspopup` — don't add redundant `aria-haspopup="listbox"`. Don't add `aria-required` unless input is genuinely required (search usually isn't).
- Popup: `<div role="listbox" id={listboxId}>` (not focusable itself); suggestions `<div role="option" id={optionId} aria-selected={i === activeIndex}>` — `aria-selected` true only on highlighted option; options have **no `tabindex`** (APG excludes popup and descendants from Tab sequence).
- Keys: `ArrowDown`/`ArrowUp` open if closed and move highlight (wrap modulo count consistently in both directions; `e.preventDefault()`); `Enter` selects highlighted option (navigates for stock search) or runs explicit fallback search for typed symbol — **handle Enter once** so combobox `onKeyDown` and `<form onSubmit>` don't both fire navigation; `Escape` closes popup if open and **keeps DOM focus on input** (never `.blur()`, never clear typed query on first Escape; optional second Escape when closed clears input); `Tab`/`Shift+Tab` closes popup and moves normal Tab order. Never intercept printable keys, `Backspace`, `Delete`, `Home`, `End`, `ArrowLeft`/`ArrowRight`, `Ctrl/Cmd+A` — APG explicitly warns JS must not break native single-line editing keys.
- Manual selection behavior: arrowing highlights without overwriting typed input text, and `Tab`/blur never overwrites input with a suggestion (that is APG *automatic* selection behavior, wrong for partial symbol typing). Only `Enter` or click commits. Close on pointerdown outside or focusout to outside (check `relatedTarget` rather than blind 150ms timeouts where possible).
- Screen reader announcements: `aria-activedescendant` + `option` already announces option and position — **no live region per arrow press**. Use shared page polite announcer only for async states (`No matching companies`, `12 matches`) debounced 300–500ms.

**B. Menu button (overflow actions, `Columns` menu):**
- Trigger: `<button type="button">` (visible label like `Actions` or `Columns` with caret icon `aria-hidden`), `aria-haspopup="menu"`, `aria-expanded={open}`, optional `aria-controls={menuId}`.
- Menu `<div role="menu" id={menuId}>` with `role="menuitem"` buttons for actions, or `role="menuitemcheckbox"` + `aria-checked` for show/hide columns (keep checkbox menu open while toggling multiple columns; close on Escape/outside click).
- Keyboard on closed trigger: `Enter`, `Space` or `ArrowDown` opens and focuses **first** item; `ArrowUp` opens and focuses **last** item. Inside open menu (`tabindex="-1"` items focused via `element.focus()`, DOM focus moves): `ArrowDown`/`ArrowUp` cycle items, `Home`/`End` optional first/last, `Enter`/`Space` activates action and closes returning focus to trigger (for action items), `Escape` closes and **focuses menu button**, `Tab` closes and moves to next element after trigger in page order.
- **Do not misuse `role="menu"` for plain nav links.** For masthead `More` overflow of links, use a **disclosure button** (`aria-expanded`, `aria-controls`) toggling a positioned `<ul>` of ordinary `<a>` links in normal Tab order (`Escape` closes and focuses button, click outside closes). Normal links tab naturally without menu arrow-key JS.

**C. Tabs (view switching only):**
- Container `role="tablist"` with `aria-label` or `aria-labelledby`. Tabs `<button type="button" role="tab" id={tabId} aria-selected={active} aria-controls={panelId} tabIndex={active ? 0 : -1}>`. Panels `<div role="tabpanel" id={panelId} aria-labelledby={tabId}>` — add `tabIndex={0}` on panel **only if panel has no focusable elements or its first meaningful content isn't focusable** (APG explicit rule; omit on panels with row links/buttons so Tab goes straight into content). All `id` values from `useId()`.
- Keys: `Tab` enters on active tab; second `Tab` exits tablist to next stop. Horizontal tablist handles `ArrowLeft`/`ArrowRight` (wrap ends) and optional `Home`/`End`; **must not consume `ArrowUp`/`ArrowDown`** so page scrolling works (APG rule). Vertical (`aria-orientation="vertical"`) uses Up/Down.
- Activation: **manual** (`Enter`/`Space` activates focused tab) whenever panels fetch/mount data (Screener views, Paper tabs — APG recommends automatic only when panels display without noticeable latency). Automatic allowed for instant preloaded pure-client tabs (`setSearchParams(..., { replace: true })` on arrow focus so Back isn't flooded; push on click). On activation **keep DOM focus on the tab** — do not call `panel.focus()` (explicitly overrides MWG `faster-spa-view-transitions.md` snippet's `activeView.focus()`, which would break arrow browsing).

**D. Modal `<dialog>` and React 18 integration:**
- Native `<dialog>` opened via `dialogRef.current.showModal()` makes outside content **inert** (pointer, focus and accessibility tree) and handles Escape (`cancel` event) and top-layer stacking natively. MWG `accessibility.md` §12: **do not implement custom focus traps on native modal `<dialog>`**. Custom overlays (only if native impossible) require `inert` on outside content and `role="dialog"` — never `aria-modal="true"` on a non-inert `div` (G9).
- React 18 controlled-state pattern (avoids both inline non-modal `<dialog open>` and Escape desync):
  - `useEffect` on `[open]`: `if (open && !el.open) { capture document.activeElement; el.showModal(); } else if (!open && el.open) { el.close(); }`
  - `onClose` handler on `<dialog>` calls React `onClose()` (idempotent `setOpen(false)` so native Escape closing also syncs state) and restores focus to saved trigger element if `trigger?.isConnected` (native browser restoration handles most cases; explicit fallback covers removed rows).
  - Don't use `<dialog open={open}>` declaratively for modals — it renders non-modal without `showModal()` top-layer/inertness.
- Focus placement per APG:
  - Data-heavy dialog (tables, lists, multi-paragraph — ledger, score detail): focus **title `<h2 tabIndex={-1}>`** at top (prevents scrolling top content out of view) and **omit `aria-describedby`** on dialog (screen readers flatten long structures into one unreadable string).
  - Simple 1–2 field form (`Save screen`): focus first input.
  - Destructive / hard-to-reverse action (delete saved screen, reset Learn progress): focus **least destructive action (`Cancel`)** (APG explicitly cites irreversible deletion and financial steps).
  - Always include visible `<button>` with role button closing dialog in tab sequence (`Close` text or icon + `aria-label="Close"`, `×` glyph `aria-hidden`). On close focus returns to invoker unless removed, then logical successor (APG lines 71–84).
  - Backdrop styling: `dialog::backdrop { background: rgba(18, 22, 28, 0.32); }` — **zero blur**. For form/order dialogs disable backdrop-click dismissal to prevent accidental data loss; rely on `Cancel`/`Close`/Escape. On `<42em` data modals may go full-screen (`100vw`/`100dvh`, 0 radius) so tables aren't cramped inside tiny boxes.

**E. Composite focus, hidden cached views and live regions:**
- `inert` attribute alone hides inactive views from focus and accessibility tree. Don't stack `inert` + `aria-hidden="true"` on the same inactive view (redundant ARIA — MWG `accessibility.md` warns against redundant ARIA and warns never `aria-hidden` focusable descendants). MWG `content-visibility` caching is only for **3–5 lightweight predictable views** (never dozens of dynamic stock pages without LRU eviction — guide warns of RAM bloat/crashes); default TradeAlgo behavior stays mount-active-tab-only.
- Never `aria-live` on streaming prices (`aria-live="off"` / silent default — MWG urgency table classifies passive figures as `aria-live="off"`). Centralize **one polite (`role="status"`)** and **one assertive (`role="alert"`)** announcer per page/app. Polite for debounced result counts, saved confirmations, submit outcomes; assertive only for blocking critical failures (session expiry, order API failure — and pair order failure with persistent inline error text). Don't announce `"Loading…"` interstitial noise — use `aria-busy="true"` on results container and skeletons or `<progress>` (MWG §8). Coordinate announcer outside `inert` subtrees so messages aren't dropped or announced from unreachable DOM.

### 5.3 Selection controls decision table (tabs vs segmented vs select vs menu)

| Situation | Primitive | Count | Rules and TradeAlgo examples |
| --- | --- | --- | --- |
| Switching content panel/view (different job/dataset) | **APG Tabs** on hairline, `2px` cobalt bottom rule active, no pill fill | 2–8 views | Screener 6 views (`?view=`), Paper 6 tabs (`?tab=`), Stock 3 views (`overview`/`insights`/`explore` ids — visible labels `Overview`, `Stock insights`, `Analysis detail`). Full §5.2C behavior. |
| 1 choice from **2–5** short options inside one view (mode/range/unit) | **Native radio group styled as connected segmented control** (`<fieldset>`/`<legend>` or `role="radiogroup"` + label, `<input type="radio">` kept focusable, styled via `label:has(input:checked)` and `label:has(input:focus-visible)`) | 2–5 options | Satisfies MWG `forms.md` (2–5 → radios) AND Gemini ("connected segmented toggle, radios" — non-button controls) simultaneously. Native arrow keys/Space free. Examples: chart horizon `1M/6M/1Y`, score basis `Technical/Fundamental/Combined`, Learn `Level` filter, quadrant filter, `Buy`/`Sell` side, `Market`/`Limit` order type. Never `display: none` on inputs (use visually-hidden clip or `opacity: 0` covering label — stays keyboard focusable and exposed in a11y tree; MWG notes `opacity: 0` stays in tree while `display: none` doesn't). Outer 4px radius, shared hairlines — not separate rounded pills. |
| Single choice from **6+** static options | **Native `<select>`** | 6–50 options | Sector select, rows-per-page, learning path select (if >5 paths), year/quarter when >6. Style flat with `--line-field` border, 4px radius, `min-block-size` 32/40px — native `<select>` beats custom dropdowns for keyboard/touch/SR reliability. |
| Thousands of dynamic securities / fuzzy alias search | **APG Combobox** (§5.2A) | Dynamic 5,000+ NSE/BSE symbols | Stock search masthead & Home, symbol picker on order form. Override MWG `<datalist>` row for this case (rich 2-part rows, aliases, async ranking). |
| Immediate binary setting | Native `<input type="checkbox">` + `<label>` (or `role="switch"` only if styled as switch) | 1 | `Mark as read` checkbox, `Include only...` view setting. Prefer checkbox over decorative switch tracks. |
| Multiple values in one category | Native checkboxes in visible group / fieldset | 2+ multi | Sectors filter, columns to show (inside checkbox menu if compact). |
| **3+ commands** on same target (actions, not choices) | **Menu button** (§5.2B) | 3+ | Row overflow, toolbar actions. `<3` row actions → inline labelled icon/text buttons. |
| Navigate to route or `#anchor` | `<Link>` / `<a href>` (or `<NavLink>`) | Any | Nav, jump links, `Open Screener` (text link, not `.btn`), Analysis detail sub-nav. |

### 5.4 Filters and form validation

- **Landmarks & labels:** wrap search/filter regions in `<search>` (Baseline since Oct 2023 — MWG `forms.md`) or `<form role="search">` with accessible name if multiple forms on page. Group related controls in `<fieldset>` + `<legend>` as first child (strip default border/margin in CSS; don't use `<fieldset>` without legend). Visible `<label>` above text inputs/selects (`label` → input gap `4px`, group gap `24–32px`); never placeholder-only labels (`CustomScreener.tsx:610` filter input — wrap in visible `<label>` or `aria-labelledby` to visible label). Label sentence case, no trailing colon.
- **Batch vs instant (resolves MWG `forms.md` no-auto-submit vs Carbon instant filters):**
  - Multi-clause Screener query/filter dialog → **batch**: `Run screener` (existing label kept) or `Apply filters` solid cobalt button. On run: `aria-busy="true"` on results container, show flat skeleton rows or keep prior rows during fetch (never blank whole layout with spinner), abort stale requests (`AbortController`) or ignore stale responses via request id. Button label never changes to `"Running..."` (prevents width jitter); polite announcer reports completion count or failure.
  - Single-axis radios/tabs → **instant in place** (no focus move, no navigation).
  - Local text narrowing of already-loaded rows → **instant client-side** per keystroke (debounce render 150–200ms if huge list; polite count announcement debounced 300–400ms). Server-backed text filters debounce network calls 300ms and sync URL with `setSearchParams(next, { replace: true })` so browser Back isn't flooded with 30 keystroke states (push on explicit `Run screener`).
- **Active filters & reset (Carbon):** outside closed filter dialog show `Filters (N)` when N>0 plus adjacent `Clear N filters` quiet text button (clears without opening). Display active criteria as **one plain text summary sentence** via `describeClauses` (`P/E below 25, ROE above 15%`) — not removable chip clouds with tiny `×` targets. Per-category clear and global reset to defaults available.
- **Numeric filter/order inputs:** use `type="text" inputmode="decimal"` (or `inputmode="numeric"` for whole shares) with `pattern` if needed — MWG `forms.md` warns `type="number"` causes scroll-wheel changes and spinner issues; put unit in label (`ROE (%)`, `P/E (x)`, `Quantity (shares)`) so `%` isn't repeated in every cell and hints aren't trapped in placeholders.
- **Validation timing & ARIA (MWG `accessible-error-announcement.md` mechanics, house visuals):**
  - Use `:user-invalid` (Baseline 2023-11-02) for visual border and keep `aria-invalid="false"` initially on required fields, syncing to `"true"` on `blur`/`change`/`input`/`invalid` when `:user-invalid` matches — prevents premature SR "invalid entry" on tab-in (guide notes Firefox/Safari otherwise flag empty required fields on load).
  - Add error element id to `aria-describedby` **only while error is shown** (store id in `data-error` attribute pattern from MWG; combine with existing hint id, drop error id when valid). Text referenced by `aria-describedby` is announced even if visually hidden — never pre-link hidden error ids in static JSX.
  - On failed submit (`novalidate` custom forms): sync all fields on `invalid`, move focus to **first invalid field** (screen reader announces its label + linked error on focus), or to an error summary on long forms. Use **one polite page live region** (not per-error live regions — a newly shown live region isn't reliably announced) with short delay (~500ms per guide) for blur-appearing errors so it doesn't talk over next field's focus speech. `aria-invalid="true"` must be paired with actual error message (`aria-invalid` alone never explains error).
  - **Visual style (explicitly reject MWG sample styling):** border `1px solid var(--down)` (`#bf2436` = 5.96:1 text and >3:1 non-text) + 12px Archivo error text `var(--down)` with actionable fix (`Enter a stop-loss between 0 and 2%`). **No `❌` emoji, no pink `#fce8e6` background fill, no green `:user-valid` borders on correct inputs** (correct is default state). Non-blocking caution (e.g. approaching 2% cap) uses `--amber` text (`#9a5b00`, 4.97:1+ on light grounds).

### 5.5 Disclosure, tooltips, drawers and dialogs

| Pattern | Use when | Markup & behavior | Hard rules |
| --- | --- | --- | --- |
| **Disclosure / accordion** | Supplementary ratios, formula rules, price data table alternative, secondary filter groups | `<h3>` (or level matching outline via prop — never skip levels) wrapping `<button type="button" aria-expanded={open} aria-controls={id}>Label <svg chevron aria-hidden /></button>` + sibling `<div id={id} hidden={!open}>` | **Never put heading inside `<summary>`** (MWG: some browsers expose `<summary>` as button and strip heading roles). Simple non-heading `<details><summary>` allowed for minor labels. Expands **in flow** (pushes content down — zero overlap, passes 2.4.11). Chevron inline SVG `currentColor` rotating 90deg in 140ms via `transform`, not text arrows. `hidden` attribute (or `display: none`) when closed so collapsed controls never receive Tab. Expand-all hidden by default on lazy tables (Carbon). |
| **Non-modal side sheet** | Evidence/detail user reads *alongside* table without blocking it | `<aside>` with accessible label (`aria-labelledby` to visible `h2`), non-modal — **never** `aria-modal="true"` | Desktop `>=1200px`: grid influencer reflow (narrows main table track, Carbon pattern) so focus is never covered. `<1200px`: use modal `<dialog>` drawer instead. Escape closes and returns focus to invoking row button; visible `Close` button. |
| **Modal dialog** | Focused form, confirmation, self-contained detail modal (`Why this score`, ledger) | Native `<dialog>` per §5.2D, width `480px` form / `min(880px, calc(100vw - 32px))` data, `max-block-size: min(86dvh, 920px)` flex column (fixed header/footer, scrolling `.modal-body`) | Flat `--panel`, `1px` `--line`, 6px radius, `var(--shadow-float)`, flat dim backdrop no blur. No eyebrow. Visible `Close` always reachable. |
| **Menus / combobox popups** | Suggestions, action menus, column menus | Positioned near trigger, `--panel` bg, `1px var(--line)` border, 4px radius, `var(--shadow-float)`, z-index above sticky bars below modals, max-height `min(360px, 50dvh)` internal scroll | Shadows allowed here (floats above page). Close on Escape/Tab-away/pointer-outside. Zero blur behind. |
| **Ratio `"i"` tooltips / info popovers** | Supplementary definition only — never sole format rules or error text | Trigger native `<button type="button">` ≥24×24 CSS px hit box with accessible name (`aria-label="About P/E ratio"` or `aria-describedby` pointing to tip when shown); `aria-describedby` for short text tooltip | Open on focus as well as hover. WCAG 1.4.13 Content on Hover or Focus: dismissible via `Escape` without moving pointer/focus, hoverable (pointer can enter tip), persistent until dismissed/mouse-leave/blur. Never `title` attribute for content (`CustomScreener.tsx:556` preset note → visible muted line). Flip position to fit viewport (`getBoundingClientRect` check, no new dependency needed — `@oddbird` anchor positioning not cross-browser) and ensure tip **never covers focused trigger or next focusable control** (MWG warns `popover=auto` stays open on Tab and can obscure focus). Repo ratio tips open above button (`ui.css:1692`) — add viewport collision check. |

### 5.6 Tables

Consolidates Carbon + MWG + house rules (screens reference this rather than re-specifying):

- **Semantics:** real `<table>` with `<caption>` (visible or `.visually-hidden`, or `aria-labelledby` pointing to section heading). `<th scope="col">` on column heads; row identity as real `<a>`/`<StockLink>` in first `<td>` (or `<th scope="row">` when clean). Avoid spanned/nested tables (MWG warns they disorient screen-reader navigation). Never `role="link"`/`role="button"`/`tabIndex={0}` on `<tr>`.
- **Sorting:** `<th aria-sort={isSorted ? (dir === 'desc' ? 'descending' : 'ascending') : undefined}>` (`aria-sort` only on the currently sorted header — ARIA practice avoids repeating `none` across 20 headers; Carbon matches state via `aria-sort`). Inside `<th>`, `<button type="button" className="th-sort">Label <span className="th-caret" aria-hidden="true">…svg…</span></button>`. Reserve fixed caret slot width (`10px`) so column head width never jumps on sort. Caret uses `currentColor` with header text `--meta`/`--muted` (≥5:1 — passes 3:1 non-text). Unsorted carets `visibility: hidden` revealed on `th:hover` and `.th-sort:focus-visible` (keyboard users tabbing to header button see it before pressing Enter — never leave focused sort button invisible). Make all expected columns sortable (`Last`, `Day` too on Screener) or don't claim it in copy.
- **Alignment & formatting:** `th` and `td` for text left-aligned; numeric `th` right-aligned (Archivo **11.5px/600 `--meta`**, sentence case — override `sector-detail.css:208` `th.num` mono) and numeric `td` right-aligned in **IBM Plex Mono 12px/500** with `font-variant-numeric: tabular-nums` (primary `Last` can be 600 weight or 13–14px `figure-md` — pick 12px/500 across table cells with `Last` 12px/600 for uniform row rhythm). Units (`%`, `₹ Cr`) in column head (`ROE (%)`, `Market cap (₹ Cr)`) so cells carry clean comparable numbers. Missing data `—` in `--meta`, never fabricated `0`. Positive changes explicitly `+`, negative `−` (minus sign or formatted sign consistently), `--up`/`--down` on signed returns/P&L only.
- **Density & geometry:** default `min-block-size: 40px` rows with **40px header**, 40px toolbar and 40px pagination bar (Carbon pairing rule); compact modifier `.table-compact` `32px` rows + 32px header/toolbar for financial statements. Use `min-block-size` + `padding-block` rather than fixed `height` so 200% text scaling grows rows. Inside `td` use flex/block alignment so single-line rows stay centered and wrap cleanly at 200% text. Totals row `border-top: 1px solid var(--line2)` and weight 600 — no colored banner fill.
- **Hover/focus/selection:** row hover `--panel2` on **all** rows (even non-clickable — eye tracking). Replace `ui.css:6058` cobalt 5% row wash with neutral `--panel2`. Row focus highlight via `tr:focus-within { background: var(--panel2) }` and `tr:has(a:focus-visible)` (Baseline `:has()` since 2023) while focus outline stays on the inner link/button. Selected rows (only when real batch selection exists) `--accent-soft` + checked native checkbox. Any hover-revealed inline row action uses `visibility: hidden` revealed on `tr:hover, tr:focus-within` and `visibility: visible` default under `@media (hover: none)` — `visibility: hidden` prevents tabbing into invisible buttons before row has focus, and tabbing into row's always-visible first link triggers `:focus-within` revealing subsequent action buttons. Icon buttons still have `aria-label` and visible-on-focus tooltip/label per Carbon.
- **Sticky headers & pinned columns:** `<div className="table-scroll" tabIndex={0} role="region" aria-labelledby={labelId}>` wrapper with `overflow: auto`, `:focus-visible` 2px cobalt ring and `max-inline-size: 100%` (`tabIndex={0}` justified here because wrapper performs keyboard horizontal scrolling). Inner table `border-collapse: separate; border-spacing: 0` (MWG sticky technique — keeps borders aligned on sticky cells). `<thead>` `position: sticky; inset-block-start: 0; z-index: 2; background: var(--panel)` (solid bg; `th` also solid background). Sticky first column `position: sticky; inset-inline-start: 0; z-index: 1; background: var(--panel)` with right `1px solid var(--line)` border, `thead` corner `th:first-child { z-index: 3 }`, and **explicit solid backgrounds on `tr:hover td:first-child`, `tr:focus-within td:first-child`** (never transparent or you see scrolling numbers bleeding through pinned ticker!). For page-length tables prefer page-level sticky `<thead>` (`top: var(--focus-pad)` adjusted to header height) rather than trapping page inside tiny nested scroll box; cap `max-block-size` only inside dialogs. Keep `max-block-size` sufficient (~60–70vh max) to avoid keyboard trap-like scroll regions.
- **Narrow screens — never card-stack data tables:** **reject** MWG `responsive-table.md`'s `<600px` `display: block` + `::before` stacked card layout for Screener, movers, financials and league tables (destroys cross-row comparison and creates cards). Instead:
  1. Horizontal `.table-scroll` with sticky company column and partial next column peeking at right edge as natural scroll cue (no gradient fade mask).
  2. **Column presets** above table (native radio segmented or `<select>` on narrow screens, `Columns` `menuitemcheckbox` menu on desktop): e.g. Screener `Key ratios` (`Company`, `Last`, `Day %`, `P/E`, `ROE`) default on mobile, `Valuation`, `Quality`, or `All columns` via horizontal scroll. Hidden-by-preset columns remain selectable via control — content never deleted.
  3. Two-dimensional scroll for data tables is the essential case permitted in 320 CSS px reflow guidance (`respect-os-text-scale.md` "except where essential"). All non-table chrome must reflow without page horizontal scroll — don't rely on `body { overflow-x: hidden }` to hide bugs (MWG `css-layout.md`).
- **Pagination & batch bar:** bottom pagination `min-block-size` matches row height (40px), `Previous`/`Next` secondary buttons (`min-block-size: 32px`, native `disabled` at ends acceptable), plain mono `1–50 of 1,240` and `Rows per page` `<select>` (`25/50/100`). Never 40 numeric page pills. If batch selection exists, batch action bar replaces toolbar in place at **same height** (no layout jump) with `N selected`, action buttons and `Cancel`/`Clear selection` (Escape also exits selection mode).
- **Loading / empty / error:** initial load shows static `--panel3` skeleton bars (`animation: none`, zero shimmer) inside `aria-busy="true"` region. Empty result keeps header visible (one row `<td colSpan>` with one sentence + one action button — e.g. `No companies match these clauses.` + `Clear filters`). Error shows plain cause-neutral sentence + `Try again` secondary button (log technical detail to console, never render CLI/API strings in UI).

### 5.7 Motion timing curves and guards

Tokens go in `DESIGN.md` `motion` (`duration`, `delay`, `timingFunction`) and `ui.css :root` (`--dur-*`, `--ease-*`):

| Token | Duration | `timingFunction` | Animated properties & use |
| --- | --- | --- | --- |
| `state-change` | `140ms` | `cubic-bezier(0.22, 1, 0.36, 1)` | `color`, `background-color`, `border-color`, `opacity`, `transform` (chevron rotate only). Hover, focus, radio-segment selection, tabs underline color, toggle states. (Replaces `ui.css` `ease` and legacy `transition: all`.) |
| `surface-enter` | `180ms` | `cubic-bezier(0.22, 1, 0.36, 1)` | `opacity` and optional max `translateY(4px)` on **user-triggered** floating surfaces (menus, popovers, dialog panels). Never on initial page load, route change or table rows (no fade-up reveals). Layout reflows from non-modal side panels snap **instantly** (no `grid-template-columns` layout transition). |
| `surface-exit` | `120ms` | `cubic-bezier(0.3, 0, 1, 1)` (accelerate on exit) | `opacity` only, and only on modal backdrops/panels where focus already moved cleanly. Menus and combobox popups **unmount immediately on Escape/Tab** so keyboard users never wait on exit animations and focus returns at once. Never `ease-in` for entrances. |
| `price-tick` | `700ms` | `ease-out` | Background tint fade only (`color-mix` 18–20% `--up`/`--down` → transparent), digits swap in place (`tabular-nums`). Reuse `ui.css:470-487` mechanism as token `--dur-tick`. Never re-sort/reorder rows automatically on a price tick. |

**Bans and reduced motion:**
- Never `transition: all`; never animate `width`/`height`/`margin`/`padding`/`top`/`left` on hover/focus (including search width expanding on focus); never marquees, shimmer, pulse, glow loops, scroll-driven `animation-timeline` parallax/reveals, or View Transitions crossfades freezing data tabs.
- Progress hairline on Learn chapter (if kept) updates `transform: scaleX()` directly via rAF on ref (no React `setState` per scroll event, no `width` style).
- Replace `ui.css:1220-1228` global `prefers-reduced-motion: reduce` body with: `animation-duration: 0.01ms !important; animation-iteration-count: 1 !important; animation-delay: 0ms !important; transition-duration: 0.01ms !important; transition-delay: 0ms !important; scroll-behavior: auto !important;` — no page-specific exceptions (`deslop-ui` house rule).

### 5.8 Keyboard, focus order, landmarks and shortcuts

- **Skip link:** first focusable element `<a href="#main-content" class="skip-link">Skip to main content</a>` (`.visually-hidden`-style offscreen until `:focus-visible`, then solid `--panel` box with 2px cobalt outline above masthead, high z-index). Target `<main id="main-content" tabIndex={-1}>` (programmatic focus, not in sequential Tab order). One `<main>` landmark per page.
- **Landmarks and lists:** top-level masthead `<header>`, `<nav aria-label="Primary">` for section nav (if multiple `<nav>` on page, each needs distinct `aria-label` — don't repeat role name like `"Primary navigation"` which announces "navigation, navigation"), one `<main>`, `<aside>` with distinct label only when genuinely complementary (don't label every `<section>` into `region` landmarks — MWG warns landmark overuse dilutes value). Styled `<ul>` lists with `list-style: none` outside `<nav>` add `role="list"` for Safari (MWG Safari note).
- **Headings & tabindex:** one visible `<h1>` per page; sequential `h1→h2→h3` without skips; no fake `<div class="...-head">` headings (use real `h2`/`h3` styled by role class); modal titles `h2`. Never `tabIndex > 0`. `tabIndex={0}` only on native interactives, custom widget roles where APG requires and `.table-scroll` region. `tabIndex={-1}` on programmatic heading/dialog-title targets. Verify DOM order == visual order at all breakpoints (`order` and `grid-auto-flow: dense` banned for reordering interactive blocks).
- **Disclosure of hover actions:** covered in §5.6 — any hover-only control must be either unreachable until revealed (`visibility: hidden` + `tr:focus-within`) or revealed on `:focus-visible` itself, never tabbable while `opacity: 0` invisible.
- **Shortcuts:**
  - Keep modifier shortcuts only (`Ctrl/Cmd+K` for search — exists at `StockSearch.tsx:158`). Add `aria-keyshortcuts="Control+K Meta+K"` on search input so assistive tech exposes shortcut programmatically; render visible `<kbd aria-hidden="true">Ctrl K</kbd>` keycap hint (mono 11.5px keycap allowed as keyboard token, or Archivo — pick Archivo 11.5px inside `1px` `--line2` keycap to be strict with mono-only-figures rule; either way keycap is a real key label, not an eyebrow).
  - **WCAG 2.1.4 Character Key Shortcuts (Level A):** single-character shortcuts (bare `/`, `j`/`k` row movement, letter keys) require a way to turn off, remap or restrict them to focused component. **Do not add global bare-letter shortcuts**; `Ctrl+K`/`Cmd+K` has modifiers and is exempt. Never bind single letters globally while inputs/tables are on page.
  - Guard double-firing: global Ctrl+K handler ignores events when `e.defaultPrevented` or when a modal `dialog[open]` is active unless dialog intentionally hosts its own search; check overlap with `KiteCli.tsx:1912` Ctrl+K listener on `/kite-cli` so only one action runs and `e.preventDefault()` is called consistently.

### 5.9 Explicit tension resolutions (binding rulings)

| Tension | Sources in conflict | TradeAlgo ruling |
| --- | --- | --- |
| **Monospace font (2 vs 3 families)** | Gemini §1 "no 3rd monospace font for prices/timers... use `tabular-nums` on body font **unless** code, docs, or **terminal tool**" vs house mono-for-figures rule | TradeAlgo **is a terminal tool** — Gemini's explicit exception applies. Two loaded families total: **Archivo** and **IBM Plex Mono**. Mono strictly for figures, tickers and timestamps (plus code identifiers, terminal output and `<kbd>` keycaps) — never labels, headings, buttons, eyebrows or meta prose. Fix `.stock-price` missing mono (`G6`). Set `font-feature-settings: "tnum" 1` / `font-variant-numeric: tabular-nums` on figures. |
| **10.5–12px meta vs `<13px` above fold ban & 3-size limit** | Gemini "never `<13px` above fold", "at most 3 body sizes... allow 4th only for dense dashboard/multi-column data table" vs house label 11–12px, meta 10.5–11.5px and scattered 9.5–12.5px sizes | Explicitly invoke **dense dashboard / multi-column table 4th-size allowance**. Lock **4 body steps**: `14px` (`0.875rem`) body, `13px` (`0.8125rem`) compact body/inputs/buttons, `12px` (`0.75rem`) labels, `11.5px` (`0.71875rem`) meta & table column heads. **11.5px hard floor for all text** — eliminate 9.5/10/10.5px (`G5`) and ad-hoc `12.5px` (`panel-title h3` becomes 14px). Above the fold, **interactive controls and primary data are ≥12px**; `11.5px` above the fold is limited to non-interactive column heads, units and as-of stamps adjacent to ≥12px data. |
| **Font weights & heading steps** | House says h3 15–20px & figure weight 600–700 vs `ui.css:396` 12.5px h3, `index.css` 800/900 weights, `fonts-face.css` lacking Archivo 400 | Use only self-hosted weights: Archivo **500** body/meta, **600** labels/buttons/subheads, **700** h1/h2; mono **500** standard figures, **600** tickers/emphasis/hero figures (house allows 600–700 figures; 600 chosen consistently — matches IBM Plex Mono shipped faces without faux/rounding). Page `h1` **26px/700** (within house 26–42px band; Home's search field is the big element, not giant type). Section `h2` **18px/700**; `h3` **14px/600** (weight separates subhead from body on same size — Gemini's weight-not-size rule). |
| **Card grids / one cobalt accent** | Carbon tiles/layers & MWG `auto-fit` card grid examples vs house no card grids and one cobalt | One flat sheet (`--panel` on `--bg`) or borderless sections on page separated by `1px` rules and 24–48px space. **Never panel-in-panel**, never 4 identical KPI cards, never `auto-fit minmax(280px)` card decks for analysis blocks. Summaries use **one `<dl>` definition strip** between hairlines (§6.6) or aligned rows in a table. Cobalt `#1f4ed8` is sole brand/interactive hue — drop teal `--accent2` (`#0d7568` is also visually close to `--up` green) and legacy `.cyan`/`.violet` references on touched screens. Gemini's "bold chromatic color-blocking" applies to open briefs and loses to TradeAlgo's explicit restraint brief. |
| **`--up`/`--down` on scores, price level and broker ratings** | Current code colors rotation/momentum scores, whole price level, and `Buy`/`Hold` ratings green/red/amber vs house direction-only rule | Reserve `--up`/`--down` for **signed change direction** (return %, price change amount, net flow, realized P&L — all paired with `+`/`−` or words). Price level in `--text` ink; composite scores (`Combined`, `Score`, `RS`, `Momentum`) and quadrant counts in neutral `--text` mono with **plain text quadrant words** (`Leading`, `Improving`...) and no colored `sec-qdot` dots. Broker `Buy/Hold/Sell` ratings shown as factual distribution counts in neutral ink with source/date (`Broker ratings`), never green/red recommendation banners. `--down` also used for form error text/border and destructive action word `Delete` (always paired with words). |
| **Pure `#ffffff` token** | Parallax §6 bans pure `#000000`/`#ffffff` tokens vs repo `--panel: #ffffff` | Keep `--panel: #ffffff` sheets on `--bg: #f4f5f7` (Carbon White theme does same: white layer on grey background — reads like paper sheet on desk). Avoid pure `#000000` ink (`--text: #12161c`). Parallax ban targets white type over dark photography, not light paper terminals. |
| **Button geometry & emphasis** | Carbon left-aligned 16/64px padding, secondary-only-with-primary & fluid buttons vs house `.btn` 4px centered buttons | Use house `.btn` geometry: 4px radius, `1px` `--line2` on `--panel` secondary, solid cobalt primary, centered label (`padding-inline: 12px`), Archivo 13px/600, `min-block-size` 32px compact / 40px form (never mix heights in one group). Adopt Carbon *behavioral* rules (one primary per task surface, verb+noun, links navigate, >3 actions in menu, ≤5 toolbar actions). Navigation links look like text links, not `.btn` boxes. |
| **Filter controls vs button clusters** | Gemini non-button controls vs MWG 2–5 radios vs repo `.seg` buttons | Use §5.3 table: APG tabs for views, native radio-segmented control for 2–5 modes, `<select>` for 6+, combobox for securities, checkboxes for multi. No `<div role="tablist">` wrapping plain buttons (G11). Toggle `<button aria-pressed>` only for single independent binary action (bookmark/watchlist icon) with stable label — never for option sets where native radios exist. |
| **Auto vs batch filters** | MWG `forms.md` don't auto-submit on change vs Carbon instant updates vs Screener `Run screener` | Batch `Run screener` / `Apply filters` for multi-clause server queries; instant in-place for single-axis toggles and local client text filtering of loaded rows. Never change page context, move focus unexpectedly or push URL history per keystroke (`replace: true` on debounced URL sync). WCAG 3.2.2 restricts *context changes*, which in-place updates are not. |
| **Mobile tables** | MWG `responsive-table.md` card stacking vs house no cards & cross-row comparison | Horizontal `.table-scroll` (`tabIndex={0}`, named `role="region"`) + sticky `<thead>` + sticky first column with solid backgrounds + **column preset selector** on mobile. Never `<td>::before` card transformation. 2D table scroll is essential 2D content in 320px reflow. |
| **Browser support for modern CSS** | MWG scroll-state queries (Chrome 144+), anchored container queries (Chrome 143+), text-scale meta (Chrome 146+), style queries (May 2026) vs Safari/Firefox users | Adopt Browser Support policy for `AGENTS.md` (§8.5). Skip `scroll-state` and `anchored()` container queries entirely (not needed — stuck bars don't resize and tooltips flip via small JS rect check or standard positioning). Add `<meta name="text-scale" content="scale">` as harmless optional Chrome 146+ opt-in (ignored elsewhere, no `html` font-size override). Use `data-density` attribute selectors instead of style queries for core density. Safe Baseline features we do use: `@layer`, `:where()`, `:has()` (2023+), `<dialog>`, `inert`, `:user-invalid` (2023+). |
| **Glass, parallax, AI images and video vs house restraint** | Items 3, 5, 9, 10 vs anti-slop brief | Zero glass/blur, parallax, generated bitmaps or video players in runtime screens. Borrow only Parallax QA method, DESIGN.md format/lint, and prompt keep-clauses. All data and diagrams stay live DOM/SVG with text/table alternatives. |
| **Carbon AI labels vs data provenance** | Carbon table/form "AI presence" labels & explainability popovers vs `CONTEXT.md` `_Avoid_: AI verdict` & Smell 2 | Never ship AI labels or AI-colored borders/pills. Put **source, period and as-of time** in plain muted provenance text (`NSE close, 01 Jan 2027` / `Fundamentals FY25`) — satisfies `AGENTS.md` source/timestamp/confidence provenance rules without AI badges. (When confidence/quality caveat matters for scraped fields, write factual sentence e.g. `Pledge ratio from latest exchange filing` rather than an AI pill.) |
| **Fluid inputs & hint placement** | Carbon Fluid (label inside, tooltip-only help) vs Carbon Default vs MWG hint-above-to-avoid-autofill | Default inputs only (label above). For autofill login fields put format hint above input or in label so browser autofill dropdown can't cover it (MWG `forms.md`); for numeric filter/order inputs without autofill, persistent 12px helper below input is fine and linked via `aria-describedby` — essential format info never tooltip-only. |
| **Carbon/APG code snippets vs house visual tokens** | MWG form snippets (`❌`, pink fill, green valid border), MWG sticky header box-shadow, Carbon AI label, Gemini example dark gradients | Keep script/attribute *logic* (`:user-invalid` bridge, `aria-sort` rules, sticky scroll mechanics, `inert`) and strip decorative skin back to house flat tokens: `--line`/`--line-field` borders, `--panel` surfaces, cobalt focus outline, neutral or direction-only text colors. Never copy sample emoji, shadows or hexes. |
| **Tailwind exports from DESIGN.md** | `designmd export --format css-tailwind` vs plain-CSS repo | Do not introduce Tailwind. Keep `ui.css` plain custom properties (hand-mirrored from `DESIGN.md` via table §6.8, guarded by `designmd lint` in CI) or export `--format dtcg` JSON to a small script if automation is wanted later. |

---

## 6. Visual direction ("Market Note") and token spec

### 6.1 Reference point: "Market Note"

Per `PHILOSOPHY.md`, a specific reference evokes a complete world while adjectives evoke only an average. Our point reference:

> **A printed NSE morning research note on a cool grey desk, set with timetable discipline.** White paper sheets on cool off-white stock, ink-dark grotesk type, monospaced figures aligned on the decimal, hairline rules and whitespace instead of boxes, and one blue-black cobalt ink marking what your hand can act on. Green and red appear only where a number moved up or down.

Why it avoids all three failure modes:
- **Not generic SaaS slop:** Archivo (not default Inter), cobalt `#1f4ed8` (not indigo `#6366f1` — which also fails 4.5:1 on white at 4.47:1), 4px/6px radii (not 12–24px pebble cards), zero gradients, zero glow, zero KPI card grids, zero dashboard hero banners.
- **Not second-order "tasteful AI" (Smell 8):** cool paper `#f4f5f7` (not cream `#FAF5EE`), grotesk Archivo headings (no Fraunces/Playfair serif), cobalt accent (no terracotta/clay or sage), mono reserved for real data (not decorative mono labels or `//` prefixes).
- **Not glass, dark neon or brokerage theatre:** light ground by default (single light theme for this direction; scoped Kite CLI terminal styles stay local to that terminal), zero `backdrop-filter`, no neon chips, no glowing status dots, no `LIVE` theatre.

Voice of the design in behavior: restrained, exact, verifiable. Numbers are large when they are the point of the page; labels are quiet; metadata is plain text, never furniture.

### 6.2 Spatial layout, grid and sticky budget

- **Page shell DOM order (fixed at every viewport — no CSS `order` shuffling):**
  1. Skip link `Skip to main content`.
  2. Masthead `<header>` (`position: sticky; top: 0; z-index: 50; height: var(--topbar-h, 48px); background: var(--panel); border-bottom: 1px solid var(--line); backdrop-filter: none`).
  3. Optional in-flow static index strip (Home / Market Insights only — non-sticky, scrolls away naturally).
  4. `<main id="main-content">` containing page header (`h1` + one muted sentence) and page grid, plus page footer where present.
- **Masthead anatomy (`48px` = 8px multiple, replacing ad-hoc `46px`):**
  - Left: plain typographic wordmark `TradeAlgo` (`<Link to="/">`) in Archivo **16px/700** `-0.01em` `--text` — stronger than nav links per Gemini. Remove bordered 28px mono `.brand-mark` box (or replace with simple non-text geometric SVG mark only if brand requires — no mono initials tile, no gradient); `.brand-sub` stays deleted.
  - Primary `<nav aria-label="Primary">`: links `Market Insights` (`/insights`), `Screener` (`/screener`), `Sectors` (`/sectors`), `Paper Trades` (`/paper`), `Learn` (`/learn`). Archivo **13px/500** `--muted` (hover/active `--text`), transparent `2px` bottom rule, active `border-bottom-color: var(--accent)` + `aria-current="page"` — no pills, no tinted active background, no gradient (replaces `index.css:203`). Remaining routes (`Watchlist`, `Compare`, `Technical charts` etc.) live in one `More` **disclosure button** (`aria-expanded`, `aria-controls`) opening a flat `<ul>` of `<a>` links (`--panel`, `1px` `--line` border, `--shadow-float`, 4px radius) — delete `.nav-more-kicker` markup (`index.css:230`).
  - Right of nav: `StockSearch` (`flex: 0 1 320px; min-inline-size: 180px; max-inline-size: 360px` — **never expands on focus**, shrinks via flex basis with viewport only). Right edge: `Sign in` text link or labelled profile menu button.
  - Desktop stays one line down to `>=1056px` (`66em`). Below `66em` wrap cleanly **in DOM order** (row 1: brand + search + account, row 2: horizontally scrollable single-line nav on its own hairline) or move `More` nav links into labelled menu disclosure — never CSS `order` swaps (fixes G13 / `ui.css:243-251`).
- **Main container & grid:** content wrapper `max-inline-size: 1584px; margin-inline: auto; padding-inline: var(--page-pad)` (`--page-pad: 16px` default, `24px` at `>=66em`) and `padding-block: 24px 48px`.
  - Columns: **16** at `>=66em` (`1056px`), **8** at `42em–65.99em` (`672–1055px`), **4** at `<42em` (`<672px`); `gap: 16px` horizontal. Use Carbon `em` breakpoints (`42em`, `66em`, `82em`, `99em`) for new shared layout rules so breakpoints respect enlarged root font size; stop adding ad-hoc pixel media queries.
  - Asymmetric spans chosen by content weight: `10 + 6` (lead chart/table + summary rail), `5 + 5 + 6` (movers/losers/sectors separated by vertical hairlines), `3 + 13` or `4 + 12` only when a real left filter rail exists. Never four equal KPI cards.
- **Key lines (make alignment visible without boxes):**
  1. Wordmark left edge, page `h1` left edge and first table column **text** left edge share one vertical line. Best way on full-width tables: tables sit directly on flat sheet/page surface with consistent cell `padding-inline: 16px` (no padded `.panel` box adding an extra 20–24px indent around the table). When a bordered sheet is used, give it uniform `24px` padding and pull full-bleed tables out with matching negative margin (`margin-inline: -24px`) while keeping first/last cell `padding-inline: 24px` — simpler default: prefer borderless tables under `h2` on the page surface or single flat sheet with matching `16px` text key line.
  2. Numeric column heads and figures share exact right padding (`16px`) so decimals and units line up down and across stacked tables.
  3. Section `h2` headers and their right-side quiet actions share one baseline row (`display: flex; justify-content: space-between; align-items: baseline; gap: 16px`) — heading left, `Open Screener` text link right.
- **Sticky budget:** max **2 stacked sticky bars** — masthead (`48px`) and on Stock Overview one compact tab/context bar (`48px`). Non-sticky: index strip, jump-link nav, filter toolbars (only `<thead>` inside table scrollport or page-level `<thead>` sticks below masthead). Focus scroll padding: `:root { --focus-pad: calc(var(--topbar-h, 48px) + 16px); }` (`64px`), on Stock with sticky tab bar `--focus-pad: calc(var(--topbar-h, 48px) + 48px + 14px)` (`110px`); apply `html { scroll-padding-block-start: var(--focus-pad); }` and matching `scroll-margin-block-start` on `[id]` section anchors. Never add third sticky bars or sticky footers covering content (WCAG 2.4.11).
- **Spacing separation rhythm:** tight inside groups (`4–8px`), medium between related blocks (`16–24px`), generous between major sections (`32px` above a `1px` `--line` rule + `24px` below, or `48px` clear space without rule when already in same column). Toolbar sits tight to its table (`8px` above `<thead>`), not floating 32px above it.

### 6.3 Ending specificity wars with CSS `@layer`

Verified problem: lazy pages import their own `.css` which can arrive after `ui.css`; `ui.css:902-903` comment explicitly cites this to justify `body .selector` prefixes and `!important`, bloating `ui.css` to 10,846 lines. Modern Web Guidance `css.md` recommends cascade `@layer` + `:where()` over specificity escalation; W3C CSS Cascade 5 (`https://www.w3.org/TR/css-cascade-5/`) states **unlayered normal declarations take precedence over explicitly layered declarations even with lower specificity and earlier source order** (verified verbatim: example `audio` unlayered beats `@layer reset { audio[controls] }`).

Implementation recipe:
1. Declare `@layer pages;` once at the top of entry CSS (pins layer order before lazy chunks load).
2. Wrap `index.css` and `design.css` in `@layer pages`:
   - Replace side-effect imports in `main.tsx` for these two with CSS `@import './index.css' layer(pages);` and `@import './design.css' layer(pages);` inside a small `legacy-layer.css` imported first (`@import` statements must precede other rules in a stylesheet).
3. Wrap JS-imported page CSS files in `@layer pages` via a ~12-line Vite plugin in `vite.config.ts` (`enforce: 'pre'`, `transform(code, id)` matching `.css` excluding `ui.css`, `fonts-face.css` and entry layer file → return `@layer pages {\n${code}\n}`). This is deterministic in dev and build and avoids renaming component classes.
4. Keep `frontend/src/ui.css` **unlayered**. Inside `ui.css`, write plain class selectors (`.btn`, `thead th`, `.table-scroll`) without `body` prefixes.
5. **Critical caveats (state in PR):**
   - **`!important` reverses layer priority** (layered `!important` beats unlayered normal declarations; earlier layers' `!important` beats later layers'). Audit legacy `!important` rules that override tokens you are moving (`gradient`/`shadow`/`background` suppressions) — delete dead legacy rules or keep matching `!important` temporarily until block removed. Never add new `!important` in `ui.css` except global `prefers-reduced-motion` guard.
   - Because unlayered always beats `@layer pages`, page-specific overrides placed in page CSS can no longer beat a conflicting unlayered `ui.css` rule — desired for shared primitives, so keep genuine page-unique layout out of colliding generic selectors (specific namespaced page classes via `:where()` if needed).
   - Verify **both `npm run dev` and `npm run build` + production preview** screenshots on code-split pages (`/sectors`, `/stock/RELIANCE`, `/screener`); a layer setup that passes dev but loses async chunk CSS order in prod is not done.

### 6.4 Spacing and type summary

Spacing scale (mirrors `DESIGN.md` `spacing`):

| Token | px | Use |
| --- | --- | --- |
| `xs` (`--space-1`) | `4px` | Label→input gap; small caret/icon gap; inline unit gap |
| `sm` (`--space-2`) | `8px` | Button group gaps; toolbar control gaps; icon-to-label gap; metadata row gaps |
| `md` (`--space-3`) | `12px` | Button horizontal padding (`0 12px`); heading→intro gap; compact cell block spacing |
| `lg` (`--space-4`) | `16px` | Default column gutter; default page side padding (`<66em`); mobile sheet padding; table cell horizontal padding |
| `xl` (`--space-6`) | `24px` | Desktop sheet padding; sub-block vertical spacing; breathing room around rules |
| `xxl` (`--space-8`) | `32px` | Form group vertical spacing (Carbon rule); major block separation above hairline |
| `section` (`--space-12`) | `48px` | Major section separation without rule (or page bottom space) |
| Control heights | `32px` compact / `40px` default | As `min-block-size` with vertical centering (never fixed `height` on text controls); Home hero search + Search button `48px` |

Type rules — **exact YAML values are normative in `DESIGN.md` below** (4 body steps `14px`/`13px`/`12px`/`11.5px` + `page-title` 26px, `section-title` 18px and mono `ticker-md`, `figure-sm/md/lg/hero` 12/14/24/36px). Remember `fonts-face.css` self-hosts Archivo **500/600/700/800/900 (no 400)** and IBM Plex Mono **400/500/600** — our spec uses only **Archivo 500/600/700** and **IBM Plex Mono 500/600**, `rem` font sizes (`rem` valid DESIGN.md Dimension unit) and unitless `lineHeight` multipliers, `fontFeature: '"tnum" 1'` plus CSS `font-variant-numeric: tabular-nums`. Prose `max-inline-size: 65ch`, left-aligned (never justified); `text-wrap: balance` on headings optional (Baseline 2024), never on numeric cells.

### 6.5 Surfaces, borders, radius, elevation and contrast audit

- **Surfaces:** `--bg` page canvas; `--panel` white sheets (only when separation from adjacent non-related content is needed — 1px `--line`, 6px radius); `--bg2` / `--panel2` flat inset fills for formula/examples (`4px` radius); `--panel3` static skeleton bars (`animation: none`). Inside a sheet, separate with `1px` `--line` rules — never nested bordered panels. Avoid colored `border-top` strips and left rainbow accent bars on cards (a `2px` `--line2` left rule on an inline formula quote is typographic, keep neutral).
- **Borders:** `--line` row/section dividers; `--line2` stronger header baseline (`thead` bottom) and text-labelled button outlines; `--line-field` (`#7d8691`) empty input/select/checkbox/radio boundaries. Border width stays `1px` on focus — focus adds `outline: 2px solid var(--accent); outline-offset: 2px` so nothing shifts by 1px on focus.
- **Radius:** `4px` (`--radius-sm`) all controls, inputs, menus, tooltips and inline code; `6px` (`--radius`) bordered sheets and dialogs; `50%` avatars only. Pills (`9999px`) are not in the token set — no pill badges, pill tabs or pill filter chips.
- **Elevation & scrims:** keep `--shadow: none` for legacy panels; add `--shadow-float: 0 8px 24px rgba(18, 22, 28, 0.12)` applied **only** to `.search-results`, `More`/profile menus, `.nav-more-menu`, `[popover]`, non-modal overlay sheets and `dialog` / `.modal-panel` (always paired with `1px` `--line` border; replaces hardcoded `0 14px 34px ...` on `.profile-menu` at `ui.css:204`). Dialog scrim `rgba(18, 22, 28, 0.32)` flat, no blur. Non-modal menus have no scrim.

Measured WCAG contrast ratios (computed from hex sRGB luminance; unrounded values all clear thresholds by ≥0.4 margin):

| Foreground (hex) | `--panel` `#ffffff` | `--bg` `#f4f5f7` | `--panel2` `#f6f7f9` | `--accent-soft` `#eff3fc` | Verdict (normal text AA = 4.5:1) |
| --- | --- | --- | --- | --- | --- |
| `--text` `#12161c` | 18.15 | 16.63 | 16.93 | 16.33 | Pass |
| `--muted` `#4d5663` | 7.43 | 6.81 | 6.93 | 6.68 | Pass |
| `--meta` `#646b77` (**new**) | 5.37 | 4.92 | 5.01 | 4.83 | Pass |
| Old `--dim` `#78808c` (**stop using for text**) | **3.99** | **3.66** | **3.72** | **3.59** | **Fails AA text** (passes 3:1 non-text only) |
| `--accent` `#1f4ed8` | 6.69 | 6.13 | 6.24 | 6.02 | Pass |
| `--accent-hover` `#173fa8` (**new**) | 9.08 | 8.32 | 8.47 | 8.17 | Pass |
| `--up` `#0a7d5a` | 5.13 | 4.70 | 4.79 | 4.62 | Pass (also 4.61 on `--up-soft` `#ebf5f2`) |
| `--down` `#bf2436` | 5.96 | 5.47 | 5.56 | 5.37 | Pass (also 5.23 on `--down-soft` `#faedef`) |
| `--amber` / caution `#9a5b00` | 5.43 | 4.97 | 5.06 | 4.88 | Pass (also 4.87 on `--amber-soft` `#f7f2eb`) |
| White `#ffffff` on cobalt fill | **6.69** on `--accent` | **9.08** on `--accent-hover` | — | — | Pass |
| `--line2` `#c6ccd4` (non-text) | 1.62 | 1.48 | 1.51 | 1.45 | Divider / labelled-button outline only (below 3:1) |
| `--line-field` `#7d8691` (**new**, non-text) | 3.69 | 3.38 | 3.44 | 3.32 | **Passes WCAG 1.4.11 3:1** |
| Banned indigo `#6366f1` (reference) | 4.47 | 4.09 | 4.17 | 4.02 | **Fails AA text** — Smell 4 also has an AA problem |

### 6.6 Accent budget, summary strips and chart colors

- **Cobalt (`--accent`) only on:** primary button fill (one per task surface), links/quiet text actions, active 2px nav/tab underline (keep repo's good `ui.css:177-181` pattern: active nav text `--text` + cobalt bottom rule — strong and editorial), focus outlines, selected control state (checked radio fill, selected row `--accent-soft` tint + `--text`/`--accent` text), primary chart series line. Cobalt is never background wash on sections or tinted pill backgrounds.
- **Direction (`--up`, `--down`):** signed changes (`+`/`−`) and returns, P&L and net flows (in `td` text or column head `+`/`−`), candlestick up/down (direction is data), fading tick flash. Form error text/border and destructive `Delete` action words use `--down` with explicit words. Never whole price levels, composite scores, quadrants, broker ratings or decorative icons/dots.
- **Caution (`--amber` / `#9a5b00`):** caution text only (`2% loss cap reached`, `Pledge ratio not reported`, stale snapshot warning `Snapshot prices, last updated HH:mm IST`). No yellow fill banners; for a callout line use `--bg2` or plain page space with `2px` `--amber` left rule and `--amber`/`--text` text.
- **Summary `<dl>` strips (canonical replacement for KPI cards):** semantic `<section aria-label="..."><dl class="stat-strip">` with five or fewer `div` children, each `<dt>` (12px Archivo 500 `--muted`) and `<dd>` (**`figure-lg` 24px mono/600 `--text`**, `margin: 0`; signed value or small unit suffix mono 13px `--muted` beside it if needed). Container has top/bottom `1px solid var(--line)` rules, `padding-block: 16px`, items in flex/grid with `24px` gaps (or vertical `1px` `--line` dividers with `16px` left padding — flat strip, never separate bordered cards). All `<dd>` default to `--text` ink unless value is genuinely a signed market/P&L change. Under `<42em` wrap `dl` into 2 columns with hairline row rules (never cards). Use this single pattern on Home (`Market today` small or table — Home uses table), Market Insights, Sectors and Paper summary bands so summary strip styling is uniform across product.
- **Charts & diagrams without extra hues:** primary series 2px `--accent` line; benchmark/secondary series `--text` or `--muted` solid/dashed line (`stroke-dasharray: 4 4` — dash pattern distinguishes without new hue and helps colorblind users); positive/negative bars `--up`/`--down`; gridlines `1px` `--line`. No SVG gradient area washes (flat 8% solid `rgba(31, 78, 216, 0.08)` fill only if an area under a single price line aids reading, never `<linearGradient>`). Sector RRG (`Sectors.tsx:136`): default trails solid `--meta` 1px (5.37:1, avoids alpha-diluted lines below 3:1), highlighted sector trail `--accent` 2px, quadrant labels in `--meta` 11.5px text; sector highlight controlled via labelled `<select>` outside SVG so keyboard users don't tab through 36 overlapping dots. Hand-authored inline `<svg>` only for Learn diagrams (`Archivo` `<text>` labels, exact figures, `<figure>`/`<figcaption>` + `<title>`/`<desc>`) — never generated bitmap infographics.

### 6.7 Motion CSS variables

Behavior table is §5.7. Mirror in `ui.css :root`:
`--dur-state: 140ms; --dur-enter: 180ms; --dur-exit: 120ms; --dur-tick: 700ms; --ease-decel: cubic-bezier(0.22, 1, 0.36, 1); --ease-accel: cubic-bezier(0.3, 0, 1, 1);`
Example: `.btn { transition: color var(--dur-state) var(--ease-decel), background-color var(--dur-state) var(--ease-decel), border-color var(--dur-state) var(--ease-decel); }`. Apply global reduced-motion override from §5.7 without page exceptions.

### 6.8 Mapping DESIGN.md tokens to CSS and verified lint workflow

Put new CSS tokens in **`ui.css` `:root`** (loads last and wins over `index.css` `:root` without editing legacy files). Mapping for 1:1 mirroring:

| `DESIGN.md` token path | CSS custom property / rule in `ui.css` | Note |
| --- | --- | --- |
| `colors.primary` → `--accent`; `colors.primary-hover` → `--accent-hover` (**new**) | `colors.on-primary` → `--ink` (`#ffffff`) — optional clear alias `--on-accent: #ffffff` | **Never** repurpose `--ink` for dark text: in legacy `index.css:29` `--ink` is white button text |
| `colors.primary-soft` → `--accent-soft` | Solid `#eff3fc` override | Replaces `rgba(31,78,216,0.07)` so text contrast is deterministic |
| `colors.paper` → `--bg`, `colors.paper-inset` → `--bg2`, `colors.surface` → `--panel`, `colors.surface-muted` → `--panel2`, `colors.surface-strong` → `--panel3` | Existing custom properties | Values unchanged |
| `colors.text` → `--text`, `colors.muted` → `--muted`, `colors.meta` → `--meta` (**new**) | Update `color: var(--dim)` small-text rules in `ui.css` to `var(--meta)` | `--dim` token stays declared for legacy until removed |
| `colors.rule` → `--line`, `colors.rule-strong` → `--line2`; prose `--line-field` → `--line-field` (**new**) | `#7d8691` field border | Prose-only in DESIGN.md `colors` to avoid `orphaned-tokens` warning (explained below) |
| `colors.up` → `--up`, `colors.down` → `--down`, `colors.caution` → `--amber` | Existing | Direction/error/caution rules in §6.6 |
| `rounded.sm` → `--radius-sm` (`4px`), `rounded.md` → `--radius` (`6px`) | Existing | No pill radius token |
| `typography.*` (12 roles) | Families via `--font-display` / `--font-mono`; role classes `.t-page-title`, `.t-section-title`, `.t-body`, `.t-body-sm`, `.t-label`, `.t-meta`, `.t-ticker`, `.t-figure`, `.t-figure-lg`, `.t-figure-hero` | Shared classes in `ui.css` with `rem` sizes and exact weights — simpler than 50 individual CSS variables |
| `spacing.*` → `--space-1`, `--space-2`, `--space-3`, `--space-4`, `--space-6`, `--space-8`, `--space-12` plus `--page-pad`, `--topbar-h: 48px` | New custom properties | 4px/8px rhythm |
| `motion.*` → `--dur-*` and `--ease-decel` / `--ease-accel` | See §6.7 | Explicit property transitions only |
| Elevation prose shadow → `--shadow-float` | Floating layers only | Leave `--shadow: none` alone for legacy panels |

**Schema pitfalls verified by reading `spec.md`/`README.md` and running the linter:**
1. `name` and `colors.primary` exist (`primary` is `#1f4ed8` cobalt because linter warns `missing-primary` if no color named `primary`; prose explains `primary` = interactive cobalt in TradeAlgo).
2. Canonical `##` section names and order only; each top-level token group (`colors`, `typography`, `rounded`, `spacing`, `motion`, `components`) appears in **exactly one** ` ```yaml ` block (spec: duplicate top-level key across blocks is an error).
3. Component YAML uses **only** the 8 valid properties (`backgroundColor`, `textColor`, `typography`, `rounded`, `padding`, `size`, `height`, `width`). `borderColor`, `boxShadow` or `outline` keys trigger "Unknown component property: Accept with warning" — so borders, focus rings, shadows and breakpoints live in **prose** sections.
4. `orphaned-tokens` warns on any `colors` entry never referenced by a component `backgroundColor` or `textColor`. Pure border colors can't be referenced via `borderColor`, so `--line-field` is prose-only; hairline tokens (`rule`, `rule-strong`) are represented by legitimate `hairline-divider` / `hairline-divider-strong` components (`height: 1px`, `width: 100%`, `backgroundColor` = rule token). Every other color is referenced by a real component (`table-row-selected` references `primary-soft`, `inline-code` references `paper-inset`, `skeleton-bar` references `surface-strong`).
5. `textColor`/`backgroundColor` pairs are checked at **4.5:1** by `contrast-ratio` linter — all pairs in our YAML pass.
6. Interleaved YAML uses `fontFeature` (`'"tnum" 1'`) and purpose `motion` objects (`duration: 140ms`, `delay: 0ms`, `timingFunction: cubic-bezier(0.22, 1, 0.36, 1)`) — all accepted by `spec.md`.

**Where and how to run lint (commands executed and verified on this Windows environment):**
- Save the block in §6.9 as **root `DESIGN.md`** (next to `CONTEXT.md` — default discovery path for agents like `enhance-prompt` which look for `DESIGN.md` in project root). It is intentionally **not** created by this research branch (which commits only this report).
- One-off lint without touching repo `package.json` or lockfile (verified exit code `0` on Windows PowerShell here):
  `npx -y -p "@google/design.md@0.5.0" designmd lint DESIGN.md --format json`
  On PowerShell interactive terminal use `npx.cmd -y -p "@google/design.md@0.5.0" designmd lint DESIGN.md` if `npx` resolution misbehaves. Quote `"@google/design.md@0.5.0"`.
- Pin `@0.5.0` (`spec.md` says format is `"alpha"` and evolving — never float `latest` in CI without reviewing diff). If added as devDependency after approval (`npm install --save-dev --save-exact "@google/design.md@0.5.0" --registry=https://registry.npmjs.org`), use dot-free bin in `package.json` scripts (`README.md` warns `.md` bin name collides with Windows file associations):
  `"design:lint": "designmd lint DESIGN.md"` and CI step `npm run design:lint`. Use `designmd diff DESIGN.md DESIGN-prev.md` in PRs that change tokens to surface deliberate regressions/additions.
- Export if needed: `designmd export DESIGN.md --format dtcg > tokens.json` (verified exit `0`, valid W3C DTCG JSON). **Do not** use `json-tailwind` or `css-tailwind` in this plain-CSS repo.

### 6.9 Copy-ready root `DESIGN.md` (validated 0 errors / 0 warnings)

Verification performed: installed `@google/design.md@0.5.0` in an isolated temp directory **outside the repo**, ran `designmd lint DESIGN.md --format json` on the exact content below → **exit 0, `{ "errors": 0, "warnings": 0, "infos": 1 }`** (the single info is `token-summary`: `17 colors, 12 typography scales, 2 rounding levels, 13 spacing tokens, 4 motion tokens, 23 components`). Zero `contrast-ratio`, `orphaned-tokens`, `broken-ref` or `section-order` findings. Also extracted this block back out of the assembled report file and re-ran the linter: same `0 errors / 0 warnings` result. `designmd export --format dtcg` exited `0`.

Complete `DESIGN.md` content (copy everything between the four-backtick fences into root `DESIGN.md`):

````markdown

---
version: alpha
name: TradeAlgo Market Note
description: Cool neutral paper, hairline rules, Archivo labels and prose, IBM Plex Mono figures, one cobalt accent.
---

## Overview

A broker's morning equity research note crossed with a precision instrument sheet. Cool neutral stock, dark ink grotesk type, tabular figures aligned on the decimal, hairline rules instead of boxes, and one cobalt accent reserved for what the reader can act on. Hierarchy comes from figure scale, weight, alignment and whitespace, never from cards inside cards, gradients, blur or labels above headings.

## Colors

```yaml
colors:
  primary: "#1f4ed8"
  on-primary: "#ffffff"
  primary-hover: "#173fa8"
  primary-soft: "#eff3fc"
  paper: "#f4f5f7"
  paper-inset: "#f7f8fa"
  surface: "#ffffff"
  surface-muted: "#f6f7f9"
  surface-strong: "#eceef1"
  text: "#12161c"
  muted: "#4d5663"
  meta: "#646b77"
  rule: "#dfe3e8"
  rule-strong: "#c6ccd4"
  up: "#0a7d5a"
  down: "#bf2436"
  caution: "#9a5b00"
```

- **Paper** `{colors.paper}` (`--bg`) is the page canvas; **Surface** `{colors.surface}` (`--panel`) is the flat content sheet on it. Pure white sheets on cool gray paper read like printed pages on a desk.
- **Primary** `{colors.primary}` (`--accent`) is cobalt and is the only interactive or brand color: links, active 2px nav underline, focus outline, primary action fill. Hover is `{colors.primary-hover}`. Tint `{colors.primary-soft}` is only for selected interactive state, never decoration.
- **Text hierarchy** uses `{colors.text}` for headings, figures and body; `{colors.muted}` (7.43:1 on white) for secondary prose and labels; `{colors.meta}` (5.37:1 on white, 4.92:1 on paper) for 11.5px captions, timestamps and table column heads. Do not use legacy `#78808c` for small text (it is 3.99:1 on white and fails WCAG AA).
- **Rules** `{colors.rule}` separate rows and sections; `{colors.rule-strong}` is the stronger hairline for table header baselines and toolbar bottom rules. Add CSS custom property `--line-field: #7d8691` (3.69:1 on white, 3.38:1 on paper, 3.44:1 on muted surface) in `ui.css` for empty text input, checkbox and radio borders whose boundary is the only visual identifier of the control (WCAG 1.4.11); it is kept in prose here because pure border colors cannot be referenced by `borderColor` without triggering schema warnings. Buttons with visible verb labels may keep `{colors.rule-strong}` as their outline color.
- **Direction and caution:** `{colors.up}` and `{colors.down}` mark market direction of change only (and destructive error text for `down` only where paired with explicit text). `{colors.caution}` marks warning text, never decoration. Never use green/red for quadrants, model scores or generic success decoration. Show direction as signed colored text on the plain sheet or its 8% soft tint (all pairs verified above 4.5:1); never wrap direction percentages in solid green or red pills.

## Typography

```yaml
typography:
  page-title:
    fontFamily: Archivo
    fontSize: 1.625rem
    fontWeight: 700
    lineHeight: 1.2
    letterSpacing: -0.03em
  section-title:
    fontFamily: Archivo
    fontSize: 1.125rem
    fontWeight: 700
    lineHeight: 1.3
    letterSpacing: -0.015em
  body-md:
    fontFamily: Archivo
    fontSize: 0.875rem
    fontWeight: 500
    lineHeight: 1.55
    letterSpacing: 0em
  body-sm:
    fontFamily: Archivo
    fontSize: 0.8125rem
    fontWeight: 500
    lineHeight: 1.5
    letterSpacing: 0em
  body-sm-strong:
    fontFamily: Archivo
    fontSize: 0.8125rem
    fontWeight: 600
    lineHeight: 1.4
    letterSpacing: 0em
  label-sm:
    fontFamily: Archivo
    fontSize: 0.75rem
    fontWeight: 600
    lineHeight: 1.35
    letterSpacing: 0em
  meta-sm:
    fontFamily: Archivo
    fontSize: 0.71875rem
    fontWeight: 500
    lineHeight: 1.4
    letterSpacing: 0em
  ticker-md:
    fontFamily: IBM Plex Mono
    fontSize: 0.8125rem
    fontWeight: 600
    lineHeight: 1.3
    fontFeature: '"tnum" 1'
  figure-sm:
    fontFamily: IBM Plex Mono
    fontSize: 0.75rem
    fontWeight: 500
    lineHeight: 1.4
    fontFeature: '"tnum" 1'
  figure-md:
    fontFamily: IBM Plex Mono
    fontSize: 0.875rem
    fontWeight: 600
    lineHeight: 1.3
    fontFeature: '"tnum" 1'
  figure-lg:
    fontFamily: IBM Plex Mono
    fontSize: 1.5rem
    fontWeight: 600
    lineHeight: 1.2
    letterSpacing: -0.02em
    fontFeature: '"tnum" 1'
  figure-hero:
    fontFamily: IBM Plex Mono
    fontSize: 2.25rem
    fontWeight: 600
    lineHeight: 1.1
    letterSpacing: -0.03em
    fontFeature: '"tnum" 1'
```

Two font families total, using only self-hosted weights in `fonts-face.css` (Archivo 500, 600, 700; IBM Plex Mono 500, 600 — never request Archivo 400, which is not shipped, or non-step 650/750 weights that remap on static woff2 faces, or 800/900 banner weights). Archivo carries every label, heading, button, prose block and table head in sentence case. IBM Plex Mono carries only figures, tickers and timestamps (plus `<kbd>` keycap tokens and code identifiers). TradeAlgo is a terminal tool with multi-column data tables, so it uses four body steps (`14px` body, `13px` compact body, `12px` label, `11.5px` meta) rather than Gemini's three. Subheads, buttons and emphasis share those sizes and differ by weight (`600`/`700`) and color, not by intermediate `12.5px` or `15px` font sizes. Prose measure stays `<= 65ch`. Figures set `font-variant-numeric: tabular-nums` and weight `500`–`600` (never `800`/`900` heavy black digits).

## Layout

```yaml
spacing:
  unit: 4px
  xs: 4px
  sm: 8px
  md: 12px
  lg: 16px
  xl: 24px
  xxl: 32px
  section: 48px
  gutter: 16px
  margin-compact: 16px
  margin-page: 24px
  control-sm: 32px
  control-md: 40px
```

4px micro-rhythm, 8px structural rhythm (Carbon 2x grid mini unit is 8px; 4px is its half-step). Use `min-block-size` (`{spacing.control-sm}` 32px compact toolbar controls, `{spacing.control-md}` 40px default form controls) with padding, not fixed `height`, so text scaling never clips. Page gutter `16px` below `1024px`, `24px` above. Full-width fluid grid on Market Insights, Screener, Sectors and Stock Overview; reading measure (`max-inline-size: 68ch` for prose, centered or left-aligned product column up to `1120px` with a left contents rail) on Learn chapters. Separate sections with `32px`–`48px` vertical space and a single `1px` rule, not a grid of equal cards. Never change sticky header box-model dimensions when stuck; only deepen the bottom rule. Set `scroll-padding-top` on scroll containers to cover sticky masthead plus sub-bars.

## Elevation & Depth

Depth is flat and structural, not optical. Sheets sit on `--bg` with `1px solid var(--line)`. Internal groupings inside a sheet use spacing or a `1px` rule, never a nested bordered panel. Shadows exist only on layers that float above the page and could otherwise be mistaken for page content: search/combobox results popups, menu buttons, popovers, drawers and modal dialogs (for example `0 8px 24px rgba(18, 22, 28, 0.12)` with a `1px` `{colors.rule}` border). Modals use a solid scrim `rgba(18, 22, 28, 0.32)` with zero blur. Skeleton placeholders are static `--panel3` bars, never shimmer.

## Shapes

```yaml
rounded:
  sm: 4px
  md: 6px
```

Controls (buttons, inputs, selects, tags that are interactive controls, menus) use `{rounded.sm}` (`--radius-sm`, 4px). Sheets and dialogs use `{rounded.md}` (`--radius`, 6px). Avatars and non-text status dots use `50%` locally in CSS. Pill (`9999px`) shapes are not part of the default vocabulary: reserve capsules strictly for interactive filter controls if ever needed, never for labels, eyebrows or category tags.

## Motion & Micro-interaction

```yaml
motion:
  state-change:
    duration: 140ms
    delay: 0ms
    timingFunction: cubic-bezier(0.22, 1, 0.36, 1)
  surface-enter:
    duration: 180ms
    delay: 0ms
    timingFunction: cubic-bezier(0.22, 1, 0.36, 1)
  surface-exit:
    duration: 120ms
    delay: 0ms
    timingFunction: cubic-bezier(0.3, 0, 1, 1)
  price-tick:
    duration: 700ms
    delay: 0ms
    timingFunction: ease-out
```

Motion only communicates a state change the person caused (hover, focus, toggle, drawer/modal open, sort) or live market data updating in place. Transition only explicit properties (`color`, `background-color`, `border-color`, `opacity`, `transform`), never `transition: all`, never `ease-in` for entrances, never spring overshoot on data tables. Live prices swap in place with tabular digits and a brief background tint that fades over `{motion.price-tick}`; never animate layout position of a quote row on price change (re-sort only on explicit user request). No marquees, no pulsing dots, no scroll-reveal or parallax, no idle loops. Under `prefers-reduced-motion: reduce`, collapse both animation and transition durations to near-zero.

## Voice & Content Strategy

- **Tone:** Literal, calm, specific. A competent equity research associate wrote it, not a launch campaign. No exclamation marks, no hype verbs ("Elevate", "Unlock", "Supercharge", "Seamless"), no slogan headings.
- **Capitalization:** Sentence case for headings, labels, buttons, tabs, menu items and column heads. Financial acronyms stay uppercase in data and labels where standard (`P/E`, `ROE`, `RSI`, `NSE`, `FII/DII`, `1W`, `1M`).
- **Terminology:** Follow `CONTEXT.md` exactly: Market Insights, Stock Insights, Overview, Analysis detail, Peer, Strength, Watch-out, Model check, Paper Trades, Agent league, Backtesting, Learn course, Module, Chapter, Check yourself. Never substitute "Dashboard", "AI verdict", "Buy signal", "Paper Lab" or "Weekly Replay".
- **Buttons and actions:** Verb + noun naming the outcome (`Run screener`, `Apply filters`, `Add to watchlist`, `Export CSV`, `Place paper trade`), or standard short verbs (`Save`, `Cancel`, `Close`, `Delete`). Never label a disabled button with an instruction; label it for its action and explain what is needed nearby via `aria-describedby`. Links navigate; buttons act. In-page jumps to sections are `<a href="#...">` links, not buttons.
- **State and badges:** Badges appear only for non-default states (`Disconnected`, `Syncing`, `Market closed`, `3 filters active`). Never show `Live`, `Verified`, `AI`, `Keep going`, or perpetual status dots. Active filters on a closed drawer always show a count and a one-click clear action outside the drawer.
- **Provenance, not AI theatre:** State source and as-of time factually in table captions or one muted line (`NSE close · 01 Jan 2027 · Source: NSE`). Never expose agent counts, CLI commands, build tools, `client-side`, `no mocks` or storage mechanics in user-facing copy. Keep at most one middle-dot (`·`) separator per metadata line; prefer commas or a hairline.
- **Numbers, dates, units:** Indian grouping (`en-IN`, `₹1,24,500.50`), explicit `+`/`−` on signed changes (`+1.84%`, `−0.62%`), `—` for missing data (never `0` or `N/A` without explanation), IST timestamps (`01 Jan, 14:32 IST`), fiscal periods as `FY25` / `Q3 FY26` (not ambiguous `Q3`). Never rely on color alone for direction: pair sign (`+`/`−`) and value with color.

## Components

```yaml
components:
  button-primary:
    backgroundColor: "{colors.primary}"
    textColor: "{colors.on-primary}"
    typography: "{typography.body-sm-strong}"
    rounded: "{rounded.sm}"
    padding: 0px 12px
    height: 32px
  button-primary-hover:
    backgroundColor: "{colors.primary-hover}"
    textColor: "{colors.on-primary}"
  button-secondary:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.text}"
    typography: "{typography.body-sm-strong}"
    rounded: "{rounded.sm}"
    padding: 0px 12px
    height: 32px
  button-secondary-hover:
    backgroundColor: "{colors.surface-muted}"
    textColor: "{colors.text}"
  button-quiet:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.primary}"
    typography: "{typography.body-sm-strong}"
    rounded: "{rounded.sm}"
    padding: 0px 8px
    height: 32px
  input-text:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.text}"
    typography: "{typography.body-sm}"
    rounded: "{rounded.sm}"
    padding: 0px 10px
    height: 40px
  input-compact:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.text}"
    typography: "{typography.body-sm}"
    rounded: "{rounded.sm}"
    padding: 0px 10px
    height: 32px
  table-row:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.text}"
    typography: "{typography.figure-sm}"
    height: 40px
  table-row-hover:
    backgroundColor: "{colors.surface-muted}"
    textColor: "{colors.text}"
  table-head:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.meta}"
    typography: "{typography.meta-sm}"
    height: 40px
  table-head-compact:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.meta}"
    typography: "{typography.meta-sm}"
    height: 32px
  table-row-compact:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.text}"
    typography: "{typography.figure-sm}"
    height: 32px
  table-row-selected:
    backgroundColor: "{colors.primary-soft}"
    textColor: "{colors.text}"
    typography: "{typography.figure-sm}"
  inline-code:
    backgroundColor: "{colors.paper-inset}"
    textColor: "{colors.text}"
    typography: "{typography.figure-sm}"
    rounded: "{rounded.sm}"
    padding: 2px 4px
  skeleton-bar:
    backgroundColor: "{colors.surface-strong}"
    height: 12px
  nav-tab-active:
    backgroundColor: "{colors.paper}"
    textColor: "{colors.text}"
    typography: "{typography.body-sm}"
  nav-tab-inactive:
    backgroundColor: "{colors.paper}"
    textColor: "{colors.muted}"
    typography: "{typography.body-sm}"
  segmented-option-selected:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.primary}"
    typography: "{typography.label-sm}"
    rounded: "{rounded.sm}"
    height: 32px
  status-banner-caution:
    backgroundColor: "{colors.paper}"
    textColor: "{colors.caution}"
    typography: "{typography.body-sm}"
  status-text-up:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.up}"
    typography: "{typography.figure-sm}"
  status-text-down:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.down}"
    typography: "{typography.figure-sm}"
  hairline-divider:
    backgroundColor: "{colors.rule}"
    height: 1px
    width: 100%
  hairline-divider-strong:
    backgroundColor: "{colors.rule-strong}"
    height: 1px
    width: 100%
```

Borders, focus rings, z-index and breakpoints are prose here because the current DESIGN.md alpha schema warns on `borderColor` and has no `boxShadow` or `outline` component token.

- **Buttons:** One solid cobalt primary button per task surface (page view, dialog, filter drawer). Secondary is `{colors.surface}` with `1px` `{colors.rule-strong}` border, `{colors.text}` text. Quiet action is borderless `{colors.primary}` text (underlines on hover). Labels centered, `{rounded.sm}`, `min-height` 32px compact / 40px form primary; never mix heights in one button group. Focused or hover icon-only buttons always show an accessible name on hover AND keyboard focus (plus `aria-label`).
- **Inputs and search:** Persistent `<label>` above the control (sentence case, no trailing colon); placeholder is only a short example, never the label. Field boundary is `1px` `--line-field` (`#7d8691`) when the input background matches the sheet. Focus is `outline: 2px solid var(--accent); outline-offset: 2px` (never `outline: none` without replacement, never glow shadow). Validation appears only after blur/change or failed submit (`:user-invalid` synced to `aria-invalid`, error linked via `aria-describedby` only while shown); never style `:user-valid` green, never pink error wash or emoji icons. Format errors state the fix (`Enter a stop-loss between 0 and 2%`). Prefer `readonly` over `disabled` for computed values the user must read or copy.
- **Tables:** Semantic `<table>` with `<caption>` (visually present or visually hidden), `<th scope="col">` (and `aria-sort` on the sorted column only), row identity in a real `<a>` link inside `<th scope="row">` or first `<td>`, never `role="link"` or `role="button"` on `<tr>`. Column heads `11.5px` Archivo 600 `{colors.meta}`, 1–2 words where possible, sentence case, text left, numbers right and aligned with figures. Header row height matches body row height (40px `table-head` with 40px `table-row` for single-line Screener rows; 32px `table-head-compact` with 32px `table-row-compact` for dense financial statements, with sort button targets >=24x24 CSS px inside the cell — Carbon pairs header, toolbar and pagination heights to row height). Hover tint `{colors.surface-muted}` on all rows to track across wide tables. Expand chevron in first column (`aria-expanded` on `<button>` in cell) only for genuinely supplementary detail; open complex detail in a side panel or Stock page tab instead. Skeletons are flat `{colors.surface-strong}` bars. No Carbon AI labels or AI explainability pills on tables or cells.
- **Navigation, tabs and segmented controls:** Masthead is one compact single-line row on desktop (`48px`, `--panel`, bottom `1px` `--line`, no backdrop blur): wordmark (`TradeAlgo`, Archivo 15px 700), section links on a hairline with a `2px` cobalt bottom rule on active (`aria-current="page"`), search input, account link. Section views use a `role="tablist"` with real tabs (`aria-selected`, `aria-controls`, roving `tabindex`, Left/Right/Home/End keys, matching `role="tabpanel"` with `aria-labelledby` and `tabindex="0"` only if panel's first content is not focusable). Automatic tab activation only when panel content is already loaded with no noticeable latency; otherwise manual activation (Enter/Space). Mode/filter choices inside a view use native radio inputs styled as a connected segmented control (`<fieldset>` + `<legend>` visually hidden or visible, arrow keys native to radio group) — never `<div role="tablist">` wrapping plain `<button>`s. Filters with 2–5 options can also use visible radios or `<select>` for 6+; thousands of symbols use an APG combobox, not `<datalist>`.
- **Disclosure:** Heading wraps `<button aria-expanded aria-controls>` (do not put `<h3>` inside `<summary>` — some browsers strip heading semantics inside summary). Chevron rotates 90deg in `{motion.state-change}`; content expands in flow (displacing content, never overlapping it) so focus is never obscured (WCAG 2.4.11).
- **Drawers, modals and popovers:** Prefer native `<dialog>` opened via `showModal()` on a ref (`cancel` event calls close, native focus containment and background inertness); do not hand-roll a partial focus trap on `div[role="dialog"][aria-modal="true"]`. Focus moves to dialog title (`tabindex="-1"`) for content-heavy dialogs or first field for simple forms, returns to trigger on close; visible `Close` button always in tab order; omit `aria-describedby` on dialog when body contains tables or multiple paragraphs. Right-hand non-modal side panels that must let the user keep reading the table behind them should push/reflow content or stay non-overlapping and close on Escape; never float a non-modal chat/drawer panel that can cover keyboard-focused elements without an Escape close path. Tooltips/popovers for ratio "i" info use flat `--panel` + `1px` `--line2` + shadow, position with viewport collision flip, close on Escape, and never obscure focused controls. Use `inert` (not `aria-hidden` on focusable content, and not redundant `inert` + `aria-hidden` together) for hidden cached tab views (`content-visibility: hidden` only for a small fixed set of 3–5 lightweight views, never caching dozens of stock pages without eviction).

## Do's and Don'ts

- Do make the largest visual element the task's anchor: the search field on Home, the price and company name on Stock Overview, the results table on Screener.
- Do open every screen directly into content with a visible `h1` (26px) and at most one short literal sentence underneath.
- Do align numbers right on tabular figures and text left on column key lines; align labels and values to shared vertical key lines across columns.
- Do keep copy under headings to one short sentence, or zero sentences when the heading already names the task.
- Don't add eyebrows, kickers, `//` prefixes, decorative `01` numbering, middle-dot chains, monospace labels, or uppercase English labels.
- Don't add card grids, panels inside panels, colored top-border accents, pill badges for normal states, AI labels, or Carbon fluid (label-inside) inputs.
- Don't add gradients, `backdrop-filter`, aurora washes, text shadows, glow shadows, glass surfaces, or decorative imagery.
- Don't use parallax, scroll-linked depth, marquee tickers, pulsing dots, fade-up reveals, decorative video, or generated 3D/hero art inside the terminal.
- Don't hide sortability or actions behind mouse-only hover or `title` attributes: reveal on `:hover` and `:focus-within`/`:focus-visible`, persist on touch (`@media (hover: none)`), and give icon buttons accessible names.

````

---

## 7. Screen compositions

Every composition below uses the common shell (§6.2): skip link, 48px masthead, `max-inline-size: 1584px` content wrapper (`24px` page padding ≥66em, `16px` below), 16/8/4 column grid with `16px` gutters. Every screen has one **visible `h1` 26px/700** and at most **one muted sentence** (`13px` `--muted`) under it; table interactions follow §5.6 and selection controls follow §5.3. Removals are cross-referenced to verified repo gaps `[G1]`–`[G13]` (§2.2) so they are not repeated verbatim.

### 7.1 Home — `/` (`Home.tsx`)

**Job:** Instant company search plus a calm desk snapshot (market indices, your watchlist, next chapter). Front door to research, not a marketing splash and not a second Market Insights.

**Remove on this screen:** global `<Ticker />` marquee from `App.tsx` (`G4` — move static strip or leave off Home since `Market today` table below already shows the 5 indices with more clarity: **recommend omitting scrolling strip on Home entirely and letting `Market today` table do the job**), `.home-chip` pill styling (`G12`), `.home-indices-status` glowing dot and halo and 9.5px label (`G5`), oversized empty hero whitespace.

```text
+----------------------------------------------------------------------------------------------+
| Masthead: wordmark, primary nav (none active on "/"), search combobox (Ctrl K), Sign in       |
+----------------------------------------------------------------------------------------------+
| Search Indian stocks                                     Market today      Market closed     |
| [ Company name or ticker                     ] [Search]  NIFTY 50    23,482.15    +0.84%     |
| (48px input + 48px primary cobalt Search btn)           SENSEX     77,120.40    +0.76%     |
| Examples:  RELIANCE  HDFCBANK  TCS  INFY  SBIN  ITC       BANK NIFTY  51,004.30    +1.12%     |
| (plain mono ticker links, 16px gaps, underline hover)     NIFTY IT     34,210.85    -0.31%     |
|                                                           MIDCAP 50    14,205.10    +0.45%     |
| -------------------------------------------------------------------------------------------- |
| Your watchlist                                      Learn the market                         |
| Company                      Last       Day %       Next: Bid, ask and the spread             |
| RELIANCE Reliance Ind.       2,418.50    +1.24%     In: How a price forms                     |
| HDFCBANK HDFC Bank           1,642.10    -0.32%     [progress bar] 14 of 96 chapters passed   |
| TCS      Tata Consultancy    4,012.00    +0.58%     Continue chapter (cobalt text link)       |
| Open watchlist (text link)                                                                   |
+----------------------------------------------------------------------------------------------+
```

**Layout, components and rules:**
- **Band 1 (`10 + 6` columns, align tops on same key line):**
  - Left (`span 10`): `<h1 id="home-search-h1">Search Indian stocks</h1>`, `12px` gap, then `<form role="search">` flex row (`gap: 8px`, `align-items: stretch`) with `StockSearch variant="hero"` input (`flex: 1; min-inline-size: 0; min-block-size: 48px; font-size: 14px`) carrying `aria-labelledby="home-search-h1"` (visible `h1` is persistent label — MWG prefers `aria-labelledby` referencing visible text; placeholder `Company name or ticker` is example only) and one solid cobalt `<button type="submit" className="btn primary">Search</button>` (`min-block-size: 48px`, `padding-inline: 20px` — Home's single primary button). Route submit through `<form onSubmit>` once: Enter in combobox selects highlighted suggestion if open, otherwise submits form — ensure no double `go()` navigation.
  - `8px` below input row: `<p class="t-body-sm">` with muted `Examples:` label and six `<StockLink>` links (`RELIANCE`, `HDFCBANK`, `TCS`, `INFY`, `SBIN`, `ITC` — existing `Home.tsx:6` array kept, honestly labelled `Examples` rather than implying live trend ranking) in IBM Plex Mono 13px `var(--text)` with `16px` column gaps and underline on hover/focus. No `.home-chip` boxes.
  - Right (`span 6`): `<h2>` `Market today` at **14px/600** (subhead scale so Home has one dominant `h1`) with plain `11.5px` `--meta` status beside it (`Market closed` when `marketOpen()` from `MarketIndices.tsx:30` is false; `As of HH:mm IST` otherwise). Render existing 5 indices (`MarketIndices.tsx:14-20` — `NIFTY 50`, `SENSEX`, `BANK NIFTY`, `NIFTY IT`, `MIDCAP 50`) as a compact borderless table: `Index` link (Archivo 13px `--text`), `Value` (mono 12px `--text` right), `Day` (mono 12px signed `%` `--up`/`--down` right). Keep last values on fetch failure (existing `MarketIndices.tsx:67` behavior) and show `Last received HH:mm IST` in muted text instead of implying live. Delete status dot/halo.
- **Hairline (`32px` space above, `1px` `--line`, `24px` below). Band 2 (`8 + 8` columns):**
  - Left: `Your watchlist` (`h2` 18px) + 5-row compact table from `useLive(s => s.watchlist)` (`Watchlist.tsx:18`): first `<td>` `<StockLink>` with mono ticker + inline muted company name, right-aligned mono `Last` and `Day %`. Bottom `<Link to="/watchlist">Open watchlist</Link>` text link. Empty state (user watchlist empty — note `STARTER_SYMBOLS` in `Watchlist.tsx:10` is picker fallback, don't pass starters off as user's watchlist without label): one sentence `Your watchlist is empty. Open a company to add it.` + `<Link to="/screener">Browse Screener</Link>` text link. No star illustration.
  - Right: `Learn the market` (`h2` 18px) — use existing `continueHit`, `done`, `totals.chapters` (`LearnHome.tsx:44-50`): plain 14px sentence naming module and next chapter (`Next chapter: <Chapter title>` with module name muted on same or next line), native `<progress>` (`LearnBar` restyled flat 6px `--panel3` track + solid `--accent` bar) with `12px` `--muted` text `14 of 96 chapters passed`, and one cobalt text link `Continue chapter` (or quiet secondary link — keep **one** primary solid button on Home total: `Search` is primary, so `Continue chapter` is a cobalt text link, never a second solid cobalt button — strict application of one-primary-per-screen rule!).
- **Mobile (`390px`):** DOM order stacks: `h1` → search row (input `flex: 1` + `Search` button stays side-by-side with `input min-width: 0` so button never wraps off) → `Examples` flex-wrap links (`row-gap: 8px`) → `Market today` 3-column table (fits 358px without scroll) → watchlist (company name ellipsized visually, link text remains intact for SR — no overriding `aria-label` breaking Label in Name) → Learn block. Zero page horizontal overflow.

### 7.2 Market Insights — `/insights` (`Dashboard.tsx`)

**Job (`CONTEXT.md`):** Market-wide page highlighting what is moving and which names merit a closer look. Never call it Dashboard in UI copy.

**Remove on this screen:** `[G12]` items — `sr-only` h1, `.panel` boxes around movers/Top ideas, count `<span>` chips in `.movers-subhead`, button jump links, `<tr role="link">`, `--dim` waiting text; also `.mks` bordered box (`ui.css:1265-1272`) and `<Link className="btn">` on `Open full screener`.

```text
+----------------------------------------------------------------------------------------------+
| Market Insights                                                     Snapshot, 15:30 IST        |
| Stocks and sectors moving today, institutional flows and combined check scores.              |
| Jump to:  Movers and sectors   Investor flows   Top ideas   News   (<a href="#..."> links)    |
| ============================================================================================ |
| Market today <section> — one <dl> stat strip (5 items max, 1px top/bottom rules):             |
| NIFTY 50        SENSEX          BANK NIFTY        Advances          Declines                 |
| 23,482.15       77,120.40       51,004.30          1,240             710                     |
| (+0.84% etc mono change beside index values)  (all <dd> counts ink, changes signed up/down)   |
| -------------------------------------------------------------------------------------------- |
| Movers and sectors (h2)                                                       Source: NSE   |
| Gainers (5 cols)        | Losers (5 cols)        | Sector performance today (6 cols)         |
| [table, real <a>]       | [table, real <a>]      | [SectorBars with mono %]                  |
| (vertical 1px hairlines between columns, no outer .panel box)                                |
| -------------------------------------------------------------------------------------------- |
| What big investors did (h2) + one muted sentence: Daily FII/DII cash and sector flows.       |
| FII/DII daily net table (8 cols: Date | FII net (Rs Cr) | DII net (Rs Cr)) | Large deals (8 cols)|
| -------------------------------------------------------------------------------------------- |
| Top ideas (h2)                                                      [Open Screener link]    |
| Table (5 rows, 40px): Company (link) | Last | Day % | Technical | Fundamental | Combined     |
| -------------------------------------------------------------------------------------------- |
| Today's news (h2) — headlines <ul role="list"> (10 cols) | factual feed summary text (6 cols) |
+----------------------------------------------------------------------------------------------+
```

**Composition rules:**
- **Header:** visible `<h1>Market Insights</h1>` + one muted sentence (`Stocks and sectors moving today, institutional flows and combined check scores.`). Right-aligned plain `--meta` 11.5px as-of (`Snapshot, 15:30 IST` or `Market closed, close 01 Jan`; if `useLive` mode is snapshot show `Snapshot prices, HH:mm IST` in `--amber` caution text — non-default state, plain text no pill). Jump `<nav className="dash-jump" aria-label="On this page">` becomes `<a href="#movers">` etc. links on one hairline row, `2px` cobalt bottom rule on active scroll-spy link with `font-weight: 600` and `aria-current="location"` (links work natively without JS; `IntersectionObserver` optional enhancement replaces 4200ms `spySuppressUntil` timer complexity).
- **Market today `<dl>` strip:** use §6.6 `.stat-strip` (`5` items: `NIFTY 50`, `SENSEX`, `BANK NIFTY`, `Advances`, `Declines` — indices show `figure-lg` 24px mono value in `--text` with `13px` mono signed change% beside/below, breadth shows mono counts in `--text` ink with `Advances`/`Declines` labels). Below strip render at most **one** muted factual sentence from `MarketToday` (e.g. number of companies passing both screens, computed from `bothCount` — `Dashboard.tsx:242-248` already computes `bothCount`!). No dial/meter, no `LIVE` badge, flatten `.mks` card border into top/bottom hairlines.
- **Movers and sectors (`id="movers"`):** one 16-col grid with `Gainers` (`span 5`, padding-right `16px`), `Losers` (`span 5`, left `1px` `--line` rule + `16px` padding), `Sector performance today` (`span 6`, left `1px` rule + `16px` padding). `<h3>` 14px/600 subheads — delete `{live.gainers.length}` count `<span>` badges on fixed top-5 lists (`Dashboard.tsx:266,273` — deleting fixed-list count badges is motivated: they never vary from 5 and restate limit). Compact 3-col tables (`Company` | `Last` | `Day %`), `40px` row min-height: company `<a>`/`<StockLink>` holds mono ticker 12px/600 + muted 12px short name on one line (CSS ellipsis on short name span; visible text is link's accessible name — no mismatched `aria-label`). `Last` mono `--text` ink (stop coloring price level up/down at `Dashboard.tsx:64`), `Day %` mono signed `--up`/`--down`. Plain `<tr>`, hover `--panel2` all rows, mouse row click delegates to link (skips active text selection). Sector block keeps `SectorBars` with signed return labels in mono and neutral/accent bars (no rainbow bars). Below `66em`: Gainers/Losers `4+4` of 8 cols and sectors full width below; below `42em` stack all three with hairline separators.
- **What big investors did (`#flows`):** render FII/DII daily net table on left `8` cols (`Date` | `FII net (₹ Cr)` | `DII net (₹ Cr)` — signed net flow numbers mono, units in head, `%`/`₹` in heads not repeated in cells) and named large deals table on right `8` cols (`Date` | `Company` link | `Deal type` plain text | `Value (₹ Cr)` mono right), separated by vertical hairline. Consolidate `.flow-card` KPI tiles into summary line above table rather than separate mini-cards. Keep `FiiDiiPanel` data fetch contract untouched.
- **Top ideas (`#insights`):** header row with `h2` `Top ideas` left and `<Link to="/screener" className="text-link">Open Screener</Link>` right on baseline (replaces `.btn` `<Link>` at `:304`). **No explanatory subtitle needed** — columns already show `Technical`, `Fundamental`, `Combined` scores (delete restatement sentence per house copy rule; keep sentence only if renaming scores — columns are self-explanatory with these names). Full-width flat table (`5` rows, `limit={5}` kept), sortable score columns with `aria-sort` and §5.6 carets. All three score columns in mono `--text` (scores are 0–100 heuristics, not direction — never green/red scores). Company name is real `<Link>` to `/stock/:symbol`.
- **News:** left `10` cols `<ul role="list">` of hairline-separated rows (`padding-block: 12px`): headline `<a>` in Archivo 14px/500 `--text` (no `↗` glyph — small `aria-hidden` external SVG optional on external URLs only), below it `Source name, 14:10 IST` (or relative `2h ago` for same-day items, absolute date across days) in `12px` `--meta` text — one comma, no `·` chains. Right `6` cols: `NewsSentimentSummary` rendered as ≤3 short factual sentences (`13px` body `--muted` prose with inline mono counts — replace colored mood meter pills with plain numbers in words if component outputs mood label).
- **Loading, empty, live a11y:** live prices silent to SR (`aria-live="off"`), tick flash kept. Initial empty gainers/losers while loading: skeleton rows with `aria-busy="true"`. If market closed with empty session list and data loaded: one line in table body `Market closed — last session movers not yet published.`? Avoid unverified claim — state what is true from data (`No movers reported for this session yet.`) in 12px `--meta` (4.83+:1) inside one `<td colSpan={3}>`. Never use `Waiting for market data.` in `--dim`.

### 7.3 Screener — `/screener` (`Screener.tsx`, `CustomScreener.tsx`)

**Job:** Rank NSE companies by ratios and scores, compare rows across aligned columns and open company research. The table is the hero.

**Remove on this screen:** broken `role="tablist"` on plain buttons, instruction paragraph (inaccurate too), `<tr role="link">`, raw text sort arrows without `aria-sort`, `34px` toolbar inputs, desktop duplicate sort `<select>`, permanent `saveName` input + disabled `Save` button, `title`-only preset notes, saved-screen chips with tiny delete buttons (`G10`–`G13` — keep combobox `QueryField` and `Run screener` label).

```text
+----------------------------------------------------------------------------------------------+
| Stock screener                                                                               |
| Rank NSE companies by ratios and scores.                                                     |
| [Stock table | Score boards | Insights | Long term shifts | Correction & breakout | Live scan] |
| (real APG tablist on 1px hairline, active 2px cobalt underline, manual activation)           |
| =============================================================================================|
| TABPANEL Stock table                                                                         |
| <label for="...">Query</label>                                                               |
| [ ROE above 15 and P/E below 25                 ] [Run screener] [Save screen] [Reset query] |
| Sample screens:  Quality compounders   Low P/E, high ROE   Debt-free growers (text buttons)  |
| Active clauses: P/E below 25, ROE above 15%   (plain muted sentence from describeClauses)    |
| Toolbar (32px controls, 8px gaps):                                                           |
| [Filter results label + input] [Sector label + select]    [Filters (N)] [Clear] [Columns] [Export CSV] |
| Table (.table-scroll, 40px rows, sticky thead + sticky Company col, aria-sort):              |
| Company              Sector      Last      Day %     P/E     ROE (%)   ...                  |
| RELIANCE Reliance Ind  Energy    2,418.50   +1.24%    24.1     12.4                         |
| ... 1px row hairlines, hover --panel2, numbers mono 12px right                               |
| 142 companies (plain count text)   Rows per page [50 v]   Previous  1-50 of 142  Next         |
+----------------------------------------------------------------------------------------------+
```

**Composition rules:**
- **Header and view tabs:** `<h1>Stock screener</h1>` + `Rank NSE companies by ratios and scores.` (replaces `Screener.tsx:35-38` sentence explaining clicks/sorts). Convert 6 view controls to real APG tabs with **manual activation** (panels `LensBoard`, `InsightBoard`, `LongTermShifts`, `CorrectionBreakout`, `AttractiveScan` fetch/mount data). Preserve `VIEW_IDS` (`custom`, `scores`, `insights`, `shifts`, `breakout`, `live`) and exact `?view=` behavior (default `custom` omits `view` param as current code at `Screener.tsx:26` — zero bookmark breakage). Each tabpanel wraps its existing component; activation via Enter/Space/click pushes search param (Back navigates previous view), focus stays on active tab during arrows. Tab row `overflow-x: auto` with non-wrapping short tab labels below `760px`.
- **Query bar:** visible `<label htmlFor>` `Query` (`12px` Archivo 600 `--muted`) wired to `QueryField` input (replace redundant `aria-label="Screener query"` or point `aria-labelledby` to visible label; link `.cs-query-hint` via `aria-describedby` so format hint is always read on focus, color `--meta` 12px). `QueryField` has matching option ids (`:214` and `:330` `id={`${listId}-${index}`}` — good) and `Escape` closes without blur/clear (`:287` — good), **but two verified APG Tab violations must be fixed before reusing it**: (1) options are `<button role="option">` without `tabIndex={-1}` (`:329-334`), making them Tab stops, and (2) `Tab` is `preventDefault()`ed to accept suggestion (`:267-270` `Enter || Tab`) — trapping Tab inside completion instead of moving to `Run screener`, against APG rule that Tab exits combobox and popup descendants are excluded from Tab sequence. Fix: match `Enter` only on `:267` (Tab closes list naturally and moves focus to next control — ensure 140ms blur timer doesn't fire after focus lands on a next control correctly; unmounting list never strands focus on body) and add `tabIndex={-1}` to option buttons. Keep `Backspace` token deletion (`:281`) and focus-restoring `Clear query` button (`:291-300`). Buttons right of query input (`gap: 8px`): primary solid cobalt **`Run screener`** (unchanged label), secondary **`Save screen`** (opens `<dialog>` with `<label for="screen-name">Screen name</label>` input `min-block-size: 40px`, `Cancel` and primary `Save` in footer — replaces inline `saveName` input + disabled Save at `:577-578`), quiet text button **`Reset query`** (when it resets editor + applied clauses). Show `queryError` (`:575`) inline below query input linked by `aria-describedby` only while present (`role="status"` or `aria-live="polite"` on shared announcer, not assertive blast).
- **Saved & sample screens without chip clutter:**
  - `Sample screens` plain label + plain text buttons (`Archivo` 13px `--accent` or `--text`, underline on hover, `min-block-size: 32px` hit area). Clicking a preset applies it (existing `applyPreset`) and renders `preset.note` as one visible `12px` `--muted` line below presets for the chosen preset — deletes `title` tooltip dependence at `:556`.
  - Saved screens render as a single quiet row below presets when `saved` list non-empty: muted label `Saved:` + plain `<button className="linklike">` text links for each saved screen name (click applies) with adjacent quiet `Remove` action or a `<select>` `Saved screens` + `Load`? Cleanest zero-chrome approach: a native `<select>` labelled `Saved screens` (`placeholder` option `Open a saved screen…` value `""` — choose to load on selection since it's single choice? MWG says avoid auto-submit on select change for forms — loading a saved screen in place without navigation is an instant local choice, still simplest is a `<select>` + explicit `Load` secondary button OR plain inline text links; choose **plain inline text links** for 0–5 saved screens, overflow into `Saved screens` menu button if >5 — links are single Tab stops and directly activateable with zero nested-icon-in-chip a11y issues). Delete per-screen chip wrappers; to delete a saved screen use `Remove` action inside row overflow or keyboard-accessible button with `aria-label={`Delete saved screen ${screen.name}`}` placed beside link with clear text separation — simpler: keep `Saved screens` `<select>` + `Open` secondary button + `Delete` quiet text button (only enabled when selection non-empty, label `Delete saved screen`). Native selects and one button per action = zero custom chip menu bugs. Recommend `<select>` + `Open` + `Delete saved screen` row (compact, accessible, scales to any count).
- **Filters dialog tied to one clause state:** `Filters` button in results toolbar (`Filters (N)` when structured filter clauses active, N>0) opens modal `<dialog>` drawer (`width: min(480px, 100vw)` right-docked full-height on desktop, full-screen on `<42em`) containing `<fieldset><legend>` groups (`Market cap`, `Sector`, `Valuation`, `Quality`): native radios (`Market cap` `All`/`Large`/`Mid`/`Small` — aligns repo market-cap filter `ui.css:5855`), native checkboxes for sectors, paired `Min`/`Max` labeled `inputmode="decimal"` inputs with `4px` label gaps and 40px `min-block-size`. Footer: `Clear all` quiet left; `Cancel` secondary + `Apply filters` primary right. `Apply filters` translates structured fields into the **same `applied` clause array** consumed by `QueryField`/`describeClauses` — never maintain two unsynchronized filter states. Show clause sentence from `describeClauses` as plain muted text below presets when non-empty. Outside dialog beside `Filters (N)` render `Clear N filters` quiet text button when N>0 (Carbon closed-filter rule).
- **Results toolbar (above `<thead>`, `8px` above table, 32px control `min-block-size`):**
  - Left: `<label>` wrapping visible text `Filter results` + text `<input placeholder="Symbol or sector">` narrowing loaded `visible` rows instantly client-side (local — no network per key; polite count announcement debounced 300ms).
  - Next: `<label>` wrapping `Sector` + native `<select>` (`All sectors` default + sectors — `6+` options → `<select>`).
  - Right (margin-left auto, `8px` gap): `[Filters]` (if drawer used — keep `Filters` in toolbar right group for clean layout and skip duplicate left placement; choose toolbar right group single placement), `Columns` menu button (APG `MenuButton` with `menuitemcheckbox` items for metric visibility — expands today's fixed `displayMetrics` so users can view ratios beyond default set), and secondary `Export CSV` (`disabled={!visible.length}` at `:636` fine — label `Export CSV` never an instruction; adjacent count explains zero rows).
  - Remove `cs-sort` toolbar `<select>` on desktop (sort lives in column `<th>`s — one sort source of truth). On `<42em` show compact native `Sort by` `<select>` + `Order` `<select>` (`High to low` / `Low to high`) synced to `sortMetric`/`sortDir` so mobile users can sort columns currently scrolled off-screen.
- **Table and pagination:** implement per §5.6 with these Screener specifics:
  - First column label `Company` (`<th scope="col">` sortable by symbol) containing `<StockLink>` with mono ticker 13px/600 + inline company name Archivo 12px `--muted` (truncated visually at wide max-width on mobile, full text in DOM). All numeric columns (`Last`, `Day` and `displayMetrics`) sortable via `.th-sort` button with `aria-sort` on `<th>` and `10px` reserved slot SVG caret `aria-hidden`. Fix `<th>` head font to Archivo 11.5px/600 `--meta` (`ui.css:90-100` already — keep and make `--meta`).
  - Plain `<tr>` (`min-block-size: 40px`), `1px` `--line` bottom borders, hover + `:focus-within` `--panel2` (replace cobalt `color-mix` at `ui.css:6058`), mouse row click delegates to cell `<a>` only when target isn't interactive and `getSelection().isCollapsed`; remove `<tr>` `onKeyDown` and `tabIndex` (`CustomScreener.tsx:666-672`). Pinned `Company` first column sticky with solid `--panel` background (and `--panel2` on hovered/focused rows!) + right hairline.
  - Pagination bar below table `40px` (`border-top: 1px solid var(--line)`, `Previous`/`Next` secondary 32px buttons native-disabled at bounds, `Rows per page` `<select>` 25/50/100, mono `1–50 of 142` text). Below it one provenance footnote in `11.5px` `--meta` stating price period and ratio period (`Prices from NSE; ratios for latest reported period.`) — real provenance, never `Verified` badge.
  - Empty/error/loading per §5.6 (skeleton rows keep header layout stable; empty message in `<td colSpan>` with `Clear filters` action; fetch error shows `Could not load companies.` + `Try again` secondary button). Note: 11.5px `--meta` footnote passes 4.83–5.37:1 everywhere.

### 7.4 Stock Overview — `/stock/:symbol` (`Stock.tsx`)

**Job (`CONTEXT.md`):** Stock research page separating **Overview** (snapshot: price history, company profile, nearby peers — not every ratio), **Stock Insights** (customer-facing summary: business, `Strength`s, `Watch-out`s, recent context and links to evidence) and **Analysis detail** (underlying ratios, indicators, filings, call notes, headlines and model rules).

**Remove on this screen:** `[G6]` Archivo/green-tinted price figure; `[G7]` heavy weights; `[G11]` tab ARIA omissions on `.tabs` and `.explore-tabs`; `[G12]` tag pills, primary-colored watch button, `Analyst Verdict`, `RATING_COLOR`, `Model verdict`, hidden `title` timestamp, `eight strategies` hint, 10-section raw-dump Overview and duplicate 84px `StockStickyBar` mobile wrap.

**URL and data contracts to preserve verbatim:**
- Top-level `tab` values and search params from `Stock.tsx:758-783`: `overview` → `{}` (param omitted), `insights` → `{ tab: 'insights' }`, `explore` → `{ tab: 'explore', section: exploreSection }`. Incoming legacy `?tab=technical` / `?tab=fundamentals` links (used by `LearnChapter.tsx:19-21`) resolve via existing `isDetailParam` logic — **do not remove**.
- `DETAIL_TABS` ids (`fundamentals`, `technical`, `news`, `dependencies`, `concalls`, `ai`) and `section=` param values unchanged. Only **visible labels** change: `Overview` (same), `Insights` → **`Stock insights`** (distinguishes from Market Insights), `Explore research` → **`Analysis detail`** (`CONTEXT.md` exact term). In `DETAIL_TABS` label `AI Analyst` → **`Ask`** (`id: 'ai'` unchanged).
- React hooks stay unconditional at top of page when relocating Overview sections — **move JSX output positions only**, never move hooks into conditional tab branches.

```text
+----------------------------------------------------------------------------------------------+
| <nav breadcrumb> Market Insights / RELIANCE                                   (Basis radios) |
| Reliance Industries Limited (h1 26px)     2,418.50  +29.60 (+1.24%)      [Add to watchlist]  |
| RELIANCE (mono), NSE, Energy (link),      ^ mono 36px ink ^ mono 14px     ^ 32-40px secondary  |
| Large cap (12px muted, commas)            Last quote 14:32 IST (time, 12px --meta)            |
| =============================================================================================|
| STICKY BAR (48px, top: var(--topbar-h), --panel, 1px bottom rule):                           |
| [Overview | Stock insights | Analysis detail]   Price history  Key ratios  About  Peers  News|
|  ^ APG tablist (left)                            ^ plain <a href="#..."> links (right)       |
+----------------------------------------------------------------------------------------------+
| TABPANEL Overview:                                                                           |
| +----------------------------------------------------------+--------------------------------+ |
| | Price history (h2, 10 cols)                              | Key ratios (h2, 6 cols)        | |
| | [1M|6M|1Y|5Y] native radios (right of h2 baseline)       | Ratio       Company  Peer med  | |
| | Flat --accent line chart (or up/down candles)            | P/E (TTM)     24.1       21.8  | |
| | figcaption: Range return +X.X% over period (mono)        | ROE (%)       12.4       11.2  | |
| | [View price table] disclosure -> semantic table          | ... max 8-10 rows (32px rows)  | |
| |                                                          | All ratios (text link to detail)| |
| +----------------------------------------------------------+--------------------------------+ |
| Notable movement (h2): 3 preview rows + "Show all N movements" text button                   |
| About the company (h2): 4-6 sentence prose <=65ch + "Company profile" text link (opens dialog)|
| Peers (h2) + one muted line: Companies in the same reported sector or industry.               |
| 5-row table: Peer company (link) | Last | Day % | P/E | ROE (%)   [Compare peers] text link    |
| Company news (h2): 4-5 dated headline links with source, time                                |
+----------------------------------------------------------------------------------------------+
```

**Header and sticky bar rules:**
- Breadcrumb `<nav aria-label="Breadcrumb" className="crumb">` with `<ol>`: `<Link to="/insights">Market Insights</Link>` (fix `Insights` label at `:1178`) then `<li aria-current="page">` current company or ticker. `/` separator `aria-hidden="true"`.
- Company header (`display: grid` `minmax(0, 1fr) auto` on desktop, stacks below `66em`/`42em`): left has `<h1 className="stock-name">` (26px/700 Archivo — wraps naturally on long company names, never `nowrap`), below it one plain `12px` `--muted` metadata line `RELIANCE` (mono ticker span) + `, NSE, Energy, Large cap` with `Energy` as `<Link>` to sector page (replaces 3 `.stock-tag` pills at `:1188-1191` — commas instead of `·` chains, zero eyebrow above h1 since ticker sits below h1). Below metadata (only when `BasisToggle` applicable) render basis as native radio segmented control `Consolidated` / `Standalone` with visible group label `Financial results basis`; `BasisNotice` one short muted sentence in flow when non-default basis chosen.
- Right price block: `<LivePrice className="stock-price" ...>` styled in `ui.css` as mono **36px/600 `--text`** (`-0.03em`, `tabular-nums` — override `up`/`down` class color on the price level itself, or remove `up`/`down` class from `className` at `:1204` and keep it only on `.stock-change`!). Beside it `.stock-change` mono 14px/600 `--up`/`--down` (`+29.60 (+1.24%)`, null fallback `—` at `:1211`). Below: `<time dateTime={iso}>` visible text `Last quote 14:32 IST` or `Last close` (`11.5px` `--meta` — visible timestamp, no `title`-only data like `:1215`).
- Watchlist action: `<button type="button" className="btn">` secondary `1px` `--line2` border, `min-block-size: 32px` (`40px` on coarse pointers), `font-size: 13px` — overrides `.btn-watch-inline` 10.5px and never gets `.primary` when `watch` is true. Label `Add to watchlist` when unwatched, `Remove from watchlist` when watched (**omit `aria-pressed`** when label states action — avoids MWG double-state warning; alternatively fixed label `Watchlist` with `aria-pressed`, don't do both).
- **Sticky bar (replaces current `StockStickyBar` inner nav + separate `.tabs` row — unify into one bar placed right below header, sticky at `top: var(--topbar-h, 48px)`):**
  - Left: real APG `tablist` (manual activation — panels fetch/render heavy data) for the 3 top-level `TABS` ids using `setTab('overview')` / `setTab('insights')` / `setTab('explore')` — **those callbacks already write the exact existing URLs at `:779-781`**! Just add full tab ARIA (`id`, `role="tab"`, `aria-selected`, `aria-controls`, roving `tabIndex`, Left/Right/Home/End, Space/Enter, `type="button"`) and `role="tabpanel"` wrappers with `aria-labelledby` (`tabIndex` omitted on panels containing links). Set `replace` appropriately: existing `setTab` default `replace = false` pushes history on explicit activation (good — Back returns previous tab); arrow keys in manual mode only move focus, so no history flood.
  - Right (shown only when `tab === 'overview'` and `>=82em` viewport — hidden below so bar never wraps taller than 48px): `<nav aria-label="Overview sections">` plain `<a href="#overview-price-history">` links (`Price history`, `Key ratios`, `Notable movement`, `About`, `Peers`, `Company news` — 6 links after Overview scope cleanup). Active link styling via scroll-spy optional (`font-weight: 600` + cobalt bottom rule + `aria-current="location"`).
  - Anchor offsets: update `ui.css:8933-8936` `scroll-margin-top` rule to `calc(var(--topbar-h, 48px) + 48px + 12px)` and set `--focus-pad` to `110px` on Stock page for general focus targets. On `<42em` hide the anchor nav inside sticky bar — **bar stays 48px single line with just 3 tabs** (delete `84px` mobile `--stock-sticky-h` rule in `ui.css:8961`). `indexPage` mode (`:1240-1245` `Chart` / `Technical` tabs for indices) uses same APG tablist component with its two labels and existing `view` handling.

**Overview panel (`tab === 'overview'`):**
- Top split uses existing repo track ratio `minmax(0, 1.75fr) minmax(300px, 1fr)` (`ui.css:8942-8945` ≈ 10:6) on one flat surface: right `Key ratios` column separated by `1px` `--line` left border + `24px` left padding (remove `.overview-pair .panel` inner card borders at `ui.css:8955` on touched blocks).
- `Price history`: `<h2>` left + native radio segmented range control (`1M`, `6M`, `1Y`, `5Y` or existing `AdvRange` options — current `ovRange` default `'1y'` kept) on baseline row. `<figure>` with flat chart (`2px` `--accent` price line on white `--panel` plot, `--line` gridlines, chart text ≥11.5px at rendered size per `ui.css:1460`), `<figcaption>` one factual sentence computed from series endpoints (`Range change: +14.2% from 1 Jan 2026 to 1 Jan 2027` — numbers mono inline, no buy/sell commentary) and `<Disclosure>` button `View price data` (`aria-expanded`/`aria-controls`) revealing semantic `<table>` of period OHLC/closes from already-fetched `dayRows`/history data (MWG chart alternative rule). If chart canvas/SVG is non-interactive visually, give it `role="img"` and concise `aria-label` and don't make non-interactive `<svg>` a Tab stop unless keyboard crosshair exists — table disclosure is the keyboard path.
- `Key ratios`: `<table>` with `<tbody>` rows `<th scope="row">` label Archivo 12.5/13px? Use `body-sm` **13px Archivo 500 `--text`** row labels and two right-aligned mono columns `Company` (13px mono/500) and `Peer median` (13px mono/500 `--muted` or `--text` — use `--text` so peer numbers are just as readable, `Peer median` head wraps to 2 lines max or label head `Peer med.`? House says heads sentence case, concise — use column head `Peer median` and let it wrap cleanly on one or two lines). 8–10 rows at `32px` `min-block-size` compact hairline rows. Include real ratios already computed on Overview today (`P/E (TTM)`, `ROE (%)`, `Market cap (₹ Cr)` etc. from existing data fields — do not invent peer medians if unavailable: only include `Peer median` column when `analysis`/`peerList` already provides peer median; otherwise two columns `Ratio` | `Value` and link `Compare with peers` below). Bottom text link `All financial ratios` navigates via `setTab('fundamentals')` (existing callback at `:1012` — preserves deep link behavior).
- Lower Overview sections (each separated by `32px` space above `1px` `--line` rule + `24px` below — **no stacked floating `.panel` cards**):
  - `Notable movement`: keep existing 3-preview + `.movement-more` `Show all N movements` disclosure button pattern (`ui.css:1250-1261` — text button underline on hover is good; ensure `aria-expanded` present).
  - `About the company`: 4–6 sentence `mod`/profile prose ≤65ch + `Company profile` text button opening profile `<dialog>` (`CompanyBrief.tsx:146` — after Modal migration has no eyebrow, title `Company profile` or `<Company>`).
  - `Peers`: `h2` + one muted sentence `Companies grouped in the same reported sector or industry.` (directly `CONTEXT.md` Peer caveat — classification doesn't prove direct competition). 5-row compact table (`Peer` link via `StockLink` | `Last` | `Day %` | `P/E` | `ROE (%)` — reuse existing peer table columns present on Overview rather than adding missing columns) + quiet text link `Compare with peers` / full comparison link (respect `CONTEXT.md` `Peer` wording, never label unverified names `Direct competitor`).
  - `Company news`: ≤5 dated headline rows (`CompanyNewsCard` simplified to plain hairline list with source and time — label `Company news` vs `Sector news` stays distinct as `Stock.tsx:1349` already does).

**`Stock insights` panel (`tab === 'insights'`):**
- Lead: short section `<h2>` or lead prose (use `h2` `Stock insights`? Panel is labelled by tab so start directly with `What the company does` `h2` 18px or 2–3 sentence lead paragraph then `h2`s — cleaner outline: `h2` `About the business` + 2–3 sentence paragraph ≤65ch).
- Two-column rule-separated lists `8 + 8` (`<section>`s with `h2` `Strengths` and `h2` `Watch-outs`): `<ul>` with standard discs or neutral markers, items in `14px` Archivo 500 `--text` with inline mono figures (`.mono` on numbers). Each item is a point to investigate/review per `CONTEXT.md` — never labelled `Buy signal` or guarantee. Use `Strong` text and `Watch-out` framing in plain words; `Insufficient data` / missing input notes inside Watch-outs may use `--amber` text for genuine missing-data caution. Add quiet inline text link `Inspect ratio` on items where underlying anchor exists.
- `Model checks` section (`h2` + one muted sentence `Rule-based screens over ratios and price behavior, not forecasts.` — from `CONTEXT.md`): full-width table `Model check` | `Status` | `Basis / threshold`: `Status` in plain text words (`Pass`, `Watch`, `Not met`, `Insufficient data` — words carry meaning, not color; `--text` for normal results, `--amber` for `Insufficient data` missing input) and `Basis` short plain phrase with a `Rule` `<button className="linklike">` opening `<dialog>` with exact rule/formula. Migrate `OverallScore.tsx` modal (`:303`) to shared `<dialog>` and replace `Model verdict` (`:149`) with `Model check` or `Why this score`. Never show conviction percentages (`CONTEXT.md` `_Avoid_: conviction probability`).
- `Broker ratings` (replacing `Analyst Verdict` + `RATING_COLOR` at `Stock.tsx:100-106,281`): `h2` `Broker ratings` with distribution table or inline plain line (`Strong buy 12, Buy 8, Hold 6, Sell 1` — counts mono `--text` ink, labels Archivo `--muted`) plus source and date in `12px` `--meta` (`Source: <provider>, as of <date>`). External broker labels are facts about what brokers published, not TradeAlgo buy/sell advice — state source clearly and never color them green/red.
- Recent context (`h2` — ≤4 dated items mixing concall/news context already on Stock) and a footer link row into `Analysis detail` (`Financial ratios`, `Earnings calls`, `Filings`) as plain text `<Link>`s.

**`Analysis detail` panel (`tab === 'explore'`):**
- Replace `.explore-tabs` `<nav>` of `<button>`s (`:1483-1494`) with `<nav className="analysis-nav" aria-label="Analysis sections">` of `<NavLink>` links pointing to `?tab=explore&section=<id>` (`setSearchParams` URL format preserved — compute `<Link to={`?tab=explore&section=${item.id}`}>` preserving existing param semantics). Style on hairline with active `2px` cobalt bottom rule and `aria-current="page"` (`<NavLink>` sets automatically when URL matches, or pass explicit class/aria from `exploreSection` state — pass explicit `aria-current={exploreSection === item.id ? 'page' : undefined}` since legacy `?tab=technical` URLs normalize on click). Links give native open-in-new-tab, copy-link and Back/Forward without nested tablist ARIA. Keep labels for `Fundamentals`, `Technical`, `Sector news`, `Supply chain`, `Earnings calls`, and `Ask` (for `ai` id).
- `Fundamentals` (default section of `Analysis detail` — `exploreSection` default is `'fundamentals'` at `:775`): render **relocated** Overview deep sections here in clean JSX order (hooks stay top-level in `Stock.tsx`!): compact `Key ratios` / full ratio groups as **tables** (`Ratio` | `Value` | `Peer median` or period columns — replace `.ratio-card` grids and `800`-weight `.ratio .v` numbers at `index.css:925` with `12–13px` mono 500 table cells), then `Financial statements` (`.table-compact` 32px rows, mono 12px right figures, sticky first line-item column, `FY23`/`FY24`/`FY25` or `Q3 FY26` column heads — annual/quarterly switch via native radio segmented control), `Valuation` tables, `Ownership` tables. Each section `h2` + short period/source muted line — zero card grids.
- `Technical` (`section=technical`): existing `TechnicalTab` component + signals table (`Stock.tsx:1500` `.panel` removed → flat section with `<h3>` `Recent strategy checks` replacing `Recent signals` panel-title/hint combo and dropping `eight strategies - latest first` at `:1503`; table of `Time (IST)` mono | `Strategy` Archivo | `Direction` plain word with `+`/`−` or up/down text | `Price` mono — timestamps mono, labels Archivo).
- `Sector news` (`section=news`): plain hairline list of sector news items with source/date and muted relation note — same table/list rules as Overview news.
- `Supply chain` (`section=dependencies`): render disclosed counterparties in **sortable semantic tables** grouped `Inputs` (cost-side dependencies) and `Outputs` (revenue-side customers) per `CONTEXT.md` Supply-chain dependency definition: columns `Counterparty` | `Relationship` plain words | `Disclosed share (%)` mono | `Source filing / period` muted text. Keep `sector similarity never creates a dependency` caveat in one muted sentence if helpful (directly `CONTEXT.md`). If canvas/network graph visualization exists, place it as optional `<figure>` beside table with table as primary keyboard/SR-accessible interface — never node-dragging as only way to inspect data.
- `Earnings calls` (`section=concalls`): quarter `<select>` with visible label if >6 quarters (else radio group) + concall structured summary sections (`h3` headings: `Guidance`, `Margins`, `Demand`, `Capital expenditure`, `Risks` — only those present in data) + document/transcript links (`Transcript (PDF)` with visible type label, internal links via `<Link>` same tab, external `<a>` with `rel="noopener noreferrer"` and visually hidden `(opens in new tab)`). Remove eyebrow on `ConcallPanel.tsx:435` modal (`Q3 FY26 concall summary` goes into dialog `title`).
- `Ask` (`section=ai`): plain Q&A workspace — `<label htmlFor="stock-ask-input">` `Question about <Company>` above textarea/input, single primary cobalt `Ask` submit button (`Ask question` verb+noun), suggestion prompts as plain text buttons below (`Compare revenue growth with peers`, `Explain latest quarterly margin change`) — literal task prompts, zero `Unlock insights` copy. Conversation thread in hairline-separated blocks: question Archivo 600 `--text`, answer 14px prose `--text` with mono figures and a muted period/source line under answers where data period applies (factual provenance, not `AI Verified` badge). `AskChat` floating assistant elsewhere: ensure non-modal `role="dialog"` closes on Escape, has visible `Close` button, and never obscures keyboard focus (`G9`).

**States and mobile:**
- Loading: render header shell (`h1` skeleton bar or known company name) with flat skeleton chart/price bars and `aria-busy="true"` — avoid layout jump when 36px price arrives (reserve price line block size).
- Not found / failed: keep page landmark `<main>`, show `<h1>Company not found</h1>` (or `Could not load company`), one sentence and link `<Link to="/">Search companies</Link>` + `Try again` retry if transient load error (distinguish missing symbol from network failure using error state, not generic crash).
- `390px`: header stacks cleanly (`h1` → metadata line → price line with price 32–36px mono and change mono below on new line → timestamp → `Add to watchlist` 40px coarse-pointer button). Sticky bar shows **only the 3 view tabs** (48px). `Analysis detail` `<nav>` links sit in-flow at panel top in one horizontally scrollable hairline row. `Price history` and `Key ratios` stack: chart `aspect-ratio: 16 / 10` reserved (`aspect-ratio` prevents CLS per MWG `css-layout.md`), ratio table below full width (2–3 columns fit at 358px without horizontal scroll). Peers table uses `.table-scroll` with pinned `Peer` column and compact mobile column preset.

---

### 7.5 Sectors — `/sectors` (`Sectors.tsx`, plus `/sector/:slug` `SectorDetail.tsx`)

**Job:** Show sector relative strength, momentum and breadth at last close and link each sector to its constituents. Data is dated close analysis — label the date, never imply live streaming.

**Remove on this screen:** `G5`/`G12` items — slogan `h1` and essay (`Sectors.tsx:467-472`), five `SummaryCard`s (`:484-490`), slogan `h2` + click hint (`:495-498`), duplicate `QuadrantBoard` card grid rendered alongside full sector table, `<tr role="button">`, quadrant dots and green/red scores, and **CLI command leak** `npx tsx scripts/ci/sector-analysis.ts` in empty state (`:453`).

```text
+----------------------------------------------------------------------------------------------+
| Sectors                                                              Close, 01 Jan 2027      |
| Relative strength and momentum of sector baskets against NIFTY 50.                           |
| Benchmark: NIFTY 50   23,482.15   +0.84%   (plain inline label + mono figures, no box)       |
| ============================================================================================ |
| Sector summary — one <dl> stat-strip (5 items, top/bottom 1px rules, all figures --text ink):|
| Leading        Improving        Weakening        Lagging         Market breadth              |
|    9              7                6               14                58%                     |
| One muted 12px line defining quadrants and breadth (2 short sentences max).                  |
| -------------------------------------------------------------------------------------------- |
| Sector rotation (h2)                                                                         |
| Quadrant radios: [All | Leading | Improving | Weakening | Lagging]       [Columns: Core v]     |
| Full-width sortable table (40px rows, aria-sort="descending" on Score by default):           |
| Sector (link) | Quadrant | Score | Rel. strength | Momentum | 1W | 1M | 3M | 1Y | RSI | Breadth (%) | Top stock |
| (plain <tr>; Quadrant plain text; scores/RSI/breadth mono --text; 1W-1Y signed up/down mono)   |
| -------------------------------------------------------------------------------------------- |
| Rotation chart — <figure> (h2 Relative rotation chart, or left 10 cols + method note 6 cols):|
| SVG neutral solid --meta trails + cobalt --accent highlighted trail, text quadrant corners.  |
| <label>Highlight sector</label> [sector <select> v]     [Link: View sector data table]        |
| Factual <figcaption>: position by relative strength and momentum at close on <date>.         |
+----------------------------------------------------------------------------------------------+
```

**Composition rules:**
- **Header:** `<h1>Sectors</h1>` + `Relative strength and momentum of sector baskets against {data.benchmark.name}.` Benchmark line/inline group: muted `Benchmark: {name}` label + mono price `--text` + mono signed change% `--up`/`--down`, and existing `asOf` formatted `Close {asOf}` in `11.5px` `--meta` (reuse `:459-461` formatter). Render header **during loading too** — remove early `if (loading) return ...` full-page replacement at `:449` so `h1` never disappears or jumps (render static skeleton table rows below header with `aria-busy="true"`).
- **Summary `<dl>` strip:** semantic `<section aria-label="Sector summary"><dl className="stat-strip">` (§6.6) with 5 `dt`/`dd` pairs (`Leading`, `Improving`, `Weakening`, `Lagging`, `Market breadth`) — all `<dd>` `figure-lg` 24px mono `--text` (drop `SummaryCard` `tone` props and colored fills). Single plain definition sentence below in `12px` `--meta`: `Leading is strong and rising, improving is weak but gaining, weakening is strong but fading and lagging is weak and falling. Breadth is the share above the 50-day average.` (factual, length 2 sentences, no middle-dot chain).
- **One canonical sector table (delete `QuadrantBoard` card board at `:500`):**
  - Quadrant filter native radio group with visible `<legend>` `Quadrant` (`All` + four names; state in `searchParams` `?quadrant=` for shareable links with default `All` omitted). Optional column preset `<select>` labelled `Columns` on mobile (`Core` / `Returns` / `Scores` — desktop defaults to full table with horizontal scroll if needed).
  - `<table id="sector-table">` inside `.table-scroll` (`tabIndex="0"`, `role="region"`, `aria-labelledby` pointing to `Sector rotation` `h2`). `Sector` cell is `<Link to={`/sector/${s.slug}`}>{s.name}</Link>` (Archivo 13px/600 `--text`); plain `<tr>` with mouse click delegating to that link (no `<tr tabIndex>`/`role`/`onKeyDown` — delete `:406-407`); delete `sec-qdot` (`:410`). `Quadrant` is its own column in plain Archivo 12px `--muted` text (no pill background). Numeric columns mono 12px right-aligned: `Score`, `Relative strength` (or `RS`), `Momentum`, `RSI` and `Breadth (%)` in `--text` (put `%` in head, remove `%` from `{s.breadth}%` at `:421`); `1W`/`1M`/`3M`/`1Y` signed returns with explicit `+`/`−` in `--up`/`--down` (`pct()` at `:416-419` — ensure positive sign shown). Missing values `—` (`:420` already uses `—` — color it `--meta` for contrast).
  - `<th scope="col">` all heads; sort `<button>`s with `aria-sort` on `<th>` (default `Score` `descending` matches data ranking). Override `sectors.css:363` `th.num` mono font so column heads are Archivo (`td.num` stays mono — §2.1/G6). Add `th` bottom border `1px` `--line2` to anchor table; `min-block-size` 40px head and rows (Carbon pairing).
  - Mobile `<66em`: default `Core` column preset shows `Sector`, `Quadrant`, `Score`, `1M` in `.table-scroll` with sticky `Sector` column; `Returns` preset (`Sector`, `1W`, `1M`, `3M`, `1Y`) or full horizontal scroll always one control away. Never card-stack rows.
- **Rotation chart:** `<figure>` wrapping SVG with `role="img"` `aria-labelledby` pointing to `<title>` + `<desc>` via `useId()` (upgrade from plain `aria-label` at `:136`) and visible `<figcaption>` factual sentence. Default trails solid `--meta` 1px (avoids alpha-diluted contrast <3:1), highlighted sector trail `--accent` 2px with endpoint marker and direct mono label, quadrant corner labels Archivo 11.5px `--meta` on plain `--panel` background with `--line` crosshairs. Do **not** make 36 tiny SVG circles Tab stops — provide labelled native `<select>` `Highlight sector` above chart for full keyboard access to every series (pointer click on SVG trail is optional bonus shortcut with `<select>` as equivalent control — satisfies WCAG 2.5.8 Equivalent concept and 2.1.1 Keyboard). Below figcaption place `<a href="#sector-table">View sector data table</a>` text link (or `<Disclosure>` revealing compact table if table scrolled off — anchor link to on-page table is simplest and honest).
- **Method note (right `6` cols of `10 + 6` chart band, or below chart on `<66em`):** `<h3>` `How rotation is measured` + 3 short factual sentences in `13px` `--muted` prose (formula, benchmark, close date and one short non-guarantee note — flat text with left `1px` `--line` rule on desktop, no card box or icon).
- **`/sector/:slug` (`SectorDetail.tsx`):**
  - Breadcrumb `Sectors` → current sector `aria-current="page"`; `<h1>` = sector name + muted `NSE sector basket, close {date}` line.
  - Period comparison table (`Period` | `Sector` | `Benchmark` | `Difference` for `1D`/`1W`/`1M`/`3M`/`1Y` — signed mono figures right-aligned, neutral or directional ink per signed values — difference vs benchmark is a spread, render mono `--text` to avoid over-coloring).
  - Constituents table (`.table-scroll`, 40px rows, `aria-sort`, `Company` `StockLink` in first cell, `Last`, `Day %`, `P/E`, `ROE (%)`, `Market cap (₹ Cr)` mono right-aligned, Archivo `th` overriding `sector-detail.css:208`). Popups (`SectorPerformancePopup.tsx` `Modal` with `eyebrow="Sector performance today"`) migrate to `<dialog>` Modal with no eyebrow (title names sector and period).
- **Unavailable state (replaces `:453`):** keep `<h1>Sectors</h1>` visible; below it one muted sentence `Sector analysis is not available for this session.` + secondary `Try again` button (re-invokes `loadSectorAnalysis()` with `loading` reset). Delete `<code>npx tsx ...</code>` from JSX completely (`console.info` for developer hint only). Keep `loadSectorAnalysis` data shape and `data.header.quadrants` fields untouched so the scheduled sector-analysis automation keeps working (AGENTS rule 3).

### 7.6 Paper Trades — `/paper` (`Paper.tsx`)

**Job (`CONTEXT.md`):** Simulated trading with virtual money on `/paper`. Default tab is **Agent league** — 14 independent accounts starting each NSE session with ₹10,000 and capped at 2% loss per trade. Never call it live trading account, `Paper Lab`, or pooled `Portfolio`. `Backtesting` is a separate five-session historical rule-book test (avoid `Weekly Replay`); `Bots` tab compares agents over 7, 15 or all stored sessions.

**Remove on this screen:** duplicated tab 1 label (`Paper.tsx:625`), incomplete tab keyboard/ARIA (`:623-665`), inline `style` layout hacks (`:614,647`), legacy-books meta commentary paragraph (`:648-652`), `eyebrow` middle-dot chains in agent modals (`AgentLeague.tsx:604,710`, `BotsOverview.tsx:605`), `Brain verdict` (`BotsOverview.tsx:589`), perpetual `Active` badges on default rows, green/red `Buy`/`Sell` pills in ledgers, and green/red side-by-side Buy/Sell submit buttons on order tickets.

```text
+----------------------------------------------------------------------------------------------+
| Paper Trades                                                                                 |
| Simulated trading in virtual money. No orders are sent to an exchange.                       |
| ============================================================================================ |
| STICKY TAB BAR (48px, manual APG tabs, hairline):                                            |
| [Agent league | Backtesting | Today's trades | Bot Brain | Bots | Long term]                 |
| ============================================================================================ |
| Agent league panel (tab id=trades default; muted purpose sentence if needed below tabs):     |
| League <dl> stat-strip: Accounts ahead today | Median day P&L (Rs) | At daily loss limit      |
| (counts in --text ink, median P&L signed --up/--down; never sum 14 books into one Portfolio) |
| Full-width league table (40px rows, aria-sort default on Total P&L desc):                    |
| Agent (strategy button -> dialog) | Trades | Win rate (%) | Day P&L (Rs) | Total P&L (Rs)     |
| Non-default state shown only as plain text (e.g. "Stopped at 2% cap" in --amber) if applicable|
| Below table: plain link/button "Open daily and swing books" (-> ?tab=legacy)                 |
+----------------------------------------------------------------------------------------------+
```

**Composition rules:**
- **Header and disclaimer:** `<h1>Paper Trades</h1>` + one muted sentence below it (`Simulated trading in virtual money; no orders are sent to an exchange.` — fixed once at page header). Per-tab one-line purpose uses existing `TAB_PURPOSE[tab]` concept (`Paper.tsx:592`) but **exactly one sentence ≤18 words in `12px`/`13px` `--muted` inside each panel top** (or omit where obvious) so `h1` isn't restated: e.g. Agent league `Fourteen independent accounts, each starting an NSE session with ₹10,000 and capped at 2% loss per trade.`; Backtesting `Historical test of a fixed five-strategy rule book over five sessions, not live trading.` Keep factual risk/simulation framing, zero slogans.
- **Tabs — APG with existing URL values preserved:**
  - Keep every `tab` param mapping and legacy redirects in `Paper.tsx:508-521` (`trades` default param omitted, `week`, `today`, `brain`, `bots`, `longterm`, `legacy`, plus old `?tab=paper` and `?tab=live` mapping to league) — bookmarks, tests and links keep working.
  - Visible labels: `Agent league` (for `trades` default — canonical domain term, removes h1 restatement), `Backtesting` (`week`), `Today's trades` (`today`), `Bot Brain` (`brain` learning-record tab — keep name `CONTEXT.md` recognizes and clarify in one purpose line that this tab holds the learning record, whereas `Bots` holds per-window P&L), `Bots` (`bots`), `Long term` (`longterm`). Full roving tabindex, Left/Right wrap, Home/End, manual Space/Enter activation (tabs mount heavy data components), `type="button"`, `id`/`aria-controls`/`aria-labelledby` wiring and `role="tabpanel"` wrappers without redundant panel `tabIndex`. Style sticky `.paper-tabs` once in `ui.css` (`48px` height, `top: var(--topbar-h)`, solid `--panel`, bottom `1px` `--line`); mount only active tab's components (current behavior — don't cache 6 heavy tab DOM trees with `content-visibility`).
- **Agent league panel:**
  - Summary `<dl>` stat-strip of **independent-account distribution**, never a summed "Portfolio value": `Accounts ahead today` (`<dd>` mono count + muted `of 14` text), `Median day P&L (₹)` (signed mono `--up`/`--down` — compute median from existing per-agent day P&L values in props/data, label unit in `dt`), `At loss limit` (count of agents capped for session if derivable from existing state fields — **only render metrics already computable from existing `AgentLeague` data props**; if a stat isn't in data, render 2-item strip rather than inventing backend fields). `<dd>` `figure-lg` 24px mono per §6.6.
  - Table columns mapped from fields already rendered by `AgentLeague` (`trades`, win rate, day P&L, total P&L, etc. — reuse exact existing metric accessors, don't fabricate new ones): `Agent` first column holds `<button type="button" className="linklike">` strategy label (`Archivo` 13px/600 `--text`) opening agent ledger `<dialog>`; numeric columns mono 12px right-aligned with currency/% units in column heads (`Day P&L (₹)`, `Win rate (%)`) and `+`/`−` on P&L. Sortable headers with `aria-sort`. No `Active` badge column — non-default states (stopped at cap, data error) appear as plain words in a `State` cell only on affected rows (`—` or blank for normal). Row hover `--panel2` on all rows; pointer click on non-interactive row cells delegates to the Agent button `.click()` (keyboard uses Agent button directly).
  - Legacy link row below table: one quiet `<button className="linklike">` `Open daily and swing books` switching to existing `legacy` tab (replaces `:647-653` sentence and inline styles — remove `They still update, but...` meta commentary and centered 11.5px inline style). Because it changes tab state in place, a `<button>` is semantically right here (not navigation to new route).
- **Agent detail dialog (shared `<dialog>` Modal):**
  - `title`: strategy label (e.g. `RSI reversal`); optional one muted subtitle line below `h2` for window (`Last 7 sessions` or `2–6 Jan 2027` — one separator max, never `Agent 3 · RSI · 7 days`).
  - Body: one factual summary sentence (`14 round trips, net P&L +₹420.` — mono figures inline) then trade ledger table (`.table-compact` `32px` rows: `Time` mono IST stamp | `Stock` `StockLink` mono ticker | `Side` plain Archivo words `Buy`/`Sell` in `--text` — **no green/red Buy/Sell pills** | `Qty` mono | `Price` mono | `P&L (₹)` mono signed `--up`/`--down` | `Reason` plain muted text if present). Internal `.table-scroll` inside dialog with sticky `thead` if long; dialog header and `Close` footer stay fixed. Lesson text below ledger under `<h3>` (`Lesson`) as plain bullets without emoji prefixes. Per-bot modal from `BotsOverview` lists every round trip in selected window per `CONTEXT.md`.
- **`Bots` tab:** `Window` native radio group (`7 sessions`, `15 sessions`, `All sessions` — use domain unit *sessions* per `CONTEXT.md`, labels can be `7`, `15`, `All` inside `<legend>Window (sessions)</legend>`) above side-by-side table of agent window P&L, trade counts, and **why idle bots stayed out** (plain visible reason column or wrapped cell text — `CONTEXT.md` explicitly requires idle reasons be shown, never hidden behind hover tooltips). Rename `Brain verdict` (`BotsOverview.tsx:589`) to `Session learnings` (`h3`). Window P&L in mono signed `--up`/`--down`.
- **`Backtesting` tab:** muted purpose line from above; present five fixed strategies in comparison table (`Strategy` | per-session return columns already computed by `WeekDuel` | `Total return (%)` | `Trades` — mono figures, labels Archivo) and rule-book notes in hairline-separated rows. Replace any visible `Duel` or `Weekly Replay` strings with `Backtesting` (`CONTEXT.md` `_Avoid_`); highlight best strategy by `font-weight: 600` text or rank sort, never trophy/confetti/crown graphics.
- **Manual paper order form (where legacy/daily-swing books place paper orders):**
  - Flat right-column form block separated by `1px` rule (not shadowed `.order-card`): Carbon Default single-column layout (`32px` group gaps, `4px` label→input gaps, visible `<label>` above each control, no label colons, `(optional)` on minority fields only).
  - `Stock` / `Holding`: for **Buy** a combobox (`StockSearch` pattern); for **Sell** a native `<select>` of current holdings labelled `Holding` (faster and prevents selling unheld symbol). `Side` native radio segmented group `Buy` / `Sell` (never solid green vs red buttons). `Quantity (shares)` `<input type="text" inputmode="numeric">`. `Order type` native radio group `Market` / `Limit`; `Limit price (₹)` shown in flow when `Limit` selected (`required` when rendered). Computed `Estimated value (₹)` and remaining virtual cash shown as plain `<output>` mono figures (`htmlFor` referencing inputs) — never greyed-out `disabled` inputs (Carbon read-only rule).
  - One solid cobalt submit button `Place paper trade` (`min-block-size: 40px`). Inline persistent error `<p className="field-error">` linked via conditional `aria-describedby` with exact fix (`Reduce quantity to 3 shares to stay within ₹9,200 virtual cash.`) via `:user-invalid`/`aria-invalid` bridge and focus first invalid field on failed submit; server rejection also written into that persistent error region (toast alone insufficient). Polite `role="status"` confirmation on fill: `Paper order recorded: Buy 10 RELIANCE at ₹2,418.50 (virtual fill).` — no confetti or success badge pop.
- **Mobile (`390px`):** tab bar horizontally scrolls on one 48px line. Summary `<dl>` wraps to 2 columns separated by hairlines. League table in `.table-scroll` with sticky `Agent` column and compact mobile default columns (`Agent`, `Day P&L`, `Total P&L`, others via `Columns` menu or preset `<select>`). Agent ledger `<dialog>` goes full-screen (`100vw`/`100dvh`, 0 radius) with sticky header (`h2` + `Close`) and internal table scroll.

### 7.7 Learn — `/learn`, `/learn/:moduleSlug`, `/learn/:moduleSlug/:chapterSlug`

**Domain model (`CONTEXT.md`):** `Learn course` (ordered modules under `/learn`), `Learning path` (orders modules, **does not lock content** — no locks/paywalls/gates), `Module` (outcome-bounded unit with prereqs, project, chapters), `Chapter` (outcomes, examples, practice tasks, key terms, checks), `Check yourself` (every question correct completes chapter; marking read only records skimmed — avoid `Exam`/`Score`/`Certification`), `Glossary term` (tied to first chapter using it).

**Remove on this screen family:** `G12` Learn items — 4-metric hero strip and `Keep going` badge on `LearnHome`, storage-mechanics lead copy, `.learn-kicker` crumbs and level pills above h1 on `LearnModule`/`LearnChapter`, `learn-status` box with triple middle-dot counts and `Continue · title` button labels, `.learn-project-k` eyebrow, `★`/`☆` bookmark labels and duplicated `aria-pressed` text, `learn-tick` `✓`/`•` badges, unlabelled rail toggle triangles and missing `aria-controls`, `width`-style scroll `readPct` re-renders, live-region score counter `{correct}/{n} right`, hardcoded `all three`, `Nicely done` cheerleading, `(tap to undo)` toggle label and `Read = skimmed` equations, `"Paper Lab"` link label, and `aria-pressed` buttons for single-choice check options.

#### A. `/learn` (`LearnHome.tsx`)

```text
+----------------------------------------------------------------------------------------------+
| Learn the market                                                                             |
| Modules from price formation to risk and systems, with worked rupee examples and checks.     |
| -------------------------------------------------------------------------------------------- |
| Continue learning (flat block between hairlines, not a card):                                |
| Next chapter: <Chapter title>  in <Module title> (14px text, chapter bold)                   |
| [progress bar <progress>] 14 of N chapters passed   [Continue chapter] (1 primary cobalt btn)|
| -------------------------------------------------------------------------------------------- |
| Browse modules (h2)                                                  [Glossary text link]    |
| Level: ( ) All  (•) Beginner ...   Learning path: [All paths v]   Search: [input]            |
| (when path chosen: one muted line "<path description>. Paths order modules and do not lock.")|
| Module rows — <ul role="list"> with 1px bottom hairlines (NOT a card grid):                  |
| How a price forms (title <Link>)                  | Beginner, 8 chapters, 1h 10m | 2 of 8 passed|
| Outcome or blurb one short sentence (13px muted)  | Easier after <Module link> (if prereqs)    |
| ... rows separated by 24px vertical padding + hairlines; only ONE link per row (title)       |
+----------------------------------------------------------------------------------------------+
```

**Rules:**
- Header: `<h1>Learn the market</h1>` (keep) + one muted sentence without hardcoded `Eleven` or em-dash: `Modules from price formation to risk and systems, with worked examples and checks.` Drop `"Progress stays in this browser"` (`LearnHome.tsx:69`).
- **Continue strip:** flat block with top/bottom `1px` `--line` rules (`padding-block: 20px` → `24px`), no `.learn-status` box, no `Keep going` badge, no `skimmed (marked read)` jargon. Contains plain sentence naming next chapter and module (`continueHit` from `:47-50` already computes next unpassed chapter!), native `<progress>`/`LearnBar` styled flat + `12px` `--meta` count `X of Y chapters passed`, and one solid cobalt `<Link className="btn primary">` with short fixed label (`Start chapter` if 0 passed, `Continue chapter` otherwise — no title inside button text). Only primary button on page.
- **Browse controls:** `Level` native radio group (`All`/`Beginner`/`Intermediate`/`Advanced` from existing `FILTERS` `:18`); `Learning path` native `<select>` with visible `<label>` (existing `LEARNING_PATHS` `:52`) plus muted sentence when path selected: `<path summary>` + `Paths order modules and do not lock content.`; `Search chapters` `<input type="search">` with visible `<label>` (`min-block-size: 40px`); `Glossary` plain `<Link>` on `Browse modules` baseline right (`/learn/glossary`).
- **Module list rows:** `<ul role="list">` of module rows (`24px` vertical padding, `1px` bottom `--line` rule, flex/grid `1fr auto` with `24px` gap). Left: one `<h3>` (14px/600 `--text`) containing the single `<Link>` to `/learn/${mod.slug}` (title underlines on hover — do not add a second `Open module` link in same row, MWG warns duplicate links to same target with different text add Tab stops). Below: muted `12px` `--meta` line with commas `Beginner, 8 chapters, 1h 10m` (reuse `fmtMinutes` pattern from `LearnHome.tsx:20` — zero double middle-dots) and `blurb`/outcome sentence (`13px` `--muted`, wraps naturally). If prereqs exist show plain muted line `Easier after <Module link>` (only extra links on row when pointing to *different* modules — fine, destinations differ). Right: non-interactive plain text `X of Y passed` (`12px` Archivo `--muted` with mono `X`/`Y` spans or mono text — no progress bar per row, cleaner and quieter).
- **Search results mode:** when `query` non-empty render matching chapter `<ul>` (chapter title `<Link>` + muted module title below) replacing module list, with plain muted count text and polite debounced (`role="status"`, ~400ms) announcement (`6 matching chapters`) — never live-region per keystroke. Empty search result: one sentence `No chapters match "<query>".` (no emoji, no mascot).
- **Bookmarks:** render `Bookmarked` section (`h2`) only when `bookmarked.length > 0` (existing `bookmarked` at `:60`), plain hairline list of chapter `<Link>`s with muted module name — no star icons.

#### B. `/learn/:moduleSlug` (`LearnModule.tsx`)

- Breadcrumb `<nav aria-label="Breadcrumb" className="crumb">` with `<ol>`: `<li><Link to="/learn">Learn</Link></li>`, `<li aria-current="page">{mod.title}</li>` (`/` separators `aria-hidden`, `list-style: none` + `role="list"` or plain flex items — add `role="list"` per Safari rule). Replaces `<p className="learn-kicker">` at `:26`.
- Header: `<h1>{mod.title}</h1>` with **no `.learn-level` badge above it** (delete `:33` span). Below `h1`: muted `12px` metadata line `{mod.level}, {mod.chapters.length} chapters, {moduleMinutes(mod) min formatted}` (commas — delete double middle-dot string at `:52` and duplicate counts at `:55`). `mod.blurb` paragraph (`14px` body, ≤65ch). Outcome paragraph `By the end, you can: {mod.outcome}` (keep plain sentence, no box). Prereq line `Easier after <links>` (existing `:38-47` links are good — keep `Easier after` phrasing since prereqs guide rather than lock).
- Progress and primary action (in flow below intro, full width — remove `.learn-status compact` side card): flat `LearnBar` `<progress>` + plain `12px` muted `{passedCount} of {mod.chapters.length} chapters passed` (drop `{passedCount}/{n} passed · {skimmed} read` duplicate line). One primary cobalt `<Link className="btn primary">` with **fixed short label**: `Start module` (0 passed), `Review module` (all passed) or `Continue chapter` (in progress — replaces `Continue · ${next.title}` at `:58`); place `Next: {next.title}` as plain muted text beside/below button (`12px` `--meta`, not a second link to same target).
- `Module project` section: `<h2>Module project</h2>` (18px — **deletes `.learn-project-k` eyebrow at `:66`**), then project title `<h3>` (14px/600) or bold lead paragraph `{mod.project.title}` and `{mod.project.description}` body prose. Optional `mod.project.href` action rendered as one text link with destination-task label (e.g. `Open Screener` if it routes there — literal, no `Launch` hype). Flat top hairline separation, no tinted project banner card.
- Chapter list: semantic `<ol>` (ordered sequence — screen readers announce position) of `<li>` rows separated by hairlines (`16px` vertical padding): left mono sequence number `{i + 1}` `--meta` + `<Link>` chapter title (Archivo 14px/500 `--text`) with chapter `strap` or first outcome muted one-liner below (`13px` `--muted`, allow natural wrap); right-aligned non-interactive status text `Passed` (12px Archivo `--muted`) when `isPassed`, `Marked read` when skimmed but not passed (`12px` `--meta`), blank otherwise. Status uses words — never colored dots, ticks or lock icons. On `<42em` status moves inline below title.

#### C. `/learn/:moduleSlug/:chapterSlug` (`LearnChapter.tsx`)

```text
+----------------------------------------------------------------------------------------------+
| Masthead + 2px cobalt progress hairline (scaleX updated via rAF on ref, aria-hidden)         |
+----------------------------------------------------------------------------------------------+
| Breadcrumb (ol): Learn / <Module title>                                                      |
| <Chapter title> (h1 26px)                                                                    |
| <Chapter strap> (one muted sentence, 14px, <=65ch)                                           |
| Chapter 3 of 8, 12 min (12px muted)    [Bookmark] (btn, aria-pressed, fixed label, no star)  |
| ============================================================================================ |
| LEFT RAIL (4 cols, sticky in-flow)   | ARTICLE (12 cols, prose <=65ch)                       |
| Chapters toggle (aria-expanded,      | h2 By the end, you can -> ul outcomes                  |
|  aria-controls, SVG chevron)         | Blocks (sequential h3/h4, mono figures inline, flat   |
| nav ol of chapter links:             |  formula inset tables, SVG figures with captions)    |
| 1. Chapter A              Passed    | h2 Key terms -> <dl> term + definition rows            |
| 2. Current (aria-current="page")     | h2 Practice tasks -> native checkboxes (existing)      |
| ...                                  | h2 Check yourself -> fieldsets of native radios        |
| (when rail collapsed: hidden attr)   |   [Check answers] (1 primary cobalt button) + summary  |
|                                      |   (one role="status" result text, updated on submit)  |
|                                      | h2 Sources -> links (internal <Link>, external <a>)    |
|                                      | [x] Mark as read checkbox + plain skim-vs-pass note    |
|                                      | Prev chapter link ............ Next chapter link       |
+----------------------------------------------------------------------------------------------+
```

**Chapter rules and exact fixes:**
- **Progress hairline:** `2px` bar fixed at bottom edge of sticky masthead (`height: 2px; background: var(--accent); transform-origin: left center; transform: scaleX(0); pointer-events: none; aria-hidden="true"`). Scroll handler uses rAF throttle and writes `barRef.current.style.transform = `scaleX(${pct})`` directly — **no `setReadPct` state on scroll and no `width` style** (`:65,76-86,109`). Instant position tracking needs no CSS transition (user-caused motion, and transitions collapse under reduced motion anyway).
- **Metadata & bookmark:** replace `.learn-kicker` slash + middle-dot chain above `h1` (`:147-155`) with clean breadcrumb (`Learn` / `<Module title>` links only). Below `h1` and `strap` render metadata row: `{index + 1} of {mod.chapters.length}`? Write words `Chapter {index + 1} of {mod.chapters.length}, {chapter.minutes} min` in `12px` `--meta` (commas, no middle-dot chain, omit quiz-count `N checks` from header). Bookmark `<button type="button" className="btn" aria-pressed={saved}>Bookmark</button>` — constant `Bookmark` label (`:169` ternary deleted, `★`/`☆` deleted, `aria-pressed` already at `:166` carries state). Pressed visual state: `border-color: var(--accent); color: var(--accent); background: var(--panel)` with `aria-pressed` exposed to AT. Remove level badge span from `.learn-article-meta` (`:161`) — level already on module page.
- **Left chapter rail (`>=66em` sticky in-flow column `4` cols):**
  - Toggle `<button aria-expanded={railOpen} aria-controls={railId}>` (`Chapters in this module` + inline `<svg>` chevron `aria-hidden` rotating via CSS `transform` — add missing `aria-controls` and replace `▴`/`▾` at `:118`).
  - `<nav id={railId} aria-label="Chapters in this module" hidden={!railOpen}>` — add `hidden` attribute when collapsed (verify/remove reliance on `.collapsed` class alone: CSS hiding alone is insufficient if `visibility` used; `hidden` guarantees links leave Tab order and a11y tree). On desktop `>=66em` default open (`initial railOpen` may stay media/matchMedia-based — subscribe to `matchMedia('(min-width: 66em)')` or render open by default on desktop via CSS and let button override cleanly, so window resize never strands hidden state). Sticky rail is in its own grid column (`position: sticky; top: calc(var(--topbar-h) + 24px); max-block-size: calc(100dvh - var(--topbar-h) - 48px); overflow: auto`) — never overlaps prose, so focused elements never obscured (2.4.11).
  - Inside nav: link back to module overview `<Link to={`/learn/${mod.slug}`}>{mod.title}</Link>` at top + plain progress text `X of Y passed` (`12px` `--meta`), then `<ol>` of chapter links. Active chapter link has `aria-current="page"` (already at `:136` — keep!) + `font-weight: 600` and `2px` left `--accent` rule or cobalt text. Replace `learn-tick` (`✓`/`•`/number at `:138`) with plain leading sequence number `{i + 1}` (mono or Archivo `--meta`) and trailing plain status word `Passed` (`11.5px` `--meta`) only on passed chapters — omit skimmed `•` entirely.
  - On `<66em` rail renders above article as collapsed-by-default disclosure (start closed when `<66em` via matchMedia initial — no desktop-wide rail pushing article below 8 screens of links on phone).
- **Article measure & blocks:** `article` spans remaining 12 cols; text blocks inside `Blocks` (`../learn/view`) constrained to `max-inline-size: 65ch` while wide tables/figures may use full column width. Body copy `14px` Archivo 500 `line-height: 1.6` `--text` (secondary captions `--muted`); inline numeric figures in mono via `Blocks` figure markup (verify `learn/view` `Blocks` renders numeric emphasis with `.mono`/`<code>` or add `tnum` class on formula values — never wrap whole prose sentences in mono). Headings strictly sequential (`h2` section titles, `h3` subsections inside `Blocks` — audit `Blocks` renderer heading tags so no `h2→h4` skip). Formula/example boxes flat `--bg2` with `1px` `--line` border and `4px` radius (no gradient cards). Diagrams `<figure>` + `<figcaption>` + accessible SVG `<title>`/`<desc>` or table equivalent.
  - Key terms: `<dl>` (`<dt>` Archivo 14px/600 `--text`, `<dd>` 14px/500 `--muted` `margin-left: 0`, hairline row separators) — plain-language definitions per `CONTEXT.md` `Glossary term`.
  - Practice tasks: keep native checkboxes (`:43-46`); ensure `.done` style in CSS only sets `color: var(--muted)` (6.8:1+ — passes AA) and **no strikethrough or low-contrast `--dim`**; rewrite intro at `:36` to `Complete these tasks at your own pace. No real orders are placed.` (drop browser-storage mechanics and em-dash).
- **`Check yourself` (batch radio + explicit `Check answers` — recommended over instant-click buttons):**
  - Why batch radio beats instant radio and why it beats `aria-pressed` buttons: native `<input type="radio">` gives single Tab stop per question plus arrow-key selection (12 Tab stops → 3), but arrowing radios fires `onChange` — with instant reveal, arrowing to read option B immediately marks B wrong. Explicit `Check answers` commit separates *choosing* from *checking*, mirrors Screener's batch `Run screener`, and prevents accidental wrong answers while exploring options by keyboard.
  - Markup per question: `<fieldset className="learn-q" aria-describedby={feedbackVisible ? whyId(qi) : undefined}>` with `<legend>` `{qi + 1}. {q.prompt}` and native `<input type="radio" name={qid} checked={chosen === ci} onChange={() => pick(qid, ci)}>` inside `<label>` per choice. **Fieldsets `border: 0; margin: 0 0 24px; padding: 0`** — plain radio rows (`min-block-size: 36–40px` via label padding, `gap: 8px`), inputs `16px` with `accent-color: var(--accent)` and `label:has(input:focus-visible)` outline so focus ring is clear and large. **Only add `whyId` to `aria-describedby` while explanation is rendered** (`:266` conditional render is good — preserve conditional rendering, never reference hidden explanations).
  - Remove header live score counter `<span aria-live="polite">{correct}/{total} right ...</span>` (`:232-234`) — replaces with plain non-live muted text `{answered} of {chapter.quiz.length} answered` at `12px` `--meta` if desired (no `right` count, no `aria-live`, no `·` — and avoids forbidden "score" framing of `CONTEXT.md`). Intro sentence replaces `:236`: `Answer every question correctly to complete the chapter. Explanations appear when you check your answers.` (no hardcoded `three`, no em-dash, no cute "explain themselves").
  - Action row: one solid cobalt `<button type="button">Check answers</button>` (`min-block-size: 40px`, **always enabled** — label never changes to instruction). On click: if any question unanswered, focus first unanswered fieldset's first radio and set polite status text `Select an answer for every question before checking.`; if all answered, set `feedbackVisible` true, reveal `<p id={whyId}>` explanations in flow (text `--text` with `<strong>Correct.</strong>` or `<strong>Review.</strong>` lead-in word so outcome is words not just color), and update **one `role="status"` polite summary paragraph** (`:270` restyled): all correct → `All answers are correct. This chapter is complete.`; otherwise → `Some answers need review. Read the explanations and choose again.`. After failed check, changing any radio clears that question's stale highlight or updates selection state and user clicks `Check answers` again (button label unchanged, stays enabled). If all correct, store's `quizPassed` (`:90`) already drives chapter completion — no new storage keys!
  - **Alternative if product mandates instant per-click feedback (documented fallback):** keep `<button type="button">` choices (not native radios, since arrowing radios would fire change prematurely), activate on click/Enter/Space only, **remove `aria-pressed`** (choice buttons aren't toggles), show selected state via `border-color: var(--accent)` and link to visible feedback, keep focus on clicked button (stable `key={ci}` not `key={choice}` — note current code `key={choice}` at `:252` can collide if two options share text and loses focus if text edited; use `key={ci}` — small real code improvement!). Remove mono letter box spans or render plain `A.` text inline. Primary recommendation stays radio + `Check answers` for 3 Tab stops instead of 12.
- **Mark as read and footer navigation:**
  - Replace `<button aria-pressed>` `Marked read (tap to undo)` (`:280-282`) with native checkbox `<label>` `<input type="checkbox" checked={on} onChange={() => markRead(id, !on)} />` `Mark as read` (`min-block-size: 32px` hit area via label padding) and below it one plain `12px` `--meta` sentence replacing `Read = skimmed.` equations (`:284`): `Marking read only records that you skimmed. Answering every check correctly marks the chapter passed.`
  - Sources (`:288-294`): `h2` `Sources` — internal links (`source.to` starting `/`, e.g. `/stock/...` — check `isStockPath` imported at `:7`) rendered as router `<Link>` navigating same tab without `target="_blank"`; external `http` links `<a target="_blank" rel="noopener noreferrer">` with `<span className="visually-hidden"> (opens in new tab)</span>` (no `↗` glyph).
  - Chapter-to-chapter navigation on `1px` top hairline (`display: flex; justify-content: space-between; flex-wrap: wrap; gap: 16px`): `<Link>` plain text links `Previous: {prev.title}` (`prev` from `:98`) and `Next: {next.title}` (`next` from `:99` — if no next in module and `nextMod` exists at `:100`, `Next module: {nextMod.title}`; else `Back to all modules` to `/learn`). Plain text links without arrow glyphs (`→` banned as decoration).

---

## 8. Prioritized implementer checklist

Order: **P0** fixes compliance/slop/token foundations; **P1** builds shared primitives and cascade architecture; **P2** ships screen blueprints one UI commit at a time. Every PR runs verification gates (§8.4).

### 8.1 P0 — Foundations and verified removals (do before visual restyling)

- [ ] **Inventory removals first** (`deslop-ui` step 3): per screen touched, list DOM elements and strings to delete in PR body (kickers, badges, nested `.panel`s, `→`/`★`/`✓` glyphs, instruction sentences) and delete JSX/copy before editing CSS. When deleting kickers, also shrink their selector lists out of `ui.css` label-normalization blocks (`:40-83`, `:66`, `:1205`) — do not add new entries.
- [ ] **Add contrast and state tokens in `ui.css :root`:** `--meta: #646b77`, `--accent-hover: #173fa8`, `--line-field: #7d8691`, `--shadow-float: 0 8px 24px rgba(18, 22, 28, 0.12)`, `--topbar-h: 48px`, solid `--accent-soft: #eff3fc`, spacing and motion tokens (§6.4/§6.7). Switch all small-text `color: var(--dim)` rules in `ui.css` to `var(--meta)` or `var(--muted)` (`G1`, `G2`). Replace `#173fa8` literal at `ui.css:425-426` with `var(--accent-hover)` and `.profile-menu` shadow with `var(--shadow-float)`.
- [ ] **Motion guard and marquee fix (`G3`, `G4`):** add `transition-duration`/`transition-delay`/`animation-delay` collapse to global `prefers-reduced-motion` block; remove `<Ticker />` from `App.tsx` and replace on Home/Market Insights (if shown there) with non-sticky `overflow-x: auto` strip rendering `list` once (no duplicate arrays, no animation, no `mask-image`, sentence-case `Snapshot`/`Market closed` text at 11.5px `--meta`).
- [ ] **Shared Modal on native `<dialog>` (`G9`):** rewrite `components/Modal.tsx` with `showModal()` ref effect, native `close` event syncing React `onClose()`, initial focus (title `tabIndex={-1}` default, Cancel-first on destructive confirm prop), focus restoration, `useId()` `aria-labelledby`, no `aria-describedby` on table/complex dialogs. **Delete `eyebrow` prop** and remove all 12 `eyebrow=` call sites (fold facts into title/subtitle). Migrate `LensBoard`, `WatchlistPeek`, `OverallScore`, `SectorDealPopup` local `role="dialog"` instances onto it; ensure `AskChat` non-modal panel has Escape close, visible `Close` and never obscures focus.
- [ ] **Kill explicit slop strings and domain `_Avoid_` leaks (`G12`):**
  - `Sectors.tsx:453` delete CLI command from JSX (`console.info` only); `LearnChapter.tsx:17` `"Paper Lab"` → `"Paper Trades"`.
  - `OverallScore.tsx:149` `Model verdict` → `Model check`; `BotsOverview.tsx:589` `Brain verdict` → `Session learnings`; `TripleScreener.tsx:132` `blended verdict` → `combined score`; `Stock.tsx:97` label `AI Analyst` → `Ask` (keep id `'ai'`); `Stock.tsx:281` `Analyst Verdict` → `Broker ratings` (Archivo, non-`--dim`) and remove `RATING_COLOR` mapping (`:100-106`); `Stock.tsx:1503` `eight strategies` hint → `Latest rule checks`.
  - Delete `LearnHome` `Keep going` badge (`:85`) and `.learn-hero-stats` (`:71-76`); delete `LearnModule` level badge above h1 (`:33`), `Continue · {title}` button label (`:58` → `Continue chapter`) and `.learn-project-k` (`:66`); delete `★`/`☆` (`LearnChapter.tsx:169` → fixed `Bookmark` label + `aria-pressed`), `✓`/`•` ticks (`:138`), live score counter (`:232`), hardcoded `all three` (`:236`), `Nicely done` (`:272`), `(tap to undo)` (`:281` → checkbox) and `Read = skimmed` (`:284`). Delete `Screener.tsx:36-37` click/sort instruction sentence and `Paper.tsx:647-653` scoreboard-history paragraph. Delete `Dashboard.tsx:240` `sr-only` class on h1 (make h1 visible) and put visible `<h1>Sectors</h1>` on `Sectors.tsx:467`.
- [ ] **Semantic markup and focus-order fixes (`G10`, `G11`, `G13`):**
  - Remove `role="link"`/`role="button"`, `tabIndex={0}` and `onKeyDown` from `<tr>` in `CustomScreener.tsx:663`, `Dashboard.tsx:46`, `Sectors.tsx:406` (grep all `<tr` with `role=` to catch siblings); put real `<StockLink>`/`<Link>` in first cell + `aria-sort` on sorted `<th>` + `aria-hidden` sort caret.
  - Convert `Dashboard.tsx:250` jump `<button>`s to `<a href="#...">` links.
  - Add skip link `Skip to main content` in `App.tsx` targeting `<main id="main-content" tabIndex={-1}>` (single `<main>` landmark); add `.skip-link` visible-on-focus rule in `ui.css` and `html` `scroll-padding-block-start` (`--focus-pad`).
  - Remove `.topbar` `order: 1/2/3` rules at `ui.css:243-251` so visual and DOM order match at every width.
  - `StockSearch` APG combobox attributes + label + Escape-without-blur + single Enter path + `aria-keyshortcuts` + `<kbd>` keycap (`G10`), and `QueryField` Tab fix (`tabIndex={-1}` on option buttons, remove Tab `preventDefault` at `CustomScreener.tsx:267` — §7.3). Guard global Ctrl+K against `e.defaultPrevented`, open `dialog` and KiteCli handler double-fire.
  - Normalize touched heading/figure weights to self-hosted 500/600/700 and mono family on `.stock-price` (`G6`, `G8`); replace `transition: all` on touched selectors with explicit properties.
- [ ] **Protect data contracts and user progress:** no changes to API response shapes, `loadSectorAnalysis` fields, route paths, accepted URL search param values (`?view=`, `?tab=`, `?section=`, legacy `?tab=technical` links), `chapterKey`/`questionId`/`practiceId` keys or `useLearn` persistence shape. If moving `#overview-*` sections to `Analysis detail`, grep inbound hash links and keep anchor ids working or map them to new targets so bookmarks don't dead-end.

### 8.2 P1 — Shared primitives, cascade layers and root `DESIGN.md`

- [ ] **Create root `DESIGN.md`** verbatim from §6.9; wire pinned `@google/design.md@0.5.0` lint (`designmd lint DESIGN.md` via dot-free script bin, or verified `npx -y -p` command) into CI requiring 0 errors / 0 warnings; review `designmd diff` on token changes.
- [ ] **Implement `@layer pages` wrapper** for `index.css`, `design.css` and JS-imported page `.css` via Vite transform (§6.3), keeping `ui.css` unlayered. Handle legacy `!important` collisions (layered `!important` beats unlayered normal rules — remove legacy `!important` on touched properties). Verify in both dev and `npm run build` preview on code-split routes.
- [ ] **Add shared CSS in `ui.css`:** type classes `.t-*` (§6.8), `.btn` system (4px radius, `min-block-size` 32/40px, `--line2` secondary, single cobalt primary, explicit transitions), `.text-link`, `.input`/`.select` with `--line-field` border and `min-block-size` (no border-width change on focus), `.field-error` (`--down` 12px text, no wash/emoji), `.seg-radios` native radio-segmented styling using `label:has(input:checked)` and `label:has(input:focus-visible)` with `forced-colors` fallback outline, `.stat-strip` `dl` pattern, and table rules (`.table-scroll`, `th` Archivo 11.5px/600 `--meta`, `td.num` mono 12px right `tabular-nums`, `min-block-size` 40px rows matching 40px `thead` + `.table-compact` 32px pair, `--panel2` hover/`:focus-within`, sticky `thead` and solid-background `.pinned-col` rules, flat `.skeleton-bar` with zero animation, `.linklike` text buttons). Global `h1,h2,h3 { font-weight: 700 }` (or role-specific 700/600 rules).
- [ ] **Typed React primitives (strict TS — no `as any` spreads):**
  - `<Tabs>` (roving tabindex, manual/auto prop, `useId()` ids, full APG key map, renders tabpanels or wires ids to external panels).
  - `<SegmentedRadio>` (`<fieldset>` + `<legend>` + native radio inputs with `name`, stable keys, `checked`/`onChange` props).
  - `<MenuButton>` (APG menu keyboard map, `menuitem` actions and `menuitemcheckbox` persistent toggles, Escape returns focus to trigger; `More` nav uses separate simple Disclosure `<ul>` of links component `<DisclosureMenu>`).
  - `<Disclosure headingLevel="h2"|"h3"|"h4">` (`<hX><button aria-expanded aria-controls>` with `hidden` on panel and SVG chevron — `headingLevel` prop prevents heading-level skips).
  - `<Icon name>` — ~12 inline SVGs (`search`, `chevron-down`, `chevron-up`, `chevron-right`, `close`, `sort`, `external` if needed), consistent `strokeWidth={2}` `currentColor`, `aria-hidden="true"` default; no CSS-mask engine, no `forced-color-adjust: none`, no Unicode arrow/star/check glyphs in JSX.
  - Shared combobox hook/util extracted after fixing `QueryField` Tab bugs (used by `StockSearch` and `QueryField`), form `useUserInvalidSync` + single polite announcer in app shell + `useDebouncedStatus` for result counts. Live prices never announce.
- [ ] **Browser Support policy:** add §8.5 policy block to `AGENTS.md` (once approved) and add optional `<meta name="text-scale" content="scale" />` to `frontend/index.html` (leave root `html` font-size untouched).
- [ ] **Chart and disclosure a11y pass:** `<figure>`/`<figcaption>` + data table or table link on all stock, fundamental and sector charts; verify SVG `<title>`/`<desc>` or labelled region and non-interactive charts not given redundant `tabIndex={0}`; check `th` fonts and `11.5px` rendered chart label minimum (`ui.css:1460` intent).

### 8.3 P2 — Screen rollout (one UI commit per screen, in this order)

1. [ ] **Masthead & global search** (`App.tsx`, `StockSearch.tsx`, `ui.css` chrome rules): 16px/700 wordmark without mono box, primary nav on hairline with 2px cobalt active rule and `aria-current`, `More` `<ul>` disclosure, fixed-basis search combobox, skip link, clean DOM-order wrap below `66em`.
2. [ ] **Home (`/`)** — §7.1 (`Search` hero input+button, `Examples` plain links, 5-index `Market today` table, watchlist table, Continue learning block; zero marquee, halo dot or chips).
3. [ ] **Screener (`/screener`)** — §7.3 (real APG tabs preserving `?view=`, fixed `QueryField` Tab handling, `Save screen` dialog, single-source filter dialog with closed count + outside clear, `Columns` menu, clean sortable table with links not row links, mobile column presets + sort selects). Verify all 6 view subcomponents inside their tabpanels (`G11`).
4. [ ] **Market Insights (`/insights`)** — §7.2 (visible h1, `<a>` jump links, summary `<dl>` strip, unboxed rule-separated movers/sectors, FII/DII tables instead of cards, sortable Top ideas with neutral score colors, clean news list + prose summary).
5. [ ] **Stock Overview (`/stock/:symbol`)** — §7.4 (mono 36px ink price + signed change, comma metadata below h1 with sector link, consistent secondary watch button, 48px unified sticky bar with 3 APG tabs + anchor links, Overview scoped per `CONTEXT.md` with JSX-only relocation of deep tables to `Analysis detail` keeping hooks top-level and anchor ids valid, `Stock insights` Strengths/Watch-outs/Model checks + neutral Broker ratings, `Analysis detail` `<Link>` sub-nav with `Ask` label and unchanged URL params). Check `indexPage` Chart/Technical mode also gets valid tabs.
6. [ ] **Sectors (`/sectors`, `/sector/:slug`)** — §7.5 (`<h1>Sectors</h1>` kept during load, `<dl>` summary band, delete `QuadrantBoard` card duplication, quadrant radios + one sortable table with Archivo `th`/mono `td`, RRG figure with `<select>` highlighter and data table link, clean error state without CLI command, sector detail constituents table).
7. [ ] **Paper Trades (`/paper`)** — §7.6 (6 full APG tabs with unchanged `?tab=` values, `Agent league` tab label, independent-account `<dl>` not pooled portfolio, clean league table without `Active` badges, `<dialog>` ledgers with plain `Buy`/`Sell` words and lessons, `Bots` session-window radios + idle reasons, `Backtesting` wording, Default paper order form with radios, `<output>`s and persistent inline errors + `role="status"` receipt).
8. [ ] **Learn (`/learn`, `/learn/:moduleSlug`, `/learn/:moduleSlug/:chapterSlug`, `/learn/glossary`)** — §7.7 (no hero stat strip or motivational badges, single-link module rows `<ul>` with `<ol>` chapters and text `Passed` status, path `<select>` no-lock note, Module clean header/project `<h2>` and fixed-label `Continue chapter` button, Chapter rAF `scaleX` progress + `hidden` rail toggle + `aria-current` links + 65ch sequential prose + `<dl>` terms + native checkboxes without dimming + Check yourself radios with `Check answers` and conditional `aria-describedby` + fixed-label `Bookmark` + `Mark as read` checkbox + `<Link>` prev/next links + internal/external link handling). Convert Glossary letter pills if present to plain anchor link row on hairline.

### 8.4 Verification gates before any UI PR merges

**A. Build, smell and automation checks (AGENTS rules 1, 3 and repo AGENTS.md):**
- [ ] Root `npm run typecheck` and `npm run build` pass. Check `package.json` scripts and run relevant existing tests/automations (data refresh scripts referenced by screens such as `sector-analysis` — UI must not alter their contracts; `npm run dev` routes render real data or clearly labelled snapshot/failure states without mocks leakage).
- [ ] `npm run ui:smells` → zero new hits on touched lines and net reduction on touched screens (handle regex false positives by deleting unnecessary `backdrop-filter: none` rather than gaming regex).
- [ ] `designmd lint DESIGN.md` exits `0` with `0` errors and `0` warnings (once root `DESIGN.md` exists).
- [ ] PR contains **only UI files** for one screen in its UI commit (`git status` / `git diff --stat` clean of unrelated backend/scratch files); no `DESIGN.md` conflict with `ui-standards.md` left unnoted (if tokens changed, update `ui-standards.md` token table in a docs line of same or companion commit per team convention).

**B. Accessibility & interaction tests (isolated browser context only):**
- [ ] **Browser hygiene:** Playwright default fresh context (no storageState from user) or `chrome-devtools-mcp` configured with a **fresh temporary `userDataDir`** — never the user's Chrome profile/cookies, never connected to logged-in personal session (`AGENTS.md` data rules).
- [ ] **Automated scans in multiple states, not just idle page:** Lighthouse accessibility audit and `axe-core` (e.g. via `@axe-core/playwright` in existing Playwright setup or injected script) on each redesigned route at desktop and mobile **and** with combobox open, filter dialog open, menu open, row expanded and invalid submit shown. Filter failing audits with Node (`Object.values(r.audits).filter(a => a.score !== null && a.score < 1)` per `a11y-debugging`) instead of dumping full reports. Target **0 violations**; never rely on `a11y-snippets.md` contrast snippet (transparent-bg bug) or 100 Lighthouse score alone.
- [ ] **Chrome `issue` console messages:** `list_console_messages` (`types: ['issue']`) or Playwright console capture shows zero missing-label / invalid-ARIA / `aria-modal` issues on load and after opening overlays.
- [ ] **Accessibility tree assertions (`ariaSnapshot` / `take_snapshot`):** one visible `h1`; no skipped heading levels; no heading roles inside button roles from `<summary>`; every input/combobox/button has non-empty accessible name and Label in Name matches visible text; zero `row` elements with `link`/`button` roles; `tablist` contains only `tab` children with one `aria-selected="true"` and roving tabindex; open modal `dialog` has accessible name and outside content inert/absent from tree; `aria-describedby` never points to hidden error/explanation nodes.
- [ ] **Keyboard script (Tab / Shift+Tab / Arrows / Home / End / Enter / Space / Escape), recording focused selector after each key:**
  - First Tab lands skip link and activates to main content.
  - Focus never lands on invisible elements; focus order matches visual order at desktop and mobile.
  - Combobox: type → ArrowDown moves `aria-activedescendant` while DOM focus stays on input → Escape closes popup keeping focus and text on input → Tab moves to next control (for `QueryField` Tab must not be swallowed or auto-insert token against user's intent).
  - Tabs: ArrowRight/Left move focus without firing loads in manual mode → Enter activates and focus stays on tab → Tab moves to first panel link or panel as APG dictates.
  - MenuButton: Enter opens on first item, ArrowUp from trigger opens last item, arrows move, Escape closes and focuses trigger; checkbox menu stays open on Space toggles.
  - Dialog: focus enters inside on open, Tab/Shift+Tab never reach background, Escape closes and focus returns to invoking button (`isConnected` check passed).
  - Disclosure: button `aria-expanded` toggles, collapsed region links absent from Tab order (`hidden`), focus returns/stays predictably.
  - Focus-not-obscured programmatic check after Tab steps through page: `focusedRect.bottom <= viewportHeight` and `focusedRect.top >= stickyBottom` (compare against bounding rects of `.topbar` and `.stock-sticky-bar`/sticky tab bar when visible).
- [ ] **Targets and contrast spot checks:** `getBoundingClientRect()` audit shows non-inline interactive controls ≥24×24 CSS px on desktop (or non-intersecting 24px spacing circles verified) and ≥40px on emulated coarse pointer; `axe-core` `color-contrast` passes 4.5:1 on `--dim`-replaced labels/placeholders/table heads; focus ring computed `outlineStyle` solid `2px` cobalt on `:focus-visible`.

**C. Visual and anti-slop sign-off (rendered screenshots reviewed):**
- [ ] Screenshots at **`1440×900`**, **`1366×768`** (short laptop), **`1280px` width** and **`390×844`** (mobile), initial and scrolled-to-sticky states, plus `prefers-reduced-motion: reduce` emulation (zero transitions/animations, no stuck `opacity: 0` elements). Fonts loaded (`document.fonts.ready`) before capture. Review desktop and narrow side by side for overlaps, truncation hiding meaning, ragged key lines or layout jump on focus/sort (header caret slot prevents sort shift; focus outline prevents border shift).
- [ ] **Pixel-contrast spot check on layered content** (borrowed from Parallax `check-contrast`): extract visible text `getBoundingClientRect()` boxes + computed colors via `page.evaluate` on text over charts/strips/sticky overlays and measure background pixels around text in screenshot — verify ≥4.5:1 body / ≥3:1 large in worst sub-cell, not just median. Flat token text pairs already covered by table §6.5.
- [ ] **Zoom and reflow:** 200% text resize without clipped labels/controls; 400% zoom (320 CSS px width) with no horizontal page scroll outside `.table-scroll` data tables.
- [ ] **Final anti-slop and domain checklist (each item pass/fail in PR checklist):**
  - [ ] Largest visual element is the screen's purpose (search/table/price), never a slogan or outer card box; visible `h1` + ≤1 muted sentence.
  - [ ] Zero eyebrows/kickers, decorative numbering, mono labels, uppercase English labels (financial acronyms fine), `★`/`☆`/`→`/`↗`/`✓` glyphs or emoji in controls/headings; `<= 1` middle-dot separator per metadata line (commas preferred).
  - [ ] Zero default-state badges/pills/dots (`Active`, `Live`, `Verified`, `Keep going`, AI labels); non-default states are words/counts (`Filters (3)`, `Disconnected`).
  - [ ] Zero gradients (incl. SVG gradient fills/masks), zero `backdrop-filter`, zero decorative shadows (only `--shadow-float` on floating layers), zero panel-in-panel, zero 4-up KPI card grids (use `<dl>` strips/tables), zero Fluid inputs, zero mobile table card-stacking.
  - [ ] One cobalt accent; green/red only on signed direction values (plus `--down` error/destructive words and candles); amber caution text only; scores/quadrants/price levels/broker counts neutral ink.
  - [ ] Mono (`tabular-nums`) only on figures/tickers/timestamps/code/`<kbd>`; all `th` heads Archivo; all numeric `td` mono right-aligned with `—` for missing values and `+`/`−` on changes. Weights only 500/600/700 Archivo and 500/600 mono; text ≥11.5px (controls ≥12px above fold); prose ≤65ch.
  - [ ] `CONTEXT.md` vocabulary exact and zero `_Avoid_` terms in user strings (check grep for `Dashboard`, `Paper Lab`, `verdict`, `Weekly Replay`, `Portfolio` on Paper league, `Score`/`Exam` on Check yourself, `client-side`, `no mocks`, `npx tsx` in JSX text).

### 8.5 Suggested Browser Support policy for `AGENTS.md` (add in P1 after approval)

Modern Web Guidance `SKILL.md` explicitly recommends recording a browser support policy in `AGENTS.md`. Proposed block:

> **Browser Support:** Core layout, navigation, forms and data tables must work without polyfills in current and previous major Chrome/Edge, Firefox and Safari (desktop and mobile). Baseline Widely Available features (`@layer`, `:where()`, `:has()`, size container queries, `<dialog>` `showModal()`, `inert`, `:user-invalid`, logical properties, `<progress>`) are safe by default. Newly Available features with post-2024 cross-browser support (`content-visibility`, Popover API) and limited-availability Chrome-only features (`@container scroll-state`, `@container anchored()`, `<meta name="text-scale">`) are progressive enhancements only — gated by `@supports` or feature detection and never required for content access, legibility or task completion. Do not add polyfill dependencies for optional visual enhancements; any required dynamic polyfill must be feature-detected and reviewed in the PR.

### 8.6 Reusable agent ticket prompt template (Enhance Prompt structure + Nano Banana keep-clause, de-slopped)

Use one ticket per screen and one UI commit per ticket. Fill angle-bracket placeholders; never add adjectives like "premium" or "delightful".

```markdown
Task: Redesign ONE TradeAlgo screen: <Route> (<component file paths>). Targeted UI edit only.
Follow `.agents/skills/deslop-ui/SKILL.md`: inventory removals first, delete markup/copy before CSS, one UI commit.

DESIGN SYSTEM (REQUIRED — read before editing):
- Read `CONTEXT.md` terminology, `docs/agents/ui-standards.md`, root `DESIGN.md` and `frontend/src/ui.css` `:root`.
- Tokens only in component CSS (no new hex/rgb literals; new shared tokens go in `ui.css :root`).
- Palette roles: paper `--bg`, surface `--panel`, rules `--line`/`--line2` (field borders `--line-field`), text `--text`/`--muted`/`--meta`,
  one interactive accent `--accent` (cobalt) with `--accent-hover`; `--up`/`--down` only on signed market direction (plus `--down` error
  text/border and candles); `--amber` caution text only.
- Fonts: Archivo weights 500/600/700 for all labels/headings/buttons/prose; IBM Plex Mono weights 500/600 with tabular-nums ONLY for
  figures, tickers and timestamps. Sentence case; no text-transform uppercase on labels; no colons at ends of labels.
- Sizes: 4 body steps (14px body, 13px compact body/controls, 12px labels, 11.5px meta/th) — 11.5px hard text floor, controls >=12px
  above fold; h1 26px/700; h2 18px/700; h3 14px/600; hero figures only per DESIGN.md (36px mono 600 on Stock price).
- Geometry: 4px control radius, 6px sheet/dialog radius; hairline rules; ZERO gradients, backdrop-filter or decorative shadows
  (--shadow-float on floating menus/popovers/<dialog>/search results only); ZERO nested .panel boxes or KPI card grids.
- Motion: 140ms state changes on explicit properties with --ease-decel (never transition: all, ease-in, shimmer, pulse or parallax);
  respect global prefers-reduced-motion without exceptions.

SCREEN BLUEPRINT: Follow Section 7.<N> of `docs/design/human-ui-references.md` and shared rules in Sections 5 and 6.
Exact page composition and copy:
1. Header: h1 "<Literal h1>" + muted sentence "<exact sentence, or none>".
2. Structure (16-col spans on desktop >=66em, 8 cols tablet, stacked DOM order mobile): <spans and blocks>.
3. Components & shared primitives: <Tabs / SegmentedRadio / MenuButton / Modal via <dialog> / .table-scroll / .stat-strip>.
4. Exact removals on this screen: <list elements and strings to delete with file:line>.

KEEP CLAUSE (non-negotiable):
Keep data fetching hooks (unconditional call order), stores, API shapes, routes, search param names/values, anchor compatibility
and Learn progress keys (<list: e.g. ?tab= values, chapterKey, sector-analysis fields>) unchanged. Keep DOM order == visual focus
order. Make only the changes specified above while preserving all existing data behavior and scheduled automations.

ACCESSIBILITY CONTRACTS:
- Full APG semantics for every widget used (Tabs manual activation when fetching; combobox DOM focus stays on input, Escape closes
  without blur, Tab exits cleanly and never selects on Tab; MenuButton keyboard map; <dialog> showModal with React state sync, focus
  placement and return to trigger; native radios/labels/checkboxes instead of button toggles for choices).
- Tables: <th scope="col"> Archivo heads, aria-sort on sorted <th>, real <a>/<Link> in cell (never <tr role="link">), keyboard scroll
  region wrapper when overflowing, solid-background sticky cells.
- Forms/errors: :user-invalid bridged to aria-invalid after interaction, error ids added to aria-describedby only while visible,
  error text says how to fix, one polite page announcer (never live prices or per-keystroke spam), focus first invalid on submit.
- Focus ring: 2px solid var(--accent) outline + 2px offset, never obscured by sticky bars (scroll-padding/scroll-margin set).

VERIFY (all must pass before commit):
- `npm run typecheck` and `npm run build` pass; `npm run ui:smells` has no new hits on touched lines.
- `designmd lint DESIGN.md` (if present) reports 0 errors, 0 warnings.
- Rendered screenshots from a FRESH isolated browser context (never user profile/cookies) at 1440x900, 1366x768, 1280px and 390x844
  and reduced-motion emulated: no overlaps, no horizontal page overflow outside .table-scroll, no sticky-bar collision, no slop tells.
- Keyboard walkthrough script passes (skip link, tabs, combobox, dialog focus trap/return, menus Escape, disclosures) and axe-core
  accessibility scan on default + open-overlay states shows 0 violations.
- Stage and commit ONLY this screen's UI files in a UI-only commit (`git add <explicit files>`).
```

---

## Appendix: Verification record for this report

- **Repo inspection (read-only):** all repo sources in §2 were read in the isolated worktree on `research/human-ui-toolkit`. `node scripts/ci/ui-smells.mjs` was executed (319 advisory hits). No file under `frontend/` or `scripts/` was modified.
- **External fetches:** all URLs in §1.3 returned HTTP 200 to plain unauthenticated requests and were read. Exact GitHub paths were confirmed via public GitHub REST trees/contents endpoints. Failed, redirected and JS-only URLs are recorded in §1.2 with exact strings and outcomes. The X post URL and the JS-shell Stitch prompting page contents were **not** used as cited evidence.
- **DESIGN.md schema verification:** `@google/design.md@0.5.0` installed into an isolated temp directory outside the repo (`npm install --prefix ... --registry=https://registry.npmjs.org`). `designmd lint` returned `errors: 0, warnings: 0` both on source file and after extracting the block from this final report; `designmd export --format dtcg` exited `0`; the documented `npx -y -p "@google/design.md@0.5.0" designmd lint DESIGN.md` command was executed on Windows and exited `0`. Contrast ratios in §2.2 and §6.5 were computed with a Node sRGB relative-luminance script (W3C formula).
