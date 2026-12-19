# Hourly data quality report

Generated: 2026-12-19T13:54:13.573Z
Artifact root: `/home/runner/work/trading_algo/trading_algo/published/frontend/public`
Universe: **1398** stocks

## Summary

- Errors: **0**
- Warnings: **981**
- Stocks with at least one issue: **428**

### Coverage

| Area | Present | Expected | Coverage | Note |
|---|---:|---:|---:|---|
| Key ratios (Finology row) | 1205 | 1469 | 82% | Every row carries Company Essentials and ratio cards. |
| Company Essentials | 1205 | 1469 | 82% | - |
| Shareholding | 290 | 1398 | 21% | Quarterly promoter/FII/DII rows. |
| Company news | 122 | 1398 | 9% | Per-stock Google News RSS rows. |
| Financial statements | 576 | 1398 | 41% | Nightly analysis; on-demand /api/funda can fill gaps. |
| Sparklines | 52 | 1398 | 4% | - |
| Dependencies | 5138 | 4823 | 107% | Only companies with a disclosed supply-chain table have a row. |
| Concalls | 693 | 5221 | 13% | Only companies with a readable concall have a row. |
| Company documents | 1139 | 1398 | 81% | - |

### Artifact freshness

- analysis.json: 2026-12-18T23:55:32.581Z (14h old)
- finology-ratios.json: 2026-12-18T22:34:51.046Z (15.3h old)
- shareholding.json: 2026-12-06T12:04:52.375Z (313.8h old)
- news.json: 2026-12-18T18:54:08.088Z (19h old)
- dependencies.json: 2026-12-17T14:12:38.018Z (47.7h old)
- concalls.json: 2026-12-19T13:15:53.963Z (0.6h old)

### Field hotspots

| Area | Field | Severity | Count |
|---|---|---|---:|
| Key ratios | Company Essentials | warning | 264 |
| Fundamentals | Peers | warning | 262 |
| Fundamentals | About | warning | 147 |
| Fundamentals | ROCE | warning | 121 |
| Fundamentals | P/E | warning | 58 |
| Fundamentals | ROE | warning | 48 |
| Fundamentals | Promoter Holding | warning | 22 |
| Fundamentals | Market Cap | warning | 16 |
| Ownership | Promoter holding | warning | 14 |
| Fundamentals | P/B | warning | 10 |
| Fundamentals | Book Value (TTM) | warning | 3 |
| Key ratios | Cash | warning | 3 |
| Key ratios | Debt | warning | 3 |
| Key ratios | Enterprise Value | warning | 3 |
| Key ratios | Net Profit | warning | 3 |
| Fundamentals | EPS (TTM) | warning | 2 |
| Coverage | dependencies.json | warning | 1 |
| Coverage | shareholding.json | warning | 1 |

## Most affected stocks

| Symbol | Name | Errors | Warnings | Areas |
|---|---|---:|---:|---|
| `ENNATURE` | Ennature Bio Pharma Limited | 0 | 8 | Key ratios, Fundamentals |
| `ARCL` | ARCL Organics Limited | 0 | 6 | Key ratios, Fundamentals |
| `EDELALTS` | EAAA India Alternatives Limited | 0 | 6 | Key ratios, Fundamentals |
| `GSPLTRANS` | GSPL Transmission Limited | 0 | 6 | Key ratios, Fundamentals |
| `SHIVACEM` | Shiva Cement Limited | 0 | 6 | Key ratios, Fundamentals |
| `AMAL` | Amal Limited | 0 | 5 | Key ratios, Fundamentals |
| `ARCIL` | Asset Reconstruction Company (India) Limited | 0 | 5 | Key ratios, Fundamentals |
| `ATOMBERG` | Atomberg Technologies Limited | 0 | 5 | Key ratios, Fundamentals |
| `ESFL` | Essen Speciality Films Limited | 0 | 5 | Key ratios, Fundamentals |
| `HTEL` | Hy-Tech Engineers Limited | 0 | 5 | Key ratios, Fundamentals |
| `MPIMANIPAL` | Manipal Payment and Identity Solutions Limited | 0 | 5 | Key ratios, Fundamentals |
| `PRANAV` | Pranav Constructions Limited | 0 | 5 | Key ratios, Fundamentals |
| `SAMBANDAM` | Sambandam Spinning Mills Limited | 0 | 5 | Key ratios, Fundamentals |
| `TIERAMET` | Tieramet Limited | 0 | 5 | Key ratios, Fundamentals |
| `TRIVENIPT` | Triveni Power Transmission Limited | 0 | 5 | Key ratios, Fundamentals |
| `VEEGALAND` | Veegaland Developers Limited | 0 | 5 | Key ratios, Fundamentals |
| `ZETWERK` | Zetwerk Manufacturing Businesses Limited | 0 | 5 | Key ratios, Fundamentals |
| `ADROITIND` | Adroit Industries (India) Limited | 0 | 4 | Key ratios, Fundamentals |
| `ALFREDHE` | Alfred Herbert India Limited | 0 | 4 | Key ratios, Fundamentals |
| `ANDREWYU` | Andrew Yule & Company Limited | 0 | 4 | Key ratios, Fundamentals |
| `ANSALBU` | Ansal Buildwell Limited | 0 | 4 | Key ratios, Fundamentals |
| `AONESTEELS` | A-One Steels India Limited | 0 | 4 | Key ratios, Fundamentals |
| `BAHETI` | Baheti Recycling Industries Limited | 0 | 4 | Key ratios, Fundamentals |
| `BCSSL` | Bombay Coated and Special Steels Limited | 0 | 4 | Key ratios, Fundamentals |
| `BONFIG` | Bonfiglioli Transmissions Limited | 0 | 4 | Key ratios, Fundamentals |
| `BRIGHTOUTD` | Bright Outdoor Media Limited | 0 | 4 | Key ratios, Fundamentals |
| `DEEPA` | Deepa Jewellers Limited | 0 | 4 | Key ratios, Fundamentals |
| `EBIX` | EBIX Limited | 0 | 4 | Key ratios, Fundamentals |
| `ELEVATE` | Elevate Campuses Limited | 0 | 4 | Key ratios, Fundamentals |
| `FUSIONCX` | Fusion CX Limited | 0 | 4 | Key ratios, Fundamentals |
| `GERMAN` | German Green Steel and Power Limited | 0 | 4 | Key ratios, Fundamentals |
| `GLASSWALL` | Glass Wall Systems (India) Limited | 0 | 4 | Key ratios, Fundamentals |
| `HEGRAPHITE` | HEG Limited | 0 | 4 | Key ratios, Fundamentals |
| `INDTONER` | Indian Toners & Developers Limited | 0 | 4 | Key ratios, Fundamentals |
| `ISTLTD` | I S T Limited | 0 | 4 | Key ratios, Fundamentals |
| `JKSHAH` | J.K.Shah Commerce Education Limited | 0 | 4 | Key ratios, Fundamentals |
| `JPL` | Jio Platforms Limited | 0 | 4 | Key ratios, Fundamentals |
| `JSIPL` | Jindal Supreme (India) Limited | 0 | 4 | Key ratios, Fundamentals |
| `KANCOTEA` | Kanco Tea & Industries Limited | 0 | 4 | Key ratios, Fundamentals |
| `KANOHAR` | Kanohar Electricals Limited | 0 | 4 | Key ratios, Fundamentals |

## Key ratios

### Errors

None.

### Warnings

