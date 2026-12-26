import type { FormularyRecord, PaItem, PayerMeta, Reference } from '../types/formulary'
import type { GuideSummary, GuideView } from './formulary'
import aliases from '../data/generated/medication-aliases.json'
import { KEEP_FORM, medicationEntries, preferredLabel, productKey, rawProductKey } from './medicationEntries.mjs'
import { alternativeRequiredBrand, requiredBrand } from './requiredBrand'
import { ALTERNATIVE_DOUBTFUL, ALTERNATIVE_NOT_COVERED, ALTERNATIVE_WITH_REVIEW, CLASS_RULE_PREFIX, labelKey, productFindings, CONDITIONAL_REVIEW, type Finding } from './medicationLookup'
import {
  coverageDenied,
  coverageUnconfirmed,
  alternativeBarrier,
  classWideRule,
  alternativeRequest,
  alternativeUnconfirmed,
  preferredPaItem,
  statesPaRequired,
} from './paRequest'

/**
 * One medication across every state and plan we cover. Statuses, best first:
 *  - preferred:    the plan's first-pass pick, no PA or step (a quantity limit may apply)
 *  - alternative:  covered, listed in the class's alternatives
 *  - pa:           needs PA, step therapy or another plan review
 *  - nonformulary: the plan's list says it is not covered
 *  - notListed:    the plan's record in this class does not name it. Absence is not exclusion.
 *  - unknown:      we hold no confirmed answer (illustrative/partial pick, or the document
 *                  itself says coverage is not confirmed)
 */
export type MedStatus = 'preferred' | 'alternative' | 'conditional' | 'pa' | 'nonformulary' | 'notListed' | 'unknown'

export const STATUS_ORDER: readonly MedStatus[] = ['preferred', 'alternative', 'conditional', 'pa', 'nonformulary', 'notListed', 'unknown']

export const STATUS_LABEL: Record<MedStatus, string> = {
  preferred: 'Preferred, no PA',
  alternative: 'Covered alternative',
  conditional: 'PA for some patients',
  pa: 'PA or step',
  nonformulary: 'Not covered',
  notListed: 'Not listed in our data',
  unknown: 'Unknown',
}

export type PayerType = 'medicaid' | 'commercial' | 'medicare'

export const PAYER_TYPE_LABEL: Record<PayerType, string> = {
  medicaid: 'Medicaid',
  commercial: 'Commercial',
  medicare: 'Medicare',
}

export function payerType(segment: PayerMeta['marketSegment']): PayerType {
  if (segment.startsWith('medicaid')) return 'medicaid'
  if (segment.startsWith('medicare')) return 'medicare'
  return 'commercial'
}

/** One plan's answer for one class. */
export interface MedCell {
  guideId: string
  classId: string
  status: MedStatus
  /** The plan's own wording for the product. Empty when notListed/unknown. */
  labels: string[]
  /** Tier text, alternative note, or barrier reason, as the source states it. */
  tier: string | null
  restriction: string | null
  /** Set when the plan takes this product's brand over its generic (the pick, or a listed alternative's own
   * note says so): the brand it must be bought as. */
  requiredBrand?: string
  /** A conditional cell where the product is the plan's own pick, not just a listed alternative. */
  ownPick?: boolean
  /** The barrier behind a pa/nonformulary status: its outcome (pa, step, nonformulary) picks the law to cite. */
  item: PaItem | null
  verification: FormularyRecord['verification'] | null
  sources: Reference[]
  /** On a PA, not-covered or not-listed cell: what the plan offers instead (see planPick). */
  pick: PlanPick | null
  /** The guide's capture date and the record's own review date. */
  capturedAt: string
  lastReviewed: string | null
}

export interface MedPlan {
  stateCode: string
  payer: PayerMeta
  type: PayerType
  /** Best status across this plan's cells (a drug can sit in more than one class). */
  status: MedStatus
  cells: MedCell[]
  /** The documents those cells were read from (a plan can publish one per drug class), each at its best status. */
  documents: { url: string; name: string; status: MedStatus }[]
}

