import { test } from 'node:test'
import assert from 'node:assert/strict'
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { spawnSync } from 'node:child_process'

test('reviewed removals require an explicit collection when a barrier also exists; bad batches are atomic', () => {
  const root = mkdtempSync(join(tmpdir(), 'firstpassrx-cell-fixes-'))
  try {
    mkdirSync(join(root, 'scripts'))
    copyFileSync(new URL('../apply-cell-fixes.mjs', import.meta.url), join(root, 'scripts/apply-cell-fixes.mjs'))
    writeFileSync(join(root, 'scripts/fresh-formulary.mjs'), '')
    writeFileSync(join(root, 'scripts/write-formulary.mjs'), `import {writeFileSync} from 'node:fs'; export const FORMULARY='data.json'; export const writeValidatedFormulary=data=>writeFileSync(FORMULARY, JSON.stringify(data));`)
    const record = { payerId: 'p', classId: 'c', tier: 'original', verificationNote: 'source',
      alternatives: [{ drug: 'same', sourceIds: ['s'] }], paRequired: [{ drug: 'same', outcome: 'pa', sourceIds: ['s'] }] }
    const original = JSON.stringify({ guides: [{ id: 'g', records: [record] }] })
    const path = join(root, 'data.json')
    const run = fixes => {
      writeFileSync(join(root, 'fixes.json'), JSON.stringify(fixes.map(f => ({ guideId: 'g', payerId: 'p', classId: 'c', why: 'reviewed', ...f }))))
      return spawnSync(process.execPath, ['scripts/apply-cell-fixes.mjs', 'fixes.json'], { cwd: root, encoding: 'utf8' })
    }
    for (const bad of [
      { op: 'removeItem', drug: 'same' },
      { op: 'removeItem', drug: 'same', collection: 'invalid' },
      { op: 'removeItem', drug: 'missing', collection: 'alternatives' },
      { op: 'editItem', drug: 'same', patch: { note: 'which list?' } },
      { op: 'moveToAlternatives', drug: 'same', note: 'would leave it in both lists twice' },
      { op: 'moveToPaRequired', drug: 'same', outcome: 'pa', reason: 'would duplicate the barrier' },
      { op: 'setField', field: 'tier', value: 'no reason given', why: ' ' },
      { op: 'setField', value: 'no field named' },
    ]) {
      writeFileSync(path, original)
      const result = run([{ op: 'setField', field: 'tier', value: 'must not be written' }, bad])
      assert.equal(result.status, 1)
      assert.equal(readFileSync(path, 'utf8'), original, result.stdout)
    }
    const result = run([{ op: 'removeItem', drug: 'same', collection: 'alternatives' }])
    assert.equal(result.status, 0, result.stderr)
    const updated = JSON.parse(readFileSync(path, 'utf8')).guides[0].records[0]
    assert.deepEqual(updated.alternatives, [])
    assert.deepEqual(updated.paRequired, record.paRequired)
    writeFileSync(path, original)
    assert.equal(run([{ op: 'editItem', drug: 'same', collection: 'alternatives', patch: { note: 'edited' } }]).status, 0)
    const edited = JSON.parse(readFileSync(path, 'utf8')).guides[0].records[0]
    assert.equal(edited.alternatives[0].note, 'edited')
    assert.deepEqual(edited.paRequired, record.paRequired)
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})
