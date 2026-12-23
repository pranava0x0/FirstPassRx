// A drug that needs PA, step therapy or a trial belongs in paRequired, where the app offers the request. An
// alternative may keep such a note only when the requirement is conditional, or when its wording has been read
// and listed in alternativeBarriers.reviewed.txt with the reason it stays.
import { describe, expect, it } from 'vitest'
import data from '../data/formulary.json'
import type { Formulary } from '../types/formulary'
import reviewedText from './alternativeBarriers.reviewed.txt?raw'
import { alternativeBarrier, alternativeConditional } from './paRequest'
import { wordingKey } from './wordingKey'

const unconditional = (note: string): boolean => alternativeBarrier(note) !== undefined && !alternativeConditional(note)

const listings = (data as unknown as Formulary).guides.flatMap((guide) =>
  guide.records.flatMap((record) =>
    (record.alternatives ?? []).map((alt) => ({ at: `${guide.id}/${record.payerId}/${record.classId} ${alt.drug}`, note: alt.note ?? '' })),
  ),
)
const reviewed = reviewedText.split('\n').map((l) => l.trim()).filter((l) => l && !l.startsWith('#'))

describe('no alternative carries an unconditional barrier', () => {
  const found = listings.filter((l) => unconditional(l.note))

  it('reads the dataset', () => {
    expect(listings.length).toBeGreaterThan(30000)
  })

  it('every alternative with a requirement is conditional or on the reviewed list', () => {
    const listed = new Set(reviewed)
    expect(found.filter((l) => !listed.has(wordingKey(l.note))).map((l) => `${l.at}: ${l.note}`)).toEqual([])
  })

  it('every reviewed wording still matches an alternative, and is listed once', () => {
    const present = new Set(found.map((l) => wordingKey(l.note)))
    expect(reviewed.filter((l) => !present.has(l))).toEqual([])
    expect(reviewed.filter((l, i) => reviewed.indexOf(l) !== i)).toEqual([])
  })

  it('tells a requirement for everyone from one for some patients or none', () => {
    expect(unconditional('Tier 2, PA required')).toBe(true)
    expect(unconditional('Preferred; PA only for members under 6')).toBe(false)
    expect(unconditional('Tier 1, QL only')).toBe(false)
  })
})
