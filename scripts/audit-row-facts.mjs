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
    const segments = segmentsOf(row.notes)
    const seg = segments.find((s) => /^PA\b/.test(s) && s.length > 3)
    // Sentara Community: "PA; PA for age less than 6 years" is PA at every age plus an age rule.
    if (seg && segments.includes('PA') && /^PA for age\b/.test(seg)) paText = 'PA'
    else if (seg) paText = seg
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

// "PA for both the brand (Evista) and generic (raloxifene) listings" speaks of the listed product too.
const BOTH_VERSIONS = /\b(?:PA|prior authorization) required,\s*generic and brand\b|\bboth\b[^;.]*(?:\bbrand\b[^;.]*\band\b[^;.]*\bgeneric\b|\bgeneric\b[^;.]*\band\b[^;.]*\bbrand\b)/i

const dayAfter = (date) => {
  const [month, day, year] = date.split('/').map(Number)
  const next = new Date(Date.UTC(year, month - 1, day + 1))
  return `${next.getUTCMonth() + 1}/${next.getUTCDate()}/${next.getUTCFullYear()}`
}

/**
 * The claim text without two kinds of clause that are not about the listed row: the generic sibling of
 * a named brand ("Farxiga (dapagliflozin)": "Generic dapagliflozin needs PA"), and the rule that ran
 * out the day before the cited list starts ("Preferred from 1/1/2027; needs PA until 12/31/2026").
 */
