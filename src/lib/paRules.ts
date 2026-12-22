import { useEffect, useMemo, useState } from 'react'
import type { PaItem, PayerMeta } from '../types/formulary'
import { BAN_MARKER, GROUP_ONLY, NO_CLOCK, renewalNote } from './paRulesCopy'

/**
 * Which prior-authorization decision clock and which state step-therapy law apply to one plan,
 * read from src/data/pa-state-rules.json (built by scripts/build-pa-state-rules.mjs). A state fact
 * is used only when its entry is `verified`: the researcher read the statute on a primary source
 * and recorded a quote. Deadline text is the entry's own wording, never rewritten.
 */

type Segment = PayerMeta['marketSegment']

interface FederalClock {
  label: string
  standardDeadline: string
  urgentDeadline?: string
  emergencySupply?: string
  /** When the clock starts, where the rule says something other than "on receipt of the request". */
  startsNote?: string
  /** The rule covers requests for a drug the plan does not cover, not every prior authorization. */
  exceptionOnly?: boolean
  citation: string
  url: string
}

interface StateStepTherapy {
  hasLaw: boolean | null
  citation: string | null
  url: string | null
  appliesTo?: string | null
  exceptionGrounds?: string[] | null
  standardDeadline?: string | null
  urgentDeadline?: string | null
  deemedApproved?: boolean | null
  quote?: string | null
  /** ISO date the law takes effect, when that is in the future or recent; plans issued or renewed from it. */
  effectiveFrom?: string | null
  verified: boolean
}

interface StatePaDecision {
  standardDeadline?: string | null
  urgentDeadline?: string | null
  deemedApproved?: boolean | null
  effectiveFrom?: string | null
  citation?: string | null
  url?: string | null
  verified: boolean
}

export interface PaStateRulesFile {
  meta: { capturedAt: string; federal: { medicaid: FederalClock; marketplace: FederalClock; partD: FederalClock } }
  states: Record<string, { code: string; name: string; stepTherapy: StateStepTherapy; paDecision: StatePaDecision }>
}

export interface DecisionClock {
  source: 'medicaid' | 'partD' | 'marketplace' | 'state'
  /** Who the rule covers, e.g. "Medicare Part D coverage determinations" or "Ohio law". */
  label: string
  standardDeadline: string
  urgentDeadline?: string
  emergencySupply?: string
  /** When the clock starts, if not on receipt of the request (Part D exceptions). */
  startsNote?: string
  /** Covers formulary exception requests only: show it for a not-covered drug, not for ordinary PA. */
  exceptionOnly: boolean
  /** true only when the verified state entry says a missed deadline grants the request. */
  deemedGranted: boolean
  /** A condition on who the rule reaches, e.g. plans issued or renewed from its effective date. */
  condition?: string
  citation: string
  url: string
  /** A state rule on an employer plan: say that self-funded plans are not bound by it. */
  erisaCaveat: boolean
}

export interface StepTherapyLaw {
  citation: string
  url: string
  /** The statute bars step therapy outright; `quote` is its own sentence saying so. */
  ban: boolean
  quote: string
  grounds: string[]
  standardDeadline?: string
  urgentDeadline?: string
  /** true only when the verified entry says so. */
  deemedApproved: boolean
  /** A condition on who the law reaches, e.g. plans issued or renewed from its effective date. */
  condition?: string
  erisaCaveat: boolean
}

export interface PaRules {
  clock?: DecisionClock
  /** Present only for a commercial plan the statute reaches; the caller shows it for step barriers. */
  stepLaw?: StepTherapyLaw
}

const MEDICAID: ReadonlySet<Segment> = new Set(['medicaid-ffs', 'medicaid-mco'])
const COMMERCIAL: ReadonlySet<Segment> = new Set(['commercial-exchange', 'commercial-employer'])

/** The entry's deadline text when it states a clock; undefined when it records an absence. */
function clockText(text: string | null | undefined): string | undefined {
  const t = text?.trim()
  if (!t || NO_CLOCK.some((re) => re.test(t))) return undefined
  return t
}

/** A law with an effective date is not in force before it; undefined effective date means in force. */
function inForce(effectiveFrom: string | null | undefined, today: string): boolean {
  return !effectiveFrom || effectiveFrom <= today
}

