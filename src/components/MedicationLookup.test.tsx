import { afterEach, expect, it, vi } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MedicationLookup, PlanComparison } from './MedicationLookup'

afterEach(() => {
  localStorage.clear()
  sessionStorage.clear()
  vi.unstubAllGlobals()
})

it('can retry a failed catalog, browse without typing, and compare the selected real listing', async () => {
  const drug = 'Albuterol HFA inhaler (generic)'
  vi.stubGlobal(
    'fetch',
    vi
      .fn()
      .mockRejectedValueOnce(Error('offline'))
      .mockResolvedValue({ ok: true, json: async () => ({ [drug]: ['ma-inhalers/saba'] }) }),
  )
  const user = userEvent.setup()
  const compare = vi.fn()
  render(<MedicationLookup compare={compare} />)
  await user.click(await screen.findByRole('button', { name: 'Retry' }))
  await user.click(await screen.findByRole('button', { name: 'Browse medications' }))
  await user.click(screen.getByRole('option', { name: drug }))
  await user.selectOptions(await screen.findByLabelText('Insurance plan'), 'masshealth')
  expect(await screen.findByText('PA required', { selector: 'strong' })).toBeVisible()
  await user.click(screen.getByRole('button', { name: 'Compare plans' }))
  expect(compare).toHaveBeenCalledWith({
    drug,
    classId: 'saba',
    guideId: 'ma-inhalers',
    payerId: 'masshealth',
  })
})

it('matches one product under each plan\'s own wording and marks a missing listing unknown', async () => {
  const user = userEvent.setup()
  const { unmount } = render(
    <PlanComparison
      start={{ drug: 'Albuterol HFA inhaler (generic)', guideId: 'ma-inhalers', classId: 'saba', payerId: 'masshealth' }}
      back={() => {}}
    />,
  )
  expect(await screen.findByLabelText('First plan')).toHaveValue('masshealth')
  await user.selectOptions(await screen.findByLabelText('Second plan'), 'mgb')
  let regions = screen.getByRole('region', { name: 'Plan comparison' }).querySelectorAll('section')
  expect(within(regions[0]!).getByText('PA required', { selector: 'strong' })).toBeVisible()
  // MGB prints the same generic as "Albuterol sulfate HFA · 90 mcg"
  expect(within(regions[1]!).getByText(/Listed as: Albuterol sulfate HFA/)).toBeVisible()
  unmount()

  render(
    <PlanComparison
      start={{ drug: 'ProAir Digihaler', guideId: 'ma-inhalers', classId: 'saba', payerId: 'masshealth' }}
      back={() => {}}
    />,
  )
  await user.selectOptions(await screen.findByLabelText('Second plan'), 'mgb')
  regions = screen.getByRole('region', { name: 'Plan comparison' }).querySelectorAll('section')
  expect(within(regions[1]!).getByText(/Not listed by this plan.*unknown/)).toBeVisible()
})

it.each([
  ['metformin hydrochloride · immediate-release oral tablet, 500mg/850mg/1000mg', 'First-pass option', 'PA required'],
  ['metformin hcl oral tablet 625mg/750mg', 'PA required', 'First-pass option'],
])('keeps the NY UHC comparison scoped to %s', async (drug, present, absent) => {
  render(<PlanComparison start={{ drug, guideId: 'ny-diabetes', classId: 'metformin-oral', payerId: 'ny-uhc-commercial' }} back={() => {}} />)
  const plan = await screen.findByLabelText('First plan')
  const region = plan.closest('section')!
  expect(within(region).getByText(present, { selector: 'strong' })).toBeVisible()
  expect(within(region).queryByText(absent, { selector: 'strong' })).not.toBeInTheDocument()
  expect(region.querySelectorAll('.med-finding')).toHaveLength(1)
  if (drug.includes('625mg')) {
    // NY Medicaid prints no dose form on these strengths; the row is the plain tablet, at these strengths only.
    const other = (await screen.findByLabelText('Second plan')).closest('section')!
    expect(other.querySelectorAll('.med-finding')).toHaveLength(1)
    expect(other).toHaveTextContent(/PA required.*Listed as: metformin 625 mg, 750 mg/)
  }
})

