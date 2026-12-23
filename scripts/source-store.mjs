// sources/ holds one file per content hash. Manifest ids whose downloads have the same bytes share
// a `saved_path`, so a file may be named after another id.
import { createHash } from 'node:crypto'
import { readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

export const sha256 = (bytes) => createHash('sha256').update(bytes).digest('hex')

/** Every archived file, by hash: Map<sha256, ['sources/<name>', ...]>. */
export function archivedByHash(root) {
  const byHash = new Map()
  for (const e of readdirSync(join(root, 'sources'), { withFileTypes: true })) {
    if (!e.isFile() || e.name === 'manifest.json') continue
    const hash = sha256(readFileSync(join(root, 'sources', e.name)))
    byHash.set(hash, [...(byHash.get(hash) ?? []), `sources/${e.name}`])
  }
  return byHash
}

/**
 * Where a download for `id` lives. Known bytes register against the existing file. New bytes go to
 * sources/<id>.<ext>, unless another id's entry names that file: it keeps its edition and the new
 * one takes a hash-suffixed name. Synchronous, so parallel downloads cannot both write one hash.
 */
export function storeDownload({ root, entries, byHash, id, ext, buf }) {
  const sha = sha256(buf)
  const existing = byHash.get(sha)?.[0]
  if (existing) return { sha, path: existing }
  let path = `sources/${id}.${ext}`
  if (Object.entries(entries).some(([other, e]) => other !== id && e.saved_path === path))
    path = `sources/${id}-${sha.slice(0, 12)}.${ext}`
  writeFileSync(join(root, path), buf)
  for (const [hash, paths] of byHash) {
    const left = paths.filter((p) => p !== path)
    if (left.length) byHash.set(hash, left)
    else byHash.delete(hash)
  }
  byHash.set(sha, [path])
  return { sha, path }
}
