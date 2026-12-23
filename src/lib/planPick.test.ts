import { describe, expect, it } from 'vitest'
import type { FormularyRecord } from '../types/formulary'
import { loadGuideView } from './formulary'
import { cellFor, planPick } from './medicationMap'

const record = (over: Partial<FormularyRecord> = {}): FormularyRecord => ({
  payerId: 'p',
  classId: 'c',
  preferredAgent: { inn: 'atorvastatin', brand: null, genericAvailable: true, strength: '10 mg', sig: 's', sigShort: 's', plainSig: 's' },
  boglActive: false,
  boglNote: null,
  alternatives: [
    { drug: 'simvastatin', note: 'Tier 1, no PA', sourceIds: ['a'] },
    { drug: 'pravastatin', note: 'Tier 2, PA required', sourceIds: ['a'] },
    { drug: 'lovastatin', sourceIds: ['a'] },
    { drug: 'fluvastatin', sourceIds: ['a'] },
  ],
  paRequired: [
    { drug: 'rosuvastatin', reason: 'PA required', outcome: 'pa', sourceIds: ['a'] },
    { drug: 'fluvastatin', reason: 'PA required', outcome: 'pa', sourceIds: ['a'] },
  ],
  stepTherapy: null,
  tier: 'Tier 1',
  verification: 'verified',
  verificationNote: 'n',
  sourceIds: ['a'],
  coverageSourceIds: ['a'],
  restrictionSourceIds: ['a'],
  lastReviewed: '2026-01-01',
  ...over,
})

describe('planPick', () => {
  it('gives the pick, its tier and only the barrier-free alternatives', () => {
    expect(planPick(record(), 'rosuvastatin')).toEqual({
      name: 'atorvastatin · 10 mg',
      tier: 'Tier 1',
      restriction: null,
      alternatives: ['simvastatin', 'lovastatin'],
    })
  })
  it('leaves the looked-up product out of the alternatives', () => {
    expect(planPick(record(), 'simvastatin')).toMatchObject({ alternatives: ['lovastatin'] })
  })
  it('offers only alternatives in the looked-up product’s route or device, when labels say it', () => {
    const inhalers = record({
      alternatives: ['Levalbuterol nebulizer solution', 'ProAir RespiClick (albuterol DPI)', 'Xopenex HFA', 'levalbuterol'].map((drug) => ({ drug, sourceIds: ['a'] })),
      paRequired: [],
    })
    expect(planPick(inhalers, 'Ventolin HFA (albuterol)')).toMatchObject({ alternatives: ['Xopenex HFA', 'levalbuterol'], otherForm: 2 })
    expect(planPick(inhalers, 'Albuterol nebulizer solution')).toMatchObject({ alternatives: ['Levalbuterol nebulizer solution', 'levalbuterol'], otherForm: 2 })
    // no route stated by the looked-up name: nothing is filtered
    const all = planPick(inhalers, 'Zzzz')!
    expect(all.alternatives).toHaveLength(4)
    expect(all).not.toHaveProperty('otherForm')
  })
  it.each([
    ['Metformin tablet', 'metformin ER tablet', true],
    ['estradiol vaginal insert', 'Premarin cream', true],
    ['estradiol patch', 'estradiol gel', true],
    ['diclofenac tablet', 'diclofenac gel', false],
    ['sumatriptan tablet', 'sumatriptan injection', false],
    ['sumatriptan tablet', 'sumatriptan nasal spray', false],
    ['tiotropium capsules for HandiHaler', 'ipratropium HFA', false],
    ['prednisolone oral solution', 'prednisone tablet', true],
    ['colestipol tablet', 'cholestyramine powder', true],
    ['morphine oral solution', 'morphine sulfate oral syringe', true],
    ['vancomycin capsule', 'vancomycin powder for oral solution', true],
  ])('%s beside %s: kept %s', (asked, other, kept) => {
    const rec = record({ alternatives: [{ drug: other, sourceIds: ['a'] }], paRequired: [] })
    expect(planPick(rec, asked)!.alternatives).toEqual(kept ? [other] : [])
  })
  it('says nothing when the looked-up product is the pick', () => {
    expect(planPick(record(), 'atorvastatin')).toBeNull()
  })
  it('says nothing when the pick has the looked-up name, whatever its strength text adds', () => {
    const forms = record({ preferredAgent: { ...record().preferredAgent, brand: 'Eliquis', inn: 'apixaban', strength: '5 mg tablet and oral suspension' } })
    expect(planPick(forms, 'Eliquis (apixaban)')).toBeNull()
  })
  it('reads the bare code ST as step therapy, and "no PA/ST" as none', () => {
    const coded = record({
      alternatives: [
        { drug: 'simvastatin', note: 'Tier 2, QL, ST -- covered', sourceIds: ['a'] },
        { drug: 'pravastatin', note: 'Tier 1, QL only, no PA/ST', sourceIds: ['a'] },
        { drug: 'lovastatin', note: 'Tier 2; no PA or ST printed', sourceIds: ['a'] },
      ],
      paRequired: [],
    })
    expect(planPick(coded, 'rosuvastatin')).toMatchObject({ alternatives: ['pravastatin', 'lovastatin'] })
  })
  it.each([
    ['an illustrative record', { verification: 'example' as const }],
    ['a pick the plan does not cover', { tier: 'Not covered' }],
    ['a pick the list does not confirm', { tier: 'Not on PDL' }],
  ])('offers nothing for %s', (_, over) => {
    expect(planPick(record(over), 'rosuvastatin')).toBeNull()
  })
  it('says so when the pick itself needs PA or step', () => {
    expect(planPick(record({ preferredRestriction: 'PA required' }), 'rosuvastatin')).toEqual({
      reason: "This plan's pick in this class, atorvastatin · 10 mg, needs prior authorization.",
      alternatives: ['simvastatin', 'lovastatin'],
    })
    expect(planPick(record({ preferredRestriction: 'Step therapy: simvastatin first' }), 'rosuvastatin')).toMatchObject({
      reason: expect.stringContaining('needs step therapy'),
    })
  })
  it('says so when the plan lists no drug in the class', () => {
    expect(planPick(record({ noCoveredAgent: true, preferredRestriction: 'Weight-loss drugs are excluded.' }), 'x')).toEqual({
      reason: "This plan's list names no drug in this class in our data. Weight-loss drugs are excluded.",
      alternatives: [],
    })
  })
})

describe('cellFor pick', () => {
  it('is set on barrier and not-listed cells only', async () => {
    const guide = await loadGuideView('ma-inhalers')
    const rec = guide.getRecord('masshealth', 'saba')
    expect(cellFor(guide, rec, 'saba', 'Albuterol HFA inhaler (generic)').pick).toMatchObject({ name: expect.stringContaining('Ventolin') })
    expect(cellFor(guide, rec, 'saba', 'ProAir RespiClick (albuterol DPI)')).toMatchObject({ status: 'alternative', pick: null })
    expect(cellFor(guide, rec, 'saba', 'Zzz not a drug')).toMatchObject({ status: 'notListed', pick: { alternatives: expect.any(Array) } })
    expect(cellFor(guide, undefined, 'saba', 'x').pick).toBeNull()
  })
})
