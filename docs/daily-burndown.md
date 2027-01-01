# Daily burndown: the 5 PM run

A scheduled session runs this file every day at 17:00 local time in the **main checkout**
(not a worktree). Read it top to bottom, do one unit from the queue, and
append a line to `docs/logs/daily-burndown-ledger.md` before stopping. Created 2026-10-21.

Start a fresh session per batch from `backlog.md`, not one session through many compactions (context averaged over 260K tokens a call).

## Time box (hard)

- **20 minutes of wall-clock, total.** Note the start time in your first message.
- **At 15 minutes, stop starting new work.** Decide: can the unit in hand reach a green
  `npm test` + commit in the remaining 5? If yes, finish it. If no, write what's done to a
  scratch checkpoint (see "Checkpoints"), log the resume point in the ledger, and stop.
- Never leave the dataset (`src/data/formulary/`, assembled into `formulary.json`) half-merged. A guide merges whole or not at all
  (`validate()` count-floor: every payer × active class needs a cell).

## Model roles

| Role | Model | Use for | Concurrency |
|---|---|---|---|
| Coordinator | Opus (this session) | pick the unit, merge, test, commit, ledger | 1 |
| Search / extract | Haiku | payer discovery, reading one payer's document for N classes, trend checks | ≤4 at once (`.claude/agent-cap` = 4, set by the user 2026-10-21). Drop to 2 on the first "limiting requests" error |
| Cross-check | Sonnet | one adversarial pass over the merged cells before commit (drug/device sanity, BOGL device match, combo-drug traps; see `docs/lessons/gathering.md`) | 1 |

Inline beats an agent for anything under ~3 tool calls: a grep in `sources/`, one PDF page read.

## Token efficiency: why the queue is state-first

Almost all the cost of a guide is **finding, fetching, and reading each payer's formulary
document**. Extracting one more drug class from a document already open costs very little. A
payer's formulary or a state PDL is **one document for every drug class**.

So:

1. **Work state-major, payer-major.** One agent per payer document, extracting *every* topic
   still missing for that state in one read. Never one agent per (payer, class) cell. This is
   the shape `.claude/workflows/formulary-gather.js` already takes.
2. **Use the local source cache before the network.** `sources/` (committed, one file per sha256; ~0.5 GB on disk, 635
   files as of 2026-12-23) holds raw bytes for every cited URL; `sources/manifest.json`
   maps URL → file + sha256. A new topic for a state whose payers are already archived is
   `pypdf` text extraction + a grep on local files (`pdftotext` isn't installed on this machine;
   search brand names too, e.g. ELIQUIS, not just apixaban). No fetch, often no agent at all.
3. **Statewide Medicaid PDLs first.** One PDL covers FFS and (usually) every MCO in the
   state (NY, PA, TX, AL, CA, MA, VA, IL so far). Mining a 150-page PDL by section heading is
   cheap (`docs/lessons/gathering.md`, IL HFS note).
4. **A new topic is cheapest added state by state in states already covered**, because the
   payer roster and documents are known. A brand-new state costs roster discovery plus every
   payer fetch, so do it only when the queue's data items for covered states are done.

## Checkpoints

Gather output goes to `data-gathering/<stamp>/<payer>.json` in the main checkout (gitignored;
survives between runs because this run always uses the main checkout, not a worktree). The
ledger names the stamp so the next run resumes from disk instead of re-gathering.

## Every run, in order

1. `git fetch && git status`. If `main` is behind, `git pull --ff-only`. If there are
   uncommitted changes you didn't make, stop and log it; don't touch them.
2. **One rolling PR, never a new one per run** (user, 2026-10-21: "try not to have so many
   PRs"). `gh pr list --state open --author @me`. If any open PR from this work exists (a
   burndown PR or a manual follow-up branch), check out its branch, `git merge origin/main`,
   and keep stacking on it. Only when none is open: `git fetch && git checkout -B burndown/rolling origin/main`
   (`-B`: a merged rolling branch may still exist locally).
   **Merge it once it is more than 3 days old** (user, 2026-11-22). Before doing the queue item, if
   the open rolling PR's `createdAt` is more than 72 hours ago:
   `gh pr view <n> --json createdAt,mergeable,reviewDecision,statusCheckRollup`. Merge only if
   `mergeable` is MERGEABLE, every check passed, and no review requests changes; read any unresolved
   review comments (Codex bot included) and fix them first (at most ~3 rounds, then merge). Merge
   with `gh pr merge <n> --merge --delete-branch`, then
   `git fetch && git checkout -B burndown/rolling origin/main` for today's work. If a check fails or a reviewer requests
   changes, don't merge: fix it today or log why in the ledger. Never merge with `--admin`.
   After any pull, merge or branch switch run `npm run formulary:assemble`, and commit data as
   `git add src/data/formulary/` (a new state is a new file; `git commit -a` misses it and the push
   check refuses). A branch from before the per-state split conflicts on `src/data/formulary.json`
   (modify/delete). Bring its data over before resolving, never by taking the delete:
   `git show <branch>:src/data/formulary.json > /tmp/theirs.json`, merge `main`, re-run the gather's
   merge script or copy the changed guides into the assembled file, then `npm run formulary:save`.
