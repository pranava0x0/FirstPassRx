import test from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, utimesSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { markBoglGenerics, staleCheckpoint } from '../land-state.mjs'
import { BATCHES, fill, retargetStateProse } from '../scaffold-state-gather.mjs'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
const temp = (t) => {
  const dir = mkdtempSync(path.join(tmpdir(), 'landing-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  return dir
}
const run = (script, ...args) => spawnSync(process.execPath, [path.join(ROOT, 'scripts', script), ...args], { cwd: ROOT, encoding: 'utf8' })

test('a combined checkpoint is rebuilt when missing or older than a batch file', (t) => {
  const dir = temp(t)
  const file = (name, seconds) => {
    writeFileSync(path.join(dir, name), '{}')
    utimesSync(path.join(dir, name), seconds, seconds)
  }
  assert.equal(staleCheckpoint(dir, 'xx-medicaid'), true)
  file('xx-medicaid-A.json', 1000)
  file('xx-medicaid.json', 2000)
  assert.equal(staleCheckpoint(dir, 'xx-medicaid'), false)
  file('xx-medicaid-A.json', 3000)
  assert.equal(staleCheckpoint(dir, 'xx-medicaid'), true)
})

test('brand-over-generic records get genericAvailable and nothing else changes', () => {
  const records = [
    { classId: 'a', boglActive: true, preferredAgent: { genericAvailable: false } },
    { classId: 'b', boglActive: false, preferredAgent: { genericAvailable: false } },
    { classId: 'c', boglActive: true, preferredAgent: { genericAvailable: true } },
  ]
  assert.deepEqual(markBoglGenerics(records).map((r) => r.classId), ['a'])
  assert.deepEqual(records.map((r) => r.preferredAgent.genericAvailable), [true, false, true])
})

test('a template variable with no value fails instead of printing blank', () => {
  assert.equal(fill('{{REGION}}!', { REGION: 'Utah' }), 'Utah!')
  assert.throws(() => fill('{{MISSING}}', {}), /MISSING/)
})

test('national prose is retargeted, ids are left alone, and carve-out states are refused', (t) => {
  const file = path.join(temp(t), 'uhc.json')
  writeFileSync(file, JSON.stringify({ records: [{ payerId: 'uhc-ky', verificationNote: 'Kentucky (KY) is not a carve-out state', sourceIds: ['ky-KY-list'] }] }))
  retargetStateProse(file, 'UT', 'Utah')
  const [record] = JSON.parse(readFileSync(file, 'utf8')).records
  assert.equal(record.verificationNote, 'Utah (UT) is not a carve-out state')
  assert.deepEqual(record.sourceIds, ['ky-KY-list'])
  assert.throws(() => retargetStateProse(file, 'NY', 'New York'), /carve-out/)
})

test('both scripts refuse bad arguments before doing anything', () => {
  assert.equal(run('land-state.mjs', '--state=Indiana').status, 2)
  assert.equal(run('scaffold-state-gather.mjs', '--state=IN').status, 2)
})

test('scaffolding writes the brief, roster, taxonomy and a combine script that checks coverage', (t) => {
  const src = temp(t)
  const out = path.join(temp(t), 'gather')
  const config = JSON.parse(readFileSync(path.join(ROOT, 'scripts/data/gather/state-sources.json'), 'utf8')).IN
  for (const doc of config.documents) writeFileSync(path.join(src, doc.file), 'stand-in document')
  const res = run('scaffold-state-gather.mjs', '--state=IN', `--src=${src}`, `--dir=${out}`, '--no-national', '--date=2026-01-02')
  assert.equal(res.status, 0, res.stderr)
  const roster = JSON.parse(readFileSync(path.join(out, 'in-payers.json'), 'utf8'))
  assert.deepEqual(roster.payers.map((p) => p.id), ['in-medicaid'])
  assert.doesNotMatch(readFileSync(path.join(out, 'BRIEF.md'), 'utf8'), /\{\{/)
  for (const batch of BATCHES) assert.ok(existsSync(path.join(out, `taxonomy-${batch}.json`)))
  // One batch missing a class must fail the combine, not land a partial guide.
  mkdirSync(out, { recursive: true })
  for (const batch of BATCHES) writeFileSync(path.join(out, `in-medicaid-${batch}.json`), JSON.stringify({ references: [], records: [] }))
  const combine = spawnSync('python3', [path.join(out, 'combine.py'), 'in-medicaid'], { encoding: 'utf8' })
  assert.notEqual(combine.status, 0)
  assert.ok(!existsSync(path.join(out, 'in-medicaid.json')))
})
