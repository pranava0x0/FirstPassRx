// What changed in the data between two versions, for a reviewer. Nothing here decides a status: every
// status, "clears every plan" list and cash hit comes from the app functions handed in (loadApp), so
// the digest says what the app of each version would show. CLI: review-digest.mjs. docs/review-digest.md.
import { isDeepStrictEqual } from 'node:util'

const NEEDED = {
  'medicationEntries.mjs': ['medicationEntries'],
  'medicationLookup.ts': ['findings'],
  'medicationMap.ts': ['cellFor'],
  'stateView.ts': ['pickStatus', 'productsClearingEveryPlan'],
  'cash.ts': ['goodRxPrice', 'costPlusPrice', 'goodRxUrl', 'costPlusUrl'],
}

/** The app functions of the source tree at `root`, loaded through Vite so its TypeScript runs as written. */
export async function loadApp(root) {
  const { createServer } = await import('vite')
  const server = await createServer({
    configFile: false, root, logLevel: 'silent', appType: 'custom',
    server: { middlewareMode: true, hmr: false, ws: false, watch: null },
    optimizeDeps: { noDiscovery: true, include: [] },
  })
  try {
    const app = {}
    for (const [file, names] of Object.entries(NEEDED)) {
      const loaded = await server.ssrLoadModule(`/src/lib/${file}`)
      for (const name of names) {
        if (typeof loaded[name] !== 'function') throw new Error(`src/lib/${file} has no ${name}()`)
        app[name] = loaded[name]
      }
    }
    return app
  } finally {
    await server.close()
  }
}

const recordKey = (guide, r) => `${guide.id}/${r.payerId}/${r.classId}`

function view(guide) {
  const records = new Map(guide.records.map((r) => [`${r.payerId}|${r.classId}`, r]))
  return {
    ...guide,
    getRecord: (p, c) => records.get(`${p}|${c}`),
    getPayer: (id) => guide.payers.find((p) => p.id === id),
    resolveSources: () => [],
  }
}

/** The pick and each alternative of a record, with an id that survives between versions. */
function listings(app, record) {
  const seen = new Map()
  const out = new Map()
  for (const entry of app.medicationEntries(record)) {
    const at = seen.get(entry.label) ?? 0 // position among the record's findings for this label
    seen.set(entry.label, at + 1)
    if (entry.kind === 'barrier') continue
    const pick = entry.kind === 'pick'
    const drug = pick ? entry.label : record.alternatives[entry.index].drug
    let n = 0
    let id = pick ? 'pick' : `alt:${drug}#0`
    while (out.has(id)) id = `alt:${drug}#${++n}`
    out.set(id, { pick, label: entry.label, at, drug, note: pick ? record.preferredRestriction : record.alternatives[entry.index].note })
  }
  return out
}

/** What each view says about each listing. */
function statuses(app, guideView, record) {
  const out = listings(app, record)
  for (const l of out.values()) {
    l.views = {
      lookup: app.findings(record, l.label)[l.at]?.label ?? 'none',
      map: app.cellFor(guideView, record, record.classId, l.label).status,
    }
    if (l.pick) l.views['by-state'] = app.pickStatus(guideView, record)
  }
  return out
}

const AGENT = 'preferredAgent'
function changedFields(a, b) {
  const out = []
  for (const key of new Set([...Object.keys(a), ...Object.keys(b)])) {
    if (isDeepStrictEqual(a[key], b[key])) continue
    if (key !== AGENT) out.push(key)
    else
      for (const sub of new Set([...Object.keys(a[key] ?? {}), ...Object.keys(b[key] ?? {})]))
        if (!isDeepStrictEqual(a[key]?.[sub], b[key]?.[sub])) out.push(`${AGENT}.${sub}`)
  }
  return out
}

const FLIPS = ['preferredAgent.inn', 'preferredAgent.brand', 'preferredAgent.genericAvailable', 'boglActive', 'verification', 'preferredPaRequired', 'preferredPaConditional']
const SIG = ['preferredAgent.sig', 'preferredAgent.sigShort', 'preferredAgent.plainSig']
const at = (record, path) => path.split('.').reduce((value, key) => value?.[key], record)

