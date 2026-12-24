import { describe, expect, it } from 'vitest'
import { alternativeBarrier, alternativeConditional, statesAgeCeiling } from './paRequest'

describe('an age ceiling with no PA word', () => {
  it.each([
    'CDL listed; covered only for members 21 years of age and younger (AL, p.153)',
    'Age limit: restricted to members 21 years of age and younger (AL, PDF p. 142)',
    'F, age restriction max 7 years (PDF p. 4)',
    'Preferred, AGE (Max 20), OTC (p. 12)',
    'Preferred, no PA; age 6-18 (PDF page 9)',
    'Preferred; age 29 or younger and ICD-10 acne/psoriasis criteria (PDL p. 12)',
    'Preferred, no PA; covered for younger than age 19, Max 90-day supply per fill',
  ])('is a sign-off for some patients: %s', (note) => {
    expect(alternativeBarrier(note)).toBe('pa')
    expect(alternativeConditional(note)).toBe(true)
  })

  it.each([
    'Preferred; age 18 and older (PDF p. 5)',
    'PDL listed, no PA, age 18+ (page 43-44)',
    'Preferred, AR, QL (pages 14-15)',
    'Tier 1, $0 copay for ages 40-75 (PDF p. 3)',
    'Generic, PV2; QL; age 40-75 only (PDF p. 67)',
    'Quantity limit: 3 canisters per 30 days (ages 18 and younger) or 2 canisters per 30 days (ages 19 and older)',
    'CDL listed, no restriction printed (p. 1); suspension to age 21 or younger, not used here',
    'Gender-affirming use is not a Medi-Cal covered benefit for members under 18',
    'Preferred; AGE tag: patient age 12 years or younger applies to the suspension form (PDL p. 33)',
  ])('is no ceiling: %s', (note) => {
    expect(statesAgeCeiling(note)).toBe(false)
  })

  it('leaves a PA stated for everyone unconditional', () => {
    expect(alternativeConditional('PA required; max age 20 years')).toBe(false)
  })
})
