# Hourly data quality report

Generated: 2027-01-02T08:51:16.899Z
Artifact root: `/home/runner/work/trading_algo/trading_algo/published/frontend/public`
Universe: **1593** stocks

## Summary

- Errors: **0**
- Warnings: **1299**
- Stocks with at least one issue: **656**

### Coverage

| Area | Present | Expected | Coverage | Note |
|---|---:|---:|---:|---|
| Key ratios (Finology row) | 1151 | 1626 | 71% | Every row carries Company Essentials and ratio cards. |
| Company Essentials | 1151 | 1626 | 71% | - |
| Shareholding | 1523 | 1593 | 96% | Quarterly promoter/FII/DII rows. |
| Company news | 2514 | 1593 | 158% | Per-stock Google News RSS rows. |
| Financial statements | 1591 | 1593 | 100% | Nightly analysis; on-demand /api/funda can fill gaps. |
| Sparklines | 52 | 1593 | 3% | - |
| Dependencies | 4990 | 4823 | 103% | Only companies with a disclosed supply-chain table have a row. |
| Concalls | 695 | 5341 | 13% | Only companies with a readable concall have a row. |
| Company documents | 1593 | 1593 | 100% | - |

### Artifact freshness

- analysis.json: 2027-01-02T07:56:39.427Z (0.9h old)
- finology-ratios.json: 2027-01-02T07:56:17.563Z (0.9h old)
- shareholding.json: 2027-01-01T02:19:54.142Z (30.5h old)
- news.json: 2027-01-02T03:25:07.548Z (5.4h old)
- dependencies.json: 2027-01-01T13:05:33.038Z (19.8h old)
- concalls.json: 2027-01-02T08:43:31.367Z (0.1h old)

### Field hotspots

| Area | Field | Severity | Count |
|---|---|---|---:|
| Key ratios | Company Essentials | warning | 475 |
| Fundamentals | About | warning | 210 |
| Fundamentals | P/B | warning | 172 |
| Fundamentals | P/E | warning | 169 |
| Ownership | DII holding | warning | 88 |
| Ownership | FII holding | warning | 69 |
| Fundamentals | Promoter Holding | warning | 66 |
| Fundamentals | Market Cap | warning | 18 |
| Fundamentals | EPS (TTM) | warning | 5 |
| Key ratios | Cash | warning | 5 |
| Key ratios | Debt | warning | 5 |
| Key ratios | Enterprise Value | warning | 5 |
| Fundamentals | Peers | warning | 4 |
| Fundamentals | Book Value (TTM) | warning | 2 |
| Fundamentals | ROCE | warning | 2 |
| Fundamentals | ROE | warning | 2 |
| Key ratios | Net Profit | warning | 1 |
| Key ratios | Promoter Holding | warning | 1 |

## Most affected stocks

| Symbol | Name | Errors | Warnings | Areas |
|---|---|---:|---:|---|
| `CAMLIN-RE1` | Camlin Fine Sciences Limited-RE | 0 | 11 | Key ratios, Fundamentals |
| `MOM50` | Motilal Oswal Mutual Fund-Permitted | 0 | 10 | Key ratios, Fundamentals |
| `AARON` | Aaron Industries Limited | 0 | 5 | Key ratios, Fundamentals, Ownership |
| `ABBOTINDIA` | Abbott India Limited | 0 | 5 | Key ratios, Fundamentals, Ownership |
| `AGOL` | Ashapuri Gold Ornament Limited | 0 | 5 | Key ratios, Fundamentals, Ownership |
| `AHLADA` | Ahlada Engineers Limited | 0 | 5 | Key ratios, Fundamentals, Ownership |
| `AJOONI` | Ajooni Biotech Limited | 0 | 5 | Key ratios, Fundamentals, Ownership |
| `EIFFL` | Euro India Fresh Foods Limited | 0 | 5 | Key ratios, Fundamentals |
| `GANGAFORGE` | Ganga Forging Limited | 0 | 5 | Key ratios, Fundamentals, Ownership |
| `GODIGIT` | Go Digit General Insurance Limited | 0 | 5 | Key ratios, Fundamentals, Ownership |
| `JOCIL` | Jocil Limited | 0 | 5 | Key ratios, Fundamentals, Ownership |
| `KRISHANA` | Krishana Phoschem Limited | 0 | 5 | Key ratios, Fundamentals |
| `LEXUS` | Lexus Granito (India) Limited | 0 | 5 | Key ratios, Fundamentals |
| `NIRAJISPAT` | Niraj Ispat Industries Limited | 0 | 5 | Key ratios, Fundamentals |
| `PRITI` | Priti International Limited | 0 | 5 | Key ratios, Fundamentals |
| `SAMBANDAM` | Sambandam Spinning Mills Limited | 0 | 5 | Key ratios, Fundamentals, Ownership |
| `ADVIKCA` | Advik Capital Limited | 0 | 4 | Key ratios, Fundamentals, Ownership |
| `AGROPHOS` | Agro Phos India Limited | 0 | 4 | Key ratios, Fundamentals, Ownership |
| `ANTGRAPHIC` | Antarctica Limited | 0 | 4 | Key ratios, Fundamentals |
| `BHARATCOAL` | Bharat Coking Coal Limited | 0 | 4 | Key ratios, Fundamentals |
| `BHARTIHEXA` | Bharti Hexacom Limited | 0 | 4 | Key ratios, Fundamentals |
| `BLEL` | Behari Lal Engineering Limited | 0 | 4 | Key ratios, Fundamentals |
| `BOHRAIND` | Bohra Industries Limited | 0 | 4 | Key ratios, Fundamentals |
| `DHATRE` | Dhatre Udyog Limited | 0 | 4 | Key ratios, Fundamentals, Ownership |
| `EASTWEST` | East West Freight Carriers Limited | 0 | 4 | Key ratios, Fundamentals, Ownership |
| `ENKEIWHEL` | Enkei Wheels (India) Limited | 0 | 4 | Key ratios, Fundamentals, Ownership |
| `ENRIN` | Siemens Energy India Limited | 0 | 4 | Key ratios, Fundamentals |
| `GLOBE` | GLOBE ENTERPRISES (INDIA) LIMITED | 0 | 4 | Key ratios, Fundamentals, Ownership |
| `HEGRAPHITE` | HEG Limited | 0 | 4 | Key ratios, Fundamentals |
| `IGLSPIRITS` | IGL Spirits Limited | 0 | 4 | Key ratios, Fundamentals |
| `INDTONER` | Indian Toners & Developers Limited | 0 | 4 | Key ratios, Fundamentals, Ownership |
| `KAMANWALA` | Kamanwala Housing Construction Limited | 0 | 4 | Key ratios, Fundamentals, Ownership |
| `KHAZANCHI` | Khazanchi Jewellers Limited | 0 | 4 | Key ratios, Fundamentals |
| `KRITIKA` | Kritika Wires Limited | 0 | 4 | Key ratios, Fundamentals |
| `LAGNAM` | Lagnam Spintex Limited | 0 | 4 | Key ratios, Fundamentals |
| `LAKSHMIMIL` | Lakshmi Mills Company Limited | 0 | 4 | Key ratios, Fundamentals |
| `LGEINDIA` | LG Electronics India Limited | 0 | 4 | Key ratios, Fundamentals |
| `MACPOWER` | Macpower CNC Machines Limited | 0 | 4 | Key ratios, Fundamentals |
| `MCL` | M TEK COPPER LIMITED | 0 | 4 | Key ratios, Fundamentals |
| `MITSU` | Mitsu Chem Plast Limited | 0 | 4 | Key ratios, Fundamentals |

## Key ratios

### Errors

None.

### Warnings

