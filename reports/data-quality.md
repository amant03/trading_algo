# Hourly data quality report

Generated: 2026-12-12T10:27:23.532Z
Artifact root: `/home/runner/work/trading_algo/trading_algo/published/frontend/public`
Universe: **1160** stocks

## Summary

- Errors: **0**
- Warnings: **196**
- Stocks with at least one issue: **170**

### Coverage

| Area | Present | Expected | Coverage | Note |
|---|---:|---:|---:|---|
| Key ratios (Finology row) | 1205 | 1214 | 99% | Every row carries Company Essentials and ratio cards. |
| Company Essentials | 1205 | 1214 | 99% | - |
| Shareholding | 290 | 1160 | 25% | Quarterly promoter/FII/DII rows. |
| Company news | 150 | 1160 | 13% | Per-stock Google News RSS rows. |
| Financial statements | 453 | 1160 | 39% | Nightly analysis; on-demand /api/funda can fill gaps. |
| Sparklines | 52 | 1160 | 4% | - |
| Dependencies | 469 | 500 | 94% | Only companies with a disclosed supply-chain table have a row. |
| Concalls | 206 | 5139 | 4% | Only companies with a readable concall have a row. |
| Company documents | 1160 | 1160 | 100% | - |

### Artifact freshness

- analysis.json: 2026-12-12T08:35:38.173Z (1.9h old)
- finology-ratios.json: 2026-12-12T10:00:54.096Z (0.4h old)
- shareholding.json: 2026-12-12T08:43:27.102Z (1.7h old)
- news.json: 2026-12-12T08:43:56.211Z (1.7h old)
- dependencies.json: 2026-12-12T08:44:56.639Z (1.7h old)
- concalls.json: 2026-12-12T08:57:10.767Z (1.5h old)

### Field hotspots

| Area | Field | Severity | Count |
|---|---|---|---:|
| Fundamentals | About | warning | 154 |
| Key ratios | Company Essentials | warning | 9 |
| Ownership | Promoter holding | warning | 9 |
| Fundamentals | ROCE | warning | 6 |
| Key ratios | Cash | warning | 3 |
| Key ratios | Debt | warning | 3 |
| Key ratios | Enterprise Value | warning | 3 |
| Key ratios | Net Profit | warning | 3 |
| Fundamentals | Peers | warning | 2 |
| Fundamentals | ROE | warning | 2 |
| Fundamentals | P/E | warning | 1 |
| Fundamentals | Promoter Holding | warning | 1 |

## Most affected stocks

