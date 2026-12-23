# Deterministic cell audit

Goal: re-check every record against its cited source with code, so an LLM agent only reads the
checks the tools flag, with the raw source row in hand.

```
extract (source_rows.py)  ->  audit (audit-cells.mjs)  ->  agent reviews ONLY flagged checks
        ^                                                          |
        |                      re-audit  <-  apply fixes via scripts (merge-gather / apply-*.mjs)
```

## Commands

```bash
# 1. Extract rows for one or more sources (URL or local path). Cached by sha256.
python3 scripts/source_rows.py "<url>" ["<url>" ...] [--out-dir data-gathering/rows] [--refresh] [-v]

# 2. Audit a state (extracts any missing source rows itself; --no-extract to forbid that).
node scripts/audit-cells.mjs --state=MA [--guides=ma-lipids,ma-ace] [--out=data-gathering/audit-ma-YYYY-MM-DD] [--strict]

# 3. Read data-gathering/audit-ma-*/summary.md, then open report.json for the flagged checks:
node -e 'const r=require("./data-gathering/audit-ma-2026-10-22/report.json");
  for (const c of r.cells) for (const k of c.checks) if (k.status==="FLAG_MISMATCH")
    console.log(c.guide,c.payer,c.class,k.kind,k.drug,"|",k.reason,"|",k.matched[0]?.raw)'
```

`data-gathering/` is gitignored (rows, raw bytes, audit output). Re-runs reuse cached bytes. A rows
file is re-derived when its reader or any shared code changes (a PDF library upgrade counts), when
`route()` would now give the document another reader or other arguments (recorded in
`<sha>.route.json` beside it), or with `--refresh`. With `--strict` the exit code is 1 when any finding is neither fixed nor accepted (mismatch, not found, ambiguous), or when more checks were skipped than read.

## What the extractor emits

`data-gathering/rows/<sha256>.json` = `{url, sha256, fetched_at, layout, stats, rows[]}`;
`index.json` = `{url: {sha256, fetched_at, rows, layout}}`.

| layout | documents | row fields | row boundaries |
|---|---|---|---|
| `optum` | Tufts Value Direct, Harvard Pilgrim Select (OptumRx PDFs) | page, drug, tier, flags, notes, section, raw | horizontal rules / rectangle edges |
| `mgb` | MGB Health Plan (FormularyNavigator PDF) | page, drug, reference (brand), tier (`1`-`6`, `MC`, `$0`), flags, notes, raw | shaded rectangles per row |
| `bcbs` | BCBS MA Comprehensive Covered Medication List | page, drug, tier, flags, notes, section, label (generic/brand), raw | a "Generic drug"/"Brand drug" label starts each row |
| `mhdl` | MassHealth `pubtheradetail.do?id=N` and `pubdruglist.do` | table, drug, brand, class, pa (full status text), flags, notes, raw | `<tr>` |
| `pdlcols` (generic) | Any Medicaid PDL with status columns (PREFERRED / PREFERRED WITH PA / NON-PREFERRED) | page, drug, status, flags (PA for non-preferred and with-PA), section, raw, generic | the column a cell sits in; a column starts halfway between its header label and the previous one (labels are centred in TX/NC) |
| `tiered` (generic) | Commercial / Part D lists: Drug Name \| Tier \| Requirements, one or two halves per page | page, drug, tier, notes, flags, section, raw, generic | a wrapped drug name is closed by the line that carries its tier |
| `carefirst-mupdf` | CareFirst MD/DC exchange formulary with broken pypdf font coordinates | page, drug, tier, notes, flags, section, raw, generic | PyMuPDF word coordinates, explicit three-column header and horizontal row rules |

Bytes come from the archived edition the records cite (`sources/manifest.json`, newest entry per URL);
`--live` fetches today's edition, and a different sha256 means the document was reissued.

Flags are the uppercase codes found in the notes (`PA ST QL SP AL OTC HCD MC ...`). `raw` is the row's
text exactly as extracted; every audit verdict quotes it.

Why the PDF paths use pypdf's layout runs: the plain text visitor glues `drug  tier  notes` on one
baseline into a single string (a tier digit then looks like part of the drug or the notes). The
extractor takes per-run text from `pypdf._text_extraction._layout_mode.text_show_operations` (private
API, pinned to pypdf 6.x) which keeps column gaps as runs of 3+ spaces. Row membership comes from
rules/rectangles because side cells are vertically centred against multi-line drug cells.

CareFirst fallback (2026-11-28): pypdf's plain-text visitor can look populated while all x
coordinates collapse, and layout extraction can divide by zero on font height. The trigger is
**no parsed rows or a reader exception**, not plain-text length. An optional, already installed
PyMuPDF reader handles only the explicit supported table. It preserves wrapped notes within ruled
rows and excludes dot-leader indexes; generic column state is reset on unparsed pages so the
language appendix cannot become a fake tier row. Missing PyMuPDF is reported, never auto-installed.

Live CLI check of `sources/state-dc-4bf6ff8e7920b90a.pdf`: 3,968 rows on 175 table pages, 55
index pages excluded. The DC common-six audit now gives CareFirst 87 OK, 5 NOT_FOUND and 2
AMBIGUOUS of 94 checks, zero mismatches/skips. The remaining seven need source review; the
other payers' missing layouts remain open. Reproduce without a network fetch:

```sh
python3 scripts/source_rows.py sources/state-dc-4bf6ff8e7920b90a.pdf --out-dir data-gathering/carefirst-check
node scripts/audit-cells.mjs --state=DC --guides=dc-acid-reflux,dc-thyroid,dc-oral-steroids,dc-antibiotics,dc-bph,dc-loop-diuretics --no-extract --out=data-gathering/audit-carefirst
```

For the audit command, extract using the reference URL into the default rows directory first;
the URL resolves to the committed archive. The first command above demonstrates the local reader
alone. Tests in `scripts/tests/test_source_rows.py` cover wrapped rows, PA**, indexes, and recovery
after empty specialized parsing or a font exception.