export interface MedState {
  stateCode: string
  region: string
  plans: MedPlan[]
  /** Best plan status in the state; drives the tile color. */
  best: MedStatus
  /** Every plan is preferred with no PA. Needs at least one plan. */
  allPreferred: boolean
  counts: Record<MedStatus, number>
  /** Plans where this is the pick but some patients need approval (counted under 'conditional'). */
  conditionalPicks: number
}

export interface MedMap {
  label: string
  states: MedState[]
  totals: Record<MedStatus, number>
  conditionalPicks: number
  plans: number
  byType: Record<PayerType, { plans: number; counts: Record<MedStatus, number> }>
}

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

/**
 * A drug asked for by its bare name means its tablet or capsule when every other listing of those words is an
 * extended or delayed release of it. A pen, patch, liquid or vial makes the name ambiguous again.
 */
function plainTablet(names: readonly string[], key: string): string | undefined {
  if (key.includes('~')) return undefined
  let plain: string | undefined
  for (const name of names) {
    const parts = productKey(name, aliases).split(' ')
    const forms = parts.filter((w) => w.startsWith('~'))
    if (parts.filter((w) => !w.startsWith('~')).join(' ') !== key) continue
    if (forms.some((w) => w !== '~po' && w !== '~er' && w !== '~dr')) return undefined
    if (forms.join(' ') === '~po') plain = name
  }
  return plain
}

/** The words of a product key that name the drug, with the dose forms left out. */
const drugWords = (name: string) =>
  productKey(name, aliases).split(' ').filter((w) => !w.startsWith('~') && !KEEP_FORM.has(w)).join(' ')

/** The same drug in its other forms (liquid, ER, injection), for a link that opened one of them. */
export function otherForms(names: readonly string[], med: string): string[] {
  const drug = drugWords(med)
  return names.filter((n) => n !== med && drugWords(n) === drug).sort((a, b) => a.localeCompare(b))
}

/**
 * The catalog product a `?med=` link names: the exact entry, else the entry for the same product
 * under another spelling ("DOVATO (dolutegravir/lamivudine)"), else the only entry naming it as a
 * whole word ("dovato"). Ambiguous or unknown → undefined; never a guess between two products.
 */
export function resolveMed(names: readonly string[], query: string): string | undefined {
  const q = query.trim()
  if (!q) return undefined
  if (names.includes(q)) return q
  const key = productKey(q, aliases)
  const same = names.filter((n) => productKey(n, aliases) === key)
  if (same.length === 1) return same[0]
  if (q.length < 3) return undefined
  const plain = plainTablet(names, key)
  if (plain) return plain
  const re = new RegExp(`(^|[^a-z0-9])${escape(q)}($|[^a-z0-9])`, 'i')
  const words = names.filter((n) => re.test(n))
  // "dovato" names one product; a bare brand never stands in for a combination it appears in.
  const lead = words.filter((n) => new RegExp(`^${escape(q)}\\b`, 'i').test(n))
  return words.length === 1 ? words[0] : lead.length === 1 ? lead[0] : undefined
}

/**
 * Every guide that must load to answer the question: all guides on the matched topics, so a
 * state whose plans never list the drug shows "not listed" instead of silently vanishing.
 */
export function guidesToLoad(scopes: readonly string[], options: readonly GuideSummary[]): string[] {
  const matched = new Set(scopes.map((s) => s.split('/')[0]))
  const topics = new Set(options.filter((g) => matched.has(g.id)).map((g) => g.topicId))
  return options.filter((g) => topics.has(g.topicId)).map((g) => g.id)
}

export function cellFor(guide: GuideView, record: FormularyRecord | undefined, classId: string, label: string): MedCell {
  const cell = statusCell(guide, record, classId, label)
  const barred = cell.status === 'pa' || cell.status === 'nonformulary' || cell.status === 'notListed'
  const brand = record && listedBrand(record, cell.labels)
  return { ...cell, pick: record && barred ? planPick(record, label) : null, ...(brand ? { requiredBrand: brand } : {}) }
}

