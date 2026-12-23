import assert from 'node:assert/strict'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { digest, loadApp, render } from '../review-digest-lib.mjs'

const app = await loadApp(fileURLToPath(new URL('../../', import.meta.url)))

// Made-up products have no cash rule, so their links are the plain name slug and stay stable.
const record = (payerId, over = {}, agent = {}) => ({
  payerId, classId: 'c', verification: 'verified', verificationNote: 'read', boglActive: false, boglNote: null,
  preferredAgent: { inn: 'Examplol', brand: null, genericAvailable: true, strength: '10 mg', sig: 'once daily', sigShort: 'daily', plainSig: 'one a day', ...agent },
  alternatives: [{ drug: 'Sampletan', note: 'Preferred, no PA', sourceIds: ['s'] }],
  paRequired: [{ drug: 'Blockazine', outcome: 'nonformulary', reason: 'Not on the list', sourceIds: ['s'] }],
  stepTherapy: null, sourceIds: ['s'], coverageSourceIds: ['s'], restrictionSourceIds: ['s'], lastReviewed: '2026-01-01',
  ...over,
})
const guide = (id, payers, records) => ({
  id, stateCode: 'ZZ', topic: 'Test', topicId: 'test', capturedAt: '2026-01-01',
  payers: payers.map((p) => ({ id: p })), classes: [{ id: 'c' }], records,
})

const base = { guides: [guide('zz-test', ['a', 'b'], [record('a'), record('b')])] }
const newSig = { sig: 'twice daily' }
const head = {
  guides: [
    guide('zz-test', ['a', 'b'], [
      record('a', {
        alternatives: [{ drug: 'Sampletan', note: 'Preferred, PA required', sourceIds: ['s'] }, { drug: 'Addedol', note: 'Tier 2', sourceIds: ['s'] }],
        paRequired: [{ drug: 'Blockazine', outcome: 'pa', reason: 'PA required', sourceIds: ['s'] }],
      }, newSig),
      record('b', { preferredRestriction: 'PA required', verification: 'partial' }, { ...newSig, inn: 'Otherol' }),
    ]),
    guide('zz-new', ['a'], [record('a')]),
  ],
}

test('a digest reports new records, flips, status changes, edits, sig groups and cash hits', () => {
  const d = digest(base, head, app, app)
  assert.deepEqual(d.guides.added, ['zz-new'])
  assert.equal(d.records.added.length, 1)
  assert.equal(d.records.changed.length, 2)
  assert.deepEqual(d.flips.map((f) => `${f.field} ${f.from} ${f.to}`).sort(), ['preferredAgent.inn Examplol Otherol', 'verification verified partial'])
  const alt = d.status.find((s) => !s.pick && s.key === 'zz-test/a/c')
  assert.deepEqual(alt.changes, ['lookup: Alternative -> Alternative, plan review required', 'map: alternative -> pa'])
  const pick = d.status.find((s) => s.pick)
  assert.equal(pick.key, 'zz-test/b/c')
  assert.ok(pick.changes.includes('map: preferred -> pa') && pick.changes.includes('by-state: clear -> pa'), pick.changes.join())
  assert.deepEqual(d.edits.alternatives[0].added, [{ drug: 'Addedol', text: 'Tier 2' }])
  assert.equal(d.edits.alternatives[0].reworded.length, 1)
  assert.equal(d.sig.size, 1)
  assert.equal([...d.sig.values()][0].records.length, 2)
  assert.deepEqual([...d.cash.values()].map((c) => c.diffs), [['GoodRx link: https://www.goodrx.com/examplol -> https://www.goodrx.com/otherol']])
  assert.deepEqual(d.clears, [{ key: 'zz-test/c', gained: [], lost: ['Examplol', 'Sampletan'] }])

  const text = render(d)
  assert.ok(text.indexOf('## Counts') < text.indexOf('## New and removed records'))
  assert.match(text, /- Records: 1 new, 0 removed, 2 changed/)
  assert.match(text, /outcome changed: nonformulary -> pa 1/)
  assert.match(text, /2 records, e\.g\. `zz-test\/a\/c`\n {2}- sig: "once daily" -> "twice daily"/)
})

test('long lists are cut unless --full', () => {
  const many = Array.from({ length: 9 }, (_, i) => `p${i}`)
  const before = { guides: [guide('zz-test', many, many.map((p) => record(p)))] }
  const after = { guides: [guide('zz-test', many, many.map((p) => record(p, { boglActive: true })))] }
  const d = digest(before, after, app, app)
  assert.match(render(d), /and 3 more/)
  assert.doesNotMatch(render(d, { full: true }), /and \d+ more/)
})

test('a code change alone shows on unchanged records, which are skipped only when the code is the same', () => {
  const stricter = { ...app, cellFor: (...args) => ({ ...app.cellFor(...args), status: 'unknown' }) }
  assert.equal(digest(base, base, app, stricter).status.length, 4)
  assert.equal(digest(base, base, app, stricter, { codeChanged: false }).status.length, 0)
})
