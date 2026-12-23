import { describe, expect, it } from 'vitest'
import catalog from '../data/generated/medications.json'
import { selectStates } from '../test/testStates'
import { guideOptions, loadGuideView, stateOptions } from './formulary'
import { medMapCsv } from './medMapCsv'
import { buildMedMap, classPeers, guidesToLoad, outcomeCounts, resolveMed } from './medicationMap'

const names = Object.keys(catalog)
const queries = ['Jardiance', 'Eliquis', 'atorvastatin', 'Ozempic', 'Albuterol HFA inhaler (generic)', 'Biktarvy']

const allStates = stateOptions.map((s) => s.code)
const states = selectStates(allStates)
const scoped = states.length < allStates.length
const inStates = new Set(guideOptions.filter((g) => states.includes(g.stateCode)).map((g) => g.id))
const scopesOf = (query: string) => {
  const scopes = (catalog as Record<string, string[]>)[resolveMed(names, query) ?? ''] ?? []
  return scoped ? scopes.filter((s) => inStates.has(s.split('/')[0]!)) : scopes
}

it('has a drug to check in the selected states', () => {
  expect(queries.filter((q) => scopesOf(q).length).length).toBeGreaterThan(0)
})

describe.each(queries)(
  `class peers over the real data${scoped ? ` [TEST_STATES: ${states.join(',')}]` : ''}: %s`,
  (query) => {
    // Unfiltered, nothing is skipped: a drug that left the catalog fails below.
    it.skipIf(scoped && !scopesOf(query).length)('counts every peer over the same plans as the selected drug', async () => {
      const label = resolveMed(names, query)!
      expect(label, query).toBeTruthy()
      const scopes = scopesOf(query)
      const guides = await Promise.all(guidesToLoad(scopes, guideOptions).map(loadGuideView))
      const map = buildMedMap(label, scopes, guides)
      // One pass: each plan's record is read once per class, however many peers there are.
      let reads = 0
      const counted = guides.map((g) => ({ ...g, getRecord: (p: string, c: string) => (reads++, g.getRecord(p, c)) }))
      const peers = classPeers(label, scopes, counted, names)
      expect(reads, 'records read').toBe(map.states.reduce((n, st) => n + st.plans.reduce((m, p) => m + p.cells.length, 0), 0))
      expect(peers.length).toBeGreaterThan(0)
      // one CSV row per plan cell, after the header (no cell holds a line break)
      const cells = map.states.reduce((n, st) => n + st.plans.reduce((m, p) => m + p.cells.length, 0), 0)
      expect(medMapCsv(map).split('\r\n').filter(Boolean)).toHaveLength(cells + 1)
      for (const p of peers) {
        expect(p.plans, p.name).toBe(map.plans)
        expect(Object.values(p.counts).reduce((a, b) => a + b, 0), p.name).toBe(map.plans)
      }
      // the shared status rule: a catalog peer reads the same here as when it is opened on these classes
      for (const p of peers.filter((x) => x.inCatalog).slice(0, 3)) {
        const own = buildMedMap(p.name, scopes, guides)
        expect(p.counts, p.name).toEqual(outcomeCounts(own.states.flatMap((s) => s.plans.map((x) => x.status))))
      }
    })
  },
)