/** The brand one of these listings must be filled as, if the record says so. */
function listedBrand(record: FormularyRecord, labels: readonly string[]): string | undefined {
  const pick = labels.includes(preferredLabel(record.preferredAgent)) ? requiredBrand(record) : undefined
  if (pick) return pick
  for (const a of record.alternatives ?? []) {
    const brand = labels.includes(a.drug) ? alternativeRequiredBrand(a.drug, a.note) : undefined
    if (brand) return brand
  }
  return undefined
}

/** What one cash block over several plans may price (see cashScope). */
export interface CashScope {
  /** Listings whose own price may show. */
  labels: string[]
  /** Set when a plan requires the brand: the brand's own price or link shows. */
  brand?: string
  /** The plans that require it, when other plans list the product without that requirement. */
  brandPlans?: string[]
}

/**
 * A plan that takes the brand over the generic says so about its own fills. The generic's price stays for the
 * plans that list the product without that rule; only when every plan listing it requires the brand does the
 * block show the brand alone. A plan that does not list the product says nothing either way.
 */
export function cashScope(plans: readonly { name: string; listed: readonly string[]; brand?: string }[]): CashScope {
  const requiring = plans.filter((p) => p.brand)
  const open = requiring.length ? plans.filter((p) => !p.brand && p.listed.length) : plans
  const labels = [...new Set(open.flatMap((p) => p.listed))]
  const brand = requiring[0]?.brand
  if (!brand) return { labels }
  return open.length ? { labels, brand, brandPlans: requiring.map((p) => p.name) } : { labels: [], brand }
}

/** What one finding (one row of a record) says on its own. */
export function readFinding(record: FormularyRecord, f: Finding & { matched: string }) {
  // Alternative: its note is the tier text. Barrier: the reason is the restriction. The
  // preferred pick (with or without its own PA): the record's tier and restriction.
  if (f.label === 'Alternative') return { status: 'alternative' as MedStatus, tier: f.detail, restriction: null, item: null }
  // Listed as an alternative, but its own note asks for PA, step therapy or clinical criteria: a barrier,
  // with the note as the reason so the state's decision clock shows beside it.
  if (f.label === ALTERNATIVE_DOUBTFUL) return { status: 'unknown' as MedStatus, tier: f.detail, restriction: null, item: null }
  if (f.label === ALTERNATIVE_WITH_REVIEW || f.label === ALTERNATIVE_NOT_COVERED) {
    // The listing's own note decides the kind; a class rule appended to it is a plan review.
    const outcome = alternativeBarrier(f.detail.split(` · ${CLASS_RULE_PREFIX}`)[0]) ?? 'pa'
    return {
      status: (outcome === 'nonformulary' ? 'nonformulary' : 'pa') as MedStatus,
      tier: null,
      restriction: f.detail,
      item: { drug: f.matched, outcome, reason: f.detail, sourceIds: f.sources },
    }
  }
  if (f.label === CONDITIONAL_REVIEW)
    return f.listed
      ? { status: 'conditional' as MedStatus, tier: null, restriction: f.detail, item: f.item ?? null }
      : { status: 'conditional' as MedStatus, ownPick: true, tier: record.tier ?? null, restriction: record.preferredRestriction ?? null, item: f.item ?? null }
  if (f.label !== 'Plan review required' && f.item)
    return { status: (f.item.outcome === 'nonformulary' ? 'nonformulary' : 'pa') as MedStatus, tier: null, restriction: f.item.reason, item: f.item }
  // A partly verified pick the plan lists (strength or form not printed, say) is still that
  // plan's preferred product, as its own card shows; only a pick the list does not confirm is
  // unknown. A document that says it does not carry the pick (medical benefit, carved out) answers neither PA
  // nor preferred, whatever its restriction text goes on to say. The cell keeps its verification level, and a
  // state earns its star on verified cells.
  // A record whose own tier says "Not covered" is a not-covered cell, not a preferred one, and gets the
  // formulary-exception item so the state's exception clock shows beside it (as for an exclusion in paRequired).
  if (coverageDenied(record))
    return {
      status: 'nonformulary' as MedStatus,
      tier: record.tier ?? null,
      restriction: record.preferredRestriction ?? null,
      item: { drug: record.preferredAgent.brand ?? record.preferredAgent.inn, outcome: 'nonformulary' as const, reason: record.preferredRestriction ?? 'Not covered', sourceIds: record.restrictionSourceIds },
    }
  // A tier that says "not on the PDL grid" while the criteria establish coverage through step therapy (NY
  // Medicaid Forteo) is a barrier, not an unknown: an explicit requirement outranks the unconfirmed tier.
  const status: MedStatus = f.item && statesPaRequired(record) ? 'pa' : coverageUnconfirmed(record) ? 'unknown' : f.item ? 'pa' : 'preferred'
  return { status, tier: record.tier ?? null, restriction: record.preferredRestriction ?? null, item: status === 'pa' ? (f.item ?? null) : null }
}

