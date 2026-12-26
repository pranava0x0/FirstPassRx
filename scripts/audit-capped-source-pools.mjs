import { readFileSync, readdirSync, existsSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { readerSignatures, rowCacheProblems } from './source-registry.mjs'
const read = p => JSON.parse(readFileSync(p, 'utf8'))
const hash = value => createHash('sha256').update(value).digest('hex')
const asOf = process.argv[2]
if (!/^\d{4}-\d{2}-\d{2}$/.test(asOf ?? '')) throw new Error('Usage: node scripts/audit-capped-source-pools.mjs YYYY-MM-DD')
const baseline = read('docs/data-integrity/baseline.json')
const guides = new Map(readdirSync('src/data/formulary').filter(x => /^[A-Z]{2}\.json$/.test(x)).sort().flatMap(f => read(`src/data/formulary/${f}`).guides).map(g => [g.id, g]))
const registry = new Map(read('scripts/data/source-registry.json').map(x => [x.url, x]))
const index = read('data-gathering/rows/index.json'), signatures = readerSignatures()
const sources = new Map()
const records = baseline.records.map(b => {
  const guide = guides.get(b.guide), record = guide?.records.find(r => r.payerId === b.payer && r.classId === b.class)
  if (!record) return { guide: b.guide, payer: b.payer, class: b.class, status: 'record absent; investigate history', sources: [] }
  const refs = new Map(guide.references.map(x => [x.id, x]))
  const ids = [...new Set([...(record.sourceIds ?? []), ...(record.coverageSourceIds ?? []), ...(record.restrictionSourceIds ?? [])])].sort()
  const urls = [...new Set(ids.map(id => refs.get(id)?.url).filter(Boolean))].sort()
  for (const url of urls) {
    if (sources.has(url)) continue
    const pin = registry.get(url), cached = index[url]
    const path = cached && `data-gathering/rows/${cached.sha256}.json`
    const data = path && existsSync(path) ? read(path) : null
    const problems = !pin?.sha256 ? ['NO_PINNED_ROW_SOURCE'] : !data ? ['NO_EXTRACTION'] : rowCacheProblems(pin, data, signatures)
    if (pin?.savedPath && existsSync(pin.savedPath)) {
      if (hash(readFileSync(pin.savedPath)) !== pin.sha256) problems.push('SOURCE_HASH_MISMATCH')
    } else problems.push('NO_ARCHIVED_BYTES')
    const valid = problems.length === 0
    const rows = valid ? data.rows.map((r, i) => ({ key: `${data.sha256}:${r.page ?? 'unpaged'}:${i}`, page: r.page ?? null, drug: r.drug, section: r.section ?? null, evidenceHash: hash(JSON.stringify(r)) })) : []
    sources.set(url, { url, sha256: pin?.sha256 ?? null, reader: data?.reader ?? null, signature: data?.script_signature ?? null, problems, status: valid ? 'independent source pool; class eligibility not adjudicated' : 'unverifiable source pool', rowCount: rows.length, sourceKeyDigest: hash(JSON.stringify(rows)), skippedPages: data?.stats?.skipped_pages ?? [], rows })
  }
  return { guide: b.guide, payer: b.payer, class: b.class, verification: record.verification, status: 'class eligibility and omissions require source review; not complete', sources: urls, declaredReferences: ids.map(id => refs.get(id)).filter(Boolean).map(r => ({ id: r.id, url: r.url, label: r.label, effectiveDate: r.effectiveDate ?? null, temporalStatus: r.effectiveDate ? (r.effectiveDate > asOf ? 'future edition; no current coverage inferred' : 'declared date only; currency not independently certified') : 'effective date not established' })) }
})
const docs = [...sources.values()].sort((a,b) => a.url.localeCompare(b.url))
console.log(JSON.stringify({ asOf, scope: 'All baseline capped records. Inventories come from pinned original document readers, never emitted claims. Entire-document pools are not eligible class sets; no candidate is automatically an omission or exclusion.', cappedRecords: records.length, sources: docs.length, availableSourcePools: docs.filter(x => !x.problems.length).length, independentlyExtractedRows: docs.reduce((n,x) => n+x.rowCount,0), records, documents: docs }, null, 2))
