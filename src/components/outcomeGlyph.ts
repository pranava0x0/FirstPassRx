import type { Outcome } from '../lib/medicationMap'

/** Glyph beside the word, never colour alone. */
export const OUTCOME_GLYPH: Record<Outcome, string> = { clear: '✓', pa: '!', no: '✕', unconfirmed: '?' }

/** Column headings for the outcome tables; the full label is read to screen readers. */
export const OUTCOME_SHORT: Record<Outcome, string> = { clear: 'No barrier', pa: 'PA or step', no: 'Not covered', unconfirmed: 'Unconfirmed' }

/** A label inside a sentence: first letter down, "PA" left alone. */
export const lc = (s: string) => s.charAt(0).toLowerCase() + s.slice(1)
