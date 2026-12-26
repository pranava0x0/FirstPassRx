# Backlog

Open work only, ranked. Done, duplicate and parked Low entries, and the full text of entries marked
*Full text: archive*, are in [docs/logs/backlog-archive.md](docs/logs/backlog-archive.md) under the same title.
The data queue itself runs from [docs/daily-burndown.md](docs/daily-burndown.md).

Now: do these next, in this order. High and Medium: by impact on a prescriber.

## Now

- **Opioid-induced constipation class: what stays open.** (2026-12-23, medium) The class is in all
  34 constipation guides (130 records). Still unread: the Texas GI Motility clinical PA, the Arkansas
  starred-drug criteria, Washington policy 52550000, and criteria files for plans whose record cites
  only the list. Highmark's
  class search pages load over plain GET, so its other constipation cells, recorded as not read, can
  be read the same way. **Impact: medium. Effort: low.**
- **District of Columbia posted a new PDL edition the reader cannot parse.** (2026-12-23, low) The file at `dc.fhsc.com/downloads/providers/DCRx_PDL_listing.pdf` differs from the archived September 18 copy and `source_rows.py` reads 0 rows from it. **Impact: low. Effort: low.**
- **Virginia audit residue still undecided by the matcher.** (2026-12-24, medium) Open: 673
  ambiguous, 221 not found, 9 skipped, 1 flag mismatch (Zegerid OTC, below); 8 cells are accepted
  with reasons. Ambiguous: 359 weak name, form or strength match (215 where the row agrees), 180
  matched rows disagree, 62 combined claims with one product unfound, 56 class criteria the row does
  not print, 15 policy notes, 1 non-formulary. A listing that follows the state rule against its
  plan's list reads as "rows disagree". 60 ambiguous cells are in the stimulant classes, whose age
  rule is printed once (PDL p.36) and on no plan row. Not found: Medicaid fee-for-service 72, Sentara
  commercial 42, Anthem commercial 37, Sentara Community 18, Wellcare 17, HealthKeepers 15,
  UnitedHealthcare 12, Aetna Better Health 8. These were not read by hand. Settles: read each plan's
  not-found names on its list, then decide the class-rule and state-rule cases once for all of them.
  **Impact: medium. Effort: medium.**
- **Indiana Medicaid: do preferred stimulants need PA?** (2026-12-24, medium) The records say PA only
  past the age or quantity limits, following the class note on PDL p.29. The preferred column on the
  same page is headed "PA criteria must be met for the following". The row audit flags the preferred
  stimulant listings, Vyvanse capsule among them. Settles: the Stimulants PA criteria linked from that
  page (`20260101_Public-Facing_Stimulants_PA_Final.pdf`, not yet archived) or a test claim.
  **Impact: medium. Effort: low.**
- **UnitedHealthcare testosterone rows coded E that no record lists.** (2026-12-24) PDL p.41 prints a
  packet row ("10 mg/act (2%), 20.25 mg/1.25gm (1.62%), ...") and a "12.5 mg/act (1%)" row as E with
  PA and a quantity limit. Settles: decide whether the testosterone cards list them, then file them as
  "may be excluded" outside Connecticut, New Jersey and New York. **Impact: low. Effort: low.**
- **Virginia managed-care authorization rules: confirm by test claim.** (2026-12-23, medium) These
  follow the state rule although the plan's own list prints no flag (DMAS Pharmacy Manual Chapter
  IV, PDF p.12): UnitedHealthcare Aimovig, lubiprostone 24 mcg, fluticasone HFA 110/220, Emflaza
  suspension, deflazacort 6 and 18 mg, and 20 antipsychotic listings under age 18; Aetna Ubrelvy
  and celecoxib; Anthem PriLOSEC OTC, Zegerid OTC and lansoprazole 15 mg past 90 days. A paid or
  rejected claim, or the plan, settles each. Also to confirm: the stricter plan edits (Sentara age
  limits, Anthem Mavyret), and that Trulicity and Victoza pay at UnitedHealthcare and Aetna on a
  diagnosis alone. The row audit reports Zegerid OTC as a flag mismatch, since Anthem's list prints
  no PA on it. **Impact: medium. Effort: low.**
