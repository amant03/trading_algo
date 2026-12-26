# Hourly data quality report

Generated: 2026-12-26T16:03:44.747Z
Artifact root: `/home/runner/work/trading_algo/trading_algo/published/frontend/public`
Universe: **1415** stocks

## Summary

- Errors: **0**
- Warnings: **781**
- Stocks with at least one issue: **443**

### Coverage

| Area | Present | Expected | Coverage | Note |
|---|---:|---:|---:|---|
| Key ratios (Finology row) | 1205 | 1486 | 81% | Every row carries Company Essentials and ratio cards. |
| Company Essentials | 1205 | 1486 | 81% | - |
| Shareholding | 290 | 1415 | 20% | Quarterly promoter/FII/DII rows. |
| Company news | 1119 | 1415 | 79% | Per-stock Google News RSS rows. |
| Financial statements | 592 | 1415 | 42% | Nightly analysis; on-demand /api/funda can fill gaps. |
| Sparklines | 52 | 1415 | 4% | - |
| Dependencies | 4899 | 4823 | 102% | Only companies with a disclosed supply-chain table have a row. |
| Concalls | 656 | 5139 | 13% | Only companies with a readable concall have a row. |
| Company documents | 1409 | 1415 | 100% | - |

### Artifact freshness

- analysis.json: 2026-12-25T00:50:25.098Z (39.2h old)
- finology-ratios.json: 2026-12-25T23:15:57.659Z (16.8h old)
- shareholding.json: 2026-12-06T12:04:52.375Z (484h old)
- news.json: 2026-12-25T19:51:28.852Z (20.2h old)
- dependencies.json: 2026-12-17T14:12:38.018Z (217.9h old)
- concalls.json: 2026-12-17T14:54:57.673Z (217.1h old)

### Field hotspots

| Area | Field | Severity | Count |
|---|---|---|---:|
| Key ratios | Company Essentials | warning | 281 |
| Fundamentals | About | warning | 147 |
| Fundamentals | ROCE | warning | 122 |
| Fundamentals | P/E | warning | 66 |
| Fundamentals | ROE | warning | 49 |
| Fundamentals | Promoter Holding | warning | 30 |
| Fundamentals | P/B | warning | 18 |
| Fundamentals | Market Cap | warning | 17 |
| Ownership | Promoter holding | warning | 14 |
| Fundamentals | Peers | warning | 9 |
| Key ratios | Net Profit | warning | 5 |
| Fundamentals | Book Value (TTM) | warning | 4 |
| Key ratios | Cash | warning | 4 |
| Key ratios | Debt | warning | 4 |
| Key ratios | Enterprise Value | warning | 4 |
| Fundamentals | EPS (TTM) | warning | 3 |
| Coverage | analysis.json | warning | 1 |
| Coverage | concalls.json | warning | 1 |
| Coverage | dependencies.json | warning | 1 |
| Coverage | shareholding.json | warning | 1 |

## Most affected stocks

| Symbol | Name | Errors | Warnings | Areas |
|---|---|---:|---:|---|
| `MOM50` | Motilal Oswal Mutual Fund-Permitted | 0 | 10 | Key ratios, Fundamentals |
| `ENNATURE` | Ennature Bio Pharma Limited | 0 | 7 | Key ratios, Fundamentals |
| `ARCL` | ARCL Organics Limited | 0 | 5 | Key ratios, Fundamentals |
| `EDELALTS` | EAAA India Alternatives Limited | 0 | 5 | Key ratios, Fundamentals |
| `GSPLTRANS` | GSPL Transmission Limited | 0 | 5 | Key ratios, Fundamentals |
| `SHIVACEM` | Shiva Cement Limited | 0 | 5 | Key ratios, Fundamentals |
| `SILLVERTON` | Sillverton Industries Limited | 0 | 5 | Key ratios, Fundamentals |
| `-` | - | 0 | 4 | Coverage |
| `AMAL` | Amal Limited | 0 | 4 | Key ratios, Fundamentals |
| `ARCIL` | Asset Reconstruction Company (India) Limited | 0 | 4 | Key ratios, Fundamentals |
| `ATOMBERG` | Atomberg Technologies Limited | 0 | 4 | Key ratios, Fundamentals |
| `CARLINDIA` | Carlsberg India Limited | 0 | 4 | Key ratios, Fundamentals |
| `ESFL` | Essen Speciality Films Limited | 0 | 4 | Key ratios, Fundamentals |
| `HOTELPOLO` | Hotel Polo Towers Limited | 0 | 4 | Key ratios, Fundamentals |
| `HTEL` | Hy-Tech Engineers Limited | 0 | 4 | Key ratios, Fundamentals |
| `MPIMANIPAL` | Manipal Payment and Identity Solutions Limited | 0 | 4 | Key ratios, Fundamentals |
| `PRANAV` | Pranav Constructions Limited | 0 | 4 | Key ratios, Fundamentals |
| `SAMBANDAM` | Sambandam Spinning Mills Limited | 0 | 4 | Key ratios, Fundamentals |
| `SVATANTRA` | Svatantra Microfin Limited | 0 | 4 | Key ratios, Fundamentals |
| `TIERAMET` | Tieramet Limited | 0 | 4 | Key ratios, Fundamentals |
| `TRIVENIPT` | Triveni Power Transmission Limited | 0 | 4 | Key ratios, Fundamentals |
| `VEEGALAND` | Veegaland Developers Limited | 0 | 4 | Key ratios, Fundamentals |
| `ZETWERK` | Zetwerk Manufacturing Businesses Limited | 0 | 4 | Key ratios, Fundamentals |
| `ADROITIND` | Adroit Industries (India) Limited | 0 | 3 | Key ratios, Fundamentals |
| `ALFREDHE` | Alfred Herbert India Limited | 0 | 3 | Key ratios, Fundamentals |
| `ANDREWYU` | Andrew Yule & Company Limited | 0 | 3 | Key ratios, Fundamentals |
| `ANSALBU` | Ansal Buildwell Limited | 0 | 3 | Key ratios, Fundamentals |
| `AONESTEELS` | A-One Steels India Limited | 0 | 3 | Key ratios, Fundamentals |
| `APPLCONTNR` | APPL Containers Limited | 0 | 3 | Key ratios, Fundamentals |
| `ARE&M` | Amara Raja Energy & Mobility Limited | 0 | 3 | Key ratios, Fundamentals |
| `BAHETI` | Baheti Recycling Industries Limited | 0 | 3 | Key ratios, Fundamentals |
| `BCSSL` | Bombay Coated and Special Steels Limited | 0 | 3 | Key ratios, Fundamentals |
| `BONFIG` | Bonfiglioli Transmissions Limited | 0 | 3 | Key ratios, Fundamentals |
| `BRIGHTOUTD` | Bright Outdoor Media Limited | 0 | 3 | Key ratios, Fundamentals |
| `CRSL` | Cressanda Railway Solutions Limited | 0 | 3 | Key ratios, Fundamentals |
| `DEEPA` | Deepa Jewellers Limited | 0 | 3 | Key ratios, Fundamentals |
| `DRAGARWQ` | Dr Agarwals Eye Hospital Limited | 0 | 3 | Key ratios, Fundamentals |
| `EBIX` | EBIX Limited | 0 | 3 | Key ratios, Fundamentals |
| `EDUCOMP` | Educomp Solutions Limited | 0 | 3 | Key ratios, Fundamentals |
| `ELEVATE` | Elevate Campuses Limited | 0 | 3 | Key ratios, Fundamentals |

