import { describe, expect, it } from 'vitest'
import type { PayerMeta } from '../types/formulary'
import { planDocuments, type MedMap, type MedPlan, type MedStatus } from './medicationMap'

const plan = (stateCode: string, url: string, status: MedStatus, productName = 'List', id = stateCode + url): MedPlan => ({
  stateCode,
  type: 'commercial',
  status,
  cells: [],
  payer: { id, name: 'Payer', productName, formularyUrl: url } as PayerMeta,
})
const map = (plans: MedPlan[]): MedMap =>
  ({ states: [...new Set(plans.map((p) => p.stateCode))].map((c) => ({ stateCode: c, plans: plans.filter((p) => p.stateCode === c) })) }) as MedMap

describe('planDocuments', () => {
  it('keeps only documents in two or more states, most states first', () => {
    const rows = planDocuments(
      map([
        plan('OH', 'u1', 'preferred'),
        plan('NY', 'u1', 'pa', 'List (NY)'),
        plan('TX', 'u1', 'notListed'),
        plan('OH', 'u2', 'preferred', 'Two'),
        plan('NY', 'u2', 'nonformulary', 'Two'),
        // two payers, one state: not a multi-state document
        plan('OH', 'u3', 'preferred', 'Medicaid', 'a'),
        plan('OH', 'u3', 'preferred', 'Medicaid', 'b'),
      ]),
    )
    expect(rows.map((r) => r.url)).toEqual(['u1', 'u2'])
    expect(rows[0]).toEqual({
      url: 'u1',
      name: 'List',
      states: ['NY', 'OH', 'TX'],
      plans: 3,
      counts: { clear: 1, pa: 1, no: 0, unconfirmed: 1 },
    })
  })
  it('falls back to the payer name, and returns nothing for no documents', () => {
    expect(planDocuments(map([plan('OH', 'u', 'pa', ''), plan('NY', 'u', 'pa', '')]))[0]!.name).toBe('Payer')
    expect(planDocuments(map([]))).toEqual([])
  })
})
