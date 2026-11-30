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
    (row.layout === 'uhc-md-pdp-mupdf' && row.generic === true) || row.layout === 'texas-pdl-mupdf'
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
  const expandOral = (f) => f.size === 1 && f.has('oral') ? new Set([...f, 'tablet', 'capsule', 'liquid', 'powder']) : f
  const [x, y] = [expandOral(a), expandOral(b)]
  return [...x].some((f) => y.has(f)) && x.has('vaginal') === y.has('vaginal')
}

// A generic alias cannot establish that a named product is present on the list.
export function auditMatchConfidence({ match, strengthMiss, via, brandish, claim }) {
  return match === 'exact' && !strengthMiss && !(via === 'alias' && (brandish || claim === 'absent' || claim === 'nonformulary')) ? 'high' : 'low'
}
