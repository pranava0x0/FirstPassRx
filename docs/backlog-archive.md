# Backlog archive

Finished and superseded backlog entries, moved here unchanged. Newest batch first.

## Closed in the 2026-12-22 burndown

- **Generic-switch leftovers** (high; 2026-12-22). From [the audit](docs/generic-switch-audit.md):
  (a) 28 records mark a sold generic unavailable (6 mirabegron, 21 Humana budesonide-formoterol,
  1 dapagliflozin). Do not flip the flag: the list names only the brand, and the card would then
  say "a generic is fine". Needs either a note per record or a card change (the card is in the
  component owned by the tab session). (b) 27 records list generic rivaroxaban as covered with no
  strength; only 2.5 mg and the suspension are sold. (c) The two Kaiser rivaroxaban picks stay
  partial: the list prints one "rivaroxaban 1, 2" line with no strength or brand.

- **PR 54 review leftovers** (medium; 2026-12-22). Not fixed in that PR:
  (a) 10 Meridian records outside the review say non-preferred needs PA (and il-doac says the
  PDL legend says so; the legend does not). Meridian marks PA separately and no HFS page found
  states the rule. Either source it or reword them as the other 223 Meridian lines read.
  (b) NY, IL and PA Medicaid potassium cells stay "coverage not confirmed": no page says unlisted
  classes are covered (Maryland's does). Pennsylvania's p.1 only says MCOs set PA for non-PDL drugs.
  (c) Picks named "Spiriva (HandiHaler / Respimat)" carry `boglActive`; only the HandiHaler has a
  generic. Split the device or drop the flag (also check il-inhalers aetna-better-health-il lama).
  (d) va-potassium/uhc-community omits Pokonza (PA; QL, p.140); va-potassium/va-medicaid-ffs notes
  cite p.111 for rows on p.112; UHC commercial antiplatelet cells omit Plavix (E, p.17).
  (e) No cash rule matches potassium chloride, so no price shows.
  (f) Sigs: tiotropium asthma dose does not name the 1.25 mcg inhaler; oxybutynin IR omits the
  frail-elderly 2.5 mg start; omeprazole plain text says 4 to 8 weeks for heartburn (label: 4);
  potassium ER says "swallow whole" though some labels allow splitting, and omits the
  potassium-sparing diuretic contraindication; ciprofloxacin lacks the renal and tizanidine lines;
  liothyronine 5 mcg covers only older or cardiac adults. About 130 distinct "standard label
  dosing" sigs remain elsewhere.
  (g) Prolia is `genericAvailable` on 38 picks; the products are biosimilars.
  (h) The review did not reach ma-menopause/masshealth, ma-doac/masshealth, il-diabetes/molina-il
  or ca-acid-reflux/kaiser-permanente-ca.
  (i) PA guidance: aom-oral, ezetimibe, gepant-acute, serm, statin and stimulant-mph still say
  "Commonly" on one source; a few entries still say "some plans" for one plan's rule; the
  potassium-chloride sample asks for a packet other plans restrict; the liothyronine label gives no
  combination dosing for the thyroid-t3-ndt sample; nizatidine supply is unchecked.

Closed 2026-12-22 (batch 3): all items applied except those carried to `backlog.md` as separate entries. The va-potassium p.111/112 remark was checked and the citations were already right. The 27 rivaroxaban lines and 28 sold-generic records are done; see `scripts/data/review-fixes-2026-12-22-*.json`.


- **Tab-review data fixes, first batch after PR 52.** (2026-12-22) Evidence: `review-tabs/logic.md`
  (P1-2, P2-3) under `data-gathering/overnight-2026-12-22/` in the other session's worktree.
  (1) Set `preferredPaRequired: true` where the restriction is a trial or medical-necessity
  requirement: `ak-sleep-anxiety` and `ak-bph` (AK Medicaid dora, bph-pde5), `nc-sleep-anxiety` and
  `tn-sleep-anxiety` (Medicaid dora), `id-immunology` Medicaid il17-il23, `pa-osteoporosis` Highmark
  iv-bisphosphonate. (2) `pa-oab` Highmark oxybutynin pick is "Tier 3 / Non-Formulary Drug" yet shows
  no barrier. (3) Fourteen picks name a brand their own `paRequired` restricts; check VA Medicaid
  metformin 500 mg and VA UHC ipratropium HFA first. Check each against its source.
  **Impact: high. Effort: medium.**
  *Closed 2026-12-22:* four picks flagged PA (the two Alaska ones already were); Highmark PA now picks oxybutynin 5 mg (Tier 1) from the smooth muscle relaxant class page; 14 picks corrected from their sources, except Washington Lantus, where the pen pick and the vial PA item are both right.

- **Review leftovers from PR #49, round 1.** (2026-12-22) (1) Idaho Mavyret is recorded with no PA,
  but the only criteria text beside the two preferred hepatitis C drugs is a link to the HCV PA
  form (PDL p. 22): read the form and decide. (2) North Dakota, Montana and Wyoming step-therapy
  laws are narrow (metastatic cancer only; a bar on repeating a step) and are hidden
  (`scope: "narrow"` in `scripts/data/pa-law/`): show Montana's and Wyoming's "no repeat" rule
  with its own wording when the worksheet records a prior trial. (3) Seven state PA deadlines are
  general review clocks whose text does not name drugs (GA, KY, LA, MO, NC, NV, WV): confirm each
  state's definition of "health care service" and drop the caveat where it covers drugs.
  (4) DONE 2026-12-22: `scripts/tests/state-landing.test.mjs`. (5) Wisconsin nitrofurantoin
  reads "coverage is not confirmed" where the old-generic convention would say covered.
  **Impact: medium. Effort: low.**
  **Closed 2026-12-22:** Idaho's HCV form and PDL show no PA for preferred Mavyret, so the record stands; definitions checked for all seven deadlines (GA, KY, LA, MO, WV cover drugs; NC and NV are silent and keep the caveat); Montana and Wyoming no-repeat rules show after a recorded trial; tests added for the state scripts; Wisconsin nitrofurantoin stays unconfirmed because no official statement says unlisted drugs are covered without PA (0b14945).

- **Confirm who each new state PDL binds: Utah and Delaware left.** (2026-12-22) West Virginia
  and Nebraska are settled from official pages (WV: pharmacy is carved out of managed care, so the
  BMS list covers every member; NE: the Heritage Health plans "follow the state's preferred drug
  list"). Utah and Delaware bind plans only partly: settle each before its guides land, and decide
  how the UI names a Medicaid payer whose list the plans do not follow. **Impact: high. Effort: low.**
  **Closed 2026-12-22:** Both settled from state documents. Delaware: AmeriHealth Caritas, Highmark Health Options and Delaware First Health follow the state PDL at minimum for every PDL class (2026 MCO agreement p.99); printed PA criteria apply to fee-for-service only (PDL p.1). Utah: the four ACOs share the state list only for the Hybrid Unified PDL classes (provider FAQ, September 2025, p.1) and antidepressants, antipsychotics, ADHD, anxiety and anticonvulsant drugs are carved out to fee-for-service (pharmacy manual p.13). UI naming: the payer stays "<State> Medicaid"; when Utah's guides land its `aka` must say the list binds the plans only for the shared classes, and cells outside them must not claim plan coverage.

- **Row readers and audits for ID, MT, AK, WI, WV, NE, ME.** (2026-12-22) IN, MN, SC, LA and AR
  were audited against extracted rows (no preferred pick disagreed). The other seven have a
  registry entry but no reviewed audit: run `node scripts/audit-cells.mjs --state=XX`, read the
  Medicaid FLAG_MISMATCH and verified-NOT_FOUND picks. **Impact: medium. Effort: medium.**
  **Closed 2026-12-22:** Readers added for WI, WV, NE and ME (9046c5a, 4e8c60e); ID, MT and AK corrections (f5e09da) and WI, WV, NE and ME corrections (a05bf5c). Remaining false flags are reader gaps, listed under Medium.

- **Coded PA on a preferred drug: three readings still rest on inference.** (2026-12-22)
  Checked with official sources on 2026-12-22 (`data-gathering/overnight-2026-12-22/judgment/`).
  Settled: Wisconsin weight-management drugs need PA even when preferred (ForwardHealth Update
  2026-15). Still inferred: (1) Wisconsin Praluent and Repatha, where only the PDL's green-cell key
  and a 2015 Update say PA; (2) Nebraska's CL code, which the state never says is enforced by a
  request or by a claim edit, so it is recorded as PA only where the criteria ask for a trial or a
  form (review Redemplo, Tryngolza, Palforzia if those classes are added); (3) Alaska's off-list
  rule, read from a 2018 draft of 7 AAC 120.140: the adopted text and 7 AAC 120.112(7) (what the
  prescriber must write) were blocked to scripts and need the in-app browser.
  **Impact: medium. Effort: low.**
  **Closed 2026-12-22:** (1) Wisconsin Praluent and Repatha need PA even when preferred (ForwardHealth Update 2024-16 p.26). (2) Nebraska's key reads "CL - Prior Authorization / Class Criteria apply" (PDL p.2); no official text says whether every CL drug needs a submitted request, so the recorded reading (PA only where criteria ask for a trial or form) stands. (3) Alaska's adopted 7 AAC 120.112(7)(B) was read on akleg.gov: it speaks of brands with a generic equivalent and does not spell out what an off-list generic needs (a05bf5c).

- **Review NC common-six findings before further expansion** (high; 2026-11-29).
  **DONE:** generic levothyroxine corrected to printed Tier 1 (PDF p.28); brand Synthroid
  remains Tier 2. Removed the duplicate fidaxomicin alternative while retaining its existing
  PA/ST/QL barrier (p.10). The same exact-label duplicate pattern in four VA NSAIDs and TN
  adalimumab-adbm is also removed; all six barriers/citations remain. A dataset-wide duplicate
  role guard replaces those six resolved exceptions; seven source-specific pick/barrier splits
  still need review. [Edits and evidence](docs/review-corrections-2026-11-28.md).
  **Open:** PREDNISONE solution 5 mg/5 mL has a step indicator on p.23; confirm exact
  brand/generic mapping before reclassification. Voquezna is already partial/unconfirmed,
  so its lookup gap is not a newly discovered verified-coverage claim. The 2.5 mg tadalafil
  BPH alternative was deliberately retained for renal-adjusted starting dosing (label §2.6);
  do not use PAH tadalafil 20 mg as its evidence. Separate UHC E-tier exclusions from true
  “not printed” contradictions. Medicaid extraction gaps remain explicit. Corrected six-guide
  audit: 261 OK, zero acceptances, four NOT_FOUND, 31 mismatches, nine ambiguous, 122 skipped.
  Reproduce with `node scripts/audit-cells.mjs --state=NC --guides=nc-acid-reflux,nc-thyroid,nc-oral-steroids,nc-antibiotics,nc-bph,nc-loop-diuretics --no-extract`.
  **Audit scope CLI DONE:** every requested guide must exist in the selected state; malformed
  arguments fail before extraction/output. Reviewed removals now require an explicit collection
  for ambiguous labels; bad batches fail without partial writes.
  **Closed 2026-12-22:** *Closed 2026-12-22:* Blue Cross NC prednisone 5 mg/5 mL moved to step therapy (Restricted Access, PDF p.23). Re-run: 325 OK, 4 mismatches, 9 not found, 89 ambiguous, 0 skipped. All four mismatches are audit matching faults (capsule vs tablet, Cardura brand vs generic, tadalafil vs the pulmonary-hypertension product); UHC NC azithromycin tablet and Voquezna are already partial.

- **Finish the repaired-source audit review** (high; 2026-11-28). Existing MA common-six:
  10 NOT_FOUND, two mismatches, 19 ambiguities after concurrent clinical edits; AL common-six: 12 NOT_FOUND, five ambiguities.
  Both now have zero skipped checks. AL's ReadyFlow false PA mismatch is also fixed by
  keeping sibling-product statements separate; no clinical claim was changed. Review exact
  products/policies rather than accepting all.
  Start with MA Tirosint-SOL's brand-only absence policy and split the grouped doxycycline
  strengths before narrowing matches. Seven earlier CareFirst findings also remain open.
  The new MA/AL/DC potassium/clopidogrel guides have only the known Medicaid potassium gaps
  and two separately reviewed MA form ambiguities. Reproduction: [audit notes](docs/data-audit.md).
  **Closed 2026-12-22:** *Closed 2026-12-22:* MassHealth doxycycline rows split as the list prints them; Tirosint-SOL is no longer flagged. Re-run: MA 24 not found and 1 mismatch, AL 16 and 0, DC 13 and 0. The five CareFirst misses are printed in the list and already recorded correctly; the Alabama ones are non-PDL picks or the PDL's 'Voquenza' spelling; the Massachusetts ones are unlisted brands covered by the List's page 2 rule. Ambiguous matches were read by row text only, not each against its page.

- **Label-sig rows still to write, each needing a Sonnet fact-check before it ships** (high;
  2026-11-29). From the PR #38 clinical review: omeprazole 40 mg for gastric ulcer, furosemide
  patient text, "do not stop suddenly" on oral steroids, levothyroxine spacing from calcium and
  iron, vonoprazan NERD dose, liothyronine starting dose, doxycycline/ciprofloxacin cation
  spacing, doxycycline capsule vs tablet. Sigs are stored but not shown on the card today, so
  nothing wrong is on screen; they must be right before the copy-sig control returns.
  **Closed 2026-12-22:** *Closed 2026-12-22:* rows rewritten from current labels and applied in all 30 states (895 records).

- **Directions from the shared label table** (high; found in PR #38 clinical review 2026-11-28).
  These come from `scripts/data/label-sigs.json`, so they affect every state, not only AL/DC/MA,
  and no card renders `sig`/`plainSig` today. Fix the table rows and re-apply before any UI shows
  them: omeprazole 20 mg is given for "ulcer healing" (label gastric ulcer dose is 40 mg);
  furosemide's patient text says "one pill in the morning" against a 20 to 80 mg sig; steroid
  patient text has no "do not stop suddenly"; levothyroxine has no 4-hour spacing from calcium,
  iron and antacids; vonoprazan's short text gives 20 mg for 8 weeks to everyone; liothyronine
  reads as a 25 mcg monotherapy start; doxycycline and ciprofloxacin omit cation spacing;
  doxycycline tablet picks say "capsule" in nine cells.
  **Closed 2026-12-22:** *Closed 2026-12-22:* same change: gastric ulcer 40 mg, furosemide patient text, steroid taper warning, levothyroxine spacing, vonoprazan by indication, liothyronine as sole therapy only, cation spacing for doxycycline, ciprofloxacin and levofloxacin, 'pill' instead of 'capsule' for doxycycline. 25 picks in these topics still match no row and keep the gatherer's sig.

- **PA guidance: cite a plan policy for the 20 class-level entries.** (2026-12-14) 
  `src/data/pa-guidance.json` classes with `sources: []` (SSRIs, SNRIs, OAB, menopause HT,
  DORA/z-drugs and others) show as "class-level summary". Find one real payer policy each and
  re-check the thresholds. **Impact: medium. Effort: medium.**
  **Closed 2026-12-22:** *Closed 2026-12-22:* 19 sourced; progestogen stays a class-level summary (the only policy found covers a combination product). Sample-patient doses were not re-checked against labels.

- **PA guidance for the other 34 classes.** (2026-12-14) Antibiotics, PPIs, thyroid, SABA,
  triptans and the rest have no "what reviewers look for" entry yet. **Impact: low-medium.
  Effort: medium.**
  **Closed 2026-12-22:** *Closed 2026-12-22:* 34 classes added (80 in all); pcab and potassium-chloride have no policy source. Many rest on one plan (mostly Ohio and Pennsylvania); sample-patient doses were not re-checked against labels.

- **Audit the top generic-switch candidates against exact plan products** (high; 2026-11-28).
  Ranked source-brand claims: Eliquis, Jardiance, Xarelto, Farxiga, Januvia, Entresto, Myrbetriq,
  Linzess, Ventolin HFA, Symbicort. FDA matched-strength evidence is in
  [the generated shortlist](docs/priority-lists.md#top-10-fda-generic-approval-research-candidates).
  Confirm actual launch/supply, exact strength/form/route/device, current plan/BOGL preferences
  and state requirements; do not treat approval as immediate substitutability or savings.
  Add constipation/IBS-C as a research topic because Linzess has no current guide. Alternate
  brands or other-molecule switches require clinician review and separate sourced criteria.
  **Closed 2026-12-22:** *Closed 2026-12-22:* [docs/generic-switch-audit.md](generic-switch-audit.md). Fixed: 11 picks naming an unsold anticoagulant generic, two brand-over-generic flags and four text errors. Januvia, Entresto and Linzess have no guide to audit.

- **Potassium and antiplatelet guides for the ten older states.** (2026-12-22) MD, NY, VA, IL, PA, CA,
  NC, MI, WA and TN have 29 topics; every other state has 31. Gather the potassium-chloride and
  clopidogrel classes for each (one small batch per state from the documents already archived),
  so "By medication" and the topic picker stop showing a gap. **Impact: medium. Effort: low.**
  **Closed 2026-12-22:** *Closed 2026-12-22:* 20 guides added. Highmark, and Medicaid plans whose PDL has no potassium class, are partial. Aetna Virginia prints no PA on Plavix while the state PDL lists it as not preferred.

## Archived 2026-12-22 (54 entries)

- **Across-states ("By medication") view: audit against 30 states, then extend.** (2026-12-22,
  requested by the user) Check every product × state card for the twelve new states, split
  entries and names, and that "Not a PDL class" / "Not listed on PDL" cells read as unconfirmed.
  Then: show the state's PA law (`src/data/pa-state-rules.json`, verified entries only) beside a
  barrier; a per-state summary that scales to 30 states (covered / needs PA / unconfirmed, by payer
  type) at 375 px; an entry from the per-state priority lists. **Impact: high. Effort: medium.**
- **PA letters rewrite — DONE 2026-12-14.** Reviewer-order letter with request kinds
  (new start / already on it / renewal), dated trial rows, prescriber appeal, peer-to-peer
  points, fax cover, per-class guidance and verified state step-therapy citations. Research and
  decisions: docs/pa-drafting/letter-quality-2026-12.md. Follow-ups below.
- **PA checklist navigation — DONE 2026-12-01.** Missing reviewer items focus their
  incomplete field, criterion, step outcome or unresolved policy/intake notice. Five new
  regressions cover ALL/ANY evidence, prescription fields, request isolation and explicit gaps.
  Chrome mobile/desktop and keyboard checks pass; targets stay at least 44 px. Readiness and
  incomplete exports retain their existing rules.
- **Shared concentration numerators — DONE 2026-12-01.** Trulicity’s 0.75/3/4.5 mg/0.5 mL notation retains every listed concentration. Pure/component tests and mobile/desktop checks pass; arbitrary combination-dose tuples remain separate.
- **Thousands-separated strengths — DONE 2026-12-01.** Numeric grouping is normalized before discrete dose lists; real methocarbamol PA comparison, concentration and decimal-list controls pass.
- **Molina Illinois reader — DONE 2026-12-01.** 8,892 physical rows, floor 7,114; independent status/flag checks and repeat extraction agree. Age/section/opaque policies remain review findings (1,396 rows); no clinical edits or acceptances.
- **Ventolin sulfate/base comparison — DONE 2026-12-01.** Product-specific HFA normalization retains the Illinois 108 mcg listings for MassHealth’s 90 mcg query, with reverse-direction and negative controls.
- **Shared-unit strength lists — DONE 2026-12-01.** Discrete comma lists now preserve every named dose, including the Kentucky → Illinois estradiol comparison; no interpolation. Pure/component regressions and mobile/desktop UAT pass.
- **IBX Select reader — DONE 2026-12-01.** 3,209 rows, reviewed floor 2,568, independent
  counts for all tiers and restrictions. Rider/opaque conditions remain policy review;
  no clinical edits or acceptances. Illinois HFS is next in the source queue.
- **Wellcare Value Script reader — DONE 2026-12-01.** 2,009 rows, reviewed floor 1,608;
  all physical tier/flag counts checked. New-start PA, B/D and prose policies remain review
  inputs. Next source readers: IBX Select and Illinois HFS.
- **Unconfirmed parenthetical PA mentions — DONE 2026-12-01 (PR #43 review).** IL Aetna
  Belsomra/testosterone no longer acquire unsupported preferred PA actions. A confirmed PA
  inside a parenthesis with unconfirmed criteria remains actionable; two-record impact checked.
- **Baseline UAT budgets — rechecked 2026-12-01.** All 18 cases pass unchanged budgets;
  mobile navigation spacing corrected for the zero-swipe preferred heading. Results in
  `uat/interaction_costs.json`, section `after_2026-12-01`. Functional review cases remain
  separate from this six-task matrix; complex combination strengths still need review.
- **Explicit strength ranges in comparison — DONE 2026-12-01 (PR #43 review).** CareFirst
  0.05 mg patch matches Meridian's stated 0.025–0.1 range. Bounds, units and discrete-list
  controls pass; bare hyphens without range wording retain existing discrete semantics.
- **Descriptive PA-column references — DONE 2026-12-01 (PR #43 review).** MD/DC CareFirst
  Prolia stays medical-benefit-only without an inferred pharmacy PA worksheet. Exact dataset
  and app regressions pass; two-record impact checked, affirmative PA control retained.
- **Equivalent cream concentrations — DONE 2026-12-01 (PR #43 review).** PA IBX 0.1 mg/g
  estradiol now compares to MA BCBS/Tufts/Harvard Pilgrim 0.01% cream. Distinct strengths and
  volume dimensions remain isolated. Pure/component regressions and mobile/desktop pass.
- **TennCare reader — DONE 2026-12-01.** 3,160 rows, reviewed floor 2,528; page/status
  counts and restriction markers independently checked. Class/provider/opaque policy notes
  remain review inputs. Next reader queue: Wellcare Value Script, IBX Select, Illinois HFS.
- **Maryland Medicaid reader — DONE 2026-12-01.** 1,359 independently counted product
  paragraphs; floor 1,088. Explicit nonpreferred PA and superscript QL/ST preserved; 240
  clinical-criteria markers remain policy-review findings. No clinical edits or acceptances.
- **Virginia English PDL reader — DONE 2026-12-01.** 4,279 rows across 174 table pages,
  independently matching physical counts and all restriction flags; reviewed floor 3,424.
  Medicaid MD / TennCare readers remain next. No clinical edits or audit acceptances.
- **Missing MassHealth Table 3 archive — DONE 2026-11-30.** Targeted secret-scanning archiver
  recovered the actual gastrointestinal table (HTTP 200); all 35 parsed rows match the older
  cache exactly. Physical headers independently count 35 rows, with 28 PA indicators. Floor
  28; current cache/registry pins agree. Missing archives 5 → 4. Clinical records/dates unchanged.
- **Cell-audit cache provenance — DONE 2026-11-30.** The auditor reuses registry checks for
  pinned edition, current reader, floor, layout, row shape and failed pages. Invalid nonempty
  caches supply no facts; reports expose reason codes and strict all-skipped runs fail.
  MHDL Table 3's archive was recovered and reviewed below.
- **Audit acceptance fingerprints — DONE 2026-11-30.** Reuse now requires the reviewed
  claim and all matched parsed source facts/editions to agree. Regression covers unchanged
  reuse, changed claim, same-raw changed flags and changed edition. The 274 raw-only historical
  entries remain history; re-review currently recurring findings rather than backfill hashes.
  Current MA audit: 2,221 OK, seven mismatches, 82 missing matches, two age-qualified, 214
  ambiguities, 35 skips and zero acceptances. These are review findings, not all clinical errors.
- **BCBS Alabama common-six archives — DONE 2026-11-29.** Both cited URLs resolve through the
  registry to intact `state-al-*` archives, with passing hashes and reviewed row floors. Old
  reference names were mistaken for missing bytes. See docs/source-registry.md; no re-fetch needed.
- **Route/indication errors from PR #38 — DONE 2026-11-28.** Removed topical erythromycin
  from AL oral antibiotics, Medpura cream from DC oral steroids, and ED-strength tadalafil
  from MA BPH. A dataset-wide sweep also removed a PAH-only Adcirca alternative from NC BPH.
  Retained valid oral products and plan barriers. Added semantic regression guards across all
  guides rather than inventory snapshots. Follow-up: two bumetanide oral-solution claims and
  periodontal-dose doxycycline in 32 infection alternatives are also corrected across 17
  jurisdictions, with valid doses/products retained. [Reviewed evidence and edits](docs/review-corrections-2026-11-28.md).
- **Reviewed antibiotic source conflicts — DONE 2026-11-28.** Generic vancomycin solution
  is printed in both DC PDL columns; removed it from actionable alternative/PA lists and kept
  the conflict visible for exact-product confirmation. Preserved named brand barriers.
  MassHealth minocycline remains strength-specific; flagged the conflicting p.431 criteria.
  Split BCBSMA nitrofurantoin suspension from macrocrystal capsules. No source conflict was
  accepted as verified. [Evidence](docs/review-corrections-2026-11-28.md).
- **Sub-antimicrobial doxycycline 20 mg in the tetracycline class — DONE 2026-11-28.**
  Whole-dataset sweep found 32 alternatives across 17 jurisdictions. Removed the periodontal
  dose while retaining separately listed infection-treatment doses; added an all-guide semantic
  guard. Exact edit log and primary label evidence are in the review-corrections notes.
- **Process notes are shown to users** (medium). "Coverage detail & full sources" prints
  `verificationNote` verbatim, including "[Sonnet check ...]" in 2,341 of 6,420 cells, "[Audit
  ...]", "per the brief" and "Human to confirm". Either render only the first sentence group or
  move the audit trail to a field the card does not show.
- **Across-states unconfirmed coverage — DONE 2026-11-28.** Partial preferred picks and
  explicit unconfirmed/non-PDL tiers now use Unknown, retaining source and review context.
  They do not inflate preferred/no-PA counts or earn a star. Explicit alternative/barrier
  evidence remains independent. Verified in the real Alabama tamsulosin view: 2/3 confirmed
  plans, Medicaid Unknown. Behavior fixtures now set verification explicitly instead of
  borrowing changing live capture status; added an Unknown/no-confetti UI case.
- **Clarify the generic candidate list — DONE 2026-11-28.** Renamed it "FDA generic-approval
  research candidates" and marked every row's market availability Unverified. Approval is a
  research filter; marketed-product, launch, stock and exact-plan verification remain in the
  existing generic-switch audit task before any actionable substitution list is published.
- **Prescribing priorities and deterministic replay** (high; requested 2026-11-28; Impact high,
  Effort medium, Cost public data only). Build national top-10 prescriptions, top-10 treated
  conditions with observed associated prescriptions, top-10 reviewed substitution candidates,
  and top drugs per state. Record actual ranked lists and coverage gaps, then use them to
  prioritize existing and new work. Add pinned-source fetch, offline regeneration and validation
  scripts. **DONE 2026-11-28:** pinned AHRQ MEPS/CMS/FDA inputs, weighted condition–prescription
  linkage, all-age top 10, 55 state/territory Part D lists, FDA A-code candidate pairs, offline
  checks and fixture tests. [Actual ranked lists](docs/priority-lists.md),
  [specification and rerun commands](docs/prescribing-priorities.md). No payer claims inferred.
  Matching uses all 1,968 CMS generic names, excludes standalone counterions/diluents, and
  recognizes “with” combinations; sparse source class names remain explicitly uncertain.
- **Remove non-product alternatives — DONE 2026-11-28** (medium). The new cash-gap ledger exposes
  `il-acid-reflux/il-medicaid/pcab` with an alternative named `(none on PDL)`. Represent no
  alternatives as an empty collection and keep the source's absence note in coverage detail.
  Swept all alternative names: only this placeholder matched. Removed it, retained the source
  note in coverage detail, resolved its exact cash-gap entry, and added a semantic guard over
  all alternatives. Empty collections now represent no alternatives.
- **Source registry + `npm run sources:check`** (high; Effort low). One row per cited document
  (state, payer, URL, fetch tier, layout, min rows, sha256); fails on a missing archive, zero rows or
  a reissue. The KY Medicaid PDL was reissued after 2026-11-03 and nothing flagged it.
  **Tooling DONE 2026-11-28:** 508 URL pins with state/payer scopes, archive/hash/row/signature
  checks and optional live reissue detection. Recovered 7 missing archive editions (503/508
  now present); fixed colliding guide-local source IDs and truncated URL selectors. The full
  gate exposes 263 documents needing extraction/review; source-side failures stay open rather
  than being accepted. [Commands and exact gaps](docs/source-registry.md).
  **MA continuation:** repaired the full MHDL alphabetic reader (5,325 rows, 69 pages);
  all five sources used by the new guides pass. Alabama PDL and Blue Advantage readers plus rotated Source+Rx extraction are also repaired.
  **Next by affected skipped checks (2026-11-30):** Virginia English PDL (1,447), Maryland
  Medicaid (1,071), TennCare (1,058), Wellcare Value Script (1,008), IBX Select (810), Illinois
  HFS (805). These are reader/source review priorities, not confirmed clinical errors;
  counts may overlap cited sources. Registry IDs and scope are recorded in data-sources.md.
  DC PDL and AmeriHealth readers now yield 1,963 / 5,264 rows; DC common-six has zero skipped checks. Kaiser MAS review now recovers all 1,841 rows, including those beside shaded headings. Shared UHC commercial reader repaired (2,637 rows, floor 2,000, ten states). Current full gate: 444/510 pass, 66 need work. All 198 reviewed sources (184 multirow plus 14 legitimate singleton pages) have explicit floors and routine cached regression checks. 79 one-row floors remain, including those 14 reviewed singletons; 65 row sources still lack a reviewed floor. CountyCare January/July now recover 1,887 / 1,871 rows (floors 1,510 / 1,497) with independent physical tier/flag counts. Highmark now reads all 127 result pages (2,788 rows); opaque notes and nonformulary coverage claims remain unresolved. Humana Premier Rx, five Anthem Select editions, Florida AHCA/Blue, Texas Performance and the Texas Medicaid main table now have physical-row readers and independently counted floors. NC Prime now recovers 2,444 rows, including all 124 conditional-ACA letter-tier rows, with a 1,956-row floor and independently matching indicator counts. Prime IL now recovers all 3,768 main-table rows with independently matching tiers/indicators (floor 3,015). Anthem CA now recovers all 2,195 rows (floor 1,756); MD Medicaid/Aetna reader gaps remain open (see data-sources.md). MD PDP has 1,912 clean rows, with appendices excluded.
  Two new archived label references explain the denominator change.
  [Plan §8](docs/expansion-plan-2026-11.md). Added 2026-11-22.
- **CareFirst PDF extraction fallback — DONE 2026-11-28** (high; existing MD/DC audit blocker in
  issues.md). When pypdf parses no rows or its font/layout reader fails, use the already
  installed PyMuPDF reader for the explicit CareFirst Drug Name / Drug Tier / Requirements
  table. Read row boundaries from horizontal rules and columns from the headers; preserve
  wrapped names and notes, never use index page numbers as tiers. Verify with coordinate
  fixtures and a live CLI extraction: 3,968 rows on 175 table pages. DC common-six CareFirst:
  87/94 OK, 5 NOT_FOUND, 2 AMBIGUOUS, no mismatches or skips. Review the remaining 7 checks;
  keep the other DC payers' unaudited sources visible. [Reproduction](docs/data-audit.md).
- **Six common-drug topics in every state** (high; Impact high, Effort high, Cost agent tokens).
  Medicare Part D 2024 (CMS Prescribers by Geography and Drug) puts 10 of the 20 most-used drugs
  in classes we didn't cover: PPIs, levothyroxine, oral steroids, antibiotics, tamsulosin, furosemide.
  Taxonomy (6 topics, 17 classes): `data-gathering/ky-common6-2026-11-06/taxonomy.json`; brand and
  newer-product research with sources in `research.md` next to it. The generics are cheap and rarely
  PA'd, so the PA value is in the brand-only products each class description names: Voquezna
  (vonoprazan), Dexilant, Tirosint/Tirosint-SOL and the levothyroxine solutions, desiccated thyroid,
  Rayos/Hemady, Doryx/Solodyn/Seysara/Nuzyra, Baxdela, Pivya/Orlynvah/Blujepa, Dificid/Vowst/Firvanq,
  Entadfi/Jalyn, tadalafil for BPH (often ED-excluded), Furoscix/Soaanz/Edecrin.
  **DONE across all 18 covered jurisdictions as of 2026-11-25**, confirmed by the 2026-11-28
  priority replay: all national top-ten ingredients are now mentioned in every covered state.
  This is breadth completion, not resolution of the source-audit issues. Next: the measured
  top-50 gaps above. Reusable state-neutral checkpoints: `uhc.json`, `humana-premier-rx-pdp.json`
  in that dir. Added 2026-11-06; status reconciled 2026-11-28.
  Left out of the first cut, from the research pass (medium): an **H. pylori kit** class (Talicia,
  Pylera, Helidac, Voquezna Triple/Dual Pak; all brand-only, often PA or excluded); **tegoprazan**
  (second P-CAB, NDA filed 2026-01, decision expected about 2027-01: add to `pcab` when approved);
  **Utebzi** (oral tebipenem for complicated UTI, approved 2026-06 per GSK, not yet FDA-confirmed)
  and **Nuzolvence** (zoliflodacin, oral gonorrhea, 2025-12) as UTI/STI antibiotic picks with PA;
  desiccated thyroid is under FDA enforcement and some PBMs are dropping it in 2026, so re-check
  `thyroid-t3-ndt` cells at each refresh. Fidaxomicin now has an AB-rated generic (BOGL check).
- **PA request: practice profile — DONE 2026-12-14.** Prescriber name, NPI, phone, fax and
  peer-to-peer hours save on the device and fill every letter. See
  docs/pa-drafting/letter-quality-2026-12.md. Original note: (2026-10-21; submission channel shipped for MA inhalers) Optional prescriber
  name/NPI/phone/fax saved in localStorage (never patient data), and per payer the PA intake
  (fax, portal, CoverMyMeds/Surescripts) so the output ends with "send to: …". MassHealth's
  routing table is already in `docs/pa-drafting/`. **Impact: medium-high. Effort: medium.**
- **Remaining osteoporosis cash-price gap (`KNOWN_UNPRICED_GAP` = 15, as of 2026-08-11) — down to
  pure structural dead ends.** **2026-08-11 update: closed 5 more items, GoodRx was fully
  accessible for most of this session (no bot-check).** Insulin Regular, Human/Novolin R got a
  real GoodRx price ($60.90); fenoprofen got a real GoodRx price ($86.32, Cost Plus confirmed not
  carrying it); a bare "Admelog (rapid-acting)" name variant now matches the existing lispro rule;
  VoSpire ER/albuterol-ER-tablet and Apidra/glulisine now resolve to a link-only rule (GoodRx
  blocked those 2 specific lookups mid-session — genuinely intermittent, not a session-wide block,
  since Novolin R and fenoprofen worked cleanly around the same time). Also found and fixed a real
  mispricing bug while investigating the VoSpire ER gap: the bare albuterol-inhaler rule was
  silently pricing the oral ER tablet as the $41.45 HFA inhaler — see `issues.md` 2026-08-11 entry.
  **What's left is now entirely structural** (not worth another research pass — see `cash.ts`
  comments for each): pamidronate (9 cells, IV-only, no oral form exists), romosozumab (confirmed
  physician-administered, no pharmacy price panel), ibandronate non-oral variants (IV route, real
  distinct product Cost Plus doesn't carry), zoledronic acid 4mg (oncology dose, intentionally
  excluded from the 5mg osteoporosis-dose rule to avoid the Reclast/Zometa mispricing trap),
  etidronate (confirmed discontinued by manufacturer). Original entry follows, kept for history:
  **2026-08-09 update: zoledronic acid/Reclast and abaloparatide/Tymlos are now CLOSED** — GoodRx
  access recovered mid-session (after 7 consecutive blocked sessions) and both got real prices:
  zoledronic acid $81.49 (correct 5mg/100mL osteoporosis dose this time, pinned with explicit
  params so a future session's default can't drift back to the wrong 4mg oncology dose seen
  2026-08-02) and abaloparatide/Tymlos $3,030 (correct 80mcg/dose pen strength). **Also resolved,
  not just blocked: romosozumab/Evenity and pamidronate genuinely have NO GoodRx retail price to
  capture** — both are "Physician-administered"-tagged pages with no pharmacy dispensing panel at
  all (confirmed by loading both live), unlike zoledronic acid which still gets a specialty-pharmacy
  price despite also being professionally administered. This is a structural fact, not a research
  gap — don't keep re-attempting these two. **2026-08-10 update: etidronate disodium is ALSO now
  resolved, not just blocked — GoodRx's own page states "Etidronate 200mg (30 tablets)... has been
  discontinued by the manufacturer and is no longer available"** (confirmed live before GoodRx
  re-blocked on a follow-up page load). Same category as romosozumab/pamidronate: a structural dead
  end, not a research gap — don't keep retrying this molecule either. What's left, all confirmed
  not-Cost-Plus-carried: VoSpire ER, Apidra/Admelog (rapid-acting insulin brands), plain human
  insulin, fenoprofen tablets, and intentionally-excluded IV-route ibandronate/pamidronate/
  zoledronic-4mg mentions (real, distinct, unpriced products — priced as the wrong route/dose would
  be a mispricing bug, see `cash.ts`'s rule comments). **Impact: low now** (down from medium — the
  two highest-relevance molecules, an infusion and a self-injectable pen a patient might actually
  cash-shop for, are priced; what's left is either structurally unpriceable or a handful of insulin-brand/one-off
  names). **Effort: low** (etidronate is the only real "try again" item; the rest need no further
  action). **Cost: zero.**
- **National coverage — SUPERSEDED 2026-12-22** (the user asked on 2026-12-22 to fill out all
  states; 21 are left, tracked in the first item of this section). Original note: 43 states still
  had zero guides and needed a prioritization decision. Flagged 2026-08-05 after CA shipped; the user was asked which
  axis to prioritize by (Medicaid population size, single-statewide-PDL states first — cheaper/
  less error-prone than fragmented per-MCO states, Texas already flagged as a strong candidate on
  this basis — or a specific state list) and hasn't answered yet. Don't pick unilaterally next
  session; this is a genuinely large scope call (43 × 7 possible guides) that deserves the same
  "ask before scaling" treatment already applied to every state/topic gate in
  `docs/RESUME-EXPANSION.md`.
- **Every prescription type should have data for every state selected — DONE for the 5 originally
  listed states (user priority, 2026-07-05; scoped 2026-07-06; completed 2026-07-07).** The
  state/therapeutic-area picker (shipped 2026-07-05) makes the full grid visible; **MA, MD, NY, VA,
  and IL now each have all 5 topics** (inhalers, ACE inhibitors, diabetes, menopause HT, NSAIDs) —
  a perfect 5×5 = 25-guide grid, every cell `verified` or `mixed`, zero gaps left among these 5
  states. IL was last to close (2026-07-07): `il-inhalers`/`il-ace`/`il-diabetes`/`il-menopause`
  shipped new (8 payers each) and the existing `il-nsaids` guide expanded from 1 payer to 8 —
  the largest single gather this project has run (8 payers × up to 15 classes, ~1.43M tokens, zero
  failures). IL's payer roster needed correcting mid-project: the original 3-payer plan
  undercounted IL Medicaid (most members are in a managed-care plan, not FFS — see CLAUDE.md's
  "state Medicaid MCO rosters churn" scar tissue); the real roster is IL Medicaid FFS + 5 Medicaid
  MCOs (Aetna Better Health of Illinois, Blue Cross Community Health Plans, CountyCare, Meridian,
  Molina) + BCBS Illinois commercial + Wellcare Value Script (Medicare Part D).

  **Reusable assets built along the way, still live for any future expansion:**
  [.claude/workflows/formulary-gather.js](.claude/workflows/formulary-gather.js) — a reusable,
  checkpointed gather script (one agent per *payer*, covering all its assigned classes off a
  single fetch), chunked to the hard ≤2-concurrent cap, callable via
  `Workflow({scriptPath: ..., args: {stamp, state, today, payerTasks}})` for any future (state,
  topic) combo. [scripts/validate-coverage.mjs](scripts/validate-coverage.mjs)
  (`npm run validate-coverage`) reports the full national grid plus a payer-roster cross-check
  against `state-index.json`. **Gather per state across every remaining topic in one pass, not one
  gather per topic** (`docs/agent-runs.md` lever #7) — proven across NY/MD/VA/MA/IL to cut token
  cost roughly in half to a third vs. one gather per topic, since the per-payer fetch cost is flat
  regardless of how many classes you pull from it. A guide still can't be committed with partial
  payer coverage (see `validate()`'s count floor), so merge only once a state's full class list
  comes back. `npm run archive-sources` (see CLAUDE.md) archives every cited source with a
  provenance manifest — run it right after every merge, not as an afterthought (it was skipped for
  3 consecutive merges this project before catching up in one pass).

  **Recurring `validate()`-fix patterns, seen across every one of these 5 states' gathers** — worth
  knowing before touching any of this data again: (1) a covered-but-higher-tier drug tagged
  `nonformulary`/`pa` instead of `alternatives` — verify the payer's own data really has no PA/step
  flag before moving it, don't just reword around the regex; (2) a true barrier (real PA required)
  whose reason text happens to contain the trigger phrase "non-preferred" or "higher tier" —
  reword, don't reclassify, when the payer's own binary preferred/non-preferred system genuinely
  gates access (every state Medicaid PDL/MCO seen so far is exactly this — being "non-preferred"
  **is** the PA trigger); (3) the *inverse* case, confirmed for the first time in IL: a real
  multi-tier **commercial** plan's "Tier 3/4, non-preferred" items with no PA/step criteria stated
  anywhere — these genuinely are cost-tier-only and DO belong in `alternatives`. The distinguishing
  signal is the payer's own document structure (binary Medicaid PDL vs. real commercial tiering),
  not the state; (4) a BOGL flag (`boglActive: true`) set on the wrong drug (the `boglNote`
  describes a *different* alternative's brand-preference, not the actually-chosen
  `preferredAgent` — a hard tell is `preferredAgent.brand: null` with `boglActive: true`) or set
  when no generic exists in the class at all — clear it in both cases; (5) the rarer inverse of
  (4): `genericAvailable: false` on a record whose own `paRequired` list names a real generic or
  biosimilar being passed over — here the *field* is the bug, not the flag; correct
  `genericAvailable` to `true` and keep `boglActive` as real BOGL.

  **National grid status 2026-07-07 (`npm run validate-coverage`): 25/255 cells, all at full
  `verified`/`mixed` depth.** Expanding beyond these 5 states to the remaining ~46 is explicitly
  deferred — the saved workflow script is the reusable asset for that future work, not something
  to launch without the user re-confirming scope.
- **EXPANSION requested 2026-07-09: add SSRIs + osteoporosis topics for every state, and add
  Pennsylvania, Alabama, California as new states.** This is the big multi-session data-gathering
  ask. Full scope if taken literally: **2 new topics × 5 existing states = 10 new guides**, plus
  **3 new states × 7 topics (the 5 existing + SSRI + osteoporosis) = 21 new guides** = ~31 new
  8-payer gathers. Sequencing/scale must be confirmed with the user before launching (per the hard
  ≤2-concurrent-agent cap and this project's gather-cost scar tissue — a single state × all-topics
  gather is already ~1M+ tokens). Prep work that must precede any gather:
  - **New class taxonomies needed** (neither topic exists yet). *SSRIs*: fluoxetine, sertraline,
    citalopram, escitalopram, paroxetine, fluvoxamine — likely one `ssri-oral` class (mirror the
    single-class `nsaid-oral`/`ace-inhibitor` shape) or split by generation. *Osteoporosis*: oral
    bisphosphonates (alendronate, risedronate, ibandronate), IV/injectable bisphosphonate
    (zoledronic acid), RANKL mAb (denosumab/Prolia), anabolics (teriparatide, romosozumab), plus
    SERM (raloxifene) — 3–5 classes. Author these once, reuse across all states (see how
    `formulary-gather.js` reuses `ma-inhalers`/`va-diabetes`/etc. taxonomies).
  - **New-state payer rosters must be discovered live, never from memory** (CLAUDE.md MCO-churn
    scar tissue). None of PA/AL/CA are in `src/data/state-index.json` yet — each needs a
    `WebSearch` for "<state> Medicaid managed care organizations 2026" + PDL identity before
    scaffolding. CA in particular: Medi-Cal Rx carves the pharmacy benefit out to a single
    statewide FFS PDL (Magellan) — same NYRx-style consolidation as NY, so most Medi-Cal MCOs
    likely share one PDL; confirm before listing MCOs separately.
  - **Superseded item** (still valid, folded in here): earlier 2026-07-07 topic list — biologics
    for autoimmune conditions, DOACs, atypical antipsychotics & ADHD meds, migraine therapeutics
    (triptans/CGRP). Biologics already has a disabled `biologics` tab scaffolded in the inhaler
    taxonomy — decide whether that extends to autoimmune biologics or stays respiratory-only.
  - **Cost/dosage debt compounds:** every new guide inherits the same two gaps this validation run
    surfaced — diabetes/NSAID-style *cash-price* holes (SSRIs and oral bisphosphonates are cheap
    generics with real GoodRx/Cost Plus prices worth capturing at gather time) and *unsourced
    dosage* (see the two items below). Capture cash rules and dose provenance as each new guide
    ships, not as a later backfill, so the debt doesn't keep growing per the pattern in `cash.ts`.
  - **PROOF GUIDE SHIPPED 2026-07-18 (scheduled run): `ny-ssris`.** SSRI single-class taxonomy
    decided (`docs/RESUME-EXPANSION.md`), gathered via `formulary-gather.js` across NY's existing
    5-payer roster (2-concurrent chunked), merged, all validation green (`npm test`/`trace`/
    `validate-coverage`/`archive-sources`), verified rendering in the browser. Sertraline preferred
    across all 5 payers (4 verified, 1 partial — Excellus Medicare's PDL doesn't itself rank the 4
    tied Tier-1 generics). **Cash-price gap opened, not yet closed**: `KNOWN_UNPRICED_GAP` in
    `src/lib/cash.ts` bumped 0→33 for the 33 SSRI name variants (sertraline/citalopram/
    escitalopram/fluoxetine/paroxetine/fluvoxamine × 5 payers' naming) — a scheduled/headless run
    has no human to clear GoodRx's "Press & Hold" bot-check (confirmed live: `goodrx.com/sertraline`
    returned the challenge page), so no cash-link rules were added. These are cheap, long-generic
    SSRIs — a future interactive session with real Chrome extension access should knock this out
    quickly, same as the diabetes/NSAID gap closure pattern. Per this backlog's original scoping
    note, this is stop-and-review — do NOT scale to the remaining ~30 guides without the user
    approving this proof guide first.
  - **GATE CLEARED, SSRIs scaled 2026-07-21** (explicit user instruction: "do the SSRI expansion
    work"). All 5 states now have `*-ssris` guides (`ma-ssris`, `md-ssris`, `va-ssris`, `il-ssris`
    added). `KNOWN_UNPRICED_GAP` reached 194 across the SSRI expansion.
  - **Osteoporosis scaled to 4/5 states 2026-07-21.** 5-class taxonomy shipped as
    `ny-osteoporosis` (5 payers), `ma-osteoporosis` (5), `md-osteoporosis` (8), `va-osteoporosis`
    (8) — all fully validated/traced/archived, NY+MD browser-verified. `KNOWN_UNPRICED_GAP` now
    327.
  - **`il-osteoporosis` shipped 2026-07-22 — osteoporosis now complete across all 5 existing
    states, matching SSRIs' full coverage.** Gathered via `formulary-gather.js` (8 payers reusing
    `il-ssris`'s roster, chunked ≤2 concurrent, zero agent failures, ~1.1M tokens). 89 `paRequired`
    reasons across 5 payers needed the established reword-not-reclassify fix; the one commercial
    payer (`bcbs-illinois-commercial`) had already correctly modeled its real tiered items as
    `alternatives`. `KNOWN_UNPRICED_GAP` 327→339. All of `npm test`/`typecheck`/`trace`/
    `validate-coverage`/`archive-sources` green, verified live in browser. National grid moved
    34/357 → 35/357. See `docs/RESUME-EXPANSION.md`'s ledger for full detail.
  - **Step 2 (PA/AL/CA payer discovery) partially started 2026-07-22 — new-state PDL identities
    confirmed via live search, full payer rosters NOT yet built.** Findings, none yet committed to
    `state-index.json`:
    - **Pennsylvania**: DHS runs one **Statewide Preferred Drug List** (papdl.com) that applies to
      BOTH the FFS delivery system AND every HealthChoices/Community HealthChoices MCO — i.e. a
      single shared PDL like NY's NYRx, not per-MCO formularies. Current version: "Pennsylvania PDL
      2026" v10, effective January 2026, hosted at papdl.com (direct PDF link pattern:
      `/content/dam/ffs-medicaid/pa/pdl/penn-statewide-pdl-<mmyyyy>-v<N>.pdf`). MCO roster for the
      guide's payer list still needs picking (10 Physical HealthChoices MCOs + 3 CHC MCOs — probably
      pick the 2-3 largest of each, not all 13, matching other states' payer-count norm).
    - **Alabama**: genuinely simpler than any state gathered so far — Medicaid operates almost
      entirely **fee-for-service, with no MCO contracts for the general adult population**
      (confirmed via search, not assumed). One statewide PDL (`medicaid.alabama.gov`), updated
      quarterly (Jan/Apr/Jul/Oct), P&T-committee-driven. A future AL guide likely needs a much
      shorter payer list than other states: AL Medicaid FFS + a couple commercial/Medicare Part D
      plans, not 8 MCOs.
    - **California**: confirmed as predicted — **Medi-Cal Rx is a single statewide FFS pharmacy
      carve-out** (DHCS-administered) covering all Medi-Cal beneficiaries regardless of which
      managed-care plan they're enrolled in for other benefits (carved out since 2022-01-01). The
      **Medi-Cal Rx Contract Drugs List (CDL)**, effective **2026-07-01**, is the authoritative PDL
      — confirmed live and current via direct fetch. Spot-checked the two topics already scoped:
      all 6 SSRI molecules (citalopram/escitalopram/fluoxetine/fluvoxamine/paroxetine/sertraline)
      and the oral-bisphosphonate class (alendronate/ibandronate/risedronate) plus raloxifene
      (SERM) appear unrestricted (no PA/step asterisk) in the base CDL — a good sign for a future
      CA gather. Did NOT confirm denosumab (RANKL) or the anabolic-agent class (teriparatide/
      abaloparatide/romosozumab) in this pass — not spotted in the sampled sections, may be billed
      as a medical benefit rather than through the retail pharmacy CDL, matching the IV/injectable
      pattern seen in every other state's osteoporosis gather; needs confirming before a CA
      osteoporosis guide is built.
    - **CAUTION for next session**: confirming the CA CDL was live cost far more context than
      intended — the `WebFetch` tool returned the *entire* 242-page PDF as inline document content
      rather than a summary (see the new CLAUDE.md scar-tissue note on this). For any future
      large-PDF confirmation, use a page-range-limited read or `curl`+`grep` for the specific
      keyword instead of a blanket `WebFetch` on a URL suspected to serve a large PDF.
    - **Not yet done for any of the 3 new states**: full payer-roster JSON entries in
      `state-index.json`, per-payer formulary URL verification via live fetch, or any actual
      drug-class data gather. This is still a substantial next-session task before a single
      guide can be built for PA, AL, or CA.
  - **UPDATE 2026-07-23 through 2026-07-26 — superseded, see `docs/RESUME-EXPANSION.md`'s ledger
    for full detail:** PA/AL/CA payer rosters are now all in `state-index.json`. **AL is complete
    across all 7 topics** (`al-ssris`, `al-inhalers`, `al-menopause`, `al-ace`, `al-diabetes`,
    `al-nsaids`, `al-osteoporosis` — 3-payer roster, `KNOWN_UNPRICED_GAP` reached 361). **PA has
    its first guide, `pa-ssris`** (proof guide for the new-state gate, 3 payers, shipped
    2026-07-26 by recovering an already-gathered-but-unmerged checkpoint from
    `data-gathering/pa-all-topics-2026-07-25/` — zero new agent calls). PA's other 20 classes (all
    remaining 6 topics) are **already fully gathered for the same 3 payers** in that checkpoint
    directory, ready to merge for free once the user approves scaling past `pa-ssris`. CA remains
    fully unstarted (roster only, no data gathered). Stopped per the same proof-guide-first gate
    applied to every prior new topic/state.
- **Close the cash-price gap on the *headline* recommendation — DONE.** The per-*cell* sweep
  (every guide record's `preferredAgent.inn`/`brand` against `hasCashLinkRule`) confirms **0/510
  cells have an unpriced preferred agent**. What's left is the `alternatives`-list long tail — see
  below, now an active work item (user re-flagged directly 2026-07-16 with a screenshot of unpriced
  NSAID alternatives, and asked for a full sweep + a check of competing cash-price vendors).
- **Close the cash-price gap on `alternatives` lists — DONE 2026-07-16 (575 → 0).**
  `KNOWN_UNPRICED_GAP` in `src/lib/cash.ts` reached **0** — every one of the 1,973 covered-drug
  names in the live formulary now has an explicit cash-link rule, across three sessions the same
  day. Scope check first (script in issues.md's 2026-07-16 entries): 3,079 distinct name strings
  referenced across all 25 guides collapsed to a much smaller set of real molecules once you
  account for each source PDF's own verbatim phrasing — fixed in `cash.ts`'s regex rules, never by
  editing the data strings directly.
  **NSAIDs, ACE inhibitors, and inhalers are fully resolved.** Diabetes closed its largest chunk
  (glipizide/glyburide/glimepiride/pioglitazone + combos, sitagliptin/Janumet, exenatide, Xigduo
  XR); the entire insulin-brand family (NovoLog, Humulin, Novolin, Fiasp, Levemir, Lyumjev,
  Soliqua, Merilog), Mounjaro/tirzepatide, Invokana/canagliflozin, and the empagliflozin-based
  combos (Synjardy/Trijardy/Glyxambi) are confirmed **not carried by Cost Plus at all** —
  GoodRx-link-only by design, matching this file's pre-existing "Cost Plus doesn't carry insulins"
  finding, not a research gap. Menopause-HT (the last topic standing) closed with Prempro/
  Premphase/Duavee/megestrol priced, Abigale/Gallifrey/Zafemy folded into the existing Activella
  rule (same molecule, real price), and 15 confirmed-not-carried products (Evamist, Depo-Estradiol,
  Crinone, Femring, Endometrin, injectable/vaginal progesterone, Intrarosa, Osphena, Menest family,
  Angeliq, Bijuva, Prefest, Estring, estradiol valerate IM, estropipate) given explicit
  GoodRx-slug-only rules instead of falling to the fallback slug guesser.
  - **Caught and fixed 2 real embedded-substring mispricing bugs via a full-formulary audit** (run
    after a UI click-through surfaced one live) — a class of bug worth remembering for any future
    short bare (non-word-bounded) regex trigger: "Angeliq" contains the literal substring "gel"
    (an-GEL-iq), so a bare `gel` alternation in the estradiol-gel rule mispriced it as Divigel; a
    new estropipate rule's bare `ogen` trigger (meant for the brand "Ogen") matched "ogen" embedded
    inside "estrogen"/"estrogens" everywhere, silently shadowing the correctly-priced Prempro/
    Premphase/Duavee/Premarin rules. Both fixed with `\b` word boundaries; 2 regression tests
    added. **Before adding any future bare short (3–6 char) alternation token to a `cash.ts` rule,
    grep the full formulary for that substring embedded mid-word first** — this bug class is easy
    to reintroduce and easy to miss without a dedicated audit (see the script referenced in
    issues.md's 2026-07-16 cont. 3 entry).
  - **Also found and fixed 3 earlier regex precedence bugs** (same day, unrelated to any new
    drug): the gel/patch estradiol rules required the literal word "estradiol" to co-occur with a
    brand name in the same string, so bare "DIVIGEL"/"ESTROGEL"/"ELESTRIN"/"ALORA"/"MENOSTAR"
    mentions (common when an alternatives list doesn't repeat the generic name) fell through with
    zero rule at all.
  - **GoodRx access was highly inconsistent all day — not a stable block, not stable access
    either.** Started fully CAPTCHA-walled (a real "Press & Hold" challenge, harder than the usual
    plain-fetch 403), recovered a few times for short runs of successful lookups (one run of
    ~15), then the browser tool's own classifier infrastructure (separate from GoodRx)
    intermittently denied calls for stretches of several consecutive attempts. **The large
    majority of rules added this day have a real Cost Plus price but GoodRx still pending** —
    explicitly marked "pending" not "confirmed unavailable" in code comments. **Retry GoodRx for
    the full list in a future session** rather than assuming it's permanently blocked — this
    project's GoodRx access has recovered from every prior block, just unpredictably.
  - **3rd cash-price vendor (SingleCare) — researched, deferred.** User asked whether to add a
    fallback vendor for what Cost Plus doesn't carry. SingleCare is the strongest candidate (no
    membership fee, more pharmacies than Cost Plus, commonly recommended as "the best fallback
    when GoodRx doesn't work"); Amazon Pharmacy RxPass ($5/mo flat fee, Prime-gated) and RxSaver/
    WellRx are secondary options. User's call: decide once GoodRx is filled in, not now.
- **Archive source PDFs + extract from them (`trace:live` content-tracing).** Save each cited
  formulary PDF to a local provenance store with metadata (URL, `fetched_at`, `sha256`, HTTP status,
  content-type, size, method) so we track where/when/how each was scraped; commit the metadata
  manifest + extracted-text excerpts (not the binaries — gitignore those). Then add a PDF text parser
  (devDependency; run the supply-chain advisory check first) so `npm run trace:live` reads inside the
  PDFs and verifies the actual tier/drug lines, not just reachability. User approved the dependency.
- **Finish verifying the `partial` / `example` cells — the BCBS MA cluster is DONE (2026-07-16).**
  Current state (`npm run validate-coverage`): **487 verified / 18 partial / 5 example** of 510
  cells (was 472/29/9 right after the 2026-07-16 UAT found the clusters below — the BCBS MA fix
  closed 11 `partial` + 4 `example` cells; was 463/38/9 on 2026-07-10). Root causes, in priority
  order:
  - **BCBS Massachusetts — FIXED 2026-07-16, all 15/15 cells now verified.** The blocker wasn't
    really "PDF extraction fails" as previously assumed — it was that 4 of the 5 MA guides
    (`ma-ace`/`ma-diabetes`/`ma-menopause`/`ma-nsaids`) had been sourced from the wrong BCBS MA
    formulary family (the Blue-Cross-managed one) when the payer's own `pbm` field says CVS
    Caremark. Found the correct CVS Caremark "Standard Control" formulary via a real browser
    session on `provider.bluecrossma.com` (same "looks blocked, isn't" pattern as GoodRx/Cost
    Plus — see CLAUDE.md), and its 3 PDFs (comprehensive covered list, drug removal list,
    quarterly updates, all effective July 2026) fetched clean via plain `curl` + browser UA, with
    clean `pypdf` text extraction (per-drug tier table, no fragmentation this time). Standardizing
    all 15 cells onto this one source fixed several real errors along the way, not just filled in
    blanks — see issues.md's 2026-07-16 entry for the full list (ACE brand tiers, a materially
    better SGLT2 pick, a flipped insulin alternatives/nonformulary list, the LAMA device
    preference, menopause-HT alternative misclassifications). Also surfaced and worked around a
    live UI bug (`roleOf()` in `PrescribeOptions.tsx` false-"Generic"-badges any alternative whose
    text contains the substring "generic", even in "no generic exists" — spun off as its own task
    rather than patched per-record). **FIXED 2026-07-16** in a parallel spawn_task session
    (`roleOf()` now requires "generic" not be preceded by "no " via a negative lookbehind regex,
    with a regression test); cherry-picked into this branch alongside an unrelated `autoPort` dev-
    server fix from the same background session — see issues.md.
  - **AARP Medicare Rx Preferred (UHC PDP) extraction is incomplete — 5 cells, still open.**
    `md-inhalers` (ics, lama) + `md-diabetes` (glp1, sglt2, insulin), all payer `medicare-partd`.
    Fetched via curl with a browser UA (plain WebFetch 403'd) but the PDF only partially
    extracted. Re-attempt with a dedicated PDF-reading tool before concluding it's unreadable —
    same "looks dead but isn't" pattern the NYRx PDL hit (see CLAUDE.md).
  - **Structural carve-outs — 12 cells, not closeable, already correctly labeled.** MD Medicaid
    FFS doesn't manage menopause HT as a PDL category (`md-menopause` mdmedicaid × 5); VA's
    statewide PDL likewise doesn't manage oral estrogen (`va-menopause` va-medicaid-ffs +
    aetna-better-health × 2, matching FFS twins); NY Medicaid's PA column uses an undocumented `G`
    code (`ny-menopause` × 5 example — logged in issues.md, blocked on the eMedNY code legend).
    Leave as-is; these are honest "no PDL entry" states, not extraction failures.
  - **6 standalone cells worth individual re-checks:** `il-nsaids` il-medicaid nsaid-oral (already
    re-read once, still partial — check what specifically is missing before re-reading again),
    `md-inhalers` cigna (ics), `md-ace` aetna (ace-inhibitor), `ma-menopause` mgb (vaginal),
    `il-inhalers` wellcare-value-script (ics), `il-diabetes` aetna-better-health-il (glp1).
- **Common-drug topics in MA, AL and DC** (medium): the last 3 states for queue item 0.
- **SSRI cash-price gap — CLOSED 2026-07-29 (scheduled run).** A real browser session was
  available (rare for a scheduled run); added the 6 broad per-molecule regex rules this item
  called for (sertraline, citalopram, escitalopram, fluoxetine, paroxetine, fluvoxamine — real
  GoodRx + Cost Plus Drugs prices, `src/lib/cash.ts`). Collapsed every SSRI name variant across
  all 7 shipped SSRI guides (NY/MA/MD/VA/IL/AL/PA) in one pass. `KNOWN_UNPRICED_GAP` 377→155.
  GoodRx bot-blocked partway through (paroxetine/fluvoxamine are Cost-Plus-only) — not a gap in
  this item's scope, just an incomplete GoodRx side; revisit those 2 molecules' GoodRx price if a
  future session has clean access.
- **Osteoporosis cash-price gap — FURTHER CLOSED 2026-08-02 (scheduled run), 2 of 3 remaining
  molecules still open.** A real browser session was available at the start (no vendor block).
  Added denosumab/Prolia + every biosimilar name variant (rankl-inhibitor preferred agent, GoodRx
  ~$1,832.87 for 1 syringe 60mg/mL, `src/lib/cash.ts`) — the bare `goodrx.com/prolia` slug landed
  on the exact right osteoporosis-strength product by default, verified live in the browser.
  `KNOWN_UNPRICED_GAP` 129→90. **GoodRx then hit the same session-wide "Access to this page has
  been denied" block as 2026-07-30, this time after only 2 lookups** — zoledronic acid/Reclast was
  the 2nd lookup and its bare slug defaulted to the WRONG product (4mg/5mL Zometa oncology-dosing
  vial, not the 5mg/100mL Reclast once-yearly osteoporosis infusion — a real dosage-form mismatch,
  same trap class as the GoodRx bare-slug-picks-wrong-strength note in CLAUDE.md); that wrong price
  was discarded, not shipped. **Still open**: zoledronic acid/Reclast (iv-bisphosphonate — needs the
  Edit-flow or a correct `dosage=5mg&quantity=100` -style param, not the bare slug) and
  teriparatide/Forteo + abaloparatide/Tymlos (anabolic — never reached before the block). These 3
  are also the same classes carrying most of the guides' `partial` cells (medical-benefit/Part-B
  carve-outs per the 2026-07-25/07-28 audits) — a plain GoodRx consumer-cash price may not even be
  the right price to show for a physician-administered infusion/injection the same way it is for a
  take-home pill; worth checking each drug's own manufacturer copay-card page (same pattern already
  used for the Ozempic pen: NovoCare $199) rather than assuming GoodRx retail applies once GoodRx
  access is clean again.
  - **Checked 2026-08-03 (scheduled run) — GoodRx hard-blocked immediately this session** ("Access
    to this page has been denied" on the very first lookup, worse than 2026-08-02's 2-lookup grace
    period). Cost Plus Drugs was not re-checked — already confirmed 2026-07-30 not to carry any of
    these 3 molecules. Pivoted to the manufacturer-copay-card idea this item itself suggested:
    **Forteo's own site (`forteo.lilly.com`) advertises "Pay as little as $4 per month" — but its
    own terms explicitly restrict the card to patients "enrolled in a commercial drug insurance
    plan with coverage for Forteo" and explicitly exclude anyone on Medicaid/Medicare/any government
    program.** This is a copay-*reduction* card for the already-insured, not a cash/self-pay price —
    fundamentally different from the Ozempic-pen (NovoCare $199) and Jardiance/Lantus precedents
    this item cited, which are real list/cash prices usable by an uninsured or self-pay patient.
    Shipping the $4 figure as a "cash price" would misrepresent it — a self-pay patient without
    commercial insurance cannot use it at all. **Did not add a cash-link rule for Forteo** to avoid
    that misrepresentation. Tymlos's patient site (`tymlos.com`) has no pricing information on its
    homepage and its `/savings-support` path 404s (needs the real path, not found this session);
    Reclast's own manufacturer domain no longer resolves (`reclast.com` — expected, it's long
    genericized, Novartis has no reason to maintain a branded patient site for it anymore). **Net:
    all 3 remaining osteoporosis molecules stay unpriced.** No cash rule added, `KNOWN_UNPRICED_GAP`
    unchanged at 90. Recommendation for a future session: before trusting any manufacturer "savings
    card" page as a cash-price source, check its own eligibility terms for a commercial-insurance
    requirement — several major manufacturer copay cards are structurally unusable by the cash-pay
    patient this feature is meant to help, so they're not a valid GoodRx-price substitute even when
    they show a small headline number.
  - **CLOSED for 2 of the last 3 molecules, 2026-08-09 (scheduled run).** GoodRx access recovered
    mid-session (intermittently — started blocked, cleared, re-blocked again later) after 7
    straight sessions of a hard block. Zoledronic acid/Reclast: the bare slug resolved to the
    CORRECT osteoporosis dose this time (5mg/100mL, not the 4mg oncology dose from 2026-08-02) —
    captured $81.49 and pinned it with explicit `dosage=5mg%2F100ml&form=solution&quantity=1`
    params so a future default drift can't silently ship the wrong number again. Abaloparatide/
    Tymlos: bare slug landed directly on the correct FDA-labeled 80mcg/dose pen, $3,030. Romosozumab/
    Evenity and pamidronate were also loaded live this session and turned out to be a genuine dead
    end, not a blocked one: both pages are tagged "Physician-administered" with **no pharmacy price
    panel at all** (no "Choose pharmacy," no "Standard GoodRx price") — confirming this backlog
    item's own 2026-08-02 hypothesis that a plain retail-cash price may not be the right thing to
    show for a fully buy-and-bill infusion/injection. Unlike Forteo's copay card (rejected
    2026-08-03), this isn't a misleading-number problem, it's simply no number exists — no rule
    added for either, and none should be added later unless GoodRx changes how it lists these drugs.
    Etidronate disodium (a 4th, less-common molecule surfaced by 2026-08-05's PA scale-up, not one
    of the original 3) was never reached before GoodRx re-blocked partway through the session — the
    one remaining "worth retrying" item. `KNOWN_UNPRICED_GAP` 33→21.
  - **2026-08-31 (scheduled run) — re-checked all 5 remaining unpriced stems (cash gap still 20)
    with a working browser; every one confirmed still a genuine dead end, no drift, no price
    added.** Rivaroxaban: Cost Plus still stocks only the 2.5mg antiplatelet-dose product (the
    dose-mismatch trap documented since 2026-08-18/08-21 persists unchanged). Romosozumab/Evenity
    and pamidronate: both GoodRx pages still explicitly tagged "Physician-administered" with no
    "Choose pharmacy"/retail-price panel — confirms the 2026-08-09 physician-administered verdict
    is stable, not a one-time snapshot. Etidronate: Cost Plus "No Medications Found" (unchanged
    from prior checks); GoodRx re-blocked ("Access to this page has been denied") right after the
    pamidronate lookup, consistent with the well-documented intermittent block, before etidronate
    or zoledronic-4mg/oncology-dose could be tried there. Net: this bucket is now confirmed stable
    across 2+ independent checks each, not just a single observation — worth a periodic recheck
    only if GoodRx ever adds a retail-pharmacy option for a physician-administered drug (unlikely)
    or Cost Plus's catalog changes again (the teriparatide precedent from 2026-08-04 is the only
    time that's happened). No `formulary.json`/`cash.ts` changes.
- **Candidate topics for a future expansion round, beyond SSRIs/osteoporosis (already scoped in
  `docs/RESUME-EXPANSION.md`) — surfaced by a 2026-07-19 scheduled-run web-search sweep (research
  only, no data gathered, no agents spawned).** Ranked by how much real-world PA friction they carry
  (source: web search, not gathered/cited formulary data — treat as a shortlist to scope, not a
  claim about any specific payer):
  - **Scorecard added 2026-08-14 (scheduled run) — 7 candidates have now accumulated across 6
    sessions (2026-07-19 through 2026-08-13) with no side-by-side comparison; consolidating so the
    next session that scopes one doesn't have to re-read the full history below.** Ranked by
    strength of PA-friction evidence + confirmed cash-price feasibility + incremental gather cost
    (reuse of an existing payer roster vs. fresh discovery):
    | Candidate | PA-friction evidence | Cash-price story | Gather cost |
    |---|---|---|---|
    | **Atypical antipsychotics** | Strong (>1/3 states restrict, 37% pharmacy abandonment; CO/FL/CA/IL/WI named worst) | **Strongest of any candidate** — all 7 oral generics confirmed Cost Plus-stocked $5-24 | Low — CA & IL rosters already built |
    | **Buprenorphine/MOUD** | Strong but narrowing (39/50 states now PA-free for the first-line combo, down from the original ~35-state gap) | None — confirmed zero Cost Plus coverage; GoodRx unconfirmed | Medium — needs fresh roster per state |
    | **CGRP migraine inhibitors** | Strong (96% of MCOs require trial-and-failure; this project's own NYRx fetch corroborates F/Q/D+ST flags) | Not checked | Medium |
    | **PrEP** | Strong but legally fraught — PA may be unlawful under ACA Grade-A coverage, a different framing than every other candidate; flagged for explicit user sign-off before scoping | Not checked | Low — only 3 products |
    | **GLP-1 weight-loss (vs. existing diabetes `glp1`)** | Real but volatile — coverage is actively being dropped (CA/PA/NH/SC since Oct 2025) and CMS's BALANCE model could reshape it again before a guide ships | Not checked | Low — CA/PA rosters already built |
    | **ADHD stimulants** | Moderate (every state covers ≥1, but PA/step rules vary; Schedule II adds friction) | **Weak** — Cost Plus carries zero Schedule II stimulants at all (confirmed 2026-08-18: direct search for methylphenidate returns no match; the ADHD category page lists only 2 non-stimulant products, atomoxetine/Strattera-generic and clonidine ER/Kapvay-generic). Not a catalog gap — mail-order pharmacies are DEA-restricted from shipping Schedule II controlled substances, a structural limit, not something a future catalog refresh fixes. A guide's actual preferred agent (almost certainly a stimulant) would have zero Cost Plus backstop; GoodRx-only, unconfirmed (blocked this session) | Low |
    | **DOAC anticoagulants** | Moderate (chronic, PDL-driven, but less friction-heavy than the others) | **Mixed, confirmed 2026-08-18** — warfarin (likely comparator/alternative) is a cheap generic ($6.62/30ct 10mg). Apixaban/Eliquis has NO generic yet; only the brand is stocked, at a manufacturer-subsidized cash price ($345/60ct 2.5mg — real but not "cheap"). Rivaroxaban DOES have a generic, but Cost Plus stocks it **only at 2.5mg** — the low-dose antiplatelet/vascular-protection strength, not the standard 15mg/20mg therapeutic anticoagulation dose a DOAC guide's preferred-agent cell would actually need. Same dose-mismatch trap class as the Reclast/Zometa and Respimat/HandiHaler cash-pricing bugs already documented in CLAUDE.md — if this guide ships, do NOT price a 15/20mg rivaroxaban cell off the 2.5mg product. | Low — reuses `ace-inhibitor` taxonomy shape |
    | **CGRP migraine inhibitors** | Strong (96% of MCOs require trial-and-failure; this project's own NYRx fetch corroborates F/Q/D+ST flags) | **Weak, confirmed 2026-08-18** — zero CGRP mAbs/gepants in Cost Plus's catalog (checked both pages of the full "Migraines" category — only triptans, topiramate, propranolol, divalproex, dihydroergotamine; a direct search for rimegepant/Nurtec returns no match). These are expensive, patent-protected specialty biologics/small molecules, same category as romosozumab and buprenorphine — no cheap-generic backstop. GoodRx-only, unconfirmed (blocked this session, as it has been most sessions since 2026-08-02). | Medium |
    | **PrEP** | Strong but legally fraught — PA may be unlawful under ACA Grade-A coverage, a different framing than every other candidate; flagged for explicit user sign-off before scoping | Not checked | Low — only 3 products |
    | **GLP-1 weight-loss (vs. existing diabetes `glp1`)** | Real but volatile — coverage is actively being dropped (CA/PA/NH/SC since Oct 2025) and CMS's BALANCE model could reshape it again before a guide ships | Not checked | Low — CA/PA rosters already built |
    | ~~EpiPen/epinephrine auto-injectors~~ | **Considered and set aside 2026-08-14** — the only quantified PA-restriction stat found is a 2017-era report ("at least 3-5 states"); modern coverage is described as "usually covered with little or no copay," a much weaker friction story than any candidate above. Cost-disparity story (brand $650-814 vs. generic $340-400) is real but doesn't fit this app's PA-barrier framing as well. Not added to the ranked list. |  |  |
    | ~~Hepatitis C direct-acting antivirals (sofosbuvir/velpatasvir, etc.)~~ | **Considered and set aside 2026-08-20** — the PA-friction story is real but actively *weakening*, same trajectory as buprenorphine: as of early 2026, 34 states have removed PA for most patients (HepVu/stateofhepc.org DAA-accessibility grading), and the trend is toward fewer restrictions, not more — the opposite direction from PCSK9/atypical-antipsychotics, whose friction is stable or unaddressed. | **Disqualifying — no realistic self-pay path.** Even the discounted generic (sofosbuvir/velpatasvir) cash-prices at **~$6,700–$7,800 for a 28-tablet course** (GoodRx/SingleCare/Rx.com all agree, within a few hundred dollars of each other) — three orders of magnitude above every other candidate/shipped topic in this dataset. An uninsured patient cannot cash-pay their way around a Hep C PA denial the way they can for an SSRI or a statin-adjacent PCSK9 inhibitor; showing a "cash price" here would be actively misleading for this app's core promise. | N/A — not worth scoping regardless of gather cost. |
    | **PCSK9 inhibitors (evolocumab/Repatha, alirocumab/Praluent) for high cholesterol** | **Added 2026-08-19 — strongest PA-friction stat of any candidate on this list.** Sourced research (AHA *Circulation: Cardio Quality & Outcomes*, Amgen/JMCP analyses): PA required for **82-97% of new prescriptions**; **30-79% initial rejection rate** depending on payer type/era (vs. 3.5-14.7% for other cardiometabolic drugs — a huge relative gap); **34.7% patient abandonment** overall, ranging 7.5% (no copay) to 75% (>$350 copay). A 2019 published outcomes study directly links delayed/denied access to worse cardiovascular events. | **Real, confirmed 2026-08-19 — a genuine self-pay GoodRx coupon, not a copay-card trap.** GoodRx: Repatha $239/mo (list $645.69), Praluent $225/carton (list $598.41) — both are standard "self-pay patients only" GoodRx coupons redeemable at ordinary retail chains (CVS, Walgreens, Costco, etc.), with no commercial-insurance eligibility gate excluding Medicaid/uninsured patients (unlike the rejected Forteo copay-card precedent from 2026-08-03). Cost Plus Drugs does **not** carry either molecule (confirmed via in-app search, both "No Results") — GoodRx-only, same caveat as ADHD/DOAC, but here the GoodRx price is already confirmed working, not "unconfirmed." | Low — reuses the `ace-inhibitor`/`ssri-oral` single-class taxonomy shape (one `pcsk9-inhibitor` class, likely with statins as the cheap first-line comparator in `alternatives[]`); no new states needed, any existing state's roster works. |

    **If/when the user approves scaling past the current gate, PCSK9 inhibitors and atypical
    antipsychotics are now co-favorites** — PCSK9 has the single strongest PA-friction citation of
    any of the 8 candidates (82-97% PA rate, up to 79% rejection) *and* a confirmed real cash price
    (not just "unconfirmed" like ADHD/DOAC/CGRP), while atypical antipsychotics still has the
    broadest cash-price coverage (7 distinct generics, not just 2 drugs) and zero new payer-discovery
    cost in CA/IL. Either is ready to scope with no further research needed. **2026-08-18 update: the
    3 previously-unconfirmed candidates (ADHD, DOAC, CGRP) are now all checked against Cost Plus** —
    ADHD and CGRP are structurally weak (DEA-restricted / patent-protected, respectively) and DOAC is
    real but carries a real dose-mismatch trap to design around if ever scoped. Every one of the now
    8 candidates has a cash-price verdict; no further Cost Plus/GoodRx research needed on this list
    until the user picks one to scope.
  - **Autoimmune biologics (adalimumab/Humira + biosimilars) for RA/psoriasis/IBD — researched
    2026-08-30 (scheduled run), closing the open question left at the top of this file since
    2026-07-07 ("decide whether the disabled `biologics` tab extends to autoimmune conditions or
    stays respiratory-only").** PA-friction evidence is real but generic and unquantified — every
    source found describes biologics as near-universally PA-gated (virtually all Medicaid/
    commercial payers require it, most now layer a "biosimilar-first" step before the reference
    product) but no source produced a hard rejection-rate stat comparable to PCSK9's 82-97%/
    30-79% or CGRP's 96%; one state-level study found only a 24% *relative increase* in denied
    claims after a new PA policy, a much weaker number. **Cash-price story is real but the
    weakest-dollar-amount "yes" on this list**: Boehringer's adalimumab-adbm (unbranded Cyltezo
    biosimilar) sells through a GoodRx partnership at **$550 per two-pack/month** — a genuine
    self-pay-only coupon (confirmed: "you are not using commercial or government insurance" is a
    condition of the price, same self-pay-only shape as the PCSK9 coupons, not a commercially-
    insured-only copay-card trap like the rejected Forteo precedent) — vs. Humira's ~$6,922/month
    list price, a 92% discount. But $550/month is far above every other shipped or favored
    candidate (SSRI/PCSK9/antipsychotic generics all run $5-240/month) — a real but much less
    compelling "cash workaround" for an uninsured patient than this app's existing value prop.
    **Verdict: weaker than PCSK9/atypical antipsychotics, not disqualified like Hep C DAAs or
    ortho.** Worth scoping only after both current co-favorites are exhausted, and only with a
    payer-level PA-criteria check (not this search-level pass) to find a real friction stat before
    committing. Not started — no taxonomy decided, no payer roster built, no data gathered.
  - **GLP-1s for weight-loss/obesity indication (Wegovy/Zepbound/Saxenda) — distinct from the
    existing `glp1` diabetes class.** Same molecules, different indication and a much harsher PA
    gate (BMI threshold + documented prior weight-loss attempts almost everywhere it's covered at
    all). Coverage is unusually state-variable and currently in flux — KFF reports only 13 state
    Medicaid FFS programs cover it for obesity as of Jan 2026, and CA/NH/PA/SC *dropped* coverage
    since Oct 2025 (notable: PA and CA are both already on this project's new-state list for other
    topics, so this could piggyback on their existing payer-roster discovery). CMS's new BALANCE
    model (opt-in for states, May 2026–Jan 2027) may reshape this fast — check the coverage
    landscape again before scoping, not just the search snapshot above, given how fast it's moving.
  - **ADHD stimulants (methylphenidate/amphetamine salts + non-stimulant guanfacine/atomoxetine).**
    Every state Medicaid program covers at least one stimulant, but PA-for-brand/ER and step-therapy
    rules vary widely, and Schedule II status adds its own friction (e.g. Florida requires PA on all
    Schedule II ADHD drugs). Likely a clean single-class or two-class taxonomy (stimulant + non-
    stimulant) similar in shape to `ssri-oral`.
  - **DOAC anticoagulants (apixaban/Eliquis, rivaroxaban/Xarelto, + warfarin as the old-line
    comparator).** High-volume, chronic, PDL-driven — same shape as ACE inhibitors, likely a quick
    single-class guide reusing the `ny-ace`/`va-ace` taxonomy pattern. **Update 2026-08-21: user
    picked this one — `al-doac` shipped as the proof guide (see `docs/RESUME-EXPANSION.md`), gated
    pending review before scaling to the remaining 7 states. OB/GYN and ortho below remain
    unscoped, not rejected.**
  - **OB/GYN hormonal contraceptives — investigated 2026-08-23 (scheduled run), PA-friction story
    is weak; flag before anyone scopes this.** One of the 3 candidates offered to the user on
    2026-08-21 alongside DOAC (which they picked instead). A targeted web search this session
    found the opposite of what every other candidate on this list has: KFF's state Medicaid survey
    reports **no states requiring prior authorization on long-acting reversible contraceptives**,
    and the 2026 policy trend is toward *reducing* friction (OTC pill access expanding, states
    mandating extended 12-month supply dispensing) rather than adding it. This app's whole framing
    is "PA blocked you, here's the cash workaround" — a drug class with essentially no PA barrier
    to document doesn't fit that shape, the same reason EpiPen and Hepatitis C DAAs were set aside
    above. Not fully disqualified (short-acting oral pills specifically weren't broken out from
    LARCs in this search, and a payer-by-payer PDL check could still surface real step-therapy
    rules this survey-level search missed) but the ceiling looks low. If ever scoped, verify
    against actual PDLs rather than the survey-level framing above before investing gather time.
  - **Ortho muscle relaxants (cyclobenzaprine, methocarbamol, tizanidine, baclofen, carisoprodol)
    — investigated 2026-08-23 (PA-friction), cash-price nuance CONFIRMED 2026-08-24 (scheduled
    run) and it disqualifies the class.** The other of the 3 candidates offered 2026-08-21.
    2026-08-23 confirmed real PA/step-therapy gates exist (Iowa Medicaid/Amerigroup PA form,
    Michigan Medicaid's 2026 PDL — both require documented trial-and-failure of ≥3 preferred
    agents) but flagged the cash-price question as unconfirmed. 2026-08-24 checked Cost Plus Drugs
    live for all 4 non-controlled agents: **cyclobenzaprine $5.55, methocarbamol $5.97, tizanidine
    $5.38, baclofen $5.52 — all home-delivery, all under $6/month.** Carisoprodol isn't carried at
    all (Schedule IV, same DEA mail-order restriction pattern already confirmed for ADHD
    stimulants). This is cheaper than most insurance copays, let alone cash pay for a
    PCSK9/CGRP/antipsychotic — a patient blocked by step therapy on a non-preferred muscle relaxant
    can trivially self-pay ~$5-6 for whichever agent the plan actually prefers, so there's no real
    "PA denial forces an expensive choice" story here despite the genuine step-therapy gate.
    **Set aside, same bucket as EpiPen/Hepatitis-C-DAA** — not a good fit for this app's core
    cash-workaround value prop. Do not re-investigate without a new angle (e.g. carisoprodol's
    controlled-substance status specifically, if that's ever a story worth telling).
  - **Neither OB/GYN nor ortho is a strong candidate as of 2026-08-24 — both effectively
    set aside.** OB/GYN's PA-friction story was weak from the start (2026-08-23); ortho's cash-price
    nuance (2026-08-24) now disqualifies it too. If the user wants a 2nd topic from the original
    3-candidate set offered 2026-08-21, neither OB/GYN nor ortho holds up — PCSK9 inhibitors and
    atypical antipsychotics (from the separate 9-candidate scorecard below) remain the two
    genuinely strong ready-to-scope topics.
  - **CGRP inhibitors for chronic migraine (Aimovig/Ajovy/Emgality/Nurtec/Qulipta/Ubrelvy) —
    added 2026-07-20, unusually high, well-documented PA friction.** An AJMC-published MCO survey
    found 96% of surveyed Medicaid MCOs require a documented trial-and-failure of ≥1 non-CGRP
    prophylactic before approving a CGRP antagonist, and most require 2+ prior agents; 69% also
    layer step therapy through a cheaper nonspecialty drug first. This project's own primary source
    corroborates it directly — NYRx's July 16 2026 Preferred Drug Quick List (fetched this session,
    see issues.md) flags Aimovig/Ajovy/Emgality/Qulipta/Ubrelvy with F/Q/D (frequency/quantity/
    duration) limits and Qulipta/Ubrelvy additionally with ST (step therapy), while ordinary
    oral migraine triptans carry no such flags — a clean, sourced contrast for a guide's PA-barrier
    story. Likely taxonomy: one `cgrp-inhibitor` class (the 4-5 injectable/oral CGRP mAbs/gepants)
    reusing the `ssri-oral` single-class shape; consider a second `triptan` class as the cheap
    first-line comparator if a payer's own PDL treats them as a step.
  - **Buprenorphine / medication for opioid use disorder (MOUD) — added 2026-08-06, unusually
    strong PA-friction story, distinct from every candidate above (life-safety urgency, not
    convenience/cost).** Published research (Penn LDI, U. South Carolina Arnold School, JAMA
    Network Open) documents that 32 of 50 states' Medicaid programs require PA for at least one
    buprenorphine formulation, and 15 states require it even for buprenorphine-naloxone
    (Suboxone) — the standard first-line MOUD product; FFS programs require PA more often
    (64.1%) than MCOs (42.3%). Medicare has already eliminated PA for buprenorphine while many
    state Medicaid plans still require it, a clean, citable contrast this app's PA-appeal-letter
    feature is well-suited to address (delaying MOUD access has documented overdose-risk
    consequences, unlike a delayed SSRI refill). Likely taxonomy: one `buprenorphine` class
    (buprenorphine-naloxone film/tablet as the preferred first-line agent, buprenorphine
    mono-product and extended-release injectable Sublocade as alternatives), single-class shape
    like `ssri-oral`/`ace-inhibitor`. Research only this session — no data gathered, no agents
    spawned; needs the same per-payer PA-criteria verification as every other topic before
    scoping into a guide.
  - **Cash-price feasibility check, 2026-08-07: Cost Plus Drugs does NOT carry buprenorphine or
    buprenorphine-naloxone (Suboxone) at all** — confirmed via both its "Opioid Dependence"
    category (2 products: naloxone/Narcan generic $61.36, naltrexone/ReVia generic $22.94 — the
    overdose-reversal and non-opioid-antagonist drugs, not MOUD itself) and a direct site search
    for "buprenorphine" ("No Medications Found"). If this topic is ever scoped, its cash-price
    fallback would rely entirely on GoodRx (unconfirmed this session — GoodRx was bot-blocked at
    the time of this check); worth confirming GoodRx carries it before promising a cash-price
    story alongside the PA-barrier one.
  - **PA-friction story refined 2026-08-08 (scheduled run) — more recent data than the 2026-08-06
    note's, worth using instead if this topic is scoped.** A follow-up WebSearch (Penn LDI) surfaces
    a materially better 2024 figure than the Nov 2020–Mar 2021 snapshot originally cited: **39 of 50
    states have since removed PA for the transmucosal buprenorphine-naloxone combination product**
    specifically (up from the ~35 states implied by the original "15 states still require it for
    the first-line combo" stat) — real, documented progress, not a stale number. The PA-barrier
    story is still real and citable (the remaining ~11 states, plus PA on non-combo formulations
    like buprenorphine mono-product and the Sublocade injectable, which this search didn't
    specifically re-confirm) but is narrower than the 2026-08-06 note implies; a future scoping pass
    should re-verify the current state list before citing "32 of 50" as if unchanged since 2020-21 —
    it likely overstates the gap now. GoodRx cash-price feasibility still unconfirmed (blocked again
    this session too, 7th consecutive scheduled run).
  - Not pursued further this run per the standing gate: the SSRI proof guide (`ny-ssris`) is still
    awaiting the user's review before *any* further scaling, per `docs/RESUME-EXPANSION.md`'s
    explicit stop-and-report instruction — these are ideas to scope next, not started.
  - **Atypical antipsychotics — added 2026-08-12 (scheduled run), strong well-documented PA-friction
    story, real piggyback angle onto states already in this dataset.** AJMC-published research: more
    than one-third of state Medicaid programs (and Medicare Part D plans) require PA or another
    restriction for at least one atypical antipsychotic; 37% of prescriptions rejected at the pharmacy
    for a formulary/PA reason are abandoned and never picked up. **Colorado, Florida, California,
    Illinois, and Wisconsin are named as the most-restrictive states** — CA and IL are already fully
    built out in this dataset (7 topics each), so a future `ca-antipsychotics`/`il-antipsychotics`
    guide could cite payer rosters already gathered and verified, no new payer-discovery cost. Since
    2015, 31 state Medicaid programs added PA specifically for antipsychotics prescribed to
    Medicaid-enrolled youth — a second, narrower angle (pediatric PA) worth noting if the guide scopes
    that population separately. Likely taxonomy: one `atypical-antipsychotic` class (risperidone,
    olanzapine, quetiapine, aripiprazole, ziprasidone as the generic-available first-line agents;
    newer brands like Vraylar/Rexulti/Caplyta as PA-heavy alternatives), single-class shape like
    `ssri-oral`. Cash-price feasibility not checked this session. Research only — no data gathered,
    no agents spawned.
    - **Cash-price feasibility confirmed 2026-08-13 (scheduled run) — unusually strong, better than
      any other candidate topic checked so far.** Paged through Cost Plus Drugs' full "Mental Health"
      category (10 pages, ~95 products) via the live browser. All 7 major oral atypical antipsychotics
      are stocked as cheap generics: aripiprazole/Abilify $7.76, olanzapine/Zyprexa $6.72,
      quetiapine/Seroquel $5.97, risperidone/Risperdal $5.34, ziprasidone/Geodon $8.52,
      lurasidone/Latuda $11.37, paliperidone ER/Invega $23.77 (all "Home Delivery" tier prices).
      Several first-generation/typical antipsychotics also present (haloperidol $5.78, chlorpromazine
      $9.42, fluphenazine $6.76-9.55, perphenazine $6.86) — useful if the guide's `alternatives[]`
      needs older agents too. Only real gap: **clozapine is absent from the catalog** (confirmed by
      its alphabetical absence between Clonidine and Doxepin) — clinically expected, since clozapine
      requires REMS-mandated absolute-neutrophil-count monitoring most cash pharmacies can't support,
      not a Cost Plus omission to chase. Net: unlike buprenorphine/MOUD (zero Cost Plus coverage,
      confirmed 2026-08-07) or the osteoporosis specialty injectables (all absent), this candidate
      would ship with real, cheap cash prices for every first-line agent on day one — the strongest
      cash-price story of any candidate topic logged in this backlog. GoodRx not checked this pass
      (Cost Plus alone was decisive); would still be worth checking for brand-name PA alternatives
      (Vraylar/Rexulti/Caplyta) if the guide is ever scoped, since those are unlikely to be
      Cost-Plus-carried at a meaningful discount.
  - **PrEP (HIV pre-exposure prophylaxis) — added 2026-08-12 (scheduled run), a different kind of
    story than every other candidate: PA is arguably *illegal* here but still happens.** The ACA
    requires ACA-marketplace and Medicaid-expansion plans to cover any USPSTF Grade-A preventive
    service — which includes PrEP — with zero cost-sharing and (per patient-advocacy commentary to
    CMS on its 2026 National Coverage Determination) no PA/step-therapy barrier at all. Yet provider
    surveys still find PA cited as a major (38%) or moderate (37%) barrier to prescribing it in
    practice — a "should be free and frictionless, but isn't" narrative distinct from every other
    candidate topic logged so far (which are all "genuinely allowed to have PA"). Complicating factor
    for this app's model: PrEP is arguably being denied PA *illegally* in some of these cases, which
    is a different, more legally-loaded story than "plan X requires step therapy on drug Y" — worth
    flagging to the user explicitly before scoping, not a purely mechanical taxonomy decision like the
    other candidates. Only 3 real products exist (Truvada/emtricitabine-tenofovir DF generic,
    Descovy/emtricitabine-tenofovir AF, Apretude injectable) — a very small, cheap-to-gather class if
    pursued. Not added to the main candidate list above pending that explicit flag. Research only —
    no data gathered, no agents spawned.
  - **Re-verified 2026-07-24 (scheduled run):** the CA/PA GLP-1-weight-loss coverage drop above is
    still current — a Stateline piece from 2026-04-30 confirms both states (plus NH and SC)
    eliminated Medicaid FFS coverage for the obesity indication over budget strain, with MA and RI
    now "considering" the same cut. No change to the scoping note above; still worth flagging in a
    future `pa`/`ca` guide's PA-barrier narrative if that class ever gets built (state dropped
    coverage entirely ≠ ordinary PA friction, a stronger and more citable story).
- **Candidate 4th new state (after PA/AL/CA finish): Texas — surfaced 2026-07-24 (scheduled-run
  web-search, research only, no data gathered).** Texas Medicaid runs one **single statewide PDL**
  (Vendor Drug Program, `txvendordrug.com`, published every Jan/Jul — current edition effective
  2026-01-30) that every Medicaid/CHIP MCO must follow, same "one shared PDL, not per-MCO
  formularies" shape as NY/PA/AL/CA already in this project — meaning payer-roster discovery would
  be unusually cheap (one PDL + a couple commercial/Medicare Part D payers, not 8 independent MCO
  formularies). Texas also has the 2nd-largest Medicaid population in the country after CA, so it's
  a high-value target once the current PA/AL/CA new-state gate clears. Not started — no
  `state-index.json` entry, no payer verification, no guide data.
  - **Re-checked 2026-07-25 (scheduled run): the semi-annual PDL refresh landed right on schedule.**
    `txvendordrug.com`'s own news feed confirms the July 2026 semi-annual Medicaid PDL update was
    published 2026-07-24 (one day before this check), incorporating the January and April 2026 DUR
    Board recommendations — so a future TX gather should cite this fresh July edition, not the
    January one referenced in the initial 2026-07-24 note. The specific news-page URL 403'd
    `WebFetch` (server-side block, not the usual PDF-dump issue); the PDL identity/cadence itself is
    already well-confirmed via the site's own formulary/PDL pages, so this wasn't chased further —
    still research-only, no `state-index.json` entry, no payer verification, no guide data.
  - **2026-08-21 (scheduled run): broadened the "cheap single-statewide-PDL state" search beyond
    Texas alone — surfaced 2 more real candidates plus one correction, research only, no data
    gathered.** Prior sessions only ever named Texas as the standing 4th-new-state pick; this pass
    asked which *other* of the 43 zero-guide states share the same "one PDL, MCOs ride it" shape
    that made NY/PA/AL/CA cheap to gather, so the user has a menu when they answer the
    prioritization question, not a single option.
    - **Washington** now runs a genuinely uniform Apple Health PDL across every Medicaid MCO + FFS
      (`fm.formularynavigator.com/FBO/4/Washington_PDL_English.pdf`, plan effective dates rolling
      through 2026 — April/May/July editions found across different MCO-hosted copies of the same
      PDL) — same "one canonical PDL document, MCOs cite it" shape as PA's Statewide PDL. Payer
      roster would still need each MCO's own name/contact (Molina, CHPW, UnitedHealthcare Community
      Plan, etc. all confirmed hosting the identical PDL) but the *drug policy* research is a single
      source, not per-MCO. Newly-implemented-in-2026 makes it topical.
    - **South Carolina** adopted a single state-directed PDL binding all MCOs + FFS effective
      2026-07-01, per `scdhhs.sc.gov` — same shape again. Not yet cross-checked against a live
      MCO roster the way WA/TX have been; would need that pass before scoping.
      - **Cross-checked 2026-09-01 (scheduled run): SC is now fully confirmed and ready to scope,
        same readiness level as WA/TX — research only, no `state-index.json` entry, no data
        gathered.** Live-verified via `scdhhs.gov`: the single PDL actually took effect **2024-07-01**
        (not 2026-07-01 as the note above stated — a live SCDHHS communications page,
        "Implementation of a Single Preferred Drug List," gives the real date; correcting the record
        here rather than propagating the wrong year). SCDHHS's own pharmacy portal
        (`southcarolina.fhsc.com/providers/pdl.asp`) hosts the live PDL, currently on its
        "Effective August 1, 2026" edition — confirms the document is actively maintained, not
        stale. Confirmed the 5-MCO roster by name (SCDHHS partners with exactly 5, statewide, no
        new plans being enrolled per a 2024-11-02 freeze): **Absolute Total Care** (Centene),
        **Healthy Blue of SC** (BlueChoice/Elevance), **First Choice by Select Health**
        (AmeriHealth Caritas), **Humana Healthy Horizons in SC**, **Molina Healthcare of SC** — same
        "one PDL, MCOs ride it, roster is name/contact only" shape already exploited for NY/PA's
        Medicaid MCOs (validate-coverage's own precedent for not re-fetching identical per-MCO PDL
        content). SC is now interchangeable with WA/TX in cost/readiness — the only remaining
        candidate-state research task before any of the three could be scoped is picking a
        commercial/Medicare Part D payer or two to round out the roster (same step PA/AL/CA/TX all
        needed), not a Medicaid-side unknown anymore.
    - **Correction, not an addition: Louisiana is DOWNGRADED, not a candidate.** Louisiana ran a
      single statewide PBM (cheap to gather) 2019–2025, but **`ldh.la.gov`'s own PBM-transition
      page confirms the state phased it out effective 2025-10-01** — each Healthy Louisiana MCO now
      manages its own pharmacy benefit/PBM independently again, the same fragmented-per-MCO shape as
      NY/VA/MD/MA/IL (8-payer gathers), not the cheap single-PDL shape. Never previously logged in
      this project as a candidate, so no prior note to retract, but worth recording so a future
      session doesn't assume "Louisiana" from a stale general-knowledge impression of single-PBM
      Medicaid states.
    - **Ruled out: North Dakota is NOT FFS-only** (a hypothesis worth checking, since ND is
      sometimes cited nationally for carving pharmacy fully into FFS) — ND's Medicaid expansion
      population is managed by a BCBS-ND MCO; only traditional (non-expansion) Medicaid is FFS/PCCM.
      Not simpler than the states already in this dataset; not added as a candidate.
    - **Updated candidate-state ranking for the next time the user answers the prioritization
      question**: Texas (2nd-largest Medicaid population, single PDL, already well-scoped, and
      already shipped a proof guide — `tx-ssris`) remains the top pick since it's furthest along;
      Washington and South Carolina are now both fully-confirmed backup options with the identical
      cheap-gather shape (as of 2026-09-01, SC's 5-MCO roster and single-PDL identity are both
      live-verified, matching WA's prior confirmation) if the user wants either instead. Still
      entirely research for WA/SC — no `state-index.json` entries, no payer verification beyond
      MCO names, no guide data for either.
    - **5th candidate found 2026-09-03 (scheduled run): Ohio — a genuinely clean single-PDL state,
      research only, no data gathered.** Ohio has run a **Single Pharmacy Benefit Manager (SPBM)**
      model since 2022: Gainwell Technologies administers pharmacy for every Medicaid managed-care
      plan (CareSource, Buckeye/Centene, Molina, UnitedHealthcare Community Plan, Humana Healthy
      Horizons, AmeriHealth Caritas) off one **Unified Preferred Drug List (UPDL)** — same "one
      canonical PDL document, MCOs ride it" shape as PA/WA/SC, and Ohio Medicaid's enrollment
      (~3M+) makes it a higher-value target than AL, comparable to PA. The current UPDL PDF
      (`dam.assets.ohio.gov/.../20260401_UPDL_FINAL.pdf`, dated 2026-04-01) is actively maintained —
      a same-search hit named a scheduled 2026-09-15 PDL change (non-preferred infliximab biosimilars
      being dropped), confirming the document is a live, currently-revised source, not stale.
      Payer roster would need each MCO's name/contact (6 confirmed above) plus a commercial/Part D
      payer or two, same next-step shape PA/AL/CA/TX/WA/SC all needed. Not yet cross-checked against
      a live MCO roster the way WA/SC have been (no confirmation of exactly how many MCOs Ohio
      currently contracts, beyond the 6 named above) — that pass, plus building the
      `state-index.json` entry, is the next research step if this candidate is picked. Ranking:
      slots in behind WA/SC (which are fully roster-confirmed) but ahead of an entirely fresh,
      unresearched state — Ohio's Medicaid-side identity is confirmed, only the exact roster count
      and a commercial payer are outstanding.
- **Existing-guide depth gaps (`partial`/`example` cells), from the 2026-07-19 `validate-coverage`
  run — worth a verification pass before/alongside adding new topics/states:** `ny-menopause` (5
  `example` cells — the only guide with any `example`-quality data left), `md-menopause` (5
  `partial`), `md-inhalers` (3 `partial`), `md-diabetes` (3 `partial`), `va-menopause` (2 `partial`),
  `md-ace` (1 `partial`), `il-nsaids` (1 `partial`), `il-inhalers` (1 `partial`), `il-diabetes` (1
  `partial`), `ma-menopause` (1 `partial`), `ny-ssris` (1 `partial` — the proof guide itself). None
  of these fail `validate()` (partial/example are valid states), but they're the cells a future
  "verify the soft spots" pass (same shape as PR #13's MA/VA/IL/NY soft-cell sweep) should target
  first, cheaper than gathering a brand-new topic.
  - **Updated 2026-07-25 (scheduled run) — this list predates the osteoporosis expansion (shipped
    2026-07-21/22) and is now missing its largest chunk of `partial` cells.** Current
    `npm run validate-coverage` + a direct read of `formulary.json` shows **48 `partial` cells
    across the 5 osteoporosis guides**, none previously logged here: `il-osteoporosis` (13:
    iv-bisphosphonate 5, rankl-inhibitor 4, anabolic 3, serm 1), `md-osteoporosis` (12:
    iv-bisphosphonate 6, rankl-inhibitor 4, anabolic 2), `va-osteoporosis` (12: iv-bisphosphonate 5,
    anabolic 4, rankl-inhibitor 2, oral-bisphosphonate 1), `ny-osteoporosis` (6: iv-bisphosphonate 4,
    rankl-inhibitor 1, serm 1), `ma-osteoporosis` (5: rankl-inhibitor 3, iv-bisphosphonate 2). The
    per-guide ledger entries in `docs/RESUME-EXPANSION.md` already named the root cause in passing
    ("IV-bisphosphonate medical-benefit absence again the majority partial cause") but never rolled
    it up here — **iv-bisphosphonate (zoledronic acid) alone accounts for 22/48**, consistent with
    every state's IV/injectable classes structurally sitting outside a retail-pharmacy PDL (same
    carve-out pattern as the pre-existing menopause `example`/`partial` cells above), followed by
    rankl-inhibitor (14/48) and anabolic (9/48) — both plausibly the same medical-benefit carve-out
    for denosumab/teriparatide/romosozumab injectables. `serm`/`oral-bisphosphonate` are nearly
    clean (2/48, 1/48) since those are ordinary oral retail drugs. Worth confirming whether these are
    genuine structural carve-outs (like MD/VA/NY's menopause gaps, already correctly labeled
    `partial` and not closeable) before spending a verification pass on them — if so, this may be a
    labeling/documentation task (note the carve-out explicitly per-cell) rather than a re-gather.
  - **Audited 2026-07-28 (scheduled run) — confirmed genuine, one cell fixed.** Read every
    osteoporosis `partial` cell's `verificationNote` directly (no agents, no new gathers): the
    overwhelming majority are already-exhaustive, well-cited medical-benefit/Part-B carve-out
    confirmations (cross-checked against payer PA-criteria docs, NYS DOH's practitioner-
    administered-drug list, Part D "B/D" coding conventions) — genuinely not closeable via a
    retail-pharmacy PDL re-read, matching the menopause-HT precedent exactly. One cell WAS
    fixable: `md-osteoporosis` mdmedicaid/rankl-inhibitor was held `partial` only pending
    denosumab-biosimilar strength disambiguation (60mg Prolia vs. 120mg Xgeva) — one `WebSearch`
    resolved it, cell upgraded to `verified` (commit `15cd119`). New, previously-unlogged finding:
    **`al-osteoporosis`'s `al-medicaid` payer has zero osteoporosis-agent mentions in either
    published AL Medicaid PDL document, across every class** (oral-bisphosphonate/anabolic/serm) —
    a distinct "whole therapeutic area absent from the PDL" gap type, not the injectable-carve-out
    pattern seen elsewhere; already correctly documented, not a research failure.
- **Cash-link rules for the VA diabetes drugs.** The `va-diabetes` guide shipped with no explicit
  GoodRx/Cost Plus rules, raising `KNOWN_UNPRICED_GAP` from 72 to 148 (`src/lib/cash.ts`).
  Metformin, generic dapagliflozin, insulin glargine biosimilars, and generic lispro/aspart are
  exactly the drugs where a cash price beats insurance often enough to matter. Use the browser
  session (GoodRx 403s plain fetch) + `costplusdrugs.com/medications/?query=` slug search;
  guess GoodRx exact-dosage params directly per the CLAUDE.md pattern. **Status 2026-07-06: still
  0/76 priced** — the single biggest remaining chunk of the cash-price gap below.
- **Separate the state and prescription-type selectors — Phase 1 SHIPPED 2026-07-05.** `Guide`
  gained explicit `stateCode`/`topicId` keys (plus a short `topic` display label); `App.tsx`/
  `Controls.tsx` now expose two independent segmented-button controls (both state and
  therapeutic-area render as `.seg` tab groups — `src/lib/formulary.ts`'s
  `stateOptions`/`topicOptions`/`findGuideId`) instead of one flat guide-switch button row. Picking
  a (state, topic) pair with no guide shows an explicit "Not covered yet" panel instead of hiding
  the combination.
  - **NSAIDs topic added 2026-07-05:** `ny-nsaids` (NY Medicaid/NYRx) and `il-nsaids` (Illinois
    Medicaid/HFS, a brand-new state for this app) shipped, each 1 payer × 1 class (`nsaid-oral`),
    both cells `verified`. See `data-sources.md`. This makes **NY the first state with 2 topics**
    (ace-inhibitors + nsaids) — the Phase 2 trigger condition below has now actually occurred.
  - **Next: fill remaining (state, topic) gaps.** MA/MD/NY/VA/IL × {inhalers, menopause-ht,
    ace-inhibitors, diabetes, nsaids} is a big grid; most cells are still empty. Each missing cell
    needs a full `formulary-data` skill run (every payer × active class in the guide sourced and
    cited) before it can ship — do these one (state, topic) combo at a time, confirming scope
    before any Workflow fan-out (hard ≤2-concurrent-agent cap). Also still open: `ny-ace`'s
    remaining 5 NY commercial payers, NY/IL NSAIDs' remaining commercial payers (tracked in
    `data-sources.md`), and cash-link rules for the 5 NSAID drug names (`KNOWN_UNPRICED_GAP` raised
    148 → 161, see `src/lib/cash.ts`).
  - **Phase 2 (schema change) — trigger condition now met, still not urgent.** Factor `payers[]`
    out of `Guide` into a per-state pool shared across that state's topics, so adding a payer to
    NY's next topic doesn't mean re-entering NYRx's identity a 3rd time. NY now has 2 topics
    (`ny-ace`, `ny-nsaids`) with the exact same single payer object duplicated verbatim between
    them — real but small duplication cost today (1 payer object, not 8). Worth doing next time NY
    gets a 3rd topic or gains more payers, rather than before then.
- **Drug-level data for NY, VA, DC.** The state map indexes their plans/PBMs/formulary URLs
  (`src/data/state-index.json`); turn those into in-app guides with drug-level cells. DC not started.
  **NY ACE inhibitors: 1/6 intended payers shipped** (`ny-ace` guide, NY Medicaid/NYRx only —
  verified, dual-sourced). The other 5 NY payers (Empire BCBS, Excellus BCBS, Cigna, Aetna, UHC
  commercial) need a fresh gather — the `data-gathering/ny-ace-2026-07-01/payer-*.json` checkpoints
  a prior backlog note pointed at no longer exist on disk (see issues.md); there is no shortcut,
  they need re-gathering from scratch.
  **VA diabetes: SHIPPED 2026-07-02** — `va-diabetes` guide, all 8 payers × 4 classes
  (metformin-oral/glp1/sglt2/insulin), every cell `verified` off the payer's own formulary
  document. 6 payers gathered by a fresh chunked (≤2-concurrent) Workflow run; the last 2
  (Sentara Commercial, Wellcare Value Script) hit the session usage limit as agents and were
  finished inline off the same PDFs. Remaining VA follow-up: cash-link rules for the diabetes
  drugs (see below) and a quarterly re-verify.
- **MD menopause: ship the `combo` class + more payers.** Estrogen–progestogen combination products
  (Combipatch, Bijuva, Climara Pro, generic estradiol/norethindrone) are scaffolded as a disabled
  `combo` tab — source and enable them. Add UnitedHealthcare and Aetna of Maryland as payers.
- **build-seo calendar-day drift — verified resolved 2026-12-01.** `scripts/build-seo.mjs` already derives dates from guide capture/update and record review dates; no current-day timestamp remains. Two production builds produce identical bytes.
- **PA checklists: renewal clauses inside initial ALL sets — DONE 2026-11-30.** All 21
  affected `paRequired` items now keep explicitly labeled Renewal / Reauthorization clauses
  outside initial ALL/ANY scoring. Verbatim notes and source links stay visible and in
  copy/PDF. The worksheet and letter explicitly identify an initial request. A renewal-only
  excerpt cannot satisfy initial-policy readiness. Dataset guard covers every labeled clause;
  Illinois LAI checked live at mobile/desktop and its two-page PDF independently read. A full
  renewal workflow and unlabeled conditional policy branches still need separate curation.