/** The one status rule: what this record says about the product. */
function statusCell(guide: GuideView, record: FormularyRecord | undefined, classId: string, label: string): Omit<MedCell, 'pick'> {
  const base = { guideId: guide.id, classId, capturedAt: guide.capturedAt }
  if (!record || record.verification === 'example')
    return {
      ...base,
      status: 'unknown',
      labels: [],
      tier: null,
      restriction: null,
      item: null,
      verification: record?.verification ?? null,
      sources: [],
      lastReviewed: record?.lastReviewed ?? null,
    }
  const hits = productFindings(record, label).map((f) => ({ label: f.matched, f }))
  const common = { verification: record.verification, lastReviewed: record.lastReviewed }
  if (!hits.length)
    return {
      ...base,
      ...common,
      status: record.sourceCompleteness ? 'unknown' : 'notListed',
      labels: [],
      tier: null,
      restriction: record.sourceCompleteness?.reason ?? null,
      item: null,
      sources: guide.resolveSources(record.coverageSourceIds),
    }
  const reads = hits.map(({ f }) => readFinding(record, f))
  const top = reads.reduce((a, b) => (STATUS_ORDER.indexOf(b.status) < STATUS_ORDER.indexOf(a.status) ? b : a))
  return {
    ...base,
    ...common,
    ...top,
    labels: [...new Set(hits.map((h) => h.label))],
    sources: guide.resolveSources([...new Set(hits.flatMap((h) => h.f.sources))]),
  }
}

const DEVICES = ['~mdi', '~dpi', '~smi', '~neb']
const ON_SURFACE = /^(?:cream|ointment|lotion|gel|foam|shampoo|topical|external)$/

/**
 * The route or device a label states ('~po', '~neb', '~td', ...), release forms aside. A cream or gel that
 * names no route is 'surface': it can be for the skin or vaginal. Empty when the label states none.
 */
