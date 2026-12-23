import { test } from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, mkdtempSync, mkdirSync, readFileSync, writeFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { assemble, combine, formularyState, saveFormulary } from '../formulary-files.mjs'

const guide = (id, stateCode) => ({ id, stateCode, records: [] })
const data = { meta: { title: 'T' }, guides: [guide('ma-a', 'MA'), guide('md-a', 'MD'), guide('ma-b', 'MA')] }

test('state files round-trip to the same bytes and keep the guide order', () => {
  const root = mkdtempSync(join(tmpdir(), 'firstpassrx-parts-'))
  const file = join(root, 'src/data/formulary.json')
  try {
    mkdirSync(join(root, 'src/data'), { recursive: true })
    saveFormulary(data, root)
    const saved = readFileSync(file, 'utf8')
    assert.equal(formularyState(root), 'current')
    rmSync(file)
    assemble(root)
    assert.equal(readFileSync(file, 'utf8'), saved)

    // The state files move on (a pull): the untouched copy is stale and safe to replace.
    const md = join(root, 'src/data/formulary/MD.json')
    writeFileSync(md, JSON.stringify({ guides: [guide('md-a', 'MD'), guide('md-b', 'MD')] }))
    assert.equal(formularyState(root), 'stale')
    assemble(root)
    assert.deepEqual(JSON.parse(readFileSync(file, 'utf8')).guides.map((g) => g.id), ['ma-a', 'md-a', 'ma-b', 'md-b'])

    // A hand edit is never overwritten.
    writeFileSync(file, readFileSync(file, 'utf8').replace('"T"', '"edited"'))
    assert.equal(formularyState(root), 'edited')
    assert.throws(() => assemble(root), /formulary:save/)

    // A state with no guides left loses its file.
    saveFormulary({ meta: data.meta, guides: [guide('ma-a', 'MA')] }, root)
    assert.equal(existsSync(md), false)
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('a guide in two state files is an error', () => {
  const doc = { guides: [guide('ma-a', 'MA')] }
  assert.throws(() => combine({ meta: {}, guideOrder: [] }, [doc, doc]), /two state files/)
})

// The review's experiments: each of these lost data while exiting 0.
const fixture = () => {
  const root = mkdtempSync(join(tmpdir(), 'firstpassrx-parts-'))
  mkdirSync(join(root, 'src/data'), { recursive: true })
  saveFormulary(data, root)
  const part = (code) => join(root, `src/data/formulary/${code}.json`)
  return { root, file: join(root, 'src/data/formulary.json'), part }
}

test('a stale copy is never saved over pulled state files', () => {
  const { root, part } = fixture()
  try {
    const meta = join(root, 'src/data/formulary/meta.json')
    writeFileSync(part('ZZ'), JSON.stringify({ guides: [guide('zz-a', 'ZZ')] }))
    writeFileSync(meta, readFileSync(meta, 'utf8').replace('"ma-b"', '"ma-b", "zz-a"'))
    assert.equal(formularyState(root), 'stale')
    assert.throws(() => saveFormulary(data, root), /out of date/)
    assert.equal(existsSync(part('ZZ')), true)
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('a hand edit plus a pull is a conflict that nothing overwrites', () => {
  const { root, file, part } = fixture()
  try {
    writeFileSync(file, readFileSync(file, 'utf8').replace('"T"', '"mine"'))
    const pulled = JSON.stringify({ guides: [{ ...guide('md-a', 'MD'), records: [1] }] })
    writeFileSync(part('MD'), pulled)
    assert.equal(formularyState(root), 'conflict')
    assert.throws(() => assemble(root), /both changed/)
    assert.throws(() => saveFormulary(data, root), /both changed/)
    assert.equal(readFileSync(part('MD'), 'utf8'), pulled)
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('a listed guide whose state file is missing stops the assembly', () => {
  const { root, file, part } = fixture()
  try {
    rmSync(file)
    rmSync(part('MD'))
    assert.throws(() => assemble(root), /no state file holds: md-a/)
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

