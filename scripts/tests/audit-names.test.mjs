import { test } from 'node:test'
import assert from 'node:assert/strict'
import { auditDrugText, auditRowNames, inheritAuditForms, auditFormsCompatible, auditMatchConfidence, claimedReferences, narrowByReference } from '../audit-names.mjs'

test('electrolytes survive salt removal without changing losartan potassium into potassium replacement', () => {
  assert.equal(auditDrugText('potassium chloride oral er tablet'), 'potassiumchloride oral er tablet')
  assert.equal(auditDrugText('potassium citrate'), 'potassiumcitrate')
  assert.equal(auditDrugText('sodium chloride/potassium chloride'), 'sodiumchloride/potassiumchloride')
  assert.equal(auditDrugText('losartan potassium'), 'losartan potassium')
  assert.equal(auditDrugText('k-tab tablet'), 'ktab tablet')
  assert.equal(auditDrugText('potassium chloride cpcr'), 'potassiumchloride capsule er')
  assert.equal(auditDrugText('potassium chloride pack 20meq'), 'potassiumchloride packet 20meq')
  assert.equal(auditDrugText('potassium cl er 20 meq tablet'), 'potassiumchloride er 20 meq tablet')
  assert.equal(auditDrugText('tablet starter pack'), 'tablet starter pack')
})

test('a brand PA row cannot supply an exact generic alias; ordinary aliases still work', () => {
  const row = { drug: 'Plavix (clopidogrel)', notes: '#, A90', section: 'MassHealth Alphabetic List' }
  assert.ok(!auditRowNames(row).includes('clopidogrel'))
  assert.ok(auditRowNames(row).some((name) => name.trim() === 'Plavix'))
  assert.ok(auditRowNames({ ...row, notes: '', section: '' }).includes('clopidogrel'))
  assert.ok(!auditRowNames({ ...row, section: '', pa: '' }).includes('clopidogrel'))
})

test('explicit product rows outrank reference-only parenthetical brands in SourceRx', () => {
  const prime = auditRowNames({ drug: 'clopidogrel bisulfate tab 75 mg (Plavix)', layout: 'prime-mupdf' })
  assert.ok(!prime.includes('Plavix'))
  const texas = auditRowNames({ drug: 'PLAVIX (clopidogrel)', layout: 'texas-pdl-mupdf', status: 'Non-preferred' })
  assert.ok(!texas.includes('clopidogrel'))
  assert.ok(texas.includes('PLAVIX  '))
  const generic = auditRowNames({ drug: 'dexlansoprazole cap 30 mg (Dexilant)', layout: 'sourcerx-mupdf' })
  assert.ok(!generic.includes('Dexilant'))
  assert.ok(generic.includes('dexlansoprazole cap 30 mg  '))
  const brand = auditRowNames({ drug: 'DEXILANT - dexlansoprazole cap 30 mg', layout: 'sourcerx-mupdf' })
  assert.ok(brand.includes('DEXILANT'))
})

test('a bare brand alias retains its source injection form and cannot match oral tablets', () => {
  const source = { forms: new Set(['inject']) }
  const alias = inheritAuditForms({ forms: new Set() }, source)
  assert.equal(auditFormsCompatible(new Set(['tablet']), alias.forms), false)
  assert.equal(auditFormsCompatible(new Set(['oral']), alias.forms), false)
  assert.equal(auditFormsCompatible(new Set(['powder']), new Set(['tablet', 'inject', 'liquid'])), false)
  assert.equal(auditFormsCompatible(new Set(['oral']), new Set(['powder'])), true)
  assert.equal(auditFormsCompatible(new Set(['tablet']), new Set()), true)
  assert.equal(inheritAuditForms({ forms: new Set(['liquid']) }, source).forms.has('liquid'), true)
})


test('generic aliases cannot contradict absence of the named product', () => {
  const alias = { match: 'exact', strengthMiss: false, via: 'alias', brandish: false, claim: 'absent' }
  assert.equal(auditMatchConfidence(alias), 'low')
  assert.equal(auditMatchConfidence({ ...alias, via: 'primary' }), 'high')
  assert.equal(auditMatchConfidence({ ...alias, claim: 'covered-nopa' }), 'high')
  assert.equal(auditMatchConfidence({ ...alias, claim: 'pa', brandish: true }), 'low')
  assert.equal(auditMatchConfidence({ ...alias, via: 'primary', strengthMiss: true }), 'low')
  assert.equal(auditMatchConfidence({ ...alias, via: 'primary', formMiss: true }), 'low')
  assert.equal(auditMatchConfidence({ ...alias, via: 'primary', match: 'form' }), 'low')
})

