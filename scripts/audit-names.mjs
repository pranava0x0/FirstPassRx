// Protect mineral products before the audit drops counterions from ordinary drug names.
export function auditDrugText(text) {
  return text.replace(/\bk[- ]?tab\b/g, 'ktab').replace(/\bcpcr\b/g, 'capsule er')
    .replace(/\b(potassium|sodium|calcium|magnesium)[ -]+(chloride|citrate|bicarbonate|carbonate|phosphate|sulfate|oxide)\b/g, '$1$2')
}

export function auditRowNames(row) {
  // MassHealth # describes the named brand's PA rule. Its parenthetical generic must
  // not become an exact alias that contradicts the separately listed generic row.
  const brandPa = ('pa' in row || row.section === 'MassHealth Alphabetic List') && /(^|[\s,])#(\s|,|$)/.test(row.notes ?? '')
  const referenceOnly = ['sourcerx-mupdf', 'blueadvantage-mupdf'].includes(row.layout) && /^[a-z]/.test(row.drug ?? '')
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
