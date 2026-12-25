import { test } from 'node:test'
import assert from 'node:assert/strict'
import { reconcile } from '../source-completeness.mjs'
import { claimsPaFlagIn } from '../audit-row-facts.mjs'
const source = Array.from({ length: 18 }, (_, i) => `page4:row${i + 1}`)
test('independent source inventory rejects a 15-row cap', () => {
  assert.equal(reconcile(source, source).length, 0)
  assert.equal(reconcile(source, source.slice(0, 15)).filter(x => x.startsWith('missing:')).length, 3)
})
test('exclusions must be explicit and disjoint from output', () => {
  const emitted = source.slice(0, 17)
  assert.ok(reconcile(source, emitted, [{ key: source[17] }]).length)
  assert.deepEqual(reconcile(source, emitted, [{ key: source[17], reason: 'Outside the source section selected for this class' }]), [])
  assert.ok(reconcile(source, source, [{ key: source[17], reason: 'excluded' }]).length)
  assert.ok(reconcile(source, [...source, source[0]]).length)
  assert.ok(reconcile([], []).length)
})
test('both generic and brand PA clauses count in either order', () => {
  assert.equal(claimsPaFlagIn('PA required, generic and brand Cialis 5 mg: Cialis for Benign Prostatic Hyperplasia form (PDL p. 91; form list p. 112); male only'), true)
  assert.equal(claimsPaFlagIn('PA required for both generic and brand tadalafil.'), true)
  assert.equal(claimsPaFlagIn('PA required for both brand and generic tadalafil.'), true)
  assert.equal(claimsPaFlagIn('No PA required for both generic and brand tadalafil.'), false)
})
