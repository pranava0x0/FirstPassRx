import type { FormularyRecord, PaItem } from '../types/formulary'
import { medicationEntries, productKey } from './medicationEntries.mjs'
import aliases from '../data/generated/medication-aliases.json'
import { alternativeBarrier, alternativeConditional, classWideConditionalRule, classWideRule, conditionalPaItem, preferredPaItem } from './paRequest'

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
      // An alternative whose own note asks for sign-off is covered, but not a first-pass option.
      const barrier = alternativeBarrier(alt.note)
      // A rule the plan prints for the whole class reaches this listing too, whatever its own note says.
      const classRule = barrier ? undefined : classWideRule(record)
      const someRule = barrier || classRule ? undefined : classWideConditionalRule(record)
      const rule = classRule ?? someRule
      // PA for some patients: by the listing's own note, or by a class rule that reaches it.
      const some = someRule ?? (alternativeConditional(alt.note) && !classWideRule(record) ? alt.note : undefined)
      result.push({
        label:
          barrier === 'nonformulary' ? ALTERNATIVE_NOT_COVERED
          : some ? CONDITIONAL_REVIEW
          : barrier || classRule ? ALTERNATIVE_WITH_REVIEW
          : 'Alternative',
        detail: rule ? [alt.note, `${CLASS_RULE_PREFIX}${rule}`].filter(Boolean).join(' · ') : alt.note ?? 'Listed alternative',
        sources: alt.sourceIds,
        listed: true,
        // The worksheet is for this listing, under its own note or the class's rule.
        ...(some ? { item: { drug: alt.drug, outcome: 'pa' as const, reason: some, sourceIds: someRule ? record.restrictionSourceIds : alt.sourceIds } } : {}),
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
  const asked = strengths(label)
  if (!asked.length) return all
  return all.filter(f => {
    const listed = strengths(f.matched)
    return !listed.length || listed.some(s => asked.some(a => {
      const epsilon = 1e-9 * Math.max(1, a.upper ?? a.amount, s.upper ?? s.amount)
      return a.unit === s.unit && a.amount <= (s.upper ?? s.amount) + epsilon && s.amount <= (a.upper ?? a.amount) + epsilon
    }))
  })
}
