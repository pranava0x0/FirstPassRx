# Test maintenance and file associations

Reviewed 2026-11-28. The full app suite has 5,555 tests before these changes; most come from
ten invariants exercised across 522 real guides. Those protect different records and should stay.
Reducing the test count is not the goal; reducing duplicated expectations and daily churn is.

## Changed

- Removed the 522-ID handwritten order expectation. The canonical data owns the order; the test
  now checks generated-index parity and unique IDs. `check:inventory` compares guide, payer,
  class and record identities to a Git revision, so a deleted guide cannot hide behind an added
  one or a same-sized array. No expected-ID list needs editing when a guide is added.
- Missing named fixture guides throw immediately; they no longer fall back to the first guide
  and accidentally test unrelated data.
- Replaced the aggregate cash-gap ceiling with `scripts/data/cash-gaps.json`, an exact ledger
  shared by the CLI and test. New names fail even when another gap closes. Resolved names must
  be pruned. Examples, future classes and no-covered-agent placeholder picks are excluded;
  available alternatives remain included. The ledger does not establish a product or price.
- A repeated full-suite timing failure exposed a real late-load URL write after App unmounted;
  a deferred-promise regression now covers cancellation. The medication-map UI fixture loads
  only Virginia while its library suite retains all-state coverage. No timeouts were increased.
- SEO last-modified dates derive from source/review dates. Previously an unchanged checkout
  failed `npm test` after midnight because the generator used the wall clock. A regression runs
  its check under a simulated 2099 date.
- `npm run test:changed -- --dry-run` shows file-to-test associations. Omit `--dry-run` to run.
  Default: tracked changes versus HEAD plus untracked files. `--base=origin/main` includes the
  branch changes. Explicit paths override discovery, e.g.
  `npm run test:changed -- src/lib/cash.ts src/components/PrescribeOptions.tsx`.

The fast runner selects affected consumers, not just the same-basename test; the table below says
which paths are scoped. It is never a ship gate.
Script changes select script fixtures and applicable drift checks. Docs-only changes select no
tests. New associations belong in `scripts/test-plan.mjs` with a fixture proving the selection.
This is conservative assistance; `npm test` is still the final gate.

## What `test:changed` runs

| Changed path | Plan |
|---|---|
| `src/data/formulary/<ST>.json` | Assemble; split `--check`, inventory, medication catalog, priorities, top drugs, SEO and source-registry checks; every test file that imports the formulary. No typecheck. The two per-state tests build only the changed states |
| `src/data/generated/**` | Assemble and split `--check` |
| `src/data/pa-guidance.json`, `src/lib/cash.ts`, `src/lib/paRequest.ts` | Typecheck and every test file whose imports reach the file (read from the source, so no list to maintain); `cash.ts` also runs `validate-prices` |
| `scripts/data/label-sigs.json`, `scripts/data/review-fixes-*.json` | Script tests. Neither changes data until applied, and applying edits state files |
| `scripts/data/cash-gaps.json` | `cash.test.ts` |

Still the full suite, because what depends on them cannot be bounded: `src/data/formulary/meta.json`
(guide order, default guide, app copy), `src/data/formulary.json` named directly (assembled), a
removed state file, other `src/data/` files, `src/types/`, `App`, `main`, `src/test/`, package,
config and workflow files, `src/lib` or `src/components` files with no listed association, data
scripts with no listed association, and any unrecognised path.

The checks run together after `formulary:assemble`, and vitest reads `scripts/vitest-data.config.mjs`,
which loads `src/data` JSON with `JSON.parse`. The tests, settings and data are those of `npm test`;
`npm test`, the push check and CI do not use that config.

A state-only run does not cover:

- the typecheck (`tsc -b`);
- the app tests that never import the formulary (sig, PA rules, letters, clipboard, styles and the like);
- the script tests (`test:scripts`), the script syntax check, `pa-rules:check` and
  `sources:check-cached`;
