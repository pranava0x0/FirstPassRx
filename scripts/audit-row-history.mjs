import { execFileSync } from 'node:child_process'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
const git = (...args) => execFileSync('git', args, { encoding: 'utf8', maxBuffer: 128 * 1024 * 1024 })
export function snapshot(ref) {
  const revision = git('rev-parse', '--verify', '--end-of-options', `${ref}^{commit}`).trim()
  const files = git('ls-tree', '-r', '--name-only', revision, '--', 'src/data/formulary').trim().split('\n').filter(x => /\/[A-Z]{2}\.json$/.test(x))
  const guides = files.length ? files.flatMap(f => JSON.parse(git('show', `${revision}:${f}`)).guides) : JSON.parse(git('show', `${revision}:src/data/formulary.json`)).guides
  return { revision, guides }
}
export function entries(guides) {
  return guides.flatMap(g => g.records.flatMap(r => {
    const rows = [
      { role: 'preferred', drug: r.preferredAgent.brand || r.preferredAgent.inn, reason: r.preferredRestriction ?? r.tier ?? '', sourceIds: r.coverageSourceIds ?? r.sourceIds ?? [] },
      ...(r.alternatives ?? []).map(x => ({ role: 'alternative', drug: x.drug, reason: x.note ?? '', sourceIds: x.sourceIds ?? [] })),
      ...(r.paRequired ?? []).map(x => ({ role: 'pa', drug: x.drug, reason: x.reason, sourceIds: x.sourceIds ?? [] })),
    ]
    return rows.map(x => ({ ...x, guide: g.id, payer: r.payerId, class: r.classId, verification: r.verification, key: JSON.stringify([g.id, r.payerId, r.classId, x.role, x.drug]) }))
  }))
}
const normalize = s => s.toLowerCase().replace(/\b(?:generic|brand)\b/g, '').replace(/[^a-z0-9]/g, '')
export function compare(before, after) {
  const a = new Map(after.map(x => [x.key, x])), b = new Map(before.map(x => [x.key, x]))
  const unmatched = [...b.values()].filter(x => !a.has(x.key)).map(old => {
    const context = after.filter(x => x.guide === old.guide && x.payer === old.payer && x.class === old.class)
    const moved = context.filter(x => x.drug === old.drug)
    const text = context.filter(x => normalize(x.drug) === normalize(old.drug))
    const candidates = moved.length ? moved : text
    return { before: old, classification: moved.length ? 'same-name role movement' : text.length ? 'text-normalization candidate; source review required' : 'unresolved; not presumed deleted', afterCandidates: candidates.map(x => ({ key: x.key, drug: x.drug, role: x.role, sourceIds: x.sourceIds })), sourceVerdict: 'not independently adjudicated' }
  })
  const counts = Object.fromEntries([...new Set(unmatched.map(x => x.classification))].sort().map(k => [k, unmatched.filter(x => x.classification === k).length]))
  return { rule: 'Exact guide/payer/class/role/name keys; movements are structural observations, not source validation. Normalization candidates are not accepted renames.', beforeKeys: b.size, afterKeys: a.size, exactUnmatched: unmatched.length, classifications: counts, unmatched }
}
if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  if (process.argv.length !== 4) throw new Error('Usage: node scripts/audit-row-history.mjs BEFORE AFTER')
  const before = snapshot(process.argv[2]), after = snapshot(process.argv[3])
  console.log(JSON.stringify({ beforeRevision: before.revision, afterRevision: after.revision, ...compare(entries(before.guides), entries(after.guides)) }, null, 2))
}
