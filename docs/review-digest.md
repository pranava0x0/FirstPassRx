# Review digest

What a branch changed in the data, so a reviewer checks the changes against sources instead of
working them out from the JSON.

```
node scripts/review-digest.mjs --base=origin/main > digest.md
node scripts/review-digest.mjs --base=origin/main --full     # every item, untruncated
node scripts/review-digest.mjs --base=<rev> --head=<rev>     # two revisions
```

It compares the merge base of `--base` and HEAD with the working tree (assemble first after a pull:
`npm run formulary:assemble`). The base may use the old single `formulary.json` or the per-state files.

It reports: counts; new and removed records; flips of pick, generic, BOGL, verification and the two
pick-PA flags; every pick and alternative that now reads differently in the medication lookup, the
map or By state; "clears every plan" lists; alternatives and PA items added, removed, re-worded or
renamed; sig edits grouped; cash price and link changes; changed fields.

Statuses come from the app's own functions: the base revision's code over its data, and the head's
code over its data. So a change in `paRequest.ts` alone shows up as status changes. If the base code
cannot be loaded, the head code is used for both and the header says so.

Not covered: PA items are compared by their text and outcome only, and wording shown only on the
result card is not diffed as a status.

A related test, `src/lib/barrierWordings.data.test.ts`, fails when a note that states a condition
reads as barrier-free and its wording is not in `src/lib/barrierWordings.reviewed.txt`.