3. **Every day, before the queue item:** `node scripts/expire-dated-notes.mjs --write`. It drops
   "until/through <date>" clauses whose date has passed, which the app would otherwise keep reading as
   today's PA status. If it changed anything: replay the derived files (`docs/formulary-files.md`),
   `npm test`, commit as `records:`. A line starting `EDIT BY HAND` is a note it could not shorten; fix
   it the same day. First due: 2027-01-01 (New Mexico).
4. Read the ledger; take the first unchecked queue item (or resume the in-flight one).
5. Do it. Commit at each green checkpoint.
6. Before stopping: `npm test`, `npm run data:split` if data changed,
   `npm run archive-sources` if new references were added, update the ledger.
7. Push to that one branch. Open a PR only if none exists (title `Daily burndown (rolling)`),
   otherwise update its description with today's ledger line. Don't merge a PR younger than 3
   days; older ones merge at the start of the next run (step 2). Disclose models in the PR body per `../CLAUDE.md` (no AI
   co-author trailers).

## One commit per kind of change

Reviewers go commit by commit and send each kind to the check that can judge it (user, 2026-12-22:
reduce test and review time). Put the kind first in the subject and do not mix kinds in one commit.

| Subject starts | What it holds | Review |
|---|---|---|
| `state:` | a state landing | `node scripts/audit-cells.mjs --state=XX` plus one reviewer |
| `topic:` | a new topic across states | audit-cells per state plus one reviewer |
| `records:` | corrections to existing records | the reviewer checks the flips in the digest against sources |
| `sigs:` | label-sig rows and their replay | a label fact-check of the changed rows only |
| `cash:` | price rules and snapshots | one reviewer over the rule hits that changed |
| `code:` | app and script behaviour | one reviewer that runs the functions over the dataset |
| `reader:` | `source_rows.py` and row floors | row counts and a few pages by eye |
| `docs:` | docs and backlog only | none |

Before review: `node scripts/review-digest.mjs --base=origin/main` goes in the PR body under
"What changed in the data" ([how](review-digest.md)), with the audit-cells summary line of each
touched state. No clinical reviewer when no record changed. During work, `npm run test:changed` runs
the tests a scoped change needs; it is not the ship gate, `npm test` and `check:push` are.

## Queue (top = next)

State pass, 2026-12-31: 39 jurisdictions have guides. Next in order: (1) land North Dakota once its
PDL is saved (`backlog.md`, "New states"); (2) browser-fetch SD and KS, decide how to model OK's
per-category tier pages; (3) ~~Nevada~~ landed 2026-12-31, row reader 2027-01-01; strip the QL/CC marks from its product names (`issues.md`) and review its flagged checks, then scout OR, RI, WY, MS (site timing out 2026-12-25), IA, MO, HI, NJ; (4) audit ID, MT, AK, WI, WV,
NE, ME against extracted rows. The loop and its prompts are in
`.claude/skills/formulary-data/SKILL.md` ("New-state loop").

Manual priority pass, 2026-12-01: common-six breadth remains complete across 18 jurisdictions.
PR #43 now repairs Virginia English PDL, Maryland Medicaid, TennCare, Wellcare Value Script,
IBX Select, Illinois HFS and Molina Illinois readers (28,679 physical rows). Source gate:
451/510 pass, 59 need work, four missing archives; 205 reviewed row sources replay cleanly,
with 58 remaining row sources outside the reviewed floor set. HFS form codes/conditional
policies still require review; extraction success is not clinical validation.

UI review fixes cover equivalent cream concentrations, discrete/ranged/grouped strengths,
shared concentration numerators, albuterol HFA sulfate/base doses, false PA actions from
column descriptions and unconfirmed conventions, and the mobile preferred-heading budget.
The 18-case budget matrix passes unchanged. Full suite: 5,850 application tests, 59 JavaScript
script fixtures and 82 Python tests. Production builds are byte-identical; offline prices,
45,218 own-listing strength checks and inventory validation pass. Detailed state findings
are committed in `docs/runbooks/data-audit.md`; no new states, clinical data edits or audit acceptances
were added during this Dec 1 run. No subagents ran.

