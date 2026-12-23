// A note that states a condition (an age, "only", "unless", "for more than", criteria, a trial) must not
// read as "no barrier" unless someone has read that wording and listed it in barrierWordings.reviewed.txt.
// A wording covers every listing that uses it, whatever page it cites. A listed wording that no longer
// matches any barrier-free listing fails too.
//
// When this fails on a new wording: read it against its source. A real requirement means the record's
// wording or paRequest.ts is wrong. Do not add it to the list.
import { describe, expect, it } from 'vitest'
import data from '../data/formulary.json'
import type { Formulary, FormularyRecord } from '../types/formulary'
import reviewedText from './barrierWordings.reviewed.txt?raw'
import {
  alternativeBarrier,
  classWideConditionalRule,
  classWideRule,
  conditionalPaItem,
  coverageDenied,
  coverageUnconfirmed,
  preferredPaItem,
} from './paRequest'

// Uses of "only" that limit no patient: the listing's only flag, its only brand, its only role.
const PLAIN_ONLY = [
  /\b(?:QL|quantity[- ]limits?(?: flag)?|dispensing[- ]limit(?: flag)?|DL|MT|DO|HCD|DO or QL|QL or DO|QL\/age edit|HSA(?: code| preventive flag)?) only\b/gi,
  /\balternatives? only\b/gi,
  /\b(?:brand|generic)[- ]only\b|\bbrand suspension only\b|\bauthorized generic only\b/gi,
  /\bonly strength sold as a generic\b|\bsold only as\b/gi,
]
const AGE = [
  /\bages?\b|\baged\b|\b(?:children|child|pediatric|adults?|adolescents?|geriatric|infants?)\b|\byears? (?:of age|old)\b/i,
  /\bAL\b|\bAR\b/, // formulary codes for an age limit and an age restriction
  /\b(?:under|over|younger than|older than)\s+\d+\b(?!\s*(?:units?|tablets?|capsules?|mg|mcg|mL|GM?\b|days?|fills?|doses?|MME|[/.]))/i,
  /\b\d+\s*(?:years?\s*)?(?:and|or) (?:older|younger|over|under)\b|\b\d+\+|\b(?:younger|older) (?:patients|members)\b/i,
]
const OTHER = /\bunless\b|\bfor more than\b|\bcriteria\b|\btrials?\b/i
// "(PA criteria PDF p. 52)" cites where the criteria file is; it states nothing about this drug.
const CRITERIA_PAGE = /\b(?:PA )?criteria(?: PDF)? (?:pp?\.|page)\s*(?:\d+|N\b)/gi

export function statesCondition(text: string): boolean {
  const note = text.replace(CRITERIA_PAGE, ' ')
  if (OTHER.test(note) || AGE.some((re) => re.test(note))) return true
  return /\bonly\b/i.test(PLAIN_ONLY.reduce((text, re) => text.replace(re, ' '), note))
}

/** The wording without its page numbers, so one reviewed sentence covers every page it is cited from. */
export const wordingKey = (note: string): string =>
  note.replace(/\b(pp?\.|pages?)\s*\d+(?:\s*[-–,]\s*(?:pp?\.\s*)?\d+)*/gi, 'p.N').replace(/\s+/g, ' ').trim()

/** The notes on this record that the app shows as free of PA, step therapy and conditions. */
function barrierFreeNotes(record: FormularyRecord): { drug: string; note: string }[] {
  if (record.verification === 'example') return []
  const notes: { drug: string; note: string }[] = []
  // A class-wide rule reaches every alternative, so none of them reads as barrier-free.
  if (!classWideRule(record) && !classWideConditionalRule(record))
    for (const alt of record.alternatives ?? [])
      if (alt.note && !alternativeBarrier(alt.note)) notes.push({ drug: alt.drug, note: alt.note })
  if (
    !record.noCoveredAgent && !preferredPaItem(record) && !conditionalPaItem(record) &&
    !coverageDenied(record) && !coverageUnconfirmed(record)
  )
    // The card prints the tier beside the restriction, and a tier sometimes holds the condition.
    for (const note of [record.preferredRestriction, record.tier])
      if (note) notes.push({ drug: record.preferredAgent.inn, note })
  return notes
}

describe('a note that states a condition does not read as no barrier', () => {
  const found = new Map<string, { listings: number; first: string }>()
  for (const guide of (data as unknown as Formulary).guides)
    for (const record of guide.records)
      for (const { drug, note } of barrierFreeNotes(record)) {
        if (!statesCondition(note)) continue
        const key = wordingKey(note)
        const entry = found.get(key) ?? { listings: 0, first: `${guide.id}/${record.payerId}/${record.classId} ${drug}` }
        entry.listings++
        found.set(key, entry)
      }
  const reviewed = reviewedText.split('\n').map((l) => l.trim()).filter((l) => l && !l.startsWith('#'))

  it('every such wording is on the reviewed list', () => {
    const listed = new Set(reviewed)
    const unlisted = [...found]
      .filter(([key]) => !listed.has(key))
      .map(([key, e]) => `${e.first} (${e.listings}): ${key}`)
    expect(unlisted).toEqual([])
  })

  it('every reviewed wording still matches a barrier-free listing, and is listed once', () => {
    expect(reviewed.filter((l) => !found.has(l))).toEqual([])
    expect(reviewed.filter((l, i) => reviewed.indexOf(l) !== i)).toEqual([])
  })

  it('counts conditions and ignores an "only" that limits no patient', () => {
    for (const note of ['Preferred only for children under 12', 'Covered for ADHD only', 'F, AL (Max 5 Years)', 'No PA, age 6+', 'PA unless stable', 'hypogonadism criteria apply', 'one trial needed'])
      expect(statesCondition(note), note).toBe(true)
    for (const note of ['Tier 1, QL only (p. 3)', 'Preferred; alternative only', 'Brand only, preferred over generic', 'PA above 30 tablets over 30 days', 'Preferred, no PA (PA criteria p. 23)'])
      expect(statesCondition(note), note).toBe(false)
    expect(wordingKey('QL (pp. 74-75); see page 3')).toBe('QL (p.N); see p.N')
  })
})
