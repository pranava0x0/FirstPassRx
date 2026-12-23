import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { CashBlock } from './CashAndCopay'

describe('CashBlock', () => {
  it('prices a label at the strength it names, not the captured one', () => {
    render(<CashBlock labels={['Allopurinol 300 mg tablet']} />)
    expect(screen.getByRole('link')).toHaveTextContent('30 tablets, 300mg')
    expect(screen.getByRole('link')).toHaveAttribute('href', expect.stringContaining('allopurinol-300mg'))
  })

  it('shows no price for a strength that was not captured', () => {
    render(<CashBlock labels={['Allopurinol 200 mg tablet']} />)
    expect(screen.queryByRole('link')).toBeNull()
    expect(screen.getByText(/No captured cash price/)).toBeInTheDocument()
  })
})