/** Added, removed and re-worded entries of a record's list, matched by drug name. */
function listEdits(before = [], after = [], text) {
  const byDrug = (list) => {
    const map = new Map()
    for (const item of list) map.set(item.drug, [...(map.get(item.drug) ?? []), item])
    return map
  }
  const a = byDrug(before)
  const b = byDrug(after)
  const added = []
  const removed = []
  const reworded = []
  for (const drug of new Set([...a.keys(), ...b.keys()])) {
    const was = (a.get(drug) ?? []).map(text)
    const now = (b.get(drug) ?? []).map(text)
    const gone = was.filter((t) => !now.includes(t))
    const fresh = now.filter((t) => !was.includes(t))
    const pairs = Math.min(gone.length, fresh.length)
    for (let i = 0; i < pairs; i++) reworded.push({ drug, from: gone[i], to: fresh[i] })
    for (const t of gone.slice(pairs)) removed.push({ drug, text: t })
    for (const t of fresh.slice(pairs)) added.push({ drug, text: t })
  }
  // One drug out and one in with the same wording is a rename.
  const renamed = []
  for (const out of [...removed]) {
    const same = added.filter((x) => x.text === out.text)
    if (!out.text || same.length !== 1 || removed.filter((x) => x.text === out.text).length !== 1) continue
    renamed.push({ from: out.drug, to: same[0].drug })
    removed.splice(removed.indexOf(out), 1)
    added.splice(added.indexOf(same[0]), 1)
  }
  return { added, removed, reworded, renamed }
}

function cashHits(app) {
  const memo = new Map()
  return (name, strength) => {
    const key = `${name}\n${strength}`
    let hit = memo.get(key)
    if (!hit) {
      const price = (p) => (p ? `$${p.price} for ${p.quantity}` : 'no price')
      memo.set(key, (hit = {
        GoodRx: price(app.goodRxPrice(name, strength)),
        'Cost Plus': price(app.costPlusPrice(name, strength)),
        'GoodRx link': app.goodRxUrl(name, strength),
        'Cost Plus link': app.costPlusUrl(name, strength) ?? 'no link',
      }))
    }
    return hit
  }
}

/** Looked up as ResultCard (the pick) and PrescribeOptions (alternatives) do. */
const cashQuery = (record, l) => (l.pick ? [record.preferredAgent.inn, record.preferredAgent.strength] : [l.drug, l.drug])

/**
 * `codeChanged` false means base and head run identical app code and aliases, so records that did not
 * change cannot read differently and are not re-evaluated.
 */
export function digest(base, head, baseApp, headApp, { codeChanged = true } = {}) {
  const d = {
    guides: { added: [], removed: [], edited: new Map() },
    records: { added: [], removed: [], changed: [] },
    flips: [], edits: { alternatives: [], paRequired: [] }, status: [], clears: [], sig: new Map(), cash: new Map(),
  }
  const baseGuides = new Map(base.guides.map((g) => [g.id, g]))
  const headIds = new Set(head.guides.map((g) => g.id))
  const oldHit = cashHits(baseApp)
  const newHit = cashHits(headApp)
  const meta = (g) => ({ id: g.id, state: g.stateCode, topic: g.topic ?? g.topicId })

  for (const g of base.guides) {
    if (headIds.has(g.id)) continue
    d.guides.removed.push(g.id)
    for (const r of g.records) d.records.removed.push({ ...meta(g), key: recordKey(g, r), payer: r.payerId })
  }
  for (const guide of head.guides) {
    const old = baseGuides.get(guide.id)
    if (!old) {
      d.guides.added.push(guide.id)
      for (const r of guide.records) d.records.added.push({ ...meta(guide), key: recordKey(guide, r), payer: r.payerId })
      continue
    }
    for (const key of new Set([...Object.keys(old), ...Object.keys(guide)]))
      if (key !== 'records' && !isDeepStrictEqual(old[key], guide[key]))
        d.guides.edited.set(key, [...(d.guides.edited.get(key) ?? []), guide.id])

    const before = new Map(old.records.map((r) => [recordKey(old, r), r]))
    const oldView = view(old)
    const newView = view(guide)
    const touched = new Set()
    for (const record of guide.records) {
      const key = recordKey(guide, record)
      const was = before.get(key)
      before.delete(key)
      if (!was) {
        d.records.added.push({ ...meta(guide), key, payer: record.payerId })
        touched.add(record.classId)
        continue
      }
      const fields = changedFields(was, record)
      if (fields.length) {
        d.records.changed.push({ key, fields })
        touched.add(record.classId)
        for (const field of FLIPS)
          if (fields.includes(field)) d.flips.push({ field, key, from: at(was, field), to: at(record, field) })
        const sig = SIG.filter((f) => fields.includes(f)).map((f) => ({ field: f.split('.')[1], from: at(was, f), to: at(record, f) }))
        if (sig.length) {
          const id = JSON.stringify(sig)
          if (!d.sig.has(id)) d.sig.set(id, { sig, records: [] })
          d.sig.get(id).records.push(key)
        }
        for (const [name, text] of [['alternatives', (x) => x.note ?? ''], ['paRequired', (x) => `${x.outcome}: ${x.reason}`]]) {
          const edits = listEdits(was[name], record[name], text)
          if (Object.values(edits).some((list) => list.length)) d.edits[name].push({ key, ...edits })
        }
      } else if (!codeChanged) continue

      const oldListings = statuses(baseApp, oldView, was)
      const newListings = statuses(headApp, newView, record)
      for (const [id, now] of newListings) {
        const then = oldListings.get(id)
        if (!then) continue
        const changes = Object.keys(now.views)
          .filter((v) => then.views[v] !== now.views[v])
          .map((v) => `${v}: ${then.views[v]} -> ${now.views[v]}`)
        if (changes.length) d.status.push({ key, pick: now.pick, drug: now.drug, oldDrug: then.drug, from: then.note, to: now.note, changes })

        if ((now.pick && record.noCoveredAgent) || (then.pick && was.noCoveredAgent)) continue
        const a = oldHit(...cashQuery(was, then))
        const b = newHit(...cashQuery(record, now))
        const diffs = Object.keys(b).filter((k) => a[k] !== b[k]).map((k) => `${k}: ${a[k]} -> ${b[k]}`)
        if (!diffs.length) continue
        const name = cashQuery(record, now)[0]
        const cashId = JSON.stringify([name, diffs])
        if (!d.cash.has(cashId)) d.cash.set(cashId, { name, diffs, listings: [] })
        d.cash.get(cashId).listings.push(key)
      }
    }
    for (const [key, r] of before) {
      d.records.removed.push({ ...meta(guide), key, payer: r.payerId })
      touched.add(r.classId)
    }
    for (const c of guide.classes) {
      if (c.comingSoon || !old.classes.some((x) => x.id === c.id) || !(codeChanged || touched.has(c.id))) continue
      const a = baseApp.productsClearingEveryPlan(oldView, c.id)
      const b = headApp.productsClearingEveryPlan(newView, c.id)
      const gained = b.filter((x) => !a.includes(x))
      const lost = a.filter((x) => !b.includes(x))
      if (gained.length || lost.length) d.clears.push({ key: `${guide.id}/${c.id}`, gained, lost })
    }
  }
  return d
}

