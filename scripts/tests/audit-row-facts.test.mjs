import { test } from 'node:test'
import assert from 'node:assert/strict'
import { rowFacts, claimsPaIn, claimsStepIn } from '../audit-row-facts.mjs'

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

test('PA about sibling products does not restrict the named product', () => {
  const note = "Tier 4, limited distribution flag only; no PA or step flag (PDF p. 58). Given under the skin, so it does not replace an oral loop diuretic; the plan's other subcutaneous furosemide products need PA"
  assert.equal(claimsPaIn(note), false)
  assert.equal(claimsStepIn(note), false)
  assert.equal(claimsPaIn('No PA; its other formulations require PA'), false)
  assert.equal(claimsPaIn("PA required for this product; the plan's other products need PA too"), true)
  assert.equal(claimsStepIn('Step therapy required for this product; its other drugs are unrestricted'), true)
  // One sentence can hold the product's own claim and a sibling statement.
  assert.equal(claimsPaIn('PA required for this strength, its other formulations need no PA'), true)
  assert.equal(claimsPaIn('Its other formulations need no PA, but this strength requires PA'), true)
  assert.equal(claimsPaIn('No flag on this row, its other products, including the kit, need PA'), false)
})
