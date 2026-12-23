# FirstPassRx visual identity: "Monograph"

This project's design rules. They win over the shared design rules that AGENTS.md points to.

## Identity (one line)

**Monograph** — FirstPassRx as a dated drug-compendium page (FDA Highlights-over-Full-PI), borrowing
its document-of-record *values* from a Massachusetts pharmacopoeia insert and ProPublica's
source-trail discipline. The answer is set like an editorial verdict; one rationed apothecary-green
means "the covered path."

## The decisions

- **Palette — warm paper + ink + three graven status tones, one accent.** No pure white, no pure
  black, zero violet/indigo.
  - `--paper #FBFAF7` canvas · `--paper-shade #F3F1E9` recessed · `--ink #1A1A17` · `--ink-muted #5F5E5A`.
  - `--accent #0A6E5C` (apothecary green) is THE accent, rationed to one meaning: the preferred /
    covered path (brand mark, preferred dot, GO stamp, links, the sig-edit focus). One accent object
    dominates per result.
  - Status pairs color WITH a glyph AND a word so it survives grayscale/color-blindness:
    `--accent` GO · `--status-warn #8A4B00` ⚠ BOGL · `--status-deny #8E1F1A` ✕ reject.
- **Type: one scale, two weights, three families with narrow jobs.** Measured on the MassHealth
  rescue-inhaler page before this rule (2026-12-23): 34 distinct text styles, 16 sizes, 3 families,
  20 uppercase rules. After: 12 styles, 6 sizes.
  - **sans** (Plus Jakarta Sans): the whole interface. Labels, buttons, tags, links, body text.
  - **serif** (New York/Iowan/Palatino/Georgia): the wordmark, headings, and the letter preview.
  - **mono**: only a value the user types or copies (the sig field, the fax line, the appeal text
    field). Never a label, a button, a tag or a link.
  - Sizes are the six tokens `--fs-1` to `--fs-6` (12, 13, 14, 16, 20, 24 px). Do not write a
    pixel size in a rule. Weights are 400 and 600.
  - A new heading needs its own size rule. An `<h3>` with none renders at the browser's 18.72px,
    which the stylesheet test cannot see; measure computed sizes in the browser after adding one.
  - **No uppercase and no letter-spacing anywhere.** Text shows in the case it was written, in
    sentence case.
- **Layout — a stacked document, not cards.** Content boxes have square corners; hairline `--rule` dividers and a 3px
  ink masthead rule carry all structure; zero shadows/gradients/glassmorphism. Callouts are a plain
  outlined box, with no coloured side stripe. Fixed
  order: masthead → exact product + class → coverage result → options → barriers → policy detail →
  source byline.
- **Motion:** none on page load. Fully disabled under `prefers-reduced-motion`.

## Signature moves

1. **Status tags** are a small sentence-case label with a glyph ("PA required"). They have square
   corners because they are not controls.
2. **The barrier ledger** — PA, step-therapy, and non-formulary outcomes only. Higher tiers stay in
   the covered-options table.
3. **A numbered source byline closes every result** — the trust mechanism is provenance, not polish.
4. **Glossary affordance** — clinical terms wear a dotted-green underline; tap for a plain-language
   definition. Serves the confused patient without cluttering the expert's scan.

## What this deliberately is not

Not a centered hero, not the violet-gradient / emoji-card / rounded-2xl default, no web font beyond
Plus Jakarta Sans, no icon or animation library. The off-white print temperature, the serif-vs-mono distance, and the
dated source trail are the "authored by a human" tells.

## Accessibility commitments

Skip link · landmarks · fieldset+legend per control group · class tablist with roving tabindex +
arrow keys · result is the `tabpanel` with `aria-live="polite"` · glossary popover wired with
`aria-describedby`/`aria-expanded` and Esc-dismiss · search status in an `aria-live` region · lossy
barrier rows carry "Coverage barrier:" in SR text · ≥44px targets · 16px inputs (no iOS zoom) · all
text/bg pairs ≥4.5:1 (contrast ratios recorded in the palette comments).

## Screens and components

**What can be pressed looks pressable, and nothing else does.** Corners carry the signal: rounded
(`--radius-control`) means a control, square means content.

| Kind | Look | Examples |
|---|---|---|
| Main action | filled green button | Request PA, Copy draft, Start PA request |
| Other action | white button, green outline and green 600 text | Compare plans, Draft appeal letter, Edit text |
| Choice | rounded chip, grey outline; filled green when chosen | Met / Not met, lane tabs, class tabs |
| Link | green underlined text | Source, formulary document, GoodRx |
| Expander | green 600 text with a ▸ that turns to ▾ | every `<summary>` (one shared rule) |
| Content | square box, hairline border | drug cards, the worksheet, callouts, tags |

