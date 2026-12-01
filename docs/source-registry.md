# Source registry and drift checks

Added 2026-11-28 for the existing source-registry backlog item. The seed is generated from
canonical guide references, source usage, the archive manifest and the local row index:
`scripts/data/source-registry.json`. Each unique URL has reference IDs, states, exact payer
IDs, fetch tier, archive path/hash/size, observed layout and a required minimum row count.

## Reproduce

Replay specification (November 29): `sources:replay` selects only reviewed floors (>1), with
the existing optional `--only` selector. Preflight every pinned archive/hash before invoking
the extractor once with the selected URLs in registry order, so the shared row index has one
writer. Reject network/pin-update modes. Fail on extraction or validation errors; never update
pins or raise floors automatically. A second run must reuse identical archived rows.

```sh
npm run sources:build                 # explicitly update pins after reviewing source changes
npm run sources:check-registry        # offline scope parity; included in npm test
npm run sources:check                 # local bytes + current extractor output; no downloads
npm run sources:check -- --archive-only
npm run sources:check -- --only=exchange-formulary-sum7277
npm run sources:check -- --only=exchange-formulary-sum7277 --archive-only --live
```

`--only` accepts a source-ID or URL substring and fails if nothing matches. `--live` compares
current bytes with the pinned archive, using the same byte-preserving secret redaction as the
archiver. It never updates pins or saves remote content. A bot block or transport failure is
inconclusive, never a 404 or a successful check. Restrict live checks to a small selected batch.
`--report=data-gathering/source-health.json` saves every result for triage.

Source hashes are **reviewed pins**, not values automatically refreshed during tests. A
manifest reissue, changed/missing local bytes, stale extractor signature, wrong extracted
edition, failed pages, missing extraction or too few rows returns nonzero. Regenerating the
registry changes the expected edition, so inspect the diff before committing it. Scope parity
checks cannot bless changed bytes. Fresh clones can run scope parity and all fixture tests;
full extraction checks require local row caches and the existing PDF readers.

The default one-row floor is a presence check for documents used in coverage/restriction
claims, not proof that the whole document parsed or supports a particular drug. Raise reviewed
document-specific floors in `scripts/data/source-row-floors.json`, then build. CareFirst has a
3,000-row floor after checking its 3,968-row result. Informational-only references have a zero
floor but still require intact archived bytes. Some policy documents need a paragraph-specific
validator instead of a table extractor; keep those gaps visible until one exists.

## Initial full check

508 cited URLs; 244 pass their configured checks, 264 need work. Overlapping issue counts:
174 missing extractions, 78 stale extractor outputs, 43 below the row floor, 38 without a layout,
12 missing archives, 2 with failed pages. These are validation gaps, not automatically false
coverage claims. The full legacy gate is intentionally separate from `npm test`; scope parity
and the checker fixtures run there. Do not hide the legacy failures with an allowlist.

The newest extractor fixes CareFirst; its focused gate passes. Rerun cached sources in small
state/payer batches before expanding guides. `issues.md` and the backlog hold source-side
blockers and the next repair targets. No failed checks were accepted as verified.

The targeted archive pass recovered seven missing URL editions: intact archives now exist for
503/508 cited URLs. The remaining five are BCBS MA's already-known 404, Molina IL's IV
bisphosphonate policy (404), Aetna Virginia (403), Highmark's draft policy (transport failure),
and MassHealth therapeutic table 3 (fetch failure). A 403/transport failure is inconclusive.
The full post-archive gate reports 245 pass and 263 needing extraction/review; counts overlap.

Two archiver defects surfaced: local reference IDs reused across guides dropped distinct URLs,
and splitting `--only=URL` at every equals sign truncated query parameters. URL-suffixed archive
IDs and complete option-value parsing now preserve both sources. Regression tests cover both.
Previously archived editions that were accidentally refreshed during diagnosis were restored;
the newly recovered URLs have separate files. New bytes went through the archiver's built-in
secret redaction and integrity checks.