## Full MassHealth PDF alphabetic list

`pubdownloadpdfcurrent.do` uses `mhdl-alphabetic`, reading the explicit Alphabetic List and
stopping before clinical-criteria tables. Hanging indentation preserves continuations across
blocks, columns and pages; PA thresholds and brand `#` exceptions stay in the notes. It is a
listing/flag reader, not an approval-criteria parser. Run using the canonical URL to select this
source-specific reader. A 3,000-row floor guards an empty or truncated extraction.
The November 16, 2026 edition yields 5,325 rows on 69 alphabetic-list pages. Drug names are
assembled from individual line coordinates: text blocks can merge a continued page reference
and the next alphabet heading. A sweep found no page-reference/status fragments as drug names.

The MHDL parser is `html.parser` with entity decoding. A bare `<` before a space or digit is plain
text there, so `PA - < 10 years and PA > 3 units/day` survives intact (a regex parser once turned it
into `PA`). Commented-out markup is ignored.

## What the audit checks

For each record: the preferred agent (`coverageSourceIds` + `restrictionSourceIds`), each `paRequired`
item and each `alternatives` item (own `sourceIds`, falling back to the record's). Source URLs resolve
through the guide's `references`. A drug string is split into targets (and/or/`;`/`,`), salts, forms and
strengths are stripped, ER/XR/XL/CR/SR/LA fold to one modifier, and rows match by exact name+modifier
first, then same-name-different-form, then partial. Parenthetical names are fallback aliases only (so
`(generic Crestor)` never swaps a generic claim for the brand row). Strength numbers narrow
multi-row matches. Brand and generic names on a row both count. A claim written "(generic X)" keeps
only the rows the list marks as the generic of X (`genericReference`: Nebraska, Virginia), when any
does; "Xopenex" and "Xopenex HFA" are different references.

| status | meaning |
|---|---|
| OK | claim consistent with every matched row |
| NOT_FOUND | no row matches the name (for a `nonformulary`/`noCoveredAgent` claim, absence is OK) |
| FLAG_MISMATCH | no-PA claim but the row has PA; PA/step claim but the row shows neither; nonformulary claim but the row exists; no-step claim but the row has ST; tier differs |
| AGE_QUALIFIED | row PA or age limit (AL) is age-bound and the record text never mentions age |
| AMBIGUOUS | matched rows disagree, only a low-confidence (partial/form) name match, or a quantity/other condition on the PA |
| SKIPPED | no extractable rows for the cited sources, or non-specific drug text ("all other statins") |

Low-confidence name matches can never produce FLAG_MISMATCH (they degrade to AMBIGUOUS).

## Agent review step

Open only checks that are not OK/SKIPPED. For each, the report carries `matched[].raw` (the source row),
`page`/`table` and the source URL. The agent decides: tool false positive (note why), record wrong (fix
via the merge/apply scripts, never hand-edit the dataset), or source unreadable (log in `issues.md`).
Then re-run the audit; the check should flip to OK. Track the false-positive rate per payer in the
summary you hand back.

## Adding a document layout

1. Run `python3 scripts/source_rows.py <url> -v`; if `layout` is `none`, no header was recognised.
2. Dump a table page's runs (`ps = scan_page(page)`; print `ps.groups`, `ps.seps`, `ps.spans`) and find:
   the header words, whether rows are bounded by rules/rectangles (`ps.seps`) or start with a label.
3. Add header detection to `detect_layout()` (return `(layout_name, header_y)`).
4. Rule-bounded tables: reuse `groups_by_row` + `parse_row_groups` (set `right_min`, `status_zone`, the
   tier/status regex). Label-started tables: copy `parse_bcbs_page`.
5. Extract flags via `extract_flags`; keep `raw`. Re-run on the document and spot-check 5 known rows by
   hand, plus the tier/None-tier counts (`index.json` + the rows file `stats`).
6. If a name column carries abbreviations the matcher should ignore (`SOSY`, `TBEC`), add them to `NOISE`
   in `audit-cells.mjs`.

A document that needs its own reader gets its entry in `route()` (or a table only `route()` reads).
Those are outside the reader signatures, so adding one stales only the documents it moves. A helper
that a second reader starts to share still becomes shared code and stales everything.

### State Medicaid PDL readers (2026-12-22)

A state PDL whose first two pages carry a string in `STATE_PDL_SIGNATURES` goes to its own PyMuPDF
reader instead of the generic layouts. Each writes preferred rows as "Preferred" and non-preferred
rows as "Non-preferred (requires prior authorization)" with flag PA, and each has a fixture test in
`scripts/tests/test_source_rows.py`.

- **`nyrx-pdl-mupdf`** (NY Medicaid PDL): preferred and non-preferred columns, red superscript marks.
  A preferred row needs PA only where it is marked (or its class is CDRP). `CC` or `ST` on the class
  bar sets `classCriteria`: the audit returns AMBIGUOUS instead of contradicting a PA claim, because
  the criteria are printed in the right-hand column.
- **`virginia-pdl-criteria-mupdf`** (Virginia Medicaid PDL with SA criteria): preferred,
  non-preferred and criteria columns, one product per line, wrapped names joined. The column gives the
  status; fonts do not (some preferred pages are italic). PA on a preferred row only where the class
  says every agent needs a clinical SA with no condition. `classCriteria` marks `*`/diamond classes and
  products and "Routine PDL edits plus" blocks, so a PA or step claim there is AMBIGUOUS; a
  covered-without-PA claim is still OK, so conditional rules (age, duration) need a human read. A blue
  highlight is brand preferred over generic. Name wrapping is heuristic: after a new edition, read the
  rows that start with a dosage form.
- **Virginia Medicaid MCO lists.** Sentara's Medicaid edition is a ruled list with `Generic`/`Brand`
  tiers. Aetna's NDC export files two dapagliflozin NDCs twice with different coverage; both rows are
  kept and marked for review (`FORMULARYNAV_CONTRADICTORY`, at most 10 NDCs). A `State PDL
  Non-Preferred` row with no PA flag still needs service authorization (Virginia PDL p.1).
- **`ppmco-mupdf`** (Priority Partners, MD): ruled rows; "Opioid PA" is a dose condition.
- **`connecticut-pdl-mupdf`** (CT Medicaid PDL): four ruled columns per page, read down each column;
  page 1's first column is the legend. Only preferred products are printed, so every row is
  "Preferred" and a non-preferred drug audits as NOT_FOUND (read it against the state's drug search
  spreadsheet, which has no reader). Grey cells are class headings. A bold product is a preferred
  brand whose generic is non-preferred (`genericNonPreferred`, which answers a "generic of X" PA
  claim). Green and blue product cells are step-therapy and clinical PA classes, whose preferred
  products are exempt. Only Repatha rows carry PA; opioid rows carry a conditional MME PA note.
  Text comes from `get_texttrace`, because `get_text` merges a clipped name with the next column.
  A "PA only above N/day" claim comes from the Optimal Dose List and is not checked against rows.
- **`minnesota-pdl-mupdf`** (MN uniform PDL): a bold class heading, then Preferred | Nonpreferred side
  by side. A line continues the product above it when it starts with "(", a digit, "W/", "PUMP",
  "PEN" or a lower-case word, or the line above ended in "," "-" "/" "&" or a conjunction. "See ..."
  notes and "*" footnotes are not products.
- **`indiana-supdl-mupdf`** (IN statewide uniform PDL): ruled boxes with Preferred | Non-preferred |
  PA criteria columns. Segments are cut at the header bounds and at each bullet cluster, since a
  sub-list can sit beside another. A heading with "*" points to a footnote in the PA column; its rows
  get "PA only when: ..." and no PA flag. "– continued" classes keep the previous name and subclass.
- **`southcarolina-pdl-mupdf`** (SC Medicaid PDL): PREFERRED | NON-PREFERRED, split at the midpoint
  between the two headers. Upper-case bold lines are classes, mixed-case bold lines class notes; a
  class note saying clinical criteria apply to all flags every row. A superscript "1" adds a note.
  The diabetic-supply pages give one row per product with its NDC notes.
- **`louisiana-pdl-mupdf`** (LA PDL/NPDL): class | PDL | NPDL columns at x 182 and 429, read by word
  because spans cross columns. "Continued" is stripped from a class; "(See ...)" becomes a note. Pages
  without an NPDL header (cover, appendices) are skipped.
- **`arkansas-pdl-mupdf`** (AR Medicaid PDL): the class is the bold upper-case line above "Updated:";
  "PREFERRED ..." and "NON-PREFERRED ..." lines open lists and their label is kept. "*" (clinical
  criteria) and a "WITH CRITERIA" list flag PA. Reading stops at REVISION HISTORY; the footer cut is
  taken from the "Orange Text = Important" line on each page.
- **`idaho-pdl-mupdf`** (ID Medicaid PDL): column edges come from the blue header row. A line outside
  the yellow product cells is the class heading; a light-blue row across both product columns is a
  subclass. Superscript codes: CC, DS and PC flag PA, QTY flags QL, AGE flags AGE, PAD and NR are
  notes. Additional Criteria text is a note on every row of the class. Wraps are indented 3.6pt, but
  the HIV combinations wrap at the column edge, so an open parenthesis or a trailing conjunction also
  joins the next line.
- **`montana-pdl-mupdf`** (MT Medicaid PDL): column edges from each Preferred Agents | Non-Preferred |
  Non-Preferred Cont. | Limitations header row (one table is shifted 4pt). Markers: % and @ flag PA,
  # flags QL, * notes a generic available without PA. Limitations text becomes class notes; "clinical
  criteria applies to this class" flags PA and "quantity limits apply to this class" flags QL on every
  row. A class heading can start a point above the page header's last line, so the body cut uses the
  span's bottom edge.
- **`alaska-pdl-mupdf`** (AK Medicaid PDL): one line per product and strength, 5.5pt apart. Each row is
  anchored on its ON/OFF cell (legend: ON preferred, OFF non-preferred); the drug is brand name plus
  strength, the generic name is `genericReference` and the market basket is the section. Any text left
  outside a row, other than the footer, is an error. The source repeats 79 lines on the same page, so
  distinct rows are 5,546 of 5,625.
- **`wisconsin-pdl-mupdf`** (WI ForwardHealth PDL quick reference): four ruled panels per page, each
  name | DR / SCN | P or NP, under white-on-black class bars. NP is the list's "requires PA". The status
  cell's colour names the PA form (key on p.1) and is kept in the notes; an unknown colour, or a ruled
  row with no P or NP, stops the run. A coloured P cell (growth hormone, PCSK9, weight management) is
  preferred and flagged PA: only the weight class says so in words, the other two are read from the
  colour. DR (diagnosis restriction) is a note, not a PA flag. "*" footnotes apply to the starred
  products of their class; one naming an age sets AGE. NOTE rows and the "Brand Name Drugs with Generic
  Copay" table are not rows. A white P cell has no PA mark, which does not show that the class has no
  clinical criteria.
- **`westvirginia-pdl-mupdf`** (WV PDL): Preferred | Non-Preferred | PA Criteria under 12pt class
  headings and grey subclass bars. PA comes from the non-preferred column, a CL or CL/PA superscript on
  the product, class or subclass, a class that says all agents need it, or a class band pointing to
  "Full PA criteria". Preferred products with AP or a starred condition are flagged PA with a
  "PA condition:" note, so the audit reads them as conditional. Age rules set AGE, "Quantity Limits"
  footnotes set QL. A class-wide AP superscript on a preferred product is a note only. Wrapped names are
  joined on textual signals (nothing is indented), and lines where the source runs two products together
  are split. Reading stops at "Miscellaneous Covered Agents", whose names have no preferred status.
- **`nebraska-pdl-mupdf`** (NE Medicaid PDL): Preferred Agents | Non-Preferred Agents |
  PA/Class Criteria, with column edges read from each navy header row. The bold heading above the
  header is the class; a bold line between two rules heads a subclass. A table ends at the next
  heading or the "Unless otherwise specified" footer. Legend codes: CL flags PA, QL and AL keep their
  flags, NR ("not reviewed") is a note. A code on a class or subclass heading applies to every row
  under it, so preferred products can carry PA. "CL" means "Prior Authorization / Class Criteria
  apply", which does not say whether a preferred product needs a form or only has to meet criteria.
  "(generic X)" is stored as `genericReference`.
- **`maine-pdl-mupdf`** (MaineCare PDL): category | coverage | preferred | coverage | step order |
  non-preferred (PA required) | footnotes | criteria, at fixed column rules that the reader checks on
  every page. A product is anchored on its MC or MC/DEL coverage indicator; a number in the step
  column flags ST. Numbered footnotes follow their superscript: an unconditional PA sentence flags PA,
  a conditional one (age, quantity, concurrent drug) becomes a "PA only when:" note on a preferred
  row, a dose or quantity limit flags QL, and a required trial before a preferred product flags ST.
  Criteria prose goes to `criteria`, not `notes`. Lines without an indicator (the p.10 diabetic
  supplies, the p.35 bipolar step-order chart) are not rows and are listed in
  `stats["skipped_lines"]`. The Dosage Consolidation List (pp.54-58) and pain policy are skipped.
  The source repeats 3 lines, so distinct rows are 3,787 of 3,790.
- **`newmexico-pdl-mupdf`** (NM Medicaid PDL effective 2027-01-01): ruled tables, "Preferred product" or
  "Non-preferred product" | strengths and forms | Notes, under a 13pt class heading. Strengths are stored
  in `strengths`, which the audit reads when it narrows rows. A preferred row has PA only when its Notes
  cell says so ("PA if age ≥ 18", on four tretinoin rows, is the only note in this edition); an unread
  note stops the run. Lower-case names with a brand in parentheses are generics. 2,361 rows on pp.5-145.
  The source lists diazepam intensol as both preferred and non-preferred (p.47). The July 2026 edition has
  a different layout and is not read by this reader.

The Vermont PDL still goes through generic `pdlcols` and is not right: about 4,500 of its 9,335 rows are
PA-criteria prose, column captions ("(PA required)") or bullets read as drugs.

## Known limits

- **Generic layouts are noisy (2026-11-22 baseline).** Over the 15 common-drug states, Sonnet reviewers
  found 6 real errors in the first 221 flagged checks (97% false positives). Recurring causes, in order:
  two-column or wrapped tiered PDFs (UHC, BCBST, BCBS NC, Florida Blue) leave common generics
  NOT_FOUND; a different form's row matches (ophthalmic erythromycin for oral, Dificid for generic
  fidaxomicin, packet vs capsule in the other PDL column); a `nonformulary` claim (UHC E code) is read
  as "absent"; classes a Medicaid PDL deliberately omits come back NOT_FOUND instead of SKIPPED. Fixes
  to try next: x-band column parsing instead of character columns, require a form match and skip
  ophthalmic/topical sections, map outcome nonformulary to "listed as excluded" rather than "absent".
  Until then the flagged list is a review queue, not an error count.

