# Gathering, merging and reviewing records

Lessons from past work on FirstPassRx, moved here from CLAUDE.md on 2026-12-23. Append new ones at the end: one dated bullet each. Delete a bullet when a later one replaces it.

- **State Medicaid MCO rosters churn — verify the current list before building a payer set, don't
  trust memory/training data.** Molina exited Virginia Medicaid mid-2025; a plan named "VA Premier"
  doesn't exist. One `WebSearch` for "<state> Medicaid managed care organizations <year>" before
  scaffolding a new guide's payer list is cheap insurance against citing a defunct or wrong plan.
  Same instinct applies to commercial-plan rebrands (Amerigroup → Wellpoint happened in 6 specific
  states, not nationwide — check the state list, don't assume a rebrand is universal).
- **Check `src/data/state-index.json` before spawning a payer-metadata discovery phase for any
  state.** It already holds pre-vetted formulary URLs, PBMs, and market-segment info for several
  states (populated by an earlier `state-formulary-index` run) — the VA/NY workflow above launched
  a full payer-metadata-gather phase without checking this first, burning agents to re-discover
  data that was already sitting in the repo. Grep it first; only spawn discovery for states/payers
  actually missing from it.
- **`data-gathering/<stamp>/` checkpoints do not survive between sessions — they're gitignored and
  live only in that session's worktree.** A later session picking up "resume from the checkpoint"
  language in `backlog.md`/`issues.md` found the entire `data-gathering/va-diabetes-2026-07-01/`
  and `data-gathering/ny-ace-2026-07-01/` directories simply gone (the worktree that wrote them had
  been cleaned up). The checkpoint-then-return pattern only protects against *that session's*
  connection drop, not against the directory outliving the session. Don't treat an unmerged
  checkpoint as durable state referenced from committed docs across sessions — either merge it into
  `formulary.json` promptly, or note in the backlog that the checkpoint may need re-gathering from
  scratch next time, not "resume from disk." **Before concluding a referenced checkpoint is gone,
  check the main checkout's `data-gathering/` directory, not just the current worktree's.** A
  2026-08-05 session started in a fresh worktree, found `data-gathering/pa-all-topics-2026-07-25/`
  missing there, and initially assumed it needed a full re-gather — but the original 2026-07-25
  gather had run directly against the main checkout (not a
  worktree), so all 68 checkpoint files were still sitting there untouched. `git worktree list` +
  `ls <main-checkout>/data-gathering/` costs nothing and can turn a "re-gather from scratch" task
  back into a free recovery.
- **Enforce the hard 2-concurrent-agent cap *inside* a Workflow script by chunking, not by trusting
  the workflow's own concurrency cap.** `parallel()`/`pipeline()` run up to `min(16, cores-2)`
  agents at once by default — well above this project's hard limit. To actually get ≤2 concurrent,
  loop over the item list in chunks of 2 and `await parallel(chunk...)` per chunk (a plain `for`
  loop with a sliced array), rather than calling `parallel()`/`pipeline()` once over the full list.
- **A brand-new state (no `state-index.json` entry, no existing guide) needs its Medicaid
  administrator/PDL identity discovered from scratch via live search — never assume the agency name
  from training data.** Illinois HFS's PDL and pharmacy-benefit structure (administered directly, no
  contracted PBM) was confirmed by search + a live fetch of the actual `illinois.gov` PDL PDF before
  citing anything, per the existing state-Medicaid-roster-churn rule above. Same instinct, now
  proven for a state with zero prior footprint in this repo, not just a payer-roster refresh.
