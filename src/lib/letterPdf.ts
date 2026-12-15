// PDF download for the appeal letter. Builds a formal serif letter document with jsPDF
// and saves it straight to disk — no print dialog. jsPDF is loaded via dynamic import()
// only when the user clicks Export PDF, so it stays out of the main bundle.
import type { jsPDF } from 'jspdf'

const MARGIN = 72 // 1in in points
const FONT_SIZE = 12
const LINE_HEIGHT = FONT_SIZE * 1.45
const PARAGRAPH_GAP = FONT_SIZE * 0.9

/**
 * jsPDF's standard fonts encode WinAnsi (cp1252) — anything outside it (✓, CJK, emoji) is
 * silently mangled into garbage bytes in the PDF. The letter is free-form user-editable text,
 * so replace unsupported code points with '?' rather than ship a corrupted document.
 * Covers ASCII plus the cp1252 extras the template itself uses (em dash, curly quotes, ·, °).
 */
const WIN_ANSI_EXTRAS = new Set('€‚ƒ„…†‡ˆ‰Š‹ŒŽ‘’“”•–—˜™š›œžŸ¡¢£¤¥¦§¨©ª«¬®¯°±²³´µ¶·¸¹º»¼½¾¿ÀÁÂÃÄÅÆÇÈÉÊËÌÍÎÏÐÑÒÓÔÕÖ×ØÙÚÛÜÝÞßàáâãäåæçèéêëìíîïðñòóôõö÷øùúûüýþÿ')

/** Symbols plan criteria use often ("age ≥12", "eGFR ≤30") spelled in characters the font has. */
const SPELLED: Record<string, string> = {
  '≥': '>=', '≤': '<=', '≠': '!=', '→': '->', '←': '<-', '✓': 'Yes', '✔': 'Yes', '✗': 'No',
  '\u2010': '-', '\u2011': '-', '\u2212': '-', '\u00a0': ' ', '\u2009': ' ', '\u202f': ' ', 'μ': 'µ',
}

export function toWinAnsi(text: string): string {
  // Spell, then check, per code point: splitting on UTF-16 units would turn one emoji into "??".
  return [...text]
    .map((ch) => SPELLED[ch] ?? (ch.charCodeAt(0) < 0x80 || WIN_ANSI_EXTRAS.has(ch) ? ch : '?'))
    .join('')
}

/** Sanitize a letter title into a safe download filename (no extension). */
export function pdfFilename(title: string): string {
  const slug = title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
  return `${slug || 'appeal-letter'}.pdf`
}

/**
 * Lay the letter text into a jsPDF document: blank lines separate paragraphs, single
 * newlines inside a paragraph stay as line breaks (address/RE blocks), long lines wrap
 * at the content width, and pages break at the bottom margin. Exported separately from
 * downloadLetterPdf so tests can assert on the generated document.
 */
export function buildLetterPdf(doc: jsPDF, letterText: string): jsPDF {
  doc.setFont('times', 'normal')
  doc.setFontSize(FONT_SIZE)
  // The caller's format decides the page box — derive, don't duplicate.
  const pageWidth = doc.internal.pageSize.getWidth()
  const pageHeight = doc.internal.pageSize.getHeight()
  const contentWidth = pageWidth - 2 * MARGIN
  // doc.text's y is the baseline, so start one font-size below the margin or ascenders
  // poke into it.
  const top = MARGIN + FONT_SIZE
  let y = top

  // A form feed starts a new page (the fax cover sheet sits on page 1 by itself).
  toWinAnsi(letterText)
    .split('\f')
    .forEach((pageText, pageIndex) => {
      if (pageIndex > 0) {
        doc.addPage()
        y = top
      }
      for (const paragraph of pageText.replace(/^\n+|\n+$/g, '').split(/\n{2,}/)) {
        for (const sourceLine of paragraph.split('\n')) {
          const wrapped: string[] = sourceLine === '' ? [''] : doc.splitTextToSize(sourceLine, contentWidth)
          for (const line of wrapped) {
            if (y > pageHeight - MARGIN) {
              doc.addPage()
              y = top
            }
            doc.text(line, MARGIN, y)
            y += LINE_HEIGHT
          }
        }
        y += PARAGRAPH_GAP
      }
    })
  return doc
}

/** Stands for the PDF's page count in a fax cover; filled in when the PDF is laid out. */
export const PAGE_COUNT = '{{PAGES}}'

/** Generate the letter PDF and save it to the user's disk as a normal download. */
export async function downloadLetterPdf(letterText: string, title: string): Promise<void> {
  const { jsPDF } = await import('jspdf')
  const make = (text: string) => buildLetterPdf(new jsPDF({ unit: 'pt', format: 'letter' }), text)
  let doc = make(letterText.replace(PAGE_COUNT, '00'))
  // A fax cover states the page count: lay out once to count, then again with the number.
  if (letterText.includes(PAGE_COUNT)) doc = make(letterText.replace(PAGE_COUNT, String(doc.getNumberOfPages())))
  doc.save(pdfFilename(title))
}