- Unsupported sources are SKIPPED, not OK: PA form PDFs, plan policy PDFs, the BCBS formulary guide and
  July-2026 removals list (prose, not tables), the HTML medication look-up, and any URL that 404s.
  `summary.md` lists them with the number of checks they leave unaudited.
- Matching is by name, not NDC. Items like "Nifedipine extended-release and IR tablet" are split on
  `and`; unusual phrasing can parse to the wrong target or none (NOT_FOUND noise).
- A note that mixes PA for one strength and none for another is only caught when strength narrowing finds
  the right row; otherwise AMBIGUOUS.
- Row text reflects the PDF at extraction time; the document can move (see `docs/` notes on rotting PDL
  URLs). The audit does not re-verify that the cited URL is the current edition.
- Conditions on PA (`members N and older`, quantity ceilings) are classified by keyword; read `raw`.
- Tier checks run only when the record's `tier` text contains `Tier N` and the source has a numeric tier.
- Uses pypdf's private layout API; a pypdf upgrade may need `layout_groups()` re-checked.

## Reviewed false positives (`scripts/data/audit-accepted.json`)

After every flagged check is reviewed and the real errors are fixed with
`scripts/apply-cell-fixes.mjs`, record what is left as reviewed:

```bash
node scripts/audit-cells.mjs --state=MA --no-extract --accept-remaining
```

