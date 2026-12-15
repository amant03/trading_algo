# Daily Agent — full-site test + emailed report

A separate automation that tests the deployed TradeAlgo site end to end
every day, then emails you an HTML report with every failure, warning and
screenshot.

| | |
|---|---|
| Schedule | Daily **07:30 IST** (cron `0 2 * * *` UTC) — `.github/workflows/daily-agent.yml`, after the 03:00 IST data automation + ~04:00 IST deploy |
| Target | Production: `https://frontend-amantiwari201608gmailcoms-projects.vercel.app` (override with `SITE_URL` / repo variable / manual-run input) |
| Runner | `scripts/daily-agent/run.mjs` (`npm run daily:test`) |
| Browser suite | Playwright in `e2e/` (desktop Chromium + mobile Pixel) |
| Report | `reports/daily/<IST-date>/report.html`, `summary.md`, `report.json`, `screenshots/`, `logs/` — also uploaded as the `daily-agent-report` workflow artifact (30 days) |
| Email | SMTP (Gmail) via repo secrets; see setup below |

## What it checks

**Repo / code-quality** (from the checked-out code):

- `npm run ui:smells` — UI standards scan (advisory; reported as warnings)
- `npm run lint` — ESLint (errors fail, warnings reported)
- `npm run typecheck:all` — backend + scripts + frontend types
- `npm test` — the Node unit-test suites
- `scripts/ci/validate-artifacts.ts` — validates the local `frontend/public/` artifacts

**Browser & UI** (Playwright against the live site, in a real Chromium):

- Every route in `frontend/src/App.tsx`: home, insights, screener, sectors,
  sector detail, ratio-test, learn (home/glossary/module/chapter), stock,
  asset, paper (all five tabs), technical-charts, data-health, compare,
  vibe, US, watchlist, test, login, signup, about
- Per page: title present, React root mounted, body not empty, no uncaught
  page errors, no console errors, no HTTP 5xx; broken images and horizontal
  overflow reported as warnings; screenshot per page attached to the report
- Nav crawl: every internal link on the home page resolves (no 404/blank)
- Stock pages: RELIANCE/TCS/HDFCBANK/INFY overviews, all tabs
  (insights/explore/fundamentals/technical/news/supply chain/earnings
  calls/AI analyst), `/stock/NIFTY`, lowercase symbol normalisation,
  unknown symbol fails gracefully
- Flows: search → stock page, watchlist add/remove round-trip, Learn
  module → chapter, sectors → sector detail, screener tabs, paper tabs,
  login form (bad credentials stay put), signup renders,
  `/trading` + `/algorithms` render or redirect to login (never blank),
  unknown route shows the 404 page
- Mobile (Pixel 5) subset: home, insights, screener, sectors, stock, paper, learn

**Data & logic** (`e2e/api-data.spec.ts`, against the deployed site):

- Every published JSON artifact (`snapshot`, `analysis`, `news`, `signals`,
  `universe`, `coverage`, `dependencies`, `sectors`, `sector-analysis`,
  `sector-news`, `tech-screen`, `chart-events`, `chart-patterns`, `tv-rank`,
  `fills`, `fii-dii`, `sector-flows`, `named-deals`, `global-context`,
  `concalls`, `shareholding`, `institutional-activity`, `finology-ratios`,
  `perplexity-finance`, `company-profiles`, `paper/*`, plus `data-health`,
  `paper/agents`, `paper/agent-brain`) is validated with the same
  `validate-artifacts.ts` rules that gate the nightly publish, **plus a
  freshness check**: daily artifacts warn at 4 days old and fail at 8;
  slow artifacts (`universe`, `sectors`, `coverage`, `fills`,
  `finology-ratios`, `company-profiles`, `perplexity-finance`,
  `paper/learning`) warn at 45d / fail at 120d
- Cross-artifact logic: snapshot vs analysis prices have no gross
  divergence (>5% fails; 1–5% intraday drift between pipeline steps is
  annotated), analysis coverage ⊆ universe (<1% missing), snapshot
  gainers/losers are sorted and `price − prevClose == change`
- Every relay exercised with a real symbol: `/api/live`, `/api/chart`
  (OHLC sanity), `/api/search`, `/api/news`, `/api/funda`, `/api/attractive`,
  `/api/techscreen`, `/api/tv`, `/api/us`, `/api/macro?deps=`,
  `/api/vibe` (AAPL); plus failure-shape checks (unknown chart symbol →
  clean 4xx not 5xx; gibberish search → 200 empty). Relays retry once on
  5xx to absorb serverless cold starts — a persistent 5xx is a finding

