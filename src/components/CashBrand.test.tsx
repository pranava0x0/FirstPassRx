import { afterEach, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MedicationLookup } from './MedicationLookup'
import { MedicationMap } from './MedicationMap'
import { PrescribeOptions } from './PrescribeOptions'
import { goodRxPrice } from '../lib/cash'
import { buildGuideView } from '../lib/formulary'
import formulary from '../data/formulary.json'
import type { Guide } from '../types/formulary'

const money = (n: number) => '$' + n.toLocaleString('en-US', { minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2 })

afterEach(() => {
  localStorage.clear()
  sessionStorage.clear()
  vi.unstubAllGlobals()
  window.history.replaceState({}, '', '/')
})

const generic = () => new RegExp(`GoodRx: \\${money(goodRxPrice('Farxiga (dapagliflozin)')!.price)} `)

// North Carolina Medicaid takes brand Farxiga; other North Carolina plans list Farxiga with no such rule.
it('keeps the generic cash price for other plans and names the plan that requires the brand', async () => {
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, json: async () => ({ 'Farxiga (dapagliflozin)': ['nc-diabetes/sglt2'] }) }))
  const user = userEvent.setup()
  render(<MedicationLookup compare={() => {}} />)
  await user.click(await screen.findByRole('button', { name: 'Browse medications' }))
  await user.click(screen.getByRole('option', { name: 'Farxiga (dapagliflozin)' }))
  expect(await screen.findByText(/requires brand Farxiga, not its generic/)).toBeInTheDocument()
  expect(screen.getAllByRole('link', { name: generic() }).length).toBeGreaterThan(0)
  await user.selectOptions(screen.getByLabelText('Insurance plan'), 'bcbs-nc')
  expect(screen.queryByText(/requires brand Farxiga/)).toBeNull()
  await user.selectOptions(screen.getByLabelText('Insurance plan'), 'nc-medicaid')
  expect(screen.queryByRole('link', { name: generic() })).toBeNull()
})

it('says the same on the state panel of the map', async () => {
  window.history.replaceState({}, '', `/?med=${encodeURIComponent('Farxiga (dapagliflozin)')}&state=NC`)
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, json: async () => ({ 'Farxiga (dapagliflozin)': ['nc-diabetes/sglt2'] }) }))
  render(<MedicationMap />)
  expect(await screen.findByText(/requires brand Farxiga, not its generic/, {}, { timeout: 30000 })).toBeInTheDocument()
  expect(screen.getAllByRole('link', { name: generic() }).length).toBeGreaterThan(0)
}, 40_000)

it('prices a brand-over-generic alternative as the brand, never by its ingredient', () => {
  const view = buildGuideView((formulary as unknown as { guides: Guide[] }).guides.find((g) => g.id === 'md-diabetes')!)
  const record = view.getRecord('mdmedicaid', 'sglt2')!
  const alternative = (note: string) => ({ ...record, paRequired: [], rejected: [], alternatives: [{ drug: 'estradiol-Divigel (gel)', note, sourceIds: [] }] })
  const price = money(goodRxPrice('estradiol-Divigel (gel)', 'estradiol-Divigel (gel)')!.price)
  const payer = view.payers.find((p) => p.id === 'mdmedicaid')!
  const { rerender, container } = render(<PrescribeOptions record={alternative('Covered without PA')} payer={payer} />)
  expect(container.textContent).toContain(price)
  expect(container.querySelector('.rx-tag')!.textContent).not.toBe('Brand')
  rerender(<PrescribeOptions record={alternative('Covered without PA; the Divigel brand is preferred over its generic (BP)')} payer={payer} />)
  expect(container.textContent).not.toContain(price)
  expect(container.querySelector('.rx-tag')!.textContent).toBe('Brand')
})

// The two MassHealth listings the badge contradicted: the note prefers the brand, the badge said Generic.
it('badges the MassHealth estradiol brand alternatives as brand', () => {
  const view = buildGuideView((formulary as unknown as { guides: Guide[] }).guides.find((g) => g.id === 'ma-menopause')!)
  const record = view.getRecord('masshealth', 'est-td')!
  const payer = view.payers.find((p) => p.id === 'masshealth')!
  const { container } = render(<PrescribeOptions record={record} payer={payer} />)
  for (const brand of [/Divigel/, /Minivelle/]) {
    const card = [...container.querySelectorAll('.rx-option-card')].find((c) => brand.test(c.querySelector('h5')!.textContent!))!
    expect(card.querySelector('.rx-tag')!.textContent).toBe('Brand')
  }
})
