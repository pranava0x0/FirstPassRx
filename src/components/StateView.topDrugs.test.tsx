import { afterEach, expect, it, vi } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { StateView } from './StateView'

// Its own file: the top-drug list is cached for the page once it loads, so the failure has to come first.
vi.setConfig({ testTimeout: 60000 })
const WAIT = { timeout: 30000 }

vi.mock('../lib/formulary', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../lib/formulary')>()
  return { ...actual, guideOptions: actual.guideOptions.filter((g) => ['va-lipids', 'la-hiv'].includes(g.id)) }
})

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  window.history.replaceState({}, '', '/')
})

it('keeps the top-drug section through a failure, a retry and a state with no data', async () => {
  vi.spyOn(console, 'error').mockImplementation(() => {})
  const fetched = vi.fn().mockResolvedValueOnce({ ok: false, status: 404 })
  fetched.mockResolvedValue({ ok: true, json: async () => ({ year: 2024, source: 'test', states: { VA: [['Atorvastatin Calcium', 1234, 'Atorvastatin']] } }) })
  vi.stubGlobal('fetch', fetched)
  window.history.replaceState({}, '', '/?view=state&st=VA')
  const user = userEvent.setup()
  render(<StateView onOpenDrug={() => {}} />)
  const section = (await screen.findByRole('heading', { name: 'Most-claimed Part D drugs in Virginia' }, WAIT)).closest('section')!
  expect(await within(section).findByRole('alert', undefined, WAIT)).toHaveTextContent('The top-drug list could not load.')
  expect(screen.getByRole('link', { name: 'Top drugs' })).toBeVisible()
  await user.click(within(section).getByRole('button', { name: 'Retry' }))
  expect(await within(section).findByRole('button', { name: /^Atorvastatin Calcium/ }, WAIT)).toBeVisible()
  expect(within(section).queryByRole('alert')).toBeNull()
  expect(fetched).toHaveBeenCalledTimes(2)
  await user.selectOptions(screen.getByRole('combobox', { name: 'State' }), 'LA')
  expect(await screen.findByText('No top-drug data for Louisiana.', undefined, WAIT)).toBeVisible()
})
