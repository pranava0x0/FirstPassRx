import { describe, expect, it } from 'vitest'
import { statedMinimumAge } from './labelMinAge'

describe('statedMinimumAge', () => {
  it.each([
    ['Preferred, age 6+, no PA printed (p.6)', 6],
    ['PA column: No (age 0+), p.32', 0],
    ['No PA; ages 9 and up (page 51)', 9],
    ['Preferred; QL 1 per day; age 8 and older (PDF p.95)', 8],
    ['Preferred (PDL p.4); the 10 mg row has age limit 8 and older', 8],
    ['AGE code on the section heading (p. 41): patient age 9 years or older.', 9],
    ['Age 1 year and older (PDL p. 22)', 1],
    ['Preferred; QL 45 g per 30 days; AL 10 years and older (PDF pp.132-133)', 10],
    ['Age limit printed: minimum 6 years (AL); no PA printed for this pick.', 6],
    ['Age limit printed: minimum age 6 for atomoxetine (pages 17-18). No PA.', 6],
    ['Listed, no PA; Medicaid minimum age 18 (PDF p.4)', 18],
    ['Preferred, no PA; quantity limit (2 ML per 1 day), age (min 10 years) (PDF page 169)', 10],
    ['F, AL (Min 18 Years) (PDF p.12)', 18],
    ['F; QL 90 tabs/30 days; AL min 10 years (PDF p.70)', 10],
    ['Plan age limit printed as AGE (Min 10, Max 20) (p.59)', 10],
    ['Preferred, AGE (Min 16) (p. 65)', 16],
    ['Preferred; no PA for an ADHD diagnosis at ages 6 and older within dosing limits', 6],
    ['UM AL, LR, QL. Age 12+ (18+ for the autoinjector); max 2 autoinjectors per 28 days', 12],
    ['Covered for members 6 months of age and older', 0.5],
  ])('reads %s', (note, age) => {
    expect(statedMinimumAge(note)).toBe(age)
  })

  it.each([
    'Preferred. Minimum 50 mg/day; maximum 3 units/day, 90 units/30 days (pp.18-19)',
    'Quantity limit: 3 canisters per 30 days (ages 18 and younger) or 2 canisters per 30 days (ages 19 and older) (PDL p. 58).',
    'Preferred; QL 2 units per 30 days for ages 20 and older (PDL p. 57)',
    'Preferred, no PA for tablets; naproxen suspension carries a PA for age 12 and older (AR edit, p.15)',
    'Preferred tablet, no PA; solution needs PA at 12 years and older (AR, p. 113)',
    "AGE code: patient age 12 years or older, or an ICD-10 diagnosis in the member's record or on the claim",
    'Tier 1, $0 copay for members age 35 and older (PDF p.5)',
    'Preferred; class age limit applies (AL, p.7; ages not printed)',
    'Covered for ages 18 and younger',
    'PA only above 1/day of 10 or 20 mg (Optimal Dose List)',
    'Tier 2, QL, no PA',
  ])('reads no coverage floor in %s', (note) => {
    expect(statedMinimumAge(note)).toBeUndefined()
  })
})
