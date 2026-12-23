#!/usr/bin/env node
import './fresh-formulary.mjs'
import { readFileSync, writeFileSync } from 'node:fs'
import { buildPriorityReport, renderPriorities } from './priorities-lib.mjs'

const check = process.argv.includes('--check')
const root = new URL('../', import.meta.url)
const read = (path) => JSON.parse(readFileSync(new URL(path, root), 'utf8'))
const aggregate = read('scripts/data/priorities/aggregates.json')
const sources = read('scripts/data/priorities/sources.json')
for (const [name, source] of Object.entries(sources)) {
  if (aggregate.sourceHashes[name] !== source.sha256 || !/^[a-f0-9]{64}$/.test(source.sha256) || source.bytes <= 0 ||
      !/^https:\/\/(?:meps\.ahrq\.gov|data\.cms\.gov|www\.fda\.gov)\//.test(source.url)) throw new Error(`Invalid source provenance: ${name}`)
}
if (Object.keys(aggregate.sourceHashes).length !== Object.keys(sources).length || aggregate.dataYear !== 2024 || aggregate.version !== 1) throw new Error('Unexpected aggregate/source contract')
for (const rows of [aggregate.meps.prescriptions, aggregate.meps.conditions, aggregate.cms.national, ...Object.values(aggregate.cms.states), aggregate.cms.substitutionCandidates]) {
  if (rows.length < 10) throw new Error('Incomplete priority list')
  const names = new Set()
  for (const [i, row] of rows.entries()) {
    const value = row.estimate ?? row.claims
    const name = row.drug ?? row.code ?? row.brand
    if (row.rank !== i + 1 || !Number.isSafeInteger(value) || value <= 0 || names.has(name) || !name) throw new Error('Malformed ranked aggregate row')
    if (i && value > (rows[i-1].estimate ?? rows[i-1].claims)) throw new Error('Aggregate is not ranked')
    names.add(name)
  }
}
if (Object.keys(aggregate.cms.states).length < 51) throw new Error('Missing state rankings')
if (!Array.isArray(aggregate.cms.genericNames) || aggregate.cms.genericNames.length < 100 ||
    aggregate.cms.genericNames.some((n) => typeof n !== 'string' || !n) ||
    JSON.stringify(aggregate.cms.genericNames) !== JSON.stringify([...new Set(aggregate.cms.genericNames)].sort())) throw new Error('Missing complete CMS ingredient vocabulary')

// Demand signals beyond Part D: separate manifest and aggregate, same provenance rules.
const signals = read('scripts/data/priorities/signals.json')
const signalSources = read('scripts/data/priorities/signal-sources.json')
const curated = read('scripts/data/priorities/curated-signals.json')
const conditionTopics = read('scripts/data/priorities/condition-topics.json').conditions
const formulary = read('src/data/formulary.json')
for (const [name, source] of Object.entries(signalSources)) {
  if (signals.sourceHashes[name] !== source.sha256 || !/^[a-f0-9]{64}$/.test(source.sha256) || source.bytes <= 0 ||
      !/^\d{4}-\d{2}-\d{2}$/.test(source.capturedAt) ||
      !/^https:\/\/(?:data\.medicaid\.gov|data\.cms\.gov|data\.wa\.gov|data\.cdc\.gov|www\.accessdata\.fda\.gov)\//.test(source.url)) throw new Error(`Invalid signal provenance: ${name}`)
}
if (Object.keys(signals.sourceHashes).length !== Object.keys(signalSources).length || signals.version !== 1) throw new Error('Unexpected signal aggregate/source contract')
const medicaidStates = Object.values(signals.medicaid.states)
if (medicaidStates.length < 51) throw new Error('Missing Medicaid state rankings')
for (const rows of [...medicaidStates.flatMap((s) => [s.byPrescriptions, s.bySpend]), signals.paBurden.byRequests,
  ...Object.values(signals.spending).flatMap((s) => [s.bySpend, s.byClaimGrowth])]) {
  if (rows.length < 10) throw new Error('Incomplete signal list')
  const names = new Set()
  for (const [i, row] of rows.entries()) {
    if (row.rank !== i + 1 || !row.drug || names.has(row.drug)) throw new Error('Malformed ranked signal row')
    names.add(row.drug)
  }
}
const topicIds = new Set(formulary.guides.map((g) => g.topicId))
for (const [question, c] of Object.entries(conditionTopics)) {
  if (!signals.conditions.conditions[c.condition] || signals.conditions.conditions[c.condition].questionId !== question) throw new Error(`Condition ${question} missing from signals`)
  for (const t of c.topics) if (!topicIds.has(t)) throw new Error(`Condition ${c.condition} maps to unknown topic ${t}`)
}
for (const r of curated.rows) {
  if (!['press', 'industry'].includes(r.quality) || !/^https:\/\//.test(r.url) || !Number.isInteger(r.year) || !r.drug || !r.value) throw new Error(`Curated row needs quality, https source URL and year: ${r.product}`)
}
const report = buildPriorityReport(aggregate, formulary, { ...signals, curated: curated.rows })
for (const [path, text] of [
  ['docs/generated/priority-lists.json', JSON.stringify(report, null, 2) + '\n'],
  ['docs/generated/priority-lists.md', renderPriorities(report, sources, signalSources)],
]) {
  const target = new URL(path, root)
  if (check) {
    if (readFileSync(target, 'utf8') !== text) throw new Error(`${path} is stale; run npm run priorities:build`)
  } else writeFileSync(target, text)
}
console.log(`${check ? 'Checked' : 'Built'} top 10 prescriptions, conditions, FDA approval candidates; ${Object.keys(report.states).length} jurisdictions; ${report.gaps.length} gap ingredients; ${report.buildNext.length} build-next topics.`)
