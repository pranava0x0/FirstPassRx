#!/usr/bin/env node
// Deterministic cell audit: re-check every record's preferred agent, paRequired items and
// alternatives against the rows extracted from its cited source documents (scripts/source_rows.py),
// so LLM agents only review checks this tool flags. See docs/runbooks/data-audit.md.
//
//   node scripts/audit-cells.mjs --state=MA [--guides=ma-lipids,ma-ace] [--out=dir] [--strict] [--no-extract]
//
// Statuses: OK, NOT_FOUND, FLAG_MISMATCH, AGE_QUALIFIED, AMBIGUOUS, plus SKIPPED (no extractable source
// or non-specific drug text) so skipped coverage is visible rather than silently "clean".
import { spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { auditDrugText, auditRowNames, inheritAuditForms, auditFormsCompatible, auditMatchConfidence, claimedReferences, narrowByReference, listedReference,
  onlyFillerAdded, insulinMarks, deliveryOf, swallowedTabletOnly, oralGranules, looseCore, formlessRowAnswers, headingForm, chewableOnly, strengthsFor, listsImmediate, openExtendedRelease,
  saltConflict, genericPickName, namedBrand, authorizedGeneric, isAuthorizedGenericOf, narrowByAuthorizedGeneric } from './audit-names.mjs'
import { AGE_RE, QTY_RE, rowFacts, claimsPaIn, claimsPaFlagIn, claimsStepIn, claimsAbsenceIn, claimsOnlyDoseLimitPa, claimsOnlyAgePa, planListDecides, stateRequiresMore, openClassNonPreferred, genericRowForBrand, ownClaimText } from './audit-row-facts.mjs'
import { readerSignatures, rowCacheProblems } from './source-registry.mjs'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const ROWS_DIR = join(ROOT, 'data-gathering/rows')
let signatures
const registryPath = join(ROOT, 'scripts/data/source-registry.json')
const sourcePins = new Map((existsSync(registryPath) ? JSON.parse(readFileSync(registryPath, 'utf8')) : []).map(entry => [entry.url, entry]))
const sourceIssues = new Map()

// ---------------------------------------------------------------- args
const valueArgs = new Set(['state', 'guides', 'out'])
const booleanArgs = new Set(['strict', 'no-extract', 'accept-remaining'])
const seenArgs = new Set()
const args = Object.fromEntries(
  process.argv.slice(2).map((a) => {
    const m = a.match(/^--([^=]+)(?:=(.*))?$/)
    if (!m || (!valueArgs.has(m[1]) && !booleanArgs.has(m[1]))) throw new Error(`Unknown argument: ${a}`)
    if (seenArgs.has(m[1])) throw new Error(`Repeated argument: --${m[1]}`)
    seenArgs.add(m[1])
    if (valueArgs.has(m[1]) && !m[2]?.trim()) throw new Error(`--${m[1]} requires a nonempty value`)
    if (booleanArgs.has(m[1]) && m[2] !== undefined) throw new Error(`--${m[1]} does not take a value`)
    return [m[1], m[2] ?? true]
  }),
)
const state = String(args.state ?? 'MA').toUpperCase()
const today = new Date().toISOString().slice(0, 10)
const outDir = resolve(ROOT, String(args.out ?? `data-gathering/audit-${state.toLowerCase()}-${today}`))
const wantGuides = args.guides ? String(args.guides).split(',') : null

// ---------------------------------------------------------------- name normalization
const SALTS = new Set(
  ('calcium sodium potassium hcl hydrochloride hydrobromide besylate maleate fumarate tartrate succinate mesylate ' +
    'phosphate phos sulfate bromide acetate citrate magnesium dihydrate monohydrate anhydrous hemihydrate mal sod ' +
    'chloride nacl hbr hydrobrom pot bitartrate').split(' '),
)
const NOISE = new Set(
  ('tablet tablets tab tabs capsule capsules cap caps oral solution soln solr sol susp suspension susr sus injection ' +
    'injectable inj cream crea gel patch patches kit pen pens prefilled syringe syringes sosy soct soaj suer mis ' +
    'autoinjector injector auto vial inhaler inhalation aerosol aer powder spray nasal topical external transdermal ' +
    'subcutaneous intravenous intramuscular ophthalmic ophth vaginal rectal film chewable sprinkle packet pack pak ' +
    'hfa mdi dpi diskus ellipta respimat handihaler generic generics brand branded preferred non nonpreferred only any all other ' +
    'the of with for plain combination combo product products agent agents formulation formulations immediate ir ' +
    'tier pa no covered mg mcg ml gm g unit units iu meq hr hour hours day days dose doses act actuation ut mm l w in or and ' +
    'a an per lanc lancets lance oint ointment liq liquid lotion lotn sub sublingual buccal reconstituted needle ' +
    'tb tbdp tbec tbcr tb12 cp cpep cpdr sopn thin starter x d rx ' +
    // words about a dose, device or pack that no list uses to tell products apart
    'once single standard label dosing strength strengths with to prescription mcl multidose pressair iv im sc subq').split(' '),
)
// Dosage-form classes. Forms never enter the name core, but two names with disjoint known forms
// ("estradiol patch" vs "estradiol vaginal cream") must not match.
const FORM_MAP = {}
for (const [cls, words] of Object.entries({
  tablet: 'tablet tablets tab tabs tbec tbcr tb12 tbdp chewable',
  capsule: 'capsule capsules cap caps cp cpep cpdr sprinkle',
  liquid: 'solution soln solr sol suspension susp susr sus liquid liq syrup concentrate elixir',
  inject: 'injection injectable inj syringe syringes sosy soct soaj suer pen pens autoinjector injector vial cartridge cartridges prefilled intravenous subcutaneous intramuscular sopn piggyback',
  patch: 'patch patches',
  oral: 'oral',
  powder: 'powder packet packets',
  topical: 'cream crea gel ointment oint lotion lotn foam topical external shampoo',
  vaginal: 'vaginal',
  insert: 'insert inserts',
  inhal: 'inhaler inhalation inh aerosol aer hfa mdi dpi diskus ellipta respimat',
  eye: 'ophthalmic ophth',
  nasal: 'nasal',
  rectal: 'rectal',
})) for (const w of words.split(' ')) FORM_MAP[w] = cls
const MOD_MAP = { er: 'er', xr: 'er', xl: 'er', cr: 'er', sr: 'er', la: 'er', dr: 'dr', ec: 'dr', odt: 'odt', rdt: 'odt',
  soltab: 'odt', soltabs: 'odt' }

function normText(s) {
  return String(s ?? '')
    // "TrulicityTM": the state list's reader glues the mark to the brand
    .replace(/(?<=[a-z0-9®])TM\b/g, '')
    .toLowerCase()
    // Sentara's and Wellcare's readers keep the list's cut-off ingredient names
    .replace(/\bemtricitab(?:in)?\b/g, 'emtricitabine')
    .replace(/\btenofov?\b/g, 'tenofovir')
    .replace(/\b(?:df|tdf)\b/g, ' disoproxil ')
    .replace(/plus[\s-]*d\b/g, ' plusd ')
    .replace(/immediate[\s-]*release/g, ' ir ')
    .replace(/extended[\s-]*release|ext[\s-]*rel|extended[\s-]*rel/g, ' er ')
    .replace(/delayed[\s-]*release|delayed[\s-]*rel/g, ' dr ')
    .replace(/sustained[\s-]*release/g, ' er ')
    // dose and device wording, and the lists' cut-off "augmented"
    .replace(/\bdaily[\s-]*dose\b/g, ' ')
    .replace(/\bon[\s-]body\b/g, ' ')
    .replace(/\baug\b/g, 'augmented')
    .replace(/orally[\s-]*disintegrating|dissolving|disintegrating/g, ' odt ')
    // "tablet dispersible" is an ODT; "chewable dispersible" (lamotrigine) is another product
    .replace(/(?<!chewable )\b(tablets?) dispersible\b|(?<!chewable )\bdispersible (tablets?)\b/g, ' $1$2 odt ')
    .replace(/[\u2010-\u2015]/g, '-')
}

// Injection routes, short and spelled out. Only the short ones used to count as words of a name.
const SHORT_ROUTES = { iv: 'iv', im: 'im', sc: 'sc', subq: 'sc' }
const SPELLED_ROUTES = { intravenous: 'iv', intramuscular: 'im', subcutaneous: 'sc' }
const SWALLOWED = ['tablet', 'capsule', 'oral']
const SWALLOWED_RE = /\b(?:tab(?:let)?s?|cap(?:sule)?s?|oral|odt)\b/i

/** { core:Set<string>, mods:Set<string> } for one drug name fragment. */
function nameKey(text) {
  const core = new Set()
  const mods = new Set()
  const forms = new Set()
  const normalized = auditDrugText(normText(text))
  let ir = false
  let parenteral = false // names a route by its short form
  const routes = new Set()
  for (let tok of normalized.split(/[^a-z0-9.]+/)) {
    tok = tok.replace(/^\.+|\.+$/g, '')
    if (!tok || /\d/.test(tok)) continue
    if (MOD_MAP[tok]) {
      mods.add(MOD_MAP[tok])
      continue
    }
    if (tok === 'ir') ir = true
    if (SHORT_ROUTES[tok]) parenteral = true
    if (SHORT_ROUTES[tok] || SPELLED_ROUTES[tok]) routes.add(SHORT_ROUTES[tok] ?? SPELLED_ROUTES[tok])
    if (FORM_MAP[tok]) forms.add(FORM_MAP[tok])
    if (NOISE.has(tok) || FORM_MAP[tok] || SALTS.has(tok)) continue
    if (tok.length > 4 && tok.endsWith('s') && !tok.endsWith('ss')) tok = tok.slice(0, -1)
    if (tok.length < 2) continue
    core.add(tok)
  }
  for (const mark of insulinMarks(normalized)) core.add(mark)
  return { core, mods, forms, ir, parenteral, routes }
}

function numberTokens(text) {
  const out = new Set()
  for (const m of String(text ?? '').matchAll(/\d+(?:\.\d+)?/g)) out.add(m[0])
  return [...out]
}

const NONSPECIFIC_RE = /\b(all other|any other|other (?:brand|generic|agents?)|remaining|all (?:brand|generic|inhaled|oral|other)|class[- ]wide|any (?:brand|generic))\b/i

/**
 * Split a record drug string into targets. Base segments (outside parentheses, split on and/or/;/,/+)
 * are primary; parenthetical segments are fallback aliases used only when no primary segment matches
 * ("Lipitor (brand atorvastatin)": try lipitor, then atorvastatin; "(generic Crestor)" never overrides generic rosuvastatin).
 */
function parseTargets(text) {
  const t = String(text ?? '').replace(/\bplus[\s-]*d\b/gi, 'PlusD') // Fosamax Plus D is one product, not two
    // "risedronate tablet, delayed release" is one product: the release qualifies the name before the comma
    .replace(/,\s*((?:extended|delayed)[\s-]*release(?:\s+(?:tablet|capsule)s?)?)\s*(?=\(|$)/i, ' $1')
  const parens = [...t.matchAll(/\(([^)]*)\)/g)].map((m) => m[1])
  const base = t.replace(/\([^)]*\)/g, ' ')
  const split = (s) =>
    s
      .split(/\s+(?:and|or|plus)\s+|\s*[;,+]\s*|\s+\/\s+/i)
      .map((x) => x.trim())
      .filter(Boolean)
  const build = (segs) => {
    const out = []
    let prevCore = null
    for (const seg of segs) {
      // a bare restriction code ("Latuda (lurasidone brand), QL") annotates the drug before it
      if (/^(?:QL|ST|PA|SP|RS)$/.test(seg) || /^quantity limit\b/i.test(seg) || /^for use\b/i.test(seg)) continue
      const k = nameKey(seg)
      const own = deliveryOf(seg)
      // "nebulizer solution" after "levalbuterol HFA and" is that drug in another form
      if (!k.core.size && (k.mods.size || own) && prevCore) {
        out.push({ label: seg, core: prevCore, mods: k.mods, forms: k.forms, ir: k.ir, parenteral: k.parenteral, routes: k.routes, own })
        continue
      }
      // "pen and syringe kits" splits off a pack and ", once daily" a dose, not a second drug
      if (!k.core.size || (k.core.size === 1 && (k.core.has('kits') || k.core.has('daily')))) continue
      prevCore = k.core
      out.push({ label: seg, core: k.core, mods: k.mods, forms: k.forms, ir: k.ir, parenteral: k.parenteral, routes: k.routes, own })
    }
    return out
  }
  const primary = build(split(base))
  // pure descriptors in parentheses ("(extended-release XL)", "(SR)", "(generic, IR capsule)") describe the primary drug
  for (const p of parens.flatMap((x) => split(x))) {
    const k = nameKey(p)
    // "(monohydrate/macrocrystals capsule)" describes the product; its form counts.
    if ([...k.core].some((t) => t !== 'macrocrystal')) continue
    for (const t of primary) {
      if (!t.mods.size) k.mods.forEach((m) => t.mods.add(m))
      if (!t.forms.size) k.forms.forEach((m) => t.forms.add(m))
      if (k.ir) t.ir = true
      if (k.parenteral) t.parenteral = true
      for (const route of k.routes) t.routes.add(route)
    }
  }
  // "emtricitabine and tenofovir DF" is one combination product, not two drugs: try the union first
  let combined = null
  if (primary.length > 1) {
    const core = new Set(primary.flatMap((x) => [...x.core]))
    if (core.size >= 2)
      combined = {
        label: base.trim(),
        core,
        mods: new Set(primary.flatMap((x) => [...x.mods])),
        forms: new Set(primary.flatMap((x) => [...x.forms])),
        ir: primary.some((x) => x.ir),
        parenteral: primary.some((x) => x.parenteral),
        routes: new Set(primary.flatMap((x) => [...x.routes])),
      }
  }
  // A chewable row answers only for a record that names the chewable.
  const chew = /\bchew/i.test(t)
  const sublingual = /\bsublingual\b/i.test(t)
  const delivery = deliveryOf(t)
  const fallback = build(parens.flatMap((p) => split(p)))
  // A claim naming two devices or routes is checked form by form; otherwise the one it names applies to all.
  const perForm = new Set(primary.map((x) => x.own).filter(Boolean)).size > 1
  for (const target of [...primary, ...(combined ? [combined] : []), ...fallback]) {
    Object.assign(target, { chew, sublingual, delivery: perForm ? (target.own ?? null) : delivery, text: t })
    // "tablets, ODT, IM" lists several forms: the route then rules nothing out
    if (SWALLOWED_RE.test(t)) Object.assign(target, { parenteral: false, routes: new Set() })
    // a HandiHaler capsule is inhaled, so an inhalation listing answers it
    if (delivery === 'handihaler' && target.forms.has('capsule')) target.forms = new Set([...target.forms, 'inhal'])
  }
  return { primary, combined, fallback, nums: numberTokens(t) }
}

