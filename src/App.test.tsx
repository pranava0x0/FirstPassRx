import { describe, it, expect, beforeEach, vi } from 'vitest'
// Full-app renders run slowly while 16 other test files share the CPU (504 guides as of
// 2026-11-21); each passes in under 5 s alone, but a different one hit the default 5 s cap per run.
vi.setConfig({ testTimeout: 60000 })
import { render, screen, within, fireEvent, waitFor, act } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { StrictMode } from 'react'
import App from './App'
import { resetPrescriberCache } from './lib/prescriber'
import * as formulary from './lib/formulary'

/** The preferred-agent name is the level-3 heading in the recommendation hero box. */
function agentHeading() {
  return within(screen.getByRole('tabpanel')).getByRole('heading', { level: 3 })
}

/**
 * State + prescription type are two independent controls now — set both to reach a guide.
 * Guide chunks are lazy-loaded, and a state can already have a guide for the *current* topic
 * (e.g. a state with several topics), so the state click alone can trigger an intermediate async
 * guide swap before the topic click ever happens. `Controls` disables every state/topic tab while
 * a guide is loading (`disabled={loadingGuideId !== null}`) to prevent exactly the race this would
 * otherwise create -- so clicking the topic tab too soon (while still disabled from the state
 * click's own load) silently no-ops. Real users never hit this (a lazy-loaded JSON chunk resolves
 * in a few ms, far faster than a human's next click); wait for the tab to be enabled again before
 * clicking it, the same way a real user's click would simply land after the button re-enables.
 */
async function switchGuide(user: ReturnType<typeof userEvent.setup>, stateName: RegExp, topicName: RegExp) {
  const stateSelect = screen.getByLabelText(/^State$/) as HTMLSelectElement
  const stateOpt = [...stateSelect.options].find((o) => stateName.test(o.textContent ?? ''))!
  await user.selectOptions(stateSelect, stateOpt.value)
  // Guide chunks load lazily; under full-suite load (504 guides) this has taken over 5 s.
  await waitFor(() => expect(screen.getByLabelText(/^Condition$/)).toBeEnabled(), { timeout: 30000 })
  const topicSelect = screen.getByLabelText(/^Condition$/) as HTMLSelectElement
  const topicOpt = [...topicSelect.options].find((o) => topicName.test(o.textContent ?? ''))!
  await user.selectOptions(topicSelect, topicOpt.value)
  await waitFor(() => {
    expect(topicSelect.value).toBe(topicOpt.value)
    expect(screen.queryByText(/^Loading$/)).not.toBeInTheDocument()
  }, { timeout: 30000 })
}

/** Selected option text of a labelled select. */
function selectedText(label: RegExp) {
  const el = screen.getByLabelText(label) as HTMLSelectElement
  return el.options[el.selectedIndex]?.textContent ?? ''
}

