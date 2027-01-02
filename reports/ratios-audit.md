# Finology ratios audit

Generated: 2027-01-02T10:57:44.326Z

## Summary

- Universe: **1603** symbols
- Artifact rows: **1152**
- Missing rows: **482**
- Company Essentials missing: **0**
- Cards below 8: **0**
- Empty cards: **0**
- Total errors: **0** · warnings: **482**
- Correctness sample: **0/10 matched** · 10 mismatched · 0 unverified · 3 blocked by source (seed size 10)

## Correctness sample (fresh Finology scrape)

| Symbol | Cards | Essentials | Source | Status | Notes |
|---|---:|---:|---|---|---|
| `BALKRISIND` | 8 | 16 | live | mismatch | value diff sales growth: 3.6 vs 3.91; value diff cfo pat 5 yr avg: 1.564032193293 vs 1.22841257685685 |
| `MAHLIFE` | 8 | 16 | live | mismatch | value diff sales growth: 216.52 vs 146.29; value diff profit growth: 386.4 vs 40.42; value diff roe: 10.83 vs 3.13; value diff roce: 8.34 vs 3.27 |
| `BELRISE` | 8 | 12 | live | mismatch | value diff sales growth: 14.69 vs 14.17; value diff profit growth: 39.79 vs 43.89; value diff roce: 14.65 vs 13.95; value diff debt equity: 0.2754 vs 0.2277 |
| `MANINFRA` | 8 | 16 | live | mismatch | value diff price to cash flow: 81.19 vs 77.98 |
| `REPCOHOME` | 8 | 16 | live | mismatch | value diff roe: 11.72 vs 12.22; value diff peg ratio: 4.49 vs 5.41; value diff eps growth: 0.8848 vs 0.7924 |
| `SARDAEN` | 8 | 16 | live | mismatch | value diff sales growth: 22.56 vs 24.38; value diff roe: 15.57 vs 15.14; value diff debt equity: 0.3521 vs 0.2055; value diff price to cash flow: 9.1 vs 12.11 |
| `GPPL` | 8 | 16 | live | mismatch | value diff profit growth: 29.8 vs 25.35; value diff roe: 21.8 vs 23.41; value diff roce: 29.46 vs 31.77; value diff interest cover ratio: 101.3979 vs 98.8797 |
| `AGARWALEYE` | 8 | 12 | live | mismatch | value diff sales growth: 21.57 vs 23.9; value diff profit growth: 52.38 vs 79.89; value diff roe: 8.69 vs 2.02; value diff roce: 16.14 vs 6.83 |
| `ANANDRATHI` | 8 | 16 | live | mismatch | value diff roe: 48.65 vs 46.36; value diff roce: 64.48 vs 61.48; value diff peg ratio: 2.84 vs 2.77; value diff pat margin: 34.5714 vs 35.3442 |
| `HINDCOPPER` | 8 | 16 | live | mismatch | value diff price to cash flow: 22.87 vs 24.54; value diff cfo pat 5 yr avg: 11.461800861428 vs 1.7353904920891 |

## Blocked by source (replaced in the sample)

Finology answers **403** to the CI runner for these symbols ("Cloudflare" page), and the free reader cannot render it. They are skipped rather than counted as failures.

| Symbol | Cards | Essentials | Notes |
|---|---:|---:|---|
| `J&KBANK` | 0 | 0 | artifact row missing |
| `CEREBRAINT` | 0 | 0 | artifact row missing |
| `ICICIAMC` | 0 | 0 | artifact row missing |

## Errors

None.

## Warnings

| Symbol | Severity | Code | Detail |
|---|---|---|---|
| `AXISBANK` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `BAJFINANCE` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `HDFCBANK` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `ICICIBANK` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `INDUSINDBK` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `KOTAKBANK` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `SBILIFE` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `SBIN` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `SHRIRAMFIN` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `VAML` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `TATACAP` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `CHOLAFIN` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `ICICIAMC` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `UNIONBANK` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `PNB` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `BANKBARODA` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `MUTHOOTFIN` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `INDIANB` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `ENRIN` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `LGEINDIA` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `SBIFUNDS` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `CANBK` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `IRFC` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `HDFCAMC` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `IDBI` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `FEDERALBNK` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `BHARTIHEXA` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `LTF` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `NAM-INDIA` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `IDFCFIRSTB` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `YESBANK` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `BAJAJHFL` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `MAHABANK` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `RBLBANK` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `IOB` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `BANKINDIA` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `ATHERENERG` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `HDBFS` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `PIRAMALFIN` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `ABBOTINDIA` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `SUNDARMFIN` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `M&MFIN` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `BDL` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `AIIL` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `PAGEIND` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `POONAWALLA` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `STARHEALTH` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `HONAUT` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `LICHSGFIN` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `MANAPPURAM` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `PNBHOUSING` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `UCOBANK` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `NETWEB` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `ABSLAMC` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `SCHNEIDER` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `GRSE` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `CENTRALBK` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `IIFL` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `CGCL` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `PGHH` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `GILLETTE` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `ASAHIINDIA` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `MSUMI` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `GODIGIT` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `KIOCL` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `BRIGADE` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `SAMMAANCAP` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `ASTRAZEN` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `DEVYANI` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `CMPDI` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `ALIVUS` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `THANGAMAYL` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `J&KBANK` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `BHARATCOAL` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `APOLLO` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `FIVESTAR` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `AVALON` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `MAHSCOOTER` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `INGERRAND` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `NIVABUPA` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `CANHLIFE` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `SKFINDUS` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `VOGL` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `BBOX` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `VEDPOWER` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `UTLSOLAR` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `VISL` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `NSLNISP` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `HOMEFIRST` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `APTUS` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `E2E` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `SEDEMAC` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `KTKBANK` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `SOUTHBANK` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `UTIAMC` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `VOLTAMP` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `ELANTAS` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `SBFC` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `CANFINHOME` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `KWIL` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `SANOFICONR` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `PGHL` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `SMLMAH` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `CLEAN` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `VESUVIUS` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `RELAXO` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `KINGFA` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `AUGMONT` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `KSHINTL` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `GMRP&UI` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `EMIL` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `PAISALO` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `BALUFORGE` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `VIKRAMSOLR` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `TIMEX` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `FEDFINA` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `IBULLSLTD` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `JUSTDIAL` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `BOSCH-HCIL` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `ELLEN` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `SEAMECLTD` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `INDIQUBE` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `COCKERILL` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `ANTELOPUS` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `CMSINFO` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `MUTHOOTMF` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `GOPAL` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `FUSION` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `ELPROINTL` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `DREDGECORP` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `UTKARSHBNK` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `DRAGARWQ` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `ORISSAMINE` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `AUTOAXLES` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `MVELECTRO` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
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
| `MITSU` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `BLUECLOUDS` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `JKSHAH` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `ESFL` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `VEEFIN` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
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
| `AGOL` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `JYOTIRES` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `NITYAS` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `VNL` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `SHAHINVEST` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `SRIT` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `ACEVECTOR` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `GERMAN` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `RUNWALENTR` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `MONEYVIEW` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `ARMEE` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `ELEVATE` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `GSPLTRANS` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `SWASTIKAIN` | warning | `missing` | no artifact row (symbol may not exist on Finology) |
| `VARMORA` | warning | `missing` | no artifact row (symbol may not exist on Finology) |

_Full machine-readable results: `reports/ratios-audit.json`._
