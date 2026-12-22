import { useEffect, useMemo, useState } from 'react'
import type { PaItem, PayerMeta } from '../types/formulary'
import { BAN_MARKER, GENERAL_CLOCK_NOTE, HAS_DURATION, NO_CLOCK, renewalNote } from './paRulesCopy'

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
  /** 'narrow': not a general exception process (one disease, or only a bar on repeating a step). Not shown. */
  scope?: string | null
  /** A narrow law that bars making a patient repeat a step already tried. Shown once a trial is recorded. */
  noRepeat?: boolean | null
  /** Which plans the law reaches, when narrower than the segment (e.g. not small group). */
  planNote?: string | null
  /** The law reaches group plans only, so not individual (exchange) plans. */
  groupOnly?: boolean | null
  verified: boolean
}

interface StatePaDecision {
  standardDeadline?: string | null
  urgentDeadline?: string | null
  deemedApproved?: boolean | null
  effectiveFrom?: string | null
  /** 'general': a utilization-review deadline whose text does not name drugs. Shown with that caveat. */
  drugScope?: string | null
  planNote?: string | null
  citation?: string | null
  url?: string | null
  verified: boolean
}

interface StateGoldCard {
  hasLaw: boolean | null
  citation?: string | null
  url?: string | null
  /** Who earns the exemption, in the research entry's words. */
  threshold?: string | null
  /** null: the statute text read does not say. */
  coversDrugs?: boolean | null
  appliesTo?: string | null
  verified: boolean
}

interface StateUniformForm {
  hasLaw: boolean | null
  citation?: string | null
  url?: string | null
  formName?: string | null
  formUrl?: string | null
  appliesTo?: string | null
  verified: boolean
}

export interface PaStateRulesFile {
  meta: { capturedAt: string; federal: { medicaid: FederalClock; marketplace: FederalClock; partD: FederalClock } }
  states: Record<string, { code: string; name: string; stepTherapy: StateStepTherapy; paDecision: StatePaDecision; goldCard?: StateGoldCard; uniformPaForm?: StateUniformForm }>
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
  /** The law only bars repeating a step already tried; it applies once a prior trial exists. */
  noRepeat?: boolean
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
  /**
   * Exchange plans only: the federal clock for a request for a drug the plan does not cover
   * (45 CFR § 156.122(c)). It governs those requests whatever the state's general PA deadline is.
   */
  exceptionClock?: DecisionClock
  clock?: DecisionClock
  /** Present only for a commercial plan the statute reaches; the caller shows it for step barriers. */
  stepLaw?: StepTherapyLaw
}

const MEDICAID: ReadonlySet<Segment> = new Set(['medicaid-ffs', 'medicaid-mco'])
const COMMERCIAL: ReadonlySet<Segment> = new Set(['commercial-exchange', 'commercial-employer'])

/** The entry's deadline text when it states a clock; undefined when it records an absence. */
function clockText(text: string | null | undefined): string | undefined {
  const t = text?.trim()
  if (!t) return undefined
  const bare = t.replace(/^['"‘’“”(\s]+/, '')
  if (NO_CLOCK.some((re) => re.test(bare)) || !HAS_DURATION.test(bare)) return undefined
  return t
}

const notes = (...parts: (string | null | undefined | false)[]) => parts.filter(Boolean).join(' ') || undefined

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
    condition: notes(pa.drugScope === 'general' && GENERAL_CLOCK_NOTE, pa.effectiveFrom && renewalNote(pa.effectiveFrom), pa.planNote),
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
  // A law for one disease is not this drug's exception process. A no-repeat rule is shown on its own
  // terms once the worksheet records a trial (stepLawFor).
  if (s.scope === 'narrow' && s.noRepeat !== true) return undefined
  // A law written for group plans alone does not reach individual (exchange) plans. The research
  // entry says so with a flag: the word "group" in its scope text proves nothing (Louisiana's
  // "Office of Group Benefits").
  if (segment === 'commercial-exchange' && s.groupOnly === true) return undefined
  const narrow = s.scope === 'narrow'
  const all = narrow ? [] : (s.exceptionGrounds ?? [])
  const ban = all.some((g) => BAN_MARKER.test(g))
  return {
    citation: s.citation,
    url: s.url,
    ban,
    ...(narrow ? { noRepeat: true } : {}),
    quote: s.quote ?? '',
    grounds: ban ? [] : all,
    standardDeadline: ban ? undefined : clockText(s.standardDeadline),
    urgentDeadline: ban ? undefined : clockText(s.urgentDeadline),
    deemedApproved: !ban && s.deemedApproved === true,
    condition: notes(s.effectiveFrom && renewalNote(s.effectiveFrom), s.planNote),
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
      clock: stateClock(file, stateCode, false, today),
      exceptionClock: federalClock('marketplace', federal.marketplace),
      stepLaw: stepLaw(file, stateCode, seg, today),
    }
  }
  if (seg === 'commercial-employer') {
    return { clock: stateClock(file, stateCode, true, today), stepLaw: stepLaw(file, stateCode, seg, today) }
  }
  return {}
}

/**
 * The clock to show for this barrier. On an exchange plan a drug the plan does not cover gets the
 * federal exception clock; every other barrier gets the state clock, if there is one.
 */
export function clockFor(rules: PaRules | null | undefined, item: PaItem): DecisionClock | undefined {
  if (item.outcome === 'nonformulary' && rules?.exceptionClock) return rules.exceptionClock
  const clock = rules?.clock
  if (clock?.exceptionOnly && item.outcome !== 'nonformulary') return undefined
  return clock
}