Each current accepted entry binds guide, payer, class, check kind, drug and status to two
SHA-256 fingerprints. `claimFingerprint` includes the expectation, complete claim text and
tier. `sourceFingerprint` includes source URL/edition/layout and every matched decoded row
plus derived audit facts, including rows beyond the six-row report preview. Changing the
claim, decoded flags or archive edition invalidates reuse even if raw text and verdict stay
the same. Unchanged synthetic reviews reuse successfully across separate CLI runs.

The 274 older raw-only entries remain review history; they cannot establish what claim and
parsed facts were originally reviewed and are no longer reused. Re-review currently recurring
findings; do not backfill fingerprints from current data or bulk-accept them to restore old
counts. Only run `--accept-remaining` after review has cleared every remaining flag.

MA, 2026-10-22: 2,020 checks → 36 real errors fixed (22 MassHealth, 14
commercial), 125 reviewed false positives accepted, 0 open, 35 skipped
(prose PDFs and one 404 with no extractable rows).

Alabama readers (2026-11-28): the explicit Medicaid NO PA / PA three-column table now
uses thin-rectangle row rules and grey section bands (including policy prose). It extracts
1,463 drug cells on 26 pages without treating `none` or class notes as drugs. Blue Advantage
uses the explicit three-column header, horizontal row rules and vertical column borders;
centered headings are not boundaries. Numeric tiers are enabled only for this source URL.
It extracts 2,235 rows on 72 pages; both archive/extraction gates pass with reviewed floors
of 1,000 and 2,000. Fixtures cover wrapped notes, numeric-tier scoping, Medicaid PA columns,
clinical-criteria notes and headerless rejection.

