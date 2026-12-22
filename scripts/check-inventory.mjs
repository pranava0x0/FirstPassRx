#!/usr/bin/env node
import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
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
const before = JSON.parse(execFileSync('git', ['show', `${base}:src/data/formulary.json`], { cwd: root, encoding: 'utf8', maxBuffer: 256 * 1024 * 1024 }))
const after = JSON.parse(readFileSync(new URL('../src/data/formulary.json', import.meta.url), 'utf8'))
const losses = inventoryLosses(before, after)
if (losses.length) throw new Error(`Formulary inventory shrank versus ${base}. Review the removals before committing:\n${losses.join('\n')}`)
console.log(`No guide, payer, class or cell removed versus ${base}.`)
