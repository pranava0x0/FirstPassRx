#!/usr/bin/env node
// Generates docs/formulary-map.md: one row per state and plan, with the formulary it cites.
// States with drug-level data come from the app's guides (one guide per state and topic); any
// other state comes from src/data/state-index.json (links only). Run: npm run build:map.

import { readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { dirname, join } from 'node:path'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')

const cell = (s) => String(s ?? '').replace(/\s+/g, ' ').replace(/\|/g, '\\|').trim()

/** Plan category, from the record's segment or else its name. */
function kindOf(p) {
  if (p.marketSegment) return p.marketSegment
  const t = `${p.name} ${p.aka ?? ''}`.toLowerCase()
  if (/medicare|part d/.test(t)) return 'Medicare'
  if (/priority partners|healthchoice|community plan|better health|amerigroup|wellpoint|family choice/.test(t))
    return 'Medicaid MCO'
  if (/medicaid|masshealth|medical assistance/.test(t)) return 'Medicaid'
  return 'Commercial'
}

/** state code -> { name, topics, plans: name -> { payer, topics, refs: url -> { ref, n } } } */
export function byState(guides) {
  const states = new Map()
  for (const g of guides) {
    let s = states.get(g.stateCode)
    if (!s) states.set(g.stateCode, (s = { name: g.region, topics: new Set(), plans: new Map() }))
    s.topics.add(g.topicId)
    const refs = new Map((g.references ?? []).map((r) => [r.id, r]))
    for (const p of g.payers) {
      let plan = s.plans.get(p.name)
      if (!plan) s.plans.set(p.name, (plan = { payer: p, topics: new Set(), refs: new Map() }))
      plan.topics.add(g.topicId)
      const ref = refs.get(p.sourceIds?.[0])
      if (!ref?.url) continue
      const seen = plan.refs.get(ref.url) ?? { ref, n: 0 }
      seen.n += 1
      plan.refs.set(ref.url, seen)
    }
  }
  return states
}

export function renderMap(guides, stateIndex) {
  const states = [...byState(guides)].sort((a, b) => a[1].name.localeCompare(b[1].name))
  const indexOnly = stateIndex.states.filter((s) => !states.some(([code]) => code === s.code))
  const out = []
  out.push('# FirstPassRx: state, plan, PBM and formulary map\n')
  out.push(
    "> Where each plan publishes its drug coverage. Each row links the document most of that plan's\n" +
      '> topics cite. **Generated** by `npm run build:map`; do not edit by hand. Check links with\n' +
      '> `npm run trace:live`.\n',
  )
  out.push('## Coverage\n')
  out.push('| State | Topics with drug-level data | Plans |')
  out.push('| --- | --- | --- |')
  for (const [code, s] of states) out.push(`| ${cell(s.name)} (${code}) | ${s.topics.size} | ${s.plans.size} |`)
  for (const s of indexOnly) out.push(`| ${cell(s.name)} (${s.code}) | index only | ${s.plans.length} |`)
  out.push('')

  for (const [code, s] of states) {
    out.push(`## ${cell(s.name)} (${code})\n`)
    out.push('| Plan | Type | PBM | Topics | Published formulary (as of) |')
    out.push('| --- | --- | --- | --- | --- |')
    for (const [name, plan] of [...s.plans].sort((a, b) => a[0].localeCompare(b[0]))) {
      const top = [...plan.refs.values()].sort((a, b) => b.n - a.n || a.ref.url.localeCompare(b.ref.url))[0]?.ref
      const link = top
        ? `[${cell(top.label)}](${top.url})${top.effectiveDate ? ` (eff. ${cell(top.effectiveDate)})` : ''}`
        : plan.payer.formularyUrl
          ? `[formulary](${plan.payer.formularyUrl})`
          : 'none recorded'
      out.push(`| ${cell(name)} | ${cell(kindOf(plan.payer))} | ${cell(plan.payer.pbm)} | ${plan.topics.size} | ${link} |`)
    }
    out.push('')
  }

  for (const s of indexOnly) {
    out.push(`## ${s.name} (${s.code}): index only\n`)
    if (s.note) out.push(`> ${cell(s.note)}\n`)
    out.push('| Plan | Type | PBM | Published formulary |')
    out.push('| --- | --- | --- | --- |')
    for (const p of s.plans) {
      const flag = p.fetchedOk ? '' : ' (landing page only; drug list not directly reachable)'
      const link = `[${cell(p.formularyLabel || 'formulary')}](${p.formularyUrl})${p.effectiveDate ? ` (eff. ${cell(p.effectiveDate)})` : ''}${flag}`
      out.push(`| ${cell(p.name)} | ${cell(p.kind)} | ${cell(p.pbm)} | ${link} |`)
    }
    out.push('')
  }

  const plans = states.reduce((n, [, s]) => n + s.plans.size, 0) + indexOnly.reduce((n, s) => n + s.plans.length, 0)
  return { text: out.join('\n'), states: states.length, indexOnly: indexOnly.length, plans }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  await import('./fresh-formulary.mjs')
  const read = (path) => JSON.parse(readFileSync(join(ROOT, path), 'utf8'))
  const map = renderMap(read('src/data/formulary.json').guides, read('src/data/state-index.json'))
  writeFileSync(join(ROOT, 'docs/formulary-map.md'), map.text)
  console.log(`docs/formulary-map.md: ${map.states} in-app states + ${map.indexOnly} index states, ${map.plans} plans`)
}
