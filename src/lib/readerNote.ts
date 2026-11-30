/**
 * A record's verificationNote is its audit trail. Beside the first reading it carries bracketed
 * review entries ("[Sonnet check 2026-11-06: pick changed to the tablet ...]", "[Audit ...]").
 * Those entries often hold the correction itself, so cards keep what they say and drop only how
 * the review was done: which tool ran it, script paths, checkpoint names, capture bookkeeping.
 * The stored note is unchanged.
 */
const DATE = String.raw`\d{4}-\d\d-\d\d`
const REVIEW_LABEL = String.raw`(?:Sonnet|Opus|Haiku|Audit|Strength|Copied|Reused|INN|Review|Re-checked|Correction|Sig set|PR \d+ review)\b`
// One level of nested brackets is allowed inside an entry ("[Audit ...: moved [QL] item]").
const REVIEW_TAG = new RegExp(String.raw`\s*\[((?:${REVIEW_LABEL}|(?:[A-Z]{2} )?${DATE})[^\][]*(?:\[[^\][]*\][^\][]*)*)\]`, 'g')
const MODEL = /\b(?:Sonnet|Opus|Haiku)\b/
const BOOKKEEPING = [
  /\s*Preserved the original [^.]*capture date[^.]*\./gi,
  /\s*\(see [\w-]+ checkpoint[^)]*\)|\s*(?:—|--|-)\s*see [\w-]+ checkpoint for full source-verification detail/gi,
  /\s*\((?:scripts|docs)\/[^)]*\)/g,
]
// A sentence that names the reviewing model usually also states a finding or a caveat ("needs
// Sonnet/HFS confirmation"), so the name is reworded and the sentence stays.
const NAME = String.raw`\b(?:Sonnet|Opus|Haiku)`
const REWORD: [RegExp, string][] = [
  [new RegExp(String.raw`${NAME}[- ]checked\b`, 'g'), 'reviewed'],
  [new RegExp(String.raw`${NAME} (?:cross-)?check\b`, 'g'), 'review'],
  [new RegExp(String.raw`${NAME}\/`, 'g'), ''],
  [new RegExp(String.raw`${NAME}\b`, 'g'), 'reviewer'],
]
const reword = (text: string) =>
  REWORD.reduce((t, [re, word]) => t.replace(re, (_m, at: number, all: string) =>
    word && /(?:^|[.!?]\s+)$/.test(all.slice(0, at)) ? word.charAt(0).toUpperCase() + word.slice(1) : word), text)

function entry(body: string): string {
  if (/^Sig set\b/.test(body)) return ''
  const colon = body.indexOf(':')
  if (colon < 0) return /^(?:Reused|Copied)\b/.test(body) ? '' : ` ${body}${/[.!?]$/.test(body) ? '' : '.'}`
  const head = body.slice(0, colon)
  const raw = body.slice(colon + 1).trim()
  // "[Audit 2026-11-22: [Reused] same national document as ...]" is a reuse entry in audit dress.
  const said = raw.replace(/^\[Reused\]\s*/, '')
  if (!said) return ''
  const date = head.match(new RegExp(DATE))?.[0]
  const label = /^Reused\b/.test(head) || said !== raw
    ? 'Same document as another guide'
    : /^(?:Copied|Re-checked)\b/.test(head) && !MODEL.test(head)
      ? head
      : `Reviewed${date ? ` ${date}` : ''}`
  return ` ${label}: ${said}${/[.!?]$/.test(said) ? '' : '.'}`
}

export function readerNote(note: string | undefined): string {
  let text = (note ?? '').replace(REVIEW_TAG, (_, body: string) => entry(body))
  for (const pattern of BOOKKEEPING) text = text.replace(pattern, '')
  return reword(text).replace(/\s{2,}/g, ' ').replace(/\s+([.;,])/g, '$1').trim()
}
