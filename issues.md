# Issues

- **2026-12-22 · Across-states entry renamed each time a state landed · Fixed.** Code bug.
  `split-formulary.mjs` named a product by its most-listed spelling, counted per record, so every
  new state that reused the UnitedHealthcare and Humana picks moved Dovato to a national list's
  wording and failed five tests. A spelling now counts once per plan document and a strength-free
  spelling wins. Tests: the existing Dovato catalog tests.

- **2026-12-22 · `?med=biktarvy` matched nothing after Louisiana · Fixed.** Code bug. One state's
  pick carried the word "tablet", which split the brand into two products and dropped the
  bare-brand alias. `brandAliases` treats spellings that differ only by a missing form word as one
  product. Test: `src/lib/medicationEntries.test.ts`.

- **2026-12-22 · A fixed batch file did not reach the merge · Fixed.** Code bug. `land-state.mjs`
  combined batches only when the whole-payer file was missing, so a batch corrected after a failed
  merge was ignored (Nebraska). It now rebuilds a whole file older than any of its batches.

- **2026-12-22 · Vermont PDL reader · Open.** The generic reader returns about 4,500 junk rows of
  9,335. Vermont needs a dedicated reader before its cells can be audited.

- **2026-12-22 · Legislature sites that block scripts · Open (known gap).** `pa-rules:live` reports
  BLOCKED, not a failed quote, for CA and NY (403) and CT and IL (TLS chain). Those statutes were
  read by hand.

- **2026-12-01 · PA checklist has no path to missing evidence · Fixed.** Incomplete items
  now focus the relevant input or explicit policy/intake gap within the same request. Radio
  review preserves the selected answer; programmatically focused gap notices show a visible
  outline. Readiness, draft identity and incomplete exports retain their existing rules.

