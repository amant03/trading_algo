# Automation inventory + health report (daily email + hourly monitor)

Every automation in this repo — scraping/data refresh, paper-trading bots,
tests/audits, deployments, health monitors and manual utilities — is listed in
[`AUTOMATIONS.md`](./AUTOMATIONS.md) with:

- name + workflow file
- UI location(s) it feeds
- schedule/frequency
- source/upstream part it reads
- live running/failing status + latest run / artifact age

The Markdown file is generated from `scripts/ci/automation-catalog.ts` by
`scripts/ci/automation-report.ts`; the daily workflow refreshes the live report
in its artifact and email instead of committing churn to `main`.

| | |
|---|---|
| Workflow | `.github/workflows/automation-report.yml` |
| Script | `scripts/ci/automation-report.ts` |
| Catalogue | `scripts/ci/automation-catalog.ts` (test enforces every workflow is covered) |
| Schedule | Daily **07:45 IST** (cron `15 2 * * *`) full report · **hourly at :20 UTC** failure monitor |
| Daily email | Always sent to `REPORT_TO` with Markdown + HTML + JSON attachment (same `SMTP_USER` / `SMTP_PASS` / `SMTP_FROM` / `REPORT_TO` secrets and `SMTP_HOST` / `SMTP_PORT` variables as the Daily Agent and news-health). Independently of SMTP, every daily run also posts the report as a comment on the stable GitHub issue `[automation-report] Daily automation inventory & health`, so GitHub's own notification email reaches the owner even when SMTP secrets are missing |
| Hourly monitor | Silent when healthy; on any failing workflow or stale/missing artifact it opens/updates one stable GitHub issue (`[automation-health] Failing automations`), emails immediately, then throttles reminders to 6 hours until recovered (the issue auto-closes on recovery) |
| Artifact | `reports/automation-report.md` + `reports/automation-report.json` (uploaded as `automation-report`, 30 days) |

## What counts as failing

- latest GitHub Actions run conclusion is `failure`, `timed_out`, `startup_failure` or `action_required`
  (a `cancelled` run is shown as warning until the next success; never-run manual workflows stay manual/idle)
- any listed published artifact on `automation-data` is missing, unreadable or older than its freshness limit
  (e.g. `shareholding.json` > 36h, `signals.json` > 30h, `news.json` > 6h, `concalls.json` > 8h)
- ownership consistency gate (`scripts/ci/audit-ownership.ts` + `validate-artifacts.ts`):
  a promoter/FII value or management/opinion line that disagrees with the shareholding
  pattern, or a holding with no pattern row, blocks the nightly publish.

## Local preview

```powershell
# Full report against raw automation-data (no email / no GitHub issue)
node node_modules/tsx/dist/cli.mjs scripts/ci/automation-report.ts --mode daily --no-email --no-issue

# Regenerate the checked-in inventory markdown from live status
node node_modules/tsx/dist/cli.mjs scripts/ci/automation-report.ts --mode daily --no-email --no-issue --write-doc docs/devops/AUTOMATIONS.md

# Ownership audit only
node node_modules/tsx/dist/cli.mjs scripts/ci/audit-ownership.ts --root frontend/public --out reports/ownership-audit.md
```

Unit tests: `node --import tsx --test scripts/ci/automation-report.test.ts scripts/ci/audit-ownership.test.ts`.
