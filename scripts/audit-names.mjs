// Protect mineral products before the audit drops counterions from ordinary drug names.
export function auditDrugText(text) {
  const normalized = text
    // The product a biosimilar copies is not a product the claim names.
    .replace(/\b(?:interchangeable )?biosimilar (?:to|for|of) [^,;()+/]+/g, ' ')
    .replace(/\b(?:nebulizers?|nebulized|nebulization|nebu|nebs?)\b/g, ' inhalation solution ')
    .replace(/\brespules?\b/g, '$& inhalation suspension')
    .replace(/\bpotassium cl\b/g, 'potassium chloride')
    .replace(/\bk[- ]?tab\b/g, 'ktab').replace(/\bcpcr\b/g, 'capsule er')
    .replace(/\b(potassium|sodium|calcium|magnesium)[ -]+(chloride|citrate|bicarbonate|carbonate|phosphate|sulfate|oxide)\b/g, '$1$2')
  return /\bpotassiumchloride\b/.test(normalized) ? normalized.replace(/\bpack\b/g, 'packet') : normalized
}

const DELIVERIES = [['handihaler', /\bhandihaler\b/i], ['respimat', /\brespimat\b/i], ['hfa', /\b(?:hfa|mdi)\b|\baerosol\b(?![ -]*powder)/i],
  ['dry-powder', /\b(?:diskus|ellipta|respiclick|flexhaler|digihaler)\b|\bpowder[ -]+breath/i],
  ['nebulizer', /\b(?:nebulizers?|nebulized|nebulization|nebu|nebs?|respules?)\b|\binh(?:alation)? sol(?:ution|n)?\b/i]]

/** The inhaled device a name states; null when it states none, or more than one. */
export function deliveryOf(text) {
  const stated = String(text ?? '').replace(/\(not [^)]*\)/gi, ' ') // Connecticut: "HANDIHALER (not RESPIMAT)"
  const named = DELIVERIES.filter(([, re]) => re.test(stated)).map(([name]) => name)
  // A branded device outranks the form words beside it ("Respimat aerosol"), and "HFA aerosol
  // solution" is an inhaler, not a nebulizer solution.
  const branded = named.filter((name) => name === 'handihaler' || name === 'respimat')
  const inhalers = named.filter((name) => name !== 'nebulizer')
  const devices = branded.length ? branded : inhalers.length ? inhalers : named
  return devices.length === 1 ? devices[0] : null
}

/** A sublingual claim is not answered by a row that lists tablets and never says sublingual. */
export const swallowedTabletOnly = (drug) => /\btab(?:let)?s?\b/i.test(drug ?? '') && !/sublingual|\b(?:sl|subl?)\b/i.test(drug ?? '')

/** Oral granules are no answer for a cream or ointment. */
export const oralGranules = (drug) => /\bgranules?\b/i.test(drug ?? '') && !/\b(?:cream|gel|ointment|lotion|foam|topical)\b/i.test(drug ?? '')

/**
 * Spellings tried only when the names as written find no row at all: propionate is the fluticasone or
 * clobetasol a list means when it names no ester (furoate stays), and "mixed amphetamine salts" is
 * amphetamine-dextroamphetamine. An ester a molecule is sold only as ("olmesartan medoxomil") may be left off.
 */
export function looseCore(core) {
  const out = new Set(core)
  for (const ester of ['medoxomil', 'cilexetil', 'etexilate', 'axetil']) if (out.size > 1) out.delete(ester)
  if (out.has('fluticasone') || out.has('clobetasol')) out.delete('propionate')
  if (out.has('amphetamine') && (out.has('salt') || out.has('mixed'))) {
    for (const word of ['salt', 'mixed']) out.delete(word)
    out.add('dextroamphetamine')
  }
  return out
}

// Connecticut prints the route in brackets, abbreviated, beside reference brands and OTC marks. The
// route must stay on the name (an eye drop is not an oral solution); a preferred brand has its own row.
const CT_ROUTES = [[/^ORAL$/, 'oral'], [/^TOPICAL$/, 'topical'], [/^OPHTHALMIC$/, 'ophthalmic'], [/^NASAL$/, 'nasal'],
  [/^INHALATION$/, 'inhalation'], [/^VAGINAL$/, 'vaginal'], [/^(?:SUBCUT|INTRAMUSC|INTRAVEN|INJECTION)/, 'injection']]