// ---------------------------------------------------------------- source rows
function ensureRows(urls) {
  const indexPath = join(ROWS_DIR, 'index.json')
  const have = () => (existsSync(indexPath) ? JSON.parse(readFileSync(indexPath, 'utf8')) : {})
  // Always call the extractor: cached bytes/rows make it cheap, and it re-extracts when the script changed.
  const missing = urls
  if (missing.length && !args['no-extract']) {
    console.log(`checking ${missing.length} source(s) via scripts/source_rows.py (cached ones are reused)`)
    for (let i = 0; i < missing.length; i += 8) {
      const r = spawnSync('python3', [join(ROOT, 'scripts/source_rows.py'), ...missing.slice(i, i + 8)], {
        cwd: ROOT,
        stdio: ['ignore', 'inherit', 'inherit'],
      })
      if (r.error) console.error(`source_rows.py failed to start: ${r.error.message}`)
    }
  }
  return have()
}

const sourceCache = new Map()
/** Load a source's rows and build a token index; returns null when none were extracted. */
function loadSource(url, index) {
  if (sourceCache.has(url)) return sourceCache.get(url)
  let src = null
  const e = index[url]
  const f = e && join(ROWS_DIR, `${e.sha256}.json`)
  if (f && existsSync(f)) {
    const d = JSON.parse(readFileSync(f, 'utf8'))
    if (d.rows?.length) {
      const pin = sourcePins.get(url)
      const problems = pin?.sha256 ? rowCacheProblems({ ...pin, minRows: Math.max(1, pin.minRows ?? 1) }, d, (signatures ??= readerSignatures(ROOT))) : ['UNPINNED_SOURCE']
      if (pin?.sha256 && pin.sha256 !== e.sha256) problems.unshift('INDEX_EDITION_DRIFT')
      if (problems.length) {
        sourceIssues.set(url, problems)
        console.warn(`Ignored source cache: ${problems.join(', ')} — ${url}`)
        sourceCache.set(url, null)
        return null
      }
      const rows = d.rows.map((r, i) => {
        const names = auditRowNames({ ...r, layout: d.layout })
        const original = nameKey(r.drug)
        const genericReference = listedReference({ ...r, layout: d.layout })
        const heading = headingForm({ ...r, layout: d.layout })
        const keys = names.map((name) => inheritAuditForms(nameKey(name), original)).filter((k) => k.core.size)
          .map((k) => (heading && !k.forms.size ? { ...k, forms: new Set([heading]) } : k))
        return { i, row: genericReference ? { ...r, genericReference } : r, keys, irListed: listsImmediate(original.ir, r.drug), chewOnly: chewableOnly(r.drug),
          delivery: deliveryOf(r.drug), granules: oralGranules(r.drug), facts: rowFacts(r),
          parenteral: original.parenteral, routes: original.routes }
      })
      const tokIndex = new Map()
      for (const r of rows)
        for (const k of r.keys)
          for (const t of new Set([...k.core, ...looseCore(k.core)])) {
            if (!tokIndex.has(t)) tokIndex.set(t, new Set())
            tokIndex.get(t).add(r.i)
          }
      src = { url, sha256: d.sha256 ?? e.sha256, layout: d.layout, rows, tokIndex }
    }
  }
  sourceCache.set(url, src)
  return src
}

