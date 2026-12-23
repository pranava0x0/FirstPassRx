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

  it('links the brand with no price when a plan requires the brand', () => {
    render(<CashBlock brand="Vivelle-Dot" labels={['Vivelle-Dot (Estradiol transdermal patch (twice-weekly)) · 0.05 mg/day']} />)
    expect(screen.getByRole('link')).toHaveAttribute('href', 'https://www.goodrx.com/vivelle-dot')
    expect(screen.queryByText(/\$\d/)).toBeNull()
    expect(screen.getByText(/No captured cash price for brand Vivelle-Dot/)).toBeInTheDocument()
  })
})
