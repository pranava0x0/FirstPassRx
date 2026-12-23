#!/usr/bin/env node
// `npm test`'s pretest: every check that does not need the app test runner.
// formulary-files assembles src/data/formulary.json, which most of the others read, so it runs
// first and alone. The rest write nothing in the repository (their tests use temporary
// directories), so they run at the same time. A check that starts writing a file another one
// reads has to move out of CHECKS and run before it.
import { spawn } from 'node:child_process'
import { readdirSync } from 'node:fs'
import { availableParallelism } from 'node:os'
import { resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { PRETEST_STAMP, RECORD, dropNote, treeState, withoutRepoEnv, writeNote } from './check-push.mjs'

const root = fileURLToPath(new URL('../', import.meta.url))

export const FIRST = { name: 'formulary-files', commands: [['node', 'scripts/formulary-files.mjs']] }
const node = (name, ...args) => ({ name, commands: [['node', ...args]] })

export const checks = () => [
  { name: 'syntax', commands: readdirSync(resolve(root, 'scripts')).filter((f) => f.endsWith('.mjs')).map((f) => ['node', '--check', `scripts/${f}`]) },
  node('inventory', 'scripts/check-inventory.mjs'),
  // CLAUDE.md and AGENTS.md are loaded into every request and subagent: 20 KB at most. Offline;
  // `.cbp/seed.sh --check` also compares with upstream, which a test run must not depend on.
  { name: 'instruction budget', commands: [['python3', '.cbp/tools/instruction_budget.py', '.']] },
  node('split chunks', 'scripts/split-formulary.mjs', '--check'),
  node('SEO files', 'scripts/build-seo.mjs', '--check'),
  node('medication catalog', 'scripts/check-medication-catalog.mjs'),
  node('PA state rules', 'scripts/build-pa-state-rules.mjs', '--check'),
  node('priorities', 'scripts/build-priorities.mjs', '--check'),
  node('state top drugs', 'scripts/state-top-drugs.mjs', '--top=50', '--check'),
  node('source registry', 'scripts/source-registry.mjs', '--check-registry'),
  node('cached source rows', 'scripts/source-registry.mjs', '--cached-regressions'),
  // Expanded here: Node 20, which CI runs, does not expand a glob itself.
  node('script tests (node)', '--test', ...readdirSync(resolve(root, 'scripts/tests')).filter((f) => f.endsWith('.test.mjs')).map((f) => `scripts/tests/${f}`)),
  { name: 'script tests (python)', commands: [['python3', '-m', 'unittest', 'discover', '-s', 'scripts/tests', '-p', 'test_*.py']] },
]

function exec([cmd, ...args], cwd) {
  return new Promise((done) => {
    const child = spawn(cmd === 'node' ? process.execPath : cmd, args, { cwd, env: withoutRepoEnv(process.env), stdio: ['ignore', 'pipe', 'pipe'] })
    const out = []
    child.stdout.on('data', (d) => out.push(d))
    child.stderr.on('data', (d) => out.push(d))
    child.on('error', (e) => done({ ok: false, out: `${cmd}: ${e.message}\n` }))
    child.on('close', (code, signal) => done({ ok: code === 0, out: Buffer.concat(out).toString() + (signal ? `killed by ${signal}\n` : '') }))
  })
}

// A check with many commands (the syntax check) runs a few at a time and reports as one.
async function runCheck({ name, commands }, cwd, log) {
  const started = Date.now()
  const queue = [...commands]
  const failed = []
  const notes = []
  await Promise.all(Array.from({ length: Math.min(availableParallelism(), queue.length) }, async () => {
    while (queue.length) {
      const command = queue.shift()
      const r = await exec(command, cwd)
      if (!r.ok) failed.push(`$ ${command.join(' ')}\n${r.out}`)
      // A passing check that left something untested has to stay visible.
      else notes.push(...r.out.split('\n').filter((line) => /NOT CHECKED|skipped=[1-9]/.test(line)))
    }
  }))
  const ok = commands.length > 0 && !failed.length
  log(`${ok ? 'ok  ' : 'FAIL'}  ${name} (${((Date.now() - started) / 1000).toFixed(1)} s)`)
  for (const line of notes) log(`      ${line}`)
  return { name, ok, out: failed.join('\n') || 'nothing to run\n' }
}

/** Runs `first` alone, then `rest` together. Returns the names of the checks that failed. */
export async function runChecks(first, rest, { cwd = root, log = console.log, afterFirst } = {}) {
  let results = [await runCheck(first, cwd, log)]
  if (results[0].ok) {
    afterFirst?.()
    results = results.concat(await Promise.all(rest.map((check) => runCheck(check, cwd, log))))
  }
  const failed = results.filter((r) => !r.ok)
  for (const r of failed) log(`\n--- ${r.name} ---\n${r.out.trimEnd()}`)
  return failed.map((r) => r.name)
}

async function main() {
  const startedAt = Date.now()
  dropNote(root, PRETEST_STAMP)
  let state = null
  const failed = await runChecks(FIRST, checks(), { afterFirst: () => { state = treeState(root) } })
  console.log(`pretest: ${((Date.now() - startedAt) / 1000).toFixed(1)} s`)
  if (failed.length) {
    dropNote(root, RECORD)
    console.error(`\npretest failed: ${failed.join(', ')}.`)
    process.exitCode = 1
  } else if (state) writeNote(root, PRETEST_STAMP, { state, startedAt, at: Date.now() })
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) await main()
