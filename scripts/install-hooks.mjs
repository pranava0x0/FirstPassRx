#!/usr/bin/env node
// Copy the tracked hooks into this repository's hooks directory (shared by every worktree).
// Changes no git config. A hook that is already there and is not ours is left alone.
import { execFileSync } from 'node:child_process'
import { chmodSync, copyFileSync, existsSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('../', import.meta.url))
const hooks = resolve(root, execFileSync('git', ['rev-parse', '--git-common-dir'], { cwd: root, encoding: 'utf8' }).trim(), 'hooks')
for (const name of ['pre-push']) {
  const to = resolve(hooks, name)
  if (existsSync(to) && !readFileSync(to, 'utf8').includes('firstpassrx-push-check')) {
    console.error(`${to} exists and is not this project's hook; merge it by hand.`)
    process.exitCode = 1
    continue
  }
  copyFileSync(resolve(root, 'scripts/hooks', name), to)
  chmodSync(to, 0o755)
  console.log(`Installed ${name} hook.`)
}
