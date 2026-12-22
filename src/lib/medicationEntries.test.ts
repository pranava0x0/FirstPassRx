import { expect, it } from 'vitest'
import aliases from '../data/generated/medication-aliases.json'
import { brandAliases } from './medicationEntries.mjs'
import type { FormularyRecord } from '../types/formulary'

const pick = (inn: string, brand: string) => ({ preferredAgent: { inn, brand } }) as unknown as FormularyRecord

// Louisiana spelled the Biktarvy pick with "tablet" in the INN; every other state left the form out.
// The two spellings made two products for one brand, the bare-brand alias vanished, and
// "?med=biktarvy" matched nothing.
it('keeps a bare-brand alias when spellings differ only by a form word', () => {
  const out = brandAliases([
    pick('Bictegravir/emtricitabine/tenofovir alafenamide', 'Biktarvy'),
    pick('Bictegravir/emtricitabine/tenofovir alafenamide tablet', 'Biktarvy'),
  ])
  expect(out.biktarvy).toBe('alafenamide bictegravir biktarvy emtricitabine tenofovir ~po')
})

it('does not merge a brand that comes in two real forms', () => {
  const out = brandAliases([pick('Semaglutide tablet', 'Ozempic'), pick('Semaglutide pen injection', 'Ozempic')])
  expect(out.ozempic).toBeUndefined()
})

it('the shipped alias table still resolves the brands the across-states links use', () => {
  for (const brand of ['biktarvy', 'farxiga', 'qulipta', 'dovato']) expect(aliases).toHaveProperty(brand)
})

// ---- Audit 2026-12-22 (scripts/audit-medication-map.mjs): splits the 30-state catalog showed ----
import { productKey, rawProductKey } from './medicationEntries.mjs'

const rec = (...labels: string[]) => ({ verification: 'verified', noCoveredAgent: true, paRequired: [], alternatives: labels.map((drug) => ({ drug })) }) as unknown as FormularyRecord
const aliasesFor = (...labels: string[]) => brandAliases([rec(...labels)], labels)
const same = (labels: string[], a: Record<string, string>) => new Set(labels.map((l) => productKey(l, a))).size === 1

it('a pack count after a brand is not a form: "Cyltezo (2 pen)" is the Cyltezo pick', () => {
  const out = brandAliases([pick('Adalimumab-adbm', 'Cyltezo (2 pen)'), pick('Adalimumab-adbm', 'Cyltezo')], ['Cyltezo', 'Cyltezo (adalimumab-adbm) pen'])
  expect(rawProductKey('Cyltezo (2 pen) (Adalimumab-adbm) · 40 mg/0.4 mL pen')).toBe('adalimumab adbm cyltezo ~inj')
  expect(productKey('Cyltezo', out)).toBe(productKey('Cyltezo (adalimumab-adbm) pen', out))
})

it('a topical brand with and without its form word is one product (Eucrisa ointment)', () => {
  const labels = ['Eucrisa®', 'Eucrisa (crisaborole)', 'Eucrisa (Crisaborole 2% topical ointment) · 2%', 'Eucrisa ointment']
  const out = brandAliases([pick('Crisaborole 2% topical ointment', 'Eucrisa'), pick('Crisaborole', 'Eucrisa')], labels)
  expect(same(labels, out)).toBe(true)
})

it('a counter-ion plans leave out is one product: amlodipine besylate = amlodipine, atorvastatin calcium = atorvastatin', () => {
  const l1 = ['Amlodipine besylate tablet', 'Amlodipine tablet', 'Amlodipine · 5 mg']
  expect(same(l1, aliasesFor(...l1))).toBe(true)
  const l2 = ['Atorvastatin calcium 80 mg', 'Atorvastatin · 10 mg']
  expect(same(l2, aliasesFor(...l2))).toBe(true)
  const l3 = ['Estradiol/norethindrone acetate tablet', 'Estradiol/norethindrone tablet']
  expect(same(l3, aliasesFor(...l3))).toBe(true)
})

it('two different salts of one molecule stay two products, and the bare spelling joins neither', () => {
  const l = ['Metoprolol tartrate tablet', 'Metoprolol succinate tablet', 'Metoprolol tablet']
  const out = aliasesFor(...l)
  expect(productKey(l[0]!, out)).not.toBe(productKey(l[1]!, out))
  expect(productKey(l[2]!, out)).not.toBe(productKey(l[0]!, out))
  const d = ['Diclofenac sodium tablet', 'Diclofenac potassium tablet']
  expect(same(d, aliasesFor(...d))).toBe(false)
})

it('a molecule word that looks like a salt is not dropped when no spelling without it exists (calcium acetate, potassium chloride)', () => {
  const l = ['Calcium acetate capsule', 'Potassium chloride ER tablet']
  const out = aliasesFor(...l)
  expect(productKey(l[0]!, out)).toContain('acetate')
  expect(productKey(l[1]!, out)).toContain('potassium')
})

it('immediate-release, kit and plural spellings do not split a product', () => {
  expect(rawProductKey('Doxazosin immediate-release')).toBe(rawProductKey('Doxazosin'))
  expect(rawProductKey('Adalimumab-aaty pen kit (Yuflyma)')).toBe(rawProductKey('Adalimumab-aaty pen (Yuflyma)'))
  expect(rawProductKey('Ezallor Sprinkles')).toBe(rawProductKey('Ezallor Sprinkle'))
  expect(rawProductKey('Tretinoin topical gel')).toBe(rawProductKey('Tretinoin gel'))
})

it('a brand with a device word joins its brand-plus-molecule spelling (Incruse Ellipta)', () => {
  const labels = ['Incruse Ellipta', 'Incruse Ellipta (umeclidinium)']
  const out = brandAliases([pick('Umeclidinium', 'Incruse Ellipta')], labels)
  expect(same(labels, out)).toBe(true)
})

it('the XR brand and its immediate-release brand stay two products', () => {
  const labels = ['Adderall XR (brand)', 'Adderall (brand)']
  const out = brandAliases([pick('Amphetamine mixed salts ER capsule', 'Adderall XR'), pick('Amphetamine mixed salts tablet', 'Adderall')], labels)
  expect(same(labels, out)).toBe(false)
})
