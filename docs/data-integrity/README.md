# Source completeness remediation

The collection remains incomplete. Known truncation is recorded on each affected record and shown beside its result. A source-backed listing can still be displayed; an absent product in an unreconciled collection produces an unknown comparison/map status. An incomplete collection cannot establish that a class has no covered drug.

## Evidence and reproducible commands

[baseline.json](baseline.json) preserves 176 explicit “capped at/to 15” records, including 174 previously marked verified. Its pattern intentionally covers only explicit declarations. Broader truncation wording remains to be reviewed.

Run `node scripts/source-completeness.mjs .`. Exit 1 means unresolved truncation or missing/mismatched archives. The baseline checked 1,444 manifest pins across 743 saved paths; all hashes matched. Five manifest entries lack pinned bytes. These are byte-integrity observations; source contents and currency require separate review. The baseline is preserved unchanged.

[collection-status-ledger.json](collection-status-ledger.json) records the reason and source IDs for all 176 affected records. This batch changes 173 remaining verified grades to partial; three were already partial. Coverage and PA outcomes are unchanged by that migration. Validation rejects a capped record without explicit completeness metadata or an unreconciled collection marked verified.

Run `node scripts/audit-capped-source-pools.mjs 2026-12-25`. [source-pools.json](source-pools.json) inventories 75,263 rows from 21 pinned original document extractions linked to all 176 capped records. Each source row has a source hash, page locator when supplied by the reader, and evidence hash. All linked source pools are available for 159 records; 17 have only some available. Six New Hampshire criteria/notice documents have no validated tabular extraction; one Delaware reference lacks pinned bytes. They remain explicit gaps. Entire-document inventories still require class eligibility and exclusion review. Declared edition dates are preserved, including New Mexico's future January 2027 PDL; no current coverage is inferred from that edition.

The new New Mexico NDC workbook reader preserves original membership text and leading zeros. It requires policy review for every row and produces no PA/preference flags. Run `python3 scripts/audit_ndc_completeness.py sources/nm-medicaid-ndc-2026-12.bin data-gathering/rows/a4c6b97dd92c48879ad7bbaaee69d812b6acbb61093e80843ff0059c9201f398.json`. The independent raw worksheet-coordinate gate in [nm-ndc-completeness.json](nm-ndc-completeness.json) finds 22,767 expected and emitted rows, zero missing or duplicate rows, and zero exclusions. This certifies extraction of that worksheet only. Tests detect a 15-of-18 truncation, duplicate output, changed headers and unsafe XML.

Run `node scripts/audit-row-history.mjs '4c6069e4^' e75ee8c9`. [history-ledger.json](history-ledger.json) compares 45,456 historical exact keys with 86,635 later keys and finds 2,274 unmatched: 1,035 same-name role movements, 15 text-normalization candidates and 1,224 unresolved. Every entry retains its before evidence and candidate sources. These structural observations require source adjudication. The supplied 1,118 count could not be reproduced with this explicit baseline and key rule; it is not used as a deletion count.

## Original Utah rows restored

[restorations.json](restorations.json) and [utah-omissions-inventory.json](utah-omissions-inventory.json) pin ten declared omissions to original [Utah Medicaid December 1, 2026 PDL](https://medicaid-documents.dhhs.utah.gov/pharmacy%2FPDL%2Ffiles%2FUtah+Medicaid+PDL+%2812-01-26%29.pdf) rows on physical pages 3–4. The prior release restored Nalfon. This batch adds Feldene, fenoprofen, meclofenamate, mefenamic acid, naproxen susp, Tolectin, tolmetin, Vyscoxa susp and Zybic susp. Each PA entry cites the Medication Coverage Exception form column and physical page. The ten-row inventory covers this declared omission batch; the full NSAID class remains unreconciled.

The same original PDF lists Minivelle as Preferred Brand on physical pages 70 and 104. Generic patch classification differs between those pages. The previous release retained the supported brand listing and marked the class partial; generic status remains unresolved.

## Remaining work

- Adjudicate eligible source keys and reasoned exclusions for every affected class, including additional Utah candidates. Restore only source-supported omissions.
- Review the historical ledger against original editions, distinguishing changed policies, renamed/moved keys and omissions.
- Extend field-specific conflict and missing-source evidence beyond the explicit cap population. Five unpinned manifest entries and seven source-pool gaps remain.
- Audit broader truncation patterns and the remaining dataset. A green test suite cannot certify source completeness.
- Complete interactive desktop/mobile UAT when browser access is available. Component entry-point tests and served bundle checks have separate scopes.
