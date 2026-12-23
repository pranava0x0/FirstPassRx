#!/usr/bin/env node
import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { combine, FORMULARY, PARTS } from './formulary-files.mjs'
import { inventoryLosses } from './inventory-lib.mjs'

const root = fileURLToPath(new URL('../', import.meta.url))
let base = process.argv.find((a) => a.startsWith('--base='))?.slice(7)
if (!base) {
  try {
    base = execFileSync('git', ['merge-base', 'HEAD', 'origin/main'], { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim()
  } catch {
    throw new Error('Cannot resolve inventory merge base with origin/main. Fetch origin/main and sufficient history, or pass --base=<reviewed-revision>.')
  }
}
const git = (args) => execFileSync('git', args, { cwd: root, encoding: 'utf8', maxBuffer: 256 * 1024 * 1024 })
const show = (path) => JSON.parse(git(['show', `${base}:${path}`]))
// A base from before the per-state split has the one file.
const parts = git(['ls-tree', '--name-only', base, `${PARTS}/`]).split('\n').filter((f) => /\/[A-Z]{2}\.json$/.test(f))
const before = parts.length ? combine(show(`${PARTS}/meta.json`), parts.map(show)) : show(FORMULARY)
const after = JSON.parse(readFileSync(new URL('../src/data/formulary.json', import.meta.url), 'utf8'))
const losses = inventoryLosses(before, after)
if (losses.length) throw new Error(`Formulary inventory shrank versus ${base}. Review the removals before committing:\n${losses.join('\n')}`)
console.log(`No guide, payer, class or cell removed versus ${base}.`)