describe('FirstPassRx app', () => {
  beforeEach(() => {
    window.localStorage.clear()
    window.sessionStorage.clear()
    resetPrescriberCache()
    window.history.replaceState({}, '', '/')
  })
  it('does not write a late guide selection into another view after unmount', async () => {
    let finish!: (guide: formulary.GuideView) => void
    const pending = new Promise<formulary.GuideView>((resolve) => { finish = resolve })
    const load = vi.spyOn(formulary, 'loadGuideView').mockReturnValue(pending)
    try {
      const { unmount } = render(<App />)
      fireEvent.change(screen.getByLabelText(/^State$/), { target: { value: 'TX' } })
      expect(load).toHaveBeenCalledWith('tx-inhalers')
      unmount()
      window.history.replaceState({}, '', '/?guide=ma-inhalers&class=icslaba')
      await act(async () => { finish(formulary.getDefaultGuideView()); await pending })
      expect(window.location.search).toBe('?guide=ma-inhalers&class=icslaba')
    } finally {
      load.mockRestore()
    }
  })
  it('returning to the loaded guide cancels a pending guide selection', async () => {
    const other = await formulary.loadGuideView('tx-inhalers')
    let finish!: (guide: formulary.GuideView) => void
    const pending = new Promise<formulary.GuideView>((resolve) => { finish = resolve })
    const load = vi.spyOn(formulary, 'loadGuideView').mockReturnValue(pending)
    try {
      render(<App />)
      fireEvent.change(screen.getByLabelText(/^State$/), { target: { value: 'TX' } })
      expect(load).toHaveBeenCalledWith('tx-inhalers')
      fireEvent.change(screen.getByLabelText(/^State$/), { target: { value: 'MA' } })
      expect(screen.getByLabelText(/^State$/)).toBeEnabled()
      await act(async () => { finish(other); await pending })
      expect(screen.getByLabelText(/^State$/)).toHaveValue('MA')
      expect(window.location.search).toContain('guide=ma-inhalers')
      expect(screen.queryByText(/^Loading$/)).not.toBeInTheDocument()
    } finally {
      load.mockRestore()
    }
  })
  it('renders the masthead and the persistent reference-only disclaimer', () => {
    render(<App />)
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('FirstPassRx')
    expect(screen.getByRole('note', { name: /data disclaimer/i })).toBeInTheDocument()
  })

  it('defaults to MassHealth SABA and shows the verified BOGL brand-required warning', () => {
    render(<App />)
    expect(agentHeading()).toHaveTextContent('Ventolin HFA')
    expect(screen.getByText(/Ask for the brand name/i)).toBeInTheDocument()
    // Coverage workflow stays explicit without exposing unsourced clinical dosing.
    const doctorLi = screen.getByText(/Doctor:/i).closest('li')
    expect(doctorLi).toHaveTextContent(/write Ventolin HFA on the prescription, not generic albuterol/i)
    expect(screen.getByText(/Patient:/i).closest('li')).toHaveTextContent(/exact benefit product/i)

    expect(screen.queryByText(/generic OK/i)).not.toBeInTheDocument()
    expect(screen.queryByText(/Q4-6H PRN/i)).not.toBeInTheDocument()
    expect(screen.queryByText(/90 micrograms per puff/i)).not.toBeInTheDocument()
  })

  it('does not render clinical dosing or paste-ready prescription text', () => {
    render(<App />)
    expect(screen.queryByText(/Prescription text for clinician/i)).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /copy sig/i })).not.toBeInTheDocument()
    expect(screen.queryByText(/Usual use:/i)).not.toBeInTheDocument()
  })

  it('switches to a non-BOGL product and keeps the result coverage-only', () => {
    render(<App />)
    fireEvent.change(screen.getByLabelText(/select insurance plan/i), {
      target: { value: 'bcbsma' },
    })
    expect(screen.queryByText(/Use brand name/i)).not.toBeInTheDocument()
    expect(screen.getByText(/a generic is fine/i)).toBeInTheDocument()
    expect(document.querySelector('.recommendation-label')).toHaveTextContent(/Preferred option/i)
  })

  it('lists reject drugs with reasons and disables the biologics tab', async () => {
    const user = userEvent.setup()
    render(<App />)
    expect(screen.getByRole('heading', { level: 5, name: /Levalbuterol \(Xopenex HFA\)/ })).toBeInTheDocument()
    expect(document.querySelector('.pa-summary')).toHaveTextContent(/Coverage barriers:.*Levalbuterol/)
    expect(screen.getAllByText(/PA Required/i).length).toBeGreaterThan(0)
    const biologics = screen.getByRole('tab', { name: /biologics/i })
    expect(biologics).toHaveAttribute('aria-disabled', 'true')
    await user.click(biologics)
    expect(agentHeading()).toHaveTextContent('Ventolin HFA')
  })

  it('drafts and copies a pre-filled PA appeal letter for a rejected drug', async () => {
    const user = userEvent.setup()
    const writeText = vi.fn().mockResolvedValue(undefined)
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true })
    render(<App />)

    const rejectCard = screen.getByRole('heading', { level: 5, name: /Levalbuterol \(Xopenex HFA\)/ }).closest('.rx-option-card')
    expect(rejectCard).not.toBeNull()
    const within_ = within(rejectCard as HTMLElement)
    await user.click(within_.getByRole('button', { name: /draft appeal letter/i }))

    const letter = () => rejectCard!.querySelector('.appeal-panel .pa-builder__letter')?.textContent ?? ''
    expect(letter()).toContain('Levalbuterol (Xopenex HFA)')
    expect(letter()).toContain('MassHealth')
    // Prescriber-voiced by default: quotes the denial once pasted, never the app's own note.
    expect(letter()).toContain('[Copy the denial reason exactly as the notice words it]')
    await user.type(within_.getByLabelText(/Denial reason, exactly/), 'Non-preferred; step therapy not met')
    expect(letter()).toContain(`The plan's stated reason: "Non-preferred; step therapy not met"`)
    expect(within_.getByText('Peer-to-peer talking points')).toBeInTheDocument()
    await user.click(within_.getByRole('radio', { name: 'From the patient' }))
    expect(letter()).toContain('My name is [Patient Name]')
    // Editing freezes the text until the prescriber rebuilds it from the form.
    await user.click(within_.getByRole('button', { name: 'Edit text' }))
    const box = within_.getByRole('textbox', { name: /editable appeal letter/i }) as HTMLTextAreaElement
    await user.type(box, ' EXTRA')
    expect(box.value).toMatch(/ EXTRA$/)

    await user.click(within_.getByRole('button', { name: /copy (appeal letter|incomplete draft)/i }))
    expect(writeText).toHaveBeenCalledWith(expect.stringContaining('Levalbuterol (Xopenex HFA)'))
  })

  it('regenerates an open appeal letter when the payer changes for the same-named barrier drug', async () => {
    // Regression test: "estropipate oral tablet" is a PA barrier under both Priority Partners and
    // Medicare Part D in the MD menopause guide -- same row.drug at the same list position, so
    // AppealAction's component instance is reused across the payer switch (React keys by
    // row.drug, not by payer). A useState lazy initializer would keep showing the old payer's
    // letter here; this asserts it rebuilds instead.
    const user = userEvent.setup()
    render(<App />)
    await switchGuide(user, /Maryland/i, /Menopause HT/i)
    await screen.findByRole('tab', { name: /Estrogen pill/i }, { timeout: 30000 })
    fireEvent.change(screen.getByLabelText(/select insurance plan/i), { target: { value: 'priority-partners' } })
    await user.click(screen.getByRole('tab', { name: /Estrogen pill/i }))

    const card = screen.getByRole('heading', { level: 5, name: /estropipate oral tablet/i }).closest(
      '.rx-option-card',
    ) as HTMLElement
    await user.click(within(card).getByRole('button', { name: /draft appeal letter/i }))
    const letterOf = (el: HTMLElement) => el.querySelector('.appeal-panel .pa-builder__letter')?.textContent ?? ''
    expect(letterOf(card)).toContain('Priority Partners')
    // An edited letter must not follow the user to another plan (Codex, PR #47).
    await user.click(within(card).getByRole('button', { name: 'Edit text' }))
    await user.type(within(card).getByLabelText(/Editable appeal letter/), ' TEST ONLY edit')
    await user.click(within(card).getByRole('button', { name: 'Done editing' }))
    expect(letterOf(card)).toContain('TEST ONLY edit')
    // ...but it survives hiding and reopening the panel on the same plan.
    await user.click(within(card).getByRole('button', { name: /hide appeal letter/i }))
    await user.click(within(card).getByRole('button', { name: /draft appeal letter/i }))
    expect(letterOf(card)).toContain('TEST ONLY edit')

    fireEvent.change(screen.getByLabelText(/select insurance plan/i), { target: { value: 'medicare-partd' } })
    await user.click(screen.getByRole('tab', { name: /Estrogen pill/i }))

    const sameCard = screen.getByRole('heading', { level: 5, name: /estropipate oral tablet/i }).closest(
      '.rx-option-card',
    ) as HTMLElement
    expect(letterOf(sameCard)).toContain('Medicare Part D')
    expect(letterOf(sameCard)).not.toContain('Priority Partners')
    expect(letterOf(sameCard)).not.toContain('TEST ONLY edit')
  })

  it('changes the preferred agent when the class tab changes', async () => {
    const user = userEvent.setup()
    render(<App />)
    await user.click(screen.getByRole('tab', { name: /Daily combo controller/ }))
    expect(agentHeading()).toHaveTextContent('Symbicort')
  })

  it('shows source citations with working links in the appendix', () => {
    render(<App />)
    const panel = screen.getByRole('tabpanel')
    const sources = within(panel).getByRole('region', { name: /sources/i })
    const links = within(sources).getAllByRole('link')
    expect(links.length).toBeGreaterThan(0)
    expect(links[0]).toHaveAttribute('href', expect.stringMatching(/^https?:\/\//))
  })

  it('prescribing options render as a table: recommended row + also-covered alternatives + rejects', async () => {
    const user = userEvent.setup()
    render(<App />)
    await user.click(screen.getByRole('tab', { name: /Daily combo controller/ }))
    const panel = screen.getByRole('tabpanel')
    // the options table — recommended pick + the also-covered combos
    expect(within(panel).getByRole('heading', { name: '4. Preferred option' })).toBeInTheDocument()
    const options = within(panel).getByRole('region', { name: /prescribing options/i })
    expect(within(options).getByText(/Advair Diskus/)).toBeInTheDocument()
    expect(within(options).getByText(/Breo Ellipta/)).toBeInTheDocument()
    expect(within(options).getAllByRole('link', { name: /GoodRx/i }).length).toBeGreaterThan(0)
    // rejects/barriers sit inside the same options table
    expect(within(options).getByText(/AirDuo RespiClick/)).toBeInTheDocument()
  })

  it('opens a plain-language glossary definition on tap', async () => {
    const user = userEvent.setup()
    render(<App />)
    await user.click(screen.getByRole('button', { name: /brand-over-generic rule/i }))
    expect(screen.getByRole('tooltip')).toHaveTextContent(/brand/i)
  })

  it('toggles to the Maryland menopause guide: new region, plans, classes, and agent', async () => {
    const user = userEvent.setup()
    render(<App />)
    // Default guide is MA inhalers.
    expect(selectedText(/^Condition$/)).toMatch(/Inhalers/i)
    expect(agentHeading()).toHaveTextContent('Ventolin HFA')

    await switchGuide(user, /Maryland/i, /Menopause HT/i)

    // Masthead, class legend, plan list, and the result all swap to the menopause guide.
    expect(selectedText(/^Condition$/)).toMatch(/Menopause HT/i)
    expect(await screen.findByText(/Prescription type/i, { selector: 'h2' }, { timeout: 30000 })).toBeInTheDocument()
    expect(screen.getByRole('option', { name: /Maryland Medicaid/i })).toBeInTheDocument()
    expect(agentHeading()).toHaveTextContent(/Estradiol/i)
    // Inhaler-specific plans are gone.
    expect(screen.queryByRole('option', { name: 'MassHealth' })).not.toBeInTheDocument()
  })

  it('loads a non-default guide directly from the URL', async () => {
    window.history.replaceState({}, '', '/?guide=va-diabetes')
    render(<App />)
    // The shared link must survive the first render, before the linked guide has loaded.
    expect(window.location.search).toBe('?guide=va-diabetes')
    expect(await screen.findByRole('option', { name: /Virginia Medicaid/i })).toBeInTheDocument()
    expect(selectedText(/^State$/)).toMatch(/Virginia/i)
    expect(selectedText(/^Condition$/)).toMatch(/^Diabetes$/i)
  })

  // The "Not covered yet" empty state (App.tsx's `!activeGuideId` branch) is real defensive code,
  // but as of 2026-07-07 the 5-state x 5-topic grid (MA/MD/NY/VA/IL) is fully filled -- every
  // combination the state/topic tabs can select maps to a real guide, so there's no reachable
  // state/topic pair left to exercise this branch through the picker. Re-add a test for it once a
  // 6th state or a 6th topic ships with partial coverage (see backlog.md).

  it('names the exact benefit product instead of implying carrier-wide coverage', async () => {
    const user = userEvent.setup()
    render(<App />)
    await switchGuide(user, /Maryland/i, /Menopause HT/i)
    fireEvent.change(screen.getByLabelText(/select insurance plan/i), { target: { value: 'uhc-md' } })
    expect(screen.getByRole('option', { name: /UnitedHealthcare 2026 Commercial PDL/i })).toBeInTheDocument()
    expect(screen.getByText(/Preferred option/i)).toBeInTheDocument()
    expect(screen.getByText(/Commercial PDL Jan 2026/i)).toBeInTheDocument()
  })

  it('cites the source inline and shows in-plan + cash cost in the options table', () => {
    render(<App />)
    const panel = screen.getByRole('tabpanel')
    // the answer cites its source inline (provenance line links to the formulary; the appendix
    // citation links to the same source, so there's more than one)
    const cite = within(panel).getAllByRole('link', { name: /MassHealth Drug List/i })
    expect(cite[0]).toHaveAttribute('href', expect.stringMatching(/^https?:\/\//))
    // cost shows as columns: in-plan and cash
    expect(within(panel).getByText(/In plan:/i)).toBeInTheDocument()
    // cash links per option — GoodRx and Cost Plus Drugs
    const goodrx = within(panel).getAllByRole('link', { name: /GoodRx/i })
    expect(goodrx.length).toBeGreaterThan(0)
    expect(goodrx[0]).toHaveAttribute('href', expect.stringContaining('goodrx.com'))
    const costPlus = within(panel).getAllByRole('link', { name: /Cost\+/i })
    expect(costPlus.length).toBeGreaterThan(0)
    costPlus.forEach((link) => {
      expect(link).toHaveAttribute('href', expect.stringMatching(/costplusdrugs\.com\/medications\/.+\/$/))
      expect(link).not.toHaveAttribute('href', 'https://www.costplusdrugs.com/medications/')
    })
    // coverage panels carry their own source link
    expect(within(panel).getAllByRole('link', { name: /source/i }).length).toBeGreaterThan(0)
  })

  it('surfaces the source-confidence state inline (verified vs partial)', async () => {
    const user = userEvent.setup()
    render(<App />)
    expect(screen.getByText(/Verified against the official/i)).toBeInTheDocument()
    await switchGuide(user, /Maryland/i, /Menopause HT/i)
    expect(screen.getByText(/Partially verified/i)).toBeInTheDocument()
  })

  // Since 2026-10-21 every state has every topic, so the "jump to an available condition" /
  // "(not yet)" path isn't reachable from the picker; this checks the condition is kept instead.
  it('switching state keeps the current condition when the new state has it', async () => {
    const user = userEvent.setup()
    render(<App />)
    const stateSelect = screen.getByLabelText(/^State$/) as HTMLSelectElement
    await user.selectOptions(stateSelect, 'TX')
    await waitFor(() => expect(selectedText(/^State$/)).toMatch(/Texas/))
    expect(selectedText(/^Condition$/)).toMatch(/Inhalers/)
    expect(screen.queryByText(/Not covered yet/)).not.toBeInTheDocument()
  })

  it('Back and Forward put back the guide, plan and class on By plan', async () => {
    // A full link, so the first history entry is one nothing has rewritten.
    const first = '?guide=ma-inhalers&plan=mgb&class=ics'
    window.history.replaceState(null, '', '/' + first)
    const user = userEvent.setup()
    render(<App />)
    const plan = () => screen.getByLabelText(/select insurance plan/i) as HTMLSelectElement
    // One change of State, so one new history entry.
    await user.selectOptions(screen.getByLabelText(/^State$/), 'MD')
    await waitFor(() => expect(window.location.search).toContain('guide=md-inhalers'), { timeout: 30000 })
    const other = plan().options[1]!.value
    fireEvent.change(plan(), { target: { value: other } })
    await waitFor(() => expect(window.location.search).toContain(`plan=${other}`))
    const second = window.location.search
    const entries = window.history.length

    act(() => window.history.back())
    await waitFor(() => expect(plan().value).toBe('mgb'), { timeout: 30000 })
    expect(selectedText(/^State$/)).toMatch(/Massachusetts/)
    expect(selectedText(/^Condition$/)).toMatch(/Inhalers/)
    expect(screen.getByRole('tab', { selected: true })).toHaveAttribute('id', 'tab-ics')
    expect(window.location.search).toBe(first)

    act(() => window.history.forward())
    await waitFor(() => expect(plan().value).toBe(other), { timeout: 30000 })
    expect(selectedText(/^State$/)).toMatch(/Maryland/)
    expect(window.location.search).toBe(second)
    expect(window.history.length).toBe(entries)
  }, 60000)

  it('keeps the plan and class in the URL and restores them from a shared link', async () => {
    const user = userEvent.setup()
    const { unmount } = render(<App />)
    await user.click(screen.getByRole('tab', { name: /Daily combo controller/ }))
    await waitFor(() => expect(window.location.search).toMatch(/class=icslaba/), { timeout: 30000 })
    expect(window.location.search).toMatch(/guide=ma-inhalers/)
    const link = window.location.search
    unmount()
    window.localStorage.clear()
    window.history.replaceState({}, '', '/' + link)
    render(<App />)
    expect(screen.getByRole('tab', { name: /Daily combo controller/ })).toHaveAttribute('aria-selected', 'true')
  }, 15000)

  it('remembers the last plan on this device when there is no link', async () => {
    const { unmount } = render(<App />)
    const plan = screen.getByLabelText(/select insurance plan/i) as HTMLSelectElement
    const second = plan.options[1]!.value
    fireEvent.change(plan, { target: { value: second } })
    await waitFor(() => expect(window.localStorage.getItem('fprx:last-pick')).toContain(second))
    unmount()
    window.history.replaceState({}, '', '/')
    render(<App />)
    await waitFor(() => expect((screen.getByLabelText(/select insurance plan/i) as HTMLSelectElement).value).toBe(second))
  })

  it('builds a prescriber PA request with a reviewer checklist, without storing input', async () => {
    const user = userEvent.setup()
    render(<App />)
    const card = document.querySelector('.rx-option-card.is-barrier') as HTMLElement
    await user.click(within(card).getByRole('button', { name: /request pa/i }))
    // Policy and routing gaps stay visible in the checklist.
    const total = Number(card.querySelector('.pa-builder__score b')?.textContent?.match(/of (\d+)/)?.[1])
    expect(within(card).getByText(new RegExp(`0 of ${total}`))).toBeInTheDocument()
    await user.type(within(card).getByLabelText(/Diagnosis/), 'J45.40 moderate persistent asthma')
    expect(within(card).getByText(new RegExp(`1 of ${total}`))).toBeInTheDocument()
    expect(await within(card).findByTestId('pa-decision-deadline')).toHaveTextContent(/24 hours.*42 U\.S\.C\. § 1396r-8\(d\)\(5\)/)
    expect(card.querySelector('.pa-builder__letter')?.textContent).toMatch(/Diagnosis: J45\.40/)
    // Clinical answers never reach localStorage; the tab's session holds the draft.
    expect(JSON.stringify({ ...window.localStorage })).not.toMatch(/J45/)
    expect(window.sessionStorage.getItem('fprx:pa-drafts') ?? '').toMatch(/J45/)
    expect(within(card).getByText(/gaps? left/)).toBeInTheDocument()
    expect(within(card).getByRole('button', {name:/download incomplete draft.*PDF/i})).toBeInTheDocument()
    const toggle = within(card).getByRole('button', { name: /hide pa request/i })
    await user.click(toggle)
    await user.click(screen.getByRole('button', {name:/start a pa request for/i}))
    expect(within(card).getByLabelText(/Diagnosis/)).toHaveValue('J45.40 moderate persistent asthma')
    const second = document.querySelectorAll<HTMLElement>('.rx-option-card.is-barrier')[1]!
    await user.click(within(second).getByRole('button', { name: /request pa/i }))
    expect(within(second).getByLabelText(/Diagnosis/)).toHaveValue('')
    await user.click(within(card).getByRole('button', {name:'Clear worksheet'}))
    await user.click(within(card).getByRole('button', {name:'Yes, clear'}))
    expect(within(card).getByLabelText(/Diagnosis/)).toHaveValue('')
    expect(window.sessionStorage.getItem('fprx:pa-drafts') ?? '').not.toMatch(/J45/)
  })

  it('keeps prescriber details on the device and puts them in every letter', async () => {
    const user = userEvent.setup()
    render(<App />)
    const cards = document.querySelectorAll<HTMLElement>('.rx-option-card.is-barrier')
    await user.click(within(cards[0]!).getByRole('button', { name: /request pa/i }))
    const form = within(cards[0]!)
    await user.type(form.getByLabelText('Name'), 'Dr. Test Only')
    await user.type(form.getByLabelText('NPI'), '1234567890')
    expect(window.localStorage.getItem('fprx:prescriber')).toMatch(/1234567890/)
    expect(cards[0]!.querySelector('.pa-builder__letter')?.textContent).toMatch(/From: Dr\. Test Only · NPI 1234567890/)
    await user.click(within(cards[1]!).getByRole('button', { name: /request pa/i }))
    expect(cards[1]!.querySelector('.pa-builder__letter')?.textContent).toMatch(/NPI 1234567890/)
  })

  it('moves checklist review through missing prescription fields in the same request', async () => {
    const user = userEvent.setup()
    render(<App />)
    const card = document.querySelector('.rx-option-card.is-barrier') as HTMLElement
    await user.click(within(card).getByRole('button', { name: /request pa/i }))
    const form = within(card)
    await user.click(form.getByRole('button', { name: /^Review: Diagnosis with an ICD-10 code/ }))
    expect(form.getByLabelText(/Diagnosis/)).toHaveFocus()
    await user.type(form.getByLabelText(/Diagnosis/), 'J45.40 TEST ONLY')
    expect(form.queryByRole('button', { name: /^Review: Diagnosis/ })).not.toBeInTheDocument()
    const request = () => form.getByRole('button', { name: /^Review: Exact request/ })
    await user.click(request())
    expect(form.getByLabelText('Strength, form, directions')).toHaveFocus()
    await user.type(form.getByLabelText('Strength, form, directions'), 'TEST ONLY')
    await user.click(request())
    expect(form.getByLabelText('Quantity')).toHaveFocus()
    await user.type(form.getByLabelText('Quantity'), '1')
    await user.click(request())
    expect(form.getByLabelText('Days supply')).toHaveFocus()
    expect(form.getByRole('button', { name: /Copy incomplete draft/ })).toBeEnabled()
  })

  it('reviews an ALL criterion’s missing evidence without changing its answer', async () => {
    const user = userEvent.setup()
    render(<App />)
    const card = document.querySelector('.rx-option-card.is-barrier') as HTMLElement
    await user.click(within(card).getByRole('button', { name: /request pa/i }))
    const form = within(card)
    const first = form.getByRole('radiogroup', { name: 'Criterion 1: met or not' })
    await user.click(form.getByRole('button', { name: /^Review: Every one/ }))
    expect(within(first).getByRole('radio', { name: 'Met' })).toHaveFocus()
    await user.click(within(first).getByRole('radio', { name: 'Met' }))
    await user.click(form.getByRole('button', { name: /^Review: Every one/ }))
    expect(form.getByLabelText('Chart evidence for criterion 1')).toHaveFocus()
    expect(within(first).getByRole('radio', { name: 'Met' })).toBeChecked()
    await user.click(within(first).getByRole('radio', { name: 'Not met' }))
    await user.click(form.getByRole('button', { name: /^Review: Every one/ }))
    expect(within(first).getByRole('radio', { name: 'Not met' })).toHaveFocus()
    expect(within(first).getByRole('radio', { name: 'Not met' })).toBeChecked()
  })

  it('prefers an unanswered ANY path and then its missing evidence', async () => {
    const user = userEvent.setup()
    window.history.replaceState({}, '', '/?guide=ma-inhalers&plan=mgb&class=ics')
    render(<App />)
    const heading = await screen.findByRole('heading', { name: 'Fluticasone propionate HFA (age ≥12)' })
    const form = within(heading.closest('.rx-option-card') as HTMLElement)
    await user.click(form.getByRole('button', { name: /request pa/i }))
    await user.click(within(form.getByRole('radiogroup', { name: 'Criterion 1: met or not' })).getByRole('radio', { name: 'Not met' }))
    await user.click(form.getByRole('button', { name: /^Review: At least one/ }))
    const second = within(form.getByRole('radiogroup', { name: 'Criterion 2: met or not' }))
    expect(second.getByRole('radio', { name: 'Met' })).toHaveFocus()
    await user.click(second.getByRole('radio', { name: 'Met' }))
    await user.click(form.getByRole('button', { name: /^Review: At least one/ }))
    expect(form.getByLabelText('Chart evidence for criterion 2')).toHaveFocus()
    for (const group of form.getAllByRole('radiogroup', { name: /^Criterion/ })) {
      const notMet = within(group).getByRole('radio', { name: 'Not met' }) as HTMLInputElement
      if (!notMet.checked) await user.click(notMet)
    }
    await user.click(form.getByRole('button', { name: /^Review: At least one/ }))
    const first = within(form.getByRole('radiogroup', { name: 'Criterion 1: met or not' }))
    expect(first.getByRole('radio', { name: 'Not met' })).toHaveFocus()
    expect(first.getByRole('radio', { name: 'Not met' })).toBeChecked()
  })

  it('keeps checklist jumps inside their request and locates step evidence', async () => {
    const user = userEvent.setup()
    render(<App />)
    const cards = document.querySelectorAll<HTMLElement>('.rx-option-card.is-barrier')
    for (const card of [cards[0]!, cards[1]!]) {
      await user.click(within(card).getByRole('button', { name: /request pa/i }))
    }
    const second = within(cards[1]!)
    await user.click(second.getByRole('button', { name: /^Review: The plan's preferred drugs/ }))
    expect(document.activeElement?.closest('.pa-builder')).toBe(cards[1]!.querySelector('.pa-builder'))
    const group = document.activeElement!.closest('[role="radiogroup"]') as HTMLElement
    await user.click(within(group).getByRole('radio', { name: 'Inadequate response' }))
    await user.click(second.getByRole('button', { name: /^Review: The plan's preferred drugs/ }))
    expect(second.getByLabelText(/^When .* was taken/)).toHaveFocus()
    expect(document.activeElement?.closest('.pa-builder')).toBe(cards[1]!.querySelector('.pa-builder'))
    await user.click(within(cards[0]!).getByRole('button', { name: /^Review: Why this drug/ }))
    expect(within(cards[0]!).getByLabelText('Why this drug for this patient')).toHaveFocus()
  })

  it('takes missing-policy and routing checks to the gap notices without completing them', async () => {
    const user = userEvent.setup()
    window.history.replaceState({}, '', '/?guide=md-menopause&plan=carefirst&class=est-td')
    render(<App />)
    await user.click(await screen.findByRole('button', { name: /Start a PA request for/ }))
    const form = within(document.querySelector('.pa-builder') as HTMLElement)
    await user.click(form.getByRole('button', { name: /^Review: Confirm this plan/ }))
    expect(form.getByText(/Approval criteria are not transcribed here/)).toHaveFocus()
    await user.click(form.getByRole('button', { name: /^Review: Confirm the plan intake/ }))
    expect(form.getByText(/Intake channel and required form are not verified here/)).toHaveFocus()
    expect(form.getByRole('button', { name: /Copy incomplete draft/ })).toBeEnabled()
    expect(document.querySelector('.pa-builder__score')).toHaveTextContent('0 of 6')
  })

  it('keeps exports incomplete when policy criteria and routing are unknown', async () => {
    const user = userEvent.setup()
    window.history.replaceState({}, '', '/?guide=md-menopause&plan=carefirst&class=est-td')
    render(<App />)
    const heading = await screen.findByRole('heading', { name: 'Estradiol patch/gel — members age 70+ (High Risk Medication)' })
    const card = heading.closest('.rx-option-card') as HTMLElement
    await user.click(within(card).getByRole('button', { name: /request pa/i }))
    const form = within(card)
    await user.type(form.getByLabelText(/Diagnosis/), 'N95.1 TEST ONLY')
    await user.type(form.getByLabelText(/Strength, form, directions/), 'TEST ONLY regimen')
    await user.type(form.getByLabelText('Quantity', { exact: true }), '1')
    await user.type(form.getByLabelText('Days supply', { exact: true }), '1')
    await user.type(form.getByLabelText('Why this drug for this patient', { exact: true }), 'TEST ONLY — synthetic rationale for a worksheet acceptance check.')
    for (const group of form.queryAllByRole('radiogroup', { name: /^Outcome for/ })) {
      await user.click(within(group).getByRole('radio', { name: 'Not tried' }))
    }
    // Diagnosis, request and rationale are done. Every plan drug "not tried" leaves the history
    // open, matching the [bracket] the letter prints for it.
    expect(card.querySelector('.pa-builder__score')).toHaveTextContent('3 of 6')
    // Review on the open history item goes to a plan drug's answer, not to an unrelated field.
    await user.click(form.getByRole('button', { name: /^Review: The plan's preferred drugs/ }))
    const firstOutcome = form.queryAllByRole('radiogroup', { name: /^Outcome for/ })[0]!
    expect(within(firstOutcome).getByRole('radio', { name: 'Not tried' })).toHaveFocus()
    expect(form.getByText(/Approval criteria are not transcribed here/)).toBeVisible()
    expect(form.getByText(/Intake channel and required form are not verified here/)).toBeVisible()
    expect(form.getByRole('button', { name: /Copy incomplete draft/ })).toBeEnabled()
    expect(form.getByRole('button', { name: /Download incomplete draft.*PDF/ })).toBeEnabled()
    // Unknown policy and routing stay as visible [brackets] inside the letter itself.
    expect(card.querySelector('.pa-builder__letter')).toHaveTextContent(/Confirm the plan intake channel.*Confirm this plan's approval criteria/)
    // Clearing also drops a hand-edited letter, so the next patient can't export this one (Codex, PR #47).
    await user.click(form.getByRole('button', { name: 'Edit text' }))
    await user.type(form.getByLabelText(/Editable PA request/), ' TEST ONLY edit')
    await user.click(form.getByRole('button', { name: 'Done editing' }))
    await user.click(form.getByRole('button', { name: 'Clear worksheet' }))
    await user.click(form.getByRole('button', { name: 'Yes, clear' }))
    expect(card.querySelector('.pa-builder__score')).toHaveTextContent('0 of 6')
    expect(card.querySelector('.pa-builder__letter')?.textContent).not.toContain('TEST ONLY edit')
    expect(card.querySelector('.pa-builder__letter')?.textContent).not.toContain('TEST ONLY regimen')
  })

  it('retains the preferred raloxifene PA worksheet when a cited guideline title says Non-Formulary', async () => {
    const user = userEvent.setup()
    window.history.replaceState({}, '', '/?guide=il-osteoporosis&plan=aetna-better-health-il&class=serm')
    render(<App />)
    const heading = await screen.findByRole('heading', { name: /^raloxifene$/ })
    const hero = heading.closest('.doc') as HTMLElement
    // The pick's button comes first; brand Evista below it has its own.
    await user.click(within(hero).getAllByRole('button', { name: /request pa/i })[0]!)
    expect(within(hero).getByText(/^Prior authorization request: raloxifene/)).toBeVisible()
  })

  it.each(['md', 'dc'])('does not infer a pharmacy PA for %s CareFirst Prolia from column descriptions', async state => {
    window.history.replaceState({}, '', `/?guide=${state}-osteoporosis&plan=carefirst&class=rankl-inhibitor`)
    render(<App />)
    const heading = await screen.findByRole('heading', { name: /^Prolia$/ })
    const hero = heading.closest('.recommendation-hero') as HTMLElement
    expect(hero).not.toBeNull()
    expect(within(hero).queryByRole('button', { name: /request pa/i })).not.toBeInTheDocument()
  })

  it.each([
    ['il-sleep-anxiety', 'dora', 'Belsomra'],
    ['il-testosterone', 'testosterone', 'Testosterone cypionate injection'],
  ])('offers the PA request for a non-preferred Aetna Illinois pick (PDL p.2): %s', async (guide, drugClass, name) => {
    window.history.replaceState({}, '', `/?guide=${guide}&plan=aetna-better-health-il&class=${drugClass}`)
    render(<App />)
    const heading = await screen.findByRole('heading', { name })
    const hero = heading.closest('.recommendation-hero') as HTMLElement
    expect(within(hero).getByRole('button', { name: /request pa/i })).toBeInTheDocument()
  })

  it('shows the source-confirmed Tier 4 Provera as an alternative without a PA request', async () => {
    window.history.replaceState({}, '', '/?guide=ny-menopause&plan=ny-uhc-commercial&class=progestogen')
    render(<App />)
    const heading = await screen.findByRole('heading', { name: 'PROVERA (brand medroxyprogesterone)' })
    const card = heading.closest('.rx-option-card') as HTMLElement
    expect(card).not.toHaveClass('is-barrier')
    expect(card).toHaveTextContent('Tier 4')
    expect(within(card).queryByRole('button', { name: /request pa/i })).not.toBeInTheDocument()
  })

  it.each(['est-td', 'progestogen', 'vaginal'])('keeps NY UHC %s generic preference out of the brand-required banner', async classId => {
    window.history.replaceState({}, '', `/?guide=ny-menopause&plan=ny-uhc-commercial&class=${classId}`)
    render(<App />)
    await waitFor(() => expect(agentHeading()).toHaveTextContent(/generic/i))
    expect(screen.queryByText('Ask for the brand name')).not.toBeInTheDocument()
    expect(agentHeading()).toHaveTextContent(/generic/i)
  })

  it('shows renewal clauses as reference notes rather than initial-request requirements', async () => {
    const user = userEvent.setup()
    window.history.replaceState({}, '', '/?guide=il-antipsychotics&plan=il-medicaid&class=antipsychotic-lai')
    render(<App />)
    const heading = await screen.findByRole('heading', { name: 'Invega Sustenna (paliperidone palmitate)' })
    const card = heading.closest('.rx-option-card') as HTMLElement
    await user.click(within(card).getByRole('button', { name: /request pa/i }))
    const form = within(card)
    expect(form.getByRole('radio', { name: 'Starting this drug' })).toBeChecked()
    expect(form.getAllByRole('radiogroup', { name: /^Criterion/ })).toHaveLength(3)
    expect(card.querySelector('.pa-criteria')).not.toHaveTextContent('Renewal:')
    expect(form.getByText('Renewal: documented adherence and clinical response to the LAI (renewal every 6 months).', { exact: true })).toBeVisible()
    for (let i = 1; i <= 3; i++) {
      await user.click(within(form.getByRole('radiogroup', { name: `Criterion ${i}: met or not` })).getByRole('radio', { name: 'Met' }))
      await user.type(form.getByLabelText(`Chart evidence for criterion ${i}`), 'TEST ONLY dated evidence')
    }
    expect(card.querySelector('.pa-builder__check li')).toHaveClass('is-done')
    expect(card.querySelector('.pa-builder__letter')).not.toHaveTextContent('Renewal:')
    // Choosing "Renewal" swaps in the plan's renewal clause as the criterion to answer.
    await user.click(form.getByRole('radio', { name: 'Renewal' }))
    expect(card.querySelector('.pa-criteria')).toHaveTextContent('Renewal: documented adherence')
    expect(form.getByLabelText('Response since starting')).toBeInTheDocument()
    await user.click(form.getByRole('radio', { name: 'Starting this drug' }))
    expect(card.querySelector('.pa-builder__check li')).toHaveClass('is-done')
    await user.click(form.getByRole('button', { name: 'Clear worksheet' }))
    await user.click(form.getByRole('button', { name: 'Yes, clear' }))
    expect(card.querySelector('.pa-builder__check li')).not.toHaveClass('is-done')
  })

  // Codex review on PR 19: the aka (e.g. "statewide PDL binds every Medicaid MCO") was only a
  // tooltip after the picker compaction, invisible on touch devices.
  it('shows the plan alias / coverage scope as visible text', async () => {
    window.history.replaceState({}, '', '/?guide=pa-ssris&plan=pa-medicaid')
    render(<App />)
    expect(await screen.findByText(/every Pennsylvania Medicaid managed care plan statewide/)).toBeVisible()
  })

  it('says nothing is covered instead of recommending a drug the plan does not list', async () => {
    window.history.replaceState({}, '', '/?guide=ma-weight&plan=tufts&class=aom-glp1')
    render(<App />)
    expect(await screen.findByText('No covered option verified for this class')).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: '4. Preferred option' })).not.toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 2, name: '4. Coverage' })).toBeInTheDocument()
  })

  it('PA request shows the plan criteria, ICD-10 suggestions, and where to send it (MGB ICS)', async () => {
    const user = userEvent.setup()
    window.history.replaceState({}, '', '/?guide=ma-inhalers&plan=mgb&class=ics')
    render(<App />)
    const card = (await screen.findByRole('heading', { level: 5, name: /Fluticasone propionate HFA/ })).closest('.rx-option-card') as HTMLElement
    await user.click(within(card).getByRole('button', { name: /request pa/i }))
    expect(within(card).getByText(/Document at least ONE/)).toBeInTheDocument()
    expect(card.querySelector('.pa-criteria')).toHaveTextContent(/BOTH Arnuity Ellipta and QVAR RediHaler/)
    expect(card.querySelector('.pa-builder__send-line')).toHaveTextContent('fax 844-403-1029')
    expect(card.querySelector('datalist option[value^="J45.40"]')).not.toBeNull()
    // Provenance (Codex review, PR 21): routing numbers, criteria, and ICD list each link a source.
    expect(card.querySelector('.pa-builder__send .pa-builder__source a')?.getAttribute('href')).toMatch(/massgeneralbrighamhealthplan\.org/)
    expect(card.querySelector('.pa-criteria .pa-builder__source a')).not.toBeNull()
    expect(within(card).getByRole('link', { name: /CMS code file/ })).toHaveAttribute('href', expect.stringMatching(/cms\.gov/))
    expect(card.querySelector('.pa-builder__letter')?.textContent).toMatch(/Send to: fax 844-403-1029/)
    await user.click(within(within(card).getByRole('radiogroup', { name: /Criterion 2: met or not/ })).getByRole('radio', { name: 'Met' }))
    await user.type(within(card).getByLabelText(/Chart evidence for criterion 2/), 'QVAR 3/2025 and Arnuity 1/2026, poor control')
    expect(within(card).getByText(/1 of 5/)).toBeInTheDocument()
    expect(card.querySelector('.pa-builder__letter')?.textContent).toMatch(/1\. Asthma diagnosis.*: met\. QVAR 3\/2025/)
    // A second tap on the chosen chip clears it (code review, PR 25: a mis-tap must be undoable).
    const metChip = within(within(card).getByRole('radiogroup', { name: /Criterion 2: met or not/ })).getByRole('radio', { name: 'Met' })
    await user.click(metChip)
    expect(metChip).not.toBeChecked()
    expect(within(card).getByText(/0 of 5/)).toBeInTheDocument()
  })

  // Regression: under StrictMode the init effect ran twice and re-read a URL the sync effect had
  // already overwritten with the default plan, so a shared default-guide link lost its plan.
  it('keeps a shared link\'s plan and class under StrictMode', async () => {
    window.history.replaceState({}, '', '/?guide=ma-inhalers&plan=mgb&class=ics')
    render(
      <StrictMode>
        <App />
      </StrictMode>,
    )
    await waitFor(() => expect(window.location.search).toBe('?guide=ma-inhalers&plan=mgb&class=ics'))
    expect((screen.getByLabelText(/select insurance plan/i) as HTMLSelectElement).value).toBe('mgb')
  })

  it('the header\'s "Start PA request" opens the first blocked drug\'s request in place (MGB ICS)', async () => {
    const user = userEvent.setup()
    window.history.replaceState({}, '', '/?guide=ma-inhalers&plan=mgb&class=ics')
    render(<App />)
    const start = await screen.findByRole('button', { name: /start a pa request for/i })
    const first = start.getAttribute('aria-label')!.replace(/^Start a PA request for /, '')
    await user.click(start)
    const card = screen.getByRole('heading', { level: 5, name: first }).closest('.rx-option-card') as HTMLElement
    expect(card.querySelector('.pa-builder')).not.toBeNull()
    expect(within(card).getByRole('button', { name: /hide pa request/i })).toHaveAttribute('aria-expanded', 'true')
    // Scoped to the record: switching class must not auto-open a request on the next one.
    await user.click(screen.getByRole('tab', { name: /Rescue inhaler/i }))
    expect(document.querySelector('.pa-builder')).toBeNull()
  })

  it('offers a PA request on the recommended drug itself when it needs plan approval', async () => {
    const user = userEvent.setup()
    window.history.replaceState({}, '', '/?guide=ma-lipids&plan=masshealth&class=pcsk9')
    render(<App />)
    const hero = (await screen.findByRole('heading', { level: 3, name: 'Repatha' })).closest('.recommendation-hero') as HTMLElement
    await user.click(within(hero).getByRole('button', { name: /request pa/i }))
    expect(hero.querySelector('.pa-builder__letter')?.textContent).toMatch(/I am requesting prior authorization for Repatha/)
  })
})

describe('lazy lanes', () => {
  beforeEach(() => {
    window.localStorage.clear()
    window.history.replaceState({}, '', '/')
  })
  it('loads By medication and Across states when they are opened', async () => {
    const user = userEvent.setup()
    render(<App />)
    await user.click(screen.getByRole('button', { name: 'By medication' }))
    expect(await screen.findByRole('heading', { name: 'Find a medication' }, { timeout: 30000 })).toBeVisible()
    await user.click(screen.getByRole('button', { name: 'Across states' }))
    expect(await screen.findByRole('heading', { name: 'One medication, every state' }, { timeout: 30000 })).toBeVisible()
  })
})


it('marks a capped collection on its own result and shows no site-wide completeness banner', async () => {
  window.history.replaceState({}, '', '/?guide=ut-nsaids&plan=ut-medicaid&class=nsaid-oral')
  render(<App />)
  expect(screen.queryByRole('note', { name: /Source completeness/i })).toBeNull()
  expect(screen.queryByText(/Some drug lists were truncated/i)).toBeNull()
  expect(await screen.findByText(/missing entries do not establish noncoverage/i, {}, { timeout: 30000 })).toBeInTheDocument()
  expect(screen.getByText(/Partially verified/i)).toBeInTheDocument()
})