/** Local calendar date, YYYY-MM-DD. */
export function isoToday(): string {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

function stateClock(file: PaStateRulesFile, stateCode: string, erisaCaveat: boolean, today: string): DecisionClock | undefined {
  const st = file.states[stateCode]
  const pa = st?.paDecision
  if (!st || !pa || pa.verified !== true || !pa.citation || !pa.url) return undefined
  if (!inForce(pa.effectiveFrom, today)) return undefined
  const standardDeadline = clockText(pa.standardDeadline)
  if (!standardDeadline) return undefined
  return {
    source: 'state',
    label: `${st.name} law`,
    standardDeadline,
    urgentDeadline: clockText(pa.urgentDeadline),
    exceptionOnly: false,
    deemedGranted: pa.deemedApproved === true,
    condition: pa.effectiveFrom ? renewalNote(pa.effectiveFrom) : undefined,
    citation: pa.citation,
    url: pa.url,
    erisaCaveat,
  }
}

function federalClock(source: 'medicaid' | 'partD' | 'marketplace', f: FederalClock): DecisionClock {
  return {
    source,
    label: f.label,
    standardDeadline: f.standardDeadline,
    urgentDeadline: f.urgentDeadline,
    emergencySupply: f.emergencySupply,
    startsNote: f.startsNote,
    exceptionOnly: f.exceptionOnly === true,
    deemedGranted: false,
    citation: f.citation,
    url: f.url,
    erisaCaveat: false,
  }
}

function stepLaw(file: PaStateRulesFile, stateCode: string, segment: Segment, today: string): StepTherapyLaw | undefined {
  if (!COMMERCIAL.has(segment)) return undefined
  const s = file.states[stateCode]?.stepTherapy
  if (!s || s.hasLaw !== true || s.verified !== true || !s.citation || !s.url) return undefined
  if (!inForce(s.effectiveFrom, today)) return undefined
  const applies = s.appliesTo ?? ''
  // A law written for group plans alone does not reach individual (exchange) plans.
  if (segment === 'commercial-exchange' && GROUP_ONLY.group.test(applies) && !GROUP_ONLY.individual.test(applies)) return undefined
  const all = s.exceptionGrounds ?? []
  const ban = all.some((g) => BAN_MARKER.test(g))
  return {
    citation: s.citation,
    url: s.url,
    ban,
    quote: s.quote ?? '',
    grounds: ban ? [] : all,
    standardDeadline: ban ? undefined : clockText(s.standardDeadline),
    urgentDeadline: ban ? undefined : clockText(s.urgentDeadline),
    deemedApproved: !ban && s.deemedApproved === true,
    condition: s.effectiveFrom ? renewalNote(s.effectiveFrom) : undefined,
    erisaCaveat: segment === 'commercial-employer',
  }
}

/**
 * The decision clock and step-therapy law for one plan. An unknown segment gets nothing. A state
 * law with an effective date after `today` is left out.
 */
export function paRules(file: PaStateRulesFile, stateCode: string, segment: Segment | string, today: string = isoToday()): PaRules {
  const seg = segment as Segment
  const { federal } = file.meta
  if (MEDICAID.has(seg)) return { clock: federalClock('medicaid', federal.medicaid) }
  if (seg === 'medicare-part-d') return { clock: federalClock('partD', federal.partD) }
  if (seg === 'commercial-exchange') {
    return {
      clock: stateClock(file, stateCode, false, today) ?? federalClock('marketplace', federal.marketplace),
      stepLaw: stepLaw(file, stateCode, seg, today),
    }
  }
  if (seg === 'commercial-employer') {
    return { clock: stateClock(file, stateCode, true, today), stepLaw: stepLaw(file, stateCode, seg, today) }
  }
  return {}
}

/**
 * The clock to show for this barrier. A rule written for formulary exception requests (the federal
 * Marketplace fallback) is shown only for a drug the plan does not cover.
 */
export function clockFor(rules: PaRules | null | undefined, item: PaItem): DecisionClock | undefined {
  const clock = rules?.clock
  if (clock?.exceptionOnly && item.outcome !== 'nonformulary') return undefined
  return clock
}

/** The step law to show and cite for this barrier: step requests only. */
export function stepLawFor(rules: PaRules | null | undefined, item: PaItem): StepTherapyLaw | undefined {
  return item.outcome === 'step' ? rules?.stepLaw : undefined
}

/** Letter sentence citing the state step-therapy law, conditional on plan type. */
export function stepLawSentence(law: StepTherapyLaw, expedited: boolean): string {
  if (law.ban) {
    return `If this plan is subject to ${law.citation}, it may not require step therapy ("${law.quote.replace(/[.\s]+$/, '')}"). Please review this request without a step requirement.`
  }
  if (!law.standardDeadline) {
    return `If this plan is subject to ${law.citation}, please review this request under that law's step-therapy exception standards.`
  }
  const deadline = expedited && law.urgentDeadline ? `${law.urgentDeadline}; standard: ${law.standardDeadline}` : law.standardDeadline
  return `If this plan is subject to ${law.citation}, please decide this step-therapy exception within the time that law sets (${deadline}).`
}

/** Extra lines for a letter: the Medicaid response clock (requests only) or the state step-therapy law. */
export function letterLawLines(rules: PaRules | null | undefined, item: PaItem, expedited: boolean, letter: 'request' | 'appeal'): string[] {
  const law = stepLawFor(rules, item)
  if (law) return [stepLawSentence(law, expedited)]
  const clock = rules?.clock
  if (letter === 'request' && clock?.source === 'medicaid') {
    return [`Federal Medicaid law requires a response to a prior authorization request within ${clock.standardDeadline} (${clock.citation}).`]
  }
  return []
}

let loaded: PaStateRulesFile | null = null
let pending: Promise<PaStateRulesFile> | null = null

/** Loaded on first use so the main bundle does not carry the research file. */
export function loadPaStateRules(): Promise<PaStateRulesFile> {
  pending ??= import('../data/pa-state-rules.json').then(
    (m) => {
      loaded = (m.default ?? m) as unknown as PaStateRulesFile
      return loaded
    },
    (err: unknown) => {
      pending = null
      console.error('PA state rules failed to load', err)
      throw err
    },
  )
  return pending
}

/** null until the rules file has loaded (or if it failed to load: then nothing is cited). */
export function usePaRules(stateCode: string, segment: Segment): PaRules | null {
  const [file, setFile] = useState<PaStateRulesFile | null>(loaded)
  useEffect(() => {
    if (file) return
    let live = true
    loadPaStateRules().then((f) => live && setFile(f), () => undefined)
    return () => {
      live = false
    }
  }, [file])
  return useMemo(() => (file ? paRules(file, stateCode, segment) : null), [file, stateCode, segment])
}
