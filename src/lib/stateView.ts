import type { FormularyRecord, PayerMeta } from '../types/formulary'
import type { GuideView } from './formulary'
import aliases from '../data/generated/medication-aliases.json'
import { medicationEntries, productKey } from './medicationEntries.mjs'
import { buildMedMap, cellFor, payerType, type MedStatus, type PayerType } from './medicationMap'
import { molecule } from './molecule'
import { alternativeNeedsReview, coverageUnconfirmed, onlyAgeLimited } from './paRequest'

/**
 * One state across every plan and class we hold. Pure functions over loaded guides; the status of a
 * drug on a plan always comes from cellFor (medicationMap.ts), never from a rule written here.
 */

/** cellFor's answer for a plan's own pick, plus the two cases it folds into "unknown" that a state reader needs apart. */
export type PickStatus = 'clear' | 'conditional' | 'pa' | 'notCovered' | 'noAgent' | 'unconfirmed' | 'unknown'

export const PICK_STATUS_LABEL: Record<PickStatus, string> = {
  clear: 'No barrier',
  conditional: 'Sign-off for some patients',
  pa: 'PA or step',
  notCovered: 'Not covered',
  noAgent: 'No agent listed',
  unconfirmed: 'Unconfirmed',
  unknown: 'No confirmed record',
}

/** The MedStatus whose glyph and color each pick status borrows. */
export const PICK_STATUS_MARK: Record<PickStatus, MedStatus> = {
  clear: 'preferred',
  conditional: 'conditional',
  pa: 'pa',
  notCovered: 'nonformulary',
  noAgent: 'notListed',
  unconfirmed: 'unknown',
  unknown: 'unknown',
}

const PICK_STATUS: Record<MedStatus, PickStatus> = {
  preferred: 'clear',
  alternative: 'clear',
  conditional: 'conditional',
  pa: 'pa',
  nonformulary: 'notCovered',
  notListed: 'unconfirmed',
  unknown: 'unconfirmed',
}

const isReal = (record: FormularyRecord | undefined): record is FormularyRecord => !!record && record.verification !== 'example'

const pickLabel = (record: FormularyRecord): string | undefined => medicationEntries(record).find((e) => e.kind === 'pick')?.label

/** What the plan's record says about its own pick, leaving out other strengths it lists as alternatives or barriers. */
export function pickStatus(guide: GuideView, record: FormularyRecord | undefined): PickStatus {
  if (!isReal(record)) return 'unknown'
  if (record.noCoveredAgent) return record.sourceCompleteness ? 'unknown' : 'noAgent'
  return PICK_STATUS[cellFor(guide, { ...record, alternatives: [], paRequired: [] }, record.classId, pickLabel(record) ?? '').status]
}

export interface PlanDocument {
  url: string
  formularyId: string
}

export interface PlanRow {
  payer: PayerMeta
  type: PayerType
  /** The formulary documents the plan's guides cite, newest guide first. Some plans publish one per drug class. */
  documents: PlanDocument[]
  /** Newest capture date among the plan's guides. */
  capturedAt: string
  /** Classes we hold for the plan. clear + conditional + barrier + noAgent + unconfirmed = classes. */
  classes: number
  clear: number
  /** The pick needs sign-off for some patients only, such as those outside an age range. */
  conditional: number
  /** The pick needs PA or step, or is not covered. */
  barrier: number
  /** The part of `barrier` the plan does not cover. */
  notCovered: number
  /** The plan's list names no agent in the class. Absence is not a confirmed exclusion. */
  noAgent: number
  unconfirmed: number
}

const TYPE_ORDER: readonly PayerType[] = ['medicaid', 'commercial', 'medicare']

const byTypeThenName = (a: { type: PayerType; payer: PayerMeta }, b: { type: PayerType; payer: PayerMeta }) =>
  TYPE_ORDER.indexOf(a.type) - TYPE_ORDER.indexOf(b.type) || a.payer.name.localeCompare(b.payer.name)

