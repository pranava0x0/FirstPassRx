// One-off: cite Highmark's live drug-search pages for clopidogrel and potassium (PR 54 review).
import { readFileSync } from 'node:fs'
import { FORMULARY, writeValidatedFormulary } from '../write-formulary.mjs'

const data = JSON.parse(readFileSync(FORMULARY, 'utf8'))
const base = 'https://client.formularynavigator.com/Search.aspx?siteCode=8103967260&drugSortBy=brand&drugSortOrder=asc&targetScreen=3&drugBrandListBaseTC='
const cite = (guideId, oldIds, id, path, label) => {
  const g = data.guides.find((x) => x.id === guideId)
  const template = g.references.find((x) => x.id === oldIds)
  if (!g.references.some((x) => x.id === id)) g.references.push({ ...template, id, label, url: base + path, accessed: '2026-12-22' })
  return g.records.find((x) => x.payerId === 'highmark-bcbs')
}
const nonformulary = 'Tier 3 / Non-Formulary Drug on the Highmark drug search: not covered on a closed formulary'
const audit = (r, why) => { if (!r.verificationNote?.includes(why)) r.verificationNote = `${r.verificationNote ?? ''} [Audit 2026-12-22: ${why}]` }

const clop = 'highmark-bcbs-clopidogrel-2026-12'
const c = cite('pa-antiplatelets', 'highmark-bcbs-newtopics-2026-10', clop,
  'hematological+agents%7cplatelet+aggregation+inhibitors+-+thienopyridine+agents', 'Highmark drug search: thienopyridine platelet inhibitors')
Object.assign(c, { tier: 'Tier 1 / Formulary Generic Drug', verification: 'verified', sourceIds: [clop], coverageSourceIds: [clop], restrictionSourceIds: [clop], lastReviewed: '2026-12-22' })
c.paRequired = [{ drug: 'Plavix (clopidogrel) 75 mg', outcome: 'nonformulary', reason: nonformulary, sourceIds: [clop] }]
audit(c, 'the Highmark drug search lists clopidogrel 75 mg as Tier 1')

const k = 'highmark-bcbs-potassium-2026-12'
const p = cite('pa-potassium', 'highmark-bcbs-newtopics-2026-10-update', k,
  'electrolyte+balance-nutritional+products%7cminerals+and+electrolytes+-+potassium%2c+oral', 'Highmark drug search: oral potassium')
p.preferredAgent.inn = 'Potassium chloride crystalline extended-release tablet (generic Klor-Con M20)'
Object.assign(p, { tier: 'Tier 1 / Formulary Generic Drug', verification: 'verified', sourceIds: [k], coverageSourceIds: [k], restrictionSourceIds: [k], lastReviewed: '2026-12-22' })
p.alternatives = [
  { drug: 'Potassium chloride ER capsule 8 mEq and 10 mEq', note: 'Tier 1 / Formulary Generic Drug; no restriction note', sourceIds: [k] },
  { drug: 'Potassium chloride ER tablet 8 mEq and 10 mEq', note: 'Tier 1 / Formulary Generic Drug; no restriction note', sourceIds: [k] },
]
p.paRequired = [
  { drug: 'Pokonza (potassium chloride oral liquid and packet)', outcome: 'pa', reason: 'Prior authorization and a day supply limit; Tier 3 / Non-Formulary on the Highmark drug search', sourceIds: [k] },
  { drug: 'Potassium chloride oral liquid and packet', outcome: 'nonformulary', reason: nonformulary, sourceIds: [k] },
]
audit(p, 'the Highmark drug search lists the 20 mEq particle tablet as Tier 1; no other 20 mEq generic tablet is listed')
writeValidatedFormulary(data)
