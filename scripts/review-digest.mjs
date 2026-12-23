#!/usr/bin/env node
// Markdown summary of what a branch changed in the data, for reviewers. See docs/review-digest.md.
//
//   node scripts/review-digest.mjs [--base=origin/main] [--head=<revision>] [--full]
//
// Compares the merge base of --base and HEAD with the working tree (or --head). Each side's statuses
// come from that side's own app code over its own data.
import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { combine, FORMULARY, formularyState, PARTS } from './formulary-files.mjs'
import { digest, loadApp, render } from './review-digest-lib.mjs'

const root = fileURLToPath(new URL('../', import.meta.url))
const args = process.argv.slice(2)
const option = (name) => args.find((a) => a.startsWith(`--${name}=`))?.slice(name.length + 3)
if (args.some((a) => a !== '--full' && !/^--(base|head)=./.test(a)))
  throw new Error('Usage: node scripts/review-digest.mjs [--base=<revision>] [--head=<revision>] [--full]')

const git = (...argv) => execFileSync('git', argv, { cwd: root, encoding: 'utf8', maxBuffer: 256 * 1024 * 1024 })
const headRev = option('head')
const baseName = option('base') ?? 'origin/main'
const base = git('merge-base', baseName, headRev ?? 'HEAD').trim()
const short = (rev) => git('rev-parse', '--short', rev).trim()

function dataAt(rev) {
  const show = (path) => JSON.parse(git('show', `${rev}:${path}`))
  // A revision from before the per-state split has the one file.
  const parts = git('ls-tree', '--name-only', rev, `${PARTS}/`).split('\n').filter((f) => /\/[A-Z]{2}\.json$/.test(f))
  return parts.length ? combine(show(`${PARTS}/meta.json`), parts.map(show)) : show(FORMULARY)
}

function workingData() {
  if (formularyState(root) !== 'stale') return JSON.parse(readFileSync(join(root, FORMULARY), 'utf8'))
  const show = (path) => JSON.parse(readFileSync(join(root, path), 'utf8'))
  const meta = show(`${PARTS}/meta.json`)
  const states = git('ls-files', '--cached', '--others', '--exclude-standard', `${PARTS}/`).split('\n').filter((f) => /\/[A-Z]{2}\.json$/.test(f))
  return combine(meta, states.map(show))
}

// The files the app functions read. Tests are not part of the app.
const CODE = ['src/lib', 'src/types', 'src/data/generated/medication-aliases.json', 'src/data/costplus-prices.json']
const isCode = (f) => f && !/\.test\.|\.reviewed\./.test(f)
const codeAt = (rev) => new Map(git('ls-tree', '-r', '--name-only', rev, '--', ...CODE).split('\n').filter(isCode).map((f) => [f, git('show', `${rev}:${f}`)]))
const workingCode = () => new Map(git('ls-files', '--cached', '--others', '--exclude-standard', '--', ...CODE).split('\n').filter(isCode).map((f) => [f, readFileSync(join(root, f), 'utf8')]))

const scratch = []
function checkout(files) {
  const dir = mkdtempSync(join(tmpdir(), 'review-digest-'))
  scratch.push(dir)
  for (const [path, text] of files) {
    mkdirSync(dirname(join(dir, path)), { recursive: true })
    writeFileSync(join(dir, path), text)
  }
  symlinkSync(join(root, 'node_modules'), join(dir, 'node_modules'))
  return dir
}

try {
  const oldCode = codeAt(base)
  const newCode = headRev ? codeAt(headRev) : workingCode()
  const changedCode = [...new Set([...oldCode.keys(), ...newCode.keys()])].filter((f) => oldCode.get(f) !== newCode.get(f))
  const headApp = await loadApp(headRev ? checkout(newCode) : root)
  let baseApp = headApp
  let how = 'base code over base data, head code over head data'
  if (changedCode.length) {
    try {
      baseApp = await loadApp(checkout(oldCode))
    } catch (error) {
      how = `**head code over both datasets**, because the base code did not load (${error.message.split('\n')[0]}). A status change caused by code alone does not show`
    }
  }
  const dirty = !headRev && git('status', '--porcelain').trim() !== ''
  const header = [
    `Base: \`${short(base)}\` (merge base with ${baseName}). Head: ${headRev ? `\`${short(headRev)}\`` : `working tree at \`${short('HEAD')}\`${dirty ? ', with uncommitted changes' : ''}`}.`,
    `Statuses: ${how}.`,
    `App files changed: ${changedCode.length ? changedCode.join(', ') : 'none'}.`,
  ]
  const result = digest(dataAt(base), headRev ? dataAt(headRev) : workingData(), baseApp, headApp, { codeChanged: changedCode.length > 0 })
  process.stdout.write(render(result, { full: args.includes('--full'), header }))
} finally {
  for (const dir of scratch) rmSync(dir, { recursive: true, force: true })
}