## Massachusetts continuation, November 28

The MHDL reader now extracts 5,325 alphabetic-list rows on 69 pages; its reviewed floor is
3,000. All five formularies supporting the new potassium/clopidogrel guides pass their current
archive and extraction checks. Two newly archived DailyMed labels bring the registry to 510
URLs (505 archived); full gate: 251 pass, 259 need work. Overlapping failures: 179 missing
extractions, 75 stale outputs, 43 below floor, 38 without a layout, one failed-page document,
five missing archives. The new-cell audit has 28 automatic passes and two reviewed
MassHealth form ambiguities, bound to exact source fingerprints. Legacy source repair remains open.

Alabama continuation: Medicaid now extracts 1,463 rows (26 pages), Source+Rx 4,298 (128 pages),
and Blue Advantage 2,235 (72 pages). Reviewed floors are 1,000 / 3,500 / 2,000. All eight plan
sources used by the MA/AL additions pass with current signatures. Full gate: 254/510 pass,
256 need work; overlapping counts 179 missing extractions, 72 stale outputs, 41 below floor,
37 without layout, one failed-page document and five missing archives. Source+Rx had a stale
cache hiding rotated headings; the new reader retains physical PA/ST/limit columns.

Kaiser MAS mixed-tier repair (November 28): the source-specific ruled-table reader yields
1,675 rows on all 40 table pages (4–43), excluding seven intro/index pages. Furosemide now
retains tier `1, 3` and MB; broad potassium retains `1, 2, 3, MSD` and MB. No form-specific
benefit is inferred from these mixed rows. The exact oral microencapsulated potassium row
remains tier 1. Focused source gate and fourteen row-reader fixtures pass.

## Review follow-up, November 28

Replayed all 50 previously readable pinned source URLs serially after the reader changes.
The full gate is now 295/510 passing, 215 needing work: 170 missing extractions, 40 stale
outputs, 40 below floor, 36 without a layout, one failed-page source, five missing archives
(counts overlap). The remaining stale outputs are not counted as successful validation.
No bytes were fetched live, archive edition pins changed, or failed checks accepted.

For each of the 49 current passing row-requiring documents, pin at least 80% (rounded up)
of its observed rows, preserving any stronger reviewed floor. This raises 45 floors. These
are regression baselines, not proof of complete extraction or exact-product coverage.
Existing unsupported documents keep their open failures; never infer floors from stale,
zero-row, failed-page or missing-archive outputs. Revisit a floor deliberately when a source
changes layout or removes products; tests must never auto-lower it. The full gate uses local
archive/caches, while CI retains scope parity and semantic fixtures.

The reviewer also questioned resetting inherited generic tier columns after a rowless page.
Checked all current populated generic `tiered` caches: none has a skipped page between its
first and last extracted row. No archived reproduction was found; keep explicit-header/index
isolation intact. `skipped_pages` remains available in reader statistics. Unsupported/empty
sources remain open rather than serving as evidence that this edge case is safe.

Independent review correction: Kaiser MAS now emits 1,841 rows on 40 pages, matching direct
tier-cell counts. Earlier 1,675-row output omitted drugs beside shaded class headings. A driver
fixture and revised physical borders fix this; floor raised to 1,473. UHC (2,637) and AmeriHealth
(5,264) matched independent tier/status counts. The blank-page inherited-column case is fixed
with a synthetic driver regression; nonempty section-divider handling remains conservative.

Routine-test cache guard specification: add `sources:check-cached` for sources with reviewed
floors greater than one. Validate archived bytes, extraction edition/signature/layout, row
floor and failed pages whenever their row cache exists. Unavailable caches are explicitly
UNVALIDATED, never counted as passing; archive drift still fails even without a cache. The
command performs no extraction, network access or pin updates. Run it in `npm test` and the
source-tool change associations. Full `sources:check` remains strict for all cited documents,
including missing caches and the 214 legacy one-row-floor sources. Replaying every PDF during
routine tests would add minutes and require PDF readers in fresh-clone test environments.

