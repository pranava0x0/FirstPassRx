import { test } from 'node:test'
import assert from 'node:assert/strict'
import { coveredCashNames, cashGapChanges } from '../../src/lib/cashCoverage.mjs'

test('a closed gap cannot hide a new gap of the same size', () => {
  assert.deepEqual(cashGapChanges(['Old B', 'New C'], ['Old A', 'Old B']), { added: ['New C'], resolved: ['Old A'] })
  assert.deepEqual(cashGapChanges(['A', 'A'], ['A']), { added: [], resolved: [] })
})

test('cash names exclude examples, future classes, barriers and placeholder picks', () => {
  const r = { classId: 'active', preferredAgent: { inn: 'Drug A', brand: 'Brand A' }, alternatives: [{ drug: 'Drug B' }], paRequired: [{ drug: 'Barrier' }] }
  const guide = { classes: [{ id: 'active' }, { id: 'future', comingSoon: true }], records: [
    { ...r, verification: 'example' }, { ...r, classId: 'future' }, { ...r, noCoveredAgent: true },
  ] }
  assert.deepEqual(coveredCashNames([guide]), ['Drug B'])
  assert.deepEqual(coveredCashNames([{ ...guide, records: [r] }]), ['Brand A', 'Drug A', 'Drug B'])
})
