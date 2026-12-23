import { expect, it } from 'vitest'
import data from '../data/formulary.json'
import type { Guide } from '../types/formulary'

// "nonformulary" reads as not covered and, for Medicaid, hides the authorization request.
it('files no drug as nonformulary when its reason says service authorization gets it', () => {
  const wrong = (data as unknown as { guides: Guide[] }).guides.flatMap((g) =>
    g.records.flatMap((r) =>
      (r.paRequired ?? [])
        .filter((a) => a.outcome === 'nonformulary' && /^Service authorization required/i.test(a.reason))
        .map((a) => `${g.id}/${r.payerId}/${r.classId}: ${a.drug}`),
    ),
  )
  expect(wrong).toEqual([])
})
