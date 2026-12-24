// A minimum age is no barrier only while it matches the FDA label's youngest age. A listing that reads
// barrier-free and states a minimum must have a label entry for its product, with a minimum no greater than the
// label's. Where the plan starts later, the listing's text says "Covered only from age N; ..." and reads as a
// sign-off for some patients.
//
// When this fails on a new product: read its DailyMed label and add the entry, quoting the words that give the
// age. Do not fill an age from memory.
import { describe, expect, it } from 'vitest'
import data from '../data/formulary.json'
import labels from '../data/label-min-ages.json'
import type { Formulary } from '../types/formulary'
import { barrierFreeNotes } from './barrierFree'
import { statedMinimumAge } from './labelMinAge'

/** Products whose label could not give an age, with the reason. */
const NOT_READ: { match: RegExp; why: string }[] = [
  { match: /\blenacapavir\b/i, why: 'the Yeztugo label states a weight (at least 35 kg), not an age' },
]

const products = labels.products.map((p) => ({ ...p, pattern: new RegExp(p.match, 'i') }))

describe('a stated minimum age that reads as no barrier', () => {
  const listings = (data as unknown as Formulary).guides.flatMap((guide) =>
    guide.records.flatMap((record) =>
      barrierFreeNotes(record).flatMap(({ drug, note }) => {
        const floor = statedMinimumAge(note)
        // A floor of 0 limits no one.
        return floor ? [{ at: `${guide.id}/${record.payerId}/${record.classId} ${drug}`, drug, floor }] : []
      }),
    ),
  )

  it('has one label entry for its product and starts no later than the label', () => {
    console.log(`labelMinAge: examined ${listings.length} barrier-free listings with a minimum age`)
    expect(listings.length).toBeGreaterThan(0)
    const problems = listings.flatMap(({ at, drug, floor }) => {
      const found = products.filter((p) => p.pattern.test(drug))
      if (found.length === 0 && NOT_READ.some((n) => n.match.test(drug))) return []
      if (found.length !== 1) return [`${at}: ${found.length} label entries`]
      return floor > found[0]!.minAge ? [`${at}: plan starts at ${floor}, label at ${found[0]!.minAge}`] : []
    })
    expect(problems).toEqual([])
  })

  it('cites a DailyMed label and a quote for every entry', () => {
    expect(products.length).toBeGreaterThan(0)
    for (const p of products) {
      expect(p.url, p.product).toBe(`https://dailymed.nlm.nih.gov/dailymed/drugInfo.cfm?setid=${p.setId}`)
      expect(p.quote.trim(), p.product).not.toBe('')
      expect(p.minAge, p.product).toBeGreaterThanOrEqual(0)
    }
  })
})
