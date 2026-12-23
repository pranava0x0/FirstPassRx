// A "By medication" entry reads at a plan's best status, so joining two spellings can show a plan as covering
// a product it puts behind PA (generic BenzaClin under generic Duac, a 360 mg ER capsule under the IR tablet).
// This finds every entry where one plan has a row covered with no PA and a row with a barrier that only the
// alias rules brought together (their raw keys differ). Each such pair must be on catalogMerges.reviewed.txt
// with the reason it is one product.
//
// When this fails on a new pair: read both listings. Two different products (another salt, release, device,
// reference brand or dose form) mean the key rules in medicationEntries.mjs or the record's label are wrong.
// Do not add such a pair to the list.
import { describe, expect, it } from 'vitest'
import aliases from '../data/generated/medication-aliases.json'
import data from '../data/formulary.json'
import type { Formulary } from '../types/formulary'
import reviewedText from './catalogMerges.reviewed.txt?raw'
import { medicationEntries, productKey, rawProductKey } from './medicationEntries.mjs'
import { findings } from './medicationLookup'
import { readFinding, type MedStatus } from './medicationMap'

const CLEAR: MedStatus[] = ['preferred', 'alternative']
const BARRED: MedStatus[] = ['conditional', 'pa', 'nonformulary']

function mixedPairs(): Map<string, string> {
  const rows = new Map<string, { entry: string; raw: string; status: MedStatus; label: string }[]>()
  for (const guide of (data as unknown as Formulary).guides)
    for (const record of guide.records) {
      if (record.verification === 'example') continue
      for (const { label } of medicationEntries(record)) {
        const entry = productKey(label, aliases)
        const plan = `${guide.stateCode}|${record.payerId}|${entry}`
        if (!rows.has(plan)) rows.set(plan, [])
        for (const f of findings(record, label))
          rows.get(plan)!.push({ entry, raw: rawProductKey(label), status: readFinding(record, { ...f, matched: label }).status, label })
      }
    }
  const pairs = new Map<string, string>()
  for (const [plan, list] of rows)
    for (const a of list.filter((r) => CLEAR.includes(r.status)))
      for (const b of list.filter((r) => BARRED.includes(r.status) && r.raw !== a.raw)) {
        const key = `${a.entry} | ${a.raw} | ${b.raw}`
        if (!pairs.has(key)) pairs.set(key, `${plan.split('|').slice(0, 2).join(' ')}: "${a.label}" covered, "${b.label}" ${b.status}`)
      }
  return pairs
}

describe('an entry does not show a plan as covering a product it requires PA for', () => {
  const found = mixedPairs()
  const reviewed = reviewedText.split('\n').map((l) => l.trim()).filter((l) => l && !l.startsWith('#'))

  it('every covered and barred pair that the alias rules joined is on the reviewed list', () => {
    const listed = new Set(reviewed)
    expect([...found].filter(([key]) => !listed.has(key)).map(([key, first]) => `${key}\n    ${first}`)).toEqual([])
  })

  it('every reviewed pair still occurs, and is listed once', () => {
    expect(reviewed.filter((l) => !found.has(l))).toEqual([])
    expect(reviewed.filter((l, i) => reviewed.indexOf(l) !== i)).toEqual([])
  })
})
