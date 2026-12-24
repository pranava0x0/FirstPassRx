import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createReadStream, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { runnerImport } from 'vite'
import { assertListedHost,
  arrayItems, compareRecord, decodeJson, entriesFor, fileVerdict, needsDownload, parseDrugName, pickQuery, readDrugs,
  recordTier, sourceTier,
} from '../qhp-lib.mjs'

// fixtures/qhp/ is cut from BCBS Tennessee's PY2026/2027 files (www.bcbst.com/CMS2/, 2026-11-25):
// six drugs and two plans, unchanged. The bad files are the same bytes truncated, and with one flag
// turned into a string.
const fixture = (name) => fileURLToPath(new URL(`./fixtures/qhp/${name}`, import.meta.url))
const root = fileURLToPath(new URL('../../', import.meta.url))
const { module: app } = await runnerImport(`${root}src/lib/paRequest.ts`)

async function load(name = 'drugs.json') {
  const products = []
  const stats = await readDrugs(createReadStream(fixture(name), { highWaterMark: 64 }), (drug) => {
    const entries = entriesFor(drug, ['14002'], 'TN', 2026)
    if (entries.length) products.push({ rxcui: drug.rxnorm_id, name: drug.drug_name, parsed: parseDrugName(drug.drug_name), entries })
  })
  return { products, stats }
}

const record = (inn, brand, strength, extra = {}) => ({
  payerId: 'bcbst', classId: 'x', preferredAgent: { inn, brand, strength, genericAvailable: !brand },
  tier: 'Tier 2 (generic)', preferredRestriction: null, stepTherapy: null, boglActive: false, paRequired: [], ...extra,
})

async function findings(r) {
  const { products, stats } = await load()
  return Object.fromEntries(compareRecord(r, products, stats.set, app).map((f) => [`${f.field}:${f.drug}`, f]))
}

test('the real fixture reads, and a flag never set true is not reported', async () => {
  const { products, stats } = await load()
  assert.equal(stats.records, 6)
  assert.deepEqual(stats.set, { prior_authorization: true, step_therapy: false, quantity_limit: true })
  assert.equal(products.length, 6)
  assert.ok(products.every((p) => p.parsed), 'every fixture name parses')
})

test('a truncated download fails loudly', async () => {
  await assert.rejects(load('drugs-truncated.json'), /truncated JSON array/)
})

test('a flag that is not true or false fails loudly instead of reading as no', async () => {
  await assert.rejects(load('drugs-bad-flag.json'), /prior_authorization is "Y", not true or false/)
})

test('an HTML challenge page, an object and an empty list are not drug files', async () => {
  const read = (text) => readDrugs([Buffer.from(text)])
  await assert.rejects(read('<!DOCTYPE html><html></html>'), /not a JSON array/)
  await assert.rejects(read('{"error":"denied"}'), /not a JSON array/)
  await assert.rejects(read('[]'), /holds no records/)
})

test('records split on brackets inside strings and across chunks', async () => {
  const text = '[{"a":"}]\\" {"},\n {"b":[{"c":1}]}]'
  const out = []
  for await (const bytes of arrayItems([...Buffer.from(text)].map((c) => Buffer.from([c])))) out.push(decodeJson(bytes))
  assert.deepEqual(out, [{ a: '}]" {' }, { b: [{ c: 1 }] }])
})

test('a Windows-1252 file still reads', () => {
  assert.equal(decodeJson(Buffer.from([0x22, 0xae, 0x22])), '\u00ae')
})

test('RxNorm names parse; packs and house abbreviations do not', () => {
  assert.deepEqual(parseDrugName('0.25 MG, 0.5 MG Dose 3 ML semaglutide 0.68 MG/ML Pen Injector [Ozempic]'), {
    ingredient: { base: ['semaglutide'], salts: [] }, brand: 'Ozempic', form: 'injection', er: false, hours: null, dr: false, strengths: [0.68],
  })
  assert.equal(parseDrugName('24 HR bupropion hydrochloride 150 MG Extended Release Oral Tablet').hours, 24)
  assert.equal(parseDrugName('testosterone cypionate 200 MG/ML Injectable Solution').form, 'injection')
  assert.equal(parseDrugName('{6 (azithromycin 250 MG Oral Tablet) } Pack'), null)
  assert.equal(parseDrugName('OLM MED/AMLO TAB /HCTZ'), null)
  assert.deepEqual(pickQuery(record('Potassium chloride extended-release tablet', null, '20 mEq')).ingredient.base, ['chloride', 'potassium'])
})

test('a record that agrees with the source reports no contradiction', async () => {
  const f = await findings(record('Lisinopril', null, '10 mg tablet (2.5 mg to 40 mg listed)'))
  assert.equal(f['PA:Lisinopril'].verdict, 'agrees')
  assert.equal(f['tier:Lisinopril'].verdict, 'agrees')
  assert.equal(f['step:Lisinopril'].verdict, 'not compared') // never true in this issuer's file
  assert.ok(Object.values(f).every((x) => x.verdict !== 'contradicts'))
})

