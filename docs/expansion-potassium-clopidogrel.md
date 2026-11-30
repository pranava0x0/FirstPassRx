# Potassium and clopidogrel coverage

Requested November 28, 2026. Start with the two largest measured ingredient gaps, using
existing payer products and archived editions. Rankings establish demand, not coverage.

## Scope and approach

November 29 continuation specification: Ohio's paired Preferred Agents / Non-Preferred Agents
headers establish the status columns; derive their divider and whole drug-row intervals from
physical borders. End before authorization/criteria prose; preserve wrapped names and explicit
PA annotations, and reject headerless pages. Georgia Medicaid uses separate P/NP status, PA
and QLL columns beneath an explicit Preferred / Non-Preferred / PA / QLL header. Preserve
those columns independently, with row boundaries from full-width rules; P/NP are copayment
labels, not numerical tiers or automatic PA. CareSource Georgia shares the shaded tier-cell
geometry already used by Anthem, but has numeric/OTC tiers and a wrapped Restrictions / Limits
header. Extend only the explicitly selected source mode. Verify whole-source physical counts,
exact target rows and negative fixtures before raising floors; keep omitted form/strength partial.

Continuation specification (November 28): prioritize complete existing payer rosters, starting
with Kentucky and shared national sources. Humana's explicit DRUG NAME / TIER / UTILIZATION
MANAGEMENT REQUIREMENTS header and full-width physical rules delimit rows; require tiers 1–5
inside the tier column and reject indexes. Anthem Select's two explicit Drug Name / Tier / Notes
headers and shaded tier-cell rectangles delimit wrapped rows independently in each half.
Preserve whole names, strengths and restriction notes; never split at the tier text's baseline.
Success means physical tier-anchor counts match extracted rows, targeted drug rows retain all
wrapped strengths, fixtures pass, and reviewed document floors protect subsequent replays.

1. Broad electrolyte and P2Y12 guides cover more drugs but require more clinical and source work.
2. Focused oral potassium chloride and clopidogrel guides close the measured gaps with fewer
   assumptions. Use this scope first; expand the clinical classes in a separately reviewed batch.
3. National-plan-only guides are cheaper to repeat but leave the state's payer roster incomplete.
   Start with Massachusetts's existing five-payer roster instead.

Use topic `potassium`, class `potassium-chloride`, and topic `antiplatelets`, class `clopidogrel`.
Both are open guide-scoped IDs in the current schema. No schema fields or visual tokens change.
Potassium citrate/bicarbonate, IV potassium, aspirin, prasugrel and ticagrelor are outside this
first cut. An oral formulation or brand is listed only when the exact plan source supports it;
do not treat different potassium release forms as automatic substitutes.

## Acceptance criteria

Trigger: an existing payer's archived formulary contains an oral potassium chloride or
clopidogrel listing. Inputs: intact archived bytes, source legend, exact row and product form.
Read dose and administration instructions from a current official label. Record effective,
capture and review dates separately. A default representative dose is clinical label context,
not evidence that the formulary printed that strength.

Mechanism: checkpoint source findings, merge a complete payer-by-class grid using the existing
merge script, regenerate chunks/catalog/SEO/priority reports/registry, and audit every new
record against current extracted rows. Repair applicable source readers rather than accepting
skips. No absence-inferred exclusions or invented PA rules. Unknown strength/form stays partial.

Success: all five Massachusetts payers have both records; tests, build, exact cash-gap review,
inventory retention, semantic form checks and live browser use pass. Record remaining source
failures explicitly. Test, document, commit and update PR #38 per completed batch.

## Source-reader repair

The full MassHealth PDF currently yields zero rows. Add a source-specific reader for its
explicit Alphabetic List, ending before the clinical-criteria tables. Use separate PDF text
blocks in each column to retain wrapped names and conditional PA limits. Preserve `#` and its
brand-PA exception wording; do not apply brand rules to the generic row. The reader must stop
before policy prose and reject headers/footers. A complete alphabetic list is sufficient to
audit listing/PA flags, not to extract structured clinical approval criteria.
The repaired reader returns 5,325 rows on 69 pages and passes its focused source gate. The
other four MA formularies also extract with existing readers (3,170 BCBS, 2,697 Tufts, 2,797
Harvard Pilgrim and 2,971 MGB rows). Later code changes invalidate old signatures explicitly;
rerun the affected sources before the new-cell audit.

## Massachusetts review

