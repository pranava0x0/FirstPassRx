import { describe, expect, it } from 'vitest'
import type { PayerMeta } from '../types/formulary'
import { guideOptions, loadGuideView } from './formulary'
import { buildMedMap, planDocuments, type MedMap, type MedPlan, type MedStatus } from './medicationMap'

const plan = (stateCode: string, url: string, status: MedStatus, productName = 'List', id = stateCode + url): MedPlan => ({
  stateCode,
  type: 'commercial',
  status,
  cells: [],
  documents: url ? [{ url, name: productName || 'Payer', status }] : [],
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
  it('counts a plan under each document it is read from, at what that document says', () => {
    const two = (stateCode: string): MedPlan => ({
      ...plan(stateCode, 'first', 'preferred'),
      documents: [
        { url: 'first', name: 'First', status: 'preferred' },
        { url: 'second', name: 'Second', status: 'pa' },
      ],
    })
    const rows = planDocuments(map([two('OH'), two('NY')]))
    expect(rows.map((r) => [r.url, r.plans, r.counts.clear, r.counts.pa])).toEqual([
      ['first', 2, 2, 0],
      ['second', 2, 0, 2],
    ])
  })
  it('returns nothing for no documents', () => {
    expect(planDocuments(map([]))).toEqual([])
  })
})

// Real data: a payer whose guides cite different documents is read under each of them.
it('keeps every document a plan’s guides cite', async () => {
  const all = await Promise.all(guideOptions.filter((g) => g.stateCode === 'MA' || g.stateCode === 'IL').map((g) => loadGuideView(g.id)))
  const byPlan = new Map<string, Set<string>>()
  for (const g of all) for (const p of g.payers) if (p.formularyUrl) byPlan.set(`${g.stateCode}|${p.id}`, (byPlan.get(`${g.stateCode}|${p.id}`) ?? new Set()).add(p.formularyUrl))
  const [key, urls] = [...byPlan].find(([, u]) => u.size > 1)!
  const mine = all.filter((g) => g.payers.some((p) => `${g.stateCode}|${p.id}` === key))
  const scopes = mine.flatMap((g) => g.activeClasses.map((c) => `${g.id}/${c.id}`))
  const built = buildMedMap('atorvastatin', scopes, mine)
  const found = built.states.flatMap((s) => s.plans).find((p) => `${p.stateCode}|${p.payer.id}` === key)!
  expect(found.documents.map((d) => d.url).sort()).toEqual([...urls].sort())
})
