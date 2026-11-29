import { test } from 'node:test'
import assert from 'node:assert/strict'
import { inventoryLosses } from '../inventory-lib.mjs'
import { testPlan } from '../test-plan.mjs'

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
  for (const path of ['src/components/NewThing.tsx', 'src/data/formulary.json', 'scripts/new-mutator.mjs', 'package-lock.json']) assert.equal(testPlan([path]).full, true, path)
  assert.equal(testPlan(['docs/priority-lists.md']).tests.length, 0)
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
  assert.deepEqual(testPlan(['docs/priority-lists.md']).checks, ['priorities:check'])
  assert.deepEqual(testPlan(['docs/priority-lists.json']).checks, ['priorities:check'])
  assert.deepEqual(testPlan(['docs/state-top-drugs.md']).checks, ['priorities:check', 'top-drugs:check'])
  assert.deepEqual(testPlan(['scripts/check-inventory.mjs']).checks, ['check:inventory', 'test:scripts'])
  assert.deepEqual(testPlan(['docs/ordinary-notes.md']).checks, [])
})


test('UAT harness and saved matrices select script validation without unrelated app tests', () => {
  const plan = testPlan(['scripts/uat-interactions.js', 'scripts/check-uat.mjs', 'uat/interaction_budgets.json'])
  assert.equal(plan.full, false)
  assert.deepEqual(plan.checks, ['test:scripts'])
  assert.deepEqual(plan.tests, [])
})
