import type { FormularyRecord, PaItem } from '../types/formulary'
import { medicationEntries, productKey } from './medicationEntries.mjs'
import aliases from '../data/generated/medication-aliases.json'
import { alternativeRequest, alternativeUnconfirmed, conditionalPaItem, preferredPaItem } from './paRequest'

export interface Finding {
  label: string
  detail: string
  sources: string[]
  item?: PaItem
  /** The finding is for a listed alternative, so the record's own tier and restriction do not describe it. */
  listed?: boolean
}
/** Finding label for a listed alternative whose own note states PA, step therapy or clinical criteria. */
export const ALTERNATIVE_WITH_REVIEW = 'Alternative, plan review required'
/** Finding label for a listing whose own note says the plan does not cover it (non-formulary, not covered). */
export const ALTERNATIVE_NOT_COVERED = 'Listed as not covered'

/** Finding label for a listing whose own note says its coverage is not confirmed. */
export const ALTERNATIVE_DOUBTFUL = 'Alternative, coverage not confirmed'

/** Opens the class rule in a finding's detail, after the listing's own note. */
export const CLASS_RULE_PREFIX = 'Class rule: '

/** The pick needs sign-off for some patients only (record.preferredPaConditional). */
export const CONDITIONAL_REVIEW = 'Approval for some patients'

export function findings(record: FormularyRecord, label: string): Finding[] {
  const result: Finding[] = []
  for (const entry of medicationEntries(record)) {
    if (entry.label !== label) continue
    if (entry.kind === 'barrier') {
      const item = record.paRequired[entry.index]!
      result.push({
        label: { pa: 'PA required', step: 'Step therapy', nonformulary: 'Nonformulary' }[item.outcome],
        detail: item.reason,
        sources: item.sourceIds,
        item,
      })
    } else if (entry.kind === 'alternative') {
      const alt = record.alternatives![entry.index]!
      // An alternative whose own note, or a rule for its whole class, asks for sign-off is covered, but not a
      // first-pass option.
      const request = alternativeRequest(record, alt)
      const rule = request && request.item.reason !== alt.note ? request.item.reason : undefined
      result.push({
        label:
          request?.item.outcome === 'nonformulary' ? ALTERNATIVE_NOT_COVERED
          : request?.scope === 'some' ? CONDITIONAL_REVIEW
          : request ? ALTERNATIVE_WITH_REVIEW
          : alternativeUnconfirmed(alt.note) ? ALTERNATIVE_DOUBTFUL
          : 'Alternative',
        detail: rule ? [alt.note, `${CLASS_RULE_PREFIX}${rule}`].filter(Boolean).join(' · ') : alt.note ?? 'Listed alternative',
        sources: alt.sourceIds,
        listed: true,
        ...(request ? { item: request.item } : {}),
      })
    } else {
      const item = preferredPaItem(record)
      const some = item ? undefined : conditionalPaItem(record)
      result.push({
        label: item
          ? 'Plan review required'
          : some
          ? CONDITIONAL_REVIEW
          : record.preferredRestriction
            ? 'Plan restriction'
            : 'First-pass option',
        detail: [record.tier, record.preferredRestriction, record.boglActive && record.boglNote]
          .filter(Boolean)
          .join(' · '),
        sources: [...new Set([...record.coverageSourceIds, ...record.restrictionSourceIds])],
        item: item ?? some,
      })
    }
  }
  return result
}

/** Findings for every listing of the same product in this record, whatever the plan calls it. Each
 *  carries the plan's own wording (`matched`) so a different strength or spelling stays visible. */