Use `npm run sources:check-cached` alone for the fast local regression check (also in pretest).
`--report=<path>` records both validated results and missing-cache reasons. Fresh clones can
run unit tests without PDF caches, but the printed UNVALIDATED count means source extraction
was not checked. `npm run sources:check` is still the full strict validation command and fails
for missing caches. No downloads or pin updates happen in either checker.

Maryland Part D now has a reviewed 1,530-row floor: 1,912 clean rows on all 64 main formulary
pages (31–94), matching independent tier anchors. The quantity-limit and non-Part-D appendices
are excluded. This brings protected row sources to 50 and legacy one-row floors to 213.
After the serial replay, all 50 protected caches pass; full gate: 296/510 pass, 214 need work.

Cache-state distinction: only a physically absent row file is UNVALIDATED in cached mode.
An existing file containing JSON null (or another invalid extraction) is a failed extraction,
not a fresh-clone omission; it must fail routine tests. Invalid JSON also fails. The strict
checker continues to fail missing files. The CLI fixture reproduces this distinction.

## Shared Humana and Anthem continuation, November 28

Scoped physical-row readers now protect Humana Premier Rx (2,289 rows, floor 1,832), Anthem
Select NY (2,385 / 1,908), GA (2,184 / 1,748), OH (2,361 / 1,889), VA (2,374 / 1,900), and KY
(2,321 / 1,857). Each count matches independent tier-column anchors; Humana's additional
non-Part-D appendix is excluded. The shaded Anthem tier cells preserve entire wrapped names,
including potassium 8/10/20 mEq strengths. Fixtures cover both table halves, displaced headers,
inline small-font indicators, left-aligned utilization text, and headerless/index rejection.
California's single-column Anthem format remains a separate unsupported seam.

Serial archive replay refreshed all 55 protected source caches. Registry generation produced
identical bytes on a second run, with no archive edition/hash changes. Cached gate: 55/55 pass,
208 one-row legacy floors remain. Full gate: 301/510 pass, 209 need work; overlapping counts
164 missing extraction, 39 stale extractor, 40 below floor, 35 missing layout, one failed-page
source and five missing archives. No source-side failure or clinical finding was accepted.

Florida/Texas continuation: source-scoped readers recover 4,632 AHCA product rows on all 81
pages, Florida Blue 3,030 rows on 112 table pages, and Texas Performance 2,614 rows on 83
pages. All counts match independent age/tier-cell anchors. Reviewed floors: 3,706 / 2,424 /
2,092. AHCA's age values never become cost tiers; PA No, Yes and conditional auto-PA text
remain distinct. One missing minimum-age cell is retained as "not printed", without supplying
zero. Prime vertical cell rules preserve wrapped names and notes even in unshaded rows;
literal P/NP labels remain distinct from numeric tiers. NC's rotated multi-column Prime table
and IL's different coverage-header format remain unsupported, with no strengthened floor.

Texas Medicaid's generic parser counted 5,738 rows, including criteria/footer prose. The
scoped reader now emits 2,346 drug cells across all 74 main-table pages (11–84), floor 1,877.
Table dividers vary by class: deriving them from each header avoids splitting a right-column
brand into the left column. Independent cell rules retain wrapped names, blue subclass headings
are excluded, and explicit continuing drug grids preserve context across page breaks. PA
criteria, section headings and footer text never become drugs. Four-column appendices (85–88)
remain outside this reader; they need their own ingredient-aware parser before auditing claims
from them. Main-table listing status does not replace separate clinical PA criteria review.

Final continuation checkpoint: all 59 protected caches pass with the final extractor signature;
registry rebuilds are byte-identical. Full gate: 305/510 pass, 205 need work. Legacy one-row
floors: 204. Overlapping failures: 162 missing extraction, 38 stale extractor, 38 below floor,
32 missing layout, one failed-page source and five missing archives. No archive hash changed.

