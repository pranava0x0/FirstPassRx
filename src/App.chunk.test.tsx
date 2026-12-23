import { expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import App from './App'

// A lane whose chunk cannot load says so and offers a retry or a reload. This also fails if the lane stops being lazy:
// a static import of the failing module would break the whole app.
vi.mock('./components/MedicationMap', () => {
  throw new Error('chunk gone')
})

it('keeps the app up when the Across states chunk cannot load', async () => {
  vi.spyOn(console, 'error').mockImplementation(() => {})
  const user = userEvent.setup()
  render(<App />)
  await user.click(screen.getByRole('button', { name: 'Across states' }))
  expect(await screen.findByRole('alert', {}, { timeout: 30000 })).toHaveTextContent('Across states could not load')
  expect(screen.getByRole('button', { name: 'By state' })).toBeInTheDocument()
}, 40_000)
