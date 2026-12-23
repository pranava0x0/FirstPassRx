#!/usr/bin/env node
// Meridian Illinois: move every record read from the December 2024 PDL to the July 1, 2026
// edition, using the per-record re-read in review-meridian-2026-07.json. The new edition's legend
// says non-preferred drugs require PA; the old one did not.
//   node scripts/data/review-meridian-2026-07.mjs
import { readFileSync } from 'node:fs'
import { FORMULARY, writeValidatedFormulary } from '../write-formulary.mjs'

const rows = JSON.parse(readFileSync('scripts/data/review-meridian-2026-07.json', 'utf8'))
const data = JSON.parse(readFileSync(FORMULARY, 'utf8'))
const OLD = /Meridian_PDL_Dec24\.pdf/
const URL = 'https://www.ilmeridian.com/content/dam/centene/meridian/il/pdf/IL_Meridian_Preferred_Drug_List_20260701.pdf'
const ID = 'meridian-pdl-2026-07'
// Items whose own row is gone from the new edition: nothing left to cite for them.
const GONE = /^(Not printed|Brand not printed|Non-formulary in the earlier edition; not printed|A second Farxiga row is not printed|Generic (suspension|oral solution) not printed|Zomig tablets are not printed)/i
let records = 0
let dropped = 0
for (const row of rows) {
  const g = data.guides.find((x) => x.id === row.guideId)
  const r = g?.records.find((x) => x.payerId === 'meridian' && x.classId === row.classId)
  if (!r) throw new Error(`no record ${row.guideId}/${row.classId}`)
  const old = new Set(g.references.filter((x) => OLD.test(x.url)).map((x) => x.id))
  if (!r.sourceIds.some((id) => old.has(id))) continue // already moved
  const swap = (ids) => ids && [...new Set(ids.map((id) => (old.has(id) ? ID : id)))]
  const prior = new Map([...(r.alternatives ?? []), ...(r.paRequired ?? [])].map((x) => [x.drug, x.sourceIds]))
  const seen = new Set()
  const items = (list) => list.filter((x) => {
    if (GONE.test(x.note ?? x.reason ?? '')) { dropped++; return false }
    if (seen.has(x.drug)) return false
    seen.add(x.drug)
    return true
  }).map((x) => ({ ...x, sourceIds: swap(prior.get(x.drug)) ?? [ID] }))
  const { guideId, classId, alternatives, paRequired, ...fields } = row
  for (const [k, v] of Object.entries(fields)) {
    if (v === undefined || (v === null && !(k in r))) continue
    r[k] = v
  }
  r.paRequired = items(paRequired)
  r.alternatives = items(alternatives)
  for (const k of ['sourceIds', 'coverageSourceIds', 'restrictionSourceIds']) if (r[k]) r[k] = swap(r[k])
  r.lastReviewed = '2026-12-22'
  if (!g.references.some((x) => x.id === ID)) {
    g.references.push({
      id: ID,
      label: 'Meridian Illinois Medicaid Preferred Drug List, effective July 1, 2026',
      publisher: 'Meridian Health Plan of Illinois',
      type: 'payer',
      url: URL,
      accessed: '2026-12-22',
    })
  }
  records++
}
for (const g of data.guides.filter((x) => x.stateCode === 'IL')) {
  const used = new Set(JSON.stringify([g.records, g.classes, g.payers, g.glossary ?? []]).match(/"[a-z0-9-]+"/g)?.map((s) => s.slice(1, -1)))
  g.references = g.references.filter((x) => !OLD.test(x.url) || used.has(x.id))
  const p = g.payers.find((x) => x.id === 'meridian')
  if (p?.sourceIds) p.sourceIds = [...new Set(p.sourceIds.map((id) => (g.references.some((x) => x.id === id && OLD.test(x.url)) && g.references.some((x) => x.id === ID) ? ID : id)))]
  if (p && OLD.test(p.formularyUrl ?? '')) p.formularyUrl = URL
}
// The list prefers the HandiHaler capsule only; the Respimat 2.5 mcg spray is not preferred.
const lama = data.guides.find((x) => x.id === 'il-inhalers').records.find((x) => x.payerId === 'meridian' && x.classId === 'lama')
Object.assign(lama.preferredAgent, { brand: 'SPIRIVA HANDIHALER', strength: '18 mcg capsule for inhalation (HandiHaler)' })
// The pick is the generic; a brand field naming a non-preferred brand reads as the thing to write.
for (const [guide, cls, brand] of [['il-menopause', 'progestogen', null], ['il-menopause', 'combo', null], ['il-diabetes', 'glp1', 'VICTOZA']]) {
  data.guides.find((x) => x.id === guide).records.find((x) => x.payerId === 'meridian' && x.classId === cls).preferredAgent.brand = brand
}
console.log(`records ${records}, items dropped as no longer printed ${dropped}`)
writeValidatedFormulary(data)