| Symbol | Name | Errors | Warnings | Areas |
|---|---|---:|---:|---|
| `ARE&M` | Amara Raja Energy & Mobility Limited | 0 | 4 | Key ratios, Fundamentals |
| `DRAGARWQ` | Dr Agarwals Eye Hospital Limited | 0 | 3 | Key ratios, Fundamentals |
| `GMRP&UI` | GMR Power and Urban Infra Limited | 0 | 3 | Key ratios, Fundamentals |
| `KAMAHOLD` | Kama Holdings Limited | 0 | 3 | Key ratios |
| `RTNINDIA` | RattanIndia Enterprises Limited | 0 | 3 | Key ratios |
| `TVSHLTD` | TVS Holdings Limited | 0 | 3 | Key ratios |
| `COFORGE` | Coforge Limited | 0 | 2 | Fundamentals, Ownership |
| `ELPROINTL` | Elpro International Limited | 0 | 2 | Key ratios, Fundamentals |
| `FEDERALBNK` | The Federal Bank Limited | 0 | 2 | Fundamentals, Ownership |
| `GVT&D` | GE Vernova T&D India Limited | 0 | 2 | Key ratios, Fundamentals |
| `HDBFS` | HDB Financial Services Limited | 0 | 2 | Key ratios, Fundamentals |
| `ICICIAMC` | ICICI Prudential Asset Management Company Limited | 0 | 2 | Key ratios, Fundamentals |
| `J&KBANK` | The Jammu & Kashmir Bank Limited | 0 | 2 | Key ratios, Fundamentals |
| `JSWDULUX` | JSW Dulux Limited | 0 | 2 | Fundamentals |
| `M&MFIN` | Mahindra & Mahindra Financial Services Limited | 0 | 2 | Key ratios, Fundamentals |
| `POLICYBZR` | PB Fintech Limited | 0 | 2 | Fundamentals, Ownership |
| `SHUKRAPHAR` | Shukra Pharmaceuticals Limited | 0 | 2 | Key ratios, Fundamentals |
| `SWIGGY` | Swiggy Limited | 0 | 2 | Fundamentals, Ownership |
| `TATAMOTORS` | Tata Motors Ltd | 0 | 2 | Fundamentals |
| `ABB` | ABB India Limited | 0 | 1 | Fundamentals |
| `ABBOTINDIA` | Abbott India Limited | 0 | 1 | Fundamentals |
| `ABCAPITAL` | Aditya Birla Capital Limited | 0 | 1 | Fundamentals |
| `ADANIENSOL` | Adani Energy Solutions Limited | 0 | 1 | Fundamentals |
| `ADANIGREEN` | Adani Green Energy Limited | 0 | 1 | Fundamentals |
| `ADANIPOWER` | Adani Power Limited | 0 | 1 | Fundamentals |
| `ALKEM` | Alkem Laboratories Limited | 0 | 1 | Fundamentals |
| `AMBUJACEM` | Ambuja Cements Limited | 0 | 1 | Fundamentals |
| `APARINDS` | Apar Industries Limited | 0 | 1 | Fundamentals |
| `APLAPOLLO` | APL Apollo Tubes Limited | 0 | 1 | Fundamentals |
| `ASHOKLEY` | Ashok Leyland Limited | 0 | 1 | Fundamentals |
| `ATHERENERG` | Ather Energy Limited | 0 | 1 | Fundamentals |
| `AUBANK` | AU Small Finance Bank Limited | 0 | 1 | Fundamentals |
| `AUROPHARMA` | Aurobindo Pharma Limited | 0 | 1 | Fundamentals |
| `BAJAJHFL` | Bajaj Housing Finance Limited | 0 | 1 | Fundamentals |
| `BAJAJHLDNG` | Bajaj Holdings & Investment Limited | 0 | 1 | Fundamentals |
| `BANKBARODA` | Bank of Baroda | 0 | 1 | Fundamentals |
| `BANKINDIA` | Bank of India | 0 | 1 | Fundamentals |
| `BEL` | Bharat Electronics Limited | 0 | 1 | Fundamentals |
| `BHARATFORG` | Bharat Forge Limited | 0 | 1 | Fundamentals |
| `BHARTIHEXA` | Bharti Hexacom Limited | 0 | 1 | Fundamentals |

## Key ratios

### Errors

None.

### Warnings

| Symbol | Name | Field | Problem |
|---|---|---|---|
| `ARE&M` | Amara Raja Energy & Mobility Limited | Company Essentials | no Finology ratio row (source rejects symbols containing &) |
| `DRAGARWQ` | Dr Agarwals Eye Hospital Limited | Company Essentials | no Finology ratio row |
| `ELPROINTL` | Elpro International Limited | Company Essentials | no Finology ratio row |
| `GMRP&UI` | GMR Power and Urban Infra Limited | Company Essentials | no Finology ratio row (source rejects symbols containing &) |
| `GVT&D` | GE Vernova T&D India Limited | Company Essentials | no Finology ratio row (source rejects symbols containing &) |
| `HDBFS` | HDB Financial Services Limited | Net Profit | empty value |
| `ICICIAMC` | ICICI Prudential Asset Management Company Limited | Net Profit | empty value |
| `J&KBANK` | The Jammu & Kashmir Bank Limited | Company Essentials | no Finology ratio row (source rejects symbols containing &) |
| `KAMAHOLD` | Kama Holdings Limited | Enterprise Value | not published in Company Essentials |
| `KAMAHOLD` | Kama Holdings Limited | Cash | not published in Company Essentials |
| `KAMAHOLD` | Kama Holdings Limited | Debt | not published in Company Essentials |
| `KISSHT` | OnEMI Technology Solutions Limited | Net Profit | empty value |
| `M&M` | Mahindra & Mahindra Ltd | Company Essentials | no Finology ratio row (source rejects symbols containing &) |
| `M&MFIN` | Mahindra & Mahindra Financial Services Limited | Company Essentials | no Finology ratio row (source rejects symbols containing &) |
| `RTNINDIA` | RattanIndia Enterprises Limited | Enterprise Value | not published in Company Essentials |
| `RTNINDIA` | RattanIndia Enterprises Limited | Cash | not published in Company Essentials |
| `RTNINDIA` | RattanIndia Enterprises Limited | Debt | not published in Company Essentials |
| `SHUKRAPHAR` | Shukra Pharmaceuticals Limited | Company Essentials | no Finology ratio row |
| `TVSHLTD` | TVS Holdings Limited | Enterprise Value | not published in Company Essentials |
| `TVSHLTD` | TVS Holdings Limited | Cash | not published in Company Essentials |
| `TVSHLTD` | TVS Holdings Limited | Debt | not published in Company Essentials |