// Its spellings of words a record writes out in full.
const CT_SPELLINGS = [[/\bAPAP\b/g, 'ACETAMINOPHEN'], [/\bHYDROCODONE\b/g, 'HYDROCODONE BITARTRATE'], [/\bSUCC\b/g, 'SUCCINATE'],
  [/\bSOD PH\b/g, 'SODIUM PHOSPHATE'], [/\bNEB\b/g, 'NEBULIZER'], [/\bFLUTICASONE (?=HFA|DISKUS)/g, 'FLUTICASONE PROPIONATE ']]

function connecticutNames(drug) {
  // A pack count tells two listings apart, so it stays with the route.
  const name = drug.replace(/\(([^)]*)\)/g, (_, inner) => ` ${/\bcount\b/i.test(inner) ? inner : CT_ROUTES.find(([re]) => re.test(inner))?.[1] ?? ''} `)
  const spelled = CT_SPELLINGS.reduce((text, [re, full]) => text.replace(re, full), name)
  const names = spelled === name ? [name] : [name, spelled]
  // Records name an infusion vial "IV vial".
  return /\(INTRAVEN/.test(drug) ? [...names, `${name} IV`] : names
}

// Virginia's abbreviations. A lowercase "cr" is cream; capital CR is controlled release.
const VA_WORDS = [[/\bcr\b/g, 'cream'], [/\bconc\b/g, 'concentrate'], [/\bchew\b/g, 'chewable'], [/\bpk\b/gi, 'pack'], [/\blot\b/g, 'lotion'],
  [/\bamphetamine salts combo\b/g, 'amphetamine-dextroamphetamine']]

// A column-style PDL writes the listing as "NAME (brand for x) - Tier 2; PA; QL". The tier and limit
// codes are not part of the name, and the parenthesis names another product with a row of its own.
const REFERENCE_PAREN = /\((?:brand|generic) for\b[^()]*(?:\([^()]*\)[^()]*)*\)?/gi
function columnListNames(drug) {
  // The tail of a wrapped parenthesis ("olanzapine) - Tier 2") is no product's name.
  const close = drug.indexOf(')')
  if (close >= 0 && (drug.indexOf('(') < 0 || close < drug.indexOf('('))) return []
  const listing = drug.replace(/\s+-\s+Tier\b.*$/i, '')
  const name = listing.replace(REFERENCE_PAREN, ' ')
  const bare = name.replace(/\([^)]*\)/g, ' ')
  const names = bare === name ? [name] : [name, bare]
  // A record may name a brand row by brand and ingredient together ("Cyltezo adalimumab-adbm").
  const ingredient = /\(brand for\s+([^()]+)/i.exec(listing)?.[1]
  if (ingredient) names.push(`${bare} ${ingredient}`)
  return names
}

const REFERENCE_LAYOUTS = ['pdlcols', 'virginia-pdl-criteria-mupdf']

