import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { sourceProblems, buildRegistry } from '../source-registry.mjs'

test('source checks distinguish missing bytes, a reissue, stale extraction and zero rows', () => {
  const bytes = Buffer.from('fixture')
  const sha256 = createHash('sha256').update(bytes).digest('hex')
  const entry = { sha256, bytes: bytes.length, minRows: 2 }
  const archive = { sha256 }
  const rows = { sha256, script_signature: 'current', layout: 'tiered', rows: [{}, {}], stats: {} }
  assert.deepEqual(sourceProblems(entry, archive, bytes, rows, 'current'), [])
  assert.deepEqual(sourceProblems(entry, archive, null, rows, 'current'), ['MISSING_ARCHIVE'])
  assert.ok(sourceProblems(entry, archive, Buffer.from('reissue'), rows, 'current').includes('ARCHIVE_DRIFT'))
  assert.deepEqual(sourceProblems(entry, archive, bytes, null, 'current'), ['MISSING_EXTRACTION'])
  assert.deepEqual(sourceProblems(entry, archive, bytes, { ...rows, rows: [], layout: 'none', script_signature: 'old' }, 'current'), ['STALE_EXTRACTOR', 'TOO_FEW_ROWS', 'NO_LAYOUT'])
  assert.deepEqual(sourceProblems(entry, archive, bytes, null, 'current', true), [])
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
  const rows = { sha256, script_signature: 'current', layout: 'tiered', rows: [{}, {}], stats: {} }
  assert.deepEqual(sourceProblems(entry, { sha256 }, bytes, rows, 'current'), ['TOO_FEW_ROWS'])
})
