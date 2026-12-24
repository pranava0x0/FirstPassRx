# Newer source editions: what would change (2026-12-24)

Illinois and Kaiser Mid-Atlantic were applied to the records on 2026-12-24. New York and Pennsylvania are still proposals. The editions are archived in `sources/`.

The tables below are the report as first written; the "Applied" note under Illinois and Kaiser says what the records now carry. The editions not yet applied are archived under URLs that no record cites (same-URL reissues carry an `#edition-YYYY-MM-DD` suffix), so a full `npm run sources:archive` prunes their manifest entries until records cite them.

Order of work for the record writer: Illinois and Kaiser are in force now, New York needs a reader change first, and the Pennsylvania bulletins start 1/4/2027.

### Illinois HFS PDL, 10/20/2026 (`sources/il-hfs-pdl-2026-10-20.pdf`; cited edition 7/1/2026)

**Applied 2026-12-24.** Every row in the two tables below is in the records, checked on the new edition's pages. Products the edition no longer prints now read "coverage is not confirmed", whether they were preferred or not. Beyond the tables: the TNF pick is Simlandi (adalimumab-ryvk, p. 142); brand Lantus is no longer preferred over the glargine-yfgn pen, so the brand-over-generic flag is off; Enbrel, Cimzia and Rinvoq carry `planPreferred`. New rows left off the records: atomoxetine solution (preferred), methylphenidate ER ODT, Awiqli (p. 25), Lipfendra (p. 29) and sitagliptin/metformin ER (not preferred).

Single-state audit on IL, old then new: 5,696 checks both times; FLAG_MISMATCH 62 and 62, NOT_FOUND 200 to 203 (degludec, Repatha Pushtronex, levamlodipine). Most `il-medicaid` checks come back AMBIGUOUS in both runs, so the changes below come from comparing extracted rows, then matching them to records. All records are `payerId: il-medicaid`; id is guide / class / item.

| Record | Old | New | Page | Quote (new edition) | Kind |
|---|---|---|---|---|---|
| il-immunology / tnf-inhibitor / preferredAgent adalimumab-adbm 40 mg | Preferred with PA | Not preferred at 40 mg; only the 10 mg/0.2 mL syringe stays preferred with PA | 142 | "ADALIMUMAB-ADBM PSKT NON_PREFERRED"; "ADALIMUMAB-ADBM AJKT NON_PREFERRED". Candidates: "SIMLANDI 1-PEN KIT AJKT PREFERRED_WITH_PA", "HADLIMA SOSY PREFERRED_WITH_PA" | status |
| il-immunology / tnf-inhibitor / Hadlima | not preferred, PA | preferred with PA | 142 | "HADLIMA PUSHTOUCH SOAJ PREFERRED_WITH_PA" | status |
| il-immunology / il17-il23 / Tremfya | not preferred, PA | preferred with PA | 61 | "TREMFYA PEN SOAJ PREFERRED_WITH_PA" | status |
| il-immunology / il17-il23 / Skyrizi | not preferred, PA | preferred with PA | 61 | "SKYRIZI PEN SOAJ PREFERRED_WITH_PA" | status |
| il-dermatology / ad-biologic / Ebglyss | not preferred, PA | preferred with PA | 11 | "EBGLYSS SOAJ PREFERRED_WITH_PA" | status |
| il-adhd / stimulant-mph / dexmethylphenidate ER capsule | not preferred, PA | preferred (the under-6 and 19-plus ADHD PA still applies) | 3 | "DEXMETHYLPHENIDATE HYDROCHLORIDE ER CP24 PREFERRED" | status |
| il-diabetes / insulin / Semglee and glargine-yfgn | all not preferred | glargine-yfgn pen preferred; its vial and Semglee stay not preferred (split the item) | 24 | "INSULIN GLARGINE-YFGN SOPN PREFERRED"; "SEMGLEE SOPN NON_PREFERRED" | status |
| il-diabetes / insulin / alternative insulin degludec | preferred, no PA | not listed | old 26 | old: "INSULIN DEGLUDEC FLEXTOUCH SOPN PREFERRED"; no degludec generic row in the new file | status (delisted) |
| il-diabetes / insulin / Tresiba | reason says generic degludec is preferred | still not preferred; drop that clause | 25 | "TRESIBA FLEXTOUCH SOPN NON_PREFERRED" | wording |
| il-diabetes / insulin / alternative Levemir | preferred, no PA | not listed | old 26 | old: "LEVEMIR SOLN PREFERRED"; no Levemir row in the new file | status (delisted) |
| il-diabetes / insulin / alternative Humulin R U-500 | vial and KwikPen | KwikPen only | 25 | "HUMULIN R U-500 KWIKPEN SOPN PREFERRED" | wording |
| il-inhalers / icslaba / alternative AirDuo | 55/14, 113/14, 232/14 preferred | only 55/14 listed | 9 | "AIRDUO RESPICLICK 55/14 AEPB PREFERRED" | status (two strengths) |
| il-oral-steroids / alternative dexamethasone dose packs (6, 10, 13 day) | preferred | only the 6-day pack listed | 56 | "DEXAMETHASONE 6-DAY THERAPY PACK TBPK PREFERRED" | status (two packs) |
| il-oral-steroids / TaperDex 6, 7, 12 day | not preferred | only 6-day listed, still not preferred | 56 | "TAPERDEX 6-DAY TBPK NON_PREFERRED" | wording |
| il-weight / aom-glp1 (tier, preferredRestriction, verificationNote) | "Not listed on PDL", no stated exclusion | Wegovy and Zepbound listed, not preferred, limited to MACE/MASH and OSA; weight loss excluded | 36 | "*Wegovy covered for MACE & MASH only."; "*Zepbound covered for OSA only."; "*Wegovy and Zepbound will not be covered for" / "weight loss alone." | status (explicit exclusion) |
| il-mra / aldosterone-antagonist / Kerendia | one preferred-with-PA row and one not-preferred row | one row, preferred with PA | 71 | "KERENDIA TABS PREFERRED_WITH_PA" | wording |

