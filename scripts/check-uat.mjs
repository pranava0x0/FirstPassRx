#!/usr/bin/env node
import { readFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'

// Validate the complete matrix, not just rows a successful browser run happened to emit.
export function uatProblems(results, budgets) {
  const problems = []
  const devices = Object.entries(budgets).filter(([device]) => !device.startsWith('_'))
  if (!devices.length) return ['no device budgets']
  for (const [device, tasks] of devices) {
    if (!tasks || typeof tasks !== 'object' || Array.isArray(tasks) || !Object.keys(tasks).length) {
      problems.push(`${device}: no task budgets`)
      continue
    }
    for (const [id, budget] of Object.entries(tasks)) {
      const row = results?.[device]?.[id]
      const key = `${device}/${id}`
      if (!Number.isSafeInteger(budget) || budget < 0) { problems.push(`${key}: invalid budget`); continue }
      if (!row || row.error) { problems.push(`${key}: ${row?.error || 'missing task'}`); continue }
      if (![row.taps, row.swipes].every(n => Number.isSafeInteger(n) && n >= 0)) {
        problems.push(`${key}: invalid tap/swipe counts`)
        continue
      }
      const total = row.taps + row.swipes
      if (row.total !== undefined && row.total !== total) problems.push(`${key}: inconsistent total`)
      if (total > budget) problems.push(`${key}: ${total} exceeds budget ${budget}`)
    }
  }
  return problems
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const args = process.argv.slice(2)
  const resultPath = args.find(a => a.startsWith('--results='))?.slice(10)
  const section = args.find(a => a.startsWith('--section='))?.slice(10)
  if (!resultPath || args.some(a => !a.startsWith('--results=') && !a.startsWith('--section='))) {
    console.error('Usage: npm run uat:check -- --results=path.json [--section=historical-key]')
    process.exitCode = 1
  } else {
    const saved = JSON.parse(readFileSync(resultPath, 'utf8'))
    const budgets = JSON.parse(readFileSync(new URL('../uat/interaction_budgets.json', import.meta.url), 'utf8'))
    const problems = uatProblems(section ? saved[section] : saved, budgets)
    console.log(JSON.stringify({ resultPath, section: section ?? null, problems }, null, 2))
    if (problems.length) process.exitCode = 1
  }
}
