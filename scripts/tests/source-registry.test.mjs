import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { sourceProblems, buildRegistry, rowShapeProblems } from '../source-registry.mjs'

const signatures = { extract_a_pdf: 'current', extract_b_pdf: 'other' }

test('source checks distinguish missing bytes, a reissue, stale extraction and zero rows', () => {
  const bytes = Buffer.from('fixture')
  const sha256 = createHash('sha256').update(bytes).digest('hex')
  const entry = { sha256, bytes: bytes.length, minRows: 2 }
  const archive = { sha256 }
  const rows = { sha256, reader: 'extract_a_pdf', script_signature: 'current', layout: 'tiered', rows: [{}, {}], stats: {} }
  assert.deepEqual(sourceProblems(entry, archive, bytes, rows, signatures), [])
  assert.deepEqual(sourceProblems(entry, archive, null, rows, signatures), ['MISSING_ARCHIVE'])
  assert.ok(sourceProblems(entry, archive, Buffer.from('reissue'), rows, signatures).includes('ARCHIVE_DRIFT'))
  assert.deepEqual(sourceProblems(entry, archive, bytes, null, signatures), ['MISSING_EXTRACTION'])
  assert.deepEqual(sourceProblems(entry, archive, bytes, { ...rows, rows: [], layout: 'none', script_signature: 'old' }, signatures), ['STALE_EXTRACTOR', 'TOO_FEW_ROWS', 'NO_LAYOUT'])
  assert.deepEqual(sourceProblems(entry, archive, bytes, null, signatures, true), [])
  // A signature only counts against the reader that wrote the rows; an unknown or unrecorded reader is stale.
  for (const patch of [{ reader: 'extract_b_pdf' }, { reader: 'extract_gone_pdf' }, { reader: undefined }, { reader: 'constructor' }]) {
    assert.deepEqual(sourceProblems(entry, archive, bytes, { ...rows, ...patch }, signatures), ['STALE_EXTRACTOR'], String(patch.reader))
  }
  // The reader is unchanged but the dispatch now reads this document another way.
  assert.deepEqual(sourceProblems(entry, archive, bytes, rows, { ...signatures, rerouted: [sha256] }), ['STALE_EXTRACTOR'])
  assert.deepEqual(sourceProblems(entry, archive, bytes, rows, { ...signatures, rerouted: ['another'] }), [])
})

test('registry unifies duplicate URLs and requires rows only for claim sources', () => {
  const guide = { stateCode: 'MA', references: [{ id: 'f', url: 'https://example.gov/formulary' }, { id: 'info', url: 'https://example.gov/info' }],
    records: [{ payerId: 'p', sourceIds: ['f', 'info'], coverageSourceIds: ['f'], restrictionSourceIds: [], alternatives: [], paRequired: [] }] }
  const registry = buildRegistry({ guides: [guide, { ...guide, stateCode: 'MD' }] }, { entries: {} }, {}, {})
  assert.equal(registry.length, 2)
  assert.deepEqual(registry[0].states, ['MA', 'MD'])
  assert.equal(registry[0].minRows, 1)
  assert.equal(registry[1].minRows, 0)
  assert.equal(registry[0].sha256, null)
})


test('registry ordering is independent of locale collation', () => {
  const urls = ['https://example.gov/a', 'https://example.gov/Z', 'https://example.gov/é']
  const guide = { stateCode: 'MD', references: urls.map((url, i) => ({ id: String(i), url })), records: [] }
  assert.deepEqual(buildRegistry({ guides: [guide] }, { entries: {} }, {}, {}).map(r => r.url),
    ['https://example.gov/Z', 'https://example.gov/a', 'https://example.gov/é'])
})