- the other states in `stateView.test.ts` and `classPeers.data.test.ts`, although regenerated
  `medication-aliases.json` or `medications.json` can change how another state's drugs group.

Every other data test reads all states. Run `npm test` before committing.

`TEST_STATES=CO,MD` narrows `stateView.test.ts` and `classPeers.data.test.ts`; the other data tests
read every state. The variable is ignored under `npm test`, so the push gate
cannot be narrowed by one left in a shell, and a name matching no state fails. A plan that also
selects either test for a code change leaves them on every state.

## Keep

| Test group | Why it remains valuable |
|---|---|
| Per-guide source, payer × class, BOGL and verification invariants | Catch clinical/data integrity errors across all actual cells |
| Specific wrong-form, dose, salt and price regressions | Protect distinct documented incidents, even when today's values change |
| Known-covered-and-barrier exceptions | Exact identities prevent replacing a fixed exception with a new unnoticed conflict |
| Medication catalog and device/form checks | Prevent combining pens/tablets, vaginal/transdermal products or distinct inhalers |
| UI interaction and narrow mobile CSS regressions | Catch lost worksheet state and documented overflow; CSS tests complement browser checks |
| Security/redaction and provenance tests | Guard failures that are hard to see in normal UI use |

## Follow-ups

- Review new cash gaps with `npm run validate-prices`; the output names additions and resolved
  entries. Add actual cash rules where possible. To explicitly accept remaining known gaps or
  prune resolved entries, run `npm run validate-prices -- --update-gaps`, inspect the ledger
  diff, and run the default check again. Tests never update this baseline automatically.
- MA/MD/Virginia roster and historical clinical assertions should migrate to small synthetic
  fixtures when they test behavior. Keep source-specific findings in live-data checks until an
  independently meaningful replacement covers the same risk. Do not auto-update clinical facts.
- CSS source-regex assertions are implementation-sensitive. Retain them until a real browser
  width/focus/motion gate covers the same incident; jsdom alone cannot verify layout.

Before committing run `npm test`; before reviewing a whole branch also run
`npm run check:inventory -- --base=origin/main`. In a shallow checkout fetch that base first.
Intentional removal needs a reviewed data migration; this tool does not silently accept losses.

November 28 continuation: source-reader fixtures use small physical-cell examples, not row
counts tied to an edition. Pure audit fixtures cover mineral identity, reference-only brand
aliases, route inheritance and negated/quantity-conditional PA text. `test:changed` associates
the two pure audit helpers with script fixtures; the audit CLI and source extractor still
fall back to the full suite. New guide additions require no handwritten test inventory edits.

Across-states coverage specification: a preferred pick must be verified before it contributes
to preferred/no-PA totals or all-preferred decoration. A partial pick or an explicit unconfirmed/
not-PDL-class tier uses the existing Unknown status, retaining its source and review context.
Explicit alternative/barrier findings keep their own product evidence. Phrase-only detection
misses empty restrictions; adding a new status would duplicate Unknown. Use the verification
field plus explicit uncertainty wording, with small fixtures for counts and independent findings.

Review follow-up specification: default inventory validation compares against the Git merge
base of HEAD and origin/main, including on a clean checkout. Missing history must fail with
a useful fetch/explicit-base instruction; never silently compare HEAD with itself. Explicit
`--base` remains available for an intentional narrower comparison. A temporary-repository
CLI test must commit a guide deletion and demonstrate failure after commit. Changed archive
files select the secret scan; priority output files select offline priority validation;
inventory code selects both CLI inventory and script fixtures. Ordinary prose remains cheap.

Guide cancellation specification: if guide B is pending and selection returns to the already
loaded guide A, increment the request token and clear loading/error state before returning.
B's later success/failure must leave A's content, selection and URL intact. Keep duplicate
requests for the same pending guide coalesced. A deferred-promise app test resolves B after
returning to A; it must fail if B wins. This uses the existing request counter, not another loader.

