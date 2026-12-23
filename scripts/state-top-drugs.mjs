#!/usr/bin/env node
// State view of the pinned priority pipeline. No hidden downloads: priorities:fetch +
// priorities:extract refresh source data; this command only compares it with the formulary.
import './fresh-formulary.mjs'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { buildPriorityReport } from './priorities-lib.mjs'

const root = fileURLToPath(new URL('../', import.meta.url))
const options = Object.fromEntries(process.argv.slice(2).map((a) => {
  const match = /^--(top|year|states|out|check)(?:=(.*))?$/.exec(a)
  if (!match) throw new Error(`Unknown option: ${a}`)
  return [match[1], match[2] ?? true]
}))
const top = Number(options.top ?? 40)
if (!Number.isInteger(top) || top < 1 || top > 50) throw new Error('--top must be an integer from 1 to 50')
if (String(options.year ?? '2024') !== '2024') throw new Error('Only pinned data year 2024 is available; update the source pipeline for another year')
const read = (path) => JSON.parse(readFileSync(resolve(root, path), 'utf8'))
const report = buildPriorityReport(read('scripts/data/priorities/aggregates.json'), read('src/data/formulary.json'))
const states = options.states ? String(options.states).split(',').map((s) => s.toUpperCase()) : Object.keys(report.states)
if (states.some((s) => !report.states[s])) throw new Error('--states contains an unsupported jurisdiction')
const text = [
  '# Top Medicare Part D drugs by state vs FirstPassRx mentions', '',
  `CMS 2024 claims; top ${top}. [National prescriptions, conditions, substitution candidates, sources and limitations](priority-lists.md). Rebuild: npm run top-drugs. Mentioned does not establish exact-product or plan coverage.`, '',
  ...states.map((st) => {
    const state = report.states[st]
    return `- **${st}**${state.hasGuides ? '' : ' (no guides yet)'}: ` + state.rows.slice(0, top).map((r) => `${r.drug} (${r.claims.toLocaleString('en-US')}${state.hasGuides && r.mentioned ? '; mentioned' : ''})`).join('; ')
  }), '',
].join('\n')
const output = resolve(root, options.out ?? 'docs/generated/state-top-drugs.md')
if (options.check) {
  if (readFileSync(output, 'utf8') !== text) throw new Error('State drug report is stale; run npm run top-drugs')
} else {
  mkdirSync(dirname(output), { recursive: true })
  writeFileSync(output, text)
}
console.log(`${options.check ? 'Checked' : 'Built'} ${states.length} jurisdictions, top ${top}; pinned 2024 source data.`)