## Key ratios

### Errors

None.

### Warnings

| Symbol | Name | Field | Problem |
|---|---|---|---|
| `AASTHA` | Aastha Spintex Limited | Company Essentials | no Finology ratio row |
| `ABSLAMC` | Aditya Birla Sun Life AMC Limited | Net Profit | empty value |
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
| `APPLCONTNR` | APPL Containers Limited | Company Essentials | no Finology ratio row |
| `ARCIL` | Asset Reconstruction Company (India) Limited | Company Essentials | no Finology ratio row |
| `ARCL` | ARCL Organics Limited | Company Essentials | no Finology ratio row |
| `ARDEE` | Ardee Industries Limited | Company Essentials | no Finology ratio row |
| `ARE&M` | Amara Raja Energy & Mobility Limited | Company Essentials | no Finology ratio row (source rejects symbols containing &) |
| `ARHAM` | Arham Technologies Limited | Company Essentials | no Finology ratio row |
| `ARMEE` | ArMee Infotech Limited | Company Essentials | no Finology ratio row |
| `ARSSBL` | Anand Rathi Share and Stock Brokers Limited | Net Profit | empty value |
| `ARYAMAN` | Aryaman Financial Services Limited | Company Essentials | no Finology ratio row |
| `ASIANTNE` | Asian Tea & Exports Limited | Company Essentials | no Finology ratio row |
| `ASSAMENT` | Assam Entrade Limited | Company Essentials | no Finology ratio row |
| `ATOMBERG` | Atomberg Technologies Limited | Company Essentials | no Finology ratio row |
| `AUSTENG` | Austin Engineering Company Limited | Company Essentials | no Finology ratio row |
| `AVANCE` | Avance Technologies Limited | Company Essentials | no Finology ratio row |
| `AXTEL` | Axtel Industries Limited | Company Essentials | no Finology ratio row |
| `AYE` | Aye Finance Limited | Net Profit | empty value |
| `AZADIND` | Azad India Mobility Limited | Company Essentials | no Finology ratio row |
| `BAHETI` | Baheti Recycling Industries Limited | Company Essentials | no Finology ratio row |
| `BCSSL` | Bombay Coated and Special Steels Limited | Company Essentials | no Finology ratio row |
| `BELDING` | Belding India Limited | Company Essentials | no Finology ratio row |
| `BENARAS` | Benares Hotels Limited | Company Essentials | no Finology ratio row |
| `BGLOBAL` | Bharatiya Global Infomedia Limited | Company Essentials | no Finology ratio row |
| `BLSPOLY` | BLS Polymers Limited | Company Essentials | no Finology ratio row |
| `BLUECLOUDS` | Blue Cloud Softech Solutions Limited | Company Essentials | no Finology ratio row |
| `BONFIG` | Bonfiglioli Transmissions Limited | Company Essentials | no Finology ratio row |
| `BPLPHARMA` | Bharat Parenterals Limited | Company Essentials | no Finology ratio row |
| `BRAHMINFRA` | Brahmaputra Infrastructure Limited | Company Essentials | no Finology ratio row |
| `BRAHMVIRAT` | BRAHM VIRAT INDUSTRIES CORPORATION LIMITED | Company Essentials | no Finology ratio row |
| `BRIGHTBR` | Bright Brothers Limited | Company Essentials | no Finology ratio row |
| `BRIGHTOUTD` | Bright Outdoor Media Limited | Company Essentials | no Finology ratio row |
| `CARLINDIA` | Carlsberg India Limited | Company Essentials | no Finology ratio row |
| `CEREBRAINT` | Cerebra Integrated Technologies Limited | Company Essentials | no Finology ratio row |
| `CFEL` | Confidence Futuristic Energetech Limited | Company Essentials | no Finology ratio row |
| `CGVAK` | CG Vak Software & Exports Limited | Company Essentials | no Finology ratio row |
| `CHEMCRUX` | Chemcrux Enterprises Limited | Company Essentials | no Finology ratio row |
| `CMICABLES` | CMI Limited | Company Essentials | no Finology ratio row |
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
| `EDUCOMP` | Educomp Solutions Limited | Company Essentials | no Finology ratio row |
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
| `HOTELPOLO` | Hotel Polo Towers Limited | Company Essentials | no Finology ratio row |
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
| `KIRLOSIND` | Kirloskar Industries Limited | Enterprise Value | not published in Company Essentials |
| `KIRLOSIND` | Kirloskar Industries Limited | Cash | not published in Company Essentials |
| `KIRLOSIND` | Kirloskar Industries Limited | Debt | not published in Company Essentials |
| `KJMCFIN` | KJMC Financial Services Limited | Company Essentials | no Finology ratio row |
| `KSE` | KSE Limited | Company Essentials | no Finology ratio row |
| `LADDERUP` | Ladderup Finance Limited | Company Essentials | no Finology ratio row |
| `LAKSHMIMIL` | Lakshmi Mills Company Limited | Company Essentials | no Finology ratio row |
| `LALBABA` | Lalbaba Engineering Limited | Company Essentials | no Finology ratio row |
| `LANCER` | Lancer Container Lines Limited | Company Essentials | no Finology ratio row |
| `LASA` | Lasa Supergenerics Limited | Company Essentials | no Finology ratio row |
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
| `MOM50` | Motilal Oswal Mutual Fund-Permitted | Company Essentials | no Finology ratio row |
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
| `RAJVIR` | Rajvir Industries Limited | Company Essentials | no Finology ratio row |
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
| `SELMC` | SEL Manufacturing Company Limited | Company Essentials | no Finology ratio row |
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
| `SILLVERTON` | Sillverton Industries Limited | Company Essentials | no Finology ratio row |
| `SIMPLXREA` | Simplex Realty Limited | Company Essentials | no Finology ratio row |
| `SKCIL` | Shri Keshav Cements and Infra Limited | Company Essentials | no Finology ratio row |
| `SKIL` | SKIL Infrastructure Limited | Company Essentials | no Finology ratio row |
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
| `SVATANTRA` | Svatantra Microfin Limited | Company Essentials | no Finology ratio row |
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
| `UJINPHARMA` | Ujin Pharma Limited | Company Essentials | no Finology ratio row |
| `UNIVAFOODS` | Univa Foods Limited | Company Essentials | no Finology ratio row |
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
| `WARDINMOBI` | Wardwizard Innovations & Mobility Limited | Company Essentials | no Finology ratio row |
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
| `AASTHA` | Aastha Spintex Limited | P/E | no value from analyst metrics or Finology |
| `ABB` | ABB India Limited | About | company description empty |
| `ABBOTINDIA` | Abbott India Limited | About | company description empty |
| `ABCAPITAL` | Aditya Birla Capital Limited | About | company description empty |
| `ACEVECTOR` | AceVector Limited | P/E | no value from analyst metrics or Finology |
| `ACGL` | Automobile Corporation of Goa Limited | ROCE | no value from analyst metrics or Finology |
| `ADANIENSOL` | Adani Energy Solutions Limited | About | company description empty |
| `ADANIGREEN` | Adani Green Energy Limited | About | company description empty |
| `ADANIPOWER` | Adani Power Limited | About | company description empty |
| `ADDIND` | Addi Industries Limited | ROCE | no value from analyst metrics or Finology |
| `ADROITIND` | Adroit Industries (India) Limited | ROE | no value from analyst metrics or Finology |
| `ADROITIND` | Adroit Industries (India) Limited | ROCE | no value from analyst metrics or Finology |
| `ADVIKCA` | Advik Capital Limited | P/E | no value from analyst metrics or Finology |
| `AGL` | Allcargo Global Limited | P/E | no value from analyst metrics or Finology |
| `AGOL` | Ashapuri Gold Ornament Limited | ROCE | no value from analyst metrics or Finology |
| `ALFREDHE` | Alfred Herbert India Limited | ROE | no value from analyst metrics or Finology |
| `ALFREDHE` | Alfred Herbert India Limited | ROCE | no value from analyst metrics or Finology |
| `ALKEM` | Alkem Laboratories Limited | About | company description empty |
| `ALUFLUOR` | Alufluoride Limited | ROCE | no value from analyst metrics or Finology |
| `AMAL` | Amal Limited | Market Cap | no value from analyst metrics or Finology |
| `AMAL` | Amal Limited | ROE | no value from analyst metrics or Finology |
| `AMAL` | Amal Limited | ROCE | no value from analyst metrics or Finology |
| `AMBUJACEM` | Ambuja Cements Limited | About | company description empty |
| `ANDREWYU` | Andrew Yule & Company Limited | P/E | no value from analyst metrics or Finology |
| `ANDREWYU` | Andrew Yule & Company Limited | ROCE | no value from analyst metrics or Finology |
| `ANNAPURNA` | Annapurna Swadisht Limited | Promoter Holding | no value from analyst metrics or Finology |
| `ANNU` | Annu Projects Limited | ROCE | no value from analyst metrics or Finology |
| `ANSALBU` | Ansal Buildwell Limited | P/E | no value from analyst metrics or Finology |
| `ANSALBU` | Ansal Buildwell Limited | ROCE | no value from analyst metrics or Finology |
| `AONESTEELS` | A-One Steels India Limited | ROE | no value from analyst metrics or Finology |
| `AONESTEELS` | A-One Steels India Limited | ROCE | no value from analyst metrics or Finology |
| `APARINDS` | Apar Industries Limited | About | company description empty |
| `APLAPOLLO` | APL Apollo Tubes Limited | About | company description empty |
| `APPLCONTNR` | APPL Containers Limited | Peers | no peer list |
| `APPLCONTNR` | APPL Containers Limited | Promoter Holding | no value from analyst metrics or Finology |
| `ARCIL` | Asset Reconstruction Company (India) Limited | Market Cap | no value from analyst metrics or Finology |
| `ARCIL` | Asset Reconstruction Company (India) Limited | ROE | no value from analyst metrics or Finology |
| `ARCIL` | Asset Reconstruction Company (India) Limited | ROCE | no value from analyst metrics or Finology |
| `ARCL` | ARCL Organics Limited | P/B | no value from analyst metrics or Finology |
| `ARCL` | ARCL Organics Limited | Book Value (TTM) | no value from analyst metrics or Finology |
| `ARCL` | ARCL Organics Limited | ROE | no value from analyst metrics or Finology |
| `ARCL` | ARCL Organics Limited | ROCE | no value from analyst metrics or Finology |
| `ARDEE` | Ardee Industries Limited | P/E | no value from analyst metrics or Finology |
| `ARE&M` | Amara Raja Energy & Mobility Limited | ROE | no value from analyst metrics or Finology |
| `ARE&M` | Amara Raja Energy & Mobility Limited | ROCE | no value from analyst metrics or Finology |
| `ARHAM` | Arham Technologies Limited | Promoter Holding | no value from analyst metrics or Finology |
| `ARYAMAN` | Aryaman Financial Services Limited | ROCE | no value from analyst metrics or Finology |
| `ASHOKLEY` | Ashok Leyland Limited | About | company description empty |
| `ASSAMENT` | Assam Entrade Limited | ROCE | no value from analyst metrics or Finology |
| `ATHERENERG` | Ather Energy Limited | About | company description empty |
| `ATOMBERG` | Atomberg Technologies Limited | P/E | no value from analyst metrics or Finology |
| `ATOMBERG` | Atomberg Technologies Limited | P/B | no value from analyst metrics or Finology |
| `ATOMBERG` | Atomberg Technologies Limited | Promoter Holding | no value from analyst metrics or Finology |
| `AUBANK` | AU Small Finance Bank Limited | About | company description empty |
| `AUROPHARMA` | Aurobindo Pharma Limited | About | company description empty |
| `AUSTENG` | Austin Engineering Company Limited | ROCE | no value from analyst metrics or Finology |
| `AXTEL` | Axtel Industries Limited | P/E | no value from analyst metrics or Finology |
| `AZADIND` | Azad India Mobility Limited | P/E | no value from analyst metrics or Finology |
| `BAHETI` | Baheti Recycling Industries Limited | P/E | no value from analyst metrics or Finology |
| `BAHETI` | Baheti Recycling Industries Limited | Promoter Holding | no value from analyst metrics or Finology |
| `BAJAJHFL` | Bajaj Housing Finance Limited | About | company description empty |
| `BAJAJHLDNG` | Bajaj Holdings & Investment Limited | About | company description empty |
| `BANKBARODA` | Bank of Baroda | About | company description empty |
| `BANKINDIA` | Bank of India | About | company description empty |
| `BCSSL` | Bombay Coated and Special Steels Limited | ROE | no value from analyst metrics or Finology |
| `BCSSL` | Bombay Coated and Special Steels Limited | ROCE | no value from analyst metrics or Finology |
| `BEL` | Bharat Electronics Limited | About | company description empty |
| `BELDING` | Belding India Limited | P/E | no value from analyst metrics or Finology |
| `BENARAS` | Benares Hotels Limited | P/E | no value from analyst metrics or Finology |
| `BHARATFORG` | Bharat Forge Limited | About | company description empty |
| `BHARTIHEXA` | Bharti Hexacom Limited | About | company description empty |
| `BHEL` | Bharat Heavy Electricals Limited | About | company description empty |
| `BIOCON` | Biocon Limited | About | company description empty |
| `BLSPOLY` | BLS Polymers Limited | P/E | no value from analyst metrics or Finology |
| `BLUECLOUDS` | Blue Cloud Softech Solutions Limited | ROCE | no value from analyst metrics or Finology |
| `BONFIG` | Bonfiglioli Transmissions Limited | ROE | no value from analyst metrics or Finology |
| `BONFIG` | Bonfiglioli Transmissions Limited | ROCE | no value from analyst metrics or Finology |
| `BOSCHLTD` | Bosch Limited | About | company description empty |
| `BRAHMVIRAT` | BRAHM VIRAT INDUSTRIES CORPORATION LIMITED | P/E | no value from analyst metrics or Finology |
| `BRIGHTOUTD` | Bright Outdoor Media Limited | Market Cap | no value from analyst metrics or Finology |
| `BRIGHTOUTD` | Bright Outdoor Media Limited | ROCE | no value from analyst metrics or Finology |
| `CANBK` | Canara Bank | About | company description empty |
| `CARLINDIA` | Carlsberg India Limited | Peers | no peer list |
| `CARLINDIA` | Carlsberg India Limited | P/B | no value from analyst metrics or Finology |
| `CARLINDIA` | Carlsberg India Limited | Promoter Holding | no value from analyst metrics or Finology |
| `CEREBRAINT` | Cerebra Integrated Technologies Limited | P/E | no value from analyst metrics or Finology |
| `CGPOWER` | CG Power and Industrial Solutions Limited | About | company description empty |
| `CHOLAFIN` | Cholamandalam Investment and Finance Company Limited | About | company description empty |
| `COFORGE` | Coforge Limited | About | company description empty |
| `CRSL` | Cressanda Railway Solutions Limited | P/E | no value from analyst metrics or Finology |
| `CRSL` | Cressanda Railway Solutions Limited | Promoter Holding | no value from analyst metrics or Finology |
| `CUMMINSIND` | Cummins India Limited | About | company description empty |
| `DABUR` | Dabur India Limited | About | company description empty |
| `DEEPA` | Deepa Jewellers Limited | ROE | no value from analyst metrics or Finology |
| `DEEPA` | Deepa Jewellers Limited | ROCE | no value from analyst metrics or Finology |
| `DHATRE` | Dhatre Udyog Limited | P/E | no value from analyst metrics or Finology |
| `DIXON` | Dixon Technologies (India) Limited | About | company description empty |
| `DLF` | DLF Limited | About | company description empty |
| `DMART` | Avenue Supermarts Limited | About | company description empty |
| `DOLLEX` | Dollex Agrotech Limited | ROCE | no value from analyst metrics or Finology |
| `DRAGARWQ` | Dr Agarwals Eye Hospital Limited | ROE | no value from analyst metrics or Finology |
| `DRAGARWQ` | Dr Agarwals Eye Hospital Limited | ROCE | no value from analyst metrics or Finology |
| `EASTWEST` | East West Freight Carriers Limited | P/E | no value from analyst metrics or Finology |
| `EBIX` | EBIX Limited | P/E | no value from analyst metrics or Finology |
| `EBIX` | EBIX Limited | P/B | no value from analyst metrics or Finology |
| `EDELALTS` | EAAA India Alternatives Limited | P/B | no value from analyst metrics or Finology |
| `EDELALTS` | EAAA India Alternatives Limited | Book Value (TTM) | no value from analyst metrics or Finology |
| `EDELALTS` | EAAA India Alternatives Limited | ROCE | no value from analyst metrics or Finology |
| `EDELALTS` | EAAA India Alternatives Limited | Promoter Holding | no value from analyst metrics or Finology |
| `EDUCOMP` | Educomp Solutions Limited | P/E | no value from analyst metrics or Finology |
| `EDUCOMP` | Educomp Solutions Limited | P/B | no value from analyst metrics or Finology |
| `EKI` | EKI Energy Services Limited | P/E | no value from analyst metrics or Finology |
| `ELEVATE` | Elevate Campuses Limited | ROE | no value from analyst metrics or Finology |
| `ELEVATE` | Elevate Campuses Limited | ROCE | no value from analyst metrics or Finology |
| `ELPROINTL` | Elpro International Limited | ROCE | no value from analyst metrics or Finology |
| `ENCUBE` | Encube Ethicals Limited | Promoter Holding | no value from analyst metrics or Finology |
| `ENKEIWHEL` | Enkei Wheels (India) Limited | P/E | no value from analyst metrics or Finology |
| `ENNATURE` | Ennature Bio Pharma Limited | P/E | no value from analyst metrics or Finology |
| `ENNATURE` | Ennature Bio Pharma Limited | P/B | no value from analyst metrics or Finology |
| `ENNATURE` | Ennature Bio Pharma Limited | Book Value (TTM) | no value from analyst metrics or Finology |
| `ENNATURE` | Ennature Bio Pharma Limited | ROE | no value from analyst metrics or Finology |
| `ENNATURE` | Ennature Bio Pharma Limited | ROCE | no value from analyst metrics or Finology |
| `ENNATURE` | Ennature Bio Pharma Limited | Promoter Holding | no value from analyst metrics or Finology |
| `ENRIN` | Siemens Energy India Limited | About | company description empty |
| `ESFL` | Essen Speciality Films Limited | P/E | no value from analyst metrics or Finology |
| `ESFL` | Essen Speciality Films Limited | ROCE | no value from analyst metrics or Finology |
| `ESFL` | Essen Speciality Films Limited | Promoter Holding | no value from analyst metrics or Finology |
| `ETERNAL` | ETERNAL LIMITED | About | company description empty |
| `FEDERALBNK` | The Federal Bank Limited | About | company description empty |
| `FIBE` | Social Worth Technologies Limited | Promoter Holding | no value from analyst metrics or Finology |
| `FORTIS` | Fortis Healthcare Limited | About | company description empty |
| `FUSIONCX` | Fusion CX Limited | ROE | no value from analyst metrics or Finology |
| `FUSIONCX` | Fusion CX Limited | ROCE | no value from analyst metrics or Finology |
| `GAIL` | GAIL (India) Limited | About | company description empty |
| `GERMAN` | German Green Steel and Power Limited | ROE | no value from analyst metrics or Finology |
| `GERMAN` | German Green Steel and Power Limited | ROCE | no value from analyst metrics or Finology |
| `GICRE` | General Insurance Corporation of India | About | company description empty |
| `GLASSWALL` | Glass Wall Systems (India) Limited | ROE | no value from analyst metrics or Finology |
| `GLASSWALL` | Glass Wall Systems (India) Limited | ROCE | no value from analyst metrics or Finology |
| `GLENMARK` | Glenmark Pharmaceuticals Limited | About | company description empty |
| `GMRAIRPORT` | GMR AIRPORTS LIMITED | About | company description empty |
| `GMRP&UI` | GMR Power and Urban Infra Limited | P/E | no value from analyst metrics or Finology |
| `GMRP&UI` | GMR Power and Urban Infra Limited | ROCE | no value from analyst metrics or Finology |
| `GODREJCP` | Godrej Consumer Products Limited | About | company description empty |
| `GROWW` | Billionbrains Garage Ventures Limited | About | company description empty |
| `GSPLTRANS` | GSPL Transmission Limited | P/E | no value from analyst metrics or Finology |
| `GSPLTRANS` | GSPL Transmission Limited | EPS (TTM) | no value from analyst metrics or Finology |
| `GSPLTRANS` | GSPL Transmission Limited | ROE | no value from analyst metrics or Finology |
| `GSPLTRANS` | GSPL Transmission Limited | ROCE | no value from analyst metrics or Finology |
| `GUJVICTORY` | Gujarat Victory Forgings Limited | Promoter Holding | no value from analyst metrics or Finology |
| `GVT&D` | GE Vernova T&D India Limited | About | company description empty |
| `HAVELLS` | Havells India Limited | About | company description empty |
| `HDBFS` | HDB Financial Services Limited | About | company description empty |
| `HDFCAMC` | HDFC Asset Management Company Limited | About | company description empty |
| `HDFIRE` | HD Fire Protect Limited | ROCE | no value from analyst metrics or Finology |
| `HEGRAPHITE` | HEG Limited | P/E | no value from analyst metrics or Finology |
| `HEGRAPHITE` | HEG Limited | P/B | no value from analyst metrics or Finology |
| `HINDALUMI` | Hind Aluminium Industries Limited | ROCE | no value from analyst metrics or Finology |
| `HINDCOPPER` | Hindustan Copper Limited | About | company description empty |
| `HINDPETRO` | Hindustan Petroleum Corporation Limited | About | company description empty |
| `HINDZINC` | Hindustan Zinc Limited | About | company description empty |
| `HOTELPOLO` | Hotel Polo Towers Limited | Peers | no peer list |
| `HOTELPOLO` | Hotel Polo Towers Limited | P/B | no value from analyst metrics or Finology |
| `HOTELPOLO` | Hotel Polo Towers Limited | Promoter Holding | no value from analyst metrics or Finology |
| `HTEL` | Hy-Tech Engineers Limited | Market Cap | no value from analyst metrics or Finology |
| `HTEL` | Hy-Tech Engineers Limited | ROE | no value from analyst metrics or Finology |
| `HTEL` | Hy-Tech Engineers Limited | ROCE | no value from analyst metrics or Finology |
| `HYUNDAI` | Hyundai Motor India Limited | About | company description empty |
| `ICICIAMC` | ICICI Prudential Asset Management Company Limited | About | company description empty |
| `ICICIGI` | ICICI Lombard General Insurance Company Limited | About | company description empty |
| `IDBI` | IDBI Bank Limited | About | company description empty |
| `IDFCFIRSTB` | IDFC First Bank Limited | About | company description empty |
| `IGLSPIRITS` | IGL Spirits Limited | P/E | no value from analyst metrics or Finology |
| `INCRDFIN` | InCred Holdings Limited | Promoter Holding | no value from analyst metrics or Finology |
| `INDHOTEL` | The Indian Hotels Company Limited | About | company description empty |
| `INDIANB` | Indian Bank | About | company description empty |
| `INDIGO` | InterGlobe Aviation Limited | About | company description empty |
| `INDOKEM` | Indokem Limited | ROCE | no value from analyst metrics or Finology |
| `INDTONER` | Indian Toners & Developers Limited | Market Cap | no value from analyst metrics or Finology |
| `INDTONER` | Indian Toners & Developers Limited | ROCE | no value from analyst metrics or Finology |
| `INDUSINDBK` | IndusInd Bank Ltd | About | company description empty |
| `INDUSTOWER` | Indus Towers Limited | About | company description empty |
| `INFINIUM` | Infinium Pharmachem Limited | Promoter Holding | no value from analyst metrics or Finology |
| `IOC` | Indian Oil Corporation Limited | About | company description empty |
| `IRFC` | Indian Railway Finance Corporation Limited | About | company description empty |
| `ISTLTD` | I S T Limited | ROE | no value from analyst metrics or Finology |
| `ISTLTD` | I S T Limited | ROCE | no value from analyst metrics or Finology |
| `J&KBANK` | The Jammu & Kashmir Bank Limited | ROCE | no value from analyst metrics or Finology |
| `JENBURPH` | Jenburkt Pharmaceuticals Limited | ROCE | no value from analyst metrics or Finology |
| `JINDALSTEL` | JINDAL STEEL LIMITED | About | company description empty |
| `JIOFIN` | Jio Financial Services Limited | About | company description empty |
| `JKSHAH` | J.K.Shah Commerce Education Limited | P/E | no value from analyst metrics or Finology |
| `JKSHAH` | J.K.Shah Commerce Education Limited | Promoter Holding | no value from analyst metrics or Finology |
| `JPL` | Jio Platforms Limited | ROE | no value from analyst metrics or Finology |
| `JPL` | Jio Platforms Limited | ROCE | no value from analyst metrics or Finology |
| `JSIPL` | Jindal Supreme (India) Limited | ROE | no value from analyst metrics or Finology |
| `JSIPL` | Jindal Supreme (India) Limited | ROCE | no value from analyst metrics or Finology |
| `JSL` | Jindal Stainless Limited | About | company description empty |
| `JSWDULUX` | JSW Dulux Limited | About | company description empty |
| `JSWDULUX` | JSW Dulux Limited | Peers | no peer list |
| `JSWENERGY` | JSW Energy Limited | About | company description empty |
| `JSWINFRA` | JSW Infrastructure Limited | About | company description empty |
| `JSWSTEEL` | JSW Steel Ltd | About | company description empty |
| `JYOTIRES` | Jyoti Resins & Adhesives Limited | ROCE | no value from analyst metrics or Finology |
| `KALYANKJIL` | Kalyan Jewellers India Limited | About | company description empty |
| `KAMANWALA` | Kamanwala Housing Construction Limited | P/E | no value from analyst metrics or Finology |
| `KANCOTEA` | Kanco Tea & Industries Limited | P/E | no value from analyst metrics or Finology |
| `KANCOTEA` | Kanco Tea & Industries Limited | ROCE | no value from analyst metrics or Finology |
| `KANOHAR` | Kanohar Electricals Limited | ROE | no value from analyst metrics or Finology |
| `KANOHAR` | Kanohar Electricals Limited | ROCE | no value from analyst metrics or Finology |
| `KHAZANCHI` | Khazanchi Jewellers Limited | Market Cap | no value from analyst metrics or Finology |
| `KHAZANCHI` | Khazanchi Jewellers Limited | ROCE | no value from analyst metrics or Finology |
| `KJMCFIN` | KJMC Financial Services Limited | ROCE | no value from analyst metrics or Finology |
| `KSE` | KSE Limited | ROCE | no value from analyst metrics or Finology |
| `LAKSHMIMIL` | Lakshmi Mills Company Limited | Market Cap | no value from analyst metrics or Finology |
| `LAKSHMIMIL` | Lakshmi Mills Company Limited | ROCE | no value from analyst metrics or Finology |
| `LALBABA` | Lalbaba Engineering Limited | Promoter Holding | no value from analyst metrics or Finology |
| `LANCER` | Lancer Container Lines Limited | ROCE | no value from analyst metrics or Finology |
| `LASA` | Lasa Supergenerics Limited | P/E | no value from analyst metrics or Finology |
| `LAURUSLABS` | Laurus Labs Limited | About | company description empty |
| `LCCPROJECT` | LCC Projects Limited | ROE | no value from analyst metrics or Finology |
| `LCCPROJECT` | LCC Projects Limited | ROCE | no value from analyst metrics or Finology |
| `LENSKART` | Lenskart Solutions Limited | About | company description empty |
| `LGEINDIA` | LG Electronics India Limited | About | company description empty |
| `LICI` | Life Insurance Corporation Of India | About | company description empty |
| `LINDEINDIA` | Linde India Limited | About | company description empty |
| `LKPSEC` | LKP Securities Limited | ROCE | no value from analyst metrics or Finology |
| `LLOYDSME` | Lloyds Metals And Energy Limited | About | company description empty |
| `LODHA` | Lodha Developers Limited | About | company description empty |
| `LTF` | L&T Finance Limited | About | company description empty |
| `LTM` | LTM Limited | About | company description empty |
| `LUPIN` | Lupin Limited | About | company description empty |
| `M&M` | Mahindra & Mahindra Ltd | About | company description empty |
| `M&MFIN` | Mahindra & Mahindra Financial Services Limited | ROE | no value from analyst metrics or Finology |
| `M&MFIN` | Mahindra & Mahindra Financial Services Limited | ROCE | no value from analyst metrics or Finology |
| `MAHABANK` | Bank of Maharashtra | About | company description empty |
| `MAHACOAL` | Mahanadi Coalfields Limited | ROE | no value from analyst metrics or Finology |
| `MAHACOAL` | Mahanadi Coalfields Limited | ROCE | no value from analyst metrics or Finology |
| `MAKERSL` | Makers Laboratories Limited | ROCE | no value from analyst metrics or Finology |
| `MANIPALHOS` | Manipal Health Enterprises Limited | About | company description empty |
| `MANKIND` | Mankind Pharma Limited | About | company description empty |
| `MARICO` | Marico Limited | About | company description empty |
| `MAXHEALTH` | Max Healthcare Institute Limited | About | company description empty |
| `MAZDOCK` | Mazagon Dock Shipbuilders Limited | About | company description empty |
| `MCX` | Multi Commodity Exchange of India Limited | About | company description empty |
| `MEDICAPQ` | Medi Caps Limited | P/E | no value from analyst metrics or Finology |
| `MEESHO` | Meesho Limited | About | company description empty |
| `MEHTAHITEC` | Mehta Hitech Industries Limited | P/B | no value from analyst metrics or Finology |
| `MEHTAHITEC` | Mehta Hitech Industries Limited | Promoter Holding | no value from analyst metrics or Finology |
| `MIIL` | Meghna Infracon Infrastructure Limited | ROCE | no value from analyst metrics or Finology |
| `MILEGEARS` | Milestone Gears Limited | P/E | no value from analyst metrics or Finology |
| `MILEGEARS` | Milestone Gears Limited | Promoter Holding | no value from analyst metrics or Finology |
| `MITSU` | Mitsu Chem Plast Limited | Market Cap | no value from analyst metrics or Finology |
| `MITSU` | Mitsu Chem Plast Limited | ROCE | no value from analyst metrics or Finology |
| `MKEXIM` | M.K. Exim (India) Limited | ROE | no value from analyst metrics or Finology |
| `MKEXIM` | M.K. Exim (India) Limited | ROCE | no value from analyst metrics or Finology |
| `MKJEWELS` | M. K. Sons Fine Jewels Limited | ROE | no value from analyst metrics or Finology |
| `MKJEWELS` | M. K. Sons Fine Jewels Limited | ROCE | no value from analyst metrics or Finology |
| `MLKFOOD` | Milkfood Limited | P/E | no value from analyst metrics or Finology |
| `MOHITE` | Mohite Industries Limited | ROCE | no value from analyst metrics or Finology |
| `MOM50` | Motilal Oswal Mutual Fund-Permitted | Peers | no peer list |
| `MOM50` | Motilal Oswal Mutual Fund-Permitted | Market Cap | no value from analyst metrics or Finology |
| `MOM50` | Motilal Oswal Mutual Fund-Permitted | P/E | no value from analyst metrics or Finology |
| `MOM50` | Motilal Oswal Mutual Fund-Permitted | P/B | no value from analyst metrics or Finology |
| `MOM50` | Motilal Oswal Mutual Fund-Permitted | EPS (TTM) | no value from analyst metrics or Finology |
| `MOM50` | Motilal Oswal Mutual Fund-Permitted | Book Value (TTM) | no value from analyst metrics or Finology |
| `MOM50` | Motilal Oswal Mutual Fund-Permitted | ROE | no value from analyst metrics or Finology |
| `MOM50` | Motilal Oswal Mutual Fund-Permitted | ROCE | no value from analyst metrics or Finology |
| `MOM50` | Motilal Oswal Mutual Fund-Permitted | Promoter Holding | no value from analyst metrics or Finology |
| `MOMSBELIEF` | Rays of Belief Limited | ROE | no value from analyst metrics or Finology |
| `MOMSBELIEF` | Rays of Belief Limited | ROCE | no value from analyst metrics or Finology |
| `MONEYVIEW` | Moneyview Limited | ROE | no value from analyst metrics or Finology |
| `MONEYVIEW` | Moneyview Limited | ROCE | no value from analyst metrics or Finology |
| `MOTHERSON` | Samvardhana Motherson International Limited | About | company description empty |
| `MPDL` | MPDL Limited | P/E | no value from analyst metrics or Finology |
| `MPIMANIPAL` | Manipal Payment and Identity Solutions Limited | Market Cap | no value from analyst metrics or Finology |
| `MPIMANIPAL` | Manipal Payment and Identity Solutions Limited | ROE | no value from analyst metrics or Finology |
| `MPIMANIPAL` | Manipal Payment and Identity Solutions Limited | ROCE | no value from analyst metrics or Finology |
| `MRF` | MRF Limited | About | company description empty |
| `MSL` | Mangalam Seeds Limited | ROCE | no value from analyst metrics or Finology |
| `MUTHOOTFIN` | Muthoot Finance Limited | About | company description empty |
| `MYSORPETRO` | Mysore Petro Chemicals Limited | ROCE | no value from analyst metrics or Finology |
| `NAM-INDIA` | Nippon Life India Asset Management Limited | About | company description empty |
| `NATIONALUM` | National Aluminium Company Limited | About | company description empty |
| `NAUKRI` | Info Edge (India) Limited | About | company description empty |
| `NHPC` | NHPC Limited | About | company description empty |
| `NMDC` | NMDC Limited | About | company description empty |
| `NTCIND` | NTC Industries Limited | ROCE | no value from analyst metrics or Finology |
| `NTPCGREEN` | NTPC Green Energy Limited | About | company description empty |
| `NYKAA` | FSN E-Commerce Ventures Limited | About | company description empty |
| `OBEROIRLTY` | Oberoi Realty Limited | About | company description empty |
| `OFSS` | Oracle Financial Services Software Limited | About | company description empty |
| `OIL` | Oil India Limited | About | company description empty |
| `OLIL` | Oneclick Logistics India Limited | ROCE | no value from analyst metrics or Finology |
| `OLIL` | Oneclick Logistics India Limited | Promoter Holding | no value from analyst metrics or Finology |
| `ONEGLOBAL` | One Global Service Provider Limited | ROCE | no value from analyst metrics or Finology |
| `OPTIFIN` | Optimus Finance Limited | ROCE | no value from analyst metrics or Finology |
| `ORIENTCABL` | Orient Cables (India) Limited | ROCE | no value from analyst metrics or Finology |
| `PACIFICI` | Pacific Industries Limited | ROCE | no value from analyst metrics or Finology |
| `PANCHMAHQ` | Panchmahal Steel Limited | P/E | no value from analyst metrics or Finology |