const eqSet = (a, b) => a.size === b.size && [...a].every((x) => b.has(x))
const subSet = (a, b) => [...a].every((x) => b.has(x))

/** Rows of one source matching a target: tier 'exact' (same core+mods), 'form' (core same, mods differ), 'partial' (row has extra words). */
function matchTarget(src, target) {
  const strict = matchNames(src, target, (core) => core)
  return strict.exact.length || strict.form.length || strict.partial.length ? strict : matchNames(src, target, looseCore)
}

function matchNames(src, target, spell) {
  const wanted = spell(target.core)
  const toks = [...wanted]
  const rare = toks.reduce((best, t) => {
    const n = src.tokIndex.get(t)?.size ?? 0
    return best === null || n < best.n ? { t, n } : best
  }, null)
  const cand = rare && rare.n ? [...src.tokIndex.get(rare.t)] : []
  const exact = []
  const form = []
  const partial = []
  for (const i of cand) {
    const r = src.rows[i]
    // A HandiHaler claim is not answered by the Respimat, nor a nebulizer by an HFA inhaler.
    if (target.delivery && r.delivery && target.delivery !== r.delivery) continue
    if (r.granules && target.forms.has('topical')) continue
    if (saltConflict(target.text, r.row.drug)) continue
    // IM does not answer for SC. The route is the row's: "X - x im inj" also yields a key without one.
    if ((target.parenteral || r.parenteral) && target.routes.size && r.routes.size && ![...r.routes].some((x) => target.routes.has(x))) continue
    let best = 0
    for (const k of r.keys) {
      if (target.parenteral && SWALLOWED.some((form) => k.forms.has(form))) continue
      if (!auditFormsCompatible(target.forms, k.forms) && !(target.mods.has('er') && openExtendedRelease(target.forms, k.mods, r.row.drug))) continue
      // "X IR & ER" lists both releases; an ER-only row cannot answer for an immediate-release claim.
      const ir = k.ir || r.irListed // of the row as written
      if (target.ir && !target.mods.size && !ir && (k.mods.has('er') || k.mods.has('dr'))) continue
      const release = (eqSet(k.mods, target.mods) || (ir && k.mods.has('er') && [...target.mods].every((m) => m === 'er'))) && !(r.chewOnly && !target.chew) &&
        !(target.sublingual && swallowedTabletOnly(r.row.drug))
      let core = spell(k.core)
      if (target.sublingual) core = new Set([...core].filter((t) => t !== 'sl' && t !== 'subl'))
      // a row for one injection route is only a near match for a claim that names no injection
      if (k.parenteral && !target.parenteral && !target.forms.has('inject')) {
        if (subSet(wanted, core) && core.size - wanted.size <= 3) best = Math.max(best, 1)
      } else if (eqSet(core, wanted) || onlyFillerAdded(wanted, core)) best = Math.max(best, release ? 3 : 2)
      else if (subSet(wanted, core) && core.size - wanted.size <= 3) best = Math.max(best, 1)
    }
    if (best === 3) exact.push(r)
    else if (best === 2) form.push(r)
    else if (best === 1) partial.push(r)
  }
  return { exact, form, partial }
}