| Symbol | Name | Field | Problem |
|---|---|---|---|
| `AAKASH` | Aakash Exploration Services Limited | Company Essentials | no Finology ratio row |
| `AARON` | Aaron Industries Limited | Company Essentials | no Finology ratio row |
| `AASTHA` | Aastha Spintex Limited | Company Essentials | no Finology ratio row |
| `ABBOTINDIA` | Abbott India Limited | Company Essentials | no Finology ratio row |
| `ABSLAMC` | Aditya Birla Sun Life AMC Limited | Company Essentials | no Finology ratio row |
| `ACEINTEG` | Ace Integrated Solutions Limited | Company Essentials | no Finology ratio row |
| `ACEVECTOR` | AceVector Limited | Company Essentials | no Finology ratio row |
| `ACGL` | Automobile Corporation of Goa Limited | Company Essentials | no Finology ratio row |
| `ADVIKCA` | Advik Capital Limited | Company Essentials | no Finology ratio row |
| `AGL` | Allcargo Global Limited | Company Essentials | no Finology ratio row |
| `AGOL` | Ashapuri Gold Ornament Limited | Company Essentials | no Finology ratio row |
| `AGROPHOS` | Agro Phos India Limited | Company Essentials | no Finology ratio row |
| `AHLADA` | Ahlada Engineers Limited | Company Essentials | no Finology ratio row |
| `AIIL` | Authum Investment & Infrastructure Limited | Company Essentials | no Finology ratio row |
| `AJOONI` | Ajooni Biotech Limited | Company Essentials | no Finology ratio row |
| `AKG` | Akg Exim Limited | Company Essentials | no Finology ratio row |
| `ALFREDHE` | Alfred Herbert India Limited | Enterprise Value | not published in Company Essentials |
| `ALFREDHE` | Alfred Herbert India Limited | Cash | not published in Company Essentials |
| `ALFREDHE` | Alfred Herbert India Limited | Debt | not published in Company Essentials |
| `ALIVUS` | Alivus Life Sciences Limited | Company Essentials | no Finology ratio row |
| `ALPINETEX` | Alpine Texworld Limited | Company Essentials | no Finology ratio row |
| `AMARJOTHI` | Amarjothi Spinning Mills Limited | Company Essentials | no Finology ratio row |
| `ANJALILAB` | Anjali LabTech Limited | Company Essentials | no Finology ratio row |
| `ANNAPURNA` | Annapurna Swadisht Limited | Company Essentials | no Finology ratio row |
| `ANSALBU` | Ansal Buildwell Limited | Company Essentials | no Finology ratio row |
| `ANTELOPUS` | Antelopus Selan Energy Limited | Company Essentials | no Finology ratio row |
| `ANTGRAPHIC` | Antarctica Limited | Company Essentials | no Finology ratio row |
| `APOLLO` | Apollo Micro Systems Limited | Company Essentials | no Finology ratio row |
| `APOORVA` | Apoorva Leasing Finance and Investment Company Limited | Company Essentials | no Finology ratio row |
| `APPLCONTNR` | APPL Containers Limited | Company Essentials | no Finology ratio row |
| `APTUS` | Aptus Value Housing Finance India Limited | Company Essentials | no Finology ratio row |
| `ARCIL` | Asset Reconstruction Company (India) Limited | Company Essentials | no Finology ratio row |
| `ARFIN` | Arfin India Limited | Company Essentials | no Finology ratio row |
| `ARHAM` | Arham Technologies Limited | Company Essentials | no Finology ratio row |
| `ARMEE` | ArMee Infotech Limited | Company Essentials | no Finology ratio row |
| `ARSSBL` | Anand Rathi Share and Stock Brokers Limited | Net Profit | empty value |
| `ARTNIRMAN` | Art Nirman Limited | Company Essentials | no Finology ratio row |
| `ASAHIINDIA` | Asahi India Glass Limited | Company Essentials | no Finology ratio row |
| `ASIANTNE` | Asian Tea & Exports Limited | Company Essentials | no Finology ratio row |
| `ASSAMENT` | Assam Entrade Limited | Company Essentials | no Finology ratio row |
| `ASTRAZEN` | AstraZeneca Pharma India Limited | Company Essentials | no Finology ratio row |
| `ATHERENERG` | Ather Energy Limited | Company Essentials | no Finology ratio row |
| `ATOMBERG` | Atomberg Technologies Limited | Company Essentials | no Finology ratio row |
| `AUGMONT` | Augmont Enterprises Limited | Company Essentials | no Finology ratio row |
| `AURUM` | Aurum PropTech Limited | Company Essentials | no Finology ratio row |
| `AUTOAXLES` | Automotive Axles Limited | Company Essentials | no Finology ratio row |
| `AVALON` | Avalon Technologies Limited | Company Essentials | no Finology ratio row |
| `AVANCE` | Avance Technologies Limited | Company Essentials | no Finology ratio row |
| `AXISBANK` | Axis Bank Ltd | Company Essentials | no Finology ratio row |
| `AXTEL` | Axtel Industries Limited | Company Essentials | no Finology ratio row |
| `AZADIND` | Azad India Mobility Limited | Company Essentials | no Finology ratio row |
| `BAJAJHFL` | Bajaj Housing Finance Limited | Company Essentials | no Finology ratio row |
| `BAJAJNIV` | Bajaj Nivesh Limited | Company Essentials | no Finology ratio row |
| `BAJFINANCE` | Bajaj Finance Ltd | Company Essentials | no Finology ratio row |
| `BALUFORGE` | Balu Forge Industries Limited | Company Essentials | no Finology ratio row |
| `BANKBARODA` | Bank of Baroda | Company Essentials | no Finology ratio row |
| `BANKINDIA` | Bank of India | Company Essentials | no Finology ratio row |
| `BBOX` | Black Box Limited | Company Essentials | no Finology ratio row |
| `BDL` | Bharat Dynamics Limited | Company Essentials | no Finology ratio row |
| `BEARDSELL` | Beardsell Limited | Company Essentials | no Finology ratio row |
| `BENARAS` | Benares Hotels Limited | Company Essentials | no Finology ratio row |
| `BETA` | Beta Drugs Limited | Company Essentials | no Finology ratio row |
| `BGLOBAL` | Bharatiya Global Infomedia Limited | Company Essentials | no Finology ratio row |
| `BGRENERGY` | BGR Energy Systems Limited | Company Essentials | no Finology ratio row |
| `BHARATCOAL` | Bharat Coking Coal Limited | Company Essentials | no Finology ratio row |
| `BHARTIHEXA` | Bharti Hexacom Limited | Company Essentials | no Finology ratio row |
| `BLEL` | Behari Lal Engineering Limited | Company Essentials | no Finology ratio row |
| `BLSPOLY` | BLS Polymers Limited | Company Essentials | no Finology ratio row |
| `BLUECLOUDS` | Blue Cloud Softech Solutions Limited | Company Essentials | no Finology ratio row |
| `BOHRAIND` | Bohra Industries Limited | Company Essentials | no Finology ratio row |
| `BONFIG` | Bonfiglioli Transmissions Limited | Company Essentials | no Finology ratio row |
| `BOSCH-HCIL` | BOSCH HOME COMFORT INDIA LIMITED | Company Essentials | no Finology ratio row |
| `BPLPHARMA` | Bharat Parenterals Limited | Company Essentials | no Finology ratio row |
| `BRAHMINFRA` | Brahmaputra Infrastructure Limited | Company Essentials | no Finology ratio row |
| `BRIGADE` | Brigade Enterprises Limited | Company Essentials | no Finology ratio row |
| `BRIGHTBR` | Bright Brothers Limited | Company Essentials | no Finology ratio row |
| `CAMLIN-RE1` | Camlin Fine Sciences Limited-RE | Company Essentials | no Finology ratio row |
| `CANBK` | Canara Bank | Company Essentials | no Finology ratio row |
| `CANFINHOME` | Can Fin Homes Limited | Company Essentials | no Finology ratio row |
| `CANHLIFE` | Canara HSBC Life Insurance Company Limited | Company Essentials | no Finology ratio row |
| `CARLINDIA` | Carlsberg India Limited | Company Essentials | no Finology ratio row |
| `CDSL` | Central Depository Services (India) Limited | Company Essentials | no Finology ratio row |
| `CENTRALBK` | Central Bank of India | Company Essentials | no Finology ratio row |
| `CEREBRAINT` | Cerebra Integrated Technologies Limited | Company Essentials | no Finology ratio row |
| `CFEL` | Confidence Futuristic Energetech Limited | Company Essentials | no Finology ratio row |
| `CGCL` | Capri Global Capital Limited | Company Essentials | no Finology ratio row |
| `CGVAK` | CG Vak Software & Exports Limited | Company Essentials | no Finology ratio row |
| `CHEMCRUX` | Chemcrux Enterprises Limited | Company Essentials | no Finology ratio row |
| `CHOLAFIN` | Cholamandalam Investment and Finance Company Limited | Company Essentials | no Finology ratio row |
| `CLEAN` | Clean Science and Technology Limited | Company Essentials | no Finology ratio row |
| `CMICABLES` | CMI Limited | Company Essentials | no Finology ratio row |
| `CMPDI` | Central Mine Planning & Design Institute Limited | Company Essentials | no Finology ratio row |
| `CMSINFO` | CMS Info Systems Limited | Company Essentials | no Finology ratio row |
| `CNL` | Creative Newtech Limited | Company Essentials | no Finology ratio row |
| `COCKERILL` | John Cockerill India Limited | Company Essentials | no Finology ratio row |
| `COMPEAU` | Competent Automobiles Company Limited | Company Essentials | no Finology ratio row |
| `CONSOFINVT` | Consolidated Finvest & Holdings Limited | Company Essentials | no Finology ratio row |
| `CPL` | Captain Polyplast Limited | Company Essentials | no Finology ratio row |
| `CRAVATEX` | Cravatex Limited | Company Essentials | no Finology ratio row |
| `CROWN` | Crown Lifters Limited | Company Essentials | no Finology ratio row |
| `CRSL` | Cressanda Railway Solutions Limited | Company Essentials | no Finology ratio row |
| `CRYSTALCP` | Crystal Crop Protection Limited | Company Essentials | no Finology ratio row |
| `CSM` | CSM Technologies Limited | Company Essentials | no Finology ratio row |
| `DEEP` | Deep Polymers Limited | Company Essentials | no Finology ratio row |
| `DEEPA` | Deepa Jewellers Limited | Company Essentials | no Finology ratio row |
| `DEVYANI` | Devyani International Limited | Company Essentials | no Finology ratio row |
| `DHABRIYA` | Dhabriya Polywood Limited | Company Essentials | no Finology ratio row |
| `DHATRE` | Dhatre Udyog Limited | Company Essentials | no Finology ratio row |
| `DOLLEX` | Dollex Agrotech Limited | Company Essentials | no Finology ratio row |
| `DRAGARWQ` | Dr Agarwals Eye Hospital Limited | Company Essentials | no Finology ratio row |
| `DREDGECORP` | Dredging Corporation of India Limited | Company Essentials | no Finology ratio row |
| `E2E` | E2E Networks Limited | Company Essentials | no Finology ratio row |
| `EASTWEST` | East West Freight Carriers Limited | Company Essentials | no Finology ratio row |
| `EBIX` | EBIX Limited | Company Essentials | no Finology ratio row |
| `ECORECO` | Eco Recycling Limited | Company Essentials | no Finology ratio row |
| `EDELALTS` | EAAA India Alternatives Limited | Company Essentials | no Finology ratio row |
| `EDUCOMP` | Educomp Solutions Limited | Company Essentials | no Finology ratio row |
| `EIFFL` | Euro India Fresh Foods Limited | Company Essentials | no Finology ratio row |
| `EIHAHOTELS` | EIH Associated Hotels Limited | Company Essentials | no Finology ratio row |
| `EKI` | EKI Energy Services Limited | Company Essentials | no Finology ratio row |
| `ELANTAS` | Elantas Beck India Limited | Company Essentials | no Finology ratio row |
| `ELEVATE` | Elevate Campuses Limited | Company Essentials | no Finology ratio row |
| `ELGIRUBCO` | Elgi Rubber Company Limited | Company Essentials | no Finology ratio row |
| `ELLEN` | Ellenbarrie Industrial Gases Limited | Company Essentials | no Finology ratio row |
| `ELPROINTL` | Elpro International Limited | Company Essentials | no Finology ratio row |
| `EMIL` | Electronics Mart India Limited | Company Essentials | no Finology ratio row |
| `EMPIND` | Empire Industries Limited | Company Essentials | no Finology ratio row |
| `ENCUBE` | Encube Ethicals Limited | Company Essentials | no Finology ratio row |
| `ENKEIWHEL` | Enkei Wheels (India) Limited | Company Essentials | no Finology ratio row |
| `ENNATURE` | Ennature Bio Pharma Limited | Company Essentials | no Finology ratio row |
| `ENRIN` | Siemens Energy India Limited | Company Essentials | no Finology ratio row |
| `ESFL` | Essen Speciality Films Limited | Company Essentials | no Finology ratio row |
| `EVONILE` | Evonile Pharma Limited | Company Essentials | no Finology ratio row |
| `FEDERALBNK` | The Federal Bank Limited | Company Essentials | no Finology ratio row |
| `FEDFINA` | Fedbank Financial Services Limited | Company Essentials | no Finology ratio row |
| `FERMENTA` | Fermenta Biotech Limited | Company Essentials | no Finology ratio row |
| `FIBE` | Social Worth Technologies Limited | Company Essentials | no Finology ratio row |
| `FIVESTAR` | Five-Star Business Finance Limited | Company Essentials | no Finology ratio row |
| `FOODLINK` | Foodlink F&B Holdings (India) Limited | Company Essentials | no Finology ratio row |
| `FUSION` | Fusion Finance Limited | Company Essentials | no Finology ratio row |
| `FUSIONCX` | Fusion CX Limited | Company Essentials | no Finology ratio row |
| `GALAPREC` | Gala Precision Engineering Limited | Company Essentials | no Finology ratio row |
| `GANGAFORGE` | Ganga Forging Limited | Company Essentials | no Finology ratio row |
| `GEEKAYWIRE` | Geekay Wires Limited | Company Essentials | no Finology ratio row |
| `GERMAN` | German Green Steel and Power Limited | Company Essentials | no Finology ratio row |
| `GILLETTE` | Gillette India Limited | Company Essentials | no Finology ratio row |
| `GKB` | GKB Ophthalmics Limited | Company Essentials | no Finology ratio row |
| `GKWLIMITED` | GKW Limited | Company Essentials | no Finology ratio row |
| `GLASSWALL` | Glass Wall Systems (India) Limited | Company Essentials | no Finology ratio row |
| `GLOBE` | GLOBE ENTERPRISES (INDIA) LIMITED | Company Essentials | no Finology ratio row |
| `GMRP&UI` | GMR Power and Urban Infra Limited | Company Essentials | no Finology ratio row (source rejects symbols containing &) |
| `GODIGIT` | Go Digit General Insurance Limited | Company Essentials | no Finology ratio row |
| `GOPAL` | Gopal Snacks Limited | Company Essentials | no Finology ratio row |
| `GRADIENTE` | Gradiente Infotainment Limited | Company Essentials | no Finology ratio row |
| `GRANDOAK` | Grand Oak Canyons Distillery Limited | Company Essentials | no Finology ratio row |
| `GROBTEA` | The Grob Tea Company Limited | Company Essentials | no Finology ratio row |
| `GRSE` | Garden Reach Shipbuilders & Engineers Limited | Company Essentials | no Finology ratio row |
| `GSPLTRANS` | GSPL Transmission Limited | Company Essentials | no Finology ratio row |
| `GUJVICTORY` | Gujarat Victory Forgings Limited | Company Essentials | no Finology ratio row |
| `GYFTR` | Gyftr Limited | Company Essentials | no Finology ratio row |
| `HAMPTON` | Hampton Sky Realty Limited | Company Essentials | no Finology ratio row |
| `HAZOOR` | Hazoor Multi Projects Limited | Company Essentials | no Finology ratio row |
| `HBPOR` | HB Portfolio Limited | Company Essentials | no Finology ratio row |
| `HDBFS` | HDB Financial Services Limited | Company Essentials | no Finology ratio row |
| `HDFCAMC` | HDFC Asset Management Company Limited | Company Essentials | no Finology ratio row |
| `HDFCBANK` | HDFC Bank Ltd | Company Essentials | no Finology ratio row |
| `HDFIRE` | HD Fire Protect Limited | Company Essentials | no Finology ratio row |
| `HECPROJECT` | HEC Infra Projects Limited | Company Essentials | no Finology ratio row |
| `HEGAM` | HEG Advanced Materials Limited | Company Essentials | no Finology ratio row |
| `HEGRAPHITE` | HEG Limited | Company Essentials | no Finology ratio row |
| `HEROMOTORS` | Hero Motors Limited | Company Essentials | no Finology ratio row |
| `HINDADH` | Hindustan Adhesives Limited | Company Essentials | no Finology ratio row |
| `HINDALUMI` | Hind Aluminium Industries Limited | Company Essentials | no Finology ratio row |
| `HMAAGRO` | HMA Agro Industries Limited | Company Essentials | no Finology ratio row |
| `HOMEFIRST` | Home First Finance Company India Limited | Company Essentials | no Finology ratio row |
| `HONAUT` | Honeywell Automation India Limited | Company Essentials | no Finology ratio row |
| `HOTELPOLO` | Hotel Polo Towers Limited | Company Essentials | no Finology ratio row |
| `HRYNSHP` | Hariyana Ship Breakers Limited | Company Essentials | no Finology ratio row |
| `IBULLSLTD` | Indiabulls Limited | Company Essentials | no Finology ratio row |
| `ICEMAKE` | Ice Make Refrigeration Limited | Company Essentials | no Finology ratio row |
| `ICICIAMC` | ICICI Prudential Asset Management Company Limited | Company Essentials | no Finology ratio row |
| `ICICIBANK` | ICICI Bank Ltd | Company Essentials | no Finology ratio row |
| `ICICILIFE` | ICICI Life Insurance Limited | Company Essentials | no Finology ratio row |
| `IDBI` | IDBI Bank Limited | Company Essentials | no Finology ratio row |
| `IDFCFIRSTB` | IDFC First Bank Limited | Company Essentials | no Finology ratio row |
| `IGLSPIRITS` | IGL Spirits Limited | Company Essentials | no Finology ratio row |
| `IIFL` | IIFL Finance Limited | Company Essentials | no Finology ratio row |
| `IIRM` | IIRM Holdings India Limited | Company Essentials | no Finology ratio row |
| `INCRDFIN` | InCred Holdings Limited | Company Essentials | no Finology ratio row |
| `INDIANB` | Indian Bank | Company Essentials | no Finology ratio row |
| `INDIQUBE` | Indiqube Spaces Limited | Company Essentials | no Finology ratio row |
| `INDTONER` | Indian Toners & Developers Limited | Company Essentials | no Finology ratio row |
| `INDUSINDBK` | IndusInd Bank Ltd | Company Essentials | no Finology ratio row |
| `INFINIUM` | Infinium Pharmachem Limited | Company Essentials | no Finology ratio row |
| `INGERRAND` | Ingersoll Rand (India) Limited | Company Essentials | no Finology ratio row |
| `INTEGRIS` | Integris Medtech Limited | Company Essentials | no Finology ratio row |
| `IOB` | Indian Overseas Bank | Company Essentials | no Finology ratio row |
| `IPRINGLTD` | IP Rings Limited | Company Essentials | no Finology ratio row |
| `IRFC` | Indian Railway Finance Corporation Limited | Company Essentials | no Finology ratio row |
| `IRISDOREME` | Iris Clothings Limited | Company Essentials | no Finology ratio row |
| `ITL` | ITL Industries Limited | Company Essentials | no Finology ratio row |
| `J&KBANK` | The Jammu & Kashmir Bank Limited | Company Essentials | no Finology ratio row (source rejects symbols containing &) |
| `JAIPURKURT` | Nandani Creation Limited | Company Essentials | no Finology ratio row |
| `JENBURPH` | Jenburkt Pharmaceuticals Limited | Company Essentials | no Finology ratio row |
| `JKSHAH` | J.K.Shah Commerce Education Limited | Company Essentials | no Finology ratio row |
| `JMA` | Jullundur Motor Agency (Delhi) Limited | Company Essentials | no Finology ratio row |
| `JOCIL` | Jocil Limited | Company Essentials | no Finology ratio row |
| `JPL` | Jio Platforms Limited | Company Essentials | no Finology ratio row |
| `JSIPL` | Jindal Supreme (India) Limited | Company Essentials | no Finology ratio row |
| `JUSTDIAL` | Just Dial Limited | Company Essentials | no Finology ratio row |
| `JYOTIRES` | Jyoti Resins & Adhesives Limited | Company Essentials | no Finology ratio row |
| `KAMAHOLD` | Kama Holdings Limited | Enterprise Value | not published in Company Essentials |
| `KAMAHOLD` | Kama Holdings Limited | Cash | not published in Company Essentials |
| `KAMAHOLD` | Kama Holdings Limited | Debt | not published in Company Essentials |
| `KAMANWALA` | Kamanwala Housing Construction Limited | Company Essentials | no Finology ratio row |
| `KANCOTEA` | Kanco Tea & Industries Limited | Company Essentials | no Finology ratio row |
| `KANOHAR` | Kanohar Electricals Limited | Company Essentials | no Finology ratio row |
| `KARAMTARA` | Karamtara Engineering Limited | Company Essentials | no Finology ratio row |
| `KBUILD` | Krishna Buildspace Limited | Company Essentials | no Finology ratio row |
| `KDGREEN` | KD Green Industries Limited | Company Essentials | no Finology ratio row |
| `KHAZANCHI` | Khazanchi Jewellers Limited | Company Essentials | no Finology ratio row |
| `KINGFA` | Kingfa Science & Technology (India) Limited | Company Essentials | no Finology ratio row |
| `KIOCL` | KIOCL Limited | Company Essentials | no Finology ratio row |
| `KIRLOSIND` | Kirloskar Industries Limited | Enterprise Value | not published in Company Essentials |
| `KIRLOSIND` | Kirloskar Industries Limited | Cash | not published in Company Essentials |
| `KIRLOSIND` | Kirloskar Industries Limited | Debt | not published in Company Essentials |
| `KNAGRI` | KN Agri Resources Limited | Company Essentials | no Finology ratio row |
| `KOTAKBANK` | Kotak Mahindra Bank Ltd | Company Essentials | no Finology ratio row |
| `KOTARISUG` | Kothari Sugars And Chemicals Limited | Company Essentials | no Finology ratio row |
| `KRISHANA` | Krishana Phoschem Limited | Company Essentials | no Finology ratio row |
| `KRISHNADEF` | Krishna Defence And Allied Industries Limited | Company Essentials | no Finology ratio row |
| `KRISHNAGVK` | KRISHNA GVK LUXURY HOTELS LIMITED | Company Essentials | no Finology ratio row |
| `KRITIKA` | Kritika Wires Limited | Company Essentials | no Finology ratio row |
| `KRSNAA` | Krsnaa Diagnostics Limited | Company Essentials | no Finology ratio row |
| `KSE` | KSE Limited | Company Essentials | no Finology ratio row |
| `KSHINTL` | KSH International Limited | Company Essentials | no Finology ratio row |
| `KTKBANK` | The Karnataka Bank Limited | Company Essentials | no Finology ratio row |
| `KWIL` | Kwality Wall's (India) Limited | Company Essentials | no Finology ratio row |
| `LADDERUP` | Ladderup Finance Limited | Company Essentials | no Finology ratio row |
| `LAGNAM` | Lagnam Spintex Limited | Company Essentials | no Finology ratio row |
| `LAKSHMIMIL` | Lakshmi Mills Company Limited | Company Essentials | no Finology ratio row |
| `LALBABA` | Lalbaba Engineering Limited | Company Essentials | no Finology ratio row |
| `LATTEYS` | Latteys Industries Limited | Company Essentials | no Finology ratio row |
| `LCCPROJECT` | LCC Projects Limited | Company Essentials | no Finology ratio row |
| `LEENEE` | Lee & Nee Softwares Exports Limited | Company Essentials | no Finology ratio row |
| `LEXUS` | Lexus Granito (India) Limited | Company Essentials | no Finology ratio row |
| `LGEINDIA` | LG Electronics India Limited | Company Essentials | no Finology ratio row |
| `LICHSGFIN` | LIC Housing Finance Limited | Company Essentials | no Finology ratio row |
| `LOTUSCHO` | Lotus Chocolate Company Limited | Company Essentials | no Finology ratio row |
| `LTF` | L&T Finance Limited | Company Essentials | no Finology ratio row |
| `M&MFIN` | Mahindra & Mahindra Financial Services Limited | Company Essentials | no Finology ratio row (source rejects symbols containing &) |
| `MACPOWER` | Macpower CNC Machines Limited | Company Essentials | no Finology ratio row |
| `MAFATIND` | Mafatlal Industries Limited | Company Essentials | no Finology ratio row |
| `MAHABANK` | Bank of Maharashtra | Company Essentials | no Finology ratio row |
| `MAHACOAL` | Mahanadi Coalfields Limited | Company Essentials | no Finology ratio row |
| `MAHESHWARI` | Maheshwari Logistics Limited | Company Essentials | no Finology ratio row |
| `MAHSCOOTER` | Maharashtra Scooters Limited | Company Essentials | no Finology ratio row |
| `MAKERSL` | Makers Laboratories Limited | Company Essentials | no Finology ratio row |
| `MANAPPURAM` | Manappuram Finance Limited | Company Essentials | no Finology ratio row |
| `MANIKA` | Manika Plastech Limited | Company Essentials | no Finology ratio row |
| `MATANGI` | Matangi Rubber Limited | Company Essentials | no Finology ratio row |
| `MBAPL` | Madhya Bharat Agro Products Limited | Company Essentials | no Finology ratio row |
| `MCL` | M TEK COPPER LIMITED | Company Essentials | no Finology ratio row |
| `MEDICAPQ` | Medi Caps Limited | Company Essentials | no Finology ratio row |
| `MEHTAHITEC` | Mehta Hitech Industries Limited | Company Essentials | no Finology ratio row |
| `MENONBE` | Menon Bearings Limited | Company Essentials | no Finology ratio row |
| `MIIL` | Meghna Infracon Infrastructure Limited | Company Essentials | no Finology ratio row |
| `MILEGEARS` | Milestone Gears Limited | Company Essentials | no Finology ratio row |
| `MINALIND` | Minal Industries Limited | Company Essentials | no Finology ratio row |
| `MITCON` | MITCON Consultancy & Engineering Services Limited | Company Essentials | no Finology ratio row |
| `MITSU` | Mitsu Chem Plast Limited | Company Essentials | no Finology ratio row |
| `MITTAL` | Mittal Life Style Limited | Company Essentials | no Finology ratio row |
| `MKEXIM` | M.K. Exim (India) Limited | Company Essentials | no Finology ratio row |
| `MKJEWELS` | M. K. Sons Fine Jewels Limited | Company Essentials | no Finology ratio row |
| `MLKFOOD` | Milkfood Limited | Company Essentials | no Finology ratio row |
| `MMP` | MMP Industries Limited | Company Essentials | no Finology ratio row |
| `MOHITE` | Mohite Industries Limited | Company Essentials | no Finology ratio row |
| `MOKSH` | Moksh Ornaments Limited | Company Essentials | no Finology ratio row |
| `MOM50` | Motilal Oswal Mutual Fund-Permitted | Company Essentials | no Finology ratio row |
| `MOMSBELIEF` | Rays of Belief Limited | Company Essentials | no Finology ratio row |
| `MONEYVIEW` | Moneyview Limited | Company Essentials | no Finology ratio row |
| `MONOMARK` | Monomark Engineering (India) Limited | Company Essentials | no Finology ratio row |
| `MPDL` | MPDL Limited | Company Essentials | no Finology ratio row |
| `MPIMANIPAL` | Manipal Payment and Identity Solutions Limited | Company Essentials | no Finology ratio row |
| `MSUMI` | Motherson Sumi Wiring India Limited | Company Essentials | no Finology ratio row |
| `MUKESHB` | Mukesh Babu Financial Services Limited | Company Essentials | no Finology ratio row |
| `MUTHOOTFIN` | Muthoot Finance Limited | Company Essentials | no Finology ratio row |
| `MVELECTRO` | MV Electrosystems Limited | Company Essentials | no Finology ratio row |
| `MYSORPETRO` | Mysore Petro Chemicals Limited | Company Essentials | no Finology ratio row |
| `NAM-INDIA` | Nippon Life India Asset Management Limited | Company Essentials | no Finology ratio row |
| `NDGL` | Naga Dhunseri Group Limited | Company Essentials | no Finology ratio row |
| `NDRAUTO` | Ndr Auto Components Limited | Company Essentials | no Finology ratio row |
| `NELCAST` | Nelcast Limited | Company Essentials | no Finology ratio row |
| `NETWEB` | Netweb Technologies India Limited | Company Essentials | no Finology ratio row |
| `NICCOPAR` | Nicco Parks & Resorts Limited | Company Essentials | no Finology ratio row |
| `NINSYS` | NINtec Systems Limited | Company Essentials | no Finology ratio row |
| `NIRAJISPAT` | Niraj Ispat Industries Limited | Company Essentials | no Finology ratio row |
| `NITIRAJ` | Nitiraj Engineers Limited | Company Essentials | no Finology ratio row |
| `NITYAS` | Nityas Gems and Jewellery Limited | Company Essentials | no Finology ratio row |
| `NIVABUPA` | Niva Bupa Health Insurance Company Limited | Company Essentials | no Finology ratio row |

