import { afterEach, expect, it, vi } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import catalog from '../data/generated/medications.json'
import { MedicationMap } from './MedicationMap'

const statusFixture = vi.hoisted(() => ({ verification: null as null | 'verified' | 'partial' }))

// The library suite checks every state. This UI fixture checks one panel and its interactions
// without compiling all 18 HIV guide chunks into every render under full-suite CPU load.
vi.mock('../lib/formulary', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../lib/formulary')>()
  return {
    ...actual,
    guideOptions: actual.guideOptions.filter((g) => g.id === 'va-hiv'),
    loadGuideView: async (id: string) => {
      const guide = await actual.loadGuideView(id)
      return statusFixture.verification ? actual.buildGuideView({
        ...guide,
        records: guide.records.map((r) => ({ ...r, verification: statusFixture.verification! })),
      }) : guide
    },
  }
})

afterEach(() => {
  statusFixture.verification = null
  vi.unstubAllGlobals()
  window.history.replaceState({}, '', '/')
})

it('deep-links ?med=dovato and opens Virginia with Aetna, cash price and copay card', async () => {
  window.history.replaceState({}, '', '/?med=dovato&state=VA')
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, json: async () => catalog }))
  render(<MedicationMap />)
  const panel = (await screen.findByRole('heading', { name: 'Virginia (VA)', level: 3 }, { timeout: 15000 })).closest('section')!
  expect(window.location.search).toContain('med=Dovato')
  expect(within(panel).getByText(/Covered, no PA on 9 of 9 · not the preferred pick/)).toBeVisible()
  expect(within(panel).getByText('Aetna (commercial, Advanced Control Plan)')).toBeVisible()
  expect(within(panel).getByRole('link', { name: /GoodRx: \$3,223 for 30 tablets/ })).toHaveAttribute('href', 'https://www.goodrx.com/dovato')
  expect(within(panel).getByRole('link', { name: /ViiVConnect Copay Program/ })).toBeVisible()
  // Virginia is spelled out on the tile's accessible name, not a bare code.
  expect(screen.getByRole('button', { name: /^Virginia: Covered, no PA/ })).toBeVisible()
  // Not the preferred pick in Virginia: no celebration.
  expect(document.querySelector('.confetti')).toBeNull()
})

it('says so when a link names no single product', async () => {
  window.history.replaceState({}, '', '/?med=zzzz-not-a-drug')
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, json: async () => catalog }))
  render(<MedicationMap />)
  expect(await screen.findByText(/No single medication matches “zzzz-not-a-drug”/)).toBeVisible()
})

it('bursts confetti when a state prefers the drug on every plan', async () => {
  statusFixture.verification = 'verified'
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, json: async () => catalog }))
  window.history.replaceState({}, '', '/?med=biktarvy')
  const user = userEvent.setup()
  render(<MedicationMap />)
  const starred = (await screen.findAllByRole('button', { name: /★/ }, { timeout: 15000 }))[0]!
  await user.click(starred)
  expect(document.querySelectorAll('.confetti i').length).toBe(18)
})

it('does not star a state whose preferred picks are only partially verified', async () => {
  statusFixture.verification = 'partial'
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, json: async () => catalog }))
  window.history.replaceState({}, '', '/?med=biktarvy')
  render(<MedicationMap />)
  // The plans do list the product, so they count; the star waits for fully verified cells.
  expect(await screen.findByRole('button', { name: /^Virginia: Covered, no PA on 9 of 9/ })).toBeVisible()
  expect(screen.queryByRole('button', { name: /★/ })).toBeNull()
  expect(document.querySelector('.confetti')).toBeNull()
})