- **Outcome-row leftovers.** (2026-12-23, low) West Virginia "appeal only" rows read as PA;
  CountyCare's 8 weight-loss rows read "coverage is not confirmed"; Pennsylvania PDL v16 and the
  step rules in its criteria documents were not compared.
- **New states: North Dakota, the blocked three, then the unscouted.** (2026-12-25) 38 jurisdictions have
  guides; VT, UT, NH and DE landed with row readers, without the dementia, glaucoma, gout, leukotriene
  and MRA topics. North Dakota is parked (owner, 2026-12-25): its PDL answers 403 to scripts and loads in a browser
  (https://ndmedicaid.acentra.com/ndpdl/), so it needs a person to save the PDF into
  `data-gathering/gap6-src/nd/pdl.pdf`; the state is already in `state-sources.json`. Blocked: OK,
  SD, KS. Nevada scouted 2026-12-25 (one sPDL for FFS and every MCO, curl-fetchable, in `state-sources.json`; gather dir `data-gathering/nv-all-2026-12-25`). Mississippi's PDL page 404s and its uploads time out (524) to curl and the browser. Not scouted: OR, RI, WY, IA, MO, HI, NJ; then PR and the territories (Part D).
  [Plan §2](docs/archive/expansion-plan-2026-11.md). **Impact: high. Effort: about 30 agent-minutes a
  state.** *Full text: archive.*
- **Open questions from VT, UT, NH and DE.** (2026-12-25) Vermont prints no AB rating for its
  brand-over-generic marks on Spiriva HandiHaler, Forteo, Vagifem and Myrbetriq. New Hampshire posts a
  January 1, 2027 PDL that is not applied. Delaware: no FDA source was read for splitting denosumab 60
  and 120 mg, contract amendments after 2024 were not checked, and the desvenlafaxine and clonazepam
  0.25 mg rows are partial. Utah's lansoprazole ODT reads barrier-free for adults though the list limits
  it to under 12 or a feeding tube. **Impact: low to medium. Effort: low.**
- **The dataset is outgrowing Node's default heap.** (2026-12-25) At 38 jurisdictions the assembled
  file is 63 MB: the app tests ran out of memory on CI and a fresh type check uses 1.5 GB. Both
  workflows now allow 4 GB. Tests that need one state could read its file instead of the whole set.
  **Impact: medium. Effort: medium.**
- **Arizona open questions.** (2026-12-23) The 11/1/2026 Drug List does not settle these. A blank
  PA cell has no legend (p.1 covers only generic over brand and unlisted drugs), and PA for adults on
  antipsychotics from a non-psychiatric prescriber is not stated (p.15): ask AHCCCS pharmacy.
  Pimecrolimus prints twice, with and without PA (p.25), and tolterodine and fesoterodine print twice,
  one copy brand-only (p.34): a test claim settles each. **Impact: low to medium. Effort: low.**
- **Flags left from the new row readers (PR 57).** (2026-12-24) Illinois flag mismatches still to
  read: Meridian 31 (brand items filed as PA where the list prints NF "Use X": decide the outcome),
  CountyCare 16 (records say PA, the row shows none), BCBS Illinois commercial 9, Molina 5, BCBS
  Community 3, Aetna Better Health 2. Sentara flags are unreviewed. Aetna Better Health
  of Illinois's non-preferred PA rule is uncited. Settles: read each row, then fix the record or the
  reader. **Impact: medium. Effort: medium.** *Full text: archive.*
- **Cash leftovers from the PR 57 review.** (2026-12-23) Browser work on GoodRx: prices for the link-only `kerendia` and `exelon` slugs and the gout, leukotriene, MRA, dementia and glaucoma products listed in the full text. **Impact: medium. Effort: low.** *Full text: archive.*
- **The audit reads a conditional pick as "no PA".** (2026-12-24) `in-adhd / in-medicaid /
  stimulant-amph` is flagged because the pick needs PA only for members over 19 and the SUPDL heading
  (p.29) says PA criteria must be met. Teach `audit-row-facts` to read `preferredPaConditional`.
  **Impact: low. Effort: low.**
- **Audit skips and matcher faults after PR 57.** (2026-12-24) Skips are lists with no row reader:
  Washington Medicaid 907 checks (the HCA list is xlsx), Michigan Medicaid 653, Medi-Cal Rx 508,
  Highmark 161 (search pages return no rows), and under 30 each elsewhere. A reader per list settles
  them. Matcher faults, each needing a test pair:
  (a) Humana PDP "Zoledronic acid (5 mg/100 mL) ... (piggyback)" reads not found in 24 states; the
  list prints "zoledronic acid-mannitol-water 5 mg/100 ml PIGGYBACK" (p.74). Fix: treat diluent
  words as wording unless the claim is that diluent.
  (b) Arkansas "Metoprolol succinate (TOPROL XL)" passes on the KAPSPARGO and LOPRESSOR tablet rows
  (p.31) and never reads TOPROL XL (p.32); the verdict is the same today. Fix: read a bracketed brand
  that a row prints before the ingredient rows.
  (c) Humana "Paliperidone palmitate 3-month and 6-month (INVEGA TRINZA, ...)" flags on ELIGARD
  (3 MONTH) rows (p.68). Fix: treat "N-month" as wording.
  (d) Therapy-pack and starter-pack wording: treating it as noise made plain tablet claims match pack
  rows (Virginia rivaroxaban), so it was not kept. Fix: make "pack" a form of its own.
  **Impact: medium. Effort: medium.**
- **Age limits printed without a range.** (2026-12-23) Ranges and minimums are now read (PR 74). Eleven
  listings print an age limit with no numbers and read as no barrier: New York Medicaid inhalers
  ("age restriction per CC"), Virginia Anthem, Aetna and UnitedHealthcare rows, Nebraska tramadol.
  Find each range in the plan's criteria and mark the listing where it starts later than the label or
  stops short of adults. **Impact: medium. Effort: medium.**
- **Connecticut and New Mexico open questions.** (2026-12-23) Connecticut's PDL lists about 100 classes, so many cells are "not listed"; its tadalafil BPH row is a diagnosis-code header and the linked PA bulletin was not opened. Re-check the new agent-written sigs. Row readers for both states landed after this was written. **Impact: medium. Effort: medium.** *Full text: archive.*
- **Colorado open questions.** (2026-12-23) Ventolin HFA, Advair Diskus, Spiriva HandiHaler,
  Xeljanz and Myrbetriq are printed brand-required; whether each generic is AB rated needs the FDA
  Orange Book. Sunharbo sits under "No PA Required" with approval criteria beside it (PDL p.90) and is
  recorded as PA: test claim. Oral weight-loss drugs are not printed: ask Colorado Medicaid. Injectable
  bone drug and PCSK9 rules are in PDL Appendix P, not yet fetched. Owner's call: haloperidol
  decanoate as the long-acting antipsychotic pick (preferred, p.40), and the levothyroxine 50 mcg and
  prednisone 10 mg pick strengths, which sit above the lowest dose in their sigs.
  **Impact: medium. Effort: low.**
- **Gap-topic review leftovers.** (2026-12-22) Source checks left for Kentucky latanoprost, Cigna's 2027 list, BCBSMA's guide, Anthem California donepezil, Highmark, Montana and Illinois PA rules, generic bimatoprost 0.03%. **Impact: low to medium.** *Full text: archive.*
- **Validate the new medication lookup and PA worksheet with prescribing staff.** Needs the owner: five real prescribing staff. Script and record sheet: [prescriber-test-script.md](docs/research/pa-design/prescriber-test-script.md); acceptance gates: [docs/research/pa-design](docs/research/pa-design/README.md). *Full text: archive.*
- **(medium, 2026-12-22) "By medication" naming: what is left is in the catalog code.** Data errors are fixed. Left in `medicationEntries.mjs`: tablet/capsule share `~po`, digits dropped from keys, strengths in some names, metformin IR/ER tie, three wrong joins (Ditropan, Adderall, Depo-Provera), Synjardy/XR; some combined labels stay unsplit. *Full text: archive.*
- **Label sigs still unmatched.** (2026-12-25) Estradiol rings have no label-sig row (PA, TX, OH, ME);
  the estradiol picks in GA, WA and MI do not name one form and strength; Florida's fluticasone Diskus
  and Georgia's 1% testosterone gel have no row. The estradiol tablet label describes cyclic dosing and
  our row says daily: decide which to print. `node scripts/apply-label-sigs.mjs --dry-run`.
  **Impact: low. Effort: low.**

## High

- **Expire New Mexico's dated notes on 2027-01-01.** (2026-12-23) 21 clauses say "until/through
  12/31/2026" and the app reads them as PA today. Run `node scripts/expire-dated-notes.mjs --write`
  on or after that date (a daily step in [the burndown](docs/daily-burndown.md)); if no daily run is
  happening, run it by hand. **Impact: high. Effort: low.**
  Texts checked 2026-12-24 against the [PDL effective 1/1/2027](sources/nm-medicaid-pdl-2027-01.pdf):
  all 21 are correct as the script writes them, so none needs replacement wording. Each row's Notes
  column is blank. Pages: Spravato p.24; Perseris p.44; alprazolam ER, alprazolam ODT, clorazepate and
  oxazepam p.47; ProAir RespiClick p.54; Cibinqo, generic tofacitinib (the class note), tofacitinib ER
  and Olumiant p.60; adalimumab-adbm (BI) 50 mg/mL syringe kit p.61; Xeljanz and Xeljanz XR p.65;
  Breztri p.72; Steglatro p.89; diclofenac potassium 25 mg, diclofenac SR 100 mg, etodolac ER and
  naproxen EC p.106; methocarbamol 1,000 mg p.132. Five (ProAir RespiClick and the four p.106 NSAIDs)
  will read "PA required (PDL p. N); not preferred from 1/1/2027", which repeats itself and stays true.
  HCA's PDL page listed no later list on 2026-12-24.
  Unverified: a web search summary reports an HCA FAQ that lets members already taking a
  non-preferred drug keep filling it until April 2027. The FAQ address it gives returned 404, the
  "PDL FAQs" file linked from HCA's page is about provider enrollment, and the 1/1/2027 PDL prints no
  such rule. A readable HCA FAQ, or the pharmacy help desk (PDL p.1), would settle it.
- **Kaiser rivaroxaban picks stay partial** (low; 2026-12-22, re-read 2026-12-24). The Mid-Atlantic
  list updated 12/01/2026 still prints one "rivaroxaban 1, 2" line (p.16), and p.2 says strengths of
  one drug may sit on different tiers, so the 20 mg tier is not settled. NADAC 2026 (as of 2026-12-23)
  prices generic rivaroxaban only as 2.5 mg tablets and 1 mg/mL suspension. Would settle it: Kaiser
  Mid-Atlantic pharmacy or Member Services, a list that prints strengths, or a 20 mg generic on the
  market. From [the generic-switch audit](docs/generic-switch-audit.md).
- **Illinois Medicaid potassium stays unconfirmed** (low; 2026-12-24). The HFS PDL effective
  10/20/2026 has no potassium chloride row. The HFS pharmacy handbook (P-204.2) says non-preferred
  drugs generally need prior approval, and 89 Ill. Adm. Code 140.442 lets the department decide which
  drugs outside the PDL need it; neither settles potassium chloride. Would settle it: the MEDI drug
  prior approval search (provider login) or the Drug Prior Approval hotline, 1-800-252-8942.

## Medium

- **jsdom is held at 25.0.1; `npm audit` still reports two high findings.** (2026-12-26, medium) Both are
  the parse5 denial-of-service advisory (parse5 7.0.0 to 8.1.0), reached only through jsdom, which runs in
  tests and never ships. jsdom 27.4.0 and 31.3.0 clear it, but seven tests then fail: the "Review: ..."
  buttons in `src/App.test.tsx` and the "Formulary document for ..." links in
  `src/components/StateView.test.tsx` lose the text of their `sr-only` span from the accessible name.
  jsdom 31 also needs Node 22.22 or later. Revisit when someone can find why the name changes: target
  jsdom 27.4.0 or later, then `npm audit` should report zero.

- **Texas Duplicate Therapy on the thiazide and raloxifene picks** (2026-12-24, low). The criteria
  (9/30/2026, p.10) also have thiazide-diuretic and raloxifene/HRT edits, and the Texas Medicaid
  hydrochlorothiazide and raloxifene records state neither. Settles: confirm each product on its drug
  table and decide whether the two cards read "PA for some". The estradiol cards are unconfirmed
  coverage and stay as they are.
- **Alaska Medicaid GLP-1 row name** (2026-12-24, low). The list shows "Ozempic tablet (oral
  semaglutide) 1.5, 4, 9 mg" beside Rybelsus. Settles: check the row name on PDL p.7.
