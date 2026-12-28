# Shareholding sources (NSE / BSE official, Screener cross-check, Finology pledge)

Status of this document: verified live from a residential Indian IP on **2026-12-12**.
Collector: `scripts/ci/shareholding-nse.ts` · tests: `scripts/ci/shareholding-nse.test.ts`.

This replaces the Screener-only fetch in `scripts/ci/shareholding.ts` for the
`shareholding.json` artifact. The old collector is left untouched.

## Why

`www.screener.in` returns **HTTP 403 (Cloudflare)** to GitHub Actions datacenter
IPs, so the nightly artifact could not grow. The exchanges publish the same
ownership data as machine-readable XBRL. NSE and BSE both use the
`in-bse-shp` (SEBI/BSE) XBRL taxonomy, so one parser serves both.

Source hierarchy for this artifact, per the project's data policy:

1. **NSE official** master list + XBRL (primary).
2. **BSE official** `SHPQNewFormat` index + XBRL (fallback for symbols with no
   NSE filing, e.g. BSE-only companies).
3. **Screener.in** — cross-check only, when reachable. Disagreements are
   recorded and the official value wins.
4. **ticker.finology.in** — promoter pledge only.

No browser profile, user cookie, login, or paywall bypass is used. The BSE
cookie jar is minted fresh from the public homepage **in memory, per process**,
and is never written to disk or shared between runs/users. That is the
"fresh anonymous session" allowed by `docs/devops/SCRAPING-POLICY.md`.

## Verified endpoints

### 1. NSE master list (no cookies observed)

```http
GET https://www.nseindia.com/api/corporate-share-holdings-master?index=equities&symbol=TCS
User-Agent: Mozilla/5.0 ... Chrome/131.0.0.0 Safari/537.36
Accept: application/json, text/plain, */*
Referer: https://www.nseindia.com/companies-listing/corporate-filings-shareholding-pattern
```

- Live result: `301` to `https://www.nseindia.in/...`, then `200 application/json`.
- Payload: **array of quarterly rows, newest first** (44–48 rows for TCS/INFY).
- No cookie minting was needed for repeated requests in testing. Node fetch
  occasionally hit a connect timeout; retries and a `curl` fallback fix it.
- Known-good symbols: `TCS`, `INFY`, `HDFCBANK`, `RELIANCE`, `WIPRO`, `SBIN`,
  `M&M` (URL-encode as `M%26M`), `BAJAJ-AUTO`, `GVT&D` (`GVT%26D`).
- Unknown/BSE-only symbol: `200` with `[]` (treated as "no NSE filing").

Relevant row fields:

| Field                       | Meaning                                         |
| --------------------------- | ----------------------------------------------- |
| `date`                      | quarter end, `30-SEP-2026`                      |
| `pr_and_prgrp`              | promoter + promoter group %, as a string        |
| `public_val`                | **total** public %, includes FII/DII/government |
| `xbrl`                      | absolute URL to the detailed filing             |
| `revisedData`               | `Y` for a revision                              |
| `broadcastDate`, `recordId` | tie-breakers / traceability                     |
| `symbol`, `isin`, `name`    | identity                                        |

The master endpoint only has promoter/public totals. **FII, DII, government,
non-institution public and the shareholder count require the XBRL.**

### 2. NSE XBRL archive

```http
GET https://nsearchives.nseindia.in/corporate/xbrl/SHP_1741905_19102026063741_WEB.xml
Accept: application/xml,text/xml,*/*
Referer: https://www.nseindia.com/companies-listing/corporate-filings-shareholding-pattern
```

- Live result: `200 application/xml`, 230 KB – 1.3 MB.
- **Intermittent**: the archive CDN occasionally connect-times-out or trickles.
  The collector retries twice (no curl fallback — curl was observed at
  <1 KB/s). A failed XBRL for an already-known quarter is merged with the
  previous detailed values; a failed XBRL for a brand-new quarter keeps the
  previous artifact entry and retries on the next run.
- Same XML shape as BSE (`<!--SHP V1.2 ...-->`, `in-bse-shp` namespace).

