# Fetching sources, PDF readers and the row audit

Lessons from past work on FirstPassRx, moved here from CLAUDE.md on 2026-12-23. Append new ones at the end: one dated bullet each. Delete a bullet when a later one replaces it.

- **A plain `WebFetch` on a large government PDL PDF can return only binary/metadata with no
  readable page text, even though the PDF itself is real and fetchable** — same "looks dead but
  isn't" category as the GoodRx/Cost Plus bot-protection note above, just a different cause (PDF
  parsing, not bot detection). The NYRx PDL (85 pages) needed the PDF-reading tool to extract real
  text; a naive fetch alone would have wrongly concluded the source was unreadable. For any future
  large-PDF formulary source, try a dedicated PDF tool before downgrading verification to
  `partial`/`example` on the assumption the document is unreachable.
  **Confirmed 2026-07-20 this isn't a "large PDF" problem specifically:** two small eMedNY PDFs
  (135KB/7pp, 313KB/20pp — `FormularyFileInfo.pdf`, the NYRx Preferred Drug Quick List) hit the
  identical WebFetch "corrupted/binary data" false-negative. No separate PDF tool was even needed —
  WebFetch's own tool result names the local path it already saved the raw bytes to; plain `Read` on
  that path pulled full text both times. Check the saved path before reaching for a dedicated PDF
  tool or concluding the source is dead.
- **`fm.formularynavigator.com` and `uhcprovider.com` join the "looks blocked but isn't" list** (see
  the GoodRx/Cost Plus Drugs note above): both block Claude's `WebFetch` (a domain safe-browsing
  check), but a plain `curl` with a browser User-Agent gets the real PDF every time. For any payer
  formulary hosted on FormularyNavigator or a big-carrier provider domain, try a direct `curl`
  fetch before concluding the source is unreachable.
- **Run `npm run archive-sources` after every gather-and-merge cycle, not just when convenient.**
  `scripts/archive-sources.mjs` already exists (committed 2026-07-06) and does exactly what a future
  session needs: fetches every cited reference URL with a browser UA, saves raw bytes to `sources/`,
  and commits a `sources/manifest.json` provenance entry
  (url, sha256, http status, content-type, size, first_archived/last_verified) keyed for drift
  detection. It was forgotten for 3 consecutive multi-topic merges (MD, VA, MA shipped 2026-07-07
  with zero new archive entries) before a user reminder caught the gap — running it afterward
  backfilled 52 → 196 entries in one pass. Make it the last step of every merge, right alongside
  `npm run data:split` and the test suite, not an optional afterthought. The raw bytes only persist
  for the current worktree's lifetime (same durability caveat as `data-gathering/<stamp>/`
  checkpoints — see the entry above) but the committed manifest survives regardless, so even a
  future session that lost the cached bytes knows exactly which URL/hash to re-fetch instead of
  re-discovering the source from scratch.
- **A large government PDL PDF (100+ pages) is cheaper to mine by targeted keyword search + page
  reads than by reading the whole document.** IL HFS's 150-page PDL was covered for all 14 needed
  drug classes by searching for each class's section heading and reading only those pages (SABA/
  ICS/ICS-LABA/LAMA on pages 9-13, ACE inhibitors on 44-45, diabetes classes on 23-28, HRT classes
  split across 74/139/150) rather than reading page 1 through 150 in order. Applies to any
  100+ page formulary/PDL source once you know the class names to search for.
- **For a Medicaid MCO cell, verify against the MCO's OWN FormularyNavigator `FBO/<n>/<Payer>.json`
  NDC export, not a mirror of the statewide PDL.** VA's Cardinal Care MCOs follow the statewide DMAS
  PDL, so an earlier gather filled the Aetna Better Health cells by copying FFS data and marking them
  `partial`. Fetching Aetna's own export (`fm.formularynavigator.com/FBO/111/Aetna_Better_Health_of_Virginia.json`,
  27 MB, 102,529 NDCs, per-NDC `drug_tier`/`prior_authorization`/`step_therapy` flags; curl+browser-UA,
  the host 403s a plain fetch) both upgraded 9 cells `partial`→`verified` AND surfaced a real BOGL the
  mirror had encoded wrong. The FBO JSON is the authoritative payer-branded source; the per-NDC
  `drug_tier` label even names the statewide tier ("State PDL Non-Preferred"), so one MCO's export also
  reveals what the shared PDL does for every sibling MCO. Blob is byte-identical across payers pointing
  at the same FBO number, so committing it costs ~nothing (git dedups by sha).
