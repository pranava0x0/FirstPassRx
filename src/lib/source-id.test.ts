import { describe, expect, it } from 'vitest'
// @ts-expect-error Node-only archive helper intentionally has no browser TypeScript declaration.
import { stateSourceId, guideSourceTargets, addGuidanceTargets, sourceOption } from '../../scripts/source-id.mjs'

describe('state source archive ids', () => {
  it('preserves a complete URL selector including multiple query parameters', () => {
    const url = 'https://example.gov/list?index=P&order=2'
    expect(sourceOption([`--only=${url}`], 'only')).toBe(url)
    expect(sourceOption([], 'only')).toBe('')
  })
  it('does not collide when URLs share the same trailing path', () => {
    const employer = stateSourceId('VA', 'https://example.com/employer/prescription-drug-lists')
    const marketplace = stateSourceId('VA', 'https://example.com/marketplace/prescription-drug-lists')
    expect(employer).not.toBe(marketplace)
  })

  it('is stable for repeat archival runs', () => {
    const url = 'https://example.com/formulary.pdf'
    expect(stateSourceId('MD', url)).toBe(stateSourceId('MD', url))
  })

  it('archives both URLs when guides reuse the same local reference ID', () => {
    const guides = [
      { references: [{ id: 'same', label: 'A', url: 'https://example.gov/a' }] },
      { references: [{ id: 'same', label: 'B', url: 'https://example.gov/b' }] },
      { references: [{ id: 'same', label: 'A again', url: 'https://example.gov/a' }] },
    ]
    const targets = guideSourceTargets(guides)
    expect(targets.size).toBe(2)
    expect(new Set([...targets.values()].map((t: { url: string }) => t.url))).toEqual(new Set(['https://example.gov/a', 'https://example.gov/b']))
    expect(targets.get('same').url).toBe('https://example.gov/a')
    expect([...guideSourceTargets(guides).keys()]).toEqual([...targets.keys()])
  })

  it('adds PA guidance sources as targets, once each, and leaves a covered URL with its own id', () => {
    const targets = new Map([['ref', { id: 'ref', label: 'A', url: 'https://example.gov/a' }]])
    addGuidanceTargets(targets, {
      statin: { sources: [{ url: 'https://example.gov/a', label: 'A' }, { url: 'https://example.gov/b', label: 'B' }] },
      ezetimibe: { sources: [{ url: 'https://example.gov/b', label: 'B' }] },
    })
    const added = [...targets.values()].filter((t) => t.id !== 'ref')
    expect(targets.size).toBe(2)
    expect(added).toEqual([{ id: expect.stringMatching(/^pa-guidance-[0-9a-f]{16}$/), label: 'PA guidance: statin', url: 'https://example.gov/b' }])
  })
})
