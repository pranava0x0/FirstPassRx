#!/usr/bin/env node
import { execFileSync, spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { testPlan } from './test-plan.mjs'

const root = fileURLToPath(new URL('../', import.meta.url))
const base = process.argv.find((a) => a.startsWith('--base='))?.slice(7) ?? 'HEAD'
const dry = process.argv.includes('--dry-run')
const explicit = process.argv.slice(2).filter((a) => !a.startsWith('--'))
const git = (args) => execFileSync('git', args, { cwd: root, encoding: 'utf8' }).split('\0').filter(Boolean)
const paths = explicit.length ? explicit : [...new Set([...git(['diff', '--name-only', '-z', base, '--']), ...git(['ls-files', '--others', '--exclude-standard', '-z'])])]
const plan = testPlan(paths)
console.log(JSON.stringify({ paths, ...plan }, null, 2))
const commands = plan.full ? [['npm', ['test']]] : [
  ...plan.checks.map((name) => ['npm', ['run', name]]),
  ...(plan.typecheck ? [['npm', ['run', 'typecheck']]] : []),
  ...(plan.tests.length ? [['npx', ['--no-install', 'vitest', 'run', ...plan.tests]]] : []),
]
for (const [cmd, args] of commands) {
  if (dry) console.log([cmd, ...args].join(' '))
  else {
    const result = spawnSync(cmd, args, { cwd: root, stdio: 'inherit' })
    if (result.error) throw result.error
    if (result.status !== 0) process.exit(result.status ?? 1)
  }
}
if (!commands.length) console.log('No executable inputs changed; no tests selected.')