function statedRoutes(label: string): string[] {
  // The label's own words only: the generated aliases would give "diclofenac gel" an oral form.
  // The key reads any "powder" as a dry-powder inhaler and any "syringe" as an injection; an oral powder
  // and an oral syringe are neither.
  let said = label
    .replace(/\boral syringes?\b/gi, 'oral')
    // "Inhalation aerosol powder, breath activated" ("aero powd") is a dry-powder inhaler, not a metered-dose
    // one. "Breath activated" alone is not: Qvar RediHaler is a breath-activated aerosol.
    .replace(/\baero(?:sol)?\.?,?\s+powd\w*/gi, 'dpi')
  // An inhaled capsule (tiotropium for a HandiHaler) is not an oral capsule.
  if (/inhal|handihaler/i.test(said)) said = said.replace(/\bcap(?:sule)?s?\b/gi, 'dpi')
  if (!/inhal/i.test(said)) said = said.replace(/\bpowder\b/gi, ' ')
  const words = rawProductKey(said).split(' ')
  const forms = words.filter((w) => w.startsWith('~') && w !== '~er' && w !== '~dr')
  if (forms.includes('~nasal')) return ['~nasal']
  const devices = forms.filter((w) => DEVICES.includes(w))
  // A capsule for a HandiHaler is an inhaler, not an oral capsule.
  if (devices.length) return devices
  // A nebulizer liquid that names no device: "solution for nebulization", "inhal soln".
  if (/nebuli[sz]|\binhal(?:ation|\.)?\)?\s+\(?(?:soln|solution|susp)/i.test(said))
    // one label can list the liquid with tablets, or with the levalbuterol tartrate inhaler
    return ['~neb', ...(forms.includes('~po') ? ['~po'] : []), ...(/levalbuterol tartrate/i.test(said) ? ['~mdi'] : [])]
  if (forms.length) return forms
  if (words.some((w) => ON_SURFACE.test(w))) return ['surface']
  // The product key drops "oral", so it is read from the label.
  return /\boral\b|\bchewable\b|\bodt\b|\bsyrup\b|\belixir\b/i.test(said) ? ['~po'] : []
}

const SURFACE_ROUTES = ['surface', '~td', '~vag']

/** False only when both labels state a route or device and they share none. */
function sameRoute(asked: readonly string[], other: readonly string[]): boolean {
  if (!asked.length || !other.length) return true
  return asked.some((a) => other.some((b) => a === b || (a === 'surface' && SURFACE_ROUTES.includes(b)) || (b === 'surface' && SURFACE_ROUTES.includes(a))))
}

/**
 * The plan's own pick in a class, or why the pick cannot be offered. `alternatives` are the listed drugs
 * with no barrier, in either case, less those in another route or device than the one asked about;
 * `otherForm` counts the ones left out for that.
 */
export type PlanPick = { alternatives: string[]; otherForm?: number } & (
  | { name: string; tier: string | null; restriction: string | null }
  | { reason: string }
)

const REVIEW_WORDS = { pa: 'prior authorization', step: 'step therapy', nonformulary: 'a formulary exception' } as const

/**
 * What to try instead of `drug` on this record: the plan's pick and the listed alternatives that carry no
 * barrier. Null when we hold no confirmed pick to offer, or when `drug` is the pick itself.
 */
export function planPick(record: FormularyRecord, drug?: string): PlanPick | null {
  if (record.verification === 'example') return null
  if (record.noCoveredAgent)
    return {
      reason: record.sourceCompleteness?.reason ?? ["This plan's list names no drug in this class in our data.", record.preferredRestriction]
        .filter(Boolean)
        .join(' '),
      alternatives: [],
    }
  const name = preferredLabel(record.preferredAgent)
  const asked = drug ? productKey(drug, aliases) : ''
  // Also the same name with no strength: a pick listing several forms keys apart from its own brand entry.
  if (asked && (asked === productKey(name, aliases) || drug!.toLowerCase() === name.split(' · ')[0]!.toLowerCase())) return null
  if (coverageDenied(record)) return null
  const review = preferredPaItem(record)
  const unconfirmed = coverageUnconfirmed(record)
  const needsReview = !!review && (statesPaRequired(record) || !unconfirmed)
  if (unconfirmed && !needsReview) return null
  // An alternative's own note can say it needs PA, and the same product can also sit in paRequired.
  const alternatives = (record.alternatives ?? [])
    .filter(
      (a) =>
        !alternativeRequest(record, a) &&
        !alternativeUnconfirmed(a.note) &&
        productKey(a.drug, aliases) !== asked &&
        // A request on the pick or a blocked listing, or one only some patients need.
        !productFindings(record, a.drug).some((f) => f.item && (!f.listed || f.label === CONDITIONAL_REVIEW)),
    )
    .map((a) => a.drug)
  const unbarred = [...new Set(alternatives)]
  const routes = drug ? statedRoutes(drug) : []
  const clear = unbarred.filter((a) => sameRoute(routes, statedRoutes(a)))
  const otherForm = unbarred.length - clear.length
  const listed = { alternatives: clear, ...(otherForm ? { otherForm } : {}) }
  if (review && needsReview)
    return {
      reason:
        `This plan's pick in this class, ${name}, needs ${REVIEW_WORDS[review.outcome]}.` +
        (classWideRule(record) && !unbarred.length ? ' The plan prints that rule for every drug in the class, so no listed alternative avoids it.' : ''),
      ...listed,
    }
  return { name, tier: record.tier ?? null, restriction: record.preferredRestriction ?? null, ...listed }
}