export function ownClaimText(text, drug) {
  let out = text
  const ingredient = /^[A-Z][A-Za-z-]+[^()]*\(\s*([a-z][a-z-]+)/.exec(String(drug ?? ''))?.[1]
  if (out && ingredient && !/^(?:brand|generic)$/.test(ingredient))
    out = out.replace(new RegExp(`(^|[;.]\\s+)(?:the\\s+)?generic\\s+${ingredient}\\b[^;.]*`, 'gi'), '$1')
  const from = /\bpreferred from (\d{1,2}\/\d{1,2}\/\d{4})/i.exec(out ?? '')?.[1]
  if (from) out = out.replace(/\bneeds PA until (\d{1,2}\/\d{1,2}\/\d{4})/gi, (clause, until) => (dayAfter(until) === from ? '' : clause))
  return out
}

// Keep claims about the named product separate from negation, brands and sibling products.
export function affirmative(txt) {
  return String(txt ?? '')
    // "Preferred/no-PA" negates like "no PA"; "(Tier 2 preferred brand)" is a tier label, not a claim about a brand.
    .replace(/\b(no|without)-(?=(?:PA|ST)\b)/gi, '$1 ')
    .replace(/\(\s*Tier \d+\s+(?:non-?)?preferred brand\s*\)/gi, ' ')
    .split(/[;.]/)
    .filter((c) => BOTH_VERSIONS.test(c) || !/\bbrand\b|["'#]#["']|["']#["']|\bblank\b/i.test(c))
    .map(withoutSiblingStatement)
    .join('; ')
    .replace(
      /\b(no|not|without)\b(?:[\s,/]+[\w'"#$%-]+){0,5}?[\s,/]+(?:PA|ST|prior auth\w*|step therapy|authorization)\b(?:\s*(?:,|or|and|\/)\s*(?:PA|ST|step therapy|prior auth\w*|authorization|QL|flag))*/gi,
      ' ',
    )
}
export const claimsPaFlagIn = (txt) => /\b(PA|prior auth\w*)\b/i.test(affirmative(txt))
// "$0 copay for PrEP through an exception" changes the copay, not whether the plan pays.
const COPAY_EXCEPTION = /\$0 (?:copay|cost[- ]shar\w+)[^;.()]*\bexception\b[^;.()]*/gi
export const claimsPaIn = (txt) => claimsPaFlagIn(txt) || /\b(authorization|criteria|exception)\b/i.test(affirmative(String(txt ?? '').replace(COPAY_EXCEPTION, ' ')))
// A limit on the daily count is not prior authorization for the product itself.
export const claimsOnlyDoseLimitPa = (txt) => /\bPA only above \d+\/day\b/i.test(txt) && !claimsPaIn(String(txt).replace(/\bPA only above \d+\/day\b/gi, ' '))
// "service authorization required under age 18 only" asks nothing of an adult.
const ONLY_UNDER_AGE = /\b(?:service authorization|prior auth\w*|PA) (?:is )?required (?:for (?:members )?)?under (?:age )?\d+ only\b/gi
export const claimsOnlyAgePa = (txt) => {
  const rest = String(txt ?? '').replace(ONLY_UNDER_AGE, ' ')
  return rest !== String(txt ?? '') && !claimsPaIn(rest) && !claimsStepIn(rest)
}
export const claimsStepIn = (txt) => /\bstep\b|\bST\b/i.test(affirmative(txt))
// "Not listed as preferred" describes preference, not absence from the document.
export const claimsAbsenceIn = (txt) => /\bnot (?:listed|printed|found)\b(?!\s+as\s+(?:a\s+)?(?:preferred|covered|non[ -]?preferred))|\bnot on (?:the )?(?:PDL|formulary|list)\b|\babsent from\b/i.test(String(txt ?? ''))


// State preferred drug lists whose managed-care plans keep a list of their own.
const STATE_LIST = /virginiamedicaidpharmacyservices\.com/i
const NAMES_STATE_LIST = /\b(?:Virginia|state|statewide) PDL\b/i

const edition = (url) => /\d{8}/.exec(url)?.[0] ?? ''

/**
 * Virginia managed-care plans use the state's authorization criteria for PDL drugs
 * (docs/lessons/gathering.md). True when the claim says no PA or step and the newest state edition
 * that prints the drug requires one. An older edition's requirement is superseded. A row marked
 * planMayAdd asks nothing of a plan: in an open class the manual lets it add preferred drugs.
 */
export function stateRequiresMore(verdicts, expect) {
  if (expect !== 'covered-nopa') return false
  const state = verdicts.filter((v) => STATE_LIST.test(v.url))
  const newest = state.map((v) => edition(v.url)).sort().at(-1)
  const current = state.filter((v) => edition(v.url) === newest)
  return current.some((v) => v.status === 'FLAG_MISMATCH' && !v.planMayAdd) && !current.some((v) => v.status === 'OK')
}

/** A state-list row that is only "not preferred" in a class the list does not mark closed. */
export const openClassNonPreferred = (raw) => /^Non-preferred \|/.test(String(raw ?? '')) && !/CLOSED CLASS/i.test(String(raw))

/**
 * A managed-care plan's own list wins over the statewide list, and the record says where they differ
 * (AGENTS.md). So when every row from the plan's own documents agrees with the claim, a disagreeing
 * state row is expected, provided the record's text names the state list and the state does not
 * require more than the claim says.
 */
export function planListDecides(verdicts, text, expect) {
  if (stateRequiresMore(verdicts, expect)) return false
  const own = verdicts.filter((v) => !STATE_LIST.test(v.url))
  return own.length > 0 && own.length < verdicts.length && own.every((v) => v.status === 'OK') && NAMES_STATE_LIST.test(String(text ?? ''))
}

/** A generic's "not preferred" row answering a claim written for the brand (write-the-brand classes). */
export function genericRowForBrand(raw, drug) {
  const product = String(raw ?? '').split(' | ')[2] ?? ''
  const first = (t) => /[a-z]+/i.exec(t)?.[0].toLowerCase()
  const claimed = String(drug ?? '').replace(/^generic\s+/i, '')
  return /^Non-preferred \|/.test(String(raw)) && /^[a-z]/.test(product) && /^[A-Z]/.test(claimed) && first(claimed) !== first(product)
}