| Symbol | Name | Field | Problem |
|---|---|---|---|
| `AASTHA` | Aastha Spintex Limited | Company Essentials | no Finology ratio row |
| `ACEVECTOR` | AceVector Limited | Company Essentials | no Finology ratio row |
| `ACGL` | Automobile Corporation of Goa Limited | Company Essentials | no Finology ratio row |
| `ADDIND` | Addi Industries Limited | Company Essentials | no Finology ratio row |
| `ADROITIND` | Adroit Industries (India) Limited | Company Essentials | no Finology ratio row |
| `ADVIKCA` | Advik Capital Limited | Company Essentials | no Finology ratio row |
| `AGL` | Allcargo Global Limited | Company Essentials | no Finology ratio row |
| `AGOL` | Ashapuri Gold Ornament Limited | Company Essentials | no Finology ratio row |
| `ALFREDHE` | Alfred Herbert India Limited | Company Essentials | no Finology ratio row |
| `ALPINETEX` | Alpine Texworld Limited | Company Essentials | no Finology ratio row |
| `ALUFLUOR` | Alufluoride Limited | Company Essentials | no Finology ratio row |
| `AMAL` | Amal Limited | Company Essentials | no Finology ratio row |
| `AMARJOTHI` | Amarjothi Spinning Mills Limited | Company Essentials | no Finology ratio row |
| `ANDREWYU` | Andrew Yule & Company Limited | Company Essentials | no Finology ratio row |
| `ANNAPURNA` | Annapurna Swadisht Limited | Company Essentials | no Finology ratio row |
| `ANNU` | Annu Projects Limited | Company Essentials | no Finology ratio row |
| `ANSALBU` | Ansal Buildwell Limited | Company Essentials | no Finology ratio row |
| `AONESTEELS` | A-One Steels India Limited | Company Essentials | no Finology ratio row |
| `APOORVA` | Apoorva Leasing Finance and Investment Company Limited | Company Essentials | no Finology ratio row |
| `ARCIL` | Asset Reconstruction Company (India) Limited | Company Essentials | no Finology ratio row |
| `ARCL` | ARCL Organics Limited | Company Essentials | no Finology ratio row |
| `ARDEE` | Ardee Industries Limited | Company Essentials | no Finology ratio row |
| `ARE&M` | Amara Raja Energy & Mobility Limited | Company Essentials | no Finology ratio row (source rejects symbols containing &) |
| `ARHAM` | Arham Technologies Limited | Company Essentials | no Finology ratio row |
| `ARMEE` | ArMee Infotech Limited | Company Essentials | no Finology ratio row |
| `ARYAMAN` | Aryaman Financial Services Limited | Company Essentials | no Finology ratio row |
| `ASIANTNE` | Asian Tea & Exports Limited | Company Essentials | no Finology ratio row |
| `ASSAMENT` | Assam Entrade Limited | Company Essentials | no Finology ratio row |
| `ATOMBERG` | Atomberg Technologies Limited | Company Essentials | no Finology ratio row |
| `AUSTENG` | Austin Engineering Company Limited | Company Essentials | no Finology ratio row |
| `AVANCE` | Avance Technologies Limited | Company Essentials | no Finology ratio row |
| `AXTEL` | Axtel Industries Limited | Company Essentials | no Finology ratio row |
| `AZADIND` | Azad India Mobility Limited | Company Essentials | no Finology ratio row |
| `BAHETI` | Baheti Recycling Industries Limited | Company Essentials | no Finology ratio row |
| `BCSSL` | Bombay Coated and Special Steels Limited | Company Essentials | no Finology ratio row |
| `BELDING` | Belding India Limited | Company Essentials | no Finology ratio row |
| `BENARAS` | Benares Hotels Limited | Company Essentials | no Finology ratio row |
| `BLSPOLY` | BLS Polymers Limited | Company Essentials | no Finology ratio row |
| `BLUECLOUDS` | Blue Cloud Softech Solutions Limited | Company Essentials | no Finology ratio row |
| `BONFIG` | Bonfiglioli Transmissions Limited | Company Essentials | no Finology ratio row |
| `BPLPHARMA` | Bharat Parenterals Limited | Company Essentials | no Finology ratio row |
| `BRAHMINFRA` | Brahmaputra Infrastructure Limited | Company Essentials | no Finology ratio row |
| `BRAHMVIRAT` | BRAHM VIRAT INDUSTRIES CORPORATION LIMITED | Company Essentials | no Finology ratio row |
| `BRIGHTBR` | Bright Brothers Limited | Company Essentials | no Finology ratio row |
| `BRIGHTOUTD` | Bright Outdoor Media Limited | Company Essentials | no Finology ratio row |
| `CFEL` | Confidence Futuristic Energetech Limited | Company Essentials | no Finology ratio row |
| `CGVAK` | CG Vak Software & Exports Limited | Company Essentials | no Finology ratio row |
| `CHEMCRUX` | Chemcrux Enterprises Limited | Company Essentials | no Finology ratio row |
| `COMPEAU` | Competent Automobiles Company Limited | Company Essentials | no Finology ratio row |
| `CPL` | Captain Polyplast Limited | Company Essentials | no Finology ratio row |
| `CRAVATEX` | Cravatex Limited | Company Essentials | no Finology ratio row |
| `CRSL` | Cressanda Railway Solutions Limited | Company Essentials | no Finology ratio row |
| `CRYSTALCP` | Crystal Crop Protection Limited | Company Essentials | no Finology ratio row |
| `CSM` | CSM Technologies Limited | Company Essentials | no Finology ratio row |
| `DEEP` | Deep Polymers Limited | Company Essentials | no Finology ratio row |
| `DEEPA` | Deepa Jewellers Limited | Company Essentials | no Finology ratio row |
| `DHABRIYA` | Dhabriya Polywood Limited | Company Essentials | no Finology ratio row |
| `DHATRE` | Dhatre Udyog Limited | Company Essentials | no Finology ratio row |
| `DOLLEX` | Dollex Agrotech Limited | Company Essentials | no Finology ratio row |
| `DRAGARWQ` | Dr Agarwals Eye Hospital Limited | Company Essentials | no Finology ratio row |
| `EASTWEST` | East West Freight Carriers Limited | Company Essentials | no Finology ratio row |
| `EBIX` | EBIX Limited | Company Essentials | no Finology ratio row |
| `ECORECO` | Eco Recycling Limited | Company Essentials | no Finology ratio row |
| `EDELALTS` | EAAA India Alternatives Limited | Company Essentials | no Finology ratio row |
| `EKI` | EKI Energy Services Limited | Company Essentials | no Finology ratio row |
| `ELEVATE` | Elevate Campuses Limited | Company Essentials | no Finology ratio row |
| `ELPROINTL` | Elpro International Limited | Company Essentials | no Finology ratio row |
| `EMPIND` | Empire Industries Limited | Company Essentials | no Finology ratio row |
| `ENCUBE` | Encube Ethicals Limited | Company Essentials | no Finology ratio row |
| `ENKEIWHEL` | Enkei Wheels (India) Limited | Company Essentials | no Finology ratio row |
| `ENNATURE` | Ennature Bio Pharma Limited | Company Essentials | no Finology ratio row |
| `ESFL` | Essen Speciality Films Limited | Company Essentials | no Finology ratio row |
| `FERMENTA` | Fermenta Biotech Limited | Company Essentials | no Finology ratio row |
| `FIBE` | Social Worth Technologies Limited | Company Essentials | no Finology ratio row |
| `FOODLINK` | Foodlink F&B Holdings (India) Limited | Company Essentials | no Finology ratio row |
| `FUSIONCX` | Fusion CX Limited | Company Essentials | no Finology ratio row |
| `GERMAN` | German Green Steel and Power Limited | Company Essentials | no Finology ratio row |
| `GKB` | GKB Ophthalmics Limited | Company Essentials | no Finology ratio row |
| `GLASSWALL` | Glass Wall Systems (India) Limited | Company Essentials | no Finology ratio row |
| `GMRP&UI` | GMR Power and Urban Infra Limited | Company Essentials | no Finology ratio row (source rejects symbols containing &) |
| `GSPLTRANS` | GSPL Transmission Limited | Company Essentials | no Finology ratio row |
| `GUJVICTORY` | Gujarat Victory Forgings Limited | Company Essentials | no Finology ratio row |
| `GVT&D` | GE Vernova T&D India Limited | Company Essentials | no Finology ratio row (source rejects symbols containing &) |
| `GYFTR` | Gyftr Limited | Company Essentials | no Finology ratio row |
| `HAMPTON` | Hampton Sky Realty Limited | Company Essentials | no Finology ratio row |
| `HAZOOR` | Hazoor Multi Projects Limited | Company Essentials | no Finology ratio row |
| `HBPOR` | HB Portfolio Limited | Company Essentials | no Finology ratio row |
| `HDBFS` | HDB Financial Services Limited | Net Profit | empty value |
| `HDFIRE` | HD Fire Protect Limited | Company Essentials | no Finology ratio row |
| `HEGRAPHITE` | HEG Limited | Company Essentials | no Finology ratio row |
| `HEROMOTORS` | Hero Motors Limited | Company Essentials | no Finology ratio row |
| `HINDADH` | Hindustan Adhesives Limited | Company Essentials | no Finology ratio row |
| `HINDALUMI` | Hind Aluminium Industries Limited | Company Essentials | no Finology ratio row |
| `HRYNSHP` | Hariyana Ship Breakers Limited | Company Essentials | no Finology ratio row |
| `HTEL` | Hy-Tech Engineers Limited | Company Essentials | no Finology ratio row |
| `ICICIAMC` | ICICI Prudential Asset Management Company Limited | Net Profit | empty value |
| `IGLSPIRITS` | IGL Spirits Limited | Company Essentials | no Finology ratio row |
| `IIRM` | IIRM Holdings India Limited | Company Essentials | no Finology ratio row |
| `INCRDFIN` | InCred Holdings Limited | Company Essentials | no Finology ratio row |
| `INDOKEM` | Indokem Limited | Company Essentials | no Finology ratio row |
| `INDTONER` | Indian Toners & Developers Limited | Company Essentials | no Finology ratio row |
| `INFINIUM` | Infinium Pharmachem Limited | Company Essentials | no Finology ratio row |
| `INTEGRIS` | Integris Medtech Limited | Company Essentials | no Finology ratio row |
| `IPRINGLTD` | IP Rings Limited | Company Essentials | no Finology ratio row |
| `ISTLTD` | I S T Limited | Company Essentials | no Finology ratio row |
| `ITL` | ITL Industries Limited | Company Essentials | no Finology ratio row |
| `J&KBANK` | The Jammu & Kashmir Bank Limited | Company Essentials | no Finology ratio row (source rejects symbols containing &) |
| `JENBURPH` | Jenburkt Pharmaceuticals Limited | Company Essentials | no Finology ratio row |
| `JKSHAH` | J.K.Shah Commerce Education Limited | Company Essentials | no Finology ratio row |
| `JPL` | Jio Platforms Limited | Company Essentials | no Finology ratio row |
| `JSIPL` | Jindal Supreme (India) Limited | Company Essentials | no Finology ratio row |
| `JYOTIRES` | Jyoti Resins & Adhesives Limited | Company Essentials | no Finology ratio row |
| `KAMAHOLD` | Kama Holdings Limited | Enterprise Value | not published in Company Essentials |
| `KAMAHOLD` | Kama Holdings Limited | Cash | not published in Company Essentials |
| `KAMAHOLD` | Kama Holdings Limited | Debt | not published in Company Essentials |
| `KAMANWALA` | Kamanwala Housing Construction Limited | Company Essentials | no Finology ratio row |
| `KANCOTEA` | Kanco Tea & Industries Limited | Company Essentials | no Finology ratio row |
| `KANOHAR` | Kanohar Electricals Limited | Company Essentials | no Finology ratio row |
| `KARAMTARA` | Karamtara Engineering Limited | Company Essentials | no Finology ratio row |
| `KDGREEN` | KD Green Industries Limited | Company Essentials | no Finology ratio row |
| `KHAZANCHI` | Khazanchi Jewellers Limited | Company Essentials | no Finology ratio row |
| `KISSHT` | OnEMI Technology Solutions Limited | Net Profit | empty value |
| `KJMCFIN` | KJMC Financial Services Limited | Company Essentials | no Finology ratio row |
| `KSE` | KSE Limited | Company Essentials | no Finology ratio row |
| `LADDERUP` | Ladderup Finance Limited | Company Essentials | no Finology ratio row |
| `LAKSHMIMIL` | Lakshmi Mills Company Limited | Company Essentials | no Finology ratio row |
| `LALBABA` | Lalbaba Engineering Limited | Company Essentials | no Finology ratio row |
| `LANCER` | Lancer Container Lines Limited | Company Essentials | no Finology ratio row |
| `LCCPROJECT` | LCC Projects Limited | Company Essentials | no Finology ratio row |
| `LEENEE` | Lee & Nee Softwares Exports Limited | Company Essentials | no Finology ratio row |
| `LKPSEC` | LKP Securities Limited | Company Essentials | no Finology ratio row |
| `LOTUSCHO` | Lotus Chocolate Company Limited | Company Essentials | no Finology ratio row |
| `M&M` | Mahindra & Mahindra Ltd | Company Essentials | no Finology ratio row (source rejects symbols containing &) |
| `M&MFIN` | Mahindra & Mahindra Financial Services Limited | Company Essentials | no Finology ratio row (source rejects symbols containing &) |
| `MAFATIND` | Mafatlal Industries Limited | Company Essentials | no Finology ratio row |
| `MAHACOAL` | Mahanadi Coalfields Limited | Company Essentials | no Finology ratio row |
| `MAKERSL` | Makers Laboratories Limited | Company Essentials | no Finology ratio row |
| `MANIKA` | Manika Plastech Limited | Company Essentials | no Finology ratio row |
| `MATANGI` | Matangi Rubber Limited | Company Essentials | no Finology ratio row |
| `MEDICAPQ` | Medi Caps Limited | Company Essentials | no Finology ratio row |
| `MEHTAHITEC` | Mehta Hitech Industries Limited | Company Essentials | no Finology ratio row |
| `MIIL` | Meghna Infracon Infrastructure Limited | Company Essentials | no Finology ratio row |
| `MILEGEARS` | Milestone Gears Limited | Company Essentials | no Finology ratio row |
| `MINALIND` | Minal Industries Limited | Company Essentials | no Finology ratio row |
| `MITSU` | Mitsu Chem Plast Limited | Company Essentials | no Finology ratio row |
| `MKEXIM` | M.K. Exim (India) Limited | Company Essentials | no Finology ratio row |
| `MKJEWELS` | M. K. Sons Fine Jewels Limited | Company Essentials | no Finology ratio row |
| `MLKFOOD` | Milkfood Limited | Company Essentials | no Finology ratio row |
| `MOHITE` | Mohite Industries Limited | Company Essentials | no Finology ratio row |
| `MOMSBELIEF` | Rays of Belief Limited | Company Essentials | no Finology ratio row |
| `MONEYVIEW` | Moneyview Limited | Company Essentials | no Finology ratio row |
| `MONOMARK` | Monomark Engineering (India) Limited | Company Essentials | no Finology ratio row |
| `MPDL` | MPDL Limited | Company Essentials | no Finology ratio row |
| `MPIMANIPAL` | Manipal Payment and Identity Solutions Limited | Company Essentials | no Finology ratio row |
| `MSL` | Mangalam Seeds Limited | Company Essentials | no Finology ratio row |
| `MUKESHB` | Mukesh Babu Financial Services Limited | Company Essentials | no Finology ratio row |
| `MYSORPETRO` | Mysore Petro Chemicals Limited | Company Essentials | no Finology ratio row |
| `NICCOPAR` | Nicco Parks & Resorts Limited | Company Essentials | no Finology ratio row |
| `NITYAS` | Nityas Gems and Jewellery Limited | Company Essentials | no Finology ratio row |
| `NTCIND` | NTC Industries Limited | Company Essentials | no Finology ratio row |
| `ODYCORP` | Odyssey Corporation Limited | Company Essentials | no Finology ratio row |
| `OLIL` | Oneclick Logistics India Limited | Company Essentials | no Finology ratio row |
| `ONEGLOBAL` | One Global Service Provider Limited | Company Essentials | no Finology ratio row |
| `ONIXSOLAR` | Onix Solar Energy Limited | Company Essentials | no Finology ratio row |
| `OPTIFIN` | Optimus Finance Limited | Company Essentials | no Finology ratio row |
| `ORIENTCABL` | Orient Cables (India) Limited | Company Essentials | no Finology ratio row |
| `ORIRAIL` | Oriental Rail Infrastructure Limited | Company Essentials | no Finology ratio row |
| `PACIFICI` | Pacific Industries Limited | Company Essentials | no Finology ratio row |
| `PANCHMAHQ` | Panchmahal Steel Limited | Company Essentials | no Finology ratio row |
| `PANORAMA` | Panorama Studios International Limited | Company Essentials | no Finology ratio row |
| `PARASHLTH` | Paras Healthcare Limited | Company Essentials | no Finology ratio row |
| `PARIN` | Parin Enterprises Limited | Company Essentials | no Finology ratio row |
| `PARNAXLAB` | Parnax Lab Limited | Company Essentials | no Finology ratio row |
| `PBMPOLY` | PBM Polytex Limited | Company Essentials | no Finology ratio row |
| `PERMAGN` | Permanent Magnets Limited | Company Essentials | no Finology ratio row |
| `PHOENXINTL` | Phoenix International Limited | Company Essentials | no Finology ratio row |
| `POEL` | POCL Enterprises Limited | Company Essentials | no Finology ratio row |
| `POLYSPIN` | Polyspin Exports Limited | Company Essentials | no Finology ratio row |
| `PRANAV` | Pranav Constructions Limited | Company Essentials | no Finology ratio row |
| `PRASOLCHEM` | Prasol Chemicals Limited | Company Essentials | no Finology ratio row |
| `PRIORITY` | Priority Jewels Limited | Company Essentials | no Finology ratio row |
| `PRISMOYO` | Oravel Stays Limited | Company Essentials | no Finology ratio row |
| `PRISMX` | Prismx Global Ventures Limited | Company Essentials | no Finology ratio row |
| `RAMBHAJO` | Advit Jewels Limited | Company Essentials | no Finology ratio row |
| `RENTOMOJO` | Rentomojo Limited | Company Essentials | no Finology ratio row |
| `RIR` | RIR Power Electronics Limited | Company Essentials | no Finology ratio row |
| `RRECL` | RDB Real Estate Constructions Limited | Company Essentials | no Finology ratio row |
| `RTNINDIA` | RattanIndia Enterprises Limited | Enterprise Value | not published in Company Essentials |
| `RTNINDIA` | RattanIndia Enterprises Limited | Cash | not published in Company Essentials |
| `RTNINDIA` | RattanIndia Enterprises Limited | Debt | not published in Company Essentials |
| `RTSPOWR` | RTS Power Corporation Limited | Company Essentials | no Finology ratio row |
| `RUNWALENTR` | Runwal Enterprises Limited | Company Essentials | no Finology ratio row |
| `SAB` | SAB Industries Limited | Company Essentials | no Finology ratio row |
| `SAICAPI` | Sai Capital Limited | Company Essentials | no Finology ratio row |
| `SAMBANDAM` | Sambandam Spinning Mills Limited | Company Essentials | no Finology ratio row |
| `SAYAJIIND` | Sayaji Industries Limited | Company Essentials | no Finology ratio row |
| `SEKURITIND` | Saint Gobain Sekurit India Limited | Company Essentials | no Finology ratio row |
| `SFCTECH` | SFC Environmental Technologies Limited | Company Essentials | no Finology ratio row |
| `SGLRES` | SGL Resources Limited | Company Essentials | no Finology ratio row |
| `SGRL` | Shree Ganesh Remedies Limited | Company Essentials | no Finology ratio row |
| `SHAHINVEST` | Shah Investor's Home Limited | Company Essentials | no Finology ratio row |
| `SHANKESH` | Shankesh Jewellers Limited | Company Essentials | no Finology ratio row |
| `SHERVANI` | Shervani Industrial Syndicate Limited | Company Essentials | no Finology ratio row |
| `SHILGRAVQ` | Shilp Gravures Limited | Company Essentials | no Finology ratio row |
| `SHIVAAGRO` | Shiva Global Agro Industries Limited | Company Essentials | no Finology ratio row |
| `SHIVACEM` | Shiva Cement Limited | Company Essentials | no Finology ratio row |
| `SHRADDHA` | Shraddha Prime Projects Limited | Company Essentials | no Finology ratio row |
| `SHRJAGP` | Shri Jagdamba Polymers Limited | Company Essentials | no Finology ratio row |
| `SHUKRAMED` | Shukra Medtech Limited | Company Essentials | no Finology ratio row |
| `SHUKRAPHAR` | Shukra Pharmaceuticals Limited | Company Essentials | no Finology ratio row |
| `SIEL` | Superior Industrial Enterprises Limited | Company Essentials | no Finology ratio row |
| `SIMPLXREA` | Simplex Realty Limited | Company Essentials | no Finology ratio row |
| `SKCIL` | Shri Keshav Cements and Infra Limited | Company Essentials | no Finology ratio row |
| `SKYWAYS` | Skyways Air Services Limited | Company Essentials | no Finology ratio row |
| `SMT` | Sahajanand Medical Technologies Limited | Company Essentials | no Finology ratio row |
| `SONA` | Sonaselection India Limited | Company Essentials | no Finology ratio row |
| `SPECTSTM` | Spectrum Talent Management Limited | Company Essentials | no Finology ratio row |
| `SPELS` | SPEL Semiconductor Limited | Company Essentials | no Finology ratio row |
| `SRIKPRIND` | Sri KPR Industries Limited | Company Essentials | no Finology ratio row |
| `SRIT` | SRIT India Limited | Company Essentials | no Finology ratio row |
| `SSRETAIL` | SS Retail Limited | Company Essentials | no Finology ratio row |
| `STEAMHOUSE` | Steamhouse India Limited | Company Essentials | no Finology ratio row |
| `STLSTRINF` | Steel Strips Infrastructures Limited | Company Essentials | no Finology ratio row |
| `SUDARSHAN` | Sudarshan Pharma Industries Limited | Company Essentials | no Finology ratio row |
| `SUMEDHA` | Sumedha Fiscal Services Limited | Company Essentials | no Finology ratio row |
| `SUNLOC` | Sunil Healthcare Limited | Company Essentials | no Finology ratio row |
| `SUNRAKSHAK` | Sunrakshakk Industries India Limited | Company Essentials | no Finology ratio row |
| `SUNSHIEL` | Sunshield Chemicals Limited | Company Essentials | no Finology ratio row |
| `SUNSHINE` | Sunshine Pictures Limited | Company Essentials | no Finology ratio row |
| `SUPTANERY` | Super Tannery Limited | Company Essentials | no Finology ratio row |
| `SVGLOBAL` | S V Global Mill Limited | Company Essentials | no Finology ratio row |
| `SWARA` | Swara Baby Products Limited | Company Essentials | no Finology ratio row |
| `SWARAJ` | Swaraj Suiting Limited | Company Essentials | no Finology ratio row |
| `SWARNSAR` | Swarnsarita Jewels India Limited | Company Essentials | no Finology ratio row |
| `SWASTIKAIN` | Swastika Infra Limited | Company Essentials | no Finology ratio row |
| `SWISSMLTRY` | Swiss Military Consumer Goods Limited | Company Essentials | no Finology ratio row |
| `TANAA` | Taneja Aerospace & Aviation Limited | Company Essentials | no Finology ratio row |
| `TANFACIND` | Tanfac Industries Limited | Company Essentials | no Finology ratio row |
| `TECHNOCRAF` | Technocraft Ventures Limited | Company Essentials | no Finology ratio row |
| `TERAI` | Terai Tea Company Limited | Company Essentials | no Finology ratio row |
| `TGVSL` | TGV Sraac Limited | Company Essentials | no Finology ratio row |
| `TIERAMET` | Tieramet Limited | Company Essentials | no Finology ratio row |
| `TMCINDIA` | TMC Transformers (India) Limited | Company Essentials | no Finology ratio row |
| `TONBO` | Tonbo Imaging India Limited | Company Essentials | no Finology ratio row |
| `TOYAMSL` | Toyam Sports Limited | Company Essentials | no Finology ratio row |
| `TRANSCOR` | Transcorp International Limited | Company Essentials | no Finology ratio row |
| `TRAVELPLUS` | Travelstack Tech Limited | Company Essentials | no Finology ratio row |
| `TRITONV` | Triton Valves Limited | Company Essentials | no Finology ratio row |
| `TRIVENIPT` | Triveni Power Transmission Limited | Company Essentials | no Finology ratio row |
| `TUTIALKA` | Tuticorin Alkali Chemicals & Fertilizers Limited | Company Essentials | no Finology ratio row |
| `TVSHLTD` | TVS Holdings Limited | Enterprise Value | not published in Company Essentials |
| `TVSHLTD` | TVS Holdings Limited | Cash | not published in Company Essentials |
| `TVSHLTD` | TVS Holdings Limited | Debt | not published in Company Essentials |
| `UDAYJEW` | Uday Jewellery Industries Limited | Company Essentials | no Finology ratio row |
| `UPHOT` | U P Hotels Limited | Company Essentials | no Finology ratio row |
| `VADILENT` | Vadilal Enterprises Limited | Company Essentials | no Finology ratio row |
| `VARMORA` | Varmora Granito Limited | Company Essentials | no Finology ratio row |
| `VASUPRADA` | Shri Vasuprada Plantations Limited | Company Essentials | no Finology ratio row |
| `VEDAVAAG` | VEDAVAAG Systems Limited | Company Essentials | no Finology ratio row |
| `VEEFIN` | Veefin Solutions Limited | Company Essentials | no Finology ratio row |
| `VEEGALAND` | Veegaland Developers Limited | Company Essentials | no Finology ratio row |
| `VERITASFIN` | Veritas Finance Limited | Company Essentials | no Finology ratio row |
| `VGCL` | Vibrant Global Capital Limited | Company Essentials | no Finology ratio row |
| `VIJSOLX` | Vijay Solvex Limited | Company Essentials | no Finology ratio row |
| `VIRTUALG` | Virtual Global Education Limited | Company Essentials | no Finology ratio row |
| `VISHAL` | Vishal Fabrics Limited | Company Essentials | no Finology ratio row |
| `VIVOBIOT` | Vivo Bio Tech Limited | Company Essentials | no Finology ratio row |
| `VNL` | Vishal Nirmiti Limited | Company Essentials | no Finology ratio row |
| `VOEPL` | Virtuoso Optoelectronics Limited | Company Essentials | no Finology ratio row |
| `VOITHPAPR` | Voith Paper Fabrics India Limited | Company Essentials | no Finology ratio row |
| `VTMLTD` | VTM Limited | Company Essentials | no Finology ratio row |
| `WATERBASE` | Waterbase Limited | Company Essentials | no Finology ratio row |
| `WHBRADY` | WH Brady & Company Limited | Company Essentials | no Finology ratio row |
| `XTRANET` | Xtranet Technologies Limited | Company Essentials | no Finology ratio row |
| `YOGI` | Yogi Limited | Company Essentials | no Finology ratio row |
| `ZETWERK` | Zetwerk Manufacturing Businesses Limited | Company Essentials | no Finology ratio row |

