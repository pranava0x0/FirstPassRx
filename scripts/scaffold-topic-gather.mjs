#!/usr/bin/env node
// Scaffold a gather of NEW topics across existing states, one job per plan document set.
//
//   node scripts/scaffold-topic-gather.mjs --set=gap5 [--dir=<out>] [--date=YYYY-MM-DD]
//   node scripts/scaffold-topic-gather.mjs --set=gap5 --fan-out --dir=<out>
//
// Inputs: scripts/data/gather/{taxonomy,picks}-<set>.json and BRIEF.topic.template.md. Every state
// roster comes from its existing guides; each payer's job lists the archived documents it cites most.
// Payers whose main document is the same file (a national list, a statewide PDL) share one job.
// --fan-out copies each reviewed <dir>/docs/<key>.json to <dir>/<ST>/<payerId>.json for
// merge-gather.mjs, and prints the merge command for every state whose jobs are all done.
import './fresh-formulary.mjs'
import fs from 'node:fs'
import path from 'node:path'

const arg = (n, d) => (process.argv.find((a) => a.startsWith(`--${n}=`)) || '').slice(n.length + 3) || d
const SET = arg('set')
if (!SET) { console.error('usage: --set=<name> [--dir=] [--date=] [--fan-out]'); process.exit(2) }
const DATE = arg('date', new Date().toISOString().slice(0, 10))
const DIR = arg('dir', `data-gathering/${SET}-${DATE}`)
const read = (p) => JSON.parse(fs.readFileSync(p, 'utf8'))
const UHC_E_CARVE_OUT = new Set(['CT', 'NJ', 'NY'])
const taxonomy = read(`scripts/data/gather/taxonomy-${SET}.json`)

if (process.argv.includes('--fan-out')) {
  const jobs = read(path.join(DIR, 'jobs.json'))
  const data = read('src/data/formulary.json')
  const regions = new Map(data.guides.map((g) => [g.stateCode, g.region]))
  const done = new Set()
  const waiting = new Set()
  const byHand = []
  for (const job of jobs) {
    const file = path.join(DIR, 'docs', `${job.key}.json`)
    if (!fs.existsSync(file)) { job.users.forEach((u) => waiting.add(u.state)); continue }
    const doc = read(file)
    const prose = JSON.stringify(doc.records)
    const states = new Set(job.users.map((u) => u.state))
    for (const u of job.users) {
      // A shared document is re-used only where its reading holds. UnitedHealthcare's "E" code
      // means PA in CT, NJ and NY and exclusion elsewhere, and prose naming one state is wrong in another.
      const why = states.size > 1 && /uhc|unitedhealth/i.test(`${u.payerId} ${job.key}`) && UHC_E_CARVE_OUT.has(u.state) && /\bE\b|may be excluded/.test(prose)
        ? 'UnitedHealthcare "E" carve-out state'
        : [...regions].find(([code, name]) => states.size > 1 && code !== u.state && new RegExp(`\\b${name}\\b`).test(prose))?.[1]
      if (why) {
        byHand.push(`${u.state}:${u.payerId} (${job.key}): ${why === 'UnitedHealthcare "E" carve-out state' ? why : `records name ${why}`}`)
        fs.rmSync(path.join(DIR, u.state, `${u.payerId}.json`), { force: true })
        waiting.add(u.state)
        continue
      }
      fs.mkdirSync(path.join(DIR, u.state), { recursive: true })
      fs.writeFileSync(path.join(DIR, u.state, `${u.payerId}.json`), JSON.stringify({ payerId: u.payerId, references: doc.references, records: doc.records }, null, 1) + '\n')
      done.add(u.state)
    }
  }
  for (const state of [...done].sort()) {
    if (waiting.has(state)) continue
    // The roster this scaffold read: every payer in any of the state's guides, which is wider
    // than any one guide's (Maryland's acid-reflux guide has no Cigna).
    const payers = new Map()
    for (const g of data.guides.filter((x) => x.stateCode === state)) {
      for (const p of g.payers) if (jobs.some((j) => j.users.some((u) => u.state === state && u.payerId === p.id)) && !payers.has(p.id)) payers.set(p.id, p)
    }
    fs.writeFileSync(path.join(DIR, state, 'payers.json'), JSON.stringify({ region: regions.get(state), payers: [...payers.values()] }, null, 1) + '\n')
    fs.copyFileSync(`scripts/data/gather/taxonomy-${SET}.json`, path.join(DIR, state, 'taxonomy.json'))
    console.log(`node scripts/merge-gather.mjs --dir=${DIR}/${state} --state=${state} --payers-file=${DIR}/${state}/payers.json`)
  }
  if (byHand.length) console.log(`write these by hand, not copied:\n  ${byHand.join('\n  ')}`)
  if (waiting.size) console.log(`still waiting on jobs for: ${[...waiting].sort().join(' ')}`)
  process.exit(0)
}