/** The brand a row says it is the generic of, for layouts that write it into the name. */
export function listedReference(listed) {
  if (listed.genericReference) return listed.genericReference
  if (!REFERENCE_LAYOUTS.includes(listed.layout)) return undefined
  return [...String(listed.drug ?? '').matchAll(/\((?:generic|gen)\s+(?:(?:for|of)\s+)?([^()]+)/gi)].map((m) => m[1]).join('; ') || undefined
}

export function auditRowNames(listed) {
  if (listed.layout === 'connecticut-pdl-mupdf') return connecticutNames(listed.drug ?? '')
  if (listed.layout === 'pdlcols') return columnListNames(listed.drug ?? '')
  const row = listed.layout === 'virginia-pdl-criteria-mupdf'
    ? { ...listed, drug: VA_WORDS.reduce((text, [re, full]) => text.replace(re, full), listed.drug ?? '') }
    : listed

  // Ohio glossary p.3: BvG is brand preferred over generic. Ingredient text identifies the
  // brand; it cannot establish the generic's coverage. Strip the legend markers, which are
  // separate flags, so e.g. ST does not stop a U-100 row matching its brand. Forms still inherit.
  if (row.layout === 'ohio-updl-mupdf' && /\bBvG\b/i.test(row.drug ?? ''))
    return [row.drug.replace(/\([^)]*\)/g, ' ').replace(/\b(?:BvG|AR|PA|ST)\b/gi, ' ')]

  // MassHealth # describes the named brand's PA rule. Its parenthetical generic must
  // not become an exact alias that contradicts the separately listed generic row.
  const brandPa = ('pa' in row || row.section === 'MassHealth Alphabetic List') && /(^|[\s,])#(\s|,|$)/.test(row.notes ?? '')
  const referenceOnly = (['sourcerx-mupdf', 'blueadvantage-mupdf', 'prime-mupdf', 'nyrx-pdl-mupdf'].includes(row.layout) && /^[a-z]/.test(row.drug ?? '')) ||
    (row.layout === 'countycare-mupdf' && row.generic === true) ||
    // New Mexico prints a generic as "tretinoin gel (Atralin)"; a listed brand has its own row.
    (row.layout === 'newmexico-pdl-mupdf' && /^[a-z]/.test(row.drug ?? '')) ||
    (row.layout === 'uhc-md-pdp-mupdf' && row.generic === true) ||
    // Vermont: "Klonopin (clonazepam)" says nothing about clonazepam, which has its own row. Delaware too.
    (['vermont-pdl-mupdf', 'delaware-pdl-mupdf'].includes(row.layout) && row.ownIngredientRow === true) ||
    // Virginia: "(gen Brand)" or "(Concerta)" beside a generic is the reference brand, and a brand's
    // "(ingredient)" says nothing about an ingredient that has its own line.
    (row.layout === 'virginia-pdl-criteria-mupdf' &&
      (/^[a-z]/.test(row.drug ?? '') || row.ownIngredientRow === true || /\((?:gen|generic)\b/i.test(row.drug ?? ''))) ||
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
    // "(authorized generic only)" limits the listing to that version.
    if (bare !== name && !/\(authorized generic only\)/i.test(name)) names.push(bare)
  }
  // Nebraska prints a row's forms after its name ("adapalene GEL (OTC/Rx), GEL PUMP"), and "pump"
  // would otherwise read as part of the name.
  if (row.layout === 'nebraska-pdl-mupdf' && /,\s*GEL[- ]PUMP\b/.test(row.drug ?? ''))
    names.push(row.drug.replace(/\([^)]*\)/g, ' ').replace(/,\s*GEL[- ]PUMP\b/, ''))
  // West Virginia lists a product's forms after its name ("sumatriptan injection pens, ..., vials").
  if (row.layout === 'westvirginia-pdl-mupdf' && /,\s*vials\b/i.test(row.drug ?? ''))
    names.push(row.drug.replace(/,\s*vials\b/i, ''))
  return names
}

export function inheritAuditForms(alias, original) {
  return alias.forms.size ? alias : { ...alias, forms: new Set(original.forms) }
}