_+165 more in the JSON report._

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
| `-` | - | analysis.json | stale: generated 39.2h ago |
| `-` | - | shareholding.json | stale: generated 484h ago |
| `-` | - | dependencies.json | stale: generated 217.9h ago |
| `-` | - | concalls.json | stale: generated 217.1h ago |

## Coverage gap symbols

These areas legitimately have no row for every symbol. First 40 missing symbols per area; the full lists are in the JSON report.

| Area | Missing | First symbols |
|---|---:|---|
| Key ratios | 281 | `AASTHA`, `ACEVECTOR`, `ACGL`, `ADDIND`, `ADROITIND`, `ADVIKCA`, `AGL`, `AGOL`, `ALFREDHE`, `ALPINETEX`, `ALUFLUOR`, `AMAL`, `AMARJOTHI`, `ANDREWYU`, `ANNAPURNA`, `ANNU`, `ANSALBU`, `AONESTEELS`, `APOORVA`, `APPLCONTNR`, `ARCIL`, `ARCL`, `ARDEE`, `ARE&M`, `ARHAM`, `ARMEE`, `ARYAMAN`, `ASIANTNE`, `ASSAMENT`, `ATOMBERG`, `AUSTENG`, `AVANCE`, `AXTEL`, `AZADIND`, `BAHETI`, `BCSSL`, `BELDING`, `BENARAS`, `BGLOBAL`, `BLSPOLY` |
| Shareholding | 1125 | `INDUSINDBK`, `TATAMOTORS`, `POWERINDIA`, `PFC`, `SBIFUNDS`, `TMPV`, `IRFC`, `PAYTM`, `OFSS`, `LLOYDSME`, `ASHOKLEY`, `GODREJCP`, `MCX`, `RECLTD`, `BHARTIHEXA`, `LTF`, `NAM-INDIA`, `NMDC`, `ICICIGI`, `APARINDS`, `YESBANK`, `BAJAJHFL`, `GLENMARK`, `WELCORP`, `NATIONALUM`, `ICICIPRULI`, `DABUR`, `RBLBANK`, `IOB`, `SBICARD`, `MOTILALOFS`, `SUZLON`, `ATHERENERG`, `ALKEM`, `JSL`, `APLAPOLLO`, `RADICO`, `HDBFS`, `PIRAMALFIN`, `ABBOTINDIA` |
| Company news | 296 | `HINDUNILVR`, `ICICIAMC`, `HDFCAMC`, `NAM-INDIA`, `ICICIGI`, `BAJAJHFL`, `FORTIS`, `ICICIPRULI`, `ABBOTINDIA`, `ANTHEM`, `FACT`, `IPCALAB`, `BERGEPAINT`, `HUDCO`, `SAILIFE`, `HSCL`, `STARHEALTH`, `LALPATHLAB`, `LICHSGFIN`, `NEULANDLAB`, `CHOLAHLDNG`, `SUNDRMFAST`, `PGHH`, `CREDITACC`, `ERIS`, `TBOTEK`, `SARDAEN`, `AARTIIND`, `SUNTV`, `COHANCE`, `DEVYANI`, `DEEPAKFERT`, `CMPDI`, `CHAMBLFERT`, `J&KBANK`, `HORIZONIND`, `FINEORG`, `SYNGENE`, `CARTRADE`, `CONCORDBIO` |
| Financial statements | 823 | `INFY`, `ITC`, `LT`, `NTPC`, `ONGC`, `SBIN`, `SUNPHARMA`, `TATAMOTORS`, `TATASTEEL`, `TCS`, `TITAN`, `WIPRO`, `WAAREEENER`, `ASTERDM`, `ICICIPRULI`, `ATGL`, `IOB`, `MOTILALOFS`, `RADICO`, `COROMANDEL`, `PIRAMALFIN`, `ANTHEM`, `MFSL`, `M&MFIN`, `FLUOROCHEM`, `FACT`, `SONACOMS`, `TATACOMM`, `IPCALAB`, `GLAXO`, `GODREJPROP`, `BERGEPAINT`, `COLPAL`, `GLAND`, `VMM`, `UPL`, `INDOMIM`, `BDL`, `CPPLUS`, `360ONE` |
| Sparklines | 1363 | `LICI`, `ADANIPOWER`, `ETERNAL`, `HINDZINC`, `SHRIRAMFIN`, `DMART`, `ADANIGREEN`, `SOLARINDS`, `TVSMOTOR`, `INDIGO`, `IOC`, `TORNTPHARM`, `HYUNDAI`, `MOTHERSON`, `ADANIENSOL`, `VAML`, `TMCV`, `DLF`, `PIDILITIND`, `ABB`, `TATACAP`, `CHOLAFIN`, `JIOFIN`, `ICICIAMC`, `TRENT`, `BHEL`, `BOSCHLTD`, `CGPOWER`, `SIEMENS`, `CUMMINSIND`, `UNIONBANK`, `POWERINDIA`, `VBL`, `PNB`, `LTM`, `POLYCAB`, `BAJAJHLDNG`, `GROWW`, `BANKBARODA`, `BEL` |
| Documents | 6 | `SVATANTRA`, `SILLVERTON`, `CARLINDIA`, `HOTELPOLO`, `APPLCONTNR`, `UJINPHARMA` |
| Dependencies | 21 | `TRAVELPLUS`, `SPECTSTM`, `BRIGHTOUTD`, `VEEGALAND`, `ARCIL`, `MPIMANIPAL`, `PRANAV`, `DOLLEX`, `CMICABLES`, `BGLOBAL`, `EDUCOMP`, `RAJVIR`, `SKIL`, `UNIVAFOODS`, `MOM50`, `SVATANTRA`, `SILLVERTON`, `CARLINDIA`, `HOTELPOLO`, `APPLCONTNR`, `UJINPHARMA` |
| Concalls | 796 | `TATAMOTORS`, `ICICIPRULI`, `APLAPOLLO`, `BDL`, `KEI`, `NAVINFLUOR`, `MPHASIS`, `AIIL`, `BALKRISIND`, `STLTECH`, `KPRMILL`, `JKCEMENT`, `GODREJIND`, `NLCINDIA`, `3MINDIA`, `CUPID`, `PIIND`, `PTCIL`, `EXIDEIND`, `HSCL`, `UBL`, `ITCHOTELS`, `IREDA`, `TATAINVEST`, `GODFRYPHLP`, `HONAUT`, `MANAPPURAM`, `NEULANDLAB`, `MRPL`, `BLUESTARCO`, `TVSHLTD`, `HATSUN`, `CGCL`, `ITI`, `PGHH`, `IFCI`, `GABRIEL`, `GILLETTE`, `PFOCUS`, `ASAHIINDIA` |
