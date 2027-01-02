---
version: alpha
name: TradeAlgo Market Workspace
description: Modern finance workspace for Indian markets with a soft sidebar shell, floating cards, rounded controls and one cobalt action colour.
colors:
  primary: "#2563EB"
  accent-hover: "#1D4ED8"
  ink: "#0F172A"
  muted: "#5B667A"
  dim: "#647085"
  surface: "#FFFFFF"
  surface-subtle: "#F8FAFC"
  background: "#F4F6FB"
  border: "#E7ECF3"
  border-strong: "#8593A8"
  on-primary: "#FFFFFF"
  up: "#0B7A4B"
  down: "#C92A3A"
  warning: "#B45309"
typography:
  page-title:
    fontFamily: Archivo
    fontSize: 34px
    fontWeight: 800
    lineHeight: 1.12
    letterSpacing: -0.03em
  section-title:
    fontFamily: Archivo
    fontSize: 19px
    fontWeight: 700
    lineHeight: 1.3
    letterSpacing: -0.02em
  body:
    fontFamily: Archivo
    fontSize: 14.5px
    fontWeight: 400
    lineHeight: 1.5
  label:
    fontFamily: Archivo
    fontSize: 12.5px
    fontWeight: 600
    lineHeight: 1.4
  figure:
    fontFamily: IBM Plex Mono
    fontSize: 14px
    fontWeight: 600
    lineHeight: 1.4
rounded:
  sm: 12px
  md: 20px
spacing:
  xs: 4px
  sm: 8px
  md: 12px
  lg: 16px
  xl: 24px
  2xl: 32px
  3xl: 48px
motion:
  fast:
    duration: 140ms
    timingFunction: "cubic-bezier(0.22, 1, 0.36, 1)"
  standard:
    duration: 180ms
    timingFunction: "cubic-bezier(0.22, 1, 0.36, 1)"
components:
  page:
    backgroundColor: "{colors.background}"
    textColor: "{colors.ink}"
  panel:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    rounded: "{rounded.md}"
    padding: 20px
  inset:
    backgroundColor: "{colors.surface-subtle}"
    textColor: "{colors.ink}"
    rounded: "{rounded.sm}"
    padding: 12px
  divider:
    backgroundColor: "{colors.border}"
    height: 1px
  table-head-rule:
    backgroundColor: "{colors.border-strong}"
    height: 1px
  button-primary:
    backgroundColor: "{colors.primary}"
    textColor: "{colors.on-primary}"
    rounded: "{rounded.sm}"
    padding: 9px 14px
  button-primary-hover:
    backgroundColor: "{colors.accent-hover}"
    textColor: "{colors.on-primary}"
    rounded: "{rounded.sm}"
    padding: 9px 14px
  button-secondary:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    rounded: "{rounded.sm}"
    padding: 9px 14px
  body-copy:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.muted}"
    typography: "{typography.body}"
  label:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.muted}"
    typography: "{typography.label}"
  caption:
    backgroundColor: "{colors.surface-subtle}"
    textColor: "{colors.dim}"
    typography: "{typography.label}"
  quote-up:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.up}"
    typography: "{typography.figure}"
  quote-down:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.down}"
    typography: "{typography.figure}"
  notice-warning:
    backgroundColor: "{colors.surface-subtle}"
    textColor: "{colors.warning}"
    typography: "{typography.body}"
---

## Overview

TradeAlgo is a modern market workspace for Indian investors: a floating white sidebar, a light cool-gray canvas, generously rounded white cards with soft depth, pill segmented controls, colored metric tiles and one cobalt action colour. Market evidence stays precise and scannable, but the interface feels friendly and product-grade rather than like a spreadsheet or newspaper.

Every visual element has a job: orient the reader, communicate state, or enable an action. A component that exists only to look technical or impressive does not belong on the screen.

## Colors

Cool architectural neutrals keep white and near-white surfaces crisp without warm cream or dark-neon styling. Text tokens meet WCAG AA 4.5:1 contrast on both `background` and `surface`.