Source+Rx rotated headings: the Alabama commercial source uses a separate two-half PyMuPDF
reader. Each row needs a numeric tier in the tier cell; PA/ST/dispensing flags come from their
own six physical columns, including any printed limit text. 4,298 rows on 128 pages; minimum
3,500. No index page has the required rotated column headers. Brand matching uses explicit
BRAND - ingredient rows; a generic row's parenthetical reference brand cannot supply an exact
brand alias. This avoids a false Dexilant step mismatch while preserving its real ST rows.

MA follow-up specification: when an alias removes parenthetical text, inherit the original
row's dosage-form qualifiers if the alias has none. Thus Avelox (injection) cannot match an
oral-tablet claim merely through the bare brand name. Treat powder/packets as a distinct
form. Recognize affirmative written-out "Prior Authorization required for…" notes and keep
the quantity/age condition, while rejecting negated phrases. Test these semantics separately
from the live formulary inventory. Do not accept unmatched products to improve audit totals.

PA subject scoping: a clause explicitly about "the plan's other … products" or "its other
… drugs" must not make the named product PA-required. Preserve an affirmative PA clause about
the named product in the same note. Keep this claim normalization pure and fixture-tested;
do not edit the valid ReadyFlow coverage note or accept the false mismatch.

DC PDL / AmeriHealth readers (November 28): explicit paired Preferred/PA headers plus physical
column dividers keep separate bullet glyphs on the correct side. Bullets start rows; wrapped
lines extend them only within the table border. The PDL yields 1,963 rows on all 61 table pages
(pp.8–68); cover/intro and change-summary pages are excluded. AmeriHealth uses explicit
Drug/Tier/Notes headers, physical columns and thin-rectangle row borders: 5,264 rows on 210
pages; 22 index pages are excluded. F/NF/CO remain source codes; NF preserves the legend's
PA requirement without inventing a numeric tier. Reviewed floors: 1,700 and 4,500.

Kaiser MAS reader specification: when the archived Marketplace PDF has an explicit Name of
drug / Drug Tier / Restrictions/Limits header, use physical column dividers and horizontal
row rules. Preserve the complete tier cell, including comma-separated 1/2/3/MSD values;
MB belongs only to restrictions, never tier or drug name. Wrapped names and restrictions
remain in their row. Reject headerless/index pages and invalid tier cells. Fixture success:
furosemide tier `1, 3` with MB, potassium `1, 2, 3, MSD` with MB, and wrapped PA/QL stay separate.
This source-specific approach avoids changing tier inference for other payer layouts.

Kaiser MAS mixed-tier repair (November 28): the source-specific ruled-table reader yields
1,675 rows on all 40 table pages (4–43), excluding seven intro/index pages. Furosemide now
retains tier `1, 3` and MB; broad potassium retains `1, 2, 3, MSD` and MB. No form-specific
benefit is inferred from these mixed rows. The exact oral microencapsulated potassium row
remains tier 1. Focused source gate and fourteen row-reader fixtures pass.

Absence-match specification: when a named product is absent and only its parenthetical alias
matches a generic ingredient row, that alias cannot establish an exact contradiction. Mark
its match confidence low so a conflicting verdict becomes AMBIGUOUS, retaining source rows
and fingerprints for review. An exact primary product match still produces FLAG_MISMATCH;
covered/PA generic aliases keep their existing behavior. Do not turn these checks into OK.

UHC commercial reader specification: the archived January 2026 PDL has two independent
Drug Name / Drug Tier / Requirements & Limits columns. pypdf merges their glyph streams,
so read PyMuPDF lines instead. Require explicit headers; accept only tier 1–4 or E in the
tier column. A tier starts a row and subsequent wrapped name/limit lines stay within that
half until the next tier or bold class heading. Exclude the marginal B/g symbols, headers,
footer and index. Preserve E as a source code without inferring its state-specific meaning.
Fixtures cover two halves, wrapped names/notes, class boundaries and headerless rejection.

UHC January 2026 commercial verification: 2,637 rows on all 44 formulary pages (7–50);
36 introductory/index pages excluded. Visual/text spot checks on p.17 preserve clopidogrel
Tier 1, PLAVIX E, and separate olanzapine tablet/dispersible rows. Potassium rows on p.33
remain three separate Tier 1 entries. Reviewed floor 2,000; the prior 1,090-row cache had been
stale and reran to zero through pypdf. No clinical data or state-dependent E policy changed.
Full 5,636 app + 48 script tests pass. Registry URL ordering now uses code points, independent
of locale, with a mixed-case/non-ASCII fixture. Archive edition pins remain unchanged.

November 28 independent reader review: UHC has 2,637 physical tier anchors and AmeriHealth
5,264 status anchors, matching their emitted rows. Kaiser has 1,841 physical tier cells but
emitted only 1,675 rows. Its shaded class-heading rectangles replace thin rules; excluding
the rectangles merged adjacent rows into invalid multi-tier cells. Read both vertical edges
of every full-width rectangle, including shaded headings. A driver fixture must recover drugs
before/after the shaded heading, preserve their separate tiers and attach the new section.

