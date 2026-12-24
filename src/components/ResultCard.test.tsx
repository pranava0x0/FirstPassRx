import { describe, it, expect } from 'vitest'
import { render, screen } from '@testing-library/react'
import { ResultCard } from './ResultCard'
import type { FormularyRecord, PayerMeta } from '../types/formulary'
import data from '../data/formulary.json'

function record(over: Partial<FormularyRecord> = {}): FormularyRecord {
  return {
    payerId: 'kaiser-permanente-ca',
    classId: 'rankl-inhibitor',
    preferredAgent: {
      inn: 'denosumab',
      brand: 'Prolia',
      genericAvailable: false,
      strength: '60 mg/mL prefilled syringe',
      sig: 'Inject 60 mg subcutaneously once every 6 months',
      sigShort: '60 mg SC every 6 months',
      plainSig: 'One shot under the skin, once every six months.',
    },
    boglActive: false,
    boglNote: null,
    paRequired: [],
    stepTherapy: null,
    verification: 'partial',
    verificationNote: 'test',
    sourceIds: ['x'],
    coverageSourceIds: ['x'],
    restrictionSourceIds: ['x'],
    lastReviewed: '2026-08-05',
    ...over,
  }
}

const payer: PayerMeta = {
  id: 'kaiser-permanente-ca',
  name: 'Kaiser Permanente',
  shortName: 'Kaiser Permanente',
  pbm: 'Internal',
  productName: 'Kaiser Permanente 2026 California Commercial HMO Formulary',
  marketSegment: 'commercial-employer',
  formularyId: 'Kaiser 2026',
  formularyUrl: 'https://example.com/formulary',
  sourceIds: ['x'],
}

describe('ResultCard "In plan" badge', () => {
  it('does not claim "covered" when the preferred agent has no tier but does have a restriction', () => {
    // Regression: a record can have tier: null (the source never stated one) while
    // preferredRestriction explains the drug isn't actually covered cleanly (e.g. "not found
    // anywhere on this formulary"). The badge used to fall back to the bare literal "covered"
    // whenever tier was null, silently ignoring preferredRestriction -- caught during the
    // 2026-08-05 CA osteoporosis merge (kaiser-permanente-ca/rankl-inhibitor: denosumab/Prolia
    // has no line item anywhere on Kaiser's pharmacy formulary at all).
    render(
      <ResultCard
        record={record({
          tier: undefined,
          preferredRestriction: 'Not found anywhere on this outpatient pharmacy formulary.',
        })}
        payer={payer}
        panelId="panel"
        labelId="label"
      />,
    )
    expect(screen.queryByText('covered')).not.toBeInTheDocument()
    expect(screen.getByText(/restricted/i)).toBeInTheDocument()
  })

  it('still shows "covered" when there is no tier and no restriction', () => {
    render(
      <ResultCard record={record({ tier: undefined, preferredRestriction: undefined })} payer={payer} panelId="panel" labelId="label" />,
    )
    expect(screen.getByText('covered')).toBeInTheDocument()
  })

  it('shows the source tier verbatim when one is stated, regardless of restriction', () => {
    render(
      <ResultCard
        record={record({ tier: 'Tier 1 - preferred', preferredRestriction: 'QL applies' })}
        payer={payer}
        panelId="panel"
        labelId="label"
      />,
    )
    expect(screen.getByText('Tier 1 - preferred')).toBeInTheDocument()
  })
})

describe('ResultCard "What to do next" on a restricted pick', () => {
  const next = () => screen.getByLabelText('What to do next')
  it('calls a quantity limit a plan note, not plan sign-off', () => {
    render(<ResultCard record={record({ preferredRestriction: 'QL (quantity limit)' })} payer={payer} panelId="p" labelId="l" />)
    expect(next()).not.toHaveTextContent(/needs plan sign-off/)
    expect(next()).toHaveTextContent(/without approval\. Plan note: QL \(quantity limit\)/)
  })
  it('does not say the plan is likely to cover a pick its list does not confirm', () => {
    render(
      <ResultCard
        record={record({ tier: 'Coverage unconfirmed — outside this PDL', preferredRestriction: 'Confirm the exact oral product with the plan before prescribing.' })}
        payer={payer}
        panelId="p"
        labelId="l"
      />,
    )
    expect(next()).not.toHaveTextContent(/likely to cover/)
    expect(next()).toHaveTextContent(/does not confirm coverage for Prolia\. Confirm the exact oral product/)
    expect(screen.getByRole('heading', { name: '4. Coverage not confirmed' })).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: '4. Preferred option' })).not.toBeInTheDocument()
  })
  it('does not head a "Not covered" pick as the preferred option', () => {
    render(
      <ResultCard record={record({ tier: 'Not covered (weight-loss exclusion)' })} payer={payer} panelId="p" labelId="l" />,
    )
    expect(screen.getByRole('heading', { name: '4. Not covered on this plan' })).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: '4. Preferred option' })).not.toBeInTheDocument()
    expect(next()).toHaveTextContent(/does not cover Prolia/)
    expect(next()).not.toHaveTextContent(/likely to cover/)
  })
  it('calls "clinical criteria apply" plan sign-off', () => {
    render(
      <ResultCard
        record={record({ preferredRestriction: 'Clinical criteria apply to all drugs in this class (page 19).' })}
        payer={payer}
        panelId="p"
        labelId="l"
      />,
    )
    expect(next()).toHaveTextContent(/needs plan sign-off here: Clinical criteria apply/)
  })
})

