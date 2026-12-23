// Pure source-row semantics shared by the cell auditor and regression fixtures.
export const AGE_RE = /\bage\b|\byears?\b|\byrs?\b|younger|older|pediatric|children|adolescent|<\s*\d+|\d+\s*\+|members? \d+/i
export const QTY_RE = /units?\s*\/\s*day|units?\s*per|quantit|per\s+day|\/\s*day|>\s*\d|\bup to\b|\bQL\b|limit/i

function segmentsOf(notes) {
  return String(notes ?? '')
    .split(/;|,(?![^(]*\))/)
    .map((s) => s.trim())
    .filter(Boolean)
}

/** Normalize one extracted row into facts the claims are checked against. */
export function rowFacts(row) {
  const flags = new Set(row.flags ?? [])
  let paText = ''
  if ('pa' in row) paText = row.pa ?? '' // MassHealth: PA status cell
  else {
    const seg = segmentsOf(row.notes).find((s) => /^PA\b/.test(s) && s.length > 3)
    if (seg) paText = seg
    else {
      const note = String(row.notes ?? '')
      const written = note.match(/\bPrior Authorization required(?: for)?\b(.*)$/i)
      const negated = written && /\b(?:no|not|without)\s*$/i.test(note.slice(0, written.index))
      if (written && !negated) paText = `PA ${written[1].trim()}`.trim()
      else if (flags.has('PA')) paText = 'PA'
    }
  }
  const hasPa = flags.has('PA') || /^\s*PA\b/.test(paText)
  const rest = paText.replace(/^\s*PA\b/, '').replace(/^[\s:\-,]+/, '')
  const conditional = hasPa && rest.length > 0
  const ageCond = conditional && AGE_RE.test(rest)
  const qtyCond = conditional && !ageCond && QTY_RE.test(rest)
  const ageLimit = flags.has('AL') || flags.has('AGE')
  const step = flags.has('ST')
  // MassHealth '#' = "A-rated generic payable; Brand requires PA" (title text is lost in the extract)
  const brandPaMarker = 'pa' in row && /(^|[\s,])#(\s|,|$)/.test(row.notes ?? '')
  const numericTier = /^[1-6]$/.test(String(row.tier ?? '')) ? String(row.tier) : null
  return {
    hasPa,
    conditional,
    ageCond,
    qtyCond,
    otherCond: conditional && !ageCond && !qtyCond,
    ageLimit,
    step,
    brandPaMarker,
    nonformulary: row.formularyStatus === 'nonformulary',
    formulary: row.formularyStatus === 'formulary',
    requiresPolicyReview: row.requiresPolicyReview === true,
    // Criteria printed for the whole class, which the product's own row does not repeat.
    classCriteria: row.classCriteria === true,
    // Only set when true: facts are part of each reviewed check's fingerprint.
    ...(row.diagnosisCodeOnly === true && { diagnosisCodeOnly: true }),
    // A preferred brand whose own generic the list treats as non-preferred (Connecticut's bold rows).
    genericNonPreferred: row.genericNonPreferred === true,
    tier: numericTier,
    paText,
  }
}


// Drop only the part of a sentence about sibling products: "PA for this strength, its other
// formulations need no PA" still claims PA for the named product. A sibling statement runs to the
// end of its sentence or to a contrast word, so "its other products, including X, need PA" goes whole.
const SIBLING = /\b(?:the plan['’]s|its)\s+other\b.*\b(?:products?|drugs?|brands?|formulations?)\b/i
function withoutSiblingStatement(clause) {
  return clause.split(/\b(?:but|while|whereas)\b/i).map((segment) => {
    const parts = segment.split(',')
    const at = parts.findIndex((part) => SIBLING.test(part))
    return (at < 0 ? parts : parts.slice(0, at)).join(',')
  }).join(' ')
}

// Keep claims about the named product separate from negation, brands and sibling products.
export function affirmative(txt) {
  return String(txt ?? '')
    .split(/[;.]/)
    .filter((c) => !/\bbrand\b|["'#]#["']|["']#["']|\bblank\b/i.test(c))
    .map(withoutSiblingStatement)
    .join('; ')
    .replace(
      /\b(no|not|without)\b(?:[\s,/]+[\w'"#$%-]+){0,5}?[\s,/]+(?:PA|ST|prior auth\w*|step therapy|authorization)\b(?:\s*(?:,|or|and|\/)\s*(?:PA|ST|step therapy|prior auth\w*|authorization|QL|flag))*/gi,
      ' ',
    )
}
export const claimsPaFlagIn = (txt) => /\b(PA|prior auth\w*)\b/i.test(affirmative(txt))
export const claimsPaIn = (txt) => claimsPaFlagIn(txt) || /\b(authorization|criteria|exception)\b/i.test(affirmative(txt))
// A limit on the daily count is not prior authorization for the product itself.
export const claimsOnlyDoseLimitPa = (txt) => /\bPA only above \d+\/day\b/i.test(txt) && !claimsPaIn(String(txt).replace(/\bPA only above \d+\/day\b/gi, ' '))
export const claimsStepIn = (txt) => /\bstep\b|\bST\b/i.test(affirmative(txt))
// "Not listed as preferred" describes preference, not absence from the document.
export const claimsAbsenceIn = (txt) => /\bnot (?:listed|printed|found)\b(?!\s+as\s+(?:a\s+)?(?:preferred|covered|non[ -]?preferred))|\bnot on (?:the )?(?:PDL|formulary|list)\b|\babsent from\b/i.test(String(txt ?? ''))

