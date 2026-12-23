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
      if (!statusFixture.verification) return guide
      // The star tests need Biktarvy to be every plan's pick with no barrier; UnitedHealthcare's real pick is
      // Dovato, with Biktarvy behind PA.
      const biktarvy = guide.records.find((r) => r.classId === 'hiv-art' && r.preferredAgent.brand === 'Biktarvy')!.preferredAgent
      return actual.buildGuideView({
        ...guide,
        records: guide.records.map((r) => ({
          ...r,
          verification: statusFixture.verification!,
          preferredPaRequired: false,
          preferredRestriction: '',
          ...(r.payerId === 'uhc-community' && r.classId === 'hiv-art'
            ? { preferredAgent: biktarvy, paRequired: r.paRequired.filter((x) => !x.drug.startsWith('Biktarvy')) }
            : {}),
        })),
      })
    },
  }
})

afterEach(() => {
  statusFixture.verification = null
  localStorage.clear()
  sessionStorage.clear()
  vi.unstubAllGlobals()
  window.history.replaceState({}, '', '/')
})

it('deep-links ?med=dovato and opens Virginia with Aetna, cash price and copay card', async () => {
  window.history.replaceState({}, '', '/?med=dovato&state=VA')
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, json: async () => catalog }))
  render(<MedicationMap />)
  const panel = (await screen.findByRole('heading', { name: 'Virginia (VA)', level: 3 }, { timeout: 30000 })).closest('section')!
  expect(window.location.search).toContain('med=Dovato')
  expect(within(panel).getByText(/Covered, no PA on 9 of 9 · preferred pick on 1$/)).toBeVisible()
  expect(within(panel).getByText('Aetna (commercial, Advanced Control Plan)')).toBeVisible()
  expect(within(panel).getByRole('link', { name: /GoodRx: \$3,223 for 30 tablets/ })).toHaveAttribute('href', 'https://www.goodrx.com/dovato')
  expect(within(panel).getByRole('link', { name: /ViiVConnect Copay Program/ })).toBeVisible()
  // Virginia is spelled out on the tile's accessible name, not a bare code.
  expect(screen.getByRole('button', { name: /^Virginia: Covered, no PA/ })).toBeVisible()
  // The preferred pick on only one Virginia plan: no celebration.
  expect(document.querySelector('.confetti')).toBeNull()
})

it('says which form a bare-name link opened and offers the others', async () => {
  window.history.replaceState({}, '', '/?med=levothyroxine')
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, json: async () => catalog }))
  render(<MedicationMap />)
  const line = (await screen.findByText(/Also listed:/, {}, { timeout: 30000 })).closest('p')!
  expect(line).toHaveTextContent(/Showing Levothyroxine/)
  expect(within(line).getByRole('button', { name: /solution/i })).toBeVisible()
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
  const starred = (await screen.findAllByRole('button', { name: /★/ }, { timeout: 30000 }))[0]!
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

const YEZTUGO = 'Yeztugo (lenacapavir) tablet and vial'

it('shows the decision deadline beside each PA barrier, and nothing beside a plan with no barrier', async () => {
  window.history.replaceState({}, '', `/?med=${encodeURIComponent(YEZTUGO)}&state=VA`)
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, json: async () => catalog }))
  render(<MedicationMap />)
  const panel = (await screen.findByRole('heading', { name: 'Virginia (VA)', level: 3 }, { timeout: 30000 })).closest('section')!
  // Two Virginia Medicaid plans need PA: the federal Medicaid clock sits beside each, with its citation.
  const deadlines = await within(panel).findAllByTestId('pa-decision-deadline', undefined, { timeout: 30000 })
  expect(deadlines.length).toBeGreaterThanOrEqual(2)
  expect(deadlines[0]).toHaveTextContent(/Decision deadline:/)
  expect(within(deadlines[0]!).getByRole('link')).toHaveAttribute('href', expect.stringMatching(/^https:\/\//))
  // No second, generic commercial line where no rule applies.
  expect(within(panel).queryByText(/Commercial deadlines depend on state law/)).toBeNull()
})

it('a covered product with no barrier shows no law notes', async () => {
  window.history.replaceState({}, '', '/?med=dovato&state=VA')
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, json: async () => catalog }))
  render(<MedicationMap />)
  const panel = (await screen.findByRole('heading', { name: 'Virginia (VA)', level: 3 }, { timeout: 30000 })).closest('section')!
  await within(panel).findByText('Aetna (commercial, Advanced Control Plan)')
  expect(within(panel).queryByTestId('pa-decision-deadline')).toBeNull()
  expect(within(panel).queryByTestId('pa-step-law')).toBeNull()
})

