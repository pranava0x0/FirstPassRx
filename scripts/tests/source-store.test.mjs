import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { archivedByHash, storeDownload } from '../source-store.mjs'

const ROOT = fileURLToPath(new URL('../../', import.meta.url))
const duplicates = (byHash) => [...byHash.values()].filter((paths) => paths.length > 1)

function scratch(files, run) {
  const root = mkdtempSync(join(tmpdir(), 'source-store-'))
  try {
    mkdirSync(join(root, 'sources'))
    for (const [name, text] of Object.entries(files)) writeFileSync(join(root, 'sources', name), text)
    run(root, (path) => readFileSync(join(root, path), 'utf8'), () => readdirSync(join(root, 'sources')).sort())
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
}

test('no two files in sources/ share a hash', (t) => {
  const byHash = archivedByHash(ROOT)
  t.diagnostic(`${byHash.size} distinct files examined`)
  assert.ok(byHash.size > 0, 'nothing examined')
  assert.deepEqual(duplicates(byHash), [])
})

test('the duplicate check reports two names for one content', () => {
  scratch({ 'a.pdf': 'same', 'b.pdf': 'same', 'c.pdf': 'other' }, (root) => {
    assert.deepEqual(duplicates(archivedByHash(root)).map((p) => p.sort()), [['sources/a.pdf', 'sources/b.pdf']])
  })
})

test('a download with a known hash registers against the existing file', () => {
  scratch({ 'a.pdf': 'same' }, (root, read, names) => {
    const byHash = archivedByHash(root)
    const stored = storeDownload({ root, entries: {}, byHash, id: 'b', ext: 'pdf', buf: Buffer.from('same') })
    assert.equal(stored.path, 'sources/a.pdf')
    assert.deepEqual(names(), ['a.pdf'])
  })
})

test('two new downloads of one document in a run write one file', () => {
  scratch({}, (root, read, names) => {
    const byHash = archivedByHash(root)
    const paths = ['a', 'b'].map((id) => storeDownload({ root, entries: {}, byHash, id, ext: 'pdf', buf: Buffer.from('new') }).path)
    assert.deepEqual(paths, ['sources/a.pdf', 'sources/a.pdf'])
    assert.deepEqual(names(), ['a.pdf'])
  })
})

test('a changed download overwrites its own file and forgets the old hash', () => {
  scratch({ 'a.pdf': 'old' }, (root, read, names) => {
    const byHash = archivedByHash(root)
    const entries = { a: { saved_path: 'sources/a.pdf' } }
    assert.equal(storeDownload({ root, entries, byHash, id: 'a', ext: 'pdf', buf: Buffer.from('new') }).path, 'sources/a.pdf')
    assert.equal(read('sources/a.pdf'), 'new')
    // the old bytes are gone from disk, so a later download of them must be written, not pointed at a.pdf
    assert.equal(storeDownload({ root, entries, byHash, id: 'b', ext: 'pdf', buf: Buffer.from('old') }).path, 'sources/b.pdf')
    assert.equal(read('sources/b.pdf'), 'old')
  })
})

test('a changed download leaves a file another id shares untouched', () => {
  scratch({ 'a.pdf': 'old' }, (root, read) => {
    const entries = { a: { saved_path: 'sources/a.pdf' }, b: { saved_path: 'sources/a.pdf' } }
    const stored = storeDownload({ root, entries, byHash: archivedByHash(root), id: 'a', ext: 'pdf', buf: Buffer.from('new') })
    assert.equal(stored.path, `sources/a-${stored.sha.slice(0, 12)}.pdf`)
    assert.equal(read('sources/a.pdf'), 'old')
    assert.equal(read(stored.path), 'new')
  })
})
