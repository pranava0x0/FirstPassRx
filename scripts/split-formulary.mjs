import './fresh-formulary.mjs'
import fs from 'node:fs'
import path from 'node:path'
import process from 'node:process'
import { fileURLToPath } from 'node:url'

import { brandAliases, medicationEntries, plansByKey, productKey, topDrugEntry } from '../src/lib/medicationEntries.mjs'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const sourcePath = path.join(root, 'src/data/formulary.json')
const outputDir = path.join(root, 'src/data/generated')
const guidesDir = path.join(outputDir, 'guides')
const checkOnly = process.argv.includes('--check')

const formulary = JSON.parse(fs.readFileSync(sourcePath, 'utf8'))
const outputs = new Map()
outputs.set(
  path.join(outputDir, 'index.json'),
  `${JSON.stringify(
    {
      meta: formulary.meta,
      guides: formulary.guides.map(({ id, label, stateCode, region, topicId, topic }) => ({
        id,
        label,
        stateCode,
        region,
        topicId,
        topic,
      })),
    },
    null,
    2,
  )}\n`,
)
for (const guide of formulary.guides) {
  outputs.set(path.join(guidesDir, `${guide.id}.json`), `${JSON.stringify(guide, null, 2)}\n`)
}

// The optional lookup downloads names and guide/class pointers, never the full formulary.
// One entry per product (productKey), named by its most widely listed spelling, so picking Dovato
// reaches every state however each plan wrote it (2026-11-22: only Texas showed up before).
const allRecords = formulary.guides.flatMap((g) => g.records)
const aliases = brandAliases(allRecords, allRecords.flatMap((r) => medicationEntries(r).map((e) => e.label)))
outputs.set(path.join(outputDir, 'medication-aliases.json'), JSON.stringify(aliases, null, 1) + '\n')
const byKey = new Map()
for (const guide of formulary.guides) {
  for (const record of guide.records) {
    for (const { label } of medicationEntries(record)) {
      const key = productKey(label, aliases) || label
      if (!byKey.has(key)) byKey.set(key, { scopes: new Set(), labels: new Map() })
      const entry = byKey.get(key)
      entry.scopes.add(guide.id + '/' + record.classId)
      // Count a spelling once per plan document: a national list reused in 25 states is one voice,
      // or each new state renames the entry after that list's wording.
      const doc = guide.payers.find((p) => p.id === record.payerId)?.formularyUrl ?? record.payerId
      if (!entry.labels.has(label)) entry.labels.set(label, new Set())
      entry.labels.get(label).add(doc)
    }
  }
}
const catalog = new Map()
const nameByKey = new Map()
for (const [key, { scopes, labels: spellings }] of byKey) {
  // A pick's label is "name · strength". An entry named with its strength reads as a filter (the view then
  // shows only plans listing that strength), so a pick names its entry by the part before " · " when that
  // part is the same product key on its own.
  const labels = new Map()
  for (const [l, docs] of spellings) {
    const head = l.split(' · ')[0]
    const name = head !== l && productKey(head, aliases) === key ? head : l
    if (!labels.has(name)) labels.set(name, new Set())
    for (const d of docs) labels.get(name).add(d)
  }
  // A spelling without a " · strength" tail names the product; a pick's label names one strength of
  // it. Prefer the former, or each state that reuses a national plan's pick renames the entry.
  // Then one with no digits at all: "Atorvastatin" over "Atorvastatin 10 mg, 20 mg", so the picker and
  // the entry's link read as the product, not as one strength a single plan printed.
  const bare = (l) => (l.includes(' · ') ? 2 : /\d/.test(l) ? 1 : 0)
  // An entry is named for the form most plans list ("Zolpidem tablet", not the one plan's "Zolpidem capsule"):
  // spellings that name a different dose form than the majority are used only when none else exist.
  const formWord = (l) => l.toLowerCase().match(/\b(tablet|capsule|vial|pen|autoinjector|syringe|patch|ointment|cream|gel|solution|suspension|inhaler|kit)s?\b/)?.[1]
  const tally = new Map()
  for (const [l, docs] of labels) { const w = formWord(l); if (w) tally.set(w, (tally.get(w) ?? 0) + docs.size) }
  const majority = [...tally].sort((a, b) => b[1] - a[1])[0]?.[0]
  const pool = [...labels].filter(([l]) => !majority || !formWord(l) || formWord(l) === majority)
  // A lone lowercase word ("metformin", a list's table cell) never names an entry that has a better spelling.
  const lone = (l) => (/^[a-z]+$/.test(l) ? 1 : 0)
  const name = (pool.length ? pool : [...labels]).sort((a, b) => bare(a[0]) - bare(b[0]) || lone(a[0]) - lone(b[0]) || b[1].size - a[1].size || a[0].length - b[0].length || a[0].localeCompare(b[0]))[0][0]
  catalog.set(name, scopes)
  nameByKey.set(key, name)
}
const planIndex = plansByKey(formulary.guides, aliases)
// One product per line keeps policy-data changes readable in a diff.
const labels = [...catalog.keys()].sort()
outputs.set(path.join(outputDir, 'medications.json'),
  '{\n' + labels.map(label => JSON.stringify(label) + ':' + JSON.stringify([...catalog.get(label)].sort())).join(',\n') + '\n}\n')

// Each covered state's ten top Medicare Part D drugs by 2024 claims (CMS), for the entry point from a state
// into "By medication". Loaded on demand by the view; the names are CMS's, resolved to catalog products there.
const partD = JSON.parse(fs.readFileSync(path.join(root, 'scripts/data/priorities/aggregates.json'), 'utf8')).cms.states
const coveredStates = [...new Set(formulary.guides.map((g) => g.stateCode))].sort()
outputs.set(
  path.join(outputDir, 'state-top-drugs.json'),
  JSON.stringify({ year: 2024, source: 'CMS Medicare Part D Prescribers by Geography and Drug, 2024 claims', states: Object.fromEntries(coveredStates.map((st) => [st, partD[st].slice(0, 10).map((r) => [r.drug, r.claims, topDrugEntry(planIndex, aliases, r.drug, st, (k) => nameByKey.get(k)) ?? null])])) }, null, 1) + '\n',
)

const expectedPaths = new Set(outputs.keys())
const existingGuidePaths = fs.existsSync(guidesDir)
  ? fs.readdirSync(guidesDir).map((name) => path.join(guidesDir, name))
  : []
const stalePaths = existingGuidePaths.filter((filePath) => !expectedPaths.has(filePath))
const changedPaths = [...outputs].filter(
  ([filePath, content]) => !fs.existsSync(filePath) || fs.readFileSync(filePath, 'utf8') !== content,
)

if (checkOnly) {
  if (changedPaths.length > 0 || stalePaths.length > 0) {
    const changed = [...changedPaths.map(([filePath]) => filePath), ...stalePaths]
      .map((filePath) => path.relative(root, filePath))
      .join(', ')
    throw new Error(`Generated formulary chunks are stale: ${changed}. Run npm run data:split.`)
  }
  console.log(`Formulary chunks match ${formulary.guides.length} canonical guides.`)
  process.exit(0)
}

fs.mkdirSync(guidesDir, { recursive: true })
for (const stalePath of stalePaths) fs.rmSync(stalePath)
for (const [filePath, content] of changedPaths) fs.writeFileSync(filePath, content)
console.log(`Wrote ${formulary.guides.length} guide chunks from src/data/formulary.json.`)
