#!/usr/bin/env node
// Rename drug labels in paRequired/alternatives by exact match, from a reviewed table.
//
//   node scripts/rename-drug-labels.mjs scripts/data/drug-label-renames.json [--dry-run]
//
// The table is { "<old label>": "<new label>" | ["<label>", ...] }. A string renames the item; a
// list splits one item naming several products into one item per product, each keeping the item's
// reason, note, outcome and sources. An entry may be { drug, reason|note } where the shared text
// was true of only some of the products. No audit note is added to the record. A label already present in the same collection is merged away, never duplicated.
import './fresh-formulary.mjs'
import { readFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import { FORMULARY, writeValidatedFormulary } from './write-formulary.mjs'

export function renameLabels(data, table) {
  const counts = new Map(Object.keys(table).map((k) => [k, 0]))
  for (const guide of data.guides) {
    for (const record of guide.records) {
      for (const key of ['paRequired', 'alternatives']) {
        const list = record[key]
        if (!list?.some((item) => Object.hasOwn(table, item.drug))) continue
        const taken = new Set(list.filter((item) => !Object.hasOwn(table, item.drug)).map((item) => item.drug))
        record[key] = list.flatMap((item) => {
          if (!Object.hasOwn(table, item.drug)) return [item]
          counts.set(item.drug, counts.get(item.drug) + 1)
          return [table[item.drug]].flat()
            .map((entry) => (typeof entry === 'string' ? { drug: entry } : entry))
            .filter(({ drug }) => !taken.has(drug) && taken.add(drug))
            .map((entry) => ({ ...item, ...entry }))
        })
      }
    }
  }
  return counts
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const file = process.argv.slice(2).find((a) => !a.startsWith('--'))
  if (!file) {
    console.error('usage: node scripts/rename-drug-labels.mjs <table.json> [--dry-run]')
    process.exit(2)
  }
  const data = JSON.parse(readFileSync(FORMULARY, 'utf8'))
  const counts = renameLabels(data, JSON.parse(readFileSync(file, 'utf8')))
  const total = [...counts.values()].reduce((a, b) => a + b, 0)
  console.log(`label renames: ${total} item(s); ${[...counts.values()].filter((n) => !n).length} label(s) not present`)
  if (process.argv.includes('--dry-run')) console.log('(dry run: nothing written)')
  else if (total) writeValidatedFormulary(data)
}
