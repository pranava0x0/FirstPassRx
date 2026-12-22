// Shared by catalog generation and lookup. Only names explicitly present on the
// record are indexed. An INN is searchable, but does not stand in for a brand.
export function preferredLabel({ inn, brand, strength }) {
  return [brand && brand !== inn ? `${brand} (${inn})` : inn, strength].filter(Boolean).join(' · ')
}
export function medicationEntries(record) {
  if (record.verification === 'example') return []
  return [
    ...(record.noCoveredAgent ? [] : [{ label: preferredLabel(record.preferredAgent), kind: 'pick' }]),
    ...(record.alternatives || []).map((a, index) => ({ label: a.drug, kind: 'alternative', index })),
    ...record.paRequired.map((a, index) => ({ label: a.drug, kind: 'barrier', index })),
  ]
}

// One product under its many spellings across plans ("DOVATO (dolutegravir/lamivudine)", "Dolutegravir-
// lamivudine (Dovato) 50-300 mg", "Dovato® tabs"...). The key is the product's words (brand, molecules,
// distinguishing salts) plus its form/device as tokens (~po, ~inj, ~td, ~vag, ~mdi, ~dpi, ~neb, ~er...),
// read from the whole label, so Ozempic tablets ≠ Ozempic pen and Humulin N ≠ Humulin R. Strengths,
// quantity-limit notes and dosing notes in the " · strength" part never enter it. A brand never merges
// with its generic. Data-driven merges (a spelling with no form, a branded salt spelling) live in the
// generated medication-aliases.json (see brandAliases), applied here.
const FORM = {
  tablet: '~po', tablets: '~po', tab: '~po', tabs: '~po', capsule: '~po', capsules: '~po', cap: '~po', caps: '~po', caplet: '~po',
  pen: '~inj', pens: '~inj', injection: '~inj', injectable: '~inj', injector: '~inj', autoinjector: '~inj', syringe: '~inj',
  vial: '~inj', syringes: '~inj', vials: '~inj', subcutaneous: '~inj', kwikpen: '~inj', flextouch: '~inj', solostar: '~inj', prefilled: '~inj',
  infusion: '~iv', intravenous: '~iv', iv: '~iv',
  patch: '~td', transdermal: '~td',
  vaginal: '~vag', insert: '~vag', ring: '~vag',
  nasal: '~nasal',
  nebulizer: '~neb', nebulized: '~neb', nebulizing: '~neb', respules: '~neb', nebules: '~neb',
  hfa: '~mdi', mdi: '~mdi', aerosol: '~mdi', aero: '~mdi',
  powder: '~dpi', diskus: '~dpi', dpi: '~dpi', flexhaler: '~dpi', ellipta: '~dpi', respiclick: '~dpi', handihaler: '~dpi',
  digihaler: '~dpi', twisthaler: '~dpi', pressair: '~dpi', inhub: '~dpi',
  respimat: '~smi',
  er: '~er', xr: '~er', xl: '~er', sr: '~er', cr: '~er', la: '~er', extended: '~er',
  dr: '~dr', ec: '~dr', delayed: '~dr',
}
// Words that are form-like but must stay as written (topical gel ≠ topical solution).
const KEEP_FORM = new Set(['gel', 'cream', 'ointment', 'lotion', 'foam', 'shampoo', 'solution', 'suspension', 'granules', 'packet', 'packets', 'chewable', 'odt', 'film', 'spray', 'drops', 'sublingual', 'buccal', 'ophthalmic', 'otic', 'topical', 'rectal', 'suppository', 'enema', 'lozenge', 'troche'])
const KEY_STRIP = new Set(['bag', 'bags', 'bottle', 'bottles', 'oral', 'brand', 'name', 'generic', 'and', 'mg', 'mcg', 'ml', 'unit', 'units', 'hcl', 'hydrochloride',
  'sulfate', 'inhalation', 'inhaler', 'inhal', 'actuation', 'act', 'base', 'release', 'release', 'dose', 'per', 'day', 'daily', 'only'])
const SALTS = new Set(['sodium', 'potassium'])
// Counter-ion words a plan may print or leave out ("amlodipine besylate" / "amlodipine"). Merged only when
// one product's spellings carry at most one of them (see brandAliases) and the spelling without it is also
// listed. Only salts that never tell two marketed products apart: sodium/potassium (naproxen sodium,
// diclofenac potassium), mesylate (Brisdelle paroxetine), acetate (norethindrone acetate is another
// molecule), tartrate/succinate (metoprolol) and calcium/magnesium/phosphate stay in the key.
const OPTIONAL_SALTS = new Set(['besylate', 'fumarate'])

// Plural spellings of a form-like word that stays in the key ("Ezallor Sprinkles" / "Sprinkle").
const PLURAL = { sprinkles: 'sprinkle' }

