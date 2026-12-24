# Data sources

The data is organized into **guides** (`src/data/formulary.json` → `guides[]`), one per region ×
therapeutic area: `ma-inhalers` (Massachusetts inhalers) and `md-menopause` (Maryland menopause
hormone therapy). Every cell carries a `sourceIds` list resolving to **its own guide's**
`references`, plus a `verification` state. The UI shows the citations and the state on each result.

## Verification states

- **verified** — the preferred agent + key restriction were read directly off the cited document
  (publisher- and content-verified, not just an HTTP 200).
- **partial** — the cited formulary is the correct, current source, but the exact preferred/PA value
  for this cell is inferred and should be confirmed in the document.
- **example** — illustrative; the source is the right formulary family but the value is unconfirmed
  (e.g., the payer's inhaler PDF blocked automated reading).

> As of capture (2026-06-22): MassHealth and MGB cells are largely **verified**; Tufts and Harvard
> Pilgrim are **partial** (formulary PDFs verified, per-cell agent inferred); BCBS MA is **example**
> (formulary + PA intake confirmed, but the inhaler policy PDF returned HTTP 403 to the fetcher).

## Primary sources (verified to resolve + correct publisher, 2026-06-22)

| Payer | Source | Status |
| --- | --- | --- |
| MassHealth | MHDL Table 23: Respiratory Agents (Inhaled), rev. 11/2025 + PA-37 (Rev. 01/26) | verified |
| BCBS MA | Provider Medication Look-up (provider.bluecrossma.com) | example (policy PDF 403) |
| Tufts (Point32Health) | Value Direct 3-Tier Formulary PDF, eff. 2026-01-01 (OptumRx hub) | partial |
| Harvard Pilgrim (Point32Health) | Select 3-Tier 2026 PDL PDF (OptumRx hub) | partial |
| MGB Health Plan | 2026 6-Tier Commercial Formulary + Fluticasone HFA PA Policy (eff. 09/10/2025) | verified |

Clinical class definitions, dosing, and generic/biosimilar status are cited to government and
guideline sources: NHLBI/NIH, GINA, NIH/NLM DailyMed (FDA labels), NCBI/StatPearls, and FDA
(first-generic approvals, ANDA letters, the Purple Book). See `meta.references` for the full list
with publisher, effective date, and capture date.

## Key verified findings baked into the data

- **MassHealth BOGL is real:** the MHDL lists brand **Ventolin HFA** as Brand Preferred and
  PA-exempt, while the **generic albuterol HFA inhaler requires prior authorization** (PA-37 §I).
- **MassHealth ICS/LABA:** Symbicort is a Preferred Drug (PD), no PA; AirDuo RespiClick needs a
  prior generic-Advair trial (PA-37 §III).
- **MGB ICS:** fluticasone propionate HFA requires members 12+ to fail **both** Arnuity Ellipta and
  QVAR RediHaler first (Fluticasone HFA PA policy).
- **Inhalers are generics, not biosimilars:** Wixela Inhub (generic Advair), Breyna (generic
  Symbicort), generic albuterol/Flovent HFA — all ANDA generics. Biosimilars apply only to
  injectable biologics (Omlyclo → Xolair).

## Maryland menopause hormone-therapy guide (`md-menopause`, captured 2026-06-27)

Classes: `est-td` (transdermal estradiol), `est-oral` (oral estradiol), `progestogen` (oral
micronized progesterone / medroxyprogesterone), `vaginal` (local vaginal estrogen), `combo` (oral
combined estrogen+progestin tablet). Real plan PDFs were downloaded and read.

Oral combo (added 2026-06-28): generic **estradiol / norethindrone acetate** tablet is the clean
first-pass on every plan (Priority Partners' closed formulary lists the ethinyl-estradiol/norethindrone
generic instead). Brand single-pill combos vary: CareFirst puts **Bijuva** behind a PA; Cigna and
Kaiser tier Angeliq/Bijuva up (non-preferred); Medicare Part D lists Activella/Angeliq/Bijuva/Prefest
as non-formulary; MD Medicaid FFS is `partial` (unmanaged class). No plan forces a brand over the
generic.

Oral estrogen (added 2026-06-28): generic **estradiol oral tablet** (0.5/1/2 mg) is the clean
first-pass on every plan; Premarin/conjugated and Menest/esterified estrogens are the brand tail
(non-preferred, higher tier, or — on the closed/Part-D formularies — non-formulary), and CareFirst's
age-70+ High Risk Medication PA reaches oral estradiol too. The class carries the clot-risk caveat
(oral > transdermal). MD Medicaid FFS is `partial` (same unmanaged-class reason as the other classes).

| Payer | Source | Status |
| --- | --- | --- |
| Maryland Medicaid (FFS) | MD Medicaid PDL, eff. 1/1/2026 (upd. 3/26/2026) + DAW6 brand-preferred list | partial (class is unmanaged on the PDL) |
| CareFirst BCBS (CVS Caremark) | 2026 Exchange/Individual & Small Group Formulary, upd. 6/1/2026 | verified |
| Kaiser Permanente Mid-Atlantic | 2026 Marketplace Formulary, upd. 4/7/2026 (HMO formulary corroborates) | verified |
| Johns Hopkins Priority Partners (HealthChoice MCO) | Priority Partners (690) Formulary, eff. 4/1/2026 (192-pp PDF read in full) | verified |
| UnitedHealthcare (commercial, OptumRx) | Commercial Prescription Drug List, eff. 1/1/2026 | verified |
| Cigna (commercial, Express Scripts) | Value 4-Tier PDL, eff. 7/1/2026 | verified |
| Aetna (commercial, CVS Caremark) | 2026 Standard Plan Drug Guide | verified |
| Medicare Part D (representative) | AARP MedicareRx Preferred (UHC), MD Region S5921, 2026 | verified |

### Key findings baked into the data

- **Maryland Medicaid FFS does not manage HRT on its PDL** — systemic/vaginal estrogen and
  progestogens are absent from the managed PDL and the DAW6 list names no estrogen, so generic
  estradiol / micronized progesterone are standard-benefit with no PDL-driven PA. Compounded
  "bioidentical" products are **excluded** (not FDA-approved), not merely PA. Cells are `partial`
  (the unmanaged-class fact is verified; the specific first-pass agent is the clinically-standard
  choice). Brand vaginal inserts/rings (Imvexxy, Estring, Femring) are not confirmed on the FFS PDL —
  confirm against the dispensing MCO.
- **CareFirst:** generic estradiol patch/gel, oral micronized progesterone, and estradiol vaginal
  cream/tablet are all **Tier 1, no PA**. The one catch: estrogens carry a **High Risk Medication PA
  for members age 70+** (Beers-criteria review) — not a barrier for typical menopausal patients. The
  age-70 PA does **not** apply to vaginal cream.
- **Kaiser Mid-Atlantic quirk:** generic **micronized progesterone is flagged PA + quantity limit**
  on this plan (atypical), so generic **medroxyprogesterone** (no restriction) is the first-pass that
  ships clean here; micronized progesterone is clinically preferred but expect a PA. Generic estradiol
  patch and vaginal estradiol are unrestricted.
- **Priority Partners is a *closed* formulary** — absence from the list = non-formulary (needs an
  exception/PA). Generic estradiol patch, micronized progesterone, and vaginal estradiol tablet/cream
  all ship clean; transdermal gels/sprays and Imvexxy/Estring/Femring are non-formulary. The Maryland
  HealthChoice FFS PDL carve-out covers only behavioral-health/SUD drugs, so menopause hormones run
  off *this* MCO formulary, not the state FFS PDL.
- **Commercial plans converge** on generic estradiol patch / oral micronized progesterone / vaginal
  estradiol as the clean Tier-1 first-pass (UnitedHealthcare/OptumRx, Aetna/CVS Caremark). Differences
  are in the brand tail: Cigna requires PA on Myfembree and Crinone and tiers up Premarin/Intrarosa/
  Osphena; Aetna prefers the vaginal *cream* over the generic tablet; UHC tiers up the gels and brand
  patches.
- **Medicare Part D varies by sponsor.** The cell names a concrete representative plan — AARP
  MedicareRx Preferred (UnitedHealthcare), a Maryland Region S5921 Part D plan — where generic HRT is
  covered (estrogens/progestins are not on the Part D excluded-drug list); Crinone needs PA and
  Imvexxy/Femring are non-formulary. The verificationNote flags the per-plan variance.
- Guideline backing for the class definitions/dosing: ACOG menopause HT FAQ and The Menopause Society
  (NAMS) 2022 position statement.

No payer document was login-walled. Every cited formulary (MD Medicaid PDL/DAW6/QL, CareFirst, KP MAS
Marketplace + HMO, Priority Partners 690, UnitedHealthcare commercial, Cigna, Aetna, AARP MedicareRx)
was fetched and read — several large PDFs were downloaded and text-extracted locally where WebFetch
could not render the binary stream.

## NY ACE inhibitors (`ny-ace` guide) — 2026-07-01

**Shipped: 1 of 6 intended payers.** New York carved the Medicaid pharmacy benefit entirely out of
Medicaid Managed Care effective April 1, 2023 — every NY Medicaid MCO (Fidelis, Healthfirst,
MetroPlus, UnitedHealthcare Community Plan, EmblemHealth) now shares one statewide program, NYRx,
rather than publishing its own formulary. Confirmed independently by two separately-researched MCOs
(Fidelis Care and Healthfirst) both resolving to the identical NYRx Preferred Drug List (revised
2026-06-04) with identical preferred-agent/PA findings — so the guide lists one consolidated
**"New York Medicaid (NYRx)"** payer instead of 5 near-duplicate MCO entries. Preferred agent:
lisinopril (generic, no PA); benazepril/enalapril/ramipril also preferred; all other ACE inhibitors
(captopril, fosinopril, moexipril, perindopril, quinapril, trandolapril, and all brand names) require
PA. Source: `newyork.fhsc.com/downloads/providers/NYRx_PDP_PDL.pdf` (gov, NYS DOH via Prime
Therapeutics/FHSC). `health.ny.gov` pages 403'd to automated fetch during this research but are
cross-referenced by the NYRx materials as the authoritative program home — don't re-attempt a direct
fetch there without a real browser session.

**Not yet gathered:** the 5 NY commercial payers (Empire BCBS, Excellus BCBS, Cigna, Aetna, UHC
commercial) — payer metadata (formularyUrl/PBM) is checkpointed at
`data-gathering/ny-ace-2026-07-01/payer-*.json` but no drug-class records exist yet. See backlog.md.

## VA diabetes (4 classes: metformin/oral, GLP-1, SGLT2, insulin) — shipped 2026-07-02

**Shipped, all 32 cells `verified`.** 8 payers × 4 classes in the `va-diabetes` guide, each cell
read directly off the payer's own formulary document:

- **VA Medicaid FFS (Cardinal Care)** — statewide Medicaid-Approved PDL / Common Core Formulary
  PDF (`fm.formularynavigator.com/FBO/4/Virginia_PDL_English.pdf`, effective 2026-05-01), plus a
  DMAS bulletin. The four Medicaid MCOs below follow this statewide PDL for PDL-managed classes;
  each MCO cell also cites the MCO's own document confirming the deferral.
- **Anthem HealthKeepers Plus** (CarelonRx), **Sentara Community Plan** (Express Scripts, July–Sept
  2026 formulary, doc SHP_MD_MEM_OMSC_230005), **UHC Community Plan of VA** (OptumRx), **Aetna
  Better Health of VA** (CVS Caremark; the aetnabetterhealth.com WAF still 403s plain fetches —
  DMAS-hosted mirrors used where needed).
- **Anthem BCBS VA Commercial** (CarelonRx, 2026 drug list), **Sentara Commercial / employer group**
  (Standard Formulary Large Group, July–Sept 2026, via the sitecorecontenthub PDF the drug-lists
  page links), **Wellcare Value Script PDP** (2026 comprehensive formulary, HPMS ID 26195, updated
  07/01/2026, via `fm.formularynavigator.com/FBO/67/`; Part D $35/month insulin cap noted from the
  plan's own tier legend).

Notable coverage quirks worth remembering when re-verifying: no VA payer covers a GLP-1 without PA;
the state PDL prefers *brand* Lantus/Jardiance/Farxiga over generics/biosimilars; Sentara Commercial
covers no aspart-family insulin at all (lispro only), while Wellcare covers no lispro-family (aspart
only); Wellcare puts GLP-1s on its $11 Select Care tier (Tier 6) with PA.

## NSAIDs — NY (`ny-nsaids`) and IL (`il-nsaids`) guides — shipped 2026-07-05

**Shipped: 1 payer × 1 class each (Medicaid FFS only), both cells `verified`** — the smallest
version that works, matching how `ny-ace` shipped with 1 of 6 intended payers first. Single class
`nsaid-oral` (Oral NSAID) covering naproxen, ibuprofen, meloxicam, celecoxib, diclofenac.

- **NY Medicaid (NYRx)** — reused the same payer identity already verified for `ny-ace`. Read the
  live NYRx PDL PDF (`newyork.fhsc.com/downloads/providers/NYRx_PDP_PDL.pdf`, revised 2026-06-04)
  page 4-5, "I. Analgesics — NSAIDs" table directly. Plain `WebFetch` returned only binary/metadata
  for this PDF — needed the PDF-reading tool to get real page text (same "naive fetch looks dead
  but isn't" category as the CLAUDE.md GoodRx/Cost Plus scar tissue, just a different tool).
  Preferred: naproxen tablet (also ibuprofen, celecoxib, meloxicam tablet, diclofenac sodium oral,
  and several others, all preferred/no-PA). Non-preferred forms/brands need PA. Class-wide rule: PA
  required if the patient is using 2+ NSAIDs concurrently — captured as the record's
  `preferredRestriction`, since it applies to the preferred agent too, not just rejects.
- **Illinois Medicaid (HFS) Fee-for-Service** — brand-new state for this app, so payer identity was
  discovered from scratch (no state-index.json entry, no prior guide). Confirmed via live search
  that Illinois HFS (Dept. of Healthcare and Family Services) administers FFS pharmacy directly, no
  contracted PBM. Downloaded and read the current PDL PDF (`illinois.gov/.../pdl07012026.pdf`,
  effective 2026-07-01) pages 4-5. Preferred: ibuprofen tablet (also naproxen, meloxicam tablet,
  celecoxib generic capsule, and specific diclofenac forms). One honest caveat: the PDL doesn't
  state a class-specific PA sentence for NSAIDs (unlike ADHD/PPI/antipsychotics, which have explicit
  footnotes) — "non-preferred → PA required" reflects standard HFS PDL convention, not a quoted
  sentence for this class; noted in the cell's `verificationNote`.

**Not yet gathered:** every other payer for both states (NY has 5 more commercial payers indexed in
`state-index.json`; IL has none indexed yet — would need the same from-scratch discovery). No
cash-link rules yet for any of the 5 NSAID drug names (`KNOWN_UNPRICED_GAP` raised 148 → 161). Both
tracked in `backlog.md`.

## Verification protocol (per cell, before flipping to `verified`)

1. Open the payer's current formulary for the drug class.
2. Confirm the preferred agent, BOGL/brand-required flag, the reject list + reasons, and step text.
3. Set `sourceIds`, `verification: "verified"`, `verificationNote`, and `lastReviewed`.
4. A 200 + a real PDF is **not** proof — confirm the document's effective date and that the drug-
   class section actually backs the claim. Formularies change quarterly; treat >90 days as stale.

## Potassium and clopidogrel — Massachusetts, November 28, 2026

Reused the five existing archived plan editions (MassHealth November 16; BCBS MA July 1;
Tufts and Harvard Pilgrim October 15; MGB 2026). Original source dates are preserved.
MHDL alphabetic pp.33/68 and Tables 58/83 distinguish generic listings from conditional brand PA.
BCBS p.97/115, Tufts p.52/95–96, Harvard Pilgrim p.56/102–103 and MGB p.20–21/73 support
the exact new products. MassHealth strengths/forms and MGB ER potassium remain partial.
The source review and two accepted form ambiguities are in
[the expansion notes](docs/archive/expansion-potassium-clopidogrel.md).

Official DailyMed references `label-potassium-er-2026-11-28` and
`label-clopidogrel-2026-11-28` were retrieved through the archive redaction path. Their dose
context is explicitly separate from plan coverage. No generic approval or price was used as
coverage evidence. No research agents were used.

### Alabama continuation

The existing three editions now support `al-potassium` and `al-antiplatelets`. Medicaid p.13
explicitly lists clopidogrel without PA but omits form/strength; potassium is absent from this
PDL reference tool, so both cells remain partial. Commercial Source+Rx pp.109/116 and Blue
Advantage pp.49/61–62 print the exact oral products. No new label or pricing source was needed.
The Medicaid document footer says effective October 1, 2026; September 16 is the reissue date.
Corrected that distinction in the six existing references to this edition. Original accessed
dates remain unchanged. See the expansion notes for reader counts and unresolved audit flags.

### District of Columbia potassium/clopidogrel continuation

Reused the existing four archived payer editions and pinned DailyMed labels. CareFirst's exact
oral products and AmeriHealth oral potassium are verified. DC Medicaid clopidogrel and both
Kaiser products omit exact form/strength; AmeriHealth clopidogrel also omits strength. These
remain partial. DC Medicaid potassium lies outside the PDL and coverage remains unconfirmed.
AmeriHealth F is formulary status, not a numeric cost tier; potassium packets retain QL 150 EA
per 30 days. CareFirst clopidogrel 300 mg loading tablets and injectable potassium were excluded.

### Maryland archived-source validation review, November 28

The existing UHC PDP edition (`PDEX26PD0348627_001`, archived as
`sources/medicare-partd-next11-2026-10.pdf`) has 1,912 main-table rows on pp.31–94. Its cover
says 2026 benefit year and last updated October 1, 2025. The four-column reader excludes the
limits/non-Part-D appendices and keeps G/B out of drug names. Generic reference brand text
does not establish brand coverage. Existing common-six PDP audit: 135 OK, seven ambiguous,
zero mismatch/skips. No clinical records or audit acceptances changed.

Two MD seams remain closeable parser gaps, not empty benefits: the 33-page Medicaid PDL
(`sources/mdmedicaid-next11-2026-10.pdf`) uses Preferred/Non-Preferred columns, while the
33-page Aetna Standard guide (`sources/aetna-common6-2026-11.pdf`) has name-only lists and a
separate exclusion/alternative section. Both archive replays still yield zero rows. Add scoped
readers; do not interpret zero as no covered drugs or infer a numeric tier Aetna does not print.

### Shared Humana / Anthem reader review — 2026-11-28

Humana Premier Rx 26402 v18 (updated November 2, 2026) now yields 2,289 main-table rows;
Anthem Select KY/GA/OH/VA/NY yield 2,321 / 2,184 / 2,361 / 2,374 / 2,385 rows. Independent
physical tier anchors match all six. Full physical cells preserve wrapped strengths and PA/QL
notes. Sources retain existing archive pins/capture dates. Five legacy one-row floors are now
reviewed, and Kentucky's floor increased. All 55 protected sources pass after serial replay.
Anthem California uses a different single-column table and still needs a scoped reader;
zero parsed rows is a parser gap, not evidence of no coverage. Full gate: 209 checks open.

### Kentucky potassium / clopidogrel — 2026-11-28

Eight cells across the existing four-payer roster; three verified, five partial. KY Medicaid
potassium remains unconfirmed outside the PDL; omitted strength/form stays partial elsewhere.
Exact pages, plan limits and effective-date correction are in
`docs/archive/expansion-potassium-clopidogrel.md`. Source audit: seven OK, one known potassium absence,
zero skips/mismatches/acceptances. All four underlying sources pass reviewed row floors.

### Florida AHCA / Florida Blue / Texas Performance — 2026-11-28

Source-specific readers recover all 4,632 AHCA rows on 81 pages, 3,030 Florida Blue rows on
112 main-table pages, and 2,614 Texas Performance rows on 83 pages. All match independent
age/tier-cell anchor counts. AHCA labels, generic names, ages and conditional auto-PA text
remain separate; missing age data stays unknown. Prime generic reference brands cannot
establish separately listed brand coverage. Reviewed floors: 3,706 / 2,424 / 2,092. No archive
edition changed. NC Prime's rotated columns and IL Prime's different header/rule layout remain
closeable parser gaps, not evidence of absent benefits. The source registry documents counts.

Texas Medicaid July 24, 2026 PDL now has a scoped main-table reader: 2,346 drug cells on all
74 main-table pages, floor 1,877. The old generic count (5,738) included clinical criteria and
footer prose. Exact product/status and first/last/continuation rows were reviewed. Varying
column dividers must come from each class header. Four-column appendices pp.85–88 need a
separate ingredient-aware reader; they are excluded, not accepted. Clinical PA criteria stay
separate from the drug listing grid. The new potassium/clopidogrel batch uses main-table p.75.

### Florida potassium / clopidogrel — 2026-11-28

Eight cells across all four existing payers: six verified, two partial (UHC's omitted form /
strength). AHCA's explicit oral ER-tablet and clopidogrel 75 mg rows say No PA; Florida Blue
prints Tier 3 without a utilization marker; Humana retains its exact products and limit.
All eight new-cell checks match, with zero mismatch/ambiguity/skips/acceptances. Four cited
sources pass their reviewed floors; source URLs returned HTTP 200. Exact pages and retained
capture dates are in `docs/archive/expansion-potassium-clopidogrel.md`.

### Texas potassium / clopidogrel — 2026-11-28

Six cells across all three existing payers: four verified, two partial. Medicaid clopidogrel
omits strength/form; potassium supplementation remains outside this PDL. Potassium binders
are excluded from the supplementation guide. BCBSTX's exact ER tablet and 75 mg clopidogrel
are p (preferred generic; legend p.3); Humana retains its exact rows and limit. Five new-cell
source matches plus one known potassium gap; no mismatch/ambiguity/skip/acceptance. All three
sources pass floors. BCBSTX URL 200; Medicaid 403 is inconclusive, with archived evidence
retained. Exact pages/dates and next Ohio/Georgia reader work are in the expansion notes.

### Ohio / Georgia reader review — 2026-11-29

Ohio UPDL July 1, 2026: 2,148 rows on 108 drug-table pages, floor 1,719; example legend and
criteria-only pages excluded. Georgia Medicaid October 1, 2026: 2,326 rows on all 77 pages,
floor 1,861; P/NP cells independently counted. CareSource Georgia July 1, 2026: 1,987 rows
on 53 table pages, floor 1,590; numeric/OTC tier anchors match independently. No archive edition
changed. Ohio potassium replacement is outside its UPDL. Georgia Medicaid omits exact forms
and strengths; CareSource prints oral potassium ER tablets but omits clopidogrel form/strength.
These omissions remain partial rather than inferred benefits. Source replay now has a tested
serial CLI with archive preflight, immutable pins and strict post-extraction checks.

Ohio potassium/clopidogrel (November 29): eight cells across the existing four-payer roster,
three verified/five partial. Seven source matches plus the explicitly unconfirmed Medicaid
potassium product; no mismatch/ambiguity/skip/acceptance. Exact rows and missing form/strength
qualifications are in `docs/archive/expansion-potassium-clopidogrel.md`; access dates preserved.

Georgia potassium/clopidogrel (November 29): ten cells across the existing five-payer roster,
four verified/six partial. All ten source checks match without mismatch/ambiguity/skip/acceptance.
State Medicaid and CareSource/Anthem omitted forms/strengths remain partial; P/NP copayment
labels are independent from PA. Exact pages and preserved capture dates are in the expansion
notes. All repaired source URLs returned 200. State expansion is gated on the requested PR
and UI/UAT review and backlog triage.


### North Carolina Prime rotated grid — 2026-11-29

The pinned November 2026 Essential QHP-S 4-Tier formulary now has a scoped physical-cell
reader: **2,444 rows on all 74 table pages (PDF pp.9–82)**. Independent tier cells total
1,108 Tier 1 + 407 Tier 2 + 280 Tier 3 + 525 Tier 4 + **124 literal A**. The A legend on PDF
p.5 describes conditional ACA cost sharing; it is not a numeric tier or universal benefit.
Indicators independently match PA 607, ST 317, QL 925, SP 559, LD 297 and ACA 162. All eight
headings are required; unexpected indicator text or an unrecognized main grid fails closed.
Wrapped potassium and clopidogrel rows, first/last products and literal-A controls checked.
Front matter and the index remain excluded. Floor **1,956** protects 80% of the reviewed rows.
The archive and coverage cells are unchanged; live source URL returned HTTP 200.

Source: https://www.myprime.com/content/dam/prime/memberportal/WebDocs/2026/Formularies/HIM/2026_NC_4T_HealthInsuranceMarketplace.pdf

NC Prime is now a closed reader gap. IL Prime, Anthem CA, MD Medicaid/Aetna and the separate
Texas Medicaid appendices remain open. New state coverage remains behind the UAT backlog gate.

The resulting NC common-six audit is **not a clean clinical validation**: it surfaces tier,
PA and exact-product/indication findings queued at the top of backlog.md, plus unsupported
Medicaid rows. No audit acceptances were added and no coverage claim was automatically changed.


### Illinois Prime six-tier Marketplace — 2026-11-29

The pinned November 2026 IL edition now has a physical-row reader: 3,768 products on
136 main-table pages (16–151), independently matching tier and PA/QL/LD/SP counts.
Reviewed floor 3,015 replaces the one-row presence check. Wrapped names/notes stay in their
own cells; introductory prose and the index stay excluded. An unreadable main grid fails
explicitly. No source bytes or capture dates changed. See docs/generated/source-registry.md for counts.
BCBS Illinois common-six audit: 84 OK, two absent matches, two thyroid ambiguities, no skips;
other IL payers remain unsupported (927 skipped checks). No source finding was accepted.
Anthem CA and Maryland Medicaid/Aetna remain separate closeable reader gaps.


### Ohio BvG audit identity — 2026-11-29

UPDL glossary p.3 explicitly defines BvG as brand preferred over generic. For this layout,
BvG rows contribute the bare brand, not the parenthetical ingredient alias. Remove the legend
markers from the name key, retain the raw row's forms and separate restriction flags, and
require independent generic evidence. An absent generic must remain NOT_FOUND; Tresiba U-100
step wording must not match the U-200 PA row. Both have isolated CLI regressions.

Full Ohio audit: 1,785 OK, 63 NOT_FOUND, 185 mismatches, 179 ambiguous, one skipped; zero
accepted. Only Ohio Medicaid changed: 524 OK, 31 NOT_FOUND, 18 mismatches, 55 ambiguous.
This is 18 fewer unresolved findings, not a cleared state. Procentra and Protonix AR rows
still need age-rule handling; one fluticasone/salmeterol Diskus claim remains ambiguous.
Canonical records, source rows and archive bytes are unchanged.


### California Anthem Select — 2026-11-29

Full-width physical tier cells now recover all 2,195 rows on 91 pages, matching independent
numeric tier and PA/ST/SP/LD counts. Preserve OC/$0 tier annotations in notes. Reviewed floor
1,756; exact California header and unknown-tier failures have regression tests. No source bytes,
capture dates or coverage records changed. Common-six: Anthem 86 OK, one ambiguity, zero skips;
Kaiser/Medi-Cal remain open (158 skipped checks). See docs/generated/source-registry.md for exact counts.


### Alabama older cited PDL — 2026-11-29

July 1 edition: the existing repaired reader yields 1,457 rows on every table page (2–28,
independently counted 27 headers). Reviewed beginning/end/continuation rows and three status
columns; floor raised to 1,166 as a regression baseline. No source bytes, captures, records or
reader code changed. Both common-six BCBS archives already exist under current registry paths;
source-ID naming differences were mistaken for absent files. Both source gates pass.


### Virginia structured formularies — 2026-11-29

- Anthem Cardinal Care JSON v78: all 169,059 NDCs retained in 40,265 identical-product/tier/gate
  groups, independently counted. Explicit booleans remain separate from preferred status.
  Floor 32,212; profile, type, conflict and atomic-write fixtures protect the new reader.
- Aetna Better Health VA JSON v37: **source-side contradiction, not an extraction gap**.
  Dapagliflozin NDCs 33342058607 / 33342058507 have both Preferred with QL and State PDL
  Non-Preferred without QL entries. The reader rejects this archive before writing output.
  Do not repeatedly re-gather this pinned edition or discard one variant. Needs a corrected
  publisher edition, source review and explicit pin update; no reviewed floor added.

Sources: existing pinned `fm.formularynavigator.com/FBO/4/VA%20Anthem%20Common%20Core%20Formulary.json`
and `fm.formularynavigator.com/FBO/111/Aetna_Better_Health_of_Virginia.json`. No network refresh,
source bytes, capture dates, canonical coverage records or acceptance entries changed.


### Kaiser California commercial HMO — 2026-11-29

The scoped multiline-header/column-rule reader recovers 3,241 rows on every main-table page
(12–99, 88 pages). Independent tier counts 2,031/868/342 and MB/QL/LD indicators match exactly.
Floor 2,593. Common-six: 55 OK, three missing matches, four ambiguities, no Kaiser skips;
Medi-Cal's 96 checks remain unsupported. Exact source bytes and record claims are unchanged.
Two parser/driver fixtures protect wrapped names, header/column recognition and tier failures.

### Washington Apple Health workbook — 2026-11-30 preflight

Pinned `sources/wa-medicaid-common6-2026-11.bin` is a real XLSX (PDL and KEY sheets),
not an empty source. PDL has 126,334 populated identifier rows: 98,448 NDC, 19,201 UPC,
8,685 HRI. Coverage type is CP 72,931; CA 11,937; CM 11,111; NC 20,130; blank 10,225.
Pharmacy PA is Y 15,981; N 107,345; conditional C 2,985; blank 23. The KEY explicitly
distinguishes pharmacy-only, medical-only, both, noncovered and policy-dependent PA.
KEY's later column ordering differs from the PDL header, so use named headers, not offsets.

Reader remains unsupported and its floor remains unreviewed. A valid implementation must
stream the 112 MB sheet XML, retain identifier type/strength/form and benefit scope, reject
unknown coverage, and handle conditional policy gates without converting them to blanket PA
or unrestricted coverage. Do not run the generic HTML/PDF reader or raise the floor merely
from workbook row counts. No need to re-fetch this pinned edition to establish its format.

### Highmark class-result HTML — 2026-11-30

All 127 cited site-8103967260 result pages now parse their literal product/status/restriction
cells. All 2,788 rows match each page's displayed count; independent per-page PA/QL/day-limit
counts also agree. 113 multirow floors raised; 14 genuine singleton pages retain floor 1.
The landing page still has no result table. Secondary generic labels are references, not
independent generic coverage evidence. Tier-3 nonformulary status and 201 opaque policy-note
rows cannot establish unrestricted coverage. Follow up those notes from their policies before
changing clinical claims; do not convert audit findings into blanket acceptances.

### MassHealth Table 3 archive recovery — 2026-11-30

The old 35-row cache was usable data without an archive pin; the old manifest attempt timed
out. The targeted archiver now receives HTTP 200 and saves `sources/masshealth-t3-common6-2026-11.html`
with no secrets found. Table title matches the cited gastrointestinal H2/PPI/GERD source.
All 35 decoded rows equal the older cached facts; independent physical a1/a2/a3/a6 columns
also each contain 35 cells. PA 28. Reviewed floor 28; archive SHA
`68168b0634020fa8b869bfcb21c4f7d2bfe23f9720adf2c536cce599a2f62768`.
Archive date is new; clinical records and their capture/review dates are unchanged.

Full source gate: 442/510 pass, 68 need work, four missing archives. All 182 reviewed row
sources pass current-cache checks. Double archived extraction and registry builds are byte
identical. MA audit remains 2,221 OK / seven mismatches / 82 missing / two age-qualified /
214 ambiguous / 35 skipped / zero acceptances. The Table 3 cache now passes provenance.

### CountyCare January/July physical status cells — 2026-11-30

The two cited editions were incorrectly routed to the label-based BCBS reader, yielding zero
rows. Exact source URLs now reuse the three-column cell reader with literal Preferred /
Preferred-PA statuses. Tier-cell rectangles bound each complete drug and notes row; unknown
or missing cells fail extraction. Pages 17–87 are the 71 table pages in each edition.

| Edition / archive | Rows | Preferred / Preferred-PA | PA / QL / ST / SP / AGE / OTC | Floor |
| --- | ---: | --- | --- | ---: |
| January / `countycare-newtopics-2026-10.pdf` | 1,887 | 1,727 / 160 | 222 / 447 / 14 / 157 / 213 / 145 | 1,510 |
| July / `countycare-next11-2026-10.pdf` | 1,871 | 1,710 / 161 | 222 / 445 / 15 / 153 / 209 / 140 | 1,497 |

Independent physical tier-word counts agree on every page; independent notes-cell tokens plus
Preferred-PA status agree on every flag total. The p.13/16 legend confirms capitalized brands,
lowercase generics and the literal restriction abbreviations. Generic reference brands cannot
establish their own coverage. AGE is retained as an age limit; it does not become a PA flag.
Pinned archive SHA-256s: January `afe9807943db7be60692e68faabfad3e88f2241552a97ac058a61e3d6e65aa2b`;
July `29875a006bab3529dfd7c3c31f8c1b48484f9649bb606cbe66628d6cf2df4031`.
Double isolated extraction gives identical rows/stats/signatures; capture timestamps differ
by invocation. Registry builds are byte-identical. No clinical record or capture date changes.

All 184 reviewed multirow sources replay successfully; 14 legitimate Highmark singleton
pages refreshed separately after the shared-reader signature changed. Full gate: 444/510
pass, 66 need work, four missing archives. 79 one-row floors remain including those 14
singletons. CountyCare six-guide audit: 103 OK / 11 ambiguous / one missing / zero mismatch
or skipped/accepted; other IL payers still have reader gaps. Do not infer clean clinical
coverage from the extractor's row-count pass.

### Next reader queue by affected checks — 2026-11-30

The read-only 18-state audit identifies the highest-volume remaining source seams below.
Counts are skipped claim checks citing that URL, not confirmed data errors; a check may cite
more than one URL. Reuse the pinned archives and inspect each format before changing data.

| Source / registry ID | Affected checks |
| --- | ---: |
| Virginia English PDL / `anthem-healthkeepers-plus-cardinal-care-formulary-2026` | 1,447 |
| Maryland Medicaid / `md-pdl-2026` | 1,071 |
| TennCare / `tn-medicaid-newtopics-2026-10` | 1,058 |
| Wellcare Value Script / `wellcare-value-script-ace-inhibitors-source-2026-07-07` | 1,008 |
| IBX Select / `ibx-commercial-ace-source-2026-07` | 810 |
| Illinois HFS / `il-hfs-pdl-2026-07` | 805 |

This ranks existing backlog work; subsequent reader reviews are recorded below.
The separate VA Aetna JSON contradiction and Washington workbook benefit semantics retain
their documented stop rules. No new source fetch, clinical edit or acceptance from this ranking.

### Virginia English PDL reader — 2026-12-01

Pinned November 1 Cardinal Care English PDL, `sources/va-medicaid-ffs-common6-2026-11.pdf`:
4,279 physical product rows across pp.2–175; floor 3,424. Independent full-width ruled-cell
counts, excluding shaded headings, agree on every page. Independent notes-column counts match
all flags: PA 399, AL 624, QL 919, OTC 2,616, SP 223. Wrapped names and blank-note rows survive;
reference brands stay separate from product names. No numeric tier or PA is inferred from the
document title. Unknown note codes, orphaned facts, missing row closure and changed headers fail.
Two isolated extractions produced identical rows/stats. Archive/capture date and clinical data
unchanged; this is reader validation, not clinical acceptance of all citing claims.

### Maryland Medicaid PDL reader — 2026-12-01

Pinned August 6 PDL, `sources/mdmedicaid-next11-2026-10.pdf`: 1,359 product paragraphs on
pp.2–33 (514 preferred, 845 nonpreferred); floor 1,088. Independent physical paragraph starts
match every page. True continuations hang 4.5 pt; one fluoxetine start is inset 1.5 pt and
remains separate from escitalopram. Independent superscripts match 240 clinical-criteria and
289 quantity-limit markers; all 17 Step Therapy annotations match, including split spans. All 845 nonpreferred
rows require PA under the explicit column header. Preferred clinical-criteria markers remain
policy-review ambiguities; no blanket PA inference. Parenthetical brands are references, not
independent coverage evidence. Two extractions agree; archive pins, dates and clinical claims
unchanged. Unlisted therapeutic classes remain outside this PDL's scope, as its cover states.

### TennCare PDL reader — 2026-12-01

Pinned November 2 document, `sources/tn-medicaid-next11-2026-10.pdf`: 3,160 product rows on
pp.2–79 (1,380 preferred, 1,780 nonpreferred), floor 2,528. Independent physical-cell counts
match every page after one covered-strip continuation on p.39 joins its p.38 supplies parent.
Repeated headers and genuinely empty/N/A cells stay out. All restrictions retain source wording:
2,056 PA flags (including the explicit nonpreferred-PA legend) and 1,981 QL flags. Three PDF text
runs glue the superscript to the product; independent glyph inspection confirms their extra
PA/QL markers. Class ID, gender-dysphoria, provider-network conditions and the grouped supplies
entry remain policy-review findings. The publisher's literal `PAW` and two truncated `PA, Q`
annotations are preserved and unresolved. Flagyl/Creon's small-font dosage forms stay in names;
reference brands do not establish separate coverage. Two extractions agree. No source reissue,
capture-date change, clinical edit or audit acceptance.

### Wellcare Value Script PDP reader — 2026-12-01

Pinned 26195 November 1 edition, `sources/wellcare-value-script-next11-2026-10.pdf`: 2,009
rows on pp.17–202; floor 1,608. Independent physical tier anchors match every page and all
tiers (1:125, 2:320, 3:257, 4:797, 5:507, 6:3). All 507 carets retain the legend's possible
30-day supply limit. Independent notes counts: 483 PA, 80 B/D, 811 QL, 151 limited access,
12 ST, 58 mail-service restrictions. B/D adds PA under the explicit Part-D determination
legend, not a claim of unconditional Part-D coverage. PA-new-start, B/D and prose/NDC-specific
notes require policy review. Numeric tier alone never implies PA; reference names stay in
notes. Header changes, missing tiers and orphaned product facts fail. Repeat extractions
agree; no archive reissue, capture-date change, clinical edit or acceptance.

### IBX Select reader — 2026-12-01

Pinned October 1 Select Drug Program, `sources/ibx-select-2026-10.pdf`: 3,209 physical tier
cells on pp.20–76; floor 2,568. Counts agree on every page. Letter tiers remain literal,
including combined specialty/preventive designations; NPD is a cost tier, not inferred PA.
Independent restriction counts agree: PA 1,553, QL 616, SP 522, Q/T 26, LDD 23, AL 50,
MME 109, 5DS 73, rider 25. Rider/opaque notes remain policy-review findings (33 rows total).
Overprinted complete headers do not duplicate rows; the final empty half-page stays empty.
Wrapped names survive whole physical cells. Unknown tiers, missing names/headers or vanished
cells fail closed. Repeat rows/stats agree; source pins, dates and clinical records unchanged.

### Illinois HFS reader — 2026-12-01

Pinned July 1 PDL, `sources/il-medicaid-next11-2026-10.pdf`: 5,771 physical product rows
on pp.2–150; floor 4,617. Per-page status-column counts and two repeated extractions agree:
NON_PREFERRED 4,010, PREFERRED 1,572, PREFERRED_WITH_PA 189. Counting status words outside
those columns overcounts by 16 because some product names contain PREFERRED. The first
table header establishes six columns; subsequent pages are headerless. Horizontal rules
retain wrapped names, dosage-form codes, merged class labels and continuation context.
The permethrin cell’s `(only scabies under 4 y/o)` survives verbatim; page 1’s age/diagnosis
exceptions remain in extraction metadata and every row links policy page 1. Only literal
PREFERRED_WITH_PA adds a PA flag. NON_PREFERRED alone never implies PA.

**Open validation seam:** publisher form abbreviations are preserved in `dosageForm`, with
no guessed crosswalk or brand/generic inference from uppercase names. Every row requires
policy review until form and conditional-policy interpretation is curated. This closes the
physical extraction/floor gap, not the clinical claim-validation gap. No archive reissue,
capture-date change, clinical edit or acceptance.

### Molina Illinois reader — 2026-12-01

Pinned October–December PDL, `sources/molina-il-next11-2026-10.pdf`: 8,892 product rows
on pp.10–398 (389 table pages); floor 7,114. Independent physical status counts agree:
5,676 Preferred, 3,216 Non-Preferred; 852 blank status cells are class headings, not drugs.
Separate body-column token counts agree on every page: PA 3,438, QL 3,371, AGE 1,063,
SP 902, OTC 2, ST 2. Footer legend tokens are excluded from these counts. Two PA occurrences
are conditional RX-versus-OTC prose and remain review-only. The p.6 legend explicitly says
nonpreferred products require PA and documentation of medical necessity; p.5 says listed
products are covered as represented. Thus Non-Preferred is not treated as excluded, and
Preferred alone does not add PA. Parenthetical ingredients cannot independently establish
generic coverage against a separately named generic row.

Shaded status cells close wrapped names and requirements independently. Class context carries
across pages. Unknown statuses, missing products or headers, and mismatched physical anchors
fail closed. Age limits, opioid/benzodiazepine/muscle-relaxant and weight-loss class policies,
and opaque requirements retain review status (1,396 rows). Repeat outputs agree; no source
reissue, capture-date change, clinical edit or acceptance.

### Source rows for four Medicaid lists — 2026-12-23

NYRx PDL (1,530 rows), Aetna Better Health VA export (13,828 product groups), Sentara Community Plan
(3,412) and Priority Partners (3,915) now read into rows; floors are 80% of the distinct counts.
This replaces the 2026-11-29 "rejects this archive" note: the export's two contradictory
dapagliflozin NDCs are marked for review instead of blocking the file.

### ICD-10-CM FY2027 order file — clopidogrel codes, 2026-12-23

`icd10cm_order_2027.txt` (14,724,229 bytes, sha256
`38981fb2c1226e2b92393cef7d921d2293494dd184b5ad039dde08e4b364265f`), from
[2027-code-descriptions-tabular-order.zip](https://www.cms.gov/files/zip/2027-code-descriptions-tabular-order.zip)
(2,208,022 bytes, sha256 `91c6c9d1117764ce72375a0f3a5493b1725dafbc1ab283b55799076c9e194965`).
I25.2, Z86.73 and Z95.5 carry billable flag 1; their long titles are copied into `src/lib/icd10.ts`.
I25.10 and I73.9 match the file. `node scripts/check-icd10.mjs <order file>`: 163 entries, 0 problems.
The file is a public reference, kept out of `sources/`.

### Aetna Better Health VA JSON v38 — 2026-12-23

Version 38 (effective 2026-12-01, 27,755,560 bytes, sha256
`51f6135f30ec0141badc7e9c61a7bda9c0264130566ffe9254e56b95b260109b`) still lists NDCs
33342058607 and 33342058507 twice: "Dapagliflozin Tablet" as Preferred with a quantity limit and
"Dapagliflozin Propanediol Tablet" as State PDL Non-Preferred without one. Not archived; the pin
stays v37. The reader keeps both readings and marks the product groups holding either NDC for
review, so the audit returns AMBIGUOUS for generic dapagliflozin. Resolving it needs an edition
from Aetna or Formulary Navigator that gives each of the two NDCs one tier and one quantity-limit
value.

## CMS machine-readable formularies (2026-12-24)

| Source | What it gives | Status |
| --- | --- | --- |
| [Marketplace (QHP) JSON](https://github.com/CMSgov/QHP-provider-formulary-APIs), index list from data.healthcare.gov | Tier per RxCUI per plan; PA, step and quantity-limit flags are optional. Federal-platform states only. Updated at least monthly | fetcher: `scripts/fetch-qhp.mjs` |
| [Medicare Part D formulary PUF](https://data.cms.gov/) | Tier, PA, step, quantity limit per RxCUI per plan | blocked: a use agreement needs a person's acceptance |

