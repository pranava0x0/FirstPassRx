# Drug PA burden: what data exists (captured 2026-12-22)

Status: complete for tonight (about 45 minutes). Labels: **fact** = a number printed by a named source; **estimate** = a source's
own modeled figure; **judgment** = mine.

## A. Drug-level PA volume and denial data

### Washington OIC — the best official drug-level PA source found
- Report: "2025 Health plan prior authorization data report" (dated Jan. 1, 2026), data year PY 2024,
  WA fully insured carriers (15 carriers sent drug data; 11 at GPI-10, 4 at NDC-9).
  https://www.insurance.wa.gov/sites/default/files/2026-03/2026-prior-authorization-report_0.pdf
  (archived raw/wa-oic-2026-pa-report.pdf, sha256 87557f76…b876)
- Machine-readable: data.wa.gov dataset `fysr-7kwx` ("Health Plan Prior Authorization Data"), 9,323
  rows, years 2020–2024, carrier anonymized (Carrier A…), drug rows have `code_type` GPI10/NDC9,
  `drug_name`, `drug_brand_names`, `number_of_requests_per_code`, `approval_rate`,
  `initially_denied_then_approved`, response times. Updated 2026-05-08.
  `curl -sL "https://data.wa.gov/resource/fysr-7kwx.csv?$limit=50000"` (ran it; raw/wa-oic-pa-data-fysr-7kwx.csv)
- **Fact (Figure 17, PY 2024):** top 10 drugs by PA requests across carriers:

| # | Drug | Requests | Approved | % approved | Carriers |
|---|---|---|---|---|---|
| 1 | Semaglutide (Ozempic, Rybelsus, Wegovy) | 18,505 | 8,683 | 46.92% | 14 |
| 2 | Tirzepatide (Mounjaro, Zepbound) | 8,119 | 2,855 | 35.16% | 13 |
| 3 | Lisdexamfetamine (Vyvanse) | 3,266 | 1,502 | 45.99% | 5 |
| 4 | Adalimumab (Humira, Amjevita) | 2,370 | 2,050 | 86.48% | 10 |
| 5 | Cyclosporine ophthalmic (Restasis, Cequa…) | 1,973 | 1,427 | 72.33% | 5 |
| 6 | Dupilumab (Dupixent) | 1,886 | 1,500 | 79.52% | 8 |
| 7 | Hydrocodone-acetaminophen | 1,816 | 1,408 | 77.53% | 4 |
| 8 | Liraglutide (Victoza) | 1,634 | 868 | 53.12% | 5 |
| 9 | Empagliflozin (Jardiance) | 1,451 | 1,232 | 84.93% | 6 |
| 10 | Rimegepant (Nurtec) | 1,397 | 1,017 | 72.83% | 6 |

- **Fact:** these 10 are 76% of drug codes reported in the "most requests" category; approval rate
  across reported drugs 56.9% vs 90.4% for medical and MH/SUD services (PY 2024).
- **Fact (Figure 21, PY 2024), class leaders beyond the top 10:** oxycodone 1,233 requests / 950
  approved; budesonide-formoterol (Symbicort, Breyna) 1,191 / 655; apixaban (Eliquis) 1,104 / 637;
  Dexcom 868 / 446; clobetasol 818 / 247; tretinoin 662 / 315; pregabalin 488 / 158; methylphenidate
  468 / 386; evolocumab (Repatha) 415 / 355; testosterone cypionate 336 / 252; omeprazole 236 / 210;
  topical tacrolimus 219 / 164. Wegovy (anti-obesity GLP-1 class) 2,748 requests, 206 approved.
- Caveat (judgment): carriers report only their own top-10 codes per category, so a drug ranks only
  if it is in several carriers' top 10s; counts are a floor, not a census. The appeal-overturn
  category in the open data has tiny counts (largest: Nurtec 139, budesonide-formoterol 101) and
  many "N/A" names — not usable as a ranking.

