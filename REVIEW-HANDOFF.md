# Matching review candidate

Base: origin/main 4c05119da4d62dfcefc4bed184318b5a9506c632. Local branch: codex/matching-review.

## Fix

`productFindings` borrowed another explicit form or ratio/day-count listing when no exact variant existed. Four negative cases failed on the original code. Two filter conditions now reject explicit mismatches while retaining listings that name no variant. No dataset or reader edits.

Files: `src/lib/medicationLookup.ts`, `src/lib/medicationLookup.test.ts`, `issues.md`, `docs/lessons/catalog-and-status.md`.

## Validation

- Full command: `NODE_OPTIONS=--max-old-space-size=4096 npm test -- --maxWorkers=1 --reporter=verbose`. Exit 0; 60 files, 14,930 tests passed. Pretest and type checking passed. Log: `/tmp/fpr-validation-full.log`.
- `npm run build` passed (exit 0); log: `/tmp/fpr-validation-build.log`.
- The full run includes the medication lookup/map component entry points, plan links and CSV export. Earlier lookup/map run: 117 passed (`/tmp/fpr-variants-green.log`); original failing cases: `/tmp/fpr-variants-red2.log`.
- Prior concurrent runs were stopped during the bounded review. The single-worker run completed in 205.40 seconds. No test assertions or timeouts were relaxed.
- Source cache limitation: pretest explicitly reported 235 of 235 source documents without extracted rows in this isolated worktree. Those row floors were not checked. This patch touches no reader or source data.
- Browser access was retried; the browser tool returned no available browsers. No live/mobile browser verification claimed. Temporary dev server stopped.
- Candidate privacy/secret scan and staged content gate reported zero findings. Writing check reported no code-comment warnings; the whole-diff stdin warning treated test code as a sentence. No prose rewrite was needed.

## Shipping state

Local candidate only. No push or new PR: repository requires explicit authorization. No existing PR was open. Upstream main deployment was green; other checkouts and the user's PDF were untouched. No subagents or paid API calls.

Before publication: confirm upstream is unchanged, run the push gate and complete browser verification when browser access is available.

## Source integrity remediation authorization

The subsequent request authorizes a scoped safety-warning release and continued source remediation. See docs/data-integrity/README.md and baseline.json for the current evidence and unresolved gates. The earlier no-publication restriction above is historical and superseded for this specific remediation. No whole-dataset completeness claim is supported.

## Canonical reconciliation

The two original commits (301b9f75 and 77fa9c0f) were applied without committing onto canonical burndown/rolling after Claude registries were idle and canonical HEAD was 67a44660. The original branch and old worktree remain preserved. Work now continues only in the canonical checkout, on existing PR #88. The unrelated PDF and Claude worktrees are untouched. This integration is an interim warning release; all remaining source restoration gates in docs/data-integrity/README.md stay open.

## Follow-up source corrections and cleanup

The original temporary worktree was removed normally after verifying its source changes were preserved in the canonical checkout, its original branch refs remained intact, and no process had open files there. Only canonical burndown/rolling is being edited. The bounded source patch restores the pinned Nalfon row with an incomplete-class marker, retains Minivelle’s supported brand listing while marking unresolved generic classification partial, and records five manifest sources lacking hash-pinned saved bytes as unavailable. See restorations.json for row keys and before/after evidence. These do not close the whole-dataset restoration or historical-key audit.
