import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mentionMatcher, stateMentions, buildPriorityReport } from '../priorities-lib.mjs'

test('combos require all ingredients in one label; combo-only mentions never satisfy a single agent', () => {
  const match = mentionMatcher(['Lisinopril', 'Hydrochlorothiazide', 'Lisinopril/Hydrochlorothiazide'])
  assert.equal(match('Lisinopril/Hydrochlorothiazide', ['lisinopril', 'hydrochlorothiazide']), false)
  assert.equal(match('Lisinopril', ['hydrochlorothiazide-lisinopril tablet']), false)
  assert.equal(match('Lisinopril', ['lisinopril/hydrochlorothiazide']), false)
  assert.equal(match('Lisinopril/Hydrochlorothiazide', ['Lisinopril-HCTZ 10/12.5 mg']), true)
  assert.equal(match('Lisinopril', ['lisinoprilium']), false)
})

test('metoprolol without a salt accepts either salt; a specific salt requires that salt', () => {
  const match = mentionMatcher(['Metoprolol', 'Metoprolol Succinate', 'Metoprolol Tartrate'])
  assert.equal(match('Metoprolol', ['Metoprolol succinate ER 25 mg']), true)
  assert.equal(match('Metoprolol Succinate', ['Metoprolol tartrate']), false)
  assert.equal(match('Metoprolol Succinate', ['Metoprolol']), false)
})

test('illustrative and no-covered-agent placeholder picks do not become mentions', () => {
  const r = { verification: 'verified', preferredAgent: { inn: 'lisinopril' }, paRequired: [], alternatives: [] }
  const state = stateMentions([{ stateCode: 'MA', records: [
    { ...r, verification: 'example' }, { ...r, noCoveredAgent: true, alternatives: [{ drug: 'losartan' }] },
  ] }])
  assert.deepEqual(state.get('MA'), ['losartan'])
})

test('state rankings distinguish no guides from a gap in an existing state', () => {
  const aggregate = { dataYear: 2024, sourceHashes: {}, meps: { prescriptions: [], conditions: [] },
    cms: { national: [], substitutionCandidates: [], states: { MA: [{ drug: 'Lisinopril', claims: 50 }], NY: [{ drug: 'Lisinopril', claims: 100 }] } } }
  const result = buildPriorityReport(aggregate, { guides: [{ stateCode: 'MA', records: [] }] })
  assert.equal(result.states.NY.hasGuides, false)
  assert.deepEqual(result.gaps, [{ drug: 'Lisinopril', states: ['MA'], claims: 50 }])
})
