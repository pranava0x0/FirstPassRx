import { describe, expect, it } from 'vitest'
import formulary from '../data/formulary.json'
import { alternativeRequiredBrand } from './requiredBrand'
import type { FormularyRecord } from '../types/formulary'

describe('alternativeRequiredBrand', () => {
  it.each([
    ['Minivelle (estradiol)', 'Covered without PA; brand preferred over its generic (BP), 90-day supply (M90)', 'Minivelle'],
    ['estradiol-Divigel (gel)', 'Covered without PA; the Divigel brand is preferred over its generic (BP)', 'Divigel'],
    ['Farxiga (dapagliflozin)', 'Preferred, BvG (brand over generic dapagliflozin)', 'Farxiga'],
    ['Relpax (eletriptan brand)', 'Preferred, no PA (PDL p. 11); generic eletriptan is nonpreferred (see PA list)', 'Relpax'],
    ['Ciprofloxacin (suspension)', 'Brand preferred over generic (BP); A90', 'Cipro'],
    ['Ramelteon (Rozerem; generic)', 'PA only above 1 unit/day; Rozerem carries the BP flag (brand preferred over generic)', 'Rozerem'],
  ])('reads the brand from %s', (drug, note, brand) => {
    expect(alternativeRequiredBrand(drug, note)).toBe(brand)
  })

  it.each([
    ['Mirabegron extended-release (generic)', 'PA required: generic of the preferred brand (BP)'],
    ['Vilazodone tablet (Viibryd)', 'Preferred, no PA. Write the generic: brand Viibryd is non-preferred in the state drug search file'],
    ['Sertraline oral concentrate', 'Covered generic solution form, preferred, no PA -- distinct from the capsule form, which does require PA.'],
    ['XARELTO (rivaroxaban brand)', 'Brand-only on this formulary, not brand-preferred-over-generic.'],
    ['Xarelto (rivaroxaban) tablet', 'Preferred, no PA (the BvG flag on p.9 applies to the Xarelto suspension, not the 10/15/20 mg tablets)'],
    ['AndroGel 1.62% gel pump (brand)', 'Preferred, no PA (ON, p.9); generic pump also ON, so no BOGL'],
    ['Humira (adalimumab brand)', 'Preferred brand beside the preferred unbranded product; brand-preferred PA for high-use members'],
    ['PRADAXA (dabigatran)', 'Covered but non-preferred cost-sharing since the generic equivalent (Tier 1) is available'],
    ['Premarin (conjugated estrogens) cream', 'Covered without PA or BP marker'],
  ])('leaves %s alone', (drug, note) => {
    expect(alternativeRequiredBrand(drug, note)).toBeUndefined()
  })

  it('names a brand for every listing in the dataset that says brand over generic', () => {
    const unnamed: string[] = []
    let flagged = 0
    for (const g of (formulary as unknown as { guides: { id: string; records: FormularyRecord[] }[] }).guides)
      for (const r of g.records)
        for (const a of r.alternatives ?? []) {
          const brand = alternativeRequiredBrand(a.drug, a.note)
          if (!brand) continue
          flagged++
          if (brand === a.drug && /[ (]/.test(a.drug) && a.drug !== 'Risperdal Consta') unnamed.push(`${g.id}:${r.payerId}: ${a.drug}`)
        }
    expect(unnamed).toEqual([])
    expect(flagged).toBeGreaterThan(100)
  })
})