const data = read('src/data/formulary.json')
// Several manifest entries can share a URL; keep the one whose bytes are on disk.
const saved = new Map(Object.values(read('sources/manifest.json').entries)
  .filter((e) => e.saved_path && fs.existsSync(e.saved_path)).map((e) => [e.url, e.saved_path]))
const slots = new Map()
for (const g of data.guides) {
  for (const r of g.records) {
    const slot = slots.get(`${g.stateCode}:${r.payerId}`) ?? { state: g.stateCode, payerId: r.payerId, payer: g.payers.find((p) => p.id === r.payerId), urls: new Map() }
    slots.set(`${g.stateCode}:${r.payerId}`, slot)
    for (const id of r.sourceIds) {
      const ref = (g.references ?? data.references).find((x) => x.id === id)
      if (!ref || /dailymed|accessdata|api\.fda|fda\.gov/.test(ref.url)) continue
      const u = slot.urls.get(ref.url) ?? { ref, count: 0 }
      u.count++
      slot.urls.set(ref.url, u)
    }
  }
}
const jobs = new Map()
for (const slot of [...slots.values()].sort((a, b) => a.state.localeCompare(b.state))) {
  const docs = [...slot.urls.values()].sort((a, b) => b.count - a.count)
    .filter((u) => saved.has(u.ref.url)).slice(0, 4)
  if (!docs.length) { console.log(`NO ARCHIVE ${slot.state}:${slot.payerId}`); continue }
  const top = docs[0].ref.url
  let job = jobs.get(top)
  if (!job) {
    let key = `${slot.payerId}`
    if ([...jobs.values()].some((j) => j.key === key)) key = `${slot.payerId}-${slot.state.toLowerCase()}`
    job = { key, from: slot.state, payer: slot.payer, docs: docs.map((u) => ({ file: saved.get(u.ref.url), reference: u.ref })), users: [] }
    jobs.set(top, job)
  }
  job.users.push({ state: slot.state, payerId: slot.payerId })
}
fs.mkdirSync(path.join(DIR, 'jobs'), { recursive: true })
fs.mkdirSync(path.join(DIR, 'docs'), { recursive: true })
for (const job of jobs.values()) {
  const shared = job.users.length > 1 ? `\nThis file is used by ${job.users.length} state plans: name no state in any field.\n` : ''
  fs.writeFileSync(path.join(DIR, 'jobs', `${job.key}.md`), [
    `# ${job.key} — ${job.payer.name} (${job.users.map((u) => u.state).join(', ')})`, shared,
    ...job.docs.map((d) => `- file ${d.file}\n  reference ${JSON.stringify(d.reference)}`), '',
  ].join('\n'))
}
const picks = Object.entries(read(`scripts/data/gather/picks-${SET}.json`)).map(([c, p]) => `${c}: ${JSON.stringify(p)}`).join('\n')
const brief = fs.readFileSync('scripts/data/gather/BRIEF.topic.template.md', 'utf8')
  .replaceAll('{{TOPICS}}', Object.values(taxonomy.topics).map((t) => t.topic).join(', '))
  .replaceAll('{{DATE}}', DATE).replaceAll('{{DIR}}', DIR).replaceAll('{{PICKS}}', picks)
fs.writeFileSync(path.join(DIR, 'BRIEF.md'), brief)
fs.copyFileSync(`scripts/data/gather/taxonomy-${SET}.json`, path.join(DIR, 'taxonomy.json'))
fs.writeFileSync(path.join(DIR, 'jobs.json'), JSON.stringify([...jobs.values()], null, 1) + '\n')
console.log(`${slots.size} payer slots, ${jobs.size} jobs in ${DIR}`)
for (const j of jobs.values()) console.log(j.key, j.users.length, j.docs.map((d) => `${Math.round(fs.statSync(d.file).size / 1e5) / 10}MB`).join(' '))
