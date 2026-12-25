import { readFileSync, readdirSync, existsSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

// expected must come from an independent source inventory, never the emitted rows.
export function reconcile(expected, emitted, exclusions = []) {
  const issues = []
  for (const [name, keys] of [['source', expected], ['output', emitted], ['exclusions', exclusions.map(x => x.key)]]) {
    if (new Set(keys).size !== keys.length) issues.push(`duplicate ${name} key`)
  }
  if (!expected.length) issues.push('empty source inventory')
  const source = new Set(expected), output = new Set(emitted)
  const excluded = new Set(exclusions.filter(x => x.reason?.trim()).map(x => x.key))
  for (const x of exclusions) if (!x.reason?.trim()) issues.push(`exclusion lacks reason: ${x.key}`)
  for (const key of expected) {
    if (!output.has(key) && !excluded.has(key)) issues.push(`missing: ${key}`)
    if (output.has(key) && excluded.has(key)) issues.push(`emitted and excluded: ${key}`)
  }
  for (const key of [...emitted, ...excluded]) if (!source.has(key)) issues.push(`not in source: ${key}`)
  return issues
}
export function audit(root, archiveRoot) {
  const records = []
  for (const file of readdirSync(resolve(root, 'src/data/formulary')).filter(f => /^[A-Z]{2}\.json$/.test(f)).sort()) {
    const data = JSON.parse(readFileSync(resolve(root, 'src/data/formulary', file)))
    for (const g of data.guides) for (const r of g.records) {
      if (/\bcapped (?:at|to) 15\b/i.test(r.verificationNote ?? '')) records.push({ guide: g.id, payer: r.payerId, class: r.classId, priorVerification: r.verification, sourceIds: r.sourceIds, reason: r.verificationNote, status: 'incomplete: source-to-output reconciliation required', emitted: { alternatives: r.alternatives?.length ?? 0, paRequired: r.paRequired?.length ?? 0 } })
    }
  }
  const manifest = JSON.parse(readFileSync(resolve(root, 'sources/manifest.json'))).entries
  const unavailableSources = Object.entries(manifest).filter(([, e]) => !e.sha256 || !e.saved_path).map(([id]) => ({ id, status: 'unavailable: no hash-pinned saved bytes; source content unverified' }))
  const archives = Object.entries(manifest).filter(([, e]) => e.sha256 && e.saved_path).map(([id, e]) => {
    const file = resolve(archiveRoot, e.saved_path)
    const actual = existsSync(file) ? createHash('sha256').update(readFileSync(file)).digest('hex') : null
    return { id, expected: e.sha256, actual, status: actual === null ? 'missing' : actual === e.sha256 ? 'hash matches pinned bytes; clinical contents not verified' : 'hash mismatch' }
  })
  return { scope: 'Exact capped-at/to-15 declarations and archive byte integrity only; broader caps and missing source rows remain unreviewed', cappedRecords: records.length, records, archives, unavailableSources }
}
if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const result = audit(process.cwd(), process.argv[2] ?? process.cwd())
  console.log(JSON.stringify(result, null, 2))
  if (result.cappedRecords || result.unavailableSources.length || result.archives.some(x => x.status === 'missing' || x.status === 'hash mismatch')) process.exitCode = 1
}
