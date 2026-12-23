# Generic-switch audit: ten top brands

As of 2026-12-22. Scope: the ten brands in the [FDA generic shortlist](../generated/priority-lists.md#top-10-fda-generic-approval-research-candidates), same molecule, form and strength only. No other-molecule or other-brand switches. No savings claims.

## What counts as "sold"

"Sold" means the generic has a row in CMS's weekly pharmacy acquisition cost survey, [NADAC 2026](https://data.medicaid.gov/dataset/fbb83258-11c7-47f5-8b18-5f8e79f7e704), file dated 2026-12-23 (published 2026-12-21). It shows pharmacies are buying it. It does not show that a given pharmacy has stock.

An FDA approval or an [NDC directory](https://api.fda.gov/drug/ndc.json) listing is not enough: apixaban and rivaroxaban 10/15/20 mg have generic NDC listings and no NADAC row.

## Launch status by strength

| Brand | Generic sold | Not sold | Other evidence |
|---|---|---|---|
| Eliquis | none | 2.5 and 5 mg tablets, starter pack, sprinkle, suspension | [BMS 2025 10-K](https://www.sec.gov/Archives/edgar/data/14272/000001427226000004/bmy-20251231.htm): settled generic makers may launch in 2028 |
| Jardiance | none | 10 and 25 mg | launch date not confirmed |
| Xarelto | 2.5 mg tablet; 1 mg/mL suspension | **10, 15, 20 mg tablets**, starter pack | launch date for the others not confirmed |
| Farxiga | 5 and 10 mg | none | [Lupin launch, 2026-04-10](https://www.lupin.com/media/press-releases/lupin-launches-dapagliflozin-tablets-in-the-united-states) |
| Januvia | sitagliptin **phosphate** 25, 50, 100 mg | none | Most NDC marketing start dates are May or late November 2026. NADAC rows named plain "sitagliptin" (NDC 70710-1899 to 1901) are the authorized generic of Zituvio, a different application; do not treat them as Januvia's generic |
| Entresto | 24/26, 49/51, 97/103 mg | sprinkle pellets 6/6, 15/16 mg | [launches from 2025-07-22](https://business.optum.com/en/support/professionalrx-resources/newgeneric-entresto-073025.html) |
| Myrbetriq | 25 and 50 mg ER tablets; 8 mg/mL suspension | none | [Astellas settlements, 2026-02-12](https://newsroom.astellas.com/2026-02-12-astellas-reaches-settlement-agreements-with-lupin-and-zydus-in-myrbetriq-patent-litigation); [Lupin continues to sell](https://pharmaphorum.com/news/lupin-settles-myrbetriq-patent-spat-astellas-90m) |
| Linzess | none | 72, 145, 290 mcg | [Ironwood 8-K (2020)](https://www.sec.gov/Archives/edgar/data/1446847/000110465920019682/tm207837d1_ex99-1.htm): 145/290 mcg as early as March 2029; Mylan's 72 mcg August 2030. Later amendments not checked |
| Ventolin HFA | 90 mcg: Prasco authorized generic (66993-0019-68) and Cipla ANDA219409 (69097-0021-60) | none | Other generic "albuterol HFA" may reference ProAir or Proventil and is not automatically a Ventolin equivalent |
| Symbicort | 80/4.5 and 160/4.5: Breyna, authorized generic (0310-7370/7372), Teva (0480-3080/3081) | none | |

## Substitution

Orange Book codes in the repo's capture: AB for the oral products and Symbicort, AB3 for Ventolin HFA. A three-character code is equivalent only within the same code. FDA calls these ratings [advice to state agencies, prescribers and pharmacists](https://www.fda.gov/drugs/development-approval-process-drugs/orange-book-preface); substitution rules are state law. No state statute was read for this audit, so it makes no interchangeability claim for any state.

## Plan preference in formulary.json

One record is one guide x payer x class cell, so a national list counts once per state. Counts come from the record fields and the wording of each drug line, not a re-read of the plan documents; treat them as approximate. "Brand over generic" means the brand is listed freely and the same generic is restricted or flagged `boglActive`.

| Brand | Records | Brand over generic: `boglActive` | Brand over generic: list lines only | Generic over brand | Both open | Only brand named | Only generic named | Both restricted or unclear |
|---|--:|--:|--:|--:|--:|--:|--:|--:|
| Farxiga | 119 | 8 | 17 | 13 | 29 | 4 | 16 | 32 |
| Myrbetriq | 118 | 22 | 1 | 29 | 8 | 5 | 52 | 1 |
| Ventolin HFA | 119 | 6 | 1 | 43 | 44 | 0 | 25 | 0 |
| Symbicort | 117 | 16 | 17 | 5 | 1 | 29 | 44 | 5 |

- **Eliquis** (117): no generic is sold, so every plan is brand in practice. One record sets `boglActive` (MassHealth prints brand-preferred).
- **Jardiance** (117): no generic is sold; no record recommends one.
- **Xarelto** (119): never a pick under the brand name. 9 records pick generic rivaroxaban 20 mg, which is not sold (below). At 2.5 mg, where a generic is sold, 34 records list it and 13 restrict it.
- **Januvia** (0 single-agent records), **Entresto** (1 mention, `md-ace`), **Linzess** (0): no usable plan data. There is no DPP-4, heart failure or constipation guide. Combination products were not counted.

## Records that look wrong: 45

Proposed by the audit. Group A was applied in the same commit, and the PR 54 review then moved seven of the rivaroxaban picks to Eliquis; the two Kaiser picks stay on rivaroxaban as partial cells.

### A. The app points at a generic that is not sold (11)

`genericAvailable: true` makes the result card say "a generic is fine" when there is no restriction note.

`doac-anticoagulant`, pick is generic rivaroxaban 20 mg (9):

- `ca-doac`/anthem-bcbs-ca
- `md-doac`/kpmidatlantic
- `dc-doac`/kpmidatlantic
- `dc-doac`/amerihealth-caritas-dc
- `ny-doac`/ny-excellus-bcbs
- `oh-doac`/anthem-oh
- `mi-doac`/bcbsm
- `ga-doac`/anthem-ga
- `ky-doac`/anthem-ky

Fix: re-read each list and pick a line that can be dispensed (brand Xarelto or Eliquis at its own tier), with `genericAvailable: false`. The plan may still print the generic.

`doac-anticoagulant`, apixaban (2):

- `ca-doac`/medi-cal-rx: set `genericAvailable: false`.
- `ma-doac`/masshealth: set `genericAvailable` and `boglActive` to false (validation requires both together); keep the printed brand-preferred status in the note, and change "FDA-approved generic apixaban exists" to "approved, not sold".

### B. A generic is sold but `genericAvailable` is false (28)

- `oab-beta3`, mirabegron (6): `ma-oab`/harvardpilgrim, `fl-oab`/fl-medicaid, `il-oab`/bcbs-illinois-commercial, `ga-oab`/caresource-ga, `md-oab`/medicare-partd, `al-oab`/bcbs-al-medicare.
- `icslaba`, budesonide-formoterol (21): humana-premier-rx-pdp in AK, AR, FL, GA, ID, IN, KY, LA, ME, MI, MN, MT, NC, NE, OH, SC, TN, TX, WA, WI, WV.
- `sglt2`, dapagliflozin (1): `md-diabetes`/medicare-partd.

Do not just flip the flag. These lists do not name the generic in that form, and the card would then say "a generic is fine". Set it true only with a `preferredRestriction` saying the list names only the brand (or the authorized generic line), or change the card so this flag alone does not make that claim.

### C. Brand-over-generic flag disagrees with the record (2)

- `tn-inhalers`/tn-medicaid/`icslaba`: the card says "a generic is fine", but generic budesonide-formoterol and Breyna are listed with PA. Add a `preferredRestriction` saying to write Symbicort (PDL p.74). The record leaves `boglActive` false pending TennCare's brand-as-generic list, while `tn-oab` sets it true on similar evidence; settle both from that list.
- `va-inhalers`/sentara-commercial/`saba`: `boglActive` is true but its own note says it is not a brand-over-generic case. Set false.

### D. Text states the wrong availability (4)

- `md-doac`/mdmedicaid: "generic rivaroxaban exists nationally at 10/15/20 mg". Should be "approved, not sold".
- `md-doac`/priority-partners: "no AB-rated generic exists yet". Should be "none is sold yet".
- `al-doac`/al-medicaid: says generic rivaroxaban is preferred and brand Xarelto needs PA. At 10, 15 and 20 mg no generic is sold, so confirm with Alabama Medicaid how the brand is handled, and say so in the record.
- `il-diabetes`/molina-il/`sglt2`: tier text says no generic exists for Farxiga.

### To verify, not counted (27)

These list generic rivaroxaban as covered without naming a strength. Only 2.5 mg and the suspension can be dispensed as generic:

- the UnitedHealthcare commercial line in 21 state guides
- `ny-doac`/ny-uhc-commercial
- `ny-doac`/ny-anthem-bcbs
- `pa-doac`/ibx-commercial
- `ma-doac`/harvardpilgrim
- `md-doac`/medicare-partd
- `ga-doac`/caresource-ga

## Not checked

- Plan documents were not re-read.
- Pharmacy stock, shortages, generic label differences (indication carve-outs) and prices.
- State substitution law.
