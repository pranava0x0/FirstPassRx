import { describe, it, expect } from 'vitest'
import { jsPDF } from 'jspdf'
import { buildLetterPdf, pdfFilename, toWinAnsi } from './letterPdf'

function build(text: string): jsPDF {
  return buildLetterPdf(new jsPDF({ unit: 'pt', format: 'letter' }), text)
}

describe('pdfFilename', () => {
  it('slugifies the title into a safe filename', () => {
    expect(pdfFilename('Appeal letter — AirDuo RespiClick')).toBe('appeal-letter-airduo-respiclick.pdf')
  })

  it('falls back when the title has no usable characters', () => {
    expect(pdfFilename('—·—')).toBe('appeal-letter.pdf')
  })
})

describe('buildLetterPdf', () => {
  it('produces a valid single-page PDF for a short letter', () => {
    const doc = build('Dear reviewer,\n\nOne paragraph.')
    expect(doc.getNumberOfPages()).toBe(1)
    const bytes = doc.output('arraybuffer')
    expect(new TextDecoder().decode(bytes.slice(0, 5))).toBe('%PDF-')
  })

  it('breaks onto a second page when the letter overflows the bottom margin', () => {
    const doc = build(Array.from({ length: 60 }, (_, i) => `Paragraph ${i + 1}.`).join('\n\n'))
    expect(doc.getNumberOfPages()).toBeGreaterThan(1)
  })

  it('embeds the letter text in the document content', () => {
    // jsPDF writes uncompressed content streams by default, so page text is greppable.
    const doc = build('UNIQUE-MARKER-TOKEN appears here.')
    expect(doc.output()).toContain('UNIQUE-MARKER-TOKEN')
  })

  it('wraps long lines instead of overflowing the 1in margins', () => {
    const doc = build('word '.repeat(120).trim())
    const out = doc.output()
    // Wrapped output shows as multiple text-showing operations, one per rendered line.
    const textOps = out.match(/Tj/g) ?? []
    expect(textOps.length).toBeGreaterThan(3)
  })

  it('handles empty letter text without throwing', () => {
    const doc = build('')
    expect(doc.getNumberOfPages()).toBe(1)
  })

  it('character-breaks a single unbroken long word rather than overflowing', () => {
    const doc = build('x'.repeat(600))
    const textOps = doc.output().match(/Tj/g) ?? []
    expect(textOps.length).toBeGreaterThan(3)
  })

  it('replaces non-WinAnsi characters instead of mangling the PDF, keeping the template chars', () => {
    // Template punctuation survives; symbols outside cp1252 become '?'.
    expect(toWinAnsi('em—dash ·dot “curly” ✓check 漢字')).toBe('em—dash ·dot “curly” Yescheck ??')
    expect(toWinAnsi('ok 👍 done')).toBe('ok ? done')
    // Plan criteria often say "age ≥12" or "eGFR ≤30": spell them rather than print "?".
    expect(toWinAnsi('age ≥12, eGFR ≤30')).toBe('age >=12, eGFR <=30')
    // Greek mu must stay micro, never become "m": 50 μg read as 50 mg is a 1000x dose error.
    expect(toWinAnsi('50 μg and 50 µg')).toBe('50 µg and 50 µg')
    const doc = build('before 漢 after')
    expect(doc.output()).toContain('before ? after')
  })
})

describe('page breaks', () => {
  it('starts a new page at a form feed (fax cover on page 1)', async () => {
    const { jsPDF } = await import('jspdf')
    const doc = buildLetterPdf(new jsPDF({ unit: 'pt', format: 'letter' }), 'FAX cover\fLetter body')
    expect(doc.getNumberOfPages()).toBe(2)
  })
})
