import { describe, it, expect, beforeAll } from 'vitest'
import { render } from '@testing-library/react'
import type { ClassMeta, FormularyRecord, PaItem, PayerMeta } from '../types/formulary'
import guidanceFile from '../data/pa-guidance.json'
import { GuideProvider, getDefaultGuideView } from '../lib/formulary'
import { loadGuidance } from '../lib/paGuidance'
import { PaRequest } from './PaRequest'

const payer = { id: 'p', name: 'Plan', shortName: 'Plan', productName: 'Plan PDL', marketSegment: 'commercial-employer', formularyId: 'PDL-1', formularyUrl: 'https://example.com', sourceIds: ['x'] } as PayerMeta
const item: PaItem = { drug: 'Drug', sourceIds: ['x'], outcome: 'pa', reason: 'Prior authorization required' }

/** A label that is empty, or is an address and not the name of a payer or label. */
const isBadLabel = (label: string) => !label.trim() || /:\/\/|www\.|\b[a-z0-9-]+\.(com|org|gov|net|edu|us|ca)\b/i.test(label)

describe('PA worksheet: class guidance sources', () => {
  beforeAll(async () => {
    await loadGuidance()
  })

  it('rejects empty, URL and hostname labels', () => {
    for (const bad of ['', ' ', 'https://example.gov/a.pdf', 'hca.wa.gov', 'www.cigna.com']) expect(isBadLabel(bad)).toBe(true)
    expect(isBadLabel('Washington Apple Health: PCSK9 inhibitor policy 39.35.00')).toBe(false)
  })

  it.each(Object.entries(guidanceFile.classes))('%s lists every source by label', (classId, entry) => {
    const record = {
      payerId: 'p', classId,
      preferredAgent: { inn: 'drug', brand: null, genericAvailable: true },
      alternatives: [], paRequired: [], boglActive: false, boglNote: null, verification: 'verified', verificationNote: '', sourceIds: ['x'], lastReviewed: '2026-12-22',
    } as unknown as FormularyRecord
    const { container } = render(
      <GuideProvider value={getDefaultGuideView()}>
        <PaRequest record={record} item={item} payer={payer} drugClass={{ id: classId, name: classId } as ClassMeta} />
      </GuideProvider>,
    )
    const panel = container.querySelector('details.pa-guide')!
    const links = [...panel.querySelectorAll('a')]
    expect(links.map((a) => [a.getAttribute('href'), a.textContent])).toEqual(entry.sources.map((s) => [s.url, `${s.label} ↗`]))
    expect(entry.sources.filter((s) => isBadLabel(s.label))).toEqual([])
    if (entry.sources.length) {
      const list = panel.querySelector('details')!
      expect(list.open).toBe(false)
      expect(list.querySelector('summary')).toHaveTextContent(`Sources (${entry.sources.length})`)
    } else {
      expect(panel).toHaveTextContent('no single plan policy is cited')
    }
  })
})
