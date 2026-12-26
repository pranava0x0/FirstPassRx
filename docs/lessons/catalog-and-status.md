# Product keys, the four lookup views, and how status wording is read

Lessons from past work on FirstPassRx, moved here from CLAUDE.md on 2026-12-23. Append new ones at the end: one dated bullet each. Delete a bullet when a later one replaces it.

- **"By medication" groups a product by `productKey` (src/lib/medicationEntries.mjs), not exact wording
  (2026-11-22).** Dovato had ~30 spellings and the picker showed only Texas. The key is the product's
  words plus form/device tokens (~po, ~inj, ~td, ~vag, ~mdi, ~dpi, ~neb, ~er, ~dr); dosing notes in the
  " · strength" part never enter it, single letters stay (Humulin N ≠ R), and only HCl/sulfate are
  stripped (diclofenac sodium ≠ potassium). Merges the data justifies (bare brand, no-form spelling when
  the product has one form everywhere, branded salt spelling) live in the generated
  `medication-aliases.json`. A first cut that dropped the strength part merged Ozempic tablets with the
  pen and estradiol patch with the vaginal insert; `scripts/check-medication-catalog.mjs` (in npm test)
  now fails on any product × state without a plan card or any entry that mixes two forms.
- **The per-medication map counts a plan as one payer in one state.** A national PDP or UHC list
  that appears in 10 states is 10 plans; say so next to any "N of M plans" figure (the view does).
