import { describe, expect, it } from 'vitest'
import data from '../data/formulary.json'
import {
  REQUEST_KIND_LABEL, alternativeRequest, buildPaRequest, conditionalPaItem, emptyPaRequest, paChecklist,
  preferredPaItem, withKind, type RequestKind,
} from './paRequest'
import { toWinAnsi } from './letterPdf'
import type { Formulary, PaItem } from '../types/formulary'

// Every request the app can open, filled and unfilled, for every request type: the worksheet branches
// (initial, continuation, renewal; ALL and ANY; no transcribed policy; no intake channel) over real data.
const prescriber = { name: 'N', credentials: 'MD', practice: 'P', npi: '1', phone: '1', fax: '1', p2p: '1' }

describe('every PA worksheet in the data', () => {
  it('starts with nothing done, can be completed, and exports to PDF without lost characters', () => {
    const problems = new Set<string>()
    let opened = 0
    for (const guide of (data as unknown as Formulary).guides) {
      for (const record of guide.records) {
        const payer = guide.payers.find((p) => p.id === record.payerId)!
        const drugClass = guide.classes.find((c) => c.id === record.classId)!
        const items = [
          ...record.paRequired,
          preferredPaItem(record),
          conditionalPaItem(record),
          ...(record.alternatives ?? []).map((a) => alternativeRequest(record, a)?.item),
        ].filter((item): item is PaItem => !!item)
        for (const item of items) {
          for (const kind of Object.keys(REQUEST_KIND_LABEL) as RequestKind[]) {
            opened++
            const at = `${guide.id} ${record.payerId} ${item.drug} (${kind})`
            const blank = withKind(emptyPaRequest(record, item), item, kind)
            const mode = item.criteriaMode ?? 'any'
            if (paChecklist(blank, mode).some((c) => c.done)) problems.add(`${at}: a blank worksheet has a done item`)
            if (new Set(blank.criteria.map((c) => c.text)).size !== blank.criteria.length) problems.add(`${at}: repeated criterion`)
            const filled = {
              ...blank,
              diagnosis: 'J45.40 asthma',
              regimen: 'x',
              quantity: '1',
              daysSupply: '30',
              findings: 'Measured 1/2/2026: 60%',
              rationale: 'Uncontrolled on two agents since 01/2026 with 60 percent predicted.',
              response: 'Started 1/2026; value went from 8.9 to 7.1.',
              criteria: blank.criteria.map((c) => ({ ...c, status: 'met' as const, evidence: 'chart 1/2/2026' })),
              steps: blank.steps.map((s) => ({ ...s, outcome: 'contraindicated' as const, detail: 'allergy' })),
            }
            // With no transcribed policy the criteria line stays open by design; nothing else may.
            const open = paChecklist(filled, mode).filter((c) => !c.done && !(c.id === 'criteria' && !blank.criteria.length))
            if (open.length) problems.add(`${at}: cannot complete ${open.map((c) => c.id).join(', ')}`)
            const letter = buildPaRequest(record, item, payer, drugClass, filled, {}, prescriber, 'December 24, 2026')
            if (/\bundefined\b|\bNaN\b|\{\{/.test(letter)) problems.add(`${at}: unfilled value in the letter`)
            if (toWinAnsi(letter).split('?').length > letter.split('?').length) problems.add(`${at}: a character the PDF font lacks`)
          }
        }
      }
    }
    expect(opened).toBeGreaterThan(90_000)
    expect([...problems].slice(0, 20)).toEqual([])
  }, 120_000)
})

describe('trial rows', () => {
  // MassHealth lists generic lispro with no PA and no preferred mark, and its rapid-insulin criteria require it.
  it('lists insulin lispro on a MassHealth Fiasp or Novolog request and not on a basal one', () => {
    const record = (data as unknown as Formulary).guides
      .find((g) => g.id === 'ma-diabetes')!
      .records.find((r) => r.payerId === 'masshealth' && r.classId === 'insulin')!
    const rows = (drug: string) => emptyPaRequest(record, record.paRequired.find((p) => p.drug === drug)!).steps.map((s) => s.drug)
    const lispro = 'Insulin lispro (generic) prefilled syringe or vial; Humalog cartridge'
    for (const drug of ['insulin aspart (Fiasp)', 'insulin aspart (Novolog)']) expect(rows(drug)).toContain(lispro)
    expect(rows('insulin degludec (Tresiba)')).not.toContain(lispro)
  })
})
