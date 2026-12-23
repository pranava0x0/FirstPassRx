#!/usr/bin/env node
import { createHash } from 'node:crypto'
import { spawnSync } from 'node:child_process'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { hostPolicy, isInconclusive } from './source-hosts.mjs'
import { redactSecrets } from './redact-secrets.mjs'

const root = fileURLToPath(new URL('../', import.meta.url))
const digest = (bytes) => createHash('sha256').update(bytes).digest('hex')
const read = (name) => JSON.parse(readFileSync(resolve(root, name), 'utf8'))

export function latestArchives(manifest) {
  const byUrl = new Map()
  for (const entry of Object.values(manifest.entries)) {
    if (!entry.ok || !entry.saved_path) continue
    const previous = byUrl.get(entry.url)
    if (!previous || (entry.last_verified ?? '') > (previous.last_verified ?? '')) byUrl.set(entry.url, entry)
  }
  return byUrl
}

// Each reader has its own signature (scripts/source_rows.py, reader_signatures), so an edit to one
// reader stales only the documents it produced. `rerouted` lists the cached documents that the
// dispatch (route()) would now give to another reader or with other arguments.
export function readerSignatures(rootDir = root) {
  const result = spawnSync('python3', ['scripts/source_rows.py', '--signatures'], { cwd: rootDir, encoding: 'utf8' })
  if (result.error || result.status !== 0) throw new Error(`Cannot read reader signatures: ${result.error?.message ?? result.stderr}`)
  return JSON.parse(result.stdout)
}

export function buildRegistry(formulary, manifest, rowIndex, floors, previous = []) {
  const known = new Map(previous.map((r) => [`${r.url}|${r.sha256}`, r]))
  const refs = new Map()
  const archives = latestArchives(manifest)
  for (const g of formulary.guides) {
    const sources = new Map(g.references.map((r) => [r.id, r]))
    for (const ref of g.references) {
      if (!refs.has(ref.url)) refs.set(ref.url, { url: ref.url, ids: new Set(), states: new Set(), payers: new Set(), requiresRows: false })
      const entry = refs.get(ref.url)
      entry.ids.add(ref.id); entry.states.add(g.stateCode)
    }
    for (const record of g.records) {
      const rowSources = [
        ...(record.coverageSourceIds ?? []),
        ...(record.restrictionSourceIds ?? []),
        ...(record.alternatives ?? []).flatMap((a) => a.sourceIds ?? []),
        ...(record.paRequired ?? []).flatMap((a) => a.sourceIds ?? []),
      ]
      for (const id of new Set([...rowSources, ...(record.sourceIds ?? [])])) {
        const ref = sources.get(id)
        if (!ref) throw new Error(`Unknown source ${g.id}/${id}`)
        const entry = refs.get(ref.url)
        entry.payers.add(`${g.stateCode}/${record.payerId}`)
        if (rowSources.includes(id)) entry.requiresRows = true
      }
    }
  }
  return [...refs.values()].sort((a, b) => a.url < b.url ? -1 : a.url > b.url ? 1 : 0).map((r) => {
    const archive = archives.get(r.url)
    const rows = rowIndex[r.url]
    const policy = hostPolicy(r.url)
    // The row cache is gitignored; without it, keep what was already reviewed for this edition.
    const reviewed = known.get(`${r.url}|${archive?.sha256 ?? null}`)
    const cached = rows && rows.sha256 === archive?.sha256 ? rows : null
    return { url: r.url, ids: [...r.ids].sort(), states: [...r.states].sort(), payers: [...r.payers].sort(),
      fetchTier: policy.browserOnly || policy.jsRendered ? 'browser' : 'node/curl',
      savedPath: archive?.saved_path ?? null, sha256: archive?.sha256 ?? null, bytes: archive?.bytes ?? null,
      layout: cached ? cached.layout : (reviewed?.layout ?? 'unknown'),
      // A row index written before readers were stamped names none; that is no reason to drop the reviewed one.
      reader: cached?.reader ?? reviewed?.reader,
      readerSignature: cached?.script_signature ?? reviewed?.readerSignature,
      minRows: r.requiresRows ? (floors[r.url] ?? 1) : 0 }
  })
}

// A row floor only bounds the count from below: a reader that re-reads a table inflates the count
// and still passes it. The Ohio UPDL reader did that for 29% of its rows, with headings as drugs.
export function rowShapeProblems(rows) {
  const named = rows.filter((r) => /[A-Za-z]{3}/.test(r.drug ?? ''))
  const seen = new Set()
  let repeats = 0
  for (const r of named) {
    const key = `${r.page}|${r.raw ?? r.drug}`
    if (seen.has(key)) repeats += 1
    else seen.add(key)
  }
  const problems = []
  if (named.length && repeats / named.length > 0.1) problems.push('DUPLICATE_ROWS')
  if (named.some((r) => /^(?:Non-)?Preferred Agents\b/.test(r.drug.trim()))) problems.push('HEADING_ROWS')
  return problems
}

