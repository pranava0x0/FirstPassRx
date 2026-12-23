import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { act, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import catalog from '../data/generated/medications.json'
import App from '../App'
import { resetPrescriberCache } from '../lib/prescriber'
import { StateView } from './StateView'

vi.setConfig({ testTimeout: 60000 })
const WAIT = { timeout: 30000 }
const fixture = vi.hoisted(() => ({ fail: false, mixed: false, lawFails: false, hold: null as null | Promise<void> }))

vi.mock('../lib/paRules', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../lib/paRules')>()
  return { ...actual, loadPaStateRules: () => (fixture.lawFails ? Promise.reject(new Error('offline')) : actual.loadPaStateRules()) }
})

// Three guides are enough for the component; stateView.test.ts builds every state from the real data.
vi.mock('../lib/formulary', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../lib/formulary')>()
  const keep = ['ma-inhalers', 'va-hiv', 'va-lipids', 'la-hiv']
  return {
    ...actual,
    guideOptions: actual.guideOptions.filter((g) => keep.includes(g.id)),
    loadGuideView: async (id: string) => {
      if (fixture.fail) throw new Error('offline')
      if (id.startsWith('va-')) await fixture.hold
      const guide = await actual.loadGuideView(id)
      if (!fixture.mixed || id !== 'va-lipids') return guide
      // The first plan's lipid classes, one of each kind: PA on the pick, no agent listed, illustrative only.
      const payerId = guide.payers[0]!.id
      const over = [
        { preferredRestriction: 'PA required', preferredPaRequired: true, noCoveredAgent: undefined },
        { preferredRestriction: 'No agent is listed', noCoveredAgent: true, boglActive: false },
        { verification: 'example' as const },
      ]
      let n = 0
      return actual.buildGuideView({ ...guide, records: guide.records.map((r) => (r.payerId === payerId ? { ...r, ...over[n++ % 3] } : r)) })
    },
  }
})

const top = { year: 2024, source: 'test', states: { VA: [['Atorvastatin Calcium', 1234, 'Atorvastatin'], ['Zzzzzmab', 5, null]] } }

beforeEach(() => {
  window.localStorage.clear()
  window.sessionStorage.clear()
  resetPrescriberCache()
  Object.assign(fixture, { fail: false, mixed: false, lawFails: false, hold: null })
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
  // Virginia's exchange and employer plans share the state rules: shown once, with what differs beneath.
  expect(within(law).getByRole('heading', { name: 'Commercial plans (state-regulated)' })).toBeVisible()
  expect(within(law).getAllByTestId('pa-step-law')).toHaveLength(1)
  expect(within(law).getByText(/formulary exception requests/)).toBeVisible()
  expect(within(law).getByText(/Self-funded employer plans follow/)).toBeVisible()
  // no verified gold-card or form entry for Virginia: nothing is said about either
  expect(within(law).queryByText(/gold.card|standard PA form/i)).toBeNull()
})

it('counts PA, no agent listed and unconfirmed apart', async () => {
  fixture.mixed = true
  window.history.replaceState({}, '', '/?view=state&st=VA')
  render(<StateView onOpenDrug={() => {}} />)
  const plans = (await screen.findByRole('heading', { name: /^Plans in our data/ }, WAIT)).closest('section')!
  const { loadGuideView } = await import('../lib/formulary')
  const guide = await loadGuideView('va-lipids')
  const total = guide.activeClasses.length + (await loadGuideView('va-hiv')).activeClasses.length
  const row = within(plans).getByText(guide.payers[0]!.name).closest('li')!
  expect(guide.activeClasses.length).toBe(3)
  expect(row).toHaveTextContent(new RegExp(`! PA or step on the pick in 1 of ${total}`))
  expect(row).toHaveTextContent(/– No agent listed in 1/)
  expect(row).toHaveTextContent(/\? Unconfirmed in 1/)
  expect(row).toHaveTextContent(new RegExp(`No barrier on the pick in ${total - 3} of ${total} classes`))
  expect(plans).not.toHaveTextContent(/no covered agent|not covered| in 0\b/i)
})

it('says which of the state’s plans a condition leaves out, and never "every plan" there', async () => {
  window.history.replaceState({}, '', '/?view=state&st=VA&topic=lipids')
  const user = userEvent.setup()
  render(<StateView onOpenDrug={() => {}} />)
  // Virginia has nine plans in our data; the lipid guide holds eight.
  expect(await screen.findByTestId('plans-not-read', undefined, WAIT)).toHaveTextContent(/^We have not read Aetna .* for this condition\.$/)
  const lines = () => [...document.querySelectorAll('.state-summary')].map((p) => p.textContent)
  expect(lines().length).toBeGreaterThan(0)
  for (const l of lines()) {
    expect(l).toMatch(/8 plans we have read for this condition/)
    expect(l).not.toMatch(/every plan/i)
  }
  await user.selectOptions(screen.getByRole('combobox', { name: 'Condition' }), 'hiv')
  expect(screen.queryByTestId('plans-not-read')).toBeNull()
  for (const l of lines()) expect(l).not.toMatch(/we have read/)
})

