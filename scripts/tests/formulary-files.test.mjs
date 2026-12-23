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