- **Newer editions: New York, Pennsylvania, BCBS Tennessee** (2026-12-24, medium). The proposed record
  changes are in [newer-editions-2026-12-24.md](docs/research/newer-editions-2026-12-24.md); Illinois and
  Kaiser Mid-Atlantic are applied. New York 11/19/2026 needs a reader for its new layout, and Pennsylvania's
  bulletins start 1/4/2027. BCBS Tennessee also serves a December guide with new page numbers. A full
  `sources:archive` prunes the archived files until a record cites them.
  **Impact: high. Effort: medium.**
- **Left over from the Illinois and Kaiser editions** (2026-12-24, medium). The Illinois ADHD class
  note says PA applies under 6 and from 19, while sibling listings read "Preferred, no PA" (older than
  this edition). Not added: Kaiser "KIRSTY" (p. 32), and the Illinois rows for atomoxetine solution,
  methylphenidate ER ODT, Awiqli, Lipfendra and sitagliptin/metformin ER. Settles: read each row and
  add or correct the listing.
- **A lookup can borrow a sibling row's status** (2026-12-24, low). Pen, vial, tablet, capsule, pack
  day count and ratio strength are now matched by name. Three Illinois rows still read better than their
  own listing, because the better row names no form or differs only in release: sertraline capsule,
  bupropion SR tablets and gabapentin tablets. Not swept in other states. Settles: name the form on those
  picks, and sweep all states.
