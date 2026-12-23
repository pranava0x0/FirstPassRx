#!/usr/bin/env node
// What must hold before commits leave this machine. Run by the pre-push hook
// (scripts/hooks/pre-push, installed with `npm run hooks:install`) or by hand:
//
//   npm run check:push -- --base=origin/burndown/rolling [--no-tests] [--no-fetch] [--allow-dirty]
//
// `node scripts/check-push.mjs --test [vitest args]` is what `npm test` runs after pretest. A full
// pass is recorded and reused for 30 minutes on the same clean tree (see "Reusing a pass" below).
//
// Each check exists because its absence let something through once; docs/runbooks/test-maintenance.md
// has the list. A check that could not run says NOT CHECKED and fails: silence is not a pass.
import { spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { lstatSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { formularyState } from './formulary-files.mjs'

const root = fileURLToPath(new URL('../', import.meta.url))

// The app suite has over 5,700 tests. A run that reports far fewer skipped whole files (a broken
// import once cut the summary to 162 "passed"). Lower this only when tests are removed on purpose.
export const MIN_TESTS = 5700

// Paths whose change means the row readers must be re-run against the archived documents.
const ROW_INPUTS = ['scripts/source_rows.py', 'scripts/data/source-row-floors.json', 'scripts/data/source-registry.json', 'sources/manifest.json']
export const needsRowCheck = (files) => files.some((f) => ROW_INPUTS.includes(f))

const ATTRIBUTION = [
  /^co-authored-by:.*\b(?:claude|anthropic|codex|openai|copilot|cursor|gemini)\b/im,
  /generated (?:with|by) \[?(?:claude|codex|chatgpt|copilot|cursor|gemini)/i,
  /🤖/u,
  /noreply@anthropic\.com/i,
]
export function messageProblems(commits) {
  return commits.filter((c) => ATTRIBUTION.some((re) => re.test(c.message))).map((c) => `${c.sha.slice(0, 7)}: tool attribution in the commit message`)
}

const SECRETS = [
  ['private key', /-----BEGIN [A-Z ]*PRIVATE KEY-----/],
  ['API key', /\b(?:sk|rk)-(?:ant-|proj-|live-|test-)?[A-Za-z0-9_-]{24,}/],
  ['GitHub token', /\bgh[pousr]_[A-Za-z0-9]{30,}\b/],
  ['AWS key id', /\bAKIA[0-9A-Z]{16}\b/],
  ['credential assigned in code', /\b(?:api[_-]?key|secret|password|passwd|token)\b["']?\s*[:=]\s*["'][^"'\s]{16,}["']/i],
]
// A path that starts a token, not "/home/" in the middle of a URL (".../portal/home/pharmacy/").
const LOCAL_PATH = /(?:^|[\s"'`(=:,[<>]|file:\/\/)(\/(?:Users|home)\/[A-Za-z0-9._-]+\/)/
// `added` is [{ file, line }] for every line the push adds.
export function contentProblems(added) {
  const problems = []
  for (const { file, line } of added) {
    for (const [what, re] of SECRETS) if (re.test(line)) problems.push(`${file}: ${what}`)
    if (LOCAL_PATH.test(line)) problems.push(`${file}: machine-local path (${line.match(LOCAL_PATH)[1]})`)
  }
  return [...new Set(problems)]
}

export function addedLines(diff) {
  const out = []
  let file = null
  for (const line of diff.split('\n')) {
    if (line.startsWith('+++ ')) file = line.startsWith('+++ b/') ? line.slice(6) : null
    else if (file && line.startsWith('+')) out.push({ file, line: line.slice(1) })
  }
  return out
}

// pre-push stdin: "<local ref> <local sha> <remote ref> <remote sha>" per ref being pushed.
// Deletes and tags carry nothing to test.
export function pushedRefs(stdin) {
  const refs = []
  for (const row of stdin.split('\n')) {
    const [, sha, remoteRef] = row.trim().split(/\s+/)
    if (remoteRef?.startsWith('refs/heads/') && !/^0+$/.test(sha ?? '0')) refs.push({ branch: remoteRef.slice('refs/heads/'.length), sha })
  }
  return refs
}

// Git runs a hook with GIT_DIR and friends set. They reach every child process, so a test that
// builds its own throwaway repository would operate on this one instead ("must be run in a work
// tree"). Drop them and let each git call find its repository from its working directory.
const REPO_ENV = ['GIT_DIR', 'GIT_WORK_TREE', 'GIT_INDEX_FILE', 'GIT_PREFIX', 'GIT_COMMON_DIR', 'GIT_OBJECT_DIRECTORY', 'GIT_ALTERNATE_OBJECT_DIRECTORIES']
export function withoutRepoEnv(env) {
  return Object.fromEntries(Object.entries(env).filter(([k]) => !REPO_ENV.includes(k)))
}

// --- Reusing a pass -------------------------------------------------------------------------
// `npm test` records the tree it passed on, in this worktree's git directory, and the push check
// does not run it a second time on the same tree. Every doubt means "no record" or "rerun".
export const REUSE_MS = 30 * 60 * 1000
const STAMP_MS = 5 * 60 * 1000 // the app tests start straight after pretest
export const RECORD = 'check-push-passed.json'
export const PRETEST_STAMP = 'check-push-pretest.json'
// Gitignored paths that are either covered by treeState below or cannot change a result. Any other
// ignored file (.env.local, something stray under src/) means the tree does not describe the run.
const HARMLESS_IGNORED = /^(?:(?:node_modules|dist|data-gathering|coverage|\.vite|\.sessions)\/|\.claude\/|src\/data\/(?:formulary\.json|\.formulary\.stamp)$)|(?:^|\/)(?:__pycache__\/|\.DS_Store$)|\.tsbuildinfo$/

function gitIn(root, ...args) {
  const r = spawnSync('git', args, { cwd: root, env: withoutRepoEnv(process.env), encoding: 'utf8', maxBuffer: 512 * 1024 * 1024 })
  if (r.status !== 0) throw new Error(`git ${args[0]} failed`)
  return r.stdout
}

/** Files under src/data/formulary/ that git does not track: the push would leave them behind. */
export const untrackedStateFiles = (root) =>
  gitIn(root, 'ls-files', '-z', '--others', '--exclude-standard', 'src/data/formulary/').split('\0').filter(Boolean)

/** What a test result depends on, or null when it cannot be pinned to the committed tree. */
export function treeState(root) {
  try {
    if (gitIn(root, 'status', '--porcelain', '--untracked-files=all').trim()) return null
    // assume-unchanged and skip-worktree files can differ without git saying so.
    if (/^(?:[a-z]|S) /m.test(gitIn(root, 'ls-files', '-v'))) return null
    const ignored = gitIn(root, 'ls-files', '-z', '--others', '--ignored', '--exclude-standard', '--directory').split('\0').filter(Boolean)
    if (ignored.some((f) => !HARMLESS_IGNORED.test(f))) return null
    // The assembled dataset has to be the one the committed state files produce.
    if (formularyState(root) !== 'current') return null
    const inputs = createHash('sha256')
    // The inventory check compares against this commit, which a fetch or rebase can move.
    let base = 'none'
    try { base = gitIn(root, 'merge-base', 'HEAD', 'origin/main').trim() } catch { /* no origin/main */ }
    inputs.update(`${base}\n${process.version}\n${spawnSync('python3', ['--version'], { encoding: 'utf8' }).stdout}\n`)
    inputs.update(readFileSync(join(root, 'node_modules/.package-lock.json'))) // throws: no install record, no reuse
    // Extracted source rows (gitignored) decide what the source checks test.
    const rows = join(root, 'data-gathering/rows')
    let names = []
    try { names = readdirSync(rows).sort() } catch (e) { if (e.code !== 'ENOENT') throw e }
    for (const name of names) {
      const s = statSync(join(rows, name))
      inputs.update(`${name} ${s.size} ${s.mtimeMs}\n`)
    }
    return { tree: gitIn(root, 'rev-parse', 'HEAD^{tree}').trim(), inputs: inputs.digest('hex') }
  } catch {
    return null
  }
}

const sameState = (a, b) => Boolean(a && b && a.tree === b.tree && a.inputs === b.inputs)
// An edit undone before the end leaves the tree clean, but not its modification time.
const touchedSince = (root, since) => gitIn(root, 'ls-files', '-z').split('\0').filter(Boolean)
  .some((f) => lstatSync(join(root, f)).mtimeMs >= since)

const gitDirFile = (root, name) => join(gitIn(root, 'rev-parse', '--absolute-git-dir').trim(), name)
export function readNote(root, name) {
  try { return JSON.parse(readFileSync(gitDirFile(root, name), 'utf8')) } catch { return null }
}
export function writeNote(root, name, value) {
  try { writeFileSync(gitDirFile(root, name), JSON.stringify(value) + '\n') } catch { /* no record means a rerun */ }
}
export function dropNote(root, name) {
  try { rmSync(gitDirFile(root, name), { force: true }) } catch { /* not a repository: nothing recorded */ }
}

/** The recorded pass, if it covers this exact state and is recent enough. */
export function reusable(record, state, now) {
  const age = now - record?.at
  return sameState(record, state) && Number.isFinite(record.total) && age >= 0 && age < REUSE_MS ? { total: record.total, age } : null
}

/** After the app tests: keep the pass only if pretest and they both ran on the same, untouched tree. */
export function recordPass(root, stamp, total, now = Date.now()) {
  if (!stamp || !Number.isFinite(total) || total < MIN_TESTS || !(now - stamp.at < STAMP_MS)) return false
  const state = treeState(root)
  if (!sameState(stamp.state, state) || touchedSince(root, stamp.startedAt)) return false
  writeNote(root, RECORD, { ...state, total, at: now })
  return true
}

// Reporter options change what is printed. Anything else can narrow the run to part of the suite.
export const isFullRun = (args) => args.every((a) => /^--(?:reporter=\w+|outputFile\.json=.+)$/.test(a))

// The `test` script: typecheck, then the app tests (the script checks are its `pretest`).
function runTests(args) {
  const stamp = readNote(root, PRETEST_STAMP)
  dropNote(root, PRETEST_STAMP)
  const run = (cmd, argv) => spawnSync(cmd, argv, { cwd: root, stdio: 'inherit' }).status ?? 1
  const dir = mkdtempSync(join(tmpdir(), 'npm-test-'))
  try {
    let out = args.find((a) => a.startsWith('--outputFile.json='))?.slice('--outputFile.json='.length)
    const extra = []
    if (!args.length && stamp && !process.env.CI) {
      out = join(dir, 'vitest.json')
      extra.push('--reporter=default', '--reporter=json', `--outputFile.json=${out}`)
    }
    const status = run('tsc', ['-b', '--noEmit']) || run('vitest', ['run', ...args, ...extra])
    if (status) dropNote(root, RECORD)
    else if (isFullRun(args) && out) {
      let total = null
      try { total = JSON.parse(readFileSync(resolve(root, out), 'utf8')).numTotalTests } catch { /* no record */ }
      recordPass(root, stamp, total)
    }
    process.exitCode = status
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
}

function git(...args) {
  const r = spawnSync('git', args, { cwd: root, encoding: 'utf8', maxBuffer: 512 * 1024 * 1024 })
  return { ok: r.status === 0, out: (r.stdout ?? '').trim() }
}

function main() {
  for (const k of REPO_ENV) delete process.env[k]
  const args = process.argv.slice(2)
  if (args[0] === '--test') return runTests(args.slice(1))
  const bad = args.find((a) => !/^--(?:hook|no-tests|no-fetch|allow-dirty)$|^--base=.+$/.test(a))
  if (bad) throw new Error(`Unsupported option ${bad}`)
  const failures = []
  const report = (ok, name, detail = '') => {
    console.log(`${ok ? 'ok  ' : 'FAIL'}  ${name}${detail ? `: ${detail}` : ''}`)
    if (!ok) failures.push(name)
  }

  let bases = [args.find((a) => a.startsWith('--base='))?.slice(7)].filter(Boolean)
  if (args.includes('--hook')) {
    const refs = pushedRefs(readFileSync(0, 'utf8'))
    if (!refs.length) return // deleting a branch or pushing a tag: nothing to check
    // The tests run on the checked-out tree, so they can only vouch for a push of HEAD.
    const head = git('rev-parse', 'HEAD').out
    const elsewhere = refs.filter((r) => r.sha !== head).map((r) => r.branch)
    report(!elsewhere.length, 'the commit being pushed is the one checked out',
      elsewhere.length ? `NOT CHECKED: ${elsewhere.join(', ')} would receive a commit other than HEAD; check that branch out and push from there` : '')
    bases = refs.map((r) => `origin/${r.branch}`)
  }
  if (!bases.length) bases = [git('rev-parse', '--abbrev-ref', '--symbolic-full-name', '@{u}').out || 'origin/main']
  for (const b of bases) if (!/^origin\/[\w./-]+$/.test(b)) throw new Error('--base must name a branch on origin, like origin/main')

  // A branch that does not exist on origin yet is compared with main.
  let target = 'origin/main'
  for (const b of bases) {
    if (!args.includes('--no-fetch')) git('fetch', '--quiet', 'origin', b.slice('origin/'.length))
    if (!git('rev-parse', '--verify', '--quiet', `${b}^{commit}`).ok) continue
    target = b
    const behind = Number(git('rev-list', '--count', `HEAD..${b}`).out)
    report(behind === 0, `up to date with ${b}`, behind ? `${behind} commits there are not here; rebase onto it, never force-push over it` : '')
  }

  const dirty = git('status', '--porcelain', '--untracked-files=no').out
  report(!dirty || args.includes('--allow-dirty'), 'tested tree is the pushed tree',
    dirty ? `${dirty.split('\n').length} tracked files have uncommitted changes, so the tests would not describe these commits` : '')

  // An uncommitted new state file passes every local check and drops that state from a fresh clone.
  const untracked = untrackedStateFiles(root)
  report(!untracked.length, 'every state file is committed', untracked.length ? `git add ${untracked.join(' ')}` : '')

  const range = `${target}..HEAD`
  const log = git('log', '--format=%H%x00%B%x01', range).out
  const commits = log.split('\x01').map((c) => c.trim()).filter(Boolean).map((c) => ({ sha: c.split('\0')[0], message: c.split('\0')[1] ?? '' }))
  const messages = messageProblems(commits)
  report(!messages.length, `${commits.length} commit messages carry no tool attribution`, messages.join('; '))

  const content = contentProblems(addedLines(git('diff', '--unified=0', '--no-color', `${target}...HEAD`).out))
  report(!content.length, 'no credentials or machine paths in added lines', content.slice(0, 8).join('; '))

  const files = git('diff', '--name-only', `${target}...HEAD`).out.split('\n').filter(Boolean)
  if (needsRowCheck(files)) {
    const r = spawnSync('node', ['scripts/source-registry.mjs', '--cached-regressions', '--require-rows'], { cwd: root, encoding: 'utf8' })
    const last = (r.stdout ?? '').trim().split('\n').slice(-2).join(' ')
    report(r.status === 0, 'row readers hold their floors on every archived document', r.status === 0 ? '' : `${last} (npm run sources:replay re-extracts; it needs the archived files in sources/)`)
  }

  if (!args.includes('--no-tests')) {
    const suite = 'npm test (script checks, typecheck, app tests)'
    const floor = (total) => report(total >= MIN_TESTS, 'the app suite ran in full', total >= MIN_TESTS ? `${total} tests` : `NOT CHECKED: only ${total ?? 'an unknown number of'} tests ran, expected at least ${MIN_TESTS}`)
    const record = readNote(root, RECORD)
    const kept = record && reusable(record, treeState(root), Date.now())
    if (kept) {
      report(true, suite, `not rerun; reused the pass on this tree from ${Math.floor(kept.age / 60000)} min ${Math.floor(kept.age / 1000) % 60} s ago`)
      floor(kept.total)
    } else {
      const dir = mkdtempSync(join(tmpdir(), 'check-push-'))
      const out = join(dir, 'vitest.json')
      const r = spawnSync('npm', ['test', '--', '--reporter=dot', '--reporter=json', `--outputFile.json=${out}`], { cwd: root, stdio: ['ignore', 'inherit', 'inherit'] })
      let total = null
      try { total = JSON.parse(readFileSync(out, 'utf8')).numTotalTests } catch { /* reported below */ }
      rmSync(dir, { recursive: true, force: true })
      report(r.status === 0, suite)
      if (r.status === 0) floor(total)
    }
  }

  if (failures.length) {
    console.error(`\nPush check failed: ${failures.join('; ')}.`)
    process.exitCode = 1
  } else console.log('\nPush check passed.')
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) main()
