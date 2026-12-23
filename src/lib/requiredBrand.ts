/** The brand a brand-over-generic pick must be filled as, else undefined. Its generic needs
 * authorization, so the generic's price is not what this pick costs. A "brand" field that itself
 * says "generic ..." names the generic. Kept apart from cash.ts so the status code can ask without
 * loading the price rules (scripts/test-plan.mjs follows imports). */
export function requiredBrand(record: { boglActive: boolean; preferredAgent: { brand?: string | null } }): string | undefined {
  const brand = record.boglActive ? record.preferredAgent.brand : undefined
  return brand && !/^generic\b/i.test(brand) ? brand : undefined
}

// An alternative's own note can say the plan takes the brand over its generic ("BvG", "(BP)", "write the brand",
// "generic eletriptan is nonpreferred"). Read from the note, listing by listing; a listing with no such
// statement ("brand only", "preferred brand") is not one.
const BRAND_OVER_GENERIC = new RegExp(
  [
    String.raw`(?<!\bnot )\bbrand(?:[- ]name)?\s+(?:is\s+)?preferred over\b`,
    String.raw`(?<!\bnot )\bpreferred over (?:the |its )?generic\b`,
    String.raw`\(brand preferred\)|\(BP\)|\bBP flag \(brand preferred\)|\bMHDL BP \(brand preferred\)`,
    String.raw`\bBvG\b|\bBBG-marked\b|\bbrand-with-generic-copay\b|\bbrand-only preference\b`,
    String.raw`\bbrand(?: name)? required\b|\bwrite the brand\b|\bprefers brand\b|\blists the brand, not the generic\b`,
    String.raw`\bunder (?:the )?(?:BLTG\b|Brand Less Than Generic\b)|\bBLTG flag\b|\bbrand priced below its generic\b`,
    String.raw`\bequivalent of the non-preferred generic\b`,
    // "generic lisdexamfetamine is listed as not preferred / requires PA". The gap stays inside one clause, so
    // "Write the generic: brand X is non-preferred" says the opposite and does not match.
    String.raw`\b(?:generic|gen)\b(?:(?!--)[^.;:—]){0,80}?\b(?:(?:is|are) (?:printed |listed as |listed |also |separately )?(?:not preferred|non-?preferred|OFF\b|under PA|under Requires PA|PA\b|PA-required)|requires? PA|needs\b[^.;]{0,40}\bPA)`,
  ].join('|'),
  'i',
)
// The listing is the generic itself ("Mirabegron (generic)"), so its own price is the one to show.
const GENERIC_LISTING = /^generic\b|\(generic\)/i
// The brand a listing names. A new one fails the data test in requiredBrand.data.test.ts.
const BRAND_NAMES = /\b(?:advair diskus|advair hfa|anoro ellipta|arnuity ellipta|breo ellipta|cipro|clindacin|complera|concerta|detrol la|dexilant|dificid|divigel|edarbi|exelon|farxiga|focalin xr|gralise|horizant|incruse ellipta|invega sustenna|lumigan|minivelle|nexium|novolog|premarin|prevacid solutab|pristiq|procentra|protonix|relpax|risperdal consta|rozerem|simlandi|spiriva handihaler|symbicort|symfi|toujeo|travatan z|tresiba|vagifem|ventolin hfa|victoza|viibryd|vivelle-dot|vogelxo|vyvanse|xarelto|xeljanz xr|xigduo xr|xopenex)\b/i

/** The brand a listed alternative must be filled as, when its own note says the plan takes it over the generic.
 * Falls back to the listing itself, so an unrecognised brand still never shows a generic's price. */
export function alternativeRequiredBrand(drug: string, note: string | undefined): string | undefined {
  if (!note || GENERIC_LISTING.test(drug)) return undefined
  const said = note
    // a document's title, and a flag the note says is printed for another form
    .replace(/['"]Brand Preferred over Generics['"]/gi, ' ')
    .replace(/\([^()]*\bBvG flag\b(?:[^()]|\([^()]*\))*\bnot the\b(?:[^()]|\([^()]*\))*\)/gi, ' ')
  if (!BRAND_OVER_GENERIC.test(said)) return undefined
  // MassHealth lists the Cipro suspension under its molecule.
  if (/^ciprofloxacin\b/i.test(drug)) return 'Cipro'
  return BRAND_NAMES.exec(drug)?.[0] ?? drug
}
