import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import catalog from '../data/generated/medications.json'
import App from '../App'
import { resetPrescriberCache } from '../lib/prescriber'
import { StateView, summaryLine } from './StateView'

vi.setConfig({ testTimeout: 60000 })
const WAIT = { timeout: 30000 }
const fixture = vi.hoisted(() => ({ fail: false }))

// Three guides are enough for the component; stateView.test.ts builds every state from the real data.
vi.mock('../lib/formulary', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../lib/formulary')>()
  const keep = ['ma-inhalers', 'va-hiv', 'va-lipids', 'oh-hiv']
  return {
    ...actual,
    guideOptions: actual.guideOptions.filter((g) => keep.includes(g.id)),
    loadGuideView: (id: string) => (fixture.fail ? Promise.reject(new Error('offline')) : actual.loadGuideView(id)),
  }
})

const top = { year: 2024, source: 'test', states: { VA: [['Atorvastatin Calcium', 1234, 'Atorvastatin'], ['Zzzzzmab', 5, null]] } }

beforeEach(() => {
  window.localStorage.clear()
  window.sessionStorage.clear()
  resetPrescriberCache()
  fixture.fail = false
  window.history.replaceState({}, '', '/')
  vi.stubGlobal('fetch', vi.fn(async (url: string) => ({ ok: true, json: async () => (String(url).includes('state-top-drugs') ? top : catalog) })))
})
afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

const params = () => new URLSearchParams(window.location.search)

it('asks for a state, then shows its plans, law and picks', async () => {
  const user = userEvent.setup()
  render(<StateView onOpenDrug={() => {}} />)
  expect(screen.getByText(/Choose a state to see its plans/)).toBeVisible()
  await user.selectOptions(screen.getByRole('combobox', { name: 'State' }), 'VA')
  const plans = (await screen.findByRole('heading', { name: /^Plans in our data \(\d+\)$/ }, WAIT)).closest('section')!
  expect(within(plans).getAllByText(/^Read \d{4}-\d{2}-\d{2}$/).length).toBeGreaterThanOrEqual(9)
  for (const a of within(plans).getAllByRole('link', { name: /^Formulary document for / })) expect(a).toHaveAttribute('href', expect.stringMatching(/^https?:/))
  const law = screen.getByRole('heading', { name: 'Prior authorization law' }).closest('section')!
  expect((await within(law).findAllByTestId('pa-decision-deadline', undefined, WAIT)).length).toBeGreaterThan(0)
  // the worksheet's instruction has no place here
  expect(within(law).queryByText(/drugs-tried rows/)).toBeNull()
  expect(params().get('view')).toBe('state')
  expect(params().get('st')).toBe('VA')
})

it('changes condition, keeps it in the URL, and links each plan to its cell', async () => {
  window.history.replaceState({}, '', '/?view=state&st=va&topic=hiv')
  const user = userEvent.setup()
  render(<StateView onOpenDrug={() => {}} />)
  const topic = await screen.findByRole('combobox', { name: 'Condition' }, WAIT)
  expect(topic).toHaveValue('hiv')
  expect(params().get('st')).toBe('VA')
  await user.selectOptions(topic, 'lipids')
  expect(params().get('topic')).toBe('lipids')
  const links = screen.getAllByRole('link', { name: /^Open in By plan\s*: / })
  const href = new URLSearchParams(links[0]!.getAttribute('href')!)
  expect(href.get('guide')).toBe('va-lipids')
  expect(href.get('plan')).toBeTruthy()
  expect(href.get('class')).toBeTruthy()
})

it('says how many guides are loading, then offers Retry when one fails', async () => {
  vi.spyOn(console, 'error').mockImplementation(() => {})
  fixture.fail = true
  window.history.replaceState({}, '', '/?view=state&st=VA')
  const user = userEvent.setup()
  render(<StateView onOpenDrug={() => {}} />)
  expect(screen.getByText('Loading 2 guides…')).toBeVisible()
  expect(await screen.findByRole('alert')).toHaveTextContent('Some Virginia guides could not load.')
  fixture.fail = false
  await user.click(screen.getByRole('button', { name: 'Retry' }))
  expect(await screen.findByRole('heading', { name: /^Plans in our data/ }, WAIT)).toBeVisible()
  expect(screen.queryByRole('alert')).toBeNull()
})

it('says so when a link names a state we do not hold', () => {
  window.history.replaceState({}, '', '/?view=state&st=ZZ')
  render(<StateView onOpenDrug={() => {}} />)
  expect(screen.getByText(/We hold no plans for “ZZ”/)).toBeVisible()
})

it('opens from the deep link in the app, and a top drug switches to Across states', async () => {
  window.history.replaceState({}, '', '/?view=state&st=VA&topic=hiv')
  const user = userEvent.setup()
  render(<App />)
  expect(screen.getByRole('button', { name: 'By state' })).toHaveAttribute('aria-pressed', 'true')
  const drug = await screen.findByRole('button', { name: /^Atorvastatin Calcium\s*No barrier on \d+ of \d+ plans.* · 1,234 claims/ }, WAIT)
  expect(screen.queryByText(/Zzzzzmab/)).toBeNull()
  await user.click(drug)
  expect(screen.getByRole('button', { name: 'Across states' })).toHaveAttribute('aria-pressed', 'true')
  expect(await screen.findByRole('heading', { name: 'Virginia (VA)', level: 3 }, WAIT)).toBeVisible()
  expect(params().get('med')).toBe('Atorvastatin')
  expect(params().get('state')).toBe('VA')
  for (const k of ['view', 'st', 'topic', 'guide']) expect(params().has(k)).toBe(false)
})

it('swaps the URL params with the lane', async () => {
  const user = userEvent.setup()
  render(<App />)
  await waitFor(() => expect(params().get('guide')).toBe('ma-inhalers'))
  await user.click(screen.getByRole('button', { name: 'By state' }))
  expect(params().toString()).toBe('view=state')
  await user.click(screen.getByRole('button', { name: 'By plan' }))
  await waitFor(() => expect(params().get('guide')).toBe('ma-inhalers'))
  expect(params().has('view')).toBe(false)
})

it('words each summary, and says "Same pick" only for a barrier-free one', () => {
  const s = { product: 'X', picks: 1, noPick: 0, clearPlans: 3, clears: [] as string[] }
  expect(summaryLine({ ...s, kind: 'same' }, 3)).toBe('Same pick on every plan: X.')
  expect(summaryLine({ ...s, kind: 'sameBarrier', clearPlans: 2, clears: ['Y'] }, 3)).toBe('Every plan picks X, with no barrier on 2 of 3. Clears every plan without PA: Y.')
  expect(summaryLine({ ...s, kind: 'differ', product: null, picks: 2, noPick: 1 }, 3)).toBe('Plans differ: 2 distinct picks; 1 plan names none.')
  expect(summaryLine({ ...s, kind: 'none', product: null, picks: 0 }, 3)).toBe('No plan names a pick in this class.')
})
