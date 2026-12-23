#!/usr/bin/env node
// Drop "until/through <date>" clauses whose date has passed from the fields a prescriber reads.
// The app reads a note such as "needs PA until 12/31/2026" as PA today, so it turns wrong overnight.
//   node scripts/expire-dated-notes.mjs            list what has expired
//   node scripts/expire-dated-notes.mjs --write    drop those clauses (validated write)
//   --today=YYYY-MM-DD                             judge expiry as of another day
import { readFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'

const MONTHS = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december']
const DATE = String.raw`(\d{1,2}/\d{1,2}/(?:\d{4}|\d{2})|\d{4}-\d{2}-\d{2}|(?:${MONTHS.join('|')})\s+\d{1,2},?\s+\d{4})`
// "List current through 10/1/2026" dates the document, not the drug's status.
const UNTIL = new RegExp(String.raw`(?<!\b(?:current|valid|updated|reviewed)\s)\b(?:until|through)\s+${DATE}`, 'gi')

const iso = (y, m, d) => `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`

export function toIso(date) {
  let m = date.match(/^(\d{4})-(\d{2})-(\d{2})$/)
  if (m) return date
  m = date.match(/^(\d{1,2})\/(\d{1,2})\/(\d{2}|\d{4})$/)
  if (m) return iso(m[3].length === 2 ? `20${m[3]}` : m[3], m[1], m[2])
  m = date.match(/^([a-z]+)\s+(\d{1,2}),?\s+(\d{4})$/i)
  return iso(m[3], MONTHS.indexOf(m[1].toLowerCase()) + 1, m[2])
}

/** A clause lasts through its date, so it has expired the day after. */
const expired = (clause, today) => [...clause.matchAll(UNTIL)].some((m) => toIso(m[1]) < today)

const balanced = (s) => s.split('(').length === s.split(')').length

/**
 * `text` without its expired clauses (split at semicolons and sentence ends).
 * null when nothing has expired; { manual: true } when dropping would leave nothing or break a bracket.
 */
export function expireText(text, today) {
  if (typeof text !== 'string' || !expired(text, today)) return null
  const parts = text.split(/(;\s+|(?<=\.)\s+(?=[A-Z]))/)
  let out = ''
  let separator = ''
  for (let i = 0; i < parts.length; i += 2) {
    const clause = parts[i]
    if (expired(clause, today)) {
      if (!balanced(clause)) return { manual: true }
      // Keep the sentence end the dropped clause was carrying.
      if (/\.$/.test(clause) && out && !/\.$/.test(out)) out += '.'
      continue
    }
    if (out) separator = /\.$/.test(out) ? ' ' : (parts[i - 1] ?? '; ')
    out += (out ? separator : '') + clause
  }
  if (!out.trim()) return { manual: true }
  return { text: out[0].toUpperCase() + out.slice(1) }
}

const FIELDS = ['tier', 'preferredRestriction', 'boglNote', 'stepTherapy']

/** Every expired clause in the dataset. With `apply`, rewrites the ones that can be dropped safely. */
export function expireFormulary(data, today, { apply = false } = {}) {
  const changes = []
  const manual = []
  const visit = (where, holder, field) => {
    const result = expireText(holder[field], today)
    if (!result) return
    const entry = { where: `${where} ${field}`, before: holder[field] }
    if (result.manual) return manual.push(entry)
    changes.push({ ...entry, after: result.text })
    if (apply) holder[field] = result.text
  }
  for (const guide of data.guides) {
    for (const record of guide.records) {
      const at = `${guide.id}/${record.payerId}/${record.classId}`
      for (const field of FIELDS) visit(at, record, field)
      for (const alt of record.alternatives ?? []) visit(`${at} "${alt.drug}"`, alt, 'note')
      for (const item of record.paRequired ?? []) visit(`${at} "${item.drug}"`, item, 'reason')
    }
  }
  return { changes, manual }
}

async function main(argv) {
  const write = argv.includes('--write')
  const today = argv.find((a) => a.startsWith('--today='))?.slice('--today='.length) ?? iso(...[new Date()].flatMap((d) => [d.getFullYear(), d.getMonth() + 1, d.getDate()]))
  if (!/^\d{4}-\d{2}-\d{2}$/.test(today)) throw new Error(`--today must be YYYY-MM-DD, got ${today}`)
  await import('./fresh-formulary.mjs')
  const { FORMULARY, writeValidatedFormulary } = await import('./write-formulary.mjs')
  const data = JSON.parse(readFileSync(FORMULARY, 'utf8'))
  const { changes, manual } = expireFormulary(data, today, { apply: write })
  for (const c of changes) console.log(`${c.where}\n  - ${c.before}\n  + ${c.after}`)
  for (const m of manual) console.log(`EDIT BY HAND ${m.where}\n  ${m.before}`)
  console.log(`${today}: ${changes.length} expired clause(s)${write ? ' dropped' : ''}, ${manual.length} to edit by hand`)
  if (write && changes.length) writeValidatedFormulary(data)
  // A clause nobody can drop automatically is still wrong on the page.
  if (manual.length) process.exitCode = 1
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) await main(process.argv.slice(2))
