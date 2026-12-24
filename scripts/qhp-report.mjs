#!/usr/bin/env node
// What the fetched ACA Marketplace (QHP) formularies would add to, or contradict in, one state's
// records. Reads data-gathering/qhp/<ST>/ (run scripts/fetch-qhp.mjs first) and writes no record.
// Only payers listed in scripts/data/qhp/states.json are compared: an employer list is another product.
//
//   node scripts/qhp-report.mjs --state=TN [--year=2026] [--out=report.md] [--json=findings.json]
import './fresh-formulary.mjs'
import { createReadStream, existsSync, readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { runnerImport } from 'vite'
import { compareRecord, entriesFor, FLAGS, parseDrugName, readDrugs } from './qhp-lib.mjs'

const ROOT = fileURLToPath(new URL('../', import.meta.url))
const arg = (n) => (process.argv.find((a) => a.startsWith(`--${n}=`)) || '').slice(n.length + 3)

const state = arg('state').toUpperCase()
const year = Number(arg('year') || new Date().getFullYear())
const config = JSON.parse(readFileSync(new URL('./data/qhp/states.json', import.meta.url), 'utf8'))
const issuers = config.states[state]
if (!issuers) throw new Error(`--state must be one of ${Object.keys(config.states).join(', ')}`)
const dir = `${ROOT}data-gathering/qhp/${state}`
if (!existsSync(`${dir}/state.json`)) throw new Error(`no download for ${state}: run node scripts/fetch-qhp.mjs --state=${state}`)
const saved = JSON.parse(readFileSync(`${dir}/state.json`, 'utf8'))

// Coverage and PA status are read only through the app's own rules.
const { module: app } = await runnerImport(`${ROOT}src/lib/paRequest.ts`)
const { guides } = JSON.parse(readFileSync(`${ROOT}src/data/formulary.json`, 'utf8'))

const sources = new Map() // payerId -> { products: Map, reported }
const files = []
for (const issuer of issuers) {
  const source = sources.get(issuer.payerId) ?? { products: new Map(), reported: Object.fromEntries(FLAGS.map((f) => [f, false])) }
  sources.set(issuer.payerId, source)
  const mine = Object.entries(saved.files).filter(([, f]) => f.indexUrl === issuer.indexUrl)
  if (!mine.length) throw new Error(`no drugs file downloaded for ${issuer.indexUrl}`)
  for (const [url, meta] of mine) {
    const stats = await readDrugs(createReadStream(`${dir}/${meta.file}`), (drug) => {
      const entries = entriesFor(drug, issuer.issuerIds, state, year)
      if (!entries.length) return
      const key = `${drug.rxnorm_id}|${drug.drug_name}`
      const product = source.products.get(key) ?? { rxcui: String(drug.rxnorm_id), name: drug.drug_name, parsed: parseDrugName(drug.drug_name), entries: [] }
      product.entries.push(...entries)
      source.products.set(key, product)
    })
    for (const f of FLAGS) source.reported[f] ||= stats.set[f]
    files.push({ url, payerId: issuer.payerId, ...meta, records: stats.records, entries: stats.entries })
  }
}

const findings = []
let records = 0
for (const guide of guides.filter((g) => g.stateCode === state)) {
  for (const record of guide.records) {
    const source = sources.get(record.payerId)
    if (!source || record.verification === 'example') continue
    records++
    for (const f of compareRecord(record, [...source.products.values()], source.reported, app))
      findings.push({ guide: guide.id, payerId: record.payerId, classId: record.classId, ...f })
  }
}
// Zero compared is a broken run, not a clean one.
if (!records) throw new Error(`no ${state} record belongs to ${[...sources.keys()].join(', ')}`)
for (const [payerId, source] of sources) if (!source.products.size) throw new Error(`${payerId}: the files list no drug for a ${state} plan in ${year}`)

const count = (verdict) => findings.filter((f) => f.verdict === verdict).length
const lines = [`# QHP formulary comparison: ${state}, plan year ${year}`, '']
for (const [payerId, source] of sources) {
  const products = [...source.products.values()]
  const off = FLAGS.filter((f) => !source.reported[f])
  lines.push(`- ${payerId}: ${products.length} drugs listed for ${state} ${year} plans, ${new Set(products.flatMap((p) => p.entries.map((e) => e.plan_id))).size} plan ids; ${products.filter((p) => p.parsed).length} names readable.` +
    (off.length ? ` Not reported by the issuer (never true): ${off.join(', ')}.` : ''))
}
lines.push('', 'Source files:')
for (const f of files) lines.push(`- ${f.url} (${f.records} drugs, ${f.entries} plan entries, last modified ${f.lastModified ?? 'not given'}, fetched ${f.fetchedAt.slice(0, 10)}, sha256 ${f.sha256.slice(0, 16)})`)
lines.push('', `Records examined: ${records}. Checks: ${findings.length}.`, '',
  '| Verdict | Checks | Records |', '|---|---|---|',
  ...['contradicts', 'adds', 'review', 'agrees', 'not compared'].map((v) =>
    `| ${v} | ${count(v)} | ${new Set(findings.filter((f) => f.verdict === v).map((f) => `${f.guide}/${f.classId}/${f.payerId}`)).size} |`))
for (const [verdict, title] of [['contradicts', 'Contradicts the record'], ['adds', 'Would add'], ['review', 'Plans or strengths disagree (read before using)']]) {
  lines.push('', `## ${title}`, '')
  for (const f of findings.filter((x) => x.verdict === verdict)) {
    const s = f.source
    lines.push(`- ${f.payerId} ${f.classId}: **${f.drug}** ${f.field}: ${f.detail}.` +
      (s ? ` RxCUI ${s.rxcuis.slice(0, 4).join(', ')}${s.rxcuis.length > 4 ? ` +${s.rxcuis.length - 4}` : ''}; ${s.plans} plans.` : ''))
  }
}
lines.push('', '## Not compared, by reason', '')
const reasons = new Map()
for (const f of findings.filter((x) => x.verdict === 'not compared')) {
  const why = f.detail.replace(/"[^"]*"/g, '"..."')
  reasons.set(why, (reasons.get(why) ?? 0) + 1)
}
for (const [why, n] of [...reasons].sort((a, b) => b[1] - a[1])) lines.push(`- ${n}: ${why}`)
lines.push('', 'These are Marketplace lists (employer lists differ), published by the issuer "AS IS". Check each contradiction against the plan\'s formulary PDF before changing a record.')

const text = lines.join('\n') + '\n'
if (arg('json')) writeFileSync(arg('json'), JSON.stringify(findings, null, 2) + '\n')
if (arg('out')) writeFileSync(arg('out'), text)
console.log(arg('out') ? `${records} records, ${count('contradicts')} contradictions, ${count('adds')} additions, ${count('review')} to review, ${count('agrees')} agree, ${count('not compared')} not compared -> ${arg('out')}` : text)
