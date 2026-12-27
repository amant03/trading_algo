# Data Releases

The product is a data product. For this repo, publishing `frontend/public/*.json`
to the `automation-data` branch **is a deployment**. This document describes the
gate that prevents a malformed or impossible artifact from reaching users.

## Where the gate runs

| When | Workflow | Command |
|---|---|---|
| Before every publish | `.github/workflows/automation.yml` | `validate-artifacts.ts` (fails the job before `git push`) |
| Before weekly/2-hourly publishes | `coverage.yml`, `concalls.yml`, `dependencies.yml` | `validate-artifacts.ts --allow-missing` |
| Every morning after the nightly run | `.github/workflows/data-validate.yml` | validates the published `automation-data` checkout |
| Locally | manual | `npm run validate:artifacts` |

The pre-publish step sits after `persist-artifacts.mjs` (so concurrent imports
are merged first) and before the commit/force-push. A validation error stops the
run, so the previous good snapshot stays live.

## What it checks

The validator lives in `scripts/ci/validate-artifacts.ts`. It checks structure
and invariants, not investment semantics.

| Artifact | Invariants |
|---|---|
| `snapshot.json` | valid `generatedAt`; instrument array non-empty; positive prices; positive NIFTY price; non-negative report counters |
| `analysis.json` | stocks map non-empty; every stock has a symbol; prices positive or null; sparklines are `[ts, price]` with positive prices; no NaN |
| `news.json` | every item has title/source, an `http(s)` URL and a valid non-future `publishedAt` |
| `signals.json` | every signal has symbol/strategy, `BUY`/`SELL`, positive price, strength `0..100` |
| `universe.json` | `count` matches the stock array; each stock has symbol and name |
| `coverage.json` | totals are between 0 and universe; gap lists are arrays |
| `dependencies.json` | suppliers/customers are arrays; `checkedAt` is a date or empty |
| `sectors.json` | `count` matches the sectors map |
| `sector-news.json` | every item has a title and an `http(s)` URL |
| `tech-screen.json` | `count` matches rows; every row has a symbol and positive price |
| `chart-events.json` | `count` matches the symbol map |
| `tv-rank.json` | `count` matches rows |
| `fills.json` | stats/fundamentals/quotes maps exist |
| `fii-dii.json` | days have dates; numeric fields are finite or null |
| `concalls.json` | entries have symbols; `latest` has a summary and `http(s)` URL; calls/announcements are arrays |
| `shareholding.json` | each row has a symbol/asOf; promoter/FII/DII/public/pledge are 0..100 or null; source links present; optional FII/DII quarterly series are 0..100 or null |
| `finology-ratios.json` | each row has cards and Company Essentials; cards have key/label/unit/values; genuine Finology `NA` cards set `na: true` |
| `perplexity-finance.json` | each row has `keyIssues` (issue/positive/negative/sources) and `movements` (date/description/price/changePct/sources); sources are `http(s)` URLs |
| `institutional-activity.json` | `stocks` and `sectors` arrays; each stock has symbol/name and numeric-or-null deltas; each sector has slug/name and a stock count |
| `paper/latest.json` | positive initial capital; finite cash/equity |
| `paper/state.json` | positive initial capital; finite cash; trades array |
| `paper/daily.json` | today has date/capital/equity; days array |
| `paper/week.json` | `ts` date; `in`/`us` arrays |
| `paper/learning.json` | `updatedAt` date; strategies map; lessons array |

Every artifact is also scanned for `NaN`/`Infinity` and future timestamps.

### Perplexity finance sections

The **Perplexity finance sections** workflow (`scripts/ci/perplexity-finance.ts`)
reads the public `bulls-vs-bears-summary` and `timeline` endpoints daily and
stores `perplexity-finance.json` on `automation-data`. The stock page renders
Notable Price Movement and Key Issues from that row; `?perplexity=SYMBOL`
serves it and `?ogImage=URL` supplies news-card thumbnails.

Rows are `version: 2`: timeline narratives are kept at full length (the page
shows 600-1000 chars; v1 truncated them to 360) with up to five sources. The
collector unions each fresh timeline with the saved history by day, so entries
Perplexity later drops from its live timeline stay on the stock page. A row
with an empty `movements` list is never considered fresh - it is retried on
the next run (and keeps its previous fetch stamp) instead of showing a blank
section for the whole stale window. The stock page renders Perplexity
timelines from this saved history. A blank timeline response is retried twice
per symbol before it is accepted.

### Finology ratio audit

`scripts/ci/audit-ratios.ts` checks every symbol in `analysis.json` against
`finology-ratios.json`: the row must exist, contain the expected ratio cards and
Company Essentials, and no card may be silently empty. A seeded random sample
of 10 symbols is re-scraped from Finology (the same reader path the API uses)
and compared with the stored values for card labels and numeric values. It
writes `reports/ratios-audit.md` and `reports/ratios-audit.json`, publishes the
files to the `data-audit-reports` branch, and the **Ratios audit** workflow
opens or updates the `data-audit` GitHub issue when problems remain.

**Core files** (`snapshot`, `analysis`, `news`, `signals`, `universe`) are
required by default. `--allow-missing` downgrades a missing file to a warning,
which is useful for partial workflows and local checks.

## Run it

```powershell
npm run validate:artifacts
# or against a published checkout:
npx tsx scripts/ci/validate-artifacts.ts --root published/frontend/public --allow-missing
```

Output is written to `reports/artifact-validation.json` and includes per-file
record counts and every issue. Exit code is `1` when there are errors.

## Adding a check

1. Add a `validateX` function in `scripts/ci/validate-artifacts.ts`.
2. Register it in `SPECS` with `{ file, core, validate }`.
3. Add a synthetic pass/fail case in `scripts/ci/validate-artifacts.test.ts`.
4. Run `npm test` and `npm run validate:artifacts` against the real files.

Keep checks deterministic and cheap. Do not fetch the network inside the
validator.

## Failure handling

- **Pre-publish failure:** the automation job stops before the push. The live
  data branch still points at the previous good snapshot.
- **Post-publish failure:** the `Data validation` workflow fails visibly. Open
  the uploaded `data-validation` artifact to see which file/check failed.
- **Rollback:** the branch is force-pushed, so rollback is currently manual.
  Find the previous good commit (`git log origin/automation-data`) and re-run
  the automation, or restore the artifact from that commit. Atomic
  publish/rollback is the next step in `docs/devops/ROADMAP.md`.

## Limits and next steps

This gate catches malformed data, not *wrong* data. A valid-looking price can
still be stale or from the wrong source. The next layer is:

1. **Freshness SLO** — alert when `generatedAt` is older than the expected
   cadence (per artifact).
2. **Diff gate** — fail when coverage drops more than 5% or a price moves
   beyond a sane band without a market event.
3. **Artifact manifest** — record `generatedAt`, git SHA, row counts and
   `sha256` for every release.
4. **Atomic publish + rollback** — write to object storage, flip a `latest`
   pointer, keep the previous N releases.