### Massachusetts DOI — category level only, no drug names
- "Massachusetts Health Insurance Prior Authorization Practices" examination report (Jan. 2026), data
  years 2023 and 2024, 14 fully insured carriers.
  https://www.mass.gov/doc/examination-report-massachusetts-health-insurance-prior-authorization-practices-2023-and-2024-data-years-issued-2026/download
  (mass.gov serves curl an HTML interstitial; Node `fetch` with a browser UA got the PDF.
  raw/ma-doi-pa-exam-2026.pdf, sha256 58af4597…e5e7)
- **Fact (Exhibits 2–3B):** 1,578,924 PA requests in 2024 (86% approved, 13% denied). Pharmacy drug
  requests 2024: generic 59,678 (78.0% approved), brand 263,625 (80.0%), specialty 53,120 (91.3%);
  medical-benefit drugs 51,341 (94.2%). Brand-drug requests rose from 151,540 (2023) to 263,625
  (2024); drug requests overall +56.8%.
- No drug-level rows: company data is confidential and only aggregated categories are published.

### Colorado — carrier-posted PA statistics with denial reasons (category level)
- Colorado DOI Regulation 4-2-101 makes each carrier post annual PA statistics by service category,
  with denial reasons and appeal outcomes. No drug names. Calendar year 2025 is already posted.
- **Fact (UnitedHealthcare CO commercial, CY 2025):** prescription drugs 41,243 requests; 19,294 fully
  approved; 21,929 denied — of which 15,345 "not a covered benefit", 194 "not meet criteria", 224
  incomplete, 6,166 other. Appeals: 1,306 upheld, 1,754 reversed.
  https://www.uhcprovider.com/content/dam/provider/docs/public/prior-auth/utilization/2025-CO-Prior-Auth-Stats.pdf
- **Fact (Cigna CO, CY 2025):** prescription drugs 22,126 requests; 15,610 approved; 6,516 denied —
  5,839 medical necessity, 612 experimental/investigational, 65 lack of info. Appeals: 373 approved,
  224 denied.
  https://www.cigna.com/static/www-cigna-com/docs/colorado-annual-prior-authorization-statistics-2025.pdf
- Judgment: useful for denial-reason mix and appeal reversal by carrier; to make it a dataset, collect
  each CO carrier's posted PDF (Anthem, Kaiser, Rocky Mountain HP, Denver Health…). The UHC "not a
  covered benefit" share suggests most UHC drug denials there are formulary exclusions, not criteria.

### Minnesota — carrier posts at procedure/drug × diagnosis level (drug rows exist, small volumes)
- Minn. Stat. 62M.19 requires utilization review organizations to report PA data annually (due Sept. 1);
  carriers also post CY statistics. Cigna's CY 2025 MN file (91 pages) lists each procedure code or
  drug with diagnosis, approvals, denials by reason (medical necessity, E&I, network, lack of info,
  admin/benefit), appeals approved/denied, IRO approvals.
  https://www.cigna.com/static/www-cigna-com/docs/minnesota-annual-prior-authorization-statistics-2025.pdf
  (raw/mn-cigna-2025.pdf, sha256 8d902f66…cf48)
- **Fact, with my arithmetic (Cigna MN CY 2025; I summed the printed per-diagnosis rows, the file has
  no per-drug total):** Mounjaro 2.5 mg pen 23 approved / 14 denied; Ozempic 0.25–0.5 mg pen 17 / 12. Volumes are tiny (Cigna's MN fully
  insured book), so this is a format lead, not a ranking. Blue Cross MN posts a 2025 annual report at
  https://www.bluecrossmn.com/providers/medical-management/prior-authorization-and-appeals-data
  (JS-rendered; file link not retrieved tonight). Judgment: BCBS MN, HealthPartners, Medica, UCare
  posts in this format would give a real MN drug ranking — worth one browser session.