/** Keep the rows that best fit the strengths named in the item (max number of strength tokens present). */
function narrowByStrength(rows, nums) {
  if (!nums.length) return rows
  const score = (r) => {
    const text = `${r.row.drug} ${r.row.reference ?? ''} ${r.row.strengths ?? ''}`
    return nums.filter((n) => new RegExp(`(?<![\\d.])${n.replace('.', '\\.')}(?![\\d]|\\.\\d)`).test(text)).length
  }
  const scored = rows.map((r) => [r, score(r)])
  const best = Math.max(...scored.map((x) => x[1]))
  if (best) return scored.filter((x) => x[1] === best).map((x) => x[0])
  // named strengths appear in no row: the rows are other strengths, so a verdict on them is only a hint
  const strengthMiss = rows.some((r) => /\d\s*(mg|mcg|meq|%|unit|gm)/i.test(`${r.row.drug} ${r.row.strengths ?? ''}`))
  const out = [...rows]
  out.strengthMiss = strengthMiss
  return out
}

/** With no form named in the item, prefer oral solids when the matches mix solids with solutions/injectables. */
function preferSolids(rows, targetForms) {
  if (targetForms.size || rows.length < 2) return rows
  const solid = rows.filter((r) => r.keys.some((k) => k.forms.has('tablet') || k.forms.has('capsule')))
  // A bare generic row is not evidence of a non-solid formulation. Preserve it when
  // removing explicitly named solutions/injections, so conflicting facts stay visible.
  return solid.length ? rows.filter(r => solid.includes(r) || r.keys.every(k => !k.forms.size)) : rows
}

