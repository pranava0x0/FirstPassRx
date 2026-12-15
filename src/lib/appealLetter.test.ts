import { describe, it, expect } from 'vitest'
import { appealLevel, buildAppealLetter, buildPrescriberAppeal } from './appealLetter'
import { emptyPaRequest } from './paRequest'
import type { ClassMeta, FormularyRecord, PaItem, PayerMeta } from '../types/formulary'

function record(over: Partial<FormularyRecord> = {}): FormularyRecord {
  return {
    payerId: 'masshealth',
    classId: 'icslaba',
    preferredAgent: {
      inn: 'Budesonide/formoterol',
      brand: 'Symbicort',
      genericAvailable: true,
      strength: '160/4.5 mcg',
      sig: '2 puffs twice daily',
      sigShort: '2 puffs BID',
      plainSig: 'Two puffs, morning and night.',
    },
    boglActive: false,
    boglNote: null,
    paRequired: [],
    stepTherapy: null,
    verification: 'verified',
    verificationNote: 'test',
    sourceIds: ['x'],
    coverageSourceIds: ['x'],
    restrictionSourceIds: ['x'],
    lastReviewed: '2026-06-22',
    ...over,
  }
}

const item: PaItem = {
  drug: 'AirDuo RespiClick',
  sourceIds: ['x'],
  outcome: 'pa',
  reason: 'PA required',
}

const payer: PayerMeta = {
  id: 'masshealth',
  name: 'MassHealth',
  shortName: 'MassHealth',
  pbm: 'Conduent',
  productName: 'MassHealth Standard PDL',
  marketSegment: 'medicaid-ffs',
  formularyId: 'PDL-2026',
  formularyUrl: 'https://example.com/pdl',
  paPolicyUrl: 'https://example.com/pa-policy',
  sourceIds: ['x'],
}

const drugClass: ClassMeta = {
  id: 'icslaba',
  name: 'ICS/LABA (Combo)',
  shortName: 'ICS/LABA',
  plainName: 'Daily combo controller',
  description: 'Inhaled corticosteroid / long-acting beta agonist combination.',
  plainDescription: 'A daily inhaler that combines a steroid and a long-acting reliever.',
  sourceIds: ['x'],
}