- **Two record links are dead** (2026-12-24, medium). `ma-weight` cites MassHealth form id=11559, which
  returns 0 bytes (the current form is id=11819), and `il-osteoporosis` cites a Molina Illinois IV
  bisphosphonate criteria PDF that returns 404. Settles: re-cite from the current documents.
- **Unsourced "commonly" lines in other guidance classes** (2026-12-24, medium). About 30 lines in 17
  classes whose links load, some with a number and no payer. Settles: source each line or drop it.
- **Partial rows left by the 2026-12-24 High pass** (low). DC and Georgia Medicaid hydralazine: neither
  PDL lists it; the plan's covered-drug lookup or a rule for unlisted drugs would settle PA status.
  Kaiser Mid-Atlantic hydralazine in DC carries an "MB" mark with no dosage form (p.17). New York and
  Pennsylvania Medicaid still read "coverage not confirmed" for polyethylene glycol; the unlisted-drug
  rules used for potassium may settle it.
- **HFS Perseris is preferred but its criteria mention a non-preferred product.** (2026-12-23, low) `il-antipsychotics` / `il-medicaid` / `antipsychotic-lai`: check the criteria source and drop the sentence if it applies to other products. **Impact: low. Effort: low.**
- **Some Aetna Illinois references are still labelled July 2026.** (2026-12-23) Menopause, NSAIDs,
  inhalers, ACE, diabetes, SSRI and constipation guides cite the file `sources/` now holds as the
  November edition. Check their page numbers against November, then relabel. **Impact: low. Effort: low.**
