import { test } from 'node:test'
import assert from 'node:assert/strict'
import { rowFacts, claimsPaIn, claimsPaFlagIn, claimsStepIn, claimsAbsenceIn, claimsOnlyDoseLimitPa, claimsOnlyAgePa, planListDecides, stateRequiresMore, openClassNonPreferred, genericRowForBrand, ownClaimText } from '../audit-row-facts.mjs'

test('literal absence stays distinct from a nonformulary or nonpreferred designation', () => {
  for (const text of ['Not listed; mandatory generic substitution', 'Not printed for the tablet', 'Not on PDL', 'Absent from the formulary'])
    assert.equal(claimsAbsenceIn(text), true, text)
  for (const text of ['Tier 3 non-formulary', 'Not on the preferred list', 'Not listed as preferred', 'Non-preferred, covered'])
    assert.equal(claimsAbsenceIn(text), false, text)
})

test('exception routing is not itself a literal PA flag claim', () => {
  assert.equal(claimsPaFlagIn('Non-formulary; an exception request may be submitted; no PA icon'), false)
  assert.equal(claimsPaIn('An exception request may be submitted'), true)
  assert.equal(claimsPaFlagIn('Non-formulary; prior authorization icon shown'), true)
  assert.equal(claimsPaFlagIn('Non-formulary; PA required'), true)
})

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

test('a literal AGE flag remains an age restriction even without a PA flag', () => {
  const facts = rowFacts({ flags: ['AGE'], notes: 'AGE (Min 6, Max 18)' })
  assert.equal(facts.ageLimit, true)
  assert.equal(facts.hasPa, false)
})

test('a daily-count PA is the only claim, or it is not', () => {
  assert.equal(claimsOnlyDoseLimitPa('Preferred, no PA printed (p. 1); PA only above 1/day of 2.5, 5 or 10 mg (Optimal Dose List)'), true)
  assert.equal(claimsOnlyDoseLimitPa('On the state Optimal Dose List: PA only above 1/day may apply.'), true)
  assert.equal(claimsOnlyDoseLimitPa('PA required. PA only above 1/day of 10 mg'), false)
  assert.equal(claimsOnlyDoseLimitPa('Preferred, no PA'), false)
})

test('Sentara "PA; PA for age" is PA at every age; an age rule alone is age-limited', () => {
  assert.equal(rowFacts({ notes: 'PA; PA for age less than 18 years; QL (1 EA per 1 day)', flags: ['PA', 'QL'] }).conditional, false)
  assert.equal(rowFacts({ notes: 'PA for age less than 18 years', flags: ['PA'] }).ageCond, true)
})

test('a hyphenated negation and a brand tier label do not change what a note claims', () => {
  assert.equal(claimsPaIn('Also listed no-PA (QL only)'), false)
  assert.equal(claimsPaIn('PA + quantity limit (Tier 2 preferred brand).'), true)
  assert.equal(claimsPaIn('Brand requires PA'), false)
})

test('an authorization asked only under an age is told apart from one asked of everyone', () => {
  assert.equal(claimsOnlyAgePa('Service authorization required under age 18 only (PDL p.31).'), true)
  assert.equal(claimsOnlyAgePa('Service authorization required for members under 18'), false)
  assert.equal(claimsOnlyAgePa('PA required under age 18 only; step therapy for adults'), false)
})

test('a $0-copay exception is not an authorization claim', () => {
  assert.equal(claimsPaIn('no PA; $0 copay for PrEP through an exception when medically necessary'), false)
  assert.equal(claimsPaIn('covered only through a formulary exception'), true)
})

test('the plan list decides only when it agrees and the record names the state list', () => {
  const plan = { status: 'OK', url: 'https://plan.example/list.pdf' }
  const state = { status: 'FLAG_MISMATCH', url: 'https://www.virginiamedicaidpharmacyservices.com/pdl.pdf' }
  const note = 'No PA on the plan list. The Virginia PDL (p.1) differs.'
  assert.equal(planListDecides([plan, state], note), true)
  assert.equal(planListDecides([plan, state], 'No PA on the plan list.'), false)
  assert.equal(planListDecides([{ ...plan, status: 'FLAG_MISMATCH' }, state], note), false)
  assert.equal(planListDecides([state], note), false)
  assert.equal(planListDecides([plan], note), false)
})