test('a populated but collapsed extraction fails a pinned row regression floor', () => {
  const bytes = Buffer.from('same archived edition')
  const sha256 = createHash('sha256').update(bytes).digest('hex')
  const entry = { sha256, bytes: bytes.length, minRows: 3200 }
  const rows = { sha256, reader: 'extract_a_pdf', script_signature: 'current', layout: 'tiered', rows: [{}, {}], stats: {} }
  assert.deepEqual(sourceProblems(entry, { sha256 }, bytes, rows, signatures), ['TOO_FEW_ROWS'])
})


test('a row floor cannot be met by reading the same table twice or by headings', () => {
  const row = (drug, page = 49) => ({ drug, page, raw: `${drug} | Preferred` })
  const table = ['citalopram tab, soln', 'escitalopram tab, soln', 'paroxetine IR tab, soln', 'sertraline soln, tab'].map((d) => row(d))
  assert.deepEqual(rowShapeProblems(table), [])
  assert.deepEqual(rowShapeProblems([...table, ...table]), ['DUPLICATE_ROWS'])
  assert.deepEqual(rowShapeProblems([...table, row('Preferred Agents (no PA required unless noted)')]), ['HEADING_ROWS'])
  // The same product on another page, or one repeat in a long list, is a normal PDL.
  const long = Array.from({ length: 30 }, (_, i) => row(`product ${i} tablet`))
  assert.deepEqual(rowShapeProblems([...long, row('product 3 tablet'), row('product 3 tablet', 50)]), [])
  const bytes = Buffer.from('edition')
  const sha256 = createHash('sha256').update(bytes).digest('hex')
  const rows = { sha256, reader: 'extract_a_pdf', script_signature: 'current', layout: 'ohio-updl-mupdf', rows: [...table, ...table], stats: {} }
  assert.deepEqual(sourceProblems({ sha256, bytes: bytes.length, minRows: 6 }, { sha256 }, bytes, rows, signatures), ['DUPLICATE_ROWS'])
})

test('a rebuild without the local row cache keeps the layout reviewed for the same edition', () => {
  const url = 'https://example.gov/formulary'
  const guide = { stateCode: 'OH', references: [{ id: 'f', url }], records: [{ payerId: 'p', sourceIds: ['f'], coverageSourceIds: ['f'] }] }
  const manifest = { entries: { f: { ok: true, url, saved_path: 'sources/f.pdf', sha256: 'abc', bytes: 1 } } }
  const previous = [{ url, sha256: 'abc', layout: 'ohio-updl-mupdf' }]
  assert.equal(buildRegistry({ guides: [guide] }, manifest, {}, {}, previous)[0].layout, 'ohio-updl-mupdf')
  assert.equal(buildRegistry({ guides: [guide] }, manifest, {}, {}, [{ ...previous[0], sha256: 'older' }])[0].layout, 'unknown')
  assert.equal(buildRegistry({ guides: [guide] }, manifest, { [url]: { sha256: 'abc', layout: 'tiered' } }, {}, previous)[0].layout, 'tiered')
})

test('the registry records which reader produced an edition and keeps it without the row cache', () => {
  const url = 'https://example.gov/formulary'
  const guide = { stateCode: 'OH', references: [{ id: 'f', url }], records: [{ payerId: 'p', sourceIds: ['f'], coverageSourceIds: ['f'] }] }
  const manifest = { entries: { f: { ok: true, url, saved_path: 'sources/f.pdf', sha256: 'abc', bytes: 1 } } }
  const index = { [url]: { sha256: 'abc', layout: 'tiered', reader: 'extract_generic_pdf', script_signature: 'sig' } }
  const [built] = buildRegistry({ guides: [guide] }, manifest, index, {})
  assert.deepEqual([built.reader, built.readerSignature], ['extract_generic_pdf', 'sig'])
  assert.deepEqual(buildRegistry({ guides: [guide] }, manifest, {}, {}, [built]), [built])
  const unstamped = { [url]: { sha256: 'abc', layout: 'tiered' } }
  assert.deepEqual(buildRegistry({ guides: [guide] }, manifest, unstamped, {}, [built]), [built])
})
