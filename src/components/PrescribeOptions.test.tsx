import { describe, it, expect } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import { PrescribeOptions } from './PrescribeOptions'
import { goodRxPrice } from '../lib/cash'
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

  it('tags a listing whose coverage is not confirmed as such, not as an alternative', () => {
    render(
      <PrescribeOptions
        record={record({
          alternatives: [{ drug: 'Levemir', note: 'Not printed on the list; coverage is not confirmed', sourceIds: ['x'] }],
        })}
        payer={payer}
      />,
    )
    const card = screen.getByText('Levemir').closest('.rx-option-card')
    expect(card).toHaveTextContent('Coverage unconfirmed')
    expect(card).not.toHaveTextContent('Alternative')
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


describe('blocked drugs keep their cash price', () => {
  it('shows price boxes beside the citation on a PA card with a captured price, and none without one', () => {
    render(<PrescribeOptions record={record({ paRequired: [
      { drug: 'Atorvastatin calcium 10 mg tablet', outcome: 'pa', reason: 'PA required', sourceIds: ['x'] },
      { drug: 'Unpriced product', outcome: 'step', reason: 'Step therapy required', sourceIds: ['x'] },
      { drug: 'Atorvastatin 20 mg tablet', outcome: 'nonformulary', reason: 'Not on the list', sourceIds: ['x'] },
    ] })} payer={payer} />)
    const card = (name: string) => screen.getByText(name).closest('.rx-option-card') as HTMLElement
    const priced = card('Atorvastatin calcium 10 mg tablet')
    expect(priced.querySelector('.price-box__amount')).not.toBeNull()
    expect(within(priced).getByRole('link', { name: /GoodRx/ })).toHaveAttribute('href', expect.stringContaining('dosage=10mg'))
    expect(priced).toHaveTextContent('Details:')
    expect(card('Unpriced product').querySelector('.price-boxes')).toBeNull()
    expect(card('Unpriced product')).toHaveTextContent('Details:')
    expect(card('Atorvastatin 20 mg tablet').querySelector('.price-boxes')).toBeNull()
  })

  it('never shows the generic price on a drug the plan takes as the brand', () => {
    render(<PrescribeOptions record={record({ paRequired: [
      { drug: 'estradiol-Divigel (gel)', outcome: 'pa', reason: 'PA required; the Divigel brand is preferred over its generic (BP)', sourceIds: ['x'] },
    ] })} payer={payer} />)
    const card = screen.getByText('estradiol-Divigel (gel)').closest('.rx-option-card') as HTMLElement
    const generic = goodRxPrice('estradiol-Divigel (gel)', 'estradiol-Divigel (gel)')!.price
    expect(card).not.toHaveTextContent(`$${generic.toFixed(2)}`)
  })
})

describe('nonformulary next steps', () => {
  it('preserves the plan note and opens the first actual PA request', () => {
    render(<PrescribeOptions record={record({ paRequired: [
      { drug: 'Unlisted product', outcome: 'nonformulary', reason: 'Not on pharmacy list; confirm medical benefit', sourceIds: ['x'] },
      { drug: 'Restricted product', outcome: 'pa', reason: 'PA required', sourceIds: ['x'] },
    ] })} payer={payer} openFirstRequest={1} />)
    const card = screen.getByText('Unlisted product').closest('.rx-option-card') as HTMLElement
    expect(card).toHaveTextContent('Nonformulary')
    expect(card).toHaveTextContent('Not on pharmacy list; confirm medical benefit')
    expect(within(card).queryByRole('button', { name: /Request PA/ })).not.toBeInTheDocument()
    expect(card).toHaveTextContent('A routine PA does not establish coverage')
    expect(screen.getByRole('button', { name: /Hide PA request/ })).toBeInTheDocument()
    expect(screen.getByText('Restricted product').closest('.rx-option-card')?.querySelector('.pa-builder')).not.toBeNull()
  })
})

describe('alternatives that need sign-off', () => {
  const card = (name: string) => screen.getByText(name).closest('.rx-option-card') as HTMLElement
  it('badges them and offers the request, and leaves a clean listing alone', () => {
    render(<PrescribeOptions record={record({ alternatives: [
      { drug: 'Gated product', note: 'Tier 3, PA required', sourceIds: ['x'] },
      { drug: 'Teen product', note: 'Preferred; PA only for members under 6', sourceIds: ['x'] },
      { drug: 'Clean product', note: 'Preferred, no PA', sourceIds: ['x'] },
    ] })} payer={payer} />)
    expect(card('Gated product')).toHaveTextContent('Plan review')
    expect(within(card('Gated product')).getByRole('button', { name: /Request PA/ })).toBeInTheDocument()
    expect(card('Teen product')).toHaveTextContent('PA for some')
    expect(within(card('Clean product')).queryByRole('button', { name: /Request PA|appeal/ })).not.toBeInTheDocument()
    expect(card('Clean product')).not.toHaveTextContent('Plan review')
  })
  it('carries a class-wide rule onto a listing whose own note states none', () => {
    render(<PrescribeOptions record={record({
      preferredRestriction: 'PA required. Clinical criteria apply to all drugs in this class.',
      alternatives: [{ drug: 'Clean product', note: 'Preferred', sourceIds: ['x'] }],
    })} payer={payer} />)
    expect(card('Clean product')).toHaveTextContent('Class PA rule')
    expect(within(card('Clean product')).getByRole('button', { name: /Request PA/ })).toBeInTheDocument()
  })
})
