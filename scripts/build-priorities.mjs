#!/usr/bin/env node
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
const report = buildPriorityReport(aggregate, read('src/data/formulary.json'))
for (const [path, text] of [
  ['docs/priority-lists.json', JSON.stringify(report, null, 2) + '\n'],
  ['docs/priority-lists.md', renderPriorities(report, sources)],
]) {
  const target = new URL(path, root)
  if (check) {
    if (readFileSync(target, 'utf8') !== text) throw new Error(`${path} is stale; run npm run priorities:build`)
  } else writeFileSync(target, text)
}
console.log(`${check ? 'Checked' : 'Built'} top 10 prescriptions, conditions, FDA approval candidates; ${Object.keys(report.states).length} jurisdictions; ${report.gaps.length} gap ingredients.`)