### Medicaid — CMS national DUR annual reports (ranked names, no counts)
- Newest national reports are FFY 2023 (Oct 2022–Sep 2023); no FFY 2024 national report is posted
  on the index page as of 2026-12-22.
  Index: https://www.medicaid.gov/medicaid/prescription-drugs/drug-utilization-review/drug-utilization-review-annual-report
  (medicaid.gov returns Akamai "Access Denied" to curl; Node `fetch` with a browser UA works.)
- **Fact — FFS, FFY 2023, Table 29 "Top PA Requests by Drug Name"** (weighted by state beneficiary
  count, order as printed): tirzepatide, alprazolam, semaglutide, lidocaine, oxycodone, ciclopirox,
  clobetasol. **By class:** ataractics-tranquilizers, dermatologicals, diabetic therapy, analgesics
  narcotic, anesthetic agents, glucocorticoid agents, antiarthritics. Top DUR denial reasons:
  therapeutic duplication, drug-drug interaction, ingredient duplication, overutilization, additive
  toxicity. https://www.medicaid.gov/medicaid/prescription-drugs/downloads/2023-dur-ffs-summary-report.pdf p.35
  (raw/medicaid-dur-ffs-2023-summary.pdf)
- **Fact — Managed care (215 MCP surveys), FFY 2023, Table 28 "Top PA Requests by Drug Name"**:
  semaglutide, oxycodone-acetaminophen, methylphenidate, dextroamphetamine/amphetamine,
  lisdexamfetamine, hydrocodone-acetaminophen, albuterol, omeprazole, dulaglutide, tretinoin.
  **By class:** antidiabetic agents, opioids, ADHD agents/stimulants, narcotic analgesics, acne
  therapy, antimigraine agents, antipsychotics, ADHD agents, stimulants, sympathomimetics.
  Top claim-denial reasons: refill too soon, PA required, plan limitations exceeded, DUR reject,
  other payer primary. https://www.medicaid.gov/medicaid/prescription-drugs/downloads/2023-dur-mcp-summary-report.pdf p.33
  (raw/medicaid-dur-mcp-2023-summary.pdf)
