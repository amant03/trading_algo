---
name: deslop-ui
description: Audit and remove LLM UI smells from the TradeAlgo frontend. Use when building, restyling or reviewing any screen, component or CSS in `frontend/`, when the user says the UI feels generic or "AI-made", or before shipping a new page.
---

# Deslop the UI

TradeAlgo is a research terminal for Indian equities. Its look should read like a
printed morning note: dense, calm, typographic, one accent. It should not read
like a SaaS landing page.

The full source guide is the LLM UI Smells gist (birep/LLM_UI_SMELLS). This skill
is the repo-specific application of it.

## Before changing a screen

1. Read `DESIGN.md` at the repo root, `docs/agents/ui-standards.md` and
   `frontend/src/ui.css`. Together they are the design system; keep `DESIGN.md`
   and `ui.css` tokens in sync. New tokens, primitives or global rules go in
   `ui.css`, not in the legacy sheets.
2. Inventory the screen: every heading, eyebrow, badge, icon, gradient, animation,
   button label and paragraph. For each one ask: **what state, decision or action
   does this communicate?** If the answer is "it looks designed", delete it.
3. Write the small list of things you will remove before you write CSS. Removal is
   the work. Restyling comes second.

## The eight smells, as they appear here

| Smell | What to look for in this repo | Fix |
| --- | --- | --- |
| Monospace eyebrows | `section-kicker`, `*-kicker`, `*-eyebrow`, `uppercase` + `letter-spacing` above an `h1`/`h2` | Delete the label. If the heading needs context, write a sentence under it. |
| Context leakage | Copy about "13 agents", "client-side", "built with…", internal counts, build details | Say what the person can do, not how the product is built. |
| Fake telemetry | Pulsing dots, `LIVE`/`SYNCED` badges on static things, quote-tick pills that never clear | Badges only for non-default state (`DISCONNECTED`, `SYNCING`, `CLOSED`). No animation unless work is in flight. |
| Purple / aurora | `#6366f1`, `#8b5cf6`, indigo gradients, radial washes, `backdrop-filter` | One cobalt accent (`--accent`). Green/red only for market direction. Flat surfaces. |
| Card inception | `panel` inside `panel`, four identical `auto-fit minmax(280px, 1fr)` cards, decorative top borders | Separate with rules, spacing and type scale. Asymmetry over a card grid. |
| Emoji / arrow icons | `→`, `↗`, `☆`, emoji in headings and buttons | No emoji. Arrows only where direction is the data (from → to, up/down, sort). Use a real icon otherwise. |
| Marketing copy | Elevate, unleash, supercharge, seamless, "one clean scoreboard", "no noise" | Literal nouns and verbs. "Rank companies by score." "Search a company for its price." |
| Second-order tasteful AI | Cream paper, editorial serif + JetBrains Mono, terracotta, `//` prefixes | Match the medium: cool neutral paper, Archivo, IBM Plex Mono for figures only. |

## House rules

- **One accent.** `--accent` (cobalt) for interactive things. `--up`/`--down` for
  direction. Do not introduce new hues.
- **Mono is for figures.** Prices, percentages, tickers, timestamps, code. Labels
  and prose use Archivo. Sentence case; no letter-spaced uppercase labels.
- **Flat by default.** Hairline `1px solid var(--line)`, `--radius-sm` or
  `--radius`, no shadow. A shadow is allowed only for something that floats above
  the page (menu, modal, search results).
- **Motion is state.** Hover, focus, a toast, an in-flight request. No marquees,
  no fade-up-on-scroll, no shimmer, no pulse.
- **Numbers earn their size.** The number is the hero, not the container. Let
  figures be large and labels small.
- **Copy is literal.** Read every string through the user's eyes. Delete slogans,
  restatements of the heading, and sentences that explain the button.
- **Both motions of a change.** `prefers-reduced-motion` must already be handled
  globally in `ui.css`; do not add exceptions.

## Workflow

1. `npm run ui:smells` — get the current inventory of obvious tells.
2. Change markup and copy first (delete eyebrows, arrows, decorative wrappers).
3. Add or adjust rules in `frontend/src/ui.css`. Only touch a legacy sheet to
   delete a block, never to add one.
4. Build: `npm run typecheck` (root) must pass.
5. Look at it: run the frontend, screenshot the screen at desktop and narrow
   widths. Compare against the checklist in `docs/agents/ui-standards.md`.
6. Commit. UI changes get their own commit so the diff can be reviewed alone.

## What good looks like here

- A masthead with a wordmark, one search field and a section nav on a hairline.
- A landing page whose largest element is the search, not a slogan.
- Section headers made of an `h2` and one muted sentence, with no label above.
- Tables with sentence-case column names and tabular figures.
- A page where deleting any single element would lose information.
