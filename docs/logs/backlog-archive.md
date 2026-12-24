# Backlog archive

Entries moved out of backlog.md, unchanged apart from a closing note. Newest batch first.
Relative links are written from the repository root.

## Moved 2026-12-24 after the three record items

- **Kaiser Mid-Atlantic furosemide reads as covered on an MB row.** (2026-12-24, medium) The DC
  and Maryland loop-diuretic records pick the tablet, and the list's only furosemide row is "1, 3"
  marked MB (medical benefit) with no dosage form (PDF p.25), as hydralazine's is. The plan's
  pharmacy benefit or a call settles both.
  *Done, checked 2026-12-24:* the DC and Maryland records read "coverage not confirmed", as hydralazine's
  does; the bumetanide listing, marked MB the same way (p.25), does too.
- **Texas Duplicate Therapy criteria not read** (2026-12-24, medium). Eight Texas Medicaid records now
  read "PA for some" from the PDL's "Duplicate Therapy" edit name (pp.15, 19, 36, 38, 42, 58, 61). The
  linked criteria PDF (`duptherapy_pnd.pdf`) is not archived. Settles: archive it and confirm the edit
  fires only on overlapping therapy.
  *Done, checked 2026-12-24:* the criteria (9/30/2026) are archived and deny on 2 or more drugs
  overlapping more than 35 days in 60. Albuterol, fluticasone, budesonide-formoterol, ibuprofen,
  dabigatran and atorvastatin stay "PA for some"; losartan moved from PA to "PA for some". The edit has
  no tiotropium and no lisinopril without HCTZ, so those two cards read no PA.
- **QHP report: 10 BCBS Tennessee quantity limits.** (2026-12-24, medium) The Tennessee report found
  limits the `bcbst` records did not state.
  *Done, checked 2026-12-24:* all 10 were found in the November 2026 guide and written with their pages.

## Moved 2026-12-24 after the worksheet source list

- **PA worksheet guidance panel showed two sources as bare hostnames.** (2026-12-24) "What reviewers
  usually look for" linked the first two URLs of an entry that can cite ten. **Impact: medium. Effort: low.**
  *Done, checked 2026-12-24:* `src/data/pa-guidance.json` stores `{url, label}` per source, the panel
  lists every one in a collapsed "Sources" list, and `PaGuideSources.test.tsx` checks each class. 31 of
  the 86 documents have no copy under `sources/`; their labels were read from the live page or a search result.

## Moved 2026-12-24 after the audit pass

- **UnitedHealthcare reviewer notes still call E a PA flag.** (2026-12-24) Outside CT, NJ and NY
  the verification notes under many cards quote E rows as "PA-flagged" or "PA-eligible", while the
  card says the drug may be excluded. Reword the notes to match. **Impact: low to medium. Effort: low.**
  *Done, checked 2026-12-24:* commit 910761ed reworded the notes on 1,176 records.
- **UnitedHealthcare inhaler cards that block a listed drug.** (2026-12-24) Anoro Ellipta and Atrovent HFA are Tier 3 with
  a quantity limit and no PA (PDL p.48), yet the UnitedHealthcare commercial LAMA records file both as
  `nonformulary`. **Impact: medium. Effort: low.**
  *Done, checked 2026-12-24:* commit 1a9dd42e lists Anoro Ellipta, Atrovent HFA and six more drugs filed as blocked.
- **Audit matcher on New Mexico authorized-generic names.** (2026-12-23) 11 Medicaid flags are false:
  an "(AG)" or "ODT" record matches the preferred brand row, and "needs PA until 12/31/2026" notes read
  as a current PA claim. **Impact: low. Effort: low.**
  *Done, checked 2026-12-24:* the row audit reports no New Mexico Medicaid flag mismatch.

## Moved 2026-12-23 to trim backlog.md

### Done (checked against the code, data or git log)

- **Audit gaps in the five newest topics.** (2026-12-22) Ten payers were skipped for lack of a
  reader: Aetna VA and MD, Kaiser WA, Sentara commercial, BCBSM, BCBST, Highmark, Aetna Better
  Health IL, BCBS Community IL, Meridian. **Impact: medium. Effort: medium.**
  *Done, checked 2026-12-23:* Readers are now registered for all ten payers (`scripts/data/source-registry.json`); remaining flags are under "Flags left from the new row readers (PR 57)".
- **New Mexico PDL 1.1.27 edition.** (2026-12-23) Posted, in force 2027-01-01: re-gather New Mexico
  Medicaid against it. **Impact: high from January. Effort: low.**
  *Done, checked 2026-12-23:* Commit e3f493a6 rebuilt New Mexico Medicaid on the PDL effective 2027-01-01.
- **Meridian Illinois follow-ups** (medium; 2026-12-22). The records now cite the July 1, 2026 list,
  whose legend says non-preferred drugs require PA. Open: (a) `scripts/source_rows.py` has no reader
  for this list (0 rows), so `audit-cells` skips it. The layout is regular (name lines, then a line
  that is exactly P, NP or NF, then requirement lines; a wrapped age limit ending "yrs old)" must
  not start the next name); a review's throwaway parser read 7,504 rows, enough to cover all 80
  Meridian records; (b) the new list prints Yeztugo
  (preferred), Pivya, Orlynvah and Blujepa (non-preferred), none of them in the guides.
  *Done, checked 2026-12-23:* `source_rows.py` reads the Meridian list (7,487-row floor) and Yeztugo, Pivya, Orlynvah and Blujepa are in the Illinois guides.
