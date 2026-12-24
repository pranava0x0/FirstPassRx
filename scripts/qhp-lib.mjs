// Pure helpers for scripts/fetch-qhp.mjs and scripts/qhp-report.mjs: the ACA Marketplace (QHP)
// machine-readable formulary JSON (schema: github.com/CMSgov/QHP-provider-formulary-APIs).
// No network and no file system here, so everything is unit-tested (scripts/tests/qhp.test.mjs).
//
// Two rules hold throughout:
//   - prior_authorization, step_therapy and quantity_limit are optional in the schema. A key that is
//     missing, or a flag an issuer never sets true anywhere in its files, is "not reported", never "no".
//   - a drug that cannot be matched with confidence is "not compared", never a contradiction.

export const FLAGS = ['prior_authorization', 'step_therapy', 'quantity_limit']

// ---------------------------------------------------------------------------------------------
// Reading. drugs.json files run to hundreds of MB (BCBS Tennessee 133 MB, Florida Blue 406 MB),
// so the top-level array is split into objects instead of being parsed whole.

const SPACE = new Set([9, 10, 13, 32])
const BOM = new Set([0xef, 0xbb, 0xbf])

/** Yields the bytes of each object in a top-level JSON array. Throws on anything else: an HTML
 * challenge page, a truncated download, trailing text. */
export async function* arrayItems(chunks) {
  let state = 'start'
  let depth = 0
  let inString = false
  let escaped = false
  let parts = []
  let offset = 0
  for await (const chunk of chunks) {
    let from = 0
    for (let i = 0; i < chunk.length; i++) {
      const c = chunk[i]
      if (state === 'item') {
        if (inString) {
          if (escaped) escaped = false
          else if (c === 92) escaped = true
          else if (c === 34) inString = false
        } else if (c === 34) inString = true
        else if (c === 123 || c === 91) depth++
        else if ((c === 125 || c === 93) && --depth === 0) {
          parts.push(chunk.subarray(from, i + 1))
          yield Buffer.concat(parts)
          parts = []
          state = 'after'
        }
        continue
      }
      if (SPACE.has(c) || (state === 'start' && BOM.has(c))) continue
      if (state === 'start' && c === 91) state = 'first'
      else if ((state === 'first' || state === 'next') && c === 123) {
        state = 'item'
        depth = 1
        from = i
      } else if ((state === 'first' || state === 'after') && c === 93) state = 'done'
      else if (state === 'after' && c === 44) state = 'next'
      else throw new Error(`not a JSON array of objects: unexpected "${String.fromCharCode(c)}" at byte ${offset + i}`)
    }
    if (state === 'item') parts.push(chunk.subarray(from))
    offset += chunk.length
  }
  if (state !== 'done') throw new Error(`truncated JSON array: ended after ${offset} bytes without its closing bracket`)
}

/** UTF-8, else Windows-1252: BCBS Michigan writes (R) as the single byte 0xAE (seen in its plans.json). */
export function decodeJson(bytes) {
  let text
  try {
    text = new TextDecoder('utf-8', { fatal: true }).decode(bytes)
  } catch {
    text = new TextDecoder('windows-1252').decode(bytes)
  }
  return JSON.parse(text.replace(/^\uFEFF/, ''))
}

/** One drugs.json record, checked. Throws rather than reading a wrong type as "no". */
export function checkDrug(drug, n) {
  const fail = (why) => {
    throw new Error(`drug record ${n} (rxnorm_id ${drug?.rxnorm_id ?? '?'}): ${why}`)
  }
  if (!drug || typeof drug !== 'object') fail('not an object')
  if (!/^\d+$/.test(String(drug.rxnorm_id ?? ''))) fail('rxnorm_id is not a number')
  if (typeof drug.drug_name !== 'string' || !drug.drug_name.trim()) fail('drug_name is empty')
  if (!Array.isArray(drug.plans)) fail('plans is not an array')
  for (const p of drug.plans) {
    if (typeof p?.plan_id !== 'string') fail('a plan entry has no plan_id')
    if (typeof p.drug_tier !== 'string') fail(`plan ${p.plan_id}: no drug_tier`)
    if (!Array.isArray(p.years) || !p.years.every((y) => Number.isInteger(Number(y)))) fail(`plan ${p.plan_id}: years is not a list of years`)
    for (const flag of FLAGS) {
      if (p[flag] !== undefined && p[flag] !== null && typeof p[flag] !== 'boolean')
        fail(`plan ${p.plan_id}: ${flag} is ${JSON.stringify(p[flag])}, not true or false`)
    }
  }
  return drug
}

