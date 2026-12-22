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
