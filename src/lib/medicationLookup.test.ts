import { describe, expect, it } from 'vitest'
import { getDefaultGuideView, guideOptions } from './formulary'
import { preferredLabel, productKey } from './medicationEntries.mjs'
import { findings, productFindings } from './medicationLookup'
import catalogData from '../data/generated/medications.json'
import aliasData from '../data/generated/medication-aliases.json'
import rawData from '../data/formulary.json'
import type { Formulary } from '../types/formulary'

const guide = getDefaultGuideView()
const record = guide.getRecord('masshealth', 'saba')!
const brand = preferredLabel(record.preferredAgent)

describe('exact medication findings', () => {
  it('keeps the preferred Ventolin strength separate from generic albuterol requiring PA', () => {
    expect(findings(record, brand)[0]).toMatchObject({
      label: 'First-pass option',
      sources: expect.arrayContaining(['mh-mhdl-t23']),
    })
    expect(findings(record, 'Albuterol HFA inhaler (generic)')[0]).toMatchObject({
      label: 'PA required',
      item: { criteriaMode: 'all' },
    })
    expect(findings(record, 'Ventolin HFA')).toEqual([])
    expect(findings(record, brand.replace('90 mcg', '180 mcg'))).toEqual([])
  })

  it('omits a reference-only pick while retaining separately sourced barriers', () => {
    expect(findings({ ...record, verification: 'example' }, brand)).toEqual([])
    const ref = { ...record, noCoveredAgent: true }
    expect(findings(ref, brand)).toEqual([])
    expect(findings(ref, record.paRequired[0]!.drug)[0]?.sources).toEqual(record.paRequired[0]!.sourceIds)
  })

  it('keeps the restriction and both findings when a label appears in two roles', () => {
    const restricted = {
      ...record,
      preferredRestriction: 'Prior authorization required',
      paRequired: [{ ...record.paRequired[0]!, drug: brand }],
    }
    const rows = findings(restricted, brand)
    expect(rows.map((row) => row.label)).toEqual(['Plan review required', 'PA required'])
    expect(rows[0]?.detail).toContain('Prior authorization required')
    expect(rows[1]?.sources).toEqual(record.paRequired[0]!.sourceIds)
  })
})

