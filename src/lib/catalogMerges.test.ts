import { describe, expect, it } from 'vitest'
import aliases from '../data/generated/medication-aliases.json'
import catalog from '../data/generated/medications.json'
import { productKey } from './medicationEntries.mjs'

// Real labels from the shipped plans, run through the shipped alias table: a key rule that joins two
// products fails here by name, not only in the dataset-wide check (scripts/check-medication-catalog.mjs).
const key = (label: string) => productKey(label, aliases)
const catalogKeys = new Set(Object.keys(catalog).map(key))
const apart = (a: string, b: string) => {
  expect(catalogKeys.has(key(a)), `no catalog entry for "${a}"`).toBe(true)
  expect(catalogKeys.has(key(b)), `no catalog entry for "${b}"`).toBe(true)
  expect(key(a), `"${a}" and "${b}" are one product`).not.toBe(key(b))
}
const together = (a: string, b: string) => expect(key(a), `"${a}" and "${b}" are two products`).toBe(key(b))

describe('products the catalog keeps apart', () => {
  it('topical stays apart from oral, nasal and aerosol products', () => {
    apart('Hydrocortisone (topical)', 'Hydrocortisone (tablet)')
    apart('Mometasone topical', 'mometasone nasal')
    apart('Tazarotene (topical)', 'Tazarotene aerosol 0.1%')
    apart('diclofenac sodium external gel 1%', 'Diclofenac sodium tablet (Generic)')
  })
  it('a besylate or fumarate salt is its own product unless named as the same (venlafaxine, desvenlafaxine)', () => {
    apart('Venlafaxine besylate ER tablet', 'Venlafaxine ER tablet (AG; generic)')
    apart('Venlafaxine besylate ER', 'Venlafaxine ER tablets (non-besylate)')
    apart('desvenlafaxine fumarate ER', 'Desvenlafaxine ER (gen Pristiq)')
    apart('desvenlafaxine fumarate ER', 'Desvenlafaxine succinate ER')
  })
  it('immediate release stays apart from extended release', () => {
    apart('Adderall IR tablets (brand)', 'Adderall XR (brand)')
    apart('Adderall (brand mixed amphetamine salts IR)', 'Adderall XR (brand mixed amphetamine salts ER)')
    apart('Ambien (zolpidem IR) tablets', 'Ambien CR (zolpidem brand)')
    apart('Quetiapine IR tablet (generic)', 'Quetiapine ER (generic)')
    apart('Tolterodine tartrate tablet', 'Tolterodine tartrate ER capsule')
  })
  it('a salt that names another product stays in the key', () => {
    apart('Paroxetine mesylate 7.5mg capsules (Brisdelle)', 'Pexeva (paroxetine mesylate)')
    apart('Paroxetine (Brisdelle)', 'Pexeva (paroxetine mesylate)')
    apart('Norethindrone acetate (generic)', 'norethindrone 5 mg tablet')
    apart('Metoprolol tartrate', 'Metoprolol succinate ER tablet')
    apart('diclofenac potassium oral tablet 50 mg', 'Diclofenac sodium tablet (generic for Voltaren)')
  })
})

describe('one product stays one entry', () => {
  it('IR spellings that differ by a form word are not split in two', () => {
    together('Morphine sulfate IR tablets (15, 30 mg)', 'Morphine IR')
    together('norethindrone acetate tab 5 mg', 'Norethindrone acetate (generic)')
    together('Amlodipine besylate tablet', 'Amlodipine tablet')
  })
})
