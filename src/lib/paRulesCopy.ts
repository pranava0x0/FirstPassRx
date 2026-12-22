/** Fixed wording for the decision-clock and state-law lines (paRules.ts). */

/** State insurance law does not bind self-funded employer plans; the app cannot tell which kind it is. */
export const ERISA_CAVEAT =
  'Applies to state-regulated (fully insured) plans. Self-funded employer plans follow the plan’s own rules under federal law (ERISA).'

/** Shown when no verified rule applies to a commercial plan (the worksheet's earlier wording). */
export const COMMERCIAL_NO_RULE =
  'Commercial deadlines depend on state law and whether the plan is fully insured or self-funded. Check the plan’s PA page; ask for expedited review only when delay risks the patient’s health.'

export const DEEMED_APPROVED_NOTE = 'If the plan misses the deadline, the law treats the exception as granted.'

export const STEP_GROUNDS_HINT = 'Grounds the law lists. Answer the one that applies in the drugs-tried rows below.'

/** A research marker in the grounds list: the statute bans step therapy rather than setting exceptions. */
export const BAN_MARKER = /^not an exception statute\b/i

/** Deadline text that records an absence or an unread figure rather than a clock ("no later than" and "not more than" are clocks). */
export const NO_CLOCK = [/^\s*(?:no|not|none)\b(?!\s+(?:later|more)\b)/i, /\bnot read\b/i, /\bnot applicable\b/i]

/** A deadline shown to a prescriber has to state a length of time. */
export const HAS_DURATION = /\d|\b(?:one|two|three|four|five|six|seven|eight|nine|ten|fifteen|twenty|thirty|forty|sixty|seventy|ninety)\b/i

/** A state's general utilization-review deadline whose text does not name prescription drugs. */
export const GENERAL_CLOCK_NOTE = 'This is the state’s general prior authorization deadline; the statute does not name prescription drugs.'

/** Shown under a state deadline whose verified entry says a missed deadline grants the request. */
export const DEEMED_GRANTED_NOTE = 'If the plan does not answer in that time, the law treats the request as granted.'

/** A rule that reaches only plans issued or renewed from a date: say so beside it. */
export const renewalNote = (isoDate: string) => `Applies to plans issued or renewed on or after ${isoDate}.`

/** appliesTo text naming group plans but not individual ones: the law does not reach exchange plans. */
export const GROUP_ONLY = { group: /\bgroup\b/i, individual: /\bindividual\b/i }
