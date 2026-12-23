import { describe, expect, it } from 'vitest'
import data from '../data/formulary.json'
import type { Guide } from '../types/formulary'
import { preferredPaItem } from './paRequest'

// "PA required", "requires prior authorization", "Requires authorization", "needs a PA", "subject to
// authorization". A bare "PA" (a criteria document, "marked PA", "case-by-case PA") is not a promise.
const ASKS_AUTHORIZATION = new RegExp(
  [
    String.raw`\bPA[- ]required\b|\bPA\b[^;.()]{0,30}\brequired\b`,
    String.raw`\brequir(?:es?|ed|ing)\b[^;.()]{0,40}\b(?:PA|(?:prior |service )?authori[sz]ation)\b`,
    String.raw`\b(?:prior|service) authori[sz]ation\b[^;.()]{0,30}\brequired\b`,
    String.raw`\bneeds? (?:a )?(?:PA|prior auth\w*)\b`,
    String.raw`\bsubject to (?:prior )?authori[sz]ation\b`,
  ].join('|'),
  'i',
)
const NONE_ASKED = /\b(?:no|not require[sd]?) (?:separate )?(?:PA|prior auth\w*|service auth\w*)\b[^;.()]*/gi
// Authorization does not get an excluded drug, whatever the list prints beside it.
const EXCLUDED = /\bexclu(?:ded|sion|des)\b|\bnon-?covered\b|\bnon-benefit\b/i

// A Medicaid plan has a way to request almost any drug, so "nonformulary" is left for what a rule excludes and
// for what the plan's document leaves unsettled.
const NO_ROUTE = /\bexclu(?:ded|sion|des)\b|\bnon-?covered\b|\bnon-benefit\b|\bcoverage (?:of the brand )?is not confirmed\b/i

const guides = (data as unknown as { guides: Guide[] }).guides

const medicaidRecords = guides.flatMap((g) => {
  const medicaid = new Set(g.payers.filter((p) => p.marketSegment.startsWith('medicaid')).map((p) => p.id))
  return g.records.filter((r) => medicaid.has(r.payerId)).map((r) => ({ g, r }))
})

/** Whether a reason tells the reader that authorization gets the drug. */
function promisesAuthorization(reason: string, medicaid: boolean): boolean {
  const text = reason
    .replace(/\bexcluded Medications(?: Prior Authorization| PA) Guideline\b/gi, ' ') // a policy title
    .replace(NONE_ASKED, ' ')
  if (EXCLUDED.test(text)) return false
  // Outside Medicaid, a formulary exception filed through prior authorization is what "nonformulary" means.
  if (!medicaid && /\bexception\b/i.test(text)) return false
  return ASKS_AUTHORIZATION.test(text)
}

describe('nonformulary outcomes', () => {
  // "nonformulary" reads as not covered and, for Medicaid, hides the authorization request.
  it('files no drug as nonformulary when its reason says authorization gets it', () => {
    const wrong = guides.flatMap((g) => {
      const medicaid = new Set(g.payers.filter((p) => p.marketSegment.startsWith('medicaid')).map((p) => p.id))
      return g.records.flatMap((r) =>
        (r.paRequired ?? [])
          .filter((a) => a.outcome === 'nonformulary' && promisesAuthorization(a.reason, medicaid.has(r.payerId)))
          .map((a) => `${g.id}/${r.payerId}/${r.classId}: ${a.drug} | ${a.reason}`),
      )
    })
    expect(wrong).toEqual([])
  })

  it('says every Medicaid nonformulary drug is excluded or unconfirmed', () => {
    const wrong = medicaidRecords.flatMap(({ g, r }) =>
      (r.paRequired ?? [])
        .filter((a) => a.outcome === 'nonformulary' && !NO_ROUTE.test(a.reason))
        .map((a) => `${g.id}/${r.payerId}/${r.classId}: ${a.drug} | ${a.reason}`),
    )
    expect(wrong).toEqual([])
  })

  // A restriction worded "non-formulary" turns the pick's request into an exception, hidden for Medicaid.
  it('asks Medicaid plans for PA, not an exception, on their own picks', () => {
    const wrong = medicaidRecords
      .filter(({ r }) => preferredPaItem(r)?.outcome === 'nonformulary')
      .map(({ g, r }) => `${g.id}/${r.payerId}/${r.classId}: ${r.preferredRestriction}`)
    expect(wrong).toEqual([])
  })

  it.each([
    ['Service authorization required: not preferred on the PDL.', true],
    ['NF (non-formulary) tier with PA required (PDF p.149)', true],
    ['Requires authorization for this brand formulation.', true],
    ['A drug not listed may be covered only subject to authorization from a consultant.', true],
    ['Non-formulary: benefit exception required; other strengths need PA', true],
    ['No PA is printed for this row, so it is recorded as excluded from coverage.', false],
    ['Excluded for weight loss; PA required only for another use.', false],
    ['Not on the list; no prior authorization is required to know it is not covered.', false],
    ['Only the generic is listed (marked PA).', false],
  ])('reads %s', (reason, expected) => {
    expect(promisesAuthorization(reason, true)).toBe(expected)
  })
})