/** Streams a drugs file, checking every record. Returns what the file holds and which flags it
 * ever sets true; `onDrug` sees each record. A file with no records is an error. */
export async function readDrugs(chunks, onDrug = () => {}) {
  const stats = { records: 0, entries: 0, set: Object.fromEntries(FLAGS.map((f) => [f, false])) }
  for await (const bytes of arrayItems(chunks)) {
    const drug = checkDrug(decodeJson(bytes), stats.records)
    stats.records++
    for (const p of drug.plans) {
      stats.entries++
      for (const flag of FLAGS) if (p[flag] === true) stats.set[flag] = true
    }
    onDrug(drug)
  }
  if (!stats.records) throw new Error('drugs file holds no records')
  return stats
}

// ---------------------------------------------------------------------------------------------
// Change detection.

export const UNVERIFIABLE_DAYS = 31 // issuers must republish at least monthly

/** What to do with one remote file: `previous` is what we downloaded, `head` what the server says now.
 * Returns 'new', 'changed', 'unchanged', 'unverifiable' (no ETag or date, fetched recently) or
 * 'expired' (no ETag or date, and our copy is older than a month). */
export function fileVerdict(previous, head, now = new Date()) {
  if (!previous) return 'new'
  if (head.etag && previous.etag) return head.etag === previous.etag ? 'unchanged' : 'changed'
  if (head.lastModified && previous.lastModified) {
    return head.lastModified === previous.lastModified && head.length === previous.length ? 'unchanged' : 'changed'
  }
  const age = (now - new Date(previous.fetchedAt)) / 86_400_000
  return age > UNVERIFIABLE_DAYS ? 'expired' : 'unverifiable'
}

/** A redirect may end somewhere else, so the response's own address is checked too. */
export function assertListedHost(finalUrl, url, hosts) {
  if (!hosts.includes(new URL(finalUrl).host)) throw new Error(`${url} redirected to ${finalUrl}, a host not listed for this issuer`)
}

export const needsDownload = (verdict) => verdict === 'new' || verdict === 'changed' || verdict === 'expired'

// ---------------------------------------------------------------------------------------------
// Names. QHP files mostly print RxNorm names ("0.4 ML adalimumab-adaz 100 MG/ML Auto-Injector",
// "semaglutide 1.5 MG Oral Tablet [Ozempic]"); the app stores inn + brand + a strength sentence.

// Salt words. Ignored only when one side names none: metoprolol tartrate must not match succinate.
const SALTS = new Set(['hydrochloride', 'sulfate', 'calcium', 'sodium', 'potassium', 'besylate', 'succinate',
  'tartrate', 'bitartrate', 'maleate', 'fumarate', 'mesylate', 'citrate', 'phosphate', 'acetate', 'bromide', 'hyclate',
  'monohydrate', 'aspartate', 'saccharate', 'medoxomil'])
const NOT_INGREDIENT = new Set(['and', 'with', 'oral', 'tablet', 'tablets', 'capsule', 'capsules', 'solution', 'suspension',
  'patch', 'cream', 'ointment', 'gel', 'topical', 'vaginal', 'ophthalmic', 'nasal', 'transdermal', 'extended', 'delayed',
  'release', 'er', 'xr', 'xl', 'dr', 'ir', 'odt', 'hfa', 'unbranded', 'injection'])

export function ingredient(text) {
  const all = (text || '').toLowerCase().replace(/\bhcl\b/g, 'hydrochloride').split(/[^a-z]+/)
    .filter((w) => w.length > 1 && !NOT_INGREDIENT.has(w))
  let base = all.filter((w) => !SALTS.has(w))
  let salts = all.filter((w) => SALTS.has(w))
  if (!base.length || base.every((w) => w === 'chloride')) [base, salts] = [all, []] // potassium chloride
  return { base: [...new Set(base)].sort(), salts: [...new Set(salts)] }
}

