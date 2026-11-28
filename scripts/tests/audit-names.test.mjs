import { test } from 'node:test'
import assert from 'node:assert/strict'
import { auditDrugText, auditRowNames } from '../audit-names.mjs'

test('electrolytes survive salt removal without changing losartan potassium into potassium replacement', () => {
  assert.equal(auditDrugText('potassium chloride oral er tablet'), 'potassiumchloride oral er tablet')
  assert.equal(auditDrugText('potassium citrate'), 'potassiumcitrate')
  assert.equal(auditDrugText('sodium chloride/potassium chloride'), 'sodiumchloride/potassiumchloride')
  assert.equal(auditDrugText('losartan potassium'), 'losartan potassium')
  assert.equal(auditDrugText('k-tab tablet'), 'ktab tablet')
  assert.equal(auditDrugText('potassium chloride cpcr'), 'potassiumchloride capsule er')
})

test('a brand PA row cannot supply an exact generic alias; ordinary aliases still work', () => {
  const row = { drug: 'Plavix (clopidogrel)', notes: '#, A90', section: 'MassHealth Alphabetic List' }
  assert.ok(!auditRowNames(row).includes('clopidogrel'))
  assert.ok(auditRowNames(row).some((name) => name.trim() === 'Plavix'))
  assert.ok(auditRowNames({ ...row, notes: '', section: '' }).includes('clopidogrel'))
  assert.ok(!auditRowNames({ ...row, section: '', pa: '' }).includes('clopidogrel'))
})

test('explicit product rows outrank reference-only parenthetical brands in SourceRx', () => {
  const generic = auditRowNames({ drug: 'dexlansoprazole cap 30 mg (Dexilant)', layout: 'sourcerx-mupdf' })
  assert.ok(!generic.includes('Dexilant'))
  assert.ok(generic.includes('dexlansoprazole cap 30 mg  '))
  const brand = auditRowNames({ drug: 'DEXILANT - dexlansoprazole cap 30 mg', layout: 'sourcerx-mupdf' })
  assert.ok(brand.includes('DEXILANT'))
})