- **Expand the measured common-drug gaps** (high; requested 2026-11-28). In the existing 18
  jurisdictions' top 50: potassium chloride and clopidogrel missing in 18, allopurinol in 17,
  montelukast and latanoprost in 16, spironolactone in 13, donepezil in 7. Add potassium
  supplementation to the existing antiplatelet/gout/oral-controller/glaucoma/MRA/dementia batch;
  begin with existing payer sources and verify exact forms. Smaller gaps: glipizide CA/IL,
  hydralazine DC/GA. All national top-ten ingredients now have mentions in every covered state.
  **Progress 2026-11-28:** Massachusetts potassium/clopidogrel added across all five payers
  (10 cells, seven verified, three partial). Alabama also added across three payers (six cells, four verified, two partial); its Medicaid
  potassium coverage is explicitly unconfirmed. DC also added across all four payers (eight cells, three verified, five partial); DC Medicaid potassium remains unconfirmed. Kentucky adds eight cells across four payers (three verified, five partial), with its Medicaid potassium gap explicit. Florida adds eight cells (six verified, two partial); all eight source checks match. Texas adds six cells (four verified, two partial); its Medicaid potassium gap stays explicit. Ohio adds eight cells (three verified, five partial), retaining its explicit Medicaid potassium gap. Georgia adds ten cells across all five payers (four verified, six partial), with exact forms/strengths left partial where omitted. Both ingredient gaps now remain in 10 jurisdictions.
  Eight exact product names remain unpriced; no cash amounts invented.
  [Scope and source review](../archive/expansion-potassium-clopidogrel.md).
  [Generated state-by-state gaps](../generated/priority-lists.md#existing-state-top-50-ingredient-gaps).
  *Done, checked 2026-12-23:* Potassium and antiplatelet guides exist in all 34 jurisdictions, and glipizide is present in CA and IL. Hydralazine (DC, GA) stays open in backlog.md.
- **UHC Kentucky brand Plavix** (medium; 2026-11-29). The cell lists generic clopidogrel at
  Tier 1 (UHC PDL p.17) and no PA item. The review saw brand Plavix marked "E" on that list but
  the row was not re-read. Read it, and add brand Plavix as excluded if the page says so, as was
  done for Kentucky and Texas Medicaid.
  *Done, checked 2026-12-23:* `ky-antiplatelets` / `uhc-ky` now lists brand Plavix as nonformulary (PDL p. 17).
- **Test maintenance and change associations** (high; requested 2026-11-28; Impact medium,
  Effort medium, Cost none). Audit brittle inventory/order/count assertions; replace duplication
  with meaningful invariants and an accidental-loss gate. Associate file changes with relevant
  tests through a deterministic runner, while retaining the full suite before shipping.
  **DONE 2026-11-28:** removed the handwritten guide-order inventory; added Git-revision loss
  checks, generated-index parity, explicit missing-fixture failures and a conservative
  `test:changed` runner with tested associations. Review follow-up: inventory defaults to the merge base with origin/main; committed-removal CLI regression and archive/priority-output associations added. Fixed daily SEO drift. Full audit and retained
  regression rationale: [test-maintenance.md](../runbooks/test-maintenance.md). **Cash-gap ledger DONE:**
  replaced the count ceiling with exact-name additions/resolutions, shared by tests and the
  offline price validator. Future work: migrate behavior-only live-data fixtures selectively.
  *Done, checked 2026-12-23:* Marked done in its own text (2026-11-28); only optional fixture migration was left.
- **Next topic batch from per-state Part D volume** (high). `node scripts/state-top-drugs.mjs` puts
  clopidogrel (top-50 gap in 18/18 covered states), allopurinol (17), montelukast (16), latanoprost
  (16), spironolactone (13) and donepezil (7) outside every guide: antiplatelets, gout, oral asthma
  controllers, glaucoma, heart failure/MRA, dementia. Add a Medicaid ranking from SDUD for pediatric
  and younger-adult drugs (contraception, MOUD). [Plan §3](../archive/expansion-plan-2026-11.md). Added 2026-11-22.
  *Done, checked 2026-12-23:* Antiplatelet, gout, leukotriene, glaucoma, MRA and dementia topics exist, and the priority lists include SDUD Medicaid rankings. Contraception and MOUD topics are noted in backlog.md.
- **Daily 5 PM burndown runs the data queue in [docs/daily-burndown.md](../daily-burndown.md).**
  (2026-10-21) State-first, payer-major, local `sources/` cache first. Next: TX 1 → 8 topics, then
  ADHD stimulants and statins/PCSK9 state by state. Keep that file's queue as the single ordered
  list for data work; this backlog holds product/design items.
  *Done, checked 2026-12-23:* The queue it names (TX topics, ADHD, statins/PCSK9) has landed; backlog.md's header still points at daily-burndown.md.
- **High-volume lookup pilots: latanoprost for glaucoma, then allopurinol for gout maintenance.**
  About 10.3M and 14.9M US prescriptions, respectively (2024 estimates); PA burden unknown.
  Check glaucoma while the ocular sources are open. [Scope and demand sources](../research/pa-design/medications.md).
  Proposed 2026-11-11.
  *Done, checked 2026-12-23:* Glaucoma and gout guides exist.
- **Fix `trace-sources.mjs` false-positive dead/drift detection on 3 known-good hosts.**
  `mhdl.pharmacy.services.conduent.com`, `massgeneralbrighamhealthplan.org`, and
  `client.formularynavigator.com/Search.aspx` all flagged DEAD or DRIFT in the 2026-08-03
  `trace:live` run despite serving real, unchanged, correct content when checked in a real browser
  (see issues.md's 2026-08-03 entry) — two are bot/host-gated against a plain `fetch()`, one
  JS-renders its results client-side. Extend the script with a known-host allowlist (same shape as
  `validate-prices.mjs`'s existing GoodRx/Cost Plus BLOCKED-is-expected handling) so future runs
  don't report false gaps needing a manual browser re-check every time. **Impact: medium** (removes
  recurring false-alarm noise from the quarterly refresh report, and a real drift on these hosts is
  currently indistinguishable from this noise). **Effort: low** (a host-match list + a new
  "known-gated, not counted as drift" status, mirroring existing code). **Cost: zero**.
  *Done, checked 2026-12-23:* `scripts/source-hosts.mjs` holds the known-host policy.
- **Prune dead CSS from the reflow.** `.cost-note*`, `.reject__intro`, `.coverage-panels`,
  `.coverage-panel--covered`, `.detail-stack`/`.detail-block` are now unmatched (see `issues.md`).
  *Done, checked 2026-12-23:* None of those class names remain in `src/`.
- **Deep-link state to the URL** (`?plan=masshealth&class=icslaba`) so a prescriber can bookmark or
  share a specific cell, and the search result can be shared.
  *Done, checked 2026-12-23:* `?guide=&plan=&class=` is written and read in `src/App.tsx`.
- **(medium) Systemic: `preferredRestriction` is populated with QL/PV/tier-only text (no real PA/
  step barrier) in ~168 records across 20+ already-shipped guides, not just `ny-doac`** —
  discovered auditing the `ny-doac` PR (2026-09-08, Codex review) after finding 3 of 5 new NY DOAC
  records had this exact issue. `ResultCard` renders "even this first-pass pick needs plan
  sign-off" whenever `preferredRestriction` is truthy, regardless of whether the text describes a
  real barrier or just says "no PA/step required" — self-contradictory and misleading. Confirmed
  present in (at least) `va-diabetes`, `ny-nsaids`, `il-nsaids`, `va-ace`, `ny-inhalers`,
  `ny-menopause`, `ny-diabetes`, `md-inhalers`, `md-diabetes`, `va-inhalers`, `va-menopause`,
  `va-nsaids`, `il-inhalers`, `il-ace`, `il-diabetes`, `il-menopause`, `il-ssris`,
  `il-osteoporosis`, `ny-osteoporosis`, `ma-osteoporosis`, `md-osteoporosis`, `va-osteoporosis`,
  `al-inhalers`, `al-menopause`, `al-diabetes`, `pa-inhalers`, `pa-diabetes`, `pa-menopause`,
  `pa-osteoporosis`, `ca-diabetes`, and `al-doac` (the DOAC proof guide itself) — this is dataset-
  wide, not a `ny-doac`-specific bug. Fixing it means either (a) a data-only pass nulling out
  `preferredRestriction` on every QL/PV-only record (~168 edits, mechanical but needs per-record
  judgment on what counts as "real"), or (b) a `ResultCard` copy/logic fix that only shows the
  "needs sign-off" branch for a genuine PA/step outcome — worth deciding which before starting.
  Not started; `ny-doac`'s own 3 instances were fixed as part of that PR's review, so this item is
  scoped to the other ~165 pre-existing instances plus (if going with option b) the component
  logic itself.
  *Done, checked 2026-12-23:* Option (b) is in place: `ResultCard` asks for sign-off only when `preferredNeedsPa(record)`; other restriction text shows as a plan note.
- **Backfill MA inhaler `tier`.** The MA cells have no insurance-cost tier, so the options table
  shows "see plan tier" for the recommended row. Read each MA formulary's tier table and set `tier`.
  *Done, checked 2026-12-23:* No `ma-inhalers` record is missing `tier`.

### Duplicated

- **All 50 states, then territories, in waves** (high). **Progress 2026-12-22:** 30 jurisdictions
  have guides; the 21 left and their state (scaffolded, scouted, blocked, not scouted) are in the
  first item of this section. Original plan: Wave A (single Medicaid PDL): MN, LA, IN, MS,
  SC, ND, AR, WY, AK, VT, KS, MO, ID, MT; IA after its 2026-12-01 move to one Optum PDL. Then hybrid
  (AZ, CO, NE, NJ, NM, UT, NH, DE, CT, ME, WI), per-MCO (HI, OK, OR, NV, RI, SD; WV not researched),
  then PR via Part D PUF, and GU/VI/AS/MP as Part D-only with an explicit "no published Medicaid
  formulary" state. [Plan §2](../archive/expansion-plan-2026-11.md),
  [roster](../research/states-roster-2026-11-22.json). Added 2026-11-22.
  *Duplicate:* Same work as "New states: finish the scaffolded five, then the scouted four" in Now, which now carries the territories step.

### Low priority, parked (not a user request and not blocking; not checked as done)

- **PA letters: primary-source the remaining state step-therapy laws — mostly DONE 2026-12-22.**
  `src/data/pa-state-rules.json` now holds 40 verified step-therapy laws and 37 verified PA
  deadlines, each with a quote that `npm run pa-rules:live` re-finds. Left: Tennessee (law found,
  quote not read on a primary page), Texas (the statute page is client-rendered, so the live trace
  cannot match its quote), and the four legislature sites that block scripts (CA, NY, CT, IL: read
  by hand). **Impact: low. Effort: low.**
- **Humana Premier Rx PDP p.83 table is skipped by the reader** (low; 2026-11-29). One page of
  the three-column table yields no rows; the 2,289-row count matches the tier index without it,
  so check whether the page is an appendix before changing the reader.
- **Ohio UPDL cells holding two products** (low; 2026-11-29). About eight ruled cells merge two
  drugs on one line. Status is right for both; split them only with a rule that cannot invent a
  row.
- **Strength-aware cash lookup** — DONE 2026-11-02 for the pick card: `ResultCard` passes `agent.strength`; a GoodRx price captured at another single strength is hidden (205 cells) and the link re-pinned to the pick's dosage/form; Cost Plus prices the pick's own strength from the price-list variants (64 cells) or hides it (131). **Alternatives DONE 2026-11-28; review follow-up fixed:** captured vaginal prices, mixed mass units and Ventolin salt/base aliases retain their own amounts; percentage concentrations and RespiClick/Digihaler cannot borrow the captured other product. `PrescribeOptions` passes the full product label to the same strength/form checks for amounts and links. A mismatched GoodRx amount is hidden; Cost Plus selects a captured variant or hides the amount. Confirmed with unit tests and the real AL tadalafil 2.5 mg view at mobile and desktop. Original note (high; Impact high, Effort medium, Cost none). `ResultCard` and
  `PrescribeOptions` look prices up by `agent.inn` alone, so a pick at a different strength than
  the captured product shows the wrong price (Codex flagged cyclobenzaprine 5 vs 10 mg, baclofen,
  MGB hydrocodone 2.5/325 in one review). Pass `agent.strength` into `goodRxPrice/costPlusPrice`
  and let a rule declare its captured strength; suppress the price (keep the link) on mismatch,
  like `formConflict` does for dosage forms. Added 2026-10-22.
  2026-10-27 review (PR #25) found more: gabapentin 600 mg tablet cells (ny-anthem-bcbs, tx-medicaid)
  show the 300 mg capsule price, Kaiser CA bupropion XL 300 mg shows 150 mg, duloxetine 60 mg and
  lorazepam 1 mg show starting-dose prices. Also: the tacrolimus ointment rule has no `goodRxParams`,
  so its bare `tacrolimus` GoodRx link may open on oral capsules — pin the ointment form.
- **Formulary change-history / diff view.** `formulary.json` is git-versioned and every guide
  already carries `capturedAt`/`lastReviewed` dates, but there's no user-facing way to see "this
  drug moved from preferred to non-preferred as of July 2026" — exactly the surprise that causes the
  PA round-trip this app exists to prevent. Build a per-plan/per-class changelog by diffing
  `git log -p -- src/data/formulary.json` snapshots (no new data infra needed) and surface it as a
  small "What changed" panel or page. **Impact: high** (directly serves the core value prop —
  prescribers get burned by formularies changing quarter to quarter without notice). **Effort:
  medium** (diffing logic + a new UI surface; data already exists). **Cost: zero** (static, no
  backend).
- **Multi-class "patient med list" working session.** A prescriber managing a patient on multiple
  drug classes at once (e.g. diabetes + hypertension + menopause HT — common polypharmacy) currently
  has to look up each class separately with no combined view per payer. Let them build a short
  working list of classes and see the whole picture — preferred agent + barriers — for one payer at
  once. **Impact: high** (matches a real, common clinical workflow beyond single-class lookup).
  **Effort: high** (new UI paradigm, session state across classes). **Cost: zero** (client-side
  only, no backend).
- **Redesign the omni-search.** The drug search bar (`src/components/Search.tsx`) is parked
  (removed from the App render) pending a rethink. Wanted: layperson synonyms ("HRT", "estrogen
  patch", "rescue spray") mapping to classes/molecules, search scoped to or across guides, and a
  clearer results UI. The lib `searchFormulary` index still exists and is tested.
- **Medication map in the dark theme** (low, 2026-11-23). The map uses only `:root` tokens
  (`--st-*`), so it follows whenever the app-wide dark theme (Low list) lands; give the five
  `--st-*` fills dark values then and check AA on the tile codes.
- **`docs/logs/agent-runs.md`'s "Running total across all sessions" hasn't been reconciled since the
  2026-07-06 narrative, despite ~15+ more dated Workflow rows added since.** Noticed 2026-08-05
  while appending that session's own rows. Not a data-loss problem (every individual row is a real,
  dated record) — just a rollup that needs a full pass over every row since 07-06 to recompute
  accurately, which wasn't worth guessing at inline. Low priority: the per-run rows are the load-
  bearing content; the aggregate is a nice-to-have summary stat.
- **Remove or rewrite `scripts/validate-links.cjs`.** It predates `validate-prices.mjs`, re-derives
  GoodRx slugs naively from raw drug names instead of the real per-dosage `goodRxParams` logic in
  `src/lib/cash.ts`, and HEAD-checks ~2240 URLs with no batching (several minutes, mostly noise —
  see REFRESH.md's 2026-08-03 learned-pattern entry). `validate-prices.mjs --live` (215 URLs, pulled
  from the actual `CASH_LINK_RULES`) is the accurate, current replacement. **Impact: low** (pure
  maintenance — no user-facing effect). **Effort: low** (delete the script + its `npm run` alias, or
  fold any unique check it does into `validate-prices.mjs`). **Cost: zero** (net negative
  maintenance cost today — it burns CI/refresh time for redundant, less-accurate signal).
- **`goodRxParams` as structured fields.** `src/lib/cash.ts`'s exact-dosage deep links are hand-
  written query strings (`label_override=...&form=...&dosage=...`); worth turning into a
  `{form, dosage, quantity}` object + one shared builder once a 4th/5th rule needs the same
  treatment (only 3 do today — not worth the abstraction yet per "build the helper the second time
  you need it"). Flagged in code review.
- **`cashLinkRule()` per-row re-scan.** Each of `goodRxUrl`/`costPlusUrl`/`goodRxPrice`/
  `costPlusPrice`/`pricesCapturedAt` independently re-scans the ~20-rule regex table for the same
  drug name; harmless at this scale, worth a single `resolveCashLink(name)` if the rule table grows
  much larger. Flagged in code review.
- ESLint + Prettier (kept out of MVP to minimize dependency surface; tsc strict covers types). When
  added, wire the design ban-list regex (no `bg-(indigo|violet|purple)`, `rounded-2xl`, `shadow-lg`,
  gradients) into CI per docs/runbooks/design.md.
- GitHub Actions Pages deploy (SHA-pinned `actions/*`) as an alternative to the `gh-pages` branch.
- Dark theme — invert to a warm near-black canvas, darken the three status hues one stop to hold AA.
- **Compact Clinic Grid Layout** (Expert/UX): Add a toggle for a compact side-by-side comparison matrix of
  all 5 plans for the active class, optimized for rapid clinical scanning and printing.
- **(low) One reference id per document per guide.** The va-diabetes guide registers the statewide
  DMAS PDL PDF under 2 ids (and the DMAS bulletin under 3) because each payer's gather agent minted
  its own; validation passes but single-source-of-truth favors deduping and remapping sourceIds.
  Flagged by the PR #5 data review.
- **(low) `npm ci --omit=optional` in CI/deploy.** jspdf's optionalDependencies pull core-js (has an
  install script) + canvg/html2canvas/dompurify, all unused by our code path (no `html()`/`svg()`
  calls). Omitting optionals shrinks the install-script and supply-chain surface at zero runtime
  cost. Flagged by the PR #5 SW review.
- **(low) Consider Git LFS for `sources/` if it keeps growing.** Committing the archived source
  documents (2026-07-07) put `sources/` at ~509MB and it grows every time a new state/topic gather
  ships (each guide adds up to 8 payers' worth of PDFs). Every future clone downloads this full
  history. Not urgent today, but worth moving to Git LFS (or an external bucket, keeping only
  `sources/manifest.json` committed to the main repo) if the directory keeps scaling with new
  states — flagged by the PR #11 data review.
- **Spot-check other states' direct-PDF citation URLs for the same filename-rotation dead-link
  pattern found in MD (2026-08-27).** Maryland's Medicaid PDL PDF was renamed 3 times in 8 weeks,
  404ing every previously-cited link across 7 guides even though the content was unchanged — the
  90-day elapsed-time freshness check never catches this since it only measures guide age, not
  whether the cited URL still resolves. `npm run archive-sources` (which already re-fetches every
  cited URL) is the real detector and should surface any state where this has already happened; a
  future session should read its "unreachable"/failed-fetch output for non-AL entries (AL's
  `medicaid.alabama.gov` SSL failures are a separate, already-logged issue) rather than re-deriving
  which states are affected from scratch. Medium priority — link rot degrades citation
  trustworthiness but doesn't affect the shipped drug-coverage data itself.
- **[Low] Wellcare Value Script: stale "updated 07/01/2026" effective-date text in older guides
  (found 2026-09-24 gathering `va-doac`).** The PDF at `fm.formularynavigator.com/FBO/67/2_6T_Enhanced_PDP_Comp_Form_26195.pdf`
  now carries a 09/01/2026 footer revision, but earlier Wellcare records cited the same URL with
  "updated 07/01/2026" (sha256 in `sources/manifest.json` matched, so the file changed under a
  stable URL or the earlier note misread the footer). A date-only fix: re-read the footer against
  the archived bytes and correct `effectiveDate`/`verificationNote` in the affected guides — drug-
  level data likely unchanged but worth one spot-check of a preferred-agent row per guide.
- **[Low] Cash prices for enoxaparin / fondaparinux (found 2026-09-24 gathering `il-doac`).**
  Two injectable-anticoagulant name strings entered the covered set as `alternatives[]` on
  `il-doac` (CountyCare, BCBS Illinois commercial) and are unpriced (`KNOWN_UNPRICED_GAP` 54→60,
  the other 4 new names are rivaroxaban/Xarelto variants). Needs a browser session: GoodRx
  enoxaparin (pin syringe strength + quantity params, not the bare slug) and fondaparinux; check
  Cost Plus's catalog too. Small win (2 names) — do alongside the next cash-price sweep.
- **[Low] Candidate topics surfaced 2026-09-24, both weak — recorded so they aren't re-searched.**
  (1) **Levothyroxine (Synthroid/Levoxyl/Unithroid vs. generic):** the friction is brand-vs-generic
  (a BOGL-style story the app already models) rather than PA; every Medicaid PDL sampled lists
  generic levothyroxine as clean Tier 1 and brand Synthroid as restricted/"E" — cash price is a
  trivial $4-15 generic, so little user value. (2) **Antiepileptics:** the American Academy of
  Neurology opposes PA on anticonvulsants, and NC/other states carve seizure diagnoses out of
  trial-of-preferred rules, so the PA-barrier framing is weakest exactly where the drug class is
  highest-stakes; MA added PA for topiramate XR sprinkle (2026-01-05) only. Neither beats PCSK9 /
  atypical antipsychotics on the existing scorecard. Research only; not started.
- **(low, 2026-11-04) Two strength gaps left after the combination-pricing pass.** QVAR 40 mcg (3 cells):
  GoodRx won't pin 40 mcg and Cost Plus carries no beclomethasone. Estradiol 0.025 mg weekly patch, Cost
  Plus side (3 cells): the generic is out of stock and only brand Climara is listed, which this project
  doesn't substitute. Re-check both on the next `npm run costplus` / GoodRx pass. Also: Cost Plus's
  twice-weekly rule prices Lyllana (branded, $94.61 for 8) while GoodRx shows the generic at $54.82.
- **(low, 2026-11-04) 34 picks still name no strength** because the list leaves the form open
  ("patch/gel/spray", "cream or tablet", methylphenidate IR vs ER, testosterone 1% vs 1.62% gel). Re-read
  each source row; add a form-specific row to scripts/data/label-strengths.json when one is settled. One
  `ics` cell picks fluticasone nasal suspension, which isn't an asthma inhaler; fix the pick itself.
- **(low, 2026-12-23) Compact state rows put strength, tier, restriction, payer type and link behind details; check with a prescriber whether tier or restriction should stay visible.**
- **(low, 2026-12-23) `productKey` still reads "aerosol powder" as both ~mdi and ~dpi, and reads no route from "nebulization solution", so those spellings split catalog entries (route offers in `statedRoutes` are fixed).**
- **(low, 2026-12-23) Cash: Arizona's "Brand only, Preferred" alternative notes (Farxiga step) are not read as brand-over-generic by `alternativeRequiredBrand`; check the source key first.**
- **(low, 2026-12-23) Bare "Not a PDL class" tiers (and "(state formulary)") read as unconfirmed though the record's note often quotes the PDL saying unlisted classes stay covered; state the coverage in the tier.**

### Full text of open entries summarized in backlog.md (still open)

- **New states: finish the scaffolded five, then the scouted four.** (2026-12-22) Twelve states
  landed on 2026-12-22 (IN, MN, SC, LA, AR, ID, MT, AK, WI, WV, NE, ME), and Colorado the same
  and Arizona the same
  day in batch 4. Scaffolded and ready to
  gather: NM, CT (Medicaid only: `--no-national`) and VT (needs its own row reader; the
  generic one reads about 4,500 junk rows of 9,335). Sources found, not scaffolded: UT, NH, ND, DE
  (`data-gathering/overnight-2026-12-22/scout/*.json`). Blocked: OK (no single PDL, per-category
  tier pages), SD (JavaScript portal) and KS (Cloudflare 403): both need the in-app browser. Not
  scouted: NV, OR, RI, WY, MS, IA, MO, HI, NJ. Loop: `.claude/skills/formulary-data/SKILL.md`.
  Utah: the state list binds the four ACOs only for the Hybrid Unified PDL classes (FAQ p.1:
  diabetes drugs, inhaled asthma/COPD, HCV, HIV, atopic dermatitis, immunomodulators; the
  bulletin omits immunomodulators and HIV protease inhibitors, so confirm those two); say so in the
  payer `aka` and mark other classes fee-for-service only. Delaware binds all three MCOs.
  **Impact: high. Effort: about 30 agent-minutes a state.**
- **Colorado and Arizona review leftovers (PR 56).** (2026-12-22) Colorado's 15 "not a PDL class;
  covered" tiers read as unconfirmed in the app while `co-mra` says "coverage not confirmed": use
  one wording. Opioid restrictions omit the dental limits and the opioid plus benzodiazepine PA
  (p. 6); `co-ssris` citalopram omits the PA above 40 mg/day (p. 33); the TNF note still mentions
  0.4 mL; the muscle-relaxant note says Tonmya is not on the column list (it is, p. 50); Arizona's
  progestogen and topical-nonsteroid notes contradict their records; brand names sit on the generic
  Flomax, Proscar and Cytomel picks; `az-testosterone` says "all ages" where the list says "PA
  REQUIRED". By state folds "PA for some patients" into "PA or step".
  **Impact: low. Effort: low each.**
- **Five-topic omissions and wording.** (2026-12-22) Missing rows: Zunveyl (KY p. 11, MD p. 24),
  Zolymbus (NY p. 52, SC p. 49, ME p. 44, NE p. 80), zileuton ER (AK), Accolate Tier 4 (UHC p. 47),
  montelukast chewable and granules (SC p. 52), donepezil 23 mg (MassHealth). UnitedHealthcare
  Travatan Z and Vyzulta read as step where code E may mean excluded. Spironolactone-HCTZ is an
  alternative in some MRA records and "outside the class" in others. The allopurinol sig omits
  dividing doses over 300 mg; spironolactone omits the eGFR 30-50 schedule.
  **Impact: low. Effort: low each.**
- **Flags left from the new row readers (PR 57).** (2026-12-22) Unreviewed: 11 BCBS Illinois
  commercial flags (the Biktarvy pick says Tier 2, the list shows 3) and 3 Sentara community (the
  adapalene and tadalafil picks show PA). Aetna Better Health of Virginia's JSON fails extraction
  (conflicting NDC). Highmark still skips 162 checks, mostly an empty search form. 21 known
  reader/matcher faults. Aetna Better Health of Illinois's legend does not say a not-preferred drug
  needs PA: its PA items rest on the list's column and say no PA code is printed; cite an HFS or plan
  rule if one exists. **Impact: medium. Effort: medium.**
- **Cash leftovers from the PR 57 review.** (2026-12-23) What remains is browser work on GoodRx.
  Open the `kerendia` and `exelon` slugs (link-only rules; `lumigan`, `vyzulta`, `travatan-z` and
  `bimatoprost` turned up in a GoodRx search). Check, with dose params, allopurinol 100/200/300 mg,
  febuxostat 40/80, zafirlukast 10/20, spironolactone 25/50/100, eplerenone 25/50, donepezil
  5/10/23, galantamine tablet 4/8/12, rivastigmine capsule 1.5 to 6; and the bare slug for
  montelukast (chewable, granules), zileuton (ER), latanoprost, bimatoprost (0.01% vs 0.03%),
  travoprost, tafluprost, spironolactone-hctz, the spironolactone suspension, donepezil ODT,
  galantamine ER and solution, rivastigmine patch. **Impact: medium. Effort: low.**
- **Connecticut and New Mexico open questions.** (2026-12-23) Connecticut's PDL lists about 100
  classes, so many cells are "not listed"; its tadalafil BPH row is a diagnosis-code header only and
  the linked PA bulletin was not opened. Neither state has a row reader, so audit-cells skips both.
  Agent-written sigs that matched no old label row were fixed; re-check the rest of the new picks.
  **Impact: medium. Effort: medium.**
- **Colorado open questions.** (2026-12-22) Confirm AB ratings behind the brand-over-generic flags
  on Ventolin HFA, Advair Diskus, Spiriva HandiHaler, Xeljanz and Myrbetriq; the starred
  Sunharbo "No PA" row kept as PA; haloperidol decanoate as the long-acting antipsychotic pick;
  oral weight-loss coverage outside the PDL; and get PDL Appendix P (injectable bone drugs,
  PCSK9), which the source file does not include. Three picks start above the sig's dose
  (`check-dose-strength --state=CO`: levothyroxine 50 mcg vs 12.5, prednisone 10 mg vs 5).
  **Impact: medium. Effort: low.**
- **Gap-topic review leftovers.** (2026-12-22) Kentucky Medicaid's PDL lists latanoprost as
  preferred while its criteria book says preferred with PA; Cigna's list is effective 2027-01-01;
  confirm BCBSMA's Commercial Guide is a different plan; Anthem California's list omits donepezil,
  so its dementia pick is galantamine ER; Highmark has no document that prints these classes (all
  five partial); Montana's PA rule is quoted from the administrative code, not the PDL; Illinois
  Medicaid's PA rule is inferred from page 1 exemptions; generic bimatoprost 0.03% is printed on
  some lists and was left out of the glaucoma picks.
  **Impact: low to medium. Effort: low each.**
- **Validate the new medication lookup and PA worksheet with prescribing staff.** The app now supports plan-first lookup, exact-label medication search, two-plan comparison, in-memory worksheets and incomplete exports. Measure time to find a correctly sourced product and prepare a reviewed draft, including when a plan has no exact listing. [Tasks and acceptance gates](../research/pa-design/README.md).
  **Open, needs the owner (2026-12-22):** five real prescribing staff are required. The
  20-minute session script and record sheet are ready in
  [prescriber-test-script.md](../research/pa-design/prescriber-test-script.md).
- **(medium, 2026-12-22) "By medication" naming: what is left is in the catalog code.** The data errors
  are fixed (typos, the stale "Ozempic tabs" label, bupropion IR spellings, generic Saxenda, 436
  multi-product labels split, three mislabelled brands; `scripts/data/drug-label-*.json`, applied by
  `scripts/rename-drug-labels.mjs`), and a "Not covered" pick no longer reads as preferred on the
  card. Left for `src/lib/medicationEntries.mjs`: tablet and capsule share `~po`
  ("Levothyroxine sodium (capsule)" holds tablet picks); digits are dropped from keys (Humalog Mix
  50/50 = 75/25); some entry names carry a strength; metformin IR/ER tie so there is no top-drug
  link; generic Victoza and Saxenda keys differ only by the weight-management wording. Labels left
  unsplit because the source does not say which strength or release belongs to which product:
  fyavolv/jinteli strengths, Asmanex HFA/Twisthaler, ProAir RespiClick/Digihaler, Aristada/Initio,
  Humulin R U-100/U-500, DETROL/DETROL LA and CARDIZEM CD/LA lists, lisinopril-HCTZ combo lists.
  Key-split round (2026-12-22, tab PR): one-salt drugs, "combo" brands and "also listed" strength notes are fixed in
  `medicationEntries.mjs`. Left open: (a) generic "dapagliflozin" and "dapagliflozin propanediol" stay two entries,
  because the lists also carry free-base dapagliflozin-metformin; sitagliptin likewise. (b) Three older wrong joins:
  "Ditropan (oxybutynin brand)" (ME Medicaid, IR) under Ditropan XL, "ADDERALL (amphetamine salt combination) brand"
  under Adderall XR, and "medroxyprogesterone acetate (generic for Depo-Provera)" (an injection) under Provera tablets,
  since `dropReferenceBrand` drops only the first word of the brand. (c) "Synjardy / Synjardy XR" labels name two
  releases and sit with Synjardy XR.
- **Aetna VA JSON has contradictory NDC coverage** (high; 2026-11-29). Pinned v37 lists
  dapagliflozin NDCs 33342058607 / 33342058507 as both Preferred/QL and State PDL Non-Preferred/
  no QL. Reader now fails closed; needs a corrected publisher edition and reviewed pin update.
  Do not re-gather the same archive or choose a variant. See data-sources.md for the exact seam.
  **Still blocked (2026-12-22):** version 38 (effective 2026-12-01, sha256 `51f6135f30ec…`)
  lists the same two NDCs both ways. Only Aetna or the file's publisher can fix it.
  **2026-12-23:** the reader no longer refuses the file (commit 231bedc4): it keeps both readings and
  marks the rows holding either NDC for review. v38 fetched again the same day, same hash.
- **Virginia Medicaid leftovers from the PR 61 record review.** (2026-12-23) Hydroxyzine shows no
  PA on the Aetna, Sentara and UnitedHealthcare benzodiazepine records, but the audit reads a PA row
  for it (p. 16); fix with the alternative-only picks. Fee-for-service rows for classes the PDL does
  not cover are `partial` with no status of their own. Re-read the fee-for-service DOAC note that is
  `verified` with "confirm" wording. The fee-for-service lisinopril pick carries the Zestril brand
  name, which the PDL does not prefer. **Impact: medium. Effort: low.**
- **(low, 2026-12-22) Tab build-out leftovers** (`docs/research/pharmacy-questions.md`; review reports were in
  `data-gathering/overnight-2026-12-22/review-tabs/`). Done 2026-12-23: compact By state plan rows, "By medication"
  and "Across states" load on demand (main chunk 902 to 707 kB), plan's-pick alternatives kept to the looked-up
  form, `planDocuments` reads every document per plan, gold-card `appliesTo`, a test for (11); (6) was already
  fixed (`OWN_GENERIC`). Open: (9) California's standard PA form link returned 403 to a script: open it in a
  browser and confirm. By state at 375px was not measured in a browser after the compact rows; if it is still
  long, compact "Plans in our data" too. **Impact: low. Effort: low.**
- **Audit queues after the reader fixes** (medium; 2026-11-29). `audit-cells --state=OH` leaves
  122 Ohio Medicaid findings (21 mismatches, mostly a brand-preferred "BvG" row matched to a
  generic the record correctly lists as PA) and `--state=TX` 141 Texas Medicaid findings. Teach
  the matcher that a BvG row covers the brand only, then review what is left.
  **BvG matcher DONE 2026-11-29:** source legend checked on p.3; parenthetical ingredients no
  longer establish generic coverage. AR/PA/ST markers do not contaminate brand name matching;
  U-100/U-200 isolation has a CLI regression. Ohio Medicaid now has 104 unresolved checks
  (18 mismatches, 31 NOT_FOUND, 55 ambiguous); no other payer changed and no acceptances added.
  Procentra/Protonix AR rows need age-rule review, and the Diskus combination remains ambiguous.
- **UI acceptance gate before further states** (high; 2026-11-29). Ohio/Georgia are the
  coverage checkpoint; pause new-state additions until the product-matching findings below
  are fixed and rechecked. All six existing tasks worked at mobile/tablet/desktop sizes;
  medication lookup, comparison, map detail and worksheet preview/reset were also exercised.
  [Reproduction and remaining acceptance matrix](../../uat.md#2026-11-29-acceptance-audit).
  - **Release-specific cash prices — DONE 2026-11-29:** NYRx diabetes metformin ER (generic Glucophage XR)
    displayed the immediate-release capture. ER/XR/SR now suppress the IR amount and pinned
    product link, including when release is in the separate strength field. IR and separately
    captured ER combination controls pass; live mobile/desktop check confirmed the correction.
  - **Exact product comparison — DONE 2026-11-30:** existing UHC strength separation passes
    live in both directions. Fixed the remaining cross-plan fallback: NYRx's only 500 mg
    listing no longer implies coverage for a 625/750 mg query. Disjoint named strengths
    return unknown; mass units and concentration ratios compare with their dimensions.
    Two-plan regressions and mobile/desktop checks pass. Unnamed-strength listings keep
    their source wording; complex ranges/regimens remain a separate matching limitation.
  - **Barrier wording — nonformulary action DONE 2026-11-29:** neutral coverage-barrier summary,
    no routine PA action on nonformulary/unlisted findings, and exact-benefit/exception next step.
    PA/step shortcuts skip nonformulary entries. Source reasons remain verbatim; absence no longer
    earns an "Excluded" badge. Mobile/desktop checked. Quantity-only items misfiled as `pa` still
    require source-by-source review; no automatic reclassification.
  - **Inverse BOGL banners — NY UHC DONE 2026-11-30:** patch, progesterone and vaginal
    tablet records described ordinary generic preference but enabled brand-required warnings.
    Checked all three generic/brand pairs against pinned PDL pp.37/39/40, cleared those flags,
    and retained the genuine MassHealth BOGL control. Other source-specific BOGL reviews remain.
  - **Cost-tier-only PA action — Provera DONE 2026-11-30:** NY UHC menopause's brand
    medroxyprogesterone row is Tier 4 with no PA/ST/QL symbol in the pinned January PDL,
    p.39. Moved that item to alternatives; source IDs and actual capture date retained.
    Focused regression and mobile/desktop card checks pass. Other candidates remain open.
  - **Review potentially gated alternatives:** 806 current alternative notes trigger the existing
    PA/step detectors. These are candidates, including conditional/brand-specific language,
    not 806 confirmed errors. Check source and role before conversion; do not bulk reclassify.
    Ensure a confirmed gate has the correct badge and request action.
  - **Preferred-item PA action — DONE 2026-11-30 (PR review):** IL Aetna raloxifene
    retains its actual PA worksheet despite the cited guideline's Non-Formulary title.
    Negative icon descriptions cannot swallow a later explicit PA clause. Genuine
    nonformulary entries still lack routine PA actions; mobile/desktop checked.
  - **All-state source-audit baseline — refreshed 2026-12-01:** every current guide in 18
    jurisdictions scanned with no extraction/acceptances. 1,086 mismatches, 8,460 ambiguous,
    1,667 missing and 10,720 skipped checks remain review inputs, not confirmed clinical errors.
    NY/FL/KY/OH lead mismatch counts. Durable state totals: docs/runbooks/data-audit.md; reproduce
    exact findings with the state auditor before editing any record.
  - **Unnamed source form — DONE 2026-11-30:** entirely unnamed source forms cannot
    validate or contradict an explicitly formulated product. Bare levothyroxine vs solution
    remains ambiguous; explicit source-form controls verify. Latest MA audit: 1,887 OK,
    three mismatches, 552 ambiguous, no acceptances. Route-only and grouped labels remain.
  - **Low-confidence audit success — DONE 2026-11-30 (PR review):** an agreeing source row
    cannot validate another strength or a fuzzy product match. Strict regression covers
    different/exact nonformulary strengths. The checkpoint exposed 243 formerly
    false-confidence OK checks. Latest counts include the unnamed-form review above; no acceptances.
  - **Audit formulation matching — observed cases DONE 2026-11-30:** shared routes no
    longer erase known forms; unnamed-form generic rows survive solid preference; mEq
    strength misses remain uncertain. MA audit has four mismatches, 216 ambiguous and no
    accepted findings. Unknown source forms, grouped names and release mechanisms remain.
  - **Nonformulary audit semantics — DONE 2026-11-30:** designation, literal absence and
    PA/ST assertions now stay distinct. Highmark six-guide checks: 216 OK, 38 ambiguous, no
    mismatch/skip/acceptance. Tadalafil record was correct; exception routing caused a false PA
    expectation. No clinical edits.
  - **Missing-policy/routing readiness — DONE 2026-11-30:** unresolved criteria and intake/form
    routing remain pending, visible and present in incomplete copy/PDF exports. Synthetic
    Maryland CareFirst case stays 4/6; mobile/desktop and PDF text checked. ALL/ANY copy no
    longer promises approval. Labeled renewal clauses are separated from initial requirements below.
  - Extend deterministic UAT beyond the old six tasks: keyboard/empty search, comparison
    strength isolation, map unknowns, worksheet context isolation and incomplete exports.
    Existing raw process-note and hidden-direction tasks remain separately tracked below.
- **Pilot ophthalmic cyclosporine in Washington; deepen existing PA-heavy drugs.** WA carriers reported
  1,973 ophthalmic cyclosporine requests (plan year 2024); no ophthalmic guide exists. Then add
  product- and indication-specific criteria to the existing WA semaglutide/tirzepatide and
  lisdexamfetamine entries. Extend the existing dupilumab asthma item only with a respiratory policy.
  One payer product per pilot. [Ranked evidence and completion criteria](../research/pa-design/medications.md).
  Proposed 2026-11-11; not yet in the scheduled burndown.
- **PA request builder, phase 2: plan-specific criteria per drug.** (2026-10-21) **Schema + UI
  shipped** (`PaItem.criteria`/`criteriaMode`/`criteriaSourceIds`, `PayerMeta.paSubmission`, ICD-10
  suggestions in `src/lib/icd10.ts`); data so far = MA inhalers only (4 payers' send-to channels,
  MGB's fluticasone HFA criteria). Filling the rest is data work, queued in
  `docs/daily-burndown.md`. Original note: Phase 1 shipped
  (`src/components/PaRequest.tsx`): generic 4-item reviewer checklist, preferred-drug step log,
  reviewer-ordered letter, response clock by plan type. Phase 2: store each `paRequired` item's
  own criteria (age, diagnosis, labs, "tried X for N days") from the payer's PA policy so the
  checklist names *this plan's* questions and the letter answers them in order, a criteria
  crosswalk table. Research: reviewers score against criteria, and "lack of information" is a top
  denial reason (BCBS TN PA report; AmeriHealth Caritas LA documentation guidance). **Impact:
  high. Effort: medium per topic** (criteria live in the same PDL/PA docs we already cache).
- **PA-drafting MVP — MassHealth inhalers (Phase 1 of `docs/research/pa-drafting/README.md`).** The
  2026-08-24 research run proved the whole chain for one vertical (MA × fluticasone propionate
  HFA): every MA payer's intake is a public fillable AcroForm, the blank forms + sha256 manifest
  + a position-verified field map are committed under `docs/research/pa-drafting/`, and two filled sample
  drafts demonstrate the output. Phase 1 = a "Draft the PA form" button on `paRequired` cells for
  the `ma-inhalers` guide: pdf-lib (already advisory-swept 2026-07-01) fills the MassHealth
  Inhaled Respiratory Agents form client-side, practice profile in localStorage, patient fields
  never persisted. UX spec, data model (`pa-forms-registry.json` shape), and honesty rules are in
  the README §8; `npm run validate-pa-forms[:live]` guards the captured forms against drift.
  **Impact: high** (turns the app's "PA blocks you" verdict into the artifact that unblocks).
  **Effort: medium** (one payer, one form, the drawer UX mirrors the appeal-letter flow).
- **Verify 211 CMR 52.00 (eff. 2026-06-05) against the MA commercial cells before trusting or
  extending them.** The amended DOI regs eliminate PA on medications for "certain chronic
  conditions" (asthma named in the Healey announcement) at fully-insured commercial carriers —
  which could quietly void the step-therapy edits our verified `ma-inhalers` cells record for
  Tufts/Harvard Pilgrim/MGB (their own 2026 formulary PDFs, re-read in July, still list the
  edits; lag vs. renewal-date vs. out-of-scope is unresolved — see
  `docs/research/pa-drafting/notes/payer-regulatory-landscape.md` §4.2, flagged UNVERIFIED). One
  per-carrier check (formulary reissue or carrier bulletin) settles whether (a) existing MA
  commercial cells need re-verification and (b) the PA-drafting Phase 2 (MA standard form for
  commercial) still has demand. MassHealth is untouched by the regs either way.
- **Dosing-caveat field for clinically sharp renal/hepatic/age cutoffs.** The app currently shows
  exactly one static adult `sig`/`sigShort`/`plainSig` per (payer, class) cell with no way to flag
  that a drug is contraindicated or needs dose reduction below a specific threshold — metformin
  (eGFR cutoff), bisphosphonates (CrCl <30–35 contraindicated — directly relevant now that
  risedronate/ibandronate/alendronate all ship across 7 osteoporosis-topic states), SGLT2
  inhibitors, ACE inhibitors, and insulin titration all have real, guideline-stated cutoffs this
  app doesn't surface anywhere. Not a dosing calculator (out of scope — `RxSig.tsx` already frames
  the sig as an editable starting point a clinician adjusts, a deliberate design choice worth
  keeping) — just a short, sourced flag (e.g. "Avoid if eGFR <30") on `PreferredAgent`, same "show
  the data, not a black-box score" principle the rest of the app follows. **Impact: medium**
  (patient-safety-adjacent, but only for a bounded set of ~6-8 classes with real cutoffs).
  **Effort: medium** (new optional schema field + UI treatment + sourcing each cutoff from the FDA
  label, one class at a time — start with osteoporosis given the CrCl relevance). **Cost: zero.**
- **Human confirmations left by the common-drug run (2026-11-08 to 11-21, PR #33)** (medium). Each needs a
  look at the source or a call to the plan; none blocks the cells, which say partial where it matters:
  - OH: Anthem OH tadalafil for BPH is "PA; BE" (benefit exclusion on the member's plan?); Anthem omeprazole-sodium bicarbonate Tier 2 ST.
  - GA: GA Medicaid tadalafil (BPH) status inferred from the Cialis 5 mg / tadalafil 2.5 mg rows; Anthem GA tadalafil "PA; BE" as in OH; CareSource C. diff pick is oral vancomycin solution (PA) because the PDL prints no capsule; CareSource famotidine pick is 40 mg (only strength printed).
  - NC: NC Medicaid Voquezna tablet is Preferred but listed only under H. pylori combinations (P-CAB partial); BCBS NC lists no omeprazole or famotidine tablet (picks pantoprazole 40 mg, nizatidine 150 mg); BCBS NC reference dated November 2026 with no day printed; BCBS NC tadalafil 5 mg sits in the ED section.
  - TN: BCBST prints only famotidine suspension and PAH tadalafil 20 mg (no completeness statement; both partial); TennCare Dexilant prints only QL (recorded as PA under the non-preferred rule); TennCare tadalafil BPH criteria are in the separate Criteria-PDL.
  - MI: Common Formulary prints tamsulosin with no PA while the FFS PDL adds clinical PA (pick is tamsulosin, restriction noted); tadalafil 5 mg for BPH is on neither MI document (partial); BCBSM drops Orlynvah 2027-01-01.
  - IL: whether Aetna/BCCHP/Molina enforce the HFS age-21+ PPI PA (their lists print none); MCO tadalafil PA criteria for BPH; Meridian PDL still dated Dec 2024.
  - NY: Excellus BCBS famotidine tablet (guide prints only suspension); Voquezna on Excellus BCBS, Excellus Medicare and Anthem (not printed); tadalafil for BPH on NYRx (listed only for PAH) and Anthem ("BE" code).
  - TX: TX Medicaid PPI clinical-PA criteria (separate DUR document); generic vancomycin capsules' AB rating to Vancocin; BCBS TX famotidine 20 mg via exception.
- **Design ideas from the 2026-10-21 competitor scan** (Epocrates/MMIT coverage search,
  Surescripts real-time benefit, CoverMyMeds, GoodRx provider mode, Latent Health):
  1. *Coverage verdict chip at the top of each result:* "No PA" / "PA or step" / "Not covered" /
     "Not in our data", glyph + word, never color alone (docs/runbooks/design.md). Surescripts and Epocrates
     both lead with this.
  2. *"Try first" ladder for step-therapy cells:* each rung a drug with its own status, preferred
     on top, instead of separate alternatives and barriers lists.
  3. *Pinned plans:* save 2–3 plans as chips under the picker (clinic payer mix) for one-tap
     switching. The remembered last pick (shipped) is step one.
  4. *One search box for "plan or drug"* (MMIT Coverage Search pattern), replacing the parked
     omni-search. Matters once a state has 10+ plans.
  5. *Tier chip with words* ("Tier 1 · lowest cost") wherever a numeric tier shows.
  6. *Price beside coverage, with an "as of" date and a "no price yet" state* (partly there).
  Skip: dashboards, accounts, PA status tracking (Cohere/CoverMyMeds), which need PHI and a server.
- **Next topics by 2026 PA signal** (Haiku research 2026-10-21; ISPOR 2026 claims poster ranks
  mental-health classes highest for utilization management): ADHD stimulants, statins/PCSK9,
  GLP-1 for obesity, CGRP migraine, buprenorphine ER (Sublocade/Brixadi), testosterone,
  lenacapavir PrEP. Order lives in `docs/daily-burndown.md`. x.com search gave thin signal
  (page-text extraction returns one post per search); payer bulletins and ISPOR are better sources.
- **Document a stable JSON API contract for EHR/CDS integration.** The formulary data is already
  static JSON served from GitHub Pages; formalizing a versioned schema doc (what fields are stable,
  what's guide-scoped vs. global) would let a clinic's engineering team pull this into their own
  EHR's clinical decision support without scraping the rendered HTML. **Impact: medium** (opens an
  integration path — audience is EHR/CDS developers, not the direct prescriber user). **Effort:
  low** (mostly documentation; data shape is already stable). **Cost: zero**.
- **PR #6 review nitpicks, deferred rather than blocking merge.** From the two-persona review
  (SW engineer + data reviewer) of the state/topic-picker split and NY/IL NSAID guides:
  - `Controls.tsx`'s state/topic segmented tablists omit `aria-controls` (unlike the existing class
    tabs, which set it to the result panel id) — minor a11y gap; there's arguably no single stable
    panel these two new tabs "control" the way class tabs do, so decide the right target before
    adding it.
  - Rapid double-arrow-key navigation on the state/topic tablist can land focus on a button that's
    mid-fetch-disabled; `.focus()` on a disabled element silently no-ops, dropping focus to
    `document.body`. Narrow today (most combos have no guide yet), will widen as more guides ship.
  - `onTabKeyDown`/`onStateKeyDown`/`onTopicKeyDown` in `Controls.tsx` are copy-pasted
    roving-tabindex logic, differing only in the array/getter/setter — worth one generic factory.
  - The `!activeGuideId` "Not covered yet" panel and the "No record for this payer/class" panel in
    `App.tsx` are two near-identical empty-state JSX blocks — worth one small `EmptyState`
    component (this is the second occurrence of the pattern, per the repo's own "build the helper
    the second time" rule).
  - `findGuideId` re-scans `guideOptions` (currently 6 entries) on every render — not worth a
    `useMemo` at this scale, revisit if the guide count grows a lot.
  - ~~Grouped `paRequired`/`alternatives` entries lose per-drug accountability~~ — **FIXED**: the
    codex bot caught this concretely (IL's original grouped entry misclassified Etodolac,
    Flurbiprofen, and Ketoprofen as PA-required when the PDL lists all three preferred); the
    `il-nsaids` cell now transcribes every PREFERRED/NON_PREFERRED line item individually. Keep this
    per-drug granularity for future guides instead of reverting to grouped entries.
  - Confirm whether Illinois's HFS PDL has an equivalent to NY's "PA required if 2+ concurrent
    NSAIDs" class-wide criterion (captured on NY's record as `preferredRestriction`) or genuinely
    lacks one — the `il-nsaids` cell currently has no `preferredRestriction` set.
  - **Persist the state/topic pick in the URL, not just a valid `?guide=` id** (codex bot, P3).
    Landing on an uncovered (state, topic) combo today only clears a stale `guide` param — it
    doesn't add a `state=`/`topic=` param, so reloading or sharing that URL lands on the default
    guide instead of reproducing the exact gap the user was looking at. Deliberately out of scope
    for the initial picker split (see the "Separate the state and prescription-type selectors"
    item); worth adding `state=`/`topic=` URL params once the gap-browsing use case matters enough.
- **Dosage/strength as a first-class field.** `PreferredAgent.strength` (and every cash-link rule
  in `cash.ts`) pins one representative strength per drug rather than letting a user pick the
  strength actually prescribed and see the sig/price/PA rule for that exact dose. This has bitten
  us twice this session: GoodRx's bare slug page defaults to whichever strength/form it picks
  first (already worked around per-rule via `goodRxParams` deep links — see the HRT-patch and
  ACE-inhibitor price fixes in `issues.md`), and insulin dosing is individualized enough that a
  single `sig` string can't represent it honestly. Some formularies also gate PA/quantity limits
  by strength (e.g. only the highest-dose SKU needs PA), which today's schema can't express at
  all. The VA diabetes guide (shipped 2026-07-02) makes this gap bigger: each cell pins one
  representative strength/sig for drugs whose dosing is inherently titrated (GLP-1 escalation
  schedules, individualized insulin units, metformin ramp-up), and the VA Medicaid PDL itself
  gates metformin differently *by strength* (500 mg PA'd, 1000 mg not) — exactly what this item
  exists to express. Add a strength dimension to `FormularyRecord`/`PreferredAgent` (or a `strengths[]` list of
  `{strength, sig, sigShort, plainSig, tier?, paRequired?}` variants) so a drug can carry more than
  one dose, and have cash-link resolution key off `(name, strength)` instead of name alone. Do
  this *after* — and folding in — the existing low-priority `goodRxParams` structured-fields item,
  since both touch the same "one drug, several dose variants" shape.
- **Recommended-dosage data is unsourced standard-of-care, not cited (flagged in the 2026-07-09
  validation run).** Every one of the 510 cells carries a `preferredAgent.strength` + `sig` +
  `sigShort` + `plainSig` (0 missing), so the *field* coverage is complete — but the values are
  first-line clinical dosing filled in by the gather agents, **not read off the payer source**. The
  formularies list drug names / coverage / PA only, never a dose, so the dose carries no
  `sourceId` of its own and `verification` on the cell speaks only to the preferred/PA
  determination (see the `ny-ace` `verificationNote`, which says this explicitly; 224/510 cells'
  notes already hedge the dose this way). Improvements, in priority order: (1) give the dose its
  own provenance — cite a clinical reference (FDA label / Lexicomp / AHFS) per drug and add a
  `dosageSourceIds` (or a `dosage.verified` flag) so a shown sig is traceable, not assumed;
  (2) capture titration / renal-adjustment / max-dose rather than a single representative string
  (GLP-1 escalation, insulin individualization, metformin ramp, renal-dosed ACE inhibitors) —
  overlaps the structured-`strengths[]` item above; (3) add an explicit "confirm dose against
  current labeling" disclaimer on any cell whose dose is un-cited. Do NOT let a future gather treat
  the standard-of-care dose as source-verified. Medium priority — the data is clinically reasonable
  today, this is about honesty of provenance and titration nuance.
- **PA appeal as a payer's own pre-filled PDF form.** The letter now downloads as a real PDF
  (`lib/letterPdf.ts`, jspdf@4.2.1 lazy-loaded on click, shipped 2026-07-01); what remains is
  filling a payer's *official* appeal-form PDF (some plans require their form, not a letter).
  Needs a per-payer PDF form template — jspdf can't fill AcroForms, so that phase wants pdf-lib
  instead (advisory-swept clean 2026-07-01 alongside jspdf). **2026-08-24 update: the AcroForm
  fill approach is now proven end-to-end by the PA-drafting research** (`docs/research/pa-drafting/` —
  captured forms, field maps, two filled drafts); whatever ships first between this and the
  PA-request drafter should establish the shared `pa-forms-registry.json` + pdf-lib plumbing
  the other reuses.
- **Dynamic per-medication PA generation — stacked per drug, dosage-aware.** (User ask,
  2026-08-24.) Beyond the Phase-1 single-template MVP: every `paRequired` drug in a guide gets
  its own draft generator, parameterized by the strength/quantity the prescriber selects (the
  existing per-cell `strength`/`sig` data seeds the defaults). For MA inhalers, dosage does not
  change which form or criteria apply (44/110/220 mcg share one checkbox), so the dropdown only
  rewrites Section D text — but verify that assumption per class before generalizing: it breaks
  where strength changes the criteria (e.g. GLP-1 titration steps, insulin concentrations).
  Registry shape already anticipates this (`docs/research/pa-drafting/README.md` §8 data model).
- **(medium) New candidate — perioperative/pre-post-surgery heart & lung medication management,
  starting with New York — asked by the user 2026-09-07, not yet scoped.** Distinct from every
  existing candidate on the cardiothoracic-expansion scorecard above (DOAC anticoagulants, PCSK9
  inhibitors): this is about the medications a surgical patient's cardiopulmonary status is managed
  on/around an operation, not a chronic outpatient class. No taxonomy decided yet — plausible
  sub-classes include perioperative beta-blockers (continuation vs. new-start, per ACC/AHA
  perioperative guidelines), statins for cardiac-risk reduction around surgery, DOAC/anticoagulant
  *bridging* protocols (distinct question from the `doac-anticoagulant` outpatient class above —
  this is about holding/restarting timing around a procedure, which may not even be a
  formulary/PA-restriction question the way this app's existing guides are shaped), and pre-op
  pulmonary optimization (bronchodilators/inhaled steroids, reusing the existing inhaler classes'
  taxonomy). Open questions before scoping: (1) does this fit the app's existing "formulary PA
  barrier + cash workaround" shape at all, or is perioperative medication management more of a
  clinical-protocol question than an insurance-coverage one — worth a research pass to check
  whether there's a real PA-friction story here before building anything; (2) if it does fit, which
  sub-class(es) to build first. Not started — no research, no payer work, no data gathered.
- **[Medium] Freshness re-check due for NY guides + oldest guides (surfaced 2026-09-24 web pass).**
  A search hit shows the NYRx Medicaid PDL (`newyork.fhsc.com/downloads/providers/NYRx_PDP_PDL.pdf`)
  now reads "Revised: September 14, 2026" — newer than the July 2026 revision the `ny-*` Medicaid
  cells were verified against. Diff the class rows for the 8 NY topics against the new revision
  (curl + keyword search, not a blind WebFetch on the PDF) before the next quarter. Separately, the
  oldest guides (`md-menopause`, `va-diabetes`, captured 2026-06-27) cross the 90-day threshold on
  2026-09-25 — next scheduled run should start there.

## Closed in the 2026-12-22 burndown

- **Generic-switch leftovers** (high; 2026-12-22). From [the audit](../generic-switch-audit.md):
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
  still need review. [Edits and evidence](../archive/review-corrections-2026-11-28.md).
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
  and two separately reviewed MA form ambiguities. Reproduction: [audit notes](../runbooks/data-audit.md).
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
  [the generated shortlist](../generated/priority-lists.md#top-10-fda-generic-approval-research-candidates).
  Confirm actual launch/supply, exact strength/form/route/device, current plan/BOGL preferences
  and state requirements; do not treat approval as immediate substitutability or savings.
  Add constipation/IBS-C as a research topic because Linzess has no current guide. Alternate
  brands or other-molecule switches require clinician review and separate sourced criteria.
  **Closed 2026-12-22:** *Closed 2026-12-22:* [docs/generic-switch-audit.md](../generic-switch-audit.md). Fixed: 11 picks naming an unsold anticoagulant generic, two brand-over-generic flags and four text errors. Januvia, Entresto and Linzess have no guide to audit.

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
  decisions: docs/research/pa-drafting/letter-quality-2026-12.md. Follow-ups below.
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
  reference names were mistaken for missing bytes. See docs/generated/source-registry.md; no re-fetch needed.
- **Route/indication errors from PR #38 — DONE 2026-11-28.** Removed topical erythromycin
  from AL oral antibiotics, Medpura cream from DC oral steroids, and ED-strength tadalafil
  from MA BPH. A dataset-wide sweep also removed a PAH-only Adcirca alternative from NC BPH.
  Retained valid oral products and plan barriers. Added semantic regression guards across all
  guides rather than inventory snapshots. Follow-up: two bumetanide oral-solution claims and
  periodontal-dose doxycycline in 32 infection alternatives are also corrected across 17
  jurisdictions, with valid doses/products retained. [Reviewed evidence and edits](../archive/review-corrections-2026-11-28.md).
- **Reviewed antibiotic source conflicts — DONE 2026-11-28.** Generic vancomycin solution
  is printed in both DC PDL columns; removed it from actionable alternative/PA lists and kept
  the conflict visible for exact-product confirmation. Preserved named brand barriers.
  MassHealth minocycline remains strength-specific; flagged the conflicting p.431 criteria.
  Split BCBSMA nitrofurantoin suspension from macrocrystal capsules. No source conflict was
  accepted as verified. [Evidence](../archive/review-corrections-2026-11-28.md).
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
  checks and fixture tests. [Actual ranked lists](../generated/priority-lists.md),
  [specification and rerun commands](../research/prescribing-priorities.md). No payer claims inferred.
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
  than being accepted. [Commands and exact gaps](../generated/source-registry.md).
  **MA continuation:** repaired the full MHDL alphabetic reader (5,325 rows, 69 pages);
  all five sources used by the new guides pass. Alabama PDL and Blue Advantage readers plus rotated Source+Rx extraction are also repaired.
  **Next by affected skipped checks (2026-11-30):** Virginia English PDL (1,447), Maryland
  Medicaid (1,071), TennCare (1,058), Wellcare Value Script (1,008), IBX Select (810), Illinois
  HFS (805). These are reader/source review priorities, not confirmed clinical errors;
  counts may overlap cited sources. Registry IDs and scope are recorded in data-sources.md.
  DC PDL and AmeriHealth readers now yield 1,963 / 5,264 rows; DC common-six has zero skipped checks. Kaiser MAS review now recovers all 1,841 rows, including those beside shaded headings. Shared UHC commercial reader repaired (2,637 rows, floor 2,000, ten states). Current full gate: 444/510 pass, 66 need work. All 198 reviewed sources (184 multirow plus 14 legitimate singleton pages) have explicit floors and routine cached regression checks. 79 one-row floors remain, including those 14 reviewed singletons; 65 row sources still lack a reviewed floor. CountyCare January/July now recover 1,887 / 1,871 rows (floors 1,510 / 1,497) with independent physical tier/flag counts. Highmark now reads all 127 result pages (2,788 rows); opaque notes and nonformulary coverage claims remain unresolved. Humana Premier Rx, five Anthem Select editions, Florida AHCA/Blue, Texas Performance and the Texas Medicaid main table now have physical-row readers and independently counted floors. NC Prime now recovers 2,444 rows, including all 124 conditional-ACA letter-tier rows, with a 1,956-row floor and independently matching indicator counts. Prime IL now recovers all 3,768 main-table rows with independently matching tiers/indicators (floor 3,015). Anthem CA now recovers all 2,195 rows (floor 1,756); MD Medicaid/Aetna reader gaps remain open (see data-sources.md). MD PDP has 1,912 clean rows, with appendices excluded.
  Two new archived label references explain the denominator change.
  [Plan §8](../archive/expansion-plan-2026-11.md). Added 2026-11-22.
- **CareFirst PDF extraction fallback — DONE 2026-11-28** (high; existing MD/DC audit blocker in
  issues.md). When pypdf parses no rows or its font/layout reader fails, use the already
  installed PyMuPDF reader for the explicit CareFirst Drug Name / Drug Tier / Requirements
  table. Read row boundaries from horizontal rules and columns from the headers; preserve
  wrapped names and notes, never use index page numbers as tiers. Verify with coordinate
  fixtures and a live CLI extraction: 3,968 rows on 175 table pages. DC common-six CareFirst:
  87/94 OK, 5 NOT_FOUND, 2 AMBIGUOUS, no mismatches or skips. Review the remaining 7 checks;
  keep the other DC payers' unaudited sources visible. [Reproduction](../runbooks/data-audit.md).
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
  docs/research/pa-drafting/letter-quality-2026-12.md. Original note: (2026-10-21; submission channel shipped for MA inhalers) Optional prescriber
  name/NPI/phone/fax saved in localStorage (never patient data), and per payer the PA intake
  (fax, portal, CoverMyMeds/Surescripts) so the output ends with "send to: …". MassHealth's
  routing table is already in `docs/research/pa-drafting/`. **Impact: medium-high. Effort: medium.**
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
  `docs/logs/RESUME-EXPANSION.md`.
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
  [.claude/workflows/formulary-gather.js](../../.claude/workflows/formulary-gather.js) — a reusable,
  checkpointed gather script (one agent per *payer*, covering all its assigned classes off a
  single fetch), chunked to the hard ≤2-concurrent cap, callable via
  `Workflow({scriptPath: ..., args: {stamp, state, today, payerTasks}})` for any future (state,
  topic) combo. [scripts/validate-coverage.mjs](../../scripts/validate-coverage.mjs)
  (`npm run validate-coverage`) reports the full national grid plus a payer-roster cross-check
  against `state-index.json`. **Gather per state across every remaining topic in one pass, not one
  gather per topic** (`docs/logs/agent-runs.md` lever #7) — proven across NY/MD/VA/MA/IL to cut token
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
    decided (`docs/logs/RESUME-EXPANSION.md`), gathered via `formulary-gather.js` across NY's existing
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
    34/357 → 35/357. See `docs/logs/RESUME-EXPANSION.md`'s ledger for full detail.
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
  - **UPDATE 2026-07-23 through 2026-07-26 — superseded, see `docs/logs/RESUME-EXPANSION.md`'s ledger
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
  `docs/logs/RESUME-EXPANSION.md`) — surfaced by a 2026-07-19 scheduled-run web-search sweep (research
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
    picked this one — `al-doac` shipped as the proof guide (see `docs/logs/RESUME-EXPANSION.md`), gated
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
    awaiting the user's review before *any* further scaling, per `docs/logs/RESUME-EXPANSION.md`'s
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
    per-guide ledger entries in `docs/logs/RESUME-EXPANSION.md` already named the root cause in passing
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

- **Check the three clopidogrel ICD-10 codes against the CMS order file** (high; 2026-11-29).
  `src/lib/icd10.ts` offers I25.10 and I73.9 for clopidogrel. I25.2 (old MI), Z86.73 (prior
  TIA/stroke) and Z95.5 (coronary stent) are the common real indications and are not offered,
  because their labels have not been checked against the FY2027 order file. Download
  `icd10cm-order-2027.txt` from cms.gov, confirm code and long description, then add them with
  the same test the other codes have.
  **Done 2026-12-23:** all five codes confirmed billable in `icd10cm_order_2027.txt`; I25.2, Z86.73 and
  Z95.5 added to `src/lib/icd10.ts` with a test. See data-sources.md.

- **Guidance links that no longer load, and two flagged sources — DONE 2026-12-24.** Dead or unreadable
  links were replaced with archived current documents, or dropped with the lines that rested on them;
  `antipsychotic-oral` no longer cites the long-acting injectable form.