/** The step law to show and cite for this barrier: step requests only. A no-repeat rule needs a trial. */
export function stepLawFor(rules: PaRules | null | undefined, item: PaItem, hasPriorTrial = false): StepTherapyLaw | undefined {
  if (item.outcome !== 'step' || (rules?.stepLaw?.noRepeat && !hasPriorTrial)) return undefined
  return rules?.stepLaw
}

/** Letter sentence citing the state step-therapy law, conditional on plan type. */
export function stepLawSentence(law: StepTherapyLaw, expedited: boolean): string {
  if (law.noRepeat) {
    return `If this plan is subject to ${law.citation}, it may not require this patient to repeat a step already tried under this or an earlier plan. Where a trial described above is of the required drug, or of a comparable drug in its class, please count it.`
  }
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
export function letterLawLines(
  rules: PaRules | null | undefined,
  item: PaItem,
  expedited: boolean,
  letter: 'request' | 'appeal',
  priorTrial = false,
): string[] {
  const law = stepLawFor(rules, item, priorTrial)
  if (law) return [stepLawSentence(law, expedited)]
  const clock = rules?.clock
  if (letter === 'request' && clock?.source === 'medicaid') {
    return [`Federal Medicaid law requires a response to a prior authorization request within ${clock.standardDeadline} (${clock.citation}).`]
  }
  return []
}

export interface GoldCardLaw {
  hasLaw: boolean
  citation: string
  url?: string
  threshold?: string
  coversDrugs: boolean | null
  appliesTo?: string
  /** ISO date, when the citation says the law is not in force yet. */
  notUntil?: string
}

export interface UniformFormLaw {
  citation: string
  url?: string
  formName?: string
  formUrl?: string
  appliesTo?: string
}

export interface StateProgramLaw {
  goldCard?: GoldCardLaw
  uniformForm?: UniformFormLaw
}

/** A researcher's aside about how or whether something was read; not part of the law. */
const RESEARCH_ASIDE = /\bnot (?:legible|read|opened|checked|fetched)\b|\bsearch results?\b|\bcould not\b|\bto me\b|\bI (?:read|did|have|found)\b/i

/** The text without such asides: each "; " part of a parenthetical is kept or dropped on its own. */
function withoutAsides(text: string | null | undefined): string | undefined {
  return (
    text
      ?.replace(/\s*\(([^()]*)\)/g, (all: string, inner: string) => {
        if (!RESEARCH_ASIDE.test(inner)) return all
        const kept = inner.split(/;\s*/).filter((part) => !RESEARCH_ASIDE.test(part))
        return kept.length ? ` (${kept.join('; ')})` : ''
      })
      .trim() || undefined
  )
}

const EFFECTIVE = /\beff(?:ective|\.)\s+(\d{4}-\d{2}-\d{2})/i

/**
 * A state's gold-card law and its standard PA form, from verified entries that carry a citation. A state
 * with neither gets an empty object: an unverified or missing entry is never reported as "no law".
 */
export function stateProgramLaw(file: PaStateRulesFile, stateCode: string, today: string = isoToday()): StateProgramLaw {
  const { goldCard: g, uniformPaForm: f } = file.states[stateCode] ?? {}
  const out: StateProgramLaw = {}
  const goldCitation = withoutAsides(g?.citation)
  const formCitation = withoutAsides(f?.citation)
  if (g?.verified === true && goldCitation && g.hasLaw !== null) {
    const from = EFFECTIVE.exec(goldCitation)?.[1]
    out.goldCard = {
      hasLaw: g.hasLaw,
      citation: goldCitation,
      url: g.url ?? undefined,
      threshold: withoutAsides(g.threshold),
      coversDrugs: g.coversDrugs ?? null,
      appliesTo: withoutAsides(g.appliesTo),
      notUntil: inForce(from, today) ? undefined : from,
    }
  }
  if (f?.verified === true && formCitation && f.hasLaw === true)
    out.uniformForm = {
      citation: formCitation,
      url: f.url ?? undefined,
      formName: withoutAsides(f.formName),
      formUrl: f.formUrl ?? undefined,
      appliesTo: withoutAsides(f.appliesTo),
    }
  return out
}

/** What two plan types share: the same state clock and step law, apart from the employer-plan caveat. */
export function sameStateRules(a: PaRules, b: PaRules): boolean {
  const bare = (r: PaRules) => JSON.stringify([r.clock && { ...r.clock, erisaCaveat: false }, r.stepLaw && { ...r.stepLaw, erisaCaveat: false }])
  return bare(a) === bare(b)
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

function usePaFile(): PaStateRulesFile | null {
  const [file, setFile] = useState<PaStateRulesFile | null>(loaded)
  useEffect(() => {
    if (file) return
    let live = true
    loadPaStateRules().then((f) => live && setFile(f), () => undefined)
    return () => {
      live = false
    }
  }, [file])
  return file
}

/** null until the rules file has loaded. */
export function useStateProgramLaw(stateCode: string): StateProgramLaw | null {
  const file = usePaFile()
  return useMemo(() => (file ? stateProgramLaw(file, stateCode) : null), [file, stateCode])
}

/** null until the rules file has loaded (or if it failed to load: then nothing is cited). */
export function usePaRules(stateCode: string, segment: Segment): PaRules | null {
  const file = usePaFile()
  return useMemo(() => (file ? paRules(file, stateCode, segment) : null), [file, stateCode, segment])
}
