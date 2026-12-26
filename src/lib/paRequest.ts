import type { AltItem, ClassMeta, FormularyRecord, PaItem, PayerMeta } from '../types/formulary'
import { letterLawLines, type PaRules } from './paRules'

/**
 * Prescriber-side prior authorization REQUEST (before any denial), as opposed to
 * appealLetter.ts, which is the patient's appeal after one.
 *
 * Ordered the way a PBM/plan reviewer scores a request: what exactly is being asked for, the
 * diagnosis, the plan's own preferred agents answered one by one, then the clinical rationale.
 * A story-first letter makes the reviewer hunt; missing documentation of tried alternatives and
 * missing diagnosis codes are the commonest reasons a request is pended or denied (see
 * docs/research/pa-drafting/notes and backlog.md, 2026-10-21 PA research).
 *
 * Nothing here is sent anywhere. Worksheet answers stay in this tab's sessionStorage (paDrafts.tsx);
 * only the prescriber's own details persist on the device (prescriber.ts).
 */

/**
 * Whether the preferred agent itself needs plan sign-off (PA, step therapy, an authorization or
 * exception), as opposed to a note about a quantity, age or group limit, or an explicit "no PA".
 * Only then is a PA request offered on the recommendation.
 */
// Drop negated clauses ("no PA under 25", "no PA or step therapy required for the plain tablet")
// so a note that requires sign-off for one group and not another still counts as requiring it.
function affirmativeRestriction(note: string): string {
  return note
    // A parenthetical convention explicitly unconfirmed by the source is not a requirement.
    .replace(/\(\s*(?:(?:PA|prior auth\w*|step therapy|authorization|clinical criteria)\s+per\b[^()]*,\s*not confirmed\b[^()]*|unconfirmed\s+(?:PA|prior auth\w*|step therapy|authorization|clinical criteria)\b[^()]*)\)/gi, ' ')
    // A description of the table's columns does not assert a restriction on this drug.
    .replace(/\b(?:PA|ST|QL)(?:\s*\/\s*(?:PA|ST|QL))*\s+columns?\b/gi, ' ')
    // "Not preferred: PA required" (11 Medicaid picks) states the requirement: "not preferred/on/listed/printed"
    // describes the listing, and a colon ends the negated clause.
    .replace(/\b(no|not(?![\s\u2010\u2011-]+(?:preferred|on|listed|printed)\b)|without)[\s\u2010\u2011-]+[^;:.,()—–]*?(PA|prior auth\w*|step therapy|authorization|clinical criteria)[^;:.,()—–]*/gi, ' ')
}

const UNCONFIRMED = /coverage (?:is )?(?:not confirmed|unconfirmed)|does not confirm coverage/i