Alternative price specification: keep the full label as strength input. Captured rules may
explicitly identify their special form (vaginal) and a source-backed strength spelling alias;
never infer that support from words inside a regex's exclusion lookahead. Match percentage
concentrations before mass units, normalize paired trailing units such as 1-5 mg-mcg, and
keep dry-powder RespiClick/Digihaler names from borrowing HFA prices or deep links. Restore
captured Vagifem/Yuvafem, vaginal cream, Jinteli and Ventolin amounts while retaining unknown
strengths, ODT mismatches and uncaptured devices as unpriced. Price amounts/dates stay pinned.
Ventolin 108 mcg sulfate = 90 mcg base is supported by the official label:
https://dailymed.nlm.nih.gov/dailymed/drugInfo.cfm?setid=d92c5d6b-ff10-4087-36a2-1cfc464cb967

Dabigatran follow-up specification: normalize only parenthetical pricing commentary before
all captured-strength comparisons (percentage, combination and single mass). Genuine strengths
in parentheses remain significant. A list including 75 mg retains the 75 mg capture; a sole
110/150 mg request must select its own pinned Cost Plus variant and link; an uncaptured 220 mg
request stays unpriced. Remove the obsolete “priced the same” note because the newer pinned
snapshot has distinct variant prices. No live price or capture date is changed.


UAT replay specification (2026-11-29): every task starts from an explicit MA/MassHealth/SABA
URL regardless of remembered choices. Preserve unrelated local storage, restore the original
last pick after the matrix, reject hidden/detached targets, wait for two actual class tabs,
bound iframe loading and remove frames after every outcome. Small VM fixtures cover failure
semantics rather than snapshotting UI copy or live dataset counts. Functional browser audit
and numeric cold-load interaction budgets remain distinct; see uat.md for actual scope.


Metformin release specification (UAT-001, 2026-11-29): an ER/XR/SR request named in the
product label or separate preferred strength must not display the captured IR tablet amount
or its pinned product link. Apply the existing form-suppression path to both vendors, retain
an unpinned GoodRx lookup, and leave valid IR metformin and independently captured ER
combination products intact. Do not generalize separate-strength form suppression to other
molecules: their existing strength-specific variant/link selection remains authoritative.

UAT saved-result validation: iterate the budget matrix, requiring every task and device rather
than accepting a partial success object. Reject task errors, invalid counts, inconsistent
totals and budget overruns. Require an explicit results path and optional explicit historical
section; report validation does not claim a fresh browser run. UAT scripts and JSON matrices
select script fixtures through test:changed, without unrelated application tests.

Reviewed-removal fixtures use synthetic records with the same label in both collections;
they assert barrier preservation and byte-identical input after a failed mixed batch. These
checks cover update safety without locking tests to a live plan's current tier or inventory.

## Before a push (2026-11-29)

`npm run check:push -- --base=origin/<branch you push to>` runs what a push must satisfy, and
`npm run hooks:install` copies `scripts/hooks/pre-push` into the repository's hooks directory so
`git push` runs it from any worktree. It changes no git config. Each line is there because its
absence let something through:

| Check | What got through without it |
|---|---|
| Branch is not behind its remote | A parallel session's commits; the fix is a rebase, never a force-push |
| No uncommitted tracked changes | Tests passing on a tree that was not the one pushed |
| No tool attribution in commit messages | Six pushed commit bodies carried a "Models and agents" line |
| No credentials or `/Users/...` paths in added lines | Live preview tokens in archived HTML; home paths in committed data |
| Row check with `--require-rows` when a reader, floor, registry or manifest changed | Ohio read twice, Texas dropping last rows, both under green checks |
| `npm test` passes | PRs #22 and #23 merged green on vitest while `tsc -b` failed the deploy |
| At least 5,700 app tests ran | A broken import cut a run to 162 tests, all passing |

`--no-tests` skips the suite when it has just run on the same commits; `--allow-dirty` is for a
dry run. The check cannot open a browser. UAT and its tap/swipe budgets stay a separate step
(`uat.md`, `npm run uat:check -- --results=...`).

