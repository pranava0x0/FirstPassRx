# Tests, hooks, git and review method

Lessons from past work on FirstPassRx, moved here from CLAUDE.md on 2026-12-23. Append new ones at the end: one dated bullet each. Delete a bullet when a later one replaces it.

- **`validate()`'s count-floor (every payer × active class must have a cell) means a guide can't be
  committed with partial payer coverage.** Adding a new multi-payer guide (e.g. VA diabetes: 8
  payers × 4 classes) can't be merged into `src/data/formulary.json` piecemeal as each payer's
  research finishes — a guide with 3 of 8 payers filled in fails `npm test` immediately, because
  every existing payer must cover every non-`comingSoon` class. Gather the full grid in a scratch
  location (agent checkpoints, or a Workflow's returned results) first, and only write the guide
  into `formulary.json` once every payer × class cell is present; if the gather run comes up short,
  leave `formulary.json` untouched and report the gap rather than half-merging.
- **Never use a bare `===` as an echo separator in Bash commands — zsh equals-expansion kills the
  whole compound command.** Any word starting with `=` makes zsh try to resolve the rest as a
  command path (`(eval): == not found`, exit 1), so `grep … ; echo ===; grep …` silently drops
  everything after the first grep. Quote it (`echo "==="`). Bit a workflow agent and the main
  session on the same day (2026-07-02).
- **The Workflow tool's `args` global can arrive as a JSON-encoded string in this harness, not the
  parsed object its own docs describe.** A first `formulary-gather` invocation threw
  `undefined is not an object (evaluating 'cells.length')` immediately, even though `args` was
  passed as a real JSON object (not a string) in the tool call. A minimal diagnostic script
  (`log(typeof args)`) confirmed `args` was literally the string `'{"hello": "world", ...}'`. Fix:
  every workflow script should defensively do
  `const parsedArgs = typeof args === 'string' ? JSON.parse(args) : args` before destructuring —
  baked into `.claude/workflows/formulary-gather.js`. Also: a brand-new hand-authored script only
  works reliably invoked via `script` (inline) the first time; a cold `scriptPath` call to a file
  that was never run via `script` hit the same bug immediately — resubmit inline once, then switch
  to `scriptPath` for later runs/edits.
- **A `git diff` on `formulary.json` after a Python `json.dump` re-serialize can look enormous
  (thousands of lines) even when only a couple of guides actually changed.** Adding 8 records to
  `ny-ace`/`ny-nsaids` produced a 4500-line default-algorithm diff touching `va-diabetes`/
  `il-nsaids` too — but `git diff --diff-algorithm=histogram` on the same change showed the true
  edit (~1300 insertions, 4 deletions), and a Python equality check confirmed every untouched
  guide's parsed content was byte-for-byte identical. Myers diff gets confused by JSON's repetitive
  `},`/`{`/`],` structural tokens once line positions shift from an insertion earlier in the file.
  Use `--diff-algorithm=histogram` (or compare parsed JSON directly) before assuming a huge diff
  means unintended reformatting.
- **A spawn_task chip's background session lands its own worktree/branch — fold it into the active
  PR with `git cherry-pick`, don't open a second PR.** A UI bug flagged mid-session (the `roleOf()`
  false-"Generic"-badge bug above) was spun off as a background task; it landed 2 commits on
  `jam/quizzical-mahavira-84cc82` in its own worktree, sharing the same base commit as the active
  session's branch. `git merge-base` confirmed the shared base, so `git cherry-pick <sha1> <sha2>`
  applied both cleanly with zero conflicts — cheaper and cleaner than merging or opening a rival PR.
  After tests passed (307/307, +2 for the new regression test) and the branch was pushed, removed
  the now-redundant worktree (`git worktree remove`) and deleted the local branch (`git branch -D`).
  Also: `.claude/launch.json`'s dev-server preview should set `"autoPort": true` on every
  configuration — a fixed port hard-fails when a concurrent session's dev server already holds it,
  which is common when multiple worktrees/spawn_task sessions run against this repo at once.
