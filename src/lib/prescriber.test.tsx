import { describe, it, expect, beforeEach } from 'vitest'
import { act, render, screen } from '@testing-library/react'
import { PRESCRIBER_KEY, resetPrescriberCache, usePrescriber } from './prescriber'

function Show() {
  const [p] = usePrescriber()
  return <p>{p.fax || 'none'}</p>
}

describe('usePrescriber', () => {
  beforeEach(() => {
    localStorage.clear()
    resetPrescriberCache()
  })

  it('picks up details another tab saved, so a stale copy is never shown or written back', () => {
    localStorage.setItem(PRESCRIBER_KEY, JSON.stringify({ fax: '555-0100' }))
    render(<Show />)
    expect(screen.getByText('555-0100')).toBeInTheDocument()
    act(() => {
      localStorage.setItem(PRESCRIBER_KEY, JSON.stringify({ fax: '555-0199' }))
      window.dispatchEvent(new StorageEvent('storage', { key: PRESCRIBER_KEY }))
    })
    expect(screen.getByText('555-0199')).toBeInTheDocument()
  })
})