describe('one product across spellings (Dovato showed only Texas, 2026-11-22)', () => {
  it('gives every spelling of a product the same key, and keeps different products apart', () => {
    const dovato = [
      'DOVATO (dolutegravir/lamivudine)',
      'Dolutegravir-lamivudine (Dovato) 50-300 mg',
      'Dovato (dolutegravir/lamivudine) 50 mg/300 mg tablet',
      'Dolutegravir and lamivudine (Dovato)',
      'Dovato (dolutegravir-lamivudine), brand (QL 1 tab per day)',
    ].map((l) => productKey(l, aliasData))
    expect(new Set(dovato).size).toBe(1)
    // a salt-only spelling (Washington) and a bare brand (TennCare, Highmark) land on the same product
    expect(productKey('Dolutegravir sodium/lamivudine (Dovato)', aliasData)).toBe(dovato[0])
    expect(productKey('Dovato® tabs', aliasData)).toBe(dovato[0])
    expect(productKey('Dovato Oral Tablet', aliasData)).toBe(dovato[0])
    expect(productKey('E.E.S. (tablet)')).not.toBe(productKey('Ery-Tab (tablet)'))
    // forms, devices and single-letter product names stay apart (review of PR #40)
    expect(productKey('Ozempic tablets (oral semaglutide)', aliasData)).not.toBe(productKey('Ozempic (semaglutide) pen-injector', aliasData))
    expect(productKey('Humulin N', aliasData)).not.toBe(productKey('Humulin R U-100', aliasData))
    expect(productKey('Estradiol · 10 mcg vaginal insert', aliasData)).not.toBe(productKey('Estradiol · 0.05 mg/24 hr patch', aliasData))
    expect(productKey('Albuterol sulfate · 90 mcg/actuation HFA inhaler', aliasData)).not.toBe(productKey('albuterol sulfate · 2.5mg/3mL nebulizer solution', aliasData))
    expect(productKey('Diclofenac sodium DR tablet', aliasData)).not.toBe(productKey('Diclofenac potassium tablet', aliasData))
    // a generic that names its reference brand is still the generic (Codex review, PR #40)
    expect(productKey('dapagliflozin (generic Farxiga)', aliasData)).not.toBe(productKey('Farxiga (dapagliflozin, brand)', aliasData))
    expect(productKey('dapagliflozin-metformin ER (generic Xigduo XR)', aliasData)).not.toBe(productKey('Xigduo XR (dapagliflozin-metformin ER)', aliasData))
    expect(productKey('albuterol · 90 mcg/actuation HFA inhaler', aliasData)).not.toBe(productKey('albuterol tablets (oral)', aliasData))
    // salts that name different products stay apart
    expect(productKey('Fluticasone furoate')).not.toBe(productKey('Fluticasone propionate'))
    // a brand never merges with its generic, a form with another form, or one combination with another
    expect(productKey('Dolutegravir/lamivudine')).not.toBe(dovato[0])
    expect(productKey('Triumeq PD (dolutegravir-abacavir-lamivudine) tablet for suspension')).not.toBe(
      productKey('Triumeq (dolutegravir-abacavir-lamivudine) tablet'),
    )
    expect(productKey('Juluca (dolutegravir-rilpivirine)')).not.toBe(dovato[0])
  })

  it('lists Dovato once, in every state that has an HIV guide', () => {
    const catalog = catalogData as Record<string, string[]>
    expect(Object.keys(catalog).filter((k) => /dovato/i.test(k))).toHaveLength(1)
    const name = Object.keys(catalog).find((k) => /^dovato \(dolutegravir.lamivudine\)$/i.test(k))
    expect(name).toBeTruthy()
    const states = new Set(catalog[name!]!.map((s) => s.slice(0, 2)))
    for (const g of guideOptions.filter((x) => x.topicId === 'hiv')) expect(states.has(g.id.slice(0, 2)), g.id).toBe(true)
  })

  it('finds a plan\'s own spelling and reports it', () => {
    const tx = (rawData as Formulary).guides.find((g) => g.id === 'tx-hiv')!
    const rec = tx.records.find((r) => JSON.stringify(r).includes('DOVATO (dolutegravir/lamivudine)'))!
    const hits = productFindings(rec, 'Dovato (dolutegravir-lamivudine)')
    expect(hits.length).toBeGreaterThan(0)
    expect(hits.some((h) => h.matched === 'DOVATO (dolutegravir/lamivudine)')).toBe(true)
    const tn = (rawData as Formulary).guides.find((g) => g.id === 'tn-hiv')!
    const tnRec = tn.records.find((r) => r.payerId === 'tn-medicaid' && r.classId === 'hiv-art')!
    expect(productFindings(tnRec, 'Dovato (dolutegravir-lamivudine)').map((h) => h.matched)).toContain('Dovato® tabs')
  })
})

