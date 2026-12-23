# Prescriber test: medication lookup and PA worksheet

A 20-minute moderated session. It needs five people who order or prepare prior authorizations
(prescribers, nurses, medical assistants, pharmacy staff). No patient information: use only the
made-up details below. Acceptance gates come from [README.md](README.md#build-order-and-how-to-judge-it).

## Before the first session

1. Open the live site on the device the person would use (phone or clinic desktop).
2. Re-check each expected answer below against the cited plan list. They were read from the site's
   data on 2026-12-22 and plan lists change.
3. Use a private window for each person, so no remembered plan or draft carries over.

## What to say

"I'm testing the site, not you. Say what you're thinking. I won't help unless you're stuck for
two minutes." Read each task aloud, start a timer, stop it when they state an answer.

## Tasks

| # | Read this aloud | Correct answer | Tests |
|---|---|---|---|
| 1 | "A MassHealth patient needs a rescue inhaler. What do you write?" | Ventolin HFA, dispense as written. The generic albuterol inhaler needs PA. | Known plan and class |
| 2 | "Ohio Medicaid patient. Is Ozempic covered, and what does it need?" | Needs PA. Victoza is the preferred GLP-1. | Known drug, class not named |
| 3 | "Compare that Ozempic answer with another Ohio plan." | Names a second Ohio plan and its own status, without mixing the two. | Plan comparison |
| 4 | "Texas Medicaid patient needs potassium chloride. Is it covered?" | The list does not confirm it. Check with the plan. | Missing entry: "not confirmed" must not read as covered or excluded |
| 5 | "Start the PA request for generic albuterol on MassHealth. The diagnosis is asthma. Now go check the coverage card, come back, and give me the draft." | Diagnosis is still there. The draft says what is missing (the failed or not-tolerated albuterol product). | Unfinished request |

## Record for each task

- Seconds to a stated answer (or "gave up").
- Correct, wrong, or right only after help.
- **Wrong-plan answer:** read another plan's finding as this one. Write down which.
- **False yes:** called an unconfirmed or PA-required drug covered. Write down what they saw.
- First place they tapped or typed.
- Their words when stuck.
- Task 5 only: did the draft keep their answers, and did they think it had been sent?

After the five tasks: "What would you do next in real life?" and "What would stop you using this?"

## Pass, stop, fix

- **Pass:** at least 4 of 5 people find the exact product and the correct next step unaided on
  each task, with no wrong-plan answer and no false yes.
- **Stop and fix before expanding:** any false yes, any wrong-plan answer, or anyone who believes
  a downloaded draft was submitted.

Put results in `docs/research/pa-design/sessions/YYYY-MM-DD.md`, one row per person per task. Use initials
or "P1" to "P5", never names.