The inherited-header question also has a reproducible synthetic case: a blank page between
a header-bearing tier table and a headerless continuation drops the latter. Preserve inherited
tier columns only across whitespace-only pages; nonempty index/unsupported pages still clear
them. The fixture must exercise both cases through the PDF driver. No archived document is
claimed as a live reproduction of that edge case.

Maryland UHC PDP review specification: the generic text reader's 1,883 rows include marginal
C1 glyphs, Brand/Generic markers inside names, wrapped-name spillover and appendix content.
Require the exact four-column Drug name / Brand or Generic / Drug tier / Coverage rules header.
Read numeric tiers only from their column and G/B only from its column. Tier anchors start
rows; preserve wrapped drug/limit lines and bold brand names. Full-width shaded section bands
end rows; bold text alone does not. Reject quantity-limit and non-Part-D appendices without
this complete header. Scope the reader to the pinned PDEX26PD0348627_001 edition. Its cover
correctly says benefit year 2026, last updated October 1, 2025; these dates are not interchangeable.

PDP identity rule: a G (generic) row's parenthetical “Generic Macrobid/Macrodantin” text is
reference branding, not a separately listed brand. Keep these aliases out of exact brand
matches, using the same rule already applied to Source+Rx generic reference names. Preserve
actual B brand rows and their form qualifiers; fixture and live audit must show no false
brand-presence contradiction. No coverage record or audit acceptance changes for this fix.


### Explicit scope validation (2026-11-29)

The auditor validates command arguments and every requested guide before extracting any
source or creating reports. A mixed valid/misspelled guide list must fail, as must a guide
from another state, an empty selector, unknown/repeated flags or a value on a boolean flag.
Validation in the CLI covers both direct invocation and the state wrapper. Wrapper-only
validation would leave direct calls vulnerable to partial reports. An isolated temporary-repo
fixture verifies failure without extraction/output and a valid selected-guide report.

NC common-six rerun after the Prime reader repair: 260 OK, zero acceptances, four NOT_FOUND,
33 FLAG_MISMATCH, nine ambiguous and 122 skipped. These are findings to review, not a clean
pass or automatic data changes. Exact requested IDs: nc-acid-reflux, nc-thyroid,
nc-oral-steroids, nc-antibiotics, nc-bph, nc-loop-diuretics. The earlier misspelled two IDs
produced only a four-guide report; explicit scope validation now prevents that error.


Reviewed-fix write specification (2026-11-29): when an exact label exists in both
`alternatives` and `paRequired`, `removeItem` must specify `collection`. An omitted or invalid
collection is an error. Any unmatched or invalid operation makes the entire batch fail
without writing, including valid operations earlier in the batch. This prevents a duplicate
alternative cleanup from deleting the PA barrier or partially applying a review file. The
isolated CLI fixture verifies both failure atomicity and explicit removal preserving the
barrier/citations. Unambiguous legacy removals retain their behavior.

After reviewed NC corrections, the six-guide audit is 261 OK, zero acceptances, four NOT_FOUND,
31 FLAG_MISMATCH, nine ambiguous and 122 skipped. BCBS NC's remaining mismatch is the solution
step flag on p.23; the other 30 are UHC findings, including E-tier versus not-printed semantics.
All 122 skips are Medicaid. 806 alternative notes trigger the existing PA/step detectors across
the dataset; these are unreviewed role candidates, not automatically valid migrations.

## Cache provenance inside audits (2026-11-30)

`--no-extract` skips extraction, not validation. A nonempty cache must agree with the pinned
registry edition and index, current `source_rows.py` signature, reviewed row floor, recognized
layout, row-shape guards and failed-page checks. The auditor and registry share the same cache
validator. Invalid cached facts are ignored; `report.json.sourceIssues` identifies the URL and
reason codes, and a wholly skipped strict audit exits nonzero. Archive byte integrity remains
the separate source-registry gate; the auditor does not re-download or re-hash all archives.

MHDL Table 3 had 35 old rows but no archive/pin. A live targeted read still has 35 rows, but
fresh extraction alone cannot validate that source edition. Keep it unpinned until the
archive is captured, scanned and reviewed; do not substitute cached rows for provenance.

## Route/form separation and unnamed generic evidence (2026-11-30)

Spec: when both product labels name a dosage form, a shared route cannot override disjoint
forms. Vaginal insert and cream must not match; neither may oral tablet/capsule or oral vs
inhaled liquid. A route-only oral name still allows oral solids/liquids/powders. An entirely
unknown form remains a candidate, rather than an asserted incompatible form. With no claim
form and some named solids, remove explicitly non-solid rows but retain unnamed-form rows.
Conflicting facts must remain ambiguous. If no named strength matches, mEq differences have
the same low confidence as mg/mcg differences.

Pure and isolated CLI regressions first reproduced the errors and now pass (15 tests).
MA audit after correction: 2,222 OK / 82 NOT_FOUND / four FLAG_MISMATCH / two AGE_QUALIFIED /
216 AMBIGUOUS / 35 SKIPPED / zero ACCEPTED. Cream no longer contradicts the Imvexxy insert
absence claim; generic statin evidence is no longer discarded in favor of a named capsule.
A newly exposed potassium 20/40 mEq false mismatch led to the explicit mEq regression.
No data changes or blanket reviews. Remaining four mismatches include gastric/osmotic
metformin, brand/generic dapagliflozin, Tirosint-SOL versus an unnamed-form generic, and a
grouped doxycycline label. These are review inputs, not four confirmed clinical errors.
Full suite: 5,786 app tests plus script/Python fixtures pass.

## CountyCare preferred-status grid (2026-11-30)

Spec: only the two pinned CountyCare Q1/Q3 URLs select this reader. Require the exact
three-column header. A drawn tier-cell rectangle must produce exactly one known status
with a named drug; fail on missing/unknown cells. Preserve wrapped drug/limit text and
literal status, add PA only for Preferred-PA or an explicit note. Front matter, legends
and indexes have no matching table cells. Generic reference brands remain reference-only.