Ten cells: seven verified; MassHealth's two picks and MGB's potassium pick are partial because
the source omits exact strength or form. Sources retain their original capture dates. The two
DailyMed labels were retrieved and archived November 28. Clopidogrel uses the 75 mg maintenance
regimen for recent MI/stroke or established PAD; 300 mg loading tablets are not alternatives.

The new-cell audit now checks all 30 line items: 28 OK, two reviewed ambiguities, zero skips,
missing drugs or mismatches. The two ambiguities are MassHealth's 20 mEq packet and ready-made
oral solution. Alphabetic p.68 and Table 83 p.939 explicitly give both without PA; p.943 gives
PA for the 40 mEq packet and Pokonza. Coarse form matching overlaps those rows. Accept only these
two exact source fingerprints after this review; do not accept later source changes silently.

Eight new covered-name spellings have no captured cash rule. Their exact names are recorded in
the cash-gap ledger; no prices or vendor availability were invented. The sources, rather than
the presence of a price, determine this batch's coverage. Price capture remains a follow-up.

## Alabama continuation

Reuse the existing three-payer roster and archived editions. The Medicaid PDF has explicit
NO PA / PA status columns; Blue Advantage has numeric tiers with wrapped ruled rows. Existing
generic readers skip both. Repair these two formats using their explicit headers and physical
cell boundaries, rather than accepting skipped audits or reading index numbers as tiers.
Keep the CareFirst reader's existing tier vocabulary strict outside the Blue Advantage URL.
A plain numeric tier is accepted only in the latter source's explicit Drug Name / Drug Tier /
Requirements/Limits table. Fixtures must preserve wrapped notes, cc criteria and brand/generic
columns, and reject headerless/index content. A source-wide row floor follows live extraction.

Alabama Medicaid's PDL does not list oral potassium chloride. That is an unresolved exact-product
coverage gap, not evidence of noncoverage or PA. Its clopidogrel row has no strength/form. The
commercial and Blue Advantage editions print the exact oral products. Retain original capture
dates and mark the Medicaid cells partial; do not invent an exclusion to force an audit pass.

Both Alabama reader repairs pass live CLI extraction and fixture checks: Medicaid 1,463 rows
on 26 pages, Blue Advantage 2,235 on 72. Full app suite remains 5,584 passing with 34 script
fixtures. The new scope is source parsing; unresolved clinical coverage stays partial.

The Source+Rx commercial rerun returned zero rows: rotated headings omit `Drug Tier` from
pypdf's layout text. Add a source-specific word-coordinate reader for its two halves, taking
row intervals and six data-column edges from vertical rules. A numeric tier must occupy the
tier cell; PA/ST/dispensing-limit bullets must occupy their own cells. Reject index pages and
missing header columns. Preserve wrapped drug names and any printed limit text. This replaces
the stale commercial cache rather than accepting five skipped new-cell checks.

Source+Rx now yields 4,298 rows on 128 pages (floor 3,500). Alabama new-cell audit: 11 OK,
one unresolved Medicaid potassium NOT_FOUND, zero skips or mismatches. Re-auditing the
existing common-six guides now yields 263 OK, four prior exact-fingerprint acceptances,
12 NOT_FOUND, seven AMBIGUOUS, zero mismatches and zero skips. No new acceptance was added.

## District of Columbia continuation

Use the existing four-payer roster: DC Medicaid, AmeriHealth Caritas DC, CareFirst Exchange
Formulary 2 and Kaiser Mid-Atlantic Marketplace. Reuse the reviewed oral-only taxonomy and
archived product editions; original source access/effective dates remain distinct from review.
DC Medicaid lists clopidogrel as Preferred and Plavix as PA on p.22 but prints no form/strength;
potassium is outside its PDL. AmeriHealth clopidogrel omits strength; Kaiser clopidogrel and
potassium rows omit exact form/strength. These gaps remain partial. A representative dose from
the pinned label does not establish exact-product coverage.

Reader specification: the DC PDL uses paired Preferred / Requires Prior Authorization columns
with bullets and wrapped names inside each table. Require explicit paired headers and physical
bottom borders; bullets start drugs and unbulleted continuations extend them. Stop at the
border, never absorbing subsequent class headings or footer prose. AmeriHealth uses explicit
Drug / Tier / Notes headers and thin-rectangle row borders. Physical column edges keep centered
F/NF/CO codes out of names; NF retains the legend's PA requirement. Reject headerless/index
content. Small fixtures cover continuation, column status, section boundaries and F/NF/CO notes.
Run the live CLI, inspect suspicious rows, then set reviewed row floors. Do not waive skips.

