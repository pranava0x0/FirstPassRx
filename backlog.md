# Backlog

Open work only, ranked. Re-triaged 2026-12-22: finished and superseded entries moved, word for word,
to [docs/backlog-archive.md](docs/backlog-archive.md). Each entry keeps its original date and text.
The data queue itself runs from [docs/daily-burndown.md](docs/daily-burndown.md).

Now: do these next, in this order. High, Medium and Low: by impact on a prescriber.


## Now

- **Illinois HFS: find the official prior-authorization sentence.** (2026-12-23, medium) The PDL
  prints no blanket sentence, so its 86 request-route rows rest on an inference from page 1. Quote
  the provider handbook or rule. Some Illinois reasons also still show a raw `NON_PREFERRED` code.

- **Run the suite on pull requests in CI.** (2026-12-23, high) A GitHub Actions job running `npm test`,
  actions pinned to a commit SHA, minimal permissions, so it runs once per head.
- **`test:changed` under 30 s for a one-state data edit.** (2026-12-23, high) Skip `tsc` when no
  TypeScript changed and run only that state's dataset tests. Measure before and after on a loaded
  machine.
- **Commit the session usage scripts.** (2026-12-23, high) Merge `usage/analyze.py` and `cuts.py`
  from the `prior-auth-states-medications-b5e14e` worktree (`data-gathering/overnight-2026-12-22/`)
  into `scripts/session-usage.py`, transcript directory as an argument, no home paths. Add a dated
  row to `docs/agent-runs.md`: 16.7 h session, 31% waiting on agents, 22% own test runs (94
  `npm test` + 73 `check:push`), 12% waiting on reviews, 1.2 h sleeping; agents ran 64
  `test:changed` (median 1.9 min) and 99 sleeps; about 88K tokens of fixed context per agent.
  Rules: record agents run only the state validator; no sleep-polling; agents return fix lists.
- **Fresh session per batch.** (2026-12-23, high) One line in `docs/daily-burndown.md`: start each
  batch in a new session from `backlog.md` (context averaged over 260K tokens a call).

- **Virginia audit residue still undecided by the matcher.** (2026-12-23, medium) 731 checks are
  ambiguous and 288 not found. Batch 9's three reviewers read the Virginia Medicaid ones.
  Open from that read: UnitedHealthcare prints fluticasone HFA both with and without PA (state PDL
  followed); Sentara and Anthem need PA for Vraylar though the state PDL prefers it.
- **Outcome-row leftovers.** (2026-12-23, low) Virginia's "unlisted means not preferred" rule is
  quoted from the 4/1 QuickList, not the 10/1 PDL; West Virginia "appeal only" rows read as PA;
  CountyCare's 8 weight-loss rows read "coverage is not confirmed"; Pennsylvania PDL v16 and the
  step rules in its criteria documents were not compared.

- **New states: finish the scaffolded five, then the scouted four.** (2026-12-22) Twelve states
  landed on 2026-12-22 (IN, MN, SC, LA, AR, ID, MT, AK, WI, WV, NE, ME), and Colorado the same
  and Arizona the same
  day in batch 4. Scaffolded and ready to
  gather: NM, CT (Medicaid only: `--no-national`) and VT (needs its own row reader; the
  generic one reads about 4,500 junk rows of 9,335). Sources found, not scaffolded: UT, NH, ND, DE
  (`data-gathering/overnight-2026-12-22/scout/*.json`). Blocked: OK (no single PDL, per-category
  tier pages), SD (JavaScript portal) and KS (Cloudflare 403): both need the in-app browser. Not
  scouted: NV, OR, RI, WY, MS, IA, MO, HI, NJ. Loop: `.claude/skills/formulary-data/SKILL.md`.
  Utah: the state list binds the four ACOs only for the Hybrid Unified PDL classes (FAQ p.1:
  diabetes drugs, inhaled asthma/COPD, HCV, HIV, atopic dermatitis, immunomodulators; the
  bulletin omits immunomodulators and HIV protease inhibitors, so confirm those two); say so in the
  payer `aka` and mark other classes fee-for-service only. Delaware binds all three MCOs.
  **Impact: high. Effort: about 30 agent-minutes a state.**
- **Arizona open questions.** (2026-12-22) The Drug List has no legend for a blank status cell
  (read as covered without PA); antipsychotic PA for adults seen by non-psychiatrists is not stated;
  pimecrolimus prints twice with and without PA; tolterodine and fesoterodine are brand-only in one
  of two printed copies (p. 34); whether an AB-rated teriparatide makes Forteo brand-over-generic.
  **Impact: low to medium. Effort: low.**
- **Colorado and Arizona review leftovers (PR 56).** (2026-12-22) Colorado's 15 "not a PDL class;
  covered" tiers read as unconfirmed in the app while `co-mra` says "coverage not confirmed": use
  one wording. Opioid restrictions omit the dental limits and the opioid plus benzodiazepine PA
  (p. 6); `co-ssris` citalopram omits the PA above 40 mg/day (p. 33); the TNF note still mentions
  0.4 mL; the muscle-relaxant note says Tonmya is not on the column list (it is, p. 50); Arizona's
  progestogen and topical-nonsteroid notes contradict their records; brand names sit on the generic
  Flomax, Proscar and Cytomel picks; `az-testosterone` says "all ages" where the list says "PA
  REQUIRED". By state folds "PA for some patients" into "PA or step".
  **Impact: low. Effort: low each.**
- **Audit gaps in the five newest topics.** (2026-12-22) Ten payers were skipped for lack of a
  reader: Aetna VA and MD, Kaiser WA, Sentara commercial, BCBSM, BCBST, Highmark, Aetna Better
  Health IL, BCBS Community IL, Meridian. **Impact: medium. Effort: medium.**
- **Five-topic omissions and wording.** (2026-12-22) Missing rows: Zunveyl (KY p. 11, MD p. 24),
  Zolymbus (NY p. 52, SC p. 49, ME p. 44, NE p. 80), zileuton ER (AK), Accolate Tier 4 (UHC p. 47),
  montelukast chewable and granules (SC p. 52), donepezil 23 mg (MassHealth). UnitedHealthcare
  Travatan Z and Vyzulta read as step where code E may mean excluded. Spironolactone-HCTZ is an
  alternative in some MRA records and "outside the class" in others. The allopurinol sig omits
  dividing doses over 300 mg; spironolactone omits the eGFR 30-50 schedule.
  **Impact: low. Effort: low each.**
- **An age-only coverage limit reads as no barrier.** (2026-12-22) "Approved only for ages ...",
  "covered only for ..." with no PA word (Medi-Cal antipsychotic injections and several CA rows,
  MaineCare fosfomycin). Decide the wording or teach `alternativeBarrier` an age limit, then dump
  every note before and after. **Impact: medium. Effort: low.**
- **TennCare page numbers.** (2026-12-22) The bimatoprost 0.03% row is on PDF p. 65; the other
  `tn-medicaid` glaucoma items cite p. 66. Check which page number they use. **Impact: low.**
- **Flags left from the new row readers (PR 57).** (2026-12-22) Unreviewed: 11 BCBS Illinois
  commercial flags (the Biktarvy pick says Tier 2, the list shows 3) and 3 Sentara community (the
  adapalene and tadalafil picks show PA). Aetna Better Health of Virginia's JSON fails extraction
  (conflicting NDC). Highmark still skips 162 checks, mostly an empty search form. 21 known
  reader/matcher faults. Aetna Better Health of Illinois's legend does not say a not-preferred drug
  needs PA: its PA items rest on the list's column and say no PA code is printed; cite an HFS or plan
  rule if one exists. **Impact: medium. Effort: medium.**
- **Cash leftovers from the PR 57 review.** (2026-12-23) What remains is browser work on GoodRx.
  Open the `kerendia` and `exelon` slugs (link-only rules; `lumigan`, `vyzulta`, `travatan-z` and
  `bimatoprost` turned up in a GoodRx search). Check, with dose params, allopurinol 100/200/300 mg,
  febuxostat 40/80, zafirlukast 10/20, spironolactone 25/50/100, eplerenone 25/50, donepezil
  5/10/23, galantamine tablet 4/8/12, rivastigmine capsule 1.5 to 6; and the bare slug for
  montelukast (chewable, granules), zileuton (ER), latanoprost, bimatoprost (0.01% vs 0.03%),
  travoprost, tafluprost, spironolactone-hctz, the spironolactone suspension, donepezil ODT,
  galantamine ER and solution, rivastigmine patch. **Impact: medium. Effort: low.**
- **Audit skips and matcher faults after PR 57.** (2026-12-22) Still skipped: New York 729,
  Virginia 432, Maryland 170 (2026-12-23, after re-extracting); re-run Washington and Michigan. BCBS Illinois "(generic)" picks (Estrace, Prometrium, Activella, Evista) match
  the brand row, a matcher fault. **Impact: medium. Effort: medium.**
- **Age limits printed without a range.** (2026-12-23) `barrierWordings.reviewed.txt` allows "Age limit
  (AL) printed; the age range is not stated. No PA." as no barrier. Find each such plan's age-limit
  range and mark the pick conditional where the range leaves out adults or children. **Impact: medium.
  Effort: medium.**
- **New Mexico PDL 1.1.27 edition.** (2026-12-23) Posted, in force 2027-01-01: re-gather New Mexico
  Medicaid against it. **Impact: high from January. Effort: low.**