Reused CareFirst's physical-cell parser with an opt-in literal-tier mode; other source modes
retain their old tier grammar. Unit fixtures cover wrapped limits, opt-in scope and rejection
of unknown/missing physical cells. 49 reader tests and 16 name/fact tests pass. Independent
per-page tier counts and all six restriction totals agree for both editions (see data-sources.md).

Full 184-source replay passed. The 14 known Highmark singleton pages were refreshed
separately because the shared reader signature changed. Whole-source gate: 444/510 pass,
66 need work; CountyCare six-guide audit: 103 OK, 11 ambiguous, one missing, no mismatch
or skipped/accepted. The count/fact review closes extraction floors, not these clinical gaps.

CountyCare checkpoint validation: full suite passed (5,791 app tests plus script/Python
fixtures); production build passed with the existing large-chunk warning. No dependency changes.

## Successful rows still require a confident product/strength match (2026-11-30)

PR #43 review found that a nonformulary 10 mg row could validate a 20 mg claim because
only non-OK verdicts were downgraded for low match confidence. Spec: no low-confidence
match can establish a claim, even when the candidate row agrees. All such outcomes remain
ambiguous; exact source facts remain visible. No audit acceptance or clinical record changed.

Regression first reproduced false OK. Isolated --strict now exits 1 for 20 mg with only
10 mg evidence and 0 after the claim is changed to the actual 10 mg source strength.
MA: 1,979 OK / 82 missing / four mismatches / two age-qualified / 459 ambiguous / 35 skipped.
Highmark six guides: 186 OK / 68 ambiguous / no mismatch, missing or accepted (288 other-payer
checks skipped). The higher ambiguity counts reveal uncertainty previously hidden by an OK
verdict; these are not newly confirmed clinical errors.

Full validation after the confidence correction: 5,791 app tests, script fixtures and
49 reader tests passed; all 184 protected source caches pass. Review finding 4735435376 addressed.

## Explicit reviewed singleton floors (2026-11-30)

Spec: minRows=1 is reviewed only when source-row-floors.json explicitly contains that URL
with value 1. The implicit legacy default does not confer review. Multirow selection remains
unchanged. Both cached and replay modes use this same selection and retain every provenance,
archive, shape, signature and minimum-row check. A valid singleton passes; collapse to zero
fails; an unreviewed legacy URL remains outside the protected set.

Added explicit floor 1 for the 14 Highmark result pages previously independently reviewed
as single-product pages; none changed source pins or clinical records. Cached check now
passes 198 documents with 65 other row sources outside its scope. Registry builds are
byte-identical. Reader signature unchanged by this gate-only correction.

The expanded replay passed all 198 archived documents with zero unvalidated caches or
failures. The other 65 row sources remain explicitly outside the reviewed regression set.

Full suite after singleton gate integration passed: 5,796 app tests, script fixtures and
58 Python tests. The protected-set expansion adds checks; it does not waive legacy failures.

## Entirely unnamed source forms (2026-11-30)

Spec: an explicit claim form matched to a row whose name keys contain no form is a
low-confidence candidate, not proof or contradiction of that formulation. Preserve the
matched facts and downgrade either agreement or disagreement to ambiguous. This does not
discard unknown-form rows or infer their formulation. Route-only source labels and complex
grouped names remain separate limitations.

CLI regression first reproduced both false OK and false contradiction from bare levothyroxine.
Both now remain ambiguous. Explicit generic oral-solution and named Tirosint-SOL/PA rows
still verify their corresponding claims. Sixteen name/CLI fixtures pass. Latest MA audit:
1,887 OK / 82 missing / three mismatches / two age-qualified / 552 ambiguous / 35 skipped /
zero accepted. No clinical data change or review acceptance. Remaining mismatches are
gastric/osmotic metformin, dapagliflozin brand/generic and a grouped doxycycline label.

Full suite passed after the unnamed-form runtime correction: 5,796 app tests plus script
fixtures and 58 Python tests. Explicit-form controls were also rerun in the focused CLI suite.

## All-state read-only audit checkpoint (2026-11-30)

Ran every current guide in all 18 existing states with `--no-extract`, after the confidence
and source-cache corrections. No fetches, clinical edits or audit acceptances. These commands
completed successfully; this is not a strict clean-data pass. Findings need exact-source
review: unmatched products, source omissions and remaining matching defects can all contribute.
Do not bulk reclassify or accept them.

| State | OK | Missing | Mismatch | Age | Ambiguous | Skipped |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| AL | 949 | 53 | 20 | 1 | 339 | 24 |
| CA | 666 | 70 | 5 | 0 | 150 | 470 |
| DC | 1481 | 79 | 17 | 1 | 460 | 0 |
| FL | 1351 | 84 | 104 | 0 | 427 | 1 |
| GA | 1798 | 134 | 84 | 9 | 506 | 2 |
| IL | 756 | 53 | 12 | 1 | 176 | 4185 |
| KY | 1337 | 143 | 101 | 0 | 633 | 1 |
| MA | 1887 | 82 | 3 | 2 | 552 | 35 |
| MD | 1487 | 158 | 92 | 0 | 465 | 1828 |
| MI | 704 | 26 | 80 | 0 | 254 | 1163 |
| NC | 1056 | 30 | 81 | 0 | 326 | 759 |
| NY | 798 | 70 | 145 | 0 | 172 | 1666 |
| OH | 1481 | 134 | 97 | 0 | 500 | 1 |
| PA | 483 | 46 | 5 | 0 | 210 | 1690 |
| TN | 704 | 26 | 80 | 0 | 254 | 1458 |
| TX | 1249 | 107 | 19 | 0 | 341 | 0 |
| VA | 415 | 40 | 5 | 0 | 54 | 3168 |
| WA | 704 | 26 | 80 | 0 | 254 | 1225 |
| **Total** | **19306** | **1361** | **1030** | **14** | **6073** | **17676** |

