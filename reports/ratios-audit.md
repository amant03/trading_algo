# Finology ratios audit

Generated: 2026-12-12T19:03:34.182Z

## Summary

- Universe: **1160** symbols
- Artifact rows: **1205**
- Missing rows: **9**
- Company Essentials missing: **0**
- Cards below 8: **0**
- Empty cards: **0**
- Total errors: **0** · warnings: **9**
- Correctness sample: **8/10 matched** · 2 mismatched · 0 unverified · 0 blocked by source (seed size 10)

## Correctness sample (fresh Finology scrape)

| Symbol | Cards | Essentials | Source | Status | Notes |
|---|---:|---:|---|---|---|
| `BAJAJFINSV` | 8 | 16 | live | ok | — |
| `LTF` | 8 | 16 | live | ok | — |
| `KAJARIACER` | 8 | 16 | live | mismatch | value diff price to cash flow: 33.56 vs 31.42 |
| `GNA` | 8 | 16 | live | ok | — |
| `RCF` | 8 | 16 | live | ok | — |
| `CONCORDBIO` | 8 | 16 | live | mismatch | value diff price to cash flow: 44.42 vs 47.16 |
| `MTARTECH` | 8 | 16 | live | ok | — |
| `ASHAPURMIN` | 8 | 16 | live | ok | — |
| `TEJASNET` | 8 | 16 | live | ok | — |
| `PREMEXPLN` | 8 | 16 | live | ok | — |

## Errors

None.

## Warnings

| Symbol | Severity | Code | Detail |
|---|---|---|---|
| `M&M` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `GVT&D` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `M&MFIN` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `J&KBANK` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `ARE&M` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `GMRP&UI` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `ELPROINTL` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `DRAGARWQ` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `SHUKRAPHAR` | warning | `missing` | no artifact row (symbol may not exist on Finology) |

_Full machine-readable results: `reports/ratios-audit.json`._
