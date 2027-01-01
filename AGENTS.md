# AGENTS.md

Instructions for coding agents working in this repo (Kite Aurora algorithmic trading terminal).

## Agent skills

### Issue tracker

Issues live as local markdown files under `.scratch/`. See `docs/agents/issue-tracker.md`.

### Triage labels

Default five-role vocabulary (`needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`, `wontfix`). See `docs/agents/triage-labels.md`.

### Domain docs

Single-context layout (one `CONTEXT.md` + `docs/adr/` at root). See `docs/agents/domain.md`.

### UI work

Before designing or changing any screen, read `DESIGN.md` (normative tokens and visual rationale) and `docs/agents/ui-standards.md` (component and review rules). Keep `DESIGN.md` and `frontend/src/ui.css` tokens in sync (`scripts/ci/design-system.test.ts` checks this). The audit workflow is `.agents/skills/deslop-ui/SKILL.md`. Add new visual rules to `frontend/src/ui.css` (the final layer); only delete from the legacy sheets. Run `npm run ui:smells` before committing UI work.

## Skill usage rules (mattpocock/skills)

All 37 skills from `mattpocock/skills` are installed project-local in `.agents/skills/`. Refer to them on every development task:

- **Before building anything**: `/grill-with-docs` (or `/grill-me` for non-code) to align on the plan and sharpen `CONTEXT.md`/ADRs. Never skip grilling on non-trivial changes.
- **Large work**: `/wayfinder` for multi-session maps, then `/to-spec` + `/to-tickets` (writes to `.scratch/`) to break it into tracer-bullet tickets.
- **Implementing**: `/implement` a spec/ticket set, driving `/tdd` (red-green-refactor) at pre-agreed seams, closing with `/code-review` (Standards + Spec axes) before committing.
- **Bugs/perf**: `/diagnosing-bugs` loop (repro → minimise → hypothesise → instrument → fix → regression test).
- **Design health**: `/codebase-design` vocabulary for deep modules; run `/improve-codebase-architecture` every few days.
- **Research**: `/research` to background-agent primary-source investigation, saved as cited Markdown in the repo.
- **Conflicts**: `/resolving-merge-conflicts` hunk-by-hunk, never `--abort`.
- **Questions for humans**: `/to-questionnaire` for async decisions; `/wait-what` the moment a message doesn't land.
- **Router**: `/ask-matt` when unsure which skill/flow fits.

Model-invoked helpers (`tdd`, `code-review`, `diagnosing-bugs`, `research`, `domain-modeling`, `codebase-design`, `prototype`, `wizard`, `grilling`, `writing-for-agents`) apply automatically when the task fits — invoke them proactively, don't wait to be asked.

## Data collection rules

- **Never scrape through the user's browser profile, cookies, or a logged-in session.** Use unauthenticated, incognito-equivalent HTTP requests: plain `fetch`, no cookies, no stored credentials, a normal user agent.
- Respect rate limits; prefer official APIs and published files. Never bypass a paywall, login, or anti-bot control.
- Record source, timestamp and confidence for every scraped field. See `docs/devops/SCRAPING-POLICY.md`.
- **Source hierarchy:** NSE/BSE official prices > **Screener.in for fundamentals, ROE, promoter/FII/DII/shareholding** > Finology for promoter pledge > Yahoo/TradingView as fallback. On any conflict, Screener.in wins.

## Repo notes

- Monorepo: `services/*` (market-data, fundamentals, news, algorithm-engine, executor, api, shared) + `frontend`. See `TECHNICAL_DOCUMENTATION.md`.
- Typecheck: `npm run typecheck`. Dev: `scripts/run-all.ps1`.
- Full technical reference: `TECHNICAL_DOCUMENTATION.md`.