**Verdict**: `PASS` / `PASS WITH WARNINGS` (exit 0) / `FAIL` (exit 1,
workflow run turns red). Warnings never fail the run; failures always do.

## Email setup (one time)

The code is wired; it just needs credentials. In GitHub:
**Settings → Secrets and variables → Actions → New repository secret**:

| Secret | Value |
|---|---|
| `SMTP_USER` | The Gmail address to send **from** (e.g. `you@gmail.com`) |
| `SMTP_PASS` | A **Gmail App Password** — not your account password. Requires 2-Step Verification on the Google account: [myaccount.google.com/apppasswords](https://myaccount.google.com/apppasswords) → create "TradeAlgo Daily Agent" → copy the 16-char code |
| `REPORT_TO` | Where the report goes (can be the same Gmail address; comma-separate for multiple recipients) |
| `SMTP_FROM` | Optional. Defaults to `SMTP_USER` |

Optional repo **variables** (Settings → Variables): `SMTP_HOST`
(default `smtp.gmail.com`), `SMTP_PORT` (default `587`), `SITE_URL`
(default production URL above).

Until the secrets exist, runs still succeed and the report lands in the
workflow artifact + run summary; the report itself records
"Email not configured" as a warning. A failed SMTP send (wrong App
Password, etc.) is recorded as a FAIL step with the SMTP error verbatim.

## Run it yourself

```powershell
# One-time: download the browser
npm run test:e2e:install

# Everything, against production (same as CI)
npm run daily:test

# Browser/data checks only (fast)
$env:DAILY_ONLY = 'e2e'; npm run daily:test

# Against a local preview instead of production
$env:SITE_URL = 'http://127.0.0.1:5173'; npm run daily:test

# Just the Playwright suite, interactively
npm run test:e2e
npx playwright test -c e2e/playwright.config.ts --project=desktop-chromium -g "search"
```

Output lands in `reports/daily/<IST-date>/` (git-ignored). Open
`report.html` for the full view with screenshots and failure details;
`summary.md` is the email/body version.

## Changing the schedule or target

- Time: edit the `cron` in `.github/workflows/daily-agent.yml`
  (remember UTC: IST = UTC+5:30, so 07:30 IST = `0 2 * * *`).
- Target: set repo variable `SITE_URL`, or use the manual-run `site_url`
  input (e.g. a Vercel preview URL) to test a deploy before promoting it.
- Manual run: Actions → **Daily Agent** → Run workflow. Tick `only_e2e`
  to skip lint/typecheck/unit tests for a fast browser-only run.

## Extending coverage

- New page → add it to `ROUTES` in `e2e/routes.spec.ts`.
- New stock tab/section → add a case in `e2e/stocks.spec.ts`.
- New published JSON → it is picked up automatically if it is in
  `SPECS` in `scripts/ci/validate-artifacts.ts`; shape-light artifacts go
  in `EXTRA_FILES` in `e2e/api-data.spec.ts`.
- New relay → add a case to `RELAYS` in `e2e/api-data.spec.ts`.
- Tired of a warning? Fix the underlying issue — there is no suppression
  list to hide behind. (Genuine browser noise — the `/ws` probe on static
  hosting, the live-backend bootstrap probes `/api/instruments`,
  `/api/market/overview`, `/api/signals` that 404 by design before the app
  falls back to relay/snapshot, favicon, and aborted in-flight fetches —
  is filtered in `e2e/helpers.ts`; a 5xx on those probes still fails.)

## Troubleshooting

- **No email, report says "Not configured"** → secrets missing (setup above).
- **Email step FAILs with SMTP auth errors** → `SMTP_PASS` must be an App
  Password (16 chars, spaces optional — the runner strips them), and the
  Google account needs 2-Step Verification. Plain account passwords are
  rejected by Gmail.
- **`playwright install` errors in CI** → the workflow installs Chromium
  with `--with-deps`; locally run `npm run test:e2e:install`.
- **A relay test flakes on cold start** → relays already retry once on
  5xx; check the Vercel function logs if it persists — persistent 5xx is
  a real bug, by design.
- **Freshness failures on Mondays** → daily threshold is warn >4d /
  fail >8d, so a normal weekend does not trip it; a >8d failure means the
  nightly automation really stopped publishing that artifact.
