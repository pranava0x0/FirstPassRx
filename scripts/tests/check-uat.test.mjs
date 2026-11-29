import { test } from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { uatProblems } from '../check-uat.mjs'

test('UAT budgets reject missing tasks, errors, invalid counts and disguised overruns', () => {
  const budgets = { _note: 'fixture', mobile: { preferred: 0, draft: 2 }, desktop: { preferred: 0 } }
  const valid = { mobile: { preferred: { taps: 0, swipes: 0 }, draft: { taps: 1, swipes: 1, total: 2 } }, desktop: { preferred: { taps: 0, swipes: 0 } } }
  assert.deepEqual(uatProblems(valid, budgets), [])
  assert.ok(uatProblems(valid, {}).length > 0)
  assert.ok(uatProblems(valid, { mobile: {} }).length > 0)
  assert.equal(uatProblems({}, budgets).length, 3)
  assert.equal(uatProblems(undefined, budgets).length, 3)
  for (const row of [{ error: 'timeout' }, { taps: -1, swipes: 1 }, { taps: 0.5, swipes: 0 }, { taps: 0, swipes: 0, total: 2 }, { taps: 3, swipes: 0, total: 0 }]) {
    assert.ok(uatProblems({ ...valid, mobile: { ...valid.mobile, draft: row } }, budgets).length > 0)
  }
})

test('UAT CLI requires explicit results; historical reports need an explicit section', () => {
  const run = args => spawnSync(process.execPath, ['scripts/check-uat.mjs', ...args], { encoding: 'utf8' })
  const directory = mkdtempSync(join(tmpdir(), 'firstpassrx-uat-'))
  try {
    const budgets = JSON.parse(readFileSync(new URL('../../uat/interaction_budgets.json', import.meta.url), 'utf8'))
    const matrix = Object.fromEntries(Object.entries(budgets).filter(([name]) => !name.startsWith('_'))
      .map(([device, tasks]) => [device, Object.fromEntries(Object.keys(tasks).map(id => [id, { taps: 0, swipes: 0 }]))]))
    const path = join(directory, 'saved.json')
    writeFileSync(path, JSON.stringify({ historical: matrix }))
    assert.equal(run([]).status, 1)
    assert.equal(run([`--results=${path}`]).status, 1)
    assert.equal(run([`--results=${path}`, '--section=historical']).status, 0)
    assert.equal(run([`--results=${path}`, '--section=missing']).status, 1)
    writeFileSync(path, JSON.stringify(matrix))
    assert.equal(run([`--results=${path}`]).status, 0)
  } finally {
    rmSync(directory, { recursive: true, force: true })
  }
})
