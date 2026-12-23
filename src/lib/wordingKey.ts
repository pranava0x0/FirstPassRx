/** A listing note without its page numbers, so one reviewed sentence covers every page it is cited from. */
export const wordingKey = (note: string): string =>
  note.replace(/\b(pp?\.|pages?)\s*\d+(?:\s*[-–,]\s*(?:pp?\.\s*)?\d+)*/gi, 'p.N').replace(/\s+/g, ' ').trim()