- **Connecticut and New Mexico open questions.** (2026-12-23) Connecticut's PDL lists about 100
  classes, so many cells are "not listed"; its tadalafil BPH row is a diagnosis-code header only and
  the linked PA bulletin was not opened. Neither state has a row reader, so audit-cells skips both.
  Agent-written sigs that matched no old label row were fixed; re-check the rest of the new picks.
  **Impact: medium. Effort: medium.**
- **Audit matcher on New Mexico authorized-generic names.** (2026-12-23) 11 Medicaid flags are false:
  an "(AG)" or "ODT" record matches the preferred brand row, and "needs PA until 12/31/2026" notes read
  as a current PA claim. **Impact: low. Effort: low.**
- **Colorado open questions.** (2026-12-22) Confirm AB ratings behind the brand-over-generic flags
  on Ventolin HFA, Advair Diskus, Spiriva HandiHaler, Xeljanz and Myrbetriq; the starred
  Sunharbo "No PA" row kept as PA; haloperidol decanoate as the long-acting antipsychotic pick;
  oral weight-loss coverage outside the PDL; and get PDL Appendix P (injectable bone drugs,
  PCSK9), which the source file does not include. Three picks start above the sig's dose
  (`check-dose-strength --state=CO`: levothyroxine 50 mcg vs 12.5, prednisone 10 mg vs 5).
  **Impact: medium. Effort: low.**
- **Records whose step text the app reads as no approval.** (2026-12-22) About 450 records set
  `stepTherapy` while the pick reads as needing no approval; most describe other products. Read
  them and set `preferredPaRequired` or `preferredPaConditional` where the step binds the pick.
  **Impact: medium. Effort: medium.**
- **Gap-topic review leftovers.** (2026-12-22) Kentucky Medicaid's PDL lists latanoprost as
  preferred while its criteria book says preferred with PA; Cigna's list is effective 2027-01-01;
  confirm BCBSMA's Commercial Guide is a different plan; Anthem California's list omits donepezil,
  so its dementia pick is galantamine ER; Highmark has no document that prints these classes (all
  five partial); Montana's PA rule is quoted from the administrative code, not the PDL; Illinois
  Medicaid's PA rule is inferred from page 1 exemptions; generic bimatoprost 0.03% is printed on
  some lists and was left out of the glaucoma picks.
  **Impact: low to medium. Effort: low each.**
- **Validate the new medication lookup and PA worksheet with prescribing staff.** The app now supports plan-first lookup, exact-label medication search, two-plan comparison, in-memory worksheets and incomplete exports. Measure time to find a correctly sourced product and prepare a reviewed draft, including when a plan has no exact listing. [Tasks and acceptance gates](docs/pa-design/README.md).
  **Open, needs the owner (2026-12-22):** five real prescribing staff are required. The
  20-minute session script and record sheet are ready in
  [prescriber-test-script.md](docs/pa-design/prescriber-test-script.md).
- **(medium, 2026-12-22) "By medication" naming: what is left is in the catalog code.** The data errors
  are fixed (typos, the stale "Ozempic tabs" label, bupropion IR spellings, generic Saxenda, 436
  multi-product labels split, three mislabelled brands; `scripts/data/drug-label-*.json`, applied by
  `scripts/rename-drug-labels.mjs`), and a "Not covered" pick no longer reads as preferred on the
  card. Left for `src/lib/medicationEntries.mjs`: tablet and capsule share `~po`
  ("Levothyroxine sodium (capsule)" holds tablet picks); digits are dropped from keys (Humalog Mix
  50/50 = 75/25); some entry names carry a strength; metformin IR/ER tie so there is no top-drug
  link; generic Victoza and Saxenda keys differ only by the weight-management wording. Labels left
  unsplit because the source does not say which strength or release belongs to which product:
  fyavolv/jinteli strengths, Asmanex HFA/Twisthaler, ProAir RespiClick/Digihaler, Aristada/Initio,
  Humulin R U-100/U-500, DETROL/DETROL LA and CARDIZEM CD/LA lists, lisinopril-HCTZ combo lists.
  Key-split round (2026-12-22, tab PR): one-salt drugs, "combo" brands and "also listed" strength notes are fixed in
  `medicationEntries.mjs`. Left open: (a) generic "dapagliflozin" and "dapagliflozin propanediol" stay two entries,
  because the lists also carry free-base dapagliflozin-metformin; sitagliptin likewise. (b) Three older wrong joins:
  "Ditropan (oxybutynin brand)" (ME Medicaid, IR) under Ditropan XL, "ADDERALL (amphetamine salt combination) brand"
  under Adderall XR, and "medroxyprogesterone acetate (generic for Depo-Provera)" (an injection) under Provera tablets,
  since `dropReferenceBrand` drops only the first word of the brand. (c) "Synjardy / Synjardy XR" labels name two
  releases and sit with Synjardy XR.

- **Label-sig rows for picks the new states use.** (2026-12-22) Unmatched on landing, so they keep
  the gatherer's sig: fluticasone propionate HFA, pantoprazole DR tablet, testosterone 1.62% pump
  and Testim gel, ibandronate IV, lisdexamfetamine capsule, tirzepatide (weight), lebrikizumab,
  atenolol tablet, and West Virginia's "Estradiol (transdermal patch)"-style spellings (rename or
  add `\W+` rows). `node scripts/apply-label-sigs.mjs --dry-run`. **Impact: medium. Effort: low.**
- **Aetna VA JSON has contradictory NDC coverage** (high; 2026-11-29). Pinned v37 lists
  dapagliflozin NDCs 33342058607 / 33342058507 as both Preferred/QL and State PDL Non-Preferred/
  no QL. Reader now fails closed; needs a corrected publisher edition and reviewed pin update.
  Do not re-gather the same archive or choose a variant. See data-sources.md for the exact seam.
  **Still blocked (2026-12-22):** version 38 (effective 2026-12-01, sha256 `51f6135f30ec…`)
  lists the same two NDCs both ways. Only Aetna or the file's publisher can fix it.

## High

- **Expire New Mexico's dated notes on 2027-01-01.** (2026-12-23) 21 clauses say "until/through
  12/31/2026" and the app reads them as PA today. Run `node scripts/expire-dated-notes.mjs --write`
  on or after that date (a daily step in [the burndown](docs/daily-burndown.md)); if no daily run is
  happening, run it by hand. **Impact: high. Effort: low.**

- **Kaiser rivaroxaban picks stay partial** (low; 2026-12-22). Both lists print one
  "rivaroxaban 1, 2" line with no strength or brand. From [the generic-switch audit](docs/generic-switch-audit.md).

- **Meridian Illinois follow-ups** (medium; 2026-12-22). The records now cite the July 1, 2026 list,
  whose legend says non-preferred drugs require PA. Open: (a) `scripts/source_rows.py` has no reader
  for this list (0 rows), so `audit-cells` skips it. The layout is regular (name lines, then a line
  that is exactly P, NP or NF, then requirement lines; a wrapped age limit ending "yrs old)" must
  not start the next name); a review's throwaway parser read 7,504 rows, enough to cover all 80
  Meridian records; (b) the new list prints Yeztugo
  (preferred), Pivya, Orlynvah and Blujepa (non-preferred), none of them in the guides.

- **PA guidance sources to replace** (medium; 2026-12-22). The `ad-biologic`, `ezetimibe` and
  `statin` entries cite a document that does not support them; the Washington bone-density link is
  dead (404). Not verified: the CGRP neurologist claim, the GLP-1 A1c 7.0-7.5 claim, the weight-loss
  comorbidity and 5/10/15% claims, and the nizatidine supply remark.

- **Medicaid potassium in NY, IL and PA stays unconfirmed** (low). Their PDLs do not list the class.