## Fundamentals

### Errors

None.

### Warnings

| Symbol | Name | Field | Problem |
|---|---|---|---|
| `AASTHA` | Aastha Spintex Limited | Peers | no peer list |
| `AASTHA` | Aastha Spintex Limited | P/E | no value from analyst metrics or Finology |
| `ABB` | ABB India Limited | About | company description empty |
| `ABBOTINDIA` | Abbott India Limited | About | company description empty |
| `ABCAPITAL` | Aditya Birla Capital Limited | About | company description empty |
| `ACEVECTOR` | AceVector Limited | Peers | no peer list |
| `ACEVECTOR` | AceVector Limited | P/E | no value from analyst metrics or Finology |
| `ACGL` | Automobile Corporation of Goa Limited | Peers | no peer list |
| `ACGL` | Automobile Corporation of Goa Limited | ROCE | no value from analyst metrics or Finology |
| `ADANIENSOL` | Adani Energy Solutions Limited | About | company description empty |
| `ADANIGREEN` | Adani Green Energy Limited | About | company description empty |
| `ADANIPOWER` | Adani Power Limited | About | company description empty |
| `ADDIND` | Addi Industries Limited | Peers | no peer list |
| `ADDIND` | Addi Industries Limited | ROCE | no value from analyst metrics or Finology |
| `ADROITIND` | Adroit Industries (India) Limited | Peers | no peer list |
| `ADROITIND` | Adroit Industries (India) Limited | ROE | no value from analyst metrics or Finology |
| `ADROITIND` | Adroit Industries (India) Limited | ROCE | no value from analyst metrics or Finology |
| `ADVIKCA` | Advik Capital Limited | Peers | no peer list |
| `ADVIKCA` | Advik Capital Limited | P/E | no value from analyst metrics or Finology |
| `AGL` | Allcargo Global Limited | Peers | no peer list |
| `AGL` | Allcargo Global Limited | P/E | no value from analyst metrics or Finology |
| `AGOL` | Ashapuri Gold Ornament Limited | Peers | no peer list |
| `AGOL` | Ashapuri Gold Ornament Limited | ROCE | no value from analyst metrics or Finology |
| `ALFREDHE` | Alfred Herbert India Limited | Peers | no peer list |
| `ALFREDHE` | Alfred Herbert India Limited | ROE | no value from analyst metrics or Finology |
| `ALFREDHE` | Alfred Herbert India Limited | ROCE | no value from analyst metrics or Finology |
| `ALKEM` | Alkem Laboratories Limited | About | company description empty |
| `ALPINETEX` | Alpine Texworld Limited | Peers | no peer list |
| `ALUFLUOR` | Alufluoride Limited | Peers | no peer list |
| `ALUFLUOR` | Alufluoride Limited | ROCE | no value from analyst metrics or Finology |
| `AMAL` | Amal Limited | Peers | no peer list |
| `AMAL` | Amal Limited | Market Cap | no value from analyst metrics or Finology |
| `AMAL` | Amal Limited | ROE | no value from analyst metrics or Finology |
| `AMAL` | Amal Limited | ROCE | no value from analyst metrics or Finology |
| `AMARJOTHI` | Amarjothi Spinning Mills Limited | Peers | no peer list |
| `AMBUJACEM` | Ambuja Cements Limited | About | company description empty |
| `ANDREWYU` | Andrew Yule & Company Limited | Peers | no peer list |
| `ANDREWYU` | Andrew Yule & Company Limited | P/E | no value from analyst metrics or Finology |
| `ANDREWYU` | Andrew Yule & Company Limited | ROCE | no value from analyst metrics or Finology |
| `ANNAPURNA` | Annapurna Swadisht Limited | Peers | no peer list |
| `ANNAPURNA` | Annapurna Swadisht Limited | Promoter Holding | no value from analyst metrics or Finology |
| `ANNU` | Annu Projects Limited | Peers | no peer list |
| `ANNU` | Annu Projects Limited | ROCE | no value from analyst metrics or Finology |
| `ANSALBU` | Ansal Buildwell Limited | Peers | no peer list |
| `ANSALBU` | Ansal Buildwell Limited | P/E | no value from analyst metrics or Finology |
| `ANSALBU` | Ansal Buildwell Limited | ROCE | no value from analyst metrics or Finology |
| `AONESTEELS` | A-One Steels India Limited | Peers | no peer list |
| `AONESTEELS` | A-One Steels India Limited | ROE | no value from analyst metrics or Finology |
| `AONESTEELS` | A-One Steels India Limited | ROCE | no value from analyst metrics or Finology |
| `APARINDS` | Apar Industries Limited | About | company description empty |
| `APLAPOLLO` | APL Apollo Tubes Limited | About | company description empty |
| `APOORVA` | Apoorva Leasing Finance and Investment Company Limited | Peers | no peer list |
| `ARCIL` | Asset Reconstruction Company (India) Limited | Peers | no peer list |
| `ARCIL` | Asset Reconstruction Company (India) Limited | Market Cap | no value from analyst metrics or Finology |
| `ARCIL` | Asset Reconstruction Company (India) Limited | ROE | no value from analyst metrics or Finology |
| `ARCIL` | Asset Reconstruction Company (India) Limited | ROCE | no value from analyst metrics or Finology |
| `ARCL` | ARCL Organics Limited | Peers | no peer list |
| `ARCL` | ARCL Organics Limited | P/B | no value from analyst metrics or Finology |
| `ARCL` | ARCL Organics Limited | Book Value (TTM) | no value from analyst metrics or Finology |
| `ARCL` | ARCL Organics Limited | ROE | no value from analyst metrics or Finology |
| `ARCL` | ARCL Organics Limited | ROCE | no value from analyst metrics or Finology |
| `ARDEE` | Ardee Industries Limited | Peers | no peer list |
| `ARDEE` | Ardee Industries Limited | P/E | no value from analyst metrics or Finology |
| `ARE&M` | Amara Raja Energy & Mobility Limited | ROE | no value from analyst metrics or Finology |
| `ARE&M` | Amara Raja Energy & Mobility Limited | ROCE | no value from analyst metrics or Finology |
| `ARHAM` | Arham Technologies Limited | Peers | no peer list |
| `ARHAM` | Arham Technologies Limited | Promoter Holding | no value from analyst metrics or Finology |
| `ARMEE` | ArMee Infotech Limited | Peers | no peer list |
| `ARYAMAN` | Aryaman Financial Services Limited | Peers | no peer list |
| `ARYAMAN` | Aryaman Financial Services Limited | ROCE | no value from analyst metrics or Finology |
| `ASHOKLEY` | Ashok Leyland Limited | About | company description empty |
| `ASIANTNE` | Asian Tea & Exports Limited | Peers | no peer list |
| `ASSAMENT` | Assam Entrade Limited | Peers | no peer list |
| `ASSAMENT` | Assam Entrade Limited | ROCE | no value from analyst metrics or Finology |
| `ATHERENERG` | Ather Energy Limited | About | company description empty |
| `ATOMBERG` | Atomberg Technologies Limited | Peers | no peer list |
| `ATOMBERG` | Atomberg Technologies Limited | P/E | no value from analyst metrics or Finology |
| `ATOMBERG` | Atomberg Technologies Limited | P/B | no value from analyst metrics or Finology |
| `ATOMBERG` | Atomberg Technologies Limited | Promoter Holding | no value from analyst metrics or Finology |
| `AUBANK` | AU Small Finance Bank Limited | About | company description empty |
| `AUROPHARMA` | Aurobindo Pharma Limited | About | company description empty |
| `AUSTENG` | Austin Engineering Company Limited | Peers | no peer list |
| `AUSTENG` | Austin Engineering Company Limited | ROCE | no value from analyst metrics or Finology |
| `AVANCE` | Avance Technologies Limited | Peers | no peer list |
| `AXTEL` | Axtel Industries Limited | Peers | no peer list |
| `AXTEL` | Axtel Industries Limited | P/E | no value from analyst metrics or Finology |
| `AZADIND` | Azad India Mobility Limited | Peers | no peer list |
| `AZADIND` | Azad India Mobility Limited | P/E | no value from analyst metrics or Finology |
| `BAHETI` | Baheti Recycling Industries Limited | Peers | no peer list |
| `BAHETI` | Baheti Recycling Industries Limited | P/E | no value from analyst metrics or Finology |
| `BAHETI` | Baheti Recycling Industries Limited | Promoter Holding | no value from analyst metrics or Finology |
| `BAJAJHFL` | Bajaj Housing Finance Limited | About | company description empty |
| `BAJAJHLDNG` | Bajaj Holdings & Investment Limited | About | company description empty |
| `BANKBARODA` | Bank of Baroda | About | company description empty |
| `BANKINDIA` | Bank of India | About | company description empty |
| `BCSSL` | Bombay Coated and Special Steels Limited | Peers | no peer list |
| `BCSSL` | Bombay Coated and Special Steels Limited | ROE | no value from analyst metrics or Finology |
| `BCSSL` | Bombay Coated and Special Steels Limited | ROCE | no value from analyst metrics or Finology |
| `BEL` | Bharat Electronics Limited | About | company description empty |
| `BELDING` | Belding India Limited | Peers | no peer list |
| `BELDING` | Belding India Limited | P/E | no value from analyst metrics or Finology |
| `BENARAS` | Benares Hotels Limited | Peers | no peer list |
| `BENARAS` | Benares Hotels Limited | P/E | no value from analyst metrics or Finology |
| `BHARATFORG` | Bharat Forge Limited | About | company description empty |
| `BHARTIHEXA` | Bharti Hexacom Limited | About | company description empty |
| `BHEL` | Bharat Heavy Electricals Limited | About | company description empty |
| `BIOCON` | Biocon Limited | About | company description empty |
| `BLEL` | Behari Lal Engineering Limited | Peers | no peer list |
| `BLSPOLY` | BLS Polymers Limited | Peers | no peer list |
| `BLSPOLY` | BLS Polymers Limited | P/E | no value from analyst metrics or Finology |
| `BLUECLOUDS` | Blue Cloud Softech Solutions Limited | Peers | no peer list |
| `BLUECLOUDS` | Blue Cloud Softech Solutions Limited | ROCE | no value from analyst metrics or Finology |
| `BONFIG` | Bonfiglioli Transmissions Limited | Peers | no peer list |
| `BONFIG` | Bonfiglioli Transmissions Limited | ROE | no value from analyst metrics or Finology |
| `BONFIG` | Bonfiglioli Transmissions Limited | ROCE | no value from analyst metrics or Finology |
| `BOSCHLTD` | Bosch Limited | About | company description empty |
| `BPLPHARMA` | Bharat Parenterals Limited | Peers | no peer list |
| `BRAHMINFRA` | Brahmaputra Infrastructure Limited | Peers | no peer list |
| `BRAHMVIRAT` | BRAHM VIRAT INDUSTRIES CORPORATION LIMITED | Peers | no peer list |
| `BRAHMVIRAT` | BRAHM VIRAT INDUSTRIES CORPORATION LIMITED | P/E | no value from analyst metrics or Finology |
| `BRIGHTBR` | Bright Brothers Limited | Peers | no peer list |
| `BRIGHTOUTD` | Bright Outdoor Media Limited | Peers | no peer list |
| `BRIGHTOUTD` | Bright Outdoor Media Limited | Market Cap | no value from analyst metrics or Finology |
| `BRIGHTOUTD` | Bright Outdoor Media Limited | ROCE | no value from analyst metrics or Finology |
| `CANBK` | Canara Bank | About | company description empty |
| `CFEL` | Confidence Futuristic Energetech Limited | Peers | no peer list |
| `CGPOWER` | CG Power and Industrial Solutions Limited | About | company description empty |
| `CGVAK` | CG Vak Software & Exports Limited | Peers | no peer list |
| `CHEMCRUX` | Chemcrux Enterprises Limited | Peers | no peer list |
| `CHOLAFIN` | Cholamandalam Investment and Finance Company Limited | About | company description empty |
| `COFORGE` | Coforge Limited | About | company description empty |
| `COMPEAU` | Competent Automobiles Company Limited | Peers | no peer list |
| `CPL` | Captain Polyplast Limited | Peers | no peer list |
| `CRAVATEX` | Cravatex Limited | Peers | no peer list |
| `CRSL` | Cressanda Railway Solutions Limited | Peers | no peer list |
| `CRSL` | Cressanda Railway Solutions Limited | P/E | no value from analyst metrics or Finology |
| `CRYSTALCP` | Crystal Crop Protection Limited | Peers | no peer list |
| `CSM` | CSM Technologies Limited | Peers | no peer list |
| `CUMMINSIND` | Cummins India Limited | About | company description empty |
| `DABUR` | Dabur India Limited | About | company description empty |
| `DEEP` | Deep Polymers Limited | Peers | no peer list |
| `DEEPA` | Deepa Jewellers Limited | Peers | no peer list |
| `DEEPA` | Deepa Jewellers Limited | ROE | no value from analyst metrics or Finology |
| `DEEPA` | Deepa Jewellers Limited | ROCE | no value from analyst metrics or Finology |
| `DHABRIYA` | Dhabriya Polywood Limited | Peers | no peer list |
| `DHATRE` | Dhatre Udyog Limited | Peers | no peer list |
| `DHATRE` | Dhatre Udyog Limited | P/E | no value from analyst metrics or Finology |
| `DIXON` | Dixon Technologies (India) Limited | About | company description empty |
| `DLF` | DLF Limited | About | company description empty |
| `DMART` | Avenue Supermarts Limited | About | company description empty |
| `DOLLEX` | Dollex Agrotech Limited | Peers | no peer list |
| `DOLLEX` | Dollex Agrotech Limited | ROCE | no value from analyst metrics or Finology |
| `DRAGARWQ` | Dr Agarwals Eye Hospital Limited | ROE | no value from analyst metrics or Finology |
| `DRAGARWQ` | Dr Agarwals Eye Hospital Limited | ROCE | no value from analyst metrics or Finology |
| `EASTWEST` | East West Freight Carriers Limited | Peers | no peer list |
| `EASTWEST` | East West Freight Carriers Limited | P/E | no value from analyst metrics or Finology |
| `EBIX` | EBIX Limited | Peers | no peer list |
| `EBIX` | EBIX Limited | P/E | no value from analyst metrics or Finology |
| `EBIX` | EBIX Limited | P/B | no value from analyst metrics or Finology |
| `ECORECO` | Eco Recycling Limited | Peers | no peer list |
| `EDELALTS` | EAAA India Alternatives Limited | Peers | no peer list |
| `EDELALTS` | EAAA India Alternatives Limited | P/B | no value from analyst metrics or Finology |
| `EDELALTS` | EAAA India Alternatives Limited | Book Value (TTM) | no value from analyst metrics or Finology |
| `EDELALTS` | EAAA India Alternatives Limited | ROCE | no value from analyst metrics or Finology |
| `EDELALTS` | EAAA India Alternatives Limited | Promoter Holding | no value from analyst metrics or Finology |
| `EKI` | EKI Energy Services Limited | Peers | no peer list |
| `EKI` | EKI Energy Services Limited | P/E | no value from analyst metrics or Finology |
| `ELEVATE` | Elevate Campuses Limited | Peers | no peer list |
| `ELEVATE` | Elevate Campuses Limited | ROE | no value from analyst metrics or Finology |
| `ELEVATE` | Elevate Campuses Limited | ROCE | no value from analyst metrics or Finology |
| `ELPROINTL` | Elpro International Limited | ROCE | no value from analyst metrics or Finology |
| `EMPIND` | Empire Industries Limited | Peers | no peer list |
| `ENCUBE` | Encube Ethicals Limited | Peers | no peer list |
| `ENCUBE` | Encube Ethicals Limited | Promoter Holding | no value from analyst metrics or Finology |
| `ENKEIWHEL` | Enkei Wheels (India) Limited | Peers | no peer list |
| `ENKEIWHEL` | Enkei Wheels (India) Limited | P/E | no value from analyst metrics or Finology |
| `ENNATURE` | Ennature Bio Pharma Limited | Peers | no peer list |
| `ENNATURE` | Ennature Bio Pharma Limited | P/E | no value from analyst metrics or Finology |
| `ENNATURE` | Ennature Bio Pharma Limited | P/B | no value from analyst metrics or Finology |
| `ENNATURE` | Ennature Bio Pharma Limited | Book Value (TTM) | no value from analyst metrics or Finology |
| `ENNATURE` | Ennature Bio Pharma Limited | ROE | no value from analyst metrics or Finology |
| `ENNATURE` | Ennature Bio Pharma Limited | ROCE | no value from analyst metrics or Finology |
| `ENNATURE` | Ennature Bio Pharma Limited | Promoter Holding | no value from analyst metrics or Finology |
| `ENRIN` | Siemens Energy India Limited | About | company description empty |
| `ESFL` | Essen Speciality Films Limited | Peers | no peer list |
| `ESFL` | Essen Speciality Films Limited | P/E | no value from analyst metrics or Finology |
| `ESFL` | Essen Speciality Films Limited | ROCE | no value from analyst metrics or Finology |
| `ESFL` | Essen Speciality Films Limited | Promoter Holding | no value from analyst metrics or Finology |
| `ETERNAL` | ETERNAL LIMITED | About | company description empty |
| `FEDERALBNK` | The Federal Bank Limited | About | company description empty |
| `FERMENTA` | Fermenta Biotech Limited | Peers | no peer list |
| `FIBE` | Social Worth Technologies Limited | Peers | no peer list |
| `FIBE` | Social Worth Technologies Limited | Promoter Holding | no value from analyst metrics or Finology |
| `FOODLINK` | Foodlink F&B Holdings (India) Limited | Peers | no peer list |
| `FORTIS` | Fortis Healthcare Limited | About | company description empty |
| `FREDUN` | Fredun Pharmaceuticals Limited | Peers | no peer list |
| `FUSIONCX` | Fusion CX Limited | Peers | no peer list |
| `FUSIONCX` | Fusion CX Limited | ROE | no value from analyst metrics or Finology |
| `FUSIONCX` | Fusion CX Limited | ROCE | no value from analyst metrics or Finology |
| `GAIL` | GAIL (India) Limited | About | company description empty |
| `GAJA` | Gaja Alternative Asset Management Limited | Peers | no peer list |
| `GERMAN` | German Green Steel and Power Limited | Peers | no peer list |
| `GERMAN` | German Green Steel and Power Limited | ROE | no value from analyst metrics or Finology |
| `GERMAN` | German Green Steel and Power Limited | ROCE | no value from analyst metrics or Finology |
| `GICRE` | General Insurance Corporation of India | About | company description empty |
| `GKB` | GKB Ophthalmics Limited | Peers | no peer list |
| `GLASSWALL` | Glass Wall Systems (India) Limited | Peers | no peer list |
| `GLASSWALL` | Glass Wall Systems (India) Limited | ROE | no value from analyst metrics or Finology |
| `GLASSWALL` | Glass Wall Systems (India) Limited | ROCE | no value from analyst metrics or Finology |
| `GLENMARK` | Glenmark Pharmaceuticals Limited | About | company description empty |
| `GMRAIRPORT` | GMR AIRPORTS LIMITED | About | company description empty |
| `GMRP&UI` | GMR Power and Urban Infra Limited | P/E | no value from analyst metrics or Finology |
| `GMRP&UI` | GMR Power and Urban Infra Limited | ROCE | no value from analyst metrics or Finology |
| `GODREJCP` | Godrej Consumer Products Limited | About | company description empty |
| `GROWW` | Billionbrains Garage Ventures Limited | About | company description empty |
| `GSPLTRANS` | GSPL Transmission Limited | Peers | no peer list |
| `GSPLTRANS` | GSPL Transmission Limited | P/E | no value from analyst metrics or Finology |
| `GSPLTRANS` | GSPL Transmission Limited | EPS (TTM) | no value from analyst metrics or Finology |
| `GSPLTRANS` | GSPL Transmission Limited | ROE | no value from analyst metrics or Finology |
| `GSPLTRANS` | GSPL Transmission Limited | ROCE | no value from analyst metrics or Finology |
| `GUJVICTORY` | Gujarat Victory Forgings Limited | Peers | no peer list |
| `GUJVICTORY` | Gujarat Victory Forgings Limited | Promoter Holding | no value from analyst metrics or Finology |
| `GVT&D` | GE Vernova T&D India Limited | About | company description empty |
| `GYFTR` | Gyftr Limited | Peers | no peer list |
| `HAMPTON` | Hampton Sky Realty Limited | Peers | no peer list |
| `HAVELLS` | Havells India Limited | About | company description empty |
| `HAZOOR` | Hazoor Multi Projects Limited | Peers | no peer list |
| `HBPOR` | HB Portfolio Limited | Peers | no peer list |
| `HDBFS` | HDB Financial Services Limited | About | company description empty |
| `HDFCAMC` | HDFC Asset Management Company Limited | About | company description empty |
| `HDFIRE` | HD Fire Protect Limited | Peers | no peer list |
| `HDFIRE` | HD Fire Protect Limited | ROCE | no value from analyst metrics or Finology |
| `HEGRAPHITE` | HEG Limited | Peers | no peer list |
| `HEGRAPHITE` | HEG Limited | P/E | no value from analyst metrics or Finology |
| `HEGRAPHITE` | HEG Limited | P/B | no value from analyst metrics or Finology |
| `HEROMOTORS` | Hero Motors Limited | Peers | no peer list |
| `HINDADH` | Hindustan Adhesives Limited | Peers | no peer list |
| `HINDALUMI` | Hind Aluminium Industries Limited | Peers | no peer list |
| `HINDALUMI` | Hind Aluminium Industries Limited | ROCE | no value from analyst metrics or Finology |
| `HINDCOPPER` | Hindustan Copper Limited | About | company description empty |
| `HINDPETRO` | Hindustan Petroleum Corporation Limited | About | company description empty |
| `HINDZINC` | Hindustan Zinc Limited | About | company description empty |
| `HRYNSHP` | Hariyana Ship Breakers Limited | Peers | no peer list |
| `HTEL` | Hy-Tech Engineers Limited | Peers | no peer list |
| `HTEL` | Hy-Tech Engineers Limited | Market Cap | no value from analyst metrics or Finology |
| `HTEL` | Hy-Tech Engineers Limited | ROE | no value from analyst metrics or Finology |
| `HTEL` | Hy-Tech Engineers Limited | ROCE | no value from analyst metrics or Finology |
| `HYUNDAI` | Hyundai Motor India Limited | About | company description empty |
| `ICICIAMC` | ICICI Prudential Asset Management Company Limited | About | company description empty |
| `ICICIGI` | ICICI Lombard General Insurance Company Limited | About | company description empty |
| `IDBI` | IDBI Bank Limited | About | company description empty |
| `IDFCFIRSTB` | IDFC First Bank Limited | About | company description empty |
| `IGLSPIRITS` | IGL Spirits Limited | Peers | no peer list |
| `IGLSPIRITS` | IGL Spirits Limited | P/E | no value from analyst metrics or Finology |
| `IIRM` | IIRM Holdings India Limited | Peers | no peer list |
| `INCRDFIN` | InCred Holdings Limited | Peers | no peer list |
| `INCRDFIN` | InCred Holdings Limited | Promoter Holding | no value from analyst metrics or Finology |
| `INDHOTEL` | The Indian Hotels Company Limited | About | company description empty |
| `INDIANB` | Indian Bank | About | company description empty |
| `INDIGO` | InterGlobe Aviation Limited | About | company description empty |
| `INDOKEM` | Indokem Limited | Peers | no peer list |
| `INDOKEM` | Indokem Limited | ROCE | no value from analyst metrics or Finology |
| `INDTONER` | Indian Toners & Developers Limited | Peers | no peer list |
| `INDTONER` | Indian Toners & Developers Limited | Market Cap | no value from analyst metrics or Finology |
| `INDTONER` | Indian Toners & Developers Limited | ROCE | no value from analyst metrics or Finology |
| `INDUSINDBK` | IndusInd Bank Ltd | About | company description empty |
| `INDUSTOWER` | Indus Towers Limited | About | company description empty |
| `INFINIUM` | Infinium Pharmachem Limited | Peers | no peer list |
| `INFINIUM` | Infinium Pharmachem Limited | Promoter Holding | no value from analyst metrics or Finology |
| `INTEGRIS` | Integris Medtech Limited | Peers | no peer list |
| `IOC` | Indian Oil Corporation Limited | About | company description empty |
| `IPRINGLTD` | IP Rings Limited | Peers | no peer list |
| `IRFC` | Indian Railway Finance Corporation Limited | About | company description empty |
| `ISTLTD` | I S T Limited | Peers | no peer list |
| `ISTLTD` | I S T Limited | ROE | no value from analyst metrics or Finology |
| `ISTLTD` | I S T Limited | ROCE | no value from analyst metrics or Finology |
| `ITL` | ITL Industries Limited | Peers | no peer list |
| `J&KBANK` | The Jammu & Kashmir Bank Limited | ROCE | no value from analyst metrics or Finology |
| `JENBURPH` | Jenburkt Pharmaceuticals Limited | Peers | no peer list |
| `JENBURPH` | Jenburkt Pharmaceuticals Limited | ROCE | no value from analyst metrics or Finology |
| `JINDALSTEL` | JINDAL STEEL LIMITED | About | company description empty |
| `JIOFIN` | Jio Financial Services Limited | About | company description empty |
| `JKSHAH` | J.K.Shah Commerce Education Limited | Peers | no peer list |
| `JKSHAH` | J.K.Shah Commerce Education Limited | P/E | no value from analyst metrics or Finology |
| `JKSHAH` | J.K.Shah Commerce Education Limited | Promoter Holding | no value from analyst metrics or Finology |
| `JPL` | Jio Platforms Limited | Peers | no peer list |
| `JPL` | Jio Platforms Limited | ROE | no value from analyst metrics or Finology |
| `JPL` | Jio Platforms Limited | ROCE | no value from analyst metrics or Finology |
| `JSIPL` | Jindal Supreme (India) Limited | Peers | no peer list |
| `JSIPL` | Jindal Supreme (India) Limited | ROE | no value from analyst metrics or Finology |
| `JSIPL` | Jindal Supreme (India) Limited | ROCE | no value from analyst metrics or Finology |
| `JSL` | Jindal Stainless Limited | About | company description empty |
| `JSWDULUX` | JSW Dulux Limited | About | company description empty |
| `JSWDULUX` | JSW Dulux Limited | Peers | no peer list |
| `JSWENERGY` | JSW Energy Limited | About | company description empty |
| `JSWINFRA` | JSW Infrastructure Limited | About | company description empty |
| `JSWSTEEL` | JSW Steel Ltd | About | company description empty |
| `JYOTIRES` | Jyoti Resins & Adhesives Limited | Peers | no peer list |
| `JYOTIRES` | Jyoti Resins & Adhesives Limited | ROCE | no value from analyst metrics or Finology |
| `KALYANKJIL` | Kalyan Jewellers India Limited | About | company description empty |