- **Primary (`#2563EB`):** Cobalt for primary buttons, active nav, focus rings, charts and selected control states. It carries the single main action in each view.
- **Ink (`#0F172A`), muted (`#5B667A`), dim (`#647085`):** Three text tones, all passing AA on white and on the `#F4F6FB` canvas. `dim` is for metadata that still must be read, never faint decoration.
- **Surface (`#FFFFFF`), surface-subtle (`#F8FAFC`), background (`#F4F6FB`):** White cards float on a cool off-white canvas; `surface-subtle` marks table headers, inset tiles and hover states.
- **Border (`#E7ECF3`), border-strong (`#8593A8`):** Soft hairlines separate cards and rows; stronger rules mark interactive field boundaries and table head ends so controls pass WCAG 1.4.11 non-text contrast. (`borderColor` is expressed in CSS as `var(--line)` and `var(--line2)`; the alpha DESIGN.md component schema has no border property.)
- **Up (`#0B7A4B`), down (`#C92A3A`):** Market direction, returns, advances/declines and P&L only, usually as a soft tinted pill. Tuned to pass AA on white and tinted rows.
- **Warning (`#B45309`):** Caution text and stale-data notices, never decorative badges.
- **Derived runtime tints:** `ui.css` derives `--bg2` (`#F8FAFC`), `--panel3` (`#EEF2F8`), `--accent-soft` (`#EEF5FF`), `--up-soft` (`#E9F9F0`), `--down-soft` (`#FEF1F1`) and `--amber-soft` (`#FFF6E7`) for selected rows, metric tiles, callouts and progress tracks.

## Typography

Archivo carries UI, prose and headings. One variable `@font-face` (weight range `100 900`) serves all normal weights from a single self-hosted file, giving true weight-400 prose and crisp 600/700 headings without duplicate downloads. IBM Plex Mono is restricted to figures, prices, percentages, tickers, timestamps and code-like symbols; pair it with `font-variant-numeric: tabular-nums` so columns of figures align.

- **Page title (`32px`, weight 700, tracking -0.03em):** Literal screen name such as `Sectors` or `Stock screener`. Stock detail titles may run 26–28px so company names stay on one line.
- **Section title (`17px`, weight 700):** Direct `h2` or `h3` with no label above it. Differentiate labels from headings with weight and colour, not extra font sizes.
- **Body (`14px`, weight 400–500, line-height 1.5):** Paragraphs, controls, table cells and descriptions. Prose measures no wider than 65ch.
- **Label (`12px`, weight 500–600):** Sentence-case field labels, table column heads and metadata. Use weight and `muted`/`dim` colour rather than uppercase, letter-spacing or a third text colour size.
- **Figure (`14px` IBM Plex Mono, larger hero figures 24–32px):** Numbers earn prominence through size and tabular alignment. Avoid monospace sentences or full-width numeric strings.

Three body steps (`body`, `label`, `figure`) plus heading roles keep dense tables legible without inventing 10px micro-copy. Above-the-fold prose and controls stay at 13px or above.

## Layout

Use a 4px base spacing unit and an 8px rhythm: 4px inside tight pairs, 8px between related controls, 12–16px between fields and list rows, 24px inside panels, 32–48px between major sections.

- **Page measure:** Research tables and chart workspaces use the full available width up to 1560px with 24–32px outer gutters (16px on phones). Long prose stays within 65–72ch.
- **Asymmetric priority:** Give the primary workspace roughly two-thirds to three-quarters of a wide row and secondary evidence one compact rail, or stack ruled bands on one axis. Never fill the viewport with four identical `1fr` cards.
- **Masthead:** Single compact row on desktop (wordmark, section links, search, account). On phones, a two-row flex flow keeps brand and nav on the first line and a wide search plus account on the second without reordering tab focus.
- **Tables over card grids:** Rankings, movers, sectors and bots read fastest as aligned rows with hairline rules. Use links inside rows instead of wrapping each row in a bordered card.
- **Disclosure:** Filters that change results stay visible in one compact toolbar. Advanced parameters, methodology notes and secondary breakdowns sit in `<details>` disclosures or dialogs.

## Elevation & Depth

Pages and panels are flat. Hierarchy comes from background steps, 1px borders and typography. Shadows are reserved for elements floating above the page: dialogs, menus and search suggestion lists (`0 12px 32px rgba(20, 24, 31, 0.14)`). Modal backdrops dim with a plain translucent ink layer (`rgba(20, 24, 31, 0.28)`) and never blur the page behind them. No gradients, glass filters, glows or colored edge tabs.

## Shapes

Controls and tags with genuine interactive meaning use 4px corners (`sm`). Content panels and dialogs use 6px corners (`md`). Status text is plain inline text unless it reports a non-default state; avoid rounded capsule pills and `999px` corners on content chips, search fields or filter buttons. Circular shapes are limited to small chart markers, radio indicators and loading spinners that represent real progress.

