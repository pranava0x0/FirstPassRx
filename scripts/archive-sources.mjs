#!/usr/bin/env node
// Archives every cited source document with provenance metadata, so we track where/when/how each
// formulary was scraped — and have a frozen copy to extract from even after the live site changes.
//
// For each reference in src/data/formulary.json (+ src/data/state-index.json, and each source in
// src/data/pa-guidance.json) it fetches the URL,
// saves the body under sources/ (committed -- not under public/ and never imported by app code, so
// Vite's build never ships these to the deployed site), one file per content hash (usually
// sources/<id>.<ext>; see source-store.mjs), and records a provenance entry
// in sources/manifest.json (also committed): url, final URL, HTTP status, content-type, byte
// size, sha256, fetch method, first-archived and last-verified timestamps. Signature-keyed: a
// re-run only bumps last_verified when the bytes are unchanged, and flags a new sha256 as drift.
//
// These are THIRD-PARTY pages, not content we author -- an embedded map/analytics/chat widget can
// carry a live API key in the raw HTML (confirmed 2026-07-07: a Mapbox token embedded in an
// Illinois HFS page reached a commit before GitHub's push protection caught it -- see issues.md
// for the incident). Every fetch is scanned for common secret patterns and redacted in place
// before it's ever written to disk, so this can't recur silently regardless of whether whoever's
// committing remembers to grep first.
//
// Usage:  node scripts/archive-sources.mjs [--timeout=30000] [--only=<id-or-url-substring>]

import './fresh-formulary.mjs'
import { readFileSync, writeFileSync, mkdirSync, existsSync, statSync, mkdtempSync, rmSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { tmpdir } from 'node:os'
import { createHash } from 'node:crypto'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'
import { stateSourceId, guideSourceTargets, addGuidanceTargets, sourceOption } from './source-id.mjs'
import { hostPolicy } from './source-hosts.mjs'
import { redactSecrets } from './redact-secrets.mjs'
import { archivedByHash, storeDownload } from './source-store.mjs'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
const SRC_DIR = join(ROOT, 'sources')
const MANIFEST = join(SRC_DIR, 'manifest.json')
const args = process.argv.slice(2)
const TIMEOUT = Number(sourceOption(args, 'timeout')) || 30000
// --only=<substring>: archive just the targets whose id or URL contains it (targeted re-runs).
const ONLY = sourceOption(args, 'only')
const UA =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) ' +
  'Chrome/124.0 Safari/537.36 FirstPassRx-source-archiver/1.0'
const now = () => new Date().toISOString()

// ---- redact common live-secret patterns before anything touches disk ----
// Third-party pages routinely embed API keys for maps/analytics/chat widgets. These patterns
// cover the credential shapes seen in practice; extend this list rather than relying on someone
// remembering to grep before a commit (see the header comment above for the incident this fixes).
//
// Every replacement is LENGTH-PRESERVING (masked with `*`, never a fixed string like `[REDACTED]`)
// so a match inside a binary format (PDF) can't shift byte offsets and corrupt xref tables/stream
// lengths -- flagged independently by both the automated review and a human reviewer on the PR
// that introduced this script; a fixed-length replacement was the exact bug they caught.
// ---- collect the sources to archive (deduped by id) ----
const formulary = JSON.parse(readFileSync(join(ROOT, 'src/data/formulary.json'), 'utf8'))
const targets = guideSourceTargets(formulary.guides)
try {
  const idx = JSON.parse(readFileSync(join(ROOT, 'src/data/state-index.json'), 'utf8'))
  for (const s of idx.states)
    for (const p of s.plans) {
      const id = stateSourceId(s.code, p.formularyUrl)
      if (!targets.has(id) && p.fetchedOk) targets.set(id, { id, label: `${s.code}: ${p.name}`, url: p.formularyUrl })
    }
} catch {
  /* state-index optional */
}
addGuidanceTargets(targets, JSON.parse(readFileSync(join(ROOT, 'src/data/pa-guidance.json'), 'utf8')).classes)

if (!existsSync(SRC_DIR)) mkdirSync(SRC_DIR, { recursive: true })
const manifest = existsSync(MANIFEST) ? JSON.parse(readFileSync(MANIFEST, 'utf8')) : { entries: {} }