test('wrong records are caught: missing PA, a PA the source lacks, a wrong tier, a missing quantity limit', async () => {
  const ozempic = await findings(record('Semaglutide', 'Ozempic', '2 mg/3 mL pen', { tier: 'Tier 3 (preferred brand)', boglActive: true }))
  assert.equal(ozempic['PA:Ozempic'].verdict, 'contradicts')
  assert.equal(ozempic['QL:Ozempic'].verdict, 'adds')
  const lisinopril = await findings(record('Lisinopril', null, '10 mg tablet', { preferredRestriction: 'PA required', tier: 'Tier 3 (preferred brand)' }))
  assert.equal(lisinopril['PA:Lisinopril'].verdict, 'contradicts')
  assert.equal(lisinopril['tier:Lisinopril'].verdict, 'contradicts')
  const listed = await findings(record('Lisinopril', null, '10 mg tablet', { paRequired: [{ drug: 'Ozempic (semaglutide) pens', outcome: 'pa' }, { drug: 'Ozempic (semaglutide) pens ', outcome: 'nonformulary' }] }))
  assert.equal(listed['item PA:Ozempic (semaglutide) pens'].verdict, 'agrees')
  assert.equal(listed['item coverage:Ozempic (semaglutide) pens '].verdict, 'contradicts')
})

test('an unmatched drug is reported as not compared', async () => {
  for (const r of [
    record('Amoxicillin', null, '500 mg capsule'),
    record('Lisinopril', null, '10 mg oral solution'),
    record('Lisinopril', null, '80 mg tablet'),
    record('Lisinopril', 'Zestril', '10 mg tablet', { tier: 'Tier 3 (preferred brand)', preferredRestriction: 'PA required' }),
    record('Metformin hydrochloride ER', null, '850 mg extended-release tablet'),
  ]) {
    const f = Object.values(await findings(r))
    assert.deepEqual([...new Set(f.map((x) => x.verdict))], ['not compared'], r.preferredAgent.strength)
  }
})

test('a pick with no generic asks for the brand even on a tier that names generics', () => {
  const tier = 'Tier 5 (High-Cost Generic, Preferred Brand)'
  const pick = (genericAvailable) => pickQuery({ tier, preferredAgent: { inn: 'daridorexant', brand: 'Quviviq', genericAvailable, strength: '25 mg tablet' } })
  assert.equal(pick(false).brand, 'Quviviq')
  assert.equal(pick(true).brand, null)
})

test('a response that ended on an unlisted host is refused', () => {
  const hosts = ['www.example.org']
  assert.doesNotThrow(() => assertListedHost('https://www.example.org/moved/index.json', 'https://www.example.org/index.json', hosts))
  assert.throws(() => assertListedHost('https://other.example.net/index.json', 'https://www.example.org/index.json', hosts), /host not listed/)
})

test('plans outside the state or year are ignored', () => {
  const drug = { plans: [{ plan_id: '14002TN0400373', years: [2027] }, { plan_id: '14002VA0400373', years: [2026] }, { plan_id: '14002TN0400303', years: ['2026'] }] }
  assert.equal(entriesFor(drug, ['14002'], 'TN', 2026).length, 1)
})

test('tiers compare only in a shared vocabulary', () => {
  assert.equal(sourceTier('ZERO-COST-SHARE-PREVENTIVE'), 'preventive')
  assert.equal(sourceTier('TIER-TWO'), 'tier 2')
  assert.equal(sourceTier('BRAND-FAVORED'), null)
  assert.equal(recordTier('Tier 1 ST; QL', true), 'tier 1')
  assert.equal(recordTier('Tier 2'), null)
  assert.equal(recordTier('Not listed on plan list'), null)
})

test('only a new, changed or month-old file is downloaded', () => {
  const now = new Date('2026-12-24')
  const had = { etag: '"a"', lastModified: 'x', length: '5', fetchedAt: '2026-12-01' }
  const verdict = (previous, head) => fileVerdict(previous, head, now)
  assert.equal(verdict(undefined, had), 'new')
  assert.equal(verdict(had, had), 'unchanged')
  assert.equal(verdict(had, { etag: '"b"' }), 'changed')
  assert.equal(verdict({ ...had, etag: null }, { lastModified: 'y', length: '5' }), 'changed')
  assert.equal(verdict(had, { etag: null, lastModified: null }), 'unverifiable')
  assert.equal(verdict({ ...had, fetchedAt: '2026-10-01' }, { etag: null, lastModified: null }), 'expired')
  assert.deepEqual(['unchanged', 'unverifiable', 'changed', 'new', 'expired'].map(needsDownload), [false, false, true, true, true])
})

test('every configured payer is a Marketplace payer in that state’s records', () => {
  const { states } = JSON.parse(readFileSync(new URL('../data/qhp/states.json', import.meta.url), 'utf8'))
  let checked = 0
  for (const [state, issuers] of Object.entries(states)) {
    const file = JSON.parse(readFileSync(new URL(`../../src/data/formulary/${state}.json`, import.meta.url), 'utf8'))
    const payers = (Array.isArray(file) ? file : file.guides).flatMap((g) => g.payers)
    for (const issuer of issuers) {
      assert.ok(payers.some((p) => p.id === issuer.payerId && p.marketSegment === 'commercial-exchange'), `${state} ${issuer.payerId}`)
      assert.ok(issuer.hosts.includes(new URL(issuer.indexUrl).host), issuer.indexUrl)
      checked++
    }
  }
  assert.ok(checked > 0)
})