- **The `tier` field sometimes holds a finding, not a tier** ("Not on the PDL; ...", "Not listed
  ...", UHC's "E (may be excluded...)"). Anything that reads `tier` to decide what to tell a
  doctor must go through `coverageUnconfirmed()` in `src/lib/paRequest.ts`; the result card and
  the across-states view share it, and tests pin both. A "not listed, but considered preferred"
  tier is covered and must not match.
- **`verificationNote` is the audit trail, not reader copy, but its review entries often hold
  the correction.** Deleting every `[Sonnet check ...]`/`[Audit ...]` entry left UHC Kentucky's
  famotidine card saying "the pick is the suspension rather than the tablet" above a tablet pick.
  `readerNote()` (`src/lib/readerNote.ts`) keeps what an entry says ("Reviewed 2026-11-06: ...")
  and drops how the review ran: script paths, checkpoint names, `[Sig set ...]`. A model name is
  reworded ("Sonnet check" → "review"), never cut with its sentence: the sentence usually holds a
  caveat too. A dataset-wide test fails if a model name or raw tag reaches the page or a note
  empties out. Add a new tag shape there when a script starts writing one.
- **A barrier printed for named strengths belongs to those strengths (UAT-002).** The product key
  ignores strength, so "Compare plans" on metformin 500/850/1000 mg showed UHC's 625/750 mg
  exclusion. `productFindings()` now leaves a barrier off when the plan lists the asked strengths
  freely, and the reverse. It changed 234 of 43,411 lookups; none went empty. When a PA item is
  strength-specific, put the strengths in its `drug` text so this rule can see them.
- **Across states: a partly verified pick the plan lists counts as covered; the star needs every
  cell verified.** `partial` usually means the list omits a strength or form, not that coverage
  is in doubt. Only `example` records and `coverageUnconfirmed()` tiers are "unknown".
- **PA worksheets live in sessionStorage, prescriber details in localStorage (2026-12-14).**
  A draft holds clinical text about a patient, so it ends with the tab; the prescriber's name,
  NPI, phone and fax are the clinician's own and persist. Patient name, DOB and member ID are
  never fields: the letter keeps them as brackets. Tests must clear sessionStorage and call
  `resetPrescriberCache()` in `beforeEach`, or one test's draft leaks into the next.
- **Reusing a national payer in every new state skews anything that counts spellings (2026-12-22).**
  Each new state copies the UnitedHealthcare and Humana picks, so "most widely listed spelling"
  renamed the across-states entry for Dovato twice in one night and broke five tests each time.
  `split-formulary.mjs` now counts a spelling once per plan document (the payer's formulary URL) and
  prefers a spelling without a strength tail. Any count over records should ask whether it means
  records or documents.
- **A form word in one state's pick splits a brand in two.** Louisiana wrote "…tenofovir alafenamide
  tablet [Biktarvy]"; every other state left "tablet" out, so the bare-brand alias vanished and
  `?med=biktarvy` matched nothing. `brandAliases` now treats spellings that differ only by a missing
  form word as one product. If a MedicationMap test times out looking for a star, check the alias
  table before blaming load.
- **Catalog audit (2026-12-22): `node scripts/audit-medication-map.mjs` lists splits, merges, prose keys and
  odd names in "By medication"; it is a survey, so read the buckets, not an exit code.** A review of the
  first version found it had merged topical into oral/nasal products, IR into ER (Adderall, Ambien, Seroquel,
  Detrol), Brisdelle into paroxetine and naproxen sodium into naproxen, because the key dropped the words
  "ir", "immediate", "topical", "external" and every salt. Rules now: those words stay in the key; only
  HCl and sulfate are left out of a key (as on main); no other salt is, because venlafaxine besylate is not
  venlafaxine HCl and desvenlafaxine fumarate is not the succinate product. A molecule whose salt is optional
  everywhere is named in `SAME_PRODUCT_SALTS` (amlodipine besylate, and 28 one-salt drugs added later that day; a test fails if a second salt of any appears), never a rule over salts; a bare spelling joins the product's only `~` form, and that
  is all. `scripts/check-medication-catalog.mjs` reads route and release from each label's own words (not
  from the key, so a key rule cannot hide a merge) and fails on two routes or two releases in one entry;
  `catalogMerges.test.ts` pins named pairs. Compare a key change against the previous catalog before
  trusting it: old key → new keys must never split, and a new key must not join two molecules. Tablet and
  capsule are one `~po` bucket, so an entry's name is chosen from the labels naming the majority dose form.
  A restriction or tier opening "Not listed anywhere...", "Medical benefit...", "Carved out..." is
  unconfirmed, not preferred; one that also says "PA required"/"requires prior authorization" stays PA
  (`coverageUnconfirmed`, `statesPaRequired`), and a pick whose tier is "Not covered" is not covered
  (`coverageDenied`). An entry named with a strength filters the view to that strength, so a pick's
  "name · strength" label names its entry by the part before " · ". State top-drug links
  (`state-top-drugs.json`) are computed by split-formulary (`topDrugEntry`, not per render): the entry the most
  plans in that state list, only when at most 10% of the plans listing the molecule list it under another entry
  (atorvastatin and "atorvastatin calcium" compete as one molecule) and its name has no strength; metformin
  tablet and ER split the plans, so no link.
- **An `alternatives` note can state a barrier, and nothing stopped the UI from counting it as covered (2026-12-22).**
  About 1,150 of 31,519 alternatives say "Tier 2, PA required", "clinical criteria apply", "ST" or "trial and
  failure"; Across states counted each as covered with no PA. `alternativeBarrier(note)` in `src/lib/paRequest.ts`
  is the one reader (pa, step, nonformulary or none): the map status, the lookup finding, the plan's-pick line and By
  state all ask it. A note that says "no PA" outright wins, unless an age follows ("no PA under 21"). When a
  matcher is loosened or tightened, dump every distinct note it flags and every PA-worded note it does not, and
  read both lists: the first version had 150 false positives from "no PA, step or QL printed".
- **"Not preferred: PA required" was read as a negated clause, so 11 Medicaid picks showed as no barrier.**
  `affirmativeRestriction` drops "no/not/without ... PA" clauses; "not preferred/on/listed/printed" describes the
  listing and no longer negates, and a colon ends the clause. Old rule, harmless until a view summed it into
  "Same pick on every plan". A new view that aggregates an old status turns its rare misreads into headlines:
  review the aggregate lines against the records, not only the new code.
- **A pick behind a barrier beside a clean alternative usually means a class-wide rule the alternative's note
  does not repeat** (Texas Medicaid statins: duplicate-therapy PA on every statin, stated on the pick). By state
  says a product "clears every plan" only when every plan's own pick is clear, and "every plan" only when the
  topic's guide holds all of the state's plans (49 of 910 guides hold fewer); otherwise it gives the number read.
- **Tab build method that worked (2026-12-22):** a question list per user type first (`docs/research/pharmacy-questions.md`),
  then one agent per disjoint file set in its own worktree (Opus for the new lane and for product keys, Sonnet for
  additions), cherry-picked onto one branch, then two read-only Sonnet reviews: one running the new functions over
  the whole dataset and reading the output, one on UI, URL state and tests. The data-run review found both P1s;
  reading the diff would not have. About 250K tokens per build round, 260-360K per review.
- **"PA for some patients" has many wordings (2026-12-22).** "no PA at 6+ (PA under age 6)", "PA only
  for ages under 6", "(PA for more than two)", "no PA unless previously treated". A matcher change
  in `paRequest.ts` needs the before/after dump of every distinct alternative note (about 9,200), and
  both lists read: the changed ones and the age notes that still read as full or no PA.
- **A second PA mention in a note undoes a condition (2026-12-23).** `alternativeConditional` needs every
  PA-bearing clause to carry the condition, so "PA required unless X. Listed as needing PA (p. 62)." read
  as plain PA. A trailing "(Optimal Dose PA)" after "PA only above 1/day" read as a barrier the same way.
  Word the source note without "PA" and test the exact string. "IR"/"immediate" now leaves the product
  key when a tablet or capsule is named and no ER/DR is beside it (this narrows the catalog-audit entry
  above).
- **"until <date>" in a reader field goes wrong overnight.** `node scripts/expire-dated-notes.mjs --write`
  runs daily in the burndown; write such clauses as their own "; ..." segment so it can drop them.
- **A generic's reference brand is part of the product when the molecule has two (2026-12-23).**
  "(generic Adderall XR)" had taken Mydayis, and generic Duac had taken BenzaClin, Acanya and Onexton,
  so plans read covered for products needing PA. The catalog key change that passed its own audit still
  held 8 wrong joins: after any key change, compute with the status functions which entries give one
  plan both a covered row and a PA row from different old keys, and read every line.
- **Preferred status is a recorded fact, `planPreferred` on a PA item (2026-12-23).** Moving a drug from
  `alternatives` to `paRequired` drops it from `preferredAlternatives` unless its reason opens "Preferred".
  The word alone misleads: SAYS_NOT_PREFERRED misses "not a preferred product" and "off the preferred
  list", and "same restriction as the preferred pick" speaks of another drug. Read the note before flagging.
- **A minimum age is no barrier only when it equals the label's youngest (2026-12-23).** `src/data/label-min-ages.json`
  holds that age per product with a DailyMed quote, and `labelMinAge.data.test.ts` fails a barrier-free listing that
  starts later. Labels differ by form (tretinoin gel 10, cream 12) and between generics of one product (omeprazole
  capsule GERD: 1 month, 1 year or 2 years), so read the label and do not carry an age over.
- **A view that badges an alternative asks `alternativeRequest` in `paRequest.ts` (2026-12-24).** The lookup
  and map views read each alternative's note; the result card read only `paRequired` and showed 1,219
  alternatives with no badge or request. A new barrier pattern also moves two reviewed lists
  (`alternativeBarriers.reviewed.txt`, `barrierWordings.reviewed.txt`), so run all of `src/lib`.
- **A class rule never overrides a listing's outright "no PA", and a rule for some patients is a record
  flag (2026-12-24).** Where the plan's page shows the rule does cover the listing, take "no PA" out of its
  note. Concurrent-use, duplicate-therapy, age and day-supply rules need `preferredPaConditional` with
  `preferredPaRequired: false`, or every listing in the class reads "Class PA rule".

- **2026-12-25: Variant filters must reject explicit mismatches even without an exact row.** `productFindings` previously applied form and ratio/day-count filtering only if another row matched the request. Keep a single-listing negative fixture plus its matching positive control; multi-variant fixtures alone hide the fallback.
- **Collection completeness is distinct from a named listing (2026-12-25).** Explicitly capped
  records carry sourceCompleteness and stay partial. Missing products return unknown in the
  shared map/comparison reader; a supported named listing retains its own status. Never derive
  no-covered-agent from an unreconciled collection.