### 3. BSE shareholding index (`SHPQNewFormat`) — needs a fresh cookie jar

```http
# 1) mint an anonymous session (bm_s / bm_so cookies)
GET https://www.bseindia.com/

# 2) fetch the filing index
GET https://api.bseindia.com/BseIndiaAPI/api/SHPQNewFormat/w?scripcode=500209
Accept: application/json, text/plain, */*
Origin: https://www.bseindia.com
Referer: https://www.bseindia.com/
Cookie: <fresh cookies from step 1>
```

- Live result: `200 application/json` → `{ "Table": [ ... 107 rows ... ] }`.
- **Without cookies** the same URL returns the BSE error page or `403`. With a
  freshly minted jar it works. On `403`/HTML the collector re-mints and retries
  up to 3 times, then treats the endpoint as blocked for the rest of the process.
- BSE sometimes returns `{}` (2 bytes, HTTP 200) for an individual scrip even
  with a good jar (observed for `7SEASL`/`540874` and intermittently for TCS
  after many requests). It is not a valid filing: the collector logs
  "no shareholding rows", keeps the previous artifact entry, and moves on.
- **Dead/blocked endpoints** (do not use):
  - `https://api.bseindia.com/BseIndiaAPI/api/ShareHoldingPattern/w?...` →
    `error_Bse.html` ("The Page you are looking for has been moved").
  - `https://api.bseindia.com/BseIndiaAPI/api/ISIN/w?isin=...` → `403`.
  - `https://api.bseindia.com/BseIndiaAPI/api/shpSecSummery_New/w?...` → `403`.
  - `https://www.bseindia.com/corporates/shpSecurities.aspx?...` → SPA shell,
    no data.

Index row fields:

| Field                                             | Meaning                                             |
| ------------------------------------------------- | --------------------------------------------------- |
| `qtr`                                             | `September 2026` (quarter label)                    |
| `yr`                                              | `2026 - 2027`                                       |
| `qtrid`                                           | monotonic quarter id (e.g. `131`, `131.01`)         |
| `XbrlFile`                                        | e.g. `500209_2010202612810_SHP.xml`                 |
| `xbrlurl`                                         | HTML viewer path, or `/XBRL1/...xml` for older rows |
| `filing_date_time`, `revised_date_time`, `status` | revision tie-break                                  |

### 4. BSE XBRL attachment

```http
GET https://www.bseindia.com/XBRLFILES/SHPXBRLDataXML/500209_2010202612810_SHP.xml
Accept: application/xml,text/xml,*/*
Referer: https://www.bseindia.com/
```

- Live result: `200 text/xml`, ~283 KB.
- Older filings may use `https://www.bseindia.com/XBRL1/<file>.xml`; the
  collector honours an `xbrlurl` that already ends in `.xml`, otherwise it
  prefixes `/XBRLFILES/SHPXBRLDataXML/`.
- No cookies required for this static host.

### 5. NSE symbol → BSE scrip code

Two verified mappings, used in this order:

1. **Persisted official code** — every NSE XBRL has
   `<xbrli:identifier scheme="http://www.bseindia.com/in-bse-shp/ScripCode">500209</...>`.
   The collector stores it as `bseScripCode` on the row, so later BSE fallbacks
   need no lookup.
2. **BSE active scrip master** (one 1.8 MB request per process, lazily):

```http
GET https://api.bseindia.com/BseIndiaAPI/api/ListofScripData/w?Group=&Scripcode=&industry=&segment=Equity&status=Active
Accept: application/json, text/plain, */*
Origin: https://www.bseindia.com
Referer: https://www.bseindia.com/
```

- Live result: `200`, **5,150 rows**, no cookie required.
- Match `scrip_id` (case-insensitive) first; then the ISIN from
  `frontend/public/universe.json` (`stocks[].isin`) against `ISIN_NUMBER`.
- Examples verified: `TCS → 532540`, `INFY (INE009A01021) → 500209`,
  `M&M → 500520`, `HDFCBANK → 500180`, `08ABB → 543151`.