- **Constipation guide follow-ups** (2026-12-23, low). Read Highmark's GI drug-search pages (its 3 cells are unread); add `pa-guidance.json` entries for the three constipation classes.
- **(low, 2026-12-22) Tab build-out leftovers** Open: (9) confirm California's standard PA form link in a browser; measure By state at 375px and compact "Plans in our data" if still long. **Impact: low. Effort: low.** *Full text: archive.*
- **Aetna VA JSON has contradictory NDC coverage** (low; 2026-12-23) Version 38 (effective 2026-12-01) still files NDCs 33342058607 and 33342058507 as Preferred with a quantity limit and as State PDL Non-Preferred without one. The reader reads the rest of the file and sends the rows holding those NDCs to review. Needs an edition from Aetna or Formulary Navigator that gives each NDC one reading. See data-sources.md. *Full text: archive.*
- **Unsettled barrier notes left as alternatives** (2026-12-23, low). 289 listings whose wording says
  "may apply", "contingent", depends on plan design or is otherwise open; reasons are grouped in
  `src/lib/alternativeBarriers.reviewed.txt`. Settle the Arkansas "may apply" and Washington
  "contingent" keys first. **Impact: low. Effort: medium.**
- **Four Nebraska CL picks left partial.** (2026-12-22; three settled 2026-12-23) Testim and both
  HIV picks carry a diagnosis requirement and the vancomycin capsule prints no criteria at all. Read:
  the December PDL, the claim limitations file (12/1/2026), the PA process and PDL guideline sheets,
  the claims submission manual and 471 NAC 16. None says whether the diagnosis goes on the claim or
  in a request, or what CL asks of vancomycin. **Impact: low. Effort: low.**