## Ohio / Georgia continuation — November 29

Ohio UPDL extracts 2,148 rows on 108 drug-table pages, excluding the example legend and
criteria-only pages; floor 1,719. Paired headers, their explicit PA legend and physical row
borders are mandatory. The clopidogrel 75 mg row is Preferred; potassium replacement is
outside this UPDL. Georgia Medicaid yields 2,326 rows on all 77 pages (floor 1,861), matching
independent P/NP cell counts. P/NP copayment status does not imply PA; PA/QLL remain separate.
CareSource Georgia yields 1,987 rows on 53 table pages (floor 1,590), matching numeric/OTC tier
anchors. Its wrapped header and tier syntax are accepted only in the explicit CareSource mode.

`npm run sources:replay [-- --only=<source-ID-or-URL>]` replays protected sources serially,
after checking every pinned local archive. It cannot combine with live/pin-update modes and
never changes pins or floors. Nonzero extractor exit, missing output despite a successful
exit, corruption or failed final validation all fail. CLI fixtures verify preflight before
execution, immutable pins, repeatable output, incompatible modes and the zero-output failure.

The replay also rechecks the extractor's hash after execution, so another editor changing it
mid-run cannot make an obsolete-signature pass look current. This is covered by a fixture that
changes the extractor while it runs. All 62 protected sources pass; a subsequent stable replay
preserved identical row bytes. Full source gate: 308/510 pass, 202 need work; 201 legacy floors.


North Carolina Prime reader specification (2026-11-29): the archived November 2026 Essential
QHP-S grid has two eight-column panels with rotated headings. Require every heading and
physical row/tier borders. Preserve literal tier A (conditional ACA benefit, not numeric Tier
1). Map only printed indicator columns to SP/PA/ST/QL/LD; retain ACA separately. Reject an
unrecognized grid or indicator rather than silently accepting partial extraction. Independent
checks must include numeric and A tier anchors, all five indicator counts, first/last rows,
wrapped names and exclusion of introductory examples/index pages. No payer coverage changes.

Reviewed result: 2,444 rows, including 124 literal-A rows, on pp.9–82; floor 1,956. All six
indicator counts match independent physical-column counts (see data-sources.md). All **63**
protected source caches pass. Full gate: **309/510 pass, 201 require work**; overlapping flags:
34 stale extractors, 34 below floor, 29 unsupported layouts, 162 missing extractions, one
failed-page document and five missing archives. **200** legacy one-row floors remain.
Row payloads and generated registry bytes are identical on repeat replay/build. The ignored
operational index refreshes access timestamps; it is not a byte-stable published output.

## Reader review — November 29

- Ohio UPDL: a table now ends at the next heading. 2,148 rows (621 repeats) became 1,453
  distinct rows; floor 1,719 → 1,162.
- Texas PDL: the page cut comes from the footer, recovering seven last-row products; 2,353 rows,
  floor 1,882.
- Generic PDL columns: a "Preferred Agents" / "Non-Preferred Agents" heading repeated inside a
  criteria table is no longer a product.
- A floor cannot see an inflated count, so the check also reports `DUPLICATE_ROWS` (over 10% of
  named rows repeat page + raw text) and `HEADING_ROWS`.
- `sources:replay` re-extracts (`--refresh`) instead of validating cached rows.
  `sources:check-cached` prints `NOT CHECKED: N of M documents` when the gitignored row cache is
  absent; add `--require-rows` to make that an error, as the push check does.
- `sources:build` keeps the reviewed layout for an unchanged url + sha when the row cache is
  absent, so a fresh clone no longer rewrites every layout to "unknown".



## Illinois Prime legacy floor, November 29

