import { test } from 'node:test'
import assert from 'node:assert/strict'
import { inventoryLosses } from '../inventory-lib.mjs'
import { DATA_CONFIG, planCommands, testPlan, testsImporting } from '../test-plan.mjs'

test('cash behavior selects consumers; unknown code and canonical data choose the full suite', () => {
  const cash = testPlan(['src/lib/cash.ts'])
  assert.equal(cash.full, false)
  assert.equal(cash.typecheck, true)
  assert.ok(cash.tests.includes('src/components/PrescribeOptions.test.tsx'))
  assert.ok(cash.tests.includes('src/components/MedicationMap.test.tsx'))
  const coverage = testPlan(['src/lib/cashCoverage.mjs'])
  assert.equal(coverage.full, false)
  assert.deepEqual(coverage.tests, ['src/lib/cash.test.ts'])
  assert.deepEqual(coverage.checks, ['test:scripts'])
  for (const path of ['src/components/NewThing.tsx', 'src/data/formulary.json', 'src/data/formulary/meta.json', 'src/data/formulary/ZZ.json', 'src/types/formulary.ts', 'scripts/new-mutator.mjs', 'package-lock.json']) assert.equal(testPlan([path]).full, true, path)
  assert.equal(testPlan(['docs/generated/priority-lists.md']).tests.length, 0)
  assert.deepEqual(testPlan(['scripts/source-registry.mjs']).checks, ['sources:check-cached', 'sources:check-registry', 'test:scripts'])
})

test('priorities select script tests and drift validation without app tests', () => {
  const plan = testPlan(['scripts/priorities-lib.mjs', 'scripts/prescribing_priorities.py'])
  assert.deepEqual(plan.checks, ['priorities:check', 'test:scripts'])
  assert.equal(plan.full, false)
})

test('inventory compares identities, catching a removed guide even when total size is unchanged', () => {
  const a = { id: 'a', payers: [{ id: 'p' }], classes: [{ id: 'c' }], records: [{ payerId: 'p', classId: 'c' }] }
  assert.deepEqual(inventoryLosses({ guides: [a] }, { guides: [a, { ...a, id: 'b' }] }), [])
  assert.deepEqual(inventoryLosses({ guides: [a] }, { guides: [{ ...a, id: 'b' }] }), ['guide a'])
  assert.deepEqual(inventoryLosses({ guides: [a] }, { guides: [{ ...a, payers: [], records: [] }] }), ['a/payers/p', 'a/records/p/c'])
})

test('pure audit normalization selects semantic fixtures while the audit CLI keeps the full gate', () => {
  const plan = testPlan(['scripts/audit-names.mjs', 'scripts/audit-row-facts.mjs'])
  assert.deepEqual(plan.checks, ['test:scripts'])
  assert.deepEqual(plan.tests, [])
  assert.equal(plan.full, false)
  assert.equal(testPlan(['scripts/audit-cells.mjs']).full, true)
})


test('archives, generated priority outputs and inventory code select their validation', () => {
  assert.deepEqual(testPlan(['sources/fixture.pdf']).tests, ['src/lib/redactSecrets.test.ts'])
  assert.deepEqual(testPlan(['sources/manifest.json']).tests, ['src/lib/redactSecrets.test.ts'])
  assert.deepEqual(testPlan(['sources/manifest.json']).nodeChecks, ['--test scripts/tests/source-store.test.mjs'])
  assert.deepEqual(testPlan(['docs/generated/priority-lists.md']).checks, ['priorities:check'])
  assert.deepEqual(testPlan(['docs/generated/priority-lists.json']).checks, ['priorities:check'])
  assert.deepEqual(testPlan(['docs/generated/state-top-drugs.md']).checks, ['priorities:check', 'top-drugs:check'])
  assert.deepEqual(testPlan(['scripts/check-inventory.mjs']).checks, ['check:inventory', 'test:scripts'])
  assert.deepEqual(testPlan(['docs/ordinary-notes.md']).checks, [])
})


test('UAT harness and saved matrices select script validation without unrelated app tests', () => {
  const plan = testPlan(['scripts/uat-interactions.js', 'scripts/check-uat.mjs', 'uat/interaction_budgets.json'])
  assert.equal(plan.full, false)
  assert.deepEqual(plan.checks, ['test:scripts'])
  assert.deepEqual(plan.tests, [])
})