// First match wins, so the specific forms come first.
const FORMS = [
  ['nebulizer', /inhalation (suspension|solution)|nebuli[sz]/i],
  ['inhaler', /inhal|actuat/i],
  ['eye', /ophthalmic/i],
  ['nasal', /nasal/i],
  ['vaginal-ring', /vaginal (system|ring)/i],
  ['vaginal-cream', /vaginal cream/i],
  ['vaginal-tablet', /vaginal (tablet|insert)/i],
  ['patch', /transdermal|\bpatch/i],
  ['odt', /disintegrat|\bodt\b/i],
  ['chewable', /chewable/i],
  ['sublingual', /sublingual/i],
  ['powder', /powder for|\bpacket|granules/i],
  ['oral-suspension', /oral suspension|for suspension/i],
  // "Injectable Solution" and "Topical Solution" are not oral.
  ['oral-solution', /oral solution|^(?!.*(?:inject|syringe|\bpen|topical)).*\bsolution\b/i],
  ['injection', /inject|syringe|\bpens?\b|\bvials?\b|cartridge|infusion|autoinjector|sureclick/i],
  ['tablet', /tablet/i],
  ['capsule', /capsule/i],
  ['cream', /\bcream\b/i],
  ['ointment', /ointment/i],
  ['gel', /\bgel\b/i],
]
const formOf = (text) => FORMS.find(([, re]) => re.test(text))?.[0] ?? null

const STRENGTH = /(\d+(?:\.\d+)?)\s*(mg|mcg)\b/gi
const toMg = (n, unit) => Math.round(Number(n) * (unit.toLowerCase() === 'mcg' ? 1 : 1000)) / 1000
// Package words RxNorm puts before the ingredient.
const PREFIX = /^(?:(?:NDA\d+|BX Rating|Microencapsulated|Abuse-Deterrent|Sensor|\d+(?:\.\d+)?\s*(?:ML|MG|ACTUAT|HR|DAY)(?:,\s*\d+(?:\.\d+)?\s*MG)*(?:\s+Dose)?)\s+)+/i
const SEGMENT = /^(.*?)\s+(\d+(?:\.\d+)?)\s*(MG|MCG|UNT|MEQ|GM|%)(?:\/[A-Z]+)?(?![A-Z])\s*(.*)$/i

/** A QHP drug_name as { ingredient, brand, form, er, dr, strengths }, or null when it is not in the
 * "<ingredient> <number> <unit> ... <form> [Brand]" shape (packs, abbreviated house names). */
export function parseDrugName(name) {
  const brand = name.match(/\[([^\]]+)\]\s*$/)?.[1] ?? null
  const body = name.replace(/\s*\[[^\]]*\]\s*$/, '').trim()
  if (body.startsWith('{')) return null // a pack of several products
  const words = []
  const strengths = []
  let rest = ''
  for (const segment of body.replace(PREFIX, '').split(' / ')) {
    const m = segment.match(SEGMENT)
    if (!m) return null
    words.push(m[1])
    strengths.push(/^mc?g$/i.test(m[3]) ? toMg(m[2], m[3]) : null)
    rest = m[4]
  }
  const form = formOf(rest)
  if (!form) return null
  const er = /extended release/i.test(rest)
  // "12 HR" and "24 HR" extended-release products (bupropion SR and XL) are different drugs to prescribe.
  const hours = er ? Number(body.match(/(?:^|\s)(12|24) HR /)?.[1]) || null : null
  return { ingredient: ingredient(words.join(' ')), brand, form, er, hours, dr: /delayed release/i.test(rest), strengths }
}

const SOLID = new Set(['tablet', 'capsule', 'odt', 'vaginal-tablet'])
const norm = (s) => (s || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()

/** Is the record's pick the brand product, or the generic whose brand name the record prints for reference? */
function wantsBrand(record) {
  const { brand, genericAvailable } = record.preferredAgent
  if (!brand || /\(generic\)/i.test(brand)) return false
  // With no generic on the market the pick is the brand, whatever a tier name such as "High-Cost Generic,
  // Preferred Brand" says.
  if (record.boglActive || genericAvailable === false) return true
  if (/generic/i.test(record.tier ?? '')) return false
  return /brand|specialty/i.test(record.tier ?? '')
}

/** What the record's pick asks the source for, or { skip: why }. */
export function pickQuery(record) {
  const agent = record.preferredAgent
  if (record.noCoveredAgent || !agent?.inn) return { skip: 'the record names no covered pick' }
  const strength = agent.strength ?? ''
  const primary = strength.replace(/\([^)]*\)/g, ' ')
  const form = formOf(primary) ?? formOf(`${agent.inn} ${strength}`)
  if (!form) return { skip: `no dosage form in "${strength}"` }
  const named = `${agent.inn} ${primary}`
  const values = [...primary.matchAll(STRENGTH)].map((m) => toMg(m[1], m[2]))
  const list = /\d\s*(?:mg|mcg)?\s*(?:,|\bor\b|\bto\b)\s*\d/i.test(primary)
  return {
    ingredient: ingredient(agent.inn.replace(/\([^)]*\)/g, ' ')),
    brand: wantsBrand(record) ? agent.brand : null,
    form,
    er: /extended[- ]release|\b(?:ER|XR|XL)\b/i.test(named),
    dr: /delayed[- ]release|\bDR\b/i.test(named),
    hours: /\bXL\b|24[- ]?h(?:ou)?r/i.test(`${agent.inn} ${strength}`) ? 24 : /\bSR\b|12[- ]?h(?:ou)?r/i.test(`${agent.inn} ${strength}`) ? 12 : null,
    strengths: SOLID.has(form) && values.length ? { values, list } : null,
  }
}

