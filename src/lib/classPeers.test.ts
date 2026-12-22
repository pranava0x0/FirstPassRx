import { describe, expect, it } from 'vitest'
import type { FormularyRecord } from '../types/formulary'
import type { GuideView } from './formulary'
import { buildMedMap, classPeers, outcomeCounts } from './medicationMap'

const rec = (payerId: string, inn: string, over: Partial<FormularyRecord> = {}) =>
  ({
    payerId,
    classId: 'c',
    preferredAgent: { inn, brand: null, strength: '10 mg' },
    alternatives: [],
    paRequired: [],
    verification: 'verified',
    coverageSourceIds: [],
    restrictionSourceIds: [],
    lastReviewed: '2026-01-01',
    ...over,
  }) as unknown as FormularyRecord

const guide = (stateCode: string, records: FormularyRecord[]) =>
  ({
    id: stateCode.toLowerCase(),
    topicId: 't',
    stateCode,
    region: stateCode,
    capturedAt: '2026-01-01',
    payers: ['a', 'b'].map((id) => ({ id, name: id, marketSegment: 'commercial-employer' })),
    getRecord: (p: string) => records.find((r) => r.payerId === p),
    resolveSources: () => [],
  }) as unknown as GuideView

const guides = [
  guide('OH', [
    rec('a', 'atorvastatin', {
      alternatives: [{ drug: 'simvastatin', sourceIds: [] }],
      paRequired: [{ drug: 'rosuvastatin', reason: 'PA required', outcome: 'pa', sourceIds: [] }],
    }),
    rec('b', 'simvastatin', { paRequired: [{ drug: 'rosuvastatin', reason: 'Not covered', outcome: 'nonformulary', sourceIds: [] }] }),
  ]),
  guide('NY', [rec('a', 'atorvastatin'), rec('b', 'atorvastatin', { verification: 'example' })]),
]

describe('classPeers', () => {
  const peers = classPeers('atorvastatin', ['oh/c'], guides, ['simvastatin', 'atorvastatin'])
  it('counts every other product over the selected drug’s plans, barrier-free first', () => {
    const plans = buildMedMap('atorvastatin', ['oh/c'], guides).plans
    expect(plans).toBe(4)
    expect(peers.map((p) => [p.name, p.inCatalog, p.plans, p.counts])).toEqual([
      ['simvastatin', true, 4, { clear: 2, pa: 0, no: 0, unconfirmed: 2 }],
      ['rosuvastatin', false, 4, { clear: 0, pa: 1, no: 1, unconfirmed: 2 }],
    ])
  })
  it('agrees with buildMedMap for a catalog product', () => {
    const map = buildMedMap('simvastatin', ['oh/c'], guides)
    expect(peers[0]!.counts).toEqual(outcomeCounts(map.states.flatMap((s) => s.plans.map((p) => p.status))))
  })
  it('is empty when the scope matches nothing', () => {
    expect(classPeers('atorvastatin', [], guides)).toEqual([])
  })
})
