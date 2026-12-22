import { describe, it, expect, beforeEach } from 'vitest'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import type { ClassMeta, FormularyRecord, PaItem, PayerMeta } from '../types/formulary'
import { GuideProvider, getDefaultGuideView } from '../lib/formulary'
import { resetPrescriberCache } from '../lib/prescriber'
import { loadPaStateRules } from '../lib/paRules'
import { PaRequest } from './PaRequest'
import { AppealAction } from './PrescribeOptions'

const record = {
  payerId: 'p', classId: 'sglt2',
  preferredAgent: { inn: 'empagliflozin', brand: 'Jardiance', genericAvailable: false },
  alternatives: [], paRequired: [], boglActive: false, boglNote: null, verification: 'verified', verificationNote: '', sourceIds: ['x'], lastReviewed: '2026-12-22',
} as unknown as FormularyRecord
const drugClass = { id: 'sglt2', name: 'SGLT2 inhibitor' } as ClassMeta
const stepItem: PaItem = { drug: 'Steglatro', sourceIds: ['x'], outcome: 'step', reason: 'Step therapy required' }
const payer = (marketSegment: PayerMeta['marketSegment']): PayerMeta =>
  ({ id: 'p', name: 'Plan', shortName: 'Plan', productName: 'Plan PDL', marketSegment, formularyId: 'PDL-1', formularyUrl: 'https://example.com', sourceIds: ['x'] }) as PayerMeta

function renderIn(stateCode: string, segment: PayerMeta['marketSegment'], item: PaItem = stepItem) {
  const view = { ...getDefaultGuideView(), stateCode }
  return render(
    <GuideProvider value={view}>
      <PaRequest record={record} item={item} payer={payer(segment)} drugClass={drugClass} />
    </GuideProvider>,
  )
}
const letterText = (c: HTMLElement) => c.querySelector('.pa-builder__letter')?.textContent ?? ''

describe('PA worksheet: decision deadline and state law', () => {
  beforeEach(async () => {
    window.sessionStorage.clear()
    localStorage.clear()
    resetPrescriberCache()
    await loadPaStateRules()
  })

  it('Medicaid: the federal 24-hour clock, cited, and the same rule in the letter', async () => {
    const { container } = renderIn('VA', 'medicaid-mco')
    const line = await screen.findByTestId('pa-decision-deadline')
    expect(line).toHaveTextContent(/Decision deadline: 24 hours; at least a 72-hour supply in an emergency/)
    expect(line.querySelector('a')).toHaveAttribute('href', 'https://www.law.cornell.edu/uscode/text/42/1396r-8')
    expect(screen.queryByTestId('pa-step-law')).toBeNull()
    expect(letterText(container)).toMatch(/Federal Medicaid law requires a response to a prior authorization request within 24 hours \(42 U\.S\.C\. § 1396r-8\(d\)\(5\)\)/)
  })

  it('commercial plan in a state with a verified law: state clock, ERISA caveat, statute and grounds', async () => {
    const { container } = renderIn('VA', 'commercial-employer')
    const line = await screen.findByTestId('pa-decision-deadline')
    expect(line).toHaveTextContent(/within two business days of submission of a fully completed prior authorization request/)
    expect(line).toHaveTextContent(/Self-funded employer plans follow the plan’s own rules under federal law \(ERISA\)/)
    const law = screen.getByTestId('pa-step-law')
    expect(law).toHaveTextContent(/Va\. Code § 38\.2-3407\.9:05/)
    expect(law.querySelectorAll('li').length).toBeGreaterThan(1)
    // Virginia's entry does not say a missed deadline counts as approval.
    expect(law).not.toHaveTextContent(/treats the exception as granted/)
    expect(letterText(container)).toMatch(/If this plan is subject to Va\. Code § 38\.2-3407\.9:05, please decide/)
  })

  it('shows the step law for step barriers only', async () => {
    renderIn('VA', 'commercial-employer', { ...stepItem, outcome: 'pa' })
    await screen.findByTestId('pa-decision-deadline')
    expect(screen.queryByTestId('pa-step-law')).toBeNull()
  })

  it('commercial plan in a state with no verified rule: nothing new', async () => {
    const { container } = renderIn('AL', 'commercial-employer')
    await waitFor(() => expect(container.querySelector('.pa-builder__clock')).not.toBeNull())
    expect(screen.queryByTestId('pa-decision-deadline')).toBeNull()
    expect(screen.queryByTestId('pa-step-law')).toBeNull()
    expect(container.querySelector('.pa-builder__clock')).toHaveTextContent(/^Commercial deadlines depend on state law/)
    expect(letterText(container)).not.toMatch(/subject to|Federal Medicaid law/)
  })

  it('exchange plan with no state clock: no exception deadline on an ordinary PA, shown for a not-covered drug', async () => {
    const paItem: PaItem = { drug: 'Steglatro', sourceIds: ['x'], outcome: 'pa', reason: 'Prior authorization required' }
    const first = renderIn('ZZ', 'commercial-exchange', paItem)
    await screen.findByText(/Commercial deadlines depend on state law/)
    expect(screen.queryByTestId('pa-decision-deadline')).toBeNull()
    first.unmount()
    renderIn('ZZ', 'commercial-exchange', { ...paItem, outcome: 'nonformulary', reason: 'Not covered' })
    expect(await screen.findByTestId('pa-decision-deadline')).toHaveTextContent(/72 hours; urgent or expedited: 24 hours.*formulary exception requests/)
  })

  it('North Carolina commercial: the general deadline carries its caveat', async () => {
    renderIn('NC', 'commercial-employer', { drug: 'Steglatro', sourceIds: ['x'], outcome: 'pa', reason: 'Prior authorization required' })
    expect(await screen.findByTestId('pa-decision-deadline')).toHaveTextContent(/3 business days.*general prior authorization deadline; the statute does not name prescription drugs/)
  })

  it('Part D: says the exception clock starts at the supporting statement', async () => {
    renderIn('NY', 'medicare-part-d', { drug: 'Steglatro', sourceIds: ['x'], outcome: 'pa', reason: 'Prior authorization required' })
    expect(await screen.findByTestId('pa-decision-deadline')).toHaveTextContent(/clock starts when the plan receives the prescriber’s supporting statement/)
  })

  it('Massachusetts commercial: the 2-business-day form rule and that silence grants the request', async () => {
    renderIn('MA', 'commercial-employer', { drug: 'Steglatro', sourceIds: ['x'], outcome: 'pa', reason: 'Prior authorization required' })
    const line = await screen.findByTestId('pa-decision-deadline')
    expect(line).toHaveTextContent(/2 business days after the plan receives a completed request on the Massachusetts standard prior authorization form/)
    expect(line).toHaveTextContent(/the law treats the request as granted/)
    expect(line.querySelector('a')).toHaveAttribute('href', 'https://malegislature.gov/Laws/GeneralLaws/PartI/TitleXXII/Chapter176O/Section25')
  })

  it('cites the step law in the prescriber appeal too', async () => {
    const view = { ...getDefaultGuideView(), stateCode: 'VA' }
    const { container } = render(
      <GuideProvider value={view}>
        <AppealAction record={record} item={stepItem} payer={payer('commercial-employer')} drugClass={drugClass} />
      </GuideProvider>,
    )
    fireEvent.click(screen.getByRole('button', { name: /Draft appeal letter/ }))
    await waitFor(() => expect(letterText(container)).toMatch(/If this plan is subject to Va\. Code § 38\.2-3407\.9:05/))
  })
})
