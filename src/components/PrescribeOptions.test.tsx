import { describe, it, expect } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import { PrescribeOptions } from './PrescribeOptions'
import type { FormularyRecord, PayerMeta } from '../types/formulary'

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

describe('PrescribeOptions role badges', () => {
  it('does not tag an alternative "Generic" when its note says no generic exists', () => {
    render(
      <PrescribeOptions
        record={record({
          alternatives: [
            {
              drug: 'PREMARIN oral (conjugated estrogens; no generic exists)',
              note: 'On formulary (no generic exists), no restriction',
              sourceIds: ['x'],
            },
          ],
        })}
        payer={payer}
      />,
    )

    const card = screen.getByText('PREMARIN oral (conjugated estrogens; no generic exists)').closest('.rx-option-card')
    expect(card).not.toBeNull()
    expect(card).not.toHaveTextContent('Generic')
    expect(card).toHaveTextContent('Alternative')
  })

  it('still tags a genuinely generic alternative "Generic"', () => {
    render(
      <PrescribeOptions
        record={record({
          alternatives: [
            {
              drug: 'Budesonide/formoterol (generic)',
              note: 'Covered generic, no PA',
              sourceIds: ['x'],
            },
          ],
        })}
        payer={payer}
      />,
    )

    const card = screen.getByText('Budesonide/formoterol (generic)').closest('.rx-option-card')
    expect(card).toHaveTextContent('Generic')
  })
})

describe('alternative prices use the named strength', () => {
  it('hides a different-strength capture and pins the lookup to the named dose', () => {
    render(<PrescribeOptions record={record({ alternatives: [
      { drug: 'Ciprofloxacin 100 mg tablet', note: 'Covered', sourceIds: ['x'] },
    ] })} payer={payer} />)
    const card = screen.getByText('Ciprofloxacin 100 mg tablet').closest('.rx-option-card')!
    const goodRx = within(card as HTMLElement).getByRole('link', { name: /GoodRx/ })
    expect(goodRx).toHaveAttribute('href', expect.stringContaining('dosage=100mg'))
    expect(goodRx.querySelector('.price-box__amount')).toBeNull()
    expect(card).not.toHaveTextContent('500mg')
  })

  it('uses a captured variant rather than borrowing the default strength price', () => {
    render(<PrescribeOptions record={record({ alternatives: [
      { drug: 'Atorvastatin calcium 10 mg tablet', note: 'Covered', sourceIds: ['x'] },
    ] })} payer={payer} />)
    const card = screen.getByText('Atorvastatin calcium 10 mg tablet').closest('.rx-option-card')!
    const goodRx = within(card as HTMLElement).getByRole('link', { name: /GoodRx/ })
    expect(goodRx).toHaveAttribute('href', expect.stringContaining('dosage=10mg'))
    expect(goodRx).toHaveTextContent('10mg')
    expect(goodRx).not.toHaveTextContent('40mg')
    expect(goodRx.querySelector('.price-box__amount')).not.toBeNull()
  })
})