Non-preferred items the new edition no longer prints, so "listed as not preferred (p. N)" can no longer be cited (PA rule for an unlisted product needs a read before changing status):

| Record item | Old page | Old row (quote) |
|---|---|---|
| il-adhd / stimulant-mph / Aptensio XR | 3 | "APTENSIO XR CP24 NON_PREFERRED" |
| il-antidepressants / bupropion / Forfivo XL | 22 | "FORFIVO XL TB24 NON_PREFERRED" |
| il-oab / Vesicare, Vesicare LS | 149 | "VESICARE TABS NON_PREFERRED"; "VESICARE LS SUSP NON_PREFERRED" |
| il-hypertension / ccb / levamlodipine | 48 | "LEVAMLODIPINE TABS NON_PREFERRED" |
| il-hypertension / arb / Micardis (plain tablet) | 46 | "MICARDIS TABS NON_PREFERRED" |
| il-thyroid / Ermeza | 144 | "ERMEZA SOLN NON_PREFERRED" |
| il-lipids / pcsk9 / Repatha Pushtronex | 30 | "REPATHA PUSHTRONEX SYSTEM SOCT NON_PREFERRED" |
| il-nsaids / fenoprofen item (Nalfon brand and tablet rows gone; capsule and Fenopron remain) | 4 | "NALFON CAPS NON_PREFERRED" |
| il-migraine / triptan / Frova brand (generic frovatriptan stays not preferred, p.125) | 129 | "FROVA TABS NON_PREFERRED" |

Every other IL record citing this PDL needs only the edition date, URL and page numbers (150 pages to 146).

### Kaiser Permanente Mid-Atlantic Marketplace Formulary, 12/01/2026 (`sources/kpmidatlantic-marketplace-2026-12-01.pdf`; cited 10/06/2026)

**Applied 2026-12-24.** Every row in the table below is in the records. The same pass found errors that were already there on 10/06/2026 and fixed them in `md-` and `dc-`: Humalog Mix 50/50 and the aspart protamine FlexPen were listed as needing PA (p. 32 prints none); Crinone was an open alternative (p. 33 prints "PA, HC"); the brand "DICLOFENAC 3" line was recorded as not on the list (p. 19); dapagliflozin read Tier 3 (p. 32 prints "1, 3"); and four verification notes named the wrong page (ICS/LABA, LAMA, ACE, NSAID). Still open: "KIRSTY 2" (p. 32, no PA) is on neither insulin record.

