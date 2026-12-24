import { test } from 'node:test'
import assert from 'node:assert/strict'
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { auditRowNames, authorizedGeneric, chewableOnly, formlessRowAnswers, genericPickName, headingForm, insulinMarks, listedReference, listsImmediate, namedBrand, saltConflict, strengthsFor } from '../audit-names.mjs'

// Fixture rows claim to come from the generic reader, stamped with its real signature.
const script = fileURLToPath(new URL('../source_rows.py', import.meta.url))
const reader = 'extract_generic_pdf'
const readerSignature = JSON.parse(spawnSync('python3', [script, '--signatures'], { encoding: 'utf8' }).stdout)[reader]

/** Audit one claim per case against the case's own rows; returns the status of each. */
function audit(cases, layout) {
  const root = mkdtempSync(join(tmpdir(), 'firstpassrx-audit-match-'))
  try {
    for (const dir of ['scripts/data', 'src/data', 'data-gathering/rows']) mkdirSync(join(root, dir), { recursive: true })
    for (const name of ['audit-cells.mjs', 'audit-names.mjs', 'audit-row-facts.mjs', 'source_rows.py', 'source-registry.mjs', 'source-hosts.mjs', 'redact-secrets.mjs'])
      copyFileSync(new URL(`../${name}`, import.meta.url), join(root, 'scripts', name))
    const urls = cases.map((_, i) => `https://example.com/${i}.pdf`)
    writeFileSync(join(root, 'src/data/formulary.json'), JSON.stringify({ guides: [{ id: 'pa-example', stateCode: 'PA',
      references: urls.map((url, i) => ({ id: `r${i}`, url })),
      records: cases.map((c, i) => ({ payerId: `p${i}`, classId: 'clopidogrel', verification: 'verified', preferredAgent: { inn: 'clopidogrel' },
        coverageSourceIds: [], restrictionSourceIds: [],
        // a case with an outcome is a paRequired item, the only way to claim absence
        paRequired: c.outcome ? [{ drug: c.drug, outcome: c.outcome, reason: c.note, sourceIds: [`r${i}`] }] : [],
        alternatives: c.outcome ? [] : [{ drug: c.drug, note: c.note ?? 'Preferred; no PA', sourceIds: [`r${i}`] }] })) }] }))
    writeFileSync(join(root, 'data-gathering/rows/index.json'), JSON.stringify(Object.fromEntries(urls.map((url, i) => [url, { sha256: `s${i}` }]))))
    writeFileSync(join(root, 'scripts/data/source-registry.json'), JSON.stringify(urls.map((url, i) => ({ url, sha256: `s${i}`, minRows: 1 }))))
    cases.forEach((c, i) => writeFileSync(join(root, `data-gathering/rows/s${i}.json`), JSON.stringify({ sha256: `s${i}`, reader,
      script_signature: readerSignature, layout: c.layout ?? layout,
      rows: c.rows.map(([drug, flags = [], extra = {}]) => ({ drug, flags, tier: null, notes: '', raw: drug, ...extra })) })))
    const run = spawnSync(process.execPath, ['scripts/audit-cells.mjs', '--state=PA', '--no-extract', '--out=output'], { cwd: root, encoding: 'utf8' })
    assert.equal(run.status, 0, run.stderr)
    return JSON.parse(readFileSync(join(root, 'output/report.json'), 'utf8')).cells.map((cell) => cell.checks.at(-1))
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
}

function expect(cases, layout) {
  const checks = audit(cases, layout)
  cases.forEach((c, i) => assert.equal(checks[i].status, c.status, `${c.drug} | ${c.rows.map((r) => r[0]).join(' / ')} | ${checks[i].reason}`))
}

test('column-list brand and generic rows each answer only for the product they name', () => {
  const rows = [
    ['olanzapine oral tablet (generic for ZYPREXA) - Tier 1; QL', ['QL']],
    ['ZYPREXA ORAL (brand for olanzapine) - Tier 2; PA; QL', ['PA', 'QL']],
    ['olanzapine) - Tier 2; PA', ['PA']],
  ]
  expect([
    { drug: 'Olanzapine tablet (generic)', rows, status: 'OK' },
    { drug: 'Zyprexa (brand olanzapine) tablet', note: 'PA required', rows, status: 'OK' },
    // the generic's own row still contradicts a wrong claim
    { drug: 'Olanzapine tablet (generic)', note: 'PA required', rows, status: 'FLAG_MISMATCH' },
    { drug: 'Zyprexa (brand olanzapine) tablet', rows, status: 'FLAG_MISMATCH' },
  ], 'pdlcols')
  assert.deepEqual(auditRowNames({ layout: 'pdlcols', drug: 'olanzapine) - Tier 2; PA' }), [])
  assert.deepEqual(auditRowNames({ layout: 'pdlcols', drug: 'CYLTEZO (brand for adalimumab-adbm) - Tier 2; PA' }).map((n) => n.replace(/\s+/g, ' ').trim()),
    ['CYLTEZO', 'CYLTEZO adalimumab-adbm'])
})

test('a Vermont brand row beside its own generic answers for the brand only', () => {
  const row = { layout: 'vermont-pdl-mupdf', drug: 'Klonopin (clonazepam)' }
  const names = (extra) => auditRowNames({ ...row, ...extra }).map((n) => n.trim())
  assert.ok(names({}).includes('clonazepam'), 'with no generic row the ingredient still finds the brand row')
  assert.ok(!names({ ownIngredientRow: true }).includes('clonazepam'))
})

test('Fosamax Plus D is not answered by the Fosamax row', () => {
  const rows = [['FOSAMAX (brand for alendronate sodium) - Tier 2; PA', ['PA']], ['FOSAMAX PLUS D - Tier 2']]
  expect([{ drug: 'FOSAMAX PLUS D', note: 'PA required', rows, status: 'FLAG_MISMATCH' }], 'pdlcols')
})

test('a record naming a reference brand takes that brand’s generic row', () => {
  const rows = [
    ['metformin ER (generic for Glucophage® XR)'],
    ['metformin ER (generic Fortamet®)', ['PA']],
  ]
  expect([
    { drug: 'Metformin ER (generic Glucophage XR)', rows, status: 'OK' },
    { drug: 'Metformin ER (generic Glucophage XR)', note: 'PA required', rows, status: 'FLAG_MISMATCH' },
    { drug: 'Metformin ER', rows, status: 'AMBIGUOUS' },
  ], 'virginia-pdl-criteria-mupdf')
  assert.equal(listedReference({ layout: 'pdlcols', drug: 'x (generic for BREYNA) - Tier 1' }), 'BREYNA')
  assert.equal(listedReference({ layout: 'ohio-updl-mupdf', drug: 'x (generic for BREYNA)' }), undefined)
})

test('a row naming no form answers for a tablet, not for another route, liquid or strength', () => {
  const oral = { section: 'Cardiac > Beta Blockers' }
  expect([
    { drug: 'Atenolol tablet 25 mg', rows: [['atenolol', [], oral]], status: 'OK' },
    { drug: 'Atenolol tablet 25 mg', rows: [['atenolol', ['PA'], oral]], status: 'FLAG_MISMATCH' },
    { drug: 'Atenolol tablet 25 mg', rows: [['atenolol 50, 100mg', [], oral]], status: 'AMBIGUOUS' },
    { drug: 'Atenolol vaginal insert', rows: [['atenolol', [], oral]], status: 'AMBIGUOUS' },
    { drug: 'Atenolol tablet', rows: [['atenolol', [], { section: 'Dermatologic > Steroids, Topical' }]], status: 'NOT_FOUND' },
    { drug: 'Atenolol tablet', rows: [['atenolol transdermal', [], oral]], status: 'NOT_FOUND' },
    // the named form on the same list lets the formless statewide row agree
    { drug: 'Atenolol vaginal tablet', rows: [['atenolol', [], oral], ['atenolol vaginal tablet']], status: 'OK' },
  ], 'virginia-pdl-criteria-mupdf')
  assert.equal(formlessRowAnswers(new Set(['tablet']), { drug: 'x 2 mg/ml' }), false)
  assert.equal(headingForm({ layout: 'virginia-pdl-criteria-mupdf', drug: 'Dupixent', section: 'Dermatologic > Immunomodulators, Atopic Dermatitis' }), undefined)
})

test('release wording, chewables and insulin letters keep products apart', () => {
  expect([
    { drug: 'Propranolol IR tablet', rows: [['propranolol tab & ER/soln'], ['propranolol LA', ['PA']]], status: 'OK' },
    { drug: 'Venlafaxine tablet (immediate-release)', rows: [['venlafaxine ER tab', []]], status: 'NOT_FOUND' },
    { drug: 'Methylphenidate IR tablet', note: 'PA required', rows: [['methylphenidate chewable tablet', ['PA']]], status: 'AMBIGUOUS' },
    { drug: 'Montelukast tablet', rows: [['montelukast tabs/chewable tabs']], status: 'OK' },
    { drug: 'Humulin N', rows: [['Humulin N pen/vial'], ['Humulin R pen/vial', ['PA']], ['Humulin 70/30 vial', ['PA']]], status: 'OK' },
    { drug: 'Humulin R', note: 'PA required', rows: [['Humulin N pen/vial', ['PA']]], status: 'NOT_FOUND' },
    { drug: 'Humulin R', rows: [['HUMULIN R U-500 KWIKPEN']], status: 'AMBIGUOUS' },
    { drug: 'Basaglar KwikPen', rows: [['BASAGLAR KWIKPEN U-100 INSULIN']], status: 'OK' },
  ], 'virginia-pdl-criteria-mupdf')
  assert.equal(chewableOnly('amoxicillin tablet,chewable 200 mg'), true)
  assert.equal(chewableOnly('montelukast tablet, chewable tablet'), false)
  assert.equal(listsImmediate(false, 'metformin ER'), false)
  assert.equal(listsImmediate(false, 'propranolol tab & ER/soln'), true)
  assert.deepEqual(insulinMarks('humulin 70/30'), ['mix7030'])
  assert.deepEqual(strengthsFor(new Set(['novolin', 'nph']), 'Novolin 70/30 and Novolin N', ['70', '30']), [])
})

test('a salt ester, a combo nickname and a biosimilar note do not hide the product', () => {
  expect([
    { drug: 'Fluticasone propionate HFA inhaler', rows: [['fluticasone HFA']], status: 'OK' },
    // furoate is another product
    { drug: 'Fluticasone propionate HFA inhaler', note: 'PA required', rows: [['fluticasone furoate', ['PA']]], status: 'AMBIGUOUS' },
    { drug: 'Amphetamine/dextroamphetamine (mixed amphetamine salts, immediate-release tablet)', rows: [['amphetamine salt combination IR']], status: 'OK' },
    { drug: 'Mixed amphetamine salts ER', rows: [['amphetamine/dextroamphetamine ER']], status: 'OK' },
    { drug: 'Enoby (denosumab-qbde) syringe, biosimilar to Prolia', rows: [['ENOBY (denosumab-qbde) syringe']], status: 'OK' },
  ], 'generic')
})

test('a claim naming two forms of one drug is checked against both', () => {
  const rows = [['levalbuterol HFA', ['PA']], ['levalbuterol nebulizer solution']]
  expect([
    { drug: 'Levalbuterol HFA and nebulizer solution', note: 'PA required', rows, status: 'FLAG_MISMATCH' },
    { drug: 'Levalbuterol HFA and nebulizer solution', note: 'PA required', rows: [rows[0], ['levalbuterol nebulizer solution', ['PA']]], status: 'OK' },
  ], 'generic')
})

test('a brand sold one way only does not answer for another form, though its row names none', () => {
  const nasal = ['ONZETRA XSAIL (sumatriptan)', ['PA']]
  const inject = ['ZEMBRACE SYMTOUCH (sumatriptan)', ['PA']]
  expect([
    { drug: 'Sumatriptan tablet 50 mg', rows: [['sumatriptan tablets'], nasal, inject], status: 'OK' },
    { drug: 'Sumatriptan tablet 50 mg', rows: [nasal, inject], status: 'NOT_FOUND' },
    { drug: 'Sumatriptan nasal powder', note: 'PA required', rows: [nasal], status: 'OK' },
    { drug: 'Sumatriptan injection', note: 'PA required', rows: [inject], status: 'OK' },
  ], 'generic')
})

test('a form printed in the list, beside the name or above it, decides which claim a row answers', () => {
  expect([
    { drug: 'Sumatriptan tablet 50 mg', rows: [['sumatriptan injection pens, nasal spray, tablets, vials']], status: 'OK' },
  ], 'westvirginia-pdl-mupdf')
  expect([
    { drug: 'Aripiprazole solution', note: 'PA required', rows: [['ABILIFY MAINTENA (aripiprazole)', [], { subsection: 'Injectable (Maintenance Treatment)' }]], status: 'NOT_FOUND' },
  ], 'idaho-pdl-mupdf')
})

test('a diagnosis-code requirement agrees with a claim that states it, and not with a bare PA claim', () => {
  const rows = [['tadalafil', [], { classCriteria: true, diagnosisCodeOnly: true }]]
  expect([
    { drug: 'Tadalafil tablet', note: 'Preferred; ICD-10 diagnosis criteria apply', rows, status: 'OK' },
    { drug: 'Tadalafil tablet', note: 'PA required', rows, status: 'AMBIGUOUS' },
    { drug: 'Tadalafil tablet', rows, status: 'OK' },
  ], 'generic')
})

test('a form or route word decides which listing answers', () => {
  const xopenex = [['XOPENEX HFA']]
  expect([
    { drug: 'Xopenex nebulizer solution', note: 'PA required', rows: [['XOPENEX NEBU', ['PA']]], status: 'OK' },
    { drug: 'Xopenex inhalation solution', note: 'PA required', rows: xopenex, status: 'NOT_FOUND' },
    { drug: 'Xopenex HFA', rows: [['Xopenex HFA'], ['Xopenex inh soln', ['PA']]], status: 'OK' },
    { drug: 'Fluticasone Diskus', rows: [['fluticasone Diskus'], ['fluticasone HFA', ['PA']]], status: 'OK' },
    // the nebulizer heading states the form of a row that names none
    { drug: 'Levalbuterol inhalation solution', note: 'PA required', rows: [['levalbuterol', ['PA'], { section: 'Inhaled: Nebulizers' }], ['levalbuterol HFA', ['PA']]], status: 'OK' },
    // known-bad and known-good under one nebulizer heading
    { drug: 'Albuterol sulfate oral syrup', rows: [['albuterol sulfate', [], { section: 'Inhaled: Nebulizers' }]], status: 'AMBIGUOUS' },
    { drug: 'Albuterol sulfate nebulizer solution', rows: [['albuterol sulfate', [], { section: 'Inhaled: Nebulizers' }]], status: 'OK' },
    { drug: 'Budesonide Respules (nebulizer)', rows: [['budesonide Respules']], status: 'OK' },
    { drug: 'Spiriva HandiHaler', rows: [['SPIRIVA RESPIMAT', ['PA']]], status: 'NOT_FOUND' },
    { drug: 'Spiriva HandiHaler', rows: [['SPIRIVA (tiotropium)']], status: 'OK' },
    { drug: 'Spiriva HandiHaler', rows: [['SPIRIVA HANDIHALER'], ['SPIRIVA RESPIMAT aerosol', ['PA']]], status: 'OK' },
    { drug: 'Tiotropium HandiHaler', rows: [['tiotropium capsules for inhalation']], status: 'OK' },
    { drug: 'Spiriva HandiHaler capsule', rows: [['SPIRIVA HANDIHALER inhalation (not RESPIMAT)']], status: 'OK' },
    { drug: 'Hydrocortisone cream 2.5%', rows: [['ALKINDI (hydrocortisone) GRANULES', ['PA']]], status: 'NOT_FOUND' },
    { drug: 'Nitrofurantoin (monohydrate/macrocrystals capsule) 100 mg', rows: [['nitrofurantoin SUSP', ['PA']]], status: 'NOT_FOUND' },
    { drug: 'Zolpidem tablet, sublingual', note: 'PA required', rows: [['zolpidem tablets & ER tablets']], status: 'AMBIGUOUS' },
    { drug: 'Zolpidem tablet, sublingual', note: 'PA required', rows: [['zolpidem SL tablet', ['PA']]], status: 'OK' },
  ], 'generic')
})

test('an authorization asked only under an age agrees with a row that prints an age limit', () => {
  const note = 'Listed, age limit; service authorization required under age 18 only'
  expect([
    { drug: 'Olanzapine tablet', note, rows: [['olanzapine oral tablet', ['AL']]], status: 'OK' },
    // no age limit on the row, and an adult authorization beside the age one, are both still flagged
    { drug: 'Olanzapine tablet', note, rows: [['olanzapine oral tablet']], status: 'FLAG_MISMATCH' },
    { drug: 'Olanzapine tablet', note: `${note}; adults need prior authorization`, rows: [['olanzapine oral tablet', ['AL']]], status: 'FLAG_MISMATCH' },
  ], 'generic')
})

test('a name carrying the only ester a molecule is sold as finds the row without it', () => {
  expect([
    { drug: 'Olmesartan medoxomil', rows: [['olmesartan']], status: 'OK' },
    { drug: 'Dabigatran etexilate capsules', note: 'PA required', rows: [['dabigatran', ['PA']]], status: 'OK' },
  ], 'generic')
})

test('a row marked NF backs a non-formulary claim, and a tiered row does not', () => {
  const claim = { drug: 'Movantik (naloxegol)', outcome: 'nonformulary', note: 'Marked NF, non-formulary' }
  expect([
    { ...claim, rows: [['MOVANTIK ORAL TABLET (naloxegol)', [], { tier: 'NF' }]], status: 'OK' },
    { ...claim, rows: [['MOVANTIK ORAL TABLET (naloxegol)', [], { tier: '2' }]], status: 'AMBIGUOUS' },
  ], 'fixture')
})

test('a glued trademark, a release after a comma, and dose or pack words do not hide a product', () => {
  const release = [
    ['risedronate sodium oral tablet (generic for ACTONEL) - Tier 1; QL', ['QL']],
    ['risedronate sodium oral tablet delayed release (generic for ATELVIA) - Tier 1; PA', ['PA']],
  ]
  expect([
    { drug: 'risedronate sodium oral tablet, delayed release (generic for Atelvia)', note: 'PA required', rows: release, status: 'OK' },
    { drug: 'risedronate sodium oral tablet, delayed release (generic for Atelvia)', rows: release, status: 'FLAG_MISMATCH' },
  ], 'pdlcols')
  expect([
    { drug: 'Trulicity (dulaglutide) single-dose', rows: [['TrulicityTM']], status: 'OK' },
    { drug: 'Adalimumab-adbm pen and syringe kits', rows: [['adalimumab-adbm pen']], status: 'OK' },
    // a dose after a comma is not a second drug, so another drug's "daily dose" kit cannot answer
    { drug: 'Raloxifene 60 mg tablet, once daily', rows: [['raloxifene hcl oral tablet'], ['COMETRIQ (60 MG DAILY DOSE) ORAL KIT', ['PA']]], status: 'OK' },
    // the salt is not a second ingredient, so acetaminophen alone cannot answer for the combination
    { drug: 'Hydrocodone bitartrate and acetaminophen tablet', note: 'PA required', rows: [['hydrocodone-acetaminophen oral tablet', ['PA']], ['acetaminophen oral tablet']], status: 'OK' },
  ], 'fixture')
})

test('a strength range and a cut-off ingredient name still name the product', () => {
  expect([
    { drug: 'Quetiapine tablets 25 to 400 mg', rows: [['quetiapine oral tablet 100 mg, 25 mg, 400 mg']], status: 'OK' },
    { drug: 'Efavirenz-emtricitabine-tenofovir DF', rows: [['efavirenz-emtricitabin-tenofov df oral tablet']], status: 'OK' },
    { drug: 'Lansoprazole prescription capsule', rows: [['lansoprazole oral capsule']], status: 'OK' },
    // two of three ingredients, another release or another drug is another product
    { drug: 'Efavirenz-emtricitabine-tenofovir DF', rows: [['emtricitabin-tenofov df oral tablet']], status: 'NOT_FOUND' },
    { drug: 'Quetiapine IR tablets 25 to 400 mg', rows: [['quetiapine er oral tablet 50 mg']], status: 'NOT_FOUND' },
    { drug: 'Quetiapine tablets 25 to 400 mg', rows: [['olanzapine oral tablet 25 mg']], status: 'NOT_FOUND' },
    // the word "strength" names no product, so an aspirin "low strength" row cannot answer for meloxicam
    { drug: 'Meloxicam tablet (standard label strengths 7.5 mg and 15 mg)', rows: [['aspirin adult low strength tablet']], status: 'NOT_FOUND' },
  ], 'fixture')
})

test('a "(generic)" pick is answered by the ingredient row when the list prints one', () => {
  const brand = ['ESTRACE - estradiol tab 1 mg', ['PA']]
  const drug = 'Estrace (generic) (estradiol) oral tablet 1 mg'
  expect([
    { drug, rows: [brand, ['estradiol tab 1 mg']], status: 'OK' },
    // the generic row carries its own PA, and no generic row leaves the brand row to answer
    { drug, rows: [brand, ['estradiol tab 1 mg', ['PA']]], status: 'FLAG_MISMATCH' },
    { drug, rows: [brand, ['estradiol transdermal gel']], status: 'FLAG_MISMATCH' },
    // the brand itself still reads the brand row
    { drug: 'Estrace (estradiol) oral tablet 1 mg', rows: [brand, ['estradiol tab 1 mg']], status: 'FLAG_MISMATCH' },
  ], 'generic')
  assert.equal(genericPickName('Prometrium (generic) (progesterone (micronized)) oral capsule 100 mg'), 'progesterone oral capsule 100 mg')
  assert.equal(genericPickName('Wixela Inhub (generic Advair Diskus) (fluticasone-salmeterol)'), null)
})

test('an authorized-generic claim reads the (AG) row of that brand', () => {
  const layout = 'newmexico-pdl-mupdf'
  const brand = ['Arnuity Ellipta (inhalation)']
  const flovent = ['fluticasone (Flovent Diskus) (AG) (inhalation)']
  const arnuity = ['fluticasone (Arnuity Ellipta) (AG) inhalation', ['PA']]
  const drug = 'Fluticasone (Arnuity Ellipta) authorized generic 50, 100, 200 mcg'
  expect([
    { drug, note: 'PA required', rows: [brand, flovent, arnuity], status: 'OK' },
    // that AG row decides, so a no-PA claim about it fails
    { drug, rows: [brand, flovent, arnuity], status: 'FLAG_MISMATCH' },
    // no (AG) row on the list: read as written, and the brand row contradicts the PA claim
    { drug, note: 'PA required', rows: [brand], status: 'FLAG_MISMATCH' },
  ], layout)
  // another brand's (AG) row certifies nothing: the claimed brand's own row is read as written
  expect([
    { drug, note: 'PA required', rows: [brand, flovent.concat([['PA']])], status: 'FLAG_MISMATCH' },
    { drug, note: 'PA required', rows: [flovent.concat([['PA']])], status: 'NOT_FOUND' },
  ], layout)
  assert.equal(authorizedGeneric('Fluticasone (Flovent Diskus authorized generic)').brand, 'Flovent Diskus')
  assert.deepEqual(authorizedGeneric('venlafaxine ER authorized generic tablet'), { drug: 'venlafaxine ER tablet', brand: null })
  assert.equal(authorizedGeneric('venlafaxine ER tablet'), null)
  assert.equal(authorizedGeneric('venlafaxine ER (AG) tablet'), null)
  assert.equal(authorizedGeneric('Doxycycline capsule (generic other than the authorized generic)'), null)
})

test('SolTab is the orally disintegrating tablet, and on-body is device wording', () => {
  const generic = ['mirtazapine ODT (oral)']
  expect([
    { drug: 'Remeron SolTab (mirtazapine ODT)', note: 'PA required', rows: [generic, ['Remeron ODT (oral)', ['PA']]], status: 'OK' },
    // the swallowed tablet is another listing
    { drug: 'Remeron SolTab (mirtazapine ODT)', note: 'PA required', rows: [generic, ['Remeron tablet (oral)', ['PA']]], status: 'AMBIGUOUS' },
    { drug: 'Furoscix on-body kit (furosemide)', note: 'PA required', rows: [['furosemide tablet (oral)'], ['Furoscix kit (subcutaneous)', ['PA']]], status: 'OK' },
    { drug: 'Furoscix on-body kit (furosemide)', note: 'PA required', rows: [['furosemide tablet (oral)'], ['Lasix tablet (oral)', ['PA']]], status: 'FLAG_MISMATCH' },
  ], 'newmexico-pdl-mupdf')
})

test('a brand named in brackets as "brand" is the product claimed, over generic listings', () => {
  const generic = ['ciprofloxacin suspension (oral)', ['PA']]
  const drug = 'Ciprofloxacin oral suspension (Cipro suspension, brand) 250 mg/5 mL'
  expect([
    { drug, rows: [generic, ['Cipro suspension (oral)']], status: 'OK' },
    { drug, rows: [generic], status: 'FLAG_MISMATCH' },
    { drug: 'Pregabalin brand (LYRICA and LYRICA CR)', outcome: 'nonformulary', note: 'Not listed', rows: [['pregabalin cap 25 mg']], status: 'OK' },
    { drug: 'Pregabalin brand (LYRICA and LYRICA CR)', outcome: 'nonformulary', note: 'Not listed', rows: [['LYRICA cap 25 mg']], status: 'FLAG_MISMATCH' },
  ], 'generic')
  assert.equal(namedBrand('Crestor (rosuvastatin, brand) 5 mg'), null)
})

test('salts that are separate products do not answer for each other', () => {
  expect([
    { drug: 'Diclofenac potassium tablet', rows: [['diclofenac potassium tab'], ['diclofenac sodium tab DR', ['PA']]], status: 'OK' },
    { drug: 'Diclofenac potassium tablet', rows: [['diclofenac sodium tab', ['PA']]], status: 'NOT_FOUND' },
    { drug: 'Metoprolol succinate ER', rows: [['metoprolol tartrate ER']], status: 'NOT_FOUND' },
    // a row giving no salt still answers
    { drug: 'Paroxetine HCl tablet', rows: [['paroxetine tab'], ['paroxetine mesylate tab', ['PA']]], status: 'OK' },
  ], 'generic')
  assert.equal(saltConflict('Potassium chloride ER', 'potassium citrate'), false)
  // a claim naming both salts takes both
  assert.equal(saltConflict('diclofenac potassium and diclofenac sodium', 'diclofenac sodium tab DR'), false)
})

test('a rectal product does not answer for an inhaled one', () => {
  const rectal = ['budesonide rectal', ['PA']]
  expect([
    { drug: 'Budesonide inhalation suspension', rows: [['budesonide inhalation suspension'], rectal], status: 'OK' },
    { drug: 'Budesonide inhalation suspension', rows: [rectal], status: 'NOT_FOUND' },
  ], 'generic')
})

test('a route word rules out the swallowed form, and a row need not name one', () => {
  expect([
    { drug: 'Ibandronate IV (3 mg)', rows: [['ibandronate']], status: 'OK' },
    { drug: 'Ibandronate IV (3 mg)', rows: [['ibandronate tablet 150 mg']], status: 'NOT_FOUND' },
    { drug: 'Vyepti (eptinezumab, IV)', note: 'PA required', rows: [['VYEPTI SOLN 100MG/ML', ['PA']]], status: 'OK' },
    // the route word is not a product: a list's other IV rows answer for nothing
    { drug: 'Vyepti (eptinezumab, IV)', note: 'PA required', rows: [['vancomycin IV', ['PA']]], status: 'NOT_FOUND' },
    { drug: 'Levofloxacin tablet 250, 500 mg', rows: [['levofloxacin oral tablet 250 mg'], ['levofloxacin in d5w 250 mg/50 ml, 500 mg/100 ml piggyback']], status: 'OK' },
    // one route does not answer for another, or for a claim that names no injection
    { drug: 'Xyosted (testosterone enanthate SC autoinjector)', outcome: 'nonformulary', note: 'Not listed', rows: [['testosterone enanthate im inj in oil']], status: 'OK' },
    { drug: 'Xyosted (testosterone enanthate SC autoinjector)', outcome: 'nonformulary', note: 'Not listed', rows: [['testosterone enanthate sc autoinjector']], status: 'AMBIGUOUS' },
    // the route holds for the whole row, including the half of it that repeats the ingredient without one
    { drug: 'Xyosted (testosterone enanthate SC autoinjector)', outcome: 'nonformulary', note: 'Not listed', rows: [['TESTOSTERONE ENANTHATE - testosterone enanthate im inj in oil 200 mg/ml']], status: 'OK' },
    { drug: 'Ziprasidone capsules', rows: [['ziprasidone'], ['ziprasidone IM', ['PA']]], status: 'OK' },
    // a claim listing tablets and IM is still answered by the list's plain row
    { drug: 'Olanzapine (tablets, IM)', note: 'PA required', rows: [['olanzapine', ['PA']]], status: 'OK' },
    { drug: 'Famotidine piggyback, vial', note: 'PA required', rows: [['Famotidine Piggyback, Vial', ['PA']], ['Famotidine 40mg Tablet']], status: 'OK' },
  ], 'generic')
})

test('device, route and strength wording lists use for the same product', () => {
  expect([
    { drug: 'Tudorza Pressair (aclidinium)', rows: [['Tudorza']], status: 'OK' },
    { drug: 'Tudorza Pressair (aclidinium)', rows: [['Duaklir Pressair']], status: 'NOT_FOUND' },
    { drug: 'Ibandronate sodium IV solution (3 mg/3 mL)', rows: [['Ibandronate Sodium Solution 3 MG/3ML Intravenous']], status: 'OK' },
    { drug: 'Ibandronate sodium IV solution (3 mg/3 mL)', rows: [['Ibandronate Sodium Tablet 150 MG Oral']], status: 'NOT_FOUND' },
    { drug: 'Betamethasone dipropionate augmented cream', rows: [['betamethasone dipropionate aug external cream']], status: 'OK' },
    { drug: 'Betamethasone dipropionate augmented cream', rows: [['betamethasone dipropionate external cream']], status: 'NOT_FOUND' },
    { drug: 'Teriparatide 20 mcg/80 mcL daily dose pen-injector', rows: [['teriparatide subcutaneous solution pen-injector']], status: 'OK' },
    { drug: 'Teriparatide 20 mcg/80 mcL daily dose pen-injector', rows: [['abaloparatide subcutaneous solution pen-injector']], status: 'NOT_FOUND' },
    { drug: 'Teriparatide multidose pen-injector', rows: [['teriparatide subcutaneous solution pen-injector']], status: 'OK' },
    { drug: 'Teriparatide multidose pen-injector', rows: [['abaloparatide subcutaneous solution pen-injector']], status: 'NOT_FOUND' },
    { drug: 'Methotrexate SubQ autoinjector', rows: [['methotrexate subcutaneous solution auto-injector']], status: 'OK' },
    { drug: 'Methotrexate SubQ autoinjector', rows: [['methotrexate im solution']], status: 'NOT_FOUND' },
    { drug: 'Tiotropium inhalation capsule, for use with HandiHaler', rows: [['tiotropium inhalation capsule']], status: 'OK' },
    // a second drug after the comma is still looked for
    { drug: 'Tiotropium inhalation capsule, formoterol', rows: [['tiotropium inhalation capsule']], status: 'AMBIGUOUS' },
  ], 'generic')
})
