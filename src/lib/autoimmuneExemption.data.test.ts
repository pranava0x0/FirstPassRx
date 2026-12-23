import { describe, expect, it } from 'vitest'
import data from '../data/formulary.json'
import type { Formulary } from '../types/formulary'
import { alternativeConditional } from './paRequest'

describe("New Mexico's autoimmune exemption", () => {
  it('reads as approval for some patients, not as plain PA', () => {
    const notes = (data as unknown as Formulary).guides
      .filter((g) => g.id === 'nm-immunology')
      .flatMap((g) => g.records.flatMap((r) => r.alternatives ?? []))
      .filter((a) => /unless used for an autoimmune disorder/.test(a.note ?? ''))
    expect(notes).toHaveLength(11)
    for (const a of notes) expect(alternativeConditional(a.note), a.drug).toBe(true)
  })
})