const best = (statuses: MedStatus[]): MedStatus =>
  statuses.reduce<MedStatus>((a, b) => (STATUS_ORDER.indexOf(b) < STATUS_ORDER.indexOf(a) ? b : a), 'unknown')

const zero = (): Record<MedStatus, number> => ({ preferred: 0, alternative: 0, conditional: 0, pa: 0, nonformulary: 0, notListed: 0, unknown: 0 })

/** The classes a product sits in, by topic, so every guide on that topic is read for the same ones. */
function scopeClasses(scopes: readonly string[], guides: readonly GuideView[]): Map<string, Set<string>> {
  const out = new Map<string, Set<string>>()
  for (const s of scopes) {
    const [gid, cid] = s.split('/')
    const g = guides.find((x) => x.id === gid)
    if (!g || !cid) continue
    out.set(g.topicId, (out.get(g.topicId) ?? new Set()).add(cid))
  }
  return out
}

const isConditionalPick = (p: MedPlan) => p.status === 'conditional' && p.cells.some((c) => c.status === 'conditional' && c.ownPick)

/**
 * Pure: the drug's status on every plan of every loaded guide. A plan is one payer in one state;
 * a payer that appears in two guides (two topics) is still one plan, at its best status.
 */
export function buildMedMap(label: string, scopes: readonly string[], guides: readonly GuideView[]): MedMap {
  const classesByTopic = scopeClasses(scopes, guides)
  const planMap = new Map<string, MedPlan>()
  const regions = new Map<string, string>()
  for (const guide of guides) {
    const classIds = [...(classesByTopic.get(guide.topicId) ?? [])]
    if (!classIds.length) continue
    regions.set(guide.stateCode, guide.region)
    for (const payer of guide.payers) {
      const key = `${guide.stateCode}|${payer.id}`
      const plan = planMap.get(key) ?? { stateCode: guide.stateCode, payer, type: payerType(payer.marketSegment), status: 'unknown' as MedStatus, cells: [], documents: [] }
      const cells = classIds.map((classId) => cellFor(guide, guide.getRecord(payer.id, classId), classId, label))
      plan.cells.push(...cells)
      plan.status = best(plan.cells.map((c) => c.status))
      const url = payer.formularyUrl
      if (url) {
        const status = best(cells.map((c) => c.status))
        const doc = plan.documents.find((d) => d.url === url)
        if (doc) doc.status = best([doc.status, status])
        else plan.documents.push({ url, name: payer.productName || payer.name, status })
      }
      planMap.set(key, plan)
    }
  }
  const totals = zero()
  const byType: MedMap['byType'] = {
    medicaid: { plans: 0, counts: zero() },
    commercial: { plans: 0, counts: zero() },
    medicare: { plans: 0, counts: zero() },
  }
  const byState = new Map<string, MedPlan[]>()
  for (const plan of planMap.values()) {
    totals[plan.status]++
    byType[plan.type].plans++
    byType[plan.type].counts[plan.status]++
    byState.set(plan.stateCode, [...(byState.get(plan.stateCode) ?? []), plan])
  }
  const states: MedState[] = [...byState.entries()]
    .map(([stateCode, plans]) => {
      const counts = zero()
      plans.forEach((p) => counts[p.status]++)
      const sorted = [...plans].sort((a, b) => STATUS_ORDER.indexOf(a.status) - STATUS_ORDER.indexOf(b.status) || a.payer.name.localeCompare(b.payer.name))
      return {
        stateCode,
        region: regions.get(stateCode) ?? stateCode,
        plans: sorted,
        best: best(plans.map((p) => p.status)),
        allPreferred: plans.length > 0 && plans.every((p) => p.status === 'preferred' && p.cells.some((c) => c.status === 'preferred' && c.verification === 'verified')),
        counts,
        conditionalPicks: plans.filter(isConditionalPick).length,
      }
    })
    .sort((a, b) => a.region.localeCompare(b.region))
  return { label, states, totals, conditionalPicks: [...planMap.values()].filter(isConditionalPick).length, plans: planMap.size, byType }
}

