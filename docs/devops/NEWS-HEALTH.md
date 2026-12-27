# News scraper health check + email alert

The per-stock news feed (`frontend/public/news.json`) and sector feed
(`frontend/public/sector-news.json`) are refreshed by
`.github/workflows/automation.yml`. `.github/workflows/news-health.yml` checks
that the published artifacts are actually healthy and emails the owner when
they are not.

| | |
|---|---|
| Workflow | `.github/workflows/news-health.yml` |
| Script | `scripts/ci/news-health.ts` |
| Schedule | 10:30 IST (after the nightly full run) and 18:00 IST (after market-hours runs) |
| Report | `reports/news-health.md` + `reports/news-health.json` (workflow artifact) |
| Email | Only on **FAIL**; uses the existing `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM` (optional), `REPORT_TO` secrets and optional `SMTP_HOST` / `SMTP_PORT` variables (defaults `smtp.gmail.com:587`) |

## What it checks

- `news.json` freshness (FAIL > 30h, WARN > 18h) and a completed full-universe
  run (`meta.lastFullRunAt`, FAIL > 26h) — the nightly job must cover the whole
  listed-equity universe (~5,200 symbols), not only the analyst slice.
- Scraper universe size (`meta.totalSymbols >= 3000`), live articles fetched,
  query failure rate (FAIL > 10%), and symbols whose queries all failed.
- Required symbols with fresh (7-day) company news: `MAHABANK`, `RELIANCE`,
  `HDFCBANK`, `TCS`, `SBIN` (override with `NEWS_REQUIRED_SYMBOLS`).
- `sector-news.json` freshness and coverage: Finance basket present with at
  least 5 fresh headlines and at least 1 regulator/policy wire item.
- The latest completed scheduled `automation.yml` run succeeded.

## Local run

```powershell
# Against local published artifacts, no email / no GitHub API
node node_modules/tsx/dist/cli.mjs scripts/ci/news-health.ts --root frontend/public --no-email --no-workflow

# Against raw automation-data (read-only)
node node_modules/tsx/dist/cli.mjs scripts/ci/news-health.ts --no-email
```

Unit tests: `node --import tsx scripts/ci/news-health.test.ts`.