// ---------------------------------------------------------------- claim evaluation
const saysAge = (txt) => AGE_RE.test(txt)
const saysQty = (txt) => QTY_RE.test(txt)
// Keep only clauses about the drug itself: drop clauses about the brand ('#' = brand requires PA) and
// negated mentions ("no tier, PA or ST flag", "without PA"), then ask whether PA/step is still claimed.
/** claim: {expect:'covered-nopa'|'pa'|'step'|'absent'|'nonformulary', text, tier?} → verdict for one matched row. */
const UHC_E_PA_STATES = new Set(['CT', 'NJ', 'NY'])
function evalRow(claim, r, ctx = {}) {
  const f = r.facts
  const txt = claim.text
  // Aetna's commercial list prints the drugs it does not cover, marked NF.
  const nonformulary = f.nonformulary || r.row.tier === 'NF'
  if (claim.expect === 'absent') return { status: 'FLAG_MISMATCH', reason: 'record says not on list, but a source row lists it' }
  if (f.requiresPolicyReview) return { status: 'AMBIGUOUS', reason: r.row.reviewReason ?? 'source row has an unresolved policy note, change notice or special status' }
  if (claim.expect === 'nonformulary') {
    if (!nonformulary) return { status: f.formulary ? 'FLAG_MISMATCH' : 'AMBIGUOUS', reason: 'source row does not establish the claimed non-formulary designation' }
    if (claimsPaFlagIn(txt) && !f.hasPa) return { status: 'FLAG_MISMATCH', reason: 'non-formulary designation matches, but claimed PA is not shown' }
    if (claimsStepIn(txt) && !f.step) return { status: 'FLAG_MISMATCH', reason: 'non-formulary designation matches, but claimed step therapy is not shown' }
    return { status: 'OK', reason: 'non-formulary designation and claimed PA/ST flags match the source' }
  }
  // Virginia's Medicaid PDL (p.1): "Non-preferred drugs require a SA". An MCO export names that tier
  // without setting its own PA flag on the product.
  if (ctx.layout === 'formularynavigator-json' && r.row.tier === 'State PDL Non-Preferred' && !f.hasPa && !f.step) {
    if (claim.expect === 'pa') return { status: 'OK', reason: 'State PDL non-preferred: service authorization required by the statewide PDL' }
    if (claim.expect === 'covered-nopa') return { status: 'FLAG_MISMATCH', reason: 'record says no PA; the row is State PDL non-preferred, which needs service authorization' }
  }
  if (claim.expect === 'pa' || claim.expect === 'step') {
    if (!f.hasPa && !f.step && ctx.brandish && f.brandPaMarker) return { status: 'OK', reason: "brand requires PA ('#': A-rated generic payable)" }
    // UHC commercial PDL key (p.5): tier E "may be excluded from coverage or subject to Prior
    // Authorization in Connecticut, New Jersey and New York". In those states an E row backs a PA claim.
    if (claim.expect === 'pa' && !f.hasPa && !f.step && ctx.layout === 'uhc-commercial-mupdf' && r.row.tier === 'E' && UHC_E_PA_STATES.has(ctx.stateCode))
      return { status: 'OK', reason: `UHC tier E: PA or exclusion in ${ctx.stateCode} per the PDL key` }
    if (!f.hasPa && !f.step && ctx.genericOfRow && f.genericNonPreferred) return { status: 'OK', reason: 'bold brand: the list makes its generic non-preferred' }
    // Connecticut's dose limits sit on a separate Optimal Dose List, not on the PDL row.
    if (claim.expect === 'pa' && !f.hasPa && !f.step && ctx.layout === 'connecticut-pdl-mupdf' && claimsOnlyDoseLimitPa(txt))
      return { status: 'OK', reason: 'listed with no PA; the daily-count PA the record states is not printed on this list' }
    if (claim.expect === 'pa' && !f.hasPa && !f.step && f.diagnosisCodeOnly && /\b(?:diagnosis|ICD-?10|PC)\b/i.test(txt))
      return { status: 'OK', reason: 'the list asks only for a diagnosis code, which the record states' }
    // The same test a no-PA claim passes on such a row when it names the age.
    if (claim.expect === 'pa' && !f.hasPa && !f.step && f.ageLimit && claimsOnlyAgePa(txt))
      return { status: 'OK', reason: 'the row prints an age limit and the record asks for authorization under that kind of limit only' }
    if (!f.hasPa && !f.step && f.classCriteria) return { status: 'AMBIGUOUS', reason: 'the class heading has clinical criteria or step therapy; read the source to confirm it applies' }
    if (!f.hasPa && !f.step) return { status: 'FLAG_MISMATCH', reason: `record says ${claim.expect === 'pa' ? 'PA' : 'step therapy'}; source row shows no PA/ST` }
    if (f.ageCond && !saysAge(txt)) return { status: 'AGE_QUALIFIED', reason: `source PA is age-limited ("${f.paText.slice(0, 90)}") but record states PA without an age` }
    if (f.qtyCond && !saysQty(txt)) return { status: 'AMBIGUOUS', reason: `source PA is quantity-conditional ("${f.paText.slice(0, 90)}")` }
    return { status: 'OK', reason: 'restriction present in source' }
  }
  // covered, no PA claimed
  if (f.nonformulary) return { status: 'AMBIGUOUS', reason: 'source lists this product as non-formulary; confirm exact benefit coverage' }
  if (claim.tier && f.tier && claim.tier !== f.tier) return { status: 'FLAG_MISMATCH', reason: `record tier ${claim.tier}; source tier ${f.tier}` }
  if (f.hasPa && !f.conditional) return { status: 'FLAG_MISMATCH', reason: 'record says no PA; source row has PA' }
  if (f.ageCond) return saysAge(txt) ? { status: 'OK', reason: 'age-limited PA acknowledged' } : { status: 'AGE_QUALIFIED', reason: `source PA is age-limited ("${f.paText.slice(0, 90)}"); record silent on age` }
  if (f.qtyCond) return saysQty(txt) ? { status: 'OK', reason: 'quantity-conditional PA acknowledged' } : { status: 'AMBIGUOUS', reason: `source PA is quantity-conditional ("${f.paText.slice(0, 90)}"); record silent` }
  if (f.otherCond) return { status: 'AMBIGUOUS', reason: `source PA has a condition ("${f.paText.slice(0, 90)}")` }
  if (f.ageLimit && !saysAge(txt)) return { status: 'AGE_QUALIFIED', reason: 'source row has an age limit (AL/AGE); record silent on age' }
  if (f.step && !claimsStepIn(txt)) return { status: 'FLAG_MISMATCH', reason: 'record says no step therapy; source row has ST' }
  return { status: 'OK', reason: 'consistent with source row' }
}

const RANK = { FLAG_MISMATCH: 5, AMBIGUOUS: 4, AGE_QUALIFIED: 3, NOT_FOUND: 2, OK: 1, ACCEPTED: 1, SKIPPED: 0 }

// Reviews bind the exact claim and all matched parsed facts/editions. Old raw-only reviews
// remain in the ledger as history; their original claim/facts cannot be reconstructed safely.
const ACCEPTED_FILE = resolve(ROOT, 'scripts/data/audit-accepted.json')
const acceptedList = existsSync(ACCEPTED_FILE) ? JSON.parse(readFileSync(ACCEPTED_FILE, 'utf8')) : []
const fingerprint = value => createHash('sha256').update(JSON.stringify(value)).digest('hex')
const acceptKey = c => /^[a-f0-9]{64}$/.test(c.claimFingerprint ?? '') && /^[a-f0-9]{64}$/.test(c.sourceFingerprint ?? '')
  ? JSON.stringify([c.guide, c.payer, c.class, c.kind, c.drug, c.status, c.claimFingerprint, c.sourceFingerprint])
  : null
const reviewKeys = acceptedList.map(acceptKey).filter(key => key !== null)
const accepted = new Set(reviewKeys)
if (reviewKeys.length < acceptedList.length)
  console.warn(`${acceptedList.length - reviewKeys.length} historical audit reviews lack claim/source fingerprints; pending re-review`)
const worst = (statuses) => statuses.reduce((a, b) => (RANK[b] > RANK[a] ? b : a), 'SKIPPED')

function slimRow(r, src) {
  const x = r.row
  return {
    source: src.url,
    layout: src.layout,
    page: x.page ?? null,
    table: x.table ?? null,
    tier: x.tier ?? null,
    flags: x.flags ?? [],
    raw: x.raw,
  }
}

/** Run one claim against every extractable source for the item. */
function runCheck(args) {
  // "Estrace (generic)" is the generic of Estrace, and "authorized generic" one version of a molecule:
  // read the name that way when the cited list prints that row, and as written when it does not.
  const generic = genericPickName(args.drug)
  if (generic) {
    const read = checkName({ ...args, drug: generic })
    const primary = read.targets.filter((t) => t.via === 'primary')
    if (primary.length && primary.every((t) => t.match === 'exact' && t.rows)) return { ...read, drug: args.drug }
  }
  const authorized = authorizedGeneric(args.drug)
  if (authorized) {
    const read = checkName({ ...args, drug: authorized.drug, authorized })
    if (read.matched.length && read.matched.every((m) => isAuthorizedGenericOf(m.raw, authorized.brand))) return { ...read, drug: args.drug }
  }
  return checkName(args)
}