it.each(['bcbsma', 'tufts', 'harvardpilgrim'])('compares the equivalent Pennsylvania cream against %s', async payer => {
  const user = userEvent.setup()
  render(<PlanComparison start={{ drug: 'estradiol · 0.1mg/g vaginal cream', guideId: 'pa-menopause',
    classId: 'vaginal', payerId: 'ibx-commercial' }} back={() => {}} />)
  await user.selectOptions(await screen.findByLabelText('Second state'), 'ma-menopause')
  await user.selectOptions(await screen.findByLabelText('Second plan'), payer)
  const region = screen.getByLabelText('Second plan').closest('section')!
  expect(within(region).getByText('First-pass option', { selector: 'strong' })).toBeVisible()
  expect(within(region).getByText(/Listed as:.*0\.01%/)).toBeVisible()
  expect(within(region).queryByText(/Not listed by this plan.*unknown/)).not.toBeInTheDocument()
})

it('retains the CareFirst 0.05 mg patch within Meridian’s stated range', async () => {
  const user = userEvent.setup()
  render(<PlanComparison start={{ drug: 'Estradiol transdermal · 0.05 mg/24 hr (weekly patch; Tier 1)',
    guideId: 'md-menopause', classId: 'est-td', payerId: 'carefirst' }} back={() => {}} />)
  await user.selectOptions(await screen.findByLabelText('Second state'), 'il-menopause')
  await user.selectOptions(await screen.findByLabelText('Second plan'), 'meridian')
  const region = screen.getByLabelText('Second plan').closest('section')!
  expect(within(region).getByText(/Listed as:.*multiple strengths.*0\.025-0\.1/)).toBeVisible()
  expect(region.querySelectorAll('.med-finding')).toHaveLength(1)
  expect(within(region).queryByText(/Not listed by this plan.*unknown/)).not.toBeInTheDocument()
})


it('compares Kentucky 1 mg estradiol with Meridian’s discrete strength list', async () => {
  const user = userEvent.setup()
  render(<PlanComparison start={{ drug: 'Estradiol oral tablet · 1 mg tablet',
    guideId: 'ky-menopause', classId: 'est-oral', payerId: 'ky-medicaid' }} back={() => {}} />)
  await user.selectOptions(await screen.findByLabelText('Second state'), 'il-menopause')
  await user.selectOptions(await screen.findByLabelText('Second plan'), 'meridian')
  const region = screen.getByLabelText('Second plan').closest('section')!
  expect(within(region).getByText(/Listed as:.*0.5, 1, 2 mg/)).toBeVisible()
  expect(within(region).queryByText(/Not listed by this plan.*unknown/)).not.toBeInTheDocument()
})


it.each(['molina-il', 'bcbs-illinois-commercial'])('compares MassHealth Ventolin base dose to %s sulfate dose', async payer => {
  const user = userEvent.setup()
  render(<PlanComparison start={{ drug: 'Ventolin HFA (Albuterol sulfate HFA) · 90 mcg',
    guideId: 'ma-inhalers', classId: 'saba', payerId: 'masshealth' }} back={() => {}} />)
  await user.selectOptions(await screen.findByLabelText('Second state'), 'il-inhalers')
  await user.selectOptions(await screen.findByLabelText('Second plan'), payer)
  const region = screen.getByLabelText('Second plan').closest('section')!
  expect(within(region).getByText(/Listed as:.*Ventolin.*108 mcg/i)).toBeVisible()
  expect(within(region).queryByText(/Not listed by this plan.*unknown/)).not.toBeInTheDocument()
})


it('retains MassHealth methocarbamol PA when the label uses a thousands separator', async () => {
  const user = userEvent.setup()
  render(<PlanComparison start={{ drug: 'Methocarbamol oral tablet 1000 mg',
    guideId: 'ny-pain', classId: 'muscle-relaxant', payerId: 'ny-uhc-commercial' }} back={() => {}} />)
  await user.selectOptions(await screen.findByLabelText('Second state'), 'ma-pain')
  await user.selectOptions(await screen.findByLabelText('Second plan'), 'masshealth')
  const region = screen.getByLabelText('Second plan').closest('section')!
  expect(within(region).getByText('PA required', { selector: 'strong' })).toBeVisible()
  expect(within(region).getByText(/Listed as:.*1,000 mg/)).toBeVisible()
})