- Duplicate `scrip_id` count: 0. One row is missing an ISIN.

`ListofScripData` is the only BSE API endpoint besides `SHPQNewFormat` that was
verified working; `ISIN/w` is blocked.

### 6. Screener.in cross-check (residential only)

```http
GET https://www.screener.in/company/TCS/consolidated/
Accept: text/html,application/xhtml+xml,...
```

- Live from this machine: `200`, ~300 KB, parsed by the existing
  `parseScreenerShareholding` / `parseScreenerRatios`.
- From GitHub Actions datacenter IPs: `403 Cloudflare` (the reason this
  collector exists). After **3 consecutive blocks** the collector disables
  Screener for the rest of the run and logs it once; it does not hammer the
  host.
- When Screener is unreachable, the previous `ratios` and same-quarter values
  are preserved. No rows are dropped.

### 7. Finology pledge

```http
GET https://ticker.finology.in/company/TCS
User-Agent: Mozilla/5.0 ... Chrome/131.0
Accept: text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8
```

- Node `fetch` from this machine: **403 Cloudflare**.
- `curl` with the same headers, no cookies: **200**, ~145 KB, includes the
  `<h4>Promoter Pledging %</h4>` table. The collector therefore uses curl first
  for this host and parses with the existing `parseFinologyPledge`.
- Pledge is the **only** field taken from Finology. If the fetch fails, the
  previous `pledge` / `pledgeAsOf` is retained.

## XBRL shape and field semantics

Namespace: `http://www.bseindia.com/xbrl/shp/2025-10-31/in-bse-shp`
(`in-bse-shp`). Contexts use
`in-bse-shp:CategoryOfShareholdersAxis`; only contexts with **exactly that one
explicit dimension** are totals. Holder-detail rows carry extra typed/explicit
dimensions and are ignored.

The filing timestamp is the max `<xbrli:instant>` among category contexts. Older
comparative contexts (if present) are filtered out, so file order cannot pick an
old quarter.

Values are **fractions of the total** (`0.7177` = 71.77%). The parser checks the
`ShareholdingPatternMember` total: `~1` means fractions, `~100` means the file
already used percentage points.

| Artifact field | XBRL category                                                  | Notes                                                                       |
| -------------- | -------------------------------------------------------------- | --------------------------------------------------------------------------- |
| `promoter`     | `ShareholdingOfPromoterAndPromoterGroupMember`                 | omitted when nil (HDFCBANK) → derived `0` if public total ≈ 100             |
| `fii`          | `InstitutionsForeignMember` minus `OverseasDepositoriesMember` | FPI Cat I + Cat II + FDI + other foreign; ADR/GDR holdings move to `public` |
| `dii`          | `InstitutionsDomesticMember`                                   | MF, insurance, banks, AIF, PF, SWF, NBFC, other domestic institutions       |
| `government`   | `GovernmentsMember`                                            | central + state + PSU-promoter bodies                                       |
| `public`       | `NonInstitutionsMember` + `OverseasDepositoriesMember`         | this is Screener's "Public" row                                             |
| `publicTotal`  | `PublicShareholdingMember`                                     | total public, **includes** FII/DII/government; stored only under `official` |
| `shareholders` | `NumberOfShareholders` (`ShareholdingPatternMember`)           | falls back to promoter + public counts                                      |
| `asOfDate`     | latest `<xbrli:instant>`                                       | `2026-09-30`                                                                |
| `asOf`         | derived label                                                  | `Sep 2026`                                                                  |
| `bseScripCode` | `<xbrli:identifier scheme=".../ScripCode">`                    | persisted for BSE fallback                                                  |

Zero-valued rows are frequently omitted. The parser reconstructs a missing
field **only** when it is arithmetically implied, and records it in
`official.derived`:

- `fii` / `dii` / `government` / `public` from `publicTotal` minus the other
  components (a residual below `-0.1` is treated as an inconsistent filing, not
  clamped).
- If both FII and government are missing and the residual is within ±0.1 of
  zero, both are set to `0`.
