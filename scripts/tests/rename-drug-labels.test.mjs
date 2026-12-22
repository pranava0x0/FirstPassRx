import test from 'node:test'
import assert from 'node:assert/strict'
import { renameLabels } from '../rename-drug-labels.mjs'

const data = () => ({ guides: [{ records: [{
  paRequired: [{ drug: 'A / B', reason: 'PA required', sourceIds: ['s'] }],
  alternatives: [{ drug: 'old' }, { drug: 'new' }, { drug: 'keep' }],
}] }] })

test('renames by exact label, splits a list and never duplicates a label', () => {
  const d = data()
  const counts = renameLabels(d, { 'A / B': ['A', 'B'], old: 'new', absent: 'x' })
  const [record] = d.guides[0].records
  assert.deepEqual(record.paRequired, [
    { drug: 'A', reason: 'PA required', sourceIds: ['s'] },
    { drug: 'B', reason: 'PA required', sourceIds: ['s'] },
  ])
  assert.deepEqual(record.alternatives.map((i) => i.drug), ['new', 'keep'])
  assert.deepEqual([...counts.values()], [1, 1, 0])
})