First next unit: close a bounded remaining source reader (e.g. Excellus commercial/Medicare)
or curate exact HFS form/policy facts. Do not retry Aetna VA’s contradictory pinned JSON,
WA’s mixed-benefit workbook or the four missing-archive seams without new evidence. Then
review exact-source mismatches/ambiguities and the remaining UI cases (combination-dose
tuples, gated alternatives, staff UAT); prioritize these before further breadth. Ranked topic
gaps remain in `docs/generated/priority-lists.md`; do not re-gather common-six coverage.

Each item fits roughly one 20-minute run. Done items stay listed (struck) so the next run knows.
Every data item ends with label/sig application when relevant, then
`node scripts/audit-cells.mjs --state=XX`, exact-source review of flagged checks, reviewed
fixes and tests (see docs/runbooks/data-audit.md). Acceptances require the exact claim/source-fact
fingerprint and a justified review; do not blanket-accept remaining findings.

0. **Six common-drug topics, one state per run** (acid reflux, thyroid, oral steroids, antibiotics,
   BPH, loop diuretics; 17 classes; added 2026-11-06 from the CMS Part D top-20 list). Done: KY
   (68 cells, 60 verified), OH (2026-11-08, 68 cells, 58 verified), GA (2026-11-09, 85 cells, 77 verified), NC (2026-11-10, 68 cells, 60 verified), TN (2026-11-11, 68 cells, 63 verified), MI (2026-11-12, 68 cells, 64 verified), FL (2026-11-13, 68 cells, 63 verified), TX (2026-11-14, 51 cells, 43 verified), PA (2026-11-15, 51 cells, 47 verified), IL (2026-11-16, 136 cells, 126 verified), NY (2026-11-17, 85 cells, 72 verified), CA (2026-11-18, 51 cells, 49 verified), VA (2026-11-19, 136 cells, 63 verified; 4 MCOs copy the DMAS PDL, partial). WA (2026-11-20, 68 cells, 62 verified). MD (2026-11-21, 119 cells, 79 verified; Priority Partners copies the MD PDL, partial). AL (2026-11-22, 51 cells, 40 verified; audit done 2026-11-23, Medicaid + Blue Advantage SKIPPED; archived 2026-11-24). DC (2026-11-24, 68 cells, 47 verified). MA (2026-11-25, 85 cells, 79 verified; item 0 complete for all 17 states). Template: `data-gathering/ky-common6-2026-11-06/` in the main checkout
   (taxonomy.json, BRIEF.md, CHECK.md, research.md; copy the folder and change the payer sections).
   UHC and Humana PDP are national: export them from the KY guides instead of re-gathering, e.g.
   `node scripts/export-payer-checkpoint.mjs --payer=uhc-ky --as=<state's UHC id> --guides=ky-acid-reflux,ky-thyroid,ky-oral-steroids,ky-antibiotics,ky-bph,ky-loop-diuretics --out=<dir>/<id>.json --note="same national UHC PDL"`
   (same for `humana-premier-rx-pdp`). UHC's key says E = "may be excluded from coverage or subject to
   Prior Authorization in Connecticut, New Jersey and New York": the KY records call bare E
   nonformulary, so for NY remap those items to outcome "pa". One Haiku agent per remaining payer
   document (all 17 classes in one read), one Sonnet check per payer (CHECK.md), then
   `merge-gather --payers-from=<xx>-adhd`, `apply-label-sigs --topics=acid-reflux,thyroid,oral-steroids,antibiotics,bph,loop-diuretics`
   (rows exist for every expected pick), add the 6 guide ids to the order test, raise
   KNOWN_UNPRICED_GAP. Cash rules exist for every KY pick molecule. Order: OH, GA, NC, TN, MI, FL, TX,
   PA, IL, NY, CA, VA, WA, MD, AL, DC, MA. Criteria (item 2) for the brand-only products after each lands.
   **Audit before the Sonnet check** (added 2026-11-22): `scripts/audit-states.sh data-gathering/audit-<date> acid-reflux,thyroid,oral-steroids,antibiotics,bph,loop-diuretics XX`.
   The generic `pdlcols`/`tiered` layouts in `source_rows.py` now read most PDLs and tiered lists; until
   2026-11-22 every check in these states was SKIPPED. A state with more SKIPPED than OK checks is not
   verified: add a layout or log the source in issues.md.