_+389 more in the JSON report._

## Ownership

| Symbol | Name | Field | Problem |
|---|---|---|---|
| `COFORGE` | Coforge Limited | Promoter holding | empty value |
| `CROMPTON` | Crompton Greaves Consumer Electricals Limited | Promoter holding | empty value |
| `DELHIVERY` | Delhivery Limited | Promoter holding | empty value |
| `ETERNAL` | ETERNAL LIMITED | Promoter holding | empty value |
| `FEDERALBNK` | The Federal Bank Limited | Promoter holding | empty value |
| `HDFCBANK` | HDFC Bank Ltd | Promoter holding | empty value |
| `ICICIBANK` | ICICI Bank Ltd | Promoter holding | empty value |
| `INDGN` | Indegene Limited | Promoter holding | empty value |
| `ITC` | ITC Ltd | Promoter holding | empty value |
| `IXIGO` | Le Travenues Technology Limited | Promoter holding | empty value |
| `LT` | Larsen & Toubro Ltd | Promoter holding | empty value |
| `PINELABS` | Pine Labs Limited | Promoter holding | empty value |
| `POLICYBZR` | PB Fintech Limited | Promoter holding | empty value |
| `SWIGGY` | Swiggy Limited | Promoter holding | empty value |

## Artifact issues