const sameBrand = (want, have) => {
  const [a, b] = [norm(want), norm(have)]
  return a === b || a.startsWith(`${b} `)
}

export function matchesPick(query, product) {
  if (!product || product.form !== query.form || product.er !== query.er || product.dr !== query.dr) return false
  if (query.er && query.hours && product.hours && query.hours !== product.hours) return false
  if (query.brand ? !product.brand || !sameBrand(query.brand, product.brand) : !!product.brand) return false
  const [want, have] = [query.ingredient, product.ingredient]
  // A brand already identifies the product, so its FDA suffix ("erenumab-aooe") may be left off.
  if (!want.base.every((w) => have.base.includes(w))) return false
  if (!query.brand && want.base.length !== have.base.length) return false
  if (want.salts.length && have.salts.length && !want.salts.every((s) => have.salts.includes(s))) return false
  if (!query.strengths) return true
  const { values, list } = query.strengths
  if (list) return product.strengths.length === 1 && values.includes(product.strengths[0])
  const key = (xs) => [...xs].sort((x, y) => x - y).join('/')
  return key(product.strengths) === key(values)
}

const ITEM_FORMS = [[/tablet/i, ['tablet', 'odt']], [/capsule/i, ['capsule']], [/\bpens?\b|syringe|injection|vial|sureclick/i, ['injection']],
  [/solution/i, ['oral-solution']], [/patch/i, ['patch']]]

/** A paRequired entry is comparable only when it is written "Brand (ingredient) forms ...". */
export function itemQuery(item) {
  const m = item.drug.match(/^([A-Za-z][\w'-]*(?: [A-Z][\w'-]*)?)\s*\(([^)]+)\)(.*)$/)
  if (!m) return { skip: 'not written as "Brand (ingredient)"' }
  const forms = ITEM_FORMS.filter(([re]) => re.test(m[3])).flatMap(([, f]) => f)
  return { brand: m[1], ingredient: ingredient(m[2]), forms: forms.length ? forms : null }
}

export function matchesItem(query, product) {
  if (!product?.brand || !sameBrand(query.brand, product.brand)) return false
  if (query.forms && !query.forms.includes(product.form)) return false
  return query.ingredient.base.every((w) => product.ingredient.base.includes(w))
}

// ---------------------------------------------------------------------------------------------
// Comparison.

const NUMBERS = { ONE: 1, TWO: 2, THREE: 3, FOUR: 4, FIVE: 5, SIX: 6 }

export function sourceTier(label) {
  const t = label.toUpperCase().replace(/[-_ ]+/g, ' ').trim()
  const numbered = t.match(/^TIER (ONE|TWO|THREE|FOUR|FIVE|SIX|[1-6])$/)?.[1]
  if (numbered) return `tier ${NUMBERS[numbered] ?? numbered}`
  if (/^(ACA ZERO COPAY|ZERO COST SHARE PREVENTIVE( DRUGS)?|PREVENT(IVE)? DRUGS)$/.test(t)) return 'preventive'
  if (/^(PREFERRED |NON ?PREFERRED )?SPECIALTY( DRUGS)?$/.test(t)) return 'specialty'
  if (/^NON ?PREFERRED GENERICS?$/.test(t)) return 'non-preferred generic'
  if (/^NON ?PREFERRED BRANDS?$/.test(t)) return 'non-preferred brand'
  if (/^PREFERRED BRANDS?$/.test(t)) return 'preferred brand'
  if (/^(PREFERRED )?GENERICS?$/.test(t)) return 'generic'
  return null
}

