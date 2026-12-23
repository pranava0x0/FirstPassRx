import { expect, it } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import catalog from '../data/generated/medications.json'
import { guideOptions, loadGuideView } from '../lib/formulary'
import { buildMedMap, guidesToLoad } from '../lib/medicationMap'
import { PlanDocuments } from './PlanDocuments'

it('shows a national list once, with its states and outcome counts', async () => {
  const scopes = (catalog as Record<string, string[]>)['Dovato (dolutegravir-lamivudine)']!
  const guides = await Promise.all(guidesToLoad(scopes, guideOptions).map(loadGuideView))
  render(<PlanDocuments map={buildMedMap('Dovato (dolutegravir-lamivudine)', scopes, guides)} />)
  await userEvent.click(screen.getByText(/National and multi-state lists \(\d+\)/))
  const link = screen.getByRole('link', { name: /Humana Premier Rx Plan/ })
  const row = link.closest('li')!
  expect(row).toHaveTextContent(/\d+ states: [A-Z]{2}, /)
  expect(row).toHaveTextContent(/of \d+ plans/)
})
