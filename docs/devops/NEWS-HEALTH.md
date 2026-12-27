# News scraping automation + health alerts

Two dedicated GitHub Actions workflows keep news fresh for every listed stock
and flag failures automatically.

## Automation 1 — scrape (`news-scrape.yml`)

`.github/workflows/news-scrape.yml` runs **hourly at :10 UTC** (rotating
1,200 symbols per run, covering the full ~5,200-symbol universe every few
hours) and a **full-universe pass at 03:15 IST** (`45 21 * * *`).

`scripts/ci/news.ts` collects from all sources:

- **Google News RSS** per stock batch: normal company news, legal/regulatory
  risk news, and `site:x.com` latest X/Twitter posts (public Google News index,
  no login/cookies).
- **X/Twitter channel timelines** via `scripts/ci/x-news.ts` (official X API
  when `X_BEARER_TOKEN` exists, public syndication, then rotating Nitter RSS
  mirrors). Symbol-matched posts merge into `news.json` buckets with `via: "x"`.
- **Direct publisher quick feeds**: Economic Times Markets/Stocks, Moneycontrol
  latest/markets, Business Standard Markets, Livemint Markets, NDTV Profit,
  CNBC-TV18 Markets — each headline is strictly matched to its companies.
- **Sector wires** in `scripts/ci/sector-news.ts` (including Finance policy /
  regulator feeds).

Small caps are batched into OR queries (top 250 by market cap keep individual
queries) so the full universe finishes in a few minutes without Google rate
limits. The workflow validates artifacts and publishes `news.json`,
`x-news.json` and `sector-news.json` to `automation-data` on top of the branch
(never force-pushing), using the shared `backend-automation` concurrency lock.

`automation.yml` no longer scrapes news itself; it carries the latest published
files through its nightly snapshot.

## Automation 2 — health check (`news-health.yml`)

`.github/workflows/news-health.yml` runs **hourly at :45 UTC** after the scrape
run and checks:

- `news.json` freshness (FAIL > 6h, WARN > 3h) and completed full-universe runs
  (`meta.lastFullRunAt`, FAIL > 26h).
- Scraper universe size, query failure rate, failed symbols.
- **X/Twitter coverage**: posts with `via: "x"`, count of covered symbols
  (FAIL < 100, WARN < 300) and non-empty X public search results.
- **Direct publisher feeds**: at least one feed OK, articles fetched, failures.
- **Distinct sources** (FAIL < 20) and required symbols with fresh news
  (`MAHABANK`, `RELIANCE`, `HDFCBANK`, `TCS`, `SBIN`).
- `sector-news.json` freshness, Finance basket with regulator/policy wires.
- Latest scheduled `news-scrape.yml` run succeeded and is recent.

On **FAIL** the script:
1. opens or updates a stable GitHub issue `[news-scraper] Health check FAILED`
   (GitHub notifications reach the owner's email; reminders every 6h while it
   persists), and
2. emails `REPORT_TO` via SMTP when `SMTP_USER`, `SMTP_PASS` and `REPORT_TO`
   secrets are configured.

Healthy runs stay silent and automatically close the issue when recovered.
Reports: `reports/news-health.md` / `news-health.json` (workflow artifact).

## Local run

```powershell
# Automation 1 locally (small batch)
$env:NEWS_MAX_SYMBOLS='100'; $env:X_NEWS='0'
node node_modules/tsx/dist/cli.mjs scripts/ci/news.ts
node node_modules/tsx/dist/cli.mjs scripts/ci/sector-news.ts

# Automation 2 locally against published artifacts
node node_modules/tsx/dist/cli.mjs scripts/ci/news-health.ts --root frontend/public --no-email --no-workflow
```

Unit tests: `news-core.test.ts`, `news-health.test.ts`, `x-news.test.ts`,
`newsRelevance.test.ts`.