const tally = (items, keyOf) => {
  const out = new Map()
  for (const item of items) {
    const key = keyOf(item)
    out.set(key, [...(out.get(key) ?? []), item])
  }
  return [...out].sort((a, b) => b[1].length - a[1].length || String(a[0]).localeCompare(String(b[0])))
}

/** Markdown: counts first, then each kind of change, long lists cut to "and N more" unless `full`. */
export function render(d, { full = false, header = [] } = {}) {
  const limit = (n) => (full ? Infinity : n)
  const cut = (items, n, line) => {
    const shown = items.slice(0, limit(n)).flatMap(line)
    return items.length > limit(n) ? [...shown, `- and ${items.length - limit(n)} more`] : shown
  }
  const names = (list, n = 6) =>
    list.length > limit(n) ? `${list.slice(0, n).join(', ')} and ${list.length - n} more` : list.join(', ')
  const quote = (value) => {
    if (value === undefined || value === null || value === '') return '(none)'
    const text = String(value).replace(/\s+/g, ' ')
    return `"${!full && text.length > 140 ? `${text.slice(0, 139)}…` : text}"`
  }
  const flag = (value) => (value === undefined ? 'unset' : JSON.stringify(value))

  const edit = (name, kind) => d.edits[name].flatMap((r) => r[kind].map((x) => ({ key: r.key, ...x })))
  const editCounts = (name) =>
    ['added', 'removed', 'reworded', 'renamed'].map((k) => `${edit(name, k).length} ${k === 'reworded' ? 're-worded' : k}`).join(', ')
  const flipsBy = tally(d.flips, (f) => f.field)
  const sigs = [...d.sig.values()].sort((a, b) => b.records.length - a.records.length)
  const cash = [...d.cash.values()].sort((a, b) => b.listings.length - a.listings.length)
  const picks = d.status.filter((s) => s.pick).length
  const outcomes = tally(
    edit('paRequired', 'reworded').map((x) => `${x.from.split(':')[0]} -> ${x.to.split(':')[0]}`).filter((t) => !/^(\w+) -> \1$/.test(t)),
    (t) => t,
  )

  const out = ['# Review digest', '', ...header, '', '## Counts', '',
    `- Guides: ${d.guides.added.length} new, ${d.guides.removed.length} removed`,
    `- Records: ${d.records.added.length} new, ${d.records.removed.length} removed, ${d.records.changed.length} changed`,
    `- Flips: ${d.flips.length}${flipsBy.length ? ` (${flipsBy.map(([f, l]) => `${f} ${l.length}`).join(', ')})` : ''}`,
    `- Status changes: ${d.status.length} listings (${picks} picks, ${d.status.length - picks} alternatives); "clears every plan" changed in ${d.clears.length} classes`,
    `- Alternatives: ${editCounts('alternatives')}`,
    `- PA items: ${editCounts('paRequired')}${outcomes.length ? `; outcome changed: ${outcomes.map(([t, l]) => `${t} ${l.length}`).join(', ')}` : ''}`,
    `- Sig text: ${sigs.length} distinct edits on ${sigs.reduce((n, s) => n + s.records.length, 0)} records`,
    `- Cash hits: ${cash.length} distinct changes on ${cash.reduce((n, c) => n + c.listings.length, 0)} listings`,
  ]
  const section = (title, lines) => { if (lines.length) out.push('', `## ${title}`, '', ...lines) }

  section('New and removed records', ['added', 'removed'].flatMap((kind) =>
    cut(tally(d.records[kind], (r) => `${r.state} · ${r.topic}`), 8, ([scope, records]) => {
      const fresh = d.guides[kind].filter((id) => records.some((r) => r.id === id))
      return `- ${kind === 'added' ? 'New' : 'Removed'}: ${scope}, ${records.length} records${fresh.length ? ` (whole guide ${fresh.join(', ')})` : ''}; payers ${names([...new Set(records.map((r) => r.payer))].sort())}`
    })))

  section('Flips', flipsBy.flatMap(([field, flips]) => [
    `**${field}** (${flips.length})`,
    ...cut(flips, 6, (f) => `- \`${f.key}\`: ${flag(f.from)} -> ${flag(f.to)}`),
  ]))

  section('Status changes', cut(tally(d.status, (s) => `${s.pick ? 'Pick' : 'Alternative'} · ${s.changes.join('; ')}`), 10, ([title, list]) => [
    `**${title}** (${list.length})`,
    ...cut(list, 3, (s) => [
      `- \`${s.key}\` ${s.drug}${s.oldDrug === s.drug ? '' : ` (was ${s.oldDrug})`}`,
      s.from === s.to ? `  - note unchanged: ${quote(s.to)}` : `  - note: ${quote(s.from)} -> ${quote(s.to)}`,
    ]),
  ]))

  section('"Clears every plan" lists', cut(d.clears, 6, (c) =>
    `- \`${c.key}\`:${c.gained.length ? ` gained ${names(c.gained, 4)}` : ''}${c.lost.length ? ` lost ${names(c.lost, 4)}` : ''}`))

  for (const [name, title] of [['alternatives', 'Alternatives'], ['paRequired', 'PA items']]) {
    const lines = {
      reworded: (x) => `- \`${x.key}\` ${x.drug}: ${quote(x.from)} -> ${quote(x.to)}`,
      added: (x) => `- \`${x.key}\` added ${x.drug}: ${quote(x.text)}`,
      removed: (x) => `- \`${x.key}\` removed ${x.drug}: ${quote(x.text)}`,
      renamed: (x) => `- \`${x.key}\` renamed ${x.from} -> ${x.to}`,
    }
    section(title, Object.entries(lines).flatMap(([kind, line]) => cut(edit(name, kind), 5, line)))
  }

  section('Sig text', cut(sigs, 6, (s) => [
    `- ${s.records.length} records, e.g. \`${s.records[0]}\``,
    ...s.sig.map((f) => `  - ${f.field}: ${quote(f.from)} -> ${quote(f.to)}`),
  ]))

  section('Cash hits', cut(cash, 6, (c) => [
    `- ${c.name} (${c.listings.length} listings, e.g. \`${c.listings[0]}\`)`,
    ...c.diffs.map((line) => `  - ${line}`),
  ]))

  section('Changed records by field', [
    ...tally(d.records.changed.flatMap((r) => r.fields), (f) => f).map(([field, l]) => `- ${field}: ${l.length}`),
    ...(d.records.changed.length ? ['', ...cut(d.records.changed, 6, (r) => `- \`${r.key}\`: ${r.fields.join(', ')}`)] : []),
  ])

  section('Guide fields outside records', [...d.guides.edited].map(([key, ids]) => `- ${key}: ${names(ids)}`))

  return out.join('\n') + '\n'
}