describe('a barrier on other strengths (UAT-002)', () => {
  const ny = (rawData as Formulary).guides
    .find((g) => g.id === 'ny-diabetes')!
    .records.find((r) => r.payerId === 'ny-uhc-commercial' && r.classId === 'metformin-oral')!
  const pick = preferredLabel(ny.preferredAgent)

  it('leaves the 625/750 mg exclusion off the 500/850/1000 mg tablets the plan lists', () => {
    const rows = productFindings(ny, pick)
    expect(rows.map((r) => r.label)).toEqual(['First-pass option'])
    expect(rows.some((r) => /625/.test(r.matched))).toBe(false)
  })

  it('still shows that exclusion when the 625 mg tablet is what was asked for', () => {
    const rows = productFindings(ny, 'metformin hcl oral tablet 625mg/750mg')
    expect(rows.map((r) => r.label)).toEqual(['PA required'])
  })

  it('keeps a barrier written for the same dose in another unit', () => {
    const item = ny.paRequired.find((i) => /625/.test(i.drug))!
    const grams = { ...ny, paRequired: [{ ...item, drug: item.drug.replace(/625\s*mg\s*\/\s*750\s*mg/i, '0.5 g') }] }
    expect(grams.paRequired[0]!.drug).toMatch(/0\.5 g/)
    expect(productFindings(grams, pick).map((r) => r.label)).toContain('PA required')
  })

  it('keeps every listing when the question names no strength', () => {
    expect(productFindings(ny, 'metformin hydrochloride oral tablet').length).toBe(2)
  })

  it('does not substitute a plan’s only named strength for a disjoint request', () => {
    const otherPlan = { ...ny, paRequired: [] }
    expect(productFindings(otherPlan, 'metformin hcl oral tablet 625mg/750mg')).toEqual([])
    expect(productFindings(ny, 'metformin hcl oral tablet 250mg')).toEqual([])
  })

  it('does not equate a value in a different unit dimension or the wrong mass scale', () => {
    const otherPlan = { ...ny, paRequired: [] }
    expect(productFindings(otherPlan, 'metformin hcl oral tablet 0.5 mcg')).toEqual([])
    expect(productFindings(otherPlan, 'metformin hcl oral tablet 500 mL')).toEqual([])
    expect(productFindings(otherPlan, 'metformin hcl oral tablet 0.5 g').map(r => r.label)).toEqual(['First-pass option'])
  })

  it('compares concentrations as ratios rather than sharing their volume token', () => {
    const liquid = { ...ny, preferredAgent: { ...ny.preferredAgent, inn: 'metformin hydrochloride oral solution', brand: null, strength: '100 mg/5 mL' }, alternatives: [], paRequired: [] }
    expect(productFindings(liquid, 'metformin hydrochloride oral solution 200 mg/5 mL')).toEqual([])
    expect(productFindings(liquid, 'metformin hydrochloride oral solution 20 mg/mL').map(r => r.label)).toEqual(['First-pass option'])
    expect(productFindings(liquid, 'metformin hydrochloride oral solution 0.02 g/mL').map(r => r.label)).toEqual(['First-pass option'])
  })
})

describe('equivalent percentage and mass-ratio cream strengths', () => {
  const guides = (rawData as Formulary).guides
  const pa = guides.find(g => g.id === 'pa-menopause')!.records.find(r => r.payerId === 'ibx-commercial' && r.classId === 'vaginal')!
  const ma = guides.find(g => g.id === 'ma-menopause')!

  it.each(['bcbsma', 'tufts', 'harvardpilgrim'])('matches Pennsylvania mass-ratio cream to %s percentage cream', payer => {
    const target = ma.records.find(r => r.payerId === payer && r.classId === 'vaginal')
    expect(target).toBeDefined()
    expect(productFindings(target!, preferredLabel(pa.preferredAgent)).length).toBeGreaterThan(0)
    expect(productFindings(pa, preferredLabel(target!.preferredAgent)).length).toBeGreaterThan(0)
    expect(productFindings(target!, 'estradiol · 1mg/g vaginal cream')).toEqual([])
  })

  it('does not infer a volume concentration from an unspecified percentage basis', () => {
    const liquid = { ...pa, preferredAgent: { ...pa.preferredAgent, inn: 'estradiol topical solution', brand: null, strength: '0.01%' }, alternatives: [], paRequired: [] }
    expect(productFindings(liquid, 'estradiol topical solution · 0.1 mg/mL')).toEqual([])
  })
})