- **Expand the measured common-drug gaps** (high; requested 2026-11-28). In the existing 18
  jurisdictions' top 50: potassium chloride and clopidogrel missing in 18, allopurinol in 17,
  montelukast and latanoprost in 16, spironolactone in 13, donepezil in 7. Add potassium
  supplementation to the existing antiplatelet/gout/oral-controller/glaucoma/MRA/dementia batch;
  begin with existing payer sources and verify exact forms. Smaller gaps: glipizide CA/IL,
  hydralazine DC/GA. All national top-ten ingredients now have mentions in every covered state.
  **Progress 2026-11-28:** Massachusetts potassium/clopidogrel added across all five payers
  (10 cells, seven verified, three partial). Alabama also added across three payers (six cells, four verified, two partial); its Medicaid
  potassium coverage is explicitly unconfirmed. DC also added across all four payers (eight cells, three verified, five partial); DC Medicaid potassium remains unconfirmed. Kentucky adds eight cells across four payers (three verified, five partial), with its Medicaid potassium gap explicit. Florida adds eight cells (six verified, two partial); all eight source checks match. Texas adds six cells (four verified, two partial); its Medicaid potassium gap stays explicit. Ohio adds eight cells (three verified, five partial), retaining its explicit Medicaid potassium gap. Georgia adds ten cells across all five payers (four verified, six partial), with exact forms/strengths left partial where omitted. Both ingredient gaps now remain in 10 jurisdictions.
  Eight exact product names remain unpriced; no cash amounts invented.
  [Scope and source review](docs/expansion-potassium-clopidogrel.md).
  [Generated state-by-state gaps](docs/priority-lists.md#existing-state-top-50-ingredient-gaps).
- **All 50 states, then territories, in waves** (high). **Progress 2026-12-22:** 30 jurisdictions
  have guides; the 21 left and their state (scaffolded, scouted, blocked, not scouted) are in the
  first item of this section. Original plan: Wave A (single Medicaid PDL): MN, LA, IN, MS,
  SC, ND, AR, WY, AK, VT, KS, MO, ID, MT; IA after its 2026-12-01 move to one Optum PDL. Then hybrid
  (AZ, CO, NE, NJ, NM, UT, NH, DE, CT, ME, WI), per-MCO (HI, OK, OR, NV, RI, SD; WV not researched),
  then PR via Part D PUF, and GU/VI/AS/MP as Part D-only with an explicit "no published Medicaid
  formulary" state. [Plan §2](docs/expansion-plan-2026-11.md),
  [roster](docs/research/states-roster-2026-11-22.json). Added 2026-11-22.
## Medium

- **Virginia Medicaid leftovers from the PR 61 record review.** (2026-12-23) Hydroxyzine shows no
  PA on the Aetna, Sentara and UnitedHealthcare benzodiazepine records, but the audit reads a PA row
  for it (p. 16); fix with the alternative-only picks. Fee-for-service rows for classes the PDL does
  not cover are `partial` with no status of their own. Re-read the fee-for-service DOAC note that is
  `verified` with "confirm" wording. The fee-for-service lisinopril pick carries the Zestril brand
  name, which the PDL does not prefer. **Impact: medium. Effort: low.**

- **Constipation / IBS-C guide** (2026-12-22). Linzess ranks in the top generic-shortlist brands and no guide covers it.

- **(low, 2026-12-22) Tab build-out leftovers** (`docs/pharmacy-questions.md`; review reports were in
  `data-gathering/overnight-2026-12-22/review-tabs/`). Done 2026-12-23: compact By state plan rows, "By medication"
  and "Across states" load on demand (main chunk 902 to 707 kB), plan's-pick alternatives kept to the looked-up
  form, `planDocuments` reads every document per plan, gold-card `appliesTo`, a test for (11); (6) was already
  fixed (`OWN_GENERIC`). Open: (9) California's standard PA form link returned 403 to a script: open it in a
  browser and confirm. By state at 375px was not measured in a browser after the compact rows; if it is still
  long, compact "Plans in our data" too. **Impact: low. Effort: low.**

- **Alternatives whose note states PA, step or a trial.** (2026-12-22) About 1,150 `alternatives`
  carry such a note; the site reads them with `alternativeBarrier()` (tab PR), but a drug that needs
  PA belongs in `paRequired`. Move the unconditional ones with `apply-cell-fixes` (`moveToPaRequired`).
  **Impact: medium. Effort: medium.**

- **Nebraska CL picks left partial.** (2026-12-22) Seven preferred picks (zolpidem, Testim, both
  HIV picks, vancomycin capsule, tamsulosin, finasteride) carry CL, whose PDL key reads "Prior
  Authorization / Class Criteria apply". Settling them needs Nebraska Medicaid or its claims
  administrator to say whether a diagnosis, sex or dose limit needs a submitted request.
  **Impact: low. Effort: low.**

- **Row-reader gaps behind the remaining false audit flags.** (2026-12-22, WI, WV, ME and NE
  adapalene done 2026-12-23) ID flags CC/PC codes as PA where the criteria apply only to
  non-preferred drugs; MT misses age-conditional PA in the Limitations column. In
  `audit-cells.mjs` matching: form and route words are ignored, "propionate", "HandiHaler" vs
  "capsules" and "mixed amphetamine salts" miss, and "(..., biosimilar to X)" splits into a fake
  name. **Impact: low. Effort: medium.**

- **Illinois HFS reader — extraction DONE 2026-12-01; form/policy validation OPEN.** 5,771 rows, reviewed floor 4,617. Resolve publisher dosage-form codes and age/diagnosis exceptions before promoting claim verdicts; all rows currently require policy review. No clinical edits or new acceptances.
- **Check the three clopidogrel ICD-10 codes against the CMS order file** (high; 2026-11-29).
  `src/lib/icd10.ts` offers I25.10 and I73.9 for clopidogrel. I25.2 (old MI), Z86.73 (prior
  TIA/stroke) and Z95.5 (coronary stent) are the common real indications and are not offered,
  because their labels have not been checked against the FY2027 order file. Download
  `icd10cm-order-2027.txt` from cms.gov, confirm code and long description, then add them with
  the same test the other codes have.
- **UHC Kentucky brand Plavix** (medium; 2026-11-29). The cell lists generic clopidogrel at
  Tier 1 (UHC PDL p.17) and no PA item. The review saw brand Plavix marked "E" on that list but
  the row was not re-read. Read it, and add brand Plavix as excluded if the page says so, as was
  done for Kentucky and Texas Medicaid.
- **Audit queues after the reader fixes** (medium; 2026-11-29). `audit-cells --state=OH` leaves
  122 Ohio Medicaid findings (21 mismatches, mostly a brand-preferred "BvG" row matched to a
  generic the record correctly lists as PA) and `--state=TX` 141 Texas Medicaid findings. Teach
  the matcher that a BvG row covers the brand only, then review what is left.
  **BvG matcher DONE 2026-11-29:** source legend checked on p.3; parenthetical ingredients no
  longer establish generic coverage. AR/PA/ST markers do not contaminate brand name matching;
  U-100/U-200 isolation has a CLI regression. Ohio Medicaid now has 104 unresolved checks
  (18 mismatches, 31 NOT_FOUND, 55 ambiguous); no other payer changed and no acceptances added.
  Procentra/Protonix AR rows need age-rule review, and the Diskus combination remains ambiguous.
- **UI acceptance gate before further states** (high; 2026-11-29). Ohio/Georgia are the
  coverage checkpoint; pause new-state additions until the product-matching findings below
  are fixed and rechecked. All six existing tasks worked at mobile/tablet/desktop sizes;
  medication lookup, comparison, map detail and worksheet preview/reset were also exercised.
  [Reproduction and remaining acceptance matrix](uat.md#2026-11-29-acceptance-audit).
  - **Release-specific cash prices — DONE 2026-11-29:** NYRx diabetes metformin ER (generic Glucophage XR)
    displayed the immediate-release capture. ER/XR/SR now suppress the IR amount and pinned
    product link, including when release is in the separate strength field. IR and separately
    captured ER combination controls pass; live mobile/desktop check confirmed the correction.
  - **Exact product comparison — DONE 2026-11-30:** existing UHC strength separation passes
    live in both directions. Fixed the remaining cross-plan fallback: NYRx's only 500 mg
    listing no longer implies coverage for a 625/750 mg query. Disjoint named strengths
    return unknown; mass units and concentration ratios compare with their dimensions.
    Two-plan regressions and mobile/desktop checks pass. Unnamed-strength listings keep
    their source wording; complex ranges/regimens remain a separate matching limitation.
  - **Barrier wording — nonformulary action DONE 2026-11-29:** neutral coverage-barrier summary,
    no routine PA action on nonformulary/unlisted findings, and exact-benefit/exception next step.
    PA/step shortcuts skip nonformulary entries. Source reasons remain verbatim; absence no longer
    earns an "Excluded" badge. Mobile/desktop checked. Quantity-only items misfiled as `pa` still
    require source-by-source review; no automatic reclassification.
  - **Inverse BOGL banners — NY UHC DONE 2026-11-30:** patch, progesterone and vaginal
    tablet records described ordinary generic preference but enabled brand-required warnings.
    Checked all three generic/brand pairs against pinned PDL pp.37/39/40, cleared those flags,
    and retained the genuine MassHealth BOGL control. Other source-specific BOGL reviews remain.
  - **Cost-tier-only PA action — Provera DONE 2026-11-30:** NY UHC menopause's brand
    medroxyprogesterone row is Tier 4 with no PA/ST/QL symbol in the pinned January PDL,
    p.39. Moved that item to alternatives; source IDs and actual capture date retained.
    Focused regression and mobile/desktop card checks pass. Other candidates remain open.
  - **Review potentially gated alternatives:** 806 current alternative notes trigger the existing
    PA/step detectors. These are candidates, including conditional/brand-specific language,
    not 806 confirmed errors. Check source and role before conversion; do not bulk reclassify.
    Ensure a confirmed gate has the correct badge and request action.
  - **Preferred-item PA action — DONE 2026-11-30 (PR review):** IL Aetna raloxifene
    retains its actual PA worksheet despite the cited guideline's Non-Formulary title.
    Negative icon descriptions cannot swallow a later explicit PA clause. Genuine
    nonformulary entries still lack routine PA actions; mobile/desktop checked.
  - **All-state source-audit baseline — refreshed 2026-12-01:** every current guide in 18
    jurisdictions scanned with no extraction/acceptances. 1,086 mismatches, 8,460 ambiguous,
    1,667 missing and 10,720 skipped checks remain review inputs, not confirmed clinical errors.
    NY/FL/KY/OH lead mismatch counts. Durable state totals: docs/data-audit.md; reproduce
    exact findings with the state auditor before editing any record.
  - **Unnamed source form — DONE 2026-11-30:** entirely unnamed source forms cannot
    validate or contradict an explicitly formulated product. Bare levothyroxine vs solution
    remains ambiguous; explicit source-form controls verify. Latest MA audit: 1,887 OK,
    three mismatches, 552 ambiguous, no acceptances. Route-only and grouped labels remain.
  - **Low-confidence audit success — DONE 2026-11-30 (PR review):** an agreeing source row
    cannot validate another strength or a fuzzy product match. Strict regression covers
    different/exact nonformulary strengths. The checkpoint exposed 243 formerly
    false-confidence OK checks. Latest counts include the unnamed-form review above; no acceptances.
  - **Audit formulation matching — observed cases DONE 2026-11-30:** shared routes no
    longer erase known forms; unnamed-form generic rows survive solid preference; mEq
    strength misses remain uncertain. MA audit has four mismatches, 216 ambiguous and no
    accepted findings. Unknown source forms, grouped names and release mechanisms remain.
  - **Nonformulary audit semantics — DONE 2026-11-30:** designation, literal absence and
    PA/ST assertions now stay distinct. Highmark six-guide checks: 216 OK, 38 ambiguous, no
    mismatch/skip/acceptance. Tadalafil record was correct; exception routing caused a false PA
    expectation. No clinical edits.
  - **Missing-policy/routing readiness — DONE 2026-11-30:** unresolved criteria and intake/form
    routing remain pending, visible and present in incomplete copy/PDF exports. Synthetic
    Maryland CareFirst case stays 4/6; mobile/desktop and PDF text checked. ALL/ANY copy no
    longer promises approval. Labeled renewal clauses are separated from initial requirements below.
  - Extend deterministic UAT beyond the old six tasks: keyboard/empty search, comparison
    strength isolation, map unknowns, worksheet context isolation and incomplete exports.
    Existing raw process-note and hidden-direction tasks remain separately tracked below.
- **Test maintenance and change associations** (high; requested 2026-11-28; Impact medium,
  Effort medium, Cost none). Audit brittle inventory/order/count assertions; replace duplication
  with meaningful invariants and an accidental-loss gate. Associate file changes with relevant
  tests through a deterministic runner, while retaining the full suite before shipping.
  **DONE 2026-11-28:** removed the handwritten guide-order inventory; added Git-revision loss
  checks, generated-index parity, explicit missing-fixture failures and a conservative
  `test:changed` runner with tested associations. Review follow-up: inventory defaults to the merge base with origin/main; committed-removal CLI regression and archive/priority-output associations added. Fixed daily SEO drift. Full audit and retained
  regression rationale: [test-maintenance.md](docs/test-maintenance.md). **Cash-gap ledger DONE:**
  replaced the count ceiling with exact-name additions/resolutions, shared by tests and the
  offline price validator. Future work: migrate behavior-only live-data fixtures selectively.
- **Build the QHP JSON and Part D PUF fetchers before adding states** (high; Impact high, Effort
  medium, Cost none). CMS publishes every Marketplace formulary as JSON (tier, PA, step, QL per RxCUI;
  108 issuer indexes for PY2026) and every Part D formulary as monthly flat files. Scripts turn
  commercial and Medicare cells into deterministic reads, and the first run doubles as an audit of the
  agent-gathered UHC/Humana/Anthem cells. [Plan §1](docs/expansion-plan-2026-11.md). Added 2026-11-22.
- **Next topic batch from per-state Part D volume** (high). `node scripts/state-top-drugs.mjs` puts
  clopidogrel (top-50 gap in 18/18 covered states), allopurinol (17), montelukast (16), latanoprost
  (16), spironolactone (13) and donepezil (7) outside every guide: antiplatelets, gout, oral asthma
  controllers, glaucoma, heart failure/MRA, dementia. Add a Medicaid ranking from SDUD for pediatric
  and younger-adult drugs (contraception, MOUD). [Plan §3](docs/expansion-plan-2026-11.md). Added 2026-11-22.
- **Pilot ophthalmic cyclosporine in Washington; deepen existing PA-heavy drugs.** WA carriers reported
  1,973 ophthalmic cyclosporine requests (plan year 2024); no ophthalmic guide exists. Then add
  product- and indication-specific criteria to the existing WA semaglutide/tirzepatide and
  lisdexamfetamine entries. Extend the existing dupilumab asthma item only with a respiratory policy.
  One payer product per pilot. [Ranked evidence and completion criteria](docs/pa-design/medications.md).
  Proposed 2026-11-11; not yet in the scheduled burndown.
- **Drug-aware ICD-10 for every class** (medium). `icd10For(classId, drug)` with DRUG_ICD10 now
  covers JAK, IL-17/23, TNF and antipsychotics (test-enforced for the biologic classes); extend
  the test to any class whose agents have different labeled indications. Added 2026-10-22.
- **Per-indication sigs in the UI** (medium). Label sigs now spell out several indications in one
  string (upadacitinib, ustekinumab, tofacitinib); a diagnosis chosen in the PA builder could
  select the matching branch. Added 2026-10-22.
- **Daily 5 PM burndown runs the data queue in [docs/daily-burndown.md](docs/daily-burndown.md).**
  (2026-10-21) State-first, payer-major, local `sources/` cache first. Next: TX 1 → 8 topics, then
  ADHD stimulants and statins/PCSK9 state by state. Keep that file's queue as the single ordered
  list for data work; this backlog holds product/design items.
- **PA request builder, phase 2: plan-specific criteria per drug.** (2026-10-21) **Schema + UI
  shipped** (`PaItem.criteria`/`criteriaMode`/`criteriaSourceIds`, `PayerMeta.paSubmission`, ICD-10
  suggestions in `src/lib/icd10.ts`); data so far = MA inhalers only (4 payers' send-to channels,
  MGB's fluticasone HFA criteria). Filling the rest is data work, queued in
  `docs/daily-burndown.md`. Original note: Phase 1 shipped
  (`src/components/PaRequest.tsx`): generic 4-item reviewer checklist, preferred-drug step log,
  reviewer-ordered letter, response clock by plan type. Phase 2: store each `paRequired` item's
  own criteria (age, diagnosis, labs, "tried X for N days") from the payer's PA policy so the
  checklist names *this plan's* questions and the letter answers them in order, a criteria
  crosswalk table. Research: reviewers score against criteria, and "lack of information" is a top
  denial reason (BCBS TN PA report; AmeriHealth Caritas LA documentation guidance). **Impact:
  high. Effort: medium per topic** (criteria live in the same PDL/PA docs we already cache).
- **PA request: ICD-10 label-mismatch warning.** (2026-10-21) The per-class suggestion list
  shipped; still open: warn when a typed code doesn't match the drug's labeled indication. A short
  curated code list per class (e.g. asthma J45.x, COPD J44.x, T2D E11.x) instead of free text;
  warn when the code doesn't match the drug's labeled indication. **Impact: high. Effort: low.**
- **UAT harness → CI.** (2026-10-21) `scripts/uat-interactions.js` runs in-page by hand. Wire a
  headless run (Playwright, after the advisory sweep the dependency rule requires) that fails on
  a budget in `uat/interaction_budgets.json`. **Impact: medium. Effort: low-medium.**
- **PA-drafting MVP — MassHealth inhalers (Phase 1 of `docs/pa-drafting/README.md`).** The
  2026-08-24 research run proved the whole chain for one vertical (MA × fluticasone propionate
  HFA): every MA payer's intake is a public fillable AcroForm, the blank forms + sha256 manifest
  + a position-verified field map are committed under `docs/pa-drafting/`, and two filled sample
  drafts demonstrate the output. Phase 1 = a "Draft the PA form" button on `paRequired` cells for
  the `ma-inhalers` guide: pdf-lib (already advisory-swept 2026-07-01) fills the MassHealth
  Inhaled Respiratory Agents form client-side, practice profile in localStorage, patient fields
  never persisted. UX spec, data model (`pa-forms-registry.json` shape), and honesty rules are in
  the README §8; `npm run validate-pa-forms[:live]` guards the captured forms against drift.
  **Impact: high** (turns the app's "PA blocks you" verdict into the artifact that unblocks).
  **Effort: medium** (one payer, one form, the drawer UX mirrors the appeal-letter flow).
- **Verify 211 CMR 52.00 (eff. 2026-06-05) against the MA commercial cells before trusting or
  extending them.** The amended DOI regs eliminate PA on medications for "certain chronic
  conditions" (asthma named in the Healey announcement) at fully-insured commercial carriers —
  which could quietly void the step-therapy edits our verified `ma-inhalers` cells record for
  Tufts/Harvard Pilgrim/MGB (their own 2026 formulary PDFs, re-read in July, still list the
  edits; lag vs. renewal-date vs. out-of-scope is unresolved — see
  `docs/pa-drafting/notes/payer-regulatory-landscape.md` §4.2, flagged UNVERIFIED). One
  per-carrier check (formulary reissue or carrier bulletin) settles whether (a) existing MA
  commercial cells need re-verification and (b) the PA-drafting Phase 2 (MA standard form for
  commercial) still has demand. MassHealth is untouched by the regs either way.
- **Dosing-caveat field for clinically sharp renal/hepatic/age cutoffs.** The app currently shows
  exactly one static adult `sig`/`sigShort`/`plainSig` per (payer, class) cell with no way to flag
  that a drug is contraindicated or needs dose reduction below a specific threshold — metformin
  (eGFR cutoff), bisphosphonates (CrCl <30–35 contraindicated — directly relevant now that
  risedronate/ibandronate/alendronate all ship across 7 osteoporosis-topic states), SGLT2
  inhibitors, ACE inhibitors, and insulin titration all have real, guideline-stated cutoffs this
  app doesn't surface anywhere. Not a dosing calculator (out of scope — `RxSig.tsx` already frames
  the sig as an editable starting point a clinician adjusts, a deliberate design choice worth
  keeping) — just a short, sourced flag (e.g. "Avoid if eGFR <30") on `PreferredAgent`, same "show
  the data, not a black-box score" principle the rest of the app follows. **Impact: medium**
  (patient-safety-adjacent, but only for a bounded set of ~6-8 classes with real cutoffs).
  **Effort: medium** (new optional schema field + UI treatment + sourcing each cutoff from the FDA
  label, one class at a time — start with osteoporosis given the CrCl relevance). **Cost: zero.**
- **Add the remaining MD HealthChoice MCOs.** Johns Hopkins Priority Partners is now sourced
  (`verified`); the MD Medicaid FFS cells stay `partial` because the FFS PDL structurally doesn't
  manage HRT (not a closeable gap — it's a carve-out). Pull the other HealthChoice MCO formularies
  (Maryland Physicians Care, Wellpoint/Amerigroup, Aetna Better Health, UnitedHealthcare Community
  Plan, CareFirst Community Health Plan) so a Medicaid member can pick their actual MCO.
- **Biologics & non-inhaler class** (currently a disabled tab). Omalizumab (Xolair, now with the
  Omlyclo biosimilar), mepolizumab, benralizumab, dupilumab, tezepelumab — specialty-pharmacy /
  buy-and-bill with their own PA pathway. Cite FDA + manufacturer; the sources research already
  gathered the key facts.
- **Patient Synonym search mapping** (Newbie/Patient): Support mapping layperson search terms
  (e.g., "rescue spray", "blue inhaler", "steroid pump", "COPD breath") to their clinical drug classes
  or specific molecules in the search index so patients without medical background find what they need.
- **Aetna Standard formulary for Virginia employer plans** (medium, 2026-11-23). `va-hiv` now has
  Aetna's Advanced Control Plan (national list, partial). Employers also pick Aetna's Standard
  Plan; add it as a second Aetna payer, and add Aetna commercial to Virginia's other topics, which
  still have no Aetna PPO.
- **Medication map: copay cards beyond Dovato** (medium, 2026-11-23). `src/lib/copayPrograms.ts`
  has one entry (ViiVConnect for Dovato, cap read off ViiV's own PDF). Biktarvy (Advancing Access),
  Jardiance, Eliquis and the GLP-1s are the next most-searched.
- **Costs beyond the prescription** (medium): OTC equivalents at NADAC, dispensing fees, supplies
  (spacers, pen needles, strips), the Part D out-of-pocket and insulin caps, copay-card links with the
  federal-program exclusion, Part B ASP for clinic-given drugs, required monitoring labs.
  [Plan §4](docs/expansion-plan-2026-11.md). Added 2026-11-22.
- **PA improvements** (medium): criteria-coverage metric per state, per-state step-therapy override
  law in the PA letter (fully insured only), decision clocks per payer type on the worksheet, CMS-0057-F
  public PA metrics per payer (medical items only), ePA channel per payer, gold-card rules, watch
  CMS-0062-P (drug PA via NCPDP from 2027-10-01 if finalised). [Plan §5](docs/expansion-plan-2026-11.md). Added 2026-11-22.
- **Manufacturer facts lane** (medium): labeler and parent (openFDA NDC, Orange Book, EDGAR), recalls,
  warning letters, shortages, Open Payments, patent/exclusivity; company-level ad spend from 10-K only.
  Facts, no trust score. [Plan §6](docs/expansion-plan-2026-11.md). Added 2026-11-22.
- **Evidence lane per class** (medium): 3-5 cited bullets from AHRQ, DERP, state P&T packets, VA/DoD,
  ICER, Cochrane and specialty guidelines, Sonnet-written and Sonnet-fact-checked.
  [Plan §7](docs/expansion-plan-2026-11.md). Added 2026-11-22.
- **MCP servers** (medium): our own read-only `firstpassrx` MCP first, then QHP formulary, Part D PUF
  and a reference MCP (RxNorm, openFDA, DailyMed, NADAC, Open Payments). None exists for payer tiers or
  PA today. [Plan §9](docs/expansion-plan-2026-11.md), [source map](docs/data-sources-map.html). Added 2026-11-22.
- **Human confirmations left by the common-drug run (2026-11-08 to 11-21, PR #33)** (medium). Each needs a
  look at the source or a call to the plan; none blocks the cells, which say partial where it matters:
  - OH: Anthem OH tadalafil for BPH is "PA; BE" (benefit exclusion on the member's plan?); Anthem omeprazole-sodium bicarbonate Tier 2 ST.
  - GA: GA Medicaid tadalafil (BPH) status inferred from the Cialis 5 mg / tadalafil 2.5 mg rows; Anthem GA tadalafil "PA; BE" as in OH; CareSource C. diff pick is oral vancomycin solution (PA) because the PDL prints no capsule; CareSource famotidine pick is 40 mg (only strength printed).
  - NC: NC Medicaid Voquezna tablet is Preferred but listed only under H. pylori combinations (P-CAB partial); BCBS NC lists no omeprazole or famotidine tablet (picks pantoprazole 40 mg, nizatidine 150 mg); BCBS NC reference dated November 2026 with no day printed; BCBS NC tadalafil 5 mg sits in the ED section.
  - TN: BCBST prints only famotidine suspension and PAH tadalafil 20 mg (no completeness statement; both partial); TennCare Dexilant prints only QL (recorded as PA under the non-preferred rule); TennCare tadalafil BPH criteria are in the separate Criteria-PDL.
  - MI: Common Formulary prints tamsulosin with no PA while the FFS PDL adds clinical PA (pick is tamsulosin, restriction noted); tadalafil 5 mg for BPH is on neither MI document (partial); BCBSM drops Orlynvah 2027-01-01.
  - IL: whether Aetna/BCCHP/Molina enforce the HFS age-21+ PPI PA (their lists print none); MCO tadalafil PA criteria for BPH; Meridian PDL still dated Dec 2024.
  - NY: Excellus BCBS famotidine tablet (guide prints only suspension); Voquezna on Excellus BCBS, Excellus Medicare and Anthem (not printed); tadalafil for BPH on NYRx (listed only for PAH) and Anthem ("BE" code).
  - TX: TX Medicaid PPI clinical-PA criteria (separate DUR document); generic vancomycin capsules' AB rating to Vancocin; BCBS TX famotidine 20 mg via exception.
- **High-volume lookup pilots: latanoprost for glaucoma, then allopurinol for gout maintenance.**
  About 10.3M and 14.9M US prescriptions, respectively (2024 estimates); PA burden unknown.
  Check glaucoma while the ocular sources are open. [Scope and demand sources](docs/pa-design/medications.md).
  Proposed 2026-11-11.
- **Design ideas from the 2026-10-21 competitor scan** (Epocrates/MMIT coverage search,
  Surescripts real-time benefit, CoverMyMeds, GoodRx provider mode, Latent Health):
  1. *Coverage verdict chip at the top of each result:* "No PA" / "PA or step" / "Not covered" /
     "Not in our data", glyph + word, never color alone (DESIGN.md). Surescripts and Epocrates
     both lead with this.
  2. *"Try first" ladder for step-therapy cells:* each rung a drug with its own status, preferred
     on top, instead of separate alternatives and barriers lists.
  3. *Pinned plans:* save 2–3 plans as chips under the picker (clinic payer mix) for one-tap
     switching. The remembered last pick (shipped) is step one.
  4. *One search box for "plan or drug"* (MMIT Coverage Search pattern), replacing the parked
     omni-search. Matters once a state has 10+ plans.
  5. *Tier chip with words* ("Tier 1 · lowest cost") wherever a numeric tier shows.
  6. *Price beside coverage, with an "as of" date and a "no price yet" state* (partly there).
  Skip: dashboards, accounts, PA status tracking (Cohere/CoverMyMeds), which need PHI and a server.
- **Grouped plan picker once a state passes ~8 plans.** (2026-10-21) `<optgroup>` by market
  segment (Medicaid / Commercial / Medicare Part D) in `#plan-select`. Cheap; do it with the first
  state that crosses 8.
- **Next topics by 2026 PA signal** (Haiku research 2026-10-21; ISPOR 2026 claims poster ranks
  mental-health classes highest for utilization management): ADHD stimulants, statins/PCSK9,
  GLP-1 for obesity, CGRP migraine, buprenorphine ER (Sublocade/Brixadi), testosterone,
  lenacapavir PrEP. Order lives in `docs/daily-burndown.md`. x.com search gave thin signal
  (page-text extraction returns one post per search); payer bulletins and ISPOR are better sources.
- **Fix `trace-sources.mjs` false-positive dead/drift detection on 3 known-good hosts.**
  `mhdl.pharmacy.services.conduent.com`, `massgeneralbrighamhealthplan.org`, and
  `client.formularynavigator.com/Search.aspx` all flagged DEAD or DRIFT in the 2026-08-03
  `trace:live` run despite serving real, unchanged, correct content when checked in a real browser
  (see issues.md's 2026-08-03 entry) — two are bot/host-gated against a plain `fetch()`, one
  JS-renders its results client-side. Extend the script with a known-host allowlist (same shape as
  `validate-prices.mjs`'s existing GoodRx/Cost Plus BLOCKED-is-expected handling) so future runs
  don't report false gaps needing a manual browser re-check every time. **Impact: medium** (removes
  recurring false-alarm noise from the quarterly refresh report, and a real drift on these hosts is
  currently indistinguishable from this noise). **Effort: low** (a host-match list + a new
  "known-gated, not counted as drift" status, mirroring existing code). **Cost: zero**.
- **CSV/bulk export of a payer's full formulary grid.** A clinic's EHR or pharmacy-ops team
  importing formulary data into their own system currently has to copy cells by hand. Add a
  download-as-CSV button per payer (the data is already structured JSON — just needs a serializer).
  **Impact: medium** (serves a practice-ops audience beyond the point-of-care lookup). **Effort:
  low** (client-side CSV serialization + a button). **Cost: zero**.
- **Pin/star favorite payers in the plan picker (localStorage).** Prescribers typically work with
  the same 2-3 payers repeatedly; let them star a payer so the picker defaults to their common ones
  instead of the full alphabetical list every time. **Impact: medium** (daily-use quality-of-life
  for repeat users). **Effort: low** (localStorage + picker sort). **Cost: zero**.
- **Cmd+K quick-switch command palette for class/payer.** A keyboard-driven jump between drug class
  and payer would speed up rapid lookups during a busy clinic day, especially for power users
  (pharmacists checking many cells back-to-back). **Impact: medium** (efficiency for high-frequency
  users). **Effort: low-medium** (a searchable overlay + keybinding). **Cost: zero**.
- **Document a stable JSON API contract for EHR/CDS integration.** The formulary data is already
  static JSON served from GitHub Pages; formalizing a versioned schema doc (what fields are stable,
  what's guide-scoped vs. global) would let a clinic's engineering team pull this into their own
  EHR's clinical decision support without scraping the rendered HTML. **Impact: medium** (opens an
  integration path — audience is EHR/CDS developers, not the direct prescriber user). **Effort:
  low** (mostly documentation; data shape is already stable). **Cost: zero**.
- **PR #6 review nitpicks, deferred rather than blocking merge.** From the two-persona review
  (SW engineer + data reviewer) of the state/topic-picker split and NY/IL NSAID guides:
  - `Controls.tsx`'s state/topic segmented tablists omit `aria-controls` (unlike the existing class
    tabs, which set it to the result panel id) — minor a11y gap; there's arguably no single stable
    panel these two new tabs "control" the way class tabs do, so decide the right target before
    adding it.
  - Rapid double-arrow-key navigation on the state/topic tablist can land focus on a button that's
    mid-fetch-disabled; `.focus()` on a disabled element silently no-ops, dropping focus to
    `document.body`. Narrow today (most combos have no guide yet), will widen as more guides ship.
  - `onTabKeyDown`/`onStateKeyDown`/`onTopicKeyDown` in `Controls.tsx` are copy-pasted
    roving-tabindex logic, differing only in the array/getter/setter — worth one generic factory.
  - The `!activeGuideId` "Not covered yet" panel and the "No record for this payer/class" panel in
    `App.tsx` are two near-identical empty-state JSX blocks — worth one small `EmptyState`
    component (this is the second occurrence of the pattern, per the repo's own "build the helper
    the second time" rule).
  - `findGuideId` re-scans `guideOptions` (currently 6 entries) on every render — not worth a
    `useMemo` at this scale, revisit if the guide count grows a lot.
  - ~~Grouped `paRequired`/`alternatives` entries lose per-drug accountability~~ — **FIXED**: the
    codex bot caught this concretely (IL's original grouped entry misclassified Etodolac,
    Flurbiprofen, and Ketoprofen as PA-required when the PDL lists all three preferred); the
    `il-nsaids` cell now transcribes every PREFERRED/NON_PREFERRED line item individually. Keep this
    per-drug granularity for future guides instead of reverting to grouped entries.
  - Confirm whether Illinois's HFS PDL has an equivalent to NY's "PA required if 2+ concurrent
    NSAIDs" class-wide criterion (captured on NY's record as `preferredRestriction`) or genuinely
    lacks one — the `il-nsaids` cell currently has no `preferredRestriction` set.
  - **Persist the state/topic pick in the URL, not just a valid `?guide=` id** (codex bot, P3).
    Landing on an uncovered (state, topic) combo today only clears a stale `guide` param — it
    doesn't add a `state=`/`topic=` param, so reloading or sharing that URL lands on the default
    guide instead of reproducing the exact gap the user was looking at. Deliberately out of scope
    for the initial picker split (see the "Separate the state and prescription-type selectors"
    item); worth adding `state=`/`topic=` URL params once the gap-browsing use case matters enough.
- **Dosage/strength as a first-class field.** `PreferredAgent.strength` (and every cash-link rule
  in `cash.ts`) pins one representative strength per drug rather than letting a user pick the
  strength actually prescribed and see the sig/price/PA rule for that exact dose. This has bitten
  us twice this session: GoodRx's bare slug page defaults to whichever strength/form it picks
  first (already worked around per-rule via `goodRxParams` deep links — see the HRT-patch and
  ACE-inhibitor price fixes in `issues.md`), and insulin dosing is individualized enough that a
  single `sig` string can't represent it honestly. Some formularies also gate PA/quantity limits
  by strength (e.g. only the highest-dose SKU needs PA), which today's schema can't express at
  all. The VA diabetes guide (shipped 2026-07-02) makes this gap bigger: each cell pins one
  representative strength/sig for drugs whose dosing is inherently titrated (GLP-1 escalation
  schedules, individualized insulin units, metformin ramp-up), and the VA Medicaid PDL itself
  gates metformin differently *by strength* (500 mg PA'd, 1000 mg not) — exactly what this item
  exists to express. Add a strength dimension to `FormularyRecord`/`PreferredAgent` (or a `strengths[]` list of
  `{strength, sig, sigShort, plainSig, tier?, paRequired?}` variants) so a drug can carry more than
  one dose, and have cash-link resolution key off `(name, strength)` instead of name alone. Do
  this *after* — and folding in — the existing low-priority `goodRxParams` structured-fields item,
  since both touch the same "one drug, several dose variants" shape.
- **Recommended-dosage data is unsourced standard-of-care, not cited (flagged in the 2026-07-09
  validation run).** Every one of the 510 cells carries a `preferredAgent.strength` + `sig` +
  `sigShort` + `plainSig` (0 missing), so the *field* coverage is complete — but the values are
  first-line clinical dosing filled in by the gather agents, **not read off the payer source**. The
  formularies list drug names / coverage / PA only, never a dose, so the dose carries no
  `sourceId` of its own and `verification` on the cell speaks only to the preferred/PA
  determination (see the `ny-ace` `verificationNote`, which says this explicitly; 224/510 cells'
  notes already hedge the dose this way). Improvements, in priority order: (1) give the dose its
  own provenance — cite a clinical reference (FDA label / Lexicomp / AHFS) per drug and add a
  `dosageSourceIds` (or a `dosage.verified` flag) so a shown sig is traceable, not assumed;
  (2) capture titration / renal-adjustment / max-dose rather than a single representative string
  (GLP-1 escalation, insulin individualization, metformin ramp, renal-dosed ACE inhibitors) —
  overlaps the structured-`strengths[]` item above; (3) add an explicit "confirm dose against
  current labeling" disclaimer on any cell whose dose is un-cited. Do NOT let a future gather treat
  the standard-of-care dose as source-verified. Medium priority — the data is clinically reasonable
  today, this is about honesty of provenance and titration nuance.
- **Wire `trace` + `build:map` into CI / a pre-commit.** `npm run trace` (static provenance) should
  gate commits so a line item without a resolvable source fails loud; `build:map` should regenerate
  and assert `docs/formulary-map.md` matches the data (generated output must commit with its source).
  `trace:live` is too network-flaky for CI — run it on a schedule instead.
- **Prune dead CSS from the reflow.** `.cost-note*`, `.reject__intro`, `.coverage-panels`,
  `.coverage-panel--covered`, `.detail-stack`/`.detail-block` are now unmatched (see `issues.md`).
- **Deep-link state to the URL** (`?plan=masshealth&class=icslaba`) so a prescriber can bookmark or
  share a specific cell, and the search result can be shared.
- **Freshness badge** that turns amber when a cell's `lastReviewed` is > 90 days old (formularies
  change quarterly).
- **Print / hand-out view** of a plan's full preferred grid for a clinic binder or the patient.
- **Quantity limits** as a first-class field (the formularies carry QL codes alongside PA/ST).
- **Surface the strength/dose in the open answer** (Expert): the patient-first refactor moved the
  strength (e.g. "90 mcg") and clinical sig behind the "Prescription text for clinician" `<details>`.
  That is the one load-bearing number a prescriber needs every time — show it as a quiet line in the
  open answer (DESIGN.md "one surface, two audiences"), without bringing back the rest of the jargon.
- **Inhaler Spacer & Technique instructions** (Patient/Newbie): Show simple device-specific instructions
  (MDI vs. DPI technique) based on the preferred agent's delivery type (e.g. HFA inhalers benefit from
  spacers and slow deep breathing, while dry-powder inhalers need a fast, forceful breath).
- **Insurance Card Helper (Payer finder)** (Newbie): Add a mini-guide explaining how patients can locate
  their plan, PBM, RxBIN, and RxGroup on their physical insurance card to select the correct plan.
- **PA appeal as a payer's own pre-filled PDF form.** The letter now downloads as a real PDF
  (`lib/letterPdf.ts`, jspdf@4.2.1 lazy-loaded on click, shipped 2026-07-01); what remains is
  filling a payer's *official* appeal-form PDF (some plans require their form, not a letter).
  Needs a per-payer PDF form template — jspdf can't fill AcroForms, so that phase wants pdf-lib
  instead (advisory-swept clean 2026-07-01 alongside jspdf). **2026-08-24 update: the AcroForm
  fill approach is now proven end-to-end by the PA-drafting research** (`docs/pa-drafting/` —
  captured forms, field maps, two filled drafts); whatever ships first between this and the
  PA-request drafter should establish the shared `pa-forms-registry.json` + pdf-lib plumbing
  the other reuses.
- **Dynamic per-medication PA generation — stacked per drug, dosage-aware.** (User ask,
  2026-08-24.) Beyond the Phase-1 single-template MVP: every `paRequired` drug in a guide gets
  its own draft generator, parameterized by the strength/quantity the prescriber selects (the
  existing per-cell `strength`/`sig` data seeds the defaults). For MA inhalers, dosage does not
  change which form or criteria apply (44/110/220 mcg share one checkbox), so the dropdown only
  rewrites Section D text — but verify that assumption per class before generalizing: it breaks
  where strength changes the criteria (e.g. GLP-1 titration steps, insulin concentrations).
  Registry shape already anticipates this (`docs/pa-drafting/README.md` §8 data model).
- **(medium) New candidate — perioperative/pre-post-surgery heart & lung medication management,
  starting with New York — asked by the user 2026-09-07, not yet scoped.** Distinct from every
  existing candidate on the cardiothoracic-expansion scorecard above (DOAC anticoagulants, PCSK9
  inhibitors): this is about the medications a surgical patient's cardiopulmonary status is managed
  on/around an operation, not a chronic outpatient class. No taxonomy decided yet — plausible
  sub-classes include perioperative beta-blockers (continuation vs. new-start, per ACC/AHA
  perioperative guidelines), statins for cardiac-risk reduction around surgery, DOAC/anticoagulant
  *bridging* protocols (distinct question from the `doac-anticoagulant` outpatient class above —
  this is about holding/restarting timing around a procedure, which may not even be a
  formulary/PA-restriction question the way this app's existing guides are shaped), and pre-op
  pulmonary optimization (bronchodilators/inhaled steroids, reusing the existing inhaler classes'
  taxonomy). Open questions before scoping: (1) does this fit the app's existing "formulary PA
  barrier + cash workaround" shape at all, or is perioperative medication management more of a
  clinical-protocol question than an insurance-coverage one — worth a research pass to check
  whether there's a real PA-friction story here before building anything; (2) if it does fit, which
  sub-class(es) to build first. Not started — no research, no payer work, no data gathered.
- **(medium) Systemic: `preferredRestriction` is populated with QL/PV/tier-only text (no real PA/
  step barrier) in ~168 records across 20+ already-shipped guides, not just `ny-doac`** —
  discovered auditing the `ny-doac` PR (2026-09-08, Codex review) after finding 3 of 5 new NY DOAC
  records had this exact issue. `ResultCard` renders "even this first-pass pick needs plan
  sign-off" whenever `preferredRestriction` is truthy, regardless of whether the text describes a
  real barrier or just says "no PA/step required" — self-contradictory and misleading. Confirmed
  present in (at least) `va-diabetes`, `ny-nsaids`, `il-nsaids`, `va-ace`, `ny-inhalers`,
  `ny-menopause`, `ny-diabetes`, `md-inhalers`, `md-diabetes`, `va-inhalers`, `va-menopause`,
  `va-nsaids`, `il-inhalers`, `il-ace`, `il-diabetes`, `il-menopause`, `il-ssris`,
  `il-osteoporosis`, `ny-osteoporosis`, `ma-osteoporosis`, `md-osteoporosis`, `va-osteoporosis`,
  `al-inhalers`, `al-menopause`, `al-diabetes`, `pa-inhalers`, `pa-diabetes`, `pa-menopause`,
  `pa-osteoporosis`, `ca-diabetes`, and `al-doac` (the DOAC proof guide itself) — this is dataset-
  wide, not a `ny-doac`-specific bug. Fixing it means either (a) a data-only pass nulling out
  `preferredRestriction` on every QL/PV-only record (~168 edits, mechanical but needs per-record
  judgment on what counts as "real"), or (b) a `ResultCard` copy/logic fix that only shows the
  "needs sign-off" branch for a genuine PA/step outcome — worth deciding which before starting.
  Not started; `ny-doac`'s own 3 instances were fixed as part of that PR's review, so this item is
  scoped to the other ~165 pre-existing instances plus (if going with option b) the component
  logic itself.
- **[Medium] Freshness re-check due for NY guides + oldest guides (surfaced 2026-09-24 web pass).**
  A search hit shows the NYRx Medicaid PDL (`newyork.fhsc.com/downloads/providers/NYRx_PDP_PDL.pdf`)
  now reads "Revised: September 14, 2026" — newer than the July 2026 revision the `ny-*` Medicaid
  cells were verified against. Diff the class rows for the 8 NY topics against the new revision
  (curl + keyword search, not a blind WebFetch on the PDF) before the next quarter. Separately, the
  oldest guides (`md-menopause`, `va-diabetes`, captured 2026-06-27) cross the 90-day threshold on
  2026-09-25 — next scheduled run should start there.

## Low

- **PA letters: primary-source the remaining state step-therapy laws — mostly DONE 2026-12-22.**
  `src/data/pa-state-rules.json` now holds 40 verified step-therapy laws and 37 verified PA
  deadlines, each with a quote that `npm run pa-rules:live` re-finds. Left: Tennessee (law found,
  quote not read on a primary page), Texas (the statute page is client-rendered, so the live trace
  cannot match its quote), and the four legislature sites that block scripts (CA, NY, CT, IL: read
  by hand). **Impact: low. Effort: low.**
- **Humana Premier Rx PDP p.83 table is skipped by the reader** (low; 2026-11-29). One page of
  the three-column table yields no rows; the 2,289-row count matches the tier index without it,
  so check whether the page is an appendix before changing the reader.
- **Ohio UPDL cells holding two products** (low; 2026-11-29). About eight ruled cells merge two
  drugs on one line. Status is right for both; split them only with a rule that cannot invent a
  row.
- **Strength-aware cash lookup** — DONE 2026-11-02 for the pick card: `ResultCard` passes `agent.strength`; a GoodRx price captured at another single strength is hidden (205 cells) and the link re-pinned to the pick's dosage/form; Cost Plus prices the pick's own strength from the price-list variants (64 cells) or hides it (131). **Alternatives DONE 2026-11-28; review follow-up fixed:** captured vaginal prices, mixed mass units and Ventolin salt/base aliases retain their own amounts; percentage concentrations and RespiClick/Digihaler cannot borrow the captured other product. `PrescribeOptions` passes the full product label to the same strength/form checks for amounts and links. A mismatched GoodRx amount is hidden; Cost Plus selects a captured variant or hides the amount. Confirmed with unit tests and the real AL tadalafil 2.5 mg view at mobile and desktop. Original note (high; Impact high, Effort medium, Cost none). `ResultCard` and
  `PrescribeOptions` look prices up by `agent.inn` alone, so a pick at a different strength than
  the captured product shows the wrong price (Codex flagged cyclobenzaprine 5 vs 10 mg, baclofen,
  MGB hydrocodone 2.5/325 in one review). Pass `agent.strength` into `goodRxPrice/costPlusPrice`
  and let a rule declare its captured strength; suppress the price (keep the link) on mismatch,
  like `formConflict` does for dosage forms. Added 2026-10-22.
  2026-10-27 review (PR #25) found more: gabapentin 600 mg tablet cells (ny-anthem-bcbs, tx-medicaid)
  show the 300 mg capsule price, Kaiser CA bupropion XL 300 mg shows 150 mg, duloxetine 60 mg and
  lorazepam 1 mg show starting-dose prices. Also: the tacrolimus ointment rule has no `goodRxParams`,
  so its bare `tacrolimus` GoodRx link may open on oral capsules — pin the ointment form.
- **Formulary change-history / diff view.** `formulary.json` is git-versioned and every guide
  already carries `capturedAt`/`lastReviewed` dates, but there's no user-facing way to see "this
  drug moved from preferred to non-preferred as of July 2026" — exactly the surprise that causes the
  PA round-trip this app exists to prevent. Build a per-plan/per-class changelog by diffing
  `git log -p -- src/data/formulary.json` snapshots (no new data infra needed) and surface it as a
  small "What changed" panel or page. **Impact: high** (directly serves the core value prop —
  prescribers get burned by formularies changing quarter to quarter without notice). **Effort:
  medium** (diffing logic + a new UI surface; data already exists). **Cost: zero** (static, no
  backend).
- **Multi-class "patient med list" working session.** A prescriber managing a patient on multiple
  drug classes at once (e.g. diabetes + hypertension + menopause HT — common polypharmacy) currently
  has to look up each class separately with no combined view per payer. Let them build a short
  working list of classes and see the whole picture — preferred agent + barriers — for one payer at
  once. **Impact: high** (matches a real, common clinical workflow beyond single-class lookup).
  **Effort: high** (new UI paradigm, session state across classes). **Cost: zero** (client-side
  only, no backend).
- **Redesign the omni-search.** The drug search bar (`src/components/Search.tsx`) is parked
  (removed from the App render) pending a rethink. Wanted: layperson synonyms ("HRT", "estrogen
  patch", "rescue spray") mapping to classes/molecules, search scoped to or across guides, and a
  clearer results UI. The lib `searchFormulary` index still exists and is tested.
- **Backfill MA inhaler `tier`.** The MA cells have no insurance-cost tier, so the options table
  shows "see plan tier" for the recommended row. Read each MA formulary's tier table and set `tier`.
- **Medication map in the dark theme** (low, 2026-11-23). The map uses only `:root` tokens
  (`--st-*`), so it follows whenever the app-wide dark theme (Low list) lands; give the five
  `--st-*` fills dark values then and check AA on the tile codes.
- **`docs/agent-runs.md`'s "Running total across all sessions" hasn't been reconciled since the
  2026-07-06 narrative, despite ~15+ more dated Workflow rows added since.** Noticed 2026-08-05
  while appending that session's own rows. Not a data-loss problem (every individual row is a real,
  dated record) — just a rollup that needs a full pass over every row since 07-06 to recompute
  accurately, which wasn't worth guessing at inline. Low priority: the per-run rows are the load-
  bearing content; the aggregate is a nice-to-have summary stat.
- **Remove or rewrite `scripts/validate-links.cjs`.** It predates `validate-prices.mjs`, re-derives
  GoodRx slugs naively from raw drug names instead of the real per-dosage `goodRxParams` logic in
  `src/lib/cash.ts`, and HEAD-checks ~2240 URLs with no batching (several minutes, mostly noise —
  see REFRESH.md's 2026-08-03 learned-pattern entry). `validate-prices.mjs --live` (215 URLs, pulled
  from the actual `CASH_LINK_RULES`) is the accurate, current replacement. **Impact: low** (pure
  maintenance — no user-facing effect). **Effort: low** (delete the script + its `npm run` alias, or
  fold any unique check it does into `validate-prices.mjs`). **Cost: zero** (net negative
  maintenance cost today — it burns CI/refresh time for redundant, less-accurate signal).
- **`goodRxParams` as structured fields.** `src/lib/cash.ts`'s exact-dosage deep links are hand-
  written query strings (`label_override=...&form=...&dosage=...`); worth turning into a
  `{form, dosage, quantity}` object + one shared builder once a 4th/5th rule needs the same
  treatment (only 3 do today — not worth the abstraction yet per "build the helper the second time
  you need it"). Flagged in code review.
- **`cashLinkRule()` per-row re-scan.** Each of `goodRxUrl`/`costPlusUrl`/`goodRxPrice`/
  `costPlusPrice`/`pricesCapturedAt` independently re-scans the ~20-rule regex table for the same
  drug name; harmless at this scale, worth a single `resolveCashLink(name)` if the rule table grows
  much larger. Flagged in code review.
- ESLint + Prettier (kept out of MVP to minimize dependency surface; tsc strict covers types). When
  added, wire the design ban-list regex (no `bg-(indigo|violet|purple)`, `rounded-2xl`, `shadow-lg`,
  gradients) into CI per docs/design.md.
- GitHub Actions Pages deploy (SHA-pinned `actions/*`) as an alternative to the `gh-pages` branch.
- Dark theme — invert to a warm near-black canvas, darken the three status hues one stop to hold AA.
- **Compact Clinic Grid Layout** (Expert/UX): Add a toggle for a compact side-by-side comparison matrix of
  all 5 plans for the active class, optimized for rapid clinical scanning and printing.
- **(low) One reference id per document per guide.** The va-diabetes guide registers the statewide
  DMAS PDL PDF under 2 ids (and the DMAS bulletin under 3) because each payer's gather agent minted
  its own; validation passes but single-source-of-truth favors deduping and remapping sourceIds.
  Flagged by the PR #5 data review.
- **(low) `npm ci --omit=optional` in CI/deploy.** jspdf's optionalDependencies pull core-js (has an
  install script) + canvg/html2canvas/dompurify, all unused by our code path (no `html()`/`svg()`
  calls). Omitting optionals shrinks the install-script and supply-chain surface at zero runtime
  cost. Flagged by the PR #5 SW review.
- **(low) Consider Git LFS for `sources/` if it keeps growing.** Committing the archived source
  documents (2026-07-07) put `sources/` at ~509MB and it grows every time a new state/topic gather
  ships (each guide adds up to 8 payers' worth of PDFs). Every future clone downloads this full
  history. Not urgent today, but worth moving to Git LFS (or an external bucket, keeping only
  `sources/manifest.json` committed to the main repo) if the directory keeps scaling with new
  states — flagged by the PR #11 data review.
- **Spot-check other states' direct-PDF citation URLs for the same filename-rotation dead-link
  pattern found in MD (2026-08-27).** Maryland's Medicaid PDL PDF was renamed 3 times in 8 weeks,
  404ing every previously-cited link across 7 guides even though the content was unchanged — the
  90-day elapsed-time freshness check never catches this since it only measures guide age, not
  whether the cited URL still resolves. `npm run archive-sources` (which already re-fetches every
  cited URL) is the real detector and should surface any state where this has already happened; a
  future session should read its "unreachable"/failed-fetch output for non-AL entries (AL's
  `medicaid.alabama.gov` SSL failures are a separate, already-logged issue) rather than re-deriving
  which states are affected from scratch. Medium priority — link rot degrades citation
  trustworthiness but doesn't affect the shipped drug-coverage data itself.
- **[Low] Wellcare Value Script: stale "updated 07/01/2026" effective-date text in older guides
  (found 2026-09-24 gathering `va-doac`).** The PDF at `fm.formularynavigator.com/FBO/67/2_6T_Enhanced_PDP_Comp_Form_26195.pdf`
  now carries a 09/01/2026 footer revision, but earlier Wellcare records cited the same URL with
  "updated 07/01/2026" (sha256 in `sources/manifest.json` matched, so the file changed under a
  stable URL or the earlier note misread the footer). A date-only fix: re-read the footer against
  the archived bytes and correct `effectiveDate`/`verificationNote` in the affected guides — drug-
  level data likely unchanged but worth one spot-check of a preferred-agent row per guide.
- **[Low] Cash prices for enoxaparin / fondaparinux (found 2026-09-24 gathering `il-doac`).**
  Two injectable-anticoagulant name strings entered the covered set as `alternatives[]` on
  `il-doac` (CountyCare, BCBS Illinois commercial) and are unpriced (`KNOWN_UNPRICED_GAP` 54→60,
  the other 4 new names are rivaroxaban/Xarelto variants). Needs a browser session: GoodRx
  enoxaparin (pin syringe strength + quantity params, not the bare slug) and fondaparinux; check
  Cost Plus's catalog too. Small win (2 names) — do alongside the next cash-price sweep.
- **[Low] Candidate topics surfaced 2026-09-24, both weak — recorded so they aren't re-searched.**
  (1) **Levothyroxine (Synthroid/Levoxyl/Unithroid vs. generic):** the friction is brand-vs-generic
  (a BOGL-style story the app already models) rather than PA; every Medicaid PDL sampled lists
  generic levothyroxine as clean Tier 1 and brand Synthroid as restricted/"E" — cash price is a
  trivial $4-15 generic, so little user value. (2) **Antiepileptics:** the American Academy of
  Neurology opposes PA on anticonvulsants, and NC/other states carve seizure diagnoses out of
  trial-of-preferred rules, so the PA-barrier framing is weakest exactly where the drug class is
  highest-stakes; MA added PA for topiramate XR sprinkle (2026-01-05) only. Neither beats PCSK9 /
  atypical antipsychotics on the existing scorecard. Research only; not started.
- **(low, 2026-11-04) Two strength gaps left after the combination-pricing pass.** QVAR 40 mcg (3 cells):
  GoodRx won't pin 40 mcg and Cost Plus carries no beclomethasone. Estradiol 0.025 mg weekly patch, Cost
  Plus side (3 cells): the generic is out of stock and only brand Climara is listed, which this project
  doesn't substitute. Re-check both on the next `npm run costplus` / GoodRx pass. Also: Cost Plus's
  twice-weekly rule prices Lyllana (branded, $94.61 for 8) while GoodRx shows the generic at $54.82.
- **(low, 2026-11-04) 34 picks still name no strength** because the list leaves the form open
  ("patch/gel/spray", "cream or tablet", methylphenidate IR vs ER, testosterone 1% vs 1.62% gel). Re-read
  each source row; add a form-specific row to scripts/data/label-strengths.json when one is settled. One
  `ics` cell picks fluticasone nasal suspension, which isn't an asthma inhaler; fix the pick itself.
- **(low, 2026-12-23) Compact state rows put strength, tier, restriction, payer type and link behind details; check with a prescriber whether tier or restriction should stay visible.**
- **(low, 2026-12-23) `productKey` still reads "aerosol powder" as both ~mdi and ~dpi, and reads no route from "nebulization solution", so those spellings split catalog entries (route offers in `statedRoutes` are fixed).**
- **(low, 2026-12-23) Cash: Arizona's "Brand only, Preferred" alternative notes (Farxiga step) are not read as brand-over-generic by `alternativeRequiredBrand`; check the source key first.**
- **(low, 2026-12-23) Illinois Aetna Better Health's other "Non-Preferred, no PA printed" rows (ADHD, statin, ezetimibe and triptan alternatives; suvorexant and testosterone picks) still read as no barrier, unlike its `paRequired` and PCSK9 rows; reword them from PDL p.2.**
- **(low, 2026-12-23) Bare "Not a PDL class" tiers (and "(state formulary)") read as unconfirmed though the record's note often quotes the PDL saying unlisted classes stay covered; state the coverage in the tier.**
