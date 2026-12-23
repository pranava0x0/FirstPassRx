import { describe, expect, it } from 'vitest'
import data from '../data/formulary.json'
import type { FormularyRecord, PaItem } from '../types/formulary'
import { preferredAlternatives } from './paRequest'
import fixture from './preferredListings.fixture.json'

// The records that lost plan-preferred listings when PA and step drugs moved to paRequired. The
// fixture is origin/main's list for each, split by reading main's note: `preferred` must still be
// listed; `notPreferred` matched the word "preferred" without saying it of that drug ("not a
// preferred product", "same restriction as the preferred pick") and must stay out.
const records = new Map(
  (data.guides as unknown as { id: string; records: FormularyRecord[] }[]).flatMap((g) =>
    g.records.map((r): [string, FormularyRecord] => [`${g.id}/${r.payerId}/${r.classId}`, r]),
  ),
)
const cases = Object.entries(fixture.records)

describe('plan-preferred listings after the PA/step move', () => {
  it('reads the fixture', () => {
    expect(cases).toHaveLength(35)
  })

  it.each(cases)('%s', (key, { preferred, notPreferred }) => {
    const names = preferredAlternatives(records.get(key)!, { drug: '' } as PaItem)
    expect(preferred.filter((n) => !names.includes(n))).toEqual([])
    expect(notPreferred.filter((n) => names.includes(n))).toEqual([])
  })
})