/**
 * The four answers a prescriber sorts plans by, folded from the six statuses. "Not listed in our data"
 * and "unknown" are both unconfirmed: neither says the plan covers or excludes the drug.
 */
export type Outcome = 'clear' | 'pa' | 'no' | 'unconfirmed'

export const OUTCOME_ORDER: readonly Outcome[] = ['clear', 'pa', 'no', 'unconfirmed']

export const OUTCOME_LABEL: Record<Outcome, string> = {
  clear: 'Covered, no barrier',
  pa: 'Needs PA or step',
  no: 'Not covered',
  unconfirmed: 'Unconfirmed',
}

export function outcomeOf(status: MedStatus): Outcome {
  if (status === 'preferred' || status === 'alternative') return 'clear'
  // A pick some patients need approval for is counted with the barriers: "no barrier" would be false for them.
  if (status === 'pa' || status === 'conditional') return 'pa'
  if (status === 'nonformulary') return 'no'
  return 'unconfirmed'
}

export type OutcomeCounts = Record<Outcome, number>

export const outcomeCounts = (statuses: Iterable<MedStatus>): OutcomeCounts => {
  const out: OutcomeCounts = { clear: 0, pa: 0, no: 0, unconfirmed: 0 }
  for (const s of statuses) out[outcomeOf(s)]++
  return out
}

export interface OutcomeRow {
  type: PayerType | 'all'
  plans: number
  counts: OutcomeCounts
}

/** Plans by outcome for each payer type that has any, then all plans together. Counts are plans, not states. */
export function outcomeTable(map: MedMap): OutcomeRow[] {
  const rows: OutcomeRow[] = []
  for (const type of Object.keys(map.byType) as PayerType[]) {
    const { plans, counts } = map.byType[type]
    if (plans > 0) rows.push({ type, plans, counts: outcomeCounts(STATUS_ORDER.flatMap((s) => Array<MedStatus>(counts[s]).fill(s))) })
  }
  rows.push({ type: 'all', plans: map.plans, counts: outcomeCounts(STATUS_ORDER.flatMap((s) => Array<MedStatus>(map.totals[s]).fill(s))) })
  return rows
}

/** Each state's plans by outcome. */
export const stateOutcomes = (state: MedState): OutcomeCounts => outcomeCounts(state.plans.map((p) => p.status))

/** States with at least one plan in the outcome, or every state for null. */
export function statesWithOutcome(map: MedMap, outcome: Outcome | null): MedState[] {
  return outcome === null ? map.states : map.states.filter((s) => stateOutcomes(s)[outcome] > 0)
}

export interface PlanDocument {
  url: string
  name: string
  /** State codes the document's plans are in, sorted. */
  states: string[]
  plans: number
  counts: OutcomeCounts
}

/**
 * Plans grouped by the list they are read from, so one national list reads once. Only documents used in
 * two or more states, most states first. Counts are plans, as everywhere else; a plan read from two
 * documents is counted under each, at what that document says.
 */
