# Where the dataset lives

Canonical: `src/data/formulary/`, one file per state (`MA.json`, ...) plus `meta.json` (app metadata and
guide order). `src/data/formulary.json` is assembled from them, gitignored, and is what every script,
test and build step reads.

Why (2026-12-22): the single file was 53 MB and grew with every state and topic. GitHub refuses files over
100 MB and warns over 50 MB, and each data commit stored another copy of the whole thing. The largest
state file is now 3.4 MB, and a commit rewrites only the states it touched.

| Command | What it does |
|---|---|
| `npm run formulary:assemble` | Builds `formulary.json`. Runs on `npm ci`/`install`, and before `dev`, `build`, `test` and `data:split`. |
| `npm run formulary:save` | Writes hand edits made to `formulary.json` back to the state files. |

- Edit data with the existing scripts; they save to both.
- `git pull` or a branch switch changes the state files only. Run `npm run formulary:assemble` before
  reading `formulary.json` outside the npm scripts.
- A checkout whose extracted-row cache predates the per-reader key (before PR 57) reports
  `STALE_EXTRACTOR` for every document. Run `npm run sources:replay` once (about 4 minutes).
- Assembling refuses to overwrite a `formulary.json` with unsaved edits, and saving refuses a stale copy.
  When both sides changed, both refuse: keep a copy, delete `formulary.json`, assemble, re-apply.
- A guide listed in `meta.json` with no state file stops the assembly, and the push check refuses an
  untracked state file.
- Merge conflicts are settled in the state files, then `npm run formulary:assemble`.
- A new state adds its own file; no existing state file changes.

The old single file stays in git history, so the repository does not get smaller; it stops growing by the
whole dataset per commit. A state file past about 20 MB would be the signal to split it by topic.
