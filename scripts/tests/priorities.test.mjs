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
  const codeine = mentionMatcher(['Acetaminophen With Codeine', 'Acetaminophen', 'Codeine Sulfate'])
  assert.equal(codeine('Acetaminophen With Codeine', ['Codeine/acetaminophen 30/300 mg']), true)
  assert.equal(codeine('Acetaminophen', ['Codeine/acetaminophen 30/300 mg']), false)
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

test('an ingredient outside the shortlist still prevents a combination from satisfying a single drug', () => {
  const aggregate = { dataYear: 2024, sourceHashes: {}, meps: { prescriptions: [], conditions: [] },
    cms: { genericNames: ['Amlodipine', 'Benazepril'], national: [], substitutionCandidates: [], states: { MA: [{ drug: 'Amlodipine', claims: 50 }] } } }
  const r = { verification: 'verified', preferredAgent: { inn: 'Amlodipine/benazepril' }, alternatives: [], paRequired: [] }
  const result = buildPriorityReport(aggregate, { guides: [{ stateCode: 'MA', records: [r] }] })
  assert.equal(result.states.MA.rows[0].mentioned, false)
  const match = mentionMatcher(['Losartan Potassium', 'Tamsulosin Hcl', 'Potassium', 'Hcl', '0.9% Nacl'])
  assert.equal(match('Losartan Potassium', ['Losartan potassium · 50 mg tablet']), true)
  assert.equal(match('Tamsulosin Hcl', ['Tamsulosin HCl · 0.4 mg capsule']), true)
})