- **Illinois HFS reader — extraction DONE 2026-12-01; form/policy validation OPEN.** 5,771 rows, reviewed floor 4,617. Resolve publisher dosage-form codes and age/diagnosis exceptions before promoting claim verdicts; all rows currently require policy review. No clinical edits or new acceptances.
- **Audit queues after the reader fixes** (medium; 2026-11-29) The brand-preferred matcher is fixed; review the remaining Ohio Medicaid findings (104 unresolved) and the Texas Medicaid queue. *Full text: archive.*
- **UI acceptance gate before further states** (high; 2026-12-24) Alternatives that need sign-off, the
  brand-required candidates, the two-drug listings with one shared rule and the worksheet branches were
  handled 2026-12-24. The alternatives' notes and the other brand flags were not re-read against
  their pages. Left:
  (1) Row-audit queues. The latest reports on disk (2026-12-22/23, 28 jurisdictions) hold 1,938 flag
  mismatches, 2,564 not found, 14,264 ambiguous, 1,436 skipped and 75 age-qualified checks. Virginia and
  Illinois have their own items above. Settles: read one state's rows at a time, or make one reader or matcher fix
  per class of finding.
  (2) BCBS Illinois commercial files Evenity and the denosumab biosimilars as `pa`; its list prints
  neither. Settles: the plan's medical policy, else "coverage not confirmed".
  (3) 39 listings still name two drugs: combination products and "X and the other biosimilars (...)"
  descriptions. Settles: decide whether the second kind expands to one listing per biosimilar.
  (4) Exports at each device size need a browser pass; staff acceptance is its own item above.
  *Full text: archive.*