it('ignores a slow state’s guides after another state is chosen', async () => {
  let release!: () => void
  fixture.hold = new Promise<void>((r) => (release = r))
  window.history.replaceState({}, '', '/?view=state&st=VA')
  const user = userEvent.setup()
  render(<StateView onOpenDrug={() => {}} />)
  await user.selectOptions(screen.getByRole('combobox', { name: 'State' }), 'LA')
  await screen.findByText(/These are the Louisiana plans/, undefined, WAIT)
  await act(async () => {
    release()
    await fixture.hold
    await new Promise((r) => setTimeout(r, 0))
  })
  expect(screen.getByText(/These are the Louisiana plans/)).toBeVisible()
  expect(screen.queryByText(/These are the Virginia plans/)).toBeNull()
  expect(params().get('st')).toBe('LA')
})

it('offers Retry when the law file fails, and keeps the rest of the page', async () => {
  fixture.lawFails = true
  window.history.replaceState({}, '', '/?view=state&st=VA')
  const user = userEvent.setup()
  render(<StateView onOpenDrug={() => {}} />)
  const alert = await screen.findByRole('alert', undefined, WAIT)
  expect(alert).toHaveTextContent('The law file could not load.')
  expect(screen.getByRole('heading', { name: 'What each plan prefers' })).toBeVisible()
  fixture.lawFails = false
  await user.click(within(alert).getByRole('button', { name: 'Retry' }))
  expect((await screen.findAllByTestId('pa-decision-deadline', undefined, WAIT)).length).toBeGreaterThan(0)
  expect(screen.queryByRole('alert')).toBeNull()
})

it('jumps to each section, in page order, and moves focus to its heading', async () => {
  window.history.replaceState({}, '', '/?view=state&st=VA')
  const user = userEvent.setup()
  render(<StateView onOpenDrug={() => {}} />)
  const nav = await screen.findByRole('navigation', { name: 'On this page' }, WAIT)
  await within(nav).findByRole('link', { name: 'Top drugs' }, WAIT)
  const ids = within(nav).getAllByRole('link').map((a) => a.getAttribute('href')!.slice(1))
  expect(ids).toEqual(['state-plans-h', 'state-prefers-h', 'state-law-h', 'state-top-h'])
  expect([...document.querySelectorAll('.state-block h3')].map((h) => h.id)).toEqual(ids)
  await user.click(within(nav).getByRole('link', { name: 'PA law' }))
  expect(document.getElementById('state-law-h')).toHaveFocus()
  expect(window.location.hash).toBe('')
})

it('shows a verified gold-card law and standard form with citations, and what they do not cover', async () => {
  window.history.replaceState({}, '', '/?view=state&st=LA')
  render(<StateView onOpenDrug={() => {}} />)
  const gold = await screen.findByTestId('gold-card', undefined, WAIT)
  expect(gold).toHaveTextContent(/Does not cover prescription drugs/)
  expect(within(gold).getByRole('link', { name: /22:1020\.61/ })).toHaveAttribute('href', expect.stringMatching(/^https:/))
  const form = screen.getByTestId('uniform-form')
  expect(form).toHaveTextContent(/Single uniform prescription drug prior authorization form/)
  expect(within(form).getAllByRole('link')).toHaveLength(1) // the citation: no form URL on file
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

it('shows one compact row per plan, with tier and link behind it', async () => {
  window.history.replaceState({}, '', '/?view=state&st=VA&topic=lipids')
  const user = userEvent.setup()
  render(<StateView onOpenDrug={() => {}} />)
  await screen.findByRole('combobox', { name: 'Condition' }, WAIT)
  const rows = [...document.querySelectorAll<HTMLDetailsElement>('details.state-row')]
  expect(rows.length).toBeGreaterThan(8)
  const row = rows[0]!
  expect(row.open).toBe(false)
  // the summary carries plan, pick and status; tier and the link wait behind it
  const summary = row.querySelector('summary')!
  expect(summary).toHaveTextContent(/No barrier|PA or step|Not covered|No agent|Unconfirmed|No confirmed record/)
  expect(summary).not.toHaveTextContent(/Tier:|Open in By plan/)
  expect(within(row).getByText(/Tier:/)).not.toBeVisible()
  await user.click(summary)
  expect(row.open).toBe(true)
  expect(within(row).getByText(/Tier:/)).toBeVisible()
  expect(within(row).getByRole('link', { name: /^Open in By plan/ })).toBeVisible()
})

it('says how many guides are loading, then offers Retry when one fails', async () => {
  vi.spyOn(console, 'error').mockImplementation(() => {})
  fixture.fail = true
  window.history.replaceState({}, '', '/?view=state&st=VA')
  const user = userEvent.setup()
  render(<StateView onOpenDrug={() => {}} />)
  expect(screen.getByText('Loading 2 guides…')).toBeVisible()
  expect(await screen.findByRole('alert', undefined, WAIT)).toHaveTextContent('Some Virginia guides could not load.')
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

it('opens from the deep link in the app, and a top drug switches to Across states, and Back returns', async () => {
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
  act(() => window.history.back())
  expect(await screen.findByRole('combobox', { name: 'Condition' }, WAIT)).toHaveValue('hiv')
  expect(screen.getByRole('button', { name: 'By state' })).toHaveAttribute('aria-pressed', 'true')
  expect(screen.getByRole('combobox', { name: 'State' })).toHaveValue('VA')
  expect(params().toString()).toBe('view=state&st=VA&topic=hiv')
  act(() => window.history.forward())
  expect(await screen.findByRole('heading', { name: 'Virginia (VA)', level: 3 }, WAIT)).toBeVisible()
  expect(params().get('med')).toBe('Atorvastatin')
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

