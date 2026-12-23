import { test } from 'node:test'
import assert from 'node:assert/strict'
import { renderMap } from '../build-map.mjs'

const guide = (topicId, url) => ({
  stateCode: 'ZZ',
  region: 'Zed',
  topicId,
  references: [{ id: 'r', label: 'PDL', url }],
  payers: [{ name: 'Zed Medicaid', pbm: 'Own', sourceIds: ['r'] }],
})

test('one row per state and plan, linking the most-cited document', () => {
  const guides = [guide('a', 'https://x.test/2'), guide('b', 'https://x.test/1'), guide('c', 'https://x.test/1')]
  const map = renderMap(guides, { states: [{ code: 'ZZ', name: 'Zed', plans: [] }] })
  assert.equal(map.states, 1)
  assert.equal(map.indexOnly, 0)
  assert.equal(map.plans, 1)
  const rows = map.text.split('\n').filter((l) => l.startsWith('| Zed Medicaid |'))
  assert.deepEqual(rows, ['| Zed Medicaid | Medicaid | Own | 3 | [PDL](https://x.test/1) |'])
})