test('a state file selects its derived checks and every data test, with the slow ones narrowed', () => {
  const plan = testPlan(['src/data/formulary/MD.json', 'src/data/formulary/CO.json', 'src/data/generated/guides/co-bph.json', 'src/data/generated/medications.json'])
  assert.equal(plan.full, false)
  assert.equal(plan.typecheck, false)
  assert.deepEqual(plan.states, ['CO', 'MD'])
  assert.equal(plan.checks[0], 'formulary:assemble')
  for (const name of ['check:medications', 'priorities:check', 'top-drugs:check', 'build:seo:check', 'check:inventory']) assert.ok(plan.checks.includes(name), name)
  assert.deepEqual(plan.nodeChecks, ['scripts/split-formulary.mjs --check'])
  // formulary.test.ts holds validate() and the guide invariants
  for (const name of ['formulary', 'cash', 'catalogMerges', 'readerNote', 'paRequest', 'medicationMap', 'medicationLookup', 'stateView', 'classPeers.data'])
    assert.ok(plan.tests.includes(`src/lib/${name}.test.ts`), name)
  assert.ok(plan.tests.includes('src/App.test.tsx'))
  assert.ok(!plan.tests.includes('src/styles.test.ts'))
})

test('a code change beside a state file puts the slow tests back on every state', () => {
  const states = (code) => testPlan(['src/data/formulary/MD.json', code]).states
  assert.deepEqual(states('src/lib/paRequest.ts'), [])
  assert.deepEqual(states('src/lib/stateView.test.ts'), [])
  // neither of these reaches a slow test, so the data change alone decides
  assert.deepEqual(states('src/data/pa-guidance.json'), ['MD'])
  assert.deepEqual(testPlan(['src/data/formulary/MD.json', 'src/lib/cash.ts']).states, ['MD'])
})

test('cash, PA request and PA guidance select every test that imports them', () => {
  for (const [path, target] of [['src/lib/cash.ts', 'src/lib/cash.ts'], ['src/lib/paRequest.ts', 'src/lib/paRequest.ts'], ['src/data/pa-guidance.json', 'src/data/pa-guidance.json']]) {
    const plan = testPlan([path])
    assert.equal(plan.full, false, path)
    assert.equal(plan.typecheck, true, path)
    assert.deepEqual(plan.states, [], path)
    assert.deepEqual(plan.tests, testsImporting((f) => f === target), path)
    assert.ok(plan.tests.includes('src/App.test.tsx'), path)
  }
  assert.ok(testPlan(['src/lib/paRequest.ts']).tests.includes('src/lib/stateView.test.ts'))
  assert.ok(testPlan(['src/data/pa-guidance.json']).tests.includes('src/components/ResultCard.test.tsx'))
})

test('a label table or recorded fix runs the script tests only', () => {
  const plan = testPlan(['scripts/data/label-sigs.json', 'scripts/data/review-fixes-2026-12-22-age-notes.json'])
  assert.deepEqual([plan.full, plan.checks, plan.tests], [false, ['test:scripts'], []])
  assert.deepEqual(testPlan(['scripts/data/cash-gaps.json']).tests, ['src/lib/cash.test.ts'])
})

test('a one-state data edit runs no typecheck, and its tests load the dataset through the data config', () => {
  const paths = ['node_modules', 'src/data/formulary/CO.json', 'src/data/generated/guides/co-inhalers.json']
  const plan = testPlan(paths)
  assert.equal(plan.full, false, 'a linked node_modules must not force the full suite')
  const { checks, runs } = planCommands(plan)
  // runs first and alone: the rest read the file it assembles
  assert.deepEqual(checks[0], ['npm', 'run', 'formulary:assemble'])
  assert.ok(checks.some((c) => c.join(' ') === 'node scripts/split-formulary.mjs --check'))
  assert.deepEqual(runs, [['npx', '--no-install', 'vitest', 'run', '--config', DATA_CONFIG, ...plan.tests]])
})

test('code still typechecks, and a full plan is npm test unchanged', () => {
  const { runs } = planCommands(testPlan(['src/lib/cash.ts']))
  assert.deepEqual(runs.map((c) => c.slice(0, 3)), [['npm', 'run', 'typecheck'], ['npx', '--no-install', 'vitest']])
  assert.deepEqual(planCommands(testPlan(['package.json', 'src/data/formulary/CO.json'])), { checks: [], runs: [['npm', 'test']] })
  assert.deepEqual(planCommands(testPlan([DATA_CONFIG])).runs, [['npm', 'test']])
  assert.deepEqual(planCommands(testPlan(['docs/ordinary-notes.md'])), { checks: [], runs: [] })
})