describe('ResultCard step therapy on a no-covered-agent record', () => {
  it('says not applicable instead of "None required for the preferred agent"', () => {
    render(
      <ResultCard
        record={record({ noCoveredAgent: true, preferredRestriction: 'Not on the drug list (p. 5).' })}
        payer={payer}
        panelId="p"
        labelId="l"
      />,
    )
    expect(screen.queryByText('None required for the preferred agent.')).toBeNull()
    expect(screen.getByText(/Not applicable: no drug in this class/)).toBeInTheDocument()
  })
})


describe('coverage barrier summary', () => {
  it('offers the first actual PA request after a nonformulary finding', () => {
    render(<ResultCard record={record({ paRequired: [
      { drug: 'Unlisted product', outcome: 'nonformulary', reason: 'Not listed; confirm benefit with plan', sourceIds: ['x'] },
      { drug: 'Restricted product', outcome: 'pa', reason: 'PA required', sourceIds: ['x'] },
    ] })} payer={payer} panelId="p" labelId="l" />)
    expect(document.querySelector('.pa-summary')).toHaveTextContent('Coverage barriers:')
    expect(screen.getByRole('button', { name: 'Start a PA request for Restricted product' })).toBeInTheDocument()
  })
  it('does not offer PA as a remedy when every finding is nonformulary', () => {
    render(<ResultCard record={record({ paRequired: [
      { drug: 'Unlisted product', outcome: 'nonformulary', reason: 'Not listed; confirm benefit with plan', sourceIds: ['x'] },
    ] })} payer={payer} panelId="p" labelId="l" />)
    expect(screen.queryByRole('button', { name: /Start a PA request/ })).not.toBeInTheDocument()
    expect(document.querySelector('.pa-summary')).toHaveTextContent('Coverage barriers: Unlisted product')
  })
})

describe('a pick some patients need approval for', () => {
  it('says so under "In plan", outside the collapsed coverage detail', () => {
    render(<ResultCard record={record({ preferredRestriction: 'PA required for members under 18', preferredPaRequired: false, preferredPaConditional: true })} payer={payer} panelId="p" labelId="l" />)
    const line = screen.getByText('PA for some patients:').closest('p')!
    expect(line).toHaveTextContent('PA for some patients: PA required for members under 18')
    expect(line.closest('details')).toBeNull()
  })
})

describe('ResultCard cash on a brand-over-generic pick', () => {
  it('shows the Vivelle-Dot brand link and none of the generic patch prices', () => {
    const { container } = render(
      <ResultCard
        record={record({
          classId: 'est-td',
          boglActive: true,
          boglNote: 'Brand preferred; the generic needs authorization.',
          preferredAgent: {
            ...record().preferredAgent,
            inn: 'Estradiol transdermal patch (twice-weekly)',
            brand: 'Vivelle-Dot',
            genericAvailable: true,
            strength: '0.05 mg/day (twice-weekly patch)',
          },
        })}
        payer={payer}
        panelId="panel"
        labelId="label"
      />,
    )
    expect(screen.getByRole('link', { name: /GoodRx/ })).toHaveAttribute('href', 'https://www.goodrx.com/vivelle-dot')
    expect(screen.queryByRole('link', { name: /Cost\+/ })).toBeNull()
    expect(container.querySelector('.price-box__amount')).toBeNull()
  })
})

// A diagnosis code on the claim is something the prescriber acts on, so it cannot sit in a closed section.
describe('ResultCard plan note on the hero', () => {
  const hero = (r: FormularyRecord) =>
    render(<ResultCard record={r} payer={payer} panelId="panel" labelId="label" />).container.querySelector('.recommendation-hero')
  const idaho = (data as unknown as { guides: { id: string; records: FormularyRecord[] }[] }).guides
    .find((g) => g.id === 'id-diabetes')!
    .records.find((r) => r.payerId === 'id-medicaid' && r.classId === 'glp1')!

  it('shows the Idaho Ozempic diagnosis-code rule beside "In plan"', () => {
    expect(hero(idaho)?.textContent).toContain('Plan note: Diagnosis code required')
  })

  it('adds no line when coverage is not confirmed, where the card has its own wording', () => {
    const kaiser = (data as unknown as { guides: { id: string; records: FormularyRecord[] }[] }).guides
      .find((g) => g.id === 'md-osteoporosis')!
      .records.find((r) => r.payerId === 'kpmidatlantic' && r.classId === 'rankl-inhibitor')!
    expect(kaiser.preferredRestriction).toBeTruthy()
    expect(hero(kaiser)?.textContent ?? '').not.toContain('Plan note:')
  })

  it('adds no line when the pick has no restriction', () => {
    expect(hero(record())?.textContent).not.toContain('Plan note:')
    expect(hero(record())?.textContent).not.toContain('Needs plan sign-off:')
  })

  const find = (guide: string, plan: string, cls: string) =>
    (data as unknown as { guides: { id: string; records: FormularyRecord[] }[] }).guides
      .find((g) => g.id === guide)!
      .records.find((r) => r.payerId === plan && r.classId === cls)!

  it('says why a pick needs a request', () => {
    const text = hero(find('wv-constipation', 'wv-medicaid', 'constipation-opioid'))?.textContent
    expect(text).toContain('Needs plan sign-off:')
    expect(text).toContain('90 days of opioid use')
  })

  it('does not repeat a tier that already says so', () => {
    expect(hero(find('va-constipation', 'va-medicaid-ffs', 'constipation-opioid'))?.textContent).not.toContain('Needs plan sign-off:')
  })
})
