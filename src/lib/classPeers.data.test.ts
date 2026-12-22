import { describe, expect, it } from 'vitest'
import catalog from '../data/generated/medications.json'
import { guideOptions, loadGuideView } from './formulary'
import { medMapCsv } from './medMapCsv'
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