Accepted: 0. Reproduce a state's detailed findings with
`node scripts/audit-cells.mjs --state=NY --no-extract --out=data-gathering/audit-ny`.
Reports under data-gathering are ignored; this committed table is the durable checkpoint.
At this historical checkpoint the full source-document gate was 444/510 pass with 66 gaps, independently of these
claim-level findings. There are 198 explicitly protected row sources and 65 unreviewed ones.

No subagents or Workflow runs were used in this session; bounded local reads, fixtures and
physical source counts supplied the evidence. There is no agent-run retrospective to log.

## All-state read-only audit checkpoint (2026-12-01)

Re-ran every current guide in all 18 jurisdictions with `--no-extract` after seven reader
repairs. No clinical edits, fetches or acceptances. These are review findings, not a clean-data
certification or a count of confirmed clinical errors. Newly readable sources expose additional
missing matches, policy conditions and mismatches while skipped checks fall by 6,956.

| State | OK | Missing | Mismatch | Age | Ambiguous | Skipped |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| AL | 949 | 53 | 20 | 1 | 339 | 24 |
| CA | 666 | 70 | 5 | 0 | 150 | 470 |
| DC | 1481 | 79 | 17 | 1 | 460 | 0 |
| FL | 1351 | 84 | 104 | 0 | 427 | 1 |
| GA | 1798 | 134 | 84 | 9 | 506 | 2 |
| IL | 1631 | 101 | 17 | 1 | 1317 | 2116 |
| KY | 1337 | 143 | 101 | 0 | 633 | 1 |
| MA | 1887 | 82 | 3 | 2 | 552 | 35 |
| MD | 2001 | 209 | 107 | 0 | 956 | 757 |
| MI | 704 | 26 | 80 | 0 | 254 | 1163 |
| NC | 1056 | 30 | 81 | 0 | 326 | 759 |
| NY | 798 | 70 | 145 | 0 | 172 | 1666 |
| OH | 1481 | 134 | 97 | 0 | 500 | 1 |
| PA | 1093 | 78 | 14 | 1 | 368 | 880 |
| TN | 1447 | 43 | 83 | 5 | 544 | 400 |
| TX | 1249 | 107 | 19 | 0 | 341 | 0 |
| VA | 1729 | 198 | 29 | 145 | 361 | 1220 |
| WA | 704 | 26 | 80 | 0 | 254 | 1225 |
| **Total** | **23362** | **1667** | **1086** | **165** | **8460** | **10720** |

Source gate: **451/510 pass, 59 need work**, including four missing archives. All **205**
protected row sources replay and validate under the current reader, with zero unvalidated
caches; 58 row-requiring sources remain outside the reviewed floor set. Literal minRows=1
entries: 72 (14 reviewed singleton sources, 58 unreviewed sources). Seven repaired readers
recover 28,679 physical product rows; the HFS reader deliberately requires policy/form review
for all rows. This does not turn extraction success into clinical validation.

Reproduce a state with `node scripts/audit-cells.mjs --state=IL --no-extract
--out=data-gathering/audit-il`. The generated per-claim reports are ignored; this table and
`data-sources.md` preserve the checkpoint and limitations. Aetna VA’s contradictory JSON,
WA’s large mixed-benefit workbook and the four missing-archive seams remain open.

No subagents or Workflow runs were used; local reads, physical counts, fixtures and browser
checks covered this run. No agent-run retrospective was needed.

## Excellus Metal Plans reader (2026-12-08)

The 2026 Excellus Individual & Family Metal Plans list (Formulary Guide 2981, 145 pages) prints
"Product Description | Tier | Limits/Restrictions/Notes". The generic `tiered` layout now accepts
that header. For this header only, an untiered all-caps line is a class heading (two-line
headings join), and tier 0 ("Covered in full" contraceptives) is a tier. "Drug Name" lists keep
the old rules, because they wrap all-caps brand names and never print tier 0. 4,867 rows on
126 pages; cover/legend (pp.1–4) and the index (pp.131–145) are skipped. Reviewed floor 4,500.

Excellus Medicare 5T (FBO/251) already reads 3,003 rows through `tiered`, but its mixed-case
class headings ("Proton Pump Inhibitors", "Opioid Analgesics, Short-Acting") are glued onto the
first drug under them. It has no reviewed floor until that is fixed.

## NY Excellus audit review (2026-12-11)

Every Excellus Metal Plans finding and both Excellus Medicare tier/flag mismatches were read
against the archived lists. Three records were wrong: the Soliqua 100/33 and Xultophy 100/3.6
notes claimed PA where p. 71 prints QL; PV, and Medicare CLIMARA PRO was filed as step therapy
with no PA/ST printed (now an alternative). The 17 others are accepted by fingerprint: the
matcher picked a sibling row (InPen, hydrocodone ER, Macrodantin capsules), missed an
abbreviation or wrap, or the absence is the claim (nonformulary, medical benefit, "not listed").
Fixes: `data-gathering/audit-2026-12-11/ny-excellus-fixes.json`. Excellus Medicare's 62
NOT_FOUND and 105 AMBIGUOUS checks are not reviewed yet.

UHC commercial tier E (2026-12-19): the PDL key on p.5 says E "may be excluded from coverage or
subject to Prior Authorization in Connecticut, New Jersey and New York". `evalRow` now treats an
E row in the `uhc-commercial-mupdf` layout as backing a PA claim (not a step claim) for guides
whose `stateCode` is CT, NJ or NY; other states keep reading bare E as nonformulary. NY UHC
FLAG_MISMATCH went 139 → 1 (116 OK, 22 now AMBIGUOUS because they match both E and numbered-tier
rows); the last one was a real error (Breztri, Tier 3 QL RS, filed as a PA item in ICS/LABA; removed).
