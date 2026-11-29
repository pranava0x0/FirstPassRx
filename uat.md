# UAT — interaction cost

Last run: **2026-11-29**. Functional browser audit; historical interaction-cost totals retained.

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
lookup only, IR hero prices retained) and UAT-002 strength mixing in comparison (open; see issues.md).
Also reaffirmed existing raw audit-note leakage and exclusion/PA wording concerns. These are
in backlog before further expansion. Shared label directions remain unrendered, as previously
recorded; do not expose them before clinical corrections.

**Still untested:** actual PDF/clipboard export, keyboard-only autocomplete/empty results,
all worksheet criteria branches and context switching, map deep-link reload, full newer-flow
matrix at every device size, and moderated prescribing-staff acceptance. No clinical or
full-accessibility signoff implied. Next UAT must cover these alongside the six legacy tasks.

Harness validation: `node --test scripts/tests/uat-interactions.test.mjs` exercises hidden
nodes, missing class tabs, task failures, iframe errors, cleanup and preference restoration.
Run the page-console command above to regenerate numeric budgets; preserve the functional
findings independently of interaction-cost output.
