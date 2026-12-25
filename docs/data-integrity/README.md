# Source completeness remediation

This is an incomplete remediation. The first release warns every lookup lane that collection was truncated and removes the result card's completeness-implying verification label. Original source bytes and the baseline before/after evidence remain preserved; bounded record corrections are logged separately.

## Reproducible baseline

Run `node scripts/source-completeness.mjs <authorized-archive-checkout-root>` from this checkout. Exit 1 means declared truncation or missing/mismatched archives remain; it is expected for this baseline. [baseline.json](baseline.json) records 176 explicit “capped at/to 15” records, including 174 previously marked verified. This deliberately narrow pattern misses other truncation wording. A broader cap search also matches clinical dose limits and cannot support an automatic downgrade.

The ledger checked 1,444 manifest pins across 743 distinct saved paths against their SHA-256 values. All matched. Five additional manifest entries lack hash-pinned saved bytes and are recorded separately as unavailable, not verified. This certifies bytes only, not row completeness, clinical accuracy or currency. No source bytes were modified. The supplied 165-record/739-file snapshot differs from the current tree; these are counts from the checked-in script, not a reconciliation of that snapshot.

`reconcile(sourceKeys, emittedKeys, exclusions)` in the audit script is a source-to-output gate primitive. Its source inventory must be independently extracted from the authorized document, not copied from emitted claims. The test's 18 source rows detect a 15-row output; exclusions require reasons and cannot also be emitted. This gate is not yet wired to every reader or gather invocation. The removed gather cap must not be replaced by a downstream count limit. A targeted scan found no 15-row extraction limit in source_rows.py, split-formulary.mjs or merge-gather.mjs; this is not an exhaustive cap audit.

## Original source observations

Source: [Utah Medicaid December 1, 2026 PDL](https://medicaid-documents.dhhs.utah.gov/pharmacy%2FPDL%2Ffiles%2FUtah+Medicaid+PDL+%2812-01-26%29.pdf), read from its hash-pinned local archive.

Pinned `sources/ut-medicaid-pdl-2026-12.pdf`, physical page 4: Nalfon, Non Preferred Brand, Medication Coverage Exception. This row is restored in restorations.json. The oral-NSAID record is partial; the remaining eligible NSAID rows still require reconciliation. The baseline preserves the pre-restoration snapshot rather than recertifying the updated collection.

Physical page 70 lists Minivelle patch Preferred Brand. Physical page 104 lists Minivelle/Vivelle-Dot patch beside Dotti/Lyllana/estradiol patch and an effective date. The headers independently confirm Minivelle as a Preferred Brand on both pages. The generic classification conflicts between the pages; the class record is now partial and that generic status remains explicitly unresolved. No generic coverage is inferred.

## Remaining release gates

- Extract independent eligible source keys for every affected class, restore supported missing rows, and explain every exclusion.
- Investigate the supplied 1,118 unmatched historical name/category keys against a reproducible historical baseline; do not classify renaming as deletion without evidence. No key-level investigation completed in this first warning patch.
- Introduce field-level completeness/conflict/missing-source status and propagate it through all lookup, comparison, map and no-covered-agent decisions. The global warning is an interim disclosure, not that completed model.
- Audit every original payer source and edition, including unreadable or absent sources; byte integrity does not satisfy this gate.
- Complete interactive browser/mobile UAT when browser access is available. Component entry-point tests and published bundle checks are distinct from interactive UAT.