- **A `formulary-gather.js` invocation can hit the session usage limit before any agent starts** (not
  a per-agent rate-limit) — the whole chunk fails instantly with `You've hit your session limit ·
  resets <time> (America/New_York)`, zero checkpoint files written. Same lever as the rate-limit
  case (docs/logs/agent-runs.md #10): check current time against the stated reset before retrying: if
  the reset has already passed, an immediate retry with byte-identical `args` succeeds (confirmed
  2026-07-21, `ma-osteoporosis` — failed at a "resets 4:30am" message when the actual time was
  already 7:31am, retried immediately and got all 5 payers clean).
- **The in-page UAT harness (`scripts/uat-interactions.js`) loads via Vite's `?raw` import and
  runs each task in a same-origin iframe sized to the device.** Clear `localStorage` before each
  task: the app now remembers the last plan, so a stale pick silently skews "cold start" counts.
  Measure a tall target by its first ~160px, not its bottom edge, or an opened panel reads as
  extra swipes.
- **A script that filters a list it will write back must filter a copy.** `merge-gather.mjs
  --exclude-payers` first ran `source.payers = source.payers.filter(...)` on the source guide, which
  silently deleted Cigna from `md-ssris` and shipped a broken commit. `npm test` caught it only
  because `validate()` checks every record's payer exists — and `npx vitest` summary showed 162
  tests instead of ~1000; read the total, not just "passed".
- **`npm test` was vitest-only, which strips types, so PRs #22 and #23 merged green while the Pages
  deploy failed at `tsc -b` and the live site froze at PR #21 for a day.** `npm test` now runs
  `tsc -b --noEmit` first. If the site looks stale, check `gh run list` for a red "Deploy to
  GitHub Pages" before suspecting caching.
- **The agent-cap hook reads `.claude/agent-cap` relative to the shell's working directory.** A
  `cd data-gathering/<stamp>` in a Bash call silently dropped the cap to the default 2 for the next
  Agent launch. Keep the shell at the repo root (use paths, not `cd`) during a gather.
- **From a worktree session, a PreToolUse hook blocks Write/Edit into the main checkout's
  `data-gathering/` (2026-11-03).** `docs/daily-burndown.md` says checkpoints live in the main
  checkout, but a worktree session can't write there with the file tools (Bash `mv` still works).
  Keep the gather dir in the worktree (`data-gathering/` is gitignored there too), point agents at
  the worktree path, and copy the dir to the main checkout before the worktree is removed.
- **Priority lists replay from pinned inputs.** `npm run priorities:fetch` is an explicit network
  refresh; ordinary checks are offline. Use `extract --check` for a raw-source replay and review
  source reissues before updating pins. Cash gaps are exact names in `scripts/data/cash-gaps.json`,
  not a numeric ceiling to raise when adding guides. See `docs/runbooks/test-maintenance.md` for update rules.
- **`npm run check:push` is the gate before a push; `npm run hooks:install` wires it to
  `git push` for every worktree.** It refuses a branch behind its remote, a dirty tree, tool
  attribution in commit messages, credentials or `/Users/...` paths in added lines, a reader or
  floor change without a clean row check, a failing `npm test`, and a test run under 5,700 tests.
  Pass `--base=origin/<branch>` when the branch you push to is not your upstream. It cannot run
  the browser: UAT stays a separate step (`uat.md`, `npm run uat:check`).
- **The push check caught what a clean `npm test` had just missed, and the review caught the
  check.** Three app tests timed out at 5 s only when another process was busy (now 20 s). The
  machine-path rule matched "/home/" inside a formulary URL; the hook tested HEAD whatever commit
  was being pushed. A gate needs its own review and a run under load before it is trusted.
- **A git hook passes `GIT_DIR` to everything it runs, and a test that builds its own repository
  will then write to the real one.** The first push through the new hook ran
  `inventory-cli.test.mjs`, whose `git init` and `git config user.name` landed in this
  repository's shared config: `core.bare = true` (every worktree stopped working) and a fixture
  committer identity. Restored by hand the same hour; no commit was made in between.
  `check-push.mjs` now clears the repository variables, and the test passes a cleaned
  environment to its own git calls. Any test that runs git in a temp directory must do the same.
  Try a hook with a real `git push`; running its script by hand does not have the hook's
  environment. If git says "must be run in a work tree", read `.git/config` first.
- **vitest swallows `console.log`.** For a one-off survey inside the test runner, write to a
  file in the scratchpad and delete the throwaway test before committing.
- **PR review method that worked (PR #38, two rounds).** Opus agents for clinical cell review
  against the archived source pages, at most two at once and each given named states; Sonnet for
  the scripts and tests diff; UI and every claimed finding checked inline before acting. About
  220K tokens per agent. Two agents stopped at a usage limit and resumed from their transcripts
  with nothing lost, because each wrote findings as it went. Keep a state file in the scratchpad
  so a context reset costs minutes, not the review.
- **The agent-cap hook counts agents running at the same time, not agents per session.** When
  it blocks a launch, wait for one to finish; the session total is not capped.
- **A code agent editing a build step breaks `npm test` for everyone in the same worktree until it
  finishes.** The priorities agent had `build-priorities.mjs` reading a file it had not generated
  yet, so pretest failed for 20 minutes while Indiana waited to be committed. Run code agents with
  `isolation: "worktree"` (symlink `node_modules`, no install) and cherry-pick their commits; keep
  data gathers, which only write under `data-gathering/`, in the main worktree.
- **A committed brief template must not carry a home-directory path.** The PyMuPDF one-liner had the
  literal site-packages path and the push check rejected it; use `os.path.expanduser('~/Library/...')`.
- **A label clean-up is a data edit: replay the derived files.** After any `formulary.json` change run
  `data:split`, `build:seo`, `priorities:build`, `state-top-drugs.mjs --top=50` and
  `validate-prices.mjs --update-gaps`, or `npm test` fails on a stale file. Relabel drugs through
  `scripts/rename-drug-labels.mjs` and its tables in `scripts/data/`, not by hand.
- **The canonical dataset is `src/data/formulary/`, one file per state (2026-12-22).** This replaces
  "`src/data/formulary.json` remains canonical" above: that file is now assembled and gitignored. After
  `git pull` or a branch switch run `npm run formulary:assemble`; after a hand edit run
  `npm run formulary:save`. See `docs/formulary-files.md`.
- **A scoped change no longer needs the whole loop (2026-12-22).** `npm run test:changed` scopes a
  state-file edit to that state; editing one reader in `source_rows.py` now replays only its own
  documents (this replaces the older "marks every cached document" note; shared helpers, dispatch or a
  PyMuPDF upgrade still stale everything); `check:push` reuses a pass on the same clean tree for 30
  minutes. `npm test` and the push gate are as strict as before.
- **Splitting a generated file from its parts needs a three-way check.** "Save" from a stale copy
  reverted pulled state files with exit 0, and an untracked new state file passed every local check.
  `formularyState()` now returns current / stale / edited / conflict; anything that writes refuses the
  last two it cannot resolve, and a script that only reads imports `fresh-formulary.mjs` first.
- **Several agents can edit one state file at once; merge by record, not by line (2026-12-23).**
  Four worktree agents changed `VA.json` in one batch. When the cherry-pick conflicted, a
  three-way merge over parsed JSON (records by payer and class, listed drugs by name) left only
  two rewordings of the same route to choose between. `JSON.stringify(x, null, 2)` plus a newline
  round-trips the state files exactly.