/** The record's tier in the file's vocabulary: a number when the file numbers its tiers, else a category. */
export function recordTier(text, numbered = false) {
  const t = (text || '').toLowerCase()
  if (!t || /^not\b|unconfirmed/.test(t)) return null
  if (numbered) {
    const n = t.match(/^tier ([1-6])(?![\da-z])/)?.[1]
    return n ? `tier ${n}` : null
  }
  if (/preventive|\baca\b/.test(t)) return 'preventive'
  if (/specialty/.test(t)) return 'specialty'
  if (/non[- ]?preferred generic/.test(t)) return 'non-preferred generic'
  if (/non[- ]?preferred brand/.test(t)) return 'non-preferred brand'
  if (/preferred brand/.test(t)) return 'preferred brand'
  if (/generic/.test(t)) return 'generic'
  return null
}

const statesQl = (note) =>
  /\bQL\b|quantity limit/i.test((note || '').replace(/\b(?:no|without)\s+(?:a\s+)?(?:QL\b|quantity limit)[^.;]*/gi, ' '))

const CONDITIONAL = /\b(?:PA|prior auth\w*)\b[^.;]{0,40}\b(?:for (?:members|patients|ages|adults|children|doses)|if |when |unless |under |over |above |beyond )/i

/** What the record says about prior authorization on its pick. `app` is src/lib/paRequest.ts. */
export function recordPa(record, app) {
  if (record.preferredPaConditional || CONDITIONAL.test(record.preferredRestriction ?? '')) return 'conditional'
  if (!app.preferredNeedsPa(record)) return 'no'
  return app.preferredOutcome(record) === 'step' ? 'step' : 'yes'
}

/** 'yes' / 'no' only when every entry says so; 'mixed' when some do; 'unknown' when a key is missing. */
export function flagValue(entries, flag, reported) {
  if (!reported[flag]) return 'not reported'
  const yes = entries.filter((e) => e[flag] === true).length
  if (yes === entries.length) return 'yes'
  if (yes) return 'mixed'
  return entries.every((e) => e[flag] === false) ? 'no' : 'unknown'
}

/** The source's answer for a set of matched products, over one issuer's plans in one state and year. */
export function answer(products, reported) {
  const entries = products.flatMap((p) => p.entries)
  const labels = [...new Set(entries.map((e) => e.drug_tier))].sort()
  return {
    entries: entries.length,
    plans: new Set(entries.map((e) => e.plan_id)).size,
    labels,
    tiers: [...new Set(labels.map(sourceTier))],
    ...Object.fromEntries(FLAGS.map((f) => [f, flagValue(entries, f, reported)])),
    rxcuis: products.map((p) => p.rxcui),
    names: products.map((p) => p.name),
  }
}

export const describe = (a) =>
  `tier ${a.labels.join(' / ')}; PA ${a.prior_authorization}; step ${a.step_therapy}; QL ${a.quantity_limit}`

/** Plan entries of one issuer's state and plan year. HIOS plan ids read issuer (5) + state (2) + 7. */
export function entriesFor(drug, issuerIds, state, year) {
  const prefixes = issuerIds.map((id) => `${id}${state}`)
  return drug.plans.filter((p) => prefixes.some((x) => p.plan_id.startsWith(x)) && p.years.map(Number).includes(year))
}

/**
 * Findings for one record against one payer's source. `products` are every parsed drug of that payer:
 * { rxcui, name, parsed, entries }. Verdicts: 'contradicts', 'adds', 'review' (the plans or strengths
 * disagree among themselves), 'agrees', 'not compared'.
 */