function checkName({ kind, drug, claim, urls, index, stateCode, managedCare = false, authorized = null }) {
  const check = { kind, drug, claim: claim.expect, claimFingerprint: fingerprint([claim.expect, claim.text ?? '', claim.tier ?? null]),
    sourceFingerprint: null, sources: urls, status: 'SKIPPED', reason: '', matched: [], fingerprint: [], targets: [] }
  if (NONSPECIFIC_RE.test(drug)) return { ...check, reason: 'non-specific drug text (class/other)' }
  const sources = urls.map((u) => loadSource(u, index)).filter(Boolean)
  const editions = sources.map(src => [src.url, src.sha256, src.layout])
  check.sourceFingerprint = fingerprint(editions)
  if (!sources.length) {
    const problems = [...new Set(urls.flatMap(url => sourceIssues.get(url) ?? []))]
    return { ...check, reason: `no extractable source rows (${problems.length ? problems.join(', ') : 'unsupported layout or fetch failed'})` }
  }
  const { primary: splitPrimary, combined, fallback, nums } = parseTargets(drug)
  let primary = splitPrimary
  const references = claimedReferences(drug)
  const brandish = /\bbrand\b/i.test(drug) && !/\bgeneric\b/i.test(drug)
  if (!primary.length && !fallback.length) return { ...check, reason: 'no drug name parsed' }

  const evalTargets = (targets, via) => {
    const results = []
    for (const target of targets) {
      let rows = []
      let conf = 'high'
      let tier = null
      let miss = false
      let formMiss = false
      let formless = false
      let formNamed = false
      for (const src of sources) {
        let m = narrowByReference(matchTarget(src, target), references)
        if (authorized) m = narrowByAuthorizedGeneric(m, authorized.brand)
        const pick = m.exact.length ? ['exact', m.exact] : m.form.length ? ['form', m.form] : m.partial.length ? ['partial', m.partial] : null
        if (pick) {
          const narrowed = narrowByStrength(preferSolids(pick[1], target.forms), strengthsFor(target.core, drug, nums))
          if (narrowed.strengthMiss) miss = true
          if (target.forms.size) {
            // a bare "Spiriva" row is the HandiHaler's: the Respimat rows are already set aside
            if (target.delivery !== 'handihaler' && narrowed.some(r => r.keys.every(k => !k.forms.size) && !formlessRowAnswers(target.forms, r.row, drug))) formless = true
            // the same product in the claimed form, listed by name, on any cited list
            if (pick[0] === 'exact' && !narrowed.strengthMiss && narrowed.some(r => r.keys.some(k => k.forms.size))) formNamed = true
          }
          rows.push(...narrowed.map((r) => ({ r, src })))
          if (!tier || ['exact', 'form', 'partial'].indexOf(pick[0]) < ['exact', 'form', 'partial'].indexOf(tier)) tier = pick[0]
        }
      }
      formMiss = formless && !formNamed
      conf = auditMatchConfidence({ match: tier, strengthMiss: miss, formMiss, via, brandish, claim: claim.expect })
      const seen = new Set()
      rows = rows.filter(({ r, src }) => !seen.has(src.url + r.i) && seen.add(src.url + r.i))
      results.push({ target, rows, conf, tier, via })
    }
    return results
  }

  if (combined) {
    const c = evalTargets([combined], 'primary')
    if (c[0].tier === 'exact') primary = [combined]
  }
  let results = evalTargets(primary, 'primary')
  // "Ciprofloxacin suspension (Cipro suspension, brand)": the brand is the product claimed.
  const brand = namedBrand(drug)
  if (brand) {
    const named = evalTargets(parseTargets(brand).primary, 'primary').filter((x) => x.tier === 'exact')
    const genericOnly = results.every((x) => x.rows.every(({ r }) => /^[a-z]/.test(r.row.drug ?? '')))
    if (genericOnly && named.some((x) => x.rows.some(({ r }) => /^[A-Z]/.test(r.row.drug ?? '')))) results = named
    else if (genericOnly && claim.expect === 'absent' && results.some((x) => x.rows.length)) results = []
  }
  const found = results.filter((x) => x.rows.length)
  if (!found.length && fallback.length) results = results.concat(evalTargets(fallback, 'alias'))
  const foundAll = results.filter((x) => x.rows.length)
  check.sourceFingerprint = fingerprint([editions, foundAll.flatMap(res =>
    res.rows.map(({ r, src }) => [src.url, r.i, r.row, r.facts]))])
  check.targets = results.map((x) => ({ name: x.target.label, via: x.via, match: x.tier ?? 'none', rows: x.rows.length }))

  if (claim.expect === 'absent' && brandish && foundAll.every((x) => x.via === 'alias')) {
    return { ...check, status: 'OK', reason: 'brand name absent from source rows (only the generic is listed), as the record claims' }
  }
  if (!foundAll.length) {
    if (claim.expect === 'absent') return { ...check, status: 'OK', reason: 'absent from source rows, as the record claims (absence can also be an extraction miss)' }
    return { ...check, status: 'NOT_FOUND', reason: 'no source row matches this drug name' }
  }

  const perTarget = []
  for (const res of foundAll) {
    const verdicts = res.rows.map(({ r, src }) => ({ ...evalRow(claim, r, { brandish, layout: src.layout, stateCode, genericOfRow: res.via === 'alias' && /\bgeneric\b/i.test(drug) }), row: slimRow(r, src) }))
    const uniq = new Set(verdicts.map((v) => v.status))
    let status = uniq.size === 1 ? [...uniq][0] : 'AMBIGUOUS'
    let reason = uniq.size === 1 ? verdicts[0].reason : `source rows disagree: ${[...uniq].join(' vs ')}`
    const bySource = verdicts.map((v) => ({ status: v.status, url: v.row.source, planMayAdd: openClassNonPreferred(v.row.raw) || genericRowForBrand(v.row.raw, drug) }))
    if (managedCare && uniq.size > 1 && planListDecides(bySource, claim.text, claim.expect)) {
      status = 'OK'
      reason = "the plan's own list agrees and the record says how the state list differs"
    } else if (managedCare && stateRequiresMore(bySource, claim.expect)) {
      status = 'FLAG_MISMATCH'
      reason = 'the state list requires an authorization or step the record leaves out'
    }
    // Agreement with another strength or a fuzzy alias cannot prove this claim,
    // even when that other row happens to carry the expected designation/flags.
    if (res.conf === 'low') {
      reason = `(low-confidence ${res.tier} name/form/strength match) ${reason}`
      status = 'AMBIGUOUS'
    }
    perTarget.push({ status, reason, verdicts, via: res.via, name: res.target.label })
    check.matched.push(...verdicts.slice(0, 6).map((v) => ({ target: res.target.label, verdict: v.status, ...v.row })))
    // The report shows at most 6 rows per target, but acceptance fingerprints every matched row.
    check.fingerprint.push(...verdicts.map((v) => v.row.raw))
  }
  check.status = worst(perTarget.map((p) => p.status))
  const top = perTarget.find((p) => p.status === check.status)
  check.reason = top.reason
  const notFound = results.filter((x) => !x.rows.length && x.via === 'primary')
  // A multi-product string where some products have no source row is not "OK": flag it for review.
  // "Eletriptan (generic of Relpax)" is answered by the brand row alone, and only that product is.
  const brandRows = new Set(perTarget.filter((p) => p.verdicts.every((v) => v.reason.startsWith('bold brand'))).map((p) => p.name))
  const products = drug.split(/(?:\s+(?:and|or|plus)\s+|\s*[;,+]\s*|\s+\/\s+)(?![^()]*\))/i).map((part) => parseTargets(part))
  const unanswered = notFound.filter((x) => !products.some((p) =>
    p.primary.some((t) => t.label === x.target.label) && p.fallback.some((t) => brandRows.has(t.label))))
  if (unanswered.length && check.status === 'OK') {
    check.status = 'AMBIGUOUS'
    check.reason = `partial match: no source row for ${unanswered.map((x) => x.target.label).join(', ')}`
  }
  if (claim.expect === 'absent' && check.status === 'FLAG_MISMATCH') check.reason = 'record says not on list, but a source row lists it'
  return check
}