- **`.claude/workflows/formulary-gather.js` is the reusable gather script for any future (state,
  topic) expansion** — parameterized by `{stamp, state, today, payerTasks}` where each payerTask
  carries one payer plus its full list of assigned classes (one agent per payer, one fetch,
  every assigned class covered from it — never one agent per (payer, class) cell, which
  re-fetches the same source N times; see `docs/logs/agent-runs.md` cost lever #1 and the 2026-07-06
  row for the confirmed incident this shape fixes). Chunks agent calls to the hard ≤2-concurrent
  cap itself, so it's safe to invoke directly without re-deriving the chunking logic. `npm run
  validate-coverage` reports the full national (state × topic) grid plus a payer-roster cross-check against
  `state-index.json` — run it before scoping any new gather batch instead of hand-counting gaps.
- **A payer's own PDL wording style — not the state — determines whether a "non-preferred" hit is a
  genuine PA barrier (reword) or a real cost-tier-only item (reclassify to `alternatives`).** Every
  Medicaid MCO's binary Preferred/Non-Preferred PDL seen across NY/MD/VA/MA/IL gathers is the
  reword case (being "non-preferred" **is** the PA trigger under these payers' own process). The
  IL gather was the first to also hit the inverse for real: `bcbs-illinois-commercial`, an actual
  multi-tier **commercial** Marketplace plan (not Medicaid), had "Tier 3/4, non-preferred" items
  with no PA/step criteria stated anywhere in the source — these are genuinely just costlier-but-
  covered and belong in `alternatives`, not `paRequired`. Check the payer's *document structure*
  (binary PDL vs. real tiered cost-sharing) each time, not an assumption carried over from the
  last payer in the same batch.
- **A BOGL (`boglActive:true`) requires the generic to be AB-substitutable for the EXACT preferred
  product/device — not just "a generic of the same molecule exists somewhere."** The 2026-07-11 VA
  sweep flipped the four `va-inhalers` `lama` cells to BOGL because a generic tiotropium exists — but
  the preferred agent is **Spiriva Respimat** (a soft-mist inhaler with NO AB-rated generic), while the
  only generic tiotropium is a **HandiHaler dry-powder capsule**: a different, non-interchangeable
  device a pharmacist can never substitute at the counter, so DAW accomplishes nothing. Code review
  (device-nuance angle) caught it; reverted all four to `genericAvailable:false, boglActive:false`.
  Contrast the *clean* same-device BOGLs that stuck the same day: Symbicort MDI→generic
  budesonide-formoterol (Breyna, same MDI), Advair Diskus→Wixela (same DPI), Spiriva **HandiHaler**
  capsule→generic tiotropium capsule (same capsule) — all AB-rated to the exact preferred product.
  Rule: before setting `boglActive`, confirm the generic shares the preferred agent's **dosage form +
  delivery device**, not merely its INN. Soft-mist (Respimat), Ellipta/Breo, and other proprietary
  devices usually have *no* generic even when the molecule does — leave those `genericAvailable:false`.
- **A new topic's gather can't blindly reuse a prior topic's payer roster metadata (`formularyUrl`/
  `formularyId`) — verify each payer's document is actually shared across topics before copying.**
  When scaffolding `ma-osteoporosis` from `ma-ssris`'s 5-payer roster (2026-07-21), 4 of 5 MA payers
  publish one PDF covering every drug class (safe to reuse `formularyUrl` verbatim), but MassHealth's
  MHDL splits every drug class into its own numbered table (`pubtheradetail.do?id=23` = respiratory
  agents, `id=49` = osteoporosis) — the gather agent caught the mismatch itself via WebSearch and
  cited the right table, but the *payer object's* UI-facing `formularyUrl`/`formularyId` still needed
  a manual post-merge fix since the merge script had copied it from the SSRI guide unchanged. Fix
  applied to the reusable merge script: sync `payer.formularyUrl` to whatever the checkpoint's own
  `primarySource.url` actually says, every time, rather than trusting the source guide's copy.
- **2026-10-21: the user raised the cap for Haiku search/extract agents to 4 concurrent** ("for
  the search, you can do them in batches of four"), with Sonnet for cross-checks and Opus
  coordinating. The ≤2 rule above still applies to anything else, and drop back to 2 on the
  first "temporarily limiting requests" error. The daily 5 PM run follows
  `docs/daily-burndown.md`, which encodes this.
- **State-first gathers (2026-10-21): one Haiku agent per payer document, all classes in one read,
  then ONE Sonnet pass per state that edits the checkpoint files in place.** ~16–19K tokens per cell
  vs 120K+ for single-class gathers, and the Sonnet pass caught a real error in every state (a
  shifted-fields MD Medicaid file, Evekeo picked as "preferred", absence read as exclusion on lists
  that don't claim completeness). Reuse a checkpoint for a payer on the same document (national UHC
  PDL across states, Medicaid MCOs on a statewide PDL, a national PDP) but copy it only AFTER the
  Sonnet pass. Shared brief + taxonomy live in `data-gathering/new4/`; merge with
  `scripts/merge-gather.mjs`.
- **Correction (2026-10-21): "Ozempic tablets" (oral semaglutide 1.5 / 4 / 9 mg) is a real 2026
  product.** The earlier note in this file (IL gather) called an "OZEMPIC TABS" PDL line a table
  artifact because Ozempic had no tablet at the time; by October 2026 it appears in the DC PDL,
  Florida Blue, Molina IL and IL HFS lists, and GoodRx's Ozempic page defaults to the tablet (see the
  GoodRx note above). Treat it as a diabetes GLP-1 (never as weight-loss coverage). Re-check
  "doesn't exist" drug-fact rules against current sources before telling agents to reject a line.
- **Copy-ready sigs come from one reviewed label table, not from gather agents.** Agents wrote
  "standard label dosing" that was often a single fixed dose (10 mg zolpidem for women, 900 mg/day
  gabapentin with no titration, Risperdal Consta without the 3-week oral overlap, aripiprazole 5 mg
  for schizophrenia). `node scripts/apply-label-sigs.mjs --state=XX --topics=...` applies
  scripts/data/label-sigs.json (first match wins; optional strength regex; unmatched listed).
  Name a pick precisely ("...extended-release (XL)") — a bare or "XL/SR-type" name matched the
  wrong formulation's row twice in one review.
- **Gather agents file a class's "alternatives only" drug as the pick, and a Sonnet check can miss
  it (2026-10-27).** Two of three CA payers picked buspirone for the benzodiazepine class, whose
  description lists buspirone only as an alternative; the Medi-Cal Sonnet check passed it. Put "the
  pick must belong to its class (taxonomy says which drugs are alternatives only)" in every gather
  and check prompt, and print every merged pick (inn | strength) for one Opus pass before commit.
- **A class missing from a Medicaid PDL is not an uncovered class.** TX Medicaid's PDL "holds a
  subset of the formulary"; a Haiku agent set `noCoveredAgent` on thiazides because no single agent
  was on the PDL. Non-PDL classes are covered on the state formulary: pick the standard generic,
  mark partial, say "not a PDL class".
- **Name the form in the pick's INN when the strength reveals it** ("Tacrolimus ointment",
  "Bupropion HCl XL", "Aripiprazole (long-acting injectable, monthly)"). Cash lookups key on the
  INN alone, so a bare "Aripiprazole" on an LAI cell showed 30 oral tablets' price (review, PR #25).
- **Label-sig rules: same strength can mean different labels.** Clindamycin/BPO 1%/5% is once daily
  as Duac and twice daily as BenzaClin; a sig rule can't tell them apart, so the sig names both.
  Run a Sonnet fact-check with web search over every new sig rule — on 2026-10-27 it found 3 wrong
  sigs and 7 regexes that would hand one product another's directions (Triumeq, Tenoretic, Lyrica
  CR, Aveed, Aplenzin, Otezla XR).
- **PA criteria: extract a national document once, then copy.** Humana's Part D criteria (one
  extraction from the GA guides) filled 240 items across 6 states with `apply-pa-criteria
  --all-states`; UHC's national commercial PDL needed re-keying instead, because each state gives
  UHC its own payer id (`uhc-ga`, `uhc-nc`, `ny-uhc-commercial`, ...). `build-pa-targets.mjs
  --summary` ranks payers by drugs still missing criteria — start with the multi-state ones.
  Coverage of published criteria varies a lot by state: OH/NC/PA Medicaid print criteria for
  nearly every class, TX/NY only for PDL classes with clinical edits, IL HFS for 2 of 11 newer
  classes. An agent's "0 sets" for a class usually means the state publishes none, not a miss.
- **A label-sig regex with a literal space misses the parenthesised INN form.** `nitrofurantoin mono`
  never matched "Nitrofurantoin (monohydrate/macrocrystals capsule)", so those cells kept the agent's
  "5 days (label)". Use `\W+` between words in `label-sigs.json` rows, and re-run
  `apply-label-sigs --dry-run` to see unmatched picks after any rule edit.
- **"VA" is the State of Virginia here, never the U.S. Department of Veterans Affairs (user, 2026-11-22).**
  Spell "Virginia" out in labels, payer names and UI copy (a test enforces it for guides and payers).
  The Veterans Affairs National Formulary is a separate federal payer FirstPassRx does not cover; cite
  VA/DoD guidelines only as "U.S. Department of Veterans Affairs" evidence.
- **`validate()` rejects a `paRequired` reason containing "non-preferred" or "higher tier".** Say
  what the plan requires ("needs prior authorization under the PDL, p.3") and cite the page.
- **New state, start to finish (2026-12-22): `scaffold-state-gather.mjs` → 5 Haiku batches → 2 Sonnet
  reviews → `land-state.mjs`.** Add the state's PDL to `scripts/data/gather/state-sources.json`,
  download it, scaffold, launch one Haiku agent per batch (old8, new4pc, A, B, common6) with a
  one-line prompt pointing at the generated BRIEF.md, then two Sonnet reviews (old8+new4pc;
  A+B+common6) pointing at CHECK.md plus the gatherers' flagged points. Measured: a batch is 3-5 min
  and 170-230K tokens, a review 4-5 min and 190-250K, `npm test` 25 s. A state lands in about 30
  agent-minutes, so the limit is how fast sources are found, not the agents.
- **The landing found four things a clean checkpoint validation did not (Indiana).** (1) `validate()`
  rejects `boglActive` without `preferredAgent.genericAvailable` (land-state now sets it). (2) A
  "verified" note that says "a human should confirm" fails a dataset test: open questions go in the
  agent's report, or the cell is partial. (3) H. pylori kits (Voquezna Triple/Dual Pak) filed as
  acid-reflux alternatives fail a test. (4) Picks spelled differently from the sig table keep the
  gatherer's sig; `align-gather-picks.mjs` renames the known ones. If a later step fails after the
  merge, re-run with `--derived-only` (a second merge is a no-op: guide ids are never overwritten).
- **Kentucky is the export source for the two national payers, and its prose names Kentucky.**
  `scaffold-state-gather.mjs` exports with `--allow-state-text` and rewrites "Kentucky"/"KY" in the
  prose fields; it refuses CT, NJ and NY, where UHC's "E" code means something else.
- **State PA law lives in `src/data/pa-state-rules.json`, built from `scripts/data/pa-law/*.json`.**
  `npm run pa-rules:check` runs in pretest; `npm run pa-rules:live` re-opens every cited statute and
  looks for the recorded quote (PDFs through PyMuPDF). Only entries with a citation, URL and quote
  count as verified; the builder downgrades the rest. Legislature sites that block scripts (CA, NY:
  403; CT, IL: TLS chain) report BLOCKED, which is not a failed quote.
- **"Not a PDL class; covered on the state formulary" is for old generics only.** A brand with no
  generic that a PDL leaves out (vonoprazan, Prolia), weight-loss drugs, and BPH tadalafil printed
  only as a pulmonary-hypertension product are "Not listed on PDL; coverage is not confirmed".
  `align-gather-picks.mjs` applies this when a state lands.
- **A gather agent that sees `git status` change will report it as its own accident.** Two agents
  warned that tracked files had changed while the coordinator was landing another state. Tell
  agents in the prompt that another process is merging, and check the diff touches only the
  landing state's guides before committing (compare parsed guides against HEAD).
- **A PDL that prints no PA rule needs one official sentence, and the sentence may not say PA.**
  Alaska's page asks for "a prescriber's documentation of medical necessity" for an off-list drug;
  Montana's rule is in the administrative code, not the PDL; Arkansas's is in a pharmacy policy the
  PDL links. Quote it in the checkpoint `notes` and in the commit; without one the cells stay partial.
- **A formulary printing a generic does not mean it is sold.** Lists carry rivaroxaban 20 mg and
  apixaban lines though pharmacies buy neither; `genericAvailable` then told the card "a generic is
  fine". Check CMS's NADAC file for the exact strength before setting it
  (`docs/generic-switch-audit.md`).
- **`merge-gather.mjs` labels a guide from the state code**; Virginia is now spelled out there.
  A new label path needs the same.
- **`land-state.mjs --dry-run` does not combine the batch files (2026-12-23),** so it reports every
  cell missing. Run `combine.py <payer>` first, or skip the dry run.
- **When one entity's source document backs multiple *future* deliverables, gather everything you'll need from it in one pass — not once per deliverable.** Measured directly: the per-entity cost of a messy source (a government/payer PDF that needs a curl-fallback + a from-scratch extraction script) is dominated by the fetch-and-parse step, not by how much you read out of it once open — two same-project gathers pulling 1 vs. 4 categories out of the same class of document cost nearly identical tokens per entity (87K vs. 81K). If a later task will need 3 more categories from that same source, gather all of them in this pass; building 3 separate future fan-outs each re-pays the fetch cost for a document you've already opened. Applies whenever "one big document, many small deliverables" is the shape — not just formulary PDFs.
- **Never run more than 2 concurrent agents without asking first — this overrides "fan out for breadth" above.** A `pipeline(10 payers, ...) → parallel(4 classes)` shape (~55 agents) and a similarly-shaped ~30-agent run both hit heavy "Server is temporarily limiting requests" failures in one session (~85% of agents failed); the per-workflow concurrency cap doesn't prevent this. Confirm scale with the user before launching anything wider than 2 concurrent, even under a standing "don't stop to ask, just decide" instruction — this is the one exception. If real breadth is needed, run small batches (≤2 at a time) sequentially instead of one wide fan-out. See `docs/logs/agent-runs.md` and [CLAUDE.md](../../CLAUDE.md)'s scar-tissue section for the incident.
  - **Enforce this *inside* a Workflow script by chunking, not by trusting the tool's own cap.** `parallel()`/`pipeline()` default to `min(16, cores-2)` concurrent — well above 2. To get an actual ≤2-at-a-time run, loop over the item list in slices of 2 and `await parallel(chunk...)` per slice (a plain `for` loop over a sliced array), instead of calling `parallel()`/`pipeline()` once over the full list. A follow-up VA-diabetes re-gather this session used this pattern (8 payers, 4 sequential chunks of 2) with zero rate-limit failures, vs. the earlier 55-agent one-shot fan-out that failed ~85% of the time.
- **Agents write to disk, return a summary — non-negotiable.** Subagents are isolated per spawn, so research an agent doesn't write is *irrecoverable* once it returns. Require it to Write JSON to `data/research/`, verify the file landed, and return just path + count + 2–3 surprises (~100 tokens); embedded JSON blobs bloat the orchestrator and aren't auditable. An **"export the prior agent's data" task is a smell** — a fresh agent never had it either, so you only re-research from scratch (one case wasted ~180K tokens; ~40% of research tokens go to this). The bug is upstream: the original prompt didn't write. Agents return *candidates*; integration, cross-record linking, and commits happen in the main session.
  - **That disk checkpoint is only durable for *this* run, not across sessions.** A checkpoint dir under a gitignored path (e.g. `data-gathering/<stamp>/`) lives in the session's worktree — if that worktree gets cleaned up, the checkpoints are gone even though `backlog.md`/`issues.md` still describe them as "resume from disk." A later session in this repo found two such directories referenced by name in the backlog completely absent. Don't treat an unmerged checkpoint as long-term storage: merge it into the real data file promptly, or explicitly note in the backlog that a next run may need to re-gather from scratch rather than implying a free resume.
- **The Workflow tool needs the same disk discipline — its returns are in-band.** `agent({schema})` hands the result back through the response stream, not to a file, so a mid-response drop (`API Error: connection closed mid-response`) loses that agent's work entirely (seen: a `research:biologics` agent died and its sources were gone). Have each gathering agent `Write` a checkpoint (`data-gathering/<stamp>/<key>.json`) as its **final step before returning**; on any failure read the checkpoints rather than the run's return value, and resume by `runId` so only the missing agents re-run. A workflow that took 21m and 711K tokens is one connection blip from losing it all otherwise.
- **Research agents (as opposed to data-gathering agents) should checkpoint their notes into a COMMITTED `docs/` path, not a gitignored scratch dir.** The 2026-08-24 PA-drafting landscape agents wrote incrementally to `docs/research/pa-drafting/notes/*.md` — files that git preserves past the worktree's lifetime — which removes the entire class of "checkpoint referenced by the backlog no longer exists" failures documented above for `data-gathering/<stamp>/`. Gathered *data* still goes through the merge-into-`formulary.json` pipeline; research *prose with citations* should be born committed.
- **Bulk-archiving third-party content (scraped pages, downloaded documents) can carry live credentials that don't belong to you or the user — scan contents, not just reachability/size, before committing.** A session that switched a formulary-PDF archive from gitignored to committed staged 214 third-party pages verbatim; one embedded a live Mapbox API key in a map widget's HTML, caught by GitHub's push protection only after the commit was already made (never pushed — see the repo's `issues.md` for the full incident). The mental-model gap: "these are formulary documents" (the data being extracted) doesn't generalize to "these are arbitrary web pages that can embed anything a map/analytics/translation widget needs" (everything else riding along in the same bytes). A one-time manual grep isn't a structural fix either — re-scanning with an actual pattern-matching pass (not eyeballing a 500MB diff) found 3 more live keys the first grep missed. If a task involves archiving fetched web content verbatim, build an automated secret scan into the fetch/save path itself (see `scripts/archive-sources.mjs`'s `redactSecrets()`), not a step to remember before each commit.
- **A reference keeps its id when a newer copy of the same URL is archived under another one (2026-12-23).** The constipation guide's pages for the District, Washington, Tennessee and Anthem Virginia were right and the reference pointed at the older copy. Cite the id of the edition you read; before calling a page wrong, check every archived copy under that URL.
- **Sentara Community prints "PA; PA for age …" for prior authorization at every age plus an age rule (2026-12-23).** An age rule alone prints without the first "PA".
- **Nebraska's rule says preferred drugs need no prior authorization (2026-12-23).** 471 NAC 16-009.03(A), archived as `ne-nac-471-16-2021`; some carry claim limits, so a "CL" pick whose criteria are only a dose or sex limit needs no request. A diagnosis requirement is not settled by it, and a class with its own PA form overrides it.
- **Virginia managed-care plans use the fee-for-service authorization criteria for PDL drugs (2026-12-23).** DMAS Pharmacy Manual Chapter IV, PDF p.12 (printed page 9): "Medicaid MCO plans are required to use the same service authorization criteria as the FFS program for drugs on the PDL, methods of submitting service authorizations may vary." Where the PDL prints an authorization or step and the plan's list prints none, the status follows the PDL, in open and closed classes. A diagnosis-only criterion is no request. A stricter plan edit stays as the plan prints it, and a drug the PDL does not print follows the plan. The same page says the PDL does not apply to FAMIS. Cite PDF pages.
- **`stepTherapy` is prose; no status is read from it.** (2026-12-23) A step or PA that binds the pick goes in
  `preferredPaRequired`/`preferredPaConditional` and the restriction; one that binds a listing goes in its note.
  A class condition (New York Medicaid ADHD: PA under an age, or with an opioid) binds every preferred agent.
  Of 467 records with step text and a barrier-free pick, only those three bound it.

- **2026-12-25: Never cap source collection by row count.** The gather template’s 15-row limit omitted an explicitly listed Nalfon exception row. Reconcile independent source row keys against canonical and generated output, record reasoned exclusions, and keep unresolved class collections partial. Matching emitted claims alone cannot prove completeness; see scripts/source-completeness.mjs and docs/data-integrity/.