## Fundamentals

### Errors

None.

### Warnings

| Symbol | Name | Field | Problem |
|---|---|---|---|
| `ABB` | ABB India Limited | About | company description empty |
| `ABBOTINDIA` | Abbott India Limited | About | company description empty |
| `ABCAPITAL` | Aditya Birla Capital Limited | About | company description empty |
| `ADANIENSOL` | Adani Energy Solutions Limited | About | company description empty |
| `ADANIGREEN` | Adani Green Energy Limited | About | company description empty |
| `ADANIPOWER` | Adani Power Limited | About | company description empty |
| `ALKEM` | Alkem Laboratories Limited | About | company description empty |
| `AMBUJACEM` | Ambuja Cements Limited | About | company description empty |
| `APARINDS` | Apar Industries Limited | About | company description empty |
| `APLAPOLLO` | APL Apollo Tubes Limited | About | company description empty |
| `ARE&M` | Amara Raja Energy & Mobility Limited | ROE | no value from analyst metrics or Finology |
| `ARE&M` | Amara Raja Energy & Mobility Limited | ROCE | no value from analyst metrics or Finology |
| `ARE&M` | Amara Raja Energy & Mobility Limited | Promoter Holding | no value from analyst metrics or Finology |
| `ASHOKLEY` | Ashok Leyland Limited | About | company description empty |
| `ATHERENERG` | Ather Energy Limited | About | company description empty |
| `AUBANK` | AU Small Finance Bank Limited | About | company description empty |
| `AUROPHARMA` | Aurobindo Pharma Limited | About | company description empty |
| `BAJAJHFL` | Bajaj Housing Finance Limited | About | company description empty |
| `BAJAJHLDNG` | Bajaj Holdings & Investment Limited | About | company description empty |
| `BANKBARODA` | Bank of Baroda | About | company description empty |
| `BANKINDIA` | Bank of India | About | company description empty |
| `BEL` | Bharat Electronics Limited | About | company description empty |
| `BHARATFORG` | Bharat Forge Limited | About | company description empty |
| `BHARTIHEXA` | Bharti Hexacom Limited | About | company description empty |
| `BHEL` | Bharat Heavy Electricals Limited | About | company description empty |
| `BIOCON` | Biocon Limited | About | company description empty |
| `BOSCHLTD` | Bosch Limited | About | company description empty |
| `CANBK` | Canara Bank | About | company description empty |
| `CGPOWER` | CG Power and Industrial Solutions Limited | About | company description empty |
| `CHOLAFIN` | Cholamandalam Investment and Finance Company Limited | About | company description empty |
| `COFORGE` | Coforge Limited | About | company description empty |
| `COLPAL` | Colgate Palmolive (India) Limited | About | company description empty |
| `CUMMINSIND` | Cummins India Limited | About | company description empty |
| `DABUR` | Dabur India Limited | About | company description empty |
| `DIXON` | Dixon Technologies (India) Limited | About | company description empty |
| `DLF` | DLF Limited | About | company description empty |
| `DMART` | Avenue Supermarts Limited | About | company description empty |
| `DRAGARWQ` | Dr Agarwals Eye Hospital Limited | ROE | no value from analyst metrics or Finology |
| `DRAGARWQ` | Dr Agarwals Eye Hospital Limited | ROCE | no value from analyst metrics or Finology |
| `ELPROINTL` | Elpro International Limited | ROCE | no value from analyst metrics or Finology |
| `ENRIN` | Siemens Energy India Limited | About | company description empty |
| `ETERNAL` | ETERNAL LIMITED | About | company description empty |
| `FACT` | Fertilizers and Chemicals Travancore Limited | About | company description empty |
| `FEDERALBNK` | The Federal Bank Limited | About | company description empty |
| `FORTIS` | Fortis Healthcare Limited | About | company description empty |
| `GAIL` | GAIL (India) Limited | About | company description empty |
| `GICRE` | General Insurance Corporation of India | About | company description empty |
| `GLENMARK` | Glenmark Pharmaceuticals Limited | About | company description empty |
| `GMRAIRPORT` | GMR AIRPORTS LIMITED | About | company description empty |
| `GMRP&UI` | GMR Power and Urban Infra Limited | P/E | no value from analyst metrics or Finology |
| `GMRP&UI` | GMR Power and Urban Infra Limited | ROCE | no value from analyst metrics or Finology |
| `GODREJCP` | Godrej Consumer Products Limited | About | company description empty |
| `GODREJPROP` | Godrej Properties Limited | About | company description empty |
| `GROWW` | Billionbrains Garage Ventures Limited | About | company description empty |
| `GVT&D` | GE Vernova T&D India Limited | About | company description empty |
| `HAVELLS` | Havells India Limited | About | company description empty |
| `HDBFS` | HDB Financial Services Limited | About | company description empty |
| `HDFCAMC` | HDFC Asset Management Company Limited | About | company description empty |
| `HINDCOPPER` | Hindustan Copper Limited | About | company description empty |
| `HINDPETRO` | Hindustan Petroleum Corporation Limited | About | company description empty |
| `HINDZINC` | Hindustan Zinc Limited | About | company description empty |
| `HYUNDAI` | Hyundai Motor India Limited | About | company description empty |
| `ICICIAMC` | ICICI Prudential Asset Management Company Limited | About | company description empty |
| `ICICIGI` | ICICI Lombard General Insurance Company Limited | About | company description empty |
| `IDBI` | IDBI Bank Limited | About | company description empty |
| `IDFCFIRSTB` | IDFC First Bank Limited | About | company description empty |
| `INDHOTEL` | The Indian Hotels Company Limited | About | company description empty |
| `INDIANB` | Indian Bank | About | company description empty |
| `INDIGO` | InterGlobe Aviation Limited | About | company description empty |
| `INDUSTOWER` | Indus Towers Limited | About | company description empty |
| `INFY` | Infosys Ltd | About | company description empty |
| `IOC` | Indian Oil Corporation Limited | About | company description empty |
| `IRFC` | Indian Railway Finance Corporation Limited | About | company description empty |
| `J&KBANK` | The Jammu & Kashmir Bank Limited | ROCE | no value from analyst metrics or Finology |
| `JINDALSTEL` | JINDAL STEEL LIMITED | About | company description empty |
| `JIOFIN` | Jio Financial Services Limited | About | company description empty |
| `JSL` | Jindal Stainless Limited | About | company description empty |
| `JSWDULUX` | JSW Dulux Limited | About | company description empty |
| `JSWDULUX` | JSW Dulux Limited | Peers | no peer list |
| `JSWENERGY` | JSW Energy Limited | About | company description empty |
| `JSWINFRA` | JSW Infrastructure Limited | About | company description empty |
| `KALYANKJIL` | Kalyan Jewellers India Limited | About | company description empty |
| `LAURUSLABS` | Laurus Labs Limited | About | company description empty |
| `LENSKART` | Lenskart Solutions Limited | About | company description empty |
| `LGEINDIA` | LG Electronics India Limited | About | company description empty |
| `LICI` | Life Insurance Corporation Of India | About | company description empty |
| `LINDEINDIA` | Linde India Limited | About | company description empty |
| `LLOYDSME` | Lloyds Metals And Energy Limited | About | company description empty |
| `LODHA` | Lodha Developers Limited | About | company description empty |
| `LTF` | L&T Finance Limited | About | company description empty |
| `LTM` | LTM Limited | About | company description empty |
| `LUPIN` | Lupin Limited | About | company description empty |
| `M&MFIN` | Mahindra & Mahindra Financial Services Limited | About | company description empty |
| `MAHABANK` | Bank of Maharashtra | About | company description empty |
| `MANIPALHOS` | Manipal Health Enterprises Limited | About | company description empty |
| `MANKIND` | Mankind Pharma Limited | About | company description empty |
| `MARICO` | Marico Limited | About | company description empty |
| `MARUTI` | Maruti Suzuki India Ltd | About | company description empty |
| `MAXHEALTH` | Max Healthcare Institute Limited | About | company description empty |
| `MAZDOCK` | Mazagon Dock Shipbuilders Limited | About | company description empty |
| `MCX` | Multi Commodity Exchange of India Limited | About | company description empty |
| `MEESHO` | Meesho Limited | About | company description empty |
| `MOTHERSON` | Samvardhana Motherson International Limited | About | company description empty |
| `MOTILALOFS` | Motilal Oswal Financial Services Limited | About | company description empty |
| `MRF` | MRF Limited | About | company description empty |
| `MUTHOOTFIN` | Muthoot Finance Limited | About | company description empty |
| `NAM-INDIA` | Nippon Life India Asset Management Limited | About | company description empty |
| `NATIONALUM` | National Aluminium Company Limited | About | company description empty |
| `NAUKRI` | Info Edge (India) Limited | About | company description empty |
| `NHPC` | NHPC Limited | About | company description empty |
| `NMDC` | NMDC Limited | About | company description empty |
| `NTPCGREEN` | NTPC Green Energy Limited | About | company description empty |
| `NYKAA` | FSN E-Commerce Ventures Limited | About | company description empty |
| `OBEROIRLTY` | Oberoi Realty Limited | About | company description empty |
| `OFSS` | Oracle Financial Services Software Limited | About | company description empty |
| `OIL` | Oil India Limited | About | company description empty |
| `PAYTM` | One 97 Communications Limited | About | company description empty |
| `PERSISTENT` | Persistent Systems Limited | About | company description empty |
| `PFC` | Power Finance Corporation Limited | About | company description empty |
| `PHOENIXLTD` | The Phoenix Mills Limited | About | company description empty |
| `PIDILITIND` | Pidilite Industries Limited | About | company description empty |
| `PIRAMALFIN` | Piramal Finance Limited | About | company description empty |
| `PNB` | Punjab National Bank | About | company description empty |
| `POLICYBZR` | PB Fintech Limited | About | company description empty |
| `POLYCAB` | Polycab India Limited | About | company description empty |
| `POWERGRID` | Power Grid Corp of India | About | company description empty |
| `POWERINDIA` | Hitachi Energy India Limited | About | company description empty |
| `PRESTIGE` | Prestige Estates Projects Limited | About | company description empty |
| `RBLBANK` | RBL Bank Limited | About | company description empty |
| `RECLTD` | REC Limited | About | company description empty |
| `SAIL` | Steel Authority of India Limited | About | company description empty |
| `SBICARD` | SBI Cards and Payment Services Limited | About | company description empty |
| `SBIFUNDS` | SBI Funds Management Limited | About | company description empty |
| `SCHAEFFLER` | Schaeffler India Limited | About | company description empty |
| `SHREECEM` | SHREE CEMENT LIMITED | About | company description empty |
| `SHRIRAMFIN` | Shriram Finance Limited | About | company description empty |
| `SHUKRAPHAR` | Shukra Pharmaceuticals Limited | ROCE | no value from analyst metrics or Finology |
| `SIEMENS` | Siemens Limited | About | company description empty |
| `SOLARINDS` | Solar Industries India Limited | About | company description empty |
| `SRF` | SRF Limited | About | company description empty |
| `SUNDARMFIN` | Sundaram Finance Limited | About | company description empty |
| `SUZLON` | Suzlon Energy Limited | About | company description empty |
| `SWIGGY` | Swiggy Limited | About | company description empty |
| `TATACAP` | Tata Capital Limited | About | company description empty |
| `TATACOMM` | Tata Communications Limited | About | company description empty |
| `TATAMOTORS` | Tata Motors Ltd | About | company description empty |
| `TATAMOTORS` | Tata Motors Ltd | Peers | no peer list |
| `TIINDIA` | Tube Investments of India Limited | About | company description empty |
| `TITAN` | Titan Company Ltd | About | company description empty |
| `TMCV` | Tata Motors Limited | About | company description empty |
| `TMPV` | Tata Motors Passenger Vehicles Limited | About | company description empty |
| `TORNTPHARM` | Torrent Pharmaceuticals Limited | About | company description empty |
| `TORNTPOWER` | Torrent Power Limited | About | company description empty |
| `TRENT` | Trent Limited | About | company description empty |
| `TVSMOTOR` | TVS Motor Company Limited | About | company description empty |
| `UNIONBANK` | Union Bank of India | About | company description empty |
| `UNITDSPR` | United Spirits Limited | About | company description empty |
| `UNOMINDA` | UNO Minda Limited | About | company description empty |
| `UPL` | UPL Limited | About | company description empty |
| `VAML` | Vedanta Aluminium Metal Limited | About | company description empty |
| `VBL` | Varun Beverages Limited | About | company description empty |
| `VEDL` | Vedanta Limited | About | company description empty |
| `VOLTAS` | VOLTAS | About | company description empty |
| `WELCORP` | Welspun Corp Limited | About | company description empty |
| `YESBANK` | Yes Bank Limited | About | company description empty |
| `ZYDUSLIFE` | Zydus Lifesciences Limited | About | company description empty |