- **Part D PUF fetcher: parked by the owner.** (2026-12-24; parked 2026-12-25, low) Both CMS releases (monthly and
  quarterly) sit behind a
  [use agreement](https://data.cms.gov/sites/default/files/2023-10/4eeb19e1-525b-4a4e-9766-b33ff084fc5c/AGREEMENT-FOR-USE.pdf)
  that a person has to accept, so no release file was downloaded and no code written. The documented
  layout has tier, PA, step and quantity limit per RxCUI per plan, with no criteria text. The owner chose to skip Part D
  for now, so do not ask again; if it is reopened, the owner reads and accepts the agreement, then fetch
  the monthly file (2.29 GB zip, formulary members only). **Impact: high. Effort: medium.**
- **QHP fetcher: what its first reports left.** (2026-12-24, low) `scripts/fetch-qhp.mjs` and
  `qhp-report.mjs` read Marketplace JSON (REFRESH.md). Ohio's one dapagliflozin tier "contradiction" is
  two plan-PDF rows under one RxCUI, so the matcher needs the ingredient salt or an accepted entry;
  Florida (406 MB) was not run; step therapy is never set true in Tennessee's file and Michigan's sends
  no flags, so both read "not reported". **Impact: low. Effort: low.**
- **Pilot ophthalmic cyclosporine in Washington; deepen existing PA-heavy drugs.** One WA payer's ophthalmic cyclosporine criteria, then deepen WA incretin, lisdexamfetamine and dupilumab entries. [Ranked evidence](docs/research/pa-design/medications.md). Proposed 2026-11-11; not in the scheduled burndown. *Full text: archive.*
- **Drug-aware ICD-10 for every class** (medium). `icd10For(classId, drug)` with DRUG_ICD10 now
  covers JAK, IL-17/23, TNF and antipsychotics (test-enforced for the biologic classes); extend
  the test to any class whose agents have different labeled indications. Added 2026-10-22.
- **Per-indication sigs in the UI** (medium). Label sigs now spell out several indications in one
  string (upadacitinib, ustekinumab, tofacitinib); a diagnosis chosen in the PA builder could
  select the matching branch. Added 2026-10-22.
- **PA request builder, phase 2: plan-specific criteria per drug.** (2026-10-21) Schema and UI shipped; filling per-plan `criteria` on `paRequired` items is data work queued in [the burndown](docs/daily-burndown.md). **Impact: high. Effort: medium per topic.** *Full text: archive.*
- **PA request: ICD-10 label-mismatch warning.** (2026-10-21) The per-class suggestion list
  shipped; still open: warn when a typed code doesn't match the drug's labeled indication. A short
  curated code list per class (e.g. asthma J45.x, COPD J44.x, T2D E11.x) instead of free text;
  warn when the code doesn't match the drug's labeled indication. **Impact: high. Effort: low.**
- **UAT harness → CI.** (2026-10-21) `scripts/uat-interactions.js` runs in-page by hand. Wire a
  headless run (Playwright, after the advisory sweep the dependency rule requires) that fails on
  a budget in `uat/interaction_budgets.json`. **Impact: medium. Effort: low-medium.**
- **PA-drafting MVP — MassHealth inhalers (Phase 1 of `docs/research/pa-drafting/README.md`).** A "Draft the PA form" button for `ma-inhalers` that fills the MassHealth AcroForm client-side with pdf-lib ([spec](docs/research/pa-drafting/README.md)). **Impact: high. Effort: medium.** *Full text: archive.*
- **Verify 211 CMR 52.00 (eff. 2026-06-05) against the MA commercial cells before trusting or extending them.** The amended DOI rules may remove PA for asthma at fully insured carriers, which would affect MA commercial cells and PA-drafting Phase 2. One per-carrier check settles it ([notes §4.2](docs/research/pa-drafting/notes/payer-regulatory-landscape.md)). *Full text: archive.*
- **Dosing-caveat field for clinically sharp renal/hepatic/age cutoffs.** A short sourced flag (e.g. "Avoid if eGFR <30") on `PreferredAgent`, from FDA labels, starting with osteoporosis. Not a dose calculator. **Impact: medium. Effort: medium.** *Full text: archive.*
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
  [Plan §4](docs/archive/expansion-plan-2026-11.md). Added 2026-11-22.
- **PA improvements** (medium): criteria-coverage metric per state, per-state step-therapy override
  law in the PA letter (fully insured only), decision clocks per payer type on the worksheet, CMS-0057-F
  public PA metrics per payer (medical items only), ePA channel per payer, gold-card rules, watch
  CMS-0062-P (drug PA via NCPDP from 2027-10-01 if finalised). [Plan §5](docs/archive/expansion-plan-2026-11.md). Added 2026-11-22.
- **Manufacturer facts lane** (medium): labeler and parent (openFDA NDC, Orange Book, EDGAR), recalls,
  warning letters, shortages, Open Payments, patent/exclusivity; company-level ad spend from 10-K only.
  Facts, no trust score. [Plan §6](docs/archive/expansion-plan-2026-11.md). Added 2026-11-22.
- **Evidence lane per class** (medium): 3-5 cited bullets from AHRQ, DERP, state P&T packets, VA/DoD,
  ICER, Cochrane and specialty guidelines, Sonnet-written and Sonnet-fact-checked.
  [Plan §7](docs/archive/expansion-plan-2026-11.md). Added 2026-11-22.
- **MCP servers** (medium): our own read-only `firstpassrx` MCP first, then QHP formulary, Part D PUF
  and a reference MCP (RxNorm, openFDA, DailyMed, NADAC, Open Payments). None exists for payer tiers or
  PA today. [Plan §9](docs/archive/expansion-plan-2026-11.md), [source map](docs/generated/data-sources-map.html). Added 2026-11-22.
- **Human confirmations left by the common-drug run (2026-11-08 to 11-21, PR #33)** (medium) Source or plan-call checks for OH, GA, NC, TN, MI, IL, NY and TX cells (mostly BPH tadalafil, PPIs, famotidine, vancomycin); the cells say partial where it matters. *Full text: archive.*
- **Design ideas from the 2026-10-21 competitor scan** Verdict chip on each result, "try first" step ladder, pinned plans, one plan-or-drug search box, tier chip with words, price with "as of" date. No dashboards, accounts or PA tracking. *Full text: archive.*
- **Grouped plan picker once a state passes ~8 plans.** (2026-10-21) `<optgroup>` by market
  segment (Medicaid / Commercial / Medicare Part D) in `#plan-select`. Cheap; do it with the first
  state that crosses 8.
- **Next topics by 2026 PA signal** (Haiku research 2026-10-21) ADHD, statins/PCSK9, obesity GLP-1, migraine, testosterone and lenacapavir topics exist. Left: buprenorphine (Sublocade/Brixadi, MOUD) and contraception. *Full text: archive.*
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
- **Document a stable JSON API contract for EHR/CDS integration.** A versioned schema doc for the static formulary JSON (stable vs guide-scoped fields). **Impact: medium. Effort: low.** *Full text: archive.*
- **PR #6 review nitpicks, deferred rather than blocking merge.** `aria-controls` and focus on the state/topic tablists, shared roving-tabindex and `EmptyState` helpers, Illinois concurrent-NSAID criterion, `state=`/`topic=` URL params. *Full text: archive.*
- **Dosage/strength as a first-class field.** Let a record carry several strengths with their own sig, price and PA rule, keyed on `(name, strength)`; fold in `goodRxParams` structured fields. Cash lookup already takes the pick's strength. *Full text: archive.*
- **Recommended-dosage data is unsourced standard-of-care, not cited (flagged in the 2026-07-09 validation run).** Doses are standard-of-care, not read from payer sources. Give the dose its own provenance, capture titration/renal limits and add a "confirm against labeling" note. Medium. *Full text: archive.*
- **Wire `trace` + `build:map` into CI / a pre-commit.** `npm run trace` (static provenance) should
  gate commits so a line item without a resolvable source fails loud; `build:map` should regenerate
  and assert `docs/formulary-map.md` matches the data (generated output must commit with its source).
  `trace:live` is too network-flaky for CI — run it on a schedule instead.
- **Freshness badge** that turns amber when a cell's `lastReviewed` is > 90 days old (formularies
  change quarterly).
- **Print / hand-out view** of a plan's full preferred grid for a clinic binder or the patient.
- **Quantity limits** as a first-class field (the formularies carry QL codes alongside PA/ST).
- **Surface the strength/dose in the open answer** (Expert): the patient-first refactor moved the
  strength (e.g. "90 mcg") and clinical sig behind the "Prescription text for clinician" `<details>`.
  That is the one load-bearing number a prescriber needs every time — show it as a quiet line in the
  open answer (docs/runbooks/design.md "one surface serves patients and prescribers"), without bringing back the rest of the jargon.
- **Inhaler Spacer & Technique instructions** (Patient/Newbie): Show simple device-specific instructions
  (MDI vs. DPI technique) based on the preferred agent's delivery type (e.g. HFA inhalers benefit from
  spacers and slow deep breathing, while dry-powder inhalers need a fast, forceful breath).