_+192 more in the JSON report._

## Fundamentals

### Errors

None.

### Warnings

| Symbol | Name | Field | Problem |
|---|---|---|---|
| `360ONE` | 360 ONE WAM LIMITED | About | company description empty |
| `AARON` | Aaron Industries Limited | P/E | no value from analyst metrics or Finology |
| `AARON` | Aaron Industries Limited | P/B | no value from analyst metrics or Finology |
| `AASTHA` | Aastha Spintex Limited | P/E | no value from analyst metrics or Finology |
| `ABB` | ABB India Limited | About | company description empty |
| `ABBOTINDIA` | Abbott India Limited | About | company description empty |
| `ABBOTINDIA` | Abbott India Limited | P/E | no value from analyst metrics or Finology |
| `ABBOTINDIA` | Abbott India Limited | P/B | no value from analyst metrics or Finology |
| `ABCAPITAL` | Aditya Birla Capital Limited | About | company description empty |
| `ACEINTEG` | Ace Integrated Solutions Limited | P/E | no value from analyst metrics or Finology |
| `ACEINTEG` | Ace Integrated Solutions Limited | Promoter Holding | no value from analyst metrics or Finology |
| `ACEVECTOR` | AceVector Limited | P/E | no value from analyst metrics or Finology |
| `ACEVECTOR` | AceVector Limited | P/B | no value from analyst metrics or Finology |
| `ACGL` | Automobile Corporation of Goa Limited | P/E | no value from analyst metrics or Finology |
| `ACGL` | Automobile Corporation of Goa Limited | P/B | no value from analyst metrics or Finology |
| `ADANIENSOL` | Adani Energy Solutions Limited | About | company description empty |
| `ADANIGREEN` | Adani Green Energy Limited | About | company description empty |
| `ADANIPOWER` | Adani Power Limited | About | company description empty |
| `ADVIKCA` | Advik Capital Limited | P/E | no value from analyst metrics or Finology |
| `AEGISLOG` | Aegis Logistics Limited | About | company description empty |
| `AGL` | Allcargo Global Limited | P/E | no value from analyst metrics or Finology |
| `AGOL` | Ashapuri Gold Ornament Limited | P/E | no value from analyst metrics or Finology |
| `AGOL` | Ashapuri Gold Ornament Limited | P/B | no value from analyst metrics or Finology |
| `AGROPHOS` | Agro Phos India Limited | About | company description empty |
| `AHLADA` | Ahlada Engineers Limited | P/E | no value from analyst metrics or Finology |
| `AHLADA` | Ahlada Engineers Limited | P/B | no value from analyst metrics or Finology |
| `AJANTPHARM` | Ajanta Pharma Limited | About | company description empty |
| `AJOONI` | Ajooni Biotech Limited | P/E | no value from analyst metrics or Finology |
| `AJOONI` | Ajooni Biotech Limited | P/B | no value from analyst metrics or Finology |
| `ALIVUS` | Alivus Life Sciences Limited | P/B | no value from analyst metrics or Finology |
| `ALKEM` | Alkem Laboratories Limited | About | company description empty |
| `AMBUJACEM` | Ambuja Cements Limited | About | company description empty |
| `ANANDRATHI` | Anand Rathi Wealth Limited | About | company description empty |
| `ANJALILAB` | Anjali LabTech Limited | About | company description empty |
| `ANJALILAB` | Anjali LabTech Limited | P/B | no value from analyst metrics or Finology |
| `ANSALBU` | Ansal Buildwell Limited | P/E | no value from analyst metrics or Finology |
| `ANTELOPUS` | Antelopus Selan Energy Limited | P/E | no value from analyst metrics or Finology |
| `ANTELOPUS` | Antelopus Selan Energy Limited | P/B | no value from analyst metrics or Finology |
| `ANTGRAPHIC` | Antarctica Limited | P/E | no value from analyst metrics or Finology |
| `ANTGRAPHIC` | Antarctica Limited | P/B | no value from analyst metrics or Finology |
| `ANTGRAPHIC` | Antarctica Limited | Promoter Holding | no value from analyst metrics or Finology |
| `ANTHEM` | Anthem Biosciences Limited | About | company description empty |
| `APARINDS` | Apar Industries Limited | About | company description empty |
| `APLAPOLLO` | APL Apollo Tubes Limited | About | company description empty |
| `APPLCONTNR` | APPL Containers Limited | P/B | no value from analyst metrics or Finology |
| `ARCIL` | Asset Reconstruction Company (India) Limited | Market Cap | no value from analyst metrics or Finology |
| `ARTNIRMAN` | Art Nirman Limited | P/E | no value from analyst metrics or Finology |
| `ARTNIRMAN` | Art Nirman Limited | P/B | no value from analyst metrics or Finology |
| `ASHOKLEY` | Ashok Leyland Limited | About | company description empty |
| `ASTERDM` | Aster DM Quality Care Limited | About | company description empty |
| `ASTRAZEN` | AstraZeneca Pharma India Limited | P/E | no value from analyst metrics or Finology |
| `ASTRAZEN` | AstraZeneca Pharma India Limited | P/B | no value from analyst metrics or Finology |
| `ATGL` | Adani Total Gas Limited | About | company description empty |
| `ATHERENERG` | Ather Energy Limited | About | company description empty |
| `ATOMBERG` | Atomberg Technologies Limited | P/E | no value from analyst metrics or Finology |
| `ATOMBERG` | Atomberg Technologies Limited | P/B | no value from analyst metrics or Finology |
| `AUBANK` | AU Small Finance Bank Limited | About | company description empty |
| `AUGMONT` | Augmont Enterprises Limited | Market Cap | no value from analyst metrics or Finology |
| `AUROPHARMA` | Aurobindo Pharma Limited | About | company description empty |
| `AUTOAXLES` | Automotive Axles Limited | P/E | no value from analyst metrics or Finology |
| `AUTOAXLES` | Automotive Axles Limited | P/B | no value from analyst metrics or Finology |
| `AXTEL` | Axtel Industries Limited | P/E | no value from analyst metrics or Finology |
| `AXTEL` | Axtel Industries Limited | P/B | no value from analyst metrics or Finology |
| `AZADIND` | Azad India Mobility Limited | P/E | no value from analyst metrics or Finology |
| `BAJAJHFL` | Bajaj Housing Finance Limited | About | company description empty |
| `BAJAJHLDNG` | Bajaj Holdings & Investment Limited | About | company description empty |
| `BAJAJNIV` | Bajaj Nivesh Limited | P/E | no value from analyst metrics or Finology |
| `BAJAJNIV` | Bajaj Nivesh Limited | P/B | no value from analyst metrics or Finology |
| `BANKBARODA` | Bank of Baroda | About | company description empty |
| `BANKINDIA` | Bank of India | About | company description empty |
| `BDL` | Bharat Dynamics Limited | About | company description empty |
| `BEL` | Bharat Electronics Limited | About | company description empty |
| `BENARAS` | Benares Hotels Limited | P/E | no value from analyst metrics or Finology |
| `BENARAS` | Benares Hotels Limited | P/B | no value from analyst metrics or Finology |
| `BERGEPAINT` | Berger Paints (I) Limited | About | company description empty |
| `BETA` | Beta Drugs Limited | About | company description empty |
| `BGRENERGY` | BGR Energy Systems Limited | P/E | no value from analyst metrics or Finology |
| `BGRENERGY` | BGR Energy Systems Limited | P/B | no value from analyst metrics or Finology |
| `BHARATCOAL` | Bharat Coking Coal Limited | Market Cap | no value from analyst metrics or Finology |
| `BHARATCOAL` | Bharat Coking Coal Limited | P/E | no value from analyst metrics or Finology |
| `BHARATCOAL` | Bharat Coking Coal Limited | P/B | no value from analyst metrics or Finology |
| `BHARATFORG` | Bharat Forge Limited | About | company description empty |
| `BHARTIHEXA` | Bharti Hexacom Limited | About | company description empty |
| `BHARTIHEXA` | Bharti Hexacom Limited | P/E | no value from analyst metrics or Finology |
| `BHARTIHEXA` | Bharti Hexacom Limited | P/B | no value from analyst metrics or Finology |
| `BHEL` | Bharat Heavy Electricals Limited | About | company description empty |
| `BIOCON` | Biocon Limited | About | company description empty |
| `BLEL` | Behari Lal Engineering Limited | Market Cap | no value from analyst metrics or Finology |
| `BLEL` | Behari Lal Engineering Limited | P/E | no value from analyst metrics or Finology |
| `BLEL` | Behari Lal Engineering Limited | P/B | no value from analyst metrics or Finology |
| `BLSPOLY` | BLS Polymers Limited | P/E | no value from analyst metrics or Finology |
| `BLSPOLY` | BLS Polymers Limited | P/B | no value from analyst metrics or Finology |
| `BOHRAIND` | Bohra Industries Limited | P/E | no value from analyst metrics or Finology |
| `BOHRAIND` | Bohra Industries Limited | P/B | no value from analyst metrics or Finology |
| `BOHRAIND` | Bohra Industries Limited | Promoter Holding | no value from analyst metrics or Finology |
| `BONFIG` | Bonfiglioli Transmissions Limited | P/E | no value from analyst metrics or Finology |
| `BONFIG` | Bonfiglioli Transmissions Limited | P/B | no value from analyst metrics or Finology |
| `BOSCH-HCIL` | BOSCH HOME COMFORT INDIA LIMITED | P/E | no value from analyst metrics or Finology |
| `BOSCH-HCIL` | BOSCH HOME COMFORT INDIA LIMITED | P/B | no value from analyst metrics or Finology |
| `BOSCHLTD` | Bosch Limited | About | company description empty |
| `CAMLIN-RE1` | Camlin Fine Sciences Limited-RE | About | company description empty |
| `CAMLIN-RE1` | Camlin Fine Sciences Limited-RE | Peers | no peer list |
| `CAMLIN-RE1` | Camlin Fine Sciences Limited-RE | Market Cap | no value from analyst metrics or Finology |
| `CAMLIN-RE1` | Camlin Fine Sciences Limited-RE | P/E | no value from analyst metrics or Finology |
| `CAMLIN-RE1` | Camlin Fine Sciences Limited-RE | P/B | no value from analyst metrics or Finology |
| `CAMLIN-RE1` | Camlin Fine Sciences Limited-RE | EPS (TTM) | no value from analyst metrics or Finology |
| `CAMLIN-RE1` | Camlin Fine Sciences Limited-RE | Book Value (TTM) | no value from analyst metrics or Finology |
| `CAMLIN-RE1` | Camlin Fine Sciences Limited-RE | ROE | no value from analyst metrics or Finology |
| `CAMLIN-RE1` | Camlin Fine Sciences Limited-RE | ROCE | no value from analyst metrics or Finology |
| `CAMLIN-RE1` | Camlin Fine Sciences Limited-RE | Promoter Holding | no value from analyst metrics or Finology |
| `CANBK` | Canara Bank | About | company description empty |
| `CANFINHOME` | Can Fin Homes Limited | P/E | no value from analyst metrics or Finology |
| `CANFINHOME` | Can Fin Homes Limited | P/B | no value from analyst metrics or Finology |
| `CANHLIFE` | Canara HSBC Life Insurance Company Limited | P/E | no value from analyst metrics or Finology |
| `CANHLIFE` | Canara HSBC Life Insurance Company Limited | P/B | no value from analyst metrics or Finology |
| `CARLINDIA` | Carlsberg India Limited | P/B | no value from analyst metrics or Finology |
| `CEREBRAINT` | Cerebra Integrated Technologies Limited | P/E | no value from analyst metrics or Finology |
| `CGPOWER` | CG Power and Industrial Solutions Limited | About | company description empty |
| `CHOLAFIN` | Cholamandalam Investment and Finance Company Limited | About | company description empty |
| `CMPDI` | Central Mine Planning & Design Institute Limited | Market Cap | no value from analyst metrics or Finology |
| `CMPDI` | Central Mine Planning & Design Institute Limited | P/B | no value from analyst metrics or Finology |
| `CMSINFO` | CMS Info Systems Limited | Promoter Holding | no value from analyst metrics or Finology |
| `COCHINSHIP` | Cochin Shipyard Limited | About | company description empty |
| `COCKERILL` | John Cockerill India Limited | P/E | no value from analyst metrics or Finology |
| `COCKERILL` | John Cockerill India Limited | P/B | no value from analyst metrics or Finology |
| `COFORGE` | Coforge Limited | About | company description empty |
| `COLPAL` | Colgate Palmolive (India) Limited | About | company description empty |
| `COROMANDEL` | Coromandel International Limited | About | company description empty |
| `CPPLUS` | Aditya Infotech Limited | About | company description empty |
| `CROWN` | Crown Lifters Limited | P/E | no value from analyst metrics or Finology |
| `CROWN` | Crown Lifters Limited | P/B | no value from analyst metrics or Finology |
| `CRSL` | Cressanda Railway Solutions Limited | P/E | no value from analyst metrics or Finology |
| `CRSL` | Cressanda Railway Solutions Limited | Promoter Holding | no value from analyst metrics or Finology |
| `CRYSTALCP` | Crystal Crop Protection Limited | P/B | no value from analyst metrics or Finology |
| `CUMMINSIND` | Cummins India Limited | About | company description empty |
| `DABUR` | Dabur India Limited | About | company description empty |
| `DEEPA` | Deepa Jewellers Limited | P/E | no value from analyst metrics or Finology |
| `DEEPA` | Deepa Jewellers Limited | P/B | no value from analyst metrics or Finology |
| `DHATRE` | Dhatre Udyog Limited | P/E | no value from analyst metrics or Finology |
| `DIXON` | Dixon Technologies (India) Limited | About | company description empty |
| `DLF` | DLF Limited | About | company description empty |
| `DMART` | Avenue Supermarts Limited | About | company description empty |
| `DOLLEX` | Dollex Agrotech Limited | P/E | no value from analyst metrics or Finology |
| `DOLLEX` | Dollex Agrotech Limited | P/B | no value from analyst metrics or Finology |
| `DRAGARWQ` | Dr Agarwals Eye Hospital Limited | P/E | no value from analyst metrics or Finology |
| `DRAGARWQ` | Dr Agarwals Eye Hospital Limited | P/B | no value from analyst metrics or Finology |
| `DREDGECORP` | Dredging Corporation of India Limited | P/E | no value from analyst metrics or Finology |
| `DREDGECORP` | Dredging Corporation of India Limited | P/B | no value from analyst metrics or Finology |
| `EASTWEST` | East West Freight Carriers Limited | P/E | no value from analyst metrics or Finology |
| `EBIX` | EBIX Limited | P/E | no value from analyst metrics or Finology |
| `EBIX` | EBIX Limited | P/B | no value from analyst metrics or Finology |
| `EDELALTS` | EAAA India Alternatives Limited | P/B | no value from analyst metrics or Finology |
| `EDUCOMP` | Educomp Solutions Limited | P/E | no value from analyst metrics or Finology |
| `EDUCOMP` | Educomp Solutions Limited | P/B | no value from analyst metrics or Finology |
| `EIFFL` | Euro India Fresh Foods Limited | About | company description empty |
| `EIFFL` | Euro India Fresh Foods Limited | P/E | no value from analyst metrics or Finology |
| `EIFFL` | Euro India Fresh Foods Limited | P/B | no value from analyst metrics or Finology |
| `EIFFL` | Euro India Fresh Foods Limited | Promoter Holding | no value from analyst metrics or Finology |
| `EKI` | EKI Energy Services Limited | P/E | no value from analyst metrics or Finology |
| `ELANTAS` | Elantas Beck India Limited | P/E | no value from analyst metrics or Finology |
| `ELANTAS` | Elantas Beck India Limited | P/B | no value from analyst metrics or Finology |
| `ELGIRUBCO` | Elgi Rubber Company Limited | P/E | no value from analyst metrics or Finology |
| `ELLEN` | Ellenbarrie Industrial Gases Limited | P/E | no value from analyst metrics or Finology |
| `ELLEN` | Ellenbarrie Industrial Gases Limited | P/B | no value from analyst metrics or Finology |
| `EMCURE` | Emcure Pharmaceuticals Limited | About | company description empty |
| `EMPIND` | Empire Industries Limited | P/B | no value from analyst metrics or Finology |
| `ENCUBE` | Encube Ethicals Limited | P/B | no value from analyst metrics or Finology |
| `ENDURANCE` | Endurance Technologies Limited | About | company description empty |
| `ENKEIWHEL` | Enkei Wheels (India) Limited | P/E | no value from analyst metrics or Finology |
| `ENKEIWHEL` | Enkei Wheels (India) Limited | P/B | no value from analyst metrics or Finology |
| `ENNATURE` | Ennature Bio Pharma Limited | P/E | no value from analyst metrics or Finology |
| `ENNATURE` | Ennature Bio Pharma Limited | P/B | no value from analyst metrics or Finology |
| `ENRIN` | Siemens Energy India Limited | About | company description empty |
| `ENRIN` | Siemens Energy India Limited | P/E | no value from analyst metrics or Finology |
| `ENRIN` | Siemens Energy India Limited | P/B | no value from analyst metrics or Finology |
| `ESFL` | Essen Speciality Films Limited | P/B | no value from analyst metrics or Finology |
| `ETERNAL` | ETERNAL LIMITED | About | company description empty |
| `EVONILE` | Evonile Pharma Limited | P/E | no value from analyst metrics or Finology |
| `EVONILE` | Evonile Pharma Limited | P/B | no value from analyst metrics or Finology |
| `FACT` | Fertilizers and Chemicals Travancore Limited | About | company description empty |
| `FEDERALBNK` | The Federal Bank Limited | About | company description empty |
| `FEDERALBNK` | The Federal Bank Limited | Promoter Holding | no value from analyst metrics or Finology |
| `FIBE` | Social Worth Technologies Limited | P/B | no value from analyst metrics or Finology |
| `FIBE` | Social Worth Technologies Limited | Promoter Holding | no value from analyst metrics or Finology |
| `FIVESTAR` | Five-Star Business Finance Limited | P/B | no value from analyst metrics or Finology |
| `FOODLINK` | Foodlink F&B Holdings (India) Limited | P/B | no value from analyst metrics or Finology |
| `FOODLINK` | Foodlink F&B Holdings (India) Limited | EPS (TTM) | no value from analyst metrics or Finology |
| `FORTIS` | Fortis Healthcare Limited | About | company description empty |
| `FUSION` | Fusion Finance Limited | P/E | no value from analyst metrics or Finology |
| `FUSION` | Fusion Finance Limited | P/B | no value from analyst metrics or Finology |
| `FUSIONCX` | Fusion CX Limited | P/B | no value from analyst metrics or Finology |
| `GAIL` | GAIL (India) Limited | About | company description empty |
| `GANGAFORGE` | Ganga Forging Limited | P/E | no value from analyst metrics or Finology |
| `GANGAFORGE` | Ganga Forging Limited | P/B | no value from analyst metrics or Finology |
| `GEEKAYWIRE` | Geekay Wires Limited | P/E | no value from analyst metrics or Finology |
| `GEEKAYWIRE` | Geekay Wires Limited | P/B | no value from analyst metrics or Finology |
| `GERMAN` | German Green Steel and Power Limited | P/B | no value from analyst metrics or Finology |
| `GICRE` | General Insurance Corporation of India | About | company description empty |
| `GILLETTE` | Gillette India Limited | P/E | no value from analyst metrics or Finology |
| `GILLETTE` | Gillette India Limited | P/B | no value from analyst metrics or Finology |
| `GLAND` | Gland Pharma Limited | About | company description empty |
| `GLAXO` | GlaxoSmithKline Pharmaceuticals Limited | About | company description empty |
| `GLENMARK` | Glenmark Pharmaceuticals Limited | About | company description empty |
| `GLOBE` | GLOBE ENTERPRISES (INDIA) LIMITED | About | company description empty |
| `GMRAIRPORT` | GMR AIRPORTS LIMITED | About | company description empty |
| `GMRP&UI` | GMR Power and Urban Infra Limited | P/E | no value from analyst metrics or Finology |
| `GODIGIT` | Go Digit General Insurance Limited | P/E | no value from analyst metrics or Finology |
| `GODIGIT` | Go Digit General Insurance Limited | P/B | no value from analyst metrics or Finology |
| `GODREJCP` | Godrej Consumer Products Limited | About | company description empty |
| `GODREJIND` | Godrej Industries Limited | About | company description empty |
| `GODREJPROP` | Godrej Properties Limited | About | company description empty |
| `GOPAL` | Gopal Snacks Limited | P/E | no value from analyst metrics or Finology |
| `GOPAL` | Gopal Snacks Limited | P/B | no value from analyst metrics or Finology |
| `GRANDOAK` | Grand Oak Canyons Distillery Limited | P/E | no value from analyst metrics or Finology |
| `GRANDOAK` | Grand Oak Canyons Distillery Limited | Promoter Holding | no value from analyst metrics or Finology |
| `GROBTEA` | The Grob Tea Company Limited | P/E | no value from analyst metrics or Finology |
| `GROWW` | Billionbrains Garage Ventures Limited | About | company description empty |
| `GRSE` | Garden Reach Shipbuilders & Engineers Limited | P/E | no value from analyst metrics or Finology |
| `GRSE` | Garden Reach Shipbuilders & Engineers Limited | P/B | no value from analyst metrics or Finology |
| `GUJVICTORY` | Gujarat Victory Forgings Limited | P/B | no value from analyst metrics or Finology |
| `GVT&D` | GE Vernova T&D India Limited | About | company description empty |
| `HAVELLS` | Havells India Limited | About | company description empty |
| `HDBFS` | HDB Financial Services Limited | About | company description empty |
| `HDFCAMC` | HDFC Asset Management Company Limited | About | company description empty |
| `HDFCBANK` | HDFC Bank Ltd | Promoter Holding | no value from analyst metrics or Finology |
| `HDFIRE` | HD Fire Protect Limited | P/E | no value from analyst metrics or Finology |
| `HDFIRE` | HD Fire Protect Limited | P/B | no value from analyst metrics or Finology |
| `HEGRAPHITE` | HEG Limited | P/E | no value from analyst metrics or Finology |
| `HEGRAPHITE` | HEG Limited | P/B | no value from analyst metrics or Finology |
| `HEGRAPHITE` | HEG Limited | EPS (TTM) | no value from analyst metrics or Finology |
| `HFCL` | HFCL Limited | About | company description empty |
| `HINDCOPPER` | Hindustan Copper Limited | About | company description empty |
| `HINDPETRO` | Hindustan Petroleum Corporation Limited | About | company description empty |
| `HINDZINC` | Hindustan Zinc Limited | About | company description empty |
| `HOMEFIRST` | Home First Finance Company India Limited | P/E | no value from analyst metrics or Finology |
| `HOMEFIRST` | Home First Finance Company India Limited | P/B | no value from analyst metrics or Finology |
| `HONAUT` | Honeywell Automation India Limited | P/E | no value from analyst metrics or Finology |
| `HONAUT` | Honeywell Automation India Limited | P/B | no value from analyst metrics or Finology |
| `HOTELPOLO` | Hotel Polo Towers Limited | P/B | no value from analyst metrics or Finology |
| `HYUNDAI` | Hyundai Motor India Limited | About | company description empty |
| `ICICIAMC` | ICICI Prudential Asset Management Company Limited | About | company description empty |
| `ICICIBANK` | ICICI Bank Ltd | Promoter Holding | no value from analyst metrics or Finology |
| `ICICIGI` | ICICI Lombard General Insurance Company Limited | About | company description empty |
| `IDBI` | IDBI Bank Limited | About | company description empty |
| `IDFCFIRSTB` | IDFC First Bank Limited | About | company description empty |
| `IDFCFIRSTB` | IDFC First Bank Limited | Promoter Holding | no value from analyst metrics or Finology |
| `IGLSPIRITS` | IGL Spirits Limited | P/E | no value from analyst metrics or Finology |
| `IGLSPIRITS` | IGL Spirits Limited | P/B | no value from analyst metrics or Finology |
| `IGLSPIRITS` | IGL Spirits Limited | EPS (TTM) | no value from analyst metrics or Finology |
| `INCRDFIN` | InCred Holdings Limited | P/B | no value from analyst metrics or Finology |
| `INDHOTEL` | The Indian Hotels Company Limited | About | company description empty |
| `INDIANB` | Indian Bank | About | company description empty |
| `INDIGO` | InterGlobe Aviation Limited | About | company description empty |
| `INDIQUBE` | Indiqube Spaces Limited | P/E | no value from analyst metrics or Finology |
| `INDIQUBE` | Indiqube Spaces Limited | P/B | no value from analyst metrics or Finology |
| `INDOMIM` | INDO-MIM Limited | About | company description empty |
| `INDTONER` | Indian Toners & Developers Limited | Market Cap | no value from analyst metrics or Finology |
| `INDUSINDBK` | IndusInd Bank Ltd | About | company description empty |
| `INDUSTOWER` | Indus Towers Limited | About | company description empty |
| `INGERRAND` | Ingersoll Rand (India) Limited | P/E | no value from analyst metrics or Finology |
| `INGERRAND` | Ingersoll Rand (India) Limited | P/B | no value from analyst metrics or Finology |
| `INTEGRIS` | Integris Medtech Limited | P/B | no value from analyst metrics or Finology |
| `IOB` | Indian Overseas Bank | About | company description empty |
| `IOC` | Indian Oil Corporation Limited | About | company description empty |
| `IPCALAB` | IPCA Laboratories Limited | About | company description empty |
| `IRFC` | Indian Railway Finance Corporation Limited | About | company description empty |
| `IRISDOREME` | Iris Clothings Limited | P/E | no value from analyst metrics or Finology |
| `IRISDOREME` | Iris Clothings Limited | P/B | no value from analyst metrics or Finology |
| `JAIPURKURT` | Nandani Creation Limited | About | company description empty |
| `JENBURPH` | Jenburkt Pharmaceuticals Limited | P/E | no value from analyst metrics or Finology |
| `JENBURPH` | Jenburkt Pharmaceuticals Limited | P/B | no value from analyst metrics or Finology |
| `JINDALSTEL` | JINDAL STEEL LIMITED | About | company description empty |
| `JIOFIN` | Jio Financial Services Limited | About | company description empty |
| `JKCEMENT` | JK Cement Limited | About | company description empty |
| `JKSHAH` | J.K.Shah Commerce Education Limited | P/E | no value from analyst metrics or Finology |
| `JKSHAH` | J.K.Shah Commerce Education Limited | P/B | no value from analyst metrics or Finology |
| `JOCIL` | Jocil Limited | P/E | no value from analyst metrics or Finology |
| `JOCIL` | Jocil Limited | P/B | no value from analyst metrics or Finology |
| `JPL` | Jio Platforms Limited | P/B | no value from analyst metrics or Finology |
| `JSIPL` | Jindal Supreme (India) Limited | P/E | no value from analyst metrics or Finology |
| `JSIPL` | Jindal Supreme (India) Limited | P/B | no value from analyst metrics or Finology |
| `JSL` | Jindal Stainless Limited | About | company description empty |
| `JSWDULUX` | JSW Dulux Limited | About | company description empty |
| `JSWDULUX` | JSW Dulux Limited | Peers | no peer list |
| `JSWENERGY` | JSW Energy Limited | About | company description empty |
| `JSWINFRA` | JSW Infrastructure Limited | About | company description empty |
| `JSWSTEEL` | JSW Steel Ltd | About | company description empty |
| `JYOTIRES` | Jyoti Resins & Adhesives Limited | P/E | no value from analyst metrics or Finology |
| `KALYANKJIL` | Kalyan Jewellers India Limited | About | company description empty |
| `KAMANWALA` | Kamanwala Housing Construction Limited | P/E | no value from analyst metrics or Finology |
| `KANCOTEA` | Kanco Tea & Industries Limited | P/E | no value from analyst metrics or Finology |
| `KANOHAR` | Kanohar Electricals Limited | P/E | no value from analyst metrics or Finology |
| `KANOHAR` | Kanohar Electricals Limited | P/B | no value from analyst metrics or Finology |
| `KBUILD` | Krishna Buildspace Limited | P/B | no value from analyst metrics or Finology |
| `KHAZANCHI` | Khazanchi Jewellers Limited | Market Cap | no value from analyst metrics or Finology |
| `KHAZANCHI` | Khazanchi Jewellers Limited | P/E | no value from analyst metrics or Finology |
| `KHAZANCHI` | Khazanchi Jewellers Limited | P/B | no value from analyst metrics or Finology |
| `KIOCL` | KIOCL Limited | P/E | no value from analyst metrics or Finology |
| `KIOCL` | KIOCL Limited | P/B | no value from analyst metrics or Finology |
| `KOTARISUG` | Kothari Sugars And Chemicals Limited | Promoter Holding | no value from analyst metrics or Finology |