## Ownership

| Symbol | Name | Field | Problem |
|---|---|---|---|
| `COFORGE` | Coforge Limited | Promoter holding | empty value |
| `CROMPTON` | Crompton Greaves Consumer Electricals Limited | Promoter holding | empty value |
| `DELHIVERY` | Delhivery Limited | Promoter holding | empty value |
| `FEDERALBNK` | The Federal Bank Limited | Promoter holding | empty value |
| `INDGN` | Indegene Limited | Promoter holding | empty value |
| `IXIGO` | Le Travenues Technology Limited | Promoter holding | empty value |
| `PINELABS` | Pine Labs Limited | Promoter holding | empty value |
| `POLICYBZR` | PB Fintech Limited | Promoter holding | empty value |
| `SWIGGY` | Swiggy Limited | Promoter holding | empty value |

## Artifact issues

None.

## Coverage gap symbols

These areas legitimately have no row for every symbol. First 40 missing symbols per area; the full lists are in the JSON report.

| Area | Missing | First symbols |
|---|---:|---|
| Key ratios | 9 | `ARE&M`, `DRAGARWQ`, `ELPROINTL`, `GMRP&UI`, `GVT&D`, `J&KBANK`, `M&M`, `M&MFIN`, `SHUKRAPHAR` |
| Shareholding | 870 | `INDUSINDBK`, `TATAMOTORS`, `POWERINDIA`, `PFC`, `SBIFUNDS`, `TMPV`, `IRFC`, `PAYTM`, `OFSS`, `LLOYDSME`, `ASHOKLEY`, `GODREJCP`, `MCX`, `RECLTD`, `BHARTIHEXA`, `LTF`, `NAM-INDIA`, `NMDC`, `ICICIGI`, `APARINDS`, `YESBANK`, `BAJAJHFL`, `GLENMARK`, `WELCORP`, `NATIONALUM`, `ICICIPRULI`, `DABUR`, `RBLBANK`, `IOB`, `SBICARD`, `MOTILALOFS`, `SUZLON`, `ATHERENERG`, `ALKEM`, `JSL`, `APLAPOLLO`, `RADICO`, `HDBFS`, `PIRAMALFIN`, `ABBOTINDIA` |
| Company news | 1010 | `NAM-INDIA`, `SRF`, `NTPCGREEN`, `NMDC`, `IDFCFIRSTB`, `HINDPETRO`, `WAAREEENER`, `ICICIGI`, `APARINDS`, `HAVELLS`, `UNOMINDA`, `YESBANK`, `BAJAJHFL`, `GLENMARK`, `FORTIS`, `ASTERDM`, `WELCORP`, `NATIONALUM`, `ICICIPRULI`, `PRESTIGE`, `PHOENIXLTD`, `VOLTAS`, `ATGL`, `OBEROIRLTY`, `DABUR`, `MAHABANK`, `RBLBANK`, `IOB`, `BANKINDIA`, `BIOCON`, `TORNTPOWER`, `SBICARD`, `MOTILALOFS`, `KALYANKJIL`, `SUZLON`, `ATHERENERG`, `ALKEM`, `SCHAEFFLER`, `GICRE`, `JSL` |
| Financial statements | 707 | `ITC`, `KOTAKBANK`, `NESTLEIND`, `NTPC`, `SBILIFE`, `SUNPHARMA`, `TATAMOTORS`, `TATASTEEL`, `TCS`, `WIPRO`, `WAAREEENER`, `ASTERDM`, `ICICIPRULI`, `ATGL`, `IOB`, `RADICO`, `COROMANDEL`, `ANTHEM`, `MFSL`, `FLUOROCHEM`, `SONACOMS`, `IPCALAB`, `GLAXO`, `BERGEPAINT`, `GLAND`, `VMM`, `INDOMIM`, `BDL`, `CPPLUS`, `360ONE`, `KEI`, `PREMIERENE`, `NAVINFLUOR`, `AJANTPHARM`, `MPHASIS`, `SUPREMEIND`, `AIIL`, `AEGISLOG`, `BALKRISIND`, `THERMAX` |
| Sparklines | 1108 | `LICI`, `ADANIPOWER`, `ETERNAL`, `HINDZINC`, `SHRIRAMFIN`, `DMART`, `ADANIGREEN`, `SOLARINDS`, `TVSMOTOR`, `INDIGO`, `IOC`, `TORNTPHARM`, `HYUNDAI`, `MOTHERSON`, `ADANIENSOL`, `VAML`, `TMCV`, `DLF`, `PIDILITIND`, `ABB`, `TATACAP`, `CHOLAFIN`, `JIOFIN`, `ICICIAMC`, `TRENT`, `BHEL`, `BOSCHLTD`, `CGPOWER`, `SIEMENS`, `CUMMINSIND`, `UNIONBANK`, `POWERINDIA`, `VBL`, `PNB`, `LTM`, `POLYCAB`, `BAJAJHLDNG`, `GROWW`, `BANKBARODA`, `BEL` |
| Documents | 0 | - |
| Dependencies | 705 | `TATAMOTORS`, `TRITURBINE`, `TBOTEK`, `ECLERX`, `FSL`, `OLAELEC`, `CMPDI`, `CHOICEIN`, `PARADEEP`, `J&KBANK`, `EMAMILTD`, `LTFOODS`, `ARVIND`, `SHAILY`, `ENGINERSIN`, `SYNGENE`, `KANSAINER`, `BHARATCOAL`, `AEQUS`, `SPLPETRO`, `HONASA`, `FIVESTAR`, `CARTRADE`, `KPITTECH`, `ABREL`, `ARE&M`, `AVALON`, `USHAMART`, `MARKSANS`, `MAHSCOOTER`, `SUDEEPPHRM`, `CCL`, `BALRAMCHIN`, `CROMPTON`, `JNPR`, `INGERRAND`, `NIVABUPA`, `NATCOPHARM`, `ATLANTAELE`, `KIRLOSBROS` |
| Concalls | 954 | `IRCTC`, `TATAMOTORS`, `POWERINDIA`, `IRFC`, `BHARTIHEXA`, `ICICIGI`, `ICICIPRULI`, `VOLTAS`, `SBICARD`, `SUZLON`, `APLAPOLLO`, `BDL`, `CPPLUS`, `360ONE`, `KEI`, `PREMIERENE`, `NAVINFLUOR`, `AJANTPHARM`, `MPHASIS`, `SUPREMEIND`, `AIIL`, `AEGISLOG`, `BALKRISIND`, `THERMAX`, `RVNL`, `PETRONET`, `STLTECH`, `COCHINSHIP`, `ASTRAL`, `PAGEIND`, `POONAWALLA`, `AIAENG`, `KPRMILL`, `NH`, `JKCEMENT`, `GODREJIND`, `CONCOR`, `ENDURANCE`, `MEDANTA`, `HFCL` |
