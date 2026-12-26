import { test } from 'node:test'
import assert from 'node:assert/strict'
import { compare } from '../audit-row-history.mjs'
const row = (role, drug) => ({ guide:'x', payer:'p', class:'c', role, drug, key:JSON.stringify(['x','p','c',role,drug]), sourceIds:['official'] })
test('history distinguishes movement, text candidate and unresolved disappearance', () => {
  const result=compare([row('pa','A'),row('pa','B (generic)'),row('pa','C')],[row('alternative','A'),row('pa','B')])
  assert.equal(result.exactUnmatched,3)
  assert.equal(result.classifications['same-name role movement'],1)
  assert.equal(result.classifications['text-normalization candidate; source review required'],1)
  assert.equal(result.classifications['unresolved; not presumed deleted'],1)
  assert.ok(result.unmatched.every(x=>x.sourceVerdict==='not independently adjudicated'))
  assert.equal(compare([row('pa','A')],[row('pa','A')]).exactUnmatched,0)
})