describe('buildAppealLetter', () => {
  it('includes the drug, plan, PBM, and reject reason', () => {
    const letter = buildAppealLetter(record(), item, payer, drugClass)
    expect(letter).toContain('AirDuo RespiClick')
    expect(letter).toContain('MassHealth')
    expect(letter).toContain('Conduent')
    expect(letter).toContain('prior authorization')
    // Never quote the app's own coverage note as if the plan had written it.
    expect(letter).not.toContain('"PA required')
    expect(letter).toContain('[the denial reason, copied exactly from the letter]')
  })

  it('includes the plan PA policy URL when present', () => {
    const letter = buildAppealLetter(record(), item, payer, drugClass)
    expect(letter).toContain('https://example.com/pa-policy')
  })

  it('omits the PA policy line when the payer has none', () => {
    const letter = buildAppealLetter(record(), item, { ...payer, paPolicyUrl: undefined }, drugClass)
    expect(letter).not.toContain('Plan PA policy')
  })

  it('includes step-therapy text when the item outcome is step', () => {
    const letter = buildAppealLetter(
      record({ stepTherapy: 'Try albuterol HFA first.' }),
      { ...item, outcome: 'step' },
      payer,
      drugClass,
    )
    expect(letter).toContain('Step therapy on file with the plan for this drug class: Try albuterol HFA first.')
  })

  it('omits the step-therapy line when the cell has none', () => {
    const letter = buildAppealLetter(record(), { ...item, outcome: 'step' }, payer, drugClass)
    expect(letter).not.toContain('Step therapy on file')
  })

  it('omits step-therapy text for a non-step outcome even when the record has one (avoids misattributing another drug\'s requirement)', () => {
    const letter = buildAppealLetter(record({ stepTherapy: 'Try albuterol HFA first.' }), item, payer, drugClass)
    expect(letter).not.toContain('Step therapy on file')
  })

  it('labels a step-therapy outcome distinctly from a PA outcome', () => {
    const letter = buildAppealLetter(record(), { ...item, outcome: 'step' }, payer, drugClass)
    expect(letter).toContain('appeal the step therapy denial')
  })

  it('labels a non-formulary outcome distinctly', () => {
    const letter = buildAppealLetter(record(), { ...item, outcome: 'nonformulary' }, payer, drugClass)
    expect(letter).toContain('appeal the non-formulary status denial')
  })

  it('pre-fills the tried-and-failed list from the plan\'s own preferred alternatives', () => {
    const letter = buildAppealLetter(
      record({
        alternatives: [
          { drug: 'Wixela Inhub', sourceIds: ['x'], note: 'preferred' },
          { drug: 'Advair HFA', sourceIds: ['x'] },
        ],
      }),
      item,
      payer,
      drugClass,
    )
    expect(letter).toContain('1. Symbicort — [dates tried and outcome')
    expect(letter).toContain('2. Wixela Inhub — [dates tried and outcome')
    // An alternative the plan doesn't mark preferred (tiered, non-preferred, unlabeled) is not
    // presented as one (Codex review, PR 19).
    expect(letter).not.toContain('Advair HFA')
  })

  it('still includes the preferred agent when the cell lists no additional alternatives', () => {
    const letter = buildAppealLetter(record(), item, payer, drugClass)
    expect(letter).toContain('1. Symbicort — [dates tried and outcome')
  })

  it('instructs deleting non-comparable pre-filled alternatives (mixed basal/rapid insulin case)', () => {
    const letter = buildAppealLetter(record(), item, payer, drugClass)
    expect(letter).toContain('Delete any listed drug that is not the same kind of medication')
  })

  it('includes the expedited paragraph only when the worksheet marks the case expedited', () => {
    expect(buildAppealLetter(record(), item, payer, drugClass)).not.toContain('EXPEDITED')
    const input = { ...emptyPaRequest(record(), item), expedited: true, diagnosis: 'J45.40 Moderate persistent asthma', denial: { date: '12/01/2026', reference: 'R-1', reason: 'Step therapy not met', newInfo: '' } }
    const letter = buildAppealLetter(record(), item, payer, drugClass, input)
    expect(letter).toContain('I request an EXPEDITED appeal')
    expect(letter).not.toContain('otherwise delete it')
    expect(letter).toContain('prescribed for my moderate persistent asthma (J45.40)')
    expect(letter).toContain('dated 12/01/2026 stating: "Step therapy not met"')
  })

  it('names the review level the program uses: redetermination on Part D', () => {
    expect(buildAppealLetter(record(), item, { ...payer, marketSegment: 'medicare-part-d' }, drugClass)).toContain('formal redetermination of that decision')
    expect(buildAppealLetter(record(), item, { ...payer, marketSegment: 'commercial-employer' }, drugClass)).toContain('formal internal appeal of that decision')
  })

  it('does not double the period after a pasted denial reason that ends in one', () => {
    const input = { ...emptyPaRequest(record(), item), denial: { date: '', reference: '', reason: 'Not medically necessary.', newInfo: '' } }
    const letter = buildAppealLetter(record(), item, payer, drugClass, input)
    expect(letter).toContain('stating: "Not medically necessary". Please')
  })

  it('carries denial-code and ICD-10 placeholders in the RE: block', () => {
    const letter = buildAppealLetter(record(), item, payer, drugClass)
    expect(letter).toContain('Denial code(s):')
    expect(letter).toContain('ICD-10')
  })

  it('asks for review against the plan\'s own coverage criteria, citing the PA policy URL', () => {
    const letter = buildAppealLetter(record(), item, payer, drugClass)
    expect(letter).toContain("plan's own written coverage criteria")
    expect(letter).toContain('(plan PA policy: https://example.com/pa-policy)')
  })

  it('omits the inline policy URL when the payer has none but keeps the criteria request', () => {
    const letter = buildAppealLetter(record(), item, { ...payer, paPolicyUrl: undefined }, drugClass)
    expect(letter).toContain("plan's own written coverage criteria")
    expect(letter).not.toContain('plan PA policy:')
  })

  it('uses the Medicaid fair-hearing path for Medicaid plans', () => {
    const letter = buildAppealLetter(record(), item, payer, drugClass)
    expect(letter).toContain('written decision within the timeframe')
    expect(letter).toContain('state Medicaid fair-hearing review')
    expect(letter).not.toContain('independent external review')
  })

  it('uses Part D reconsideration language for Medicare drug plans', () => {
    const letter = buildAppealLetter(
      record(),
      item,
      { ...payer, marketSegment: 'medicare-part-d' },
      drugClass,
    )
    expect(letter).toContain('Medicare Part D Independent Review Entity')
  })

  it('keeps independent external review language for commercial plans', () => {
    const letter = buildAppealLetter(
      record(),
      item,
      { ...payer, marketSegment: 'commercial-employer' },
      drugClass,
    )
    expect(letter).toContain('independent external review')
  })

  it('references the RE: block, addressee, and enclosures modeled on published appeal templates', () => {
    const letter = buildAppealLetter(record(), item, payer, drugClass)
    expect(letter).toContain('Appeals and Grievances Department')
    expect(letter).toContain('[Reference # on Denial Letter]')
    expect(letter).toContain(`To Whom It May Concern at ${payer.name}:`)
    expect(letter).toContain('Letter of Medical Necessity')
    expect(letter).toContain('Enclosures:')
    expect(letter).toContain('CC: [Prescriber Name]')
  })
})

describe('buildPrescriberAppeal', () => {
  const filled = () => ({
    ...emptyPaRequest(record(), item),
    diagnosis: 'J45.40 Moderate persistent asthma',
    rationale: 'ACT 14 (11/2026) and two prednisone bursts in 12 months on the preferred ICS.',
    denial: { date: '12/01/2026', reference: 'R-123', reason: 'Step therapy not met', newInfo: 'Pharmacy fill history 2025–2026' },
  })
  it('quotes the plan reason, answers it, and asks for the program-specific review level', () => {
    const letter = buildPrescriberAppeal(item, payer, filled())
    expect(letter).toMatch(/^RE: Request for appeal: denial of AirDuo RespiClick$/m)
    expect(letter).toMatch(/The plan's stated reason: "Step therapy not met"/)
    expect(letter).toMatch(/New since the original request: Pharmacy fill history/)
    expect(letter).toMatch(/Denial dated 12\/01\/2026 · Reference R-123/)
    const partD = buildPrescriberAppeal(item, { ...payer, marketSegment: 'medicare-part-d' }, filled())
    expect(partD).toMatch(/I am requesting a redetermination/)
    expect(appealLevel({ ...payer, marketSegment: 'commercial-employer' })).toBe('internal appeal')
    expect(buildPrescriberAppeal(item, { ...payer, marketSegment: 'commercial-employer' }, filled())).toMatch(/I am requesting an internal appeal/)
  })
  it('keeps the denial reason as a placeholder until pasted', () => {
    expect(buildPrescriberAppeal(item, payer, emptyPaRequest(record(), item))).toMatch(/\[Copy the denial reason exactly as the notice words it\]/)
  })
})