// ---------------------------------------------------------------- build checks
const formulary = JSON.parse(readFileSync(join(ROOT, 'src/data/formulary.json'), 'utf8'))
const prefix = `${state.toLowerCase()}-`
const guides = formulary.guides.filter((g) => (wantGuides ? wantGuides.includes(g.id) : g.id.startsWith(prefix)))
if (wantGuides) {
  const selected = new Set(guides.map(g => g.id))
  const missing = wantGuides.filter(id => !selected.has(id))
  const wrongState = guides.filter(g => g.stateCode !== state).map(g => g.id)
  if (missing.length || wrongState.length) {
    console.error(`Invalid requested guides for ${state}: ${[...missing, ...wrongState].join(', ')}`)
    process.exit(2)
  }
}
if (!guides.length) {
  console.error(`no guides for state ${state}`)
  process.exit(2)
}

const allUrls = new Set()
for (const g of guides) for (const r of g.references) allUrls.add(r.url)
const index = ensureRows([...allUrls])

const cells = []
for (const g of guides) {
  const refUrl = Object.fromEntries(g.references.map((r) => [r.id, r.url]))
  const urlsFor = (ids) => [...new Set((ids ?? []).map((id) => refUrl[id]).filter(Boolean))]
  const managed = new Set((g.payers ?? []).filter((p) => p.marketSegment === 'medicaid-mco').map((p) => p.id))
  for (const rec of g.records) {
    const checks = []
    const managedCare = managed.has(rec.payerId)
    const recSources = urlsFor([...(rec.coverageSourceIds ?? []), ...(rec.restrictionSourceIds ?? [])])
    const pa = rec.preferredAgent
    // brand-first when a brand is prescribed, else generic; the other name is the alias
    const prefDrug = pa.brand ? `${pa.brand} (${pa.inn})` : pa.inn
    const restriction = ownClaimText(rec.preferredRestriction, prefDrug)
    const prefText = ownClaimText(`${rec.preferredRestriction ?? ''} ${rec.tier ?? ''} ${rec.boglNote ?? ''} ${rec.stepTherapy ?? ''}`, prefDrug)
    const prefNeedsPa = rec.noCoveredAgent
      ? false
      : rec.preferredPaRequired !== undefined
        ? rec.preferredPaRequired
        : Boolean(rec.preferredCriteria?.length) || claimsPaIn(restriction) || claimsStepIn(restriction)
    const tierMatch = /\bTier\s*(\d)\b/i.exec(rec.tier ?? '')
    const nonformularyTier = /^(?:Tier\s*\d+\s*[/·—:-]?\s*)?non[ -]?formulary\b/i.test(rec.tier ?? '')
    checks.push(
      runCheck({ stateCode: g.stateCode, managedCare,
        kind: 'preferred',
        drug: `${prefDrug} ${pa.strength ?? ''}`.trim(),
        claim: {
          // a tier of "NF" says the list prints the drug and marks it, which is not absence
          expect: rec.noCoveredAgent ? (/^NF\b/.test(rec.tier ?? '') ? 'nonformulary' : 'absent') : nonformularyTier ? 'nonformulary' : prefNeedsPa ? (claimsStepIn(restriction) && !claimsPaIn(restriction) ? 'step' : 'pa') : 'covered-nopa',
          text: prefText,
          tier: tierMatch ? tierMatch[1] : null,
        },
        urls: recSources,
        index,
      }),
    )
    for (const it of rec.paRequired ?? []) {
      const urls = urlsFor(it.sourceIds).length ? urlsFor(it.sourceIds) : recSources
      checks.push(
        runCheck({ stateCode: g.stateCode, managedCare,
          kind: 'paRequired',
          drug: it.drug,
          claim: { expect: it.outcome === 'nonformulary' && claimsAbsenceIn(it.reason) ? 'absent' : it.outcome, text: ownClaimText(`${it.reason} ${(it.criteria ?? []).join(' ')}`, it.drug) },
          urls,
          index,
        }),
      )
    }
    for (const it of rec.alternatives ?? []) {
      const urls = urlsFor(it.sourceIds).length ? urlsFor(it.sourceIds) : recSources
      const note = ownClaimText(it.note ?? '', it.drug)
      checks.push(
        runCheck({ stateCode: g.stateCode, managedCare,
          kind: 'alternative',
          drug: it.drug,
          claim: { expect: claimsPaIn(note) ? 'pa' : 'covered-nopa', text: note },
          urls,
          index,
        }),
      )
    }
    for (const c of checks) {
      if (c.status === 'OK' || c.status === 'SKIPPED') continue
      const key = acceptKey({ guide: g.id, payer: rec.payerId, class: rec.classId, ...c })
      if (accepted.has(key)) Object.assign(c, { status: 'ACCEPTED', reason: `reviewed false positive (${c.status}): ${c.reason}` })
    }
    cells.push({
      guide: g.id,
      payer: rec.payerId,
      class: rec.classId,
      verification: rec.verification,
      status: worst(checks.map((c) => c.status)),
      checks,
    })
  }
}

