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
