import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { expireFormulary, expireText, toIso } from '../expire-dated-notes.mjs'

const fixture = () => ({
  guides: [{
    id: 'xx-topic',
    records: [{
      payerId: 'xx-medicaid',
      classId: 'c',
      tier: 'Preferred',
      preferredRestriction: "Until 12/31/2026 the list shows the brand; the generic is preferred from 1/1/2027 (PDL p. 60).",
      alternatives: [
        { drug: 'A', note: 'Preferred from 1/1/2027 (PDL p. 89); needs PA until 12/31/2026 (NDC list of 12/17/2026). Generic A needs PA.' },
        { drug: 'B', note: 'Tier 2, QL (list current through 10/1/2026, p. 14)' },
        { drug: 'C', note: 'needs PA until December 31, 2026' },
      ],
      paRequired: [{ drug: 'D', reason: "Not preferred: PA required (PDL p. 44) from 1/1/2027; preferred through 12/31/2026 on the state's NDC list" }],
    }],
  }],
})

describe('expire-dated-notes', () => {
  it('reads the date forms records use', () => {
    assert.equal(toIso('1/1/2027'), '2027-01-01')
    assert.equal(toIso('December 31, 2026'), '2026-12-31')
    assert.equal(toIso('2026-12-31'), '2026-12-31')
  })

  it('keeps a clause through its own date and drops it the next day', () => {
    assert.equal(expireText('needs PA until 12/31/2026; QL applies', '2026-12-31'), null)
    assert.deepEqual(expireText('needs PA until 12/31/2026; QL applies', '2027-01-01'), { text: 'QL applies' })
  })

  it('rewrites only the expired clauses and reports a note it would empty', () => {
    const data = fixture()
    const { changes, manual } = expireFormulary(data, '2027-01-01', { apply: true })
    const record = data.guides[0].records[0]
    assert.equal(record.preferredRestriction, 'The generic is preferred from 1/1/2027 (PDL p. 60).')
    assert.equal(record.alternatives[0].note, 'Preferred from 1/1/2027 (PDL p. 89). Generic A needs PA.')
    assert.equal(record.alternatives[1].note, 'Tier 2, QL (list current through 10/1/2026, p. 14)')
    assert.equal(record.paRequired[0].reason, 'Not preferred: PA required (PDL p. 44) from 1/1/2027')
    assert.equal(changes.length, 3)
    assert.deepEqual(manual.map((m) => m.where), ['xx-topic/xx-medicaid/c "C" note'])
  })

  it('changes nothing before the date', () => {
    const data = fixture()
    assert.deepEqual(expireFormulary(data, '2026-12-23', { apply: true }), { changes: [], manual: [] })
    assert.deepEqual(data, fixture())
  })
})