Reader contract: the pinned IL six-tier Marketplace edition has the exact header "Drug Name
Tier Coverage Requirements and Limits". Read each physical ruled tier-cell interval, keeping
wrapped drug names and limits in separate cells. A main grid with a missing header/rule fails;
the introduction's left-aligned coverage heading and the alphabetic index are not drug tables.
Success requires agreement with an independent tier/indicator count, not just a larger row count.

Recovered 3,768 rows on all 136 main-table pages (PDF 16–151); floor 1 → 3,015. Independent
word-position counts match every tier: 631 / 1,033 / 369 / 1,041 / 472 / 222 for tiers 1–6.
Independent indicator counts match PA 717, QL 1,354, LD 258 and SP 250. Count word centres,
not just top coordinates: first-row limit text starts slightly above the physical cell border.
Reviewed wrapped hydrocodone/ibuprofen, generic versus brand Synthroid, clopidogrel and
potassium rows. No archive hash, capture date or coverage claim changed. Registry generation
run twice produces identical bytes. Three synthetic reader/driver regressions cover wrapped
rows, absent headers/rules, dispatch and introduction isolation.

The common-six IL audit now reads every BCBS Illinois check: 84 OK, two NOT_FOUND, two
ambiguous, zero skipped. This does not clear the state: its seven other payers still have 927
skipped checks. Missing drug names and generic/brand thyroid matching require review; no
acceptances were created. Protected sources increase 63 → 64; legacy one-row floors 200 → 199.

All 64 reviewed archives replay successfully with the IL reader signature. A second IL
re-extraction exposed timestamp churn: row content matched, but `fetched_at` changed. The first
report claiming byte-identical JSON was premature. The follow-up fetch regression preserves
the prior date only when source hashes match; changed bytes still receive a new fetch date. Full strict gate: 310/510 pass, 200 need work, with
33 stale extractions, 33 below-floor results, 29 missing layouts, 162 missing extractions,
one failed-page source and five missing archives (overlapping categories). No legacy failures
were allowlisted. App tests: 5,778 passed; script fixtures and all 44 Python checks passed.

The corrected IL replay was run twice in an isolated output directory: both full JSON hashes
are identical (`cffeac33…`). The frozen-clock fixture also proves a changed edition gets a
new timestamp. All 45 Python checks and script fixtures pass.

After the timestamp correction, all 64 protected archives replayed successfully again with
zero unavailable caches or failures. Legacy sources remain outside the reviewed replay;
the full gate still fails their unresolved validation gaps.


## California Anthem single-column table, November 29

The archived California Select list uses a full-width drug/tier/limits table rather than the
other Select editions' two halves. Reuse its physical tier rectangles with the exact California
header and preserve wrapped drug/limit text. Read tier annotations (OC and $0) as notes; unknown
tier text or an identifiable unreadable main grid fails rather than silently dropping a page.

All 2,195 products on 91 main-table pages (15–105) match independent tier counts:
1,276 / 517 / 209 / 193 for tiers 1–4. PA 356, ST 53, SP 162 and LD 65 match independently;
1,310 printed QL mentions occur in 1,307 rows (three rows repeat the marker). Footer legends
must be excluded from indicator counts. Reviewed clopidogrel, levothyroxine and annotated
oral-cancer rows. Floor 1 → 1,756. Archive pins and clinical records are unchanged.
Common-six Anthem audit: 86 OK, one ambiguity, zero skips; Kaiser/Medi-Cal still skip 158 checks.
Protected sources 64 → 65; legacy one-row floors 199 → 198. No acceptance added.

All 65 reviewed archives passed serial replay. Two isolated California refreshes produced
identical row and index bytes; registry regeneration is also byte-identical. The full app
suite (5,778), script fixtures and Python checks passed before commit. The strict full gate
at the California checkpoint was 311/510 passing; legacy failures were retained.


## Alabama July edition, November 29