// ---------------------------------------------------------------- summary
const STATUSES = ['OK', 'ACCEPTED', 'NOT_FOUND', 'FLAG_MISMATCH', 'AGE_QUALIFIED', 'AMBIGUOUS', 'SKIPPED']
const tally = (key) => {
  const m = new Map()
  for (const c of cells)
    for (const ch of c.checks) {
      const k = key(c, ch)
      if (!m.has(k)) m.set(k, Object.fromEntries(STATUSES.map((s) => [s, 0])))
      m.get(k)[ch.status]++
    }
  return m
}
const table = (m, label) => {
  const rows = [...m.entries()].sort((a, b) => a[0].localeCompare(b[0]))
  const total = (o) => STATUSES.reduce((n, s) => n + o[s], 0)
  return [
    `| ${label} | checks | ${STATUSES.join(' | ')} |`,
    `|---|---:|${STATUSES.map(() => '---:').join('|')}|`,
    ...rows.map(([k, o]) => `| ${k} | ${total(o)} | ${STATUSES.map((s) => o[s]).join(' | ')} |`),
  ].join('\n')
}

const overall = tally(() => 'ALL').get('ALL')
const flagged = cells
  .map((c) => ({
    c,
    score: c.checks.filter((x) => x.status === 'FLAG_MISMATCH').length * 100 + c.checks.filter((x) => x.status === 'AGE_QUALIFIED').length * 10 + c.checks.filter((x) => x.status === 'NOT_FOUND').length * 5 + c.checks.filter((x) => x.status === 'AMBIGUOUS').length,
  }))
  .filter((x) => x.score > 0)
  .sort((a, b) => b.score - a.score)

const unextractable = new Map()
for (const c of cells)
  for (const ch of c.checks)
    if (ch.status === 'SKIPPED' && ch.reason.startsWith('no extractable'))
      for (const u of ch.sources) if (!loadSource(u, index)) unextractable.set(u, (unextractable.get(u) ?? 0) + 1)

const lines = []
lines.push(`# Cell audit: ${state} (${today})`, '')
lines.push(`${cells.length} cells, ${STATUSES.reduce((n, s) => n + overall[s], 0)} checks across ${guides.length} guides.`, '')
lines.push('## Totals', '', STATUSES.map((s) => `${s}: ${overall[s]}`).join(' · '), '')
lines.push('## By payer', '', table(tally((c) => c.payer), 'payer'), '')
lines.push('## By guide', '', table(tally((c) => c.guide), 'guide'), '')
lines.push('## Cells flagged for review (FLAG_MISMATCH > AGE_QUALIFIED > NOT_FOUND > AMBIGUOUS)', '')
for (const { c } of flagged.slice(0, 40)) {
  lines.push(`- **${c.guide} / ${c.payer} / ${c.class}** (${c.status})`)
  for (const ch of c.checks.filter((x) => ['FLAG_MISMATCH', 'AGE_QUALIFIED', 'NOT_FOUND', 'AMBIGUOUS'].includes(x.status)))
    lines.push(`  - ${ch.status} ${ch.kind} "${ch.drug.slice(0, 70)}": ${ch.reason} | row: ${ch.matched[0]?.raw?.slice(0, 140) ?? 'n/a'} (${ch.matched[0]?.page ? `p.${ch.matched[0].page}` : (ch.matched[0]?.table ?? '')})`)
}
lines.push('', '## Sources without extractable rows (their checks are SKIPPED)', '')
for (const [u, n] of [...unextractable.entries()].sort((a, b) => b[1] - a[1])) lines.push(`- ${n} checks: ${u}`)
lines.push('')
mkdirSync(outDir, { recursive: true })
writeFileSync(
  join(outDir, 'report.json'),
  JSON.stringify({ generated_at: new Date().toISOString(), state, guides: guides.map((g) => g.id), totals: overall,
    sourceIssues: Object.fromEntries(sourceIssues), cells }, null, 1),
)
writeFileSync(join(outDir, 'summary.md'), lines.join('\n'))
console.log(`wrote ${join(outDir, 'report.json')} and summary.md`)
console.log(STATUSES.map((s) => `${s} ${overall[s]}`).join(' · '))
// --accept-remaining: after a review has cleared every still-flagged check, record them as accepted.
if (args['accept-remaining']) {
  const add = []
  for (const c of cells)
    for (const ch of c.checks)
      if (!['OK', 'SKIPPED', 'ACCEPTED'].includes(ch.status))
        add.push({ guide: c.guide, payer: c.payer, class: c.class, kind: ch.kind, drug: ch.drug, status: ch.status,
          claimFingerprint: ch.claimFingerprint, sourceFingerprint: ch.sourceFingerprint,
          raw: (ch.fingerprint ?? []).join(' || '), reason: ch.reason, reviewed: today })
  writeFileSync(ACCEPTED_FILE, JSON.stringify([...acceptedList, ...add], null, 1) + '\n')
  console.log(`accepted ${add.length} reviewed checks -> ${ACCEPTED_FILE}`)
}
// --strict fails on every unreviewed finding, and on a run that skipped more checks than it read:
// a mostly skipped audit has not audited the state, whatever its mismatch count says.
const unreviewed = STATUSES.filter((s) => !['OK', 'SKIPPED', 'ACCEPTED'].includes(s)).reduce((n, s) => n + overall[s], 0)
const mostlySkipped = overall.SKIPPED > overall.OK
if (args.strict && mostlySkipped) console.error(`strict: ${overall.SKIPPED} checks skipped against ${overall.OK} read; the cited documents have no usable extraction`)
if (args.strict && unreviewed) console.error(`strict: ${unreviewed} findings are neither fixed nor accepted`)
process.exit(args.strict && (unreviewed > 0 || mostlySkipped) ? 1 : 0)