A label above a field or a section is 13 or 16 px sans at weight 600 in ink: no mono, no capitals,
no tracking, no accent colour. It must not look like the small tracked capitals that most generated
pages use.

**Hard requirement: no eyebrows.** In FirstPassRx screens and mockups, never put a decorative label, kicker, or status badge above a heading. Start with the heading. Put necessary plan context or status in the heading or immediately below it. Keep visible labels for form controls.

Medication lookup must support typing and selection from the same field. Opening the list must work without typing; typing filters exact product choices. Never infer coverage from unmatched free text.
- **Typography pairing:** Uses *Plus Jakarta Sans* for modern, premium sans-serif UI elements (tabs, inputs) and a traditional *Serif* stack (Charter, Georgia) for all main content titles, step headers, and recommendations.
- **Section Headers:** Section headers (1, 2, and 3) are styled identically: serif, `--fs-5`, weight 600, sentence case.
- **Workflow Sectioning:** Sections 1, 2, and 3 are separated by a `<hr className="section-divider" />` to keep spacing and dividers perfectly consistent (24px margins) and avoid browser-specific `<fieldset>` padding bugs.
- **Recommendation Hero Box:** The first-pass choice is presented in a dedicated `.recommendation-hero` box at the top of Section 3, rather than being nested inside the options table.
- **Unified Options Table:** All other drug options (alternatives that are covered and coverage barriers/rejects) are rendered in a single, unified prescribing table. Alternatives include pricing links, while barriers/rejects display direct policy/source links.
- **Explicit Alignment:** Interactive button grid cells (`.seg__btn`) must explicitly define `text-align: left` to override browser-default button center-alignment for wrapped text, ensuring a uniform visual grid.
- **Vertical Centering in Boxes:** Do not rely on absolute `min-height` alone to vertically align text inside summaries, details, or boxes. Always combine equal top/bottom padding (e.g. `padding: 12px` or `14px 16px`) with `line-height` and flexbox (`display: flex; align-items: center;`) to guarantee perfect vertical centering across all browsers and prevent offset misalignment.
- **Section rhythm is owned by `.doc > *`, not by individual sections.** Every direct child of `.doc` (the results document — highlights, recommendation hero, alternatives stack, coverage detail, etc.) automatically gets a `border-top` divider + 16px top / 4px bottom padding from one shared rule, producing a consistent ~20px gap between every section. A section should NOT also add its own top/bottom margin for inter-section spacing — that stacks on top of the shared rhythm and reads as an inconsistent, oversized gap next to its siblings (found and fixed 2026-07-21: `.recommendation-hero` had a leftover `margin: 12px 0 var(--section-spacing)` predating the `.doc > *` system, nearly doubling the gap before "Alternatives" vs. every other section transition in the same document).
- **PA checklist navigation:** Incomplete reviewer items are underlined buttons with at least
  44 px targets; completed items remain text. A jump focuses the matching field or explicit
  policy/intake gap. Gap notices need a visible outline on programmatic focus as well as
  keyboard focus. Navigation never supplies an answer or resolves a policy gap.

## Answer-first result layout

Lead with the answer, not the preamble. A result card front-loaded a paragraph of patient prose, a 3-step list, and a cost note before the user reached the actual decision (what to prescribe + the alternatives). Reordered:

- **The formulary first-pass option, then a scannable comparison table, then true barriers.** Coverage preference is not a clinical recommendation. Keep covered higher-tier/non-preferred drugs in the table; reserve the barrier rail for PA, step therapy, and non-formulary outcomes.
- **Demote policy detail and full sources to ONE collapsed appendix.** Do not render dosing or paste-ready prescription text without independent clinical sources and patient-context gates.
- **Merge provenance onto one line.** Verification state + the source citation read as "✓ Verified · per <source>", not a stamp plus a separate "Coverage per…" line.
- **Cut the count of headings/subtitles.** Each subtitle is a tax on the scan; if a section's purpose is obvious from context, drop its label.

## Responsive data tables

A 3+-column table cramped at mobile widths wraps headers and values to one word per line. Don't horizontal-scroll it — **stack each row into a labeled block** below the breakpoint (`thead` visually hidden; each `td` carries a `data-label` rendered via `::before`). Keep cell values concise — a verbose "Tier 1 · preferred generic (lowest copay)" blows out a column; store the short form ("Tier 1") for the cell and the prose elsewhere. Let the one wide column (the name) absorb slack with `width: 99%`; the rest size to their (short) content.

## Wording and motion

- Status labels say what to do: "Needs PA" or "Non-Preferred", never "Rejects".
- One surface serves patients and prescribers: lead with the plain answer and next step, label
  controls in lay terms with the clinical term as a quiet second line, and put exact codes and
  verification detail behind a native `<details>`. Keep the dose and strength in the open answer.
- Status is glyph plus word, never hue alone.
- No motion above 300ms, none on scroll; respect `prefers-reduced-motion`.
