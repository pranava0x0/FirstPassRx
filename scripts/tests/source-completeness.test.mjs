import { test } from 'node:test'
import assert from 'node:assert/strict'
import { audit, reconcile } from '../source-completeness.mjs'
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


test('unarchived source declarations cannot disappear from the ledger', async () => {
  const { mkdtempSync, mkdirSync, writeFileSync, rmSync } = await import('node:fs')
  const { tmpdir } = await import('node:os')
  const { join } = await import('node:path')
  const root = mkdtempSync(join(tmpdir(), 'source-ledger-'))
  try {
    mkdirSync(join(root, 'src/data/formulary'), { recursive: true })
    mkdirSync(join(root, 'sources'))
    writeFileSync(join(root, 'sources/manifest.json'), JSON.stringify({ entries: { blocked: { url: 'https://example.org/pdl.pdf' } } }))
    const report = audit(root, root)
    assert.equal(report.archives.length, 0)
    assert.deepEqual(report.unavailableSources.map(x => x.id), ['blocked'])
  } finally { rmSync(root, { recursive: true, force: true }) }
})


test('Utah Nalfon source row survives output while the collection stays partial', async () => {
  const { readFileSync } = await import('node:fs')
  const state = JSON.parse(readFileSync(new URL('../../src/data/formulary/UT.json', import.meta.url)))
  const record = state.guides.find(g => g.id === 'ut-nsaids').records.find(r => r.payerId === 'ut-medicaid' && r.classId === 'nsaid-oral')
  const expected = ['ut-medicaid-pdl-2026-12:4:Nalfon']
  const rows = record.paRequired.filter(r => r.drug === 'Nalfon')
  assert.deepEqual(reconcile(expected, rows.map(() => expected[0])), [])
  assert.equal(reconcile(expected, []).length, 1)
  const built = JSON.parse(readFileSync(new URL('../../src/data/generated/guides/ut-nsaids.json', import.meta.url)))
  const output = built.records.find(r => r.payerId === 'ut-medicaid' && r.classId === 'nsaid-oral')
  assert.ok(record.paRequired.length > 15)
  assert.equal(output.paRequired.length, record.paRequired.length)
  assert.deepEqual(reconcile(expected, output.paRequired.filter(r => r.drug === 'Nalfon').map(() => expected[0])), [])
  assert.equal(record.verification, 'partial')
  assert.match(rows[0].reason, /Medication Coverage Exception.*PDL p\. 4/)
  assert.deepEqual(rows[0].sourceIds, ['ut-medicaid-pdl-2026-12'])
})


test('Utah patch record does not certify unresolved generic classification', async () => {
  const { readFileSync } = await import('node:fs')
  const state = JSON.parse(readFileSync(new URL('../../src/data/formulary/UT.json', import.meta.url)))
  const record = state.guides.find(g => g.id === 'ut-menopause').records.find(r => r.payerId === 'ut-medicaid' && r.classId === 'est-td')
  assert.equal(record.verification, 'partial')
  assert.equal(record.preferredAgent.brand, 'Minivelle')
  assert.match(record.verificationNote, /Generic patch status remains unresolved/)
})


test('every pinned Utah declared-omission source key reaches canonical and generated rows', async () => {
  const { readFileSync } = await import('node:fs')
  const inventory=JSON.parse(readFileSync(new URL('../../docs/data-integrity/utah-omissions-inventory.json',import.meta.url)))
  const state=JSON.parse(readFileSync(new URL('../../src/data/formulary/UT.json',import.meta.url)))
  const built=JSON.parse(readFileSync(new URL('../../src/data/generated/guides/ut-nsaids.json',import.meta.url)))
  const records=[state.guides.find(g=>g.id==='ut-nsaids').records,built.records].map(rows=>rows.find(r=>r.payerId==='ut-medicaid'&&r.classId==='nsaid-oral'))
  assert.equal(inventory.expected.length,10)
  for(const record of records) {
    const emitted=inventory.expected.filter(row=>record.paRequired.some(x=>x.drug===row.name)).map(row=>row.key)
    assert.deepEqual(reconcile(inventory.expected.map(row=>row.key),emitted),[])
    assert.equal(record.verification,'partial')
  }
})

test('every historically capped record retains explicit unverified collection status', async () => {
  const { readFileSync } = await import('node:fs')
  const baseline=JSON.parse(readFileSync(new URL('../../docs/data-integrity/baseline.json',import.meta.url)))
  const states=new Map()
  assert.equal(baseline.records.length,176)
  for(const row of baseline.records) {
    const state=row.guide.split('-')[0].toUpperCase()
    if(!states.has(state))states.set(state,JSON.parse(readFileSync(new URL(`../../src/data/formulary/${state}.json`,import.meta.url))))
    const record=states.get(state).guides.find(g=>g.id===row.guide).records.find(r=>r.payerId===row.payer&&r.classId===row.class)
    assert.equal(record.sourceCompleteness.status,'unverified')
    assert.equal(record.verification,'partial')
    assert.ok(record.sourceCompleteness.reason&&record.sourceCompleteness.sourceIds.length)
  }
})
