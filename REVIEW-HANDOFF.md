# Source completeness review

Canonical branch: burndown/source-completeness, based on main e75ee8c9 (PR #88).
The previous matching review and interim warning are merged and live. This batch carries
no changes from other sessions. The original untracked PDF and Claude worktrees remain untouched.

See [docs/data-integrity/README.md](docs/data-integrity/README.md) for reproducible evidence,
restored rows, exact counts and unresolved source/class eligibility. The current batch restores
nine additional Utah omissions, makes all 176 explicit caps unverified collections, adds a
coordinate-checked New Mexico workbook reader and records a deterministic historical ledger.

Browser tooling previously returned no enabled surfaces. Interactive mobile/desktop UAT remains
unverified. Run affected/full checks, review staged secrets and private details, then the push
gate before publication. Verify the deployed JSON chunks against tested local artifacts after merge.

Do not treat the document row inventories as complete class coverage. Historical normalization
candidates require original-source adjudication. No future New Mexico edition establishes current
coverage; workbook membership does not establish preference or PA.

Validation: full npm test passed 14,934 tests across 61 files, plus pretest script checks
and type checking. Targeted Node source/history regressions passed 9 tests; Python reader
regressions passed 191 tests. Production build passed. Cached reviewed source gate passed
235 documents with zero unavailable caches; 109 other sources remain outside its scope.
The independent worksheet audit and both JSON ledgers reproduced byte-for-byte.
Staged secret/private-path scanning reported zero findings across all added lines.