test('a shared route does not erase a known dosage-form difference', () => {
  const forms = (...items) => new Set(items)
  assert.equal(auditFormsCompatible(forms('vaginal', 'insert'), forms('vaginal', 'topical')), false)
  assert.equal(auditFormsCompatible(forms('oral', 'tablet'), forms('oral', 'capsule')), false)
  assert.equal(auditFormsCompatible(forms('oral', 'liquid'), forms('inhal', 'liquid')), false)
  assert.equal(auditFormsCompatible(forms('vaginal', 'tablet'), forms('oral', 'tablet')), false)
  assert.equal(auditFormsCompatible(forms('vaginal'), forms('vaginal', 'insert')), true)
  assert.equal(auditFormsCompatible(forms('oral'), forms('oral', 'tablet')), true)
  assert.equal(auditFormsCompatible(forms('oral'), forms('inject')), false)
})


test('PDP generic reference brands do not establish brand coverage', () => {
  const generic = auditRowNames({ drug: 'Nitrofurantoin Monohydrate (Generic Macrobid)', layout: 'uhc-md-pdp-mupdf', generic: true })
  assert.ok(!generic.includes('Generic Macrobid'))
  assert.ok(generic.includes('Nitrofurantoin Monohydrate  '))
  const brand = auditRowNames({ drug: 'MACROBID (Oral Capsule)', layout: 'uhc-md-pdp-mupdf', generic: false })
  assert.ok(brand.includes('MACROBID  '))
})

test('Ohio BvG names establish the brand only, preserving separate generic evidence', () => {
  const row = { drug: 'Symbicort (budesonide/formoterol) BvG', layout: 'ohio-updl-mupdf' }
  const names = auditRowNames(row)
  assert.ok(names.some(n => n.trim() === 'Symbicort'))
  assert.ok(names.every(n => !/budesonide|formoterol|BvG/.test(n)))
  const generic = auditRowNames({ drug: 'budesonide/formoterol', layout: row.layout })
  assert.ok(generic.includes('budesonide/formoterol'))
  assert.ok(auditRowNames({ ...row, layout: 'another-layout' }).includes('budesonide/formoterol'))
  const patch = auditRowNames({ drug: 'Butrans (buprenorphine TD patch) BvG PA', layout: row.layout })
  assert.ok(patch.every(n => !/buprenorphine/.test(n)))
  assert.ok(patch.some(n => /Butrans/.test(n)))
})

test('CountyCare generic reference brands are not independent brand coverage evidence', () => {
  const row = { drug: 'amphetamine cap er (generic of ADDERALL XR)', layout: 'countycare-mupdf', generic: true }
  assert.ok(!auditRowNames(row).includes('generic of ADDERALL XR'))
  assert.ok(auditRowNames(row).some(n => n.trim() === 'amphetamine cap er'))
})

test('Maryland parenthetical reference names do not establish separate brand coverage', () => {
  const names = auditRowNames({ drug: 'morphine sulfate SR (MS Contin)', layout: 'maryland-pdl-mupdf', generic: true })
  assert.ok(!names.includes('MS Contin'))
  assert.ok(names.some(n => n.trim() === 'morphine sulfate SR'))
})

test('TennCare reference brands stay separate from the named generic product', () => {
  const names = auditRowNames({ drug: 'bimatoprost 0.03% soln (generic for Lumigan®)', layout: 'tenncare-pdl-mupdf' })
  assert.ok(!names.includes('generic for Lumigan®'))
  assert.ok(names.some(n => n.trim() === 'bimatoprost 0.03% soln'))
})


test('Molina Illinois parenthetical ingredients do not independently establish generic coverage', () => {
  const names = auditRowNames({ drug: 'ADDERALL ORAL TABLET 10 MG (amphetamine-dextroamphetamine)', layout: 'molina-illinois-mupdf' })
  assert.ok(!names.includes('amphetamine-dextroamphetamine'))
  assert.ok(names.some(n => n.trim() === 'ADDERALL ORAL TABLET 10 MG'))
})

