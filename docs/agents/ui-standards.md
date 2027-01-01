# UI standards

The frontend is a research terminal, not a marketing site. These rules are
enforced by review and by `npm run ui:smells`. The runtime source of truth is
`frontend/src/ui.css`; it loads after every legacy sheet and wins the cascade
(with `body` scoping where a code-split page sheet would otherwise override it).

## Direction

Cool neutral paper, hairline rules, one cobalt accent, dense type, tabular
figures. Hierarchy comes from size, weight and spacing — not from cards, glows,
gradients or labels above headings.

Read `DESIGN.md` at the repo root before designing or restyling a screen. Its
YAML tokens and rationale are normative; this file holds component and review
rules. Validate with `npm run design:lint` and `scripts/ci/design-system.test.ts`.

## Tokens

Defined at runtime in `frontend/src/ui.css` (mirrored in `DESIGN.md`), with
legacy defaults starting in `frontend/src/index.css`.

| Token | Use |
| --- | --- |
| `--bg`, `--bg2` | page and inset background |
| `--panel` | content surface |
| `--line`, `--line2` | hairline and stronger rule |
| `--text`, `--muted`, `--dim` | primary, secondary, tertiary text |
| `--accent` | the only interactive/brand colour |
| `--up`, `--down` | market direction only |
| `--amber` | caution/warning text, never decoration |
| `--radius-sm` (4px), `--radius` (6px) | controls, surfaces |

Rules:

- No new hex values in component CSS. Use a token.
- No gradients. No `backdrop-filter`. No decorative `box-shadow`.
- No `text-transform: uppercase` on labels. Acronyms may be uppercase in data.
- `font-family: var(--font-mono)` only for figures, tickers and timestamps.

## Type roles

| Role | Style |
| --- | --- |
| Page title | `h1`, 26–42px depending on page, weight 700, tracking -0.03em |
| Section title | `h2`/`h3`, 15–20px, weight 650–700 |
| Label | 11–12px, weight 600, `--muted`, sentence case, Archivo |
| Body | 13–14px, 1.5–1.65 line-height, `--muted` for secondary prose |
| Figure | mono, tabular, weight 600–700, the largest thing in a data block |
| Caption/meta | 10.5–11.5px, `--dim`, no tracking |

No eyebrow labels. A heading plus one sentence is enough context.

## Components

- **Panel**: flat `--panel`, 1px `--line`, 6px radius, 20–24px padding. Never
  nest a panel in a panel. Use a rule for internal separation.
- **Buttons**: 4px radius, 1px `--line2`, panel background. Primary is solid
  cobalt with white text. No gradients, no glow. Labels are verbs.
- **Badges**: only non-default state. No pulse, no "verified", no badge for
  something that is always true.
- **Tables**: sentence-case column heads, 11.5px, `--dim`; tabular figures;
  hairline row rules; hover tint at most.
- **Navigation**: text links on a hairline. Active state is a 2px bottom rule,
  not a pill.
- **Search**: the only element allowed a shadow, because results float over the
  page.
- **Empty state**: one sentence and the action to take. No illustrated icon.

## Copy

- Name the task, not the feeling: "Rank companies by score", not "Unlock insight".
- Delete sentences that restate a heading or explain a button.
- Do not expose implementation detail (agent counts, build tools, "client-side",
  "no mocks") in user-facing strings.
- Use the domain vocabulary in `CONTEXT.md`: Market Insights, Stock Insights,
  Overview, Analysis detail, Peer, Strength, Watch-out, Model check, Paper Trades,
  Agent league, Backtesting.
- Keep disclaimers factual and short.

## Checklist before shipping a screen

- [ ] Every animation communicates state or a transition the person caused.
- [ ] No monospace uppercase label above a heading.
- [ ] No badge, pill or dot for a perpetual normal state.
- [ ] No paid-tier / build / backend detail in the copy.
- [ ] No emoji, `→` / `↗` decoration, or `☆` in a control or heading.
- [ ] The page uses rules and spacing, not a grid of identical bordered cards.
- [ ] The largest visual element is the thing the page exists for (a search, a
      price, a table) — not a slogan or a container.
- [ ] Figures are mono and tabular; labels are Archivo and sentence case.
- [ ] Focus ring visible; keyboard path works.
- [ ] Read at 1280px and at 390px.

## Files

- `frontend/src/ui.css` — final layer: tokens, primitives, global corrections.
  New UI rules belong here.
- `frontend/src/index.css`, `design.css` — legacy. Delete dead blocks; do not add.
- `frontend/src/pages/home.css` — landing page.
- Page/component CSS files — only delete or shrink.
- `.agents/skills/deslop-ui/SKILL.md` — the audit workflow.
- `scripts/ci/ui-smells.mjs` — advisory scan (`npm run ui:smells`).
