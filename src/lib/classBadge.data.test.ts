// A class-wide PA badge must not sit on a listing whose own note says it needs no PA. Where the plan's page
// shows the class rule does cover that listing, the record's note is what has to change.
import { describe, expect, it } from 'vitest'
import data from '../data/formulary.json'
import type { Formulary } from '../types/formulary'
import { alternativeRequest, classWideRule, preferredNeedsPa, statesNoPa } from './paRequest'

const guides = (data as unknown as Formulary).guides

describe('class rules against the listing\'s own note', () => {
  it('no alternative has both a no-PA note and a class badge, and no record says both', () => {
    let classBadged = 0
    const bad: string[] = []
    for (const g of guides)
      for (const r of g.records)
        for (const a of r.alternatives ?? []) {
          const scope = alternativeRequest(r, a)?.scope
          if (scope === 'class') classBadged += 1
          if (statesNoPa(a.note) && (scope === 'class' || classWideRule(r)))
            bad.push(`${g.id}/${r.payerId}/${r.classId}: ${a.drug}: ${a.note}`)
        }
    expect(classBadged).toBeGreaterThan(50)
    expect(bad).toEqual([])
  })

  it('leaves North Carolina Medicaid Mavyret, which the PDL exempts from prior approval, unbadged', () => {
    const r = guides.find((g) => g.id === 'nc-hepatitis-c')!.records.find((r) => r.payerId === 'nc-medicaid')!
    const mavyret = r.alternatives!.filter((a) => a.drug.startsWith('Mavyret'))
    expect(mavyret).toHaveLength(2)
    for (const a of mavyret) expect(alternativeRequest(r, a), a.drug).toBeUndefined()
    expect(preferredNeedsPa(r)).toBe(false)
  })
})