The older cited July 1 reference tool also uses the repaired Alabama table reader. Replay
recovers 1,457 rows on all 27 independently identified table pages (2–28); page 1 is explanatory.
Reviewed first/last rows, wrapped tobramycin and metformin products, no-PA versus PA columns,
and blank/none cells. Floor 1 → 1,166 is a regression baseline, not independent proof of every
drug claim. No source or reader code changed. All 66 protected caches pass; legacy floors
198 → 197. The full strict gate now passes 312/510 sources, with 198 still needing work.

The BCBS Alabama common-six archive backlog note was stale: registry source IDs resolve to
`sources/state-al-047b74f2fa1f6351.pdf` (Source+Rx) and
`sources/state-al-2813052508ec5c17.pdf` (Blue Advantage). Both archive hashes and reviewed rows
pass; there is no need to download those editions again under their old reference names.


## Formulary Navigator JSON, November 29

Two cited Virginia JSON URLs now have a scoped contract: require the pinned public profile,
nonempty Drug_Information, eleven-digit ASCII NDC strings, literal known tiers and boolean
PA/ST/QL/OTC fields. Group only identical product labels, tiers and gates, retaining every NDC.
Keep false PA separate from non-preferred status; never infer PA from that tier alone. Reject
conflicting coverage for one NDC before writing rows or changing its index entry.

Anthem Cardinal Care v78 (October 1, 2026) yields 40,265 product groups from all 169,059 unique
NDCs. Independent distinct-tuples counting matches the group total. NDC-weighted tiers match
90,890 Preferred / 78,169 Non-Preferred; weighted gates match PA 28,223, ST 0, QL 30,899 and
OTC 46,714. Product-group floor 32,212 replaces the one-row presence check. Four fixtures cover
identity, grouping/traceability, flags, malformed inputs, conflicting NDCs and atomic driver writes.
Protected sources 66 → 67; legacy floors 197 → 196. Existing clinical records are untouched.

Aetna Better Health VA v37 (November 1, 2026) fails closed: NDCs 33342058607 and 33342058507
are each listed under both Dapagliflozin and Dapagliflozin Propanediol, with Preferred/QL versus
State PDL Non-Preferred/no-QL status. Twelve further duplicate NDCs only vary label text.
Do not drop the contradictory records or select a winner. No output or reviewed floor is
created for this archive; it remains a source-side conflict requiring a corrected edition and
reviewed pin update. This is not an empty benefit or another unsupported-JSON parser gap.

All 67 reviewed archives pass serial replay. Two isolated Anthem JSON refreshes retain
identical row/index bytes. Full strict gate: 313/510 pass, 197 need work; Aetna stays blocked,
with no acceptance or changed pin. The VA audit reads 19 formerly unsupported HealthKeepers
checks (15 OK, three NOT_FOUND, one mismatch); its other document scopes remain unsupported.


## Kaiser California table geometry, November 29

California's three-column table has a multiline header and thin rules drawn per column;
Kaiser MAS has a different header and full-width borders. Reuse cell parsing with scoped
header/column validation and collect California's drug-column rules. Unknown populated tiers
or an identifiable unreadable table fail. Introductory examples and the alphabetic index stay
outside the main-table scope.

All 3,241 products on 88 pages (12–99) independently match tiers 1: 2,031, 2: 868, 4: 342;
MB 862, QL 462 and LD 14 also match. The preliminary 3,145 count omitted the first main-table
page and low-positioned words; full-page header/border checks resolved the difference.
Floor 1 → 2,593. Common-six Kaiser checks: 55 OK, three NOT_FOUND, four ambiguities, zero
skips. Medi-Cal still accounts for 96 skipped California checks. No source pins, clinical
records or audit acceptances changed. Protected sources 67 → 68; legacy floors 196 → 195.

Validation: 44 reader fixtures, all 68 reviewed archived replays and the full suite (5,778 app
tests) pass. Isolated double extraction and double registry builds produce identical bytes.
Full strict gate: 314/510 pass, 196 need work; the outstanding gaps remain visible.

