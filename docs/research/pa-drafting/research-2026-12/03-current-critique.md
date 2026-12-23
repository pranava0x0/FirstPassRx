# Critique of current PA letter generation and UI (2026-12-14)

Sample letters (real output from the real generated guide data, via a temporary test that has been deleted):
`scratchpad/letters/` (01..07 PA requests, plus four `*-APPEAL-*` appeal letters).
Scenarios: TX Medicaid Mounjaro filled and empty; MassHealth QVAR step (all-criteria); MGB Health Plan fluticasone HFA (commercial, expedited, partial); Humana Part D Mounjaro; BCBS TX Zepbound (weight, commercial); BCBS AL Medicare Victoza (non-formulary). Renewal is not supported (see P9).

## 1. Flow today (PrescribeOptions.tsx:211-237 -> PaRequest.tsx)

1. On a result card with a PA/step/non-formulary barrier, two buttons: "Request PA (prescriber)" and "Draft appeal letter (after a denial)". Non-formulary items get only the appeal button, so there is no exception request at all (PrescribeOptions.tsx:164,212).
2. Opening PA request shows, top to bottom:
   - title "Initial PA request"
   - note "Initial request worksheet. For renewals, confirm..."
   - Send to: fax/portal/phone, or a "not verified" notice
   - response-clock legal paragraph (42 U.S.C. 1396r-8 / 42 CFR 423.568 / M.G.L. 176O)
   - "N of M things a reviewer checks first" meter plus a list of clickable missing items
   - plan criteria block, each with Met / Not met chips and an evidence input once Met
   - "Diagnosis and prescription": ICD-10 combobox (datalist), regimen, quantity, days supply
   - "The plan prefers these. Answer each one": up to 4 drugs x 5 outcome chips + a detail input
   - rationale textarea
   - Expedited checkbox
   - "Preview the letter" (collapsed `<details>`, read-only monospace `<pre>`)
   - Copy and Draft PDF buttons
   - privacy line and Clear
3. Typing edits an in-memory Map keyed by guide/class/payer/drug/reason (paDrafts.tsx). Reload loses everything.
4. Copy or PDF emits the letter with an "INCOMPLETE DRAFT / Missing documentation" banner prepended (PaRequest.tsx:71-72), and patient/prescriber/date/signature left as `[brackets]`.
5. Patient, prescriber, NPI, date and enclosure fields are NOT in the UI at all. The only way to fill them is to paste into Word and edit. The preview is read-only. The appeal letter has an editable textarea; the PA request does not.

Controls before the first useful keystroke: ~12 visible fields on a 3-criterion, 4-alternative cell. Worst case about 35 interactive controls (3 criteria x 2 + 3 text + 4 steps x 6 + rationale + checkbox). A busy PCP will not get to the end of this on a phone.

## 2. Letters: annotated problems

### L1 TX Medicaid, Mounjaro, filled (01-tx-medicaid-mounjaro-filled.txt)
```
Plan: Texas Medicaid Preferred Drug List (PDL) and Prior Authorization (PA) Criteria (Texas Medicaid Preferred Drug List (PDL) and Prior Authorization (PA) Criteria, effective 07/24/2026)
1. Failed a 14-day treatment trial with at least 1 preferred incretin mimetic agent...history.: MET — A1c 9.1% ...
2. Documented allergy or contraindication ...: [met / not met]
3. Drug is necessary for treatment of stage-4 advanced metastatic cancer ...: [met / not met]
4. Byetta (exenatide): Not clinically appropriate — [dates, dose, what happened]
Enclosures: [chart notes showing the trials above] · [relevant labs]
```
- The `Plan:` line repeats the product name twice (productName + formularyId are the same string). Humana's repeats a 20-word title twice nested in parentheses.
- "To:" carries internal descriptors ("Fee-for-Service, statewide PDL binding on all MCOs" and "pharmacy benefit: Texas HHSC Vendor Drug Program" for a plan that is the pharmacy benefit).
- Criterion 3 (stage-4 metastatic cancer) is printed in a T2D letter as "[met / not met]". In "any" mode, only the path being claimed should print. Printing "Not met" to a payer is self-harm. Unanswered paths leak placeholders.
- ".: MET" punctuation glitch (criterion text ends in a period, then ": ").
- Criterion 1 is "failed 14-day trial of ONE preferred agent". The UI makes the clinician answer all four alternatives to reach "done" (paRequest.ts, `stepsAnswered`). That nudges people to assert trials of drugs they never gave. Selecting "Not tried yet" prints "Ozempic: Not tried yet" to the payer. A pharmacist reviewer denies on that line.
- The real step for GLP-1/SGLT2 in nearly every plan is metformin first. Metformin is not a row, because rows come from same-class alternatives. There is no structured place for a metformin trial, A1c, BMI, eGFR, or current therapy. In my sample I had to stuff metformin into the Ozempic row's detail (misattributed). Free text has no labels.
- Dose/duration: "Regimen" is one free-text field. No start date, titration, route, or authorization duration requested (12 months?). No prescriber specialty.
- Enclosures are static brackets, not derived from what the user typed (the A1c evidence entered above is not listed as an attachment).
- Mid-letter: "Plan status for this drug: PA required (not on the preferred list) (page 49)". This is the app's own data note with a page citation into the PDL, pasted into the payer's face. The payer knows its own status. This line adds nothing and the "(page 49)" is noise.
- No opening sentence ("I am requesting..."), no salutation, no closing. It reads as a worksheet dump, not a letter of medical necessity, though the code comments call it one.