- **A plain `WebFetch` on a large government PDF can dump the ENTIRE document into context as
  inline content, not a summary — a new, worse variant of the existing "looks dead but isn't"
  pattern.** Confirming the Medi-Cal Rx Contract Drugs List (242 pages) was live and current for
  the CA new-state-discovery pass (2026-07-22) cost an enormous, unplanned amount of context: the
  tool result came back as the full extracted PDF text spread across dozens of `<document>` blocks
  in the very next turn, not the "processed by a small fast model" summary the tool's own
  description promises. This differs from the earlier-documented failure mode (WebFetch claiming
  "corrupted/binary data" on a readable PDF) — here the fetch *worked* but skipped summarization
  entirely and attached the raw document. For any future large-PDF confirmation (verifying a PDL is
  live/current, checking an effective date), prefer a narrower probe: `curl` + `grep` for a specific
  keyword/date, or a page-range-limited read, rather than a blanket `WebFetch` on a URL suspected to
  serve a large PDF — there's no way to know in advance whether WebFetch will summarize or dump.
- **AcroForm field NAMES in real-world government/payer fillable PDFs lie — fill by widget
  position, verify by render, never by name alone.** (Universal lesson, mirrored from
  coding-best-practices/CLAUDE.md, 2026-08-25.) MassHealth's own Inhaled Respiratory Agents PA
  form has "No" checkboxes named `Yes Please list the dates/duration…`, its Member ID field named
  `Date of birth` and its DOB field named `MI`, and all three outcome checkboxes (Adverse/
  Inadequate/Other) named `Adverse reaction_N`; the MA standard form shares one field name
  (`undefined_5`) between two different questions, so setting it answers both. Reliable loop:
  dump widget page+`/Rect` per field with pypdf (resolve `/Parent` for names; read `/AP` `/N`
  keys for the real radio export states — irregular: `/0`…`/5`, `/On` beside `/`, `/True1`/
  `/False1`, `/Sometimes_7`), map name→meaning by position against the page text, fill, then
  render the filled page and LOOK at it. The position-verified field maps for the MA pilot live
  in `docs/research/pa-drafting/templates/`; the PDF_Tools `fill_pdf` MCP also misreports every radio
  option as "Yes" — set radios via pypdf (`/V` on the group + `/AS` on the matching kid) instead.
- **The PDF_Tools MCP is sandboxed to ~/Documents, ~/Downloads, ~/Desktop — repo/worktree paths
  are refused.** Pattern that works: a `~/Downloads/firstpassrx-pa-workbench/` scratch dir, copy
  PDFs in, operate, copy outputs back into the repo. Its `fetch_pdf_from_url` runs on the user's
  machine and is a NEW fetch tier for the "looks blocked but isn't" family: mass.gov 403s
  WebFetch AND serves an HTML interstitial to curl-with-browser-UA, but `fetch_pdf_from_url`
  gets the real PDF — and so does a plain **Node fetch** with a browser UA
  (`scripts/validate-pa-forms.mjs --live` gets 200 + correct bytes from mass.gov). Fetch-tier
  rankings are per-host (GoodRx: Node fetch fails, browser works; mass.gov: curl fails, Node
  fetch works) — try the next tier before declaring a source dead, and record which tier worked.
- **A state PDL's direct-PDF URL is not a stable permalink — it can rot well inside the 90-day
  freshness window, even while the underlying content is unchanged.** Maryland DHS renamed its
  Medicaid PDL PDF 3 times in 8 weeks (`PDL-1-1-2026-update-3-26-2026.pdf` →
  `PDL-7.1.2026-Final-v5.pdf` → `PDL-updated-8-6-2026.pdf`), 404ing every previously-cited direct
  link across 7 shipped guides while the document's actual class-level content (menopause-HT
  absence, SGLT2/SSRI/bone-resorption rows) stayed byte-for-byte the same per `grep` re-check. The
  routine 90-day elapsed-time freshness check never catches this — it only measures the guide's age,
  not whether the cited URL still resolves. `npm run archive-sources`/`trace:live` are the actual
  detectors for this; a direct spot-`curl` (or WebFetch) on a handful of cited PDF URLs per state,
  independent of the elapsed-time heuristic, is worth doing periodically. Fix is link-only (update
  `references[].url`/`accessed`/`payer.formularyUrl`) — don't re-verify or re-stamp the guide's
  drug-level data unless the re-fetched document's content actually differs.
