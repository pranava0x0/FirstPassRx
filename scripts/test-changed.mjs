#!/usr/bin/env node
import { execFileSync, spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { runChecks } from './pretest.mjs'
import { planCommands, testPlan } from './test-plan.mjs'

const root = fileURLToPath(new URL('../', import.meta.url))
const base = process.argv.find((a) => a.startsWith('--base='))?.slice(7) ?? 'HEAD'
const dry = process.argv.includes('--dry-run')
const explicit = process.argv.slice(2).filter((a) => !a.startsWith('--'))
const git = (args) => execFileSync('git', args, { cwd: root, encoding: 'utf8' }).split('\0').filter(Boolean)
const paths = explicit.length ? explicit : [...new Set([...git(['diff', '--name-only', '-z', base, '--']), ...git(['ls-files', '--others', '--exclude-standard', '-z'])])]
const plan = testPlan(paths)
console.log(JSON.stringify({ paths, ...plan }, null, 2))
const { checks, runs } = planCommands(plan)
// Only this plan narrows the per-state tests; a TEST_STATES left in the shell never does.
const env = { ...process.env }
delete env.TEST_STATES
if (!plan.full && plan.states.length) env.TEST_STATES = plan.states.join(',')
if (!checks.length && !runs.length) console.log('No executable inputs changed; no tests selected.')
if (dry) {
  for (const command of [...checks, ...runs]) {
    const prefix = command[0] === 'npx' && env.TEST_STATES ? [`TEST_STATES=${env.TEST_STATES}`] : []
    console.log([...prefix, ...command].join(' '))
  }
  process.exit(0)
}
if (checks.length) {
  const [first, ...rest] = checks.map((command) => ({ name: command.join(' '), commands: [command] }))
  if ((await runChecks(first, rest, { cwd: root })).length) process.exit(1)
}
for (const [cmd, ...args] of runs) {
  const result = spawnSync(cmd, args, { cwd: root, stdio: 'inherit', env })
  if (result.error) throw result.error
  if (result.status !== 0) process.exit(result.status ?? 1)
}