### L2 Empty form (02-...-empty.txt)
- 14 bracket placeholders plus a 5-line "Missing documentation" banner inside the letter body. If a MA copies and faxes without cleanup, the payer reads "INCOMPLETE DRAFT". Even a complete letter starts with "Draft for clinician review — Not submitted", which must be deleted by hand. The banner belongs in the UI chrome, not the exported text.
- `[tried? outcome] — [dates, dose, what happened]` x4 is the worst-looking output. The empty copy is allowed by design, but it is a form with brackets, not a draft.

### L3 MassHealth QVAR step, filled (03-...)
- Best output of the set, because criteria mode "all" maps to the real form logic. Remaining problems:
  - Step-therapy note repeats criterion 2 below the table (duplicate content).
  - Free-text detail is unchecked against its row: I typed "fluticasone HFA" under Pulmicort and nothing noticed.
  - It is not MassHealth's actual form (Inhaled Respiratory Agents PA Request, 7 pp). MassHealth reviewers work from their own fillable form; the letter does not say "attach to / in place of form X". The docs/research/pa-drafting research found this form, yet the letter does not mention it.
  - "Send to: fax ... (source: https://mhdl...pubpa.do?category=...)": a 140-char URL in a fax header.

### L4 MGB commercial, expedited, partial (04-...)
- Expedited paragraph is boilerplate: no prescriber-specific harm statement or who attests. For Part D and many commercial plans the prescriber's supporting statement is the legal trigger (42 CFR 423.570/.572). The checkbox yields only a generic sentence.
- "[met / not met]" on 3 alternate paths again. A reviewer must see exactly which path is claimed.
- `Fluticasone propionate HFA (age ≥12)` in the drug name: **PDF export mangles it to `age ?12`** (letterPdf.ts:17-20 `toWinAnsi`). 221 of 17,201 PA items in the shipped data contain ≥ or ≤ (e.g. "age ≥12", "<12" flips). The meaning of an age criterion changes in the PDF. (Only the PDF; copy is fine.)
- Commercial MA: the clock line cites a deemed-approval rule and the MA standard form. The letter itself never says "submitted on the Massachusetts Standard Form" and does not offer it. Self-funded ERISA plans: not caveated in the letter.

### L5 Humana Part D, Mounjaro (05-...)
- Criteria: "Plan approval criteria: [Confirm the current policy ...]". Nothing to address one by one, so the strongest part of the letter is missing.
- Part D requests are "coverage determinations", and for non-formulary/tier/UM exceptions require the prescriber's supporting statement that formulary alternatives would be less effective or cause adverse effects (42 CFR 423.578). The letter says "Request type: Initial authorization" and "Pharmacy Prior Authorization". CMS has a Model Coverage Determination Request Form which plans must accept; the letter ignores it.
- "Send to" shows only fax; no ePA/CoverMyMeds mention.
- Plan line: "Prescription Drug Guide - Humana Formulary - List of covered drugs or "Drug List" - ... (Prescription Drug Guide ... (updated 09/02/2026))".
- Only one alternative row (OZEMPIC, all caps from source). Real Part D step for Mounjaro is metformin.

### L6 BCBS TX commercial, Zepbound (06-...)
- `Send to: [Confirm the plan intake channel and required form]`: no routing. Texas has a statutory standard PA form for prescription drugs; the letter does not name it.
- Weight management with no BMI field, no Z68.* secondary code, no weight history, no "lifestyle program" field. The obesity PA reviewer's whole checklist (BMI >= 30 or >= 27 with comorbidity; 3-6 months diet/exercise) has no home. `icd10For` returns only E66.9 and E66.01.
- "Wegovy" as the one alternative: "tried? outcome" for a patient who is naive to GLP-1 gets a one-click "Not tried" which is a denial.
- Criteria: "[Confirm...]" so no criteria.