_+350 more in the JSON report._

## Ownership

| Symbol | Name | Field | Problem |
|---|---|---|---|
| `AAKASH` | Aakash Exploration Services Limited | FII holding | empty value |
| `AAKASH` | Aakash Exploration Services Limited | DII holding | empty value |
| `AARON` | Aaron Industries Limited | FII holding | empty value |
| `AARON` | Aaron Industries Limited | DII holding | empty value |
| `ABBOTINDIA` | Abbott India Limited | FII holding | empty value |
| `ABMINTLLTD` | ABM International Limited | FII holding | empty value |
| `ABMINTLLTD` | ABM International Limited | DII holding | empty value |
| `ADVIKCA` | Advik Capital Limited | FII holding | empty value |
| `ADVIKCA` | Advik Capital Limited | DII holding | empty value |
| `AGOL` | Ashapuri Gold Ornament Limited | FII holding | empty value |
| `AGOL` | Ashapuri Gold Ornament Limited | DII holding | empty value |
| `AGROPHOS` | Agro Phos India Limited | FII holding | empty value |
| `AGROPHOS` | Agro Phos India Limited | DII holding | empty value |
| `AHLADA` | Ahlada Engineers Limited | FII holding | empty value |
| `AHLADA` | Ahlada Engineers Limited | DII holding | empty value |
| `AIROLAM` | Airo Lam limited | FII holding | empty value |
| `AIROLAM` | Airo Lam limited | DII holding | empty value |
| `AJOONI` | Ajooni Biotech Limited | FII holding | empty value |
| `AJOONI` | Ajooni Biotech Limited | DII holding | empty value |
| `AKASH` | Akash Infra-Projects Limited | FII holding | empty value |
| `AKASH` | Akash Infra-Projects Limited | DII holding | empty value |
| `AKG` | Akg Exim Limited | DII holding | empty value |
| `ALPINETEX` | Alpine Texworld Limited | DII holding | empty value |
| `AMARJOTHI` | Amarjothi Spinning Mills Limited | FII holding | empty value |
| `AMARJOTHI` | Amarjothi Spinning Mills Limited | DII holding | empty value |
| `APOLSINHOT` | Apollo Sindoori Hotels Limited | FII holding | empty value |
| `APOLSINHOT` | Apollo Sindoori Hotels Limited | DII holding | empty value |
| `APOORVA` | Apoorva Leasing Finance and Investment Company Limited | FII holding | empty value |
| `APOORVA` | Apoorva Leasing Finance and Investment Company Limited | DII holding | empty value |
| `ASPINWALL` | Aspinwall and Company Limited | FII holding | empty value |
| `ASPINWALL` | Aspinwall and Company Limited | DII holding | empty value |
| `ASSAMENT` | Assam Entrade Limited | FII holding | empty value |
| `ASSAMENT` | Assam Entrade Limited | DII holding | empty value |
| `BLUECLOUDS` | Blue Cloud Softech Solutions Limited | FII holding | empty value |
| `BLUECLOUDS` | Blue Cloud Softech Solutions Limited | DII holding | empty value |
| `BRAHMINFRA` | Brahmaputra Infrastructure Limited | FII holding | empty value |
| `BRAHMINFRA` | Brahmaputra Infrastructure Limited | DII holding | empty value |
| `BRAHMVIRAT` | BRAHM VIRAT INDUSTRIES CORPORATION LIMITED | FII holding | empty value |
| `BRAHMVIRAT` | BRAHM VIRAT INDUSTRIES CORPORATION LIMITED | DII holding | empty value |
| `CAMS` | Computer Age Management Services Limited | FII holding | empty value |
| `CAMS` | Computer Age Management Services Limited | DII holding | empty value |
| `CFEL` | Confidence Futuristic Energetech Limited | DII holding | empty value |
| `CHEMCRUX` | Chemcrux Enterprises Limited | FII holding | empty value |
| `CHEMCRUX` | Chemcrux Enterprises Limited | DII holding | empty value |
| `CPL` | Captain Polyplast Limited | FII holding | empty value |
| `CPL` | Captain Polyplast Limited | DII holding | empty value |
| `CRAVATEX` | Cravatex Limited | FII holding | empty value |
| `CRAVATEX` | Cravatex Limited | DII holding | empty value |
| `DANGEE` | Dangee Dums Limited | FII holding | empty value |
| `DANGEE` | Dangee Dums Limited | DII holding | empty value |
| `DEEP` | Deep Polymers Limited | DII holding | empty value |
| `DHATRE` | Dhatre Udyog Limited | FII holding | empty value |
| `DHATRE` | Dhatre Udyog Limited | DII holding | empty value |
| `EASTWEST` | East West Freight Carriers Limited | FII holding | empty value |
| `EASTWEST` | East West Freight Carriers Limited | DII holding | empty value |
| `ENKEIWHEL` | Enkei Wheels (India) Limited | DII holding | empty value |
| `GANGAFORGE` | Ganga Forging Limited | FII holding | empty value |
| `GANGAFORGE` | Ganga Forging Limited | DII holding | empty value |
| `GICL` | Globe International Carriers Limited | DII holding | empty value |
| `GKB` | GKB Ophthalmics Limited | DII holding | empty value |
| `GLOBE` | GLOBE ENTERPRISES (INDIA) LIMITED | FII holding | empty value |
| `GLOBE` | GLOBE ENTERPRISES (INDIA) LIMITED | DII holding | empty value |
| `GMBREW` | GM Breweries Limited | DII holding | empty value |
| `GODIGIT` | Go Digit General Insurance Limited | FII holding | empty value |
| `GODIGIT` | Go Digit General Insurance Limited | DII holding | empty value |
| `GRADIENTE` | Gradiente Infotainment Limited | FII holding | empty value |
| `GRADIENTE` | Gradiente Infotainment Limited | DII holding | empty value |
| `GSPCROP` | GSP Crop Science Limited | DII holding | empty value |
| `HECPROJECT` | HEC Infra Projects Limited | FII holding | empty value |
| `HECPROJECT` | HEC Infra Projects Limited | DII holding | empty value |
| `HINDADH` | Hindustan Adhesives Limited | FII holding | empty value |
| `HINDADH` | Hindustan Adhesives Limited | DII holding | empty value |
| `HRYNSHP` | Hariyana Ship Breakers Limited | FII holding | empty value |
| `HRYNSHP` | Hariyana Ship Breakers Limited | DII holding | empty value |
| `INDTONER` | Indian Toners & Developers Limited | FII holding | empty value |
| `INDTONER` | Indian Toners & Developers Limited | DII holding | empty value |
| `ITL` | ITL Industries Limited | FII holding | empty value |
| `ITL` | ITL Industries Limited | DII holding | empty value |
| `JAIPURKURT` | Nandani Creation Limited | DII holding | empty value |
| `JOCIL` | Jocil Limited | FII holding | empty value |
| `JOCIL` | Jocil Limited | DII holding | empty value |
| `KAMANWALA` | Kamanwala Housing Construction Limited | FII holding | empty value |
| `KAMANWALA` | Kamanwala Housing Construction Limited | DII holding | empty value |
| `KDGREEN` | KD Green Industries Limited | FII holding | empty value |
| `KDGREEN` | KD Green Industries Limited | DII holding | empty value |
| `LADDERUP` | Ladderup Finance Limited | FII holding | empty value |
| `LADDERUP` | Ladderup Finance Limited | DII holding | empty value |
| `LASA` | Lasa Supergenerics Limited | DII holding | empty value |
| `LEENEE` | Lee & Nee Softwares Exports Limited | FII holding | empty value |
| `LEENEE` | Lee & Nee Softwares Exports Limited | DII holding | empty value |
| `LLOYDSENGG` | LLOYDS ENGINEERING WORKS LIMITED | FII holding | empty value |
| `LLOYDSENGG` | LLOYDS ENGINEERING WORKS LIMITED | DII holding | empty value |
| `MCX` | Multi Commodity Exchange of India Limited | FII holding | empty value |
| `MIIL` | Meghna Infracon Infrastructure Limited | DII holding | empty value |
| `MINALIND` | Minal Industries Limited | FII holding | empty value |
| `MINALIND` | Minal Industries Limited | DII holding | empty value |
| `MKEXIM` | M.K. Exim (India) Limited | FII holding | empty value |
| `MKEXIM` | M.K. Exim (India) Limited | DII holding | empty value |
| `MOHITE` | Mohite Industries Limited | FII holding | empty value |
| `MOHITE` | Mohite Industries Limited | DII holding | empty value |
| `MSL` | Mangalam Seeds Limited | FII holding | empty value |
| `MSL` | Mangalam Seeds Limited | DII holding | empty value |
| `MUKESHB` | Mukesh Babu Financial Services Limited | FII holding | empty value |
| `MUKESHB` | Mukesh Babu Financial Services Limited | DII holding | empty value |
| `ODYCORP` | Odyssey Corporation Limited | FII holding | empty value |
| `ODYCORP` | Odyssey Corporation Limited | DII holding | empty value |
| `OLIL` | Oneclick Logistics India Limited | DII holding | empty value |
| `OPTIFIN` | Optimus Finance Limited | FII holding | empty value |
| `OPTIFIN` | Optimus Finance Limited | DII holding | empty value |
| `PANORAMA` | Panorama Studios International Limited | DII holding | empty value |
| `PARIN` | Parin Enterprises Limited | DII holding | empty value |
| `PARNAXLAB` | Parnax Lab Limited | FII holding | empty value |
| `PARNAXLAB` | Parnax Lab Limited | DII holding | empty value |
| `PBMPOLY` | PBM Polytex Limited | FII holding | empty value |
| `PBMPOLY` | PBM Polytex Limited | DII holding | empty value |
| `PHOENXINTL` | Phoenix International Limited | FII holding | empty value |
| `PHOENXINTL` | Phoenix International Limited | DII holding | empty value |
| `POLYSPIN` | Polyspin Exports Limited | FII holding | empty value |
| `POLYSPIN` | Polyspin Exports Limited | DII holding | empty value |
| `PRISMX` | Prismx Global Ventures Limited | FII holding | empty value |
| `PRISMX` | Prismx Global Ventures Limited | DII holding | empty value |
| `RAJVIR` | Rajvir Industries Limited | FII holding | empty value |
| `RAJVIR` | Rajvir Industries Limited | DII holding | empty value |
| `RRECL` | RDB Real Estate Constructions Limited | FII holding | empty value |
| `RRECL` | RDB Real Estate Constructions Limited | DII holding | empty value |
| `RTSPOWR` | RTS Power Corporation Limited | FII holding | empty value |
| `RTSPOWR` | RTS Power Corporation Limited | DII holding | empty value |
| `SAICAPI` | Sai Capital Limited | FII holding | empty value |
| `SAICAPI` | Sai Capital Limited | DII holding | empty value |
| `SAMBANDAM` | Sambandam Spinning Mills Limited | FII holding | empty value |
| `SAMBANDAM` | Sambandam Spinning Mills Limited | DII holding | empty value |
| `SHILGRAVQ` | Shilp Gravures Limited | FII holding | empty value |
| `SHILGRAVQ` | Shilp Gravures Limited | DII holding | empty value |
| `SHRADDHA` | Shraddha Prime Projects Limited | FII holding | empty value |
| `SHRADDHA` | Shraddha Prime Projects Limited | DII holding | empty value |
| `SKCIL` | Shri Keshav Cements and Infra Limited | DII holding | empty value |
| `SKIL` | SKIL Infrastructure Limited | DII holding | empty value |
| `SPORTKING` | Sportking India Limited | DII holding | empty value |
| `TECHNVISN` | TechNVision Ventures Limited | FII holding | empty value |
| `TECHNVISN` | TechNVision Ventures Limited | DII holding | empty value |
| `TERAI` | Terai Tea Company Limited | FII holding | empty value |
| `TERAI` | Terai Tea Company Limited | DII holding | empty value |
| `TRITONV` | Triton Valves Limited | FII holding | empty value |
| `TRITONV` | Triton Valves Limited | DII holding | empty value |
| `UDAYJEW` | Uday Jewellery Industries Limited | DII holding | empty value |
| `UEL` | Ujaas Energy Limited | FII holding | empty value |
| `UEL` | Ujaas Energy Limited | DII holding | empty value |
| `VADILENT` | Vadilal Enterprises Limited | DII holding | empty value |
| `VEDAVAAG` | VEDAVAAG Systems Limited | FII holding | empty value |
| `VEDAVAAG` | VEDAVAAG Systems Limited | DII holding | empty value |
| `VEEFIN` | Veefin Solutions Limited | DII holding | empty value |
| `VGCL` | Vibrant Global Capital Limited | FII holding | empty value |
| `VGCL` | Vibrant Global Capital Limited | DII holding | empty value |
| `VIJSOLX` | Vijay Solvex Limited | FII holding | empty value |
| `VIJSOLX` | Vijay Solvex Limited | DII holding | empty value |
| `VIVOBIOT` | Vivo Bio Tech Limited | FII holding | empty value |
| `VIVOBIOT` | Vivo Bio Tech Limited | DII holding | empty value |