/** One row per payer across a state's guides, sorted by payer type, then name. */
export function planRows(guides: readonly GuideView[]): PlanRow[] {
  const rows = new Map<string, PlanRow>()
  const newestFirst = [...guides].sort((a, b) => b.capturedAt.localeCompare(a.capturedAt))
  for (const guide of newestFirst) {
    for (const payer of guide.payers) {
      const row = rows.get(payer.id) ?? {
        payer,
        type: payerType(payer.marketSegment),
        documents: [],
        capturedAt: guide.capturedAt,
        classes: 0,
        clear: 0,
        conditional: 0,
        barrier: 0,
        notCovered: 0,
        noAgent: 0,
        unconfirmed: 0,
      }
      if (!row.payer.pbm && payer.pbm) row.payer = { ...row.payer, pbm: payer.pbm }
      if (payer.formularyUrl && !row.documents.some((d) => d.url === payer.formularyUrl))
        row.documents.push({ url: payer.formularyUrl, formularyId: payer.formularyId })
      for (const c of guide.activeClasses) {
        const status = pickStatus(guide, guide.getRecord(payer.id, c.id))
        row.classes++
        if (status === 'clear') row.clear++
        else if (status === 'conditional') row.conditional++
        else if (status === 'unconfirmed' || status === 'unknown') row.unconfirmed++
        else if (status === 'noAgent') row.noAgent++
        else row.barrier++
        if (status === 'notCovered') row.notCovered++
      }
      rows.set(payer.id, row)
    }
  }
  return [...rows.values()].sort(byTypeThenName)
}

export interface ClassPlan {
  payer: PayerMeta
  type: PayerType
  status: PickStatus
  /** Brand (generic) as the record names it; null when the plan names no pick or we hold no record. */
  pick: string | null
  strength: string | null
  /** The pick's product, whatever this plan calls it. */
  key: string | null
  /** The pick's molecule(s), from its generic name alone. */
  molecule: string | null
  tier: string | null
  restriction: string | null
}

/**
 * Whether the plans agree on a class.
 *  - same:        every plan picks one product and it needs no sign-off on any of them
 *  - sameBarrier: every plan picks one product, with a sign-off or no confirmed answer on some
 *  - sameDrug:    every plan picks one molecule, under more than one product or wording
 *  - someNone:    the plans that name a pick name one molecule; the others name none
 *  - differ:      the plans pick different molecules
 *  - none:        no plan names a pick
 * `clears`: when it is not one barrier-free pick everywhere, the products with no barrier on every plan.
 */
export interface ClassSummary {
  kind: 'same' | 'sameBarrier' | 'sameDrug' | 'someNone' | 'differ' | 'none'
  /** The shared pick (same, sameBarrier). */
  product: string | null
  /** The shared molecule (every kind but differ and none). */
  molecule: string | null
  /** Distinct picks by product. */
  picks: number
  /** Distinct picks by molecule. */
  molecules: number
  /** Plans that name no pick: no agent listed, or no confirmed record. */
  noPick: number
  /** Plans whose own pick has no barrier, including those where only some patients need sign-off. */
  clearPlans: number
  /** The part of clearPlans where some patients need sign-off. */
  conditionalPlans: number
  clears: string[]
}

export interface ClassView {
  guideId: string
  classId: string
  name: string
  plainName: string
  plans: ClassPlan[]
  summary: ClassSummary
}

/** The first " · " part of a label: the product without the record's strength text. */
const nameOf = (label: string) => label.split(' · ')[0]!

/**
 * An alternative whose own note states a PA, a step or an unconfirmed listing ("Preferred, PA required",
 * Tennessee Medicaid norethindrone). cellFor counts every alternative as covered; "clears every plan" is a
 * stronger claim, so the note is read with the same helpers as a pick's restriction.
 */
function noteStatesBarrier(record: FormularyRecord, note: string | undefined): boolean {
  if (!note) return false
  const asPick: FormularyRecord = { ...record, noCoveredAgent: false, preferredPaRequired: undefined, preferredCriteria: undefined, tier: undefined, preferredRestriction: note }
  // alternativeNeedsReview is the shared rule the map status and the lookup use for the same question.
  return alternativeNeedsReview(note) || coverageUnconfirmed(asPick) || /\bunconfirmed\b/i.test(note)
}

/**
 * Products (by productKey) with no barrier on every plan in the guide for this class, by display name.
 * Empty when any plan has no real record, or lists no agent.
 */