## Motion & Micro-interaction

Motion communicates a state change caused by the person or a genuine data event. Interactive transitions last 140–180ms with `cubic-bezier(0.22, 1, 0.36, 1)` and name explicit properties (`color`, `background-color`, `border-color`, `opacity`, `transform`) rather than `transition: all`.

- **Price ticks:** Brief directional colour change on a price that actually updated; tabular digits prevent layout shift.
- **Scrolling:** Native and immediate. Quote strips and tab rails scroll horizontally by user input only; never run marquees, auto-scroll, scroll-linked reveals or idle bobbing.
- **Feedback:** Hover, focus-visible and active states respond immediately. Skeleton placeholders stay still rather than shimmering.
- **Reduced motion:** `prefers-reduced-motion: reduce` disables non-essential transitions and price flashes.

## Voice & Content Strategy

Write like a careful analyst, not a copywriter. Lead with nouns and verbs that name the user's task: `Rank companies by score`, `Filter by sector`, `Compare with peers`. A heading plus one short factual sentence is enough context; delete sentences that restate a heading or explain a button.

- Use the domain terms in `CONTEXT.md`: Market insights, Stock insights, Overview, Peer, Strength, Watch-out, Model check, Paper Trades, Backtesting.
- Keep prices, exchange names and timestamps specific (`NSE`, `Today, 15:39 IST`, `Saved snapshot, 12m ago`).
- Surface technical or architecture details nowhere in user copy. Connection notices say what the user can rely on (`Showing the last published market snapshot, not live prices`), never REST, WebSocket, client-side or proxy terminology.
- Reserve badges for non-default states (`Offline`, `Delayed`, `Reconnecting`). Normal states need no badge, dot or `Live` pill.
- Use plain punctuation: sentence case, standard hyphens or full stops, no decorative arrows (`→`, `↗`) or emojis in headings and controls. Sort direction may use a single arrow inside the sorted column header.

## Components

- **Buttons:** Secondary buttons are white with `1px var(--line2)` borders, 4px corners and 36px desktop height (40px+ on touch). One solid cobalt primary button per action group; mode and filter choices use tabs or segmented controls rather than rows of bordered buttons.
- **Tabs:** Text tabs on a bottom hairline with a 2px cobalt active rule and `aria-selected`. Use connected segmented controls only for compact in-chart ranges or binary basis switches.
- **Search:** A 4px-corner input with a leading search icon and sufficient right padding for the shortcut hint (`Ctrl K`) so placeholder text never collides with it. Suggestions float in a white 6px-corner list with a shadow and full ARIA combobox wiring (`role="combobox"`, `aria-expanded`, `aria-activedescendant`, `role="option"`).
- **Tables:** Sentence-case column heads in 12px Archivo on `surface-subtle` (or white with a stronger bottom rule), 14px figures in tabular mono right-aligned, 40–48px row rhythm, hairline row dividers and a quiet `surface-subtle` hover. Row actions are plain text links.
- **Panels:** One flat surface per content region. Separate internal blocks with spacing and 1px top rules; never place bordered cards inside bordered panels.
- **Menus and dialogs:** Use native Popover for masthead overflow menus (top layer avoids scroll-container clipping) with Arrow/Home/End keys and Escape returning focus. Dialogs trap Tab, close on Escape, never render eyebrows above their title and return focus to the opener on close.
- **Status and disclosure:** Connection notices appear only for polling, snapshot or offline states and speak in plain market language. Use `<details>` for methodology, secondary holders and long context.

## Do's and Don'ts

Do open research pages directly into the market data, search workspace or company quote. Do lead with large tabular figures, aligned columns and direct headings. Do keep one primary cobalt action per section and put secondary actions in text links or neutral buttons. Do test every screen at 1440×900 and 390×844 with keyboard-only navigation.

Do not add glass blur, aurora washes, gradient fills or parallax stages to research screens. Do not put `//`, serial numbers, uppercase kickers or agent counts above headings. Do not display `Live`, `Verified`, `No real money` or `Synced` pills for perpetual facts. Do not nest cards inside cards, build four-column KPI card rows where a ruled table fits, or use colored pills as decorative tags. Do not use warm cream, editorial serif and terracotta as an anti-AI costume; precision and typography are the identity. Do not install decorative photos or scroll-driven animations in data workspaces.
