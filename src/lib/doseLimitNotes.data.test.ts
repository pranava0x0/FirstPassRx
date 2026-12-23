import { describe, expect, it } from 'vitest'
import data from '../data/formulary.json'
import type { Formulary } from '../types/formulary'
import { alternativeBarrier, preferredNeedsPa } from './paRequest'

// A PA that starts above one dose a day is a quantity limit, with or without "no PA" elsewhere in the note.
describe('Connecticut dose limits', () => {
  const records = (data as unknown as Formulary).guides.filter((g) => g.id.startsWith('ct-')).flatMap((g) => g.records)

  it('do not read as a PA barrier', () => {
    expect(alternativeBarrier('Preferred; DX code required (PDL p. 8); PA only above 1/day of 10, 20 or 30 mg (Optimal Dose List)')).toBeUndefined()
    const notes = records.flatMap((r) => r.alternatives ?? []).filter((a) => /PA only above 1\/day/.test(a.note ?? ''))
    expect(notes.length).toBeGreaterThan(20)
    for (const a of notes) expect(alternativeBarrier(a.note), a.drug).toBeUndefined()
    const picks = records.filter((r) => /^(PA only above|On the state Optimal Dose List)/.test(r.preferredRestriction ?? ''))
    expect(picks.length).toBeGreaterThan(5)
    for (const r of picks) expect(preferredNeedsPa(r), r.preferredAgent.inn).toBe(false)
  })
})