| Symbol | Name | Field | Problem |
|---|---|---|---|
| `-` | - | shareholding.json | stale: generated 313.8h ago |
| `-` | - | dependencies.json | stale: generated 47.7h ago |

## Coverage gap symbols

These areas legitimately have no row for every symbol. First 40 missing symbols per area; the full lists are in the JSON report.

| Area | Missing | First symbols |
|---|---:|---|
| Key ratios | 264 | `AASTHA`, `ACEVECTOR`, `ACGL`, `ADDIND`, `ADROITIND`, `ADVIKCA`, `AGL`, `AGOL`, `ALFREDHE`, `ALPINETEX`, `ALUFLUOR`, `AMAL`, `AMARJOTHI`, `ANDREWYU`, `ANNAPURNA`, `ANNU`, `ANSALBU`, `AONESTEELS`, `APOORVA`, `ARCIL`, `ARCL`, `ARDEE`, `ARE&M`, `ARHAM`, `ARMEE`, `ARYAMAN`, `ASIANTNE`, `ASSAMENT`, `ATOMBERG`, `AUSTENG`, `AVANCE`, `AXTEL`, `AZADIND`, `BAHETI`, `BCSSL`, `BELDING`, `BENARAS`, `BLSPOLY`, `BLUECLOUDS`, `BONFIG` |
| Shareholding | 1108 | `INDUSINDBK`, `TATAMOTORS`, `POWERINDIA`, `PFC`, `SBIFUNDS`, `TMPV`, `IRFC`, `PAYTM`, `OFSS`, `LLOYDSME`, `ASHOKLEY`, `GODREJCP`, `MCX`, `RECLTD`, `BHARTIHEXA`, `LTF`, `NAM-INDIA`, `NMDC`, `ICICIGI`, `APARINDS`, `YESBANK`, `BAJAJHFL`, `GLENMARK`, `WELCORP`, `NATIONALUM`, `ICICIPRULI`, `DABUR`, `RBLBANK`, `IOB`, `SBICARD`, `MOTILALOFS`, `SUZLON`, `ATHERENERG`, `ALKEM`, `JSL`, `APLAPOLLO`, `RADICO`, `HDBFS`, `PIRAMALFIN`, `ABBOTINDIA` |
| Company news | 1276 | `BAJAJ-AUTO`, `BRITANNIA`, `DIVISLAB`, `EICHERMOT`, `HEROMOTOCO`, `IDEA`, `TATAPOWER`, `LICI`, `ETERNAL`, `HINDZINC`, `SHRIRAMFIN`, `DMART`, `ADANIGREEN`, `SOLARINDS`, `IOC`, `TORNTPHARM`, `HYUNDAI`, `MOTHERSON`, `VAML`, `DLF`, `PIDILITIND`, `ABB`, `TATACAP`, `CHOLAFIN`, `JIOFIN`, `ICICIAMC`, `BHEL`, `BOSCHLTD`, `CGPOWER`, `SIEMENS`, `CUMMINSIND`, `UNIONBANK`, `POWERINDIA`, `VBL`, `PNB`, `POLYCAB`, `BAJAJHLDNG`, `GROWW`, `BEL`, `GVT&D` |
| Financial statements | 822 | `INFY`, `ITC`, `LT`, `NTPC`, `ONGC`, `SBIN`, `SUNPHARMA`, `TATAMOTORS`, `TATASTEEL`, `TCS`, `TITAN`, `WIPRO`, `WAAREEENER`, `ASTERDM`, `ICICIPRULI`, `ATGL`, `IOB`, `MOTILALOFS`, `RADICO`, `COROMANDEL`, `PIRAMALFIN`, `ANTHEM`, `MFSL`, `M&MFIN`, `FLUOROCHEM`, `FACT`, `SONACOMS`, `TATACOMM`, `IPCALAB`, `GLAXO`, `GODREJPROP`, `BERGEPAINT`, `COLPAL`, `GLAND`, `VMM`, `UPL`, `INDOMIM`, `BDL`, `CPPLUS`, `360ONE` |
| Sparklines | 1346 | `LICI`, `ADANIPOWER`, `ETERNAL`, `HINDZINC`, `SHRIRAMFIN`, `DMART`, `ADANIGREEN`, `SOLARINDS`, `TVSMOTOR`, `INDIGO`, `IOC`, `TORNTPHARM`, `HYUNDAI`, `MOTHERSON`, `ADANIENSOL`, `VAML`, `TMCV`, `DLF`, `PIDILITIND`, `ABB`, `TATACAP`, `CHOLAFIN`, `JIOFIN`, `ICICIAMC`, `TRENT`, `BHEL`, `BOSCHLTD`, `CGPOWER`, `SIEMENS`, `CUMMINSIND`, `UNIONBANK`, `POWERINDIA`, `VBL`, `PNB`, `LTM`, `POLYCAB`, `BAJAJHLDNG`, `GROWW`, `BANKBARODA`, `BEL` |
| Documents | 259 | `ATOMBERG`, `PRISMOYO`, `FIBE`, `LALBABA`, `INCRDFIN`, `VERITASFIN`, `TANFACIND`, `MEHTAHITEC`, `MILEGEARS`, `GUJVICTORY`, `SKCIL`, `INTEGRIS`, `TIERAMET`, `TMCINDIA`, `TRAVELPLUS`, `ENCUBE`, `MONOMARK`, `SWARA`, `MATANGI`, `FOODLINK`, `INFINIUM`, `SPECTSTM`, `MAFATIND`, `HEGRAPHITE`, `MAHACOAL`, `CRYSTALCP`, `OLIL`, `MITSU`, `BLUECLOUDS`, `JKSHAH`, `ESFL`, `VEEFIN`, `BRIGHTOUTD`, `BAHETI`, `BCSSL`, `ENNATURE`, `IGLSPIRITS`, `MKJEWELS`, `BLSPOLY`, `SFCTECH` |
| Dependencies | 81 | `ATOMBERG`, `PRISMOYO`, `FIBE`, `LALBABA`, `INCRDFIN`, `VERITASFIN`, `MEHTAHITEC`, `MILEGEARS`, `GUJVICTORY`, `INTEGRIS`, `TIERAMET`, `TMCINDIA`, `TRAVELPLUS`, `ENCUBE`, `MONOMARK`, `SWARA`, `MATANGI`, `FOODLINK`, `INFINIUM`, `SPECTSTM`, `HEGRAPHITE`, `MAHACOAL`, `CRYSTALCP`, `OLIL`, `JKSHAH`, `ESFL`, `BRIGHTOUTD`, `BAHETI`, `BCSSL`, `ENNATURE`, `IGLSPIRITS`, `MKJEWELS`, `BLSPOLY`, `SFCTECH`, `EDELALTS`, `ARHAM`, `JPL`, `PARASHLTH`, `BONFIG`, `SMT` |
| Concalls | 742 | `TATAMOTORS`, `ICICIPRULI`, `PGHH`, `IFCI`, `GABRIEL`, `GILLETTE`, `PFOCUS`, `ASAHIINDIA`, `TDPOWERSYS`, `TIMKEN`, `NBCC`, `FORCEMOT`, `KIOCL`, `ANANTRAJ`, `DEEPAKNTR`, `BRIGADE`, `GRANULES`, `CEMPRO`, `TATAELXSI`, `CHENNPETRO`, `GRINDWELL`, `CAPLIPOINT`, `RAMCOCEM`, `GESHIP`, `HBLENGINE`, `DIACABS`, `LMW`, `RATNAMANI`, `KAJARIACER`, `WELSPUNLIV`, `CESC`, `SHILPAMED`, `CASTROLIND`, `ATUL`, `TRITURBINE`, `SARDAEN`, `AARTIIND`, `CAMS`, `BAYERCROP`, `SUNTV` |
