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
  vaginal: '~vag', insert: '~vag', inserts: '~vag', ring: '~vag',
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
export const KEEP_FORM = new Set(['gel', 'cream', 'ointment', 'lotion', 'foam', 'shampoo', 'solution', 'suspension', 'granules', 'packet', 'packets', 'chewable', 'odt', 'film', 'spray', 'drops', 'sublingual', 'buccal', 'ophthalmic', 'otic', 'topical', 'rectal', 'suppository', 'enema', 'lozenge', 'troche'])
const KEY_STRIP = new Set(['bag', 'bags', 'bottle', 'bottles', 'oral', 'brand', 'name', 'generic', 'and', 'mg', 'mcg', 'ml', 'unit', 'units', 'hcl', 'hydrochloride',
  'sulfate', 'inhalation', 'inhaler', 'inhal', 'actuation', 'act', 'base', 'release', 'release', 'dose', 'per', 'day', 'daily', 'only', 'gen', 'dry'])
const SALTS = new Set(['sodium', 'potassium'])
// Molecules sold in the US as one salt for every route we hold: "atorvastatin calcium" and "atorvastatin" are
// one product. Named per molecule, never a rule over salts: venlafaxine besylate is not venlafaxine HCl,
// desvenlafaxine fumarate is not the succinate product, naproxen sodium is not naproxen. A molecule belongs
// here only while no other salt of it appears in the labels (catalogMerges.test.ts checks; the one exception is
// Katerzia, amlodipine benzoate suspension, which keeps "benzoate" in its key). Left out on purpose:
// sitagliptin and dapagliflozin, whose free-base products are listed too.
export const SAME_PRODUCT_SALTS = {
  amlodipine: ['besylate'],
  atorvastatin: ['calcium'], rosuvastatin: ['calcium'], pravastatin: ['sodium'],
  losartan: ['potassium'], enalapril: ['maleate'], warfarin: ['sodium'], levothyroxine: ['sodium'],
  pantoprazole: ['sodium'], rabeprazole: ['sodium'],
  escitalopram: ['oxalate'], citalopram: ['hydrobromide', 'hbr'], quetiapine: ['fumarate'],
  zolpidem: ['tartrate'], lisdexamfetamine: ['dimesylate'],
  alendronate: ['sodium'], risedronate: ['sodium'], ibandronate: ['sodium'],
  rizatriptan: ['benzoate'], eletriptan: ['hydrobromide', 'hbr'],
  solifenacin: ['succinate'], tolterodine: ['tartrate'], fesoterodine: ['fumarate'],
  darifenacin: ['hydrobromide'], trospium: ['chloride'], oxybutynin: ['chloride'],
  mometasone: ['furoate'], tiotropium: ['bromide'], medroxyprogesterone: ['acetate'],
  tofacitinib: ['citrate'], sumatriptan: ['succinate'], hydrocodone: ['bitartrate'], liothyronine: ['sodium'],
}
// One brand is one salt even where the generic is not: Farxiga is dapagliflozin propanediol however it is written.
// Keyed on the brand word, which a "(generic Farxiga)" label has already lost.
const BRAND_SALTS = { farxiga: 'propanediol', advair: 'propionate' }
// Drugs whose generic capsule is a product of its own beside the tablet (zolpidem 7.5 mg capsule, oxycodone
// IR capsule), which plans put behind PA while the tablet is preferred.
const CAPSULE_APART = [['zolpidem', 'tartrate'], ['oxycodone']]
// Words that change nothing once another word says what the product is: oral and vaginal progesterone are
// the micronized drug however written, the clindamycin in a benzoyl peroxide gel is the phosphate, Enoby is a
// biosimilar, phentermine has no use but weight management, and generic sofosbuvir-velpatasvir is the
// authorized generic.
const REDUNDANT = [
  { when: ['progesterone'], drop: 'micronized' },
  { when: ['benzoyl', 'clindamycin'], drop: 'phosphate' },
  { when: ['liothyronine'], drop: 't' },
  { when: ['estradiol', '~td'], drop: 'system' },
  { when: ['glargine'], drop: 'long' },
  { when: ['glargine'], drop: 'acting' },
  { when: ['enoby'], drop: 'biosimilar' },
  { when: ['phentermine'], drop: 'weight' },
  { when: ['phentermine'], drop: 'management' },
  // The only generic of Epclusa is its authorized generic. Beside the brand word the two stay apart.
  { when: ['sofosbuvir', 'velpatasvir'], unless: 'epclusa', drop: 'authorized' },
]
// "Immediate release" on a tablet or capsule says what an unmarked one already is, so "Metformin IR tablet"
// is the metformin tablet. Only with the oral form named and no ER or DR beside it: "Adderall IR" without a
// form, or "IR and ER", stays as written.
const PLAIN_RELEASE = ['ir', 'immediate']
// Drugs given one way only, however a plan writes it ("vial", "injection", nothing at all).
const ONE_ROUTE = { zoledronic: '~iv' }
// Words that describe a product already named by its molecules: "SYNJARDY (empagliflozin-metformin combo)".
// "Generic" is not one of these: it tells the generic from the brand (dropReferenceBrand).
const DESCRIPTORS = new Set(['combo', 'combination'])
const SKIN = new Set(['topical', 'external', 'cream', 'ointment', 'lotion', 'gel', 'foam', 'shampoo'])
const ORAL = new Set(['~er', '~dr', '~po'])
// "benazepril, benazepril/HCTZ (Lotensin, Lotensin HCT)" repeats its molecule and so lists two products.
const listsTwo = (label) => {
  const ws = words(String(label).split(' · ')[0]).filter((w) => w.length > 6 && !FORM[w] && !KEEP_FORM.has(w))
  return new Set(ws).size < ws.length
}
// The optional salts a product's labels carry. A salt counts only when it directly follows its molecule every
// time it appears, so another drug's salt in a combination or a list stays ("mometasone; fluticasone furoate").
// A label naming the molecule with and without the salt ("Risedronate sodium and risedronate DR") lists two
// products; it is no evidence on its own.
function optionalSalts(productLabels) {
  const found = new Set()
  const blocked = new Set()
  for (const label of productLabels) {
    const ws = words(String(label).split(' · ')[0])
    ws.forEach((w) => {
      const salts = Object.hasOwn(SAME_PRODUCT_SALTS, w) ? SAME_PRODUCT_SALTS[w] : []
      for (const s of salts) {
        if (!ws.includes(s)) continue
        if (ws.some((x, j) => x === s && ws[j - 1] !== w)) blocked.add(s)
        else if (ws.every((x, j) => x !== w || ws[j + 1] === s)) found.add(s)
      }
    })
  }
  return new Set([...found].filter((s) => !blocked.has(s)))
}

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
// "dapagliflozin (generic Farxiga)" is the generic, not Farxiga: the brand named after "generic" or "Gen-"
// (or "generic for/of/version of") is the reference product and leaves the key (Codex review, PR #40).
const GENERIC_LINK = new Set(['for', 'of', 'to', 'version', 'equivalent', 'the'])
// Where one molecule has two reference brands, the brand is part of which generic it is: generic Duac (1.2/5) is
// not generic BenzaClin (1/5), generic Mydayis is not generic Adderall XR, generic AirDuo is a different device
// from generic Advair Diskus. The key keeps those as "generic:<brand>", apart from the brand's own entry. A
// curated list, not every brand: "generic Ritalin" or "generic ProAir" is the plain product on most lists.
const OWN_GENERIC = new Set(['duac', 'benzaclin', 'onexton', 'acanya', 'mydayis', 'airduo', 'glumetza', 'fortamet',
  'forfivo', 'brisdelle', 'axiron', 'fortesta', 'testim', 'vogelxo'])
