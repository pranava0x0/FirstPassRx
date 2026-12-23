# Questions from people who work with drugs, and where the site answers them

Written 2026-12-22 to scope the "By medication", "By state" and "Across states" tabs. "By plan"
already serves the prescriber who starts from a patient's plan. The other three serve people who
start from a drug or a state. Each question below names the tab that must answer it and whether
it does today.

## Who asks

| Who | Starts from | What a wrong or missing answer costs |
|---|---|---|
| Community pharmacist or technician | a rejected claim at the counter | a patient leaves without the drug |
| Clinic PA staff (MA, nurse, PA coordinator) | a denial or a PA flag in the EHR | days of back-and-forth |
| Health-system or managed-care pharmacist | a state and a class | a discharge script or order set that bounces |
| Drug-maker access team (market access, field reimbursement) | one brand | a wrong coverage claim made to a prescriber |
| State policy or pharmacy association staff | one state | a wrong statement about what plans or the law require |

## The questions

### At the counter (By medication)

1. The claim for this drug was rejected on this plan. What does the plan cover instead in the
   same class? **Missing:** a barrier card shows the barrier, not the plan's own pick.
2. Does the plan want the brand or the generic? **Present** when the looked-up product is the
   pick (brand-over-generic note); nothing to add.
3. Is there a quantity, age or strength limit? **Present** (restriction text).
4. What does it cost without insurance, and is there a copay card? **Missing** here; present in
   Across states.
5. Who gets the PA request and how long may the plan take? **Present** (worksheet, PA law notes).
6. Can I dispense anything while the PA is pending? **Present** for Medicaid in the PA law note
   (72-hour emergency supply, 42 U.S.C. 1396r-8(d)(5)); check that the lookup card shows it.

### One state (By state: new tab)

7. Which plans do you cover in my state, from which document, read when?
8. In class X, what does each plan prefer? Where do the plans disagree?
9. Is there one product that clears every plan in my state without PA?
10. Which plan asks for PA most often?
11. What does state law require of a plan: decision deadline, step-therapy exception, gold card,
    standard PA form? Verified entries only, as elsewhere.
12. What are the most-dispensed drugs here, and how do this state's plans treat each?

### One drug, everywhere (Across states)

13. Where is my drug preferred, restricted or excluded, by payer type? **Present.**
14. Where it is restricted or not listed, what does the plan prefer instead? **Missing.**
15. Which national lists treat it the same way in every state? **Missing:** plans are grouped by
    state only, so one national list reads as 25 separate findings.
16. How does it compare with the other products in its class? **Missing.**
17. Can I take the table with me? **Missing:** no export.

Not answerable from our data, and not to be implied: covered lives or market share per plan,
dollar copays, net cost after rebates, and what a plan will decide on an individual request.

## Status

Built 2026-12-22: every item in A and B below. Questions 1, 4, 7 to 12 and 14 to 17 are answered on the page;
leftovers are in `backlog.md` ("Tab build-out leftovers").

## Build

Shared rules for all of it:

- No new claim without a source the record already carries. Every figure is a count over records
  we hold; say "plans in our data", never "plans in the state".
- A plan is one payer in one state. A cell that is `example`, or that `coverageUnconfirmed()`
  flags, is unconfirmed, never "covered". Reuse `cellFor`/`buildMedMap` (`src/lib/medicationMap.ts`),
  `preferredPaItem`, `coverageUnconfirmed`, `coverageDenied`, `statesPaRequired`
  (`src/lib/paRequest.ts`), `productFindings` (`src/lib/medicationLookup.ts`), `readerNote`,
  `usePaRules`. Do not write a second copy of any status rule.
- Glyph plus word for every status, never colour alone. Touch targets at least 44px. Works at
  375px wide. Loading, error (with Retry) and empty states on every view. `[hidden]` rule kept.
- Data transforms live in `src/lib/*.ts` with unit tests; components only render.
- Do not edit `src/data/formulary.json` or anything under `src/data/generated/` (another session
  is the only writer of the data). No new dependency.
- Copy: short declaratives, no marketing words; "Virginia" spelled out; never "non-preferred"
  as a reason.

### A. By state (new lane)

New files `src/lib/stateView.ts`, `src/lib/stateView.test.ts`, `src/components/StateView.tsx`,
`src/components/StateView.test.tsx`; a fourth button "By state" in `App.tsx` between
"By medication" and "Across states"; deep link `?view=state&st=OH[&topic=diabetes]` (the lane
owns those params while open and clears the other lanes' params, as `setLane` does today).

On choosing a state the view loads that state's guides (`guideOptions` filtered by `stateCode`,
`loadGuideView`), shows "Loading N guides…", then:

1. **Plans in our data.** One row per payer across the state's guides (a payer in several guides
   is one row): name, product name, payer type, PBM when known, link to the formulary document,
   newest `capturedAt` among its guides, and two counts over the classes we hold for it: classes
   where the pick has no barrier, and classes where the pick itself needs PA or the plan covers
   no agent. Sort by payer type, then name. This answers 7 and 10.
2. **State PA law.** `usePaRules(stateCode, segment)` per payer type present; render with
   `PaLawNotes`. Say plainly when we hold no verified rule. Answers 11.
3. **What each plan prefers.** A condition select (the state's topics). For the chosen topic, one
   block per class: class label, then each plan's pick (brand or INN, strength), status word, tier,
   and a link that opens that exact cell in "By plan" (`?guide=&plan=&class=`). Above the plans,
   one line: either "Same pick on every plan: X" (when every plan's pick is the same product by
   `productKey` and none needs PA), or "Plans differ" with the count of distinct picks, or
   "Clears every plan without PA: X, Y" when a product that is not every plan's pick is still
   pick-or-alternative with no barrier on all of them. Answers 8 and 9.
4. **Most-claimed drugs.** The state's rows from `state-top-drugs.json` that link to a catalog
   entry, each with "no barrier on N of M plans" computed with `buildMedMap` over the already
   loaded guides, and a button that opens Across states for that drug and state. Answers 12.

### B. By medication and Across states

1. `MedicationLookup.tsx` plan card: when the drug's finding is a barrier, or the plan does not
   list it, add "This plan's pick in this class: X · tier" and its barrier-free alternatives,
   with a link to the cell in "By plan". Never shown when the record is `noCoveredAgent`,
   `example`, or the pick is itself unconfirmed or needs PA (then say that instead). (Q1)
2. Same card: the cash-price and copay-card block the Across states panel already has (move
   `CashBlock` and the copay block somewhere both can import). (Q4)
3. Across states, state panel: per plan cell whose status is PA, not covered or not listed, the
   same "plan's pick in this class" line (add the field to `MedCell` in `cellFor`). (Q14)
4. Across states: a "By plan document" table under the outcome table: plans grouped by
   `payer.formularyUrl`, each row the document's product name, the number of states it appears
   in, and its outcome counts; only documents used in two or more states, most states first.
   (Q15)
5. Across states: "Others in this class": for the classes this drug sits in, every other product
   in the loaded guides (by `productKey` with the generated aliases), with plans counted by the
   four outcomes, sorted by barrier-free plans, top 12 with "Show all"; each row opens that
   product. The denominator is the same plan set as the selected drug's. (Q16)
6. Across states: "Download CSV": one row per plan cell: state, plan, payer type, product name,
   status, listed as, tier, restriction, verification, reviewed, captured, source URLs. Cells
   starting with `= + - @`, tab or CR get a leading `'` (formula injection), with a test. (Q17)
