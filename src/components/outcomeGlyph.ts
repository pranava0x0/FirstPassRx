import type { Outcome } from '../lib/medicationMap'

/** Glyph beside the word, never colour alone. */
export const OUTCOME_GLYPH: Record<Outcome, string> = { clear: '✓', pa: '!', no: '✕', unconfirmed: '?' }