## Artifact issues

None.

## Coverage gap symbols

These areas legitimately have no row for every symbol. First 40 missing symbols per area; the full lists are in the JSON report.

| Area | Missing | First symbols |
|---|---:|---|
| Key ratios | 475 | `AAKASH`, `AARON`, `AASTHA`, `ABBOTINDIA`, `ABSLAMC`, `ACEINTEG`, `ACEVECTOR`, `ACGL`, `ADVIKCA`, `AGL`, `AGOL`, `AGROPHOS`, `AHLADA`, `AIIL`, `AJOONI`, `AKG`, `ALIVUS`, `ALPINETEX`, `AMARJOTHI`, `ANJALILAB`, `ANNAPURNA`, `ANSALBU`, `ANTELOPUS`, `ANTGRAPHIC`, `APOLLO`, `APOORVA`, `APPLCONTNR`, `APTUS`, `ARCIL`, `ARFIN`, `ARHAM`, `ARMEE`, `ARTNIRMAN`, `ASAHIINDIA`, `ASIANTNE`, `ASSAMENT`, `ASTRAZEN`, `ATHERENERG`, `ATOMBERG`, `AUGMONT` |
| Shareholding | 70 | `TATAMOTORS`, `ICICIPRULI`, `MAHSCOOTER`, `HEG`, `NOVARTIND`, `SHUKRAPHAR`, `MOM50`, `ACEINTEG`, `ANTGRAPHIC`, `BOHRAIND`, `EIFFL`, `CAMLIN-RE1`, `KOTARISUG`, `KOTHARIPET`, `KRISHANA`, `KRISHNADEF`, `KRITIKA`, `LAGNAM`, `LATTEYS`, `LAXMICOT`, `LEXUS`, `LFIC`, `LIBAS`, `MACPOWER`, `MAHESHWARI`, `MASKINVEST`, `MCL`, `MITCON`, `MMP`, `MOKSH`, `NBIFIN`, `NDGL`, `NIRAJISPAT`, `NITIRAJ`, `NRL`, `OSWALSEEDS`, `PANSARI`, `PAR`, `PRECOT`, `PRITI` |
| Company news | 456 | `ICICIPRULI`, `PIRAMALFIN`, `THERMAX`, `AIAENG`, `NIACL`, `TATATECH`, `LALPATHLAB`, `GODFRYPHLP`, `PNBHOUSING`, `ABSLAMC`, `SCHNEIDER`, `ZFCVINDIA`, `CHOLAHLDNG`, `SUNDRMFAST`, `CGCL`, `METROBRAND`, `IFCI`, `PFOCUS`, `AWL`, `ASAHIINDIA`, `SUMICHEM`, `MSUMI`, `GODIGIT`, `MTARTECH`, `GRANULES`, `CAPLIPOINT`, `AADHARHFC`, `SHRIPISTON`, `RAMCOCEM`, `ELGIEQUIP`, `KAJARIACER`, `TRITURBINE`, `TBOTEK`, `BAYERCROP`, `ZYDUSWELL`, `SAMMAANCAP`, `DEVYANI`, `CMPDI`, `VTL`, `BASF` |
| Financial statements | 2 | `MOM50`, `CAMLIN-RE1` |
| Sparklines | 1541 | `LICI`, `ADANIPOWER`, `ETERNAL`, `HINDZINC`, `SHRIRAMFIN`, `DMART`, `ADANIGREEN`, `SOLARINDS`, `TVSMOTOR`, `INDIGO`, `IOC`, `TORNTPHARM`, `HYUNDAI`, `MOTHERSON`, `ADANIENSOL`, `VAML`, `TMCV`, `DLF`, `PIDILITIND`, `ABB`, `TATACAP`, `CHOLAFIN`, `JIOFIN`, `ICICIAMC`, `TRENT`, `BHEL`, `BOSCHLTD`, `CGPOWER`, `SIEMENS`, `CUMMINSIND`, `UNIONBANK`, `POWERINDIA`, `VBL`, `PNB`, `LTM`, `POLYCAB`, `BAJAJHLDNG`, `GROWW`, `BANKBARODA`, `BEL` |
| Documents | 0 | - |
| Dependencies | 13 | `CMICABLES`, `BGLOBAL`, `EDUCOMP`, `RAJVIR`, `SKIL`, `UNIVAFOODS`, `MOM50`, `ANJALILAB`, `SDE`, `SUPREET`, `KBUILD`, `CAMLIN-RE1`, `STEELCITY` |
| Concalls | 927 | `TATAMOTORS`, `ICICIPRULI`, `BDL`, `PGHH`, `IFCI`, `GABRIEL`, `GILLETTE`, `PFOCUS`, `TDPOWERSYS`, `TIMKEN`, `NBCC`, `FORCEMOT`, `KIOCL`, `ANANTRAJ`, `DEEPAKNTR`, `BRIGADE`, `GRANULES`, `CEMPRO`, `TATAELXSI`, `CHENNPETRO`, `GRINDWELL`, `CAPLIPOINT`, `RAMCOCEM`, `GESHIP`, `HBLENGINE`, `DIACABS`, `LMW`, `RATNAMANI`, `KAJARIACER`, `WELSPUNLIV`, `CESC`, `SHILPAMED`, `CASTROLIND`, `ATUL`, `TRITURBINE`, `SARDAEN`, `AARTIIND`, `CAMS`, `BAYERCROP`, `SUNTV` |