function words(text) {
  return String(text)
    .toLowerCase()
    .replace(/[®™]/g, ' ')
    .replace(/\((?:ql|quantity|limit|max)[^)]*\)/g, ' ')
    // a pack count after a brand ("Cyltezo (2 pen)") is not a form of the product
    .replace(/\(\s*\d+\s*(?:pens?|syringes?|vials?|kits?|cartridges?|tabs?|tablets?|capsules?)\s*\)/g, ' ')
    .replace(/\d+(?:\.\d+)?\s*(?:mg|mcg|ml|g|%|units?)?(?:\s*\/\s*\d+(?:\.\d+)?\s*(?:mg|mcg|ml|g|%)?)*/g, ' ')
    .split(/[^a-z]+/)
    .filter(Boolean)
}
// "dapagliflozin (generic Farxiga)" is the generic, not Farxiga: the brand named after "generic"
// (or "generic for/of/version of") is the reference product and leaves the key (Codex review, PR #40).
const GENERIC_LINK = new Set(['for', 'of', 'to', 'version', 'equivalent', 'the'])
function dropReferenceBrand(ws) {
  const out = []
  for (let i = 0; i < ws.length; i++) {
    out.push(ws[i])
    if (ws[i] !== 'generic' || i === 0) continue // "Generic dapagliflozin" names the molecule next
    let j = i + 1
    while (j < ws.length && GENERIC_LINK.has(ws[j])) j++
    if (j < ws.length && !FORM[ws[j]] && !KEEP_FORM.has(ws[j]) && ws[j] !== 'available') i = j
  }
  return out
}
export function rawProductKey(label) {
  const [head, ...tail] = String(label).split(' · ')
  const out = new Set()
  for (const w of dropReferenceBrand(words(head))) {
    if (FORM[w]) out.add(FORM[w])
    else if (!KEY_STRIP.has(w)) out.add(PLURAL[w] ?? w)
  }
  // the strength part contributes only its form/device words, never its dosing notes
  for (const w of words(tail.join(' '))) {
    if (FORM[w]) out.add(FORM[w])
    else if (KEEP_FORM.has(w)) out.add(w)
  }
  return [...out].sort().join(' ')
}
export function productKey(label, aliases) {
  const key = rawProductKey(label)
  return (aliases && aliases[key]) || key
}
// A form is a ~token or a kept form word (gel, ointment, ...): "Adquey (difamilast)" and "Adquey (difamilast)
// ointment" are one product when no other form of it is listed.
const isForm = (w) => w.startsWith('~')
export const keyForm = (key) => key.split(' ').filter((w) => isForm(w) || KEEP_FORM.has(w)).sort().join(' ')
const formOf = (key) => key.split(' ').filter(isForm).sort().join(' ')
const baseOf = (key) => key.split(' ').filter((w) => !isForm(w)).join(' ')