it('counts plans by outcome and payer type, and filters the state list by outcome', async () => {
  window.history.replaceState({}, '', `/?med=${encodeURIComponent(YEZTUGO)}`)
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, json: async () => catalog }))
  const user = userEvent.setup()
  render(<MedicationMap />)
  const table = await screen.findByRole('table', { name: /Plans by outcome and payer type/ }, { timeout: 30000 })
  const rows = within(table).getAllByRole('row')
  // header + Medicaid + Commercial (+ Medicare Part D when present) + All plans
  expect(within(rows[rows.length - 1]!).getByRole('rowheader')).toHaveTextContent(/All plans/)
  const all = within(rows[rows.length - 1]!).getAllByRole('cell').map((c) => Number(c.textContent))
  expect(all.reduce((a, b) => a + b, 0)).toBe(Number(/\((\d+)\)/.exec(within(rows[rows.length - 1]!).getByRole('rowheader').textContent!)![1]))
  expect(screen.getByText(/a national list used in 10 states is 10 plans/)).toBeVisible()
  // Filter: Virginia has PA plans for this product, so it stays under "Needs PA or step" and leaves "Not covered".
  await user.click(screen.getByRole('button', { name: /^Needs PA or step \(/ }))
  expect(screen.getByRole('button', { name: /^Needs PA or step \(/ })).toHaveAttribute('aria-pressed', 'true')
  expect(await screen.findByText(/states have at least one plan with this outcome: needs PA or step/)).toBeVisible()
  expect(screen.getByText(/\d+ of \d+ plans: needs PA or step/)).toBeVisible()
  await user.click(screen.getByRole('button', { name: /^All states \(/ }))
  expect(screen.getByRole('button', { name: /^All states \(/ })).toHaveAttribute('aria-pressed', 'true')
})

it('offers a state’s most-claimed Part D drugs as an entry point, only for drugs the catalog places on one product', async () => {
  window.history.replaceState({}, '', '/')
  const top = { year: 2024, source: 'test', states: { VA: [['Atorvastatin Calcium', 111, Object.keys(catalog).find((n) => /^Atorvastatin(?! \()/.test(n)) ?? null], ['Zzzzzmab Not A Drug', 5, null]] } }
  vi.stubGlobal('fetch', vi.fn(async (url: string) => ({ ok: true, json: async () => (String(url).includes('state-top-drugs') ? top : catalog) })))
  const user = userEvent.setup()
  render(<MedicationMap />)
  await user.selectOptions(await screen.findByRole('combobox', { name: /most-claimed Medicare Part D drugs/ }), 'VA')
  expect(await screen.findByRole('button', { name: /^Atorvastatin Calcium/ })).toBeVisible()
  // A drug with no catalog product is left out, not linked.
  expect(screen.queryByText(/Zzzzzmab/)).toBeNull()
})

it('names the plan’s pick under a PA cell, linked to By plan, and nothing under a covered cell', async () => {
  window.history.replaceState({}, '', `/?med=${encodeURIComponent(YEZTUGO)}&state=VA`)
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, json: async () => catalog }))
  render(<MedicationMap />)
  const panel = (await screen.findByRole('heading', { name: 'Virginia (VA)', level: 3 }, { timeout: 30000 })).closest('section')!
  const links = within(panel).getAllByRole('link', { name: /^Open this class in By plan\s*:\s*.+, Virginia$/ })
  expect(links[0]).toHaveAttribute('href', expect.stringMatching(/^\?guide=va-hiv&plan=[\w-]+&class=[\w-]+$/))
  // each link names its plan, so two links in one panel never read the same
  expect(new Set(links.map((l) => l.textContent)).size).toBe(links.length)
  for (const link of links) {
    const cell = link.closest('.med-cell')!
    expect(cell.querySelector('.med-status')!.className).toMatch(/--(pa|nonformulary|notListed)$/)
  }
})

it('lists no multi-state documents when only one state is loaded', async () => {
  window.history.replaceState({}, '', '/?med=dovato')
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, json: async () => catalog }))
  render(<MedicationMap />)
  await screen.findByRole('table', { name: /Plans by outcome/ }, { timeout: 30000 })
  expect(screen.queryByText(/National and multi-state lists/)).toBeNull()
})

it('lists the other products in the class on demand and opens one', async () => {
  window.history.replaceState({}, '', '/?med=dovato')
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, json: async () => catalog }))
  const user = userEvent.setup()
  render(<MedicationMap />)
  const summary = await screen.findByText('Others in this class', undefined, { timeout: 30000 })
  const block = summary.closest('details')!
  expect(within(block).queryByRole('button')).toBeNull()
  await user.click(summary)
  const table = await within(block).findByRole('table', { name: /other products in the class/ })
  expect(within(table).getAllByRole('rowheader')).toHaveLength(12)
  expect(within(table).getAllByRole('columnheader').map((h) => h.textContent)[0]).toBe('Product')
  const first = within(table).getAllByRole('button')[0]!
  expect(within(table).getAllByRole('cell')[0]).toHaveAccessibleName(/^.+, covered, no barrier: \d+ of \d+ plans$/)
  await user.click(within(block).getByRole('button', { name: /^Show all \d+/ }))
  expect(within(block).getAllByRole('rowheader').length).toBeGreaterThan(12)
  const name = first.textContent!
  await user.click(first)
  expect(screen.getByRole('combobox', { name: 'Medication' })).toHaveValue(name)
})

it('downloads the plan table as a CSV file named for the product', async () => {
  window.history.replaceState({}, '', '/?med=dovato')
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, json: async () => catalog }))
  const create = vi.fn((_: Blob) => 'blob:csv')
  Object.assign(URL, { createObjectURL: create, revokeObjectURL: vi.fn() })
  let name = ''
  const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
    name = this.download
  })
  const user = userEvent.setup()
  render(<MedicationMap />)
  await user.click(await screen.findByRole('button', { name: 'Download CSV' }, { timeout: 30000 }))
  expect(name).toMatch(/^firstpassrx-dovato-dolutegravir-lamivudine-.+\.csv$/)
  expect(create.mock.calls[0]![0].type).toContain('text/csv')
  expect(document.querySelector('a[download]')).toBeNull()
  click.mockRestore()
})