describe('explicit strength ranges', () => {
  const guides = (rawData as Formulary).guides
  const meridian = guides.find(g => g.id === 'il-menopause')!.records.find(r => r.payerId === 'meridian' && r.classId === 'est-td')!
  const carefirst = guides.find(g => g.id === 'md-menopause')!.records.find(r => r.payerId === 'carefirst' && r.classId === 'est-td')!

  it('retains the CareFirst patch strength within Meridian’s stated range', () => {
    expect(productFindings(meridian, preferredLabel(carefirst.preferredAgent)).length).toBeGreaterThan(0)
  })

  it.each(['0.025', '0.05', '0.1'])('includes the %s mg patch within the range', amount => {
    expect(productFindings(meridian, `estradiol transdermal · ${amount} mg/24 hr`).length).toBeGreaterThan(0)
  })

  it.each(['0.01', '0.2'])('excludes %s mg outside the range', amount => {
    expect(productFindings(meridian, `estradiol transdermal · ${amount} mg/24 hr`)).toEqual([])
  })

  it('retains units in a range and does not turn slash-separated strengths into a continuum', () => {
    const range = { ...meridian, preferredAgent: { ...meridian.preferredAgent,
      strength: 'multiple strengths (25 mcg–0.1 mg/24 hr)' }, alternatives: [], paRequired: [] }
    expect(productFindings(range, 'estradiol transdermal · 0.05 mg/24 hr').length).toBeGreaterThan(0)
    expect(productFindings(range, 'estradiol transdermal · 0.05 mcg/24 hr')).toEqual([])
    const discrete = { ...range, preferredAgent: { ...range.preferredAgent, strength: '0.025 / 0.05 / 0.1 mg/24 hr' } }
    expect(productFindings(discrete, 'estradiol transdermal · 0.075 mg/24 hr')).toEqual([])
  })
})


describe('discrete strengths with a shared unit', () => {
  const guides = (rawData as Formulary).guides
  const meridian = guides.find(g => g.id === 'il-menopause')!.records.find(r => r.payerId === 'meridian' && r.classId === 'est-oral')!
  const kentucky = guides.find(g => g.id === 'ky-menopause')!.records.find(r => r.payerId === 'ky-medicaid' && r.classId === 'est-oral')!

  it('retains Kentucky’s 1 mg tablet against Meridian’s explicit list', () => {
    expect(productFindings(meridian, preferredLabel(kentucky.preferredAgent)).length).toBeGreaterThan(0)
  })
  it.each(['0.5', '1', '2'])('includes the explicitly listed %s mg tablet', amount => {
    expect(productFindings(meridian, `estradiol oral tablet · ${amount} mg`).length).toBeGreaterThan(0)
  })
  it.each(['0.75', '1.5', '3'])('does not interpolate %s mg between discrete values', amount => {
    expect(productFindings(meridian, `estradiol oral tablet · ${amount} mg`)).toEqual([])
  })
  it('preserves a unit on each comma-separated dose', () => {
    const mixed = { ...meridian, preferredAgent: { ...meridian.preferredAgent, strength: 'oral tablet, 500 mcg, 1 mg, 2 mg' }, alternatives: [], paRequired: [] }
    expect(productFindings(mixed, 'estradiol oral tablet · 0.5 mg').length).toBeGreaterThan(0)
    expect(productFindings(mixed, 'estradiol oral tablet · 500 mg')).toEqual([])
  })
})


describe('albuterol HFA sulfate/base strength equivalence', () => {
  const il = (rawData as Formulary).guides.find(g => g.id === 'il-inhalers')!
  it.each(['molina-il', 'bcbs-illinois-commercial'])('retains %s Ventolin at 108 mcg sulfate for 90 mcg base', payer => {
    const target = il.records.find(r => r.classId === 'saba' && r.payerId === payer)!
    expect(productFindings(target, brand).some(f => /Ventolin/i.test(f.matched))).toBe(true)
    expect(productFindings(target, brand.replace('90 mcg', '180 mcg'))).toEqual([])
  })
  it('applies the equivalence in the reverse direction', () => {
    expect(productFindings(record, 'VENTOLIN HFA (albuterol sulfate) 108 mcg/act').length).toBeGreaterThan(0)
  })
  it('does not apply an inhaler conversion to other products or nebulizer solutions', () => {
    const solution = { ...record, preferredAgent: { ...record.preferredAgent, inn: 'albuterol nebulizer solution', brand: null, strength: '108 mcg/mL' }, alternatives: [], paRequired: [] }
    expect(productFindings(solution, 'albuterol nebulizer solution · 90 mcg/mL')).toEqual([])
    const unrelated = { ...record, preferredAgent: { ...record.preferredAgent, inn: 'fluticasone HFA', brand: null, strength: '108 mcg' }, alternatives: [], paRequired: [] }
    expect(productFindings(unrelated, 'fluticasone HFA · 90 mcg')).toEqual([])
  })
})