The project reader returns 0 rows on this edition as it stands (the table is narrower than its `width > 490` rule in `extract_kaiser_pdf`; MD audit SKIPPED 4 to 478). With that one number set to 440 in a scratch copy it reads 1,844 rows, and on the cited edition gives the same 1,841 rows as before. The audits below use that scratch patch; the repo script is unchanged. MD and DC: 74 guides, 179 `kpmidatlantic` records. Ids are guide / class / item; `md-` and `dc-` both apply.

| Record | Old | New | Page | Quote | Kind |
|---|---|---|---|---|---|
| md-, dc-diabetes / insulin / paRequired insulin aspart | Tier 3, PA | Tier 3, no PA flag | 32 | "INSULIN ASPART 3" (old "INSULIN ASPART 3 PA") | status |
| md-, dc-diabetes / insulin / paRequired insulin degludec | Tier 2, PA | Tier 2, no PA flag | 32 | "INSULIN DEGLUDEC 2" (old "INSULIN DEGLUDEC 2 PA") | status |
| md-, dc-diabetes / insulin / paRequired Humalog | Tier 2/3, PA | Tier 3, PA | 32 | "HUMALOG 3 PA" | wording (tier in reason) |
| md-, dc-weight / aom-oral / paRequired Qsymia | non-formulary | listed, Tier 2, HC | 22 | "QSYMIA 2 HC" | status |
| md-, dc-sleep-anxiety / z-drug / alternative ramelteon | "Tier 3; QL" | Tiers 1, 3; QL | 22 | "ramelteon 1, 3 QL" | wording (tier) |

The insulin verificationNote should be updated with the insulin rows. No record change: `clonidine hcl 1, 2 PA` (p. 17) is the blood-pressure line; the ADHD line stays "clonidine hcl (adhd) 3" (p. 22). The new "roflumilast 1" (p. 39) is the respiratory tablet, not Zoryve cream. New brand listings (OxyContin, Hysingla ER, Tarceva, Tracleer) match no record. All 179 records need the new date and, where moved, page numbers.

### NY NYRx Clinical Criteria and Coverage Guide, 11/19/2026 (`sources/ny-medicaid-coverage-guide-2026-11-19.pdf`; cited: Preferred Drug List revised 10/22/2026)

The project reader cannot read the new layout: `NYRx page 7: 1 header rows but 0 tables`, so the audit on it only skips (`SKIPPED` 2 before, 739 after) and proves nothing. It needs a reader change before these records can move to this edition. I compared the two editions with a throwaway column parser: 1,530 drug rows in each, four preferred/non-preferred flips, two delistings. 37 guides and 89 `ny-medicaid` records cite this URL. Coverage-column text was compared by script and only spot-read.

| Record (guide / payer / class / item) | Old | New | Page | Quote | Kind |
|---|---|---|---|---|---|
| ny-adhd / ny-medicaid / stimulant-amph / paRequired lisdexamfetamine capsule | PA required (not preferred) | preferred; move out of paRequired | 31 (preferred column) | "lisdexamfetamine capsule (gen Vyvanse®)" | status |
| ny-adhd / ny-medicaid / stimulant-amph / Vyvanse capsule note, verificationNote | brand preferred under Brand Less Than Generic; generic needs PA | brand still preferred; removed from that program | 31, 101 | "Vyvanse® capsule DO"; "Carbatrol® and Vyvanse® capsule will be REMOVED from the program." | wording (reason changes) |
| ny-immunology / ny-medicaid / tnf-inhibitor / paRequired Idacio | listed as not preferred (p. 46) | not listed | old 47 | old: "Idacio ®"; no Idacio in the new file | status (delisted) |
| ny-nsaids / ny-medicaid / nsaid-oral / alternative diclofenac sodium note | says diclofenac potassium is non-preferred | potassium tablet preferred; only the 25 mg and Cambia generic stay non-preferred | 7 | "diclofenac potassium tablet" (preferred column); "diclofenac potassium 25 mg" (non-preferred) | wording (the paRequired 25 mg item is unchanged) |

Two other flips touch no record: valsartan/amlodipine/HCTZ preferred to non-preferred (p. 17), carbamazepine ER capsule non-preferred to preferred (p. 23). Qudexy XR brand is no longer listed. "PA is required for all drugs in this class" is gone from the PDE-5 for PAH class (p. 20). Wegovy and Zepbound criteria are word-for-word the same in substance, now at pp. 96 and 98 (old p. 75). PTH analog criteria likewise, p. 95 (old p. 74). All 89 records need the new title, date and page numbers.

