// Protect mineral products before the audit drops counterions from ordinary drug names.
export function auditDrugText(text) {
  const normalized = text.replace(/\bpotassium cl\b/g, 'potassium chloride')
    .replace(/\bk[- ]?tab\b/g, 'ktab').replace(/\bcpcr\b/g, 'capsule er')
    .replace(/\b(potassium|sodium|calcium|magnesium)[ -]+(chloride|citrate|bicarbonate|carbonate|phosphate|sulfate|oxide)\b/g, '$1$2')
  return /\bpotassiumchloride\b/.test(normalized) ? normalized.replace(/\bpack\b/g, 'packet') : normalized
}

export function auditRowNames(row) {
  // Ohio glossary p.3: BvG is brand preferred over generic. Ingredient text identifies the
  // brand; it cannot establish the generic's coverage. Strip the legend markers, which are
  // separate flags, so e.g. ST does not stop a U-100 row matching its brand. Forms still inherit.
  if (row.layout === 'ohio-updl-mupdf' && /\bBvG\b/i.test(row.drug ?? ''))
    return [row.drug.replace(/\([^)]*\)/g, ' ').replace(/\b(?:BvG|AR|PA|ST)\b/gi, ' ')]

  // MassHealth # describes the named brand's PA rule. Its parenthetical generic must
  // not become an exact alias that contradicts the separately listed generic row.
  const brandPa = ('pa' in row || row.section === 'MassHealth Alphabetic List') && /(^|[\s,])#(\s|,|$)/.test(row.notes ?? '')
  const referenceOnly = (['sourcerx-mupdf', 'blueadvantage-mupdf', 'prime-mupdf'].includes(row.layout) && /^[a-z]/.test(row.drug ?? '')) ||
    (row.layout === 'countycare-mupdf' && row.generic === true) ||
    // New Mexico prints a generic as "tretinoin gel (Atralin)"; a listed brand has its own row.
    (row.layout === 'newmexico-pdl-mupdf' && /^[a-z]/.test(row.drug ?? '')) ||
    (row.layout === 'uhc-md-pdp-mupdf' && row.generic === true) ||
    ['texas-pdl-mupdf', 'maryland-pdl-mupdf', 'tenncare-pdl-mupdf', 'molina-illinois-mupdf'].includes(row.layout)
  const names = []
  for (const name of [row.drug, row.brand, row.reference]) {
    if (!name) continue
    names.push(name)
    // Explicit BRAND - ingredient rows establish that named product. A generic row's
    // parenthetical reference brand does not establish the brand's coverage or PA status.
    if (name === row.drug && /\s+-\s+/.test(name)) names.push(name.split(/\s+-\s+/)[0])
    if (!brandPa && !referenceOnly) for (const match of String(name).matchAll(/\(([^)]*)\)/g)) names.push(match[1])
    const bare = String(name).replace(/\([^)]*\)/g, ' ')
    if (bare !== name) names.push(bare)
  }
  return names
}

export function inheritAuditForms(alias, original) {
  return alias.forms.size ? alias : { ...alias, forms: new Set(original.forms) }
}

export function auditFormsCompatible(a, b) {
  if (!a.size || !b.size) return true
  if (a.has('vaginal') !== b.has('vaginal')) return false
  const routes = new Set(['oral', 'vaginal', 'eye', 'nasal', 'inhal'])
  const routeA = [...a].filter(f => routes.has(f))
  const routeB = [...b].filter(f => routes.has(f))
  if (routeA.length && routeB.length && !routeA.some(f => routeB.includes(f))) return false
  const formA = [...a].filter(f => !routes.has(f))
  const formB = [...b].filter(f => !routes.has(f))
  if (formA.length && formB.length) return formA.some(f => formB.includes(f))
  const oralForms = new Set(['tablet', 'capsule', 'liquid', 'powder'])
  if (!formA.length && a.has('oral')) return !formB.length || formB.some(f => oralForms.has(f))
  if (!formB.length && b.has('oral')) return !formA.length || formA.some(f => oralForms.has(f))
  // A route-only label leaves the dosage form unspecified.
  return routeA.length > 0 && routeB.length > 0
}

// A generic alias cannot establish that a named product is present on the list.
export function auditMatchConfidence({ match, strengthMiss, formMiss, via, brandish, claim }) {
  return match === 'exact' && !strengthMiss && !formMiss && !(via === 'alias' && (brandish || claim === 'absent' || claim === 'nonformulary')) ? 'high' : 'low'
}
