#!/usr/bin/env node
// The canonical dataset is one file per state in src/data/formulary/ (meta.json holds the app metadata
// and the guide order). src/data/formulary.json is assembled from them, gitignored, and is what every
// reader and editing script uses. Plan and reasons: docs/formulary-files.md.
//
//   node scripts/formulary-files.mjs           assemble formulary.json (refuses to drop unsaved edits)
//   node scripts/formulary-files.mjs --save    write formulary.json's content back to the state files
//   node scripts/formulary-files.mjs --check   fail if the two disagree
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'

export const FORMULARY = 'src/data/formulary.json'
export const PARTS = 'src/data/formulary'
// The hash of the formulary.json this tool last wrote or saved, to tell an edit from a stale copy.
const STAMP = 'src/data/.formulary.stamp'

export const serialize = (value) => JSON.stringify(value, null, 2) + '\n'
const hash = (text) => createHash('sha256').update(text).digest('hex')
const read = (path) => (existsSync(path) ? readFileSync(path, 'utf8') : undefined)
const stateFiles = (dir) => readdirSync(dir).filter((f) => /^[A-Z]{2}\.json$/.test(f)).sort()

/** The dataset from a meta document and state documents, in the recorded guide order. */
export function combine(metaDoc, stateDocs) {
  const byId = new Map()
  for (const doc of stateDocs)
    for (const guide of doc.guides) {
      if (byId.has(guide.id)) throw new Error(`Guide ${guide.id} is in two state files`)
      byId.set(guide.id, guide)
    }
  // A listed guide with no state file means a file was not committed, or was lost: never drop it quietly.
  const missing = metaDoc.guideOrder.filter((id) => !byId.has(id))
  if (missing.length)
    throw new Error(`${PARTS}/meta.json lists ${missing.length} guide(s) that no state file holds: ${missing.slice(0, 5).join(', ')}. Add the missing <ST>.json (git add it), or remove the ids from guideOrder.`)
  const ordered = metaDoc.guideOrder
  const listed = new Set(ordered)
  // A guide added by hand to a state file, or by a merge of two branches, goes after the listed ones.
  const extra = [...byId.keys()].filter((id) => !listed.has(id)).sort()
  return { meta: metaDoc.meta, guides: [...ordered, ...extra].map((id) => byId.get(id)) }
}

function fromParts(root) {
  const dir = join(root, PARTS)
  const meta = JSON.parse(readFileSync(join(dir, 'meta.json'), 'utf8'))
  return serialize(combine(meta, stateFiles(dir).map((f) => JSON.parse(readFileSync(join(dir, f), 'utf8')))))
}

/**
 * Where formulary.json stands against the state files. 'current': they agree. 'stale': only the state
 * files moved since it was written, so it can be replaced. 'edited': only formulary.json moved, so it can
 * be saved. 'conflict': both moved (or there is no record), and either direction would lose work.
 */
export function formularyState(root = '.') {
  const text = read(join(root, FORMULARY))
  if (text === undefined) return 'stale'
  if (!existsSync(join(root, PARTS, 'meta.json'))) return 'edited' // the first split
  const parts = fromParts(root)
  if (text === parts) return 'current'
  const stamp = read(join(root, STAMP))?.trim()
  if (hash(text) === stamp) return 'stale'
  return hash(parts) === stamp ? 'edited' : 'conflict'
}

export const CONFLICT = `${FORMULARY} and ${PARTS}/ have both changed (a hand edit plus a pull, merge or branch switch). Keep a copy of ${FORMULARY}, delete it, run "npm run formulary:assemble", then re-apply your edit.`

export function assemble(root = '.') {
  const state = formularyState(root)
  if (state === 'edited')
    throw new Error(`${FORMULARY} holds edits that ${PARTS}/ does not. Run "npm run formulary:save" to keep them, or delete ${FORMULARY} to discard them.`)
  if (state === 'conflict') throw new Error(CONFLICT)
  const text = fromParts(root)
  if (state === 'stale') writeFileSync(join(root, FORMULARY), text)
  writeFileSync(join(root, STAMP), hash(text) + '\n')
}

/** Writes the dataset to the state files, formulary.json and the stamp. */
export function saveFormulary(data, root = '.') {
  // Saving over state files that moved on would revert them and delete the states they added.
  if (existsSync(join(root, FORMULARY))) {
    const state = formularyState(root)
    if (state === 'conflict') throw new Error(CONFLICT)
    if (state === 'stale') throw new Error(`${FORMULARY} is out of date; run "npm run formulary:assemble" and re-apply`)
  }
  const dir = join(root, PARTS)
  mkdirSync(dir, { recursive: true })
  const states = new Map()
  for (const guide of data.guides) {
    if (!/^[A-Z]{2}$/.test(guide.stateCode)) throw new Error(`Guide ${guide.id} has no two-letter stateCode`)
    if (!states.has(guide.stateCode)) states.set(guide.stateCode, [])
    states.get(guide.stateCode).push(guide)
  }
  const put = (path, text) => { if (read(path) !== text) writeFileSync(path, text) }
  put(join(dir, 'meta.json'), serialize({ meta: data.meta, guideOrder: data.guides.map((g) => g.id) }))
  for (const [code, guides] of states) put(join(dir, `${code}.json`), serialize({ guides }))
  for (const f of stateFiles(dir)) if (!states.has(f.slice(0, 2))) rmSync(join(dir, f))
  const text = serialize(data)
  put(join(root, FORMULARY), text)
  writeFileSync(join(root, STAMP), hash(text) + '\n')
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [flag, ...rest] = process.argv.slice(2)
  if (rest.length || (flag && flag !== '--save' && flag !== '--check'))
    throw new Error('Usage: node scripts/formulary-files.mjs [--save|--check]')
  if (flag === '--save') {
    if (formularyState() === 'current') console.log('Nothing to save: the state files already match.')
    else saveFormulary(JSON.parse(readFileSync(FORMULARY, 'utf8')))
  }
  else if (flag === '--check') {
    if (formularyState() !== 'current') throw new Error(`${FORMULARY} and ${PARTS}/ disagree`)
  } else assemble()
}
