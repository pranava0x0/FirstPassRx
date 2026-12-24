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

// The medication views match a product by its label and form, so a Relistor the list prints must name one.
// A list that prints no Relistor at all has no form to name.
describe('Relistor labels', () => {
  const items = (data as unknown as { guides: Guide[] }).guides.flatMap((g) =>
    g.records
      .filter((r) => r.classId === 'constipation-opioid')
      .flatMap((r) => [
        ...(r.alternatives ?? []).map((x) => ({ drug: x.drug, why: x.note ?? '' })),
        ...r.paRequired.map((x) => ({ drug: x.drug, why: x.reason })),
      ])
      .filter((x) => /relistor|methylnaltrexone/i.test(x.drug)),
  )

  it('names the injection or the tablet unless the list prints neither', () => {
    expect(items.length).toBeGreaterThan(0)
    const formless = items.filter((x) => !/\b(injection|tablet)\b/i.test(x.drug))
    expect(formless.filter((x) => !/^Not (listed|in Table)/.test(x.why))).toEqual([])
  })
})