- **Insurance Card Helper (Payer finder)** (Newbie): Add a mini-guide explaining how patients can locate
  their plan, PBM, RxBIN, and RxGroup on their physical insurance card to select the correct plan.
- **PA appeal as a payer's own pre-filled PDF form.** Some plans require their own appeal form; needs per-payer templates and pdf-lib, sharing plumbing with the PA-drafting item ([docs/research/pa-drafting](docs/research/pa-drafting/)). *Full text: archive.*
- **Dynamic per-medication PA generation — stacked per drug, dosage-aware.** (User ask, 2026-08-24.) A draft generator per `paRequired` drug, parameterized by the chosen strength and quantity; check per class whether strength changes the form or criteria. *Full text: archive.*
- **(medium) New candidate — perioperative/pre-post-surgery heart & lung medication management, starting with New York — asked by the user 2026-09-07, not yet scoped.** Asked by the user 2026-09-07, not scoped: perioperative beta-blockers, statins, anticoagulant bridging, pulmonary optimization. First check there is a real coverage/PA story here. *Full text: archive.*
- **[Medium] Freshness re-check due for NY guides + oldest guides (surfaced 2026-09-24 web pass).** Diff the NY Medicaid cells against the current NYRx PDL revision; `md-menopause` and `va-diabetes` passed the 90-day mark on 2026-09-25. *Full text: archive.*

## Low

Parked Low entries are in [the archive](docs/logs/backlog-archive.md). Add new ones here.

- **`storeDownload` leaves unnamed files in `sources/`.** (2026-12-23, low) When an id moves to another file (new bytes matching another id's file, or a move off a hash-suffixed name) the old file stays. Six such files were removed on 2026-12-24. Add a check that lists files no id names. **Impact: low. Effort: low.**
