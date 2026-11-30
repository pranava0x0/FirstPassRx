import type { FormularyRecord, PaItem } from '../types/formulary'
import { medicationEntries, productKey } from './medicationEntries.mjs'
import aliases from '../data/generated/medication-aliases.json'
import { preferredPaItem } from './paRequest'

export interface Finding {
  label: string
  detail: string
  sources: string[]
  item?: PaItem
}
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
      result.push({ label: 'Alternative', detail: alt.note ?? 'Listed alternative', sources: alt.sourceIds })
    } else {
      const item = preferredPaItem(record)
      result.push({
        label: item
          ? 'Plan review required'
          : record.preferredRestriction
            ? 'Plan restriction'
            : 'First-pass option',
        detail: [record.tier, record.preferredRestriction, record.boglActive && record.boglNote]
          .filter(Boolean)
          .join(' · '),
        sources: [...new Set([...record.coverageSourceIds, ...record.restrictionSourceIds])],
        item,
      })
    }
  }
  return result
}

/** Findings for every listing of the same product in this record, whatever the plan calls it. Each
 *  carries the plan's own wording (`matched`) so a different strength or spelling stays visible. */
// Strengths a label names: "500mg/850mg/1000mg" → 500, 850, 1000; "50-300 mg" → 50, 300.
const strengths = (label: string) =>
  new Set([...label.matchAll(/(\d+(?:\.\d+)?)(?=\s*(?:mg|mcg|g|ml|%|units?)\b|\s*[/-]\s*\d)/gi)].map((m) => Number(m[1])))
const BARRIER = new Set(['PA required', 'Step therapy', 'Nonformulary'])

export function productFindings(record: FormularyRecord, label: string): (Finding & { matched: string })[] {
  const key = productKey(label, aliases)
  if (!key) return []
  const labels = [...new Set(medicationEntries(record).map((e) => e.label))].filter((l) => productKey(l, aliases) === key)
  const all = labels.flatMap((matched) => findings(record, matched).map((f) => ({ ...f, matched })))
  // The product key ignores strength, but a barrier printed for named strengths belongs to those
  // strengths (UHC NY: metformin 625/750 mg excluded, 500/850/1000 mg tier 1). Asked about a
  // strength the plan lists freely, leave other strengths' barriers off; asked about the barred
  // strength, leave the other strengths' free listing off. Anything else stays as the plan wrote it.
  const asked = strengths(label)
  // The same dose in the other unit (0.1 mg, 100 mcg) counts as the same strength, so a barrier
  // written in mcg is not dropped because the question was asked in mg.
  const same = (n: number) => [n, n * 1000, n / 1000].some((x) => [...asked].some((a) => Math.abs(a - x) < 1e-9 * Math.max(1, a)))
  const shared = (l: string) => [...strengths(l)].some(same)
  const other = (l: string) => strengths(l).size > 0 && !shared(l)
  const barred = (f: Finding) => BARRIER.has(f.label)
  if (all.some((f) => !barred(f) && shared(f.matched))) return all.filter((f) => !(barred(f) && other(f.matched)))
  if (all.some((f) => barred(f) && shared(f.matched))) return all.filter((f) => barred(f) || !other(f.matched))
  return all
}