// The same only for the "Gen-Brand" shorthand, which one Wisconsin list uses to say which brand's generic it
// prefers (Gen-ProAir) and which it does not (Gen-Proventil and Ventolin).
const OWN_GEN = new Set(['proair', 'proventil', 'ventolin', 'firvanq', 'millipred', 'veripred'])
function dropReferenceBrand(ws) {
  const out = []
  for (let i = 0; i < ws.length; i++) {
    out.push(ws[i])
    if (ws[i] !== 'generic' && ws[i] !== 'gen') continue
    let j = i + 1
    while (j < ws.length && GENERIC_LINK.has(ws[j])) j++
    if (OWN_GENERIC.has(ws[j]) || (ws[i] === 'gen' && OWN_GEN.has(ws[j]))) {
      out.push(`generic:${ws[j]}`)
      i = j
    } else if (i > 0 && j < ws.length && !FORM[ws[j]] && !KEEP_FORM.has(ws[j]) && ws[j] !== 'available') i = j
    // at i = 0, "Generic dapagliflozin" names the molecule next
  }
  return out
}
// A strength note that says another form is "also" on the list ("5 mg tablet (...; also covered as
// oral-suspension packs)") describes the plan's list, not this pick: its form words leave the key. Only inside
// parentheses, from "also" to the end when words follow it, else the clause before it ("ER 500 mg also listed"),
// and only when the rest of the label still names a form.
const ALSO_LISTED = /^(?:covered|listed|available|on the list)?\s*$/
function dropAlsoListed(head, tail) {
  const kept = tail.replace(/\(([^()]*\balso\b[^()]*)\)/gi, (_, note) => {
    const out = []
    for (const clause of note.split(';')) {
      const at = clause.search(/\balso\b/i)
      if (at < 0) { out.push(clause); continue }
      if (ALSO_LISTED.test(clause.slice(at + 4).trim().toLowerCase())) continue
      out.push(clause.slice(0, at))
      break
    }
    return ` (${out.join(';')}) `
  })
  return kept !== tail && words(`${head} ${kept}`).some((w) => FORM[w] || KEEP_FORM.has(w)) ? kept : tail
}
export function rawProductKey(label) {
  const [head, ...tail] = String(label).split(' · ')
  const out = new Set()
  for (const w of dropReferenceBrand(words(head))) {
    if (FORM[w]) out.add(FORM[w])
    else if (!KEY_STRIP.has(w)) out.add(PLURAL[w] ?? w)
  }
  // the strength part contributes only its form/device words, never its dosing notes
  for (const w of words(dropAlsoListed(head, tail.join(' ')))) {
    if (FORM[w]) out.add(FORM[w])
    else if (KEEP_FORM.has(w)) out.add(w)
  }
  // Diltiazem LA is its own product (a tablet, Cardizem LA), not another spelling of the ER capsule.
  if (['diltiazem', 'cardizem', 'matzim'].some((w) => out.has(w)) && words(label).includes('la')) out.add('la')
  const drug = [...out].filter((w) => !w.startsWith('~') && !PLAIN_RELEASE.includes(w))
  const said = words(label)
  if (CAPSULE_APART.some((names) => drug.includes(names[0]) && drug.every((w) => names.includes(w))) && !out.has('~er') &&
    said.some((w) => /^cap(?:sule)?s?$/.test(w)) && !said.some((w) => /^tab(?:let)?s?$/.test(w))) out.add('capsule')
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

// Spellings no rule above joins, named one at a time (both sides are finished keys): New Mexico Medicaid's
// "authorized generic" wordings, and the Spiriva HandiHaler and Dificid spellings that left its pick or its
// preferred brand in an entry of their own.
const NAMED_ALIASES = {
  'authorized dapagliflozin ~po': 'dapagliflozin ~po',
  'advair authorized fluticasone salmeterol': 'fluticasone salmeterol',
  'dificid fidaxomicin ~po': 'dificid ~po',
  'spiriva tiotropium ~dpi': 'spiriva ~dpi',
  'spiriva tiotropium ~dpi ~po': 'spiriva ~dpi',
  'spiriva tiotropium with ~dpi': 'spiriva ~dpi',
  'spiriva tiotropium with ~dpi ~po': 'spiriva ~dpi',
  'device spiriva tiotropium ~dpi ~po': 'spiriva ~dpi',
  'monohydrate spiriva tiotropium ~dpi ~po': 'spiriva ~dpi',
  // Tufts and Harvard Pilgrim write "(osm) ... (generic Fortamet)": the osm generic is Fortamet's, and the plain
  // "(osm)" spellings are the same product. "(osm) (generic Glumetza)" stays apart.
  'generic:fortamet metformin osm ~er': 'metformin osm ~er ~po',
  // The MassHealth pick names its packets so it reads the packet price; it is the same product as the powder.
  'glycol packet polyethylene ~dpi': 'glycol polyethylene ~dpi',
}

// Merges the data can justify, built at split time from every label:
// 1. a bare brand ("Dovato® tabs") → the product the plans name with that brand (preferredAgent brand + inn);
// 2. a branded spelling with sodium/potassium → the same brand without the salt (one brand is one
//    product; generic diclofenac sodium vs potassium stay apart);
// 3. a spelling with no form → the product's only form, when every listing of that product across all
//    plans has the same form (Dovato: tablets only). Ozempic has tablets and pens, so it stays apart.
// Brands no pick names any more (a plan that prefers the generic drops the brand from its pick), though plans
// still list them. Without these, "Lipitor (brand)" and "Lipitor (atorvastatin, brand)" become two medications.
const UNPICKED_BRANDS = [
  ['Lipitor', 'Atorvastatin calcium'],
  ['Imitrex', 'Sumatriptan succinate tablet'],
  ['Pulmicort', 'budesonide'],
  ['AndroGel Pump', 'Testosterone (transdermal gel)'],
  ['Prometrium', 'progesterone'],
].map(([brand, inn]) => ({ preferredAgent: { brand, inn } }))

export function brandAliases(records, labels) {
  const brandWords = new Set()
  const bareToFull = new Map()
  for (const r of [...records, ...UNPICKED_BRANDS]) {
    const a = r.preferredAgent
    if (!a?.brand || a.brand === a.inn) continue
    const bare = rawProductKey(a.brand)
    for (const w of bare.split(' ')) if (w && !isForm(w)) brandWords.add(w)
    if (!bare || bare.includes(' ')) continue
    // "(Tofacitinib citrate)" and "(Tofacitinib (immediate-release))" name the same Xeljanz.
    const words = rawProductKey(`${a.brand} (${a.inn})`).split(' ')
    const extra = new Set([...PLAIN_RELEASE, ...words.flatMap((w) => (Object.hasOwn(SAME_PRODUCT_SALTS, w) ? SAME_PRODUCT_SALTS[w] : []))])
    const full = words.filter((w) => !extra.has(w)).join(' ')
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
  // Two joins would mix products, so they are refused: an immediate-release spelling into the ER or DR entry
  // ("Trospium IR" beside "Trospium IR and ER"), and a spelling with no form into the nasal spray when the
  // molecule is also listed for the skin ("Mometasone" in a dermatology list).
  const alsoOnSkin = new Set([...formsByBase].filter(([b, forms]) => b.split(' ').some((w) => SKIN.has(w)) && ![...forms].some((f) => f.includes('~nasal'))).map(([b]) => b.split(' ').filter((w) => !KEEP_FORM.has(w)).join(' ')))
  const mixes = (b, form) =>
    (/\b(?:ir|immediate)\b/.test(b) && /~(?:er|dr)\b/.test(form)) || (form.includes('~nasal') && alsoOnSkin.has(b))
  for (const [b, forms] of formsByBase) {
    const real = [...forms].filter(Boolean)
    if (forms.has('') && real.length === 1 && !mixes(b, real[0])) out[b] = `${b} ${real[0]}`.split(' ').sort().join(' ')
  }
  // Last, the optional salts and descriptor words leave each finished product, so an entry moves whole: "atorvastatin calcium ~po"
  // becomes "atorvastatin ~po". A spelling that is still without any form then joins the only form its other
  // spellings name ("Crestor (rosuvastatin calcium)"), under the same refusals; one with a kept form word stays.
  const labelsOf = new Map()
  for (const l of labels ?? []) {
    const r = resolve(rawProductKey(l))
    if (!labelsOf.has(r)) labelsOf.set(r, new Set())
    labelsOf.get(r).add(l)
  }
  const finals = new Map()
  for (const [r, ls] of labelsOf) {
    const ws = r.split(' ')
    const drop = new Set([...DESCRIPTORS, ...optionalSalts(ls), ...ws.map((w) => BRAND_SALTS[w]).filter(Boolean)])
    for (const rule of REDUNDANT) if (rule.when.every((w) => ws.includes(w)) && !ws.includes(rule.unless)) drop.add(rule.drop)
    let kept = ws.filter((w) => !drop.has(w))
    const route = ws.map((w) => ONE_ROUTE[w]).find(Boolean)
    if (route) kept = [...kept.filter((w) => !isForm(w)), route].sort()
    const to = kept.join(' ') !== r && kept.some((w) => !isForm(w)) ? resolve(kept.join(' ')) : r
    // "Lotensin HCT (benazepril/HCTZ combo)" never joins an entry made only of two-product labels
    const there = ws.some((w) => DESCRIPTORS.has(w)) ? [...(labelsOf.get(to) ?? [])] : []
    finals.set(r, there.length && there.every(listsTwo) ? r : to)
  }
  const finalForms = new Map()
  for (const f of finals.values()) {
    const b = noTilde(f)
    if (!finalForms.has(b)) finalForms.set(b, new Set())
    if (tilde(f)) finalForms.get(b).add(tilde(f))
  }
  // "X ER" naming no dose form is the ER tablet or capsule when the product's ER is listed no other way.
  for (const [r, f] of finals) {
    const b = noTilde(f)
    const forms = [...(finalForms.get(b) ?? [])]
    let to = f
    if (!tilde(f) && !keyForm(f) && forms.length === 1 && !mixes(f, forms[0])) to = `${f} ${forms[0]}`.split(' ').sort().join(' ')
    else if (tilde(f) === '~er' && forms.includes('~er ~po') && forms.every((x) => x.split(' ').every((w) => ORAL.has(w))) && !mixes(f, '~er'))
      to = `${f} ~po`.split(' ').sort().join(' ')
    // Last, so "Ambien (IR)" has already joined the IR tablet before both lose the word.
    const plain = tilde(to) === '~po' ? to.split(' ').filter((w) => !PLAIN_RELEASE.includes(w)).join(' ') : to
    if (plain !== to && plain !== '~po') out[to] = plain
    if (to !== r) out[r] = to
  }
  for (const k of Object.keys(out)) out[k] = resolve(out[k])
  // Alias rows that are no label's own key (a bare brand) move with their entry.
  for (const k of new Set([...keys, ...Object.keys(out)])) {
    const named = NAMED_ALIASES[out[k] ?? k]
    if (named) out[k] = named
  }
  // A spelling with no form of a drug listed otherwise only as tablets or capsules (ER and DR included) is the
  // plain tablet, so "?med=Metformin" does not open the few plans that printed no form. Any other route (pen,
  // vial, inhaler, patch, nasal spray, skin product) leaves the bare name ambiguous.
  const routes = new Map()
  for (const k of keys) {
    const r = out[k] ?? k
    const drug = r.split(' ').filter((w) => !isForm(w) && !SKIN.has(w)).join(' ')
    if (!routes.has(drug)) routes.set(drug, new Set())
    routes.get(drug).add(r)
  }
  for (const [drug, listed] of routes) {
    const tablet = `${drug} ~po`.split(' ').sort().join(' ')
    const oralOnly = [...listed].every((r) => r.split(' ').every((w) => !SKIN.has(w) && (!isForm(w) || ORAL.has(w))))
    if (!oralOnly || !listed.has(drug) || !listed.has(tablet)) continue
    for (const k of keys) if ((out[k] ?? k) === drug) out[k] = tablet
    out[drug] = tablet
  }
  for (const k of Object.keys(out)) if (out[k] === k) delete out[k]
  return Object.fromEntries(Object.entries(out).sort())
}

// The plans (payer ids) that list each product in each state, built at split time: key → state → payer ids.
export function plansByKey(guides, aliases) {
  const out = new Map()
  for (const guide of guides)
    for (const record of guide.records)
      for (const { label } of medicationEntries(record)) {
        const key = productKey(label, aliases) || label
        if (!out.has(key)) out.set(key, new Map())
        const states = out.get(key)
        if (!states.has(guide.stateCode)) states.set(guide.stateCode, new Set())
        states.get(guide.stateCode).add(record.payerId)
      }
  return out
}

// A state's top-drug name ("Atorvastatin Calcium", from CMS) → the catalog entry that stands for it, or
// undefined. Computed at split time (split-formulary.mjs), never per render. Entries with the same molecule
// (counter-ions aside) compete; the link goes to the one the most plans in that state list, only when the plans
// that list the molecule under another entry are at most 10% of all plans listing it (else the link would open
// a view full of "Not listed" for plans that do list it), and only when its name has no strength: a strength
// in the name filters the view to plans listing that strength. Metformin tablets and ER share plans about
// equally, so they get no link.
const MAX_ELSEWHERE = 0.1
const strengthNamed = (name) => /\d+(?:\.\d+)?\s*(?:mcg|mg|ml|g|meq|%|units?)(?![a-z])/i.test(name)
const TOP_SALTS = new Set(['sodium', 'potassium', 'besylate', 'fumarate', 'calcium', 'hcl'])
const baseWords = (key) => key.split(' ').filter((w) => !w.startsWith('~') && !TOP_SALTS.has(w)).join(' ')
export function topDrugEntry(plans, aliases, drug, stateCode, nameOf) {
  const base = baseWords(productKey(drug, aliases))
  if (!base) return undefined
  const rows = [...plans]
    .filter(([key]) => baseWords(key) === base && plans.get(key).has(stateCode))
    .map(([key, states]) => ({ key, set: states.get(stateCode) }))
    .sort((a, b) => b.set.size - a.set.size)
  if (!rows.length) return undefined
  const all = new Set(rows.flatMap((r) => [...r.set]))
  const best = rows[0]
  const elsewhere = [...all].filter((p) => !best.set.has(p)).length
  if (elsewhere > MAX_ELSEWHERE * all.size) return undefined
  const name = nameOf(best.key)
  return name && !strengthNamed(name) ? name : undefined
}