// "Not a PDL class" says the preferred list does not rank this class, not that the drug is uncovered. It stays
// an unknown unless the record also says it is covered, exempt from PA or in need of one, and it stays one
// whatever else it says when coverage is in doubt ("coverage for weight loss not confirmed", "(confirm)").
const NOT_PDL_CLASS = /not (?:a |on (?:the )?)PDL class/i
const COVERED_OFF_PDL = /\bcovered on (?:the )?[\w .]{0,60}?formulary\b|^Covered \(|\bdrugs exempt from PA\b|\blisted without restriction\b|\bcommon formulary: (?!carved)/i
const COVERAGE_DOUBTED = /\bcoverage\b[^.;]{0,60}\bnot confirmed\b|\bcannot be confirmed\b|\(confirm\)/i

// The tier field sometimes holds the finding itself ("Not on PDL", "Not printed for the tablet").
// "Not stated ..." is different: the product is listed and only its tier is missing.
const NOT_ON_LIST = /^(?:not (?:on|listed|printed)\b(?!.*\b(?:considered preferred|covered without)\b)|E \(may be excluded)/i

// A restriction (or a tier) that opens by saying the plan's pharmacy list does not carry the pick: an infusion
// or injection billed under the medical benefit, a class carved out to fee-for-service. The record's pick is
// then not a pharmacy-list answer. "Not preferred" is a barrier, not this, and is not matched.
const NOT_CARRIED_NOTE = /^(?!.*\b(?:considered preferred|covered without)\b)(?:not (?:listed|present|found|itemized|carried|billed|recorded|applicable within|on the (?:retail )?(?:pharmacy )?(?:formulary|PDL))\b|billed as a physician-administered|administered as a physician|covered under the medical benefit only|carved out\b|medical benefit\b|common formulary: carved out|not PDL-managed)/i

// Wording that affirmatively requires a review: "PA required", "PA per CC-0019", "requires a formulary
// exception / prior authorization request", "would require PA as non-formulary", "non-formulary exception
// process", "medically necessary only with a documented trial and failure". Looser than nothing, stricter than
// preferredNeedsPa: "Prior authorization ... is typically managed under a separate medical policy, which this
// document does not itself state" names PA without requiring it, and "no PA required" is removed first.
const PA_STATED = new RegExp(
  [
    String.raw`\b(?:PA|prior auth\w*)\s+(?:is\s+|are\s+)?(?:required|needed|per|applies|apply|through)\b`,
    String.raw`\b(?:would\s+)?requires?\s+(?:a\s+|an\s+)?(?:PA\b|prior auth\w*|step therapy|trial of|(?:non-?)?formulary exception)`,
    String.raw`\bstep therapy\s*(?:is\s+)?(?:required|applies|:)`,
    String.raw`\bPA\s*\(`,
    String.raw`\bexception process\b`,
    String.raw`\bmedically necessary only\b`,
    String.raw`\btrial and failure\b`,
  ].join('|'),
  'i',
)
// A document that says the pick is preferred without a PA, or that every covered drug stays available, is a
// coverage statement even when the same note says the product is billed under the medical benefit.
const COVERAGE_STATED = /\bPREFERRED,\s*no PA\b|\bremain available\b/i
const statedText = (record: FormularyRecord): string => [record.tier, record.preferredRestriction].filter(Boolean).join(' || ')
export function statesPaRequired(record: FormularyRecord): boolean {
  if (record.noCoveredAgent) return false
  if (record.preferredPaRequired !== undefined) return record.preferredPaRequired
  return !!record.preferredCriteria?.length || PA_STATED.test(affirmativeRestriction(statedText(record)))
}

/** The record itself says the plan does not cover its pick ("Not covered", Voquezna on Michigan BCBSM). */
export const coverageDenied = (record: FormularyRecord): boolean => !record.noCoveredAgent && /^not covered\b/i.test(record.tier ?? '')

/** The plan document does not list or confirm the pick: the tier or restriction says so. */
export function coverageUnconfirmed(record: FormularyRecord): boolean {
  if (record.noCoveredAgent && record.sourceCompleteness) return true
  const stated = statedText(record)
  if (NOT_PDL_CLASS.test(stated) && (COVERAGE_DOUBTED.test(stated) || !(COVERED_OFF_PDL.test(stated) || statesPaRequired(record)))) return true
  return (
    UNCONFIRMED.test([record.tier, record.preferredRestriction].filter(Boolean).join(' · ')) ||
    NOT_ON_LIST.test(record.tier ?? '') ||
    // A medical-benefit or carved-out note that also states a PA requirement is a PA, not an unknown.
    (!statesPaRequired(record) && !COVERAGE_STATED.test(statedText(record)) && (NOT_CARRIED_NOTE.test(record.tier ?? '') || NOT_CARRIED_NOTE.test(record.preferredRestriction ?? '')))
  )
}

// Narrower than coverageUnconfirmed: an alternative's note saying a drug is carved out, billed medically or missing
// from one list often goes on to say how it is covered, so only a stated doubt about coverage counts.
const ALTERNATIVE_DOUBTED = /\bcover(?:age|ed status)(?:\/PA status)? (?:is )?(?:not confirmed|unconfirmed)\b/i

/** The listed alternative's own note says its coverage is not confirmed. */
export const alternativeUnconfirmed = (note: string | undefined): boolean => UNCONFIRMED.test(note ?? '') || ALTERNATIVE_DOUBTED.test(note ?? '')

export function preferredNeedsPa(record: FormularyRecord): boolean {
  if (record.noCoveredAgent) return false
  if (record.preferredPaRequired !== undefined) return record.preferredPaRequired
  if (record.preferredCriteria?.length) return true
  return noteRequiresReview(record.preferredRestriction ?? '')
}

/** Whether a restriction or listing note asks for plan sign-off, ignoring negated clauses ("no PA"). */
export function noteRequiresReview(note: string): boolean {
  // "Clinical criteria apply" (NC, DC, NY Medicaid) is a plan review of the pick, same as a PA.
  return /\b(PA|prior auth\w*|step therapy|step|authorization|TAR|exception|clinical criteria)\b/i.test(
    affirmativeRestriction(note),
  )
}

// Formulary notes also write step therapy as the bare code "ST"; "no PA/ST" is the opposite.
const stepCoded = (note: string) => /\bST\b/.test(note.replace(/\b(?:no|without)\s+(?:(?:PA|ST|QL)\**(?:\s*(?:\/|,|or|and)\s*)?)+/gi, ' '))

// A note that says outright that this listing needs no PA. What follows it usually describes another
// product or a page ("no PA; the capsule requires PA", "no PA, step or QL printed", "PA criteria p. 152").
// Not when an age follows: "no PA under 21" beside "PA only for members 21 and older" still means PA for adults.
const NO_PA_STATED = /\b(?:no|without)\s+(?:a\s+)?(?:PA|prior[- ]auth\w*)\b(?!\s+(?:under \d|for (?:younger|members under)|printed for younger))|\bPA\s+(?:is\s+)?not\s+required\b(?!\s+(?:age|ages|for|under|if|when|up to|through)\b)/i

// "No PA for members under 18", "no PA unless ..." and "no PA when ..." still ask it of someone.
const NO_PA_FOR_SOME = /(?:\b(?:no|without)\s+(?:a\s+)?(?:PA|prior[- ]auth\w*)(?:\s+(?:required|needed))?|\bPA\s+(?:is\s+)?not\s+required)\s+(?:only\s+)?(?:if|when|unless|until|up to|through|under|over|before|after|at|ages?|for|in\s+(?:members|patients|adults|children))\b/i

/** The note says outright, for everyone, that this listing needs no PA. */
export const statesNoPa = (note: string | undefined): boolean => !!note && NO_PA_STATED.test(note) && !NO_PA_FOR_SOME.test(note)

// The note opens by saying the listing itself is off the formulary ("Tier 3 non-formulary (covered only on open
// designs...)", "Tier 3 / Non-Formulary Drug"). A later mention usually speaks of another row, strength or program
// ("one Xanax XR row is non-formulary", "SeniorCare not covered"), so only the opening counts.
const ALT_NOT_COVERED = /^\s*(?:Tier \d\s*(?:\/\s*|\s+))?non[- ]?formulary\b/i

// Requirements written without the words PA or step: "trial and failure of a preferred TNF blocker",
// "requires a failed trial of one preferred agent", "class criteria apply" (Nebraska), "two-triptan trial requirement",
// "Preferred after trial of or intolerance to Lantus", "after 2 adequate trials of at least two preferred triptans".
const ALT_TRIAL = /\btrial (?:and|or) failure\b|\b(?:failed )?trial\b[^.;]{0,60}\brequired\b|\brequires? (?:a failed trial|documented non-response)\b|\bclass criteria\b(?![^.;]*\bnot\b)|\btrial requirement\b|\bafter\b[^.;]{0,90}\b(?:trials?|treatment failure|intolerance)\b|\bafter (?:the )?failure of\b|\bafter a failed\b|\bcriteria apply\b[^;]{0,120}\btrial of\b|\btrial criteria as\b|\btrial of\b[^.;]{0,40}\bor clinical rationale\b/i

/** Clauses that speak of another product, a page, or a negated list, removed before looking for a requirement. */
function ownRequirementText(note: string): string {
  return note
    .replace(/\bstep-therapy\b/gi, 'step therapy')
    // the drug a step starts with: "(step product for members over 25)", "on the Step Therapy list as an allowed
    // first-step option" ask nothing of this listing
    .replace(/\(step product\b[^)]*\)|\bstep therapy list\b[^;.]*?\ballowed first[- ]step\b[^;.,]*/gi, ' ')
    // "no PA unless previously treated" states a PA for those patients
    .replace(/\bno (?:PA|prior auth\w*) unless (?=previously\b)/gi, 'PA only if ')
    // "no PA when the diagnosis is met, otherwise PA" states a PA for everyone else
    .replace(/,\s*otherwise (PA|prior auth\w*)\b/gi, '; $1 if the criteria are not met')
    .replace(/\bprior-authorization\b/gi, 'prior authorization')
    // "capsules are listed under Requires PA", "brand Silenor is PA". Not "alternative dosage form requires PA":
    // on the lists that print it (Montana, Idaho) the marker sits on the listed suspension, ODT or injection itself.
    .replace(/\b(?:other (?:forms?|strengths)|capsules?|brand \w+|generic [\w ]+?|vial form)\b[^;.()]*?\b(?:requires? (?:[\w/]+ )?PA|(?:is|are) (?:listed under )?(?:Requires )?PA)\b/gi, ' ')
    // "no quantity limit, prior authorization, or step therapy shown", "no tier, PA or ST flag printed"
    .replace(/\bno [\w ]+?(?:, [\w -]+?)*,? (?:or )?(?:prior auth\w*|PA|ST|step therapy)\b[^;.()]*/gi, ' ')
    // a page reference, not a requirement
    .replace(/\bPA criteria (?:on )?p(?:p|age)?\.?\s*\d+/gi, ' ')
    // Georgia's "PA***" footnote is a dose ceiling, printed on one strength's row
    .replace(/\bPA\*+ dose footnote\b/gi, ' ')
    .replace(/\bno class criteria\b|\bexcluded from the trial\b/gi, ' ')
    // "no step printed for these forms", "no step barrier between the two"
    .replace(/\b(?:no|without)\s+(?:step|ST)\b[^;.,()]*/gi, ' ')
    // an exception that changes the copay, not whether the plan pays ("$0 copay only via exception process")
    .replace(/\$0 (?:copay|cost[- ]shar\w+)[^;.()]*\bexception\b[^;.()]*/gi, ' ')
}

// "Clinical PA applies to all drugs in this class", "every GLP-1 agent", "entire therapeutic class", "class-wide".
const CLASS_WIDE = new RegExp(
  [
    String.raw`\bclass[- ]wide\b|\bentire (?:therapeutic )?class\b`,
    // "applies to all drugs in this class", "every GLP-1/dual-agonist agent", "all antipsychotic use". Not
    // "all denosumab products": that is one molecule's products, and the class can list another drug.
    String.raw`\b(?:all|every)\s+(?:[\w/-]+[ -]){0,2}(?:drugs?|agents?|medications?|use|claims|antipsychotics|antidepressants)\b`,
    // "Age limits apply to all products, preferred included"
    String.raw`\bapply to all products, preferred included\b`,
    // "every acute gepant and ditan on this plan needs PA", "all listed gepants need PA", "every ... line carries PA"
    String.raw`\b(?:all|every)\b[^.;:]{0,120}?\b(?:needs?|requires?|carr(?:y|ies))\s+(?:a\s+)?(?:clinical\s+)?(?:PA|prior auth\w*)\b`,
    String.raw`\bPA required (?:on|for) every\b`,
    // "no PA-free option in this class", "no clean-covered option exists in this class", "No agent in this class is PA-free"
    String.raw`\bno (?:PA-free|clean(?:-covered)?) (?:option|pick)\b|\bno (?:agent|drug|product)\b[^.;]{0,40}\bis PA-free\b|\bnone is PA-free\b`,
  ].join('|'),
  'i',
)

/**
 * The pick's restriction when the plan prints it for the whole class ("Duplicate Therapy clinical PA applies to
 * all drugs in the statin class"), so it reaches every listed alternative whatever the alternative's own note says.
 * Undefined when the pick has no barrier or the restriction is the pick's own.
 */
export function classWideRule(record: FormularyRecord): string | undefined {
  const text = record.preferredRestriction
  return text && CLASS_WIDE.test(text) && preferredPaItem(record) ? text : undefined
}

/** The same, for a rule that binds only some patients ("PA for members under 18 (all agents)"). */
export function classWideConditionalRule(record: FormularyRecord): string | undefined {
  const text = record.preferredRestriction
  return text && CLASS_WIDE.test(text) && conditionalPaItem(record) && !preferredPaItem(record) ? text : undefined
}

export interface AlternativeRequest {
  /** 'own': the listing's note states it. 'class': a rule for the whole class. 'some': only some patients. */
  scope: 'own' | 'class' | 'some'
  item: PaItem
}

/**
 * The sign-off a listed alternative needs before the plan pays, from its own note or else from the rule the plan
 * prints for the whole class. Undefined when neither applies. A note that says "no PA" outright is not overridden
 * by a class rule; a rule for some patients still reads "PA for some". Every view that badges an alternative or
 * offers a request on it asks here.
 */
export function alternativeRequest(record: FormularyRecord, alt: AltItem): AlternativeRequest | undefined {
  const barrier = alternativeBarrier(alt.note)
  const classRule = classWideRule(record)
  const request = (scope: AlternativeRequest['scope'], outcome: PaItem['outcome'], reason: string, sourceIds: string[]) =>
    ({ scope, item: { drug: alt.drug, outcome, reason, sourceIds } })
  if (barrier) {
    const some = !classRule && alternativeConditional(alt.note)
    return request(some ? 'some' : 'own', barrier, alt.note!, alt.sourceIds)
  }
  if (classRule && !statesNoPa(alt.note)) {
    const asks = preferredOutcome(record)
    return request('class', asks === 'nonformulary' ? 'pa' : asks, classRule, record.restrictionSourceIds)
  }
  const someRule = classWideConditionalRule(record)
  return someRule ? request('some', 'pa', someRule, record.restrictionSourceIds) : undefined
}

// A requirement tied to an age, a diagnosis or another drug: the clause names PA or step and a condition.
// A quantity alone ("PA above 2 units/day") is a quantity limit, which no view counts as a barrier.
const CONDITIONAL = /\b(?:if|when|unless|under|over|younger|older|ages?|aged|years?|members?|children|adults?|concurrent\w*|used with|taking|for more than (?:one|two|three))\b/i
// In a note that says this listing needs no PA, a PA whose subject is another form or the brand/generic twin
// ("naproxen suspension carries a PA", "the brand needs PA when the generic exists", "generic ..., which is
// Non-Preferred PA") belongs to that other listing.
const OTHER_LISTING = /\b(?:suspension|solution|capsules?|brand|generic)\b[^;]*?\b(?:carries (?:a )?PA|needs? PA|requires? PA|(?:is|are) (?:non-preferred )?PA)\b/i

/** The clauses of a "no PA" note that still state a PA or step requirement under a condition. */
function conditionalClauses(note: string): string {
  return ownRequirementText(note)
    .split(/[;.](?:\s|$)|\s[—–-]{1,2}\s|\((?=(?:PA|prior auth\w*)\b)/)
    .filter((clause) => !NO_PA_STATED.test(clause) && !OTHER_LISTING.test(clause) && CONDITIONAL.test(clause) && noteRequiresReview(clause))
    .join('; ')
}

/**
 * What a listed alternative's own note asks for before the plan pays: 'nonformulary' when the note says the
 * plan does not cover it, 'step' or 'pa' when it asks for a trial, PA or clinical criteria ("Tier 2, PA required,
 * QL", "Preferred; clinical criteria apply", "ST", "trial and failure of a preferred agent"), undefined when it
 * is listed with no barrier. Every view that counts or offers barrier-free alternatives must ask here
 * (2026-12-22: about 1,100 of 31,519 alternatives were being counted as "covered, no PA").
 */
export function alternativeBarrier(note: string | undefined): PaItem['outcome'] | undefined {
  if (!note) return undefined
  // Coverage that stops at an age needs sign-off past it, though no PA word is printed.
  return statedBarrier(note) ?? (statesAgeCeiling(note) ? 'pa' : undefined)
}

// An upper age bound leaves adults (or older children) uncovered. A labeled minimum ("age 18+") does not count.
const AGE_CEILING = new RegExp(
  [
    String.raw`\b(?:covered|approved|coverage)\b.{0,30}?\bonly\b.{0,30}?\b(?:ages?|aged|years?|members? \d|adults|children)\b`,
    String.raw`\b(?:covered|approved|coverage)\b.{0,20}?\b(?:for|to) (?:members |patients )?(?:younger than|under|up to)\s+(?:age\s+)?\d+`,
    String.raw`\brestricted to (?:members|patients|ages?)\b.{0,20}?\d`,
    String.raw`\b\d+\s*(?:years?)?(?: of age| old)?\s*(?:and|or) (?:younger|under)\b`,
    String.raw`\bmax(?:imum)?\.?\s*(?:age\s*)?(?:limit\s*)?(?:of\s*)?\d+\s*(?:years?|yrs?)\b|\b(?:maximum age(?: limit)?|max age)\s*\d+`,
    String.raw`\b(?:ages?|AL|AR)\b.{0,15}?\b\d+\s*(?:-|–|to|through)\s*\d+\b`,
    String.raw`\bup to age \d+|\bage\s*<=?\s*\d+`,
    // CountyCare writes the ceiling as "AGE (Max 20)".
    String.raw`\b(?:AGE|AL)\b\s*\(\s*max(?:imum)?\.?\s*\d+\s*\)`,
  ].join('|'),
  'i',
)
// An age band that sets a copay or a quantity, or speaks of another listing or form, limits no one's coverage here.
const NOT_A_COVERAGE_AGE = /\$0|\bcopay\b|\bcovered in full\b|\bcanisters?\b|\bquantity limit:? \d|\bnot used here\b|\bnot a\b.{0,30}?\bcovered benefit\b|\bapplies to the (?:oral )?(?:suspension|solution|liquid|chewable)\b/i

/** Whether a note caps the age the plan covers the listing at. */
export function statesAgeCeiling(note: string): boolean {
  // "PV2; QL; age 40-75 only" is the age band of a preventive $0 tier.
  if (/\bPV\d\b/.test(note)) return false
  return note
    .replace(/\(?(?:PDF |PDL )?(?:pp?\.|pages?)\s*\d+(?:\s*[-–,]\s*\d+)*\)?/gi, ' ')
    .split(/[;.](?:\s|$)|\s\|\s/)
    .some((clause) => !NOT_A_COVERAGE_AGE.test(clause) && AGE_CEILING.test(clause))
}

/**
 * Whether the only condition a note states is its own listing's age limit. A PA or step condition is often a rule
 * for the whole class, which the other listings' notes need not repeat.
 */
export const onlyAgeLimited = (note: string | undefined): boolean => !!note && statedBarrier(note) === undefined && statesAgeCeiling(note)

/** What the note asks for in PA, step or criteria words. */
function statedBarrier(note: string): PaItem['outcome'] | undefined {
  if (ALT_NOT_COVERED.test(note)) return 'nonformulary'
  // "Preferred, no PA" settles it unless the note goes on to state a requirement of its own for some patients
  // ("PA required when used with clopidogrel", "PA for members 12 and younger").
  const text = ownRequirementText(NO_PA_STATED.test(note) ? conditionalClauses(note) : note)
  const pa = noteRequiresReview(text)
  const step = stepCoded(text) || ALT_TRIAL.test(text)
  // A PA that starts above a dose or quantity is a quantity limit, which no view counts as a barrier.
  if (pa && !step && QUANTITY_PA.test(text) && !SOME_PATIENTS.test(text) && !noteRequiresReview(text.replace(QUANTITY_PA, ' ')))
    return undefined
  if (!pa && !step) return undefined
  return step || /\bstep\b/i.test(affirmativeRestriction(text)) ? (/\b(?:PA|prior auth\w*)\b/.test(affirmativeRestriction(text)) ? 'pa' : 'step') : 'pa'
}

export const alternativeNeedsReview = (note: string | undefined): boolean => alternativeBarrier(note) !== undefined

const QUANTITY_PA = /\bPA only above\b[^;]*?(?:\/day|per day|\/\s*\d+ days)/i

// Who needs the PA, as opposed to a dose or quantity ceiling: an age, a heavy user, a second drug of the kind,
// a prior course.
const SOME_PATIENTS = new RegExp(
  [
    String.raw`\b(?:under|younger than|older than|over)\s+(?:age\s+)?\d+\b(?!\s*(?:units?|tablets?|capsules?|mg|mL|days?|fills?|doses?|[/.]))`,
    String.raw`\b(?:ages?|aged)\s+\d+|\bage edit\b.{0,40}\bonly\b`,
    String.raw`\b\d+\s*(?:years?(?: of age| old)?\s*)?(?:and|or) (?:older|younger|over|under)\b|\b(?:age\s*)?\d+\s*\+`,
    String.raw`\bPA for specified ages\b|\bhigh-(?:use|utilization) members\b`,
    String.raw`\b(?:younger|older) (?:patients|members)\b|\b(?:adults|children)\b.{0,30}\b(?:under|over|\d+)\b`,
    String.raw`\bage\s*[<>]=?\s*\d|\bless than\s+\d+\s+years\b|\bage-(?:related|based) PA\b|\bPA only for\b[^;.]*\bduplicat`,
    String.raw`\bfor more than (?:one|two|three)\b|\bunless\b|\b(?:if|when) (?:used|taken|combined) with\b|\bif age exceeds\b`,
  ].join('|'),
  'i',
)

/** Every requirement the note states is tied to who is asking, and none is a trial or a criteria set. */
function onlySomePatients(note: string): boolean {
  // "RA notes 1, 2, 7" (Maine) points at the clinical PA printed for that indication, which binds more patients.
  if (stepCoded(note) || ALT_TRIAL.test(note) || /\bstep therapy\b|\bcriteria apply\b|\bdiagnos|\bindication\b|\b(?:RA|psoriasis) notes\b/i.test(affirmativeRestriction(note))) return false
  const asks = ownRequirementText(note)
    .split(/[;.](?:\s|$)|\s[—–-]{1,2}\s|\((?=(?:PA|prior auth\w*)\b)/)
    .filter((clause) => noteRequiresReview(clause))
  return asks.length > 0 && asks.every((clause) => SOME_PATIENTS.test(clause))
}

/**
 * The listing needs PA for some patients only, however the note words it ("no PA at 18 and older (PA under 18)",
 * "PA only for ages under 6", "PA for more than two", "PA unless previously treated").
 */
export const alternativeConditional = (note: string | undefined): boolean =>
  !!note && alternativeBarrier(note) === 'pa' && (statedBarrier(note) === undefined || NO_PA_STATED.test(note) || onlySomePatients(note))

/** The kind of sign-off the preferred agent's restriction asks for. */
export function preferredOutcome(record: FormularyRecord): PaItem['outcome'] {
  // A source title describes the policy, not the named drug's formulary status.
  // Keep the original reason in the worksheet; remove only this title from detection.
  const note = affirmativeRestriction(record.preferredRestriction ?? '')
    .replace(/\bNon[- ]Formulary Medications(?:\s+PA)?\s+(?:Guideline|Policy)\b/gi, ' ')
  if (/\b(exception|non-?formulary|TAR)\b/i.test(note)) return 'nonformulary'
  if (/\bstep\b/i.test(note) && !/\b(PA|prior auth\w*|authorization)\b/i.test(note)) return 'step'
  return 'pa'
}

/** Both lookup paths must open the same worksheet for the same preferred listing. */
export function preferredPaItem(record: FormularyRecord): PaItem | undefined {
  return preferredNeedsPa(record) ? pickRequest(record) : undefined
}

/** The request for a pick that needs sign-off for some patients only (see preferredPaConditional). */
export function conditionalPaItem(record: FormularyRecord): PaItem | undefined {
  if (!record.preferredPaConditional || preferredNeedsPa(record)) return undefined
  if (record.noCoveredAgent || coverageDenied(record) || coverageUnconfirmed(record)) return undefined
  const item = pickRequest(record)
  // "Older patients need a formulary exception" is still a sign-off for a listed drug, not an excluded product.
  return item.outcome === 'nonformulary' ? { ...item, outcome: 'pa' } : item
}

function pickRequest(record: FormularyRecord): PaItem {
  const outcome = preferredOutcome(record)
  return {
    drug: record.preferredAgent.brand ?? record.preferredAgent.inn,
    outcome,
    reason: record.preferredRestriction ?? (outcome === 'step' ? 'Step therapy required' : 'PA required'),
    sourceIds: record.restrictionSourceIds, criteria: record.preferredCriteria,
    criteriaMode: record.preferredCriteriaMode, criteriaSourceIds: record.preferredCriteriaSourceIds,
  }
}


export type StepOutcome =
  | ''
  | 'inadequate'
  | 'adverse'
  | 'contraindicated'
  | 'not-appropriate'
  | 'not-tried'

export const STEP_OUTCOME_LABEL: Record<Exclude<StepOutcome, ''>, string> = {
  inadequate: 'tried, inadequate response',
  adverse: 'tried, stopped for adverse effects',
  contraindicated: 'contraindicated',
  'not-appropriate': 'not clinically appropriate',
  'not-tried': 'not tried',
}

/** A trial needs when it happened; a contraindication needs the reason. */
export function isTrial(outcome: StepOutcome): boolean {
  return outcome === 'inadequate' || outcome === 'adverse'
}

/** A named drug the patient has taken: what a "do not repeat a step" law needs. */
export function hasPriorTrial(steps: StepEntry[]): boolean {
  return steps.some((s) => isTrial(s.outcome) && s.drug.trim() !== '')
}

export interface StepEntry {
  drug: string
  outcome: StepOutcome
  /** When it was taken, typed loosely: "Mar–Jun 2026", "2024, 4 months". Trials only. */
  dates: string
  /** Dose and what happened (trial), or why it can't be used (contraindicated / not appropriate). */
  detail: string
  /** Added by the prescriber (e.g. metformin before a GLP-1), not one of the plan's preferred drugs. */
  custom?: boolean
}

export type CriterionStatus = '' | 'met' | 'not-met'

export interface CriterionEntry {
  /** The plan's criterion, verbatim from the data. */
  text: string
  status: CriterionStatus
  /** Where the chart shows it: dates, values, note references. */
  evidence: string
}

/**
 * The situation the letter argues from. Reviewers score a new start on prior trials, a patient
 * already on the drug on stability and switch risk, and a renewal on measured response.
 */
export type RequestKind = 'initial' | 'continuation' | 'renewal'

export const REQUEST_KIND_LABEL: Record<RequestKind, string> = {
  initial: 'Starting this drug',
  continuation: 'Already taking it',
  renewal: 'Renewal',
}

export const REQUEST_KIND_HINT: Record<RequestKind, string> = {
  initial: 'New start. The letter leans on the plan’s preferred drugs: what was tried, or why they can’t be used.',
  continuation: 'Stable on this drug (new plan, formulary change, samples). The letter leans on response and the risk of switching.',
  renewal: 'The approval is expiring. The letter leans on measured response since the start date.',
}

/** What the plan said when it denied the request. Prescriber appeal only. */
export interface DenialInfo {
  date: string
  reference: string
  /** The denial reason exactly as the notice words it. */
  reason: string
  /** Anything added since the first request: new labs, fill history, a new adverse event. */
  newInfo: string
}

export interface PaRequestInput {
  kind: RequestKind
  /** The plan's own approval criteria for this drug, when the policy has been read. */
  criteria: CriterionEntry[]
  diagnosis: string
  /** Strength, form, directions. */
  regimen: string
  quantity: string
  daysSupply: string
  /** Approval length asked for, e.g. "12 months". */
  duration: string
  /** Objective values with dates: A1c, BMI, FEV1, scores, imaging. */
  findings: string
  steps: StepEntry[]
  /** Continuation / renewal: start date, baseline vs current values, adherence. */
  response: string
  rationale: string
  expedited: boolean
  /** Why waiting the standard timeframe would put the patient at risk. */
  expeditedReason: string
  denial: DenialInfo
  /** Answers to the other kind's criteria, kept so switching kind and back loses nothing. */
  stash?: CriterionEntry[]
  /**
   * Letters edited by hand, per output. Kept with the worksheet so hiding the panel or switching
   * between request and appeal keeps them, and clearing the worksheet or changing plan drops them.
   */
  edits?: Partial<Record<LetterId, LetterEdit>>
}

export type LetterId = 'request' | 'appeal-prescriber' | 'appeal-patient'

/** A hand-edited letter and the generated text it started from (to tell when the form moved on). */
export interface LetterEdit {
  text: string
  base: string
}

/** The prescriber's own details, kept on this device only. Never patient data. */
export interface Prescriber {
  name: string
  credentials: string
  npi: string
  practice: string
  phone: string
  fax: string
  /** When the prescriber can take a peer-to-peer call, e.g. "weekdays 12–1 pm". */
  p2p: string
}

export const EMPTY_PRESCRIBER: Prescriber = { name: '', credentials: '', npi: '', practice: '', phone: '', fax: '', p2p: '' }

const SAYS_PREFERRED = /\bpreferred\b/i
const SAYS_NOT_PREFERRED = /\bnon-?\s?preferred\b|\bnot preferred\b/i
// "preferred" that says the opposite ("no preferred status printed", "does not rank it preferred") or is about
// another listing ("higher tier than the preferred generic", "the equivalent generic is preferred").
const PREFERENCE_ELSEWHERE = /\bno (?:PA or )?preferred(?: or PA)? (?:status|designation)\b|\bnot (?:rank it |chosen as |a |the |guideline-)preferred\b|\bthan the preferred\b|\b(?:equivalent generic|line above) is preferred\b/i
// A listing the plan is not confirmed to cover, or says it does not, is no step to name whatever else its note says.
const listedPreferred = (note = ''): boolean =>
  SAYS_PREFERRED.test(note) && !SAYS_NOT_PREFERRED.test(note) && !PREFERENCE_ELSEWHERE.test(note)
// A paRequired reason often names the preferred drugs to try first, so only its opening counts;
// a drug whose preferred status is stated elsewhere carries planPreferred instead.
const OPENS_PREFERRED = /^(?:(?:co-|second-line |pdl |pharmacy )?preferred)\b/i

/**
 * The plan's own preferred agents for this cell, in the order the reviewer will check them:
 * the first-pass pick, then only those alternatives whose coverage note itself says
 * "preferred" or whose `trialDrug` the request's own criteria name, and the drugs behind PA marked planPreferred or whose reason opens by saying so. `alternatives` also
 * holds higher-tier and non-preferred covered drugs, and presenting those as plan-preferred
 * steps would misstate the plan.
 */
export function preferredAlternatives(record: FormularyRecord, item: PaItem): string[] {
  const names = [
    // A noCoveredAgent record's preferredAgent is only a class reference, not plan-preferred.
    ...(record.noCoveredAgent ? [] : [record.preferredAgent.brand ?? record.preferredAgent.inn]),
    ...(record.alternatives ?? [])
      .filter(
        (a) =>
          !alternativeUnconfirmed(a.note) && alternativeBarrier(a.note) !== 'nonformulary' &&
          (listedPreferred(a.note) ||
            (!!a.trialDrug && !!item.criteria?.some((c) => c.toLowerCase().includes(a.trialDrug!.toLowerCase())))),
      )
      .map((a) => a.drug),
    ...record.paRequired.filter((p) => p.planPreferred || OPENS_PREFERRED.test(p.reason)).map((p) => p.drug),
  ]
  const blocked = item.drug.toLowerCase()
  return names.filter(
    (name, i) =>
      name.toLowerCase() !== blocked &&
      names.findIndex((n) => n.toLowerCase() === name.toLowerCase()) === i,
  )
}

/** Keep explicitly labeled renewal clauses verbatim, outside this initial-request checklist. */
export function partitionPaCriteria(criteria: readonly string[] = []): { initial: string[]; renewal: string[] } {
  const initial: string[] = []
  const renewal: string[] = []
  for (const text of criteria) {
    const target = /^(?:renewal(?:\s+only)?\s*:|reauthorization\s+requires\b)/i.test(text.trim()) ? renewal : initial
    target.push(text)
  }
  return { initial, renewal }
}

/** The criteria a request of this kind answers: the plan's renewal clauses for a renewal, when it prints any. */
export function criteriaFor(item: PaItem, kind: RequestKind): string[] {
  const { initial, renewal } = partitionPaCriteria(item.criteria)
  return kind === 'renewal' && renewal.length ? renewal : initial
}

/** Switch request kind, keeping answers to any criterion that stays on the list. */
export function withKind(input: PaRequestInput, item: PaItem, kind: RequestKind): PaRequestInput {
  const prior = new Map([...(input.stash ?? []), ...input.criteria].map((c) => [c.text, c]))
  return {
    ...input,
    kind,
    // Every answer given under any kind, so renewal → initial → continuation → renewal keeps all of them.
    stash: [...prior.values()],
    criteria: criteriaFor(item, kind).map((text) => prior.get(text) ?? { text, status: '', evidence: '' }),
  }
}

export function emptyPaRequest(record: FormularyRecord, item: PaItem): PaRequestInput {
  return {
    kind: 'initial',
    criteria: criteriaFor(item, 'initial').map((text) => ({ text, status: '' as CriterionStatus, evidence: '' })),
    diagnosis: '',
    regimen: '',
    quantity: '',
    daysSupply: '',
    duration: '12 months',
    findings: '',
    // The reviewer checks the first few preferred agents; more rows than that is noise.
    steps: preferredAlternatives(record, item)
      .slice(0, 4)
      .map((drug) => ({ drug, outcome: '' as StepOutcome, dates: '', detail: '' })),
    response: '',
    rationale: '',
    expedited: false,
    expeditedReason: '',
    denial: { date: '', reference: '', reason: '', newInfo: '' },
  }
}

export interface ChecklistItem {
  id: string
  label: string
  done: boolean
}

const ICD10 = /\b[A-TV-Z]\d{2}(?:\.[0-9A-Z]{1,4})?\b/i
const ICD10_LEAD = /^\s*([A-TV-Z]\d{2}(?:\.[0-9A-Z]{1,4})?)\s*[-—–:,]?\s*(.*)$/i

/** A row is complete when a trial has its dates and outcome, or a contraindication its reason. */
export function stepComplete(s: StepEntry): boolean {
  if (s.outcome === '' ) return false
  if (s.outcome === 'not-tried') return true
  if (isTrial(s.outcome)) return s.dates.trim() !== '' && s.detail.trim() !== ''
  return s.detail.trim() !== ''
}

/** Rows the letter argues from: answered, and not "not tried". */
function argued(steps: StepEntry[]): StepEntry[] {
  return steps.filter((s) => s.outcome !== '' && s.outcome !== 'not-tried' && s.drug.trim() !== '')
}

/** A row the letter can print: complete, and a drug the prescriber added has a name. */
function rowReady(s: StepEntry): boolean {
  return stepComplete(s) && s.drug.trim() !== ''
}

/** The plan's own preferred drugs (not rows the prescriber added) the letter argues from, complete. */
function planRowsArgued(steps: StepEntry[]): StepEntry[] {
  return argued(steps).filter((s) => !s.custom && stepComplete(s))
}

/** Met-with-evidence count needed: one criterion for "any", every one for "all". */
function criteriaDone(input: PaRequestInput, mode: 'any' | 'all'): boolean {
  const met = input.criteria.filter((c) => c.status === 'met' && c.evidence.trim() !== '')
  return mode === 'all' ? met.length === input.criteria.length : met.length >= 1
}

/** What a reviewer needs on first pass; each item is something we can see in the input. */
export function paChecklist(input: PaRequestInput, criteriaMode: 'any' | 'all' = 'any'): ChecklistItem[] {
  const planCriteria: ChecklistItem[] =
    input.criteria.length > 0
      ? [
          {
            id: 'criteria',
            label:
              criteriaMode === 'all'
                ? "Every one of this plan's criteria shown as met, with chart evidence"
                : "At least one of this plan's approval paths shown as met, with chart evidence",
            done: criteriaDone(input, criteriaMode),
          },
        ]
      : [{ id: 'criteria', label: "Confirm this plan's approval criteria for the request", done: false }]
  const answered = argued(input.steps)
  const history: ChecklistItem =
    input.kind !== 'initial'
      ? {
          id: 'steps',
          label: 'Response on this drug: start date and before/after values',
          done: input.response.trim().length >= 20 && /\d/.test(input.response),
        }
      : input.steps.some((s) => !s.custom)
        ? {
            id: 'steps',
            label: "The plan's preferred drugs: when each was tried and what happened, or why it can't be used",
            // One complete answer about a plan drug suffices; rows left blank are left out of the
            // letter rather than pressing the prescriber to claim trials that never happened.
            // Matches the letter: with no plan drug argued, its history section is a [bracket].
            done:
              planRowsArgued(input.steps).length > 0 &&
              input.steps.every((s) => s.outcome === '' || rowReady(s)),
          }
        : {
            id: 'steps',
            label: 'Prior treatments listed with dates and outcome',
            // Every started row must be printable (a named drug included), or the letter would drop
            // it while the checklist called history done. With no rows, the rationale carries it.
            done:
              input.steps.every((s) => s.outcome === '' || rowReady(s)) &&
              (answered.length > 0 || input.rationale.trim() !== ''),
          }
  const items: ChecklistItem[] = [
    ...planCriteria,
    {
      id: 'diagnosis',
      label: 'Diagnosis with an ICD-10 code',
      done: ICD10.test(input.diagnosis),
    },
    {
      id: 'request',
      label: 'Exact request: strength, directions, quantity, days supply',
      done:
        input.regimen.trim() !== '' && input.quantity.trim() !== '' && input.daysSupply.trim() !== '',
    },
    history,
    {
      id: 'rationale',
      label: 'Why this drug for this patient (severity, history, guideline)',
      done: input.rationale.trim().length >= 40,
    },
  ]
  if (input.expedited) {
    items.push({
      id: 'expedited',
      label: 'Why the standard timeframe would put the patient at risk',
      done: input.expeditedReason.trim().length >= 15,
    })
  }
  return items
}

const VAGUE = /\b(needs?|requires?) (this|the) (drug|medication|medicine)\b|\bper patient request\b|\bpatient (prefers|wants)\b/i

/**
 * Soft warnings: things that do not block a draft but that a reviewer will hold against it.
 * Each one names what to add, in the clinician's terms.
 */
export function paWarnings(input: PaRequestInput): string[] {
  const out: string[] = []
  const rationale = input.rationale.trim()
  if (rationale && !/\d/.test(rationale + input.findings)) {
    out.push('No numbers yet. Add a lab value, score or visit date the reviewer can check against the chart.')
  }
  if (VAGUE.test(rationale)) {
    out.push('Say why, not that: "needs this drug" or "patient prefers" gives the reviewer nothing to approve on.')
  }
  for (const s of argued(input.steps)) {
    if (isTrial(s.outcome) && s.dates.trim() && !/\d/.test(s.dates)) {
      out.push(`Add a month or year to when ${s.drug} was tried.`)
    }
  }
  if (input.kind === 'renewal' && /\bstable\b/i.test(input.response) && !/\d/.test(input.response)) {
    out.push('“Stable” alone is a common renewal denial. Give the baseline and current values with dates.')
  }
  if (input.criteria.some((c) => c.status === 'not-met')) {
    out.push('A plan criterion is marked not met. Unless another path is met, expect a denial: say why the criterion should not apply in the rationale.')
  }
  return out
}

/** One line naming every intake channel the plan publishes, e.g. "fax 877-208-7428 · phone …". */
export function submissionLine(payer: PayerMeta): string {
  const sub = payer.paSubmission
  if (!sub) return ''
  return [
    sub.fax ? `fax ${sub.fax}` : '',
    sub.portal ? `portal ${sub.portal}` : '',
    sub.epa ? `ePA ${sub.epa}` : '',
    sub.phone ? `phone ${sub.phone}` : '',
  ]
    .filter(Boolean)
    .join(' · ')
}

export const fill = (value: string, placeholder: string) => (value.trim() !== '' ? value.trim() : placeholder)

/** What the letter asks for, in the plan's own vocabulary. Part D calls every request a coverage determination. */
export function requestTitle(item: PaItem, payer: PayerMeta, kind: RequestKind): string {
  const partD = payer.marketSegment === 'medicare-part-d'
  const base =
    item.outcome === 'nonformulary'
      ? 'Formulary exception request'
      : item.outcome === 'step'
        ? 'Step-therapy exception request'
        : kind === 'renewal'
          ? 'Prior authorization renewal'
          : 'Prior authorization request'
  const suffix = kind === 'continuation' ? ' — continuation of current therapy' : kind === 'renewal' && item.outcome !== 'pa' ? ' — renewal' : ''
  return `${partD ? 'Coverage determination: ' : ''}${base}${suffix}`
}

const ASK: Record<PaItem['outcome'], string> = {
  pa: 'prior authorization',
  step: 'a step-therapy exception',
  nonformulary: 'a formulary exception',
}

/** "E11.65 Type 2 diabetes ..." reads as "type 2 diabetes ... (E11.65)" inside a sentence. */
export function diagnosisPhrase(diagnosis: string): string {
  const text = diagnosis.trim()
  if (!text) return ''
  const m = ICD10_LEAD.exec(text)
  if (!m) return text
  const desc = m[2]!.trim()
  if (!desc) return m[1]!.toUpperCase()
  // Lowercase a leading capital ("Type 2 diabetes" → "type 2 diabetes"), but keep eponyms.
  const lower = /^[A-Z][a-z]/.test(desc) && !EPONYM.test(desc) ? desc[0]!.toLowerCase() + desc.slice(1) : desc
  return `${lower} (${m[1]!.toUpperCase()})`
}

const list = (names: string[]) =>
  names.length <= 1 ? (names[0] ?? '') : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`
const verb = (names: string[], one: string, many: string) => (names.length === 1 ? one : many)

const EPONYM =
  /^(?:[A-Z][a-z]+['’]s?\b|(?:Addison|Alzheimer|Behcet|Behçet|Crohn|Cushing|Graves|Hashimoto|Hodgkin|Huntington|Meniere|Paget|Parkinson|Raynaud|Sjogren|Sjögren|Still|Tourette|Wilson)\b)/

/** One sentence that states the grounds the rows establish, in the exception standard's own terms. */
export function groundsSentence(item: PaItem, payer: PayerMeta, input: PaRequestInput): string {
  const rows = argued(input.steps).filter(stepComplete)
  const by = (o: StepOutcome) => rows.filter((s) => s.outcome === o).map((s) => s.drug)
  // A legal standard is claimed only when every one of the plan's own drugs is answered with a
  // reason it can't be used; drugs the prescriber added don't count toward the plan's list.
  const plan = input.steps.filter((s) => !s.custom)
  const planCleared = plan.length > 0 && plan.every((s) => s.outcome !== '' && s.outcome !== 'not-tried' && stepComplete(s))
  const partDMet = planCleared && plan.every((s) => s.outcome !== 'not-appropriate')
  const parts = [
    by('inadequate').length ? `${list(by('inadequate'))} ${verb(by('inadequate'), 'was', 'were')} tried without adequate response` : '',
    by('adverse').length ? `${list(by('adverse'))} ${verb(by('adverse'), 'was', 'were')} stopped for adverse effects` : '',
    by('contraindicated').length ? `${list(by('contraindicated'))} ${verb(by('contraindicated'), 'is', 'are')} contraindicated` : '',
    by('not-appropriate').length ? `${list(by('not-appropriate'))} ${verb(by('not-appropriate'), 'is', 'are')} not clinically appropriate for this patient` : '',
  ].filter(Boolean)
  if (!parts.length) return ''
  let sentence = `In short: ${parts.join('; ')}.`
  if (partDMet && payer.marketSegment === 'medicare-part-d' && item.outcome !== 'pa') {
    sentence +=
      item.outcome === 'nonformulary'
        ? ' The covered formulary alternatives would not be as effective for this patient or would have adverse effects, which is the Part D exception standard (42 CFR 423.578(b)).'
        : ' The required step drugs have been ineffective or would have adverse effects for this patient, which is the Part D exception standard (42 CFR 423.578(b)).'
  }
  return sentence
}

function prescriberLine(p: Prescriber): string {
  const who = [p.name.trim(), p.credentials.trim()].filter(Boolean).join(', ')
  return [
    who || '[Prescriber name, credentials]',
    `NPI ${fill(p.npi, '[NPI]')}`,
    ...(p.practice.trim() ? [p.practice.trim()] : []),
    `Phone ${fill(p.phone, '[Phone]')}`,
    `Fax ${fill(p.fax, '[Fax]')}`,
  ].join(' · ')
}

/** "Mounjaro 5 mg SC weekly · quantity 4 pens per 28 days · approval for 12 months". */
function requestedLine(input: PaRequestInput): string {
  return `Requested: ${fill(input.regimen, '[strength, form, directions]')} · Quantity ${fill(input.quantity, '[quantity]')} per ${fill(input.daysSupply.replace(/\s*days?\s*$/i, ''), '[days]')} days · Approval for ${fill(input.duration, '[duration]')}`
}

function criteriaLines(item: PaItem, input: PaRequestInput): string[] {
  if (input.criteria.length === 0) {
    return ["Plan criteria: [Confirm this plan's approval criteria for this drug and request type]"]
  }
  const clean = (t: string) => t.trim().replace(/[.;:]+$/, '')
  if (item.criteriaMode === 'all') {
    return [
      'Plan criteria (all required):',
      ...input.criteria.map((c, i) =>
        c.status === 'met'
          ? `${i + 1}. ${clean(c.text)}: met. ${fill(c.evidence, '[chart evidence: dates, values]')}`
          : `${i + 1}. ${clean(c.text)}: [not yet documented]`,
      ),
    ]
  }
  const met = input.criteria.filter((c) => c.status === 'met')
  if (!met.length) return ["Plan criteria: [Document at least one of the plan's approval paths, with chart evidence]"]
  return [
    `Plan criteria met (the plan requires one):`,
    ...met.map((c, i) => `${i + 1}. ${clean(c.text)}: met. ${fill(c.evidence, '[chart evidence: dates, values]')}`),
  ]
}

function historyLines(input: PaRequestInput): string[] {
  const rows = argued(input.steps)
  if (rows.length === 0) {
    return input.kind === 'initial' && input.steps.length
      ? ["Treatment history: [For each of the plan's preferred drugs, when it was tried and what happened, or why it can't be used]"]
      : []
  }
  return [
    'Treatment history:',
    ...rows.map((s) =>
      isTrial(s.outcome)
        ? `- ${s.drug} (${fill(s.dates, '[dates]')}): ${STEP_OUTCOME_LABEL[s.outcome as Exclude<StepOutcome, ''>]}. ${fill(s.detail, '[dose and what happened]')}`
        : `- ${s.drug}: ${STEP_OUTCOME_LABEL[s.outcome as Exclude<StepOutcome, ''>]}. ${fill(s.detail, '[reason]')}`,
    ),
  ]
}

function enclosures(input: PaRequestInput, extra: string[] = []): string {
  const tried = argued(input.steps).some((s) => isTrial(s.outcome))
  const numbers = /\d/.test(input.findings) || input.criteria.some((c) => c.status === 'met' && /\d/.test(c.evidence))
  const items = [
    ...extra,
    ...(tried ? ['chart notes documenting the treatments above', 'pharmacy fill history for those drugs'] : []),
    ...(numbers ? ['lab and test results cited'] : []),
    ...(input.kind !== 'initial' ? ['notes showing response to this drug'] : []),
  ]
  return `Enclosures: ${items.length ? items.join('; ') : 'relevant chart notes'}`
}

/**
 * The clinical body shared by the request and the prescriber appeal: findings, criteria,
 * history, response, rationale, grounds, urgency. Blank optional sections are left out.
 */
export function clinicalBody(item: PaItem, payer: PayerMeta, input: PaRequestInput): string[] {
  const lines: string[] = []
  if (input.findings.trim()) lines.push(`Clinical findings: ${input.findings.trim()}`, '')
  lines.push(...criteriaLines(item, input), '')
  if (input.kind !== 'initial') {
    lines.push(
      `${input.kind === 'renewal' ? 'Response since starting' : 'Current therapy and response'}: ${fill(input.response, `[start date of ${item.drug}; baseline and current values with dates; adherence]`)}`,
    )
    if (input.kind === 'continuation' && input.response.trim()) {
      lines.push(`The patient is stable on ${item.drug}. Switching a drug that is working risks losing that control, so I am asking the plan to continue it.`)
    }
    lines.push('')
  }
  const history = historyLines(input)
  if (history.length) lines.push(...history, '')
  lines.push(
    `Why ${item.drug}: ${fill(input.rationale, '[Why this drug for this patient: severity, relevant history, guideline or label support.]')}`,
  )
  const grounds = groundsSentence(item, payer, input)
  if (grounds) lines.push(grounds)
  lines.push('')
  if (input.expedited) {
    lines.push(
      `Expedited review: I certify that applying the standard timeframe could seriously jeopardize my patient’s life, health, or ability to regain maximum function. ${fill(input.expeditedReason, '[Specific reason: e.g. out of medication on (date), recent ED visit]')}`,
      '',
    )
  }
  return lines
}

function signature(p: Prescriber, date: string): string[] {
  const who = [p.name.trim(), p.credentials.trim()].filter(Boolean).join(', ')
  return [
    'I attest that the information above is accurate and supported by the medical record.',
    '',
    'Signature: ______________________________',
    `${who || '[Prescriber name, credentials]'} · NPI ${fill(p.npi, '[NPI]')} · ${date}`,
  ]
}

export function contactLine(p: Prescriber): string {
  return `For questions or a peer-to-peer review, call me at ${fill(p.phone, '[Phone]')}${p.p2p.trim() ? ` (${p.p2p.trim()})` : ''}.`
}

export function letterHeader(payer: PayerMeta, prescriber: Prescriber, date: string, sendTo: string, unit = 'pharmacy prior authorization'): string[] {
  const plan = payer.productName.includes(payer.formularyId) || payer.formularyId === payer.productName
    ? payer.productName
    : `${payer.productName} · ${payer.formularyId}`
  return [
    `Date: ${date}`,
    `To: ${payer.name}, ${unit}${payer.pbm ? ` (pharmacy benefit: ${payer.pbm})` : ''}`,
    `Plan: ${plan}`,
    `Send to: ${sendTo}`,
    `From: ${prescriberLine(prescriber)}`,
  ]
}

export function patientLines(input: PaRequestInput): string[] {
  return [
    'Patient: [Patient name] · DOB: [DOB] · Member ID: [Member ID]',
    `Diagnosis: ${fill(input.diagnosis, '[ICD-10 code and description]')}`,
    requestedLine(input),
  ]
}

/** Letter of medical necessity in reviewer order. Blank inputs stay as [bracketed] placeholders. */
export function buildPaRequest(
  record: FormularyRecord,
  item: PaItem,
  payer: PayerMeta,
  drugClass: ClassMeta,
  input: PaRequestInput,
  /** Source URLs for the routing and criteria lines, so the copied letter keeps provenance. */
  sourceUrls: { submission?: string[]; criteria?: string[] } = {},
  prescriber: Prescriber = EMPTY_PRESCRIBER,
  date = '[Date]',
  /** Verified decision clock and state law for this plan (paRules.ts); null while loading. */
  rules: PaRules | null = null,
): string {
  void record
  void drugClass
  const dx = diagnosisPhrase(input.diagnosis)
  const forPatient = `for my patient${dx ? ` with ${dx}` : ''}`
  const opening =
    input.kind === 'renewal'
      ? `I am requesting renewal of the authorization for ${item.drug} ${forPatient}. The response since starting is documented below.`
      : input.kind === 'continuation'
        ? `I am requesting ${ASK[item.outcome]} so that my patient${dx ? `, who has ${dx},` : ''} can continue ${item.drug}, which they already take${input.response.trim() ? ' with the response documented below' : ''}.`
        : `I am requesting ${ASK[item.outcome]} for ${item.drug} ${forPatient}.${planRowsArgued(input.steps).length ? " The plan's preferred alternatives are addressed below." : ''}`
  const lines: string[] = [
    ...(input.expedited ? ['EXPEDITED REVIEW REQUESTED', ''] : []),
    ...letterHeader(payer, prescriber, date, submissionLine(payer) || '[Confirm the plan intake channel and required form]'),
    '',
    `RE: ${requestTitle(item, payer, input.kind)}: ${item.drug}`,
    ...patientLines(input),
    '',
    opening,
    '',
    ...clinicalBody(item, payer, input),
    ...withBlank(letterLawLines(rules, item, input.expedited, 'request', hasPriorTrial(input.steps))),
    `Please approve ${item.drug} for ${fill(input.duration, '[duration]')}. ${contactLine(prescriber)}`,
    '',
    enclosures(input),
    '',
    ...signature(prescriber, date),
  ]
  const refs = [
    ...(sourceUrls.submission?.length ? [`Submission route: ${sourceUrls.submission.join(', ')}`] : []),
    ...(sourceUrls.criteria?.length ? [`Plan criteria: ${sourceUrls.criteria.join(', ')}`] : []),
    ...(payer.paPolicyUrl && !sourceUrls.criteria?.includes(payer.paPolicyUrl) ? [`Plan PA policy: ${payer.paPolicyUrl}`] : []),
  ]
  if (refs.length) lines.push('', ...refs)
  return lines.join('\n')
}

/** Lines followed by a blank line, or nothing. */
export const withBlank = (lines: string[]): string[] => (lines.length ? [...lines, ''] : [])

/** Fax cover sheet: page 1 of the PDF when the plan publishes a fax number. */
export function buildFaxCover(payer: PayerMeta, item: PaItem, prescriber: Prescriber, date: string, kind: RequestKind, pages = '[ ]'): string {
  const who = [prescriber.name.trim(), prescriber.credentials.trim()].filter(Boolean).join(', ')
  return [
    'FAX',
    '',
    `Date: ${date}`,
    `To: ${payer.name}, pharmacy prior authorization`,
    `Fax: ${fill(payer.paSubmission?.fax ?? '', '[Plan PA fax]')}`,
    '',
    `From: ${who || '[Prescriber name, credentials]'}${prescriber.practice.trim() ? `, ${prescriber.practice.trim()}` : ''}`,
    `Phone: ${fill(prescriber.phone, '[Phone]')} · Fax: ${fill(prescriber.fax, '[Fax]')}`,
    '',
    `RE: ${requestTitle(item, payer, kind)}: ${item.drug}`,
    'Patient: [Patient name] · Member ID: [Member ID]',
    `Pages (including cover): ${pages}`,
    '',
    'CONFIDENTIAL: This fax contains protected health information. If you received it in error, notify the sender by phone and destroy all copies.',
  ].join('\n')
}

/** Talking points for the reviewer call. Built from the same answers as the letter. */
export function buildPeerToPeer(item: PaItem, payer: PayerMeta, input: PaRequestInput): string {
  const facts = [
    ...(input.findings.trim() ? [input.findings.trim()] : []),
    ...argued(input.steps)
      .filter(stepComplete)
      .map((s) => (isTrial(s.outcome) ? `${s.drug} (${s.dates.trim()}): ${STEP_OUTCOME_LABEL[s.outcome as Exclude<StepOutcome, ''>]}, ${s.detail.trim()}` : `${s.drug}: ${STEP_OUTCOME_LABEL[s.outcome as Exclude<StepOutcome, ''>]}, ${s.detail.trim()}`)),
    ...(input.kind !== 'initial' && input.response.trim() ? [input.response.trim()] : []),
  ].slice(0, 3)
  const unmet = input.criteria.find((c) => c.status !== 'met')
  return [
    `Peer-to-peer: ${item.drug} · ${payer.shortName}`,
    `Diagnosis: ${fill(input.diagnosis, '[ICD-10 code and description]')}`,
    `Ask: approve ${fill(input.regimen, item.drug)} for ${fill(input.duration, '[duration]')}`,
    `Criterion in question: ${input.denial.reason.trim() ? `"${input.denial.reason.trim()}"` : unmet ? unmet.text : '[the criterion the plan says is not met]'}`,
    'Three facts to state:',
    ...(facts.length ? facts.map((f, i) => `${i + 1}. ${f}`) : ['1. [dated fact from the chart]', '2. [dated fact]', '3. [dated fact]']),
    'Close with: "What specific documentation would you need to approve this?"',
    'Write down the reviewer’s name, specialty, the date and time, and any reference number.',
  ].join('\n')
}
