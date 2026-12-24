import { describe, expect, it } from 'vitest'
import data from '../data/formulary.json'
import type { Guide } from '../types/formulary'

// A reason is read at the counter: it opens with what the plan asks for, not with where the drug sits on a list.
const OPENS_WITH_STANDING = /^\s*not[\s-]+preferred\b/i

const reasons = (data as unknown as { guides: Guide[] }).guides.flatMap((g) =>
  g.records
    .filter((r) => r.classId === 'constipation-opioid')
    .flatMap((r) => r.paRequired.map((p) => ({ at: `${g.id} ${r.payerId} ${p.drug}`, reason: p.reason }))),
)

describe('opioid-induced constipation PA reasons', () => {
  it('has reasons to examine', () => expect(reasons.length).toBeGreaterThan(0))

  it('recognizes the opening it rejects', () => {
    expect(OPENS_WITH_STANDING.test('Not preferred: PA required')).toBe(true)
    expect(OPENS_WITH_STANDING.test('Prior authorization required; not preferred on the PDL')).toBe(false)
  })

  it('leads with the requirement', () => {
    expect(reasons.filter((x) => OPENS_WITH_STANDING.test(x.reason)).map((x) => `${x.at}: ${x.reason}`)).toEqual([])
  })
})