export function planDocuments(map: MedMap): PlanDocument[] {
  const groups = new Map<string, { stateCode: string; name: string; status: MedStatus }[]>()
  for (const state of map.states)
    for (const plan of state.plans)
      for (const { url, name, status } of plan.documents)
        groups.set(url, [...(groups.get(url) ?? []), { stateCode: plan.stateCode, name, status }])
  return [...groups]
    .map(([url, plans]) => {
      const names = new Map<string, number>()
      for (const p of plans) names.set(p.name, (names.get(p.name) ?? 0) + 1)
      return {
        url,
        // the wording most plans use; states sometimes print the same list under slightly different names
        name: [...names].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0]![0],
        states: [...new Set(plans.map((p) => p.stateCode))].sort(),
        plans: plans.length,
        counts: outcomeCounts(plans.map((p) => p.status)),
      }
    })
    .filter((d) => d.states.length > 1)
    .sort((a, b) => b.states.length - a.states.length || a.name.localeCompare(b.name))
}

export interface ClassPeer {
  /** productKey of the product, with the generated aliases. */
  key: string
  name: string
  /** True when `name` is a catalog entry, so the view can open it. */
  inCatalog: boolean
  plans: number
  counts: OutcomeCounts
}

/**
 * Every other product in the classes `label` sits in, counted by outcome over the same plans as `label`.
 * One pass over the records, with the same status rule as buildMedMap (statusCell): a plan whose record
 * does not name a product is unconfirmed for it.
 */
export function classPeers(label: string, scopes: readonly string[], guides: readonly GuideView[], catalogNames: readonly string[] = []): ClassPeer[] {
  const classesByTopic = scopeClasses(scopes, guides)
  const own = labelKey(label)
  const entry = new Map<string, string>()
  for (const name of catalogNames) if (!entry.has(labelKey(name))) entry.set(labelKey(name), name)
  const plans = new Set<string>()
  const peers = new Map<string, { plans: Map<string, MedStatus>; wordings: Map<string, number> }>()
  for (const guide of guides) {
    const classIds = [...(classesByTopic.get(guide.topicId) ?? [])]
    if (!classIds.length) continue
    for (const payer of guide.payers) {
      const planKey = `${guide.stateCode}|${payer.id}`
      plans.add(planKey)
      for (const classId of classIds) {
        const record = guide.getRecord(payer.id, classId)
        if (!record) continue
        const listed = new Map<string, Set<string>>()
        for (const e of medicationEntries(record)) {
          const key = labelKey(e.label)
          if (key && key !== own) listed.set(key, (listed.get(key) ?? new Set()).add(e.label))
        }
        for (const [key, labels] of listed) {
          const peer = peers.get(key) ?? { plans: new Map<string, MedStatus>(), wordings: new Map<string, number>() }
          peers.set(key, peer)
          for (const l of labels) {
            const head = l.split(' · ')[0]!
            peer.wordings.set(head, (peer.wordings.get(head) ?? 0) + 1)
          }
          // A catalog product is asked for by its catalog name, as opening it would. One without an
          // entry is asked for by each of this record's own wordings.
          const asked = entry.has(key) ? [entry.get(key)!] : [...labels]
          const status = best(asked.map((a) => statusCell(guide, record, classId, a).status))
          const before = peer.plans.get(planKey)
          peer.plans.set(planKey, before ? best([before, status]) : status)
        }
      }
    }
  }
  return [...peers]
    .map(([key, peer]) => {
      const counts = outcomeCounts(peer.plans.values())
      counts.unconfirmed += plans.size - peer.plans.size
      const name = entry.get(key) ?? [...peer.wordings].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0]![0]
      return { key, name, inCatalog: entry.has(key), plans: plans.size, counts }
    })
    .sort((a, b) => b.counts.clear - a.counts.clear || a.counts.no - b.counts.no || a.name.localeCompare(b.name))
}
