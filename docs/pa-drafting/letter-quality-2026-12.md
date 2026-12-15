# PA letters: research and the December 2026 rewrite

Captured 2026-12-14. The notes in [research-2026-12/](research-2026-12/) hold each finding with its URL, date and a short quote.

## What the research found

| Question | Finding | Note |
|---|---|---|
| Why do drug PAs get pended or denied? | Missing trial dates and outcomes, no ICD-10 code, a vague request ("patient needs this drug"), no answer to the plan's own criterion. OIG found plans calling records insufficient when they were not, so the letter should point to where each fact sits. | 01 |
| What does a reviewer score? | Exact ask (drug, dose, quantity, duration), diagnosis with one objective measure, a dated trial table, then each plan criterion mapped to evidence. Part D exceptions turn on the 42 CFR 423.578(b) supporting statement. | 01 |
| How do good letters argue each situation? | Manufacturer, society and advocacy templates separate: a new start (trials or contraindication), a patient already stable on the drug (response plus the risk of switching), and a renewal (baseline vs current values with dates; "stable" alone is a common denial). Appeals quote the denial reason verbatim and answer it point by point. | 02 |
| What was wrong with ours? | Status banner inside the copied letter. "[met / not met]" and "Not tried" printed to the payer. Checklist pushed users to answer every preferred drug. Appeal quoted our own data note as the plan's denial reason. Renewal hard-coded away. ≥ and ≤ printed as "?" in the PDF. No prescriber fields. | 03 |
| How do clinicians work PA? | AMA 2025: about 40 PAs per physician per week, about 13 staff hours. MAs prepare and physicians sign. Fax is still common. Useful patterns: saved prescriber defaults, approximate dates, plain-text export, a fax cover, peer-to-peer prep. | 04 |
| Which state laws can a letter cite? | Six states verified on a primary page for step-therapy exceptions (KY, MA §12A, NY, OH, VA, WA). Illinois bans step therapy in state-regulated plans from 2026-01-01. Florida has no fixed clock and North Carolina has no step-therapy statute; neither is cited. | 05 |
| What should each class's letter document? | 46 class entries. An Opus fact-check fixed 105 fields, including samples for the wrong drug, an unsafe triptan example and outdated label facts. 20 classes are class-level summaries with no single plan policy cited, and the UI says so. | 06, 07 |

## What changed

- **Letter** (`src/lib/paRequest.ts`). The letter has a header with date, plan, intake channel and the prescriber's details. The RE block holds the request title in the plan's own terms ("Coverage determination: ..." on Part D), patient placeholders, the diagnosis and the exact ask with approval length. Next come an opening sentence that states the ask, clinical findings, the criteria actually met, and a treatment history with dates. The "Why this drug" paragraph ends with a one-line summary of the grounds, which adds the Part D standard or a verified state statute only when the rows support it. It closes with an approval request, a peer-to-peer contact line, enclosures derived from what was entered, an attestation and a signature line. Unanswered rows are left out rather than printed blank.
- **Request kinds.** "Starting this drug", "Already taking it" and "Renewal". A renewal answers the plan's renewal clauses, which were reference-only before, and asks for measured response.
- **Worksheet** (`src/components/PaRequest.tsx`).
  - Each trial has separate date and dose/outcome fields, plus "Add another drug tried" for drugs outside the plan's list (metformin before a GLP-1).
  - The checklist needs one complete answer about the plan's preferred drugs, not all of them.
  - Soft warnings flag a rationale with no numbers, vague wording, and "stable" without values.
  - An expedited request needs a stated reason.
  - "What reviewers usually look for" shows per-class guidance and a sample paragraph, loaded on demand.
  - Prescriber details are saved on the device.
  - The letter preview stays visible and can be edited, with a notice when the form has moved on since the edit.
  - Clearing the worksheet asks for confirmation.
  - The fax cover option counts the PDF's pages.
- **Appeal** (`src/lib/appealLetter.ts`, `AppealPanel`). The default is now a prescriber-written appeal built from the same worksheet: denial date, reference, the plan's reason as written, and new information. Peer-to-peer talking points sit below it. The patient letter no longer invents a denial quote, and its expedited paragraph appears only when the case is marked expedited.
- **Formulary exceptions.** Offered as a request on Part D and ACA exchange plans, where an exception is a legal right. Elsewhere a non-formulary product stays appeal-only.
- **Storage.** Drafts now live in `sessionStorage`: they survive a reload and are gone when the tab closes. Prescriber details go in `localStorage` under `fprx:prescriber`. Patient identifiers are never collected.

## Decisions

- **No patient identifiers in the app.** Name, date of birth and member ID stay as `[brackets]` to fill in the EHR or on the printout. This keeps the tool free of PHI storage.
- **No "load an example" into the form.** Sample wording is shown read-only. Prefilled fictional values could be faxed by mistake.
- **State law is cited only where verified on a primary source,** and phrased "to the extent this plan is subject to…", because the app cannot know whether an employer plan is fully insured.

## Open items

- The 20 class guidance entries without a cited policy need real sources (backlog).
- The secondary-only state laws (CA, TX, MD, PA, TN, DC) need a primary read before they are cited.
- The Washington policies cited in the guidance date from 2020–2022. Check for newer editions.

## Code review (Opus, 2026-12-14)

Fixed, each with a regression test:
- The PDF mapped Greek μ to "m" (50 μg printed as 50 mg). It now maps to the micro sign µ.
- The Part D and state-law sentences now need every one of the plan's drugs answered with a
  reason it can't be used. Drugs the prescriber added don't count. For Part D, "not clinically
  appropriate" doesn't count either.
- A continuation no longer says "stable" or "documented response" until a response is entered.
- "The plan's preferred alternatives are addressed below" and the checklist's history item now
  both need a plan drug actually argued. Marking every row "not tried" no longer counts as done.
- Other fixes:
  - A pasted denial reason ending in a period no longer gets a second one.
  - The prescriber panel no longer closes while the user types.
  - The appeal letter's edit state is now kept separate for each voice.
  - The voice radio names come from `useId`.
  - Kind switches keep every earlier answer.
  - Typing "30 days" no longer prints "days days".
  - Eponyms keep their capital letter.
  - The submission-route source URL is back in the footer.
  - An emoji now prints one "?" instead of two.
  - The criterion radios are described by their criterion text.

A second review pass also fixed:
- The history "Review" link now goes to the row keeping the item open.
- The patient appeal now names the right level (redetermination on Part D).
- A failed guidance load is logged and retried.
- Prescriber details now sync between tabs.

An edited letter keeps the "Incomplete draft" label while the checklist has gaps. That is
deliberate: the label comes from the checklist, and the app cannot check hand edits.