### L7 Medicare Part D, non-formulary Victoza (07-...) and appeal availability
- Reachable only by the PA request via direct call; the UI hides it for non-formulary (PrescribeOptions.tsx:164). The generated text says "a formulary exception for liraglutide" but contains no exception rationale statement ("all formulary alternatives would be less effective..."), which is the only thing a Part D exception reviewer reads.
- Alternative row "Ozempic" is the plan's pick, labelled "plan's preferred alternatives" (fine), with no place to say "same class, patient-specific reason".

### Appeal letters (01-APPEAL..., 05-APPEAL...)
- Patient voice ("My name is [Patient Name]..."), but the audience who writes appeals in a PCP office is the prescriber or MA. Two letters needed (patient and prescriber/LMN). "I received a denial letter dated [date] stating: 'PA required (not on the preferred list) (page 49).'" is false: that quoted string is the app's data note, not the denial. Quoting words the payer never wrote is a fabrication and the reviewer will see it.
- "prescribed for weekly diabetes injection": drugClass.plainName is dropped into a sentence it does not fit (appealLetter.ts:64).
- "member of Texas Medicaid Vendor Drug Program (Fee-for-Service, statewide PDL binding on all MCOs)" is absurd; Texas Medicaid members belong to MCOs, and the appeal goes to the MCO, not to VDP.
- Expedited paragraph is included by default with a bracketed delete instruction embedded in the text ("[Keep this paragraph only if... delete it:]"). It is also in the PDF export, with the bracket instruction. Pre-service appeal timeframes: Part D redetermination is 7 days standard / 72 hours expedited; the letter hardcodes only the expedited number in a bracket.
- Ten bracket placeholders, none editable in a form. The appeal textarea is editable, which is better than the PA request. But the appeal has no ICD/dose/dates inputs, so the PA-request inputs are not reused: user enters the same A1c and trials twice.
- Dead end for Medicaid MCO: the letter promises a "state Medicaid fair-hearing review" but gives no address or deadline.
- AppealTips.tsx is good, short, and static; the "weak vs strong" example hard-codes "metformin ER 1000 mg Jan-Apr 2026" in the tips for every drug, including inhalers.

