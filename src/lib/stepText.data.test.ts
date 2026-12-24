// `stepTherapy` is prose on the card; no status is read from it. A step or PA that binds the pick or a listing
// has to be in preferredPaRequired/Conditional, the restriction or the listing's note.
import { describe, expect, it } from 'vitest'
import data from '../data/formulary.json'
import type { Formulary, FormularyRecord } from '../types/formulary'
import { alternativeConditional, conditionalPaItem, preferredNeedsPa } from './paRequest'

const guides = (data as unknown as Formulary).guides

describe('New York Medicaid ADHD: class conditions bind every preferred agent', () => {
  const records = guides.find((g) => g.id === 'ny-adhd')!.records.filter((r) => r.payerId === 'ny-medicaid')
  it('asks some patients for PA on the pick and its preferred alternatives', () => {
    expect(records).toHaveLength(3)
    for (const r of records) {
      expect(preferredNeedsPa(r), r.classId).toBe(false)
      expect(conditionalPaItem(r), r.classId).toBeDefined()
      const alternatives = r.alternatives ?? []
      expect(alternatives.length, r.classId).toBeGreaterThan(0)
      for (const a of alternatives) expect(alternativeConditional(a.note), `${r.classId} ${a.drug}`).toBe(true)
    }
  })
})

describe('step text that does not bind the pick', () => {
  const base = guides[0]!.records[0]!
  const read = (stepTherapy: string) => {
    const record: FormularyRecord = { ...base, stepTherapy, preferredRestriction: undefined, tier: undefined, preferredPaRequired: undefined, preferredPaConditional: undefined, preferredCriteria: undefined, noCoveredAgent: false }
    return [preferredNeedsPa(record), conditionalPaItem(record) !== undefined]
  }
  it.each([
    'Step therapy applies to brand Livalo only.',
    'Non-preferred agents: trial of 2 preferred agents required.',
    'Preferred finasteride 5 mg must be tried first; non-preferred 5-ARI products are step order 8.',
    'No step therapy on generic transdermal estradiol.',
  ])('reads no barrier: %s', (text) => {
    expect(read(text)).toEqual([false, false])
  })
})
