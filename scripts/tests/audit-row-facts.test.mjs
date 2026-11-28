import { test } from 'node:test'
import assert from 'node:assert/strict'
import { rowFacts } from '../audit-row-facts.mjs'

test('written-out PA retains the quantity condition instead of becoming unrestricted', () => {
  const facts = rowFacts({ notes: 'QL: Prior Authorization required for || Quantity exceeding 4 per 30 days', flags: ['QL'] })
  assert.equal(facts.hasPa, true)
  assert.equal(facts.qtyCond, true)
  assert.equal(facts.conditional, true)
  assert.match(facts.paText, /Quantity exceeding 4 per 30 days/)
})
test('negated written-out PA does not invent a restriction', () => {
  for (const notes of ['No Prior Authorization required', 'Prior Authorization not required', 'without Prior Authorization required'])
    assert.equal(rowFacts({ notes, flags: [] }).hasPa, false)
})
test('explicit PA, age conditions and original MassHealth cells retain their meaning', () => {
  assert.equal(rowFacts({ notes: 'PA', flags: ['PA'] }).conditional, false)
  assert.equal(rowFacts({ notes: 'PA age 65 years or older', flags: ['PA'] }).ageCond, true)
  assert.equal(rowFacts({ pa: '', notes: '#, A90', flags: [] }).brandPaMarker, true)
  assert.equal(rowFacts({ pa: 'PA > 30 units per day', notes: '', flags: [] }).qtyCond, true)
})