- Each state's own DUR survey answers (its top-10 PA drugs) appear in the national report's state
  appendices and in state DUR annual reports (e.g. NY 2024:
  https://healthweb-back.health.ny.gov/health_care/medicaid/program/dur/docs/2024_report.pdf) — a
  per-state ranking is possible but means reading 51 + ~215 survey responses; not done tonight.

### Medicare Part D — IRE (C2C) reconsideration fact sheets: denial reasons and overturn rates, no drug names
- CMS "Fact Sheets Part D Reconsideration Appeals Data" ZIP, quarterly PDFs CY2017 Q1 → CY2026 Q1
  (newest file dated 2026-06-17). https://www.cms.gov/medicare/appeals-and-grievances/medprescriptdrugapplgriev/downloads/fact-sheets-part-d-reconsideration-appeals-data-.zip
  (raw/partd-ire-fact-sheets.zip, 9.5 MB, sha256 81530e35…e634; page: https://www.cms.gov/medicare/appeals-grievances/prescription-drug/reconsiderations)
- **Fact (Q4 2025, Oct–Dec 2025):** 13,130 reconsiderations received (0.22 per 1,000 enrollees);
  13,283 decided, 11,527 substantive, 714 reversed (6.19%). By plan denial reason (substantive cases,
  % overturned): PA rules not met 2,129 (18.32%, 55.5% of all overturns); step therapy rules not met
  222 (13.06%); quantity limit 180 (6.11%); not on formulary 2,988 (3.21%); not a medically accepted
  indication 3,104 (3.54%); tiering exception 300 (1.00%); weight loss/gain drug exclusion 491
  (0.61%). By appeal type: "plan cost utilization tool disputed" 3,135 substantive, 13.59% reversed.
- No drug names in the fact sheets. Plan-level Part D coverage determination counts are reported to
  CMS under the Part D Reporting Requirements (HPMS) but I found no public file of them — dead end.

## B. Per-state claims and spending: refreshable endpoints (all queries below were run 2026-12-22)

| Dataset | Newest data | Endpoint | Example query that ran |
|---|---|---|---|
| Medicaid State Drug Utilization Data 2025 (data.medicaid.gov dataset `158a1baa-5506-400a-8ec3-97756f0b0536`, distribution `2fcec2c4-b2da-50f7-afc9-c947395e618f`) | CY2025 through Q4 (updated 2026-11-24); 5,322,430 rows, one per state × NDC × quarter × FFS/MCO, small cells suppressed | `https://data.medicaid.gov/api/1/datastore/query/158a1baa-5506-400a-8ec3-97756f0b0536/0`; bulk `https://download.medicaid.gov/data/sdud2025_updated11242026.csv` | `curl -sG <endpoint> --data-urlencode 'conditions[0][property]=state' --data-urlencode 'conditions[0][value]=WA' --data-urlencode 'conditions[0][operator]==' --data-urlencode 'conditions[1][property]=quarter' --data-urlencode 'conditions[1][value]=4' --data-urlencode 'conditions[1][operator]==' --data-urlencode 'sorts[0][property]=total_amount_reimbursed' --data-urlencode 'sorts[0][order]=desc' --data-urlencode 'limit=10'` → WA Q4 2025 top NDC rows: Dupixent, Enbrel, Suboxone, Biktarvy, Invega Sustenna, Jardiance, Eliquis, Skyrizi |
| Medicare Part D Prescribers – by Geography and Drug, DY2024 (`c8ea3f8e-3a09-4fea-86f2-8902fb4b0920`) | CY2024 (released 2026-05-21) | `https://data.cms.gov/data-api/v1/dataset/c8ea3f8e-3a09-4fea-86f2-8902fb4b0920/data` | `curl -sG <endpoint> --data-urlencode 'filter[Prscrbr_Geo_Desc]=Washington' --data-urlencode 'sort=-Tot_Drug_Cst' --data-urlencode 'size=10'` → WA: Eliquis $379.3M, Jardiance $241.5M, Ozempic $216.2M; `sort=-Tot_Clms` → atorvastatin, amlodipine, levothyroxine, lisinopril, losartan |
| Medicare Part D Spending by Drug, DY2024 (`7e0b4365-fd63-4a29-8f5e-e0ac9f66a81b`) | CY2024 (2026-06-25); national only | `https://data.cms.gov/data-api/v1/dataset/7e0b4365-fd63-4a29-8f5e-e0ac9f66a81b/data` | `filter[Mftr_Name]=Overall&sort=-Tot_Spndng_2024&size=10` |
| Medicare Quarterly Part D Spending by Drug (`4ff7c618-4e40-483a-b390-c8a58c94fa15`) | through 2026 Q2 (2026-11-19) | `https://data.cms.gov/data-api/v1/dataset/4ff7c618-4e40-483a-b390-c8a58c94fa15/data` | not run |
| Medicaid Spending by Drug, DY2024 (`be64fce3-e835-4589-b46b-024198e524a6`) | CY2024 (2026-06-25); national, gross of rebates | `https://data.cms.gov/data-api/v1/dataset/be64fce3-e835-4589-b46b-024198e524a6/data` | `filter[Mftr_Name]=Overall&sort=-Tot_Spndng_2024&size=10` |

- **Fact (Medicare Part D Spending by Drug, 2024, total spending):** Eliquis $20.77B, Ozempic $12.97B,
  Jardiance $11.44B, Mounjaro $6.34B, Xarelto $6.23B, Trulicity $5.45B, Trelegy Ellipta $5.29B,
  Farxiga $5.29B, Humira (CF) Pen $4.33B, Revlimid $4.18B.
- **Fact (Medicaid Spending by Drug, 2024, gross before rebates):** Humira (CF) Pen $3.45B, Ozempic
  $3.41B, Biktarvy $3.22B, Jardiance $2.24B, Trulicity $2.17B, Invega Sustenna $1.76B, Dupixent Pen
  $1.64B, Stelara $1.61B, Trikafta $1.56B, Vraylar $1.47B.
- SDUD rows are per NDC (a brand appears on several rows); rank by product needs a client-side group
  by `product_name` (10-char truncated) or by NDC → ingredient. Amounts are pre-rebate.
- Part D Prescribers by Geography: per-state rows (`Prscrbr_Geo_Lvl=State`), brand + generic name,
  claims, 30-day fills, cost, beneficiaries. The API sorts numerically.

## C. What decides approval: denial reasons, approval and overturn rates

Facts (government):
- **Part D IRE, Q4 2025** (above): of plan denials reaching independent review, "PA rules not met" is
  overturned most often (18.32%), then step therapy (13.06%); formulary-exclusion style denials
  (not on formulary 3.21%, not a medically accepted indication 3.54%, weight-loss exclusion 0.61%)
  are almost never overturned. Reading (judgment): a denial for missing PA criteria is fixable with
  documentation; a denial for exclusion or off-label indication mostly is not.
- **Colorado carrier posts, CY 2025** (above): UHC CO commercial drug denials were mostly "not a
  covered benefit" (15,345 of 21,929); appeals reversed 1,754 vs upheld 1,306. Cigna CO drug denials
  were mostly "medical necessity" (5,839 of 6,516); appeals approved 373 vs denied 224.
- **Medicaid DUR FFY 2023** (above): top claim-denial reasons in MCOs are refill too soon, PA
  required, plan limits exceeded; in FFS, therapeutic and ingredient duplication and DDI edits.
- **WA OIC PY 2024**: drug PA approval 56.9% vs 90.4% medical; semaglutide 46.9%, tirzepatide 35.2%,
  Wegovy-class 206 of 2,748.
- **KFF on CMS MA data, 2024** (medical services, not Part D drugs): 4.1M of ~53M MA PA requests
  denied (7.7%); 11.5% of denials appealed; 80.7% of appeals overturned.
  https://www.kff.org/medicare/medicare-advantage-insurers-made-nearly-53-million-prior-authorization-determinations-in-2024/
- **OIG OEI-09-19-00350 (2019 data):** Medicaid MCO PA denial rate 12.5% (115 MCOs, 37 states) vs
  5.7% MA. KFF's summary says MCOs require PA for "services or medications"; I did not confirm
  whether pharmacy PA was in OIG's counts. https://oig.hhs.gov/oei/reports/OEI-09-19-00350.asp

Facts (peer-reviewed; data from IQVIA, an industry dataset):
- **Wang, Levy, Mattingly, Anderson, JAMA Health Forum 2026;7(4):e260760** (doi:10.1001/jamahealthforum.2026.0760),
  2024 IQVIA pharmacy claims, 205,896 branded fills with an initial PA rejection: 54% eventually
  approved; 35% resolved same day, the rest a median 6 days. Final approval: Medicare 60%,
  commercial 56%, Medicaid 48%. Refills 72% vs first fills 51%. Fills that also had another reject
  (step therapy, refill too soon, max benefit) 70% vs 52%. The 10 most common PA-rejected branded
  molecules: cariprazine, dulaglutide, evolocumab, rifaximin, rimegepant, semaglutide, semaglutide
  (weight), tirzepatide, tirzepatide (weight), ubrogepant; approval highest evolocumab 66%, lowest
  tirzepatide 49%. (raw/levy-jama-2026-pa-branded.pdf — author-posted open-access copy)
- **Levy, Alexander, Vabson, Ippolito, JAMA, published online July 9, 2026**, "Formulary-Related
  Insurance Denials of Single-Source Branded Drugs in the United States"
  (https://jamanetwork.com/journals/jama/fullarticle/2851461; summary
  https://www.eurekalert.org/news-releases/1135682): first-fill rejection for single-source brands
  rose from 24.3% (2018) to 40.7% (2024); weight-loss incretins 85% rejected first time, oral
  anticoagulants 6.7%; 48.4% of rejected fills had no fill of that drug or a same-class drug within
  90 days; Marketplace and Medicaid managed care plans rejected nearly half.

Industry / survey (not official):
- **AMA physician survey, Dec 2025 (1,000 physicians):** 32% say PA requests are often or always
  denied; ~40 PAs per physician per week; 13 hours of staff time weekly; 26% report a serious adverse
  event. https://www.ama-assn.org/press-center/ama-press-releases/ama-survey-prior-authorization-reform-pledge-falls-short-physicians
- **CoverMyMeds 2025 Medication Access Report:** 65% of patients had a fill delay (press summary);
  full report is behind a form. https://www.covermymeds.health/medication-access-report
- **AMCP 2025 poster (Symphony claims, GLP-1 for weight):** 62.4% rejection; 42.1% of rejections
  formulary exclusion, 31.1% PA; 34–45% pull-through after PA rejection. Conference abstract.
  https://www.hmpgloballearningnetwork.com/site/frmc/conference-coverage/glp-1-access-barriers-persist-despite-gradual-improvements-payer


## D. Demand signals for 2026 (industry and press — not official)
- **TV ad spend 2025 (iSpot.tv estimates, via Fierce Pharma / GxP News, Jan. 2026):** Skyrizi
  $439.6M, Tremfya $431M, Rinvoq $376.4M, Wegovy $298.1M, Dupixent $241.3M (ranks 6–10 not
  retrieved; Fierce 403s fetches). All national Rx TV ads ~$5.96B in 2025, +16% (eMarketer/iSpot).
  https://gxpnews.net/en/2026/01/drug-named-top-u-s-tv-ad-spender-for-2025/ ;
  https://www.fiercepharma.com/marketing/abbvies-skyrizi-takes-full-year-tv-ad-spending-crown-yet-again-jjs-tremfya-hot-pursuit
- **Global sales FY2025 (company reports, via trade press):** Keytruda ~$31.7B, Mounjaro ~$22.97B,
  Ozempic ~$19–20B, Zepbound ~$13.5B (tirzepatide franchise ~$36.5B passes Keytruda). US-only: ASHP's
  drug-spending projection says tirzepatide was the top US drug by wholesale purchases (~$63B, 2025).
  https://www.biospace.com/business/keytruda-hangs-on-to-best-seller-crown-as-glp-1s-gain-ground ;
  https://www.drugdiscoverytrends.com/pharma-50-the-50-best-selling-drugs-of-fy2025/
- **Official spend (CMS, 2024):** Part D top spend Eliquis, Ozempic, Jardiance, Mounjaro, Xarelto;
  Medicaid top gross spend Humira, Ozempic, Biktarvy, Jardiance, Trulicity (section B).
- **Shortages:** ASHP counted 225 active shortages in Q3 2026 (227 in Q2, record 323 in Q1 2024);
  ADHD stimulants still listed since Oct 2022; GLP-1 shortages resolved (press summaries; ASHP stats
  page is dynamic). https://www.ashp.org/drug-shortages/shortage-resources/drug-shortages-statistics ;
  https://www.ajmc.com/view/active-us-drug-shortages-rise-for-third-straight-quarter
  Judgment: stimulant shortages force switches between ADHD agents, each of which can trigger a new PA.

## Synthesis: heaviest drug PA burden (judgment, built from the facts above)
1. **Semaglutide (Ozempic/Rybelsus)** — WA #1 requests (18,505, 47% approved); Medicaid MCO #1 PA drug;
   FFS #3; IQVIA top-10 PA-rejected brand.
2. **Tirzepatide (Mounjaro)** — WA #2 (8,119, 35% approved); Medicaid FFS #1; lowest final approval
   (49%) in JAMA Health Forum 2026.
3. **GLP-1 for weight (Wegovy, Zepbound)** — WA anti-obesity class (Wegovy) 2,748 requests, 206 approved; 85% first-fill
   rejection (Levy, JAMA 2026); Part D statutory exclusion (491 IRE cases, 0.6% overturned).
4. **ADHD stimulants (lisdexamfetamine, methylphenidate, amphetamine salts)** — WA #3 (46% approved);
   three of Medicaid MCO top-5 PA drugs; ADHD in top MCO classes; ongoing shortage.
5. **Opioids (hydrocodone-APAP, oxycodone)** — WA #7 and class #11; Medicaid MCO #2 and #6; FFS #5.
6. **Immunology biologics (adalimumab, dupilumab, risankizumab, ustekinumab)** — WA #4 and #6 with
   high approval (79–86%); top Medicaid spend; top TV ad spend. High volume, low denial.
7. **CGRP migraine drugs (rimegepant, ubrogepant)** — WA #10; two of IQVIA's top-10 PA-rejected brands;
   antimigraine is a top Medicaid MCO PA class.
8. **Ophthalmic cyclosporine (Restasis, Cequa, Vevye)** — WA #5 (1,973 requests, 72% approved).
9. **SGLT2 / other diabetes (empagliflozin, liraglutide, dulaglutide)** — WA #8–9; dulaglutide in both
   Medicaid MCO and IQVIA lists.
10. **Topical dermatology (clobetasol, tretinoin, ciclopirox, topical tacrolimus)** — Medicaid FFS has
   ciclopirox and clobetasol in its top-7, MCO has tretinoin and "acne therapy"; WA clobetasol 818
   requests / 247 approved, tretinoin 662 / 315. Also notable: alprazolam (Medicaid FFS #2),
   budesonide-formoterol (WA 1,191 / 655), apixaban (WA 1,104 / 637), evolocumab, cariprazine,
   pregabalin (WA 488 / 158).

## Dead ends (do not repeat)
- **Texas TDI:** no published drug-level PA data; HB 3812 gold-card reporting starts 2027; the
  §1369.503 Rx utilization report found no public PA numbers.
- **Vermont:** no "Act 111" PA data report found; DVHA pharmacy report covers PDL/PA policy, no counts.
- **Michigan (PA 60), Oregon DFR, Illinois, Arkansas, Georgia, New Jersey, California:** one search
  each turned up no public drug-level PA report. Not exhaustive — a direct look at each insurance
  department site could still find something; Colorado/Minnesota-style carrier posts are the likelier form.
- **Massachusetts DOI:** category level only (generic/brand/specialty); company data confidential.
- **CMS Part D coverage determination counts by plan:** collected in HPMS under Part D Reporting
  Requirements; no public file found.
- **Part D IRE fact sheets:** no drug names, only denial reasons.
- **KFF MA PA analysis (CMS 2024 data):** excludes Part D drugs; no service breakdown.
- **CMS Transparency in Coverage / KFF Marketplace claims denials 2024:** post-service claims only, no
  PA request data, no drug breakdown; "lack of PA or referral" is ~9% of denials.
  https://www.kff.org/private-insurance/claims-denials-and-appeals-in-aca-marketplace-plans-in-2024/
- **Medicaid DUR FFY 2024 national report:** not posted yet (FFY 2023 is newest). Check the index page
  again in 2027.
- **CoverMyMeds report:** behind a lead form; press summaries only.
- **Fierce Pharma and publichealth.jhu.edu:** 403 for WebFetch and Node fetch; use GxP News /
  EurekAlert copies or the browser tool.
- **OIG 12.5% Medicaid MCO denial rate:** 2019 data; whether pharmacy PA is counted not confirmed.

## Fetch notes
- medicaid.gov and mass.gov: curl gets an Akamai/interstitial page; Node `fetch` with a browser UA works.
- data.cms.gov data-api and data.medicaid.gov datastore API: plain curl works, sorts numerically.
- data.wa.gov Socrata: plain curl works.
