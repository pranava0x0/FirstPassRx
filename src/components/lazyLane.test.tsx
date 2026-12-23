import { Suspense } from 'react'
import { expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { lazyLane } from './lazyLane'

function View({ drug }: { drug: string }) {
  return <h2>Comparing {drug}</h2>
}

it('imports again on Try again, keeping what the lane was given', async () => {
  vi.spyOn(console, 'error').mockImplementation(() => {})
  const load = vi
    .fn<() => Promise<typeof View>>()
    .mockRejectedValueOnce(new Error('offline'))
    .mockRejectedValueOnce(new Error('still offline'))
    .mockResolvedValue(View)
  const Lane = lazyLane('The comparison', load)
  const user = userEvent.setup()
  render(
    <Suspense fallback={<p role="status">Loading…</p>}>
      <Lane drug="apixaban" />
    </Suspense>,
  )
  expect(await screen.findByRole('alert')).toHaveTextContent('The comparison could not load.')
  expect(screen.getByRole('button', { name: 'Reload the page' })).toBeInTheDocument()

  await user.click(screen.getByRole('button', { name: 'Try again' }))
  expect(await screen.findByRole('alert')).toBeInTheDocument()

  await user.click(screen.getByRole('button', { name: 'Try again' }))
  expect(await screen.findByRole('heading', { name: 'Comparing apixaban' })).toBeInTheDocument()
  expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  expect(load).toHaveBeenCalledTimes(3)
})