type Strength = { amount: number; unit: string; upper?: number }
// Preserve dimensions while normalizing mass to mg. Concentrations are one strength,
// so sharing a denominator (e.g. 5 mL) never makes different concentrations equivalent.
function strengths(label: string): Strength[] {
  // US numeric grouping is part of one number, before commas can denote dose lists.
  label = label.replace(/(?<![\d.])\d{1,3}(?:,\d{3})+(?:\.\d+)?(?!\d)/g, n => n.replaceAll(',', ''))
  const out: Strength[] = []
  const normalized = (amount: number, unit: string): Strength => {
    // Semisolid labels express percent by mass: 0.01% = 0.1 mg/g = 0.0001 mg/mg.
    // Keep a liquid's unspecified percentage basis distinct from a mass/volume ratio.
    if (unit === '%' && /\b(?:cream|ointment|gel)\b/i.test(label))
      return { amount: amount / 100, unit: 'mg/mg' }
    // The existing cash rules use the same labeled albuterol HFA equivalence.
    // Keep this conversion out of nebulizer, oral and unrelated inhaler products.
    if (unit.toLowerCase() === 'mcg' && amount === 108 &&
      /\b(?:albuterol|ventolin|proair|proventil)\b/i.test(label) && /\bhfa\b/i.test(label) &&
      !/\b(?:nebulizer|nebulization|tablet|syrup)\b/i.test(label)) amount = 90
    const mass = { g: 1000, mg: 1, mcg: 0.001 }[unit.toLowerCase()]
    return { amount: amount * (mass ?? 1), unit: mass ? 'mg' : unit.toLowerCase().replace(/^units$/, 'unit') }
  }
  const ranges = label.replace(/(\d+(?:\.\d+)?)\s*(mcg|mg|meq|ml|g|%|units?)?\s*([-–—])\s*(\d+(?:\.\d+)?)\s*(mcg|mg|meq|ml|g|%|units?)(?![a-z])(?:\s*\/\s*(?:(\d+(?:\.\d+)?)\s*)?(ml|g)\b)?/gi,
    (match, lo: string, loUnit: string | undefined, dash: string, hi: string, unit: string,
      denominator: string | undefined, denominatorUnit: string | undefined) => {
      // A bare hyphen can separate combination doses; require explicit range wording.
      if (dash === '-' && !/\b(?:range|multiple strengths)\b/i.test(label)) return match
      const low = normalized(Number(lo), loUnit ?? unit), high = normalized(Number(hi), unit)
      if (low.unit !== high.unit) return match
      const basis = denominatorUnit ? normalized(Number(denominator ?? 1), denominatorUnit) : undefined
      out.push({ amount: Math.min(low.amount, high.amount) / (basis?.amount ?? 1),
        upper: Math.max(low.amount, high.amount) / (basis?.amount ?? 1),
        unit: basis ? `${low.unit}/${basis.unit}` : low.unit })
      return ' '
    })
  const rest = ranges.replace(/(\d+(?:\.\d+)?(?:\s*[,/]\s*\d+(?:\.\d+)?)*)\s*(mcg|mg|g|units?)\s*\/\s*(?:(\d+(?:\.\d+)?)\s*)?(ml|g)\b/gi,
    (_match, dose: string, doseUnit: string, volume: string | undefined, volumeUnit: string) => {
      const denominator = normalized(Number(volume ?? 1), volumeUnit)
      // Each discrete numerator shares both the dose unit and the concentration basis.
      for (const value of dose.split(/[,/]/)) {
        const numerator = normalized(Number(value.trim()), doseUnit)
        out.push({ amount: numerator.amount / denominator.amount, unit: `${numerator.unit}/${denominator.unit}` })
      }
      return ' '
    })
  for (const match of rest.matchAll(/(\d+(?:\.\d+)?(?:\s*[,/-]\s*\d+(?:\.\d+)?)*)\s*(mcg|mg|meq|ml|g|%|units?)(?![a-z])/gi))
    for (const value of match[1]!.split(/[,/-]/)) out.push(normalized(Number(value.trim()), match[2]!))
  return out
}

// Forms of one product can share a key (a pen and a vial, a tablet and a capsule), yet a plan can treat them
// differently. A label counts as naming a form only when it names exactly one.
const FORMS = {
  vial: /\bvials?\b/i,
  pen: /\b(?:pens?|kwikpens?|flexpens?|flextouch|solostar)\b/i,
  tablet: /\b(?:tablets?|tabs?)\b/i,
  capsule: /\b(?:capsules?|caps?)\b/i,
}
function namedForm(label: string): string | undefined {
  const named = Object.entries(FORMS).filter(([, pattern]) => pattern.test(label))
  return named.length === 1 ? named[0]![0] : undefined
}
// Nor does the key tell a 6-day dose pack from a 10-day one, or AirDuo 55/14 from 113/14: the numbers are
// stripped, and strengths() reads only those with a unit.
const variants = (label: string): string[] =>
  [...label.split(' · ')[0]!.matchAll(/(\d+)[- ]day\b|(?<![\d./])(\d+\/\d+)(?![\d./])(?!\s*(?:mg|mcg|ml|g\b|%|units?))/gi)].map(
    (m) => m[1] ?? m[2]!,
  )

// The key is regex work and labels repeat across thousands of records, so it is computed once per label.
const keys = new Map<string, string>()
export function labelKey(label: string): string {
  let key = keys.get(label)
  if (key === undefined) keys.set(label, (key = productKey(label, aliases)))
  return key
}

export function productFindings(record: FormularyRecord, label: string): (Finding & { matched: string })[] {
  const key = labelKey(label)
  if (!key) return []
  const labels = [...new Set(medicationEntries(record).map((e) => e.label))].filter((l) => labelKey(l) === key)
  const all = labels.flatMap((matched) => findings(record, matched).map((f) => ({ ...f, matched })))
  // A named strength belongs to that finding in every role and plan. If all of a plan's
  // named strengths differ from the request, return no findings (coverage remains unknown).
  // A listing with no named strength remains visible under the plan's own wording.
  // When the request names a form and the plan lists that one by name, listings of other forms are not about
  // this request. The same for a day count or a ratio.
  const want = namedForm(label)
  const byForm = want && all.some((f) => namedForm(f.matched) === want) ? all.filter((f) => (namedForm(f.matched) ?? want) === want) : all
  const count = variants(label)
  const shares = (f: { matched: string }) => variants(f.matched).some((n) => count.includes(n))
  const sameForm = byForm.some(shares) ? byForm.filter((f) => !variants(f.matched).length || shares(f)) : byForm
  const asked = strengths(label)
  if (!asked.length) return sameForm
  return sameForm.filter(f => {
    const listed = strengths(f.matched)
    return !listed.length || listed.some(s => asked.some(a => {
      const epsilon = 1e-9 * Math.max(1, a.upper ?? a.amount, s.upper ?? s.amount)
      return a.unit === s.unit && a.amount <= (s.upper ?? s.amount) + epsilon && s.amount <= (a.upper ?? a.amount) + epsilon
    }))
  })
}