// Merges the data can justify, built at split time from every label:
// 1. a bare brand ("Dovato® tabs") → the product the plans name with that brand (preferredAgent brand + inn);
// 2. a branded spelling with sodium/potassium → the same brand without the salt (one brand is one
//    product; generic diclofenac sodium vs potassium stay apart);
// 3. a spelling with no form → the product's only form, when every listing of that product across all
//    plans has the same form (Dovato: tablets only). Ozempic has tablets and pens, so it stays apart.
export function brandAliases(records, labels) {
  const brandWords = new Set()
  const bareToFull = new Map()
  for (const r of records) {
    const a = r.preferredAgent
    if (!a?.brand || a.brand === a.inn) continue
    const bare = rawProductKey(a.brand)
    for (const w of bare.split(' ')) if (w && !isForm(w)) brandWords.add(w)
    if (!bare || bare.includes(' ')) continue
    const full = rawProductKey(`${a.brand} (${a.inn})`)
    if (full === bare) continue
    if (!bareToFull.has(bare)) bareToFull.set(bare, new Set())
    bareToFull.get(bare).add(full)
  }
  const out = {}
  const resolve = (k) => { let seen = 0; while (out[k] && seen++ < 5) k = out[k]; return k }
  // One brand is one product when its spellings differ only by a form word one of them leaves out
  // ("Farxiga (dapagliflozin)" and "Farxiga (dapagliflozin tablet)"); two real forms stay apart.
  const brandFull = new Map()
  for (const [bare, fulls] of bareToFull) {
    if (new Set([...fulls].map(baseOf)).size !== 1) continue
    const withForm = [...fulls].filter((f) => formOf(f))
    if (new Set(withForm.map(formOf)).size > 1) continue
    brandFull.set(bare, withForm[0] ?? [...fulls][0])
  }
  for (const [bare, full] of brandFull) out[bare] = full
  const keys = new Set([...(labels ?? [])].map(rawProductKey))
  // a bare brand with a form ("Dovato® tabs" → "dovato ~po") joins the brand's product, keeping its form
  for (const k of keys) {
    const b = baseOf(k)
    const f = formOf(k)
    if (!f || b.includes(' ') || !brandFull.has(b)) continue
    const full = brandFull.get(b)
    if (formOf(full) && formOf(full) !== f) continue // "Adderall XR" is not the IR Adderall pick
    out[k] = [...new Set([...full.split(' '), ...f.split(' ')])].sort().join(' ')
  }
  for (const k of keys) {
    const ws = k.split(' ')
    if (ws.some((w) => SALTS.has(w)) && ws.some((w) => brandWords.has(w))) {
      const without = ws.filter((w) => !SALTS.has(w)).join(' ')
      if (without !== k) out[k] = without
    }
  }
  // an optional counter-ion ("amlodipine besylate" beside "amlodipine"): one salt per product at most. The
  // salt leaves the whole key, form tokens included, so "enalapril maleate vasotec ~po" and the bare
  // "enalapril maleate vasotec" land on the same salt-free product before the form join below.
  const saltFree = (k) => k.split(' ').filter((w) => !OPTIONAL_SALTS.has(w)).join(' ')
  const saltsByBase = new Map()
  const plainBases = new Set()
  for (const k of keys) {
    const salt = [...new Set(k.split(' ').filter((w) => OPTIONAL_SALTS.has(w)))]
    const base = baseOf(saltFree(k))
    if (!base) continue
    if (salt.length === 0) plainBases.add(base)
    else if (salt.length === 1) {
      if (!saltsByBase.has(base)) saltsByBase.set(base, new Set())
      saltsByBase.get(base).add(salt[0])
    }
  }
  for (const k of keys) {
    const salt = [...new Set(k.split(' ').filter((w) => OPTIONAL_SALTS.has(w)))]
    if (salt.length !== 1) continue
    const without = saltFree(k)
    const base = baseOf(without)
    if (!base || without.split(' ').every(isForm)) continue
    if (!plainBases.has(base) || saltsByBase.get(base).size > 1) continue
    out[k] = without
  }
  // A spelling with no form joins the product's only ~ form ("Dovato" → "dovato ~po"; Ozempic has tablets and
  // pens, so it stays apart). Kept form words (gel, packet, suspension) never decide this join.
  const tilde = (k) => k.split(' ').filter((w) => w.startsWith('~')).sort().join(' ')
  const noTilde = (k) => k.split(' ').filter((w) => !w.startsWith('~')).join(' ')
  const formsByBase = new Map()
  for (const k of keys) {
    const r = resolve(out[k] ?? k)
    const b = noTilde(r)
    if (!formsByBase.has(b)) formsByBase.set(b, new Set())
    formsByBase.get(b).add(tilde(r))
  }
  for (const [b, forms] of formsByBase) {
    const real = [...forms].filter(Boolean)
    if (forms.has('') && real.length === 1) out[b] = `${b} ${real[0]}`.split(' ').sort().join(' ')
  }
  for (const k of Object.keys(out)) out[k] = resolve(out[k])
  for (const k of Object.keys(out)) if (out[k] === k) delete out[k]
  return Object.fromEntries(Object.entries(out).sort())
}

// A state's top-drug name ("Atorvastatin Calcium", from CMS) → the catalog entry that stands for it, or
// undefined. Computed at split time (split-formulary.mjs), never per render. The entry is the one with the
// same molecules that plans list most widely when it is clearly the one (at least half again as many guides
// as the next form, or the only one). It must also have a name with no strength: a strength in the name
// filters the view to plans listing that strength, so a link to "Losartan potassium 25 mg tablet" would show
// most plans as "Not listed". Names that fit two forms about equally (metformin tablets and ER) give none.
const strengthNamed = (name) => /\d+(?:\.\d+)?\s*(?:mcg|mg|ml|g|meq|%|units?)(?![a-z])/i.test(name)
const TOP_SALTS = new Set(['sodium', 'potassium', 'besylate', 'fumarate'])
const baseWords = (key) => key.split(' ').filter((w) => !w.startsWith('~') && !TOP_SALTS.has(w)).join(' ')
export function topDrugEntry(catalog, aliases, drug, stateCode) {
  const base = baseWords(productKey(drug, aliases))
  if (!base) return undefined
  const prefix = `${stateCode.toLowerCase()}-`
  // only products some plan in that state lists: the link must open a state with something to show
  const same = Object.keys(catalog)
    .filter((n) => baseWords(productKey(n, aliases)) === base && catalog[n].some((s) => s.startsWith(prefix)))
    .sort((a, b) => catalog[b].length - catalog[a].length)
  if (!same.length) return undefined
  const best = same.length === 1 || catalog[same[0]].length >= 1.5 * catalog[same[1]].length ? same[0] : undefined
  return best && !strengthNamed(best) ? best : undefined
}
