# Finology ratios audit

Generated: 2026-12-19T09:43:39.670Z

## Summary

- Universe: **1398** symbols
- Artifact rows: **1205**
- Missing rows: **264**
- Company Essentials missing: **0**
- Cards below 8: **0**
- Empty cards: **0**
- Total errors: **0** · warnings: **264**
- Correctness sample: **6/10 matched** · 4 mismatched · 0 unverified · 2 blocked by source (seed size 10)

## Correctness sample (fresh Finology scrape)

| Symbol | Cards | Essentials | Source | Status | Notes |
|---|---:|---:|---|---|---|
| `PFC` | 8 | 16 | live | ok | — |
| `VARROC` | 8 | 16 | live | mismatch | value diff price to cash flow: 19.55 vs 18.67 |
| `CUB` | 8 | 16 | live | mismatch | value diff peg ratio: 0.82 vs 0.78 |
| `KMEW` | 8 | 16 | live | ok | — |
| `TTKPRESTIG` | 8 | 16 | live | ok | — |
| `EQUITASBNK` | 8 | 16 | live | ok | — |
| `ASTERDM` | 8 | 16 | live | mismatch | value diff price to cash flow: 172.76 vs 200.46 |
| `HONAUT` | 8 | 16 | live | ok | — |
| `VOLTAMP` | 8 | 16 | live | ok | — |
| `FMGOETZE` | 8 | 16 | live | mismatch | value diff price to cash flow: 7.86 vs 7.36 |

## Blocked by source (replaced in the sample)

Finology answers **403** to the CI runner for these symbols ("Cloudflare" page), and the free reader cannot render it. They are skipped rather than counted as failures.

| Symbol | Cards | Essentials | Notes |
|---|---:|---:|---|
| `HAMPTON` | 0 | 0 | artifact row missing |
| `GYFTR` | 0 | 0 | artifact row missing |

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
| `ATOMBERG` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `PRISMOYO` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `FIBE` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `LALBABA` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `INCRDFIN` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `VERITASFIN` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `TANFACIND` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `MEHTAHITEC` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `MILEGEARS` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `GUJVICTORY` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `SKCIL` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `INTEGRIS` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `TIERAMET` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `TMCINDIA` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `TRAVELPLUS` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `ENCUBE` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `MONOMARK` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `SWARA` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `MATANGI` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `FOODLINK` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `INFINIUM` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `SPECTSTM` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `MAFATIND` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `HEGRAPHITE` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `MAHACOAL` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `CRYSTALCP` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `OLIL` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `MITSU` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `BLUECLOUDS` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `JKSHAH` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `ESFL` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `VEEFIN` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `BRIGHTOUTD` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `BAHETI` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `BCSSL` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `ENNATURE` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `IGLSPIRITS` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `MKJEWELS` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `BLSPOLY` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `SFCTECH` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `EDELALTS` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `INDTONER` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `ARHAM` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `JPL` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `PARASHLTH` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `KHAZANCHI` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `SUDARSHAN` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `BONFIG` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `SMT` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `TONBO` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `ZETWERK` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `IIRM` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `FUSIONCX` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `HDFIRE` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `LANCER` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `BELDING` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `AGOL` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `TRIVENIPT` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `JYOTIRES` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `NITYAS` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `VNL` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `SHAHINVEST` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `SRIT` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `ACEVECTOR` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `GERMAN` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `ORIENTCABL` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `RUNWALENTR` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `AONESTEELS` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `MONEYVIEW` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `ADROITIND` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `ARMEE` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `ELEVATE` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `GSPLTRANS` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `SWASTIKAIN` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `VARMORA` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `PARIN` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `UDAYJEW` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `SONA` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `HEROMOTORS` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `JSIPL` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `SSRETAIL` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `VTMLTD` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `MANIKA` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `VEEGALAND` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `ARCIL` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `KARAMTARA` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `LCCPROJECT` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `MPIMANIPAL` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `RENTOMOJO` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `STEAMHOUSE` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `GLASSWALL` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `KANOHAR` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `PRASOLCHEM` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `PRANAV` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `DOLLEX` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `DEEPA` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `MOMSBELIEF` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `PRIORITY` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `ANNU` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `HTEL` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `SKYWAYS` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `SHANKESH` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `SUNSHINE` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `ACGL` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `ADDIND` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `ADVIKCA` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `ALFREDHE` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `ALUFLUOR` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `AMAL` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `AMARJOTHI` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `ANDREWYU` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `ANSALBU` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `APOORVA` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `ARCL` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `ARYAMAN` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `ASIANTNE` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `ASSAMENT` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `AUSTENG` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `AVANCE` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `AXTEL` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `AZADIND` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `BENARAS` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `BPLPHARMA` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `BRAHMINFRA` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `BRAHMVIRAT` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `BRIGHTBR` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `CFEL` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `CGVAK` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `CHEMCRUX` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `COMPEAU` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `CRAVATEX` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `CRSL` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `DEEP` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `DHABRIYA` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `DHATRE` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `EASTWEST` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `EBIX` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `ECORECO` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `EKI` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `EMPIND` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `ENKEIWHEL` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `GKB` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `HAMPTON` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `HAZOOR` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `HBPOR` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `HINDADH` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `HINDALUMI` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `HRYNSHP` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `INDOKEM` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `IPRINGLTD` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `ISTLTD` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `ITL` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `JENBURPH` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `KAMANWALA` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `KANCOTEA` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `KDGREEN` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `KJMCFIN` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `KSE` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `LADDERUP` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `LAKSHMIMIL` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `LEENEE` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `LKPSEC` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `LOTUSCHO` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `MAKERSL` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `MEDICAPQ` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `MIIL` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `MINALIND` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `MKEXIM` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `MLKFOOD` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `MOHITE` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `MPDL` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `MSL` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `MUKESHB` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `MYSORPETRO` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `NICCOPAR` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `NTCIND` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `ODYCORP` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `ONEGLOBAL` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `ONIXSOLAR` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `OPTIFIN` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `ORIRAIL` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `PACIFICI` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `PANCHMAHQ` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `PANORAMA` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `PARNAXLAB` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `PBMPOLY` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `PERMAGN` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `PHOENXINTL` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `POEL` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `POLYSPIN` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `PRISMX` | warning | `missing` | no artifact row (symbol may not exist on Finology) |

_Full machine-readable results: `reports/ratios-audit.json`._
