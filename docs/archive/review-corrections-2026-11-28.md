# Route and indication corrections — November 28, 2026

PR #38's three review findings were checked against the cited payer listings and official
product labels. A whole-dataset search found one additional BPH alternative with the same
indication error. Coverage listing alone does not make a drug an alternative for this guide.

| Cell | Correction | Evidence |
|---|---|---|
| AL antibiotics / BCBS Medicare / macrolide | Remove erythromycin solution 2%; retain the separate oral tablet/capsule alternative | Blue Advantage printed p. 6; [DailyMed erythromycin solution](https://dailymed.nlm.nih.gov/dailymed/drugInfo.cfm?setid=21b64a3f-2c95-1c1a-e063-6294a90a0ea0), topical route |
| DC oral steroids / AmeriHealth Caritas | Remove Medpura brand; retain hydrocortisone oral tablet | Formulary PDF p. 132; [Medpura label](https://dailymed.nlm.nih.gov/dailymed/fda/fdaDrugXsl.cfm?setid=fa956b6a-1712-4f7a-9490-11866dcd17c8&type=display), external-use cream |
| MA BPH / Harvard Pilgrim | Remove 10/20 mg ED strengths; retain 5 mg pick and quantity barrier | PDL p. 109; [tadalafil label](https://dailymed.nlm.nih.gov/dailymed/drugInfo.cfm?setid=abcb2cda-9b3f-45f6-ad5f-c2370b0dd114), sections 2.3–2.4 |
| NC BPH / BCBS NC | Remove explicitly PAH-labeled Adcirca 20 mg alternative; retain 5 mg pick and 2.5 mg alternative | Existing row explicitly names PAH; same BPH label |

The tadalafil label permits renal-adjusted starting dosing; this correction does not prohibit
all 2.5 mg BPH listings. Removing an inappropriate alternative asserts no coverage exclusion.

The reviewed edits are recorded in `scripts/data/review-fixes-2026-11-28.json`, applied once
with `node scripts/apply-cell-fixes.mjs`. Exact-name removals intentionally report unmatched
items on a second apply. The recurring guard is `src/lib/formulary.test.ts`: it checks product
route/indication across every guide without freezing the guide inventory or generated files.

## Follow-up review findings

Two later reviews found the same listing-versus-clinical-use error in additional products.
A whole-dataset sweep reviewed 35 candidate strings: 32 doxycycline alternatives, two
bumetanide oral-solution claims, and one valid TX entry whose oral solution is furosemide.
The TX entry was deliberately retained. Applied 34 exact-name fixes with zero unmatched rows.

- Removed bumetanide oral-solution wording in BCBS MA and Kaiser CA, retaining their listed
  tablets. The [reviewed solution label](https://dailymed.nlm.nih.gov/dailymed/drugInfo.cfm?setid=4a9229c8-89ba-423e-8e36-f56bc329ed38)
  specifies IV/IM administration. No injectable product was offered as a substitute for the tablets.
- Removed 20 mg doxycycline from 32 infection-guide alternatives across 17 jurisdictions;
  retained each separately listed 50/75/100/150 mg product or suspension. Alternatives containing
  only 20 mg were removed. The [20 mg label](https://dailymed.nlm.nih.gov/dailymed/drugInfo.cfm?setid=49f82130-6f8a-412c-b625-e75906e74675)
  is for adjunctive periodontal treatment; its exposure is below antimicrobial levels.
  These removals assert no payer exclusion. Existing plan capture dates and valid products remain.

Exact edits and rationale: `scripts/data/review-fixes-route-dose-2026-11-28.json`, applied with
`scripts/apply-cell-fixes.mjs`. All-guide route/indication guards reject a recurrence without
freezing the number or order of guides. Regenerated guide chunks, medication catalog, SEO,
priority output and source registry; explicitly reviewed new/resolved cash-gap identities.

## Clinical review pass

A second review read all 204 new AL/DC/MA cells and checked about 135 rows against the archived
plan documents. Tier, PA and column reads matched the documents in every checked row but one
(bumetanide). The rest are cases where a correct read was presented as something it is not.

| Cell | Correction | Evidence |
|---|---|---|
| AL, DC, MD acid reflux / PPI; MA acid reflux / BCBSMA P-CAB | Remove ten H. pylori combination kits from the alternatives | Each plan prints them under a separate H. pylori or ulcer-combination heading (AL PDL p. 18, CareFirst p. 134, BCBSMA p. 131); they are antibiotic regimens |
| DC acid reflux / Kaiser Mid-Atlantic / P-CAB | Mark no covered option | Formulary p. 2: products not found are non-formulary; the Maryland record of the same document already said so |
| AL acid reflux / BCBS AL commercial / P-CAB | Tier "Not listed in this document", restriction "coverage not confirmed" | No vonoprazan line in the PDF; the card had fallen back to "covered" |
| MA acid reflux / Tufts, Harvard Pilgrim / PPI and H2 blocker; DC BPH / DC Medicaid / tadalafil | Restriction "coverage not confirmed" | Tufts pp. 96-97 and Harvard Pilgrim p. 104 print only packets, suspensions and dissolving tablets; DC PDL lists tadalafil only under PAH (p. 60) and excludes ED drugs (p. 6) |
| AL antibiotics / AL Medicaid / UTI | Pick is nitrofurantoin monohydrate/macrocrystals 100 mg twice daily; macrocrystals becomes an alternative; PA item renamed brand Macrobid | PDL p. 6, Preferred Generic row "nitrofurantoin and nitrofurantoin macrocrystals" with Macrobid in the PA column |
| MA loop diuretics / BCBSMA; CA loop diuretics / Kaiser | Drop "oral solution" from bumetanide | BCBSMA p. 87 "soln .25mg/ml" is the injection concentration; no oral bumetanide solution is marketed. The Kaiser row was changed on the same ground without re-reading its source |
| AL BPH / AL Medicaid; OH BPH / OH Medicaid | Remove prazosin from BPH alternatives | AL PDL p. 10 lists it under cardiovascular alpha blockers; no BPH indication |
| MA oral steroids / BCBSMA | Remove deflazacort from alternatives, keep the PA entry | pp. 75-76: PA and quantity limit; the row sat on both sides |
| MA acid reflux / MassHealth / PPI | Move Prevacid SoluTab to alternatives | MHDL p. 69: PA only above 1 unit a day; brand preferred |
| AL loop diuretics / BCBS AL commercial | Note that Furoscix ReadyFlow is subcutaneous | PDF p. 58; sibling Furoscix kit and Lasix ONYU rows are PA |
| Seven AL/MA UTI cells | Note methenamine is prevention only | Label |
| Six AL/DC/MA 5-ARI cells | Note dutasteride-tamsulosin already contains tamsulosin | Label |

One reported finding was rejected: ranitidine tablets are a valid alternative again. FDA approved a
reformulated 150 mg and 300 mg tablet on [November 24, 2025](https://www.fda.gov/drugs/drug-safety-and-availability/fda-approves-reformulated-ranitidine-following-comprehensive-safety-review).

The edits are in `scripts/data/review-fixes-2026-11-28-clinical.json`. Findings left open
(directions that come from the shared label table, doxycycline 20 mg in 31 cells, process notes
shown to users, and three code findings) are listed in `issues.md` and `backlog.md`.
The subsequent whole-dataset correction above resolves doxycycline 20 mg in 32 cells.

Review code follow-up: committed guide deletion is now caught against the origin/main merge
base; artifact changes select the secret scan and deterministic priority gates. Returning to a
loaded guide invalidates an outstanding load while initial deep links still hydrate. Alternative
prices now preserve captured vaginal forms, normalize paired trailing units, compare percent
strengths, and keep RespiClick/Digihaler from borrowing HFA quotes. Ventolin sulfate/base spelling
is scoped to the HFA rule and backed by the [official label](https://dailymed.nlm.nih.gov/dailymed/drugInfo.cfm?setid=d92c5d6b-ff10-4087-36a2-1cfc464cb967).
Source readers and remaining exact-product gaps are detailed in `docs/runbooks/data-audit.md`.

Antibiotic source-conflict specification: DC PDL p.11 lists generic vancomycin solution in
both columns, with a Firvanq-reference qualifier only on the preferred row. Omit generic
solution from actionable alternative/PA lists until the exact product is confirmed; retain
both source findings in coverage detail and keep distinct named Firvanq/Vancocin barriers.
MassHealth's p.59 lists ER minocycline 105/135 mg without PA and 45/55/65/80/90/115 mg with PA;
p.431's criteria contradict the latter for 55/65/80/115 mg. Preserve the strength-specific
alphabetic findings, but explicitly flag the criteria conflict for confirmation. BCBSMA p.31's
nitrofurantoin suspension is separate from macrocrystal capsules; split its product label.

Independent continuation review checked the eight DC potassium/clopidogrel cells and their
exact source scopes: three verified, five partial; source omissions remain partial and Medicaid
potassium is unconfirmed. The audit retains 13 OK and one known gap, without acceptances.
UHC commercial and AmeriHealth row totals match physical tier/status counts. Kaiser review
found and fixed 166 omitted rows beside shaded headings (1,841 now match). Antibiotic conflict
edits preserve the source contradictions and separate formulations; no additional cell change
was required. Further reader/price findings and test evidence are in `docs/runbooks/data-audit.md` and
`docs/runbooks/test-maintenance.md`.


## November 29 source and role follow-up

- NC Prime PDF p.28 prints generic levothyroxine tablets (including 50 mcg) at Tier 1;
  the separate Synthroid brand row is Tier 2. Corrected the generic record and replaced
  its incorrect combined-tier note; source access remains November 10. Archive SHA-256:
  `8cbf7dcd446b5b8f655c6078b0c5ea96b253e8dcb95a00608a22b82c5c1d0e38`.
- NC fidaxomicin 200 mg already had its correct PA/ST/QL barrier. Removed the exact duplicate
  alternative. Four VA Anthem NSAIDs and TN adalimumab-adbm had the same duplicated role;
  their existing step/PA barriers and matching source IDs remain unchanged. No product or
  source citation is lost. Six resolved exception entries were removed; the remaining seven
  pick/barrier cases remain under review. The generic invariant prevents new exact-label
  alternative/barrier duplicates without pinning a future edition's tier.
- Two exact cash-gap entries leave the covered-alternative ledger because those names now
  appear only as barriers. No cash capture was added. Medication search retains the products;
  generated canonical labeling changes for the adalimumab-adbm alias preserve its contexts.
- Voquezna was already partial/unconfirmed; it remains unchanged. The tadalafil 2.5 mg
  alternative was intentionally retained: the [label §2.6](https://dailymed.nlm.nih.gov/dailymed/drugInfo.cfm?setid=abcb2cda-9b3f-45f6-ad5f-c2370b0dd114)
  specifies renal-adjusted BPH starting dosing (rechecked November 29). A match to the PAH
  20 mg row does not establish its plan benefit. Prednisone solution and UHC E-tier findings
  still need exact-product/source review; no blanket audit acceptances were added.

Exact edits: `scripts/data/review-fixes-2026-11-29.json`, applied with
`node scripts/apply-cell-fixes.mjs scripts/data/review-fixes-2026-11-29.json`.
Removals are one-time migrations: replay against the prior revision; reapplying to an already
fixed revision fails without writing. Future recurring validation uses the source/cell audit
and all-guide semantic tests. Build outputs are regenerated separately and repeat identically.

## Potassium and clopidogrel, second pass (2026-11-29)

All 64 new cells were read against the archived plan documents. Six edits in
`scripts/data/review-fixes-2026-11-29-round2.json`: brand Plavix listed as a PA item for
Kentucky Medicaid (PDL p.11) and Texas Medicaid (PDL p.75; rule on p.3), the two Florida Blue
tiers named "Tier 3 (Low-Cost Generic)" as the legend on p.4 does, and the Mass General Brigham
potassium note corrected for the Klor-Con rows on p.50. Adds are idempotent; the note rewrites
are plain field sets, so a re-run changes nothing.

Left as is: AmeriHealth Caritas DC and Kaiser Mid-Atlantic cover the 20 mEq tablet through the
microencapsulated-crystals row, which is an ER tablet, so the pick name stands. UnitedHealthcare
marks brand Plavix "E" (excluded, or PA in three other states); not added until the Kentucky
plan's own exclusion list is read.

## NY UHC Provera role (2026-11-30)

The archived January 1, 2026 commercial PDL (`sources/state-ny-fb81ab3b0f119bcd.pdf`,
SHA `1b53203d7ddcc0205ed3da35a6226e977ae062c19b72ac163f7c523fccd69ee5`) p.39
prints PROVERA at Tier 4 without restriction symbols. Independently checked physical page
text and the reviewed 2,637-row extraction. Live URL returns HTTP 200. Moved its single
NY menopause/progestogen item from PA findings to alternatives, retaining its name/citation.
Data v0.9.8; only this row's review and guide update date advance. July capture remains.
The note explicitly limits November's review to Provera; other findings are unchanged.

Focused app test first failed on the barrier class, then passed with no request action.
Mobile 375×812 and desktop 1280×800 show Alternative, Tier 4 and Compare plans only, without
overflow. Full suite: 5,783 tests passed. Split and SEO generators rerun without further changes.

## NY UHC inverse BOGL flags (2026-11-30)

Same pinned January commercial PDL: p.37 lists weekly generic estradiol patch Tier 1/QL
and vaginal estradiol tablet Tier 2; p.39 lists progesterone oral Tier 2. Corresponding
CLIMARA (p.37), PROMETRIUM (p.39), VAGIFEM (p.40) carry E, whose p.5 legend is exclusion
or PA in CT/NJ/NY. These facts establish no brand-over-generic requirement for the selected
generics. Cleared the three inverse BOGL flags/notes, with scoped review notes and dates.
No other coverage/quantity/PA claims changed; original capture remains. Data v0.9.9.

Three app regressions plus the existing genuine Ventolin BOGL control pass; full suite
5,786 tests passed. Initial test timing was corrected to await the selected generic heading
before inspecting banners, rather than inspecting the loading view's default MassHealth result.
Live patch/mobile and vaginal/desktop screenshots show generic preferred options with zero
BOGL banners and no overflow. Progesterone DOM also has zero banners.
