import { test } from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync, spawnSync } from 'node:child_process'
import { mkdtempSync, mkdirSync, copyFileSync, writeFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { withoutRepoEnv } from '../check-push.mjs'

// Under a git hook GIT_DIR points at the real repository; without this, `git init` and
// `git config user.name` below rewrote its config (core.bare, the committer identity).
const env = withoutRepoEnv(process.env)

test('inventory catches a committed removal and fails closed without baseline history', () => {
  const root = mkdtempSync(join(tmpdir(), 'firstpassrx-inventory-'))
  const git = (...args) => execFileSync('git', args, { cwd: root, stdio: 'pipe', env })
  const run = (...args) => spawnSync(process.execPath, ['scripts/check-inventory.mjs', ...args], { cwd: root, encoding: 'utf8', env })
  try {
    mkdirSync(join(root, 'scripts'))
    mkdirSync(join(root, 'src/data'), { recursive: true })
    for (const file of ['check-inventory.mjs', 'inventory-lib.mjs', 'formulary-files.mjs']) copyFileSync(new URL(`../${file}`, import.meta.url), join(root, 'scripts', file))
    git('init', '-q')
    git('config', 'user.name', 'Inventory fixture')
    git('config', 'user.email', 'fixture@example.invalid')
    const guide = { id: 'kept', payers: [], classes: [], records: [] }
    writeFileSync(join(root, 'src/data/formulary.json'), JSON.stringify({ guides: [guide] }))
    git('add', '.')
    git('commit', '-qm', 'Baseline fixture')
    assert.notEqual(run().status, 0)
    assert.match(run().stderr, /Cannot resolve inventory merge base/)
    git('update-ref', 'refs/remotes/origin/main', 'HEAD')
    assert.equal(run().status, 0)
    writeFileSync(join(root, 'src/data/formulary.json'), JSON.stringify({ guides: [] }))
    git('add', '.')
    git('commit', '-qm', 'Committed removal fixture')
    const removed = run()
    assert.notEqual(removed.status, 0)
    assert.match(removed.stderr, /guide kept/)
    assert.equal(run('--base=HEAD').status, 0)
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})