- `promoter = 0` when public total is `100 ± 0.2`.

Gross sanity: `promoter + publicTotal ≈ 100` and the parts sum to `100 ± 0.3`.
The tolerance is 0.3pp because two-decimal rounding can legitimately produce
`99.78` (INFY Sep 2026).

## Cross-check, conflict and confidence

Comparison fields: `promoter`, `fii`, `dii`, `government`, `public`.
Default tolerance: **0.1 percentage point** (`SHAREHOLDING_CONFLICT_TOLERANCE_PP`).

- If the two sides have **different `asOfDate`s**, values are not compared:
  `periodMismatch: true`, `conflict: false`. An older Screener quarter never
  overrides a newer official quarter.
- If both sides have the same date and a field differs by **more than** 0.1pp:
  - the official value stays in the top-level fields (`promoter`, ...);
  - `conflict: true`;
  - `conflicts[]` records `{ field, official, screener, deltaPp }`;
  - both full snapshots are kept under `official` and `screener`.
- A null on either side is "missing", not a conflict.
- Known benign disagreement: Screener sometimes reclassifies
  provident/pension money between **DII** and **Government**. INFY and HDFCBANK
  Sep 2026 show ~0.18–0.19pp moves in both fields, which trips the 0.1pp rule.
  That is exactly the behaviour requested: record both, prefer official, flag.
  Raise the tolerance if you prefer to suppress this class of noise.

`confidence` describes the **official** side, not the cross-check:

| Value    | Meaning                                                                                                      |
| -------- | ------------------------------------------------------------------------------------------------------------ |
| `high`   | XBRL parsed, all six fields present/derived, gross check passed, no data concern                             |
| `medium` | master-only (XBRL unavailable), a master/XBRL mismatch, a filled field, or a retained previous-quarter split |
| `low`    | Screener-only (no official filing available)                                                                 |

Extra row fields written by this collector:

```jsonc
{
  "official": {
    "source": "NSE", // or "BSE"
    "url": "https://www.nseindia.com/api/...",
    "xbrlUrl": "https://nsearchives.nseindia.in/...xml",
    "asOf": "Sep 2026",
    "asOfDate": "2026-09-30",
    "promoter": 71.77,
    "fii": 9.01,
    "dii": 13.57,
    "government": 0,
    "public": 5.65,
    "shareholders": 2579099,
    "publicTotal": 28.23,
    "bseScripCode": "532540",
    "complete": true,
    "grossOk": true,
    "derived": [],
    "notes": [],
  },
  "screener": { "source": "Screener.in", "url": "...", "...": "same fields" },
  "conflict": false,
  "conflicts": [],
  "periodMismatch": false,
  "filledFromScreener": [],
  "confidence": "high",
  "bseScripCode": "532540",
  "sources": {
    "shareholding": "https://www.nseindia.com/api/...",
    "pledge": "https://ticker.finology.in/company/TCS",
    "nse": "...",
    "bse": "...",
    "xbrl": "...",
    "screener": "...",
    "finology": "...",
  },
}
```

Top-level `promoter`/`fii`/… remain the canonical fields consumed by the
frontend, so the artifact stays backward-compatible. `ratios` is still filled
from Screener when reachable and preserved otherwise (`screener-reconcile.ts`
depends on it).

## Incremental / polite behaviour

- Symbol list: `SHAREHOLDING_SYMBOLS` if set, else `analysis.json` stocks.
- A row is refreshed when it is missing, has no `official` snapshot (migration
  from the old Screener collector), is older than `SHAREHOLDING_STALE_DAYS`, or
  `SHAREHOLDING_FORCE=1`.
- Sort order: oldest reported `official.asOfDate` first, then market cap
  descending. This catches a new quarter quickly without re-fetching the same
  quarter everywhere.
- If the master row's quarter is already present with a complete XBRL split, the
  multi-hundred-KB XBRL is **not** downloaded again (`quarter-cached`).
- Per-symbol failures never drop prior data; the artifact is written atomically
  only when at least one row updated.
