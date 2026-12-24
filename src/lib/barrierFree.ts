import type { FormularyRecord } from '../types/formulary'
import {
  alternativeBarrier,
  classWideConditionalRule,
  classWideRule,
  conditionalPaItem,
  coverageDenied,
  coverageUnconfirmed,
  preferredPaItem,
} from './paRequest'

/** The notes on this record that the app shows as free of PA, step therapy and conditions. */
export function barrierFreeNotes(record: FormularyRecord): { drug: string; note: string; alternative?: number }[] {
  if (record.verification === 'example') return []
  const notes: { drug: string; note: string; alternative?: number }[] = []
  // A class-wide rule reaches every alternative, so none of them reads as barrier-free.
  if (!classWideRule(record) && !classWideConditionalRule(record))
    (record.alternatives ?? []).forEach((alt, i) => {
      if (alt.note && !alternativeBarrier(alt.note)) notes.push({ drug: alt.drug, note: alt.note, alternative: i })
    })
  if (
    !record.noCoveredAgent && !preferredPaItem(record) && !conditionalPaItem(record) &&
    !coverageDenied(record) && !coverageUnconfirmed(record)
  )
    // The card prints the tier beside the restriction, and a tier sometimes holds the condition.
    for (const note of [record.preferredRestriction, record.tier])
      if (note) notes.push({ drug: record.preferredAgent.inn, note })
  return notes
}
