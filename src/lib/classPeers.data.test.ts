import { describe, expect, it } from 'vitest'
import catalog from '../data/generated/medications.json'
import { guideOptions, loadGuideView } from './formulary'
import { buildMedMap, classPeers, guidesToLoad, outcomeCounts, resolveMed } from './medicationMap'

const names = Object.keys(catalog)

describe.each(['Jardiance', 'Eliquis', 'atorvastatin', 'Ozempic', 'Albuterol HFA inhaler (generic)', 'Biktarvy'])(
  'class peers over the real data: %s',
  (query) => {
    it('counts every peer over the same plans as the selected drug', async () => {
      const label = resolveMed(names, query)!
      expect(label, query).toBeTruthy()
      const scopes = (catalog as Record<string, string[]>)[label]!
      const guides = await Promise.all(guidesToLoad(scopes, guideOptions).map(loadGuideView))
      const map = buildMedMap(label, scopes, guides)
      const started = performance.now()
      const peers = classPeers(label, scopes, guides, names)
      console.log(`classPeers ${label}: ${peers.length} products, ${map.plans} plans, ${Math.round(performance.now() - started)} ms`)
      expect(peers.length).toBeGreaterThan(0)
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