DC reader verification: 1,963 PDL rows / 61 table pages and 5,264 AmeriHealth rows / 210
table pages. Both focused source gates pass with floors 1,700 / 4,500. Full suite: 5,616 app
tests and 44 script fixtures pass. The PDL fixture includes a separate right-column bullet
glyph; centered-header inference would misclassify it, so only physical dividers are trusted.

DC integration: `dc-potassium` and `dc-antiplatelets` add eight payer cells (three verified,
five partial). New-cell audit: 13 OK, one unresolved Medicaid potassium NOT_FOUND, zero skips,
mismatches or ambiguities. All four source gates and price-gap validation pass. Full suite:
5,636 app tests and 44 script fixtures; production build and live 375×812 / 1280×800 checks
pass. Kaiser row floor is 1,200 (1,554 current rows); mixed-tier legacy parsing remains queued.
Both ingredient gaps now remain in 15 covered jurisdictions. No new prices or audit acceptances.

## Kentucky continuation

Next reader specification: Florida Blue ValueScript and the Texas Performance list place
complete rows between short vertical column-rule segments. Require the full Drug Name /
Drug Tier / Requirements/Limits header (Specialty is an optional separate column). Derive
tier-column edges from those rules, preserve literal numeric or P/NP tiers and wrapped notes,
and reject prose/index pages. Validate every table page against independent tier anchors
before raising floors. Florida Medicaid's HIC3/Label Name/Generic Name/age/PA grid is a
separate source; read explicit Yes/No PA cells without inventing a cost tier.

Texas reader specification: a generic replay returned 5,738 rows but included PA criteria and
footer prose as preferred drugs. Require paired PREFERRED AGENTS / NON-PREFERRED AGENTS
headers; use outer vertical row-rule segments for whole wrapped cells. Green class-heading
bands end each table before the following PA-criteria section; the footer is always outside
the table. Preserve explicit nonpreferred status separately from clinical criteria, and omit
"See separate ... listing" pointers from drug rows. Count physical nonempty drug cells and
inspect beginning/end/target rows before setting a floor; a large row count alone is not proof.

All four existing payers now have both cells: three verified, five partial. The October PDL
lists clopidogrel tablet as Preferred on p.11 but omits strength, and has no potassium chloride
row. Potassium remains an explicit exact-product lookup gap; no denial or PA is inferred.
Anthem KY p.63 explicitly lists ER tablets 8/10/20 mEq, Tier 1; p.56 clopidogrel oral tablet is
Tier 2 with QL but no strength or numerical limit. The edition's page footer says effective
October 1, 2026; the new reference preserves that date rather than copying the older January
metadata. UHC commercial pp.17/33 omit exact strengths/forms and remain partial. Humana v18
pp.44/57 explicitly list clopidogrel 75 mg (Tier 1, QL 30/30 days) and potassium 10/20 mEq
TABLET ER (Tier 2, blank utilization cell). Other release forms and 300 mg loading tablets are
not presented as substitutes. Source access dates remain November 6; review/guide dates use
November 28 local time.

New-cell audit: seven OK, one unresolved Kentucky Medicaid potassium NOT_FOUND, zero
mismatches, ambiguities, skips or acceptances. Existing whole-dataset route, indication,
maintenance-dose, cash-gap and inventory guards apply to both guides. Offline prices pass;
no new price spellings or cash claims added. The deterministic priority outputs now report
14 missing jurisdictions for both ingredients: CA, FL, GA, IL, MD, MI, NC, NY, OH, PA, TN, TX,
VA and WA. CLI: `node scripts/audit-cells.mjs --state=KY
--guides=ky-potassium,ky-antiplatelets --no-extract`.

## Florida continuation

Two complete four-payer guides add eight cells: six verified, two partial. AHCA p.9 explicitly
lists POTASSIUM CL ER 20 MEQ TABLET / POTASSIUM CHLORIDE, and p.54 CLOPIDOGREL 75 MG TABLET;
both have PA Required No and ages 0–999. No cost tier is inferred from the age columns.
Florida Blue's November ValueScript edition lists the 20 mEq ER tablet on p.91 and clopidogrel
75 mg on p.94, both Tier 3 with blank utilization cells. Parenthetical K-tab and Plavix are
reference brands. UHC omits form/strength and stays partial; Humana's exact products and QL
retain the previously reviewed evidence. All eight new checks match with zero mismatches,
ambiguities, skips or acceptances. Source access dates remain November 13 or November 6 for
shared documents; local guide/review date is November 28. All four sources pass their floors.
The priority outputs now show 13 remaining jurisdictions for each ingredient.