describe('thousands separators versus discrete dose lists', () => {
  const ma = (rawData as Formulary).guides.find(g => g.id === 'ma-pain')!.records.find(r => r.payerId === 'masshealth' && r.classId === 'muscle-relaxant')!
  it('retains the explicitly listed 1,000 mg methocarbamol PA finding', () => {
    expect(productFindings(ma, 'Methocarbamol oral tablet 1000 mg').map(f => f.label)).toContain('PA required')
    expect(productFindings(ma, 'Methocarbamol oral tablet 1 mg')).toEqual([])
    expect(productFindings(ma, 'Methocarbamol oral tablet 0 mg')).toEqual([])
  })
  it('normalizes thousands in a concentration numerator before taking its ratio', () => {
    const liquid = { ...ma, preferredAgent: { ...ma.preferredAgent, inn: 'methocarbamol oral solution', brand: null, strength: '1,000 mg/5 mL' }, alternatives: [], paRequired: [] }
    expect(productFindings(liquid, 'methocarbamol oral solution · 200 mg/mL').length).toBeGreaterThan(0)
    expect(productFindings(liquid, 'methocarbamol oral solution · 0 mg/mL')).toEqual([])
  })
  it('keeps a decimal dose list separate from numeric grouping', () => {
    const mixed = { ...ma, preferredAgent: { ...ma.preferredAgent, inn: 'methocarbamol oral tablet', brand: null, strength: '0.5,500 mg' }, alternatives: [], paRequired: [] }
    expect(productFindings(mixed, 'methocarbamol oral tablet · 0.5 mg').length).toBeGreaterThan(0)
    expect(productFindings(mixed, 'methocarbamol oral tablet · 500 mg').length).toBeGreaterThan(0)
  })
})


describe('shared concentration numerators', () => {
  const il = (rawData as Formulary).guides.find(g => g.id === 'il-diabetes')!.records.find(r => r.payerId === 'bcbs-illinois-commercial' && r.classId === 'glp1')!
  it.each(['0.75', '1.5', '3', '4.5'])('retains the explicitly listed Trulicity %s mg/0.5 mL', amount => {
    expect(productFindings(il, `Trulicity (dulaglutide) · ${amount} mg/0.5 mL subcutaneous pen`).length).toBeGreaterThan(0)
  })
  it.each(['0.5', '2', '6'])('does not interpolate %s mg/0.5 mL into the list', amount => {
    expect(productFindings(il, `Trulicity (dulaglutide) · ${amount} mg/0.5 mL subcutaneous pen`)).toEqual([])
  })
  it('applies the shared denominator to comma lists and normalizes dimensions', () => {
    const comma = { ...il, preferredAgent: { ...il.preferredAgent, strength: 'subcutaneous pen, 0.75, 3, 4.5 mg/0.5 mL' }, alternatives: [], paRequired: [] }
    expect(productFindings(comma, 'Trulicity (dulaglutide) · 1.5 mg/mL subcutaneous pen').length).toBeGreaterThan(0)
    expect(productFindings(comma, 'Trulicity (dulaglutide) · 0.75 mg/mL subcutaneous pen')).toEqual([])
  })
})


describe('explicit product variant mismatches', () => {
  const base = record
  it.each([
    ['Metronidazole tablet', 'Metronidazole capsule'],
    ['Metronidazole capsule', 'Metronidazole tablet'],
    ['AirDuo RespiClick 55/14', 'AirDuo RespiClick 113/14'],
    ['Dexamethasone 6-day dose pack', 'Dexamethasone 10-day dose pack'],
  ])('does not borrow %s status for %s', (listed, asked) => {
    const record = { ...base, preferredAgent: { ...base.preferredAgent, inn: listed, brand: null, strength: '' }, preferredRestriction: undefined, alternatives: [], paRequired: [] }
    expect(productFindings(record, listed).length).toBeGreaterThan(0)
    expect(productFindings(record, asked)).toEqual([])
  })
})