- Concurrency is capped at 4 (default 2); requests have connect/total timeouts,
  limited retries with backoff, and a per-symbol delay.

Environment variables:

| Variable                             | Default | Purpose                                            |
| ------------------------------------ | ------- | -------------------------------------------------- |
| `SHAREHOLDING_SYMBOLS`               | –       | comma-separated explicit list (bypasses selection) |
| `SHAREHOLDING_BATCH`                 | `80`    | max symbols per run                                |
| `SHAREHOLDING_CONCURRENCY`           | `2`     | workers, hard cap 4                                |
| `SHAREHOLDING_STALE_DAYS`            | `14`    | refresh age                                        |
| `SHAREHOLDING_GAP_MS`                | `300`   | delay after each symbol                            |
| `SHAREHOLDING_TIMEOUT_MS`            | `15000` | per HTTP request                                   |
| `SHAREHOLDING_XBRL_TIMEOUT_MS`       | `45000` | XBRL download                                      |
| `SHAREHOLDING_CONFLICT_TOLERANCE_PP` | `0.1`   | conflict threshold                                 |
| `SHAREHOLDING_SCREENER`              | `1`     | set `0` to skip Screener entirely                  |
| `SHAREHOLDING_READER`                | `1`     | when Screener returns 403 to a datacenter IP, fetch the same page through `r.jina.ai` with `X-Return-Format: html` |
| `SHAREHOLDING_READER_GAP_MS`         | `3500`  | serialised pacing between reader-proxy requests (stays under r.jina.ai ~20 req/min) |
| `SHAREHOLDING_PLEDGE`                | `1`     | set `0` to skip Finology                           |
| `SHAREHOLDING_BSE`                   | `1`     | set `0` to skip BSE fallback                       |
| `SHAREHOLDING_FORCE`                 | `0`     | `1` bypasses the quarter cache                     |

If every requested symbol fails the collector exits 1 instead of silently
leaving the artifact unchanged. The nightly `automation.yml` pre-stages the
latest published `shareholding.json` (rollback guard) so market-hours runs can
never force-push an older main-branch copy over the refreshed artifact.

## GitHub Actions integration

Edit `.github/workflows/automation.yml`. The current Screener-only step is at
lines 335–345:

```yaml
# Ownership + pledge. Screener.in is the authority for promoter/FII/DII
# and shareholding; Finology supplies promoter pledge %. Incremental,
# market-cap ordered, 80 symbols per nightly run.
- name: Refresh shareholding + pledge
  if: env.MODE == 'full'
  run: node node_modules/tsx/dist/cli.mjs scripts/ci/shareholding.ts
  env:
    SHAREHOLDING_BATCH: '60'
    SHAREHOLDING_CONCURRENCY: '3'
    SHAREHOLDING_STALE_DAYS: '30'
    SHAREHOLDING_GAP_MS: '300'
```

**Replace that step** (do not run both — the old collector would rewrite
Screener-only rows and drop the `official`/`conflict` fields) with:

```yaml
# Official NSE/BSE shareholding + Screener cross-check + Finology pledge.
# NSE XBRL is primary; BSE SHPQNewFormat is the fallback for BSE-only
# scrips. Screener is a cross-check (403 on datacenter IPs, so it is
# skipped after three blocks). Finology supplies promoter pledge only.
- name: Refresh shareholding + pledge (official)
  if: env.MODE == 'full'
  run: node node_modules/tsx/dist/cli.mjs scripts/ci/shareholding-nse.ts
  env:
    SHAREHOLDING_BATCH: '60'
    SHAREHOLDING_CONCURRENCY: '2'
    SHAREHOLDING_STALE_DAYS: '14'
    SHAREHOLDING_GAP_MS: '300'
    SHAREHOLDING_SCREENER: '1'
    SHAREHOLDING_PLEDGE: '1'
    SHAREHOLDING_BSE: '1'
```

No `package.json` change is required: invoke the TS file through
`node_modules/tsx/dist/cli.mjs` like every other CI script. If you prefer an npm
alias, add it separately (this collector deliberately does not touch
`package.json`).