export function rowCacheProblems(entry, rowData, signatures) {
  if (!rowData) return ['MISSING_EXTRACTION']
  const problems = []
  if (rowData.sha256 !== entry.sha256) problems.push('EXTRACTION_EDITION_DRIFT')
  const current = signatures?.[rowData.reader]
  if (!current || rowData.script_signature !== current || signatures.rerouted?.includes(rowData.sha256)) problems.push('STALE_EXTRACTOR')
  if (!Array.isArray(rowData.rows) || rowData.rows.length < entry.minRows) problems.push('TOO_FEW_ROWS')
  else problems.push(...rowShapeProblems(rowData.rows))
  if (!rowData.layout || rowData.layout === 'none') problems.push('NO_LAYOUT')
  if (rowData.stats?.failed_pages?.length) problems.push('FAILED_PAGES')
  return problems
}

export function sourceProblems(entry, archive, bytes, rowData, signatures, archiveOnly = false) {
  const problems = []
  if (!entry.sha256 || !archive || !bytes) problems.push('MISSING_ARCHIVE')
  else {
    if (archive.sha256 !== entry.sha256 || digest(bytes) !== entry.sha256 || bytes.length !== entry.bytes) problems.push('ARCHIVE_DRIFT')
    if (!archiveOnly && entry.minRows > 0) problems.push(...rowCacheProblems(entry, rowData, signatures))
  }
  return problems
}

