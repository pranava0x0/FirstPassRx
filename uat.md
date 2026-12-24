# UAT — interaction cost

Last functional run and complete interaction-budget matrix: **2026-12-01**, all 18 device ×
task counts at budget (`after_2026-12-01` in the results file).

How many taps and swipes a prescriber needs to reach each key fact, cold from `/`, per device.
Harness: [scripts/uat-interactions.js](scripts/uat-interactions.js) (runs inside the page, so no
Playwright dependency). Results: [uat/interaction_costs.json](uat/interaction_costs.json).
Budgets: [uat/interaction_budgets.json](uat/interaction_budgets.json).

## How to run

With `npm run dev` open in a browser, run in the page console (or the in-app browser's JS tool):

```js
eval((await import('./scripts/uat-interactions.js?raw')).default); await runUatAll()
```

Each task runs in its own freshly loaded, same-origin iframe at each device size, with
an explicit MA inhalers/MassHealth/SABA URL. Saved preferences are restored and unrelated
storage is untouched. Loading fails after 15 seconds; every frame is removed even on failure.
Hidden targets cannot pass. Compare totals to the budgets
and update `uat/interaction_costs.json`.

## Tasks

| id | question |
|---|---|
| default_preferred | Preferred drug for the default plan + class |
| other_state_preferred | Preferred drug for the 3rd NY diabetes plan |
| second_class | Preferred drug for the 2nd class tab |
| pa_barrier | Which drugs need PA on this plan + class |
| pa_draft | Open a PA request for the first blocked drug |
| cash_price | Cash price of the preferred drug |

## Log

- **2026-10-21** — Replaced the state/topic button grids with two side-by-side native selects,
  shrank section headers, added a "Needs plan approval" line in the result header. Mobile:
  preferred drug 1→0 swipes, 2nd class 3→1, PA list 3→1, PA draft 5→4. Switching state+topic+plan
  went 5→6 (a select pick counts 2 taps), but the picker no longer grows with the state count
  (10 states was already a full phone screen of buttons), and a remembered last pick makes the
  common repeat visit 0.
- **2026-10-21 (evening)** — Re-ran after the picker grew to 12 conditions and every state got all
  12 topics: every task identical to the morning numbers (mobile: preferred 0, PA list 1, PA draft
  4, switch state+condition+plan 6). The select-based picker absorbed 3× the guides with no cost.
- **2026-10-27** — The hero's "Needs plan approval" line now has a **Start PA request** button
  that opens the first blocked drug's request in place and jumps to it. PA draft: mobile 4→2
  (1 swipe + 1 tap), tablet/desktop 3→1. Inside the request, criteria and step outcomes are
  one-tap chips instead of native selects (2 taps each on a phone), so filling a 2-criterion,
  2-step request costs 4 taps fewer; Copy/PDF stay in a sticky bar at the bottom of the screen.
  Every other task unchanged with 248 guides (226 → 248). Mobile audit at 375px: no horizontal
  overflow; the small "source ↗" links got a 44px touch area.


## 2026-11-29 acceptance audit

Browser: local Vite `/FirstPassRx/`, data v0.9.7 (538 guides). No new interaction-cost numbers
were generated: these are functional checks through real controls, not cold-load budget runs.
Mobile 375×812, tablet 820×1180, desktop 1280×800; all six existing tasks passed at each size:

| Task | Observed result on all three sizes |
|---|---|
| Default preferred | MA/MassHealth SABA displays Ventolin HFA |
| Other state/plan | NY diabetes third plan displays metformin hydrochloride |
| Second class | MA/MassHealth ICS displays Pulmicort Flexhaler |
| PA barrier | Summary names generic albuterol and other barriers |
| PA draft | Hero action opens the generic albuterol worksheet |
| Cash price | Hero has both vendor amounts/links |

Mobile and desktop screenshots inspected; no horizontal overflow in sampled guide, worksheet,
lookup, comparison or map views. Worksheet: synthetic “TEST ONLY” directions appear in preview;
Clear worksheet removes them. Comparison back action restores focus to its trigger. Lookup:
clopidogrel autocomplete returns oral tablet and brand choices; GA/OH contexts are present.
GA comparison retains both partial status and source limitations. Map: clopidogrel shows
15/32 confirmed plans, 17 Unknown, eight states; OH detail has one verified and three partial
plans, no invented cash amount. Partial rows do not inflate confirmed totals.

**Found:** UAT-001 ER pricing (fixed and rechecked at mobile/desktop; unpinned GoodRx
lookup only, IR hero prices retained) and UAT-002 strength mixing in comparison (fixed in the second pass below).
Also reaffirmed existing raw audit-note leakage and exclusion/PA wording concerns. These are
in backlog before further expansion. Shared label directions remain unrendered, as previously
recorded; do not expose them before clinical corrections.

**Additional checks:** mobile/tablet/desktop keyboard ArrowDown/Enter selects clopidogrel;
empty search shows an explicit no-match message on all three. Lookup → Ohio comparison →
back and clopidogrel map → Ohio detail also work without horizontal overflow on all sizes. Ohio map deep link survives reload and works at mobile.
Mobile incomplete copy and PDF contain the warning and synthetic directions; the downloaded
two-page PDF was independently read. Hide/reopen and comparison/back preserve answers; the
worksheet was cleared afterward. Original clipboard state restored. At all three sizes,
switching MassHealth → BCBSMA shows no entered synthetic directions, while returning to the
MassHealth request restores the original answers. All synthetic worksheets cleared.

**Still untested:** all worksheet criteria branches (initial/renewal, ALL/ANY, missing policy
and unavailable form), repeating exports at every device size, and moderated prescribing-staff
acceptance. No clinical or
full-accessibility signoff implied. Next UAT must cover these alongside the six legacy tasks.

Harness validation: `node --test scripts/tests/uat-interactions.test.mjs` exercises hidden
nodes, missing class tabs, task failures, iframe errors, cleanup and preference restoration.
Run the page-console command above to regenerate numeric budgets; preserve the functional
findings independently of interaction-cost output.

Saved-result validation: save the raw `runUatAll()` object as JSON, then run
`npm run uat:check -- --results=/absolute/path/results.json`. Every budgeted device/task must
exist, have valid integer tap/swipe counts, no task error, a consistent total and no overrun.
Historical sections require explicit selection, for example
`npm run uat:check -- --results=uat/interaction_costs.json --section=after_2026-10-27`.
This validates the selected report, not its freshness or the current live app. No arguments
fails; old saved results cannot silently stand in for a fresh run.


Follow-up data check: NC thyroid/BCBS NC shows one preferred card at Tier 1 at mobile and
desktop sizes. NC C. diff/BCBS NC shows exactly one fidaxomicin 200 mg card, marked PA
Required, with its request button retained. No horizontal overflow at either size. The six
cross-dataset duplicate alternatives are guarded semantically; this does not close the
broader strength-comparison or gated-alternative review tasks.

## 2026-11-29 second pass (after the PR #38 review fixes)

Harness: all 18 device × task counts equal their budgets (`npm run uat:check --
--section=after_2026-11-29`, no problems). The harness's `pickState`/`pickTopic` now wait for the
picker to render; before that, a task whose first step was a state change timed out on a cold
load. Clear `localStorage` first and run with the pane visible and nothing else using the page:
a run started while the pane was hidden failed every task with no app-side cause (tooling).

Checked at 375 px and at desktop width, no horizontal overflow, no console errors:

| Area | Result |
|---|---|
| Result card, Kentucky UHC famotidine (tier says not confirmed) | Heading reads "Coverage not confirmed"; no "preferred" claim |
| Coverage detail notes | No model names, tags or script paths; the 2026-11-06 correction reads "Reviewed 2026-11-06: Pick changed from the suspension to the 20 mg tablet" |
| Across states, clopidogrel | 32 of 32 plans preferred in 8 states; only Texas carries the star (every cell verified) |
| Compare plans, NY UHC metformin 500/850/1000 mg (UAT-002) | "First-pass option · Tier 1"; the 625/750 mg exclusion no longer appears |

Not retested this pass: PA worksheet, cash-price links, tablet width for the four checks above.


## 2026-11-29 nonformulary action follow-up

NY diabetes → Excellus commercial → SGLT2 at 375×812 and 1280×800: three option cards,
zero PA request buttons, intact source reasons, Nonformulary badges and benefit/exception
next steps. No horizontal overflow; shortened the first badge after a mobile screenshot
showed the drug name squeezed. MassHealth SABA hero shortcut still opens exactly one
worksheet for generic albuterol. Mixed nonformulary-then-PA ordering has an integration
regression to ensure the shortcut opens the actual PA item. Quantity-only `pa` records and
all worksheet branches remain open; this was a targeted functional check, not a fresh
interaction-budget run.

## 2026-11-30 worksheet policy and routing acceptance

Local Vite, 375×812 and 1280×800. MassHealth SABA ALL: one evidenced criterion leaves the
criteria item missing; both evidenced criteria complete that item. Maryland CareFirst
menopause / patch, age-70+ barrier: no transcribed policy or verified intake channel.
After synthetic diagnosis, regimen, quantity, days supply, rationale and step answers, the
checklist stays 4/6 and both export buttons retain incomplete labels. Clipboard and the
downloaded one-page PDF include both unresolved checks and routing/policy placeholders.
PDF text independently extracted. No horizontal overflow at either size; screenshots inspected.
Clear restores 0/6. Test clipboard began empty and was restored to empty. No patient data used.

Regression: app test fills this exact missing-policy case and checks progress, export labels
and reset. Pure request tests cover unresolved criteria and explicit routing placeholders.
The known renewal-in-ALL issue remains separate (backlog); this check does not certify every
initial/renewal branch. No new interaction-budget measurements or moderated staff signoff.

Additional live ANY check: MGB ICS / fluticasone HFA. Marking one path met without evidence
stays 0/5; adding its evidence and the generic fields/step answers reaches 5/5 with a
“Draft for clinician review — Not submitted” preview. Clear restores 0/5. Illinois LAI /
Invega Sustenna reproduces the known renewal-in-ALL issue: the fourth radio group requires
renewal response documentation alongside initial diagnosis/age/tolerance. No synthetic inputs
were entered in that worksheet. This remains a separately tracked phase-scope correction.

## 2026-11-30 initial-request phase correction

Illinois Medicaid LAI / Invega Sustenna: three initial criterion groups, followed by the
verbatim renewal clause as a sourced reference note. At 375×812 and 1280×800, evidence for
all three completes the criteria item (1/6); unknown routing and generic fields stay pending.
Copy and the independently read two-page PDF say “Request type: Initial authorization” and
preserve the renewal note under a reference-only heading, without a MET/Not-met answer.
No overflow at either size; screenshots inspected. Clear restores 0/6; clipboard restored.

Pure tests cover initial ALL/ANY scoring, renewal-only excerpts and incidental mentions of
renewal that must remain initial text. A dataset guard checks every currently labeled renewal
clause, including preferred-agent criteria. This closes the observed initial-request blocker;
it does not implement or certify renewal requests or unstructured conditional policy branches.

## 2026-11-30 Provera cost-tier correction

NY / UHC commercial / menopause / progestogen: six option cards. PROVERA is an Alternative
with Tier 4 and Compare plans only, without PA request/appeal controls. Checked DOM and
screenshots at 375×812 and 1280×800; no horizontal overflow. Final coverage wording states
that the cited row has no restriction flags. This source-specific correction does not resolve
other misfiled quantity-only or cost-tier candidates.

## 2026-11-30 inverse brand-required banners

NY UHC menopause: patch, progestogen and vaginal views all have zero BOGL banners after
source review. Mobile patch (375×812) and desktop vaginal (1280×800) screenshots preserve
the selected generic headings, plan tiers and actual brand coverage barriers without overflow.
App regressions cover all three; genuine MassHealth Ventolin brand requirement still renders.

## 2026-11-30 metformin strength comparison

First verified existing UHC behavior: its 500/850/1000 mg comparison has only First-pass
option; its 625/750 mg comparison has only the sourced barrier. The second plan exposed a
remaining failure: NYRx showed its 500 mg listing as a first-pass answer to 625/750 mg.
After correction, the UHC barrier remains and NYRx explicitly reports unknown coverage,
with one total finding instead of two. DOM and screenshots checked at 375×812 and 1280×800
without overflow. No worksheet or patient input. Tests cover both directions and cross-plan
unknown, mass-unit conversions, dimension mismatches and concentration ratios. Listings
with no explicit strength remain visible as written; this does not certify complex regimens
or every range/concentration notation.

Full suite after the comparison correction: 5,791 app tests passed, plus script/Python fixtures.
Focused lookup/comparison tests: 17 passed. Typecheck passed. No canonical data changed.

## 2026-11-30 preferred raloxifene PA action (PR review)

IL osteoporosis / Aetna Better Health / SERM: the preferred generic is Non-Preferred
(PA required). Its guideline title and a negative icon description incorrectly hid the
worksheet. After scoped detection fixes, one Request PA control opens the raloxifene initial
worksheet at 375×812 and 1280×800; DOM and screenshots inspected without overflow. Unknown
criteria/routing remain unresolved at 0/6. The separate Evista nonformulary card has zero
routine PA controls. Closed the worksheet; no synthetic/patient inputs or exports used.
Pure tests cover the real title, genuine nonformulary plus that title, negative criteria icon
and a later affirmative clause. App regression opens this exact preferred-item worksheet.
Review finding 4735403889 addressed without changing source reasons or clinical records.

Validation: 25 focused tests and full 5,796-test app suite plus script/Python fixtures passed.

## 2026-12-01 equivalent cream concentration comparison

Reproduced IBX PA menopause/vaginal cream (`0.1mg/g`) showing MA BCBS's `0.01%` cream as
unknown. After normalization, MA BCBS, Tufts and Harvard Pilgrim each show their own listing
and first-pass finding. Live DOM counts show two findings; mobile 375×812 and desktop 1280×800
screenshots have no horizontal overflow. Tenfold-different cream strengths and unspecified
liquid percentage vs mass/volume concentrations remain isolated in regression tests. Dataset
tests exercise both lookup directions; three component regressions exercise the actual plans.
Full 5,804 application tests, script/Python fixtures and production build pass. No clinical
records, capture dates or source wording changed. This functional pass does not replace the
separate six-task interaction-budget matrix or certify complex combination regimens.

## 2026-12-01 descriptive PA columns

Reproduced CareFirst Prolia's unsupported pharmacy worksheet in Maryland. Removing only the
descriptive PA/ST/QL-column phrase from requirement detection leaves source notes untouched.
A full dataset before/after comparison changes exactly MD/DC CareFirst Prolia. Live Maryland
desktop 1280×800 and DC mobile 375×812 each show only Compare plans in the preferred hero,
with no Request PA control or horizontal overflow. Explicit affirmative PA and the Illinois
raloxifene control remain covered by tests. No clinical data edits or patient inputs.

## 2026-12-01 explicit strength ranges

Maryland CareFirst's 0.05 mg/24 hr estradiol patch now compares to Illinois Meridian's
“multiple strengths (0.025-0.1 mg/24hr equivalents)” listing. Live DOM checks at 375×812 and
1280×800 retain two findings and the plan's own range wording, with no horizontal overflow.
Tests retain both endpoints and an interior dose, reject outside values and wrong units,
and keep slash-separated strengths discrete. The actual comparison component is covered.
Full 5,816 application tests plus script/Python fixtures pass. Complex combination-dose
tuples and arbitrary regimen notation still need separate review; no canonical data changed.

## 2026-12-01 baseline interaction budgets

All six tasks pass at mobile 375×812, tablet 820×1180 and desktop 1366×900 using fresh Chrome
tabs with dimensions asserted after each tab opens. Measured with the harness's same targets,
0.75-screen swipe units and two-tap native-select rule; results saved under `after_2026-12-01`.
Mobile totals remain 0 / 6 / 1 / 1 / 2 / 1 in task-table order; tablet/desktop remain
0 / 6 / 1 / 0 / 1 / 0. `uat:check` passes without budget changes. This is a browser-control
measurement, not execution of the in-page `runUatAll` function.

Navigation's vertical margins shrink 10→6 px so the preferred-drug heading fits before and
after font layout settles. Buttons retain their 44 px minimum. DOM/viewport and mobile/desktop
screenshots checked. Full 5,816 tests and build pass. Failed preliminary runs used stale tab
handles or clicked during an unfinished scroll; discarded, then remeasured with one shared
handle holder, fresh tabs and a short scroll-settle wait. No application PA-shortcut bug found.

## 2026-12-01 unconfirmed parenthetical PA convention

IL Aetna Belsomra (375×812) and testosterone cypionate 200 mg/mL (1280×800) have no preferred
Request PA action after excluding only explicitly unconfirmed parenthetical conventions.
The separate Dayvigo and testosterone 100 mg/mL barrier shortcuts remain. Exactly two records'
inferred PA decisions change in a full dataset comparison. Confirmed PA with unconfirmed
criteria and later affirmative clauses stay actionable in tests. No patient inputs or data edits.

## 2026-11-30 late hyphenated no-PA review

MassHealth osteoporosis / SERM: raloxifene has no preferred-agent PA worksheet at mobile
375×812 or desktop 1280×800. DOM and screenshots checked. The summary shortcut correctly
opens Duavee's distinct PA worksheet; closed it without entering data. No overflow observed.
A stale browser tab required a fresh test tab; the application control then worked normally.
The exact MassHealth record and a synthetic parenthetical/no-PA case first failed and now
pass. Illinois explicit PA and genuine nonformulary controls remain green. Full 5,797 app
tests, script/Python fixtures and production build passed. Review 4735693839 addressed.

## 2026-12-01 shared-unit strength comparison

Kentucky Medicaid estradiol 1 mg → Illinois Meridian now shows the literal 0.5, 1, 2 mg listing. Live Chrome checks at 375×812 and 1280×800 show two findings and no horizontal overflow. Discrete-dose/mixed-unit controls and the component flow pass; full suite: 5,831 tests.

## 2026-12-01 Ventolin dose equivalence

MassHealth Ventolin 90 mcg → Illinois Molina (375×812) and BCBS Illinois (1280×800) retain the 108 mcg/act source labels and PA/step findings. DOM counts are two findings, with no horizontal overflow; screenshots inspected. Six new pure/component regressions cover both plans, reverse direction, disjoint doses and excluded products.

## 2026-12-01 grouped numeric strengths

NY UHC methocarbamol 1000 mg → MassHealth now retains the literal 1,000 mg PA finding. Live Chrome at 375×812 and 1280×800: two findings, PA visible, no horizontal overflow; screenshots inspected. Concentration numerators and ordinary decimal lists have independent regression controls.

## 2026-12-01 shared concentration numerators

Virginia Medicaid Trulicity 0.75 mg/0.5 mL → Illinois BCBS now retains the literal multi-strength listing. Chrome at 375×812 and 1280×800: two findings, source restriction retained, no horizontal overflow; screenshots inspected. All four listed doses pass, while unlisted doses and different concentrations remain excluded.

## 2026-12-01 additional worksheet branches

Live Chrome: MGB fluticasone ANY (desktop) stays 0/5 after Met without evidence, becomes
1/5 after one evidenced path, and resets to 0/5. MassHealth albuterol ALL (375×812) stays
0/5 after one evidenced criterion, becomes 1/5 after both, and resets to 0/5. IBX Ambien
(desktop) shows five initial criteria and a separate renewal reference; reauthorization is
absent from initial scoring. CareFirst age-qualified estradiol (desktop) exposes no transcribed
criteria and explicitly unverified intake/form; the draft remains incomplete. All synthetic
answers were cleared. These checks supplement the passing 18-case budget matrix; exhaustive
clinical branches, exports at every size and moderated staff acceptance remain open.

## 2026-12-01 PA checklist navigation

Chrome local checks at 375×812 and 1280×800: one worksheet, five review controls for
MassHealth albuterol and six for CareFirst estradiol, no horizontal overflow. Diagnosis
review centers and focuses its input; prescription review advances through missing fields.
ALL review locates missing chart evidence; MGB ICS ANY skips a Not met path for an unanswered
path. Step review moves from outcome to supporting details. CareFirst policy/intake controls
focus their explicit gap notices and retain 0/6 readiness and incomplete exports.

Keyboard Enter activates review without changing a radio answer. Focus outlines are visible
on inputs and policy notices; measured review targets are at least 44 px. Mobile and desktop
screenshots inspected; synthetic answers cleared. Five component regressions also cover
multiple open requests, selected-radio focus and request isolation. Full suite: 5,855 app,
59 JavaScript script and 82 Python tests. This is a functional follow-up; the existing
18-case interaction-budget matrix was not regenerated.

## 2026-12-24 worksheet branches as data tests

`src/lib/paWorksheet.data.test.ts` opens every request in the data for all three request types: a blank
worksheet has nothing done, a filled one completes (criteria stay open only where none are transcribed),
and the letter keeps every character in the PDF font. Still by hand: exports at each device size and
staff acceptance.