export function compareRecord(record, products, reported, app) {
  const findings = []
  const push = (verdict, field, drug, detail, source) => findings.push({ verdict, field, drug, detail, ...(source && { source }) })
  const listed = (match) => products.filter((p) => match(p.parsed) && p.entries.length)

  const pick = record.preferredAgent?.brand ?? record.preferredAgent?.inn ?? '(no pick)'
  const query = pickQuery(record)
  const found = query.skip ? [] : listed((p) => matchesPick(query, p))
  if (query.skip) push('not compared', 'pick', pick, query.skip)
  else if (!found.length) push('not compared', 'pick', pick, 'no product matched by name, form and strength')
  else {
    const a = answer(found, reported)
    if (app.coverageDenied(record)) push('contradicts', 'coverage', pick, 'record says not covered; the file lists it', a)
    else if (app.coverageUnconfirmed(record)) push('adds', 'coverage', pick, `record says coverage is not confirmed; the file lists it (${describe(a)})`, a)
    else comparePick(record, pick, a, app, push)
  }

  for (const item of record.paRequired ?? []) {
    if (item.outcome !== 'pa' && item.outcome !== 'nonformulary') {
      push('not compared', 'item', item.drug, `outcome "${item.outcome}" has no matching flag`)
      continue
    }
    const q = itemQuery(item)
    const hits = q.skip ? [] : listed((p) => matchesItem(q, p))
    if (!hits.length) {
      push('not compared', 'item', item.drug, q.skip ?? 'no product matched by brand')
      continue
    }
    const a = answer(hits, reported)
    if (item.outcome === 'nonformulary') push('contradicts', 'item coverage', item.drug, `record says non-formulary; the file lists it (${describe(a)})`, a)
    else if (a.prior_authorization === 'yes') push('agrees', 'item PA', item.drug, 'PA', a)
    else if (a.prior_authorization === 'no') push('contradicts', 'item PA', item.drug, 'record says PA; every listed entry says no PA', a)
    else if (a.prior_authorization === 'mixed') push('review', 'item PA', item.drug, 'record says PA; only some plans or strengths carry it', a)
    else push('not compared', 'item PA', item.drug, `PA ${a.prior_authorization} in the file`)
  }
  return findings
}

function comparePick(record, pick, a, app, push) {
  const pa = recordPa(record, app)
  for (const [field, flag, says] of [
    ['PA', 'prior_authorization', pa === 'conditional' || pa === 'step' ? null : pa === 'yes'],
    // record.stepTherapy is prose about the class's other drugs, not a claim about the pick.
    ['step', 'step_therapy', pa === 'conditional' ? null : pa === 'step'],
  ]) {
    const value = a[flag]
    if (value === 'not reported' || value === 'unknown') push('not compared', field, pick, `${field} ${value} in the file`)
    else if (says === null) push('not compared', field, pick, `record's requirement is ${pa === 'step' ? 'step therapy' : 'conditional'}; the flag cannot say who it binds`)
    else if (value === 'mixed') push('review', field, pick, `record ${says ? `says ${field}` : `has no ${field}`}; only some plans or strengths carry it`, a)
    else if ((value === 'yes') === says) push('agrees', field, pick, `${field} ${value}`, a)
    // A record asking for PA may describe a step the plan files under PA, so a silent step flag says nothing.
    else if (field === 'step' && says && a.prior_authorization === 'yes') push('not compared', field, pick, 'the file flags PA instead of step', a)
    else push('contradicts', field, pick, says ? `record says ${field}; every listed entry says no` : `record has no ${field}; every listed entry says yes`, a)
  }

  const ql = a.quantity_limit
  // Some lists print the limit in the tier ("Tier 1 QL").
  const saysQl = statesQl(`${record.tier ?? ''}; ${record.preferredRestriction ?? ''}`)
  if (ql === 'not reported' || ql === 'unknown') push('not compared', 'QL', pick, `QL ${ql} in the file`)
  else if (saysQl && ql === 'yes') push('agrees', 'QL', pick, 'QL', a)
  else if (saysQl && ql === 'no') push('contradicts', 'QL', pick, 'record says quantity limit; every listed entry says none', a)
  else if (saysQl) push('review', 'QL', pick, 'record says quantity limit; only some plans or strengths carry it', a)
  else if (ql === 'yes') push('adds', 'QL', pick, 'quantity limit on every listed entry; record states none', a)
  else if (ql === 'mixed') push('review', 'QL', pick, 'record states no quantity limit; some plans or strengths carry one', a)
  else push('agrees', 'QL', pick, 'no QL', a)

  const mine = recordTier(record.tier, a.tiers.every((t) => t?.startsWith('tier ')))
  if (!mine || a.tiers.includes(null)) push('not compared', 'tier', pick, `record tier "${record.tier}" vs file ${a.labels.join(' / ')}: no shared vocabulary`)
  else if (a.tiers.length > 1) push('review', 'tier', pick, `record ${mine}; file varies: ${a.labels.join(' / ')}`, a)
  else if (a.tiers[0] === mine) push('agrees', 'tier', pick, mine, a)
  else push('contradicts', 'tier', pick, `record ${mine} ("${record.tier}"); file ${a.labels.join(' / ')}`, a)
}