export function productsClearingEveryPlan(guide: GuideView, classId: string): string[] {
  let shared: Set<string> | null = null
  const names = new Map<string, Map<string, number>>()
  for (const payer of guide.payers) {
    const record = guide.getRecord(payer.id, classId)
    if (!isReal(record)) return []
    // A pick behind a barrier beside a "clean" alternative usually means a class-wide rule the alternative's
    // note does not repeat (Texas Medicaid statins: a duplicate-therapy PA on every statin, stated only on the
    // pick). So the claim is made only when every plan's own pick is clear.
    // A pick held back only by its own age limit says nothing about the record's other listings. It does not clear itself.
    const pick = pickStatus(guide, record)
    if (pick !== 'clear' && !(pick === 'conditional' && onlyAgeLimited(record.preferredRestriction))) return []
    // Every listing of the product on this plan has to be clear: a plan that lists one strength freely and
    // another behind PA does not clear the product.
    const clear = new Map<string, boolean>()
    for (const entry of medicationEntries(record)) {
      const { label, kind } = entry
      const key = productKey(label, aliases)
      if (!key) continue
      const ok = entry.kind === 'pick' ? pick === 'clear' : entry.kind === 'alternative' && !noteStatesBarrier(record, record.alternatives?.[entry.index]?.note)
      clear.set(key, (clear.get(key) ?? true) && ok)
      const spelled = names.get(key) ?? new Map<string, number>()
      spelled.set(nameOf(label), (spelled.get(nameOf(label)) ?? 0) + (kind === 'pick' ? 100 : 1))
      names.set(key, spelled)
    }
    const here = [...clear].filter(([, ok]) => ok).map(([key]) => key)
    shared = shared === null ? new Set(here) : new Set(here.filter((k) => shared!.has(k)))
  }
  return [...(shared ?? [])]
    .map((key) => [...names.get(key)!].sort((a, b) => b[1] - a[1] || a[0].length - b[0].length || a[0].localeCompare(b[0]))[0]![0])
    .sort((a, b) => a.localeCompare(b))
}

function summarize(guide: GuideView, classId: string, plans: readonly ClassPlan[]): ClassSummary {
  const picks = new Set(plans.flatMap((p) => (p.key ? [p.key] : []))).size
  const noPick = plans.filter((p) => !p.key).length
  const conditionalPlans = plans.filter((p) => p.status === 'conditional').length
  const clearPlans = plans.filter((p) => p.status === 'clear').length + conditionalPlans
  const molecules = new Set(plans.flatMap((p) => (p.molecule ? [p.molecule] : [])))
  const shared = picks === 1 && noPick === 0
  const kind = !picks
    ? 'none'
    : shared
      ? clearPlans === plans.length && !conditionalPlans
        ? 'same'
        : 'sameBarrier'
      : picks > 1 && molecules.size > 1
        ? 'differ'
        : noPick
          ? 'someNone'
          : 'sameDrug'
  return {
    kind,
    product: shared ? plans[0]!.pick : null,
    molecule: molecules.size === 1 ? [...molecules][0]! : null,
    picks,
    molecules: molecules.size,
    noPick,
    clearPlans,
    conditionalPlans,
    clears: kind === 'same' ? [] : productsClearingEveryPlan(guide, classId),
  }
}

/** Each class of one guide: every plan's pick, and whether the plans agree. */
export function classViews(guide: GuideView): ClassView[] {
  return guide.activeClasses.map((c) => {
    const plans = guide.payers
      .map((payer): ClassPlan => {
        const record = guide.getRecord(payer.id, c.id)
        const label = isReal(record) ? pickLabel(record) : undefined
        return {
          payer,
          type: payerType(payer.marketSegment),
          status: pickStatus(guide, record),
          pick: label ? nameOf(label) : null,
          strength: label ? record!.preferredAgent.strength : null,
          key: label ? productKey(label, aliases) || label : null,
          molecule: label ? molecule(record!.preferredAgent.inn) || label : null,
          tier: isReal(record) ? (record.tier ?? null) : null,
          restriction: isReal(record) ? (record.preferredRestriction ?? null) : null,
        }
      })
      .sort(byTypeThenName)
    return { guideId: guide.id, classId: c.id, name: c.name, plainName: c.plainName, plans, summary: summarize(guide, c.id, plans) }
  })
}