### PA DHS bulletins effective 1/4/2027 (compared by text against the 2026 bulletins the records cite; all records `payerId: pa-medicaid`)

Do not apply before 1/4/2027. Files: `sources/pa-guidance-5b600bcdf5368204.pdf` (bone, already archived), `sources/pa-medicaid-pa-criteria-glp1-2027-01-04.pdf`, `sources/pa-medicaid-pa-criteria-obesity-2027-01-04.pdf`.

| Record (guide / class / item) | Old | New | Page | Quote | Kind |
|---|---|---|---|---|---|
| pa-osteoporosis / anabolic / preferredCriteria and each paRequired criteria, "ONE of" line | "T-score -3.5 or below; T-score -2.5 or below with fragility fracture; multiple vertebral fractures; or bisphosphonate failure, contraindication, or intolerance" | very high fracture risk per national guidelines, or bisphosphonate failure, contraindication or intolerance | bone 3 | "very high risk of fracture based on current national treatment guidelines for the diagnosis and management of osteoporosis" | status (criteria) |
| pa-osteoporosis / anabolic / contraindication line | "Forteo or Tymlos: no Paget's disease..." | Bonsity, Forteo, Tymlos | bone 4 | "For Bonsity (teriparatide), Forteo (teriparatide), and Tymlos (abaloparatide), does not have any of the following:" | status (criteria) |
| pa-osteoporosis / rankl-inhibitor / preferredCriteria, step line | fail or cannot take the preferred Bone Density Regulators | denosumab 60 mg: fail or cannot take bisphosphonates; non-preferred 60 mg also fails the preferred denosumab | bone 5 | "Has a documented history of therapeutic failure1 of or a contraindication or an intolerance to bisphosphonates," | status (criteria) |
| pa-osteoporosis / rankl-inhibitor / preferredCriteria, high-risk line | T-score and fracture definition | same substance, rewritten footnote | bone 5 | "Is at high risk of fracture,2" | wording |
| pa-osteoporosis / serm | | criteria unchanged | | | date only |
| pa-diabetes / glp1 / preferredCriteria diagnosis line | diabetes, or antidiabetic fill in 120 days | unchanged | glp1 4 | "GLP-1 Receptor Agonists must be prior authorized" | date only |
| pa-diabetes / glp1 / non-preferred items (Exenatide, Liraglutide, Mounjaro) | no step criteria on the items | diabetes: diagnosis plus failure of the preferred GLP-1s at maximum dose | glp1 4 | "to the maximum dose of the preferred GLP-1 Receptor Agonists" | status (criteria) |
| pa-diabetes / glp1 / Wegovy, Zepbound, Ozempic tablet or Rybelsus, Trulicity, Victoza | Wegovy and Zepbound listed as PA for labeled uses other than weight; Victoza and Rybelsus preferred | preferred for covered diagnoses: Zepbound KwikPen; Ozempic pen and tablet; Wegovy pen and tablet; Trulicity stays. Victoza is not named | glp1 2 | "Zepbound KwikPen will be the preferred tirzepatide product for all covered diagnoses." | status; confirm against the 2027 Statewide PDL, which is not one of the four editions |
| pa-weight / aom-glp1 | weight loss excluded | unchanged | glp1 4 | "GLP-1 Receptor Agonists are not covered for the treatment of overweight or obesity." | date only |
| pa-weight / aom-oral / each paRequired "If non-preferred" line | preferred agents "approved for the diagnosis" | "approved or medically accepted for the beneficiary's age and diagnosis or indication" | obesity 5 | "age and diagnosis or indication" | wording |

## Seen along the way (outside this task)

- Dead record link: Molina `Intravenous-Bisphosphonates-C16790-A.pdf` returns 404 to curl with a browser User-Agent and to Node fetch. Cited by `il-osteoporosis` / `molina-il` / `iv-bisphosphonate`.
- Readers to fix: `extract_nyrx_pdf` cannot read the 11/19/2026 NY layout; `extract_kaiser_pdf` needs its `width > 490` rule lowered for the 12/01/2026 Kaiser file (`scripts/source_rows.py`).
