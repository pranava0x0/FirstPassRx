#!/usr/bin/env node
// Audit of the "By medication" catalog for splits and merges that should not be there. Complements
// check-medication-catalog.mjs (which checks that every entry resolves to plan cards) by asking the
// reverse question: did one product end up as two entries, or two products as one, or did an entry
// pick an odd name? Read-only; prints counts and examples, exit 0 always (it is a survey, the
// regression tests pin what was fixed).
//
//   node scripts/audit-medication-map.mjs [--json=out.json] [--states=IN,MN,...] [--show=N]
import './fresh-formulary.mjs'
import { readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { SAME_PRODUCT_SALTS, medicationEntries, productKey, rawProductKey } from '../src/lib/medicationEntries.mjs'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
const gen = (f) => JSON.parse(readFileSync(join(ROOT, 'src/data/generated', f), 'utf8'))
const catalog = gen('medications.json')
const aliases = gen('medication-aliases.json')
const data = JSON.parse(readFileSync(join(ROOT, 'src/data/formulary.json'), 'utf8'))
const arg = (k, d) => (process.argv.find((a) => a.startsWith(`--${k}=`)) ?? `--${k}=${d}`).split('=').slice(1).join('=')
const show = Number(arg('show', 8))
const NEW12 = new Set('IN MN SC LA AR ID MT AK WI WV NE ME'.split(' '))
const stateOf = (gid) => gid.split('-')[0].toUpperCase()
const scopeStates = (scopes) => new Set([...scopes].map((s) => stateOf(s.split('/')[0])))

const baseOf = (key) => key.split(' ').filter((w) => !w.startsWith('~'))
const formOf = (key) => key.split(' ').filter((w) => w.startsWith('~')).join(' ')
const SALT = new Set(['sodium', 'potassium', 'calcium', 'magnesium', 'hydrobromide', 'maleate', 'succinate', 'tartrate', 'mesylate', 'besylate', 'fumarate', 'phosphate', 'acetate', 'citrate', 'bromide', 'chloride', 'nitrate', 'sulfate', 'hcl'])
// Words the key rules drop on purpose (medicationEntries.mjs): one-salt drugs, Farxiga's salt, "combo".
const DROPPED_BY_RULE = new Set([...Object.values(SAME_PRODUCT_SALTS).flat(), 'propanediol', 'combo', 'combination'])
// Words that mean a label carries prose, not a product name.
const PROSE = new Set(['is', 'to', 'for', 'in', 'the', 'as', 'or', 'listed', 'labeled', 'printed', 'document', 'entry', 'row', 'italic', 'available', 'lowercase', 'plain', 'preferred', 'combo', 'forms', 'strengths', 'pdl', 'section', 'see', 'note', 'per', 'with', 'without', 'covered', 'not', 'on', 'of', 'at', 'by', 'also', 'both', 'listing', 'brand', 'generic'])

const keys = new Map() // key -> { names:Set, scopes:Set }
for (const [name, scopes] of Object.entries(catalog)) {
  const k = productKey(name, aliases)
  if (!keys.has(k)) keys.set(k, { name, scopes: new Set() })
  scopes.forEach((s) => keys.get(k).scopes.add(s))
}
const out = { splitSameBase: [], splitSalt: [], splitSubset: [], splitTypo: [], proseKeys: [], oddNames: [], merges: [], newStateOnly: [] }

// 1. Two entries whose molecules and brand are the same words (salts, plurals aside) and whose forms
//    cannot be told apart: equal, or one names none. Distinct real forms (tablet vs pen) are not a split.
const KEEP = new Set(['gel', 'cream', 'ointment', 'lotion', 'foam', 'shampoo', 'solution', 'suspension', 'granules', 'packet', 'packets', 'chewable', 'odt', 'film', 'spray', 'drops', 'sublingual', 'buccal', 'ophthalmic', 'otic', 'topical', 'rectal', 'suppository', 'enema', 'lozenge', 'troche', 'external', 'syrup', 'kit', 'kits', 'syringes'])
const molWords = (k) => baseOf(k).filter((w) => !SALT.has(w) && !KEEP.has(w)).map((w) => w.replace(/s$/, ''))
const formSet = (k) => new Set([...k.split(' ').filter((w) => w.startsWith('~')), ...baseOf(k).filter((w) => KEEP.has(w) && w !== 'topical' && w !== 'external')])
const byMols = new Map()
for (const [k, v] of keys) {
  const m = molWords(k).sort().join(' ')
  if (!byMols.has(m)) byMols.set(m, [])
  byMols.get(m).push({ k, name: v.name })
}
for (const [, group] of byMols) {
  if (group.length < 2) continue
  const bare = group.filter((g) => !formSet(g.k).size)
  const withForm = group.filter((g) => formSet(g.k).size)
  const distinct = new Set(withForm.map((g) => [...formSet(g.k)].sort().join(' ')))
  // a formless spelling beside exactly one real form should have joined it; beside several it cannot
  if (bare.length && distinct.size === 1) out.splitSameBase.push([...bare, ...withForm].map((g) => g.name).slice(0, 4))
  else if (bare.length > 1 && !withForm.length) out.splitSalt.push(bare.map((g) => g.name).slice(0, 4))
  else if (withForm.length > distinct.size) out.splitSalt.push(withForm.map((g) => g.name).slice(0, 4))
}

// 2. A bare brand entry beside its brand + molecule entry (alias step declined: two real forms).
const brandInn = new Map() // brand word -> Set(inn words)
for (const g of data.guides) for (const r of g.records) {
  const a = r.preferredAgent
  if (!a?.brand || a.brand === a.inn) continue
  const b = baseOf(rawProductKey(a.brand))
  if (b.length !== 1) continue
  if (!brandInn.has(b[0])) brandInn.set(b[0], new Set())
  baseOf(rawProductKey(a.inn)).forEach((w) => brandInn.get(b[0]).add(w))
}
const byBase = new Map()
for (const [k, v] of keys) byBase.set(baseOf(k).join(' '), [...(byBase.get(baseOf(k).join(' ')) ?? []), { k, name: v.name }])
for (const [k, v] of keys) {
  const b = baseOf(k)
  if (b.length !== 1 || !brandInn.has(b[0])) continue
  const full = [b[0], ...brandInn.get(b[0])].sort().join(' ')
  const hits = (byBase.get(full) ?? []).filter((h) => h.k !== k)
  if (hits.length) out.splitSubset.push([v.name, ...hits.map((h) => h.name)])
}

// 3. One-letter typos between single-word bases, and between whole bases of equal word count.
const near = (a, b) => {
  if (a === b || Math.abs(a.length - b.length) > 1 || a.length < 7) return false
  let i = 0
  while (i < a.length && a[i] === b[i]) i++
  if (a.length === b.length) return a.slice(i + 1) === b.slice(i + 1)
  const [s, l] = a.length < b.length ? [a, b] : [b, a]
  return s.slice(i) === l.slice(i + 1)
}
const singles = [...keys].filter(([k]) => baseOf(k).length === 1)
const byLen = new Map()
for (const [k, v] of singles) byLen.set(baseOf(k)[0].length, [...(byLen.get(baseOf(k)[0].length) ?? []), [k, v]])
for (const [len, list] of byLen) {
  for (const [k, v] of list) {
    for (const l of [len - 1, len, len + 1]) {
      for (const [k2, v2] of byLen.get(l) ?? []) {
        if (k < k2 && near(baseOf(k)[0], baseOf(k2)[0])) out.splitTypo.push([v.name, v2.name])
      }
    }
  }
}

// 4. Keys that carry prose words, or names with an odd spelling.
for (const [k, v] of keys) {
  const bad = baseOf(k).filter((w) => PROSE.has(w))
  if (bad.length) out.proseKeys.push([v.name, bad.join(',')])
  const n = v.name
  const head = n.split(' · ')[0]
  const why = []
  if (/[A-Z]{4,}/.test(head) && head === head.toUpperCase() && /[A-Z]/.test(head)) why.push('all caps')
  if (/\s{2,}|^\s|\s$/.test(n)) why.push('whitespace')
  if ((head.match(/\(/g) ?? []).length !== (head.match(/\)/g) ?? []).length) why.push('unbalanced paren')
  if (/[;:]|\.\.|[,]\s*$/.test(head)) why.push('punctuation')
  if (head.length > 70) why.push('long')
  if (/\bgeneric\b/i.test(head)) why.push('says generic')
  if (/[^\x20-\x7E®™–—é]/.test(head)) why.push('odd char')
  if (why.length) out.oddNames.push([n, why.join(',')])
}

// 5. Aliases that drop a word other than a salt or form (a merge of two products?).
for (const [from, to] of Object.entries(aliases)) {
  const f = new Set(baseOf(from))
  const t = new Set(baseOf(to))
  const dropped = [...f].filter((w) => !t.has(w) && !SALT.has(w) && !DROPPED_BY_RULE.has(w))
  const added = [...t].filter((w) => !f.has(w))
  if (dropped.length) out.merges.push([from, to, `drops ${dropped.join(',')}`])
  else if (added.length > 3) out.merges.push([from, to, `adds ${added.join(',')}`])
}

// 6. Entries that exist only in the twelve new states, and how many entries each new state reaches.
const reach = {}
for (const [, v] of keys) for (const st of scopeStates(v.scopes)) reach[st] = (reach[st] ?? 0) + 1
for (const [k, v] of keys) {
  const sts = scopeStates(v.scopes)
  if (sts.size && [...sts].every((s) => NEW12.has(s))) out.newStateOnly.push([v.name, [...sts].join(',')])
}

const stateFilter = arg('states', '')
const keep = stateFilter ? new Set(stateFilter.split(',')) : null
console.log(`${keys.size} products · ${Object.keys(aliases).length} aliases`)
for (const [k, list] of Object.entries(out)) {
  console.log(`\n${k}: ${list.length}`)
  for (const row of list.slice(0, show)) console.log('  ' + JSON.stringify(row))
}
console.log('\nproducts reaching each state:', Object.entries(reach).sort().map(([s, n]) => `${s}${NEW12.has(s) ? '*' : ''}:${n}`).join(' '))
const file = arg('json', '')
if (file) writeFileSync(file, JSON.stringify(out, null, 1))
void keep