async function main() {
  const args = process.argv.slice(2)
  if (args.some((a) => !/^--(?:build|check-registry|cached-regressions|replay-reviewed|all|archive-only|live|require-rows)$|^--(?:only|report)=.+$/.test(a))) throw new Error('Unsupported source registry option')
  const replay = args.includes('--replay-reviewed')
  const cached = args.includes('--cached-regressions') || replay
  if (replay && args.includes('--cached-regressions')) throw new Error('Choose replay or cached checks, not both')
  if (args.includes('--all') && !replay) throw new Error('--all only applies to --replay-reviewed')
  if (cached && args.some(a => ['--build', '--check-registry', '--archive-only', '--live'].includes(a))) throw new Error('Cached regression checks cannot be combined with other source modes')
  if (args.includes('--build') && args.includes('--live')) throw new Error('Live checks cannot update registry pins')
  const manifest = read('sources/manifest.json')
  const rowIndex = existsSync(resolve(root, 'data-gathering/rows/index.json')) ? read('data-gathering/rows/index.json') : {}
  const registryPath = 'scripts/data/source-registry.json'
  const build = () => JSON.stringify(buildRegistry(read('src/data/formulary.json'), manifest, rowIndex, read('scripts/data/source-row-floors.json'),
    existsSync(resolve(root, registryPath)) ? read(registryPath) : []), null, 2) + '\n'
  if (args.includes('--build')) {
    writeFileSync(resolve(root, registryPath), build())
    console.log('Built source registry; review pins and row floors before committing.')
    return
  }
  // Check scopes separately from cache-derived layout metadata, which may be absent in a fresh clone.
  const registry = read(registryPath)
  const current = JSON.parse(build())
  const scopes = (rows) => rows.map(({ url, ids, states, payers, minRows, fetchTier }) => ({ url, ids, states, payers, minRows, fetchTier }))
  if (JSON.stringify(scopes(registry)) !== JSON.stringify(scopes(current))) throw new Error('Source registry scopes are stale; sources:build and review')
  if (args.includes('--check-registry')) { console.log(`Registry scopes match ${registry.length} cited documents.`); return }
  const only = args.find((a) => a.startsWith('--only='))?.slice(7)
  // Explicit one-row floors represent reviewed singleton documents. The default one-row
  // floor is only a legacy placeholder and must not silently become a reviewed source.
  const reviewedFloors = read('scripts/data/source-row-floors.json')
  const targets = registry.filter((r) => (!cached || r.minRows > 1 || (r.minRows === 1 && reviewedFloors[r.url] === 1)) &&
    (!only || r.url.includes(only) || r.ids.some((id) => id.includes(only))))
  if (!targets.length) throw new Error(cached ? 'No source with a reviewed row floor matches this selection' : 'No source matches --only')
  let signatures
  const currentSignatures = () => (signatures ??= readerSignatures())
  const archives = latestArchives(manifest)
  if (replay) {
    const extractor = () => digest(readFileSync(resolve(root, 'scripts/source_rows.py')))
    const before = extractor()
    for (const entry of targets) {
      const path = entry.savedPath ? resolve(root, entry.savedPath) : null
      if (path && !path.startsWith(resolve(root, 'sources') + '/')) throw new Error('Archive path escapes sources/')
      const bytes = path && existsSync(path) ? readFileSync(path) : null
      const problems = sourceProblems(entry, archives.get(entry.url), bytes, null, null, true)
      if (problems.length) throw new Error(`Replay blocked for ${entry.url}: ${problems.join(', ')}`)
    }
    // Only documents whose cache would not pass are re-extracted; --all forces every one.
    const outdated = (entry) => {
      const rowPath = resolve(root, `data-gathering/rows/${entry.sha256}.json`)
      if (args.includes('--all') || rowIndex[entry.url]?.sha256 !== entry.sha256 || !existsSync(rowPath)) return true
      let rows
      try { rows = JSON.parse(readFileSync(rowPath, 'utf8')) } catch { return true } // unreadable: rebuild it
      return rowCacheProblems(entry, rows, currentSignatures()).length > 0
    }
    const due = targets.filter(outdated)
    console.log(`Re-extracting ${due.length} of ${targets.length} documents; the rest were produced by unchanged code.`)
    if (due.length) {
      const result = spawnSync('python3', ['scripts/source_rows.py', '--refresh', ...due.map(r => r.url)], { cwd: root, stdio: 'inherit' })
      if (result.error || result.status !== 0) throw new Error(`Source replay failed: ${result.error?.message ?? result.status}`)
    }
    if (extractor() !== before) throw new Error('Extractor changed during replay; rerun with stable source code')
    signatures = undefined
  }
  const results = []
  for (const entry of targets) {
    const path = entry.savedPath ? resolve(root, entry.savedPath) : null
    if (path && !path.startsWith(resolve(root, 'sources') + '/')) throw new Error('Archive path escapes sources/')
    const bytes = path && existsSync(path) ? readFileSync(path) : null
    const rowPath = resolve(root, `data-gathering/rows/${entry.sha256}.json`)
    const hasCache = existsSync(rowPath)
    const rows = hasCache ? JSON.parse(readFileSync(rowPath, 'utf8')) : null
    const unavailable = cached && !replay && !hasCache
    const archiveOnly = args.includes('--archive-only') || unavailable
    const problems = sourceProblems(entry, archives.get(entry.url), bytes, rows, rows && !archiveOnly ? currentSignatures() : null, archiveOnly)
    if (args.includes('--live')) {
      try {
        const response = await fetch(entry.url, { headers: { 'User-Agent': 'Mozilla/5.0 FirstPassRx source check' }, signal: AbortSignal.timeout(30000) })
        if (!response.ok) problems.push(isInconclusive(response.status) ? 'LIVE_INCONCLUSIVE' : `LIVE_HTTP_${response.status}`)
        else if (digest(redactSecrets(Buffer.from(await response.arrayBuffer())).buf) !== entry.sha256) problems.push('LIVE_REISSUE')
      } catch { problems.push('LIVE_INCONCLUSIVE') }
    }
    results.push({ url: entry.url, states: entry.states, minRows: entry.minRows, rows: rows?.rows?.length ?? null, problems,
      ...(cached ? { cacheValidated: !unavailable && !problems.length, ...(unavailable ? { unvalidatedReason: 'MISSING_EXTRACTION' } : {}) } : {}) })
  }
  const counts = {}
  for (const r of results) for (const p of r.problems) counts[p] = (counts[p] ?? 0) + 1
  const failed = results.filter((r) => r.problems.length).length
  const unvalidated = results.filter(r => r.unvalidatedReason && !r.problems.length).length
  const passed = results.length - failed - unvalidated
  console.log(`${replay ? 'Replayed source regressions: ' : cached ? 'Cached source regressions: ' : ''}${results.length} documents: ${passed} pass, ${failed} need work.${cached ? ` ${unvalidated} UNVALIDATED (row cache unavailable); ${registry.filter(r => r.minRows > 0).length-targets.length} other row-requiring sources outside this command.` : ''} ${JSON.stringify(counts)}`)
  const report = args.find((a) => a.startsWith('--report='))?.slice(9)
  if (report) writeFileSync(resolve(root, report), JSON.stringify({ ...(cached ? { mode: replay ? 'replay-reviewed' : 'cached-regressions', unvalidated } : {}), counts, results }, null, 2) + '\n')
  if (cached && unvalidated) console.log(`NOT CHECKED: ${unvalidated} of ${results.length} documents have no extracted rows on this machine, so their row floors were not tested. Run npm run sources:replay.`)
  process.exitCode = failed || (unvalidated && args.includes('--require-rows')) ? 1 : 0
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) await main()