test('a Virginia claim of no PA never outvotes a state row that requires one', () => {
  const note = 'No PA on the plan list. The Virginia PDL (p.1) differs.'
  const rows = (stateList) => [
    { status: 'OK', url: 'https://plan.example/list.pdf' },
    { status: 'FLAG_MISMATCH', url: stateList },
  ]
  const virginia = rows('https://www.virginiamedicaidpharmacyservices.com/pdl-20261001.pdf')
  assert.equal(stateRequiresMore(virginia, 'covered-nopa'), true)
  assert.equal(planListDecides(virginia, note, 'covered-nopa'), false)
  // a claim that states the requirement is equal or stricter, so the override still applies
  assert.equal(planListDecides(virginia, note, 'pa'), true)
  // no other state's list is treated as binding on its plans
  assert.equal(stateRequiresMore(rows('https://state.example/pdl-20261001.pdf'), 'covered-nopa'), false)
  // a requirement only the superseded edition prints does not count
  const superseded = [...virginia.slice(0, 1),
    { status: 'FLAG_MISMATCH', url: 'https://www.virginiamedicaidpharmacyservices.com/pdl-20260401.pdf' },
    { status: 'OK', url: 'https://www.virginiamedicaidpharmacyservices.com/pdl-20261001.pdf' }]
  assert.equal(stateRequiresMore(superseded, 'covered-nopa'), false)
  assert.equal(planListDecides(superseded, note, 'covered-nopa'), true)
})

test('an open-class non-preferred row leaves a plan free to prefer the drug', () => {
  assert.equal(openClassNonPreferred('Non-preferred | Analgesics > Oral NSAIDs | nabumetone'), true)
  assert.equal(openClassNonPreferred('Non-preferred | Estrogen Agents > Transdermal CLOSED CLASS | estradiol once weekly patch'), false)
  assert.equal(openClassNonPreferred('Preferred | Analgesics > Oral NSAIDs | celecoxib'), false)
  const rows = (planMayAdd) => [
    { status: 'OK', url: 'https://plan.example/list.pdf' },
    { status: 'FLAG_MISMATCH', url: 'https://www.virginiamedicaidpharmacyservices.com/pdl-20261001.pdf', planMayAdd },
  ]
  assert.equal(stateRequiresMore(rows(true), 'covered-nopa'), false)
  assert.equal(stateRequiresMore(rows(false), 'covered-nopa'), true)
})

test("a generic's row does not bind a claim written for the brand", () => {
  const row = 'Non-preferred | Estrogen Agents > Transdermal CLOSED CLASS | estradiol once weekly patch, pump(Climara)'
  assert.equal(genericRowForBrand(row, 'Climara (estradiol transdermal patch) 0.05 mg/day'), true)
  assert.equal(genericRowForBrand(row, 'estradiol once weekly patch'), false)
  assert.equal(genericRowForBrand(row, 'Estradiol patch (generic)'), false)
})

test('a note about both versions of a drug claims PA for the listed one', () => {
  assert.equal(claimsPaIn('Requires prior authorization (PA) for both the brand (Evista) and generic (raloxifene) listings.'), true)
  assert.equal(claimsPaIn('Brand Evista requires PA.'), false)
  assert.equal(claimsPaIn('No PA for both the brand and generic listings.'), false)
})

test("a generic sibling's PA is not the named brand's", () => {
  const note = 'Preferred, no PA (PDL p. 89). Generic dapagliflozin needs PA.'
  assert.equal(claimsPaIn(ownClaimText(note, 'Farxiga (dapagliflozin) tablet 5 mg')), false)
  // the generic's own claim, and the brand's own PA, still read
  assert.equal(claimsPaIn(ownClaimText(note, 'dapagliflozin tablet 5 mg')), true)
  assert.equal(claimsPaIn(ownClaimText('Farxiga needs PA.', 'Farxiga (dapagliflozin)')), true)
  assert.equal(claimsPaIn(ownClaimText('Generic empagliflozin needs PA.', 'Farxiga (dapagliflozin)')), true)
})

test('a PA that ends the day before the cited list starts is not a claim under that list', () => {
  const until = (date) => ownClaimText(`Preferred from 1/1/2027 (PDL p. 60); needs PA until ${date} (NDC list)`, 'Olumiant (baricitinib)')
  assert.equal(claimsPaIn(until('12/31/2026')), false)
  assert.equal(claimsPaIn(until('6/30/2027')), true)
  assert.equal(claimsPaIn(ownClaimText('Needs PA until 12/31/2026.', 'Olumiant (baricitinib)')), true)
})
