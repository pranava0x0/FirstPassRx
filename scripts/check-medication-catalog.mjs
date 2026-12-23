#!/usr/bin/env node
// UAT for "By medication": every catalog entry × every state/class it lists must show at least one plan
// card, and each product should appear once. Mirrors MedicationLookup + productFindings.
//
//   node scripts/check-medication-catalog.mjs [--json=out.json]
import './fresh-formulary.mjs'
import { readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { medicationEntries, productKey } from '../src/lib/medicationEntries.mjs'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
const gen = (f) => JSON.parse(readFileSync(join(ROOT, 'src/data/generated', f), 'utf8'))
const catalog = gen('medications.json')
const aliases = gen('medication-aliases.json')
const data = JSON.parse(readFileSync(join(ROOT, 'src/data/formulary.json'), 'utf8'))
const guides = new Map(data.guides.map((g) => [g.id, g]))
const problems = { emptyScope: [], dupKey: [], unknownScope: [], badName: [], mixedForms: [], mixedRelease: [] }
// One entry must never mix two routes (tablet vs pen, topical vs oral vs nasal, HFA vs nebulizer, patch vs
// vaginal) or two releases (IR vs ER/XR/CR/LA/SR vs DR): every label grouped under a product may differ only
// by naming its form or release, or not. A label that names two releases at once ("Quetiapine IR and ER")
// is a multi-product label and carries no single release.
// Read from the label's own words, not from the product key, so a key rule that drops a word cannot hide it.
const RELEASES = [['ir', /\b(?:ir|immediate[- ]release)\b/i], ['er', /\b(?:er|xr|xl|sr|cr|la|extended[- ]release|24[- ]?h(?:ou)?r)\b/i], ['dr', /\b(?:dr|ec|delayed[- ]release)\b/i]]
const ROUTES = [
  ['topical', /\b(?:topical|external|cream|ointment|lotion|foam|shampoo|gel)\b/i],
  ['nasal', /\bnasal\b/i],
  ['inhaled', /\b(?:inhal\w*|hfa|mdi|dpi|diskus|ellipta|respimat|nebuli[sz]\w*)\b/i],
  ['injected', /\b(?:injection|injectable|subcutaneous|intravenous|intramuscular|pen|vial|syringe|autoinjector|auto-injector|infusion)\b/i],
  ['patch', /\b(?:patch|transdermal)\b/i],
  ['vaginal', /\b(?:vaginal|ring)\b/i],
  ['eye/ear', /\b(?:ophthalmic|otic|eye drops?)\b/i],
  ['oral', /\b(?:tablets?|tabs?|capsules?|caps?|oral)\b/i],
]
// A pick's strength note may say which other forms the plan "also" lists ("850 mg tablet (..., and ER 500 mg
// also listed)"): that is the plan's list, not this pick, so the note names no form of the pick.
const ownWords = (label) => {
  const [head, ...tail] = label.split(' · ')
  return [head, tail.join(' ').replace(/\([^()]*\balso\b[^()]*\)/gi, ' ')].join(' ')
}
const namesOf = (table, label) => table.filter(([, re]) => re.test(ownWords(label))).map(([name]) => name)
const routesOf = new Map()
const releasesOf = new Map()
for (const g of data.guides) for (const r of g.records) for (const { label } of medicationEntries(r)) {
  const k = productKey(label, aliases)
  // a label naming two routes or two releases ("tablets and gel", "IR and ER") is a multi-product label
  const routes = namesOf(ROUTES, label)
  const releases = namesOf(RELEASES, label)
  if (!routesOf.has(k)) routesOf.set(k, new Map())
  if (routes.length === 1) routesOf.get(k).set(routes[0], label)
  if (!releasesOf.has(k)) releasesOf.set(k, new Map())
  if (releases.length === 1) releasesOf.get(k).set(releases[0], label)
}
for (const [k, rs] of routesOf) if (rs.size > 1) problems.mixedForms.push([k, [...rs.values()].slice(0, 3)])
for (const [k, rs] of releasesOf) if (rs.size > 1) problems.mixedRelease.push([k, [...rs.values()].slice(0, 3)])
let combos = 0
let cards = 0

const byKey = new Map()
for (const [name, scopes] of Object.entries(catalog)) {
  const key = productKey(name, aliases)
  if (!key) problems.badName.push(name)
  if (byKey.has(key)) problems.dupKey.push([byKey.get(key), name])
  else byKey.set(key, name)
  for (const scope of scopes) {
    combos++
    const [gid, cid] = scope.split('/')
    const g = guides.get(gid)
    if (!g || !g.classes.some((c) => c.id === cid)) { problems.unknownScope.push([name, scope]); continue }
    const hits = g.payers.filter((p) => {
      const r = g.records.find((x) => x.payerId === p.id && x.classId === cid)
      return r && medicationEntries(r).some((e) => productKey(e.label, aliases) === key)
    })
    cards += hits.length
    if (!hits.length) problems.emptyScope.push([name, scope])
  }
}
const n = (k) => problems[k].length
console.log(`${Object.keys(catalog).length} products · ${combos} product×state/class combos · ${cards} plan cards`)
console.log(`✗ empty scope ${n('emptyScope')} · duplicate key ${n('dupKey')} · unknown scope ${n('unknownScope')} · unnamed ${n('badName')} · mixed forms ${n('mixedForms')} · mixed release ${n('mixedRelease')}`)
for (const k of Object.keys(problems)) for (const p of problems[k].slice(0, 5)) console.log(`  ${k}: ${JSON.stringify(p)}`)
const out = process.argv.find((a) => a.startsWith('--json='))
if (out) writeFileSync(out.slice(7), JSON.stringify(problems, null, 1))
process.exit(Object.values(problems).some((v) => v.length) ? 1 : 0)
