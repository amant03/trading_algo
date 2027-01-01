# Research desk design language and token source of truth

TradeAlgo is an equity research product, and its UI had accumulated LLM-dashboard tells (marquee tape, pill filters and tags, nested gauge cards, eyebrows, context-leak status copy) that `frontend/src/ui.css` failed to override because ES module import order emitted `ui.css` before `index.css` and `design.css`. We decided to use a single **Research Desk** visual identity — cool neutral surfaces, hairline rules, Archivo type, IBM Plex Mono for figures, one cobalt action colour and ruled tables instead of card grids — specified in root `DESIGN.md` (Google's DESIGN.md format, validated in CI) and mirrored in `ui.css`. All global stylesheets are imported in `main.tsx` before `App`, with `ui.css` last, and page overrides in `ui.css` are `body`-scoped to beat lazy-loaded page sheets.

## Considered Options

- **Google Atmospheric Glass / Nano Banana Parallax / Remotion visual storytelling (from the referenced X toolkit):** rejected for research workspaces because blur, depth motion and generated video compete with prices and controls and are named LLM UI smells. Modern Web Guidance (native Popover, `:has()`, `prefers-reduced-motion`) and accessibility debugging practices from the same toolkit are adopted.
- **Second-order cream serif + terracotta aesthetic:** rejected by the gist and repo standards; does not fit a financial instrument.
- **Dark neon trading terminal:** rejected; current brand and light research-note direction are retained and sharpened.

## Consequences

- `DESIGN.md` and `ui.css` tokens must change together (`scripts/ci/design-system.test.ts` enforces equality), and `npm run design:lint` runs in CI.
- App components must not import global CSS directly; adding a CSS import to `App.tsx` fails `scripts/ci/style-order.test.ts`. Lazy page CSS can still arrive after `ui.css`, so final overrides in `ui.css` use `body` scoping and live inside per-ticket marked blocks to avoid parallel merge conflicts.
- Archivo's five "static" normal font files turned out to be byte-identical variable-font binaries; one `@font-face` range (`100 900`) now serves all weights from a single file (true 400 body prose, no five-copy font downloads, no rupee exclusion from `unicode-range`). `--dim` is darkened so metadata passes WCAG AA contrast and `--line2` (`#87919D`) passes 3:1 non-text boundary contrast on white.