Reproduce: `node scripts/audit-cells.mjs --state=FL
--guides=fl-potassium,fl-antiplatelets --no-extract`. All four source URL status probes returned
HTTP 200; new claims still refer to the pinned archived editions rather than unreviewed live bytes.

## Texas continuation

Two complete three-payer guides add six cells: four verified, two partial. Texas Medicaid
p.75 explicitly lists clopidogrel as Preferred, with no strength/form; 75 mg oral maintenance
stays representative label context. Potassium chloride supplementation is not listed in this
PDL. Potassium binders on the same page lower potassium and do not establish supplementation
coverage. Both Medicaid cells remain partial, with no absence-inferred denial or invented PA.
BCBSTX October Performance pp.75/77 explicitly list the 20 mEq ER tablet and clopidogrel 75 mg
as p; the p.3 legend means preferred generic. Parenthetical brand names remain references.
Humana's exact products and limit retain the reviewed national evidence.

New-cell audit: five OK, one explicit Medicaid potassium NOT_FOUND, no mismatch, ambiguity,
skip or acceptance. All three sources pass their floors. Source access dates remain November
14 (Medicaid/BCBSTX) and November 6 (Humana); guide/review date is November 28. BCBSTX's live
URL returned 200; Texas Medicaid returned 403, an inconclusive live check. Keep the intact,
reviewed archived edition and do not claim live revalidation. The deterministic priority lists
now leave 12 jurisdictions: CA, GA, IL, MD, MI, NC, NY, OH, PA, TN, VA and WA.

Reproduce: `node scripts/audit-cells.mjs --state=TX
--guides=tx-potassium,tx-antiplatelets --no-extract`. Next prioritize Ohio (one Medicaid reader
before its complete four-payer batch), then Georgia (Medicaid/CareSource readers). The repaired
Anthem/UHC/Humana sources already support those batches; exact product review is still required.

## Ohio continuation — November 29

Two complete four-payer guides add eight cells: three verified, five partial. UPDL p.27 lists
clopidogrel 75 mg as Preferred without a PA annotation, but omits form. Potassium replacement
has no row; its representative ER tablet is explicitly unconfirmed, not denied or presumed PA.
Anthem OH pp.57/64 lists the clopidogrel oral tablet (Tier 2, QL; omitted strength/limit) and
potassium ER tablets 8/10/20 mEq (Tier 1, blank Notes). UHC's omitted forms/strengths remain
partial. Humana's exact 75 mg and 20 mEq ER products retain the reviewed national evidence.
New-cell audit: seven OK, one explicit Medicaid potassium NOT_FOUND; no mismatch, ambiguity,
skip or acceptance. Original source access dates remain intact; review date November 29.
All four sources pass reviewed floors; Ohio's live source returned 200. The priority reports
now show 11 remaining jurisdictions for each ingredient.

Reproduce: `node scripts/audit-cells.mjs --state=OH
--guides=oh-potassium,oh-antiplatelets --no-extract`; replay its repaired source with
`npm run sources:replay -- --only=oh-medicaid-updl-2026-07`.

## Georgia continuation — November 29

Two complete five-payer guides add ten cells: four verified, six partial. Georgia Medicaid
p.64 potassium chloride generic is P with blank PA/QLL cells; p.61 clopidogrel generic is P
with QLL and blank PA. The source omits forms/strengths; both representative oral products
stay partial, and the numerical clopidogrel limit needs a separate manual lookup. P indicates
lower member copayment, not a numeric tier or automatic PA.
CareSource p.32 explicitly lists oral ER potassium tablets 8/10/20 mEq, Tier 1 with blank
restrictions; its p.17 clopidogrel row omits form/strength and remains partial. Anthem GA
pp.54/60 has the same omissions and exact ER-tablet evidence as the scoped Ohio/Kentucky
editions. UHC stays partial; Humana retains its exact national products and 30/30-day limit.
All ten new-cell checks match, with no mismatch, ambiguity, skip or acceptance. Original access
dates remain November 9 (state/CareSource/Anthem) or November 6 (shared sources); review date
November 29. All sources pass floors; the three repaired state/payer source URLs returned 200.

The generated priorities now leave ten jurisdictions: CA, IL, MD, MI, NC, NY, PA, TN, VA, WA.
Further state expansion waits for the requested PR/conflict and UI/UAT review and backlog
triage. Reproduce: `node scripts/audit-cells.mjs --state=GA
--guides=ga-potassium,ga-antiplatelets --no-extract`; use `npm run sources:replay` for deterministic
protected-source refresh and `npm test` for the complete fixture/data regression gates.