## 3. Payer pharmacist view: what gets it denied
1. No NPI / patient identity / date (all brackets). 2. No ICD-10 (the checklist accepts any `[A-TV-Z]\d{2}` token, including "B12" or "J45" alone; paRequest.ts `ICD10`). 3. No quantity/days (or mismatch with QL; the record's QL text is never used to check). 4. "Not tried" lines or unanswered paths printed. 5. Criterion evidence free text with no dates. 6. No objective values (A1c, BMI, eGFR, FEV1, ACT) as fields. 7. No requested duration. 8. No stated attachments tied to evidence. 9. Letter says INCOMPLETE DRAFT. 10. Wrong intake channel (plan-specific form not named).

## 4. UI friction
- Order is a reviewer's order, not a clinician's: criteria first (a PCP has not read the policy; evidence boxes appear before the drug/dose), routing and a legal paragraph (response clock) before any input.
- Patient/prescriber/NPI/date not capturable and not persisted; each letter restarts them from brackets. docs/research/pa-drafting/README.md section 8 designed a "practice profile" (localStorage) that was never built.
- Preview is collapsed, read-only, 12px mono, max-height 360px, hard to review on a phone. No editable final text. Copy is the only usable output; PDF has brackets and the banner, and cannot be edited.
- Checklist "N of M things a reviewer checks first" plus meter plus bottom "N/M ready" duplicates the same count three times.
- Labels: "Strength, form, directions" vs "Quantity" (free text, `inputMode="text"`); "Days supply" numeric; no units, no examples beyond the placeholder, no presets (e.g. Mounjaro 2.5 mg x4 pens/28 d is one click if the app knew titration steps).
- No defaults: expedited unchecked (ok), ICD suggestions via a native `<datalist>` (inconsistent on iOS Safari, no keyboard hint) with only 2-5 codes per class. Obesity lacks BMI.
- "Not appropriate" chip shows the same "Dates, dose, what happened" placeholder, though it needs a reason. 5 chips x up to 4 drugs wrap into a 2-column grid on 375px: ~10 rows of 44px chips before rationale.
- Met/Not met chips: tapping the selected chip again clears (a hidden gesture, no hint).
- Accessibility: hidden radio inputs are `opacity:0; pointer-events:none` (index.css:826); focus ring depends on `:has(input:focus-visible)`. Uppercase 11px mono labels (index.css:989-997) are small. `aria-live="polite"` on the whole checklist re-announces the entire list on every keystroke that flips an item.
- Empty/error states: "criteria not transcribed" and "routing not verified" notices exist (good). PDF failure shows an error. No error for ICD typos. No confirmation before Clear (one tap loses everything).
- Drafts are lost on reload; a PA often takes two visits (waiting for the chart).
- Renewal: a single sentence; "Request type: Initial authorization" is hard-coded (paRequest.ts, buildPaRequest). Renewal criteria are shown only as reference text.

## 5. Top 15 problems, ranked (with suggested fixes)

1. **Patient/prescriber/NPI/date/signature are brackets and cannot be entered in the app.** paRequest.ts `buildPaRequest` (lines ~"Patient:", "Prescriber:", "Date:"), PaRequest.tsx has no such fields. Fix: add a small "Practice" block (name, credentials, NPI, phone, fax, practice address) persisted in localStorage; patient initials/DOB/member ID per draft in memory; auto-fill today's date.
2. **The status banner is part of the letter text** (PaRequest.tsx:71-72). Faxing the copied text sends "INCOMPLETE DRAFT". Fix: keep the banner in the UI and a PDF watermark option; export a clean letter; leave missing items as visible, listed gaps only when the user chooses "incomplete draft".
3. **Unanswered/unmet criteria and "Not tried" print to the payer** (buildPaRequest criteria and steps loops). In "any" mode print only the claimed path(s). Drop unanswered rows; do not print "[met / not met]". Fix: filter to met rows.
4. **UI requires every preferred alternative answered** (`stepsAnswered` in paRequest.ts) although the plan criterion is often "one agent" or "metformin". Pushes users to overclaim trials. Fix: read the plan criterion mode and require only what it needs; allow "not required by this criterion".
5. **No structured prior-therapy step for metformin / the real first step, no objective values** (A1c, BMI, eGFR, FEV1/ACT, weight, dates). Rows are only same-class alternatives (`preferredAlternatives`). Fix: class-specific "what the reviewer wants" fields (T2D: A1c + date, metformin dose + dates, contraindication; obesity: BMI, comorbidity, lifestyle program months; asthma: ICS trials, exacerbations).
6. **Appeal letter quotes the app's data note as the denial text** (appealLetter.ts:65: `stating: "${item.reason}"`). Fabricated quote. Fix: placeholder "[denial reason from the letter]", or quote only a verified denial.
7. **Appeal is patient-voiced only; no prescriber appeal / reconsideration**; no reuse of PA inputs. Fix: prescriber-voiced appeal built from the same inputs; denial date/ref as fields.
8. **Part D / non-formulary exceptions lack the supporting statement and are not offered** (PrescribeOptions.tsx:164 hides the request; paRequest.ts BARRIER 'nonformulary'). Fix: an exception letter template with the statutory language (42 CFR 423.578); mention the CMS model form; route Medicare requests as "coverage determination".
9. **Renewal unsupported; "Initial authorization" hard-coded.** Fix: request-type toggle (initial / renewal / continuation of therapy) that swaps the criteria set (partitionPaCriteria already isolates renewal text) and adds "start date, response, adherence".
10. **PDF mangles ≥ and ≤ into "?"** (letterPdf.ts:17-20; 221 shipped criteria affected). Fix: transliterate (">=", "<=") before WinAnsi, add a regression test; or embed a Unicode font.
11. **Plan/To lines leak data-model strings**: duplicated product name (`Plan: X (X, effective...)`), internal descriptors "(Fee-for-Service, statewide PDL binding on all MCOs)", "page 49", raw URLs in the fax header (buildPaRequest header). Fix: use payer.shortName, one clean plan line, drop "Plan status for this drug", move source URLs to a footer "Sources" or the UI.
12. **Letter has no narrative frame and the enclosures list is static.** Fix: one opening sentence ("I am requesting X for [patient] with [dx] ..."), derived enclosure list from entered evidence (A1c report 10/02/2026, pharmacy fill history), requested authorization duration, urgency line at top.
13. **ICD-10 check is a regex that accepts "B12" or "J45" and no secondary codes** (paRequest.ts `ICD10`; icd10.ts only 2-5 codes/class; no Z68.*). Fix: validate against billable list or allow-list shape (`[A-Z]\d{2}\.\d{1,4}`), add BMI/comorbidity code fields for obesity.
14. **Preview is read-only and hidden; no final editing** (PaRequest.tsx:308-311). Fix: show the letter live beside the form on desktop, an editable textarea after "Finalize" (like AppealAction), print stylesheet and "Print / Save as PDF" with fax cover.
15. **Mobile/a11y/ergonomics:** ~35 controls, chips x 4 rows, tiny 11px mono labels, `aria-live` on the full checklist, one-tap Clear without confirm, drafts lost on reload. Fix: collapse to 3 steps (Patient+Rx, Evidence, Review), `aria-live` only on the count, confirm Clear/undo, sessionStorage draft for the tab (with the privacy line updated).

## Notes
- Temp test file `src/lib/__tmp_letters.test.ts` has been deleted; `git status` is clean.
- The data layer is the strong part: criteria text, mode (any/all), routing, and sources trace correctly (L3 is close to what a reviewer wants). The weaknesses are in the letter's frame, the missing identity/clinical fields, and printing the unanswered state.
