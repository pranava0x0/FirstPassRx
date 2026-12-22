import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mentionMatcher, stateMentions, buildPriorityReport, priorityGaps, ingredientKey, renderPriorities } from '../priorities-lib.mjs'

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

test('ingredient keys merge salt spellings across signals but keep metoprolol salts and combinations apart', () => {
  assert.equal(ingredientKey('Amlodipine Besylate'), ingredientKey('Amlodipine'))
  assert.equal(ingredientKey('Semaglutide (weight management)'), 'semaglutide')
  assert.notEqual(ingredientKey('Metoprolol Succinate'), ingredientKey('Metoprolol Tartrate'))
  assert.equal(ingredientKey('Benazepril/Amlodipine'), ingredientKey('Amlodipine Besylate/Benazepril HCl'))
})

test('gap rule: top 25 of any signal, not mentioned, one row per ingredient with a rank column per signal', () => {
  const partD = [{ rank: 1, drug: 'Atorvastatin Calcium' }, { rank: 2, drug: 'Lisinopril' }, { rank: 26, drug: 'Too Low' }]
  const medicaid = [{ rank: 3, drug: 'Atorvastatin' }, { rank: 1, drug: 'Albuterol' }]
  const paBurden = [{ rank: 1, drug: 'Semaglutide' }, { rank: 2, drug: 'Semaglutide (weight management)' }]
  const gaps = priorityGaps({ partD: [...partD, ...Array.from({ length: 30 }, (_, i) => ({ rank: i + 3, drug: `Filler ${i}` }))].sort((a, b) => a.rank - b.rank), medicaid, paBurden },
    (drug) => /lisinopril|filler/i.test(drug))
  assert.deepEqual(gaps.map((g) => [g.drug, g.partDRank, g.medicaidRank, g.paBurdenRank]), [
    ['Atorvastatin Calcium', 1, 3, null], ['Albuterol', null, 1, null], ['Semaglutide', null, null, 1]])
  // One mentioned spelling of the ingredient is enough to close the gap.
  assert.deepEqual(priorityGaps({ partD: [{ rank: 1, drug: 'Amlodipine Besylate' }], medicaid: [{ rank: 1, drug: 'Amlodipine' }] }, (d) => d === 'Amlodipine'), [])
})

const signalFixture = () => ({
  medicaid: { year: 2025, topUnmappedProducts: [], states: {
    MA: { byPrescriptions: [{ rank: 1, drug: 'Albuterol', prescriptions: 9, amountReimbursed: 1 }], bySpend: [{ rank: 1, drug: 'Albuterol', prescriptions: 9, amountReimbursed: 1 }], suppressedRows: 2 },
    NY: { byPrescriptions: [{ rank: 1, drug: 'Lisinopril', prescriptions: 9, amountReimbursed: 1 }], bySpend: [{ rank: 1, drug: 'Lisinopril', prescriptions: 9, amountReimbursed: 1 }], suppressedRows: 0 } } },
  spending: { partD: { year: 2024, growthFloorPriorYearClaims: 1, bySpend: [], byClaimGrowth: [] }, medicaid: { year: 2024, growthFloorPriorYearClaims: 1, bySpend: [], byClaimGrowth: [] } },
  paBurden: { year: 2024, scope: 'WA only', denialRateFloorRequests: 1, byRequests: [{ rank: 1, drug: 'Tretinoin', requests: 5, denialRatePercent: 50, carriers: 1 }], byDenialRate: [] },
  conditions: { conditions: {}, states: { MA: [], NY: [] } },
  curated: [],
})

test('signals: no-guide states say "no guides yet"; build-next counts jurisdictions per topic and per signal', () => {
  const aggregate = { dataYear: 2024, sourceHashes: {}, meps: { prescriptions: [], conditions: [] },
    cms: { national: [], substitutionCandidates: [], states: { MA: [{ rank: 1, drug: 'Lisinopril', claims: 50 }], NY: [{ rank: 1, drug: 'Lisinopril', claims: 100 }] } } }
  const record = (inn) => ({ verification: 'verified', preferredAgent: { inn }, alternatives: [], paRequired: [] })
  const formulary = { guides: [
    { stateCode: 'MA', topicId: 'ace-inhibitors', records: [record('lisinopril')] },
    { stateCode: 'MA', topicId: 'inhalers', records: [] },
    { stateCode: 'XX', topicId: 'inhalers', records: [record('albuterol')] },
  ] }
  const report = buildPriorityReport(aggregate, formulary, signalFixture())
  assert.equal(report.states.NY.priorityGapsStatus, 'no guides yet')
  assert.deepEqual(report.states.NY.priorityGaps, [])
  assert.deepEqual(report.states.MA.priorityGaps.map((g) => g.drug), ['Albuterol', 'Tretinoin'])
  assert.equal(report.states.MA.medicaidTop.byPrescriptions[0].mentioned, false)
  const byTopic = Object.fromEntries(report.buildNext.map((t) => [t.topic, t]))
  assert.deepEqual([byTopic.inhalers.jurisdictions, byTopic.inhalers.withGuides, byTopic.inhalers.bySignal.medicaid], [1, ['MA'], 1])
  assert.deepEqual([byTopic['ace-inhibitors'].jurisdictions, byTopic['ace-inhibitors'].withoutGuides, byTopic['ace-inhibitors'].bySignal.partD], [1, 1, 1])
  assert.equal(byTopic['new topic: Tretinoin'].jurisdictions, 2)
  assert.equal(report.buildNext[0].topic, 'new topic: Tretinoin')
  assert.deepEqual(report.signals.paBurden.byRequests[0].notMentionedInStatesWithGuides, ['MA', 'XX'])
  const md = renderPriorities(report, {}, {})
  assert.match(md, /### NY \(no guides yet\)[\s\S]*Priority gaps: no guides yet\./)
  assert.match(md, /\| Albuterol \| N\/A \| 1 \| N\/A \|/)
})

test('report without signals keeps its original shape for state-top-drugs', () => {
  const aggregate = { dataYear: 2024, sourceHashes: {}, meps: { prescriptions: [], conditions: [] },
    cms: { national: [], substitutionCandidates: [], states: { MA: [{ drug: 'Lisinopril', claims: 50 }] } } }
  const report = buildPriorityReport(aggregate, { guides: [] })
  assert.equal(report.signals, undefined)
  assert.equal(report.states.MA.priorityGaps, undefined)
})
