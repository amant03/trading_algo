# Daily IPO sync

New listings used to miss the site because `frontend/public/universe.json` was
last generated on 2026-09-08 and no workflow refreshed it. The daily **IPO
sync** workflow closes that loop.

| | |
|---|---|
| Workflow | `.github/workflows/ipo-sync.yml` |
| Schedule | Daily **02:15 IST** (`45 20 * * *` UTC), before the 03:00 IST deep automation |
| Script | `scripts/ci/ipo-sync.ts` (+ `scripts/ci/universe.ts`) |
| Outputs | `frontend/public/universe.json` and `analysis.json` on `automation-data` |
| Concurrency | Shares the `backend-automation` group so it never races automation/import pushes |

## What it does

1. Fetches the official NSE `EQUITY_L.csv` listing book (with listing dates)
   and the BSE active equity list. If BSE blocks the runner, its previous rows
   are preserved instead of wiping BSE-only scrips.
2. Rebuilds `universe.json` (SEBI cap bands, counts, liquid list, plus
   `listedAt` for NSE rows) and writes it.
3. Selects IPOs not yet in `analysis.json`:
   - any stock with an NSE listing date inside `IPO_RECENT_DAYS` (default 180),
   - any newly appeared NSE symbol versus the previous universe.
   BSE-only symbols without a listing date are left to the nightly coverage
   batch so BSE mutual-fund schemes are not imported into stock coverage.
4. Imports up to `IPO_SYNC_MAX` (default 120) symbols through the same
   Yahoo + Screener pipeline as the fundamentals batch (`buildEntry`), with
   impossible fresh-listing ratios quarantined so `validate-fundamentals` stays
   green.
5. Validates the artifacts and publishes them onto `automation-data` after
   checking out that branch, so every other published artifact is preserved.

The frontend now loads `universe.json` from `automation-data` first
(`frontend/src/ws.ts`), like it already does for `analysis.json`/`news.json`,
so newly listed stocks appear in search and on their stock pages without a
redeploy. The nightly automation pre-stages the refreshed universe before
fundamentals, sectors, news and signals.

## Run it manually

```powershell
# Back up the public files first if running locally against the repo checkout
node node_modules/tsx/dist/cli.mjs scripts/ci/ipo-sync.ts
```

Env overrides: `IPO_RECENT_DAYS`, `IPO_SYNC_MAX`, `IPO_SYNC_GAP_MS`.