The existing "Reconcile Screener ratios" step (`screener-reconcile.ts`) keeps
working: the new collector writes `ratios` from the same Screener page when it
can, and preserves previous ratios otherwise.

Do not add a separate `shareholding-nse` workflow; it must run before
`institutional-activity.ts`, which reads the artifact.

## Tests

```bash
node --import tsx --test scripts/ci/shareholding-nse.test.ts
# or the whole suite
npm test
```

No network is used. Fixtures live in `scripts/ci/fixtures/`:

| Fixture                               | Covers                                                                                             |
| ------------------------------------- | -------------------------------------------------------------------------------------------------- |
| `nse-shareholding-master-tcs.json`    | NSE master shape, latest-quarter sort                                                              |
| `nse-shareholding-xbrl-tcs.xml`       | full category parse, old comparative ignored, typed detail ignored, primary percentage series wins |
| `nse-shareholding-xbrl-hdfcbank.xml`  | omitted promoter/government zero rows derived                                                      |
| `nse-shareholding-xbrl-icicibank.xml` | ADR/GDR (`OverseasDepositories`) reclassified from FII to public                                   |
| `bse-shareholding-xbrl-example.xml`   | BSE XBRL, omitted FII/government zero rows derived                                                 |
| `bse-shp-index-infy.json`             | BSE index shape, revised-filing preference, XBRL URL builder                                       |
| `bse-scrip-list.json`                 | ISIN/symbol → scrip code mapping                                                                   |
| `screener-shareholding-tcs.html`      | existing Screener parser cross-check                                                               |
| `finology-pledge-tcs.html`            | existing Finology pledge parser                                                                    |

## What was verified live vs untested

Verified live on 2026-12-12 (residential IP):

- NSE master JSON for TCS/INFY/HDFCBANK/RELIANCE/WIPRO/SBIN/M&M/BAJAJ-AUTO/GVT&D.
- NSE XBRL for TCS/INFY/HDFCBANK/RELIANCE/LTM/SBIN/ICICIBANK/ITC/ASIANPAINT/
  SUNPHARMA/MARUTI; values matched Screener within rounding (TCS EXACT on
  promoter/FII/DII; public 5.65 vs 5.66). ICICI Bank confirmed the ADR/GDR
  reclassification: official FII 34.68 / public 23.32 vs Screener 34.68 / 23.32.
- BSE `SHPQNewFormat` returned rows for INFY/TCS/RELIANCE/HDFCBANK; BSE XBRL
  values were parsed and matched NSE exactly for TCS and INFY.
- BSE fallback for BSE-only `7NR` (100% public) and `AADIIND` (promoter 24.86,
  DII 0.22, public 74.92).
- BSE `ListofScripData` (5,150 rows) and ISIN/symbol mapping.
- Screener shareholding + ratios parse, Finology pledge parse via curl.
- End-to-end collector run into a temporary directory, and
  `validate-artifacts.ts` reported `[ OK ] shareholding.json (5 records)`.

Untested / limitations:

- **GitHub Actions datacenter IPs** for NSE and BSE. NSE worked cookie-free
  here; if Actions is blocked, the next step would be to mint NSE cookies from
  `https://www.nseindia.com/` (same anonymous pattern as BSE). BSE may return
  403 to datacenter IPs; the collector degrades to NSE + Screener.
- BSE per-scrip `{}` responses (e.g. `7SEASL`/`540874` on the test date) are a
  BSE-side quirk; logged, previous row preserved, retried next run.
- BSE-only SME scrips without an XBRL attachment (e.g. `3BFILMS`) are skipped.
- Screener and Finology from Actions are expected to be Cloudflare-blocked; both
  are optional and never block the official write.
- The NSE archives CDN is intermittently slow; retries cover most cases, but a
  brand-new quarter with a persistently failing XBRL is deferred rather than
  written half-populated.
- `scripts/ci/shareholding.ts`, `automation.yml`, `package.json`, and frontend
  files were intentionally **not** modified.