- **MassHealth publishes one numbered fillable PA form per drug class on the MHDL — the index is
  scrapeable and the forms revise on a months-scale cadence.** Index:
  `mhdl.pharmacy.services.conduent.com/MHDL/pubpa.do?category=Prior+Authorization+Forms+for+Pharmacy+Services`
  (plain curl+browser-UA works); each entry links `pubdownloadpa.do?id=N` with DOC and PDF ids
  paired (PDF usually N+1). The full 77-form registry (class → ids + effective dates) is
  archived at `docs/research/pa-drafting/masshealth-pa-form-registry-2026-08-24.json`; the
  inhaled-respiratory form went Rev. 01/26 → 07/01/26 inside six months, so any template built
  on a form needs `npm run validate-pa-forms:live` (sha256 drift check) in the refresh ritual.
  Note the plan-routing table printed on every MassHealth PA form's page 1 is itself the
  authoritative per-MCO submission-channel source (faxes, portals) — no separate hunt needed.
- **`txvendordrug.com` (Texas Medicaid's Vendor Drug Program) joins the "looks blocked but isn't"
  list, but at the whole-domain level, and it needed the real browser tool specifically — neither
  plain `curl` nor WebFetch got through.** Confirmed 2026-08-28 scaffolding Texas as a new state:
  every page and every direct PDF on the domain (including the guessed-URL July 2026 PDL,
  `2026-0724-preferred-drug-list.pdf`) 403'd both a browser-UA `curl` and `WebFetch`, but the
  in-app Browser tool's real session read the page text and PDF cleanly. The current PDL isn't
  linked as a direct `.pdf` href from the "Preferred Drugs" page at all — the visible "July 24,
  2026, PDL" link goes to a news announcement page with no PDF link on it either; the real file
  lives at a guessable `sites/default/files/docs/YYYY-MMDD-preferred-drug-list.pdf` pattern
  (confirmed against the one known-good Jan-2026 link already present in search results) and had
  to be found by pattern-matching, not by following a link. Texas Medicaid's PDL is otherwise the
  same single-statewide-PDL shape as NY/PA/AL/CA — every Medicaid/CHIP MCO is contractually
  required to follow it, so no separate MCO rostering is needed.
- **Deterministic audit loop (2026-10-22): extract → audit → agents review only flagged checks →
  apply.** `python3 scripts/source_rows.py <url>` caches a cited formulary and extracts rows
  (tier/PA/ST/QL by column; MassHealth HTML entity-safe); `node scripts/audit-cells.mjs --state=XX`
  checks every preferred agent, PA item and alternative against those rows; reviewers write a fixes
  file for `node scripts/apply-cell-fixes.mjs` (exact names, audit note, validated write). The first
  MA run passed 1,832 of 2,020 checks and flagged 153 — reviewing 153 rows with the source text in
  hand is far cheaper than re-gathering 305 cells. See docs/runbooks/data-audit.md.
- **Never strip HTML with a regex that treats "<" as a tag start.** The first MassHealth parse
  dropped everything after a bare "<", so "PA - < 6 years" read as plain PA for every adult on
  duloxetine, trazodone, alprazolam and gabapentin. Use html.parser/html.unescape on raw bytes.
- **Archived HTML can carry live third-party tokens.** Box-hosted IL criteria pages embedded a
  preview read token, a request token and signed avatar URLs; scripts/redact-secrets.mjs now masks
  those shapes and a test scans every committed archive.
- **A deterministic audit that SKIPs everything reports nothing, and the ledger still says "verified"
  (2026-11-22).** `audit-cells.mjs` printed `SKIPPED 519 · OK 0` for every common-drug state for two
  weeks because `source_rows.py` only knew the MassHealth-era layouts. Read the OK/SKIPPED split, not
  the exit code. The generic `pdlcols`/`tiered` layouts now cover most PDLs and tiered lists; a state
  with more SKIPPED than OK checks needs a layout before its cells count as audited.
- **PDL column headers are centred, not left-aligned (TX, NC).** Assigning a cell to the column whose
  label starts at or before it put every TX/NC non-preferred drug in the preferred column (67 false
  flags in NC). A column starts halfway between its label and the previous one.
- **`source_rows.py` reads the archived edition first** (`sources/manifest.json` `saved_path`), so an
  audit checks a record against the document it cites. `--live` compares against today's edition; a
  different sha256 means the source was reissued (KY Medicaid PDL, found 2026-11-22).
- **Reading a downloaded PDF here: PyMuPDF, not the Read tool.** The Read tool's page renderer needs
  poppler (`pdftoppm`), which this machine doesn't have, and `pdftotext`/`qpdf` are missing too.
  PyMuPDF (`fitz`), pdfplumber and pypdf live in the user site-packages, which `python3 -I` (required
  for untrusted downloads) drops: run `python3 -I` and `sys.path.append(<~/Library/Python/*/lib/python/site-packages>)`
  before `import fitz`. Grep every page for the drug names first, then print only those pages
  (Aetna's 252-page Advanced Control guide → pp.36-38 for HIV, legend on p.21).
- **Archive reference IDs are guide-scoped.** Reused IDs can point at different URL editions;
  `guideSourceTargets()` preserves them with URL suffixes. Parse `--only=URL` by slicing the
  option prefix: splitting on every `=` truncates query parameters and can refresh the wrong edition.
- **A row floor only bounds the count from below, so a reader that reads a table twice passes it
  (2026-11-29).** The Ohio UPDL reader gave 2,148 rows, 621 of them repeats with section headings
  filed as drugs, because two tables on one page were each read to the page end. The real count
  is 1,453 and the old floor (1,719) sat above it. `source-registry.mjs` now also fails
  `DUPLICATE_ROWS` (over 10% repeats of page + raw text) and `HEADING_ROWS`. When you set a floor,
  count distinct rows and check that a table stops at the next heading.
- **A fixed y cut above a page footer drops the last ruled row.** Texas's reader stopped at y=690
  and lost seven products whose row ended just above the footer (Anoro Ellipta, Cardizem,
  mycophenolic acid). Take the cut from the footer's own position on that page.
- **A check that tested nothing has to say so.** `sources:check-cached` printed "0 need work" on
  any checkout without the gitignored row cache, and `sources:replay` re-validated cached rows
  without re-extracting. The replay now passes `--refresh`, the cached check prints `NOT CHECKED:
  N of M documents` and `--require-rows` makes that an error. `audit-cells --strict` fails when
  more checks were skipped than read. Read the counts in the last line, not the exit code.
- **The generic `pdlcols` reader misreads Minnesota's PDL and still reports 1,439 rows.** It files
  the preferred column as the section heading and every drug as non-preferred, so the audit said
  "record says no PA; source row has PA" for most preferred picks. An audit whose mismatches are
  nearly all on preferred picks is a reader fault: open three rows before trusting it.
- **`audit-cells --no-extract` on a fresh checkout SKIPs uncached documents.** Run it without the
  flag for a state you have not extracted yet, and read the SKIPPED count.
- **A PDL code whose key says "PA / criteria apply" does not settle PA either way.** Nebraska's CL:
  record PA where the criteria ask for a trial or form, otherwise say no separate PA is recorded,
  quote the key, and leave the cell partial.
- **A PDF's text layer can hold text the page does not show (2026-12-22).** The MaineCare PDL keeps
  old step-order numbers as white text in an empty column; the reader turned them into "step order
  8" on 94 record strings. When a column reads fuller than it looks, check span colour against the
  drawing behind it and render the page. Row audits cannot catch this: they read the same layer.
- **A Highmark search row's PA and quantity limit are icons, not text (2026-12-22).** The notes
  cell is empty on a restricted row, and reading it that way dropped Vesicare LS's PA. Run
  `extract_highmark_html` and read `flags`.
- **A ruled drug list reads with PyMuPDF's `page.find_tables()`** (Arizona AHCCCS: 1,488 rows, 30
  lines of reader). Try it before writing an x-position reader. After editing `source_rows.py`, run
  `sources:build`, then `sources:replay`, then `sources:build` again.
- **Diff audit verdicts check by check around any matcher change (2026-12-23).** Dropping
  "propionate" everywhere and adding "SL" to the noise words passed every test and moved dozens of
  OK checks across states to AMBIGUOUS. Run every state into two folders, compare each check, and
  make a looser spelling a fallback for names that find no row at all.
- **A file in `sources/` can serve many ids, under another id's name (2026-12-23).** One formulary
  cited by 30 ids was stored 30 times (1.9 GB of copies). Now there is one tracked file per sha256:
  find a document through `saved_path` in the manifest, never by building `sources/<id>.<ext>`.
  `source-store.mjs` registers a known hash against the existing file, and its test fails on two
  files with one hash. Git history still holds the old copies.