export interface TopDrugRow {
  drug: string
  claims: number
  entry: string
  /** Plans with no barrier, including those where only some patients need sign-off. */
  clear: number
  /** The part of `clear` where some patients need sign-off. */
  conditional: number
  /** Plans whose record doesn't name the drug, or gives no confirmed answer: not a barrier. */
  unconfirmed: number
  plans: number
}

/** The state's guide/class cells that list this product under any spelling (the catalog's scopes, for one state). */
export function scopesFor(label: string, guides: readonly GuideView[]): string[] {
  const key = productKey(label, aliases)
  if (!key) return []
  return guides.flatMap((g) => {
    const classes = new Set(g.records.filter((r) => medicationEntries(r).some((e) => productKey(e.label, aliases) === key)).map((r) => r.classId))
    return [...classes].map((c) => `${g.id}/${c}`)
  })
}

/** The state's most-claimed drugs that stand for one catalog product, with the plans that cover each without a barrier. */
export function topDrugRows(rows: readonly (readonly [string, number, string | null])[], guides: readonly GuideView[]): TopDrugRow[] {
  return rows.flatMap(([drug, claims, entry]) => {
    if (!entry) return []
    const map = buildMedMap(entry, scopesFor(entry, guides), guides)
    if (!map.plans) return []
    return [{ drug, claims, entry, clear: map.totals.preferred + map.totals.alternative + map.totals.conditional, conditional: map.totals.conditional, unconfirmed: map.totals.notListed + map.totals.unknown, plans: map.plans }]
  })
}

/** The words that keep a "no barrier" count honest when some of those plans ask certain patients for sign-off. */
export const someNeedSignOff = (n: number) => (n ? `, sign-off for some patients on ${n}` : '')

export const count = (n: number, one: string, many = one + 's') => `${n} ${n === 1 ? one : many}`

/** The state's plans that this guide does not hold, by name. */
export const missingPlans = (guide: GuideView, rows: readonly PlanRow[]): string[] =>
  rows.filter((r) => !guide.getPayer(r.payer.id)).map((r) => r.payer.name)

/**
 * Whether the plans agree, and which products get past all of them. `plans` is how many the guide holds; when
 * the state has others we have not read for this condition (`complete` false), "every plan" is never said.
 */
export function summaryLine(s: ClassSummary, plans: number, complete: boolean): string {
  const read = `${plans === 1 ? 'the one plan' : `all ${plans} plans`} we have read for this condition`
  const every = complete ? 'every plan' : read
  const Every = every.charAt(0).toUpperCase() + every.slice(1)
  const verb = (one: string) => (complete || plans === 1 ? `${one}s` : one)
  if (s.kind === 'same') return `Same pick on ${every}: ${s.product}.`
  const among = complete ? '' : `Of the ${count(plans, 'plan')} we have read for this condition: `
  const none = s.noPick ? ` ${count(s.noPick, 'plan')} ${s.noPick === 1 ? 'names' : 'name'} none.` : ''
  const varies = s.picks > 1 ? `; the product or the wording differs (${s.picks} listings)` : ''
  const some = someNeedSignOff(s.conditionalPlans)
  const clear = `No barrier on ${s.clearPlans} of ${plans}${some}.`
  const lead =
    s.kind === 'none'
      ? complete
        ? 'No plan names a pick in this class.'
        : `${among}none names a pick in this class.`
      : s.kind === 'sameBarrier'
        ? `${Every} ${verb('pick')} ${s.product}, with no barrier on ${s.clearPlans} of ${plans}${some}.`
        : s.kind === 'sameDrug'
          ? `${Every} ${verb('pick')} ${s.molecule}${varies}. ${clear}`
          : s.kind === 'someNone'
            ? `${complete ? 'Every plan that names a pick' : `${among}each that names a pick`} names ${s.molecule}${varies}.${none} ${clear}`
            : `${complete ? 'Plans differ' : `${among}picks differ`}${complete ? ':' : ','} ${s.molecules} distinct drugs.${none}`
  return s.clears.length ? `${lead} Clears ${every} without PA: ${s.clears.join('; ')}.` : lead
}