it('retains the low Trulicity concentration in Illinois BCBS’s shared-denominator list', async () => {
  const user = userEvent.setup()
  render(<PlanComparison start={{ drug: 'Trulicity (dulaglutide) · 0.75 mg/0.5 mL subcutaneous pen',
    guideId: 'va-diabetes', classId: 'glp1', payerId: 'va-medicaid-ffs' }} back={() => {}} />)
  await user.selectOptions(await screen.findByLabelText('Second state'), 'il-diabetes')
  await user.selectOptions(await screen.findByLabelText('Second plan'), 'bcbs-illinois-commercial')
  const region = screen.getByLabelText('Second plan').closest('section')!
  expect(within(region).getByText(/Listed as:.*0.75\/3\/4.5 mg\/0.5mL/)).toBeVisible()
  expect(within(region).queryByText(/Not listed by this plan.*unknown/)).not.toBeInTheDocument()
})

it('beside a barrier, names the plan’s own pick with a link to it, and says nothing when the drug is the pick', async () => {
  const generic = 'Albuterol HFA inhaler (generic)'
  const pick = 'Ventolin HFA (Albuterol sulfate HFA)'
  vi.stubGlobal(
    'fetch',
    vi.fn().mockResolvedValue({ ok: true, json: async () => ({ [generic]: ['ma-inhalers/saba'], [pick]: ['ma-inhalers/saba'] }) }),
  )
  const user = userEvent.setup()
  render(<MedicationLookup compare={vi.fn()} />)
  await user.click(await screen.findByRole('button', { name: 'Browse medications' }))
  await user.click(screen.getByRole('option', { name: generic }))
  await user.selectOptions(await screen.findByLabelText('Insurance plan'), 'masshealth')
  const card = (await screen.findByText('PA required', { selector: 'strong' })).closest('article')!
  expect(within(card).getByText(/This plan’s pick in this class:/).parentElement).toHaveTextContent(
    'Ventolin HFA (Albuterol sulfate HFA) · 90 mcg · Brand Preferred, PA-exempt',
  )
  // an HFA inhaler was asked about: the dry-powder inhaler and the nebulizer solution are not offered
  expect(within(card).getByText(/2 more with no PA or step are listed in another form or device/)).toBeVisible()
  expect(within(card).queryByText(/Also listed with no PA or step/)).toBeNull()
  expect(within(card).getByRole('link', { name: /^Open this class in By plan\s*:\s*MassHealth/ })).toHaveAttribute(
    'href',
    '?guide=ma-inhalers&plan=masshealth&class=saba',
  )
  await user.click(screen.getByRole('button', { name: 'Browse medications' }))
  await user.click(screen.getByRole('option', { name: pick }))
  await user.selectOptions(await screen.findByLabelText('Insurance plan'), 'masshealth')
  await screen.findByRole('article')
  expect(screen.queryByText(/This plan’s pick/)).toBeNull()
})

it('offers the cash price and copay card below the plan cards', async () => {
  const drug = 'Dovato (dolutegravir-lamivudine)'
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, json: async () => ({ [drug]: ['va-hiv/hiv-art'] }) }))
  const user = userEvent.setup()
  render(<MedicationLookup compare={vi.fn()} />)
  await user.click(await screen.findByRole('button', { name: 'Browse medications' }))
  await user.click(screen.getByRole('option', { name: drug }))
  await user.selectOptions(await screen.findByLabelText('Insurance plan'), 'va-medicaid-ffs')
  await screen.findByRole('article')
  const card = screen.getByText('Cash price and copay card').closest('details')!
  await user.click(within(card).getByText('Cash price and copay card'))
  expect(within(card).getByRole('link', { name: /GoodRx: \$3,223 for 30 tablets/ })).toBeVisible()
  expect(within(card).getByRole('link', { name: /ViiVConnect Copay Program/ })).toBeVisible()
  expect(within(card).getByText(/no commercial plan among the plans shown/)).toBeVisible()
})

it('says the cash price once, whatever the number of plan cards', async () => {
  const drug = 'Albuterol HFA inhaler (generic)'
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, json: async () => ({ [drug]: ['ma-inhalers/saba'] }) }))
  const user = userEvent.setup()
  render(<MedicationLookup compare={vi.fn()} />)
  await user.click(await screen.findByRole('button', { name: 'Browse medications' }))
  await user.click(screen.getByRole('option', { name: drug }))
  expect((await screen.findAllByRole('article')).length).toBeGreaterThan(1)
  // No copay card on file for generic albuterol, so the section is named for what it holds.
  const sections = screen.getAllByText('Cash price')
  expect(sections).toHaveLength(1)
  expect(screen.queryByText('Cash price and copay card')).toBeNull()
  expect(sections[0]!.closest('article')).toBeNull()
})