export function auditFormsCompatible(a, b) {
  if (!a.size || !b.size) return true
  if (a.has('vaginal') !== b.has('vaginal')) return false
  const routes = new Set(['oral', 'vaginal', 'eye', 'nasal', 'inhal', 'rectal'])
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

// "Calan/Isoptin", "Avita, Retin-A" and "Retin- A Micro" as a list of comparable brand names.
const referenceList = (text) => String(text ?? '').toLowerCase().replace(/[®™]/g, '').replace(/-\s+/g, '-')
  .split(/[,;/]|\band\b|\bor\b/).map((name) => name.replace(/\s+/g, ' ').trim()).filter(Boolean)

/** The brands a record says its product is the generic of: "(generic Proventil HFA)". */
export function claimedReferences(drug) {
  return [...String(drug ?? '').matchAll(/\(\s*generic(?:\s+(?:of|for))?\s+([^()]+)\)/gi)].flatMap((match) => referenceList(match[1]))
}

/**
 * Narrow name matches to the rows listed as the generic of the same brand, when any is: one molecule
 * can be preferred as one brand's generic and non-preferred as another's. The whole brand name must
 * agree ("Xopenex" is not "Xopenex HFA"), and with no agreeing row every match stands.
 */
export function narrowByReference(match, claimed) {
  const agrees = (entry) => referenceList(entry.row.genericReference).some((name) => claimed.includes(name))
  if (!claimed.length || !Object.values(match).some((rows) => rows.some(agrees))) return match
  // An exact row is never dropped because only a weaker match names the claimed brand.
  if (match.exact?.length && !match.exact.some(agrees)) return match
  return Object.fromEntries(Object.entries(match).map(([tier, rows]) => [tier, rows.filter(agrees)]))
}

// A generic alias cannot establish that a named product is present on the list.
export function auditMatchConfidence({ match, strengthMiss, formMiss, via, brandish, claim }) {
  return match === 'exact' && !strengthMiss && !formMiss && !(via === 'alias' && (brandish || claim === 'absent' || claim === 'nonformulary')) ? 'high' : 'low'
}

// Words a list adds after a product's name that do not make it another product (devices and delivery
// wording). "Weekly", "XR" and ratios are not here: those tell products apart.
const ROW_FILLER = new Set('kwikpen flexpen flextouch solostar penfill sensoready sureclick breath activated metered pump particles gram insulin insuln'.split(' '))
/** True when every word the row adds to the claimed name is filler. */
export const onlyFillerAdded = (claimed, row) => [...claimed].every((t) => row.has(t)) && [...row].every((t) => claimed.has(t) || ROW_FILLER.has(t))

// Humulin and Novolin tell their products apart by a letter or a ratio, which name matching drops.
export function insulinMarks(text) {
  // U-500 is a separate concentrated product under the same name.
  const marks = /\bu-?500\b/.test(text) ? ['u500'] : []
  if (!/\b(?:humulin|novolin)\b/.test(text)) return marks
  return [...marks, ...[/\b(?:humulin|novolin)\s+n\b/.test(text) && 'nph', /\b(?:humulin|novolin)\s+r\b/.test(text) && 'regular',
    /\b70\s*\/\s*30\b/.test(text) && 'mix7030'].filter(Boolean)]
}

const NON_ORAL_RE = /topical|dermatolog|vaginal|nasal|inhal|nebuli|metered dose|ophthalmic|\botic\b|injectable|injection|transdermal|rectal/i
const ORAL_SOLID = new Set(['tablet', 'capsule', 'oral'])
/**
 * A row that names no form is a list's ordinary listing of the drug. It can answer for a tablet or
 * capsule, unless its heading is another route or it prints a liquid or percent strength.
 */
export function formlessRowAnswers(claimedForms, row, claim = '') {
  // A nebulizer heading states the form for an inhaled claim only, never for a syrup or other oral liquid.
  const inhaled = (claimedForms.has('inhal') || /nebuli|inhalation/i.test(claim)) && !/\b(?:oral|syrup|elixir|suspension)\b/i.test(claim)
  if (inhaled && claimedForms.has('liquid') && deliveryOf(`${row.section ?? ''} ${row.subsection ?? ''} ${row.raw ?? ''}`) === 'nebulizer') return true
  const solid = [...claimedForms].every((f) => ORAL_SOLID.has(f)) && (claimedForms.has('tablet') || claimedForms.has('capsule'))
  return solid && !NON_ORAL_RE.test(`${row.section ?? ''} ${row.drug ?? ''}`) && !/%|\/\s*\d*\s*ml\b/i.test(row.drug ?? '')
}

// The route a row's own wording or Virginia's heading gives, for a row that names no form.
// Brands a list may print with no route or form, each sold one way only.
const BRAND_FORMS = [[/\b(?:onzetra|tosymra)\b/i, 'nasal'], [/\bzembrace\b/i, 'inject']]

export function headingForm(row) {
  const brandForm = BRAND_FORMS.find(([brand]) => brand.test(row.drug ?? ''))
  if (brandForm) return brandForm[1]
  // Idaho states the form in the shaded subclass row ("Injectable (Maintenance Treatment)").
  if (row.layout === 'idaho-pdl-mupdf' && /^Injectable\b/.test(row.subsection ?? '')) return 'inject'
  // "methylphenidate transdermal" names no form word, and is not a tablet.
  if (/\btransdermal\b/i.test(row.drug ?? '')) return 'patch'
  if (row.layout !== 'virginia-pdl-criteria-mupdf') return undefined
  const section = String(row.section ?? '')
  if (/^Ophthalmic\b/.test(section)) return 'eye'
  // "Immunomodulators, Atopic Dermatitis" holds injections too, so only a heading that says Topical.
  if (/^Dermatologic\b.*\bTopical\b/.test(section)) return 'topical'
  return /> (?:Vaginal(?: Antibiotics)?)$/.test(section) ? 'vaginal' : undefined
}

/** A premix ratio ("Novolin 70/30") is not a strength of the other insulins named beside it. */
export function strengthsFor(core, text, numbers) {
  const ratio = /\b(70|75|50)\s*\/\s*(30|25|50)\b/.exec(text)
  return !ratio || core.has('mix7030') ? numbers : numbers.filter((n) => n !== ratio[1] && n !== ratio[2])
}

/** "X IR & ER", or "X tab & ER": the row lists the immediate release beside the extended one. */
export const listsImmediate = (ir, drug) => ir || /\b(?:tab|cap|soln|susp|tablet|capsule)s?\s*(?:&|\/|,|and)\s*ER\b/i.test(drug ?? '')

/** "X tab & ER/soln": the extended-release half names no form, so it can be the capsule or the tablet. */
export const openExtendedRelease = (claimedForms, mods, drug) => mods.has('er') && /(?:&|,|\band\b)\s*ER\b(?!\s*(?:tab|cap))/i.test(drug ?? '') &&
  [...claimedForms].every((f) => ORAL_SOLID.has(f))

/** A row for the chewable tablet alone. "tablet, chewable tablet" and "tabs/chewable tabs" list both. */
export const chewableOnly = (drug) => /\bchew/i.test(drug ?? '') &&
  !/(?:tab(?:let)?s?|cap)\s*(?:,\s|\/|&|\band\b)\s*chew|chew\w*(?:\s+tab(?:let)?s?)?\s*(?:\/|&|\band\b|,\s)\s*(?:tab|cap)/i.test(drug)

// Salts that are separate products with their own listings. A name or row that gives no salt stays open.
const DISTINCT_SALTS = [
  ['diclofenac', ['potassium', 'sodium', 'epolamine']],
  ['metoprolol', ['tartrate', 'succinate']],
  ['paroxetine', ['mesylate', 'hcl|hydrochloride']],
  ['hydroxyzine', ['pamoate', 'hcl|hydrochloride']],
  ['doxycycline', ['hyclate', 'monohydrate']],
]

/** True when the claim and the row both name a salt of the same drug and share none. */
export function saltConflict(claimed, listed) {
  return DISTINCT_SALTS.some(([drug, salts]) => {
    const named = (text) => (new RegExp(`\\b${drug}\\b`, 'i').test(text ?? '')
      ? salts.filter((salt) => new RegExp(`\\b(?:${salt})\\b`, 'i').test(text)) : [])
    const a = named(claimed)
    const b = named(listed)
    return a.length > 0 && b.length > 0 && !a.some((salt) => b.includes(salt))
  })
}

/** "Estrace (generic) (estradiol) 1 mg" is the generic of Estrace: the ingredient name, or null. */
export function genericPickName(drug) {
  const match = /^[^()]*\(\s*generic\s*\)\s*\(((?:[^()]|\([^()]*\))*)\)(.*)$/i.exec(drug ?? '')
  return match && `${match[1].replace(/\s*\([^()]*\)/g, '')}${match[2]}`.trim()
}

/** The brand a claim says it is about: "... (Cipro suspension, brand)" or "Pregabalin brand (LYRICA)". */
export function namedBrand(drug) {
  const text = String(drug ?? '')
  return (/\(([A-Z][^(),]*),\s*brand\)/.exec(text) ?? /^[^()]*\bbrand\s*\(([A-Z][^()]*)\)/.exec(text))?.[1] ?? null
}

const AUTHORIZED_WORDS = /\bauthori[sz]ed generics?\b/i
export const marksAuthorizedGeneric = (text) => AUTHORIZED_WORDS.test(text ?? '') || /\(AG\)/.test(text ?? '')

/**
 * A claim that spells out "authorized generic", as the molecule's name plus the brand it copies. A
 * claim printing "(AG)" already matches the row's own mark, and "other than the authorized generic"
 * names the other version.
 */
export function authorizedGeneric(drug) {
  if (!AUTHORIZED_WORDS.test(drug ?? '') || /\b(?:other than|not|except)(?: the| an)? authori[sz]ed/i.test(drug)) return null
  // Read the brand once the words are gone: "(Concerta authorized generic)" copies Concerta.
  const plain = drug.replace(new RegExp(AUTHORIZED_WORDS, 'gi'), ' ').replace(/\s+/g, ' ').replace(/\s+\)/g, ')').trim()
  const brand = /\(\s*(?!AG\))([A-Z][A-Za-z -]+?)\s*\)/.exec(plain)?.[1] ?? null
  return { drug: plain, brand }
}

/** Whether a row is marked (AG) and, when the claim names a brand, names that brand. */
export const isAuthorizedGenericOf = (text, brand) =>
  marksAuthorizedGeneric(text) && (!brand || text.toLowerCase().includes(brand.toLowerCase()))

/** Only the (AG) rows of the claimed brand; unchanged when none is, so another brand's AG row decides nothing. */
export function narrowByAuthorizedGeneric(match, brand) {
  const marked = Object.fromEntries(Object.entries(match).map(([tier, list]) =>
    [tier, list.filter((e) => isAuthorizedGenericOf(e.row.drug ?? '', brand))]))
  return Object.values(marked).some((list) => list.length) ? marked : match
}
