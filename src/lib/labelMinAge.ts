/**
 * The youngest age a listing note says the plan covers the listing from. A minimum is no barrier while it
 * matches the FDA label's own youngest age (src/data/label-min-ages.json); where the plan starts later,
 * younger labelled patients need sign-off, and labelMinAge.data.test.ts holds the dataset to that.
 */

// Numbers that follow these are a dose, a quantity band or a PA threshold, not the age coverage starts at.
const NOT_A_FLOOR = [
  // "3 canisters per 30 days (ages 18 and younger) or 2 canisters per 30 days (ages 19 and older)"
  /\bper \d+ days?\s*(?:\(\s*|for )ages? \d+ and (?:older|younger)\s*\)?/gi,
  // "naproxen suspension carries a PA for age 12 and older"; "no PA ... at ages 6 and older" is a floor.
  /(?<!\bno )(?<!\bwithout )\bPA\s+(?:is\s+)?(?:required\s+|needed\s+)?(?:for|at|from)\s+(?:members\s+|patients\s+)?(?:ages?\s+)?\d+[^;.,)]*/gi,
  // "age 12 years or older, or an ICD-10 diagnosis": a diagnosis covers younger patients without sign-off.
  /\b(?:patient )?ages? \d+(?: years)?(?: or| and) older, or an? (?:ICD-10 )?diagnosis\b/gi,
]
// An age that sets a copay or a preventive tier limits no one's coverage.
const COPAY_CLAUSE = /\$0|\bcopay\b|\bPV\d\b|\bpreventive\b/i

const YEARS = String.raw`(?:\s*(?:years?|yrs?)(?:\s+of\s+age|\s+old)?)?`
const FLOOR: RegExp[] = [
  // "age 6+", "ages 9 and up", "age limit 8 and older", "patient age 12 years or older"
  new RegExp(String.raw`\bages?\b[^.;()\d]{0,15}?(\d+)${YEARS}\s*(?:\+|(?:and|or) (?:older|up|over)\b)`, 'gi'),
  // "10 years and older"
  /\b(\d+)\s*(?:years?|yrs?)(?:\s+of\s+age|\s+old)?\s*(?:and|or) (?:older|up|over)\b/gi,
  // "minimum age 10", "min age 6"
  /\bmin(?:imum)?\.?\s+age\s*(?:of\s*)?(\d+)(?!\d|\s*(?:mg|mcg|months?)\b)/gi,
  // "age (min 10 years)", "AL min 18 years", "AL (Min 6 Years)", "AGE (Min 16)"
  /\b(?:[Aa]ge|AGE|AL)\s*\(?\s*[Mm]in\.?\s*(\d+)(?!\d|\s*(?:mg|mcg|months?)\b)/g,
  // "minimum 6 years (AL)"
  /\bmin(?:imum)?\.?\s+(\d+)\s*(?:years?|yrs?)\b/gi,
  // "age >= 12", "age ≥12"
  /\bages?\s*(?:>=|≥)\s*(\d+)/gi,
]
// "6 months and older"
const MONTHS = /\b(\d+)\s*months?(?:\s+of\s+age|\s+old)?\s*(?:\+|(?:and|or) (?:older|up|over)\b)/gi

/** The youngest of the minimum ages the note states, in years; undefined when it states none. */
export function statedMinimumAge(note: string): number | undefined {
  const floors = NOT_A_FLOOR.reduce((text, re) => text.replace(re, ' '), note)
    .replace(/\(?(?:PDF |PDL )?(?:pp?\.|pages?)\s*\d+(?:\s*[-–,]\s*\d+)*\)?/gi, ' ')
    .split(/[;.](?:\s|$)|\s\|\s/)
    .filter((clause) => !COPAY_CLAUSE.test(clause))
    .flatMap((clause) => [
      ...FLOOR.flatMap((re) => [...clause.matchAll(re)].map((m) => Number(m[1]))),
      ...[...clause.matchAll(MONTHS)].map((m) => Number(m[1]) / 12),
    ])
  return floors.length ? Math.min(...floors) : undefined
}
