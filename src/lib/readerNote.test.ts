import { describe, expect, it } from 'vitest'
import data from '../data/formulary.json'
import type { Formulary } from '../types/formulary'
import { readerNote } from './readerNote'

// Typed, because the type TypeScript infers from the JSON itself stops resolving as states are added.
const formulary = data as unknown as Formulary

describe('readerNote', () => {
  it('keeps what a review entry says and drops how the review was run', () => {
    expect(readerNote('PDF p.44: clopidogrel 75 mg TABLET is Tier 1, QL 30 per 30 days. Preserved the original November 6 source capture date; reviewed archived bytes November 28. [Audit 2026-11-29: tier named as the legend does]'))
      .toBe('PDF p.44: clopidogrel 75 mg TABLET is Tier 1, QL 30 per 30 days. Reviewed 2026-11-29: tier named as the legend does.')
    expect(readerNote('BELSOMRA is Tier 3, QL 30. [Sonnet check 2026-10-30: reworded absence reasons; p.7 says unlisted drugs may still be covered]'))
      .toBe('BELSOMRA is Tier 3, QL 30. Reviewed 2026-10-30: reworded absence reasons; p.7 says unlisted drugs may still be covered.')
    expect(readerNote("Tier 1 on the national list. [Reused 2026-10-21 for uhc-md: same national UHC commercial PDL; Sonnet-checked in the NY pass. Outside NY its 'E' means may be excluded.]"))
      .toBe("Tier 1 on the national list. Same document as another guide: same national UHC commercial PDL; reviewed in the NY pass. Outside NY its 'E' means may be excluded.")
    expect(readerNote('Preferred on the PDL. [Copied 2026-11-02 from the DMAS PDL record: this plan\'s own drug list was not re-read.]'))
      .toBe("Preferred on the PDL. Copied 2026-11-02 from the DMAS PDL record: this plan's own drug list was not re-read.")
    expect(readerNote('Famotidine 20 mg Tier 1. [Audit 2026-11-22: [Reused] same national Wellcare Value Script PDP document as the il-* records]'))
      .toBe('Famotidine 20 mg Tier 1. Same document as another guide: same national Wellcare Value Script PDP document as the il-* records.')
    expect(readerNote('Read from the 2026 Select Drug List (see saba checkpoint for full source-verification detail). [Sig set from scripts/data/label-sigs.json, 2026-11-20.]'))
      .toBe('Read from the 2026 Select Drug List.')
  })
  // Hiding the entry would leave the stale first reading on a card that shows the corrected pick.
  it('keeps a correction that reverses the first reading (UHC Kentucky famotidine)', () => {
    const record = formulary.guides.find((g) => g.id === 'ky-acid-reflux')!.records.find((r) => r.payerId === 'uhc-ky' && r.classId === 'h2ra')!
    expect(readerNote(record.verificationNote)).toMatch(/Reviewed 2026-11-06: Pick changed from the suspension to the 20 mg tablet/)
  })
  // Cutting the clause that names the model also cut the caveat in it, and broke on a decimal.
  it('rewords a model name and keeps the sentence around it', () => {
    expect(readerNote('The PDL does not print AB-rating, so the BOGL flag is a judgment and needs Sonnet/HFS confirmation.'))
      .toBe('The PDL does not print AB-rating, so the BOGL flag is a judgment and needs HFS confirmation.')
    expect(readerNote('Tier 1. Sonnet check should confirm the 0.025 mg patch; QL 8 per 28 days.'))
      .toBe('Tier 1. Review should confirm the 0.025 mg patch; QL 8 per 28 days.')
  })
  it('keeps brackets that are part of the finding', () => {
    for (const note of ['fluoxetine IR [generic Prozac] is preferred.', 'Symbicort [QL] and Advair [PA, QL] are listed.'])
      expect(readerNote(note)).toBe(note)
  })
  it('leaves no review tag, model name or capture bookkeeping in any note a card shows', () => {
    const leaks: string[] = []
    for (const g of formulary.guides)
      for (const r of g.records) {
        const shown = readerNote(r.verificationNote)
        if (/\[(?:Audit|Reused|Copied|Strength|Review|INN|Correction)\b|\[\d{4}-|scripts\/data|\b(?:Sonnet|Opus|Haiku)\b|Preserved the original|checkpoint for full/.test(shown))
          leaks.push(`${g.id}/${r.payerId}/${r.classId}: ${shown.slice(0, 160)}`)
        // A note that was nothing but tags would leave the card with no finding at all.
        if (r.verificationNote.trim() && shown.length < 12) leaks.push(`${g.id}/${r.payerId}/${r.classId}: note empties to "${shown}"`)
      }
    expect(leaks).toEqual([])
  })
})