test('New Mexico generic reference brands do not establish brand coverage', () => {
  const generic = auditRowNames({ drug: 'tretinoin gel (Atralin) (topical)', layout: 'newmexico-pdl-mupdf' })
  assert.ok(!generic.includes('Atralin'))
  const brand = auditRowNames({ drug: 'Differin gel OTC (topical)', layout: 'newmexico-pdl-mupdf' })
  assert.ok(brand.some((name) => name.trim() === 'Differin gel OTC'))
})

test('Connecticut bracketed routes stay on the name; reference brands do not', () => {
  const names = (drug) => auditRowNames({ drug, layout: 'connecticut-pdl-mupdf' }).map((n) => n.replace(/\s+/g, ' ').trim())
  assert.deepEqual(names('CIPROFLOXACIN 0.3% SOLUTION (OPHTHALMIC)'), ['CIPROFLOXACIN 0.3% SOLUTION ophthalmic'])
  assert.deepEqual(names('METHYLPHENIDATE ER TABLET (CONCERTA) (ORAL)'), ['METHYLPHENIDATE ER TABLET oral'])
  assert.deepEqual(names('MAVYRET TABLET (28 count bottle) (ORAL)'), ['MAVYRET TABLET 28 count bottle oral'])
  assert.ok(names('HYDROCODONE / APAP TABLET (ORAL)').includes('HYDROCODONE BITARTRATE / ACETAMINOPHEN TABLET oral'))
  assert.ok(names('FLUTICASONE HFA (INHALATION)').includes('FLUTICASONE PROPIONATE HFA inhalation'))
  assert.ok(names('SELARSDI 130 MG/26 ML VIAL (INTRAVENOUS)').some((n) => n.endsWith(' IV')))
})

test('Virginia criteria rows do not turn a reference brand or a separately listed ingredient into an alias', () => {
  const layout = 'virginia-pdl-criteria-mupdf'
  assert.ok(!auditRowNames({ drug: 'methylphenidate ER (Concerta)', layout }).includes('Concerta'))
  assert.ok(!auditRowNames({ drug: 'Breyna (generic Symbicort)', layout }).includes('generic Symbicort'))
  assert.ok(!auditRowNames({ drug: 'Vyvanse (lisdexamfetamine)', layout, ownIngredientRow: true }).includes('lisdexamfetamine'))
  assert.ok(auditRowNames({ drug: 'Vemlidy (tenofovir alafenamide)', layout }).includes('tenofovir alafenamide'))
  assert.deepEqual(auditRowNames({ drug: 'sertraline conc, cr, CR tab', layout }), ['sertraline concentrate, cream, CR tab'])
  assert.ok(auditRowNames({ drug: 'amphetamine salts combo XR', layout })[0].startsWith('amphetamine-dextroamphetamine'))
  const onlyAg = auditRowNames({ drug: 'quetiapine ER (authorized generic only)', layout })
  assert.deepEqual(onlyAg, ['quetiapine ER (authorized generic only)'])
})

test('the "(generic X)" brand tells apart rows that share a molecule', () => {
  assert.deepEqual(claimedReferences('tretinoin (generic Avita, Retin- A) cream'), ['avita', 'retin-a'])
  assert.deepEqual(claimedReferences('Albuterol HFA 90 mcg'), [])
  const row = (genericReference) => ({ row: { genericReference } })
  const match = { exact: [row('Proventil HFA'), row('ProAir HFA and Ventolin HFA'), row(undefined)], form: [], partial: [] }
  assert.deepEqual(narrowByReference(match, claimedReferences('albuterol HFA (generic Proventil HFA)')).exact, [match.exact[0]])
  assert.deepEqual(narrowByReference(match, claimedReferences('albuterol HFA (generic of Ventolin HFA)')).exact, [match.exact[1]])
  // "Ventolin" is not the listed "Ventolin HFA", so nothing is dropped.
  assert.deepEqual(narrowByReference(match, ['ventolin']), match)
  const onlyPartial = { exact: [row('Proventil HFA')], form: [], partial: [row('Ventolin HFA')] }
  assert.deepEqual(narrowByReference(onlyPartial, ['ventolin hfa']), onlyPartial)
})

test('a Nebraska form list ending in "GEL PUMP" still names the plain gel', () => {
  const names = auditRowNames({ drug: 'adapalene GEL (OTC/Rx), GEL PUMP', layout: 'nebraska-pdl-mupdf' })
  assert.ok(names.some((name) => name.replace(/\s+/g, ' ').trim() === 'adapalene GEL'))
})