## Highmark Formulary Navigator class results, November 30

The 127 cited result pages for site 8103967260 contain real five-cell drug tables; the
MassHealth-specific HTML reader returned no rows. A source-scoped reader now validates the
exact headers, one result table, publisher-declared result count and known icon/title pairs.
Only the primary brand/generic label becomes the drug name. Secondary generic references
are retained separately, outside audit matching; mobile class copies and legends are excluded.
Unexpected icons, changed titles, malformed cells or count mismatches fail before row writes.

Independent per-page checks match all 2,788 result rows and PA 1,372 / QL 1,142 / day-limit 379
markers. Numeric tiers: 1 = 839, 2 = 207, 3 = 1,738; four status cells are nonnumeric (three
member-note icons, one special tier). All literal status/notes remain in the extracted rows.
Tier 3's literal Non-Formulary label does not establish clean coverage. The auditor leaves such
coverage claims ambiguous; it also leaves 201 rows with opaque member/change/special-status
notes for policy review. No source claims or acceptance entries have been rewritten.

113 multirow floors now protect 80% of their observed rows (at least two). The 14 single-product
pages keep a one-row floor and remain outside multirow replay selection; the full source gate
still checks their current caches. The search landing page has no product table and remains
unsupported. Reviewed multirow sources 68 → 181; one-row sources 195 → 82. This count includes
14 known legitimate singleton result pages and does not mean 82 unsupported documents.
Two complete isolated extractions produce identical bytes for 127 row files plus their index.

Validation: all 181 reviewed archived sources replay with zero failures. Full strict gate
441/510 pass, 69 need work. Six Pennsylvania-guide audit: Highmark 103 OK, 34 ambiguous,
117 mismatches, zero skips or acceptances. Of the mismatches, 116 come from the auditor
conflating explicit nonformulary status with physical absence; one PA mismatch needs source
review. These are triage findings, not 117 proven data errors. Registry builds are byte-stable.

### Nonformulary claim semantics follow-up

The audit now distinguishes an explicit nonformulary designation from a literal claim that a
product is absent. Explicit absence remains contradictory when a row exists; a missing row
cannot prove a nonformulary designation. A nonformulary claim requires a source designation,
and any asserted PA/ST flags must also match. Unspecified legacy source status and opaque
notes remain ambiguous. Generic aliases cannot establish a named product's status.
Preferred rows with an explicit nonformulary tier retain that expectation; quoted exception
routing does not assert a PA icon. This fixes the tadalafil finding without changing its
already-correct record.

The same six-guide Highmark audit now yields 216 OK, 38 ambiguous, zero mismatches/skips or
acceptances. No clinical edits or review acceptances were used. The 38 findings still need
exact policy/name/strength review. Other payers in this audit retain 288 unsupported checks.

### Acceptance review boundaries, November 30

Raw source text alone no longer carries an older review across changes to claimed tier/reason
or decoded row facts. New claim/source fingerprints bind all matched rows and their archive
editions. The 274 older entries remain history and are not silently migrated. MA rerun:
2,221 OK, seven mismatches, 82 missing, two age-qualified, 214 ambiguities and 35 skipped;
zero accepted. Highmark six-guide result remains 216 OK / 38 ambiguous, with zero acceptances.
No clinical records or real acceptance ledger entries were changed.

### Table 3 archival pin, November 30

Captured and secret-scanned the cited MassHealth gastrointestinal table after a previous
manifest timeout. The saved edition has 35 physical drug rows and 28 PA indicators, and all
parsed facts equal the older 35-row cache. Floor 1 → 28. Archive integrity, current reader,
rows, layout and index now agree. No clinical record or capture-date change. Double row
extraction and registry generation are stable. Full gate 442/510 pass; 68 need work, including
four absent archives. Protected multirow sources 181 → 182; one-row floors 82 → 81.