// ---- prune manifest entries for ids no longer in the current target set ----
// An id scheme change (e.g. stateSourceId() moving from a truncated-URL slice to a proper sha256
// hash) or a reference simply dropping out of formulary.json/state-index.json leaves the OLD id's
// manifest entry behind forever -- the loop below only ever adds/updates entries for ids in
// `targets`, never removes ones that fell out of it. Confirmed in review (2026-07-08): 18 such
// orphaned entries had `ok: true` with a `saved_path` pointing at a file that was never fetched
// under the current scheme, so anything trusting `ok && saved_path` would try to read a file that
// doesn't exist. Prune before archiving, not after, so a run that fails partway still leaves a
// clean manifest rather than a stale one plus a partial one.
let pruned = 0
for (const id of Object.keys(manifest.entries)) {
  if (!targets.has(id)) {
    delete manifest.entries[id]
    pruned++
  }
}
if (pruned) console.log(`  (pruned ${pruned} manifest entr${pruned === 1 ? 'y' : 'ies'} no longer in the current target set)`)

// Some government hosts fail Node's fetch but serve curl fine: medicaid.alabama.gov omits its
// intermediate certificate (Node: UNABLE_TO_VERIFY_LEAF_SIGNATURE, even with --use-system-ca;
// macOS curl completes the chain) and its IPv6 route hangs. For browser-only hosts, retry a
// transport failure once with `curl -4`. Certificate verification stays ON.
function curlBytes(url) {
  const dir = mkdtempSync(join(tmpdir(), 'fprx-archive-'))
  const out = join(dir, 'body')
  try {
    const meta = execFileSync(
      'curl',
      ['-4', '-sSL', '-A', UA, '--max-time', String(Math.round(TIMEOUT / 1000)), '-o', out, '-w', '%{http_code}\t%{content_type}\t%{url_effective}', url],
      { encoding: 'utf8' },
    )
    const [code, type, finalUrl] = meta.split('\t')
    const status = Number(code)
    return { status, ok: status >= 200 && status < 300, type: type || '', finalUrl: finalUrl || url, buf: readFileSync(out), method: 'curl -4 (browser UA)' }
  } catch (e) {
    return { status: 0, ok: false, type: '', finalUrl: url, buf: null, error: `curl: ${e.message.split('\n')[0]}` }
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
}

async function fetchBytes(url) {
  const r = await fetchBytesNode(url)
  // Transport failure on a known browser-only host, or a bot/auth block anywhere: one curl retry.
  if ((r.error && hostPolicy(url).browserOnly) || r.status === 401 || r.status === 403) {
    const c = curlBytes(url)
    if (c.ok) return c
  }
  return r
}

async function fetchBytesNode(url) {
  const ctrl = new AbortController()
  const timer = setTimeout(() => ctrl.abort(), TIMEOUT)
  try {
    const res = await fetch(url, { redirect: 'follow', signal: ctrl.signal, headers: { 'User-Agent': UA, Accept: '*/*' } })
    const buf = Buffer.from(await res.arrayBuffer())
    return { status: res.status, ok: res.ok, type: res.headers.get('content-type') || '', finalUrl: res.url, buf }
  } catch (e) {
    return { status: 0, ok: false, type: '', finalUrl: url, buf: null, error: e.name === 'AbortError' ? 'timeout' : e.message }
  } finally {
    clearTimeout(timer)
  }
}

async function mapLimit(items, limit, fn) {
  const out = []
  let i = 0
  await Promise.all(
    Array.from({ length: Math.min(limit, items.length) }, async () => {
      while (i < items.length) {
        const idx = i++
        out[idx] = await fn(items[idx])
      }
    }),
  )
  return out
}

const byHash = archivedByHash(ROOT)
const items = [...targets.values()].filter((t) => !ONLY || t.id.includes(ONLY) || t.url.includes(ONLY))
let saved = 0
let drifted = 0
let failed = 0

await mapLimit(items, 5, async (t) => {
  const r = await fetchBytes(t.url)
  const prev = manifest.entries[t.id]
  if (!r.ok || !r.buf) {
    failed++
    manifest.entries[t.id] = {
      ...(prev || {}),
      id: t.id,
      label: t.label,
      url: t.url,
      method: 'GET (browser UA)',
      last_attempt: now(),
      last_status: r.error || `HTTP ${r.status}`,
      ok: false,
      first_archived: prev?.first_archived,
      sha256: prev?.sha256,
      saved_path: prev?.saved_path,
    }
    console.log(`  ✗ ${t.id} — ${r.error || `HTTP ${r.status}`}`)
    return
  }
  const isPdf = /application\/pdf/i.test(r.type) || /\.pdf($|\?)/i.test(t.url)
  const ext = isPdf ? 'pdf' : /html/i.test(r.type) ? 'html' : 'bin'
  const { buf: cleanBuf, found: secretsFound } = redactSecrets(r.buf)
  if (secretsFound.length) {
    console.warn(`  ⚠ ${t.id} — redacted ${secretsFound.map((f) => `${f.count}× ${f.name}`).join(', ')}`)
  }
  const { sha, path: rel } = storeDownload({ root: ROOT, entries: manifest.entries, byHash, id: t.id, ext, buf: cleanBuf })
  const changed = prev && prev.sha256 && prev.sha256 !== sha
  if (changed) drifted++
  manifest.entries[t.id] = {
    id: t.id,
    label: t.label,
    url: t.url,
    final_url: r.finalUrl !== t.url ? r.finalUrl : undefined,
    method: r.method ?? 'GET (browser UA)',
    http_status: r.status,
    content_type: r.type.split(';')[0],
    bytes: cleanBuf.length,
    sha256: sha,
    saved_path: rel,
    ok: true,
    redacted: secretsFound.length ? secretsFound : undefined,
    first_archived: prev?.first_archived || now(),
    last_verified: now(),
    drift: changed ? `sha256 changed from ${prev.sha256.slice(0, 12)}…` : undefined,
  }
  saved++
  console.log(`  ✓ ${t.id} — ${(cleanBuf.length / 1024).toFixed(0)} KB ${ext}${changed ? '  [DRIFT: content changed]' : ''}`)
})

manifest.note =
  'Provenance manifest for archived source documents. Both sources/ and this manifest are ' +
  'committed (not under public/, never imported by app code, so Vite never ships them to the ' +
  'deployed site). sources/ holds one file per sha256: entries with the same bytes share a ' +
  'saved_path, which may be named after another id. Regenerate with `npm run archive-sources`. sha256 is the signature for drift ' +
  'detection; first_archived/last_verified track when each was scraped. Every fetch is scanned ' +
  'for common secret patterns (API keys, tokens) before being written to disk -- an entry\'s ' +
  '"redacted" field lists what was found and stripped, if anything.'
manifest.generated_at = now()
writeFileSync(MANIFEST, JSON.stringify(manifest, null, 2) + '\n')

const redactedCount = Object.values(manifest.entries).filter((e) => e.redacted?.length).length
console.log(
  `\n  archived ${saved} · ${drifted} drifted · ${failed} unreachable` +
    (redactedCount ? ` · ${redactedCount} had secrets redacted` : '') +
    ` · manifest: sources/manifest.json`,
)

// ---- integrity check: every `ok` entry must have a tracked file with matching bytes/sha ----
// Catches exactly the class of bug review caught (an `ok: true` entry whose file was never
// committed, or a file that's drifted out from under a stale manifest entry) the moment it
// happens, rather than letting it surface later in an unrelated offline-extraction/drift-check run.
const integrityIssues = []
for (const [id, e] of Object.entries(manifest.entries)) {
  if (!e.ok) continue
  const path = join(ROOT, e.saved_path)
  if (!existsSync(path)) {
    integrityIssues.push(`${id}: saved_path "${e.saved_path}" does not exist on disk`)
    continue
  }
  const stat = statSync(path)
  if (stat.size !== e.bytes) {
    integrityIssues.push(`${id}: manifest says ${e.bytes} bytes, file is ${stat.size} bytes`)
    continue
  }
  const actualSha = createHash('sha256').update(readFileSync(path)).digest('hex')
  if (actualSha !== e.sha256) {
    integrityIssues.push(`${id}: manifest sha256 ${e.sha256.slice(0, 12)}… doesn't match file's ${actualSha.slice(0, 12)}…`)
  }
}
if (integrityIssues.length) {
  console.error(`\n  ⚠ manifest integrity check found ${integrityIssues.length} issue(s):`)
  for (const issue of integrityIssues) console.error(`    - ${issue}`)
  process.exitCode = 1
} else {
  console.log(`  ✓ manifest integrity check: every "ok" entry has a matching file with matching bytes/sha256`)
}
