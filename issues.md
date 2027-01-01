# Issues

- **2027-01-01 · Nevada product names carry the PDL's QL and CC marks · Open.** Data bug. 43 Nevada Medicaid
  listings read "Vyvanse capsule QL" or "Vyepti (eptinezumab, IV) CC", which the card shows and the audit cannot
  match (27 or so of its 44 NOT_FOUND). Fix: run `data-gathering/nv-all-2026-12-25/strip-codes.mjs`, which moves
  the mark into the note, then `npm run formulary:save`, the derived files and `npm test`.

- **2026-12-31 · Nevada Medicaid PDL had no row layout, so its audit checks were SKIPPED · Fixed 2027-01-01.**
  `extract_nevada_pdf` reads 1,594 rows from 67 pages. Nevada checks: OK 742 to 1,273, SKIPPED 660 to 2. Still to
  review: FLAG_MISMATCH 17, NOT_FOUND 66 (most are classes the PDL does not print, or the names above), AMBIGUOUS 378.

- **2026-12-25 · Explicit product variants borrowed a different listing’s status · Fixed locally, pending review.** Code bug in `productFindings`: form and ratio/day-count filters ran only when an exact variant existed. A tablet-only listing could answer a capsule request; 55/14 could answer 113/14. Reject explicit mismatches even when no exact row exists, preserving unspecified listings. Four regression cases failed before the fix; lookup/map suites pass 117 tests. Full suite: 60 files, 14,930 tests pass. Browser verification remains unavailable.

Fixed entries dated before 2026-11-23 are in [docs/logs/issues-archive.md](docs/logs/issues-archive.md).

- **2026-12-24 · Texas lisinopril and tiotropium cards read "PA for some" from an edit's name · Fixed.**
  Data bug. The PDL names "Duplicate Therapy" on the whole section; the edit's criteria (9/30/2026)
  have no ACE inhibitor or single anticholinergic class. Losartan read full PA from the same name and
  is now "PA for some". No general test: read the criteria before a status follows an edit's name.

- **2026-12-24 · Result card gave no badge or request on a gated alternative · Fixed.** Code bug. The
  card read only `paRequired`; the lookup and map views read each alternative's note. All three now ask
  `alternativeRequest` in `paRequest.ts`. Tests: `PrescribeOptions.test.tsx`, `paRequest.test.ts`.

- **2026-12-24 · Card asked for brand Reclast where the policy requires the generic · Fixed.** Data bug,
  Meridian Illinois (CP.PHAR.59 p.2). Test: `requiredBrand.data.test.ts`.

- **2026-12-24 · Stale or wrong brand-required flags · Fixed.** Data bugs: Molina Illinois called the
  generic Advair Diskus free (October list p.47 says PA); NY Excellus insulin and two BCBS Texas cells
  set the flag where the generic fills without PA; TennCare budesonide-formoterol lacked it; MassHealth
  insulin asked for brand Humalog. No general test: each was read on the plan's page.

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
- **2026-11-29 · Aetna VA JSON contradictions · Open, source-side (checked 2026-12-23, v38).** Since commit 231bedc4 the
  reader keeps both readings and marks the rows holding either NDC for review. As first filed: pinned v37 gives the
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
  [review-corrections-2026-11-28.md](docs/archive/review-corrections-2026-11-28.md); all-guide regression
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
  evidence in [review-corrections-2026-11-28.md](docs/archive/review-corrections-2026-11-28.md).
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
  accepted. Fixtures and reproduction notes: `docs/runbooks/data-audit.md`.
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

- **2026-12-25 · Source collection / status · Partial remediation.** Code/data bug:
  explicit 15-row collection caps were compatible with verified grades, and an absent
  product could receive a negative list status. All 176 known capped records now carry
  source-specific unreconciled metadata; 173 verified grades become partial. Shared
  comparison/map and no-covered-agent paths preserve unknown status. Nine more Utah
  declared omissions are restored from pinned physical pages 3–4. The New Mexico NDC
  workbook now preserves 22,767 membership rows, independently reconciled to worksheet
  coordinates; membership supplies no PA/preference inference. Regression tests cover
  truncation, unsafe XML, canonical/generated restored rows and uncertainty rendering.
  Full class/source adjudication remains **Open**; see docs/data-integrity/README.md.