1. **The 11 new topics in the other 16 states, one state per run** (antipsychotics, depression
   beyond SSRIs, eczema/psoriasis/acne, insomnia/anxiety, RA/psoriasis/IBD biologics, pain,
   testosterone, OAB, blood pressure beyond ACE, HIV, hepatitis C; 28 classes). Done: MA
   (2026-10-22, PR #23), NY, CA, TX and FL (2026-10-27), PA (2026-10-29), IL (2026-10-31), OH (2026-11-01), GA, NC, MI, VA, WA and TN (2026-11-02), MD, AL and DC (2026-11-02, late run). Item 1 is complete for all 17 states. Order: NY, CA, TX, FL, PA, IL, OH, GA, NC, MI, VA, WA, MD, TN, AL, DC.
   Method (MA run): taxonomy `data-gathering/ma-next11-2026-10-22/taxonomy{,-A,-B}.json`, task
   template `TASK.md`, check template `CHECK.md`, `combine.py` — copy the folder for the new
   state. Two Haiku agents per payer document (batch A 12 classes, batch B 16), one Sonnet check
   per payer, `node scripts/merge-gather.mjs --dir=... --state=XX --payers-from=<xx>-adhd`.
   Reuse UHC/Humana checkpoints across states (export-payer-checkpoint.mjs refuses source-state
   prose). Then label sigs, ICD-10 (DRUG_ICD10 needs entries for any new barrier drug in JAK,
   IL-17/23 and TNF — a test fails otherwise), cash rules for new picks, audit.
2. **PA criteria for the new topics, per state as each lands** (MA done: all 5 payers).
   `data-gathering/pa-criteria-2026-10-22/{BRIEF.md,targets.json}` → Haiku extract → Sonnet
   adjudicate (multi-indication drugs need one path per indication) → `apply-pa-criteria.mjs`.
3. **Run the deterministic audit on every other state's existing 12 topics, one state per run.**
   MA is clean (1,727 OK, 252 reviewed, 0 open, 35 skipped). Expect new PDF layouts to need a
   tweak in `scripts/source_rows.py` (see docs/runbooks/data-audit.md "adding a layout").
4. **PA approval criteria for the original topics' remaining Medicaid payers:** MI, GA, WA (Apple
   Health PA policy numbers are in the PDL sheet), TN done; NC public criteria are a 2024 DRAFT.
   Then commercial plans' policies.
5. **PA submission channels** for payers that print only "call the number on the ID card"
   (CareSource GA, Florida Blue, BCBS TN have no general pharmacy PA channel published). Verify
   with Sonnet before applying (`scripts/apply-pa-submission.mjs`); a wrong fax misroutes PHI.
6. **Cash prices.** Cost Plus is deterministic now: `npm run costplus` (audit + gap list),
   `npm run costplus -- --write` (refresh the snapshot the app reads). Run it after every merge
   and add `costPlusPath` for each ADD line whose form matches. **Then the alternatives long tail** (`KNOWN_UNPRICED_GAP` 1547). GoodRx needs the
   user's Chrome (the in-app browser is blocked); extract only the price with javascript_tool and
   print `location.pathname` to catch redirects. Cost Plus via browser if curl 403s.
7. **Stale sources** (issues.md): Meridian (Dec 2024) and BCBS Community IL (May 2025) lists;
   Cigna MD's URL now serves the 2027 list (re-add Cigna to the MD new-topic guides on
   2027-01-01); Aetna IL reissued; BCBS MA SSRI 404; 6 MassHealth tables drifted. The audit's
   accepted list re-flags checks when a source row changes — re-run it after any reissue.
8. **Partial → verified upgrades:** `il-osteoporosis` (13 partial), `ny-osteoporosis` (6),
   `ny-menopause` (5 example).
9. **New states** (18 of 51 covered). Plan, waves and per-state cost: `docs/archive/expansion-plan-2026-11.md`
   §1-2 (build the QHP and Part D PUF fetchers first; then wave A: MN, LA, IN, MS, SC, ND, AR, WY, AK,
   VT, KS, MO, ID, MT; IA after 2026-12-01). Earlier note: ~~KY~~ done 2026-11-03 (all 23 topics, one gather dir:
   taxonomy-{old8,new4,A,B}.json + BRIEF/CHECK/combine.py in `data-gathering/ky-all-2026-11-03/`, a
   template for the next state). Next by Medicaid enrollment AZ, NJ (per-MCO lists, expensive), IN,
   LA, MN, MO, OR, CO, WI; SC and NV also have single PDLs.
10. ~~TX: 7 missing topics~~ — done 2026-10-21. ~~ADHD / cholesterol / weight / migraine in every
   state~~ — done 2026-10-21.

## Ledger

Append one line per run to `docs/logs/daily-burndown-ledger.md`. Read its last five lines at the start of a run (`tail -5`), not the whole file.
