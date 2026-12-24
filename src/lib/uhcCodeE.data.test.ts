import { describe, expect, it } from 'vitest'
import data from '../data/formulary.json'
import type { Guide } from '../types/formulary'

// UnitedHealthcare commercial list, p. 5: E means "May be excluded from coverage or subject to Prior
// Authorization in Connecticut, New Jersey and New York". Outside those states a listing that rests on
// an E row has to say the drug may be excluded: a bare "PA" sends a prescriber to paperwork for a drug
// the member's plan may not cover at all. A printed PA or ST does not change that: the reason names it
// for the plans that do cover the drug.
const PA_STATES = ['CT', 'NJ', 'NY']
const UHC_COMMERCIAL = /^(uhc-[a-z]{2}|ny-uhc-commercial)$/
const CODE_E =
  /\bcoded E\b|\bE[- ](?:coded|flag(?:ged)?|symbol)\b|\b(?:marked|listed as|codes? it|carr(?:y|ies) the) ["']?E\b|["']E(?=["' ,])/i

const readsAsPlainPa = (outcome: string, reason: string) =>
  CODE_E.test(reason) && outcome !== 'nonformulary'

const records = (data as unknown as { guides: Guide[] }).guides
  .filter((g) => !PA_STATES.includes(g.stateCode))
  .flatMap((g) =>
    g.records.filter((r) => UHC_COMMERCIAL.test(r.payerId)).map((r) => ({ at: `${g.id} ${r.payerId}`, r })),
  )
const paItems = records.flatMap(({ at, r }) => (r.paRequired ?? []).map((p) => ({ at: `${at} ${p.drug}`, ...p })))
const alternatives = records.flatMap(({ at, r }) =>
  (r.alternatives ?? []).map((a) => ({ at: `${at} ${a.drug}`, note: a.note ?? '' })),
)

describe('UnitedHealthcare commercial code E outside CT, NJ and NY', () => {
  it('has listings to examine', () => {
    expect(paItems.filter((p) => CODE_E.test(p.reason)).length).toBeGreaterThan(1000)
    expect(alternatives.length).toBeGreaterThan(1000)
  })

  it('rejects the wordings this replaced', () => {
    expect(readsAsPlainPa('pa', 'Marked "E QL" -- brand long-acting insulin requires PA/exclusion review')).toBe(true)
    expect(readsAsPlainPa('step', "Marked 'E ST, QL' -- step therapy required")).toBe(true)
    expect(readsAsPlainPa('pa', 'E symbol (PA); PA, QL and SP flagged (p.42)')).toBe(true)
    expect(readsAsPlainPa('pa', "May be excluded under the member's plan: coded E with PA")).toBe(true)
    expect(readsAsPlainPa('nonformulary', "May be excluded under the member's plan: coded E with PA")).toBe(false)
  })

  it('never reads an E listing as plain PA or step therapy', () => {
    expect(paItems.filter((p) => readsAsPlainPa(p.outcome, p.reason)).map((p) => `${p.at}: ${p.reason}`)).toEqual([])
  })

  it('keeps E listings out of the alternatives', () => {
    expect(alternatives.filter((a) => CODE_E.test(a.note)).map((a) => `${a.at}: ${a.note}`)).toEqual([])
  })
})