- **2026-12-01 · Shared concentration numerators · Fixed (PR #43 review).** Each slash/comma-listed numerator receives the shared dose unit and denominator, preserving Virginia 0.75 mg/0.5 mL Trulicity against Illinois BCBS. Discrete-dose and concentration-dimension controls reject unlisted values.


- **2026-12-01 · Thousands separators in strengths · Fixed (PR #43 review).** Grouped numbers normalize before dose-list parsing, restoring MassHealth’s 1,000 mg methocarbamol PA finding for a 1000 mg query. Concentration numerators and decimal-list controls pass.


- **2026-12-01 · Molina Illinois legacy reader · Fixed for the pinned edition.** Shaded status cells recover 8,892 products across 389 pages, independently matching status and restriction counts. Header loss cannot silently skip a table. Nonpreferred PA follows the explicit legend; age, opioid and opaque policies remain review inputs. Parenthetical ingredients stay reference-only.


- **2026-12-01 · Illinois HFS zero-row reader · Extraction fixed; policy/form interpretation open.** Physical product bands recover 5,771 rows, matching all 149 pages’ status-column anchors. Headerless pages retain class context; opaque form codes and cover/cell exceptions stay review-only. NON_PREFERRED never implies unconditional PA.


- **2026-12-01 · Ventolin sulfate/base comparison · Fixed (PR #43 review).** The existing albuterol HFA 108 mcg sulfate / 90 mcg base equivalence now applies before strength filtering. Illinois Molina and BCBS Ventolin listings retain their own barriers. Other doses, nebulizer solutions and unrelated inhalers remain distinct.


- **2026-12-01 · Shared-unit strength lists · Fixed (PR #43 review).** Comma-separated doses retain each discrete value, so Kentucky 1 mg estradiol matches Meridian’s 0.5, 1, 2 mg listing. Intermediate values remain excluded; mixed explicit units retain their dimensions.


- **2026-12-01 · IBX Select zero-row BCBS fallback · Fixed.** Two physical grids use
  letter tiers and specialty/preventive combinations. Scoped cells recover 3,209 rows with
  independently matching per-page/tier/flag counts; rider and opaque notes remain review
  findings. No PA inferred from NPD and no clinical edits.

- **2026-12-01 · Wellcare Value Script legacy reader · Fixed.** Physical bands recover
  2,009 independently counted rows, retaining tier carets, PA-new-start, B/D and mail limits.
  Prose/NDC-specific notes remain policy-review findings. No blanket PA from numeric tiers
  and no clinical data edits. Existing pinned archive reused.

- **2026-12-01 · Unconfirmed parenthetical PA convention · Fixed (PR #43 review).** Only
  IL Aetna Belsomra and testosterone change: an explicitly unconfirmed PA convention no
  longer creates a preferred-drug worksheet. Confirmed PA with uncertain criteria remains
  actionable. Exact dataset/app tests and mobile/desktop checks retain other-drug shortcuts.

- **2026-12-01 · Mobile preferred heading slips below fold · Fixed (UAT).** Navigation
  spacing put the last pixels below 812 px during initial layout. Vertical margins 10→6 px
  retain 44 px controls. All 18 measured baseline tasks meet unchanged budgets; viewport
  asserted on every fresh tab. Preliminary browser-handle/scroll failures were harness issues.

- **2026-12-01 · Strength ranges filtered as endpoints · Fixed (PR #43 review).** CareFirst's
  0.05 mg/24 hr estradiol patch now matches Meridian's explicit 0.025–0.1 range. Inclusive
  bounds retain dimensions and source wording; discrete slash lists remain discrete. Dataset
  boundary/unit controls and the actual comparison component pass. No clinical data changes.

- **2026-12-01 · Descriptive restriction columns create Prolia PA · Fixed (PR #43 review).**
  The phrase “outside this pharmacy PDL's PA/ST/QL columns” is now excluded from requirement
  detection. Only MD/DC CareFirst Prolia change in a full dataset comparison. Source wording
  remains intact; explicit PA requirements after column descriptions still trigger worksheets.
  Exact app regressions and live mobile/desktop checks confirm no preferred Prolia PA action.

- **2026-12-01 · Equivalent cream concentrations in comparison · Fixed (PR #43 review).**
  Pennsylvania IBX's 0.1 mg/g estradiol cream was filtered against MA plans' equivalent
  0.01% labels. Semisolid percentages now normalize to a mass fraction; unspecified liquid
  percentages stay distinct from mass/volume ratios. Dataset regressions cover three MA
  plans in both directions and reject a tenfold strength difference. Mobile/desktop checked.

- **2026-12-01 · TennCare zero-row reader · Fixed.** Physical two-column cells recover
  3,160 independently counted products. Cross-page supplies text joins its parent; conditional
  PA wording and class/provider context survive. Unknown `PAW` / truncated `PA, Q` notes
  remain policy-review ambiguities. No clinical claims or capture dates changed.

- **2026-12-01 · Maryland Medicaid zero-row reader · Fixed.** Physical class cells and
  hanging paragraphs recover 1,359 products, with independently matching status/marker counts.
  Superscripts stay outside names; clinical criteria require policy review. Reference brands
  cannot independently validate brand claims. The inset fluoxetine paragraph stays separate.

- **2026-12-01 · Virginia English PDL reader · Fixed.** Generic fallback missed the ruled
  Drug Name / Reference / Notes table. Source-scoped physical bands recover 4,279 rows with
  independently matching page/flag counts; reference brands remain separate. Malformed table
  fixtures fail closed. Clinical claims and capture dates unchanged.

Living audit trail. Each bug: date, area, description, root cause (code bug vs. test bug), status.

- **2026-11-30 · Hyphenated no-PA regression · Fixed (late PR #43 review).** Narrower
  clause boundaries exposed a later `no-PA` mention as affirmative in MassHealth raloxifene.
  Negation now accepts hyphens, including nonbreaking forms, while retaining parentheses/
  dash clause boundaries. Exact dataset guard and synthetic regression pass. Live raloxifene
  has no preferred worksheet; the separate Duavee PA request still opens.

- **2026-11-30 · Unnamed source-form confidence · Fixed for entirely unnamed forms.**
  A bare levothyroxine row could validate a solution claim or contradict Tirosint-SOL's PA.
  Explicit claim forms matched only to unnamed source forms now remain low-confidence and
  ambiguous. Candidate facts remain visible; explicit generic solution and named Tirosint-SOL
  controls still verify. MA: 1,887 OK / three mismatches / 552 ambiguous; no data edits.
  Route-only source labels and complex grouped products remain review limitations.

- **2026-11-30 · Reviewed singleton regression coverage · Fixed.** The cached/replay
  commands selected only floors above one, excluding 14 reviewed Highmark result pages
  that genuinely contain one product. Explicit floor-one entries now join the reviewed
  set; default legacy placeholders remain excluded. Fixture proves valid singleton pass,
  zero-row collapse failure and legacy exclusion. Cached gate now covers 198 documents.

- **2026-11-30 · Preferred raloxifene PA action · Fixed (PR #43 review).** Aetna Better
  Health IL explicitly requires PA, but a Non-Formulary Medications PA Guideline title
  changed the inferred outcome. A negative icon description also swallowed the later PA
  clause. Ignore the source title only during detection and bound negation at parentheses/
  dashes; retain original reasons. Real nonformulary findings still have no routine PA.
  Pure/app regressions and live mobile/desktop request opening pass.

- **2026-11-30 · Low-confidence audit successes · Fixed (PR #43 review).** Agreement
  with a different strength or fuzzy product match bypassed uncertainty when the row verdict
  was OK, including nonformulary designations. Every low-confidence result is now ambiguous.
  Isolated strict CLI regression fails for 20 mg backed only by 10 mg, while exact 10 mg
  passes. MA now 1,979 OK / 459 ambiguous / four mismatches; no data edits or acceptances.

- **2026-11-30 · CountyCare zero-row BCBS fallback · Fixed.** Both cited January/July
  editions use Preferred / Preferred-PA, not the generic BCBS label structure. Source-scoped
  physical tier cells now recover 1,887 / 1,871 rows with independently matching status and
  restriction counts; unknown or missing cells fail closed. Generic reference brands and
  literal AGE flags retain their proper meaning. No clinical edits.

- **2026-11-30 · Comparison substitutes disjoint strengths · Fixed.** UHC's own strength
  split was already correct, but NYRx's only 500 mg listing appeared as covered for a
  625/750 mg query. Strength filtering now applies to every finding/plan, even without
  a matching opposite-role row. Disjoint named strengths return unknown. Unit-aware mass
  and concentration comparisons prevent false numerical equivalence. No clinical data edits.

- **2026-11-30 · Audit formulation matching · Fixed for observed cases.** A shared vaginal
  or oral route masked different dosage forms; insert was itself classified as the vaginal
  route. Separated insert and require compatible explicit forms/routes. Solid preference now
  retains unnamed-form rows rather than manufacturing a capsule-only contradiction. Strength
  mismatch detection includes mEq, preventing 40 mEq evidence from contradicting 20 mEq.
  CLI regressions pass; MA audit 2,222 OK / four mismatches / 216 ambiguous, zero accepted.
  Unknown source forms, grouped labels and release mechanisms still require review.

- **2026-11-30 · NY UHC inverse BOGL banners · Fixed.** Three menopause records selected
  the covered generic but enabled a brand-required banner. PDL pp.37/39/40 list the generics
  at tiers 1/2/2 and corresponding brands CLIMARA/PROMETRIUM/VAGIFEM as E. Cleared only
  those BOGL flags/notes; retained all barriers, quantities, citations and capture dates.
  App tests cover all three and retain the genuine MassHealth Ventolin BOGL control.

- **2026-11-30 · NY UHC Provera role · Fixed.** Tier 4 alone had been assigned PA outcome,
  despite the record admitting no PA flag. Pinned January 2026 commercial PDL p.39 confirms
  no PA/ST/QL symbols. Moved only this item to alternatives with a Tier 4 note; preserved
  citations and source capture date. App regression checks no barrier or request action.

- **2026-11-30 · MassHealth Table 3 missing archive · Fixed.** The old manifest fetch timed
  out while a separate cache retained 35 rows. Targeted archival capture now succeeds (200),
  passes the secret scan, and matches all older parsed facts. Independent physical row count
  35, PA count 28; regression floor 28. Archive/index/registry agree. Source availability gap;
  clinical records and dates unchanged. Four other archive gaps remain.

- **2026-11-30 · Cell auditor trusted invalid cached rows · Fixed.** Extraction failure or
  `--no-extract` could leave nonempty stale/wrong-edition/below-floor rows supplying verdicts.
  The auditor now shares registry cache validation, rejects unpinned sources, and reports
  reason codes in `sourceIssues` and skipped checks. Strict all-skipped fixtures fail. Live MA
  found an unpinned 35-row Table 3 cache; a fresh read does not establish an archive pin.
  Highmark six-guide counts stay 216 OK / 38 ambiguous. Code bug; no claim edits.

- **2026-11-30 · Stale audit acceptances reused after claim/fact changes · Fixed.** Identity,
  verdict and raw source text did not bind the reviewed claim or decoded flags/edition.
  Acceptances now require both claim and complete matched-source fingerprints. Unchanged
  reviews reuse; changed claim, same-raw decoded flags and reissued archives invalidate reuse.
  All 274 historical entries stay in the ledger as history and require fresh review when
  findings recur; none were backfilled or newly accepted. Code bug; clinical data unchanged.

- **2026-11-30 · Renewal evidence required for initial PA requests · Fixed for labeled clauses.**
  Initial ALL sets included explicitly labeled renewal/reauthorization statements. Those
  statements now remain verbatim reference notes with source links, outside initial ALL/ANY
  scoring. Worksheet and exports state initial authorization. Renewal-only excerpts keep the
  initial-policy check unresolved. Illinois Sustenna has three initial radio groups; evidenced
  initial criteria complete the criteria check without renewal answers. Clipboard/PDF and
  mobile/desktop checked; synthetic answers cleared. Code bug, no source/data rewrite.

- **2026-11-30 · Audit conflated nonformulary status with absence · Fixed.** All nonformulary
  items were treated as claims of physical absence. Now explicit source designations, actual
  absence claims and PA/ST assertions are checked separately. A missing row or generic alias
  cannot prove named-product nonformulary status. Preferred nonformulary tiers do not turn
  exception-route quotations into PA flags. Six-guide Highmark findings: 216 OK, 38 ambiguous,
  zero mismatches/skips or acceptances. Clinical records unchanged; code bug.

- **2026-11-30 · Highmark result-table extraction · Fixed for 127 archived pages.** The
  MassHealth HTML reader ignored Highmark's image-backed status cells. Scoped five-cell
  parsing now validates result totals and literal icon meanings, without importing legends or
  mobile class text. All 2,788 result rows and per-page PA/QL/day-limit counts match. 113 real
  multirow floors added. Unknown statuses and opaque policy notes remain ambiguous in audits;
  secondary generic labels cannot validate generic coverage. Code bug; no clinical edits.

- **2026-11-30 · Worksheet readiness without policy or routing · Fixed.** Unknown approval
  criteria previously vanished from the checklist, allowing a generic draft to appear complete.
  Unknown criteria now remain unresolved; unverified intake/form routing adds its own pending
  item. Visible instructions and copied/PDF drafts retain both gaps. ALL/ANY wording asks for
  documentation instead of promising approval. Maryland CareFirst synthetic case stays 4/6
  after all generic fields are filled; exports remain incomplete. Mobile/desktop checked, PDF
  independently read, clipboard restored and worksheet cleared. Code bug; no clinical data edit.

- **2026-11-29 · Kaiser California reader · Fixed.** MAS header and full-width border rules
  skipped California's multiline/per-column table. Reused cell parsing with a scoped header
  and physical border rule, rejecting populated unknown tiers and unreadable grids. All 3,241
  products match independent tier/indicator counts; floor 2,593. Common-six Kaiser: 55 OK,
  three missing matches, four ambiguities, zero skips. Code bug; no coverage claims changed.

- **2026-11-29 · Formulary Navigator JSON reader · Fixed for the consistent Anthem archive.**
  JSON source bytes were always marked unsupported. Added a scoped profile/NDC/tier/boolean
  contract and exact-product grouping with retained NDCs. Anthem VA: 40,265 groups / 169,059
  NDCs, independently matching totals and weighted flags; reviewed floor 32,212. Wrong profiles,
  malformed flags and conflicting NDC coverage fail before writing. Code bug; no clinical edits.
- **2026-12-23 · Aetna VA service authorizations · Fixed.** Alternatives the export files as State PDL
  Non-Preferred read "no PA flag" and showed as unrestricted; the Virginia PDL p.1 requires a service
  authorization for non-preferred drugs. Notes corrected; Farxiga, insulin lispro, Pulmicort
  suspension and progesterone left as the statewide list files them preferred. Data bug.
- **2026-11-29 · Aetna VA JSON contradictions · Open, source-side.** Pinned v37 gives the
  same dapagliflozin NDCs 33342058607 / 33342058507 incompatible preferred and QL statuses.
  The new reader refuses these bytes rather than deleting a variant. Keep unreviewed until a
  corrected publisher edition is obtained and pins deliberately updated. Evidence/stop rule:
  data-sources.md, Virginia structured formularies. No false validation pass granted.

- **2026-11-29 · California Anthem reader · Fixed.** Its full-width table and multiline
  header were rejected by the two-half Select reader. Reuse physical tier cells with a scoped
  header; preserve OC/$0 annotations, reject unknown tiers and identifiable unreadable grids.
  All 2,195 rows match independent tier counts; floor 1 → 1,756. Two reader/driver fixtures and
  common-six audit cover the change (86 OK, one ambiguity, no Anthem skips). Code bug; no
  coverage claims changed.

- **2026-11-29 · Ohio audit BvG aliases · Fixed.** UPDL glossary p.3 defines BvG as brand
  preferred over generic, but the matcher treated parenthetical ingredients as generic coverage
  evidence. Root cause: code bug. BvG rows now contribute only brand names; source AR/PA/ST
  markers stay out of name keys, while forms still inherit from the raw row and restriction
  facts remain intact. CLI fixtures cover separate generic PA evidence, absent generics and
  U-100 step versus U-200 PA. Ohio Medicaid: 506 → 524 OK; unresolved 122 → 104, with zero
  acceptances and no other payer changed. Two formerly ambiguous AR rows now need explicit
  age-rule review (Procentra/Protonix); one inhaler combination becomes ambiguous rather than
  borrowing brand evidence. No coverage records changed.

- **2026-11-29 · source replay dates · unchanged bytes re-stamped — Fixed.**
  The second Illinois replay changed only `fetched_at`; `fetch()` always returned today's
  timestamp for archive bytes, even when the prior source hash matched. Root cause: code bug.
  Preserve the existing fetch date when hashes match, including explicit refresh; changed
  bytes receive a new date. A frozen-clock regression covers cached/archive refresh and a
  changed edition. Canonical guide capture dates and archive pins were unaffected.

- **2026-11-29 · Illinois Prime reader · Fixed.** The six-tier Marketplace header differs
  from the other Prime guides; dispatch and exact header recognition skipped every product.
  Root cause: code bug. Physical ruled rows now recover all 3,768 products on pages 16–151,
  matching independent tier and PA/QL counts. Floor 1 → 3,015; damaged grids fail explicitly.
  Three reader/driver regressions pass. No clinical records or source pins changed.

- **2026-11-29 · barrier actions · nonformulary findings offered routine PA — Fixed.**
  The hero called every barrier "Needs plan approval" and opened the first item's PA worksheet,
  even when it was unlisted or excluded. Root cause: code bug, treating all `paRequired` outcomes
  as PA. The neutral summary now opens the first actual PA/step item; nonformulary cards keep
  the source finding, direct readers to exact-benefit/exception confirmation, and retain only
  the after-denial appeal. Their badge no longer invents an exclusion from absence.
  Mixed-list/open-signal and all-nonformulary regressions pass. NY Excellus SGLT2 checked at
  375×812 and 1280×800; MassHealth albuterol's true PA shortcut still opens its worksheet.


- **2026-11-29 · Ohio UPDL reader · tables read twice, headings filed as drugs — Fixed.** Where
  two class tables share a page, each was read to the page end: 2,148 rows, 621 of them repeats.
  Root cause (code bug): the table end ignored the next heading. Now 1,453 distinct rows; only
  heading rows and repeats were lost. The floor moved 1,719 → 1,162, and the registry check
  fails `DUPLICATE_ROWS` / `HEADING_ROWS`, since a floor cannot see an inflated count. About
  eight ruled cells still hold two products on one line (fluoxetine/fluvoxamine, p.49); their
  status is right, so they are left merged.
- **2026-11-29 · Texas PDL reader · last row above the footer dropped — Fixed.** A fixed cut at
  y=690 lost seven products on pp.30-54 (Anoro Ellipta, Cardizem, mycophenolic acid among them).
  The cut now comes from the footer's position: 2,346 → 2,353 rows, floor 1,877 → 1,882.
- **2026-11-29 · source checks · passed without checking — Fixed.** `sources:check-cached`
  reported "0 need work" with no row cache on disk, `sources:replay` validated cached rows
  instead of re-extracting, and `audit-cells --strict` exited 0 with every check skipped. Root
  cause (code bug) in each: absence of evidence counted as a pass. The cached check prints
  `NOT CHECKED` (an error under `--require-rows`), the replay passes `--refresh`, and `--strict`
  fails on unresolved findings or when skipped checks outnumber read ones.
- **2026-11-29 · audit wording · "X is preferred, but Y needs PA" read as a PA claim on X —
  Fixed.** `affirmative()` in `audit-row-facts.mjs` now drops the clause about the sibling
  product before looking for PA or step wording.
- **2026-11-29 · apply-cell-fixes · silent or ambiguous edits — Fixed.** A fix without a `why`,
  a `setField` without a value, a move onto a list that already has the item, and an `editItem`
  matching both lists are refused; a batch with any refusal writes nothing.
- **2026-11-29 · result card · "Not on the PDL" tiers headed "Preferred option" — Fixed.** About
  60 more cells whose `tier` text is itself the finding (not on the list, UHC "E") now read
  "Coverage not confirmed". `coverageUnconfirmed()` tests the tier wording; a "not listed, but
  considered preferred" tier still counts as covered.
- **2026-11-29 · across states · every partly verified pick counted as unknown — Fixed.**
  Clopidogrel showed Medicaid coverage as unknown in states where the PDL lists it. A partial
  pick the plan lists now counts as covered; a state's all-covered star still needs every cell
  verified. Texas Medicaid clopidogrel moved to verified (PDL p.75: a listed name includes all
  dosage forms).
- **2026-11-29 · pre-push hook · a test rewrote the repository's git config — Fixed.** Under
  the hook, `GIT_DIR` reached `inventory-cli.test.mjs`; its `git init` and `git config user.*`
  set `core.bare = true` and a fixture identity in the shared `.git/config`. The push was
  refused, both values were restored, and no commit carried the wrong identity. The push check
  clears the repository variables and the test uses a cleaned environment (checked against a
  decoy repository). Root cause: test bug exposed by the new hook.
- **2026-11-29 · coverage detail · review bookkeeping shown to readers — Fixed.** Notes carried
  `[Audit ...]`, `[Sonnet check ...]`, checkpoint names and capture-date sentences (3,825 of
  6,484 cells). Cards now pass notes through `readerNote()`, which keeps what a review entry
  found ("Reviewed 2026-11-06: ...") and drops model names, script paths and checkpoint names.
  A first cut deleted the entries whole and left stale first readings that contradicted the
  card (UHC Kentucky famotidine); caught in UAT, pinned by a test. Root cause: code bug.
- **2026-11-29 · result card · a pick the plan list does not confirm read as covered — Fixed.**
  130 cells whose tier or restriction says coverage is unconfirmed or "not a PDL class" (five
  of them the new Medicaid potassium cells) were headed "Preferred option" and, under Coverage
  detail, told the doctor the plan "is likely to cover" the drug. Root cause (code bug): the card
  never read the wording the across-states view already treats as unconfirmed. Both now use
  `coverageUnconfirmed()` in `src/lib/paRequest.ts`; the card is headed "Coverage not confirmed"
  and repeats the plan note. Test in `ResultCard.test.tsx`.
- **2026-11-29 · potassium and clopidogrel review · four cell corrections, one question open.**
  Read all 64 new cells against the archived documents: picks, tiers and restrictions match.
  Fixed: brand Plavix added as a PA item for Kentucky and Texas Medicaid (non-preferred column;
  Texas PDL p.3 states the PA rule), Florida Blue tier named as its legend does, and the Mass
  General Brigham note no longer denies the Klor-Con rows printed on p.50. Edits in
  `scripts/data/review-fixes-2026-11-29-round2.json`; tests in `formulary.test.ts`. Open: the
  across-states view shows every partial pick as Unknown, so clopidogrel reads "10% preferred"
  across ten Medicaid plans whose lists name it as preferred.
- **2026-11-29 · exact-label alternatives/barrier duplicates · Fixed for all six exact cases.**
  Four VA Anthem NSAIDs, TN adalimumab-adbm and NC fidaxomicin appeared in both lists.
  Removed only the alternatives; existing barriers and all matching citations remain.
  Added an all-guide semantic guard and removed six resolved exceptions. Seven broader
  preferred-pick/barrier splits remain under review. NC generic levothyroxine's Tier 2
  transcription also corrected to printed Tier 1, retaining the brand's Tier 2 finding.

- **2026-11-29 · audit CLI scope · Fixed.** A mixed list of valid and misspelled requested
  guides silently omitted the unknown IDs, producing a partial report. Every explicit ID
  must now exist in the selected state. Unknown/repeated flags, empty values and values on
  boolean flags fail before source extraction or output writes. Isolated CLI regression
  covers the original failure, wrong-state IDs, malformed arguments and valid selection.

- **2026-11-29 · North Carolina Prime reader · Fixed for the reviewed archive.** Rotated
  eight-column headings did not fit the existing Prime reader. A scoped physical-row reader
  now emits 2,444 products on 74 pages, including 124 literal-A conditional ACA rows. Numeric
  anchors alone would miss those rows; independent counts now include A and all indicator
  columns. PA/step/quantity limits remain separate; incomplete headers and unknown indicators
  fail closed. Three source fixtures and full archived replay protect the new floor of 1,956.

- **2026-11-29 · UAT-001 · release-specific prices · Fixed, high.** By plan → New York →
  Diabetes → NYRx → first diabetes pill: the “metformin ER (generic Glucophage XR)” alternative
  displays IR metformin GoodRx $29.63 / Cost+ $5.32 and IR product links. The plain metformin
  cash matcher did not distinguish ER. The existing form guard now suppresses IR amounts and
  pinned links for ER/XR/SR labels or separate strengths. IR and captured ER combination
  controls pass; live mobile and desktop NYRx cards checked. No new capture inferred.
- **2026-11-29 · UAT-002 · comparison strength identity · Fixed.** New York → Diabetes →
  UHC → first diabetes pill → Compare plans: requested IR metformin 500/850/1000mg also returned
  the plan's 625/750mg PA/exclusion finding. Root cause (code bug): the product key ignores
  strength, so every listing of the molecule and form matched. `productFindings()` now leaves a
  barrier printed for other strengths off when the plan lists the asked strengths freely, and
  the free listing off when the asked strength is the barred one. 234 of 43,411 product lookups
  changed, none became empty. Tests in `medicationLookup.test.ts`.

- **2026-11-28 · shared formulary readers · Humana missing, Anthem wrapped names split.**
  Humana Premier Rx's ruled three-column table had no usable extraction. Anthem Select's
  baseline-based parser moved trailing words into the following drug and dropped final
  strengths. Scoped physical-row readers now match independent tier counts: Humana 2,289;
  Anthem KY 2,321, GA 2,184, OH 2,361, VA 2,374, NY 2,385. Small inline indicators retain
  their line position; no index or additional non-Part-D appendix is treated as a covered row.
  Five legacy floors strengthened, KY floor raised; California's different single-column
  Anthem format remains unsupported. Status: **Fixed for the reviewed editions**.

- **2026-11-28 · cash · a note in a captured quantity was read as a combination strength — Fixed.**
  Dabigatran's Cost Plus quantity ends "(110mg/150mg priced the same...)"; `comboPairs` took that as a
  110/150 pair, so all 11 "75 mg / 110 mg / 150 mg" alternative names lost the 75 mg price. Root cause:
  code bug. `strengthMismatch` now ignores parenthetical notes when looking for a captured pair;
  regression test in `src/lib/cash.test.ts`.
- **2026-11-28 · antibiotic source conflicts · presentation corrected, benefit questions open.**
  DC PDL p.11 prints vancomycin solution in Preferred and PA; generic solution is omitted from
  actionable choices until exact-product confirmation, with both findings retained in detail.
  MassHealth p.59 minocycline strength-specific status conflicts with p.431 criteria; the
  criteria note now explicitly asks for confirmation. BCBSMA suspension no longer carries the
  macrocrystals name. These source conflicts remain open, with no blanket acceptance.


- **2026-11-28 · cash review · dabigatran single-strength requests still borrowed 75 mg.**
  Claude's list-price fix left pricing commentary in the single-amount comparison and removed
  genuine parenthetical combination strengths. Regressions reproduced both failures. Normalize
  only pricing commentary consistently; preserve genuine pairs, select pinned 110/150 mg
  variants, and reject uncaptured 220 mg. Removed the obsolete equal-price annotation because
  the newer pinned snapshot has distinct variant prices. Status: **Fixed**, no live price change.

- **2026-11-28 · independent Kaiser review · shaded headings hid 166 drugs.**
  Whole-page tier-cell counting found 1,841 anchors versus 1,675 emitted rows. The extractor
  ignored shaded rectangles that replace thin row borders, merging drugs on either side.
  Both rectangle edges now close rows. Driver regression reproduced the loss; full replay
  emits 1,841 rows, matching independent counts. Floor raised to 1,473. Status: **Fixed**.
- **2026-11-28 · tier-reader continuation · blank-page reset covered.** A synthetic three-page
  PDF-driver fixture reproduced lost headerless continuation after a blank page. Blank pages
  now preserve inherited tier columns; nonempty index/unsupported pages still clear them.
  No archived live reproduction has been found for nonempty section dividers; that case stays
  open rather than carrying columns blindly. Status: **Blank-page case fixed**.

- **2026-11-28 · routine tests · reviewed cache regressions now checked.** `npm test` now
  runs `sources:check-cached`: current protected row caches must meet archive/edition/signature,
  layout, row-count and page-error invariants. Missing caches are explicitly UNVALIDATED rather
  than passes; the strict full checker still fails those and legacy gaps. CLI fixtures cover
  fresh clones, collapsed rows, stale/wrong editions, failed pages and archive drift. Status:
  **Fixed for available reviewed caches**; 214 one-row-floor sources remain outside this mode.

- **2026-11-28 · Maryland UHC PDP reader · names and scope corrected.** The generic reader
  emitted glyph/brand-column text inside names, spilled wrapped names into adjacent rows and
  read appendix content. A scoped four-column reader now yields 1,912 clean rows on pp.31–94,
  matching physical tier anchors; appendices rejected. G-row reference brands no longer cause
  false brand-presence contradictions. Existing PDP audit: 135 OK, seven ambiguous, zero
  mismatches/skips. The broader MD audit still has unsupported Medicaid/Aetna sources and
  other payer findings; those remain open. Status: **Reader fixed**, not blanket data acceptance.

- **2026-11-28 · cached-source guard · JSON null was mistaken for a missing cache.**
  The cached mode tested parsed-data truthiness, so a present file containing null could be
  reported UNVALIDATED. It now distinguishes physical absence from corrupt/invalid extraction
  data; null and malformed JSON fail. A temp-repository CLI regression reproduced the bypass.
  Status: **Fixed**. The full strict source checker is unchanged.

## Fixed

- **2026-11-28 · source extraction · DC PDL and AmeriHealth yielded no rows.**
  Added source-scoped physical-table readers. The PDL yields 1,963 rows on 61 table pages;
  AmeriHealth 5,264 rows on 210 pages. Explicit headers reject indices/prose; physical dividers
  keep separately positioned right-column bullets in PA, instead of guessing from centered
  heading text. Fixtures preserve wrapped names, table borders, letter status codes and limits.

- **2026-11-28 · comparison · partial or non-PDL picks counted as preferred with no PA.**
  Root cause: empty restrictions defaulted to preferred and ignored record verification/tier
  uncertainty. Preferred picks must now be verified and free of explicit uncertainty wording;
  otherwise Unknown retains their sources. Explicit alternative and barrier findings keep
  their own evidence. Alabama tamsulosin now counts two of three plans, with Medicaid Unknown.
  Library/UI fixtures cover counts, independent findings and no false all-preferred confetti.

- **2026-11-28 · data · PR follow-up found bumetanide route and doxycycline indication errors.**
  Removed unsupported bumetanide oral solution from BCBS MA and Kaiser CA alternatives,
  retaining tablets. Removed periodontal-dose doxycycline 20 mg from 32 infection-guide
  alternatives across 17 jurisdictions, retaining separately listed antimicrobial strengths.
  A valid TX alternative names furosemide oral solution and was retained. Exact-name fix log,
  official label evidence and all-guide semantic guards are in the review-corrections notes.

- **2026-11-28 · audit · aliases lost route qualifiers and full-word PA was ignored.**
  Bare aliases now inherit their row's dosage form; injection brands cannot become oral-tablet
  matches. Oral powder/packet forms remain distinct, including the potassium-specific PACK
  abbreviation without reclassifying unrelated starter packs. Written-out affirmative PA
  requirements retain quantity/age conditions; negated phrases add no restriction. Pure
  semantic fixtures cover both paths. No clinical claim was changed to silence the audit.

- **2026-11-28 · data · `(none on PDL)` rendered as an Illinois alternative.**
  Root cause: a source absence note was stored in the product list. Removed the only matching
  placeholder across all guides, retained the note in coverage detail and removed its resolved
  cash-gap ledger entry. A semantic guard rejects absence placeholders as alternatives.

- **2026-11-28 · source extraction · Source+Rx rerun lost all rows behind rotated headings.**
  A stale cache had hidden a zero-row result. A source-specific reader now uses the two
  explicit headers, six physical column edges and row-rule endpoints. It extracts 4,298
  rows on 128 pages, including PA/ST/dispensing-limit bullets, with a 3,500-row floor.
  The audit distinguishes explicit BRAND - ingredient rows from reference-only brands in
  generic parentheses, fixing a false Dexilant step mismatch without changing the sourced claim.

- **2026-11-28 · source extraction · Alabama Medicaid and Blue Advantage had no working layouts.**
  Added explicit-header, physical-cell readers: Medicaid 1,463 drug cells on 26 pages;
  Blue Advantage 2,235 rows on 72 pages. Grey class-policy bands and `none` placeholders are
  excluded. Centered Medicare headings do not define column edges; vertical rules do, so
  PA notes cannot contaminate numeric tiers. Source-scoped numeric tiers leave CareFirst strict.
  Row fixtures and both focused source gates pass. Existing cell flags still require review.

- **2026-11-28 · audit · potassium chloride was stripped to an empty drug name.** Both words
  were treated as removable counterions, causing 22 skipped checks in the new MA guides. Mineral
  pairs now remain intact; K-Tab and the CPCR capsule abbreviation are recognized. MassHealth's
  `#` brand rows no longer supply exact parenthetical generic aliases that contradict the
  generic's own listing. Fixture tests protect ordinary salt handling and brand/generic separation.
- **2026-11-28 · source extraction · full MassHealth PDF yielded zero drug rows.** Added a
  reader for the explicit Alphabetic List, stopping before clinical-criteria prose. Column
  indentation joins continued lines across blocks, columns and pages; `#` retains the brand-PA
  exception rather than making the generic restricted. Fixtures cover limits, footers,
  table-of-contents false starts and continuation boundaries. This validates listing flags;
  it does not extract structured approval criteria from later policy pages.
- **2026-11-28 · validation · cash-gap count could hide a regression.** A newly unpriced drug
  passed if another gap closed or the ceiling had slack. Root cause: **test/validator bug**.
  Exact names now form a reviewed offline ledger; new and resolved identities are both reported.
  One shared enumerator excludes illustrative/future cells and no-covered-agent placeholder
  picks, retaining actual alternatives. A fixture closes one gap and opens another at the same
  count. Historical count notes remain in `cash.ts`; no numeric ceiling gates the suite.
- **2026-11-28 · data · wrong-route/indication alternatives.** PR #38 identified AL topical
  erythromycin 2% as oral, DC Medpura hydrocortisone cream as an oral steroid, and MA tadalafil
  10/20 mg ED strengths as BPH alternatives. Root cause: **data errors**, conflating payer
  listing with clinical interchangeability. Removed those products while retaining the separate
  oral hydrocortisone/erythromycin entries. Sweeping all BPH alternatives found and removed an
  NC Adcirca PAH listing too. Official label evidence and exact edits are in
  [review-corrections-2026-11-28.md](docs/review-corrections-2026-11-28.md); all-guide regression
  tests protect route/indication without freezing the list of guides.
- **2026-11-28 · data · clinical review of the AL/DC/MA common-drug cells.** Root cause: **data
  errors**, mostly a correct document read presented as the wrong thing. Fixed: H. pylori kits
  listed as PPI/P-CAB alternatives (10 rows, incl. MD CareFirst); a Kaiser Mid-Atlantic vonoprazan
  cell shown as "Preferred option" though the plan does not cover it; a BCBS AL vonoprazan cell
  rendering "In plan: covered" for a drug the list never names; AL Medicaid's nitrofurantoin pick
  (the PDL prefers the twice-daily generic, and only brand Macrobid needs PA); a bumetanide
  injection read as an oral solution (BCBSMA, and the same wording in CA Kaiser); prazosin as a BPH
  alternative (AL, OH); deflazacort both covered and PA (BCBSMA); Prevacid SoluTab filed as a
  barrier though MassHealth prefers the brand. Five picks the plan document does not list now say
  "coverage not confirmed". Status: **Fixed**, with regression tests in `formulary.test.ts`;
  evidence in [review-corrections-2026-11-28.md](docs/review-corrections-2026-11-28.md).
- **2026-11-28 · cash prices · alternatives lose correct prices when the name is passed as the
  strength.** `PrescribeOptions` now calls `goodRxPrice(row.cashName, row.cashName)`.
  `strengthMismatch` treats "vaginal", "sublingual", "chewable" and "ODT" in that string as a
  different product unless the captured quantity repeats the word, so Vagifem, Yuvafem and
  estradiol vaginal cream 0.01% lose prices they had on main. `comboPairs` misreads "1-5 mg-mcg"
  (Jinteli) and Ventolin HFA's 108 mcg sulfate strength no longer matches the 90 mcg base capture.
  Percent strengths and devices are still unchecked: tacrolimus 0.03% shows the 0.1% price and
  ProAir RespiClick showed the HFA price. Fixed with explicit captured-form metadata, paired-unit
  parsing, percent concentration checks, a label-backed HFA mass alias and HFA/device separation.
  Captured Vagifem/Yuvafem, vaginal cream, Jinteli and Ventolin regressions pass; uncaptured
  concentrations/devices stay unpriced. Root cause: **code bug**. Status: **Fixed 2026-11-28**.
- **2026-11-28 · app · switching back to the loaded guide does not cancel a pending load.**
  `switchGuide` returns on `id === guide.id` before bumping `guideRequest`, so the earlier load
  previously resolved with a current token and moved the tabs. Fixed with token invalidation on return,
  preserving initial deep-link hydration. Deferred-load regression, all 28 app tests and live
  DC↔MA navigation pass. Root cause: **code bug**. Status: **Fixed 2026-11-28**.
- **2026-11-28 · tests · the inventory floor compares HEAD with itself on a clean checkout.**
  `check-inventory.mjs` defaults `--base` to `HEAD`, which only protects uncommitted work; a
  committed removal passed `npm test`. Fixed: default merge-base baseline fails closed if unavailable,
  with a temporary-repository test covering a committed deletion. Archive changes select the
  secret scan; priority outputs and inventory scripts select their gates. Root cause: **test
  bug**. Status: **Fixed 2026-11-28**.
- **2026-11-28 · archiver · guide-local IDs silently dropped different URLs.** `archive-sources`
  deduplicated reference IDs globally, even though references are scoped to guides. Two cited
  MassHealth URL editions were omitted and targeting their IDs refreshed another edition instead.
  `guideSourceTargets` now keeps both URLs under stable suffixed archive IDs. URL selectors also
  preserve query-string equals signs. Regression tests cover both defects; older archive bytes
  were restored and missing editions archived separately through the existing secret scanner.
- **2026-11-28 · app · a late guide load overwrote another view's URL after unmount.** A slow TX
  load could finish after the test/app view unmounted and push `?guide=tx-inhalers` into the next
  view. Root cause: **code bug**, exposed by a timing failure. Unmount invalidates the request;
  stale completions also cannot mark hydration complete. A deferred-promise regression protects
  the URL. Medication-map UI fixtures now load one state's guide; the data-layer suite still
  checks all states, reducing redundant full-dataset work without relaxing assertions/timeouts.

- **2026-11-28 · cash prices · alternatives borrowed another strength's price.** `PrescribeOptions`
  passed only the name to cash helpers, bypassing the strength checks used by preferred picks.
  Root cause: **code bug**. It now passes the product label as strength/form input for both vendors'
  amounts and URLs. Regressions cover an uncaptured ciprofloxacin strength and a captured
  atorvastatin variant. Live AL tadalafil 2.5 mg keeps a dose-pinned GoodRx link without the 5 mg
  quote and displays the correct 2.5 mg Cost Plus snapshot at 375×812 and 1280×800.

- **2026-11-28 · tests/SEO · unchanged data failed the next day.** `build-seo --check` used the
  current date for the root sitemap and llms.txt. Root cause: **code bug**, not stale MA/DC guide
  output. SEO now uses the latest source/review date; a simulated future-date regression guards
  deterministic regeneration. Generated guide-index parity plus a Git inventory loss check
  replace the 522-ID test array without weakening accidental-removal detection.

- **2026-11-28 · priority rankings · false combination and ingredient matches.** The old state
  report concatenated all drug text, so separate ingredients could satisfy a combination and
  combination-only mentions could satisfy a single ingredient in the reverse word order. It also
  counted example cells and no-covered-agent placeholders. Root cause: **code bug**. Fixed with
  per-product ingredient matching, explicit salt handling, shared medication-entry filtering and
  fixture regressions. A first FDA prototype also matched generic-labeled CMS claims to same-named
  NDA injections; the queue now excludes generic-label claim groups, with a regression fixture.

- **2026-11-23 · audit (scripts/source_rows.py `tiered`) · back-of-book index rows read as tier rows.**
  BCBS AL's index prints "doxycycline hyclate tab 100 mg ........ 3" (3 = page), so the audit flagged the
  tier-1 doxycycline pick as tier 3 and matched every Blue Advantage drug against index lines. Only spaced
  ". . ." leaders were skipped. Root cause: **code bug**. Fixed: any run of 4+ dots (spaced or not) marks an
  index line. No Python test harness exists for source_rows.py; the AL re-audit (FLAG_MISMATCH 1 → 0) is the
  check.

- **2026-11-22 · audit (scripts/source_rows.py) · the deterministic audit checked nothing outside MA.**
  The extractor only knew four MassHealth-era layouts, so 391 of 432 cached sources gave 0 rows and every
  check for the 15 common-drug states (Nov 8-21) was SKIPPED while the ledger reported cells as verified.
  It also re-fetched live documents instead of the archived edition the records cite. Root cause: **code
  bug** (no generic layout, network before archive). Fixed: `pdlcols` and `tiered` generic layouts
  (column spans from header midpoints, because TX/NC PDL headers are centred), archived bytes first
  (`--live` for the current edition), `scripts/audit-states.sh`. The queue item now runs the audit
  before the Sonnet check.
- **2026-11-22 · data (common-drug topics) · review fixes from PR #33.** 333 absence-inferred
  "nonformulary" items removed from Humana PDP copies in 9 states (the Humana guide says to ask whether
  an unlisted drug is covered; NY/CA/VA/IL already followed this); 33 cells whose note admitted an
  assumed form or asked a human to confirm moved verified → partial (new test); Voquezna 10 mg picks
  moved to 20 mg (the healing dose); ranitidine items annotated as withdrawn (FDA, April 2020); VA
  Wellcare tagged as reused from IL. Label sigs: the Macrobid rule's regex missed "nitrofurantoin
  (monohydrate…" so 2 cells kept "5 days (label)"; a Macrodantin (macrocrystals, four times daily) row
  was missing; the amoxicillin capsule sig offered the 875 mg tablet dose. Root cause: **code bug** in
  the sig table and **data bug** in reused records.

- **2026-11-11 · PA worksheet lost entries on hide/reopen.** Answers now stay in tab memory for the same guide, plan, class and request. Clear worksheet or reload to discard. Verified on mobile and desktop.

- **2026-10-22 · build (deploy) · the live site stopped updating after PR #21.** The Deploy to
  GitHub Pages runs for PR #22 and PR #23 failed at Build: `tsc -b` found 49 type errors
  (`noUncheckedIndexedAccess` on `AUTOIMMUNE[n]`/`PSYCHOSIS` destructuring in `src/lib/icd10.ts`,
  an optional `preferredRestriction` passed as `PaItem.reason` in `ResultCard.tsx`, and a Node-only
  test with no `@types/node`). Root cause: **test bug** — `npm test` ran vitest only, which strips
  types, so both PRs merged green. Fixed: named ICD-10 constants, a PA/step fallback reason, the
  node test excluded from the app tsconfig, and `npm test` now runs `tsc -b --noEmit` first.

- **2026-07-08 · code (scripts/archive-sources.mjs) · two real bugs caught by PR review on the
  redaction feature, both fixed same-day.** (1) **Fixed-length redaction could corrupt binary
  files**: the original `redactSecrets()` replaced a matched secret with the literal string
  `[REDACTED]`, a different byte length than what it removed — harmless for the HTML files seen so
  far, but a real corruption risk the moment a match ever landed inside a PDF's byte-offset-
  dependent structure (xref table, stream `/Length`). Root cause: **code bug** — didn't consider
  that the redaction function is applied uniformly to every fetched buffer regardless of format,
  not just the HTML files where the first incident happened. Fixed by masking every match
  character-for-character (`'*'.repeat(match.length)`), so no replacement ever changes a file's
  byte length. (2) **18 manifest entries claimed `ok: true` with a `saved_path` that was never
  actually committed** — orphaned by an old id scheme (`stateSourceId()` used to slice/truncate the
  URL string directly; it was rewritten at some point to a proper sha256-based hash, silently
  orphaning every entry keyed under the old scheme, since the archiver only ever adds/updates
  entries for ids in the *current* target set, never removes ones that fell out of it). Root
  cause: **process gap** — the archiver had no step that reconciled `manifest.entries` against the
  actual current target set, so a scheme change (or any reference dropping out of
  `formulary.json`/`state-index.json`) accumulates permanent dead weight. Fixed by pruning any
  manifest entry whose id isn't in the current target set before archiving, plus a new end-of-run
  integrity check that verifies every `ok` entry has a matching file with matching bytes/sha256 and
  fails loud (non-zero exit) if not — see the PR review + CLAUDE.md's FirstPassRx scar-tissue
  section for the underlying reasoning.

- **2026-07-07 · security (sources/ archive) · a live third-party API key reached a local commit

- **2026-07-07 · security (sources/ archive) · a live third-party API key reached a local commit
  before push, caught by GitHub push protection — root cause analysis.**

  **What happened:** After switching `scripts/archive-sources.mjs`'s output from gitignored to
  committed (per user request, to make the archive durable across worktree cleanup), a bulk `git
  add sources/ && git commit` staged 214 archived third-party pages verbatim. One of them
  (`sources/il-hfs-pdl-process.html`, Illinois HFS's own PDL-process page) contained a live Mapbox
  API key embedded in a `<map-details api-key="...">` widget. `git push` was rejected by GitHub's
  secret-scanning push protection (`GH013`) before anything reached the remote — the secret never
  became publicly visible.

  **Root cause:** I ran a bulk-commit of raw, unmodified third-party HTML/PDF content without first
  scanning file *contents* for embedded credentials — despite CLAUDE.md's own standing instruction
  ("Before committing: `git diff --cached | grep -iE \"apikey|password|token|secret\"`") already
  covering exactly this check. Two things let it slip past attention: (1) the mental model was
  "these are formulary documents" (drug/coverage data), not "these are arbitrary third-party web
  pages that can embed anything a map widget, translation script, or analytics tag needs" — the
  content-type reasoning didn't generalize past what I was looking *for* (drug data) to what else
  might be *in* the file; (2) 214 files were staged in one `git add sources/`, past the point where
  a human would eyeball a diff before committing. The existing repo convention (grep before
  commit) is a manual step that depends on someone remembering to run it on exactly this kind of
  bulk, non-authored content — it did not fire.

  **Verification after the fact:** searched full git history (`git rev-list --all` + `git grep`)
  and confirmed the secret existed in exactly one local commit, which was never pushed (the reject
  happened first). Redacted the file, amended that commit (safe — never left this machine), then
  ran `git reflog expire --expire=now --all && git gc --prune=now` to purge the now-dangling
  original commit/blob from the local object store entirely, so the secret doesn't linger even
  unreachable-but-present in `.git/`.

  **Structural fix (not just a note to remember next time):** built automatic secret detection
  directly into `scripts/archive-sources.mjs` itself — every fetched byte is scanned against a
  pattern list (Mapbox/Google/AWS/Slack tokens, PEM private keys, generic `key: "..."` assignments)
  and redacted *before* the bytes ever touch disk, with the redaction recorded in the manifest
  entry for auditability. Re-running the archiver with this in place immediately found **3 more**
  previously-uncaught instances beyond the one that tripped GitHub's scanner: a Weglot
  translation-widget key (same Illinois HFS page) and an Akamai Boomerang RUM analytics key shared
  across 3 unrelated payer pages — confirming this is a systemic property of scraping third-party
  web pages, not a one-off, and that a one-time manual grep would have kept missing instances a
  broader, automated, and *permanent* scan catches by construction. See `scripts/archive-sources.mjs`
  for the pattern list and redaction logic.

- **2026-07-07 · test (App.test.tsx) · a guide-switch test hung for 15+ seconds instead of failing
  fast, tracing to a real (but user-unreachable) UI race.** Adding MD's first second guide
  (`md-inhalers`) meant a state click could itself trigger an intermediate guide load (MD already
  had a guide for the *current* topic) before the topic click landed. `Controls.tsx` correctly
  disables every state/topic tab while `loadingGuideId !== null`, specifically to prevent a state
  and topic switch from racing each other — but the test's `switchGuide` helper clicked the topic
  tab immediately after the state tab, landing on a still-disabled button, which silently no-ops.
  Root cause: **test bug** — a scripted click sequence is far faster than any real user, who
  physically cannot click a disabled button (a lazy-loaded JSON chunk resolves in a few ms).
  Diagnosed by temporarily logging every `switchGuide` call + its `loadGuideView` resolution
  (removed after); confirmed by the actual DOM show a legitimate "could not load" panel from an
  *unrelated*, real data bug (see the `cigna/icslaba` entry below) found along the way — don't
  assume "flaky" means "just add a timeout" without checking the DOM for what's actually rendered.
  Fixed the test helper to wait for the topic tab to be enabled before clicking it, matching what a
  real user's click would do. All 214 tests now run in ~2.5s (was hanging to a 15s+ timeout).
- **2026-07-07 · data (md-inhalers) · one more `paRequired`-vs-`alternatives` misclassification
  (`cigna`/`icslaba` TRELEGY ELLIPTA) escaped the first fix pass because the same drug appears
  twice — once under LAMA, once under ICS/LABA (it's a triple-therapy product spanning both
  classes).** The LAMA instance was fixed; the ICS/LABA instance was missed in the same pass.
  Root cause: **process gap**, not a code bug — `validate()` caught it immediately once the guide
  was actually loaded through the app (not just via the schema test, which only validates the
  *first* guide with an error before `Array.map` throws and skips the rest — see the coverage note
  in backlog.md). Fixed; also fixed the same rewording/BOGL patterns recurring in `md-ace`,
  `md-diabetes`, and `md-nsaids`, which the schema test's short-circuit had never actually reached.

- **2026-07-06 · data (3 new NY guides: ny-inhalers, ny-menopause, ny-diabetes) · a cluster of
  ~18 research-agent misclassifications caught by `validate()` across 5 payers.** Two distinct,
  now-recurring failure modes, both already seen once each in earlier sessions but this time at
  volume (NYRx alone tripped it across all 4 inhaler classes + insulin + sglt2 + glp1):
  (1) **Genuine PA barriers mislabeled by wording, not by fact.** NYRx's PDL is a real binary
  preferred/non-preferred system where "non-preferred" **is** the PA trigger — these are true
  barriers, just phrased with the literal word `validate()`'s cost-tier regex flags. Fixed by
  rewording (not reclassifying) every instance to "not on NYRx's preferred list."
  (2) **BOGL flagged on the wrong drug, or where no real generic exists to be "over."** Several
  records set `boglActive: true` with a `boglNote` describing a *different* alternative drug's
  brand-preference, not the actually-chosen `preferredAgent` (which had `brand: null` — a hard
  schema violation). Others set it for a class where the boglNote itself said "no generic exists
  in this class at all" — that's a brand-only market, not BOGL (which requires an *available*
  generic being passed over). One record (`ny-medicaid`/LAMA) had a real bug baked into the
  chosen `preferredAgent`: it picked bare generic tiotropium as "preferred," while the record's
  *own* `paRequired` list correctly showed generic tiotropium needs PA (NYRx's BLTG program
  prefers the brand Spiriva HandiHaler) — a genuine self-contradiction, fixed by making the brand
  the preferred agent. Root cause: **process gap**, not a code bug — `validate()` caught every
  instance; none shipped unnoticed. Given the volume, `docs/agent-runs.md`'s per-run note flags
  this as a candidate for adding worked examples to the gather prompt if it recurs a third time
  at this scale.

- **2026-07-06 · process · a full session of tooling work produced zero new (state, topic) grid
  cells.** User asked directly "what did you do this session for new data? I don't see any" after
  a session that built the reusable `formulary-gather` workflow, the coverage validator, and
  expanded 2 *existing* NY guides' payer depth — none of which changed the national grid count
  (still 6/255, same as session start, confirmed by `npm run validate-coverage`). Root cause:
  **scope drift** — the actual ask ("prescription data present for all states") requires new
  (state, topic) guides, but every completed task had been payer-depth or cash-price work on
  guides that already existed. Fixed by actually creating one: `va-ace` (8 payers, reusing
  `va-diabetes`'s roster, all `verified`) — first new grid cell of the session, 6/255 → 7/255.
  Two research-agent misclassifications caught by `validate()` and fixed in the same pass: Aetna
  Better Health VA's cost-tier-only items (no PA/step per the agent's own NDC-level data) were
  wrongly tagged `nonformulary` — moved to `alternatives`; Anthem HealthKeepers Plus's and UHC
  Community Plan's *real* PA barriers had reason text that happened to contain the word
  "non-preferred," tripping the same regex for a different reason — reworded rather than
  reclassified, since these are genuine barriers, not cost-tier placements.
- **2026-07-06 · data (cash prices) · closed the ma-inhalers cash-link gap (13 of 232 unpriced
  names).** User flagged "lots of GoodRx and Cost+ drugs info missing" after browsing the app.
  Researched all 8 remaining ma-inhalers drugs via a real browser session (Dulera, Incruse
  Ellipta, Arnuity Ellipta, Yupelri, Tudorza Pressair, Asmanex Twisthaler, Alvesco, QVAR
  RediHaler): real GoodRx coupon prices for all 8, but **zero** Cost Plus Drugs matches — searched
  each generic name (mometasone, umeclidinium, fluticasone furoate, revefenacin, aclidinium,
  ciclesonide, beclomethasone) and Cost Plus only carries topical/nasal/combo forms of a couple of
  these components, not the actual inhaler devices. Root cause: **coverage gap**, not a code bug.
  `KNOWN_UNPRICED_GAP` lowered 232 → 219. Remaining, still open: md-menopause (59), ny-nsaids (66),
  va-diabetes (76, currently **zero** priced drugs), il-nsaids (12), ny-ace (10). See backlog.md.
- **2026-07-06 · data (ny-ace, ny-nsaids payer expansion) · 2 research agents misclassified a
  covered-but-higher-tier drug as a coverage barrier.** Gathering the 4 new NY payers (Excellus
  BCBS, UnitedHealthcare, Anthem BCBS NY, Excellus Medicare) via the new `formulary-gather`
  Workflow, 2 of 8 cells put a drug in `paRequired` with a reason mentioning "higher tier" or
  "non-preferred" — exactly the pattern `validate()` already guards against (a cost-sharing
  difference is not a barrier; see the IL NSAIDs case below from 2026-07-05). `ny-excellus-bcbs`/
  `ace-inhibitor` flagged Trandolapril as `step` for being Tier 3 with no actual PA/ST code; moved
  to `alternatives`. `ny-anthem-bcbs`/`nsaid-oral` flagged TOLECTIN (tolmetin) as `pa` based on the
  agent's own admission that its tier wasn't cleanly read (page-boundary extraction issue) — rather
  than guess, the line item was dropped from the record entirely (neither claimed covered nor
  PA-required) with the `verificationNote` updated to say so honestly. Root cause: **process gap**,
  not a code bug — `validate()`'s regex check caught both immediately; `npm test` never needed to
  be bypassed. Confirms the schema-validation gate is doing its job on freshly-gathered data, same
  as it did for the codex-bot-caught IL NSAIDs case.
- **2026-07-06 · infra (Workflow tool) · the `args` global arrives as a JSON-encoded string in this
  harness, not the parsed object the tool's own docs describe.** A first `formulary-gather` run
  threw `undefined is not an object (evaluating 'cells.length')` immediately, even though `args` was
  passed as a real JSON object in the tool call (not a string) per the documented convention. A
  minimal diagnostic script (`log(typeof args)` / `JSON.stringify(args)`) confirmed `args` itself
  was the literal string `'{"hello": "world", ...}'`. Root cause: **environment/tooling quirk**, not
  a project code bug — worked around by having the script itself do
  `const parsedArgs = typeof args === 'string' ? JSON.parse(args) : args` before destructuring,
  which is now baked into `.claude/workflows/formulary-gather.js` so future invocations don't hit
  this. Also confirmed: `scriptPath` mode only works cleanly once a script has been registered via
  an inline `script` call first — a cold `scriptPath` call to a file that was only ever written by
  hand (never run via `script`) hit the same `args` bug immediately, so any newly hand-authored
  workflow script needs its first invocation to pass `script` inline, not `scriptPath`.
- **2026-07-01 · data (cash prices) · NY ACE inhibitor guide's 4 drugs had no cash-link rule.**
  `Lisinopril`, `Benazepril`, `Enalapril`, `Ramipril` — the preferred agent + all 3 covered
  alternatives in the `ny-ace` guide — fell to the generic fallback-slug guesser (link only, no
  verified price), since ACE inhibitors were a new drug class `cash.ts` had no rules for. Root
  cause: **coverage gap**, not a code bug. Fixed: added 4 `CASH_LINK_RULE`s with real GoodRx
  (exact-dosage `goodRxParams` deep link, 10mg/30-count) and Cost Plus Drugs prices captured via a
  real browser session; `KNOWN_UNPRICED_GAP` dropped 76 → 72 accordingly. `validate-prices.mjs`'s
  existing ceiling check already re-verifies this on every future data refresh (any class, not just
  ACE) — it fails loud if a new covered drug is added without a matching cash-link rule.
- **2026-06-29 · UI (cash-price links) · wrong vendor destinations.** GoodRx links used clinical
  display labels as URL slugs, and every Cost+ link opened the unfiltered medication directory.
  Root cause: **code bug** — vendor URL formats were treated as interchangeable. Cash links now
  normalize to canonical GoodRx pages, use current Cost Plus product paths for matching products,
  and omit Cost+ when no match is known. Covered by `src/lib/cash.test.ts` and app link assertions.
- **2026-07-01 · UI (PA appeal letter) · stale letter text after switching payer/class.**
  `AppealAction`'s letter was built once via a `useState` lazy initializer and never rebuilt when
  the surrounding record/payer/drugClass changed for a same-named barrier drug at the same list
  position (React reuses the component instance). Root cause: **code bug** — missing the
  `useEffect` resync pattern `RxSig` already used for the identical problem. Found independently by
  3 review passes plus the `chatgpt-codex-connector` PR bot, which supplied a real reproduction
  case already in the data ("estropipate oral tablet" under MD menopause's Priority Partners vs
  Medicare Part D). Fixed with the same resync pattern; regression test in `App.test.tsx`.
- **2026-07-01 · data (PA appeal letter) · step-therapy text could describe a different drug.**
  `record.stepTherapy` is a class-level blurb that can cover multiple distinct barrier drugs (e.g.
  MassHealth LAMA's combined Tudorza/Yupelri note); it was attached to every barrier drug's letter
  regardless of relevance. Root cause: **code bug** — no outcome check before including it. Fixed:
  only shown for a `step` outcome, framed as class-wide rather than specific to the one drug.
- **2026-07-01 · docs · formulary-map.md not regenerated for the new NY guide.** `build-map.mjs`
  hardcoded only `ma-inhalers`/`md-menopause` in its state-name lookup, so adding `ny-ace` would
  have rendered an ugly `ny-ace (ny-ace)` in-app header alongside a stale "New York — index only"
  duplicate section. Root cause: **code bug** — found by the codex PR bot. Fixed: the lookup and
  the index-only section now both key off the same guide list, and the map was regenerated.

## Open (2026-11-25)

- **2026-11-28 · source registry baseline:** 508 cited URLs, 503 with intact archived bytes after
  recovering 7 missing editions. Still absent: known BCBS MA SSRI URL (404), Molina IL IV
  bisphosphonates C16790-A (404), Aetna Virginia pharmacy page (403), Highmark I-42-032-dft
  (transport failure), MassHealth table 3 (fetch failure). Do not switch canonical sources on
  the 404s without review; 403/transport outcomes are inconclusive. Full extraction gate:
  245 pass, 263 need work, including old signatures and missing layouts. Reproduce with
  `npm run sources:check`; details and URLs in `scripts/data/source-registry.json`.

- **2026-11-25 · data · MA common-drug audit findings remain open.** Original audit had
  25 flags and 34 skipped checks. The November 28 rerun after reader/semantic repairs has
  488 OK, 12 NOT_FOUND, two FLAG_MISMATCH, 18 AMBIGUOUS and zero SKIPPED. The two mismatches
  are Tirosint-SOL (brand absent, generic fallback) and a grouped doxycycline strength claim
  (global strength tokens select the wrong sub-product). These need policy/target-splitting
  review; do not accept them globally. Source-supported quantity-conditional tadalafil PA
  now parses correctly, and bare injection-brand aliases retain their route. New MA potassium/
  clopidogrel audit separately remains 28 OK and two reviewed form ambiguities.

- **2026-11-25 · data · Tufts and Harvard Pilgrim 2026 lists print no solid oral PPI or famotidine tablet.** Only packets/suspensions (PPIs PA) appear; no completeness or OTC-exclusion statement. Picks set to omeprazole 20 mg capsule / famotidine 20 mg tablet, partial. Confirm with the plans or the 2027 lists. Status: Open.

## Open (2026-11-22 review of PR #33)

- **2026-11-23 · AL audit: unsupported documents — extraction repaired 2026-11-28.**
  The original common-six audit skipped 181 Medicaid/Blue Advantage checks. Both readers now
  work, and Source+Rx's rotated-heading failure is repaired. Current rerun across all three
  payers: 263 OK, four previously reviewed exact matches, 12 NOT_FOUND, seven AMBIGUOUS,
  zero mismatches and zero skips. Remaining flags include partial Medicaid products outside
  this PDL, spelling/form aliases and branded thyroid claims; they remain unaccepted pending
  row or policy review. Reports are reproducible with the six `al-*` common-drug guide IDs;
  no prior blanket acceptance was carried across changed source fingerprints.

- **2026-11-24 · DC common-drug audit — extraction repaired 2026-11-28.**
  DC PDL now yields 1,963 rows and AmeriHealth 5,264; all four sources parse. Common-six rerun:
  After the Kaiser mixed-tier repair: 303 OK, 19 NOT_FOUND, one FLAG_MISMATCH, 22 AMBIGUOUS, zero skipped. Kaiser brand-only
  absence claims still fall back to generic rows (Konvomep, Khindivi, Lasix ONYU, Soaanz).
  Review product identity before accepting flags; mixed numeric-tier/MB rows now have
  a tested geometry reader (1,675 rows). Nine generic fallback contradictions now stay ambiguous; the remaining Nexium/esomeprazole
  oral-vs-injectable match needs route review. No absence claim was automatically accepted. New DC potassium/clopidogrel: 13 OK, one explicit Medicaid potassium
  NOT_FOUND, zero skips/mismatches/ambiguities. No blanket acceptance added.

- **CareFirst (MD/DC) extraction — FIXED 2026-11-28.** The PDF
  (`sources/state-dc-4bf6ff8e7920b90a.pdf`) collapses pypdf visitor coordinates and can divide by
  zero in layout mode. The independent PyMuPDF table reader now yields 3,968 rows on 175 table
  pages; 55 index pages are excluded. DC common-six: CareFirst 87/94 OK, 5 NOT_FOUND, 2 AMBIGUOUS,
  zero skips/mismatches. Seven checks remain unreviewed. No coverage records were changed or flags
  accepted. Fixtures and reproduction notes: `docs/data-audit.md`.
- **KY Medicaid PDL reissued after our archive.** A live fetch on 2026-11-22 returns a different
  sha256 from the 2026-11-03 copy every KY guide cites. Re-archive and re-audit KY.
- **Humana PDP manifest entry** is labelled v17 10/01 with a drift flag, while guides cite v18
  11/02/2026; re-archive so the bytes match the cited edition.
- **UHC "E" outside CT/NJ/NY.** The key reads "May be excluded from coverage or subject to Prior
  Authorization in Connecticut, New Jersey and New York". We read it as excluded elsewhere and PA in
  those 3 states; a reviewer read it as applying only in those states. Kept as nonformulary; confirm
  with a UHC rep or the member-facing list.
- **Anthem Select "complete listing" read two ways.** p.2 says "Yes, this is a complete listing of all
  the drugs on the drug list" in the KY, NY and VA editions. KY/OH/GA treat absence (Voquezna) as
  nonformulary; NY/CA/VA Sonnet checks called it hedged and left partial. Pick one reading for all
  Anthem Select cells.
- **Alternatives were priced by name only — FIXED 2026-11-28**, so another strength showed the captured strength's price
  (tadalafil 2.5 mg shows 5 mg, ciprofloxacin 100 mg shows 500 mg). Pass a parsed strength or hide the
  price on a mismatch.
- **Stale documents behind verified cells:** UHC commercial PDL (2026-01-01) in 10 states, Meridian IL
  (Dec 2024), BCBS Community IL (May 2025). Check for reissues.
- **13 records list a product as both covered and a barrier** (per-strength or per-indication splits;
  `KNOWN_COVERED_AND_BARRIER` in `src/lib/formulary.test.ts`). Re-read the sources and split the names.
- **Discontinued products still listed as alternatives** (Rayos, Lymepak, Pediapred, Zithromax Tri-Pak,
  Moxatag, Factive, Spectracef): verify against FDA marketing status and annotate. "Liomny" and "Dexlyt"
  could not be identified.
- **Liothyronine picks differ by state** (5 mcg older-adult start in ~26 cells, 25 mcg elsewhere). Both
  sigs are label-correct; pick one representative strength per payer type.

## Open (earlier)

- **2026-10-21 · data (IL) · two IL Medicaid MCO sources are stale lists.** Meridian's cited PDL is
  dated December 1, 2024 and Blue Cross Community Health Plans' drug list says "Effective May 2025"
  (cover still shows 2022–2023). Both back the existing `il-*` guides and the new IL topics. Find
  each plan's current list and re-verify those cells. _Open._

- **2026-10-21 · data (MD) · the cited Cigna "Value 4-Tier" URL now serves the list for coverage
  starting 2027-01-01 (last updated 09/01/2026).** It is the full drug list ("Specialty" in its header
  is a catalog code, not a specialty-only scope — an earlier note here said otherwise and was
  wrong). Existing `md-*` Cigna cells were gathered from the 2026 version at the same URL; spot-check
  them against the 2027 list before the next MD refresh, and note the effective-date change. _Open._

- **2026-10-21 · data (MA) · 6 MassHealth MHDL table pages changed since last archive.** The
  `--only=mhdl…/pubtheradetail.do` re-archive reported `DRIFT` on 6 tables cited by existing MA
  guides. Could be a real MHDL revision or page noise (timestamps, session tokens); diff the
  archived HTML text for drug/status changes before re-verifying `ma-*` cells. _Open._

- **2026-10-21 · data (IL) · Aetna Better Health of Illinois formulary PDF changed since archive.**
  The archiver re-fetched it (2269 KB) with a new sha256 (`[DRIFT: content changed]` on all 7
  `aetna-better-health-il-*` sources); the cited URL is unchanged, so the plan reissued it. Re-read
  it for the 7 IL guides' Aetna cells before the next IL refresh. _Open._
- **2026-10-21 · data (MA) · `bcbsma-ssris-source-2026-07` is HTTP 404.** The other BCBS MA 2026
  lists (e.g. `bcbsma-std-covered-2026-07`) still resolve. Re-point the `ma-ssris` BCBS MA cell to
  the live covered-medication list after confirming its SSRI rows. _Open._
- **2026-10-21 · tooling · two sources still fail the archiver:** `aetna-better-health-pharmacy-page-2026`
  (VA landing page, 403 even to curl) and `highmark-bcbs-osteoporosis-iv-bisphosphonate-source-2026-07`
  (connection fails). _Open._

- **2026-08-03 · test (scripts/trace-sources.mjs) · live drift pass reports 6 "dead" + 5 "drifted"
  sources that are all real, live, unchanged pages — 100% false positives from three specific
  hosts.** Ran `npm run trace:live` as part of a scheduled refresh; it flagged
  `mhdl.pharmacy.services.conduent.com/MHDL/pubtheradetail.do?id=11,18,23`, `.../pubpa.do?...`, and
  `.../pubdruglist.do?index=P...` (4 DEAD-by-timeout + 1 DRIFT), `massgeneralbrighamhealthplan.org/
  providers/pharmacy-guidelines/commercial` (1 DEAD-by-fetch-failure), and two
  `client.formularynavigator.com/Search.aspx?...` search-results URLs (2 DRIFT, 9/9 and 1/5 claim
  terms "not found"). Verified all 7 of these (the 2 remaining DRIFT hits, `bcbsma-std-removals` and
  `carefirst-exchange-2026`, are PDFs and were only reachability-checked, not content-diffed) by
  loading each in a real logged-in Chrome session (`claude-in-chrome` MCP, per user request) — every
  single one rendered its real, correct, unchanged content (MassHealth Table 11/18/23 PA criteria,
  the MHDL A-Z drug list including the exact HRT drug names the trace claims went missing, both
  FormularyNavigator search-results tables with all expected SSRI/PTH-analog rows present, and the
  MGB pharmacy-guidelines landing page). Root cause: **test/tooling bug**, not data drift —
  `mhdl.pharmacy.services.conduent.com` and `massgeneralbrighamhealthplan.org` reject or time out
  the script's plain Node `fetch()` (same "looks dead but isn't" bot/host-gating pattern already
  documented in CLAUDE.md for GoodRx/Cost Plus/`fm.formularynavigator.com`/`uhcprovider.com` — this
  extends the pattern to 3 more hosts), and `client.formularynavigator.com/Search.aspx` renders its
  results table client-side via JS, so a plain fetch only ever sees the empty shell and every claim
  term looks "not found" regardless of whether the page actually changed. This makes the live drift
  report's dead/drift counts unreliable specifically for these 3 hosts — a real drift there would be
  silently indistinguishable from this noise. _Fixed 2026-10-21: `scripts/source-hosts.mjs` lists
  browser-only hosts (fetch failure → BROWSER-ONLY, not DEAD) and JS-rendered hosts (content trace
  skipped); `trace-sources.mjs` uses it; regression test `src/lib/source-hosts.test.ts`._
- **2026-07-23 · process (archive-sources) · medicaid.alabama.gov 403s/fails the archiver's fetch
  even though the gather agent read the same PDFs successfully via curl.** `npm run archive-sources`
  reported 2 fetch failures after the `al-ssris` merge: `al-medicaid-ssris-source-2026-07` (the PDL
  Thera PDF) and the `state-al-*` entry backing `state-index.json`'s Alabama Medicaid PDL page —
  both on `medicaid.alabama.gov`. The gather agent's own verification note for `al-medicaid`
  independently flagged "WebFetch itself hit an SSL cert error on the payer's HTML landing page,"
  so this is the same domain exhibiting two different access problems to two different tools
  (WebFetch during gather, the archiver's fetch afterward) — consistent with a real, non-standard
  TLS/cert config on that host rather than a transient blip. Root cause: **external site
  config**, not a code bug — the archiver already logs-and-skips per CLAUDE.md convention rather
  than crashing (exit 0, 300 archived / 3 unreachable total this run). The guide data itself is
  unaffected (the al-medicaid `ssri-oral` record is `verified`, read directly off the same PDF via
  curl with a browser User-Agent during gather) — this only affects provenance archival, not the
  shipped drug data. _Fixed 2026-10-21: the host omits its intermediate certificate (Node fetch:
  `UNABLE_TO_VERIFY_LEAF_SIGNATURE`, even with `--use-system-ca`; macOS curl completes the chain)
  and its IPv6 route hangs. `archive-sources.mjs` now retries with `curl -4` (verification on) for
  browser-only hosts and any 401/403; 9/10 AL entries archive. The last is the same PDF, live in
  Chrome (200, 666 KB), and failed only because the host throttles bursts; re-run it alone later._
  **Recurred 2026-07-25** after the AL topic scale-up (6 new guides): `al-medicaid-inhalers-source-202607`
  and `al-medicaid-osteoporosis-source-202607` both failed the same way (`state-al-d93bd270aa58f7fe`
  also unreachable) — same host, same non-standard TLS/cert config, still not blocking (all AL
  Medicaid cells shipped `verified`/`partial` off curl-fetched PDFs during gather). Confirms this is
  a stable, recurring host-level issue rather than a one-off blip.
- **2026-07-01 · process (data gathering) · VA diabetes re-gather (chunked ≤2 concurrent) hit
  transient connection failures, not rate-limiting.** Resuming the `va-diabetes-gather` Workflow
  (run `wf_20cee55f-82a`) to pick up the remaining 7 of 8 payers failed all 7 with
  `FailedToOpenSocket`/`ConnectionRefused` errors — a different failure mode than the earlier
  85%-rate-limited 55-agent fan-out (see below), and not something the ≤2-concurrent cap was meant
  to fix. Root cause: **infra/connectivity**, not a code or scale bug. 1 of 8 payers (VA Medicaid
  FFS) completed successfully before the failures and is checkpointed at
  `data-gathering/va-diabetes-2026-07-01/va-medicaid-ffs.json` (verified, all 4 classes). _Fixed:
  `va-diabetes` shipped with all 8 payers (32 verified cells)._
- **2026-07-01 · process (data gathering) · `data-gathering/` checkpoints referenced in
  backlog.md no longer existed on disk at the start of this session.** Both
  `data-gathering/va-diabetes-2026-07-01/` and `data-gathering/ny-ace-2026-07-01/`, which
  backlog.md described as holding per-payer research ready to "resume from disk," were absent —
  the directory is gitignored and apparently didn't survive past the session/worktree that wrote
  it. Root cause: **process gap**, not a code bug — the checkpoint-then-return pattern protects
  against a dropped connection mid-run, but nothing protects an unmerged checkpoint from a
  worktree cleanup between sessions. Recovery: re-ran the VA diabetes gather this session, which
  re-populated `data-gathering/va-diabetes-2026-07-01/` with 1 fresh, real payer checkpoint
  (`va-medicaid-ffs.json` — see the entry above); that directory is no longer empty as of this
  writing. `data-gathering/ny-ace-2026-07-01/` was **not** re-gathered this session and remains
  empty/absent. _Fixed: `ny-ace` shipped with 5 payers (all verified)._

- **2026-06-28 · data (MA inhalers) · dead source citation.** `npm run trace:live` flags the MGB
  Fluticasone HFA PA Policy URL (`mgb-flut-hfa-pa`, cited by `mgb/ics`) as **HTTP 404** — the policy
  PDF moved on the MGB site. Root cause: **source drift** (the website changed), not a code bug.
  Fix: re-locate the current policy on the MGB pharmacy-policy index and update `meta.references`
  for `mgb-flut-hfa-pa`. Out of this session's MD scope; logged for the MA pass. _Fixed: the cited
  URL (`FluticasoneHFA_ComExch_Rx_09.01.2025.pdf`) returns 200 + a 175 KB PDF as of 2026-10-21._
- **2026-06-28 · data (MA inhalers) · slow/JS-only sources.** `trace:live` also flags MassHealth
  PA-37 (timeout on the Conduent host) and the BCBS-MA / MassHealth-Table-23 / MGB-policy-index
  pages as content "drift" — they are JS-rendered portals, so the static HTML lacks the drug names.
  Not broken, but un-traceable by static fetch; verify manually or via the source PDF. _Fixed
  2026-10-21 by the host policy in `scripts/source-hosts.mjs` (see the 2026-08-03 entry)._
- **2026-06-28 · CSS · dead rules after the result-card reflow.** The reflow (lead-with-table +
  appendix) orphaned several CSS rules now matched by nothing: `.cost-note*`, `.reject__intro`,
  `.coverage-panels` grid, `.coverage-panel--covered`, `.detail-stack` / `.detail-block` (RxSig moved
  into `.appendix__block`). Root cause: **refactor leftover** (not a runtime bug — harmless, just dead
  code). Fix: prune in a CSS-cleanup pass; low priority. _Fixed 2026-10-21: removed 45 rules for 32
  unused classes (−283 lines); dynamic `is-*`/`rx-tag--*` and the parked Search component's kept._
- **2026-07-06 · data (cash prices) · NY payer-expansion added 64 more unpriced drug names.**
  Expanding `ny-ace`/`ny-nsaids` from 1→5 payers each surfaced each new payer's own long tail of
  ACE-inhibitor/NSAID brand and generic-form variants (ALTACE, VASOTEC, ZESTRIL, LOTENSIN family;
  CELEBREX, ANAPROX DS, NAPROSYN, RELAFEN, FELDENE, DAYPRO, EC-NAPROSYN, diclofenac submicronized,
  etc.) that the existing 20-drug `cash.ts` ruleset has no entry for. `src/lib/cash.test.ts`'s
  ceiling caught it (`KNOWN_UNPRICED_GAP` raised 168 → 232, same "declared, not silent" pattern as
  the 2026-06-30 and 2026-07-02 raises below). Root cause: **coverage gap**, not a code bug. Fix:
  research + add cash-link rules for the new NY commercial/Medicare drug names, same process as the
  existing 20. _Open._
- **2026-06-30 · data (cash prices) · 72 of 220 covered-drug names have no priced cash-link rule.**
  `src/lib/cash.ts` has real GoodRx + Cost Plus prices (captured 2026-06-30, live browser session)
  for the 20 rules covering both inhaler classes and the core menopause HT products. The MD menopause
  guide's `alternatives[]` lists carry ~72 additional name variants — the Premarin/Prempro/Duavee/
  Bijuva/Angeliq family, vaginal rings (Estring/Femring/Imvexxy), Menest/Estratest, Crinone, Osphena,
  Prefest — plus a handful of non-inhaler respiratory drugs (Dulera, Yupelri, Arnuity Ellipta, Asmanex,
  Incruse Ellipta, QVAR, Tudorza) that have no explicit `CASH_LINK_RULE` and fall to the generic
  fallback-slug guesser (link only, unverified, no price). Root cause: **coverage gap**, not a code
  bug — these products were simply out of the original 20-drug scope. Found via `src/lib/cash.test.ts`
  ("does not silently grow..."), which pins this at a ceiling of 72 so it can't regress further
  unnoticed; also fixed one regex-ordering bug in the same pass (rule 15's twice-weekly patch group
  required "estradiol" to precede the brand name, so "Lyllana (estradiol transdermal system)" fell
  through to the unpriced weekly-patch rule instead of its correct, already-priced match).
  Fix: research + add cash-link rules for the remaining family, same process as the 20 already done.
  _Open._
- **2026-07-01 · data (cash prices) · closed 3 of 4 within-rule price gaps flagged by user review.**
  Rules 1 (albuterol nebulizer), 10 (Activella 0.5mg/0.1mg), and 14 (Divigel 1mg gel) were missing a
  GoodRx price because the vendor's default page shows a different strength; GoodRx exposes the exact
  strength via a `dosage=` query param reachable through the page's own "Edit" control, so all three
  now have a real GoodRx price + a `goodRxParams`-qualified deep link that matches it (see `cash.ts`).
  The 4th (rule 16, Climara 0.05mg weekly patch) stays unpriced on purpose: the only GoodRx page at
  that exact strength is the **brand** product ($75.07), while this rule's cells describe the
  *generic* — showing the brand price there would overstate what a generic fill actually costs, so
  it's left link-only. Root cause: **research gap**, not a code bug. _Fixed (4/4) 2026-10-21: GoodRx
  now lists the generic once-weekly 0.05mg patch ($51.66, exact-dose deep link), pricing 17
  preferred-agent cells. The only preferred-agent cells still unpriced are 3 generic rivaroxaban
  20mg cells: both vendors still sell generic rivaroxaban only at 2.5mg (rechecked 2026-10-21),
  a structural gap, not a research one._
- **2026-07-01 · process (data gathering) · 55-agent + 30-agent Workflow fan-outs hit heavy API
  rate-limiting.** Building the VA diabetes and NY ACE inhibitor guides, two Workflow scripts each
  fanned out one agent per (payer × class) — 55 agents for VA (10 payers × 4 classes + verify), 30
  for NY (10 payers × 1 class + verify). ~85% of the class-gather/verify agents failed with "Server
  is temporarily limiting requests" (not a usage-limit error — a transient concurrency overload).
  Root cause: **process/scale bug**, not a code bug — the fan-out width (up to ~16 concurrent
  agents queued from a much larger total) exceeded what the API could sustain. The user corrected
  this directly mid-session: never run more than 2 concurrent agents without asking first (see
  `CLAUDE.md` scar-tissue section, and the `feedback-agent-concurrency-cap` memory). Recovered by
  reading the on-disk checkpoints (`data-gathering/<stamp>/*.json`, written by each agent before
  returning per the `formulary-data` skill's design) instead of re-running — this is exactly the
  resilience the checkpoint-then-return pattern was built for. Result: shipped the one payer (NY
  Medicaid/NYRx) that had complete, dual-sourced data; held back VA and the other 5 NY payers
  rather than fabricate or force incomplete cells past schema validation. _Fixed: the VA and NY
  guides later shipped complete via chunked gathers._
- **2026-07-02 · process (data gathering) · VA diabetes gather: 2 of 8 payer agents died on the
  session usage limit; finished inline.** A fresh chunked Workflow (≤2 concurrent, 8 agents, one
  per payer) completed 6 payers cleanly; the final chunk (Sentara Commercial, Wellcare Value
  Script) failed with "You've hit your session limit" before either agent started, so no
  checkpoint existed for them. Root cause: **usage-limit exhaustion**, not rate-limiting and not a
  code bug. Recovered by gathering both inline in the main session (curl + pypdf off the plans'
  own formulary PDFs — no agents needed), writing the same checkpoint shape to
  `data-gathering/va-diabetes-2026-07-01/`, and merging all 8. Lesson: for a 1-payer-sized gap,
  inline gathering is cheaper and immune to the subagent usage limit. _Fixed (guide shipped)._
- **2026-07-02 · tooling (zsh) · `echo ===` separator aborts a compound Bash command.** In zsh, any
  word starting with `=` triggers equals-expansion (`=cmd` → path lookup), so a bare `===`/`====`
  separator fails the whole command with `== not found` (exit 1) even though everything before it
  succeeded. Bit a workflow agent's "Extract Sentara formulary text" step and then the main session
  in the same day. Root cause: **shell quirk**, not a code bug. Fix: quote it (`echo "==="`). _Fixed
  (noted in CLAUDE.md scar tissue)._
- **2026-07-02 · data (MD menopause) · DAW6 list citation rotted.** `validate-links` caught
  `health.maryland.gov/.../DAW6 List effective 3-26-2026.pdf` returning 404 — MDH reissued the
  list at `/mmcp/pap/docs/daw6-7-1-2026.pdf` (eff. 7/1/2026). Re-fetched the new PDF and
  re-verified the load-bearing claim (still no estrogen/progestogen named on the list) before
  swapping the URL/effectiveDate/accessed on `md-daw6-2026`. Root cause: **source website drift**,
  not a code bug — exactly what the link validator exists to catch. _Fixed._
- **2026-07-02 · review (PR #5) · persona reviews found 3 blocking issues in the shipped VA data;
  all fixed same-day.** (1) **Code/UI**: non-BOGL cells rendered "likely to cover X without prior
  authorization" even when the preferred agent itself was PA-gated (all 8 VA GLP-1 cells) — added
  `preferredRestriction` to `FormularyRecord`, ResultCard now shows the restriction instead, and a
  regression test asserts every va-diabetes glp1 cell carries it. (2) **Data**: 4 GLP-1 cells
  dual-listed drugs in both `alternatives` and `paRequired` (including their own preferred agent) —
  stripped; guard test added. (3) **Data**: aetna-better-health/glp1 claimed "no service
  authorization" for Trulicity, contradicting the governing statewide PDL — corrected + cross-cited.
  Also fixed: FFS closed-class `nonformulary`→`pa`, sentara-commercial insulin flagged BOGL (all
  glargine biosimilars non-formulary), 4 BOGL flags that described a sibling drug, metformin
  titration sigs, insulin sig individualization, tirzepatide GIP/GLP-1 labeling, biosimilar-not-
  generic wording, Xultophy discontinued annotation, DMAS PDL ref mislabeled as Anthem's, PDF
  WinAnsi sanitization, download error state, and the 44px touch-target on the tips summary.
  Root causes: **UI copy assumed an unrestricted preferred agent** (schema couldn't express the
  exception) and **gather agents modeled class-wide PA two different ways**. _Fixed (commit on PR #5)._
- **2026-07-10 · data (ma-inhalers) · first-built guide carried soft cells; upgraded 12 to verified
  + fixed a missed BOGL.** A full correctness/citation sweep flagged `ma-inhalers` (built before the
  reusable gather workflow existed) as the weakest guide: 6 verified / 10 partial / 4 example. The
  three commercial payer PDFs (Tufts Value Direct, Harvard Pilgrim Select — both on Optum
  contenthub — and MGB on FormularyNavigator) and the MassHealth MHDL Table 23 all fetched cleanly
  via `curl`/direct GET (the "looks blocked but isn't" pattern), so the inferred cells were verified
  against the real formularies. Corrections found while verifying: (a) Tufts/HPHC **SABA** preferred
  was branded "ProAir HFA" — real preferred is generic albuterol sulfate HFA (Tier 1); (b) Tufts
  **ICS** inferred fluticasone propionate HFA, which is actually **Tier 3 + step therapy** — real
  low-tier ICS is beclomethasone HFA (Tier 2); (c) HPHC **ICS** inferred mometasone/Asmanex, also
  **Tier 3 + step therapy** — corrected to a Tier-2 unrestricted ICS; (d) Tufts/HPHC **ICS/LABA**
  inferred Symbicort/Breo (Tier 2) — real preferred is generic fluticasone-salmeterol DPI (**Tier
  1**). Also fixed a **missed BOGL**: MassHealth's `icslaba` (Symbicort) is marked "BP" (Brand
  Preferred over generic equivalents) on MHDL Table 23 — `boglActive` was `false`; flipped to `true`
  with a `boglNote`, matching the SABA/Ventolin cell. Added `tier` strings to 16 cells (the trace
  "no insurance tier/cost" warning dropped from 20/20 → 4/20). Result: **16 verified / 4 example**;
  the 4 remaining `example` cells are BlueCross MA (Standard Control / CVS Caremark), whose source is
  an interactive lookup that 403s WebFetch/curl and whose "Focused" PDF extracts as a fragmented
  index — left honestly labeled "verify on the BCBSMA Medication Look-up" rather than fabricate
  tiers. Root cause: **pre-workflow guide had inferred preferred agents**; verifying against the live
  sources both upgraded depth and corrected several picks. _Fixed (this commit)._
- **2026-07-10 · data (observation, not a bug) · `genericAvailable:false` on 13 brand-preferred
  cells where the same molecule has a generic/biosimilar named elsewhere in the cell.** The
  correctness sweep flagged records (mostly insulin glargine/Lantus, plus tiotropium/Spiriva and
  budesonide-formoterol/Symbicort) where the preferred agent is a brand with `genericAvailable:false`
  while an alternative lists a generic/biosimilar of that molecule. These are internally consistent
  (all have `boglActive:false`, so no invariant is violated) and several are true negatives
  (empagliflozin/Jardiance genuinely has no US generic; the "generic" named is a different molecule
  in a combined phrase). Flipping them changes only the cosmetic "; a generic is fine." suffix in
  ResultCard and risks contradicting what each payer's source actually supports (biosimilar ≠ AB-
  rated generic). Left as-is pending per-source confirmation; documented here so a future sweep
  doesn't re-flag them as new. Root cause: **heuristic false-positive class**, not a data defect.
- **2026-07-11 · data (correctness) · Aetna Better Health of VA cells verified against Aetna's own
  formulary; two real BOGLs the statewide-PDL mirror had missed.** The 10 `partial` Aetna Better
  Health cells in `va-inhalers`/`va-menopause`/`va-nsaids` had been filled by mirroring the statewide
  DMAS PDL (they carried FFS-identical data marked `partial` only because no Aetna-branded source had
  been read). Fetched Aetna's payer-specific FormularyNavigator NDC export
  (`fm.formularynavigator.com/FBO/111/Aetna_Better_Health_of_Virginia.json`, 27 MB, 102,529 NDCs,
  formulary_id 22791 v33, eff 07/01/2026) via curl+browser-UA. Nine cells upgraded to `verified`
  (est-oral left `partial`, matching its FFS twin — a structural PDL gap). One cell was genuinely **wrong**
  in the mirror, not just under-verified: `icslaba` (brand **Symbicort** is Preferred, generic
  budesonide-formoterol is State-PDL-Non-Preferred; same MDI device as generic Breyna) — a real
  brand-preferred-over-generic situation the mirror had encoded as `genericAvailable:false,
  boglActive:false`. Because the tier label reads "**State** PDL Non-Preferred", the same BOGL propagates
  to every statewide-PDL-following payer: also corrected the `va-medicaid-ffs`,
  `anthem-healthkeepers-plus`, and `sentara-community` `icslaba` cells (`genericAvailable:true,
  boglActive:true` + boglNote). (The `lama` cells were initially flipped the same way but **reverted on
  code review** — Spiriva Respimat is a soft-mist device with no AB-rated generic; generic tiotropium is
  a non-substitutable capsule, so those stay `genericAvailable:false, boglActive:false`. See the
  `2026-07-11 (cont.)` sweep entry below.) Result: `va-inhalers` 32/32 verified,
  `va-nsaids` 8/8, `va-menopause` 38/40. Added the Aetna source as a new reference in all three guides;
  trace still resolves 100%. _Fixed (this commit)._ **Refines the 2026-07-10 observation above:** the
  `genericAvailable:false` pattern is NOT uniformly a false positive — where an *AB-rated generic of the
  exact product* exists (Symbicort→Breyna, Spiriva HandiHaler→generic tiotropium capsule, Advair→Wixela,
  Vagifem→generic estradiol vaginal tablet) it is a true BOGL bug. The remaining ~30 flagged cells split
  cleanly: **true negatives** (GLP-1 Trulicity/Ozempic/Rybelsus, SGLT2 Jardiance/Farxiga, insulin —
  no AB-rated US generic exists; leave) vs. **still-to-fix BOGLs** in `ma-inhalers`/`md-inhalers`/
  `ny-inhalers`/`il-inhalers` (Symbicort, Spiriva, Advair) and `va-menopause` anthem Vagifem — deferred
  to a follow-up pass that re-reads each payer's own source rather than mass-flipping. _Open (scoped)._
- **2026-07-11 (cont.) · cross-guide `icslaba` BOGL sweep resolved; `lama` Spiriva cells confirmed
  NOT blanket BOGLs.** Followed up the scoped remainder above by reading each payer's own source:
  - **CountyCare (IL) `icslaba`** — Advair Diskus/HFA are Preferred; generic fluticasone-salmeterol
    (Wixela) is absent from the 117-page Q1-2026 formulary → real BOGL, fixed.
  - **Excellus Medicare (NY) `icslaba`** — Symbicort is Tier 3/QL; generic budesonide-formoterol
    (Breyna) is absent from the 108-page 5-tier PDF → real BOGL, fixed.
  - **anthem-healthkeepers-plus (VA) `vaginal`** — generic estradiol vaginal tablet IS Preferred on
    the statewide PDL → `genericAvailable` false→true, *not* a BOGL.
  That closes every clean AB-rated-generic `icslaba`/vaginal case (Symbicort→Breyna, Advair→Wixela,
  Vagifem→generic estradiol vaginal). **The remaining `lama` Spiriva Respimat candidates
  (`ma`/`md` masshealth, bcbsma, harvardpilgrim, cigna, medicare-partd, kpmidatlantic; va
  sentara-commercial) are deliberately left as `genericAvailable:false`:** Spiriva Respimat is a
  soft-mist device with no AB-rated generic, and where a source was read (CountyCare) the generic
  tiotropium *capsule* is itself covered — so these are device-distinct alternatives, not a
  brand-over-generic steer. Only a source explicitly preferring brand Spiriva HandiHaler *capsule*
  over the non-covered generic tiotropium capsule would qualify; none seen. Diabetes/insulin
  `genericAvailable:false` cells (GLP-1, SGLT2, insulin) remain true negatives. _Sweep closed._
- **2026-07-11 (cont.) · ny-menopause ny-medicaid 5 `example` cells — coverage confirmed on the NYRx
  reimbursable-drugs file, but PA depth blocked on an undocumented code.** Fetched the authoritative
  NYRx List of Reimbursable Drugs (`docs.emedny.org/ReimbursableDrugs/MedReimbDrugsFormulary.csv`,
  37,669 NDCs, eff 2026-07-11). All five HT drug families **are covered** (estradiol 211 NDCs across
  patch/oral/vaginal, micronized progesterone, estradiol-norethindrone combo). The file's `PA` column
  takes values `0` / `G` / `N`, but eMedNY's own file-layout spec (`FormularyFileInfo.pdf`) is a COBOL
  copybook that never defines the flattened CSV's single-letter `PA` / `PREFERRED DRUG CODE` values.
  Per-form PA breakdown: **vaginal insert/cream and the estradiol-norethindrone combo are uniformly
  `PA=0`** (clean, no PA); **transdermal patch, oral tablet, and micronized progesterone are mostly
  `PA=G`** (17/109 patch, 6/34 oral, 15/26 progesterone are `0`). Because `G` is undefined in the
  available materials, marking a "no PA" verified finding on the patch/oral/progesterone cells would
  fabricate a claim, so they stay `example`. **To finish:** obtain eMedNY's `PA`-code legend (call
  center / provider manual) — if `G` ≠ prior-authorization, all 5 upgrade to verified citing the CSV;
  the `vaginal` + `combo` cells (uniform `PA=0`) are already safe to upgrade whenever a future pass
  adds the CSV as a source. _Open (blocked on code legend)._
  **2026-07-20 (scheduled run) — still open, but the unblock path is now concrete.** Re-checked both
  documents the earlier note named: `FormularyFileInfo.pdf` (fetched fresh, read via the PDF tool
  page-by-page, not just WebFetch's text extraction) confirms it's genuinely a COBOL copybook for a
  *different* file (the binary NDC-flag export) with no PA code legend anywhere in its 7 pages — the
  block is real, not a "looks dead but isn't" false negative. A WebSearch answer claiming `G` = "PA
  required if non-preferred OR clinical criteria/step-therapy not met" surfaced but traces to no
  identifiable eMedNY-specific source, so per this repo's own rule (AI-synthesized values are
  provisional, verify against a primary source) it is **not** being used to upgrade the cells — logged
  here only as an unverified lead, not fact. Separately fetched NYRx's own July 16 2026 "Preferred
  Drug Quick List" (`newyork.fhsc.com/downloads/providers/nyrx_pdp_pdl.pdf` mirror), which confirms the
  general framework (preferred drugs generally don't need PA unless flagged CC/ST/DO/F-Q-D/BLTG/CDRP)
  but uses a different code system than the flattened CSV's `0/G/N` and still doesn't define `G`
  directly — so it doesn't resolve this either. What it DID surface: the live NYRx Education &
  Outreach Call Center contact info, dated fresh (1-833-967-7310,
  NYRxEO@primetherapeutics.com, 8am-5pm ET M-F) — replaces the generic "call center" placeholder in
  the original note with an actual number to call. Next session with phone/interactive access: call
  and ask specifically "does PA code G mean prior authorization is required on the flattened NDC
  formulary export" — a 2-minute call likely closes this vs. more web research, which has now dead-
  ended twice on the same two documents.
- **2026-07-16 · data (coverage gap) · BCBS MA (`bcbsma`) 15/15 cells across all 5 MA guides upgraded
  partial/example → verified; the payer's `pbm: "CVS Caremark"` field and its actual source document
  had been mismatched.** The 2026-07-16 UAT found bcbsma's `ma-inhalers` cells cited its own
  medication-lookup page (blocked, hence `example`), while `ma-ace`/`ma-diabetes`/`ma-menopause`/
  `ma-nsaids` cited a `BCBSMA Commercial Formulary Guide` labeled "for members with the **Blue Cross
  Blue Shield of Massachusetts Formulary**" — a *different* formulary family from the one the payer
  object's own `pbm: "CVS Caremark"` field points to (BCBS MA runs 3 parallel commercial formularies:
  Medicare Advantage, **Standard Control with Advanced Control Specialty Formulary — CVS Caremark
  administered**, and the Blue-Cross-managed one). `provider.bluecrossma.com`'s medication-lookup page
  loads fine in a real browser session (matches the GoodRx/Cost Plus "looks blocked, isn't" pattern in
  CLAUDE.md) and links to `bluecrossma.org/medication/standard-control-formulary`, which lists direct
  PDF links; those PDFs are NOT bot-protected — plain `curl` with a browser UA fetched all 3
  (Comprehensive Covered Medication List, 172pp; Comprehensive Drug Removal List, 36pp; Quarterly
  Updates, 3pp; all effective July 2026) in one pass. `pypdf` extracted clean per-drug tier tables
  (`Drug Name | Tier | Requirements/Limits` columns) — no OCR/fragmentation issue this time. Standardized
  all 15 bcbsma cells onto this one authoritative source, which **resolved every open ambiguity that
  had kept them at `partial`**: (1) `ace-inhibitor` — Accupril/Altace/Lotensin/Vasotec/Zestril/Prinivil
  brands are Tier 3 *covered*, not on the removal list — moved from `paRequired`(nonformulary) to
  `alternatives`, the same "commercial multi-tier, no PA = alternatives not paRequired" pattern
  documented for IL BCBS commercial in the 2026-07-07 entries above; (2) `sglt2` — generic
  dapagliflozin is Tier 1 with **no PA/step-therapy flag at all**, contradicting the prior inferred
  "Farxiga preferred, step therapy" finding — preferred agent changed from brand Farxiga (step-gated)
  to generic dapagliflozin (clean Tier 1), a materially better first-pass recommendation; (3) `insulin`
  — the removal list explicitly names Humalog+Apidra as removed (Fiasp+Novolog are the listed
  replacements) and Basaglar as removed (insulin glargine-yfgn, i.e. the Semglee/Rezvoglar biosimilar
  under its FDA nonproprietary name, is the listed replacement) — the prior cell had this exactly
  backwards (Humalog as a covered alternative, Fiasp and the glargine biosimilar as nonformulary);
  (4) `lama` — resolves the open item from the 2026-07-11 sweep above: BCBS MA's Standard Control
  formulary explicitly prices Spiriva **HandiHaler** (capsule) at Tier 1 with no generic tiotropium of
  any device listed, while Spiriva **Respimat** sits at Tier 2 — the "explicit HandiHaler-over-Respimat
  preference" that entry said would be needed to change anything now exists for this one payer;
  preferred agent switched from Respimat to HandiHaler, `genericAvailable` stays `false` (still no
  generic tiotropium listed for either device); (5) several menopause-HT alternatives were misclassified
  in both directions — Estrace and Imvexxy were wrongly `paRequired`(nonformulary) (Estrace is Tier 3
  covered; Imvexxy is the removal list's own named replacement for removed Estring/Yuvafem/Premarin
  Cream) while Climara/Vivelle-Dot/Minivelle were wrongly in `alternatives` (all three are on the
  removal list). Also fixed a live bug the new Jardiance alternative entry would have tripped:
  `PrescribeOptions.tsx`'s `roleOf()` badge picker naive-substring-matches "generic" in the drug/note
  text, so "no generic exists" phrasing (already present in several older records across MD/VA/IL
  guides — not touched here) renders a false "Generic" badge; reworded this record's text to avoid it
  and spun off a background task to fix `roleOf()` itself rather than working around it record-by-record.
  Also corrected the payer's `productName`/`formularyUrl`/`formularyId` (previously "confirm product",
  now names the exact formulary + effective date) and added 3 new guide-scoped references
  (`bcbsma-std-covered-2026-07`, `bcbsma-std-removals-2026-07`, `bcbsma-std-updates-2026-07`) across
  all 5 MA guides, replacing the old `bcbsma-medlookup`/`bcbsma-*-source-2026-07-07` citations for
  these cells. `ma-inhalers`/`ma-ace`/`ma-diabetes`/`ma-nsaids` guides are now `dataStatus: verified`
  (every cell in the guide, not just bcbsma's); `ma-menopause` stays `mixed` (MGB's 1 `vaginal` cell
  is still `partial`, unrelated payer). `npm test`/`typecheck`/`validate-coverage`/`trace`/
  `validate-prices` all pass; per-cell cash-price gap stays 0/510. _Fixed (this commit)._
- **2026-07-16 (cont.) · user UAT screenshot caught the NSAID alternatives-list cash-price gap;
  ~19 real molecules had zero cash-link rule, referenced under ~200 verbatim phrasings.** User
  screenshotted `il-nsaids` alternatives (Etodolac, Flurbiprofen, Indomethacin) rendering with a
  GoodRx box but no Cost Plus box, and asked for a full sweep of every combination plus a check of
  competing cash-price vendors. Measured the real scope: 3,079 distinct drug-name strings
  referenced across all 25 guides (preferred agent + alternatives + paRequired), only 1,271 with
  both vendor prices. Scoped to NSAIDs first per the user's explicit pick (of 3 options offered) to
  finish one topic fully before widening. The 213 unmatched NSAID-guide alternative-list names
  collapsed to ~19 real molecules referenced under wildly different verbatim phrasing per source
  PDF (e.g. "Etodolac (capsule, tablet, extended-release)" vs "etodolac cap/tab (generic Lodine)"
  vs "etodolac oral capsule/tablet 200-500 mg" — all the same drug). Added regex-based rules for
  all 19 (celecoxib, diclofenac potassium/sodium-ER/topical/misoprostol-combo as 4 distinct
  sub-rules ordered specific-before-general, etodolac, flurbiprofen, indomethacin, ketoprofen +
  ketoprofen-ER as 2 distinct sub-rules, ketorolac, meclofenamate, mefenamic acid, nabumetone,
  oxaprozin, piroxicam, sulindac, diflunisal, tolmetin, salsalate, aspirin) instead of editing 200+
  individual data strings — the fix belongs in `cash.ts`'s matching layer, not the data.
  `KNOWN_UNPRICED_GAP` dropped 575 → 362. **GoodRx blocked this browser session with a real
  "Press & Hold" bot-check CAPTCHA** (not the usual plain-fetch 403 documented elsewhere in
  CLAUDE.md) after exactly one successful lookup (celecoxib, $21.41) — did not attempt to solve or
  route around it (bypassing bot-detection is off-limits regardless of context). All 17 Cost Plus
  prices captured are real, from a live browser session 2026-07-16; GoodRx prices are omitted, not
  fabricated, with an explicit code comment distinguishing "pending, blocked this session" from the
  2 molecules (meclofenamate, salsalate) and 1 form (immediate-release ketoprofen) Cost Plus
  genuinely doesn't carry (confirmed by search). `npm test` (25/25 cash tests, 301/301 total),
  `typecheck`, `validate-prices`, and `trace` all pass. Also researched competing cash-price
  vendors per the user's ask (SingleCare, Amazon Pharmacy RxPass, RxSaver/WellRx) — SingleCare is
  the strongest 3rd-vendor candidate (no membership fee, more pharmacies than Cost Plus) but the
  user deferred that decision until the price-fill gap is further along. **Open follow-ups, in
  priority order:** (1) retry GoodRx for these 19 NSAID molecules once the bot-check clears —
  don't just retry blindly, wait a session or more; (2) the remaining ~362-name gap outside NSAIDs
  (per the user's stated order: NSAIDs first, then "alternatives shown in the UI" broadly, then
  evaluate an exhaustive pass) — see backlog.md.
- **2026-07-16 (cont. 2) · continued the alternatives-list price-fill sweep across ACE inhibitors,
  inhalers, diabetes, and menopause-HT; `KNOWN_UNPRICED_GAP` 362 → 76 (87% total reduction from
  the original 575).** User said "DO IT" to continue past NSAIDs into the rest of the app. Worked
  topic by topic, same regex-rule approach: ACE inhibitors (captopril, fosinopril, moexipril,
  perindopril, trandolapril, their HCTZ/verapamil combos, sacubitril/valsartan — quinapril
  confirmed not carried by Cost Plus) and inhalers (Anoro, Perforomist, terbutaline, montelukast,
  Nasonex, flunisolide, Breyna) are now **fully resolved, zero gap remaining in either topic**.
  Diabetes closed the largest chunk: glipizide/glyburide/glimepiride/pioglitazone and their
  metformin/glimepiride combos, sitagliptin + Janumet, exenatide, Xigduo XR all priced; confirmed
  **the entire insulin brand family (NovoLog, Humulin, Novolin, Fiasp, Levemir, Lyumjev, Soliqua,
  Merilog) is not carried by Cost Plus** — consistent with this file's pre-existing "Cost Plus
  doesn't carry insulins" finding on the Lantus/Humalog/Tresiba rules, so not re-verified
  drug-by-drug beyond confirming insulin aspart and Humulin directly; same for Mounjaro/
  tirzepatide, Invokana/canagliflozin, Synjardy/Trijardy/Glyxambi (no generic empagliflozin
  exists), and alogliptin-/saxagliptin-metformin. Menopause-HT closed Prempro/Premphase/Duavee/
  megestrol; the rest (Femring, Bijuva, Crinone, Depo-Estradiol, Osphena, Endometrin, injectable/
  vaginal progesterone, estradiol valerate IM) confirmed not carried by direct search — this topic
  now holds all 76 remaining gap names.
  Along the way, found and fixed **3 pre-existing regex precedence bugs** unrelated to this
  session's new drugs: `estradiol.*(gel|divigel|estrogel|elestrin)` required the literal word
  "estradiol" to appear before the brand name, so bare "DIVIGEL"/"ESTROGEL"/"ELESTRIN" mentions
  (no "estradiol" in the same string) fell through — same issue on the twice-weekly-patch rule
  (missing "alora") and weekly-patch rule (missing "menostar"). Also added a bare "\bibu\b"
  abbreviation to the ibuprofen rule and a bare "glucophage" brand mention to the metformin rule —
  both real formulary phrasings that had zero rule despite the underlying molecule already being
  priced under its generic name.
  GoodRx access was highly inconsistent this session: fully CAPTCHA-walled at the start (matches
  the earlier NSAID entry), then recovered mid-session for a run of ~15 successful lookups, then
  the classifier infrastructure itself (not GoodRx) intermittently denied browser tool calls with
  "Stage 2 classifier error" for stretches of several consecutive attempts — retried each until it
  cleared rather than working around it, per the tool's own guidance. All 44 new Cost Plus prices
  this pass are real, captured live 2026-07-16; GoodRx remains pending for all of them (same
  "pending, not confirmed-unavailable" distinction as the NSAID entry). `npm test` (25/25 cash
  tests, 301/301 total), `typecheck`, and `validate-prices` all pass.
  **Remaining 76-name gap is now 100% menopause-HT**, and almost entirely confirmed not carried by
  Cost Plus (see above). A handful are still genuinely unconfirmed (not yet searched or the search
  was interrupted by tool flakiness): Menest, Estratest/EEMT/Covaryx, Estring, Abigale/Zafemy/
  Gallifrey, Prefest, estropipate, plain norethindrone 5mg, and conjugated-estrogens-oral/Premarin
  (Premarin brand confirmed carried at $192.85 mid-search, but the exact Cost Plus slug wasn't
  captured before the session's tool access degraded — needs a quick re-confirm, not a fresh
  search). Logged as an open follow-up, not guessed at.
- **2026-07-16 (cont. 3) · closed the remaining menopause-HT gap to zero (76 → 0 unmatched);
  caught and fixed 2 real embedded-substring mispricing bugs via a full-formulary audit.** User
  said "keep going." Confirmed the last unconfirmed items by direct Cost Plus search: Menest,
  Estratest/EEMT/Covaryx, Estring, Prefest, Abigale, estropipate all genuinely not carried.
  Closed 3 real, previously-uncounted gaps: (1) Abigale/Gallifrey/Zafemy are branded-generic
  manufacturer names for the *same* estradiol/norethindrone acetate combo as Activella (added to
  that existing, already-priced rule — a real find, not a new lookup); (2) "norethindrone 5 mg
  tablet" is the acetate-salt strength without the word "acetate" in the source phrasing
  (broadened the existing norethindrone-acetate rule, real price $8.48/$33.50); (3) the Premarin
  rule only matched "conjugated estrogen" in that literal word order, so "estrogens conjugated"
  (reversed, used by several sources) fell through entirely — broadened the regex AND corrected a
  stale "Cost Plus doesn't carry it" comment (true for the old rule's 0.625mg citation, false for
  the 0.3mg product, which is real and now priced at $192.85). Added 15 explicit "not carried,
  GoodRx-slug-only" rules for the confirmed-absent menopause-HT products (Evamist, Depo-Estradiol,
  Crinone, Femring, Endometrin, injectable/vaginal progesterone, Intrarosa, Osphena, Menest family,
  Angeliq, Bijuva, Prefest, Estring, estradiol valerate IM, estropipate) instead of leaving them to
  the fallback slug guesser. **`KNOWN_UNPRICED_GAP` reached 0 — every one of the 1,973 covered
  drug names in the live formulary now has an explicit cash-link rule** (down from 575 this
  morning).
  **Then a UI verification pass (clicking through md-menopause's Combination pill class) caught a
  real, live mispricing bug**: "estradiol / drospirenone (generic of Angeliq)" was rendering the
  *Divigel gel* price ($42.11/$26.85) instead of no price. Root cause: "Angeliq" contains the
  literal substring "gel" (an-GEL-iq) and the estradiol-gel rule's bare (non-word-bounded) "gel"
  alternation matched it. Fixed with a word boundary (`\bgel\b`). Ran a systematic audit of every
  short (3–6 char) bare alternation token across all of `cash.ts` against every real formulary
  drug-name string, checking for the same embedded-substring pattern — found a **second, more
  severe instance already shipped this session**: the new estropipate rule's bare "ogen" trigger
  (meant to catch the brand name "Ogen") matched the substring "ogen" embedded in "estrogen"/
  "estrogens" everywhere, silently shadowing the correctly-priced Prempro/Premphase/Duavee/
  Premarin rules for any string mentioning "estrogens" not already caught by a more specific rule
  earlier in the array — e.g. "conjugated estrogens (Premarin)" was resolving to the *wrong*,
  unpriced estropipate rule instead of its own real $192.85 price. Fixed the same way (`\bogen\b`).
  Added 2 new regression tests (4 total assertions) covering both bugs by name, per this project's
  "every fix ships with a regression test" rule — a future rule addition that reintroduces a bare
  short substring trigger will now fail loudly instead of silently shadowing an unrelated,
  correctly-priced rule.
  `npm test` (29/29 cash tests, 305/305 total), `typecheck`, `validate-prices`, and `trace` all
  pass. **Open follow-up: GoodRx is still pending for the majority of rules added across this
  entire day's sweep** (access was erratic all session — CAPTCHA-walled, briefly recovered for a
  handful of lookups, then blocked again) — revisit in a future session, not by guessing prices.
- **2026-07-16 (cont. 4) · `roleOf()` false-"Generic"-badge bug fixed; consolidated via cherry-pick
  from a parallel spawn_task session.** The bug flagged above (bare `.includes('generic')` substring
  match false-badging "no generic exists" text) was fixed in a separate background session spun off
  earlier: `roleOf()` now uses `/(?<!\bno )generic/` (negative lookbehind) instead of a bare
  substring check, shipped with a new `PrescribeOptions.test.tsx` (regression coverage for both the
  bug case and the true-positive case). That session also independently fixed an unrelated dev-
  server annoyance — `.claude/launch.json`'s preview config hard-failed when port 5173 was already
  bound by another concurrent session in the same worktree setup; added `"autoPort": true` so the
  preview tool reassigns a free port instead of blocking. Both commits were on a separate branch/
  worktree (`jam/quizzical-mahavira-84cc82`) sharing the same base commit as this session's branch;
  cherry-picked both cleanly (no conflicts) into `jam/uat-data-gaps-backlog-fb1d83`, then removed
  the now-redundant worktree and deleted the branch. `npm test` 307/307 (up from 305 — the new
  regression test). _Fixed._
- **2026-07-16 (cont. 5) · code review (single-pass, per user request to keep agent count low)
  caught 2 real rule-shadowing bugs in this session's own cash.ts additions.** `CASH_LINK_RULES`
  is matched with `.find()` — first match wins — so a broader/earlier rule silently shadows a
  narrower/later one for the same class of reason as the gel/ogen embedded-substring bugs above,
  just via rule *order* instead of an unbounded token: (1) the bare `fluticasone` rule (broadened
  this session, line ~233) sat before the Arnuity Ellipta rule (`fluticasone furoate`, no
  vilanterol), so `"ARNUITY ELLIPTA (fluticasone furoate)"` resolved to fluticasone-propionate HFA
  pricing ($185.03) instead of its own unpriced link-only Arnuity rule — moved the Arnuity block
  above the bare-fluticasone rule (same fix shape as the existing Breo-before-bare-fluticasone
  ordering already in the file); (2) the new Xigduo/Synjardy combo rules (added this session) sat
  *after* the pre-existing single-agent `dapagliflozin`/`empagliflozin` rules, so
  `"XIGDUO XR (dapagliflozin-metformin)"` resolved to plain dapagliflozin ($8.35) instead of the
  $19.77 combo price, and Synjardy/Trijardy/Glyxambi similarly fell through to Jardiance — moved
  both combo rules above the single-agent SGLT2 rules. Added 3 new regression tests
  (`cash.test.ts`) naming both bugs by example string, matching this project's existing pattern.
  **Lesson: `hasCashLinkRule`'s coverage check (`KNOWN_UNPRICED_GAP`) only proves *some* rule
  matched, not the *correct* one — a combo/brand-variant name silently resolving to the wrong,
  earlier rule passes that gate cleanly.** Any future addition of a combo or brand-specific rule
  must be checked against every existing single-agent rule for its component molecules, and placed
  above them in the array, not just added at the array's tail. `npm test` 310/310, `typecheck` and
  `validate-prices` clean. _Fixed._

- **2026-08-05 · `ResultCard.tsx`'s "In plan" hero badge silently said "covered" for drugs with a
  real coverage restriction — code bug, fixed.** The badge rendered `record.tier ?? 'covered'`,
  ignoring `preferredRestriction` entirely. `preferredRestriction`'s own doc comment in
  `src/types/formulary.ts` already states the UI "must NOT claim the plan covers this drug without
  prior authorization — even the first-pass pick needs sign-off," but the most prominent element on
  the page did exactly that whenever a source didn't state a formal tier (58 records across the
  dataset have `preferredRestriction` set with `tier: null`). Caught during live-browser
  verification of the CA osteoporosis merge (`kaiser-permanente-ca`/`rankl-inhibitor`: denosumab/
  Prolia has zero line items anywhere on Kaiser's own pharmacy formulary — `preferredRestriction`
  said so, the badge said "covered"). Fixed: the badge now reads "restricted — see coverage detail"
  when `tier` is null but `preferredRestriction` is set. Regression test added
  (`ResultCard.test.tsx`, new file) covering all 3 cases: tier stated, no tier + restriction, no
  tier + no restriction. `npm test` 561/561. _Fixed._

- **2026-08-05 (code review pass) · adversarial review of this PR's own diff caught 2 real
  regex-shadowing mispricing bugs — one self-introduced, one pre-existing — via a full-formulary
  sweep against the real `cash.ts` functions (not hand-copied regex).** (1) Self-introduced: the
  vaginal-estradiol broadening (this same session, closing CA's cash-price gap) used a lookahead
  scoped only to text *after* "vaginal" to exclude cream mentions — but Estring/Femring/Imvexxy
  brand names sit *before* "vaginal" in their strings ("IMVEXXY (estradiol vaginal insert)"), so
  the lookahead never saw them and they got the Vagifem-tablet rule's $90.88 price instead of
  their own (correct) rules. Fixed by anchoring the exclusion at the start of the whole string via
  `^(?!.*...)` so it scans everywhere. (2) Pre-existing, unrelated to this session's other edits:
  sources abbreviate "ethinyl" to "eth"/"ac-eth" ("norethindrone-eth estradiol", "Norethindrone
  ac-eth estradiol oral tablet") — neither contains the literal phrase "ethinyl estradiol" the
  norethindrone/estradiol combo rule required, so both fell through to the plain oral-estradiol
  rule and were priced as single-agent estradiol ($34.18) instead of the combo's real price
  ($61.49). Both confirmed via a temporary sweep test (not committed) that ran the actual
  `hasCashLinkRule`/`goodRxPrice`/`costPlusPrice` functions against every covered name touching
  estradiol/norethindrone/risedronate/ibandronate, not just hand-picked examples — this is exactly
  the class of bug `hasCashLinkRule`'s coverage check (`KNOWN_UNPRICED_GAP`) cannot catch, since it
  only proves *some* rule matched, not the *correct* one (documented lesson from 2026-07-16).
  2 new regression tests added (`cash.test.ts`), `npm test` 566/566. _Fixed._

- **2026-08-05 (code review, Codex bot) · a bare `\brisedronate\b` regex priced the Atelvia
  delayed-release variant as the plain 5mg-daily product — real bug, fixed same day it shipped.**
  Codex's automated review of PR #16 caught it directly: the rule's own comment said Atelvia
  "should not be folded into" the 5mg-daily rule (a distinct $101.53/4-tablet product, already
  researched and priced the same session), but the regex did exactly that — every covered name
  mentioning "delayed-release"/"Atelvia"/"DR"/"TBEC" also contains the word "risedronate" and
  matched the bare rule first (`.find()` returns first match). Fixed by adding a dedicated
  Atelvia/delayed-release rule (`/atelvia|delayed.release|\bdr\/ec\b|\btbec\b/i`) positioned
  before the bare rule, using the real Cost Plus price already captured. 3 new regression tests.
  `npm test` 570/570. _Fixed._

- **2026-08-11 (scheduled run) · a bare `/albuterol|.../i` regex priced oral extended-release
  albuterol tablets (VoSpire ER) as if they were the $41.45 HFA metered-dose inhaler — real bug,
  found while investigating the cash-price gap, fixed same day.** Root cause: **code bug** — same
  shadowing-order class as the Atelvia/Reclast/Respimat traps already documented above; the
  covered-name string `"albuterol sulfate ER tablet (generic)"` (PA's `ibx-commercial-inhalers`
  guide, `alternatives[]` — a live-priced row, not a `paRequired` row the UI skips pricing for)
  contains "albuterol" and matched the bare inhaler rule first. An oral tablet and an HFA inhaler
  are different products/routes; pricing the tablet as the inhaler would have shown a real user a
  confidently wrong number. Fixed by adding a dedicated `/vospire|albuterol.*\bER\b/i` rule
  positioned before the bare rule (`src/lib/cash.ts`); shipped link-only (no confirmed price —
  Cost Plus doesn't carry it, GoodRx blocked before a price could be captured this session).
  Also closed 4 other cash-price gap items same session: real GoodRx prices for "Insulin Regular,
  Human (rDNA origin)" (Novolin R, $60.90/vial, broadened the existing link-only `novolin` rule)
  and fenoprofen ($86.32/30 capsules, Cost Plus confirmed not carrying it via live search), plus 2
  correctness-only fixes reusing already-captured prices — a bare `Admelog (rapid-acting)` name
  variant (no literal "lispro" in the string) now matches the existing Humalog/lispro rule, and a
  new link-only `apidra|glulisine` rule for Apidra (a distinct insulin, previously unmatched).
  `KNOWN_UNPRICED_GAP` 21→15. `npm test` 572/572, `typecheck`, `validate-prices` (15/15 matching
  new ceiling) all green; verified live in the dev-server browser (PA → Inhalers → Independence
  Blue Cross renders the VoSpire ER alternative link-only, no price; CA → Diabetes → Insulin
  renders "Insulin Regular, Human" with the new $60.90 GoodRx price). _Fixed._

- **2026-10-21 · sources · Anthem Select lists reissued (NY, VA, CA).** The archive run flagged
  sha256 drift on `fm.formularynavigator.com/FBO/143/2026_Select_{3_Tier_NY_ABS,4_Tier_VA,4_Tier_CA}_IND.pdf`
  (plus 59 HTML pages, which change on every fetch and are noise, and the DC PDL, re-read today
  for the DC guides). The Anthem guides in those states were gathered from the earlier bytes;
  re-check the cited classes against the new files. Root cause: source reissue, not a code bug.
  _Fixed 2026-10-21:_ all 99 Anthem NY/VA/CA records re-checked against the 10/1/2026 files; 7
  real changes applied (Mounjaro now listed with PA in NY and VA, sumatriptan auto-injector gained
  step therapy in NY/VA/CA, Breztri Tier 3 -> 2), plus one older VA mis-tier fixed.


- **2026-11-28 · audit follow-up · sibling-drug PA statements — fixed.**
  Claim normalization now ignores clauses explicitly about the plan's other products while
  retaining affirmative restrictions about the named product. ReadyFlow's valid note is
  unchanged. A pure fixture covers negation, sibling statements and a genuine PA/step clause
  in the same note. AL common-six: 264 OK, four prior accepted, 12 NOT_FOUND, five ambiguities,
  zero mismatches or skips. MA common-six remains 485 OK, ten NOT_FOUND, two mismatches,
  19 ambiguities, zero skips. No new acceptance was added.

- **2026-11-28 · source readers · Florida AHCA/Blue and Texas Performance had no rows.**
  AHCA's HIC3 grid now preserves explicit product, generic name, ages and Yes/No/conditional
  auto-PA text; 4,632 rows match physical maximum-age anchors on 81 pages. Missing minimum
  age remains unknown. Florida Blue and TX Performance use short vertical rule segments to
  close whole rows: 3,030 / 2,614 rows match independent tier anchors. Generic reference brands
  remain reference-only; the auditor recognizes AHCA's potassium CL abbreviation. Status:
  **Fixed for these archived editions**; Prime NC/IL layouts remain separate parser gaps.

- **2026-11-28 · Texas source validation · prose was counted as preferred drugs.** The
  generic parser returned 5,738 rows, including criteria and footer prose. A source-scoped
  physical-cell reader returns 2,346 rows across all 74 main-table pages, with a 1,877 floor.
  It derives varying class dividers from headers, preserves independent cell wrapping and
  headerless continuation grids, and excludes clinical criteria/subclass/footer text. The
  separate four-column appendices remain unsupported. Generic aliases on branded Texas rows
  cannot contradict the independently listed generic. Status: **Main table fixed**.

- **2026-11-29 · Ohio / Georgia source readers · Fixed for the reviewed editions.** Ohio's
  paired status table and Georgia's independent P/NP/PA/QLL columns previously yielded zero
  usable rows. Source-specific physical readers recover 2,148 / 2,326 rows. CareSource's
  wrapped header and numeric/OTC tier cells recover 1,987 rows through an explicit mode of the
  existing shaded-cell reader. Headerless/prose/criteria fixtures reject false drugs; Georgia
  legend prose cannot be selected as its table header. Reviewed floors: 1,719 / 1,861 / 1,590.
