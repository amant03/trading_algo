# Weekly commodity & cost map + health alert

The stock Overview commodity-linkage charts and the gross-margin cost-breakup
card read `frontend/public/commodity-map.json`, a compact all-stock derived
artifact. It is rebuilt weekly and monitored separately; the monitor emails
the owner when the refresh fails or the published data is broken/stale.

| | |
|---|---|
| Source script | `scripts/ci/commodity-map.ts` |
| Refresh workflow | `.github/workflows/commodity-map.yml` |
| Refresh schedule | Sunday 06:00 UTC (11:30 IST), after the Sunday dependency deep run |
| Monitor script | `scripts/ci/commodity-map-health.ts` |
| Monitor workflow | `.github/workflows/commodity-map-health.yml` |
| Monitor schedule | Sunday 08:00 UTC (13:30 IST) + daily 05:00 UTC (10:30 IST) |
| Artifact | `frontend/public/commodity-map.json` on `automation-data` |

## What the weekly refresh reads

No extra scraping: the dependency engine already reads company filings,
annual reports, concalls and credit-rating notes into `dependencies.json`.
The weekly job combines that with the published data map:

- `dependencies.json` — cost split, raw-material inputs, factor labels
- `sectors.json` + `sector-analysis.json` — sector/industry classification
- `universe.json` + `analysis.json` — names and market cap

Rules: explicit stock overrides, curated sector rules, sector/industry text
rules, then filing raw-material evidence only for non-financial names with
material raw-material cost. Every row carries its basis/confidence/evidence.

## What the monitor checks

- `commodity-map.json` exists, parses, passes the shared artifact validator
- freshness: WARN above 7 days, FAIL above 8 days (or future timestamp)
- coverage: symbols ≥ 4,500, linked ≥ 1,200, cost-split rows ≥ 2,000,
  benchmarks ≥ 8
- representative links: RELIANCE/IOC/MRF/ASIANPAINT→Brent,
  TITAN→Gold, HINDALCO→Aluminium, TATASTEEL→Iron ore,
  MGL/COROMANDEL→Natural gas
- false-positive guard: BAJFINANCE/HDFCBANK/TCS stay unlinked
- required cost-split stocks present
- latest completed scheduled `commodity-map.yml` run succeeded and is recent

On **FAIL** it emails `REPORT_TO` using the existing SMTP secrets
(`SMTP_USER`, `SMTP_PASS`, optional `SMTP_FROM`; vars `SMTP_HOST` default
`smtp.gmail.com`, `SMTP_PORT` default `587`) and attaches the Markdown/JSON
report. Healthy runs are silent.

## Local run

```powershell
node node_modules/tsx/dist/cli.mjs scripts/ci/commodity-map.ts
node node_modules/tsx/dist/cli.mjs scripts/ci/validate-artifacts.ts --root frontend/public --allow-missing
node node_modules/tsx/dist/cli.mjs scripts/ci/commodity-map-health.ts --root frontend/public --no-email --no-workflow
```
